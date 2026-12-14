// Real photos in the wild. The manifest (tests/photo-online.json) holds faces I
// labelled by hand plus the four local phone shots from the bug report; the
// images are NOT in the repository, so the test skips with a message when they
// are missing.
//
//   node tests/photo-online.js <image-dir>
//
// With an extra argument, or when the directory holds an `index.json` from the
// downloader, the test also reports how many photos in a larger corpus let a
// face be found at all (no labels needed for that part).
const fs = require('fs');
const path = require('path');
const { chromium } = require('/home/ken/.local/lib/node_modules/playwright');

const ROOT = path.join(__dirname, '..');
const dir = process.argv[2] || process.env.RUBIKS_PHOTOS || '';
const manifest = JSON.parse(fs.readFileSync(path.join(__dirname, 'photo-online.json'), 'utf8'));

const COLOURS = ['w', 'y', 'o', 'r', 'g', 'b'];

(async () => {
  const have = manifest.faces.filter(f => dir && fs.existsSync(path.join(dir, f.file)));
  if (!have.length) {
    console.log('SKIP: no photos found. Download the ones listed in tests/photo-online.json');
    console.log('      and run `node tests/photo-online.js <dir>` (images are not committed).');
    process.exit(0);
  }
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('file://' + path.join(ROOT, 'index.html'));
  await page.waitForSelector('#movepad button');

  const rows = [];
  for (const f of have) {
    const url = 'data:image/jpeg;base64,' + fs.readFileSync(path.join(dir, f.file)).toString('base64');
    const got = await page.evaluate(async url => {
      const P = window.__rubiks.photo;
      const img = await new Promise((res, rej) => {
        const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url;
      });
      // which face is this? the centre says so; then decode with that face's
      // colour as the known centre, the way the guided scan does
      P.session.faces = {};
      P.session.step = 0;
      let dec = P.decode(img, 0);
      const centre = P.nearestHue(dec.cells[4]).color;
      P.session.step = P.steps.indexOf(P.steps.find(k => window.__rubiks.photo.targets[k] === centre));
      dec = P.decode(img, 0);
      return { ok: dec.bounds.ok, reason: dec.bounds.reason || null, size: +dec.bounds.size.toFixed(2),
        score: +dec.bounds.score.toFixed(2), grid: dec.grid, low: dec.low,
        doubt: dec.low.map((l, i) => (l ? dec.doubts[i] || 'close' : '')),
        verdict: P.assess(dec), centre };
    }, url);
    const want = f.rows.flat();
    const unsure = f.uncertain || [];
    const wrong = got.grid.map((g, i) => (g === want[i] || unsure.includes(i) ? null : i)).filter(i => i !== null);
    const allow = f.allow || [];
    const exact = got.ok && wrong.length === 0;
    const okAllowed = got.ok && wrong.every(i => allow.includes(i));
    const refused = !got.ok;
    const level = got.verdict.level;
    let pass;
    if (f.expect === 'unsure' || f.expect === 'retake')
      pass = level !== 'ok';        // refused or unsure: it must not answer
    else if (f.expect === 'exact-or-unsure') pass = exact || (okAllowed && level === 'unsure');
    else pass = exact;
    rows.push({ file: f.file, title: f.title, expect: f.expect, detected: got.ok,
      reason: got.reason, size: got.size, score: got.score, centre: got.centre,
      grid: got.grid.join(''), want: want.join(''), wrong, flagged: got.low.filter(Boolean).length,
      verdict: level, why: got.verdict.message || '', pass });
  }

  // the wider corpus: no labels, only "was a face found at all". The list
  // comes from the manifest, or from an index.json a downloader left behind.
  let corpus = null;
  {
    const listed = (manifest.corpus || []).filter(x => x.file);
    const indexPath = path.join(dir, 'index.json');
    const index = listed.length ? listed
      : (fs.existsSync(indexPath) ? JSON.parse(fs.readFileSync(indexPath, 'utf8')).filter(x => x.file) : []);
    if (index.length) {
      const stats = { images: 0, detected: 0, refused: 0, reasons: {}, noFile: 0 };
      for (const it of index) {
        const p = path.join(dir, it.file);
        if (!fs.existsSync(p)) { stats.noFile++; continue; }
        const url = 'data:image/jpeg;base64,' + fs.readFileSync(p).toString('base64');
        const r = await page.evaluate(async url => {
          const P = window.__rubiks.photo;
          const img = await new Promise((res, rej) => {
            const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url;
          });
          P.session.faces = {}; P.session.step = 0;
          const dec = P.decode(img, 0);
          return { ok: dec.bounds.ok, reason: dec.bounds.reason || null, method: dec.bounds.method,
                   size: +dec.bounds.size.toFixed(2) };
        }, url);
        stats.images++;
        if (r.ok) stats.detected++;
        else { stats.refused++; stats.reasons[r.reason] = (stats.reasons[r.reason] || 0) + 1; }
        if (r.method === 'quad') stats.quad = (stats.quad || 0) + 1;
      }
      corpus = stats;
    }
  }

  const cells = rows.length * 9;
  const cellRight = rows.reduce((n, r) => n + 9 - r.wrong.length, 0);
  const facesRight = rows.filter(r => r.wrong.length === 0).length;
  const confusion = {};
  for (const r of rows) {
    const want = r.want, got = r.grid;
    for (let i = 0; i < 9; i++) if (got[i] !== want[i]) {
      const k = COLOURS.indexOf(want[i]) >= 0 ? want[i] + '→' + got[i] : '';
      if (k) confusion[k] = (confusion[k] || 0) + 1;
    }
  }
  const failed = rows.filter(r => !r.pass);
  console.log(JSON.stringify({ errors, rows, corpus,
    summary: { faces: rows.length, facesRight, cells, cellRight,
               cellAccuracy: +(cellRight / cells).toFixed(3), confusion } }, null, 1));
  const ok = errors.length === 0 && failed.length === 0;
  console.log(ok ? 'PASS' : 'FAIL');
  await browser.close();
  process.exit(ok ? 0 : 1);
})();
