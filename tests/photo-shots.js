// Ken's own phone shots, as a local regression set. The screenshots contain him
// and his room, so they are NOT in the repository: crop the guide square out of
// each screenshot (448x448 in every one of them) into one directory and run
//
//   node tests/photo-shots.js <dir>
//
// The fifth screenshot was taken while the app's own grid was drawn over the
// frozen frame, so the green lines are baked into the pixels; the copy used here
// has them inpainted out (see the README) or the fit is measured against a
// picture that already has a grid on it.
//
// For every shot it reports the grid, the method (affine square or four-corner
// quad), the seam gap (brightness on the 4 seam lines vs the 9 cell centres:
// near 1 = the lines run along the dark plastic) and whether the app calls the
// grid approximate. A wrong colour is only allowed when the app flagged it.
const fs = require('fs');
const path = require('path');
const { chromium } = require('/home/ken/.local/lib/node_modules/playwright');

const ROOT = process.env.RUBIKS_ROOT || path.join(__dirname, '..');
const dir = process.argv[2] || process.env.RUBIKS_SHOTS || '';
const want = ['w','y','g','r','w','r','y','y','r'];
const SHOTS = [
  { file: 'stage-n1.png',   note: 'cropped to the guide' },
  { file: 'stage-n2.png',   note: 'face fills about 70% of the guide', allow: [1], unsure: true },
  { file: 'stage-n3.png',   note: 'shifted right and up', unsureOnly: true },
  { file: 'stage-n4.png',   note: 'ceiling light on the top row', unsureOnly: true },
  { file: 'stage-n5-clean.png', note: 'the misaligned-grid report, grid lines inpainted out', unsureOnly: true },
];

async function seamGap(page, url) {
  return page.evaluate(async url => {
    const P = window.__rubiks.photo;
    P.session.faces = {}; P.session.step = 0;
    const img = await new Promise((res, rej) => {
      const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url;
    });
    const dec = P.decode(img, 0), bd = dec.bounds;
    if (!bd || !bd.map) return null;
    const at = (u, v) => { const p = bd.map(u, v); return [p[0], p[1]]; };
    const br = p => P.pix(dec.frame, p[0], p[1]);
    const seam = [], cell = [];
    for (const k of [-0.5, 0.5]) for (let n = 0; n <= 20; n++) {
      const t = -1.4 + n * 0.14;
      seam.push(br(at(k, t))); seam.push(br(at(t, k)));
    }
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) cell.push(br(at(i, j)));
    seam.sort((a, b) => a - b); cell.sort((a, b) => a - b);
    const s = seam[seam.length >> 1], c = cell[cell.length >> 1];
    return { gap: +((c - s) / Math.max(0.08, c)).toFixed(3), method: bd.method,
      ok: bd.ok, reason: bd.reason || null,
      approximate: !!bd.approximate,
      quad: bd.quad ? bd.quad.map(q => q.map(v => Math.round(v))) : null,
      grid: dec.grid.join(''), low: dec.low, centre: dec.centre.color,
      verdict: P.assess(dec).level };
  }, url);
}

(async () => {
  const have = dir ? SHOTS.filter(s => fs.existsSync(path.join(dir, s.file))) : [];
  if (!have.length) {
    console.log('SKIP: no phone shots found. Crop the guide square out of each');
    console.log('      screenshot into one directory and run `node tests/photo-shots.js <dir>`.');
    process.exit(0);
  }
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForSelector('#movepad button');

  const rows = [];
  for (const shot of have) {
    const url = 'data:image/png;base64,' + fs.readFileSync(path.join(dir, shot.file)).toString('base64');
    const r = await seamGap(page, url);
    const wrong = [];
    if (!r.ok) {
      if (!shot.refused && !shot.unsureOnly) wrong.push('refused');
    } else if (shot.unsureOnly) {
      // the grid is only approximate on these, so a confident answer would be
      // the failure: it has to ask for the corners or a retake
      if (r.verdict !== 'unsure') wrong.push('answered confidently on an approximate grid');
    } else {
      const got = r.grid.split('');
      for (let i = 0; i < 9; i++) {
        if (got[i] !== want[i] && !(shot.allow || []).includes(i)) wrong.push(i);
        if (got[i] !== want[i] && !r.low[i]) wrong.push(i + ' unflagged');
      }
    }
    if (shot.refused && r.ok) wrong.push('accepted a frame that should be refused');
    if (shot.unsure && r.verdict !== 'unsure') wrong.push('not asked to retake');
    rows.push({ file: shot.file, note: shot.note, ...r, wrong, pass: wrong.length === 0 });
  }
  const gaps = rows.filter(r => r.gap != null).map(r => r.gap);
  const out = { errors, rows,
    summary: { shots: rows.length, passed: rows.filter(r => r.pass).length,
      meanGap: +(gaps.reduce((a, b) => a + b, 0) / Math.max(1, gaps.length)).toFixed(3),
      approximate: rows.filter(r => r.approximate).length,
      methods: rows.reduce((m, r) => (m[r.method] = (m[r.method] || 0) + 1, m), {}) } };
  console.log(JSON.stringify(out, null, 1));
  const ok = errors.length === 0 && rows.every(r => r.pass) && rows.length === have.length;
  console.log(ok ? 'PASS' : 'FAIL');
  await browser.close();
  process.exit(ok ? 0 : 1);
})();
