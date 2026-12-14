// Auto-capture from a live camera. Chromium's fake capture device plays a Y4M
// file as the webcam, so the whole path (getUserMedia -> decode -> settle ->
// capture) runs for real. Two streams: a steady face (must capture by itself
// with the right nine colours) and a flipping face (must never capture).
//
// Needs ffmpeg to turn the rendered faces into Y4M. Without the fake device the
// test skips with a message instead of failing.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync } = require('child_process');
const { chromium } = require('/home/ken/.local/lib/node_modules/playwright');

const ROOT = path.join(__dirname, '..');
const TMP = path.join(os.tmpdir(), 'rubiks-photo-auto');
const FLAGS = f => ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream',
                    '--use-file-for-fake-video-capture=' + f];

const PALETTE = { w: '#f7f9fb', y: '#ffd60a', o: '#ff8b00', r: '#e23127', g: '#21ba45', b: '#2e6fe8' };
const WHITE_FACE = [['w', 'y', 'g'], ['r', 'w', 'r'], ['y', 'y', 'r']];
const OTHER_FACE = [['b', 'o', 'b'], ['g', 'g', 'o'], ['o', 'g', 'b']];

const drawFace = String.raw`
window.__face = function(rows, palette){
  const W = 480, cv = document.createElement('canvas');
  cv.width = cv.height = W;
  const c = cv.getContext('2d');
  c.fillStyle = '#141416'; c.fillRect(0, 0, W, W);
  const gap = 0.05;
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
    c.fillStyle = palette[rows[j][i]];
    c.fillRect((i + gap) / 3 * W, (j + gap) / 3 * W, (1 - 2 * gap) / 3 * W, (1 - 2 * gap) / 3 * W);
  }
  return cv.toDataURL('image/png');
};`;

async function buildVideos() {
  fs.mkdirSync(TMP, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.addScriptTag({ content: drawFace });
  const png = async rows => Buffer.from((await page.evaluate(
    ([r, p]) => window.__face(r, p), [rows, PALETTE])).split(',')[1], 'base64');
  fs.writeFileSync(path.join(TMP, 'white.png'), await png(WHITE_FACE));
  fs.writeFileSync(path.join(TMP, 'other.png'), await png(OTHER_FACE));
  await browser.close();

  const ff = (args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args], { cwd: TMP });
  ff(['-loop', '1', '-i', 'white.png', '-t', '4', '-r', '15', '-s', '480x480', '-pix_fmt', 'yuv420p', 'still.y4m']);
  fs.mkdirSync(path.join(TMP, 'mv'), { recursive: true });
  for (let i = 0; i < 60; i++) {
    fs.copyFileSync(path.join(TMP, (i / 6 | 0) % 2 ? 'other.png' : 'white.png'),
      path.join(TMP, 'mv', 'f' + String(i).padStart(3, '0') + '.png'));
  }
  ff(['-framerate', '15', '-i', 'mv/f%03d.png', '-pix_fmt', 'yuv420p', '-s', '480x480', 'moving.y4m']);
  return { still: path.join(TMP, 'still.y4m'), moving: path.join(TMP, 'moving.y4m') };
}

async function runVideo(file, body) {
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
  return {
    step: S.step,
    live: document.getElementById('photo-live').textContent,
    liveHidden: document.getElementById('photo-live').hidden,
    hasFace: !!S.faces[window.__rubiks.photo.steps[S.step]],
    pending: S.pending ? S.pending.verdict : null,
    faces: Object.keys(S.faces).length,
    grid: [...document.querySelectorAll('#photo-swatches button')].map(b => b.dataset.c),
    nextDisabled: document.getElementById('photo-next').disabled,
  };
});

(async () => {
  let videos;
  try {
    videos = await buildVideos();
  } catch (e) {
    console.log('SKIP: no ffmpeg to build the Y4M streams (' + e.message + ')');
    process.exit(0);
  }
  const want = WHITE_FACE.flat().join('');

  // 1) a steady face captures itself, with the right grid, and the sheet moves on
  const still = await runVideo(videos.still, async page => {
    let st = null;
    const t0 = Date.now();
    while (Date.now() - t0 < 8000) {
      st = await state(page);
      if (st.hasFace) break;
      await page.waitForTimeout(100);
    }
    const captured = st && st.hasFace;
    const autoGrid = st ? st.grid.join('') : '';
    const liveAfter = st ? st.live : '';
    await page.screenshot({ path: '/tmp/opencode/rubiks-auto-captured.png' });
    await page.click('#photo-next');
    await page.waitForTimeout(1600);      // the video still shows the white face
    const after = await state(page);
    return { captured, autoGrid, liveAfter, after: { step: after.step, hasFace: after.hasFace, pending: !!after.pending, nextDisabled: after.nextDisabled } };
  });

  // 2) the same face, captured by hand, still works
  const manual = await runVideo(videos.still, async page => {
    await page.waitForTimeout(400);
    await page.click('#photo-shot');
    await page.waitForFunction(() => document.querySelectorAll('#photo-swatches button').length === 9, null, { timeout: 5000 });
    const st = await state(page);
    return { grid: st.grid.join(''), hasFace: st.hasFace };
  });

  // 3) a face that keeps changing never captures
  const moving = await runVideo(videos.moving, async page => {
    await page.waitForTimeout(3500);
    const st = await state(page);
    await page.screenshot({ path: '/tmp/opencode/rubiks-auto-moving.png' });
    return { hasFace: st.hasFace, pending: !!st.pending, grid: st.grid.join(''), live: st.live, liveHidden: st.liveHidden };
  });

  const out = { videos, still, manual, moving };
  const ok = still.captured && still.autoGrid === want && still.after.step === 1 &&
    still.after.hasFace === false && still.after.pending === false &&
    /Captured/.test(still.liveAfter) &&
    manual.hasFace && manual.grid === want &&
    !moving.hasFace && !moving.pending && moving.grid === '' && !moving.liveHidden &&
    still.errors.length === 0 && manual.errors.length === 0 && moving.errors.length === 0;
  console.log(JSON.stringify({ ...out, want, ok }, null, 1));
  console.log(ok ? 'PASS' : 'FAIL');
  process.exit(ok ? 0 : 1);
})();
