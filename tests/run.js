// Run every Playwright check in tests/. Pass part of a name to run a subset:
//   node tests/run.js photo
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const filter = process.argv[2];
const tests = fs.readdirSync(__dirname)
  .filter(f => f.endsWith('.js') && f !== 'run.js')
  .filter(f => !filter || f.includes(filter))
  .sort();

let failed = 0;
for (const test of tests) {
  const started = Date.now();
  const run = spawnSync(process.execPath, [path.join(__dirname, test)], { stdio: 'inherit' });
  const secs = ((Date.now() - started) / 1000).toFixed(1);
  const ok = run.status === 0;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${test} (${secs}s)`);
  if (!ok) failed++;
}
if (!tests.length) {
  console.error('No tests matched.');
  process.exit(1);
}
console.log(`\n${tests.length - failed}/${tests.length} passed`);
process.exit(failed ? 1 : 0);
