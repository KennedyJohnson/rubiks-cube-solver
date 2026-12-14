// The page solves in a Blob worker: the main thread never blocks for the
// search, the slider stays smooth, and a visitor who never touches the cube
// downloads no tables. Without workers the page must still solve
// synchronously, so that fallback is checked too.
const { chromium } = require('/home/ken/.local/lib/node_modules/playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const repo = path.join(__dirname, '..');
const TYPE = { '.html': 'text/html', '.gz': 'application/octet-stream' };
const server = http.createServer((req, res) => {
  const f = path.join(repo, req.url.split('?')[0]);
  fs.readFile(f, (e, buf) => {
    if (e) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPE[path.extname(f)] || 'text/plain' });
    res.end(buf);
  });
});
const tableBytes = page => page.evaluate(() =>
  performance.getEntriesByType('resource')
    .filter(e => e.name.indexOf('/tables/') >= 0)
    .reduce((a, e) => a + (e.transferSize || e.encodedBodySize), 0));
const tableHits = page => page.evaluate(() =>
  performance.getEntriesByType('resource').filter(e => e.name.indexOf('/tables/') >= 0).length);

server.listen(0, async () => {
  const port = server.address().port;
  const url = `http://127.0.0.1:${port}/index.html`;
  const browser = await chromium.launch();
  const errors = [];

  // ---- the worker path ----
  const ctx = await browser.newContext();
  const page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(url);
  await page.waitForSelector('#movepad button');
  await page.waitForTimeout(1500);
  const idleHits = await tableHits(page);

  // a pointer anywhere is the "user is interested" signal
  await page.evaluate(() => window.dispatchEvent(new PointerEvent('pointerdown')));
  await page.waitForFunction(() => window.__rubiks.tablesReady, null, { timeout: 60000 });
  const afterHits = await tableHits(page);
  const bytes = await tableBytes(page);
  const usingWorker = await page.evaluate(() => window.__rubiks.usingWorker);

  const solved = await page.evaluate(async () => {
    const R = window.__rubiks;
    // gap detector: a blocked main thread shows up as a late interval tick
    window.__maxGap = 0;
    let last = performance.now();
    const timer = setInterval(() => {
      const now = performance.now();
      window.__maxGap = Math.max(window.__maxGap, now - last);
      last = now;
    }, 50);
    for (const c of cubies) { c.pos = c.home.slice(); c.rot = identity(); applyTransform(c); }
    const sc = R.randomScramble(20);
    for (const m of sc) R.applyMoveInstant(m);
    const sol = await R.solveAsync();
    clearInterval(timer);
    if (!sol) return { ok: false, maxGap: window.__maxGap };
    for (const m of sol) R.applyMoveInstant(m);
    return { ok: R.isSolved(), len: sol.length, maxGap: window.__maxGap };
  });

  // the UI route (Solve button) must use the worker too
  await page.click('#reset');
  for (const t of ['R', 'U\'', 'F2']) {
    await page.evaluate(tok => {
      [...document.querySelectorAll('#movepad button')].find(x => x.textContent === tok).click();
    }, t);
    await page.waitForFunction(() => !document.getElementById('reset').disabled, null, { timeout: 30000 });
  }
  await page.click('#solve');
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('Solved'),
    null, { timeout: 60000 });
  const uiSolved = await page.evaluate(() => window.__rubiks.isSolved());
  await ctx.close();

  // ---- no workers: synchronous fallback ----
  const ctx2 = await browser.newContext();
  const page2 = await ctx2.newPage();
  page2.on('pageerror', e => errors.push('fallback: ' + String(e)));
  await page2.addInitScript(() => {
    try { Object.defineProperty(window, 'Worker', { value: undefined, configurable: true }); } catch (e) {}
  });
  await page2.goto(url);
  await page2.waitForSelector('#movepad button');
  await page2.evaluate(() => window.__rubiks.ensureTables());
  await page2.waitForFunction(() => window.__rubiks.tablesReady, null, { timeout: 60000 });
  const fallback = await page2.evaluate(() => {
    const R = window.__rubiks;
    const sc = R.randomScramble(20);
    for (const m of sc) R.applyMoveInstant(m);
    const sol = R.solveCube();
    if (!sol) return { ok: false };
    for (const m of sol) R.applyMoveInstant(m);
    return { ok: R.isSolved(), len: sol.length, worker: R.usingWorker };
  });
  await ctx2.close();

  const out = {
    idleHits, afterHits, bytes, usingWorker, solved, uiSolved, fallback,
    errors,
  };
  console.log(JSON.stringify(out));
  await browser.close();
  server.close();
  const ok = idleHits === 0 && afterHits >= 4 && bytes > 1e6 && usingWorker
    && solved.ok && solved.maxGap < 100 && uiSolved
    && fallback.ok && fallback.worker === false && errors.length === 0;
  process.exit(ok ? 0 : 1);
});
