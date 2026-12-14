// Regenerates the precomputed solver tables in tables/ (*.bin.gz).
// The page fetches these on the hosted site; without them it falls back to
// the in-page BFS. Usage: node tools/gen-tables.js
const { chromium } = require('/home/ken/.local/lib/node_modules/playwright');
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const repo = path.join(__dirname, '..');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  page.on('pageerror', e => console.error('page error:', String(e)));
  await page.goto('file://' + path.join(repo, 'index.html'));
  await page.evaluate(() => window.__rubiks.ensureTables());
  await page.waitForFunction(() => window.__rubiks.tablesReady, null, { timeout: 300000 });
  const b64 = await page.evaluate(() => {
    const enc = (u8) => {
      let s = '';
      for (let i = 0; i < u8.length; i += 32768) s += String.fromCharCode.apply(null, u8.subarray(i, i + 32768));
      return btoa(s);
    };
    const t = window.__rubiks.tables;
    // twist x flip ships 4-bit packed (two distances per byte), low nibble first
    const pf = new Uint8Array((t.pruneF.length + 1) >> 1);
    for (let i = 0; i < t.pruneF.length; i++) {
      if (i & 1) pf[i >> 1] |= t.pruneF[i] << 4;
      else pf[i >> 1] = t.pruneF[i] & 15;
    }
    return { pruneC: enc(t.pruneC), pruneE: enc(t.pruneE), pruneF: enc(pf), dbE: enc(t.dbE) };
  });
  await browser.close();
  fs.mkdirSync(path.join(repo, 'tables'), { recursive: true });
  for (const [name, data] of Object.entries(b64)) {
    const raw = Buffer.from(data, 'base64');
    const gz = zlib.gzipSync(raw, { level: 9 });
    fs.writeFileSync(path.join(repo, 'tables', name + '.bin.gz'), gz);
    console.log(`${name}: ${raw.length} raw -> ${gz.length} gz`);
  }
})();