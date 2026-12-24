// God's-number visualization: data checks, every interactive chart/player,
// the in-browser 248,832 -> 9,906 fold, and a mobile overflow pass.
const { chromium } = require('../playwright.cjs');
const path = require('path');

const URL = 'file://' + path.join(__dirname, '..', 'experiments', 'gods-number', 'index.html');
const checks = [];
function check(name, cond, detail) {
  checks.push({ name, ok: !!cond, detail });
  if (!cond) console.error('FAIL ' + name + (detail !== undefined ? ' :: ' + JSON.stringify(detail) : ''));
}
const near = (a, b, eps = 1e-9) => Math.abs(a - b) <= eps;
const parsePct = s => parseFloat(String(s).replace(/[^\d.]/g, ''));

(async () => {
  const browser = await chromium.launch();
  const errors = [];
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(URL);
  await page.addStyleTag({ content: 'html{scroll-behavior:auto!important}' });
  await page.waitForFunction(() => window.__godsNumber && window.__godsNumber.fold.ready, null, { timeout: 15000 });
  await page.waitForTimeout(900);

  /* ---------- static data ---------- */
  const api = await page.evaluate(() => {
    const G = window.__godsNumber;
    const totalN = Number(G.total);
    const sum = rows => rows.reduce((a, r) => a + r.norm, 0);
    const exactSum = (rows, n) => rows.slice(0, n).reduce((a, r) => a + BigInt(r.rawStr), 0n).toString();
    const clockSum = G.clock.rows.reduce((a, r) => a + BigInt(r.rawStr), 0n).toString();
    return {
      total: G.total,
      htm: { n: G.htm.rows.length, peak: G.htm.peakD, max: G.htm.maxD, sum: sum(G.htm.rows), mean: G.htm.mean, exactSum: exactSum(G.htm.rows, 16) },
      qtm: { n: G.qtm.rows.length, peak: G.qtm.peakD, max: G.qtm.maxD, sum: sum(G.qtm.rows), mean: G.qtm.mean, exactSum: exactSum(G.qtm.rows, 19) },
      clock: { n: G.clock.rows.length, peak: G.clock.peakD, max: G.clock.maxD, sum: clockSum, mean: G.clock.mean },
      fold: G.fold,
      canvases: {
        hero: [document.getElementById('hero-cube').width, document.getElementById('hero-cube').height],
        out: [document.getElementById('out-cube').width, document.getElementById('out-cube').height],
        heroFallback: document.getElementById('hero-fallback').classList.contains('show'),
        outFallback: document.getElementById('out-fallback').classList.contains('show')
      }
    };
  });
  check('total exact', api.total === '43252003274489856000');
  check('HTM table shape', api.htm.n === 21 && api.htm.peak === 18 && api.htm.max === 20, api.htm);
  check('HTM exact 0–15 sum', api.htm.exactSum === '98929809184629081', api.htm.exactSum);
  check('HTM normalized total', near(api.htm.sum, Number(api.total), 2e5), api.htm.sum);
  check('HTM mean ≈ 17.70', near(api.htm.mean, 17.702, 0.01), api.htm.mean);
  check('QTM table shape', api.qtm.n === 27 && api.qtm.peak === 21 && api.qtm.max === 26, api.qtm);
  check('QTM exact 0–18 sum', api.qtm.exactSum === '413642599405698309', api.qtm.exactSum);
  check('QTM normalized total', near(api.qtm.sum, Number(api.total), 2e5), api.qtm.sum);
  check('QTM mean ≈ 20.67', near(api.qtm.mean, 20.672, 0.01), api.qtm.mean);
  check('Clock table exact', api.clock.n === 13 && api.clock.peak === 10 && api.clock.max === 12 && api.clock.sum === '1283918464548864', api.clock);
  check('Clock mean ≈ 9.43', near(api.clock.mean, 9.4337, 0.001), api.clock.mean);
  check('fold = 9,906 orbits, max 32', api.fold.orbits === 9906 && api.fold.maxOrbit === 32, api.fold);
  check('hero + player WebGL canvases active', api.canvases.hero[0] > 0 && api.canvases.out[0] > 0 && !api.canvases.heroFallback && !api.canvases.outFallback, api.canvases);

  /* ---------- distribution chart ---------- */
  const distInit = await page.evaluate(() => ({
    bars: document.querySelectorAll('#dist-bars .bar-col').length,
    active: document.querySelector('#dist-bars .bar-col.active')?.dataset.d,
    count: document.getElementById('insp-count').textContent,
    share: document.getElementById('insp-share').textContent,
    cum: document.getElementById('insp-cum').textContent,
    ratio: document.getElementById('insp-ratio').textContent
  }));
  check('dist initial peak bar', distInit.bars === 21 && distInit.active === '18', distInit);
  check('dist peak inspector', /29,000,000,000,000,000,000/.test(distInit.count) && /66\.4%/.test(distInit.share) && /96\.6%/.test(distInit.cum) && /2\.42/.test(distInit.ratio), distInit);

  await page.click('#dist-bars .bar-col[data-d="0"]');
  await page.waitForTimeout(120);
  const dist0 = await page.evaluate(() => ({
    count: document.getElementById('insp-count').textContent,
    share: document.getElementById('insp-share').textContent,
    cum: document.getElementById('insp-cum').textContent
  }));
  check('dist distance 0: count 1, share uses quintillion', /^1$/.test(dist0.count.trim()) && /1 in 43\.3 quintillion/.test(dist0.share) && /1 in 43\.3 quintillion/.test(dist0.cum), dist0);

  await page.click('#dist-bars .bar-col[data-d="20"]');
  await page.waitForTimeout(120);
  const dist20 = await page.evaluate(() => ({
    active: document.querySelector('#dist-bars .bar-col.active')?.dataset.d,
    count: document.getElementById('insp-count').textContent,
    share: document.getElementById('insp-share').textContent,
    cum: document.getElementById('insp-cum').textContent,
    ratio: document.getElementById('insp-ratio').textContent
  }));
  check('dist bar 20 selected', dist20.active === '20' && /490,000,000/.test(dist20.count), dist20);
  check('dist bar 20 rarity/cumulative', /1 in 89\.2 billion/.test(dist20.share) && /100%/.test(dist20.cum) && /billion/.test(dist20.ratio), dist20);

  await page.click('[data-scale="linear"]');
  await page.waitForTimeout(850);
  const lin20H = await page.evaluate(() => parseFloat(document.querySelector('#dist-bars .bar-col[data-d="20"]').style.getPropertyValue('--h')));
  const lin18H = await page.evaluate(() => parseFloat(document.querySelector('#dist-bars .bar-col[data-d="18"]').style.getPropertyValue('--h')));
  await page.click('[data-scale="log"]');
  await page.waitForTimeout(850);
  const log20H = await page.evaluate(() => parseFloat(document.querySelector('#dist-bars .bar-col[data-d="20"]').style.getPropertyValue('--h')));
  check('linear makes layer 20 vanish vs log', lin20H < 0.01 && lin18H > 60 && log20H > 25, { lin20H, lin18H, log20H });

  await page.click('.chart-controls [data-metric="qtm"]');
  await page.waitForTimeout(850);
  const qtmState = await page.evaluate(() => ({
    bars: document.querySelectorAll('#dist-bars .bar-col').length,
    active: document.querySelector('#dist-bars .bar-col.active')?.dataset.d,
    count: document.getElementById('insp-count').textContent,
    share: document.getElementById('insp-share').textContent
  }));
  check('QTM switch → 27 bars, peak 21', qtmState.bars === 27 && qtmState.active === '21' && /19,000,000,000,000,000,000/.test(qtmState.count) && /43\.7%/.test(qtmState.share), qtmState);
  await page.click('#dist-bars .bar-col[data-d="26"]');
  await page.waitForTimeout(120);
  const qtm26 = await page.evaluate(() => ({
    active: document.querySelector('#dist-bars .bar-col.active')?.dataset.d,
    count: document.getElementById('insp-count').textContent,
    sub: document.getElementById('insp-sub').textContent
  }));
  check('QTM distance 26 = 3 known', qtm26.active === '26' && /^3$/.test(qtm26.count.trim()) && /known positions/.test(qtm26.sub) && /not proven exhaustive/.test(qtm26.sub), qtm26);
  await page.click('.chart-controls [data-metric="htm"]');
  await page.waitForTimeout(500);

  /* ---------- history timeline ---------- */
  const tl0 = await page.evaluate(() => ({
    gap: document.getElementById('tl-gap').textContent,
    year: document.getElementById('tl-year').textContent,
    max: document.getElementById('tl-range').max,
    value: document.getElementById('tl-range').value,
    play: document.getElementById('tl-play').textContent.trim(),
    svg: !!document.querySelector('#tl-chart svg')
  }));
  check('timeline starts at closed gap', tl0.gap === '0' && /July 2010/.test(tl0.year) && tl0.max === '12' && tl0.value === '12' && /Replay/.test(tl0.play) && tl0.svg, tl0);

  await page.evaluate(() => {
    const r = document.getElementById('tl-range');
    r.value = '0';
    r.dispatchEvent(new Event('input', { bubbles: true }));
    r.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const tlStart = await page.evaluate(() => ({
    gap: document.getElementById('tl-gap').textContent,
    year: document.getElementById('tl-year').textContent,
    lower: document.getElementById('tl-lower').textContent,
    upper: document.getElementById('tl-upper').textContent,
    play: document.getElementById('tl-play').textContent.trim()
  }));
  check('timeline 1981 = 18–52, gap 34', tlStart.gap === '34' && /July 1981/.test(tlStart.year) && tlStart.lower === '18' && tlStart.upper === '52' && /Play the story/.test(tlStart.play), tlStart);

  await page.click('#tl-play');
  await page.waitForTimeout(1000);
  const tlPlay = await page.evaluate(() => ({
    label: document.getElementById('tl-play').textContent.trim(),
    value: +document.getElementById('tl-range').value,
    year: document.getElementById('tl-year').textContent
  }));
  check('timeline plays through events', /Pause/.test(tlPlay.label) && tlPlay.value >= 1, tlPlay);
  await page.click('#tl-play');
  await page.waitForTimeout(120);
  const tlPaused = await page.evaluate(() => ({ label: document.getElementById('tl-play').textContent.trim(), value: +document.getElementById('tl-range').value }));
  check('timeline pauses to Resume', tlPaused.label === 'Resume' && tlPaused.value >= 1, tlPaused);

  await page.evaluate(() => {
    const r = document.getElementById('tl-range');
    r.value = '5';
    r.dispatchEvent(new Event('input', { bubbles: true }));
    r.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const tl1995 = await page.evaluate(() => ({
    lower: document.getElementById('tl-lower').textContent,
    upper: document.getElementById('tl-upper').textContent,
    gap: document.getElementById('tl-gap').textContent,
    year: document.getElementById('tl-year').textContent,
    desc: document.getElementById('tl-desc').textContent
  }));
  check('timeline superflip raises lower bound to 20 (1995, 20–29)', tl1995.lower === '20' && tl1995.upper === '29' && tl1995.gap === '9' && /1995/.test(tl1995.year) && /superflip/i.test(tl1995.desc), tl1995);

  await page.click('[data-tl-metric="qtm"]');
  await page.waitForTimeout(300);
  const tlQtm = await page.evaluate(() => ({
    gap: document.getElementById('tl-gap').textContent,
    year: document.getElementById('tl-year').textContent,
    lower: document.getElementById('tl-lower').textContent,
    upper: document.getElementById('tl-upper').textContent,
    max: document.getElementById('tl-range').max,
    value: document.getElementById('tl-range').value
  }));
  check('QTM timeline ends 26–26 in 2014', tlQtm.gap === '0' && tlQtm.lower === '26' && tlQtm.upper === '26' && /August 2014/.test(tlQtm.year) && tlQtm.max === '15' && tlQtm.value === '15', tlQtm);
  await page.click('[data-tl-metric="htm"]');
  await page.waitForTimeout(200);

  /* ---------- 3D outliers player ---------- */
  const hud = () => page.evaluate(() => ({
    home: document.getElementById('hud-home').textContent,
    stickers: document.getElementById('hud-stickers').textContent,
    flips: document.getElementById('hud-flips').textContent,
    count: document.getElementById('seq-count').textContent,
    tokens: document.querySelectorAll('#seq-grid .seq-tok').length,
    done: document.querySelectorAll('#seq-grid .seq-tok.done').length,
    cur: document.querySelectorAll('#seq-grid .seq-tok.cur').length,
    play: document.getElementById('out-play').getAttribute('aria-label'),
    title: document.getElementById('out-title').textContent
  }));
  const out0 = await hud();
  check('superflip final state: 20 home, 30 stickers, 12 flips', out0.home === '20' && out0.stickers === '30' && out0.flips === '12' && out0.tokens === 20 && out0.done === 20 && out0.cur === 0 && /Superflip/.test(out0.title), out0);

  await page.focus('#out-cube');
  const cubeFocus = await page.evaluate(() => document.activeElement.id);
  await page.keyboard.press('ArrowLeft');
  await page.keyboard.press('ArrowUp');
  await page.keyboard.press('Home');
  await page.waitForTimeout(120);
  const cubeFocusAfter = await page.evaluate(() => document.activeElement.id);
  check('3D cube canvas is keyboard-focusable and orbit keys keep focus', cubeFocus === 'out-cube' && cubeFocusAfter === 'out-cube' && errors.length === 0, { cubeFocus, cubeFocusAfter, errors });

  await page.click('[data-cube="hardest"]');
  await page.waitForTimeout(350);
  const hard0 = await hud();
  check('hardest final state: 8 home, 6 stickers, 12 edges flipped', hard0.home === '8' && hard0.stickers === '6' && hard0.flips === '12' && /hardest/.test(hard0.title) && hard0.done === 20, hard0);
  await page.click('#out-back');
  await page.waitForTimeout(150);
  const hard19 = await hud();
  check('hardest back steps to move 19', hard19.count === '19', hard19);
  await page.click('#out-start');
  await page.waitForTimeout(200);
  const outStart = await hud();
  check('jump to start gives solved cube (20 home, 54 stickers, 0 flips)', outStart.count === '0' && outStart.home === '20' && outStart.stickers === '54' && outStart.flips === '0' && outStart.done === 0 && outStart.cur === 0, outStart);
  await page.click('#out-fwd');
  await page.waitForTimeout(150);
  const outStep1 = await hud();
  check('forward steps one move', outStep1.count === '1' && /Play from solved|Resume/.test(outStep1.play), outStep1);

  await page.click('#out-speed');
  const sp2 = await page.textContent('#out-speed');
  await page.click('#out-speed');
  const sp4 = await page.textContent('#out-speed');
  await page.click('#out-speed');
  const sp1 = await page.textContent('#out-speed');
  check('speed cycles 2×, 4×, 1×', sp2 === '2×' && sp4 === '4×' && sp1 === '1×', { sp2, sp4, sp1 });

  await page.click('#out-play');
  await page.waitForTimeout(700);
  const playing = await hud();
  check('player animates through partial move', playing.play === 'Pause the cube' && +playing.count >= 1 && +playing.count < 20 && playing.cur === 1, playing);
  await page.click('#out-play');
  await page.waitForTimeout(150);
  const pausedPlay = await hud();
  check('player pauses mid-solve', /Resume|Play from solved|Replay/.test(pausedPlay.play), pausedPlay);

  await page.click('[data-cube="superflip"]');
  await page.waitForTimeout(300);
  // Drag to orbit: angle changes should not throw and canvas stays non-empty.
  const stageBox = await page.locator('#cube-stage').boundingBox();
  await page.mouse.move(stageBox.x + stageBox.width * 0.4, stageBox.y + stageBox.height * 0.45);
  await page.mouse.down();
  await page.mouse.move(stageBox.x + stageBox.width * 0.62, stageBox.y + stageBox.height * 0.55, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(200);
  const orbitOk = await page.evaluate(() => {
    const c = document.getElementById('out-cube');
    return c.width > 0 && c.height > 0 && !document.getElementById('out-fallback').classList.contains('show');
  });
  check('drag-orbit keeps WebGL cube alive', orbitOk);
  await page.click('#out-play');
  await page.waitForTimeout(500);
  const replayMid = await hud();
  check('Replay from solved restarts and plays', replayMid.play === 'Pause the cube' && +replayMid.count < 20 && replayMid.cur === 1, replayMid);
  await page.click('#out-play');

  /* ---------- proof rate comparison ---------- */
  await page.evaluate(() => document.getElementById('proof').scrollIntoView());
  await page.waitForTimeout(300);
  const rate0 = await page.evaluate(() => ({
    a: document.getElementById('rate-val-1').textContent,
    b: document.getElementById('rate-val-2').textContent,
    note: document.getElementById('rate-note').textContent,
    on: document.querySelector('[data-rate="bounded"]').getAttribute('aria-pressed')
  }));
  check('rate card defaults to ≤ 20 moves', /3,900/.test(rate0.a) && /1,000,000,000/.test(rate0.b) && /10,800/.test(rate0.note) && rate0.on === 'true', rate0);
  await page.click('[data-rate="optimal"]');
  await page.waitForTimeout(700);
  const rate1 = await page.evaluate(() => ({
    a: document.getElementById('rate-val-1').textContent,
    b: document.getElementById('rate-val-2').textContent,
    w1: document.getElementById('rate-fill-1').style.width,
    w2: document.getElementById('rate-fill-2').style.width,
    card: document.getElementById('rate-card').className,
    note: document.getElementById('rate-note').textContent
  }));
  check('rate card optimal mode', /0\.36/.test(rate1.a) && /2,000,000/.test(rate1.b) && rate1.w1 === '5.6%' && rate1.w2 === '73%' && /optimal/.test(rate1.card) && /optimal/.test(rate1.note), rate1);

  /* ---------- symmetry ---------- */
  await page.evaluate(() => document.getElementById('symmetry').scrollIntoView());
  await page.waitForTimeout(400);
  const sym0 = await page.evaluate(() => ({
    tiles: document.querySelectorAll('#orbit-wall .orbit-tile').length,
    items: document.querySelectorAll('#sym-list .sym-item').length,
    dots: document.querySelectorAll('#sym-dots .sym-dot').length,
    copy: document.getElementById('sym-copy').textContent,
    activeDot: document.querySelector('#sym-dots .sym-dot.active')?.dataset.sym,
    lefts: Array.from(document.querySelectorAll('#sym-dots .sym-dot')).map(b => b.style.left)
  }));
  check('symmetry orbit wall = 48 tiles, 4 fixed points', sym0.tiles === 48 && sym0.items === 4 && sym0.dots === 4 && sym0.activeDot === '3', sym0);
  const leftPct = arr => arr.map(s => Math.round(parseFloat(s) * 10) / 10);
  check('symmetry default is superflip at 20 HTM', /Superflip/.test(sym0.copy) && /20 half-turns/.test(sym0.copy) && leftPct(sym0.lefts).join(',') === '0,25,79.2,83.3', leftPct(sym0.lefts));
  await page.click('[data-sym-metric="qtm"]');
  await page.waitForTimeout(250);
  const symQ = await page.evaluate(() => ({
    copy: document.getElementById('sym-copy').textContent,
    lefts: Array.from(document.querySelectorAll('#sym-dots .sym-dot')).map(b => b.style.left)
  }));
  check('symmetry QTM shifts rail to 0,12,20,24', /24 quarter turns/.test(symQ.copy) && leftPct(symQ.lefts).join(',') === '0,50,83.3,100', leftPct(symQ.lefts));
  await page.click('#sym-list [data-sym="2"]');
  await page.waitForTimeout(150);
  const symPons = await page.evaluate(() => ({
    copy: document.getElementById('sym-copy').textContent,
    activeDot: document.querySelector('#sym-dots .sym-dot.active')?.dataset.sym
  }));
  check('selecting Pons ∘ Superflip updates copy/dot', /Pons ∘ Superflip/.test(symPons.copy) && /20 quarter turns/.test(symPons.copy) && symPons.activeDot === '2', symPons);

  /* ---------- Clock chart + specimens ---------- */
  await page.evaluate(() => document.getElementById('clock').scrollIntoView());
  await page.waitForTimeout(400);
  const clock0 = await page.evaluate(() => ({
    bars: document.querySelectorAll('#clock-bars .bar-col').length,
    active: document.querySelector('#clock-bars .bar-col.active')?.dataset.cd,
    count: document.getElementById('clock-insp-count').textContent,
    share: document.getElementById('clock-insp-share').textContent,
    cum: document.getElementById('clock-insp-cum').textContent,
    dials: Array.from(document.querySelectorAll('.clock-specimen .clock-dials')).map(d => ({
      all: d.querySelectorAll('svg').length,
      front: d.querySelectorAll('.dial-front svg').length,
      back: d.querySelectorAll('.dial-back svg').length
    }))
  }));
  check('Clock chart: 13 bars, peak 10', clock0.bars === 13 && clock0.active === '10' && clock0.count === '613,251,601,892,918' && /47\.8%/.test(clock0.share) && /97\.5%/.test(clock0.cum), clock0);
  check('Clock specimens render 14 dials each (9 front + 5 back)', clock0.dials.length === 2 && clock0.dials.every(d => d.all === 14 && d.front === 9 && d.back === 5), clock0.dials);
  await page.click('#clock-bars .bar-col[data-cd="12"]');
  await page.waitForTimeout(120);
  const clock12 = await page.evaluate(() => ({
    active: document.querySelector('#clock-bars .bar-col.active')?.dataset.cd,
    count: document.getElementById('clock-insp-count').textContent,
    share: document.getElementById('clock-insp-share').textContent,
    cum: document.getElementById('clock-insp-cum').textContent,
    ratio: document.getElementById('clock-insp-ratio').textContent
  }));
  check('Clock distance 12 = 39,248 (1 in 32.7 billion)', clock12.active === '12' && clock12.count === '39,248' && /1 in 32\.7 billion/.test(clock12.share) && /100%/.test(clock12.cum) && /million/.test(clock12.ratio), clock12);
  await page.click('[data-clock-scale="linear"]');
  await page.waitForTimeout(850);
  const ckLin = await page.evaluate(() => ({
    h12: parseFloat(document.querySelector('#clock-bars .bar-col[data-cd="12"]').style.getPropertyValue('--h')),
    h10: parseFloat(document.querySelector('#clock-bars .bar-col[data-cd="10"]').style.getPropertyValue('--h'))
  }));
  check('Clock linear scale hides distance 12', ckLin.h12 < 0.01 && ckLin.h10 > 60, ckLin);
  await page.click('[data-clock-scale="log"]');
  await page.waitForTimeout(400);

  /* ---------- 32-way fold ---------- */
  await page.evaluate(() => document.querySelector('.fold-card').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(500);
  const foldBox = await page.locator('#fold-overlay').boundingBox();
  await page.mouse.move(foldBox.x + foldBox.width * 0.43, foldBox.y + foldBox.height * 0.55);
  await page.waitForTimeout(250);
  const foldHover = await page.evaluate(() => {
    const oc = document.getElementById('fold-overlay');
    const d = oc.getContext('2d').getImageData(0, 0, oc.width, oc.height).data;
    let lit = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 0) lit++;
    return {
      title: document.getElementById('fold-read-title').textContent,
      copy: document.getElementById('fold-read-copy').textContent,
      glyph: document.querySelectorAll('#fold-glyph .dial-cell.has').length,
      lit
    };
  });
  check('fold hover: alias orbit, 5-dial glyph, overlay pixels', /front crosses? → 1 coset run/.test(foldHover.title) && /^Center \d+ · N \d+ · E \d+ · S \d+ · W \d+\./.test(foldHover.copy) && foldHover.glyph === 5 && foldHover.lit > 0 && foldHover.lit < 2000, foldHover);
  await page.click('#fold-btn');
  await page.waitForTimeout(1200);
  const folded = await page.evaluate(() => ({
    count: document.getElementById('fold-count').textContent,
    label: document.getElementById('fold-count-label').textContent,
    cls: document.getElementById('fold-stage').className,
    btn: document.getElementById('fold-btn').textContent,
    repsOpacity: getComputedStyle(document.getElementById('fold-reps')).opacity,
    allOpacity: getComputedStyle(document.getElementById('fold-all')).opacity
  }));
  check('fold collapses field to 9,906 representatives', folded.count === '9,906' && folded.label === 'coset runs' && /folded/.test(folded.cls) && /Unfold/.test(folded.btn) && folded.repsOpacity === '1' && folded.allOpacity === '0', folded);
  await page.click('#fold-btn');
  await page.waitForTimeout(1200);
  const unfolded = await page.evaluate(() => ({
    count: document.getElementById('fold-count').textContent,
    label: document.getElementById('fold-count-label').textContent,
    cls: document.getElementById('fold-stage').className
  }));
  check('unfold restores 248,832 cells', unfolded.count === '248,832' && unfolded.label === 'front-cross settings' && !/folded/.test(unfolded.cls), unfolded);

  await page.focus('#fold-overlay');
  await page.waitForTimeout(150);
  const foldKb0 = await page.evaluate(() => ({
    focused: document.activeElement.id,
    title: document.getElementById('fold-read-title').textContent,
    glyph: document.querySelectorAll('#fold-glyph .dial-cell.has').length
  }));
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(150);
  const foldKb1 = await page.evaluate(() => ({
    title: document.getElementById('fold-read-title').textContent,
    copy: document.getElementById('fold-read-copy').textContent,
    glyph: document.querySelectorAll('#fold-glyph .dial-cell.has').length
  }));
  await page.keyboard.press('Enter');
  await page.waitForTimeout(100);
  const foldKbPinned = await page.evaluate(() => ({
    title: document.getElementById('fold-read-title').textContent,
    copy: document.getElementById('fold-read-copy').textContent
  }));
  check('fold canvas is keyboard-focusable (focus starts at solved cell)', foldKb0.focused === 'fold-overlay' && /^1 front cross → 1 coset run$/.test(foldKb0.title) && foldKb0.glyph === 5, foldKb0);
  check('fold arrow key moves to an alias orbit with five dials', /front crosses → 1 coset run/.test(foldKb1.title) && /^Center 0 · N 0 · E 0 · S 0 · W 1\./.test(foldKb1.copy) && foldKb1.glyph === 5, foldKb1);
  check('fold Enter pins the keyboard-selected cell', foldKbPinned.title === foldKb1.title && foldKbPinned.copy === foldKb1.copy, { foldKb1, foldKbPinned });

  /* ---------- reveal sweep + no errors ---------- */
  const ids = ['scale', 'distribution', 'outliers', 'history', 'proof', 'beyond', 'coda'];
  for (const id of ids) {
    await page.evaluate(id => {
      const el = document.getElementById(id);
      window.scrollTo(0, el.getBoundingClientRect().top + window.scrollY - 80);
    }, id);
    await page.waitForTimeout(220);
  }
  await page.evaluate(() => document.querySelector('.fieldnotes').scrollIntoView({ block: 'center' }));
  await page.waitForTimeout(1000);
  const hiddenReveals = await page.evaluate(() => Array.from(document.querySelectorAll('.reveal')).filter(el => !el.classList.contains('in')).map(el => el.className));
  check('all reveal blocks appear after scroll sweep', hiddenReveals.length === 0, hiddenReveals);
  check('no page errors or console errors', errors.length === 0, errors);

  /* ---------- mobile overflow ---------- */
  const m = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const mErrors = [];
  m.on('pageerror', e => mErrors.push(String(e)));
  await m.goto(URL);
  await m.waitForFunction(() => window.__godsNumber && window.__godsNumber.fold.ready, null, { timeout: 15000 });
  await m.waitForTimeout(500);
  const mobile = await m.evaluate(() => ({
    vw: document.documentElement.clientWidth,
    sw: document.documentElement.scrollWidth,
    navHidden: getComputedStyle(document.querySelector('.nav-links')).display === 'none',
    outlierCols: getComputedStyle(document.querySelector('.outlier-notes')).gridTemplateColumns.split(' ').length,
    heroH: Math.round(document.querySelector('.hero').getBoundingClientRect().height),
    what: document.querySelector('.outlier-notes').className
  }));
  check('mobile 390px has no horizontal overflow', mobile.sw <= mobile.vw, mobile);
  check('mobile hides nav and stacks outlier notes', mobile.navHidden && mobile.outlierCols === 1, mobile);
  check('mobile has no JS errors', mErrors.length === 0, mErrors);
  await m.close();

  const failed = checks.filter(c => !c.ok);
  console.log(JSON.stringify({ passed: checks.length - failed.length, failed: failed.length, failures: failed.map(f => f.name) }));
  if (failed.length) console.error(JSON.stringify(failed, null, 2));
  await browser.close();
  process.exit(failed.length ? 1 : 0);
})();
