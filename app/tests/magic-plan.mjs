// «سحر» plan test: runs the pure planning code from public/post.js.txt (between @magic-plan-start and @magic-plan-end) in Node.
// node tests/magic-plan.mjs
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../public/post.js.txt', import.meta.url), 'utf8');
const body = src.slice(src.indexOf('// @magic-plan-start'), src.indexOf('// @magic-plan-end'));
const { frameFeat, motionOf, magicPlan, MAG } = new Function(body + '; return { frameFeat, motionOf, magicPlan, MAG };')();
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };

// 1) camera movement from two pictures: a textured scene moved across, then in
const W = 64, H = 114, tex = (x, y) => 128 + 30 * Math.sin(x * 0.31 + y * 0.07) + 25 * Math.cos(y * 0.19 - x * 0.05) + 20 * Math.sin(x * 0.13 + y * 0.29 + 1) + 35 * Math.exp(-((x - 30) ** 2 + (y - 60) ** 2) / 120) - 30 * Math.exp(-((x - 45) ** 2 + (y - 30) ** 2) / 60);
const pic = (fx) => { const Y = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const [u, v] = fx(x, y); Y[y * W + x] = tex(u, v); } return Y; };
const A = pic((x, y) => [x, y]);
const m1 = motionOf(A, pic((x, y) => [x - 3, y + 2]), W, H);
ok(Math.abs(m1.dx * W - 3) < 0.8 && Math.abs(m1.dy * H + 2) < 0.8 && Math.abs(m1.z - 1) < 0.015, `moved across: dx ${(m1.dx * W).toFixed(2)} px, dy ${(m1.dy * H).toFixed(2)} px, z ${m1.z.toFixed(3)}`);
const m2 = motionOf(A, pic((x, y) => [W / 2 + (x - W / 2) / 1.04, H / 2 + (y - H / 2) / 1.04]), W, H);
ok(Math.abs(m2.z - 1.04) < 0.012 && Math.abs(m2.dx * W) < 0.8, `moved in: z ${m2.z.toFixed(3)} (1.04)`);
const m3 = motionOf(A, pic((x, y) => [x * 1.7 + 40, y * 0.6 + 90]), W, H);
ok(m3.res > m1.res * 2, `a different scene leaves a large remainder: ${m3.res.toFixed(3)} vs ${m1.res.toFixed(3)}`);
// 2) how close a shot is: a sharp middle on a soft background scores higher than detail everywhere
const rgba = f => { const d = new Uint8ClampedArray(W * H * 4); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const v = f(x, y), p = (y * W + x) * 4; d[p] = v; d[p + 1] = v * 0.8; d[p + 2] = v * 0.6; d[p + 3] = 255; } return d; };
const closeF = frameFeat(rgba((x, y) => (x > W / 3 && x < 2 * W / 3 && y > H / 3 && y < 2 * H / 3) ? tex(x * 3, y * 3) : 120), W, H);
const wideF = frameFeat(rgba((x, y) => tex(x * 3, y * 3)), W, H);
ok(closeF.close > 0.6 && wideF.close < 0.3, `close-up ${closeF.close.toFixed(2)}, wide ${wideF.close.toFixed(2)}`);

// 3) the plan from made-up analyses
const fps = 4, mk = (d, f) => { const a = { fps, t: [], sh: [], sat: [], br: [], close: [], vx: [], vy: [], vz: [], res: [] }; for (let j = 0; j < Math.floor(d * fps); j++) { const t = (j + 0.5) / fps, r = f(t); a.t.push(t); for (const k of ['sh', 'sat', 'br', 'close', 'vx', 'vy', 'vz', 'res']) a[k].push(r[k]); } return a; };
const calm = (o = {}) => ({ sh: 20, sat: 0.3, br: 0.5, close: 0.7, vx: 0.02, vy: 0, vz: 0.01, res: 0.02, ...o });
const an = {
  0: mk(20, t => calm({ close: 0.75 + 0.1 * Math.sin(t / 3) })),                                                   // slow close shot
  1: mk(12, t => t > 4 && t < 7 ? calm({ vx: (Math.floor(t * 4) % 2 ? 0.3 : -0.3) }) : calm({ close: 0.6 })),      // a shake in the middle
  2: mk(9, t => calm({ close: 0.15 + 0.05 * t, vz: 0.06, sh: 16 })),                                               // wide, moving in
  3: mk(6, t => calm({ br: 0.05 }))                                                                                // too dark
};
const dur = { 0: 20, 1: 12, 2: 9, 3: 6 };
const p = magicPlan(an, dur, { seed: 1 });
console.log('  plan', JSON.stringify(p.clips));
ok(p.total >= MAG.minTot && p.total <= MAG.maxTot, `total ${p.total.toFixed(1)} s within 10 to 35`);
ok(p.clips.every(c => c.b - c.a >= MAG.minShot - 0.01 && c.b - c.a <= MAG.maxShot + 0.01), 'every shot 2 to 15 s');
ok(!p.clips.some(c => c.src === 1 && c.a < 7 && c.b > 4), 'no shot covers the shake');
ok(!p.clips.some(c => c.src === 3), 'the dark clip is left out');
ok(p.clips[0].src === 2, 'the wide shot moving in opens');
ok(p.clips[p.clips.length - 1].src === 0, 'the close-up of the product closes');
const ov = p.clips.some((c, k) => p.clips.some((d, n) => n !== k && d.src === c.src && c.a < d.b && d.a < c.b));
ok(!ov, 'no two shots overlap');
ok(p.clips.every((c, k) => k === 0 || c.src !== p.clips[k - 1].src || p.clips.filter(x => x.src !== c.src).length === 0), 'no clip twice in a row');
ok(JSON.stringify(magicPlan(an, dur, { seed: 1 }).clips) === JSON.stringify(p.clips), 'same press, same plan');
const q = magicPlan(an, dur, { seed: 7920 }); ok(JSON.stringify(q.clips) !== JSON.stringify(p.clips), 'next press, another version');
const bt = magicPlan(an, dur, { seed: 1, beat: { p: 0.5, ph: 0 } });
ok(bt.clips.every(c => Math.abs(((c.b - c.a) / 0.5) - Math.round((c.b - c.a) / 0.5)) < 0.03 && c.b - c.a >= 2 - 0.01), 'with a song: every shot a whole number of beats');
ok(magicPlan({ 0: mk(8, t => calm({ vx: (Math.floor(t * 4) % 2 ? 0.3 : -0.3) })) }, { 0: 8 }).clips.length === 0, 'all shaky: no plan, the app says so');
const short = magicPlan({ 0: mk(6, t => calm()) }, { 0: 6 }); ok(short.clips.length >= 1 && short.total <= 6, `short material: uses what there is (${short.total.toFixed(1)} s)`);
// two pieces of one clip never side by side when another order exists
const an2 = { 0: mk(9, t => calm({ close: 0.15 + 0.05 * t, vz: 0.06, sh: 16 })), 1: mk(16, t => t > 7 && t < 9 ? calm({ vx: (Math.floor(t * 4) % 2 ? 0.3 : -0.3) }) : calm({ close: 0.5 })), 2: mk(6, t => calm({ close: 0.95, sh: 30 })) };
for (const seed of [1, 7920, 15839, 23758, 31677]) { const r = magicPlan(an2, { 0: 9, 1: 16, 2: 6 }, { seed }); ok(r.clips.every((c, k) => !k || c.src !== r.clips[k - 1].src), `seed ${seed}: no clip twice in a row (${r.clips.map(c => c.src).join(' ')})`); }
console.log(fails ? `${fails} failed` : 'all passed'); process.exit(fails ? 1 : 0);
