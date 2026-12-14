# Rubik's Cube Solver

A self-contained Rubik's cube in one HTML file: scramble, turn it by hand, and solve any state with a two-phase search.

**Live:** https://kennedyjohnson.github.io/rubiks-cube-solver/

![demo](demo.gif)

Open `index.html` in a browser — no server, no dependencies.

## What it does

- **Scramble & solve** — 20-move random scramble; a two-phase solver enumerates every way into the 10-move subgroup, then solves those endpoints cheapest-first and keeps the shortest total. Live progress (moves left, stickers correct, faces done).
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
| `rubiks-p2-exact.js` | phase 2 is optimal inside the 10-move subgroup |
| `rubiks-tables-fetch.js` | precomputed tables load over http |

## Solver tables

Three pattern databases ship in `tables/` as gzip'd binaries (~735KB total): the
two phase-1 pruning tables (corner orientation + slice, edge orientation + slice)
and the phase-2 edge permutation table. The page fetches them when hosted and falls
back to rebuilding them with BFS when opened from disk (`index.html` offline). The
phase-2 move tables and its corner + slice permutation table are derived from them
during that load. Regenerate with `node tools/gen-tables.js`.

## Solver experiment

`experiments/histogram/` ran 1000 random 20-move scrambles through the solver and
recorded its move count: 0 failures, min 11, median 20, mean 19.7, max 23
(`rubiks-hist.png`). The search is near-optimal for a two-phase solver but not
globally optimal: some scrambles cancel in the word itself, which is where the short
tail comes from, and the inverse scramble is always a 20-move solution. Re-run with
`node experiments/histogram/rubiks-hist.js 1000 out.json`, plot with
`python3 experiments/histogram/rubiks-hist-plot.py out.json`.

## Sources

- [cube20.org](https://www.cube20.org) — God's Number is 20 (HTM); the distance table behind the scramble lengths above.
- [arXiv 2501.00144](https://arxiv.org/abs/2501.00144) — demigod-style sampling: mean 18.3 moves over 500k random positions.
- [rubiks-cube-solver.com](https://rubiks-cube-solver.com) — notation and turn conventions.