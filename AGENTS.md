# rubiks-cube-solver

Self-contained Rubik's cube in `index.html` (no build, no dependencies) with a two-phase web-worker solver and six-photo face input. Live at https://kennedyjohnson.github.io/rubiks-cube-solver/.

## Commands
- Setup once: `cd ~/Documents/Github/rubiks-cube-solver && npm install` (Playwright dev dependency).
- Checks (also CI): `bash scripts/check.sh` runs `npm test` (all `tests/*.js`, Chromium via Playwright); `node tests/<name>.js` runs one; the README tests table lists them.
- Tables: `node tools/gen-tables.js` regenerates `tables/`; the page rebuilds them in the worker when opened from disk.

## Rules
- Tests open `index.html` from the repo root and need Chromium (`npx playwright install chromium`).
- Phone-shot and online-photo tests skip unless pointed at local photo folders; never commit Ken's personal phone shots or the unlabelled corpus.
- Update the README tests table when adding or renaming a test script, and keep the single-file app working when opened directly from disk with no server.
- Default branch is `master`.

Done when: `bash scripts/check.sh` passes and any changed flow works when `index.html` is opened directly.
