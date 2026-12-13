import {
  mkdir,
  writeFile,
  copyFile,
  mkdtemp,
  readFile,
} from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { git, project } from "../src/core.js";
import { verify } from "../src/check.js";
import { dashboard } from "../src/server.js";

const here = dirname(fileURLToPath(import.meta.url));
export const config = {
  output: "dist",
  timeoutSeconds: 120,
  checks: [
    {
      name: "Cart total for two items",
      required: true,
      steps: [
        { click: "#add" },
        { click: "#add" },
        { text: ["#total", "300 TL"] },
      ],
    },
    {
      name: "Checkout confirmation",
      required: true,
      steps: [{ click: "#add" }, { click: "#pay" }, { visible: "#receipt" }],
    },
    {
      name: "Discount code",
      required: false,
      steps: [
        { click: "#add" },
        { click: "#coupon" },
        { text: ["#total", "135 TL"] },
      ],
    },
  ],
};

export function commit(root, message) {
  git(root, "add", "--", "index.html", "package.json", "package-lock.json");
  git(
    root,
    "-c",
    "user.name=LastGreen Demo",
    "-c",
    "user.email=demo@example.invalid",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-qm",
    message,
  );
  return git(root, "rev-parse", "HEAD");
}
export async function fixture(root) {
  await mkdir(root, { recursive: true });
  git(root, "init", "-q", "-b", "main");
  await copyFile(join(here, "../package.json"), join(root, "package.json"));
  await copyFile(
    join(here, "../package-lock.json"),
    join(root, "package-lock.json"),
  );
  const pkg = JSON.parse(await readFile(join(root, "package.json"), "utf8"));
  pkg.scripts = { build: "vite build" };
  await writeFile(join(root, "package.json"), JSON.stringify(pkg));
  const p = await project(root, true, config);
  await writeFile(join(p.home, "demo.flag"), "Coast Coffee simulation");
  const revisions = [];
  for (let v = 1; v <= 3; v++) {
    const html = await readFile(join(here, "shop.html"), "utf8");
    await writeFile(
      join(root, "index.html"),
      html.replace("VERSION", String(v)),
    );
    revisions.push(
      commit(
        root,
        [
          "Build the shopping cart",
          "Add a 10% discount",
          "Update checkout flow",
        ][v - 1],
      ),
    );
  }
  return { p, revisions };
}
async function demo() {
  const parent = join(here, "../.demo");
  await mkdir(parent, { recursive: true });
  const { p, revisions } = await fixture(
    join(await mkdtemp(join(parent, "run-")), "coast-coffee"),
  );
  console.log("Demo:", p.root);
  for (const ref of revisions) {
    const r = await verify(p, ref);
    console.log(ref.slice(0, 8), r.status, r.error ?? "");
  }
  if (!process.argv.includes("--no-serve")) {
    const ui = await dashboard(p);
    console.log("LastGreen · " + ui.url + " · Press Ctrl+C to stop");
  }
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) await demo();
