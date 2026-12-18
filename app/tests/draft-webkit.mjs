// The video draft: pick clips, change the edit and the caption, reload the page (as Safari does when it drops a tab),
// open «أنشر» again and choose «كمّل»: the same clips, cuts and caption come back. Then «ابدأ جديد» clears it.
// Setup as tests/editor-webkit.mjs. Run: node tests/draft-webkit.mjs a.mp4 b.mp4
import { Builder, By } from 'selenium-webdriver';
const BASE = process.env.BASE || 'https://127.0.0.1:8787', DRIVER = process.env.DRIVER || 'http://127.0.0.1:4444';
const COOKIE = process.env.COOKIE || 'testtoken123', MB = process.env.MINIBROWSER || '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser';
const files = process.argv.slice(2); if (!files.length) { console.log('usage: node tests/draft-webkit.mjs clip.mp4 …'); process.exit(2); }
const caps = { browserName: 'MiniBrowser', acceptInsecureCerts: true, 'webkitgtk:browserOptions': { binary: MB, args: ['--automation'] } };
const d = await new Builder().usingServer(DRIVER).withCapabilities(caps).build();
const fails = [], T = () => d.executeScript('return window.VofaPost._t()');
const openPage = async () => { await d.get(BASE + '/#post'); await d.wait(() => d.executeScript('return !!document.getElementById("pNew") && !!window.VofaPost'), 20000); };
const dlg = () => d.executeScript('const x=document.querySelector(".dlg h3"); return x ? x.textContent : null');
try {
  await d.manage().window().setRect({ width: 390, height: 844 });
  await d.get(BASE + '/favicon.ico');
  await d.manage().addCookie({ name: '__Host-vs', value: COOKIE, path: '/', secure: true, httpOnly: true });
  await openPage();
  await d.executeScript('indexedDB.deleteDatabase("vofa-draft")'); await d.sleep(300);
  await d.executeScript('document.getElementById("pNew").click()'); await d.sleep(800);
  if (await dlg()) fails.push('a draft was offered with none saved');
  await d.executeScript('document.querySelector("[data-m=reel]").click()'); await d.sleep(300);
  const inp = await d.findElement(By.id('file'));
  await d.executeScript('Object.assign(arguments[0].style,{display:"block",opacity:1,position:"fixed",top:0,left:0,width:"100px",height:"40px",zIndex:99999})', inp);
  await inp.sendKeys(files.join('\n'));
  let st; const t0 = Date.now();
  while (Date.now() - t0 < 60000) { st = await T(); if (st.clips >= files.length && !st.busy) break; await d.sleep(200); }
  // an edit: cut the first clip at 1.5 s and drop its first part; a caption
  await d.executeScript(`const c=document.querySelector('#vxTrk .vxclip[data-k="0"]'); c && c.click();`); await d.sleep(400);
  await d.executeScript(`const s=document.getElementById('vxSc'); s.scrollLeft = 1.5 * window.VofaPost._t().pps;`); await d.sleep(700);
  await d.executeScript(`document.querySelector('[data-tool=split]')?.click()`); await d.sleep(300);
  await d.executeScript(`const c=document.getElementById('capTxt'); c.value='تجربة المسودة'; c.dispatchEvent(new Event('input'))`);
  await d.sleep(2500);
  const before = (await T()).cl; console.log('before', JSON.stringify(before));
  if (before.length !== files.length + 1) fails.push('the test edit (a split) did not happen');
  // a reload, as when Safari drops the tab
  await openPage();
  await d.executeScript('document.getElementById("pNew").click()');
  await d.wait(async () => !!(await dlg()), 8000).catch(() => {});
  const title = await dlg(); console.log('offer:', title);
  if (!title) fails.push('no draft offered after the reload');
  else {
    await d.executeScript('document.querySelector(".dlg [data-y]").click()');
    const t1 = Date.now(); while (Date.now() - t1 < 60000) { st = await T(); if (st.clips >= before.length && !st.busy) break; await d.sleep(200); }
    await d.sleep(500); st = await T(); console.log('after', JSON.stringify(st.cl), 'in', Date.now() - t1, 'ms');
    const key = cl => JSON.stringify(cl.map(c => [Math.round(c[1] * 100) / 100, Math.round(c[2] * 100) / 100, c[3]]));
    if (key(st.cl) !== key(before)) fails.push('clips differ after restore');
    const cap = await d.executeScript('return document.getElementById("capTxt").value');
    if (cap !== 'تجربة المسودة') fails.push('caption not restored: ' + cap);
    const mode = await d.executeScript('return document.querySelector("#mTabs .on")?.dataset.m');
    if (mode !== 'reel') fails.push('mode ' + mode);
    await d.sleep(1200); const a = await T(); await d.executeScript('document.getElementById("vxPlay").click()'); await d.sleep(1500); const b = await T();
    if (!(b.curT > a.curT + 0.5)) fails.push('restored video does not play');
    // «ابدأ جديد» clears it
    await openPage(); await d.executeScript('document.getElementById("pNew").click()');
    await d.wait(async () => !!(await dlg()), 8000).catch(() => {});
    await d.executeScript('document.querySelector(".dlg [data-n]")?.click()'); await d.sleep(800);
    await openPage(); await d.executeScript('document.getElementById("pNew").click()'); await d.sleep(1500);
    if (await dlg()) fails.push('draft still offered after «ابدأ جديد»');
  }
} catch (e) { fails.push('error: ' + e.message); }
finally { await d.quit(); }
console.log(fails.length ? 'FAIL ' + fails.join(' · ') : 'PASS'); process.exit(fails.length ? 1 : 0);
