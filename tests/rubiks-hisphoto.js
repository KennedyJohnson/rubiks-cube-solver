const { chromium } = require('/home/ken/.local/lib/node_modules/playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 900, height: 900 } });
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto('file:///home/ken/Documents/Github/rubiks-cube-solver/index.html');
  await page.waitForSelector('#movepad button');
  await page.click('#photo');
  await page.setInputFiles('input[type=file]', '/home/ken/Documents/Github/rubiks-cube-solver/tests/fixtures/k-photo.png');
  await page.waitForSelector('#photoov:not([hidden])');
  const box = await page.locator('#photocanvas').boundingBox();
  // Ken's three faces, corners in photo pixels (photo is 726x553)
  const quads = [
    [[322,10],[258,100],[300,185],[350,148]],
    [[330,8],[398,42],[432,120],[352,150]],
    [[300,185],[352,150],[400,210],[345,265]],
  ];
  for (const q of quads) for (const [x, y] of q) {
    await page.mouse.click(box.x + box.width * x / 726, box.y + box.height * y / 553);
    await page.waitForTimeout(60);
  }
  await page.waitForSelector('#photoread:not([hidden])');
  await page.waitForTimeout(300);
  const reads = await page.evaluate(() => photoReadings.map(r => r.color + ' ' + r.grid.join(',')));
  await page.screenshot({ path: '/tmp/opencode/rubiks-hisphoto-panel.png', fullPage: true });
  await page.click('#photoread button');           // Solve this cube
  await page.waitForFunction(() => document.getElementById('photoov').hidden, null, { timeout: 10000 }).catch(() => {});
  await page.waitForFunction(() => /Solved|retry|couldn|not a valid/i.test(document.getElementById('status').textContent), null, { timeout: 180000 }).catch(() => {});
  console.log('after solve attempt:', await page.evaluate(() => document.getElementById('status').textContent));
  // Reset must restore the default view
  await page.click('#photocancel').catch(() => {});
  const before = await page.evaluate(() => { viewRX = 40; viewRY = 120; applyView(); return cubeEl.style.transform; });
  await page.click('#reset');
  const after = await page.evaluate(() => cubeEl.style.transform);
  console.log(JSON.stringify({ errs, reads, before, after, viewReset: after === 'rotateX(-24deg) rotateY(-32deg)' }));
  await browser.close();
})();
