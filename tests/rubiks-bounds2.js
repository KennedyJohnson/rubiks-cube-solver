const { chromium } = require('/home/ken/.local/lib/node_modules/playwright');
const path = require('path');
(async () => {
  const browser = await chromium.launch();
  const out = [];
  for (const vp of [{width:1280,height:900},{width:753,height:1321},{width:375,height:812},{width:900,height:500},{width:376,height:660},{width:1024,height:380}]) {
    const page = await browser.newPage({ viewport: vp });
    await page.goto('file://' + path.join(__dirname, '..', 'index.html'));
    await page.waitForSelector('#movepad button');
    await page.waitForTimeout(200);
    const r = await page.evaluate(() => {
      const union = () => { let x0=1e9,y0=1e9,x1=-1e9,y1=-1e9;
        for (const e of document.querySelectorAll('.face')){ const b=e.getBoundingClientRect(); x0=Math.min(x0,b.left); y0=Math.min(y0,b.top); x1=Math.max(x1,b.right); y1=Math.max(y1,b.bottom); }
        return [Math.round(x0),Math.round(y0),Math.round(x1),Math.round(y1)]; };
      const res = [];
      // sweep rotations: drag the view via synthetic pointer events
      const scene = document.getElementById('scene');
      const drags = [[0,0],[100,60],[-80,40],[60,-90]];
      for (const [dx,dy] of drags) {
        scene.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true,clientX:200,clientY:200}));
        scene.dispatchEvent(new PointerEvent('pointermove',{bubbles:true,clientX:200+dx,clientY:200+dy}));
        scene.dispatchEvent(new PointerEvent('pointerup',{bubbles:true,clientX:200+dx,clientY:200+dy}));
        res.push(union());
      }
      const s = document.querySelector('.scene').getBoundingClientRect();
      const h = document.querySelector('header').getBoundingClientRect();
      const c = document.querySelector('.controls').getBoundingClientRect();
      const f = document.querySelector('.foot').getBoundingClientRect();
      return { cubes: res, scene:[Math.round(s.top),Math.round(s.bottom)], headerBottom:Math.round(h.bottom), ctrlTop:Math.round(c.top), footTop:Math.round(f.top),
        page:document.body.scrollHeight, vh:innerHeight };
    });
    const worstTop = Math.min(...r.cubes.map(c=>c[1]));
    const worstBot = Math.max(...r.cubes.map(c=>c[3]));
    const worstL = Math.min(...r.cubes.map(c=>c[0]));
    const worstR = Math.max(...r.cubes.map(c=>c[2]));
    // wide layouts put the controls beside the cube and must fit one screen
    const wide = vp.width >= 980;
    const ok = worstTop >= r.headerBottom && worstL >= 0 && worstR <= vp.width &&
      (wide ? worstBot <= r.footTop && (r.vh < 760 || r.page <= r.vh + 1)
            : worstBot <= r.ctrlTop);
    out.push({vp:vp.width+'x'+vp.height, cube:[worstTop,worstBot,worstL,worstR], hdr:r.headerBottom, ctrl:r.ctrlTop, foot:r.footTop, page:r.page, vh:r.vh, ok});
    await page.close();
  }
  console.log(JSON.stringify(out,null,1));
  await browser.close();
  process.exit(out.every(o=>o.ok)?0:1);
})();
