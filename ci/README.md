# CI

The workflows now live in `.github/workflows/` and run on every push to `main`:

- `tests.yml` — `npm test` (the unit suite) plus a production build.
- `smoke.yml` — builds, serves the result at `/nootbad/` the way GitHub Pages does,
  opens every tool in Chrome with `scripts/smoke.mjs`, and fails on any console
  error or a window that did not render. Screenshots are uploaded as an artifact.
- `desktop.yml` — builds the Windows installer on `windows-latest` and uploads it.

`smoke.mjs` also runs locally:

```
npm run build
node scripts/smoke.mjs            # against http://localhost:4173/nootbad/
SMOKE_URL=https://mahmoud-gala-dev.github.io/nootbad/ node scripts/smoke.mjs
```
