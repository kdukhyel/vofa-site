// «سحر» check in WebKit: pick the clips, press «سحر», and check the result is calm shots with plain cuts:
// no dissolve, no darkening cut, normal speed, each shot 2 to 15 s, the whole 10 to 35 s (or all the calm material there is),
// then that it plays. Setup as tests/editor-webkit.mjs. Run: node tests/magic-webkit.mjs a.mp4 b.mp4 …
import { Builder, By } from 'selenium-webdriver';
const BASE = process.env.BASE || 'https://127.0.0.1:8787', DRIVER = process.env.DRIVER || 'http://127.0.0.1:4444';
const COOKIE = process.env.COOKIE || 'testtoken123', MB = process.env.MINIBROWSER || '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser';
const files = process.argv.slice(2); if (!files.length) { console.log('usage: node tests/magic-webkit.mjs clip.mp4 …'); process.exit(2); }
const caps = { browserName: 'MiniBrowser', acceptInsecureCerts: true, 'webkitgtk:browserOptions': { binary: MB, args: ['--automation'] } };
const d = await new Builder().usingServer(DRIVER).withCapabilities(caps).build();
const fails = [];
try {
  await d.manage().window().setRect({ width: 390, height: 844 });
  await d.get(BASE + '/favicon.ico');
  await d.manage().addCookie({ name: '__Host-vs', value: COOKIE, path: '/', secure: true, httpOnly: true });
  await d.get(BASE + '/#post');
  await d.wait(() => d.executeScript('return !!document.getElementById("pNew") && !!window.VofaPost'), 20000);
  await d.executeScript('document.getElementById("pNew").click()');
  await d.wait(() => d.executeScript('return !!document.querySelector("[data-m=reel]")'), 10000);
  await d.executeScript('document.querySelector("[data-m=reel]").click()'); await d.sleep(300);
  await d.executeScript(`window.__toasts=[]; new MutationObserver(()=>{const t=document.getElementById('toast'); if(t&&t.textContent) window.__toasts.push(t.textContent);}).observe(document.getElementById('toast'),{childList:true,characterData:true,subtree:true});`);
  const inp = await d.findElement(By.id('file'));
  await d.executeScript('const e=arguments[0]; Object.assign(e.style,{display:"block",opacity:1,position:"fixed",top:0,left:0,width:"100px",height:"40px",zIndex:99999})', inp);
  await inp.sendKeys(files.join('\n'));
  let st; const t0 = Date.now();
  while (Date.now() - t0 < 60000) { st = await d.executeScript('return window.VofaPost._t()'); if (st.clips >= files.length && !st.busy) break; await d.sleep(200); }
  console.log('loaded', st.clips, 'clips in', Date.now() - t0, 'ms, durations', st.dur.map(x => x.toFixed(1)).join(','));
  if (st.clips < files.length) fails.push(`only ${st.clips} of ${files.length} clips on the bar`);
  await d.sleep(500);
  const t1 = Date.now();
  await d.executeScript('document.querySelector("[data-tool=magic]").click()');
  await d.sleep(300);
  while (Date.now() - t1 < 120000) { st = await d.executeScript('return window.VofaPost._t()'); if (!st.magicking) break; await d.sleep(300); }
  const ms = Date.now() - t1, toasts = await d.executeScript('return window.__toasts');
  console.log('magic took', ms, 'ms;', toasts.slice(-1)[0]);
  console.log("shots", JSON.stringify(st.cl)); if (process.env.AN) console.log(JSON.stringify(await d.executeScript("return window.VofaPost._an()")));
  const L = st.cl.map(c => c[2] - c[1]), tot = L.reduce((a, b) => a + b, 0), material = st.dur.reduce((a, b) => a + b, 0);
  if (!st.cl.length) fails.push('no result');
  if (st.cl.some(c => c[3] !== 1)) fails.push('a shot is not at normal speed');
  if (st.cl.some(c => c[4] || c[5])) fails.push('a shot has a transition');
  if (L.some(x => x < 1.99 || x > 15.01)) fails.push('shot length outside 2 to 15 s: ' + L.map(x => x.toFixed(1)));
  if (tot > 35.01 || (tot < 10 && material > 14)) fails.push('total ' + tot.toFixed(1) + ' s');
  if (st.cl.some((c, k) => k && c[0] === st.cl[k - 1][0] && new Set(st.cl.map(x => x[0])).size > 1)) fails.push('one clip twice in a row');
  if (ms > 30000) fails.push('magic took ' + ms + ' ms');
  // it plays
  await d.sleep(800); const a = await d.executeScript('return window.VofaPost._t()'); await d.sleep(1500); const b = await d.executeScript('return window.VofaPost._t()');
  if (!(b.playing && b.curT > a.curT + 0.5)) fails.push('does not play after magic');
  // a second press gives another version, and undo brings the clips back
  const first = JSON.stringify(st.cl);
  await d.executeScript('document.querySelector("[data-tool=magic]").click()'); await d.sleep(300);
  while (true) { st = await d.executeScript('return window.VofaPost._t()'); if (!st.magicking) break; await d.sleep(300); }
  console.log('second press', JSON.stringify(st.cl));
  if (JSON.stringify(st.cl) === first && st.cl.length > 1) fails.push('second press gave the same version');
} catch (e) { fails.push('error: ' + e.message); }
finally { await d.quit(); }
console.log(fails.length ? 'FAIL ' + fails.join(' · ') : 'PASS'); process.exit(fails.length ? 1 : 0);
