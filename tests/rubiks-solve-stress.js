const { chromium } = require('../playwright.cjs');
const path = require('path');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('file://' + path.join(__dirname, '..', 'index.html'));
  const t0 = Date.now();
  await page.evaluate(() => window.__rubiks.ensureTables());
  await page.waitForFunction(() => window.__rubiks && window.__rubiks.tablesReady, null, { timeout: 120000 });
  const tableMs = Date.now() - t0;
  const res = await page.evaluate(() => {
    const out = { trials: 0, fails: [], solveMs: [], maxSol: 0 };
    for (let t = 0; t < 30; t++) {
      for (const c of cubies) { c.pos = c.home.slice(); c.rot = identity(); applyTransform(c); }
      const sc = window.__rubiks.randomScramble(20);
      for (const m of sc) window.__rubiks.applyMoveInstant(m);
      const s = performance.now();
      const sol = window.__rubiks.solveCube();
      out.solveMs.push(Math.round(performance.now() - s));
      if (!sol) { out.fails.push(t); continue; }
      out.maxSol = Math.max(out.maxSol, sol.length);
      if (sol.length > 20) out.fails.push({ t, len: sol.length });
      for (const m of sol) window.__rubiks.applyMoveInstant(m);
      if (!window.__rubiks.isSolved()) out.fails.push(t);
      out.trials++;
    }
    return out;
  });
  const ok = errors.length === 0 && res.fails.length === 0 && res.trials === 30 && res.maxSol <= 20;
  console.log(JSON.stringify({ errors, tableMs, ...res }));
  await browser.close();
  process.exit(ok ? 0 : 1);
})();
