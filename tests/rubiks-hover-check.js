const { chromium } = require('/home/ken/.local/lib/node_modules/playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('file:///home/ken/Documents/Github/rubiks-cube-solver/index.html');
  await page.waitForSelector('#movepad button');
  const count = () => page.evaluate(() => document.querySelectorAll('.face.hl').length);
  const hover = async tok => {
    await page.locator('#movepad button', { hasText: new RegExp('^' + tok + '$') }).hover();
    return count();
  };
  const cR = await hover("R");
  await page.screenshot({ path: '/tmp/opencode/rubiks-hover-R.png' });
  const cU = await hover("U'");
  await page.screenshot({ path: '/tmp/opencode/rubiks-hover-U.png' });
  await page.mouse.move(640, 60);
  const cNone = await count();
  // after a turn, hover still highlights the right layer
  await page.evaluate(() => [...document.querySelectorAll('#movepad button')].find(b => b.textContent === 'R').click());
  await page.waitForFunction(() => !document.getElementById('reset').disabled, null, { timeout: 30000 });
  const cRafter = await hover("R2");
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
  console.log(JSON.stringify({ errors, cR, cU, cNone, cRafter, arrowBad, arrowHidden }));
  await browser.close();
  process.exit(errors.length === 0 && cR === 9 && cU === 9 && cNone === 0 && cRafter === 9 &&
    arrowBad.length === 0 && arrowHidden ? 0 : 1);
})();
