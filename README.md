# Rubik's Cube Solver

A self-contained Rubik's cube in one HTML file: scramble, turn it by hand, and solve any state with a two-phase search.

**Live:** https://kennedyjohnson.github.io/rubiks-cube-solver/

![demo](demo.gif)

Open `index.html` in a browser — no server, no dependencies.

## What it does

- **Scramble & solve** — 20-move random scramble; a two-phase solver enumerates every way into the 10-move subgroup, then solves those endpoints cheapest-first and keeps the shortest total. It tries the three cube axes and the inverse cube to shorten its first solution (stopping early once a solution of 12 moves or fewer appears); a one-move peel fallback covers passes that need more than 20 moves. The independent searches run in parallel web workers, and Scramble & Solve starts solving during the scramble animation, so the cube keeps animating and live progress (moves left, stickers correct, faces done) stays current.
- **High-def WebGL cube** — the main cube is rendered with the same black-plastic WebGL style as the Superflip player, with drag-to-orbit, hover highlights, x-ray, and flat-net mode.
- **Manual turns** — per-face R L U D F B × CW/CCW/180 buttons; hovering a button lights every sticker on the layer it turns (and the same band in the flat net), and if that layer is on the far side of your view the cube goes x-ray so you can see it.
- **Photo input** — point a camera (or upload / drop / paste a photo) at the six faces of a real cube, one at a time. Each photo is decoded to a 3x3 grid of sticker colours, matched against the six face centres, and turned into the same 20-piece state the solver uses; then the normal solve runs and the 3D cube animates the answer.
- **Move tape** — kept after solving, split into labelled scramble/solve sections with move counts.
- **Superflip player** — a separate WebGL cube animates Michael Reid's 20-move superflip, with a scrubber, step/play controls and the move list. The player is original code, visually inspired by [cube20.org](https://www.cube20.org/) and its use of [cubing/twisty](https://github.com/cubing/twisty).
- **Drag to rotate** the view; Reset restores the default view.

## Tests

[Playwright](https://playwright.dev/) checks. Run `npm install` once, then `npm test` runs them all (or `node tests/<name>.js` for one); they open `index.html` from this directory. The phone-shot and online-photo tests skip unless pointed at a local photo folder:

| script | checks |
|---|---|
| `rubiks-solve-stress.js` | solver on 30 random states, each solved in 20 moves or fewer |
| `rubiks-axis-search.js` | searching the other phase-1 axes and the inverse cube turns a 20-move pass into 17 moves |
| `superflip-player.js` | Superflip player opens, steps, scrubs, plays/pauses, and closes with Escape |
| `gods-number.js` | God's-number atlas: exact/estimate tables, distribution + Clock charts, bounds timeline, 3D superflip/"hardest" player, symmetry rail, the 248,832 → 9,906 fold, and mobile overflow |
| `rubiks-inv2.js` | solve of scramble inverses |
| `rubiks-bounds2.js` | layout at six viewports × four rotations |
| `rubiks-manual-check.js` | turn pad + status counts |
| `rubiks-sections.js` | move-tape sections |
| `rubiks-steps-check.js` | live solve steps |
| `rubiks-hover-check.js` | hover highlight + turn arrows |
| `rubiks-p2-exact.js` | phase 2 is optimal inside the 10-move subgroup |
| `rubiks-prune-check.js` | the twist × flip bound is admissible |
| `rubiks-worker.js` | solving in the worker, no tables on idle, sync fallback |
| `rubiks-tables-fetch.js` | precomputed tables load over http |
| `photo-import.js` | face grids → cubies round trip: 40 scrambles, state identical, each solved; the 9-of-each-colour assignment fixes an impossible 10/8 scan and keeps hand-set cells |
| `photo-synthetic.js` | 23 single-frame cases plus seven six-face runs: warm/cool/dim light, noise, blur, JPEG, glare, rooms, real perspective at 30-60° tilt, keystone and roll (28° and 45°), defocused thin seams in dim light, and the off-centre and too-small frames that must be refused |
| `photo-real.js` | three real faces cropped from a licensed photo classify correctly |
| `photo-flow.js` | full UI flow: six photos → review → Solve → move tape, cube solved |
| `photo-ui.js` | colour picker, jump back to one face and redo it, retake prompt with "use anyway", refused frame |
| `photo-shots.js` | Ken's own phone shots (local only, see below): grid, method, seam gap and "approximate" per shot, and no silent wrong answer |
| `photo-static.js` | one-shot capture from Chromium's fake camera: nothing is decoded while the preview is live, one click reads exactly one frame and nothing later, a frame with no face and a frame of the wrong face both ask for a retake |
| `photo-online.js` | hand-labelled real photos (`tests/photo-online.json`) plus a 29-photo unlabelled corpus that only reports faces found vs refused |

## Photo input

Tap **📷 Photo input**, then photograph the six faces in the order shown: Up, Left, Front, Right, Back, Down, each time holding the cube so the edge named on screen (e.g. "blue edge at the top" for the white face) points up and the face fills the square. Camera, file upload, drag-and-drop and paste all work; with no camera (or permission denied) the upload path is all that runs.

The camera opens on a plain live preview with the square guide; **nothing is read until you tap Capture**. That freezes the frame, reads it once, and draws the grid it found over it — green when the face fills the square. Nothing else touches the camera until you tap Capture again or Retake, so the preview never flickers and a moving cube is never read.

One read, one verdict: a good frame (the face fills at least 60% of the square) shows the nine swatches to check and edit; a frame that is not good enough keeps its frozen picture, says why ("Move closer", "face not square", "Avoid glare", "Too dark", or which face it thinks it is) and offers **Retake** (back to the live preview) or, when it did read nine colours it simply does not trust, **Use anyway** with the doubtful squares outlined.

Every square can be changed: tap it and a small picker opens with the six colours named — white, yellow, red, green, blue, orange — plus Cancel (Escape closes it, arrow keys move, focus returns to the square). Unsure cells are outlined, and when a frame is not good enough the sheet asks for another instead of guessing:

- *Not sure about this face* / *Avoid glare* / *Hold steady* / *Too dark*: **Retake** or **Use anyway** (the doubtful squares stay outlined).
- No face found, too small, or held at an angle: refused, nothing to keep.
- The centre looks like another colour: it says which, because the wrong face is the usual cause.

The review screen shows all six faces as a net; tap a face chip (Up, Left, Front…) to jump back to that face and redo it on its own — the other five are kept. **Redo this face** clears just the face you are on, **Start over** clears everything. Then **Solve ✔** runs the normal solver.

How a face is read:

- Nine cell patches are sampled from the square, each a median over the middle of the sticker; near-black pixels (the plastic between stickers) and blown-out highlights are dropped.
- **The cube's own grid is found first**: a candidate 3x3 is scored by bright, evenly-lit cells with dark seams, a dark plastic border and dark corners. The seam score compares each seam locally with the stickers either side and includes the dark crossings where four sticker corners meet, so thin or defocused seams still steer the fit and its exact position matters. The sweep covers position, size, in-plane roll up to 45° and foreshortened rectangular cells, so a face that sits off-centre, is turned or is pitched away from the camera is sampled where the stickers really are instead of at the guide's thirds. Pixels beyond the photo are never scored as dark seam or rim, and a face that spills slightly past the square is only penalised in proportion to how far it spills.
- **A face held at an angle is a quadrilateral, not a parallelogram.** The best square is used as the starting point, then its four corners are walked inwards/outwards (single corners and whole edges) and polished against the seam lines, and the 3x3 is sampled through the quad's homography: each cell is read along the face's own rows and columns, so foreshortened corner cells land on their stickers. The affine square stays as the fallback when the quad collapses, runs off the photo, or fits worse than the square. A face held past about 60° is not trusted: its cells come back outlined even when the fit looks clean.
- Colours are compared in hue/saturation plus lightness relative to the brightest cell in the photo. The white balance comes from the face centres, whose colours are known — white is pulled to neutral and a chromatic centre only takes the palette's hue, so a face full of warm stickers cannot drag the gains and turn its white centre blue. Brightness gates scale down gently in dim light, so a correctly framed dark photo is read and only truly unreadable cells are outlined.
- **The grid is called approximate only when the seams really disagree with it**: the seam score measures darkness on the seam lines against the cells and also local seam contrast from the stickers either side, so a blurry face whose grid is aligned is not told its grid "doesn't line up" just because the seams are soft.
- Each cell keeps the median of its middle 80% of pixels by brightness (specular highlights and the plastic seams are dropped), and a cell is marked unsure when it is close to two colours, mixed, too dark, washed out, or not a sticker colour at all.
- The six face centres are the six colour classes: each is measured under the same light as the stickers it labels, and every other cell takes the nearest centre. A cell with no clear winner is outlined as unsure.
- **Nine of every colour**: matching each cell on its own can leave ten blues and eight greens, which no cube can have. On the review screen all 54 cells are matched again together as a minimum-cost assignment with nine cells per colour, so the grid that reaches the solver always adds up. The six centres and every cell you set by hand are fixed; a cell the assignment had to move off its nearest colour stays outlined.
- The 54 facelets are then turned into the 20 corner and edge pieces through the app's own net layout (`NET_POS`), not by replaying moves. Corners get their rotation from where their three stickers point, edges from two stickers plus the cross product. Impossible scans are refused with the faces to recheck: a corner that comes out mirrored, a piece that appears twice, a single flipped edge, a single twisted corner, or a swap of two pieces.

Known limits: the standard colour scheme (white up, yellow down, green front, blue back, red right, orange left) is assumed. A face filling less than 60% of the square is refused ("move closer"), and so is one whose longest edge is more than ~2.2x its shortest (too steep to place the seams). Past about 60° of tilt the cells come back outlined instead of trusted. A strong specular wash, a hand or background that reads as stickers, and non-standard sticker colours can each cost a cell or trigger the retake prompt. Cubes with a white or coloured plastic body (bright seams instead of dark ones) read poorly, and so do metallic or pastel sticker sets. Orange and yellow, and red and orange, are the tightest pairs. One photo cannot recover the faces you cannot see, which is why the scan is six photos rather than one.

## Solver tables

Four pattern databases ship in `tables/` as gzip'd binaries (~1.6 MB total): the
three phase-1 pruning tables (corner orientation + slice, edge orientation + slice,
and corner × edge orientation, 4-bit packed) and the phase-2 edge permutation table.
The page fetches them only after you first touch the cube, so a visit that never
solves downloads nothing, and it solves in a Blob web worker, so the search never
freezes the 3D view. Opened from disk it rebuilds the tables with BFS inside the
worker; only where workers are unavailable does it fall back to the main thread.
The phase-2 move tables and its corner + slice permutation table are derived
during that load. Regenerate with `node tools/gen-tables.js`.

## Solver experiment

`experiments/histogram/` ran 1,000 random 20-move scrambles through the solver and
recorded its move count: 0 failures, min 12, median 19, mean 18.57, max 20
([histogram](experiments/histogram/rubiks-hist.png?v=6)). Some scrambles cancel
in the word itself, which is where the short tail comes from. The solver tries
the phase-1 axes and the inverse cube, stopping once a solution of 12 moves or
fewer appears, and keeps the shortest solution it finds; if no solution within
20 moves is found, it peels one last move and retries so it stays within God's
number. Re-run with
`node experiments/histogram/rubiks-hist.js 1000 out.json`, plot with
`python3 experiments/histogram/rubiks-hist-plot.py out.json`.

## God's Number visualization & film

[`experiments/gods-number/index.html`](experiments/gods-number/index.html) is a self-contained interactive atlas of Rubik's Cube space built on cube20.org — no build, no dependencies; open it directly from disk. It covers the HTM and QTM distance distributions (log/linear with a layer inspector), the summit contrast (~490 million at distance 20 vs 3 known at distance 26), an interactive WebGL Superflip and "hardest" cube player, the 1981–2014 lower/upper-bound timeline, the coset proof and `hcoset` source facts, the four fully symmetric fixed points, Rubik's Clock's exact distance map and two extreme specimens, and a live 248,832 → 9,906 front-cross orbit fold. Sources and data notes are at the bottom of the page; estimates are marked ≈, known counts are not, and shares rescale the estimated tail to the exact total.

[![The Last Layer film poster](experiments/gods-number/film/poster.jpg)](experiments/gods-number/film/the-last-layer.mp4)

[`experiments/gods-number/film/the-last-layer.mp4`](experiments/gods-number/film/the-last-layer.mp4) is a 42-second, 1920×1080, 30 fps silent data film made from the same data. The source lives in [`film/index.html`](experiments/gods-number/film/index.html) (open it in a browser for a real-time preview) and [`film/render.cjs`](experiments/gods-number/film/render.cjs): `node experiments/gods-number/film/render.cjs` captures every frame through Playwright and pipes it into ffmpeg. Pass `--preview 1.2,10,39.5` for PNG stills, `--fps 60` for 60 fps, or `--limit 30 --out /tmp/test.mp4` for a short test.

`node tests/gods-number.js` checks the atlas data and interactions, including the fold count and a 390 px mobile overflow pass.

## Photo phone-shot test

`node tests/photo-shots.js <dir>` runs the five phone screenshots from the bug
reports (not committed: they show a person and a room). Crop the guide square
out of each one (448x448 in all five) into that directory. The screenshots are
of the app, so the fifth one has the app's own green grid drawn on it; the copy
used here has those lines inpainted out, otherwise the fit is measured against a
picture that already has a grid on it.

The test reports, per shot, the grid, whether the square or the four-corner quad
was used, the seam gap (brightness on the four seam lines vs the nine cell
centres: near 1 means the lines run along the dark plastic) and whether the app
calls the grid approximate. It fails if a shot is answered confidently and
wrongly.

## Photo corpus test

`node tests/photo-online.js <image-dir>` checks hand-labelled faces from freely
licensed Wikimedia Commons photos, and reports separately how many photos in a
29-photo Commons corpus let a face be found at all. The corpus entries are not
labelled: they are three-quarter views, small cubes and cubes outside the app's
model, so they say only "found" or "refused", never "correct". **No photos are
committed**: `tests/photo-online.json` holds the URL, licence and attribution of
every file, and the test skips with a message when the images are missing. Save
each file under its `file` name. The four local phone shots from the bug report
are listed there too and are used when present.

The three labelled Commons additions are white-bodied or pastel cubes, which the
reader is not built for; their entries assert only that the grid is flagged
rather than accepted. On the two local phone shots that are present here the
reader gets 17 of 18 cells right, and the cell it misses is outlined.

Photos in the repository are only the three rectified face crops under
`tests/fixtures/` (CC BY-SA 3.0, see below).

## What the scanning code borrows

The geometry is the standard four-point projective transform: the eight
coefficients of a homography are solved from four point pairs (the same maths as
OpenCV's `getPerspectiveTransform` / `findHomography`, written out in plain JS),
and the face is read through that map. Face finding is a coarse-to-fine search
scored on "bright cells, dark seams, dark rim", then a seam snap: rectify the
quad, project the darkness on each axis, find the four boundary lines (two inner
seams, two outer edges) as an evenly spaced lattice, intersect them and refit.
That is the order Kociemba's `vision2.py` and the open-source cube scanners use
(contour → quad → perspective warp → sample nine cells), and the "both dividers
have to be present" check is theirs too. No code was copied; the solver here
already credited Kociemba's two-phase algorithm.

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