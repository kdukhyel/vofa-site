// Finished-video check in WebKit (Safari's engine): pick the clips, press «سحر», make the finished file, then check it with
// ffprobe/ffmpeg: its length matches the timeline, and few frames repeat (old pictures left in the file show as repeats).
// Setup as tests/editor-webkit.mjs. Run: node tests/export-webkit.mjs a.mp4 b.mp4 …
import { Builder, By } from 'selenium-webdriver';
import { writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const BASE = process.env.BASE || 'https://127.0.0.1:8787', DRIVER = process.env.DRIVER || 'http://127.0.0.1:4444';
const COOKIE = process.env.COOKIE || 'testtoken123', MB = process.env.MINIBROWSER || '/usr/lib/x86_64-linux-gnu/webkit2gtk-4.1/MiniBrowser';
const files = process.argv.slice(2); if (!files.length) { console.log('usage: node tests/export-webkit.mjs clip.mp4 …'); process.exit(2); }
const caps = { browserName: 'MiniBrowser', acceptInsecureCerts: true, 'webkitgtk:browserOptions': { binary: MB, args: ['--automation'] } };
const d = await new Builder().usingServer(DRIVER).withCapabilities(caps).build();
const fails = [];
try {
  await d.manage().window().setRect({ width: 390, height: 844 });
  if (!process.env.NOCOOKIE) { await d.get(BASE + '/favicon.ico'); await d.manage().addCookie({ name: '__Host-vs', value: COOKIE, path: '/', secure: true, httpOnly: true }); }
  await d.get(BASE + (process.env.NOCOOKIE ? '/' : '/#post'));
  await d.wait(() => d.executeScript('return !!document.getElementById("pNew") && !!window.VofaPost'), 20000);
  console.log('encoder', await d.executeScript('return !!window.VideoEncoder'), 'ua', await d.executeScript('return navigator.userAgent'));
  await d.executeScript('document.getElementById("pNew").click()');
  await d.wait(() => d.executeScript('return !!document.querySelector("[data-m=reel]")'), 10000);
  await d.executeScript('document.querySelector("[data-m=reel]").click()'); await d.sleep(300);
  const inp = await d.findElement(By.id('file'));
  await d.executeScript('const e=arguments[0]; Object.assign(e.style,{display:"block",opacity:1,position:"fixed",top:0,left:0,width:"100px",height:"40px",zIndex:99999})', inp);
  await inp.sendKeys(files.join('\n'));
  let st; const t0 = Date.now();
  while (Date.now() - t0 < 60000) { st = await d.executeScript('return window.VofaPost._t()'); if (st.clips >= files.length && !st.busy) break; await d.sleep(200); }
  console.log('loaded in', Date.now() - t0, 'ms; frames on the bar', st.th.join(','));
  if (st.th.some(n => !n)) fails.push('a clip has no frames on the bar');
  if (!process.env.NOMAGIC) {
    await d.executeScript('document.querySelector("[data-tool=magic]").click()'); await d.sleep(300);
    while (true) { st = await d.executeScript('return window.VofaPost._t()'); if (!st.magicking) break; await d.sleep(300); }
    console.log('shots', JSON.stringify(st.cl));
  }
  await d.executeScript('document.getElementById("vxPlay").click()'); await d.sleep(200);
  const tl = st.cl.reduce((a, c) => a + (c[2] - c[1]) / c[3], 0);
  await d.manage().setTimeouts({ script: 300000 });
  const r = await d.executeAsyncScript('const done = arguments[arguments.length - 1]; window.VofaPost._render().then(done);');
  if (r.err) throw new Error('render: ' + r.err);
  console.log('rendered in', r.ms, 'ms,', JSON.stringify(r.xs), r.size, 'bytes', r.type, 'WebCodecs', r.enc);
  const out = '/tmp/vofa-export.' + (r.type.includes('webm') ? 'webm' : 'mp4'); writeFileSync(out, Buffer.from(r.b64, 'base64'));
  const probe = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames,width,height,codec_name:format=duration', '-of', 'json', out]).toString());
  const s0 = probe.streams[0], dur = +probe.format.duration, nf = +s0.nb_read_frames;
  console.log('file', s0.codec_name, s0.width + 'x' + s0.height, dur.toFixed(2) + ' s', nf, 'frames; timeline', tl.toFixed(2), 's');
  if (Math.abs(dur - tl) > 0.25) fails.push(`file is ${dur.toFixed(2)} s, timeline ${tl.toFixed(2)} s`);
  // repeated pictures: mpdecimate keeps only frames that differ from the one before; the same shots cut straight from the
  // source clips (at 30 fps) are the yardstick, since calm footage repeats pictures by itself
  const uniq = (args) => { try { return execFileSync('sh', ['-c', `ffmpeg -v info ${args} -vf fps=30,mpdecimate=hi=64*4:lo=64*2:frac=0.1,showinfo -f null - 2>&1 | grep -c " n:"`]).toString().trim() | 0; } catch (e) { return 0; } };
  const kept = uniq(`-i ${out}`);
  let base = 0; st.cl.forEach((c, k) => { base += uniq(`-ss ${c[1]} -t ${((c[2] - c[1])).toFixed(3)} -i ${files[st.base[k]]}`); });
  console.log('different pictures', kept, 'of', nf, '; the same shots from the source:', base);
  if (kept < base * Number(process.env.MINKEEP || 0.9)) fails.push(`only ${kept} different pictures, the source shots have ${base}`);
} catch (e) { fails.push('error: ' + e.message); }
finally { await d.quit(); }
console.log(fails.length ? 'FAIL ' + fails.join(' · ') : 'PASS'); process.exit(fails.length ? 1 : 0);
