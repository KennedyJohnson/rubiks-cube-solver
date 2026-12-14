# Rubik's Cube Solver

A self-contained Rubik's cube in one HTML file: scramble, turn it by hand, and solve any state with a two-phase search.

**Live:** https://kennedyjohnson.github.io/rubiks-cube-solver/

![demo](demo.gif)

Open `index.html` in a browser — no server, no dependencies.

## What it does

- **Scramble & solve** — 20-move random scramble; a two-phase solver enumerates every way into the 10-move subgroup, then solves those endpoints cheapest-first and keeps the shortest total. Live progress (moves left, stickers correct, faces done).
- **Manual turns** — per-face R L U D F B × CW/CCW/180 buttons; hovering a button lights every sticker on the layer it turns (and the same band in the flat net), and if that layer is on the far side of your view the cube goes x-ray so you can see it.
- **Photo input** — point a camera (or upload / drop / paste a photo) at the six faces of a real cube, one at a time. Each photo is decoded to a 3x3 grid of sticker colours, matched against the six face centres, and turned into the same 20-piece state the solver uses; then the normal solve runs and the 3D cube animates the answer.
- **Move tape** — kept after solving, split into labelled scramble/solve sections with move counts.
- **Drag to rotate** the view; Reset restores the default view.

## Tests

[Playwright](https://playwright.dev/) checks (`node tests/<name>.js`); they open `index.html` from this directory:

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
| `photo-import.js` | face grids → cubies round trip: 40 scrambles, state identical, each solved |
| `photo-synthetic.js` | rendered face photos (perspective, warm/cool/dim light, noise, blur, JPEG, rotation) decode back to the right grid |
| `photo-real.js` | three real faces cropped from a licensed photo classify correctly |
| `photo-flow.js` | full UI flow: six photos → review → Solve → move tape, cube solved |
| `photo-ui.js` | colour picker, jump back to one face and redo it, retake prompt with "use anyway", refused frame |
| `photo-static.js` | one-shot capture from Chromium's fake camera: nothing is decoded while the preview is live, one click reads exactly one frame and nothing later, a frame with no face and a frame of the wrong face both ask for a retake |
| `photo-online.js` | hand-labelled real photos (`tests/photo-online.json`) plus a corpus scan |

## Photo input

Tap **📷 Photo input**, then photograph the six faces in the order shown: Up, Left, Front, Right, Back, Down, each time holding the cube so the edge named on screen (e.g. "blue edge at the top" for the white face) points up and the face fills the square. Camera, file upload, drag-and-drop and paste all work; with no camera (or permission denied) the upload path is all that runs.

The camera opens on a plain live preview with the square guide; **nothing is read until you tap Capture**. That freezes the frame, reads it once, and draws the grid it found over it — green when the face fills the square. Nothing else touches the camera until you tap Capture again or Retake, so the preview never flickers and a moving cube is never read.

One read, one verdict: a good frame shows the nine swatches to check and edit; a frame that is not good enough keeps its frozen picture, says why ("Move closer", "face not square", "Avoid glare", "Too dark", or which face it thinks it is) and offers **Retake** (back to the live preview) or, when it did read nine colours it simply does not trust, **Use anyway** with the doubtful squares outlined.

Every square can be changed: tap it and a small picker opens with the six colours named — white, yellow, red, green, blue, orange — plus Cancel (Escape closes it, arrow keys move, focus returns to the square). Unsure cells are outlined, and when a frame is not good enough the sheet asks for another instead of guessing:

- *Not sure about this face* / *Avoid glare* / *Hold steady* / *Too dark*: **Retake** or **Use anyway** (the doubtful squares stay outlined).
- No face found, too small, or held at an angle: refused, nothing to keep.
- The centre looks like another colour: it says which, because the wrong face is the usual cause.

The review screen shows all six faces as a net; tap a face chip (Up, Left, Front…) to jump back to that face and redo it on its own — the other five are kept. **Redo this face** clears just the face you are on, **Start over** clears everything. Then **Solve ✔** runs the normal solver.

How a face is read:

- Nine cell patches are sampled from the square, each a median over the middle of the sticker; near-black pixels (the plastic between stickers) and blown-out highlights are dropped.
- **The cube's own grid is found first**: a candidate 3x3 is scored by bright, evenly-lit cells with dark seams and dark corners, swept over position, size and tilt, so a face that sits off-centre or a little sideways is sampled where the stickers really are instead of at the guide's thirds.
- Colours are compared in hue/saturation plus lightness relative to the brightest cell in the photo. The white balance comes from the face centres, whose colours are known — white is pulled to neutral and a chromatic centre only takes the palette's hue, so a face full of warm stickers cannot drag the gains and turn its white centre blue.
- Each cell keeps the median of its middle 80% of pixels by brightness (specular highlights and the plastic seams are dropped), and a cell is marked unsure when it is close to two colours, mixed, too dark, washed out, or not a sticker colour at all.
- The six face centres are the six colour classes: each is measured under the same light as the stickers it labels, and every other cell takes the nearest centre. A cell with no clear winner is outlined as unsure.
- The 54 facelets are then turned into the 20 corner and edge pieces through the app's own net layout (`NET_POS`), not by replaying moves. Corners get their rotation from where their three stickers point, edges from two stickers plus the cross product. Impossible scans are refused with the faces to recheck: a corner that comes out mirrored, a piece that appears twice, a single flipped edge, a single twisted corner, or a swap of two pieces.

Known limits: the standard colour scheme (white up, yellow down, green front, blue back, red right, orange left) is assumed; a strong specular wash, a face that fills less than about two thirds of the square, a hand or background that reads as stickers, and non-standard sticker colours can all cost a cell or trigger the retake prompt. Orange and yellow, and red and orange, are the tightest pairs. One photo cannot recover the faces you cannot see, which is why the scan is six photos rather than one.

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
([histogram](experiments/histogram/rubiks-hist.png?v=2)). The search is near-optimal for a two-phase solver but not
globally optimal: some scrambles cancel in the word itself, which is where the short
tail comes from, and the inverse scramble is always a 20-move solution. Re-run with
`node experiments/histogram/rubiks-hist.js 1000 out.json`, plot with
`python3 experiments/histogram/rubiks-hist-plot.py out.json`.

## Photo corpus test

`node tests/photo-online.js <image-dir>` checks hand-labelled faces from freely
licensed Wikimedia Commons photos and, when the directory also holds the
downloader's `index.json`, reports how many photos in a larger corpus let a face
be found at all. **No photos are committed**: `tests/photo-online.json` holds the
URL, licence and attribution, and the test skips with a message when the images
are missing. The four local phone shots from the bug report are listed there too
and are used when present.

Photos in the repository are only the three rectified face crops under
`tests/fixtures/` (CC BY-SA 3.0, see below).

## Photo fixtures

`tests/fixtures/rubiks-face-{left,right,top}.jpg` are 320x320 crops of
"[Rubiks cube by keqs](https://commons.wikimedia.org/wiki/File:Rubiks_cube_by_keqs.jpg)" by Lars Karlsson (Wikimedia Commons, CC BY-SA 3.0), rectified to a square; the licence covers those crops too.

## Sources and credits

Solver:

- [Cube Explorer](https://kociemba.org/cube.htm) — Herbert Kociemba's two-phase algorithm; the move set and coordinates follow it.
- [min2phase.js](https://github.com/cs0x7f/min2phase.js) — phase-2 move set and pruning, adapted here.
- [node-two-phase-algorithm](https://github.com/daniel-j/node-two-phase-algorithm) — Kociemba port, second reference for the same phase-2 ordering.
- [cube20.org](https://www.cube20.org) — God's Number is 20 (HTM); the distance table behind the scramble lengths above.
- [arXiv 2501.00144](https://arxiv.org/abs/2501.00144) — demigod-style sampling: mean 18.3 moves over 500k random positions.
- [rubiks-cube-solver.com](https://rubiks-cube-solver.com) — notation and turn conventions.

Photo reading:

- [Grey-world assumption](https://stubber.math-inf.uni-greifswald.de/~ebner/resources/uniG/encyclopedia-CC.pdf) — Buchsbaum's average-grey estimate of the light (in Marc Ebner, *Color Constancy*); this is the channel scale the scan applies across all six photos.
- [HSL and HSV](https://en.wikipedia.org/wiki/HSL_and_HSV) — the hue/saturation/lightness features each sticker is matched on.

Similar tools: [Twizzle](https://alpha.twizzle.net/) (3D cube with a solver), [rubiks-cube-solver.com](https://rubiks-cube-solver.com) (photo input), [Cube Explorer](https://kociemba.org/cube.htm) (desktop solver).