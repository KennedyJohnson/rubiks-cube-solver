// Histogram run: N random 20-move scrambles, solve each, record solution length.
// Usage: node rubiks-hist.js [count] [outfile]
const { chromium } = require('/home/ken/.local/lib/node_modules/playwright');
const fs = require('fs');
const N = parseInt(process.argv[2] || '1000', 10);
const OUT = process.argv[3] || '/home/ken/Documents/Github/rubiks-cube-solver/experiments/histogram/rubiks-hist.json';

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errs = [];
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto('file:///home/ken/Documents/Github/rubiks-cube-solver/index.html');
  await page.waitForFunction(() => window.__rubiks && window.__rubiks.tablesReady, null, { timeout: 120000 });
  // raise the search caps for the experiment (harder states than the UI meets)
  await page.evaluate(() => { window.__capP1 = 2000000; window.__capP2 = 60000000; });

  const results = [];
  const t0 = Date.now();
  const CHUNK = 25;
  for (let done = 0; done < N; done += CHUNK) {
    const batch = await page.evaluate(async (n) => {
      const R = window.__rubiks;
      const out = [];
      for (let i = 0; i < n; i++) {
        const scr = R.randomScramble(20);
        for (const m of scr) R.applyMoveInstant(m);
        let sol = null;
        try { sol = R.solveCube(); } catch (e) {}
        out.push(sol === null ? null : sol.length);
        if (sol) {
          for (const m of sol) R.applyMoveInstant(m);   // back to solved
        } else {
          for (const c of R.cubies) { c.pos = c.home.slice(); c.rot = identity(); applyTransform(c); }
        }
      }
      return out;
    }, Math.min(CHUNK, N - done));
    results.push(...batch);
    const el = ((Date.now() - t0) / 1000).toFixed(1);
    console.log(`${done + batch.length}/${N}  ${el}s`);
  }
  fs.writeFileSync(OUT, JSON.stringify(results));
  const ok = results.filter(x => x !== null);
  const mean = ok.reduce((a, b) => a + b, 0) / ok.length;
  console.log(JSON.stringify({ n: results.length, failed: results.length - ok.length,
    min: Math.min(...ok), max: Math.max(...ok), mean: +mean.toFixed(2), errs }));
  await browser.close();
})();
