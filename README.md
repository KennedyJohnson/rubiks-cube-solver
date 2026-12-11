# Rubik's Cube Solver

A self-contained Rubik's cube in one HTML file: scramble, turn it by hand, solve any state with a two-phase IDA* search, or photograph three faces and let it solve from the photo.

**Live:** https://kennedyjohnson.github.io/rubiks-cube-solver/

![demo](demo.gif)

Open `index.html` in a browser — no server, no dependencies.

## What it does

- **Scramble & solve** — 20-move random scramble; a two-phase IDA* solver (phase-2 restricted to the 10-move subgroup, exact permutation PDBs) solves any state, with live progress (moves left, stickers correct, faces done).
- **Manual turns** — per-face R L U D F B × CW/CCW/180 buttons; hovering a button highlights that layer, and if the layer is on the far side of your current view the cube goes x-ray so you can see the face you're about to turn.
- **Photo solve** — click the 4 corners of each of the 3 visible faces; the sampler reads the stickers (handles tilt, shadow and perspective), shows you a confirmation grid you can tap to fix, then solves.
- **Move tape** — kept after solving, split into labelled scramble/solve sections.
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
| `rubiks-photo-flow.js` | photo solve end-to-end on a synthetic photo |
| `rubiks-hisphoto.js` | photo solve on a real tilted photo |

## Solver experiment

`experiments/histogram/` ran 1000 random 20-move scrambles through the solver and recorded its move count: 0 failures, min 18, median 23, mean 23.0, max 27 (`rubiks-hist.png`). The two-phase search is not optimal — the inverse scramble is always a 20-move solution. Re-run with `node experiments/histogram/rubiks-hist.js 1000 out.json`, plot with `python3 experiments/histogram/rubiks-hist-plot.py out.json`.

## Sources

- [cube20.org](https://www.cube20.org) — God's Number is 20 (HTM); the distance table behind the scramble lengths above.
- [arXiv 2501.00144](https://arxiv.org/abs/2501.00144) — demigod-style sampling: mean 18.3 moves over 500k random positions.
- [rubiks-cube-solver.com](https://rubiks-cube-solver.com) — notation and turn conventions.