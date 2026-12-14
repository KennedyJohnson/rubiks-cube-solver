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
  const idle = () => page.waitForFunction(() => !document.getElementById('reset').disabled, null, { timeout: 30000 });
  const click = tok => page.evaluate(t => {
    const b = [...document.querySelectorAll('#movepad button')].find(x => x.textContent === t);
    b.click();
  }, tok);

  // scramble by hand
  for (const t of ["R", "U'", "F2", "L", "D'", "R2"]) { await click(t); await idle(); }
  const midStatus = await page.textContent('#status');
  const midSolved = await page.evaluate(() => window.__rubiks.isSolved());

  // solve from there
  await page.click('#solve');
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('Solved'), null, { timeout: 60000 });
  const solvedAfterSolve = await page.evaluate(() => window.__rubiks.isSolved());
  await page.screenshot({ path: path.join(os.tmpdir(), 'rubiks-manual.png') });

  // manual move then Reset
  await click("U"); await idle();
  await page.click('#reset');
  const resetSolved = await page.evaluate(() => window.__rubiks.isSolved());
  const resetStatus = await page.textContent('#status');

  // random scramble & solve still works
  await page.click('#go');
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('Solved'), null, { timeout: 60000 });
  const solvedAfterGo = await page.evaluate(() => window.__rubiks.isSolved());

  console.log(JSON.stringify({ errors, midStatus, midSolved, solvedAfterSolve, resetSolved, resetStatus, solvedAfterGo }));
  await browser.close();
  process.exit(errors.length === 0 && solvedAfterSolve && resetSolved && solvedAfterGo && !midSolved ? 0 : 1);
})();