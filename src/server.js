import { bundle } from "./bundle.js";
import http from "node:http";
import { readFile, stat, realpath } from "node:fs/promises";
import { join, extname, sep } from "node:path";
import { history, artifact, runPath, handoff } from "./core.js";

const types = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css",
  ".js": "text/javascript",
  ".mjs": "text/javascript",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webp": "image/webp",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".gif": "image/gif",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ico": "image/x-icon",
  ".wasm": "application/wasm",
  ".webm": "video/webm",
  ".mp4": "video/mp4",
  ".log": "text/plain; charset=utf-8",
};

async function listen(handler, port = 0) {
  const server = http.createServer(async (req, res) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
    if (
      req.headers.host !== "127.0.0.1:" + server.address()?.port ||
      req.method !== "GET"
    ) {
      res.writeHead(403).end();
      return;
    }
    try {
      await handler(
        decodeURIComponent(new URL(req.url, "http://localhost").pathname),
        res,
        req,
      );
    } catch {
      if (!res.headersSent) res.writeHead(404);
      res.end("Not found");
    }
  });
  await new Promise((ok, fail) =>
    server.once("error", fail).listen(port, "127.0.0.1", ok),
  );
  return {
    url: "http://127.0.0.1:" + server.address().port,
    close() {
      server.close();
      server.closeAllConnections();
    },
  };
}

async function send(root, relative, res, req) {
  const base = await realpath(root);
  let file = await realpath(join(base, relative));
  if ((await stat(file)).isDirectory())
    file = await realpath(join(file, "index.html"));
  if (!file.startsWith(base + sep)) throw Error("path");
  const bytes = await readFile(file);
  res.setHeader(
    "Content-Type",
    types[extname(file)] || "application/octet-stream",
  );
  const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
  if (range) {
    const start = Number(range[1]),
      end = Math.min(Number(range[2] || bytes.length - 1), bytes.length - 1);
    if (start > end) {
      res.writeHead(416).end();
      return;
    }
    res.writeHead(206, {
      "Content-Range": "bytes " + start + "-" + end + "/" + bytes.length,
    });
    res.end(bytes.subarray(start, end + 1));
  } else res.end(bytes);
}

export const preview = (root) =>
  listen(async (path, res, req) => {
    try {
      await send(root, path, res, req);
    } catch (e) {
      if (extname(path) || !req.headers.accept?.includes("text/html")) throw e;
      await send(root, "index.html", res, req);
    }
  });

export async function dashboard(p, port = 0, active = () => null) {
  const previews = new Map();
  let cache,
    nextRefresh = 0,
    previous;
  async function panelState() {
    const running = active();
    if (!cache || previous !== running || Date.now() >= nextRefresh) {
      previous = running;
      nextRefresh = Date.now() + 30000;
      cache = history(p);
    }
    return { ...(await cache), active: running };
  }
  const ui = await readFile(new URL("./panel.html", import.meta.url));
  const server = await listen(async (path, res, req) => {
    res.setHeader(
      "Content-Security-Policy",
      "default-src 'self'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'",
    );
    if (path === "/") {
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.end(ui);
      return;
    }
    if (path === "/panel.js" || path === "/panel.css") {
      res.setHeader("Content-Type", types[extname(path)]);
      res.end(await readFile(new URL("." + path, import.meta.url)));
      return;
    }
    const download = /^\/bundle\/([a-f0-9-]{36})\.zip$/.exec(path);
    if (download) {
      try {
        const data = await bundle(p, download[1]);
        res.setHeader(
          "Content-Disposition",
          'attachment; filename="lastgreen-' +
            download[1].slice(0, 8) +
            '.zip"',
        );
        res.setHeader("Content-Type", "application/zip");
        res.end(data);
      } catch {
        res
          .writeHead(409, { "Content-Type": "text/plain" })
          .end(
            "Cannot package this build. Check the recommendation, files and 128 MiB limit.",
          );
      }
      return;
    }
    if (path === "/license") {
      res.setHeader("Content-Type", "text/plain; charset=utf-8");
      res.end(await readFile(new URL("../LICENSE", import.meta.url)));
      return;
    }
    if (path === "/api") {
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(await panelState()));
      return;
    }
    if (path === "/handoff.md") {
      res.setHeader("Content-Disposition", "attachment; filename=lastgreen.md");
      res.end(handoff(await history(p)));
      return;
    }
    const m =
      /^\/runs\/([a-f0-9-]{36})\/(open|build\.log|\d+\.(?:png|webm))$/.exec(
        path,
      );
    if (!m) throw Error();
    const [, id, file] = m;
    if (file === "open") {
      if (!(await history(p)).rows.find((r) => r.id === id && r.intact))
        throw Error();
      if (!previews.has(id)) previews.set(id, preview(artifact(p, id)));
      const app = await previews.get(id);
      res.writeHead(302, { Location: app.url + "/" }).end();
      return;
    }
    await send(runPath(p, id), file, res, req);
  }, port);
  return {
    url: server.url,
    close() {
      server.close();
      for (const app of previews.values()) app.then((x) => x.close());
    },
  };
}
