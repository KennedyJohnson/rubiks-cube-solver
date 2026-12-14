// The twist x flip pruning table must never overestimate the distance to the
// G2 subgroup (or the solver would skip the shortest answers). It is built by a
// BFS over the orientation coordinates, so it is exact for that projection;
// here we check the two properties the search relies on: the bound moves by at
// most one per turn, and it never exceeds a known solution length.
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
    const h = () => { const v = R.h1(); return Math.max(v.pC, v.pE, v.pF); };
    const reset = () => { for (const c of cubies) { c.pos = c.home.slice(); c.rot = identity(); applyTransform(c); } };
    const jumps = [];
    // 1. one turn changes the bound by at most one
    for (let t = 0; t < 1500; t++) {
      reset();
      for (const m of R.randomScramble(1 + Math.floor(Math.random() * 10))) R.applyMoveInstant(m);
      const h0 = h();
      for (const g of GEN) {
        R.applyMoveInstant(g);
        const h1 = h();
        if (Math.abs(h1 - h0) > 1) jumps.push({ from: h0, to: h1, move: g.label });
        R.applyMoveInstant({ ...g, angle: -g.angle });
      }
      if (jumps.length > 4) break;
    }
    // 2. the bound never exceeds a solid solution: the scramble itself
    const bad = [];
    let worstGap = 0;
    for (let t = 0; t < 40; t++) {
      reset();
      const sc = R.randomScramble(20);
      for (const m of sc) R.applyMoveInstant(m);
      const bound = h();
      if (bound > sc.length) bad.push({ kind: 'scramble', bound, len: sc.length });
      const sol = R.solveCube();
      if (!sol) { bad.push({ kind: 'null' }); reset(); continue; }
      if (R.h1().pF > sol.length) bad.push({ kind: 'solution', len: sol.length });
      for (const m of sol) R.applyMoveInstant(m);
      if (!R.isSolved()) bad.push({ kind: 'not-solved', len: sol.length });
      worstGap = Math.max(worstGap, sol.length - bound);
      reset();
    }
    const t = R.tables;
    return {
      size: t.pruneF.length,
      maxValue: t.pruneF.reduce((m, v) => v > m ? v : m, 0),
      jumps, bad, worstGap,
      solvedBound: (() => { reset(); return h(); })(),
    };
  });
  console.log(JSON.stringify({ ...out, jumps: out.jumps.slice(0, 4), bad: out.bad.slice(0, 4), errors }));
  await browser.close();
  server.close();
  const ok = out.size === 2187 * 2048 && out.jumps.length === 0 && out.bad.length === 0
    && out.solvedBound === 0 && errors.length === 0;
  process.exit(ok ? 0 : 1);
});
