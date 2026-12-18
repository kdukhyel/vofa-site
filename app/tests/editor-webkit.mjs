// Video editor check in WebKit (Safari's engine), for the timeline bugs of Dec 2026:
//   1. a picked video must appear on the bar (no «ما قدرت أفتح الفيديو.»), with its frames painted;
//   2. the loading screen must lift quickly and the video must play;
//   3. the bar must follow the playing video (no lag, no standing still at the start).
//
// Needs: a running app (BASE, default https://127.0.0.1:8787, e.g. `wrangler dev --local` with a test user and the session
// cookie below), WebKitWebDriver on DRIVER (default http://127.0.0.1:4444, Debian/Ubuntu package webkit2gtk-driver, run under
// Xvfb), selenium-webdriver, and test clips (see tests/README.md). Run: npm run test:editor -- clip1.mp4 clip2.mp4 …
import { Builder, By } from 'selenium-webdriver';
const BASE = process.env.BASE || 'https://127.0.0.1:8787', DRIVER = process.env.DRIVER || 'http://127.0.0.1:4444';
const COOKIE = process.env.COOKIE || 'testtoken123', MB = process.env.MINIBROWSER || '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser';
const LIMIT = { busyMs: +process.env.BUSY_MS || 6000, lag: +process.env.LAG || 0.1, firstMove: +process.env.FIRST_MOVE || 1200 };
const clipsArg = process.argv.slice(2); if (!clipsArg.length) { console.log('usage: node tests/editor-webkit.mjs clip.mp4 …'); process.exit(2); }
const caps = { browserName: 'MiniBrowser', acceptInsecureCerts: true, 'webkitgtk:browserOptions': { binary: MB, args: ['--automation'] } };

async function one(file) {
  const d = await new Builder().usingServer(DRIVER).withCapabilities(caps).build();
  const r = { file: file.split('/').pop(), fails: [] };
  try {
    await d.manage().window().setRect({ width: 390, height: 844 });
    await d.get(BASE + '/favicon.ico');
    await d.manage().addCookie({ name: '__Host-vs', value: COOKIE, path: '/', secure: true, httpOnly: true });
    await d.get(BASE + '/#post');
    await d.wait(() => d.executeScript('return !!document.getElementById("pNew") && !!window.VofaPost'), 20000);
    await d.executeScript('document.getElementById("pNew").click()');
    await d.wait(() => d.executeScript('return !!document.querySelector("[data-m=reel]")'), 10000);
    await d.executeScript('document.querySelector("[data-m=reel]").click()');
    await d.sleep(300);
    await d.executeScript(`window.__toasts=[]; new MutationObserver(()=>{const t=document.getElementById('toast'); if(t&&t.textContent) window.__toasts.push(t.textContent);}).observe(document.getElementById('toast'),{childList:true,characterData:true,subtree:true});`);
    const inp = await d.findElement(By.id('file'));
    await d.executeScript('const e=arguments[0]; Object.assign(e.style,{display:"block",opacity:1,position:"fixed",top:0,left:0,width:"100px",height:"40px",zIndex:99999})', inp);
    const t0 = Date.now(); await inp.sendKeys(file);
    let st = null;
    while (Date.now() - t0 < 30000) { st = await d.executeScript('return window.VofaPost._t()'); if (st.clips > 0 && !st.busy) break; await d.sleep(100); }
    r.busyMs = Date.now() - t0; r.toasts = await d.executeScript('return window.__toasts');
    if (!st || !st.clips) r.fails.push('clip not on the bar');
    if (r.toasts.some(t => /ما قدرت أفتح/.test(t))) r.fails.push('open failed: ' + r.toasts.join(' | '));
    if (r.busyMs > LIMIT.busyMs) r.fails.push(`loading screen ${r.busyMs} ms > ${LIMIT.busyMs}`);
    r.tries = st && st.tries;
    // frames painted on the bar (share of the strip that isn't the empty brown)
    r.lit = await d.executeScript(`return [...document.querySelectorAll('#vxTrk .vxclip canvas')].map(cv=>{const g=cv.getContext('2d'),W=cv.width,H=cv.height;let lit=0,n=0;for(let x=2;x<W;x+=Math.max(1,Math.floor(W/40))){const p=g.getImageData(x,H>>1,1,1).data;n++;if(Math.abs(p[0]-42)+Math.abs(p[1]-27)+Math.abs(p[2]-21)>30)lit++;}return n?lit/n:0;})`);
    if (!r.lit.length || Math.min(...r.lit) < 0.6) r.fails.push('frames missing on the bar: ' + r.lit.map(x => x.toFixed(2)).join(','));
    // playback: start from 0 and sample the bar against the video
    await d.executeScript('const P=window.VofaPost; if (P._t().playing) document.getElementById("vxPlay").click();');
    await d.sleep(300);
    const sm = await d.executeAsyncScript(`const done=arguments[arguments.length-1], P=window.VofaPost, out=[], t0=performance.now();
      document.getElementById('vxPlay').click();
      let fr=0; const rf=()=>{fr++; if(performance.now()-t0<4000) requestAnimationFrame(rf);}; requestAnimationFrame(rf);
      const iv=setInterval(()=>{const s=P._t(); out.push([performance.now()-t0, s.vidT, s.curT, s.bar, s.playing]); if(performance.now()-t0>4000){clearInterval(iv); out.fps=fr/4; done({out, fps: fr/4});}}, 50);`);
    r.fps = sm.fps; const smp = sm.out, moving = smp.filter(x => x[4]);
    const first = moving.find(x => x[3] > 0.05); r.firstMoveMs = first ? Math.round(first[0]) : null;
    const lags = moving.filter(x => x[0] > 600).map(x => Math.abs(x[3] - x[2]));
    r.maxLag = lags.length ? +Math.max(...lags).toFixed(3) : null;
    const vlags = moving.filter(x => x[0] > 600).map(x => Math.abs(x[3] - x[1]));
    r.maxLagVideo = vlags.length ? +Math.max(...vlags).toFixed(3) : null;
    r.endBar = smp.length ? +smp[smp.length - 1][3].toFixed(2) : null;
    if (!moving.length) r.fails.push('did not play');
    if (r.firstMoveMs == null || r.firstMoveMs > LIMIT.firstMove) r.fails.push('bar stood still at the start: ' + r.firstMoveMs);
    // the bar against the time the editor computed on the last screen frame (exact), and against the video itself
    // (allowing one screen frame: the test machine may draw far fewer than an iPhone's 60 a second)
    if (r.maxLag == null || r.maxLag > LIMIT.lag) r.fails.push(`bar off the playing time by ${r.maxLag} s`);
    if (r.maxLagVideo == null || r.maxLagVideo > LIMIT.lag + 1 / Math.max(5, r.fps || 60)) r.fails.push(`bar behind the video by ${r.maxLagVideo} s at ${r.fps} frames a second`);
    if (r.endBar != null && r.endBar < 2) r.fails.push('bar moved too little: ' + r.endBar);
    // pause hands the place back to the scroller, and dragging the bar moves the video
    const ps = await d.executeAsyncScript(`const done=arguments[arguments.length-1], P=window.VofaPost; document.getElementById('vxPlay').click();
      setTimeout(()=>{ const a=P._t(), sc=document.getElementById('vxSc'), tf=document.getElementById('vxIn').style.transform;
        const off=Math.abs(sc.scrollLeft/a.pps - a.curT), x=Math.round(1.5*a.pps); sc.scrollLeft=x; sc.dispatchEvent(new Event('scroll'));
        setTimeout(()=>{ const b=P._t(); done({ paused: !a.playing, off, tf, scrubT: b.curT, scrubVid: b.vidT }); }, 900); }, 300);`);
    r.pause = ps;
    if (!ps.paused) r.fails.push('did not pause');
    if (ps.tf) r.fails.push('bar left shifted after pause');
    if (ps.off > 0.05) r.fails.push('bar not at the paused time: ' + ps.off);
    if (Math.abs(ps.scrubT - 1.5) > 0.06 || Math.abs(ps.scrubVid - 1.5) > 0.1) r.fails.push(`dragging the bar to 1.5 s left the video at ${ps.scrubVid}`);
  } catch (e) { r.fails.push('error: ' + e.message); }
  finally { await d.quit().catch(() => {}); }
  return r;
}
let bad = 0;
for (const f of clipsArg) { const r = await one(f); console.log(JSON.stringify(r)); if (r.fails.length) bad++; }
console.log(bad ? `FAIL ${bad} of ${clipsArg.length}` : `PASS ${clipsArg.length}`);
process.exit(bad ? 1 : 0);
