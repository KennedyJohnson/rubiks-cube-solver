// The hosted site must load the precomputed tables from tables/*.bin.gz
// (fast) rather than rebuilding them with BFS. Serves the repo over http and
// checks load time + a real solve.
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
server.listen(0, async () => {
  const port = server.address().port;
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/index.html`);
  await page.waitForSelector('#go');
  const t0 = Date.now();
  await page.evaluate(() => window.__rubiks.ensureTables());
  await page.waitForFunction(() => window.__rubiks.tablesReady, null, { timeout: 30000 });
  const tableMs = Date.now() - t0;
  // the precomputed tables must have come over the wire, not from the BFS fallback
  const fetched = await page.evaluate(() =>
    performance.getEntriesByType('resource').some(e => e.name.endsWith('tables/pruneC.bin.gz')));
  const solved = await page.evaluate(() => {
    const sc = window.__rubiks.randomScramble(20);
    for (const m of sc) window.__rubiks.applyMoveInstant(m);
    const sol = window.__rubiks.solveCube();
    if (!sol) return false;
    for (const m of sol) window.__rubiks.applyMoveInstant(m);
    return window.__rubiks.isSolved();
  });
  console.log(JSON.stringify({ tableMs, fetched, solved, errors }));
  await browser.close();
  server.close();
  process.exit(tableMs < 3000 && fetched && solved && !errors.length ? 0 : 1);
});