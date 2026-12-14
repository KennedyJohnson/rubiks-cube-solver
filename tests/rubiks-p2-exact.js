// Phase 2 must be optimal inside the G2 subgroup: for random subgroup states
// reachable in a few moves, the solve length may not exceed the true distance.
// The gzip'd tables hold phase-1 data only, so the G2 distance comes from a
// breadth-first walk over the same move tables the page uses.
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
  await page.waitForSelector('#movepad button');
  await page.evaluate(() => window.__rubiks.ensureTables());
  await page.waitForFunction(() => window.__rubiks.tablesReady, null, { timeout: 120000 });
  const out = await page.evaluate(() => {
    const R = window.__rubiks;
    const T = R.p2Tables;
    const P2 = P2_MOVES;
    const key = (c, e, s) => (c * 40320 + e) * 24 + s;
    const dist = new Map([[key(0, 0, 0), 0]]);
    const moves = new Map();          // one G2 move per state, to rebuild a state
    let frontier = [[0, 0, 0]];
    const D = 6;
    for (let d = 1; d <= D; d++) {
      const next = [];
      for (const [c, e, s] of frontier) {
        for (let k = 0; k < P2.length; k++) {
          const st = [T.CT[k][c], T.ET[k][e], T.ST[k][s]], kk = key(...st);
          if (dist.has(kk)) continue;
          dist.set(kk, d);
          moves.set(kk, { parent: key(c, e, s), move: k });
          next.push(st);
        }
      }
      frontier = next;
    }
    // rebuild each sampled state on the cube from its BFS path, then solve it
    const reset = () => { for (const c of cubies) { c.pos = c.home.slice(); c.rot = identity(); applyTransform(c); } };
    const pathOf = (kk) => {
      const out = [];
      while (moves.has(kk)) { const m = moves.get(kk); out.push(P2[m.move]); kk = m.parent; }
      return out.reverse();
    };
    const bad = [];
    let checked = 0;
    const stride = Math.max(1, Math.floor(dist.size / 120));
    for (const [kk, d] of dist) {
      if (kk % stride) continue;
      const seq = pathOf(kk);
      reset();
      for (const m of seq) R.applyMoveInstant(GEN[m]);
      const sol = R.solveCube();
      checked++;
      if (!sol) { bad.push({ kk, d, sol: null }); continue; }
      for (const m of sol) R.applyMoveInstant(m);
      const ok = R.isSolved();
      if (!ok || sol.length > d) bad.push({ kk, d, len: sol.length, ok });
      reset();
    }
    return { g2states: dist.size, checked, bad: bad.slice(0, 5), badCount: bad.length };
  });
  console.log(JSON.stringify({ ...out, errors }));
  await browser.close();
  server.close();
  process.exit(out.badCount === 0 && errors.length === 0 ? 0 : 1);
});
