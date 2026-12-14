// Resolve Playwright from the local npm install, Ken's global install, or
// PLAYWRIGHT_MODULE for a custom path.
const path = require('path');

function loadPlaywright() {
  const candidates = [
    process.env.PLAYWRIGHT_MODULE,
    'playwright',
    path.join(process.env.HOME || '', '.local/lib/node_modules/playwright'),
  ].filter(Boolean);
  const errors = [];
  for (const candidate of candidates) {
    try {
      return require(candidate);
    } catch (err) {
      errors.push(`${candidate}: ${err.message}`);
    }
  }
  throw new Error('Playwright not found. Run npm install or set PLAYWRIGHT_MODULE.\n' + errors.join('\n'));
}

module.exports = loadPlaywright();
