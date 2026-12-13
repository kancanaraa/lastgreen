# LastGreen

Keep a working web build when a coding agent breaks the next one.

LastGreen watches local Git commits, builds each snapshot in a temporary clone,
and runs Playwright flows against the static site. Open a verified build without
switching branches, inspect the failing run, or hand off a Markdown report.

![Local dashboard with three builds](docs/dashboard.png)

Local preview release · Turkish dashboard and CLI · [Türkçe plan](docs/PLAN.tr.md)

## Try a regression in three commits

Use Git, Node.js 22.14+ and npm. Tested on Windows with Node 26.

```sh
git clone https://github.com/kancanaraa/lastgreen.git
cd lastgreen
npm ci
npx playwright install chromium --only-shell
npm run demo
```

The demo creates a disposable Git repository under `.demo/`. Open the printed
loopback URL. Click **Çalışan sürümü aç** for the recommended store. Select a run
to inspect its logs, screenshots and videos. Stop with Ctrl+C.

| Revision | Cart | Checkout | Coupon (optional) | Result |
| --- | --- | --- | --- | --- |
| 1 | Pass | Pass | Fail | Eligible |
| 2 | Pass | Pass | Pass | Recommended |
| 3 | Pass | Fail | Pass | Rejected |

## Verify your project

Run `npm link` in this directory, then switch to a **trusted** Git repository.
Alternatively use `node /path/to/lastgreen/src/cli.js` instead of the linked
command. Commit package-lock.json and an npm build script that produces a
static site with index.html at its root. Assets must work from /. No backend
is started.

1. Run `lastgreen init`. Edit the printed config before testing. The default
   #app check is only a smoke test. Replace it with your acceptance criteria.
2. Run `lastgreen check` for HEAD or `lastgreen check <commit>` for another
   revision. Exit codes are 0 for pass, 1 for failed checks and 2 for errors.
3. Run `lastgreen watch` to verify HEAD and follow new commits with a dashboard.
   Ask your agent to commit each milestone. Dirty files are ignored.
4. Use `lastgreen export ../delivery` to copy and rehash the recommended build
   in a **new** folder. Run `lastgreen handoff` for Markdown with the best and
   latest results, commit IDs and pending work.

Use `lastgreen list` for history or `lastgreen serve` to open the panel without
building. Watch and serve accept an optional port. LASTGREEN_PROJECT selects a
repository from a different directory.

## Example config

```json
{
  "output": "dist",
  "timeoutSeconds": 180,
  "checks": [
    {
      "name": "Checkout",
      "required": true,
      "steps": [
        { "click": "#add" },
        { "fill": ["#name", "Test User"] },
        { "click": "#pay" },
        { "text": ["#receipt", "Order placed"] }
      ]
    },
    {
      "name": "Coupon",
      "required": false,
      "steps": [{ "visible": "#coupon" }]
    }
  ]
}
```

Each flow starts at / in a fresh Chromium context. Use unique Playwright
locators. The last step must assert visibility or a text substring. At least
one flow must be required. The timeout applies separately to clone, checkout,
install and build. Browser steps have a four-second timeout. Restart the
watcher after editing the config. Each configuration has its own history.

## Selection and storage

Only complete records with an intact SHA-256 file manifest and all required
checks passing qualify. More passing optional checks win, then latest
verification time. History is per Git directory and config across branches.
The watcher polls every two seconds between builds. It checks intermediate
first-parent commits on fast-forward, or just the new tip after a branch
jump. Restarting starts at HEAD without backfilling downtime.

The dashboard polls every five seconds with up to 30 seconds of cached
history. Opening and exporting recheck stored files. This detects accidental
changes, not deliberate tampering. Passing checks only cover tested flows.

- Only use trusted projects. A clone separates files, **not execution**.
  npm scripts, builds and browser code can access local resources or the
  network. Avoid unreviewed forks and credentials. Use synthetic test data.
- Logs, screenshots, videos and handoffs can contain private information.
  Review them before sharing. Results stay under the Git directory's
  `lastgreen/` folder. There is no automatic retention policy. Back up
  needed builds before cleaning old runs. Incomplete records are ignored.
- This release targets small static sites. No SSR, submodule setup, database
  snapshots or automatic source rollback. Previews stop with the panel.

## Tests

Run `npm test` after installing Chromium. The suite builds a Vite shop, drives
the UI in Chromium, and checks evidence, export, a broken build and integrity
fallback. Linux may require Playwright browser system dependencies.
