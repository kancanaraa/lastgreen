# LastGreen implementation plan

## User need

After a long coding session a developer needs a usable build, evidence of
what broke and a clear handoff. The first release supports trusted static
npm projects. Git commits are the checkpoints. Uncommitted work stays intact.

## Acceptance criteria

- Never overwrite existing configuration or switch the working branch.
- Run the same required and optional Playwright flows in fresh browser contexts.
- Preserve earlier verified builds after failures, interruptions and timeouts.
- Require at least one mandatory check. Rank intact passing builds by optional
  checks passed, breaking ties by verification time.
- Expose run history, previews, build logs and evidence on loopback only.
- Export a verified static site and a Markdown handoff.

## Delivery sequence

1. Implement local storage, CLI and configuration validation.
2. Build each Git revision in a temporary clone with bounded command time.
3. Capture screenshots and video while running Chromium checks.
4. Verify file integrity and rank builds within a configuration.
5. Add the watcher, live dashboard, export and handoff.
6. Test a three-commit Vite fixture with a simulated checkout regression.
7. Document installation, limits and trust requirements.
8. Add screenshot comparisons, English UI, theme switching and a verified ZIP.

## Scope

No cloud account or model API is required. The demo has no payment integration.
A clone does not sandbox build scripts. Only trusted code and synthetic data
should be used. SSR, database snapshots and automatic source rollback are
outside the scope of this version.
