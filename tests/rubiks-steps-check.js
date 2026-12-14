const { chromium } = require('../playwright.cjs');
const os = require('os');
const path = require('path');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 2 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await page.waitForSelector('#movepad button');

  // 1) hover highlight must land on stickered faces now
  await page.locator('#movepad button', { hasText: /^R$/ }).hover();
  const hl = await page.evaluate(() => [...document.querySelectorAll('.face.hl')].map(f => f.dataset.c || null));
  await page.screenshot({ path: path.join(os.tmpdir(), 'rubiks-steps-hover.png') });
  await page.mouse.move(640, 60);

  // 2) random scramble & solve: capture steps line mid-solve
  await page.click('#go');
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('Scrambl'), null, { timeout: 10000 });
  await page.waitForFunction(() => /moves left/.test(document.getElementById('steps').textContent), null, { timeout: 120000 });
  const midSteps = await page.textContent('#steps');
  await page.screenshot({ path: path.join(os.tmpdir(), 'rubiks-steps-mid.png') });
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('Solved'), null, { timeout: 120000 });
  const finStatus = await page.textContent('#status');
  const finSteps = await page.textContent('#steps');
  const solved = await page.evaluate(() => window.__rubiks.isSolved());

  // 3) manual turns + solve still fine, steps cleared on manual move
  await page.evaluate(() => [...document.querySelectorAll('#movepad button')].find(b => b.textContent === 'F2').click());
  await page.waitForFunction(() => !document.getElementById('reset').disabled, null, { timeout: 30000 });
  const stepsAfterManual = await page.textContent('#steps');
  await page.click('#solve');
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('Solved'), null, { timeout: 60000 });
  const solved2 = await page.evaluate(() => window.__rubiks.isSolved());

  console.log(JSON.stringify({ errors, hl, midSteps, finStatus, finSteps, solved, stepsAfterManual, solved2 }));
  const ok = errors.length === 0 && solved && solved2 && hl.length === 21 && hl.filter(c => c === 'r').length === 9 &&
    /moves left/.test(midSteps) && stepsAfterManual === '' && /54\/54/.test(finSteps);
  console.log(ok ? 'PASS' : 'FAIL');
  await browser.close();
  process.exit(ok ? 0 : 1);
})();