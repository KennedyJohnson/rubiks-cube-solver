// Synthetic photos: render each face of a known scrambled cube as an image
// (perspective, lighting gradient, noise, blur, JPEG), load it through the
// real file input, and check the decoded 3x3 grid matches the face it came
// from. Lighting is varied (warm / cool / dim) and one case is rotated.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('../playwright.cjs');

const ROOT = path.join(__dirname, '..');
const TYPES = { '.html': 'text/html', '.gz': 'application/gzip' };
function serve() {
  const server = http.createServer((req, res) => {
    const rel = decodeURIComponent(req.url.split('?')[0]).replace(/^\/+/, '') || 'index.html';
    const file = path.join(ROOT, rel);
    if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
      res.writeHead(404); res.end('no'); return;
    }
    res.writeHead(200, { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise(r => server.listen(0, '127.0.0.1', () => r({ server, port: server.address().port })));
}

// drawn inside the page, so it needs no canvas package
const SYNTH = String.raw`
window.__synth = function(grid, o){
  o = o || {};
  const place = o.place || null;              // {scale, dx, dy}: face inside a scene
  const W = o.W || 480;
  const rgb = grid.map(h => [parseInt(h.slice(1,3),16), parseInt(h.slice(3,5),16), parseInt(h.slice(5,7),16)]);
  // projective map of the unit square onto a slightly tilted quad
  const q = o.quad || [[-0.02,-0.01],[1.03,0.00],[1.01,1.02],[0.00,1.00]];
  function homography(src, dst){
    const A = [], b = [];
    for(let i=0;i<4;i++){
      const [x,y] = src[i], [u,v] = dst[i];
      A.push([x,y,1,0,0,0,-u*x,-u*y]); b.push(u);
      A.push([0,0,0,x,y,1,-v*x,-v*y]); b.push(v);
    }
    for(let i=0;i<8;i++){
      let p = i;
      for(let r=i;r<8;r++) if(Math.abs(A[r][i]) > Math.abs(A[p][i])) p = r;
      if(p !== i){ const t = A[p]; A[p] = A[i]; A[i] = t; const tb = b[p]; b[p] = b[i]; b[i] = tb; }
      const d = A[i][i] || 1e-9;
      for(let r=i+1;r<8;r++){
        const f = A[r][i]/d;
        if(!f) continue;
        for(let c=i;c<8;c++) A[r][c] -= f*A[i][c];
        b[r] -= f*b[i];
      }
    }
    const h = new Array(8);
    for(let i=7;i>=0;i--){
      let s = b[i];
      for(let c=i+1;c<8;c++) s -= A[i][c]*h[c];
      h[i] = s/(A[i][i] || 1e-9);
    }
    return ([x,y]) => {
      const d = h[6]*x + h[7]*y + 1;
      return [(h[0]*x + h[1]*y + h[2])/d, (h[3]*x + h[4]*y + h[5])/d];
    };
  }
  const H = homography([[0,0],[1,0],[1,1],[0,1]], q);
  const toPx = ([x,y]) => [x*FS, y*FS];

  const face = document.createElement('canvas');
  const FS = place ? Math.round(W * place.scale) : W;
  face.width = FS; face.height = FS;
  const ctx = face.getContext('2d');
  ctx.fillStyle = '#111'; ctx.fillRect(0,0,FS,FS);
  // the black body around the stickers
  ctx.beginPath();
  q.forEach((p,i) => { const [x,y] = toPx(p); i ? ctx.lineTo(x,y) : ctx.moveTo(x,y); });
  ctx.closePath(); ctx.fillStyle = '#0d0d0f'; ctx.fill();

  const gains = o.gains || [1,1,1];
  const dim = o.dim == null ? 1 : o.dim;
  const grad = o.grad == null ? 0.25 : o.grad;
  const gap = o.gap == null ? 0.035 : o.gap;
  const inset = gap/3;
  for(let r=0;r<3;r++) for(let c=0;c<3;c++){
    const x0 = c/3 + inset, x1 = (c+1)/3 - inset;
    const y0 = r/3 + inset, y1 = (r+1)/3 - inset;
    const pts = [[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(p => toPx(H(p)));
    // lighting: darker away from the top-left, plus the global cast
    const cx = (x0+x1)/2, cy = (y0+y1)/2;
    const l = Math.max(0.15, 1 + grad*(0.5 - (cx+cy)/2));
    const col = rgb[r*3+c].map((v,i) => Math.max(0, Math.min(255, v*gains[i]*dim*l)));
    ctx.beginPath();
    pts.forEach((p,i) => i ? ctx.lineTo(p[0],p[1]) : ctx.moveTo(p[0],p[1]));
    ctx.closePath();
    ctx.fillStyle = 'rgb('+col.map(v=>Math.round(v)).join(',')+')';
    ctx.fill();
  }
  if(o.glare){
    const g = ctx.createRadialGradient(FS*0.62, FS*0.3, 0, FS*0.62, FS*0.3, FS*0.2);
    g.addColorStop(0, 'rgba(255,255,255,.55)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0,0,FS,FS);
  }
  if(o.vignette){
    const g = ctx.createRadialGradient(FS/2,FS/2,FS*0.25, FS/2,FS/2,FS*0.72);
    g.addColorStop(0,'rgba(0,0,0,0)');
    g.addColorStop(1,'rgba(0,0,0,'+(o.vignette===true?0.45:o.vignette)+')');
    ctx.fillStyle = g; ctx.fillRect(0,0,FS,FS);
  }
  if(o.topLight){                       // ceiling light: the top rows wash out
    const g = ctx.createLinearGradient(0,0,0,FS);
    g.addColorStop(0,'rgba(255,255,255,'+o.topLight+')');
    g.addColorStop(0.55,'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(0,0,FS,FS);
  }
  if(o.finger){                         // a thumb over one corner
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(FS*0.08, FS*0.88, FS*0.30, FS*0.20, -0.5, 0, 7);
    ctx.fillStyle = '#8a5a44'; ctx.fill();
    ctx.restore();
  }
  if(o.moire){                          // photographing a screen
    const img = ctx.getImageData(0,0,FS,FS), d = img.data;
    for(let yy=0; yy<FS; yy++) for(let xx=0; xx<FS; xx++){
      const k = ((yy*FS+xx)<<2);
      const f = 0.86 + 0.14*Math.sin(xx*1.7)*Math.sin(yy*1.3);
      d[k] = Math.min(255, d[k]*f); d[k+1] = Math.min(255, d[k+1]*f); d[k+2] = Math.min(255, d[k+2]*f);
    }
    ctx.putImageData(img,0,0);
  }
  // a seeded PRNG when o.seed is given, so a rendered case is reproducible
  let rs = o.seed == null ? 0 : (o.seed >>> 0);
  const rnd = o.seed == null ? Math.random : () => {
    rs = (Math.imul(rs, 1664525) + 1013904223) >>> 0; return rs / 4294967296;
  };
  if(o.noise){
    const img = ctx.getImageData(0,0,FS,FS), d = img.data;
    for(let i=0;i<d.length;i+=4){
      const n = (rnd()*2-1)*o.noise;
      d[i] = Math.max(0,Math.min(255,d[i]+n));
      d[i+1] = Math.max(0,Math.min(255,d[i+1]+n));
      d[i+2] = Math.max(0,Math.min(255,d[i+2]+n));
    }
    ctx.putImageData(img,0,0);
  }
  let out = face;
  if(place){
    const cv = document.createElement('canvas');
    cv.width = W; cv.height = W;
    const c = cv.getContext('2d');
    // a room: wall gradient, a window, some clutter
    const bg = c.createLinearGradient(0,0,0,W);
    bg.addColorStop(0,'#8f9298'); bg.addColorStop(1,'#6a6d74');
    c.fillStyle = bg; c.fillRect(0,0,W,W);
    if(!place.plainBg){
      c.fillStyle = '#d8dde3'; c.fillRect(W*0.04,W*0.06,W*0.22,W*0.3);
      c.fillStyle = '#40503e'; c.fillRect(W*0.72,W*0.55,W*0.2,W*0.3);
      c.fillStyle = '#8a5a44'; c.fillRect(W*0.55,W*0.72,W*0.4,W*0.28);
    }
    c.drawImage(face, W*place.dx, W*place.dy);
    out = cv;
  }
  if(o.blur){
    const cv2 = document.createElement('canvas'); cv2.width = out.width; cv2.height = out.height;
    const c2 = cv2.getContext('2d');
    c2.filter = 'blur('+o.blur+'px)';
    c2.drawImage(out,0,0);
    out = cv2;
  }
  if(o.rot){
    const cv3 = document.createElement('canvas'); cv3.width = out.width; cv3.height = out.height;
    const c3 = cv3.getContext('2d');
    c3.translate(out.width/2,out.height/2); c3.rotate(o.rot*Math.PI/2);
    c3.drawImage(out,-out.width/2,-out.height/2);
    out = cv3;
  }
  return o.jpeg ? out.toDataURL('image/jpeg', o.jpeg) : out.toDataURL('image/png');
};
`;

// A square face on a plane, tilted by `deg` about one axis (or rolled in the
// picture) and projected the way a camera sees it: corners at z = 0 rotated,
// pushed `d` away, projected 1/z, scaled to fit the frame. This is a real
// perspective drawing, not an arbitrary quad, so "35deg tilt" means 35 degrees.
function tiltQuad(deg, axis, rollDeg, d) {
  let pts = [[-0.5, -0.5, 0], [0.5, -0.5, 0], [0.5, 0.5, 0], [-0.5, 0.5, 0]];
  const th = (deg || 0) * Math.PI / 180;
  const c = Math.cos(th), s = Math.sin(th);
  pts = pts.map(p => {
    if (axis === 'y') return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
    if (axis === 'x') return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c];
    return p;
  });
  pts = pts.map(p => [p[0], p[1], p[2] + (d || 2.2)]);
  let q = pts.map(p => [p[0] / p[2], p[1] / p[2]]);
  if (rollDeg) {
    const r = rollDeg * Math.PI / 180, rc = Math.cos(r), rs = Math.sin(r);
    q = q.map(([x, y]) => [x * rc - y * rs, x * rs + y * rc]);
  }
  const xs = q.map(p => p[0]), ys = q.map(p => p[1]);
  const minx = Math.min(...xs), maxx = Math.max(...xs);
  const miny = Math.min(...ys), maxy = Math.max(...ys);
  const span = Math.max(maxx - minx, maxy - miny), pad = 0.04;
  const k = (1 - 2 * pad) / span;
  const cx = (minx + maxx) / 2, cy = (miny + maxy) / 2;
  return q.map(([x, y]) => [+(0.5 + (x - cx) * k).toFixed(4), +(0.5 + (y - cy) * k).toFixed(4)]);
}

const CASES = [
  { name: 'plain', opts: {}, seed: 11 },
  { name: 'plain, other scramble', opts: {}, seed: 77 },
  { name: 'warm + noise + blur + jpeg', opts: { gains: [1.16, 1.0, 0.78], dim: 0.92, grad: 0.3, noise: 7, blur: 0.7, jpeg: 0.62 }, seed: 23 },
  { name: 'cool + dim', opts: { gains: [0.83, 0.98, 1.14], dim: 0.5, grad: 0.22, noise: 9, blur: 0.9, jpeg: 0.6 }, seed: 5 },
  { name: 'rotated 90 ccw (one Rotate click)', opts: { rot: 3, gains: [1.1, 0.98, 0.86], noise: 5, blur: 0.6, jpeg: 0.7 }, seed: 41 },
  { name: 'specular glare + vignette', opts: { glare: true, vignette: true, gains: [1.04, 1.0, 0.96], noise: 6, blur: 0.5, jpeg: 0.65 }, seed: 8 },
  { name: 'warm, near-orange reds', opts: { gains: [1.22, 1.02, 0.74], dim: 0.8, grad: 0.4, noise: 8, blur: 0.8, jpeg: 0.55 }, seed: 31 },
];

(async () => {
  const { server, port } = await serve();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${port}/index.html`);
  await page.waitForSelector('#movepad button');
  await page.addScriptTag({ content: SYNTH });

  const report = [];
  for (const testCase of CASES) {
    // one scrambled cube per case, so every face has mixed colours; the seed
    // keeps a failing case reproducible
    const grids = await page.evaluate(seed => {
      const R = window.__rubiks;
      let s = seed >>> 0;
      const rnd = () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
      const names = ['R', 'L', 'U', 'D', 'F', 'B'];
      let prev = '';
      for (let i = 0; i < 18; i++) {
        let face;
        do { face = names[Math.floor(rnd() * 6)]; } while (face === prev);
        prev = face;
        R.applyMoveInstant(parseMove(face + (rnd() < 0.5 ? "'" : '')));
      }
      return R.photo.facelets();
    }, testCase.seed);
    const palette = await page.evaluate(() => {
      const s = getComputedStyle(document.documentElement);
      return { w: s.getPropertyValue('--c-w').trim(), y: s.getPropertyValue('--c-y').trim(),
               o: s.getPropertyValue('--c-o').trim(), r: s.getPropertyValue('--c-r').trim(),
               g: s.getPropertyValue('--c-g').trim(), b: s.getPropertyValue('--c-b').trim() };
    });

    await page.click('#reset');
    await page.click('#photo-open');
    // reopening keeps the last scan; start over so this case scans six fresh faces
    if (await page.isVisible('#photo-restart')) await page.click('#photo-restart');
    const wrongCells = [];
    const prompted = [];
    let flagged = 0;
    for (let step = 0; step < 6; step++) {
      const key = await page.evaluate(s => window.__rubiks.photo.steps[s], step);
      const hexes = grids[key].map(c => palette[c]);
      const dataURL = await page.evaluate(([g, o]) => window.__synth(g, o),
        [hexes, Object.assign({ seed: testCase.seed }, testCase.opts)]);
      const mime = dataURL.slice(5, dataURL.indexOf(';'));
      await page.setInputFiles('#photo-file', {
        name: testCase.name.replace(/\W+/g, '-') + '-' + step + (mime === 'image/jpeg' ? '.jpg' : '.png'),
        mimeType: mime,
        buffer: Buffer.from(dataURL.split(',')[1], 'base64'),
      });
      await page.waitForFunction(() => document.querySelectorAll('#photo-swatches button').length === 9,
        null, { timeout: 10000 });
      if (testCase.opts.rot) {
        const turns = (4 - testCase.opts.rot) % 4;
        for (let i = 0; i < turns; i++) await page.click('#photo-rot');
      }
      // an unsure frame now asks for a retake; take "Use anyway" so the
      // decode itself is still measured, and record that it asked
      const prompt = await page.evaluate(() => ({
        shown: !document.getElementById('photo-retake').hidden,
        why: document.getElementById('photo-retake-why').textContent,
        useAnyway: !document.getElementById('photo-use-anyway').hidden,
      }));
      if (prompt.shown) {
        prompted.push(key + ': ' + prompt.why);
        if (prompt.useAnyway) await page.click('#photo-use-anyway');
      }
      const got = await page.evaluate(() => ({
        cells: [...document.querySelectorAll('#photo-swatches button')].map(b => b.dataset.c),
        low: [...document.querySelectorAll('#photo-swatches button')].map(b => b.classList.contains('low')),
      }));
      flagged += got.low.filter(Boolean).length;
      for (let i = 0; i < 9; i++) if (got.cells[i] !== grids[key][i])
        wrongCells.push(key + '#' + i + ' ' + got.cells[i] + '≠' + grids[key][i] + (got.low[i] ? ' (flagged)' : ''));
      await page.click('#photo-next');
    }
    // the review pass re-anchors all six faces on their centres
    const review = await page.evaluate(() =>
      [...document.querySelectorAll('#review-net button')].map(b => b.dataset.c));
    const net = await page.evaluate(reviewCells => {
      const out = {};
      window.__rubiks.photo.steps.forEach((key, s) => { out[key] = reviewCells.slice(s * 9, s * 9 + 9); });
      return out;
    }, review);
    const reviewWrong = [];
    for (const key of Object.keys(grids)) for (let i = 0; i < 9; i++)
      if (net[key][i] !== grids[key][i]) reviewWrong.push(key + '#' + i + ' ' + net[key][i] + '≠' + grids[key][i]);
    report.push({ case: testCase.name, wrongCells, reviewWrong, flaggedPreviewCells: flagged + '/54',
      prompted: prompted.length ? prompted : '-' });
    await page.click('#photo-close');
  }

  // ---- single-frame cases: awkward light, framing and glare ----
  // Each is decoded on its own and judged against what it is: a clean result, a
  // result with named doubtful cells, or a refusal. None may come back as a
  // solid wrong answer.
  const WHITE_FACE = [['w','y','g'],['r','w','r'],['y','y','r']];
  const WARM_FACE = [['y','r','o'],['y','w','r'],['o','y','r']];     // mostly warm stickers
  const BLUE_FACE = [['b','w','b'],['g','b','o'],['o','g','b']];
  const steps = await page.evaluate(() => window.__rubiks.photo.steps);
  const targets = await page.evaluate(() => window.__rubiks.photo.targets);
  const palette = await page.evaluate(() => {
    const st = getComputedStyle(document.documentElement);
    const out = {};
    for (const c of ['w','y','o','r','g','b']) out[c] = st.getPropertyValue('--c-' + c).trim();
    return out;
  });
  const DIRECT = [
    { name: 'mostly warm face', rows: WARM_FACE, opts: { gains: [1.2,1.02,0.76], dim: 0.9, grad: 0.3, noise: 6, blur: 0.6, jpeg: 0.62 } },
    { name: 'strong blue cast', rows: WHITE_FACE, opts: { gains: [0.74,0.94,1.28], dim: 0.9, grad: 0.2, noise: 6, blur: 0.7, jpeg: 0.65 } },
    { name: 'tungsten', rows: WHITE_FACE, opts: { gains: [1.25,1.0,0.7], dim: 0.85, grad: 0.25, noise: 6, blur: 0.7, jpeg: 0.65 } },
    { name: 'moire off a screen', rows: BLUE_FACE, opts: { moire: true, dim: 0.95, noise: 5, jpeg: 0.6 } },
    { name: 'strong vignette', rows: WHITE_FACE, opts: { vignette: 0.62, dim: 0.95, noise: 5, blur: 0.6, jpeg: 0.65 } },
    { name: 'motion blur', rows: WHITE_FACE, opts: { blur: 5, dim: 0.95, noise: 5, jpeg: 0.6 }, allow: [0,1,2,3,4,5,6,7,8] },
    { name: 'finger over a corner', rows: WHITE_FACE, opts: { finger: true, dim: 0.95, noise: 5, blur: 0.5, jpeg: 0.65 }, allow: [6] },
    { name: 'low-res phone shot', rows: WHITE_FACE, opts: { W: 150, dim: 0.95, noise: 8, jpeg: 0.55 }, allow: [0,1,2,3,4,5,6,7,8] },
    { name: 'ceiling light on the top row', rows: WHITE_FACE, opts: { topLight: 0.55, dim: 0.95, noise: 5, blur: 0.6, jpeg: 0.6 }, allow: [0,1,2] },
    // a face that fills ~78% of the square can be read with the wall as extra
    // cells: exactly why the guide says to fill the square (reported below)
    { name: 'shifted face in a room', rows: WHITE_FACE, opts: { place: { scale: 0.78, dx: 0.14, dy: 0.06 }, plainBg: true, dim: 0.95, noise: 5, jpeg: 0.6 }, allow: [6,7] },
    // perspective: the four corners, not a parallelogram. tilting the face is
    // what the affine fit alone gets wrong, especially the corner cells
    { name: '30 degree yaw', rows: WHITE_FACE, opts: { quad: tiltQuad(30, 'y'), dim: 0.95, noise: 5, blur: 0.5, jpeg: 0.7 } },
    { name: '40 degree yaw', rows: WARM_FACE, opts: { quad: tiltQuad(40, 'y'), dim: 0.9, noise: 6, blur: 0.6, jpeg: 0.65 } },
    { name: '35 degree pitch (keystone)', rows: BLUE_FACE, opts: { quad: tiltQuad(35, 'x'), dim: 0.95, noise: 5, blur: 0.5, jpeg: 0.7 } },
    { name: 'tilted and rolled 14 degrees', rows: WHITE_FACE, opts: { quad: tiltQuad(25, 'y', 14), dim: 0.95, noise: 5, blur: 0.6, jpeg: 0.65 } },
    { name: 'tilted face, off centre in a room', rows: WARM_FACE, opts: { quad: tiltQuad(35, 'y'), place: { scale: 0.88, dx: 0.06, dy: 0.04 }, dim: 0.95, noise: 5, jpeg: 0.65 } },
    { name: 'big face, shifted up and left', rows: BLUE_FACE, opts: { place: { scale: 0.94, dx: 0.02, dy: 0.0 }, dim: 0.95, noise: 5, jpeg: 0.65 } },
    { name: 'small face in a room', rows: WHITE_FACE, opts: { place: { scale: 0.55, dx: 0.2, dy: 0.2 }, dim: 0.95, noise: 4, jpeg: 0.6 }, expect: 'refused' },
    { name: '60 degree tilt is never called good', rows: WHITE_FACE, opts: { quad: tiltQuad(60, 'x'), dim: 0.95, noise: 4, jpeg: 0.7 }, expect: 'refused' },
    { name: '45 degree pitch (keystone)', rows: BLUE_FACE, opts: { quad: tiltQuad(45, 'x'), blur: 1.5, dim: 0.8, noise: 6, jpeg: 0.5 }, notApprox: true },
    { name: 'rolled 28 degrees', rows: WHITE_FACE, opts: { quad: tiltQuad(0, 'y', 28), dim: 0.95, noise: 5, blur: 0.5, jpeg: 0.65 }, notApprox: true },
    { name: 'defocus, thin seams, dim light', rows: WHITE_FACE, opts: { gap: 0.015, blur: 2.5, dim: 0.5, noise: 8, jpeg: 0.5 }, notApprox: true },
    { name: 'glare caught, not solid', rows: WHITE_FACE, opts: { topLight: 0.75, dim: 1.0, noise: 4, blur: 0.5, jpeg: 0.6 }, allow: [0,1,2], mustFlag: true },
    { name: 'blank wall', block: true, expect: 'refused' },
  ];
  const direct = [];
  for (const c of DIRECT) {
    const url = c.block
      ? await page.evaluate(() => {
          const W = 420, cv = document.createElement('canvas');
          cv.width = cv.height = W;
          const x = cv.getContext('2d');
          const g = x.createLinearGradient(0, 0, 0, W);
          g.addColorStop(0, '#9a9da3'); g.addColorStop(1, '#7b7e85');
          x.fillStyle = g; x.fillRect(0, 0, W, W);
          return cv.toDataURL('image/png');
        })
      : await page.evaluate(([g, o]) => window.__synth(g, o),
          [c.rows.flat().map(k => palette[k]), Object.assign({ seed: c.seed || 7 }, c.opts)]);
    const centre = c.rows ? c.rows[1][1] : 'w';
    const key = steps.find(k => targets[k] === centre);
    const r = await page.evaluate(async ([url, key]) => {
      const P = window.__rubiks.photo;
      const img = await new Promise((res, rej) => {
        const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = url;
      });
      P.session.faces = {};
      P.session.step = P.steps.indexOf(key);
      const dec = P.decode(img, 0);
      return { ok: dec.bounds.ok, reason: dec.bounds.reason || null,
               size: +dec.bounds.size.toFixed(2), score: +dec.bounds.score.toFixed(2),
               method: dec.bounds.method, edgeRatio: dec.bounds.edgeRatio == null ? null : +dec.bounds.edgeRatio.toFixed(2),
               approx: dec.bounds.approximate, grid: dec.grid, low: dec.low, verdict: P.assess(dec) };
    }, [url, key]);
    const expect = c.expect || 'decode';
    const want = c.rows ? c.rows.flat() : null;
    const wrong = want ? r.grid.map((g, i) => (g === want[i] ? null : i)).filter(i => i !== null) : [];
    const allow = c.allow || [];
    const verdict = r.verdict;
    const pass = expect === 'refused'
      ? verdict.level !== 'ok'
      : r.ok && wrong.every(i => allow.includes(i)) &&
        (!c.notApprox || !r.approx) &&
        (!c.mustFlag || wrong.every(i => r.low[i]));
    direct.push({ name: c.name, expect, ok: r.ok, reason: r.reason, size: r.size, score: r.score,
      method: r.method, edgeRatio: r.edgeRatio, approx: r.approx,
      grid: r.grid.join(''), want: want ? want.join('') : '-', wrong, flagged: r.low.filter(Boolean).length,
      verdict: verdict.level, why: verdict.message || '', pass });
  }
  const directFail = direct.filter(d => !d.pass);

  // ---- a rotated, keystoned face drawn from a known lattice ----
  // The grid is drawn inside an exact quad, so the corners the fit reports can
  // be compared with the truth. A plain affine square cannot follow perspective,
  // so the error reported for an "affine" method is the size of that limitation.
  const KEYSTONE = [[0.10,0.02],[0.99,0.14],[0.90,1.00],[0.01,0.86]];
  const keyUrl = await page.evaluate(([g,o]) => window.__synth(g,o),
    [WHITE_FACE.flat().map(c => palette[c]), { quad: KEYSTONE, W: 480 }]);
  const key = await page.evaluate(async ([url,truth]) => {
    const P = window.__rubiks.photo;
    P.session.faces = {}; P.session.step = 0;
    const img = await new Promise((res,rej) => { const i=new Image(); i.onload=()=>res(i); i.onerror=rej; i.src=url; });
    const dec = P.decode(img,0), bd = dec.bounds;
    const got = bd.quad || [[-1.5,-1.5],[1.5,-1.5],[1.5,1.5],[-1.5,1.5]]
      .map(([u,v]) => { const p = bd.map(u,v); return [p[0],p[1]]; });
    const err = got.map((p,i) => Math.round(Math.hypot(p[0]-truth[i][0], p[1]-truth[i][1])));
    return { method: bd.method, grid: dec.grid.join(''),
      gap: bd.seam ? +bd.seam.gap.toFixed(2) : null,
      err, meanErr: Math.round(err.reduce((a,b)=>a+b,0)/4) };
  }, [keyUrl, KEYSTONE.map(([x,y]) => [x*384, y*384])]);
  const keyPass = key.grid === WHITE_FACE.flat().join('') && key.gap >= 0.5 &&
    key.meanErr <= (key.method === 'quad' ? 30 : 90);
  direct.push({ name: 'keystoned face, known corners', expect: 'decode', ok: true,
    size: null, score: null, grid: key.grid, want: WHITE_FACE.flat().join(''), wrong: [],
    flagged: 0, verdict: '-', why: key.method + ', mean corner error ' + key.meanErr + 'px (' + key.err.join('/') + ')',
    pass: keyPass });


  const allWrong = report.flatMap(r => r.wrongCells);
  const allReview = report.flatMap(r => r.reviewWrong);
  const cells = report.length * 54;
  console.log(JSON.stringify({ errors, report, direct,
    previewWrong: allWrong.length, reviewWrong: allReview.length,
    previewCorrect: cells - allWrong.length, reviewCorrect: cells - allReview.length, cells,
    directPass: direct.length - directFail.length, directTotal: direct.length }, null, 1));
  // the per-face swatches are a first guess in whatever anchors that step has
  // (a cell can show orange as yellow in dim, tinted light, which is why unsure
  // cells are outlined); the review pass re-matches all 54 cells on the six
  // centres and that is the grid the solver gets, so it has to be exact
  const ok = errors.length === 0 && allReview.length === 0 && directFail.length === 0 &&
    report.length === CASES.length && report.every(r => r.wrongCells.length <= 4);
  console.log(ok ? 'PASS' : 'FAIL');
  await browser.close();
  server.close();
  process.exit(ok ? 0 : 1);
})();
