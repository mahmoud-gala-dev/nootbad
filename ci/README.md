# Workflows waiting to be enabled

These two files are the CI for Nootbad, but they cannot be pushed into `.github/workflows/`
with a token that lacks the `workflow` scope (GitHub refuses that write).

To turn them on, either:

1. Open https://github.com/mahmoud-gala-dev/nootbad/new/main/.github/workflows and paste each
   file there (same name), or
2. Give the builder a GitHub token with the `workflow` scope and it will move them itself.

- `tests.yml` runs `npm test` (31 tests) on every push to main.
- `desktop.yml` builds the Windows installer on `windows-latest` and uploads it as an artifact.
