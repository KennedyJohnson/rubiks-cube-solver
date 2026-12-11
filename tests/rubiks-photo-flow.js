const { chromium } = require('/home/ken/.local/lib/node_modules/playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('file:///home/ken/Documents/Github/rubiks-cube-solver/index.html');
  await page.waitForSelector('#movepad button');
  await page.click('#photo');
  await page.setInputFiles('input[type=file]', '/home/ken/Documents/Github/rubiks-cube-solver/tests/fixtures/rubiks-fakephoto.png');
  await page.waitForSelector('#photoov:not([hidden])');
  const box = await page.locator('#photocanvas').boundingBox();
  const quads = [
    [[66,66],[366,66],[366,366],[66,366]],
    [[346,66],[646,66],[646,366],[346,366]],
    [[626,66],[894,66],[894,366],[626,366]],
  ];
  for (const q of quads) for (const [x, y] of q) {
    await page.mouse.click(box.x + x, box.y + y);
    await page.waitForTimeout(60);
  }
  await page.waitForSelector('#photoread:not([hidden])');
  await page.screenshot({ path: '/tmp/opencode/rubiks-photo-read.png' });
  await page.click('text=Solve this cube');
  await page.waitForFunction(() => document.getElementById('photoov').hidden, null, { timeout: 10000 });
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('Solved'), null, { timeout: 120000 });
  const status = await page.textContent('#status');
  const steps = await page.textContent('#steps');
  const tapeChips = await page.evaluate(() => document.querySelectorAll('#tape span').length);
  const solved = await page.evaluate(() => window.__rubiks.isSolved());
  const moves = parseInt(status.match(/— (\d+) moves/)[1], 10);
  console.log(JSON.stringify({ errors, status, steps, tapeChips, solved, moves, tapeKept: tapeChips === moves }));
  await browser.close();
  process.exit(errors.length === 0 && solved && tapeChips === moves ? 0 : 1);
})();
