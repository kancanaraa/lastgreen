import { zipSync, strToU8 } from "fflate";
import { readdir, lstat, readFile } from "node:fs/promises";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { artifact, runPath, handoff, history } from "./core.js";

export async function bundle(p, id) {
  const state = await history(p);
  const r = state.best;
  if (!r || r.id !== id) throw Error("Recommendation changed");
  const files = Object.create(null);
  const hash = createHash("sha256");
  let size = 0;
  async function add(key, file) {
    const info = await lstat(file);
    if (!info.isFile() || (size += info.size) > 128 * 1024 * 1024)
      throw Error("Unsupported file or size");
    files[key] = await readFile(file);
  }
  async function walk(folder, path = "") {
    if (!(await lstat(folder)).isDirectory())
      throw Error("Invalid build directory");
    for (const name of (await readdir(folder)).sort()) {
      const file = join(folder, name);
      const rel = path + name;
      if (name.includes("\\")) throw Error("Unsupported name");
      if ((await lstat(file)).isDirectory()) await walk(file, rel + "/");
      else {
        await add("site/" + rel, file);
        const sha = createHash("sha256")
          .update(files["site/" + rel])
          .digest("hex");
        hash.update(JSON.stringify([rel, sha]));
      }
    }
  }
  await walk(artifact(p, id));
  if (hash.digest("hex") !== r.digest) throw Error("Build changed");
  files["handoff.md"] = strToU8(handoff(state));
  for (const item of new Set([r, state.rows[0]])) {
    const prefix = item === r ? "verified" : "latest";
    files[prefix + "/result.json"] = strToU8(JSON.stringify(item, null, 2));
    for (const [i, t] of item.checks.entries()) {
      for (const [key, ext] of [
        ["image", "png"],
        ["video", "webm"],
      ]) {
        if (t[key])
          await add(
            prefix + "/" + i + "." + ext,
            join(runPath(p, item.id), i + "." + ext),
          );
      }
    }
  }
  return zipSync(files, { level: 0 });
}
