#!/usr/bin/env node
import { git, project, history, exportSite, handoff, pending } from "./core.js";
import { dashboard } from "./server.js";
import { verify } from "./check.js";
import { setTimeout as sleep } from "node:timers/promises";

const [cmd = "help", arg] = process.argv.slice(2);
const cwd = process.env.LASTGREEN_PROJECT || process.cwd();
const help =
  "lastgreen init | check [commit] | watch [port] | serve [port] | list | handoff | export <yeni-klasör>\n" +
  "Proje kökünde çalıştırın veya LASTGREEN_PROJECT ile hedefi seçin. Yalnızca güvendiğiniz kodu çalıştırın.";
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
  if (cmd === "init") return console.log("Testleri düzenleyin:", p.file);
  if (cmd === "check") {
    const r = await verify(p, arg);
    report(r);
    process.exitCode = r.status === "green" ? 0 : r.status === "red" ? 1 : 2;
    return;
  }
  if (cmd === "list") {
    const { best, rows } = await history(p);
    console.log("Öneri:", best?.commit ?? "yok");
    for (const r of rows) report(r);
    return;
  }
  if (cmd === "handoff") return console.log(handoff(await history(p)));
  if (cmd === "export" && arg) return console.log(await exportSite(p, arg));
  if (!["watch", "serve"].includes(cmd)) throw Error(help);
  let active = null;
  const ui = await dashboard(p, Number(arg ?? 0), () => active);
  console.log("LastGreen · " + ui.url + " · Ctrl+C ile kapat");
  if (cmd === "serve") return;
  let stop = false,
    last = null;
  process.on("SIGINT", () => {
    stop = true;
    console.log("Etkin kontrolün tamamlanması bekleniyor…");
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
    e.code === "EEXIST" ? "Hedef zaten var. Üzerine yazılmadı." : e.message,
  );
  if (e.code === "ENOENT")
    console.error("Git, npm ve lastgreen init kurulumunu kontrol edin.");
  process.exitCode = 2;
});
