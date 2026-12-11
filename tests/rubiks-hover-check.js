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
  console.log(JSON.stringify({ errors, cR, cU, cNone, cRafter }));
  await browser.close();
  process.exit(errors.length === 0 && cR === 9 && cU === 9 && cNone === 0 && cRafter === 9 ? 0 : 1);
})();
