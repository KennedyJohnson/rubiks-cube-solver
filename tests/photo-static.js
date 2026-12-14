// Static capture from a live camera. Chromium's fake capture device plays a Y4M
// file as the webcam, so the whole path (getUserMedia -> freeze -> one decode)
// runs for real.
//
// What this checks: nothing is decoded while the preview is live, one click on
// Capture reads exactly one frame and never again, a frame with no face in it is
// refused with a Retake prompt, Retake goes back to the live preview, and a
// frame from a moving stream that belongs to another face is caught by the
// centre check instead of being kept.
//
// Needs ffmpeg to turn the rendered faces into Y4M. Without it the test skips
// with a message instead of failing.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('../playwright.cjs');

const ROOT = path.join(__dirname, '..');
const TMP = path.join(os.tmpdir(), 'rubiks-photo-static');
const FLAGS = f => ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
                    '--use-file-for-fake-video-capture=' + f];

const PALETTE = { w: '#f7f9fb', y: '#ffd60a', o: '#ff8b00', r: '#e23127', g: '#21ba45', b: '#2e6fe8' };
const WHITE_FACE = [['w', 'y', 'g'], ['r', 'w', 'r'], ['y', 'y', 'r']];
// two faces that are neither the white one this step expects: whatever single
// frame a Capture grabs while the cube is moving, the centre will not match
const MOVE_A = [['b', 'o', 'b'], ['g', 'g', 'o'], ['o', 'g', 'b']];
const MOVE_B = [['r', 'y', 'o'], ['g', 'b', 'w'], ['o', 'r', 'y']];

const drawFace = String.raw`
window.__face = function(rows, palette, o){
  o = o || {};
  const W = 480, cv = document.createElement('canvas');
  cv.width = cv.height = W;
  const c = cv.getContext('2d');
  const face = document.createElement('canvas');
  const FS = Math.round(W * (o.scale || 1));
  face.width = face.height = FS;
  const f = face.getContext('2d');
  f.fillStyle = '#141416'; f.fillRect(0, 0, FS, FS);
  const gap = 0.05;
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
    f.fillStyle = palette[rows[j][i]];
    f.fillRect((i + gap) / 3 * FS, (j + gap) / 3 * FS, (1 - 2 * gap) / 3 * FS, (1 - 2 * gap) / 3 * FS);
  }
  if (o.wall) {
    const g = c.createLinearGradient(0, 0, 0, W);
    g.addColorStop(0, '#9a9da3'); g.addColorStop(1, '#7b7e85');
    c.fillStyle = g; c.fillRect(0, 0, W, W);
    return cv.toDataURL('image/png');
  }
  if (!o.scale) return face.toDataURL('image/png');
  // the same face held too far away, against a wall
  const wall = c.createLinearGradient(0, 0, 0, W);
  wall.addColorStop(0, '#9a9da3'); wall.addColorStop(1, '#7b7e85');
  c.fillStyle = wall; c.fillRect(0, 0, W, W);
  c.drawImage(face, W * 0.2, W * 0.2);
  return cv.toDataURL('image/png');
};`;

async function buildVideos() {
  fs.mkdirSync(TMP, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.addScriptTag({ content: drawFace });
  const png = async (rows, o) => Buffer.from((await page.evaluate(
    ([r, p, oo]) => window.__face(r, p, oo), [rows, PALETTE, o || {}])).split(',')[1], 'base64');
  fs.writeFileSync(path.join(TMP, 'white.png'), await png(WHITE_FACE));
  fs.writeFileSync(path.join(TMP, 'move-a.png'), await png(MOVE_A));
  fs.writeFileSync(path.join(TMP, 'move-b.png'), await png(MOVE_B));
  fs.writeFileSync(path.join(TMP, 'wall.png'), await png(WHITE_FACE, { wall: true }));
  await browser.close();

  const ff = args => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { cwd: TMP });
  // a still face, a face held too far away, and a stream that keeps moving
  ff(['-loop', '1', '-i', 'white.png', '-t', '3', '-r', '15', '-s', '480x480', '-pix_fmt', 'yuv420p', 'still.y4m']);
  ff(['-loop', '1', '-i', 'wall.png', '-t', '3', '-r', '15', '-s', '480x480', '-pix_fmt', 'yuv420p', 'wall.y4m']);
  fs.mkdirSync(path.join(TMP, 'mv'), { recursive: true });
  for (let i = 0; i < 45; i++) {
    fs.copyFileSync(path.join(TMP, (i / 4 | 0) % 2 ? 'move-b.png' : 'move-a.png'),
      path.join(TMP, 'mv', 'f' + String(i).padStart(3, '0') + '.png'));
  }
  ff(['-framerate', '15', '-i', 'mv/f%03d.png', '-pix_fmt', 'yuv420p', '-s', '480x480', 'moving.y4m']);
  return { still: path.join(TMP, 'still.y4m'), wall: path.join(TMP, 'wall.y4m'),
           moving: path.join(TMP, 'moving.y4m') };
}

async function withCamera(file, body) {
  const browser = await chromium.launch({ args: FLAGS(file) });
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForSelector('#movepad button');
  await page.click('#photo-open');
  await page.click('#photo-cam');
  const out = await body(page);
  out.errors = errors;
  await browser.close();
  return out;
}

const state = page => page.evaluate(() => {
  const S = window.__rubiks.photo.session;
  const v = document.getElementById('photo-video');
  return {
    decodes: S.decodes,
    step: S.step,
    faces: Object.keys(S.faces).length,
    pending: S.pending ? S.pending.verdict : null,
    grid: [...document.querySelectorAll('#photo-swatches button')].map(b => b.dataset.c).join(''),
    swatches: document.querySelectorAll('#photo-swatches button').length,
    videoHidden: v.hidden, paused: v.paused,
    canvasHidden: document.getElementById('photo-canvas').hidden,
    shotHidden: document.getElementById('photo-shot').hidden,
    retake: !document.getElementById('photo-retake').hidden,
    why: document.getElementById('photo-retake-why').textContent,
    useAnyway: !document.getElementById('photo-use-anyway').hidden,
    nextDisabled: document.getElementById('photo-next').disabled,
    stage: document.getElementById('photo-stage').className,
    hasLoop: typeof S.autoTimer !== 'undefined',
  };
});

(async () => {
  let vids;
  try {
    vids = await buildVideos();
  } catch (e) {
    console.log('SKIP: no ffmpeg to build the Y4M streams (' + e.message + ')');
    process.exit(0);
  }
  const want = WHITE_FACE.flat().join('');

  // 1) a still face: nothing is read until Capture, then exactly one frame
  const still = await withCamera(vids.still, async page => {
    await page.waitForTimeout(1500);
    const live = await state(page);
    await page.screenshot({ path: path.join(os.tmpdir(), 'rubiks-static-live.png') });
    await page.click('#photo-shot');
    await page.waitForFunction(() => document.querySelectorAll('#photo-swatches button').length === 9,
      null, { timeout: 5000 });
    const shot = await state(page);
    await page.screenshot({ path: path.join(os.tmpdir(), 'rubiks-static-good.png') });
    await page.waitForTimeout(1200);
    const later = await state(page);
    return { live, shot, later };
  });

  // 2) the camera pointing at nothing: refused with a reason, Retake back to live
  const blank = await withCamera(vids.wall, async page => {
    await page.waitForTimeout(600);
    await page.click('#photo-shot');
    await page.waitForFunction(() => !document.getElementById('photo-retake').hidden, null, { timeout: 5000 });
    const shot = await state(page);
    await page.screenshot({ path: path.join(os.tmpdir(), 'rubiks-static-bad.png') });
    await page.click('#photo-retake-go');
    await page.waitForTimeout(300);
    const back = await state(page);
    return { shot, back };
  });

  // 3) a frame grabbed while the cube was moving: whichever face is frozen, it
  //    is not the one this step expects, so the centre check must catch it
  const moving = await withCamera(vids.moving, async page => {
    await page.waitForTimeout(900);
    await page.click('#photo-shot');
    await page.waitForFunction(() => !document.getElementById('photo-retake').hidden
      || document.querySelectorAll('#photo-swatches button').length === 9, null, { timeout: 5000 });
    await page.waitForTimeout(200);
    const shot = await state(page);
    // and Retake puts the live preview back, camera still running
    await page.click('#photo-retake-go');
    await page.waitForTimeout(300);
    const back = await state(page);
    return { shot, back };
  });

  const out = { still, blank, moving, want };
  const ok = still.live.decodes === 0 && still.live.swatches === 0 && still.live.faces === 0 &&
    !still.live.pending && !still.live.videoHidden && !still.live.shotHidden && !still.live.paused &&
    still.shot.decodes === 1 && still.shot.grid === want && still.shot.nextDisabled === false &&
    still.shot.canvasHidden === false && still.shot.videoHidden === true && still.shot.paused === true &&
    still.shot.shotHidden === true && /good/.test(still.shot.stage) &&
    still.later.decodes === 1 && still.later.grid === want &&
    blank.shot.decodes === 1 && blank.shot.retake && blank.shot.why.length > 10 &&
    blank.shot.canvasHidden === false && blank.shot.nextDisabled === true &&
    blank.back.decodes === 1 && blank.back.videoHidden === false && blank.back.canvasHidden === true &&
    blank.back.shotHidden === false && blank.back.retake === false && !blank.back.pending &&
    moving.shot.decodes === 1 && moving.shot.retake && moving.shot.why.length > 10 &&
    moving.back.decodes === 1 && moving.back.videoHidden === false && moving.back.retake === false &&
    !still.live.hasLoop && !still.errors.length && !blank.errors.length && !moving.errors.length;
  console.log(JSON.stringify({ ...out, ok }, null, 1));
  console.log(ok ? 'PASS' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
