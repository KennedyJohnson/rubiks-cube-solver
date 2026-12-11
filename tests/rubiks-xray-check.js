const { chromium } = require('/home/ken/.local/lib/node_modules/playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('file:///home/ken/Documents/Github/rubiks-cube-solver/index.html');
  await page.waitForSelector('#movepad button');
  const btns = await page.$$eval('#movepad button', bs => bs.map(b => b.textContent));
  const idx = n => btns.indexOf(n);
  const res = {};
  for (const name of ['R', "B'", 'U', 'D2', 'F']) {
    await page.hover(`#movepad button:nth-of-type(${idx(name) + 1})`);
    await page.waitForTimeout(300);
    res[name] = await page.evaluate(() => ({
      xray: document.querySelector('.cube').classList.contains('xray'),
      hl: document.querySelectorAll('.face.hl').length,
    }));
    if (name === "B'") await page.screenshot({ path: '/tmp/opencode/rubiks-xray-B.png', clip: { x: 380, y: 60, width: 520, height: 400 } });
    await page.mouse.move(50, 500);
    await page.waitForTimeout(250);
  }
  // drag to a view where B is visible, hover B again -> no xray
  await page.mouse.move(640, 240); await page.mouse.down();
  await page.mouse.move(940, 240, { steps: 10 }); await page.mouse.up();
  await page.waitForTimeout(200);
  await page.hover(`#movepad button:nth-of-type(${idx("B'") + 1})`);
  await page.waitForTimeout(300);
  res['B-after-drag'] = await page.evaluate(() => document.querySelector('.cube').classList.contains('xray'));
  console.log(JSON.stringify({ errors, res }, null, 1));
  await browser.close();
})();