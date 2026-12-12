# Rubik's Cube Solver

A self-contained Rubik's cube in one HTML file: scramble, turn it by hand, and solve any state with a two-phase IDA* search.

**Live:** https://kennedyjohnson.github.io/rubiks-cube-solver/

![demo](demo.gif)

Open `index.html` in a browser — no server, no dependencies.

## What it does

- **Scramble & solve** — 20-move random scramble; a two-phase IDA* solver (phase-2 restricted to the 10-move subgroup, exact permutation PDBs) solves any state, with live progress (moves left, stickers correct, faces done).
- **Manual turns** — per-face R L U D F B × CW/CCW/180 buttons; hovering a button lights every sticker on the layer it turns (and the same band in the flat net), and if that layer is on the far side of your view the cube goes x-ray so you can see it.
- **Move tape** — kept after solving, split into labelled scramble/solve sections with move counts.
- **Drag to rotate** the view; Reset restores the default view.

## Tests

Playwright-based checks (`node tests/<name>.js`); they open `index.html` from this directory:

| script | checks |
|---|---|
| `rubiks-solve-stress.js` | solver on many random states |
| `rubiks-inv2.js` | solve of scramble inverses |
| `rubiks-bounds2.js` | layout at six viewports × four rotations |
| `rubiks-manual-check.js` | turn pad + status counts |
| `rubiks-sections.js` | move-tape sections |
| `rubiks-steps-check.js` | live solve steps |
| `rubiks-hover-check.js` / `rubiks-xray-check.js` | hover highlight + x-ray |
| `rubiks-tables-fetch.js` | precomputed tables load over http |

## Solver tables

The four pattern-database tables are precomputed and ship in `tables/` as gzip'd
binaries (~750KB total); the page fetches them when hosted and falls back to
rebuilding them with BFS when opened from disk (`index.html` offline).
Regenerate with `node tools/gen-tables.js`.

## Solver experiment

`experiments/histogram/` ran 1000 random 20-move scrambles through the solver and recorded its move count: 0 failures, min 18, median 23, mean 23.0, max 27 (`rubiks-hist.png`). The two-phase search is not optimal — the inverse scramble is always a 20-move solution. Re-run with `node experiments/histogram/rubiks-hist.js 1000 out.json`, plot with `python3 experiments/histogram/rubiks-hist-plot.py out.json`.

## Sources

- [cube20.org](https://www.cube20.org) — God's Number is 20 (HTM); the distance table behind the scramble lengths above.
- [arXiv 2501.00144](https://arxiv.org/abs/2501.00144) — demigod-style sampling: mean 18.3 moves over 500k random positions.
- [rubiks-cube-solver.com](https://rubiks-cube-solver.com) — notation and turn conventions.