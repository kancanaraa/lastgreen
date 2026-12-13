import { spawn, execFileSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  readFile,
  readdir,
  mkdir,
  writeFile,
  rename,
  cp,
  lstat,
} from "node:fs/promises";
import { join, resolve, basename } from "node:path";
import { createWriteStream } from "node:fs";
import { finished } from "node:stream/promises";

export const git = (cwd, ...args) =>
  execFileSync("git", args, {
    cwd,
    encoding: "utf8",
    windowsHide: true,
    stdio: ["ignore", "pipe", "pipe"],
    maxBuffer: 16_000_000,
  }).trim();

export const template = {
  output: "dist",
  timeoutSeconds: 180,
  checks: [{ name: "Home page", required: true, steps: [{ visible: "#app" }] }],
};

export function validate(c) {
  if (
    !c ||
    !/^[\w-]+$/.test(c.output ?? "") ||
    typeof c.output !== "string" ||
    !Number.isInteger(c.timeoutSeconds) ||
    c.timeoutSeconds < 1 ||
    c.timeoutSeconds > 3600 ||
    !Array.isArray(c.checks) ||
    !c.checks.some((x) => x?.required === true)
  )
    throw Error(
      "Specify an output directory, a timeout of 1–3600 seconds and at least one required check.",
    );
  const names = new Set();
  for (const check of c.checks) {
    if (
      typeof check?.name !== "string" ||
      !check.name.trim() ||
      names.has(check.name) ||
      typeof check.required !== "boolean" ||
      !Array.isArray(check.steps) ||
      !check.steps.length
    )
      throw Error(
        "Each check needs a unique name, a required flag and at least one step.",
      );
    names.add(check.name);
    for (const step of check.steps) {
      const op = Object.keys(step ?? {})[0];
      if (
        !["visible", "click", "fill", "text"].includes(op) ||
        Object.keys(step).length !== 1
      )
        throw Error("Unknown step: " + op);
      const pair = ["fill", "text"].includes(op);
      const args = pair ? step[op] : [step[op]];
      if (
        !Array.isArray(args) ||
        args.length !== (pair ? 2 : 1) ||
        args.some((v) => typeof v !== "string") ||
        !args[0].trim() ||
        (op === "text" && !args[1].trim())
      )
        throw Error("Invalid step: " + op);
    }
    if (!["visible", "text"].includes(Object.keys(check.steps.at(-1))[0]))
      throw Error("End each check with a visible or text assertion.");
  }
  return c;
}

const sha = (value) => createHash("sha256").update(value).digest("hex");
export async function project(cwd, init = false, config = template) {
  const root = git(cwd, "rev-parse", "--show-toplevel");
  const home = join(git(root, "rev-parse", "--absolute-git-dir"), "lastgreen");
  const file = join(home, "config.json");
  if (init) {
    await mkdir(home, { recursive: true });
    await writeFile(file, JSON.stringify(validate(config), null, 2) + "\n", {
      flag: "wx",
    });
  }
  const settings = validate(
    JSON.parse((await readFile(file, "utf8")).replace(/^\uFEFF/, "")),
  );
  const scope = sha(JSON.stringify(settings));
  const runs = join(home, scope);
  await mkdir(runs, { recursive: true });
  return { root, home, file, settings, scope, runs, name: basename(root) };
}

// Frame paths and content hashes separately so file boundaries are unambiguous.
export async function digest(root) {
  const hash = createHash("sha256");
  async function walk(dir, rel = "") {
    if (!(await lstat(dir)).isDirectory())
      throw Error("Invalid output directory");
    for (const name of (await readdir(dir)).sort()) {
      const file = join(dir, name),
        info = await lstat(file);
      if (info.isDirectory()) await walk(file, rel + name + "/");
      else if (info.isFile())
        hash.update(JSON.stringify([rel + name, sha(await readFile(file))]));
      else throw Error("Unsupported link or special file: " + name);
    }
  }
  await walk(root);
  if (!(await lstat(join(root, "index.html"))).isFile())
    throw Error("Missing index.html");
  return hash.digest("hex");
}

export const runPath = (p, id) => join(p.runs, id);
export const artifact = (p, id) => join(runPath(p, id), "site");
export async function save(p, r) {
  const dir = runPath(p, r.id);
  await writeFile(join(dir, "result.tmp"), JSON.stringify(r, null, 2));
  await rename(join(dir, "result.tmp"), join(dir, "result.json"));
}

export function pick(rows) {
  return (
    rows
      .filter(
        (r) =>
          r.status === "green" &&
          r.intact &&
          r.checks.some((t) => t.required) &&
          r.checks.every((t) => !t.required || t.ok),
      )
      .sort((a, b) => b.score - a.score || b.finished - a.finished)[0] ?? null
  );
}

export async function history(p) {
  const rows = [];
  for (const id of await readdir(p.runs)) {
    if (!/^[\da-f-]{36}$/.test(id)) continue;
    let r;
    try {
      r = JSON.parse(
        await readFile(join(runPath(p, id), "result.json"), "utf8"),
      );
    } catch {
      continue;
    }
    if (r.id !== id || r.scope !== p.scope) continue;
    r.intact =
      !!r.digest &&
      (await digest(artifact(p, id)).catch(() => null)) === r.digest;
    rows.push(r);
  }
  rows.sort((a, b) => b.finished - a.finished);
  const demo = await lstat(join(p.home, "demo.flag")).then(
    (s) => s.isFile(),
    () => false,
  );
  return { name: p.name, rows, best: pick(rows), demo };
}

export async function exportSite(p, to) {
  const { best } = await history(p);
  if (!best) throw Error("No verified build available.");
  const target = resolve(to);
  await mkdir(target, { recursive: false });
  const source = artifact(p, best.id);
  for (const entry of await readdir(source)) {
    await cp(join(source, entry), join(target, entry), {
      recursive: true,
      force: false,
      errorOnExist: true,
    });
  }
  if ((await digest(target)) !== best.digest)
    throw Error("Could not verify the exported build.");
  return target;
}

export function handoff({ name, best, rows }) {
  const lines = [
    "# LastGreen · " + name,
    "",
    "Recommended commit: " + (best?.commit ?? "None"),
    "Latest check: " + (rows[0]?.commit ?? "None"),
    "",
  ];
  for (const r of new Set([best, rows[0]])) {
    if (!r) continue;
    lines.push(
      "## " + r.commit + " · " + r.status,
      "Run ID: " + r.id,
      "SHA-256: " + (r.digest ?? "—"),
      r.intact
        ? "Build integrity verified."
        : "Build files are missing or have changed.",
    );
    if (r.error) lines.push(r.error);
    for (const t of r.checks)
      lines.push(
        "- [" +
          (t.ok ? "x" : " ") +
          "] " +
          t.name +
          (t.required ? " (required)" : "") +
          (t.error ? " — " + t.error : ""),
      );
    lines.push("");
  }
  lines.push(
    "## Next steps",
    "Review any failed steps in the latest run. Keep the recommended build separate.",
    "Only the listed checks have been verified.",
    "",
  );
  return lines.join("\n");
}

// Spawn fixed commands only. Never interpolate user paths into cmd.exe.
export async function command(cwd, program, args, dir, seconds) {
  if (process.platform === "win32" && program === "npm") {
    program = "cmd.exe";
    args = ["/d", "/s", "/c", "npm.cmd", ...args];
  }
  const log = createWriteStream(join(dir, "build.log"), { flags: "a" });
  const child = spawn(program, args, {
    cwd,
    windowsHide: true,
    detached: process.platform !== "win32",
    stdio: ["ignore", "pipe", "pipe"],
    env: { ...process.env, CI: "true", GIT_TERMINAL_PROMPT: "0" },
  });
  for (const stream of [child.stdout, child.stderr])
    stream.pipe(log, { end: false });
  let expired = false;
  const timer = setTimeout(() => {
    expired = true;
    try {
      if (process.platform === "win32")
        execFileSync("taskkill", ["/pid", String(child.pid), "/t", "/f"], {
          windowsHide: true,
          stdio: "ignore",
        });
      else process.kill(-child.pid, "SIGKILL");
    } catch {
      child.kill();
    }
  }, seconds * 1000);
  try {
    const code = await new Promise((ok, fail) => {
      child.once("error", fail);
      child.once("close", ok);
    });
    if (expired) throw Error("Command timed out.");
    if (code !== 0)
      throw Error(
        "Command failed (exit code " +
          code +
          "). See the build log for details.",
      );
  } finally {
    clearTimeout(timer);
    log.end();
    await finished(log);
  }
}

export function pending(root, last, head) {
  if (!last) return [head];
  if (last === head) return [];
  try {
    const path = git(
      root,
      "rev-list",
      "--first-parent",
      "--reverse",
      last + ".." + head,
    )
      .split("\n")
      .filter(Boolean);
    if (
      path.length &&
      git(root, "rev-parse", "--verify", path[0] + "^1") === last
    )
      return path;
  } catch {
    /* History may have been rewritten or pruned. */
  }
  return [head];
}
export const newId = () => randomUUID();
