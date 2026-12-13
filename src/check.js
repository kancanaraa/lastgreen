import { chromium } from "playwright";
import { mkdir, mkdtemp, rm, cp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  command,
  digest,
  git,
  newId,
  save,
  runPath,
  artifact,
} from "./core.js";
import { preview } from "./server.js";

function errorText(e) {
  return String(e.message)
    .replace(/\x1b\[[0-9;]*m/g, "")
    .slice(0, 700);
}

async function flow(browser, url, dir, check, index) {
  const ctx = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    recordVideo: { dir, size: { width: 800, height: 500 } },
    serviceWorkers: "block",
  });
  const result = { name: check.name, required: check.required, ok: false };
  const page = await ctx.newPage();
  page.setDefaultTimeout(4000);
  try {
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 15000 });
    for (const step of check.steps) {
      const [op, arg] = Object.entries(step)[0];
      const [selector, value] = Array.isArray(arg) ? arg : [arg];
      const loc = page.locator(selector);
      if (op === "click") await loc.click();
      if (op === "fill") await loc.fill(value);
      if (op === "visible") await loc.waitFor({ state: "visible" });
      if (op === "text")
        await loc.filter({ hasText: value }).waitFor({ state: "visible" });
    }
    result.ok = true;
  } catch (e) {
    result.error = errorText(e);
  } finally {
    const png = index + ".png";
    try {
      await page.screenshot({ path: join(dir, png), timeout: 3500 });
      result.image = png;
    } catch {}
    const video = page.video();
    await ctx.close();
    if (video) {
      const clip = index + ".webm";
      try {
        await video.saveAs(join(dir, clip));
        result.video = clip;
        await video.delete();
      } catch {}
    }
  }
  return result;
}

export async function verify(p, revision = "HEAD") {
  const commit = git(
    p.root,
    "rev-parse",
    "--verify",
    "--end-of-options",
    revision + "^{commit}",
  );
  const r = {
    id: newId(),
    commit,
    subject: git(p.root, "log", "-1", "--format=%s", commit).slice(0, 160),
    scope: p.scope,
    started: Date.now(),
    status: "error",
    score: 0,
    checks: [],
  };
  const dir = runPath(p, r.id),
    site = artifact(p, r.id);
  await mkdir(dir);
  const temp = await mkdtemp(join(tmpdir(), "lastgreen-"));
  const work = join(temp, "work");
  let phase = "Clone",
    server,
    browser;
  const run = (cwd, program, ...args) =>
    command(cwd, program, args, dir, p.settings.timeoutSeconds);
  try {
    await run(
      temp,
      "git",
      "clone",
      "--quiet",
      "--no-hardlinks",
      "--no-checkout",
      "--",
      p.root,
      work,
    );
    await run(work, "git", "checkout", "--quiet", "--detach", commit);
    phase = "npm ci";
    await run(work, "npm", "ci", "--include=dev", "--no-audit", "--no-fund");
    phase = "npm run build";
    await run(work, "npm", "run", "build");
    phase = "Static build";
    const output = join(work, p.settings.output);
    r.digest = await digest(output);
    await cp(output, site, { recursive: true });
    if ((await digest(site)) !== r.digest)
      throw Error("Build integrity check failed");
    phase = "Playwright";
    server = await preview(site);
    browser = await chromium.launch();
    for (const [index, check] of p.settings.checks.entries()) {
      r.checks.push(await flow(browser, server.url, dir, check, index));
    }
    r.score = r.checks.filter((t) => !t.required && t.ok).length;
    r.status = r.checks.every((t) => !t.required || t.ok) ? "green" : "red";
  } catch (e) {
    r.error = phase + " · " + errorText(e);
  } finally {
    if (browser) await browser.close().catch(() => {});
    server?.close();
    await rm(temp, {
      recursive: true,
      force: true,
      maxRetries: 4,
      retryDelay: 250,
    }).catch((e) =>
      console.warn("Could not remove temporary directory:", temp, e.code),
    );
  }
  r.finished = Date.now();
  await save(p, r);
  return r;
}
