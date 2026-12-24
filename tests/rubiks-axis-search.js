// The solver searches all three phase-1 subgroups and the inverse cube. This
// scramble came back as 20 moves from the old single-axis pass and 18 from a
// forward-only three-axis pass; the inverse cube brings it down to 17.
const { chromium } = require('../playwright.cjs');
const path = require('path');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await page.waitForSelector('#movepad button');
  await page.evaluate(() => window.__rubiks.ensureTables());
  await page.waitForFunction(() => window.__rubiks && window.__rubiks.tablesReady, null, { timeout: 120000 });
  const out = await page.evaluate(() => {
    const R = window.__rubiks;
    for (const c of cubies) { c.pos = c.home.slice(); c.rot = identity(); applyTransform(c); }
    for (const tok of "F L' D L' U' R D' R' F' R F' U' R U R D R D R F'".split(' ')) {
      R.applyMoveInstant(parseMove(tok));
    }
    const sol = R.solveCube();
    const len = sol ? sol.length : null;
    if (sol) for (const m of sol) R.applyMoveInstant(m);
    return { len, solved: R.isSolved() };
  });
  const ok = errors.length === 0 && out.len !== null && out.len <= 17 && out.solved;
  console.log(JSON.stringify({ ...out, errors }));
  await browser.close();
  process.exit(ok ? 0 : 1);
})();
