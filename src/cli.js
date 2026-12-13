#!/usr/bin/env node
import { git, project, history, exportSite, handoff, pending } from "./core.js";
import { dashboard } from "./server.js";
import { verify } from "./check.js";
import { setTimeout as sleep } from "node:timers/promises";

const [cmd = "help", arg] = process.argv.slice(2);
const cwd = process.env.LASTGREEN_PROJECT || process.cwd();
const help =
  "lastgreen init | check [commit] | watch [port] | serve [port] | list | handoff | export <new-directory>\n" +
  "Run in your project root or set LASTGREEN_PROJECT. Only run trusted code.";
function report(r) {
  console.log(
    r.commit.slice(0, 9),
    r.status,
    r.checks.filter((t) => t.ok).length + "/" + r.checks.length,
    r.error || "",
  );
}
async function main() {
  if (["help", "--help", "-h"].includes(cmd)) return console.log(help);
  const p = await project(cwd, cmd === "init");
  if (cmd === "init") return console.log("Edit your checks in", p.file);
  if (cmd === "check") {
    const r = await verify(p, arg);
    report(r);
    process.exitCode = r.status === "green" ? 0 : r.status === "red" ? 1 : 2;
    return;
  }
  if (cmd === "list") {
    const { best, rows } = await history(p);
    console.log("Recommended build:", best?.commit ?? "none");
    for (const r of rows) report(r);
    return;
  }
  if (cmd === "handoff") return console.log(handoff(await history(p)));
  if (cmd === "export" && arg) return console.log(await exportSite(p, arg));
  if (!["watch", "serve"].includes(cmd)) throw Error(help);
  let active = null;
  const ui = await dashboard(p, Number(arg ?? 0), () => active);
  console.log("LastGreen · " + ui.url + " · Press Ctrl+C to stop");
  if (cmd === "serve") return;
  let stop = false,
    last = null;
  process.on("SIGINT", () => {
    stop = true;
    console.log("Waiting for the current run to finish…");
  });
  try {
    while (!stop) {
      try {
        const head = git(p.root, "rev-parse", "--verify", "HEAD");
        for (const commit of pending(p.root, last, head)) {
          if (stop) break;
          active = commit;
          report(await verify(p, commit));
          last = commit;
        }
      } catch (e) {
        console.error(e.message);
      } finally {
        active = null;
      }
      if (!stop) await sleep(2000);
    }
  } finally {
    ui.close();
  }
}
main().catch((e) => {
  console.error(
    e.code === "EEXIST"
      ? "Destination already exists. No files were overwritten."
      : e.message,
  );
  if (e.code === "ENOENT")
    console.error(
      "Check that Git and npm are installed and run lastgreen init.",
    );
  process.exitCode = 2;
});
