// The Superflip player opens from its button, scrubs/steps through the
// 20-move sequence, plays continuously, and closes with Escape.
const { chromium } = require('../playwright.cjs');
const path = require('path');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto('file://' + path.join(__dirname, '..', 'index.html'));
  await page.waitForSelector('#sf-open');
  await page.click('#sf-open');
  await page.waitForFunction(() => !document.getElementById('sf-modal').hidden);
  await page.waitForTimeout(150);
  const initial = await page.evaluate(() => ({
    max: document.getElementById('sf-slider').max,
    tokens: document.querySelectorAll('#sf-alg .tok').length,
    cur: document.querySelectorAll('#sf-alg .tok.cur').length,
    canvas: [document.getElementById('sf-canvas').width, document.getElementById('sf-canvas').height],
    fallback: !!document.querySelector('.sf-fallback')
  }));
  await page.click('#sf-fwd');
  const afterStep = await page.evaluate(() => ({
    progress: window.__superflip.progress,
    slider: document.getElementById('sf-slider').value,
    cur: document.querySelector('#sf-alg .tok.cur')?.textContent
  }));
  await page.click('#sf-reset');
  const afterReset = await page.evaluate(() => window.__superflip.progress);
  await page.evaluate(() => {
    const s = document.getElementById('sf-slider');
    s.value = '20';
    s.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const atEnd = await page.evaluate(() => ({
    progress: window.__superflip.progress,
    cur: document.querySelectorAll('#sf-alg .tok.cur').length,
    done: document.querySelectorAll('#sf-alg .tok.done').length,
    fwdDisabled: document.getElementById('sf-fwd').disabled
  }));
  await page.click('#sf-play');
  await page.waitForTimeout(500);
  const playingState = await page.evaluate(() => ({
    progress: window.__superflip.progress,
    label: document.getElementById('sf-play').getAttribute('aria-label')
  }));
  await page.click('#sf-play');
  const paused = await page.evaluate(() => ({
    progress: window.__superflip.progress,
    label: document.getElementById('sf-play').getAttribute('aria-label')
  }));
  await page.keyboard.press('Escape');
  const closed = await page.evaluate(() => document.getElementById('sf-modal').hidden);
  const ok = errors.length === 0 && !initial.fallback &&
    initial.max === '20' && initial.tokens === 20 && initial.cur === 1 &&
    initial.canvas[0] > 0 && initial.canvas[1] > 0 &&
    afterStep.progress === 1 && Number(afterStep.slider) === 1 && afterStep.cur === 'L' &&
    afterReset === 0 && atEnd.progress === 20 && atEnd.cur === 0 &&
    atEnd.done === 20 && atEnd.fwdDisabled === true &&
    playingState.progress > 0 && playingState.progress < 20 &&
    playingState.label === 'Pause' && paused.label === 'Play' &&
    paused.progress >= playingState.progress && closed;
  console.log(JSON.stringify({ initial, afterStep, afterReset, atEnd, playingState, paused, closed, errors, ok }));
  await browser.close();
  process.exit(ok ? 0 : 1);
})();
