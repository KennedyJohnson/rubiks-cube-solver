const { chromium } = require('../playwright.cjs');
const os = require('os');
const path = require('path');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await page.waitForSelector('#movepad button');
  const count = () => page.evaluate(() => document.querySelectorAll('.face.hl').length);
  const hover = async tok => {
    await page.locator('#movepad button', { hasText: new RegExp('^' + tok + '$') }).hover();
    return count();
  };
  // the whole layer lights up: 9 on the outward face + 12 around the sides
  const cR = await hover("R");
  await page.screenshot({ path: path.join(os.tmpdir(), 'rubiks-hover-R.png') });
  // every lit sticker must belong to a cubie in the turned layer
  const inLayer = (axis, layer) => page.evaluate(([a, l]) => {
    const owner = f => window.__rubiks.cubies.find(c => c.el.contains(f));
    const hl = [...document.querySelectorAll('.face.hl')];
    return { n: hl.length, ok: hl.length > 0 && hl.every(f => owner(f) && owner(f).pos[a] === l) };
  }, [axis, layer]);
  const rLayer = await inLayer(0, 1);
  const cU = await hover("U'");
  const uLayer = await inLayer(1, -1);
  await page.screenshot({ path: path.join(os.tmpdir(), 'rubiks-hover-U.png') });
  await page.mouse.move(640, 60);
  const cNone = await count();
  // after a turn, hover still highlights the right layer
  await page.evaluate(() => [...document.querySelectorAll('#movepad button')].find(b => b.textContent === 'R').click());
  await page.waitForFunction(() => !document.getElementById('reset').disabled, null, { timeout: 30000 });
  const cRafter = await hover("R2");
  const afterLayer = await inLayer(0, 1);
  // the flat net lights the same band
  await page.mouse.move(640, 60);
  await page.click('#flat');
  await page.waitForTimeout(200);
  await hover("R");
  const cNet = await page.evaluate(() => document.querySelectorAll('.net .nc.hl').length);
  await page.screenshot({ path: path.join(os.tmpdir(), 'rubiks-hover-flat.png') });
  await page.mouse.move(640, 60);
  const netNone = await page.evaluate(() => document.querySelectorAll('.net .nc.hl').length);
  await page.click('#flat');
  // every turn button shows an arrow inside the cube scene; leaving hides it
  const arrowBad = [];
  const nBtn = await page.locator('#movepad button').count();
  for (let i = 0; i < nBtn; i++) {
    await page.locator('#movepad button').nth(i).hover();
    await page.waitForTimeout(60);
    const bad = await page.evaluate(() => {
      const a = document.querySelector('.turnarrow');
      const s = document.getElementById('scene').getBoundingClientRect();
      const r = a.getBoundingClientRect();
      return !a.classList.contains('on') || r.width < 20 ||
        r.x < s.x - 4 || r.y < s.y - 4 || r.right > s.right + 4 || r.bottom > s.bottom + 4;
    });
    if (bad) arrowBad.push(i);
  }
  await page.mouse.move(640, 60);
  await page.waitForTimeout(60);
  const arrowHidden = await page.evaluate(() => !document.querySelector('.turnarrow').classList.contains('on'));
  console.log(JSON.stringify({ errors, cR, cU, cNone, cRafter, rLayer, uLayer, afterLayer, cNet, netNone, arrowBad, arrowHidden }));
  await browser.close();
  process.exit(errors.length === 0 && cR === 21 && cU === 21 && cNone === 0 && cRafter === 21 &&
    rLayer.ok && uLayer.ok && afterLayer.ok && cNet === 21 && netNone === 0 &&
    arrowBad.length === 0 && arrowHidden ? 0 : 1);
})();
