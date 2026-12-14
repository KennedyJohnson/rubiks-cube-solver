// Round-trip: scramble the live cube, read its six 3x3 face grids, rebuild the
// state from those grids alone, and check it is the same state (same pieces,
// same rotations). Then solve it and check the cube really ends solved.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('/home/ken/.local/lib/node_modules/playwright');

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.gz': 'application/gzip' };
function serve() {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); res.end('no'); return;
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r({ server, port: server.address().port })));
}

(async () => {
  const { server, port } = await serve();
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/index.html`);
  await page.waitForSelector('#movepad button');
  await page.evaluate(() => window.__rubiks.ensureTables());
  await page.waitForFunction(() => window.__rubiks.tablesReady, null, { timeout: 120000 });

  const out = await page.evaluate(() => {
    const R = window.__rubiks, P = R.photo;
    const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
    const reset = () => { for (const c of cubies) { c.pos = c.home.slice(); c.rot = identity(); applyTransform(c); } };
    const res = { trials: 0, stateMismatch: [], solveGiveUp: [], solveWrong: [], importReject: [], maxSol: 0, gridMismatch: [] };

    // the grids must agree with what the flat view actually paints
    reset();
    for (const m of R.randomScramble(12)) R.applyMoveInstant(m);
    document.getElementById('flat').click();
    const painted = {};
    for (const cell of document.querySelectorAll('.net .nc')) {
      const g = cell.style.gridColumnStart, r = cell.style.gridRowStart;
      if (!g || !r) continue;
      painted[(+r - 1) * 12 + (+g - 1)] = cell.style.background;
    }
    const gridsNow = P.facelets();
    const hex = c => 'var(--c-' + c + ')';
    for (const key of P.steps) {
      const [oc, or_] = { '1,-1': [3, 0], '0,-1': [0, 3], '2,1': [3, 3], '0,1': [6, 3], '2,-1': [9, 3], '1,1': [3, 6] }[key];
      for (let i = 0; i < 9; i++) {
        const col = painted[(or_ + ((i / 3) | 0)) * 12 + oc + (i % 3)];
        if (!col || col.indexOf(hex(gridsNow[key][i])) < 0) res.gridMismatch.push(key + '#' + i + ' ' + col);
      }
    }
    document.getElementById('flat').click();

    for (let t = 0; t < 40; t++) {
      reset();
      for (const m of R.randomScramble(20)) R.applyMoveInstant(m);
      const grids = P.facelets();
      const before = P.state();
      const beforeCubies = cubies.filter(c => (c.home[0] !== 0) + (c.home[1] !== 0) + (c.home[2] !== 0) >= 2)
        .map(c => [c.home.join(''), c.pos.join(''), c.rot.join('|')]);

      const got = P.import(grids);
      if (!got.ok) { res.importReject.push(got.error); continue; }
      P.apply(got.placed);
      const after = P.state();
      if (!same(before.atC, after.atC) || !same(before.atE, after.atE) ||
          !same(before.rotC, after.rotC) || !same(before.rotE, after.rotE)) res.stateMismatch.push(t);
      const reCubies = cubies.filter(c => (c.home[0] !== 0) + (c.home[1] !== 0) + (c.home[2] !== 0) >= 2)
        .map(c => [c.home.join(''), c.pos.join(''), c.rot.join('|')]);
      if (!same(beforeCubies, reCubies)) res.stateMismatch.push('cubies' + t);
      if (!same(P.facelets(), grids)) res.gridMismatch.push('regrid' + t);

      const sol = R.solveCube();
      if (!sol) { res.solveGiveUp.push(t); continue; }   // the solver's own node cap, see rubiks-solve-stress.js
      res.maxSol = Math.max(res.maxSol, sol.length);
      for (const m of sol) R.applyMoveInstant(m);
      if (!R.isSolved()) res.solveWrong.push(t);
      res.trials++;
    }

    // a scanned cube that cannot exist must be refused with a readable reason
    reset();
    for (const m of R.randomScramble(20)) R.applyMoveInstant(m);
    const clean = P.facelets();
    const clone = () => JSON.parse(JSON.stringify(clean));
    // 1) swap the two stickers of one edge: every piece is present, the edge is flipped
    const flipped = clone();
    const a = flipped['1,-1'][7], b = flipped['2,1'][1];
    flipped['1,-1'][7] = b; flipped['2,1'][1] = a;
    // 2) twist one corner's three stickers round: everything present, sum of twists wrong
    const twisted = clone();
    const u = twisted['1,-1'][8], f = twisted['2,1'][2], r = twisted['0,1'][0];
    twisted['1,-1'][8] = f; twisted['2,1'][2] = r; twisted['0,1'][0] = u;
    // 3) one edge gets the same colour twice: no such piece exists. Front's
    // top-middle pairs with Up's bottom-middle in the net, so copying it there
    // always makes an X-X edge (copying unrelated cells can still read as a
    // real cube, which is why this used to pass only sometimes).
    const dup = clone();
    dup['2,1'][1] = dup['1,-1'][7];
    // 4) a wrong centre reads as a different face colour
    const centre = clone();
    centre['1,1'][4] = 'g';
    const check = g => { const res = P.import(g); return res.ok ? 'accepted (bad)' : res.error; };
    res.rejects = {
      flipped: check(flipped), twisted: check(twisted),
      duplicate: check(dup), centre: check(centre),
    };
    res.validReread = P.import(clone()).ok;

    // a scan can name every piece once and still be impossible, and the colour
    // counts are the first place that shows: nine stickers of each colour.
    // Build 54 cells that are each their true colour, then pull one blue cell
    // towards green and one green towards blue, so nearest-colour alone gives
    // ten greens and eight blues.
    const cols = P.canonOrder;
    const cost = [], pinned = [];
    for (let k = 0; k < 54; k++) {
      const t = k % 6;
      cost.push(cols.map((_, c) => (c === t ? 0.10 : 0.90)));
      pinned.push(-1);
    }
    cost[4] = cols.map((_, c) => (c === 4 ? 0.40 : c === 5 ? 0.30 : 0.90));  // green cell pulled to blue
    const before = cost.map(row => row.indexOf(Math.min(...row)));
    const pick = P.balance(cost, pinned, 9);
    const counts = {};
    for (const c of pick) counts[cols[c]] = (counts[cols[c]] || 0) + 1;
    const nearestCounts = {};
    for (const c of before) nearestCounts[cols[c]] = (nearestCounts[cols[c]] || 0) + 1;
    // a hand-set cell stays where the user put it
    const pinned2 = pinned.slice();
    pinned2[4] = 5;              // say the user tapped cell 4 to blue
    const pickPinned = P.balance(cost, pinned2, 9);
    // and edits that already over-fill a colour leave no balanced answer
    const pinned3 = pinned.slice();
    for (let k = 0; k < 10; k++) pinned3[k] = 1;
    res.balance = {
      nearestGreen: nearestCounts.g, nearestBlue: nearestCounts.b,
      balanced: pick && counts, balancedUniform: pick && Object.keys(counts).length === 6 &&
        Object.values(counts).every(n => n === 9),
      movedBack: pick ? cols[pick[4]] : null, expected: 'g',
      pinnedKept: pickPinned ? cols[pickPinned[4]] : null,
      overfull: P.balance(cost, pinned3, 9) === null,
    };
    return res;
  });

  const bal = out.balance || {};
  const balanceOk = bal.nearestGreen === 8 && bal.nearestBlue === 10 &&
    bal.balancedUniform === true && bal.movedBack === 'g' && bal.pinnedKept === 'b' &&
    bal.overfull === true;
  const ok = balanceOk && errors.length === 0 && out.trials + out.solveGiveUp.length === 40 &&
    !out.stateMismatch.length && !out.solveWrong.length && !out.importReject.length &&
    !out.gridMismatch.length && out.maxSol > 0 &&
    out.validReread === true &&
    /flipped/.test(out.rejects.flipped) && /twisted/.test(out.rejects.twisted) &&
    /no |two |doesn't/.test(out.rejects.duplicate) && /centre/.test(out.rejects.centre);
  console.log(JSON.stringify({ errors, ...out, ok }, null, 1));
  await browser.close();
  server.close();
  process.exit(ok ? 0 : 1);
})();
