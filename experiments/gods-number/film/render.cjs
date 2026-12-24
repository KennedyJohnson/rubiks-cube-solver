// Render "The Last Layer" data film to MP4 — deterministic frame capture:
// window.renderFrame(t) paints the page for time t, Playwright screenshots the
// 1920x1080 stage, and raw PNG frames are piped straight into ffmpeg.
//
//   node experiments/gods-number/film/render.cjs                 # 30 fps full film
//   node experiments/gods-number/film/render.cjs --fps 60        # 60 fps
//   node experiments/gods-number/film/render.cjs --preview 1.2,8,18.5
//   node experiments/gods-number/film/render.cjs --limit 30 --out /tmp/test.mp4
const { chromium } = require('../../../playwright.cjs');
const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');

const HERE = __dirname;
const FILM = path.join(HERE, 'index.html');
const args = process.argv.slice(2);
function arg(name, fallback){ const i = args.indexOf('--' + name); return i >= 0 ? args[i + 1] : fallback; }
const fps = Number(arg('fps', '30'));
const out = arg('out', path.join(HERE, 'the-last-layer.mp4'));
const preview = arg('preview', null);
const limit = arg('limit', null);

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto('file://' + FILM + '?render=1');
  await page.waitForFunction(() => window.__filmReady && typeof window.renderFrame === 'function', null, { timeout: 30000 });
  await page.evaluate(() => document.fonts.ready);

  async function paint(t, settle = 2){
    await page.evaluate(tt => window.renderFrame(tt), t);
    if (settle === 2) await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    else if (settle === 1) await page.evaluate(() => new Promise(r => requestAnimationFrame(r)));
  }

  if (preview){
    const dir = path.join(HERE, 'preview');
    fs.mkdirSync(dir, { recursive: true });
    for (const s of preview.split(',')){
      const t = Number(s);
      await paint(t);
      const file = path.join(dir, 'frame-' + String(t.toFixed(2)).replace('.', '_') + '.png');
      await page.screenshot({ path: file, type: 'png' });
      console.log('frame', t, file);
    }
    if (errors.length){ console.error(errors); await browser.close(); process.exit(1); }
    await browser.close();
    return;
  }

  const duration = await page.evaluate(() => window.DURATION);
  const total = limit ? Math.min(Number(limit), Math.round(duration * fps)) : Math.round(duration * fps);
  console.log(`rendering ${total} frames at ${fps} fps (${(total / fps).toFixed(1)}s) → ${out}`);
  // JPEG frames at q96 keep screenshots fast; x264 re-encodes them to H.264.
  const ff = spawn('ffmpeg', [
    '-y', '-loglevel', 'error',
    '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
    '-c:v', 'libx264', '-preset', 'medium', '-crf', '17',
    '-vf', 'scale=in_range=full:out_range=tv,format=yuv420p',
    '-profile:v', 'high', '-r', String(fps), '-movflags', '+faststart',
    '-color_range', 'tv', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709',
    out
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((ok, fail) => ff.on('close', code => code === 0 ? ok() : fail(new Error('ffmpeg exit ' + code))));

  const started = Date.now();
  for (let i = 0; i < total; i++){
    await paint(i / fps, 1);
    const jpg = await page.screenshot({ type: 'jpeg', quality: 96 });
    if (!ff.stdin.write(jpg)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 150 === 0 || i === total - 1){
      const el = ((Date.now() - started) / 1000).toFixed(1);
      console.log(`frame ${i + 1}/${total}  ${el}s`);
    }
  }
  ff.stdin.end();
  await done;
  await browser.close();
  if (errors.length){ console.error(errors); process.exit(1); }
  console.log('done', out);
})().catch(err => { console.error(err); process.exit(1); });
