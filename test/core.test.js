import { unzipSync } from "fflate";
import test from "node:test";
import assert from "node:assert/strict";
import {
  mkdtemp,
  rm,
  writeFile,
  readFile,
  appendFile,
  readdir,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import {
  validate,
  template,
  pick,
  pending,
  git,
  history,
  artifact,
  exportSite,
  digest,
  project,
  handoff,
  command,
  runPath,
} from "../src/core.js";
import { dashboard } from "../src/server.js";
import { verify } from "../src/check.js";
import { fixture, commit } from "../example/demo.js";

test("Reject incomplete configurations and missing assertions", () => {
  assert.equal(validate(template), template);
  for (const invalid of [
    { checks: [] },
    { output: "../site" },
    { timeoutSeconds: 0 },
    { checks: [{ name: "x", required: false, steps: [{ visible: "body" }] }] },
    { checks: [...template.checks, ...template.checks] },
    { checks: [{ name: "x", required: true, steps: [{ click: "button" }] }] },
  ])
    assert.throws(() => validate({ ...template, ...invalid }));
});

test("Rank verified builds by required checks, integrity, optional checks and time", () => {
  const good = {
    status: "green",
    intact: true,
    score: 1,
    finished: 1,
    checks: [{ required: true, ok: true }],
  };
  const later = { ...good, finished: 2 };
  assert.equal(pick([]), null);
  assert.equal(
    pick([
      { ...good, intact: false },
      { ...good, checks: [] },
      { ...good, status: "error" },
      { ...good, checks: [{ required: true, ok: false }] },
    ]),
    null,
  );
  assert.equal(pick([good, later, { ...later, score: 0, finished: 3 }]), later);
});

test("Stop a command when it times out", async (t) => {
  const tmp = await mkdtemp(join(tmpdir(), "lg-timer-"));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  await assert.rejects(
    command(tmp, process.execPath, ["-e", "setInterval(()=>{},5000)"], tmp, 1),
    /timed out/,
  );
});

test(
  "Verify Vite builds, dashboard, export and fallback in Chromium",
  { timeout: 240000 },
  async (t) => {
    const root = await mkdtemp(join(tmpdir(), "lg-integration-"));
    t.after(() => rm(root, { recursive: true, force: true, maxRetries: 5 }));
    const {
      p,
      revisions: [a, b, c],
    } = await fixture(join(root, "shop"));
    await assert.rejects(project(p.root, true), { code: "EEXIST" });
    assert.deepEqual(pending(p.root, null, c), [c]);
    assert.deepEqual(pending(p.root, a, c), [b, c]);
    assert.deepEqual(pending(p.root, c, b), [b]);
    assert.deepEqual(pending(p.root, c, c), []);
    assert.equal((await history(p)).best, null);
    await assert.rejects(exportSite(p, join(root, "none")), /verified build/);
    await appendFile(join(p.root, "index.html"), "<!--uncommitted-->");
    const one = await verify(p, a),
      two = await verify(p, b),
      three = await verify(p, c);
    for (const r of [one, two, three]) assert.ok(!r.error, r.error);
    assert.deepEqual(
      [one.status, two.status, three.status],
      ["green", "green", "red"],
    );
    assert.equal(two.score, 1);
    assert.equal(one.score, 0);
    assert.equal(git(p.root, "rev-parse", "HEAD"), c);
    assert.match(
      await readFile(join(p.root, "index.html"), "utf8"),
      /uncommitted/,
    );
    assert.ok((await readdir(runPath(p, three.id))).includes("1.webm"));
    assert.equal((await history(p)).best.id, two.id);
    const ui = await dashboard(p);
    t.after(() => ui.close());
    const browser = await chromium.launch();
    t.after(() => browser.close());
    const page = await browser.newPage();
    const errors = [];
    page.on("pageerror", (err) => errors.push(err.message));
    await page.goto(ui.url);
    assert.match(await (await fetch(ui.url + "/license")).text(), /MIT License/);
    await page.waitForSelector("#runs button");
    assert.match(await page.innerText("#demo"), /No payments are processed/);
    assert.equal(await page.locator("#runs button").count(), 3);
    assert.match(
      await page.locator("#title").innerText(),
      new RegExp(b.slice(0, 9)),
    );
    for (const width of [390, 1280]) {
      await page.setViewportSize({ width, height: 850 });
      assert.ok(
        await page.evaluate(() => document.body.scrollWidth <= innerWidth),
      );
    }
    assert.equal(await page.locator("html").getAttribute("lang"), "en");
    await page.waitForSelector(".pair canvas");
    assert.equal(await page.locator(".pair canvas").count(), 2);
    await page.click(".test:nth-last-child(2) .compare");
    await page.locator("#split").press("ArrowRight");
    assert.equal(await page.locator("#split").inputValue(), "51");
    await page.keyboard.press("Escape");
    await page.click("#theme");
    assert.equal(await page.locator("html").getAttribute("data-theme"), "dark");
    await page.fill("#query", "checkout flow");
    assert.equal(await page.locator("#runs button").count(), 1);
    await page.fill("#query", "");
    const zipUrl = ui.url + "/bundle/" + two.id + ".zip";
    const archive = unzipSync(
      new Uint8Array(await (await fetch(zipUrl)).arrayBuffer()),
    );
    for (const file of [
      "site/index.html",
      "verified/1.png",
      "latest/1.webm",
      "handoff.md",
      "verified/result.json",
    ])
      assert.ok(archive[file]?.length, file);
    assert.equal(
      (await fetch(ui.url + "/bundle/" + three.id + ".zip")).status,
      409,
    );
    const [shop] = await Promise.all([
      page.waitForEvent("popup"),
      page.click("#open a"),
    ]);
    await shop.click("#add");
    await shop.click("#pay");
    assert.match(await shop.innerText("#receipt"), /Order confirmed/);
    assert.deepEqual(errors, []);
    assert.equal(
      (await fetch(ui.url + "/runs/" + three.id + "/1.png")).status,
      200,
    );
    assert.equal(
      (
        await fetch(ui.url + "/runs/" + three.id + "/1.webm", {
          headers: { Range: "bytes=0-10" },
        })
      ).status,
      206,
    );
    assert.equal(
      (await fetch(ui.url + "/runs/" + three.id + "/result.json")).status,
      404,
    );
    assert.match(
      await (await fetch(ui.url + "/handoff.md")).text(),
      new RegExp(b),
    );
    await shop.close();
    await page.close();
    const out = await exportSite(p, join(root, "delivery"));
    assert.equal(await digest(out), two.digest);
    await assert.rejects(exportSite(p, out), { code: "EEXIST" });
    await appendFile(join(artifact(p, two.id), "index.html"), "changed");
    assert.equal((await history(p)).best.id, one.id);
    assert.equal((await fetch(zipUrl)).status, 409);
    assert.equal(
      (await fetch(ui.url + "/runs/" + two.id + "/open")).status,
      404,
    );
    await writeFile(
      join(p.root, "package.json"),
      '{"scripts":{"build":"node -e \\"process.exit(3)\\""}}',
    );
    const broken = await verify(p, commit(p.root, "broken build"));
    assert.equal(broken.status, "error");
    assert.match(broken.error, /npm run build/);
    assert.match(handoff(await history(p)), new RegExp(a));
    await writeFile(p.file, JSON.stringify(template));
    assert.equal((await history(await project(p.root))).best, null);
  },
);
