# Rubik's Cube Solver

A self-contained Rubik's cube in one HTML file: scramble, turn it by hand, and solve any state with a two-phase IDA* search.

**Live:** https://kennedyjohnson.github.io/rubiks-cube-solver/

![demo](demo.gif)

Open `index.html` in a browser — no server, no dependencies.

## What it does

- **Scramble & solve** — 20-move random scramble; a two-phase IDA* solver (phase-2 restricted to the 10-move subgroup, exact permutation PDBs) solves any state, with live progress (moves left, stickers correct, faces done).
- **Manual turns** — per-face R L U D F B × CW/CCW/180 buttons; hovering a button lights every sticker on the layer it turns (and the same band in the flat net), and if that layer is on the far side of your view the cube goes x-ray so you can see it.
- **Photo input** — point a camera (or upload / drop / paste a photo) at the six faces of a real cube, one at a time. Each photo is decoded to a 3x3 grid of sticker colours, matched against the six face centres, and turned into the same 20-piece state the solver uses; then the normal solve runs and the 3D cube animates the answer.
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
| `photo-import.js` | face grids → cubies round trip: 40 scrambles, state identical, each solved |
| `photo-synthetic.js` | rendered face photos (perspective, warm/cool/dim light, noise, blur, JPEG, rotation) decode back to the right grid |
| `photo-real.js` | three real faces cropped from a licensed photo classify correctly |
| `photo-flow.js` | full UI flow: six photos → review → Solve → move tape, cube solved |

## Photo input

Tap **📷 Photo input**, then photograph the six faces in the order shown: Up, Left, Front, Right, Back, Down, each time holding the cube so the edge named on screen (e.g. "blue edge at the top" for the white face) points up and the face fills the square. Camera, file upload, drag-and-drop and paste all work; with no camera (or permission denied) the upload path is all that runs. Each face shows the decoded 3x3 swatches — tap one to change its colour, or rotate the face a quarter turn if it was held sideways — and the last screen shows all six faces as a net before solving.

How a face is read:

- Nine cell patches are sampled from the square, each a median over the middle of the sticker; near-black pixels (the plastic between stickers) and blown-out highlights are dropped.
- Colours are compared in hue/saturation plus lightness relative to the brightest cell in the photo, after one damped grey-world channel scale over the whole scan, so a warm or cool light does not repaint the cube.
- The six face centres are the six colour classes: each is measured under the same light as the stickers it labels, and every other cell takes the nearest centre. A cell with no clear winner is outlined as unsure.
- The 54 facelets are then turned into the 20 corner and edge pieces through the app's own net layout (`NET_POS`), not by replaying moves. Corners get their rotation from where their three stickers point, edges from two stickers plus the cross product. Impossible scans are refused with the faces to recheck: a corner that comes out mirrored, a piece that appears twice, a single flipped edge, a single twisted corner, or a swap of two pieces.

Known limits: the standard colour scheme (white up, yellow down, green front, blue back, red right, orange left) is assumed; glare across a sticker, a monochrome or very dim light, and cubes with non-standard sticker colours can all cost a cell — that is what the swatch tap is for. One photo cannot recover the faces you cannot see, which is why the scan is six photos rather than one.

## Solver tables

The four pattern-database tables are precomputed and ship in `tables/` as gzip'd
binaries (~750KB total); the page fetches them when hosted and falls back to
rebuilding them with BFS when opened from disk (`index.html` offline).
Regenerate with `node tools/gen-tables.js`.

## Solver experiment

`experiments/histogram/` ran 1000 random 20-move scrambles through the solver and recorded its move count: 0 failures, min 18, median 23, mean 23.0, max 27 (`rubiks-hist.png`). The two-phase search is not optimal — the inverse scramble is always a 20-move solution. Re-run with `node experiments/histogram/rubiks-hist.js 1000 out.json`, plot with `python3 experiments/histogram/rubiks-hist-plot.py out.json`.

## Photo fixtures

`tests/fixtures/rubiks-face-{left,right,top}.jpg` are 320x320 crops of
"Rubiks cube by keqs" by Lars Karlsson (Wikimedia Commons, CC BY-SA 3.0), rectified to a square; the licence covers those crops too.

## Sources

- [cube20.org](https://www.cube20.org) — God's Number is 20 (HTM); the distance table behind the scramble lengths above.
- [arXiv 2501.00144](https://arxiv.org/abs/2501.00144) — demigod-style sampling: mean 18.3 moves over 500k random positions.
- [rubiks-cube-solver.com](https://rubiks-cube-solver.com) — notation and turn conventions.