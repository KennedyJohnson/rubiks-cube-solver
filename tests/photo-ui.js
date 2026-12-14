// The photo sheet's own behaviour: the colour picker, the "redo one face" path
// from the review screen, the retake prompt for a frame the app is not sure
// about, and a refused frame with no face in it.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('../playwright.cjs');

const ROOT = path.join(__dirname, '..');
const FACE = [['w','y','g'],['r','w','r'],['y','y','r']];
// a face for every step: the centre has to be the colour of that face
const faceFor = c => [[c,'w','g'],['r',c,'b'],['y','o',c]];
const STEP_COLOURS = ['w','o','g','r','b','y'];

const SYNTH = String.raw`
window.__face = function(rows, palette, o){
  o = o || {};
  const W = 420, cv = document.createElement('canvas');
  cv.width = cv.height = W;
  const c = cv.getContext('2d');
  if (o.quad) {
    const q = o.quad.map(([x, y]) => [x * W, y * W]);
    const src = [[0, 0], [1, 0], [1, 1], [0, 1]];
    const A = [], b = [];
    for (let k = 0; k < 4; k++) {
      const [x, y] = src[k], [X, Y] = q[k];
      A.push([x, y, 1, 0, 0, 0, -X * x, -X * y]); b.push(X);
      A.push([0, 0, 0, x, y, 1, -Y * x, -Y * y]); b.push(Y);
    }
    const x = (() => {
      const n = 8, M = A.map((r, i) => r.concat([b[i]]));
      for (let i = 0; i < n; i++) {
        let p = i;
        for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
        [M[i], M[p]] = [M[p], M[i]];
        const d = M[i][i] || 1e-9;
        for (let r = i + 1; r < n; r++) {
          const f = M[r][i] / d;
          for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c];
        }
      }
      const out = new Array(n).fill(0);
      for (let i = n - 1; i >= 0; i--) {
        let sum = M[i][n];
        for (let c = i + 1; c < n; c++) sum -= M[i][c] * out[c];
        out[i] = sum / (M[i][i] || 1e-9);
      }
      return out;
    })();
    const map = ([u, v]) => {
      const d = x[6] * u + x[7] * v + 1;
      return [(x[0] * u + x[1] * v + x[2]) / d, (x[3] * u + x[4] * v + x[5]) / d];
    };
    c.fillStyle = '#121214'; c.fillRect(0, 0, W, W);
    const gap = 0.05;
    for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
      const pts = [[(i + gap) / 3, (j + gap) / 3], [(i + 1 - gap) / 3, (j + gap) / 3],
                   [(i + 1 - gap) / 3, (j + 1 - gap) / 3], [(i + gap) / 3, (j + 1 - gap) / 3]]
        .map(p => map(p));
      c.beginPath();
      pts.forEach((p, k) => (k ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1])));
      c.closePath();
      c.fillStyle = palette[rows[j][i]];
      c.fill();
    }
    return cv.toDataURL('image/png');
  }
  if (o.wall) {
    const g = c.createLinearGradient(0,0,0,W);
    g.addColorStop(0,'#9a9da3'); g.addColorStop(1,'#7b7e85');
    c.fillStyle = g; c.fillRect(0,0,W,W);
    return cv.toDataURL('image/png');
  }
  c.fillStyle = '#141416'; c.fillRect(0,0,W,W);
  const gap = 0.05;
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
    c.fillStyle = palette[rows[j][i]];
    c.fillRect((i+gap)/3*W, (j+gap)/3*W, (1-2*gap)/3*W, (1-2*gap)/3*W);
  }
  if (o.dim) { c.fillStyle = 'rgba(0,0,0,'+o.dim+')'; c.fillRect(0,0,W,W); }
  return cv.toDataURL('image/png');
};`;

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 375, height: 812 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForSelector('#movepad button');
  await page.addScriptTag({ content: SYNTH });
  const palette = await page.evaluate(() => {
    const s = getComputedStyle(document.documentElement);
    const out = {};
    for (const c of ['w','y','o','r','g','b']) out[c] = s.getPropertyValue('--c-' + c).trim();
    return out;
  });
  const png = async (rows, opts) => {
    opts = opts || {};
    // a red/orange blend is close enough to neither colour to be a real doubt
    const pal = opts.mixOrange ? Object.assign({}, palette, { o: '#ee5a14' }) : palette;
    const url = await page.evaluate(([r, p, o]) => window.__face(r, p, o), [rows, pal, opts]);
    return Buffer.from(url.split(',')[1], 'base64');
  };
  const upload = async (rows, opts) => {
    await page.setInputFiles('#photo-file', { name: 'f.png', mimeType: 'image/png', buffer: await png(rows, opts) });
    await page.waitForFunction(() => {
      const S = window.__rubiks.photo.session;
      return !!S.faces[window.__rubiks.photo.steps[S.step]] || !!S.pending;
    }, null, { timeout: 5000 });
  };
  const state = () => page.evaluate(() => {
    const S = window.__rubiks.photo.session;
    return { step: S.step, faces: Object.keys(S.faces),
      pending: S.pending ? S.pending.verdict : null,
      retake: !document.getElementById('photo-retake').hidden,
      why: document.getElementById('photo-retake-why').textContent,
      useAnyway: !document.getElementById('photo-use-anyway').hidden,
      next: document.getElementById('photo-next').disabled,
      swatches: [...document.querySelectorAll('#photo-swatches button')].map(b => b.dataset.c),
      low: [...document.querySelectorAll('#photo-swatches button')].map(b => b.classList.contains('low')),
      note: document.getElementById('photo-note').textContent };
  });

  await page.click('#photo-open');

  // 1) a clean face is accepted with no prompt, and the "tap a square" hint is visible
  await upload(FACE);
  const clean = await state();
  const tapHint = await page.textContent('#photo-tap');
  const tapVisible = await page.isVisible('#photo-tap');

  // 2) the picker: six labelled choices, no layout shift, picks and closes
  const before = await page.evaluate(() => ({
    scroll: document.documentElement.scrollWidth,
    card: document.querySelector('.photo-card').getBoundingClientRect().toJSON(),
  }));
  await page.click('#photo-swatches button:nth-child(1)');
  const pickerOpen = await page.evaluate(() => {
    const el = document.getElementById('photo-picker');
    const r = el.getBoundingClientRect();
    return { open: !el.hidden, w: Math.round(r.width), h: Math.round(r.height),
      inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
      labels: [...el.querySelectorAll('.pk span')].map(s => s.textContent),
      focused: document.activeElement ? document.activeElement.className : '',
      scroll: document.documentElement.scrollWidth,
      card: document.querySelector('.photo-card').getBoundingClientRect().toJSON() };
  });
  await page.keyboard.press('Escape');
  const pickerClosed = await page.evaluate(() => document.getElementById('photo-picker').hidden);
  await page.click('#photo-swatches button:nth-child(1)');
  await page.click('#photo-picker-grid .pk[data-c="o"]');
  const afterPick = await state();
  const pickerClosedAfter = await page.evaluate(() => document.getElementById('photo-picker').hidden);

  // 3) fill the rest of the scan, then jump back from the review to one face
  await page.click('#photo-next');
  for (let i = 1; i < 6; i++) { await upload(faceFor(STEP_COLOURS[i])); await page.click('#photo-next'); }
  const review = await page.evaluate(() => ({
    shown: !document.getElementById('photo-review').hidden,
    chips: [...document.querySelectorAll('#photo-faces .fchip')].map(c => c.textContent),
    tap: document.querySelector('#photo-review .photo-tap').textContent,
  }));
  await page.click('#photo-faces .fchip:nth-child(3)');     // Front
  const jumped = await state();
  const otherFive = jumped.faces.filter(k => k !== '2,1');
  await page.click('#photo-redo');
  const redone = await state();
  const kept = await page.evaluate(() => window.__rubiks.photo.session.faces);
  const jumpBackOk = jumped.step === 2 && otherFive.length === 5 && redone.pending === null;

  // 4) a frame the app is not sure about: retake prompt, then "use anyway"
  const stepColour = STEP_COLOURS[await page.evaluate(() => window.__rubiks.photo.session.step)];
  // a face whose top row is chromatic under a strong ceiling light: the sticker
  // colours wash out, which the app must notice rather than answer confidently
  const doubtFace = c => [[c, 'y', 'r'], ['g', c, 'b'], ['o', 'y', 'o']];
  await page.setInputFiles('#photo-file', { name: 'f.png', mimeType: 'image/png',
    buffer: await png(doubtFace(stepColour), { mixOrange: true }) });
  await page.waitForFunction(() => { const S = window.__rubiks.photo.session;
    return !!S.pending || !!S.faces[window.__rubiks.photo.steps[S.step]]; }, null, { timeout: 5000 });
  const unsure = await state();
  let useAnyway = null;
  const prompt = await state();
  await page.screenshot({ path: path.join(os.tmpdir(), 'rubiks-retake.png') });
  if (prompt.useAnyway) {
    await page.click('#photo-use-anyway');
    useAnyway = await state();
  }

  // 5) a wall: refused, no swatches, Next stays disabled
  await page.click('#photo-redo');
  await page.setInputFiles('#photo-file', { name: 'wall.png', mimeType: 'image/png', buffer: await png(FACE, { wall: true }) });
  await page.waitForFunction(() => !document.getElementById('photo-retake').hidden, null, { timeout: 5000 });
  const wall = await state();

  // 6) manual adjust: drag a corner off the face, then put it back
  await page.click('#photo-redo');
  await page.setInputFiles('#photo-file', { name: 'q.png', mimeType: 'image/png', buffer: await png(FACE) });
  await page.waitForFunction(() => { const S = window.__rubiks.photo.session;
    return !!S.pending || !!S.faces[window.__rubiks.photo.steps[S.step]]; }, null, { timeout: 5000 });
  const readFace = () => page.evaluate(() => {
    const S = window.__rubiks.photo.session;
    const r = S.faces[window.__rubiks.photo.steps[S.step]] || (S.pending && S.pending.dec);
    return { grid: r.grid.join(''), method: r.bounds.method,
      gap: r.bounds.seam ? +r.bounds.seam.gap.toFixed(3) : null,
      quad: r.bounds.quad ? r.bounds.quad.map(q => q.map(v => Math.round(v))) : null };
  });
  const beforeAdjust = await readFace();
  await page.click('#photo-adjust-btn');
  const adjustMode = await page.evaluate(() => ({
    shown: !document.getElementById('photo-adjust').hidden,
    handles: document.querySelectorAll('.photo-adjust .ph').length,
    label: document.getElementById('photo-adjust-btn').textContent,
    corners: [...document.querySelectorAll('.photo-adjust .ph')].map(h => [h.style.left, h.style.top]),
  }));
  // drive the handles the way a finger would: down on the handle, move, up
  const dragHandle = (k, u, v) => page.evaluate(([k, u, v]) => {
    const h = document.querySelectorAll('.photo-adjust .ph')[k];
    const r = document.getElementById('photo-stage').getBoundingClientRect();
    const S = 384;
    const opts = { bubbles: true, cancelable: true, pointerId: 7,
      clientX: r.left + u / S * r.width, clientY: r.top + v / S * r.height };
    h.dispatchEvent(new PointerEvent('pointerdown', opts));
    h.dispatchEvent(new PointerEvent('pointermove', opts));
    h.dispatchEvent(new PointerEvent('pointerup', opts));
  }, [k, u, v]);
  await dragHandle(1, 0.62 * 384, 0.30 * 384);         // deliberately inside the face
  const offQ = await readFace();
  await dragHandle(1, beforeAdjust.quad ? beforeAdjust.quad[1][0] : 372,
                      beforeAdjust.quad ? beforeAdjust.quad[1][1] : 4);   // back again
  const backQ = await readFace();
  await page.click('#photo-adjust-reset');
  await page.waitForTimeout(200);
  const afterReset = await readFace();
  await page.click('#photo-adjust-done');

  const out = { errors, clean, tapHint, tapVisible, pickerOpen, pickerClosed, afterPick,
    beforeAdjust, adjustMode, offQ, backQ, afterReset,
    pickerClosedAfter, before, review, jumped, redone, keptFaces: Object.keys(kept), jumpBackOk,
    prompt: { retake: prompt.retake, why: prompt.why, useAnyway: prompt.useAnyway, next: prompt.next },
    useAnyway, wall: { retake: wall.retake, why: wall.why, swatches: wall.swatches.length, next: wall.next } };

  const ok = errors.length === 0 &&
    clean.next === false && !clean.retake &&
    tapVisible && /Tap any square/.test(tapHint) &&
    pickerOpen.open && pickerOpen.w <= 375 && pickerOpen.inside && pickerOpen.labels.join(',') === 'white,yellow,red,green,blue,orange' &&
    pickerOpen.scroll === before.scroll && Math.abs(pickerOpen.card.height - before.card.height) < 1 &&
    pickerClosed && pickerClosedAfter && afterPick.swatches[0] === 'o' &&
    review.shown && review.chips.length === 6 && /Tap any square/.test(review.tap) &&
    jumpBackOk && redone.faces.length === 5 &&
    prompt.retake && prompt.why.length > 10 && prompt.next === true &&
    (!useAnyway || (useAnyway.swatches.length === 9 && useAnyway.next === false)) &&
    wall.retake && wall.swatches.length === 0 && wall.next === true &&
    adjustMode.shown && adjustMode.handles === 4 && /Done/.test(adjustMode.label) &&
    beforeAdjust.method !== 'manual' && beforeAdjust.grid.length === 9 && beforeAdjust.gap > 0.3 &&
    offQ.method === 'manual' && offQ.gap < beforeAdjust.gap &&
    backQ.method === 'manual' && backQ.grid === beforeAdjust.grid && backQ.gap > beforeAdjust.gap - 0.05 &&
    afterReset.method !== 'manual' && afterReset.grid === beforeAdjust.grid;
  console.log(JSON.stringify({ ...out, ok }, null, 1));
  console.log(ok ? 'PASS' : 'FAIL');
  await browser.close();
  process.exit(ok ? 0 : 1);
})();
