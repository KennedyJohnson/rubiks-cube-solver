// Real photos: three faces cropped out of one freely licensed photograph and
// rectified to a square (the crop the on-screen guide asks the user for), then
// run through the same colour classifier the page uses. The expected grids
// were read off the rectified crops.
//
// Fixtures: tests/fixtures/rubiks-face-{left,right,top}.jpg, cropped from
// "Rubiks cube by keqs" by Lars Karlsson (Wikimedia Commons, CC BY-SA 3.0,
// https://commons.wikimedia.org/wiki/File:Rubiks_cube_by_keqs.jpg), then
// rotated/scaled to 320x320. Share-alike applies to the crops.
const fs = require('fs');
const path = require('path');
const { chromium } = require('/home/ken/.local/lib/node_modules/playwright');

const DIR = path.join(__dirname, 'fixtures');
const FACES = [
  { file: 'rubiks-face-left.jpg', centre: 'r', rows: [['y', 'g', 'b'], ['o', 'r', 'g'], ['g', 'y', 'o']] },
  { file: 'rubiks-face-right.jpg', centre: 'g', rows: [['w', 'o', 'y'], ['r', 'g', 'w'], ['w', 'r', 'b']] },
  { file: 'rubiks-face-top.jpg', centre: 'y', rows: [['b', 'w', 'g'], ['w', 'y', 'r'], ['r', 'b', 'o']] },
];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await page.waitForSelector('#movepad button');

  const payload = FACES.map(f => ({
    ...f,
    dataURL: 'data:image/jpeg;base64,' + fs.readFileSync(path.join(DIR, f.file)).toString('base64'),
  }));

  const out = await page.evaluate(async list => {
    const P = window.__rubiks.photo;
    const load = url => new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = rej;
      im.src = url;
    });
    // sample every face once; cells are the raw medians the page works with
    const faces = [];
    for (const f of list) {
      const img = await load(f.dataURL);
      const cells = P.sample(P.square(img, 0));
      faces.push({ ...f, cells, expected: f.rows.flat() });
    }
    // (a) each photo on its own: only its own centre is a measured anchor,
    // which is exactly what the first scanned face gets
    const alone = faces.map(f => {
      const gains = P.gains(f.cells);
      const feats = P.features(f.cells, gains);
      const anchors = Object.assign({}, P.canon, { [f.centre]: feats[4] });
      const got = feats.map(x => P.nearest(x, anchors).color);
      return { file: f.file, got, wrong: got.map((c, i) => c === f.expected[i] ? null : i + ':' + c + '≠' + f.expected[i]).filter(Boolean) };
    });
    // (b) all three as one scan: one white balance over the 27 cells and three
    // measured centres, the way the review pass re-matches everything
    const all = faces.flatMap(f => f.cells);
    const gains = P.gains(all);
    const feats = faces.map(f => P.features(f.cells, gains));
    const anchors = Object.assign({}, P.canon);
    faces.forEach((f, i) => { anchors[f.centre] = feats[i][4]; });
    const together = faces.map((f, i) => {
      const got = feats[i].map(x => P.nearest(x, anchors).color);
      return { file: f.file, got, wrong: got.map((c, k) => c === f.expected[k] ? null : k + ':' + c + '≠' + f.expected[k]).filter(Boolean),
        margins: feats[i].map((x, k) => +P.nearest(x, anchors).margin.toFixed(3)) };
    });
    // what the crops look like to the sampler, for the record
    const sampled = faces.map(f => ({ file: f.file, centreRgb: f.cells[4], gains }));
    return { alone, together, sampled };
  }, payload);

  const wrongAlone = out.alone.reduce((n, r) => n + r.wrong.length, 0);
  const wrongTogether = out.together.reduce((n, r) => n + r.wrong.length, 0);
  const cells = FACES.length * 9;
  console.log(JSON.stringify({ errors, ...out,
    summary: { cells, wrongAlone, wrongTogether,
      correctAlone: cells - wrongAlone, correctTogether: cells - wrongTogether } }, null, 1));
  // a real face through a real lens has to come out right when the scan has a
  // white balance over the whole set; the single-photo case is reported, not
  // required, because it only knows one measured colour
  const ok = errors.length === 0 && wrongTogether === 0;
  console.log(ok ? 'PASS' : 'FAIL');
  await browser.close();
  process.exit(ok ? 0 : 1);
})();
