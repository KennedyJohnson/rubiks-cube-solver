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
  // manual moves first: tape should be labelled scramble
  for (const t of ['R2', "U'", 'F2']) await page.click(`#movepad button:text-is("${t}")`);
  const manualTape = await page.evaluate(() => [...document.querySelectorAll('#tape span')].map(s => s.textContent).join('|'));
  await page.click('#solve');
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('Solved'), null, { timeout: 120000 });
  const tape = await page.evaluate(() => [...document.querySelectorAll('#tape span')].map(s => (s.className === 'lbl' ? '[' + s.textContent + ']' : s.textContent)).join(' '));
  const labels = await page.evaluate(() => [...document.querySelectorAll('#tape span.lbl')].map(s => s.textContent));
  await page.screenshot({ path: path.join(os.tmpdir(), 'rubiks-sections.png'), clip: { x: 0, y: 560, width: 1280, height: 340 } });
  console.log(JSON.stringify({ errors, manualTape, labels, tape: tape.slice(0, 400) }));
  await browser.close();
  // labels read "scramble · 3" / "solve · 3": check the section names and counts
  process.exit(errors.length === 0 && labels.length === 2 && /^scramble · 3$/.test(labels[0]) &&
    /^solve · \d+$/.test(labels[1]) ? 0 : 1);
})();
