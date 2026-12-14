// Full flow through the real UI: open photo mode, feed six face photos, check
// the review net, press Solve, and check a solution appears on the move tape
// and the 3D cube ends solved. Also checks the camera path degrades to upload.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('/home/ken/.local/lib/node_modules/playwright');

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.gz': 'application/gzip' };
function serve() {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); res.end('no'); return;
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r({ server, port: server.address().port })));
}

const SYNTH = String.raw`
window.__synth = function(grid, o){
  const W = 400;
  const rgb = grid.map(h => [parseInt(h.slice(1,3),16), parseInt(h.slice(3,5),16), parseInt(h.slice(5,7),16)]);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = W;
  const ctx = cv.getContext('2d');
  ctx.fillStyle = '#101012'; ctx.fillRect(0,0,W,W);
  const gap = 0.04;
  for(let r=0;r<3;r++) for(let c=0;c<3;c++){
    const x0 = (c+gap)/3*W, x1 = (c+1-gap)/3*W;
    const y0 = (r+gap)/3*W, y1 = (r+1-gap)/3*W;
    const l = 1 - 0.12*((c+r)/4);
    const col = rgb[r*3+c].map(v => Math.max(0,Math.min(255, v*l*o.dim)));
    ctx.fillStyle = 'rgb('+col.map(v=>Math.round(v)).join(',')+')';
    ctx.fillRect(x0,y0,x1-x0,y1-y0);
  }
  return cv.toDataURL('image/png');
};
`;

(async () => {
  const { server, port } = await serve();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, reducedMotion: 'reduce' });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/index.html`);
  await page.waitForSelector('#movepad button');
  await page.evaluate(() => window.__rubiks.ensureTables());
  await page.waitForFunction(() => window.__rubiks.tablesReady, null, { timeout: 120000 });
  await page.addScriptTag({ content: SYNTH });

  // 1) no camera in this browser: a clear message, and upload still works
  await page.click('#photo-open');
  await page.click('#photo-cam');
  await page.waitForFunction(() => /camera/i.test(document.getElementById('photo-note').textContent), null, { timeout: 10000 });
  const cameraNote = await page.textContent('#photo-note');
  // ... a dropped file decodes too
  const dropped = await page.evaluate(() => {
    const white = getComputedStyle(document.documentElement).getPropertyValue('--c-w').trim();
    const url = window.__synth(Array(9).fill(white), { dim: 1 });
    const bytes = Uint8Array.from(atob(url.split(',')[1]), c => c.charCodeAt(0));
    const file = new File([bytes], 'drop.png', { type: 'image/png' });
    const dt = new DataTransfer();
    dt.items.add(file);
    document.getElementById('photo-stage').dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    return true;
  });
  await page.waitForFunction(() => document.querySelectorAll('#photo-swatches button').length === 9, null, { timeout: 10000 });
  const droppedGrid = await page.evaluate(() => [...document.querySelectorAll('#photo-swatches button')].map(b => b.dataset.c));
  await page.click('#photo-restart');
  await page.click('#photo-close');
  await page.click('#reset');

  // 2) a known scramble, six photos, review, solve
  const grids = await page.evaluate(() => {
    const R = window.__rubiks;
    let s = 2024;
    const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
    const names = ['R', 'L', 'U', 'D', 'F', 'B'];
    let prev = '';
    for (let i = 0; i < 20; i++) {
      let face;
      do { face = names[Math.floor(rnd() * 6)]; } while (face === prev);
      prev = face;
      R.applyMoveInstant(parseMove(face + (rnd() < 0.5 ? "'" : '')));
    }
    return R.photo.facelets();
  });
  const palette = await page.evaluate(() => {
    const s = getComputedStyle(document.documentElement);
    const out = {};
    for (const c of ['w', 'y', 'o', 'r', 'g', 'b']) out[c] = s.getPropertyValue('--c-' + c).trim();
    return out;
  });
  await page.click('#photo-open');
  const steps = await page.evaluate(() => window.__rubiks.photo.steps);
  for (const key of steps) {
    const url = await page.evaluate(([g, o]) => window.__synth(g, o), [grids[key].map(c => palette[c]), { dim: 0.95 }]);
    await page.setInputFiles('#photo-file', {
      name: 'face.png', mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1], 'base64'),
    });
    await page.waitForFunction(() => document.querySelectorAll('#photo-swatches button').length === 9, null, { timeout: 10000 });
    await page.click('#photo-next');
  }
  const review = await page.evaluate(() => ({
    cells: [...document.querySelectorAll('#view-net button, #review-net button')].map(b => b.dataset.c),
    visible: !document.getElementById('photo-review').hidden,
  }));
  const reviewGrids = {};
  steps.forEach((key, i) => { reviewGrids[key] = review.cells.slice(i * 9, i * 9 + 9); });
  const reviewWrong = Object.keys(grids).flatMap(k =>
    grids[k].map((c, i) => (reviewGrids[k][i] === c ? null : k + '#' + i)).filter(Boolean));

  const movesBefore = await page.$$eval('#tape span', els => els.length);
  await page.click('#photo-next');                    // "Solve ✔"
  await page.waitForFunction(() => /Solved/.test(document.getElementById('status').textContent), null, { timeout: 120000 });
  const status = await page.textContent('#status');
  const tape = await page.$$eval('#tape span', els => els.map(e => e.textContent));
  const solved = await page.evaluate(() => window.__rubiks.isSolved());
  const sheetHidden = await page.evaluate(() => document.getElementById('photo').hidden);
  const sheetVisibleAfter = !sheetHidden;

  const out = {
    errors, cameraNote, droppedGrid, movesBefore,
    reviewVisible: review.visible, reviewWrong, status, solved, sheetVisibleAfter,
    tapeMoves: tape.length, tapeSample: tape.slice(0, 6),
  };
  const ok = errors.length === 0 &&
    /camera/i.test(cameraNote) &&
    droppedGrid.length === 9 && new Set(droppedGrid).size === 1 && droppedGrid[0] === 'w' &&
    review.visible && reviewWrong.length === 0 && movesBefore === 0 &&
    solved && !sheetVisibleAfter && /Solved/.test(status) && /moves/.test(status) && tape.length > 0;
  console.log(JSON.stringify({ ...out, ok }, null, 1));
  console.log(ok ? 'PASS' : 'FAIL');
  await browser.close();
  server.close();
  process.exit(ok ? 0 : 1);
})();
