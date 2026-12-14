const { chromium } = require('/home/ken/.local/lib/node_modules/playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('pageerror', e => console.log('PAGEERROR:', e.message));
  await page.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await page.waitForSelector('#movepad button');
  const out = await page.evaluate(() => {
    const vecEq = (a, b) => a[0] === b[0] && a[1] === b[1] && a[2] === b[2];
    const sums = () => {
      const st = stateFromCubies();
      let tw = 0, fl = 0;
      for (let q = 0; q < 8; q++) {
        const u = CORNER_POS[q], p = st.atC[q];
        const d = matVec(st.rotC[p], CORNER_REF[p]);
        const ord = (u[0]*u[1]*u[2]) < 0 ? [[0,u[1],0],[u[0],0,0],[0,0,u[2]]] : [[0,u[1],0],[0,0,u[2]],[u[0],0,0]];
        tw += ord.findIndex(n => vecEq(d, n));
      }
      for (let q = 0; q < 12; q++) fl += vecEq(matVec(st.rotE[st.atE[q]], E_REF[st.atE[q]]), E_REF[q]) ? 0 : 1;
      return [tw % 3, fl % 2];
    };
    const res = { solved: sums(), singles: [], scrambles: [] };
    for (const m of GEN) { applyMoveInstant(m); res.singles.push(sums()); for (const c of cubies) { c.pos = c.home.slice(); c.rot = identity(); applyTransform(c); } }
    for (let t = 0; t < 8; t++) { for (const m of randomScramble(25)) applyMoveInstant(m); res.scrambles.push(sums()); for (const c of cubies) { c.pos = c.home.slice(); c.rot = identity(); applyTransform(c); } }
    return res;
  });
  const bad = out.singles.filter(s => s[0] !== 0 || s[1] !== 0).length + out.scrambles.filter(s => s[0] !== 0 || s[1] !== 0).length;
  console.log('solved:', out.solved, 'bad singles/scrambles:', bad, 'of', out.singles.length + out.scrambles.length);
  await browser.close();
  process.exit(bad === 0 && out.solved[0] === 0 && out.solved[1] === 0 ? 0 : 1);
})();
