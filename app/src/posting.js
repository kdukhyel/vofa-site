// Posting page «أنشر»: media storage (R2), the schedule, published posts, reviews,
// AI help (Cloudflare Workers AI, free daily allowance) and the scheduled publisher.
import { b64u } from './push.js';

const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
const fail = (code, status = 400) => json({ error: code }, status);
const str = (v, max) => typeof v === 'string' ? v.trim().slice(0, max) : '';
const KINDS = ['post', 'carousel', 'reel', 'story', 'review'];
const FEED = ['post', 'carousel', 'reel'];
export const PRODUCTS = ['dates', 'fig', 'basbousa', 'galash', 'baklava', 'layali', 'cheesecake'];
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'video/mp4': 'mp4', 'video/quicktime': 'mov', 'audio/mp4': 'm4a', 'audio/x-m4a': 'm4a', 'audio/mpeg': 'mp3', 'audio/aac': 'aac', 'audio/wav': 'wav', 'audio/x-wav': 'wav' };
const MIME = Object.fromEntries(Object.entries(TYPES).map(([m, e]) => [e, m]));
const KEY = /^p-[\w-]{20,40}\.(jpg|png|mp4|mov|m4a|mp3|aac|wav)$/;
const newKey = ext => 'p-' + b64u.enc(crypto.getRandomValues(new Uint8Array(18))) + '.' + ext;
const okKey = k => typeof k === 'string' && KEY.test(k);
const jsonOf = (v, max = 20000) => { if (v == null) return null; const s = JSON.stringify(v); return s.length > max ? undefined : s; };
const parse = s => { try { return s ? JSON.parse(s) : null; } catch (e) { return null; } };
export const pubBase = env => 'https://' + env.RP_ID;

// ---------- media (R2) ----------
// Small files in one request; large videos in parts (each request stays under the 100 MB limit).
export async function putMedia(req, env) {
  if (!env.MEDIA) return fail('no_storage', 503);
  const type = (req.headers.get('Content-Type') || '').split(';')[0].trim();
  const ext = TYPES[type]; if (!ext) return fail('bad_type');
  const len = +req.headers.get('Content-Length') || 0;
  if (len > 95e6) return fail('too_big', 413);
  const key = newKey(ext);
  await env.MEDIA.put(key, req.body, { httpMetadata: { contentType: type, cacheControl: 'public, max-age=31536000, immutable' } });
  return json({ key });
}
export async function startUpload(req, env) {
  if (!env.MEDIA) return fail('no_storage', 503);
  const b = await req.json().catch(() => ({}));
  const ext = TYPES[b.type]; if (!ext) return fail('bad_type');
  const key = newKey(ext);
  const up = await env.MEDIA.createMultipartUpload(key, { httpMetadata: { contentType: b.type, cacheControl: 'public, max-age=31536000, immutable' } });
  return json({ key, uploadId: up.uploadId });
}
export async function putPart(req, env, url) {
  const key = url.searchParams.get('key'), id = url.searchParams.get('uploadId'), n = +url.searchParams.get('n');
  if (!okKey(key) || !id || !(n >= 1 && n <= 1000)) return fail('bad_request');
  const part = await env.MEDIA.resumeMultipartUpload(key, id).uploadPart(n, req.body);
  return json({ n, etag: part.etag });
}
export async function finishUpload(req, env) {
  const b = await req.json().catch(() => ({}));
  if (!okKey(b.key) || !b.uploadId || !Array.isArray(b.parts)) return fail('bad_request');
  await env.MEDIA.resumeMultipartUpload(b.key, b.uploadId).complete(b.parts.map(p => ({ partNumber: +p.n, etag: String(p.etag) })));
  return json({ key: b.key });
}
async function dropKeys(env, keys) { const k = [...new Set(keys.filter(okKey))]; if (k.length && env.MEDIA) await env.MEDIA.delete(k); }

// Public, unguessable addresses: Instagram fetches the finished files from here.
export async function pub(req, env, key) {
  if (!env.MEDIA || !okKey(key)) return new Response('Not found', { status: 404 });
  const obj = await env.MEDIA.get(key, { range: req.headers, onlyIf: req.headers });
  if (!obj) return new Response('Not found', { status: 404 });
  const h = new Headers(); obj.writeHttpMetadata(h); h.set('ETag', obj.httpEtag); h.set('Accept-Ranges', 'bytes');
  h.set('Cache-Control', 'public, max-age=31536000, immutable');
  if (!('body' in obj)) return new Response(null, { status: 304, headers: h });
  if (obj.range && req.headers.has('Range')) {
    const off = obj.range.offset || 0, len = obj.range.length != null ? obj.range.length : obj.size - off;
    h.set('Content-Range', `bytes ${off}-${off + len - 1}/${obj.size}`); h.set('Content-Length', String(len));
    return new Response(req.method === 'HEAD' ? null : obj.body, { status: 206, headers: h });
  }
  h.set('Content-Length', String(obj.size));
  return new Response(req.method === 'HEAD' ? null : obj.body, { headers: h });
}

// ---------- page data ----------
export async function lastFeedTone(env) {
  const p = await env.DB.prepare(`SELECT tone FROM posts WHERE kind IN ('post','carousel','reel') AND tone IN ('b','c') ORDER BY ts DESC LIMIT 1`).first();
  if (p) return p.tone;
  const s = await env.DB.prepare("SELECT value FROM settings WHERE key = 'last_tone'").first();
  return s && (s.value === 'b' || s.value === 'c') ? s.value : null;
}
export async function postingView(env) {
  const [posts, sched] = await env.DB.batch([
    env.DB.prepare('SELECT id, ts, kind, tone, template, caption, product, thumb_key, reach, likes FROM posts ORDER BY ts DESC LIMIT 120'),
    env.DB.prepare("SELECT id, publish_at, kind, tone, template, story_room, media, framing, video_edit, audio, cover_time, cover_key, out_keys, thumb_key, caption, product, review, status, error FROM schedule WHERE status != 'published' ORDER BY publish_at ASC LIMIT 100")
  ]);
  const last = await lastFeedTone(env);
  // best posting time: feed posts with reach, grouped by weekday + hour in Riyadh
  const by = {};
  for (const p of posts.results) {
    if (!FEED.includes(p.kind) || p.reach == null) continue;
    const d = new Date(p.ts + 3 * 3600e3), k = d.getUTCDay() + '_' + d.getUTCHours();
    (by[k] = by[k] || { day: d.getUTCDay(), hour: d.getUTCHours(), reach: 0, n: 0 }); by[k].reach += p.reach; by[k].n++;
  }
  const best = Object.values(by).map(x => ({ ...x, avg: Math.round(x.reach / x.n) })).sort((a, b) => b.avg - a.avg).slice(0, 3);
  return {
    posts: posts.results,
    schedule: sched.results.map(s => ({ ...s, media: parse(s.media), framing: parse(s.framing), video_edit: parse(s.video_edit), audio: parse(s.audio), out_keys: parse(s.out_keys), review: parse(s.review) })),
    lastTone: last, expected: last ? (last === 'b' ? 'c' : 'b') : null,
    auto: !env.IG_TOKEN && env.PUBLISHER === 'windsor' ? AUTO_SLOTS : null,
    ig: !!env.IG_TOKEN, igName: env.IG_TOKEN ? await igName(env) : null, best, bestFrom: posts.results.filter(p => FEED.includes(p.kind) && p.reach != null).length
  };
}

// ---------- schedule ----------
function schedFields(b) {
  const f = {};
  if (b.publish_at !== undefined) { const t = Number(b.publish_at); if (!Number.isFinite(t) || t < Date.now() - 3600e3 || t > Date.now() + 400 * 864e5) return { error: 'bad_time' }; f.publish_at = Math.round(t); }
  if (b.kind !== undefined) { if (!KINDS.includes(b.kind)) return { error: 'bad_request' }; f.kind = b.kind; }
  if (b.tone !== undefined) f.tone = b.tone === 'b' || b.tone === 'c' ? b.tone : null;
  if (b.template !== undefined) f.template = str(b.template, 20) || null;
  if (b.story_room !== undefined) f.story_room = b.story_room ? 1 : 0;
  for (const k of ['media', 'framing', 'video_edit', 'audio', 'out_keys', 'review']) if (b[k] !== undefined) { const v = jsonOf(b[k]); if (v === undefined) return { error: 'bad_request' }; f[k] = v; }
  if (b.cover_time !== undefined) f.cover_time = Number.isFinite(+b.cover_time) ? +b.cover_time : null;
  for (const k of ['cover_key', 'thumb_key']) if (b[k] !== undefined) f[k] = okKey(b[k]) ? b[k] : null;
  if (b.caption !== undefined) f.caption = str(b.caption, 2200);
  if (b.product !== undefined) f.product = PRODUCTS.includes(b.product) ? b.product : null;
  return { f };
}
const keysOf = s => {
  const k = [s.cover_key, s.thumb_key];
  for (const m of parse(s.media) || []) k.push(m && m.key);
  for (const o of parse(s.out_keys) || []) k.push(o);
  const a = parse(s.audio); if (a) k.push(a.key);
  const r = parse(s.review); if (r) k.push(r.screenshot_key);
  return k;
};
export async function saveSchedule(req, env, user, log, id) {
  const b = await req.json().catch(() => null); if (!b) return fail('bad_request');
  const { f, error } = schedFields(b); if (error) return fail(error);
  const now = Date.now();
  if (!id) {
    if (!f.publish_at || !f.kind) return fail('bad_request');
    const cols = Object.keys(f);
    const r = await env.DB.prepare(`INSERT INTO schedule (${cols.join(', ')}, status, created_by, created_at, updated_at) VALUES (${cols.map(() => '?').join(', ')}, 'scheduled', ?, ?, ?)`).bind(...cols.map(c => f[c]), user.id, now, now).run();
    await log(env, user, 'sched_new', String(r.meta.last_row_id), { kind: f.kind, at: f.publish_at });
    return json({ id: r.meta.last_row_id });
  }
  const old = await env.DB.prepare('SELECT * FROM schedule WHERE id = ?').bind(id).first();
  if (!old || old.status === 'published') return fail('not_found', 404);
  const cols = Object.keys(f); if (!cols.length) return json({ id });
  // a new time or new files put a failed or due item back in the queue
  // a post held for Khalid's yes (status 'wait') stays held after an edit
  const reset = f.publish_at !== undefined || f.out_keys !== undefined ? ", status = CASE WHEN status = 'wait' THEN 'wait' ELSE 'scheduled' END, error = NULL, notified = 0" : '';
  await env.DB.prepare(`UPDATE schedule SET ${cols.map(c => c + ' = ?').join(', ')}, updated_at = ?${reset} WHERE id = ?`).bind(...cols.map(c => f[c]), now, id).run();
  // files replaced by the edit are deleted
  const nu = { ...old, ...f }, keep = new Set(keysOf(nu));
  await dropKeys(env, keysOf(old).filter(k => !keep.has(k)));
  await log(env, user, 'sched_edit', String(id), { fields: cols });
  return json({ id });
}
export async function deleteSchedule(env, user, log, id) {
  const old = await env.DB.prepare('SELECT * FROM schedule WHERE id = ?').bind(id).first();
  if (!old) return fail('not_found', 404);
  await env.DB.prepare('DELETE FROM schedule WHERE id = ?').bind(id).run();
  if (old.status !== 'published') await dropKeys(env, keysOf(old));
  await log(env, user, 'sched_del', String(id), { kind: old.kind });
  return json({ ok: true });
}

// ---------- published posts ----------
async function recordPost(env, p, userId) {
  const now = Date.now();
  const r = await env.DB.prepare('INSERT INTO posts (ts, kind, tone, template, caption, product, thumb_key, ig_media_id, sched_id, user_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(now, p.kind, FEED.includes(p.kind) ? p.tone : null, p.template || null, p.caption || '', p.product || null, p.thumb_key || null, p.ig_media_id || null, p.sched_id || null, userId || null).run();
  const postId = r.meta.last_row_id;
  // standing rule (Khalid, 14 Dec 2026): every published review story also goes on the website
  if (p.kind === 'review' && p.review && p.review.text) {
    await env.DB.prepare('INSERT INTO reviews (ts, product, text, story_key, screenshot_key, shown_on_site, post_id) VALUES (?, ?, ?, ?, ?, 1, ?)')
      .bind(now, p.product || null, String(p.review.text).slice(0, 1000), p.review.story_key || null, okKey(p.review.screenshot_key) ? p.review.screenshot_key : null, postId).run();
  }
  if (p.sched_id) await env.DB.prepare("UPDATE schedule SET status = 'published', error = NULL, updated_at = ? WHERE id = ?").bind(now, p.sched_id).run();
  return postId;
}
// «انشر الآن» when the app has no Instagram connection: the team shares the file to Instagram, then confirms here.
export async function addPost(req, env, user, log) {
  const b = await req.json().catch(() => null); if (!b || !KINDS.includes(b.kind)) return fail('bad_request');
  const rv = b.kind === 'review' && b.review ? { text: str(b.review.text, 1000), screenshot_key: b.review.screenshot_key, story_key: okKey(b.review.story_key) ? b.review.story_key : null } : null;
  if (b.kind === 'review' && (!rv || !rv.text)) return fail('bad_request');
  const p = { kind: b.kind, tone: b.tone === 'b' || b.tone === 'c' ? b.tone : null, template: str(b.template, 20), caption: str(b.caption, 2200), product: PRODUCTS.includes(b.product) ? b.product : null, thumb_key: okKey(b.thumb_key) ? b.thumb_key : null, sched_id: Number.isInteger(b.sched_id) ? b.sched_id : null, review: rv };
  const id = await recordPost(env, p, user.id);
  await log(env, user, 'post_new', String(id), { kind: p.kind, tone: p.tone });
  return json({ id });
}
export async function deletePost(env, user, log, id) {
  const p = await env.DB.prepare('SELECT * FROM posts WHERE id = ?').bind(id).first();
  if (!p) return fail('not_found', 404);
  await env.DB.batch([env.DB.prepare('DELETE FROM reviews WHERE post_id = ?').bind(id), env.DB.prepare('DELETE FROM posts WHERE id = ?').bind(id)]);
  await log(env, user, 'post_del', String(id), { kind: p.kind });
  return json({ ok: true });
}
export async function setLastTone(req, env, user, log) {
  const b = await req.json().catch(() => ({}));
  if (b.tone !== 'b' && b.tone !== 'c') return fail('bad_request');
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('last_tone', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(b.tone).run();
  await log(env, user, 'settings', 'last_tone', { last_tone: b.tone });
  return json({ ok: true });
}
// reviews shown on the website, newest first
export async function siteReviews(env) {
  const r = await env.DB.prepare('SELECT product, text, screenshot_key FROM reviews WHERE shown_on_site = 1 ORDER BY ts DESC LIMIT 40').all();
  return r.results.map(x => ({ q: x.text, t: x.product || 'mix', img: x.screenshot_key ? 'm/' + x.screenshot_key : null }));
}

// ---------- AI (Workers AI) ----------
// Qwen 3.8 (vision) finds names and numbers best in tests; Llama 4 Scout is the fallback.
const MODELS = ['@cf/qwen/qwen3.8-27b', '@cf/meta/llama-4-scout-17b-16e-instruct'];
const DESC = {
  dates: 'stuffed dark Ajwa dates, often with gold flakes, on a tray or plate',
  basbousa: 'a round or square tray of golden semolina cake cut in squares with almonds',
  fig: 'stuffed dried figs (Khalid, 16 Dec 2026): light golden-tan dried figs with a soft wrinkled skin and a small stem, stuffed with chopped caramelized pecans; either whole and split open on top with the brown pecan filling showing, or cut in half showing the pale seedy inside around the pecans; often in a row in a long cream box, or on a tray. No pastry and no custard: if the sweets are whole fruits (not filo cups), it is fig',
  galash: 'mini galash: small round cups of crisp layered filo pastry filled with yellow custard and walnut pieces (pastry, not fruit)',
  baklava: 'filo nests in paper cups topped with green pistachio and orange peel',
  layali: 'a tray of standing pleated filo sheets on a pistachio base, often with fig slices',
  cheesecake: 'brown squares dusted with chocolate shavings, sometimes with red currants'
};
const MENU = Object.entries(DESC).map(([k, d]) => k + ': ' + d).join('\n');
const RULES = 'Hide: personal names, usernames, phone numbers, profile pictures, faces, and any part of a private home interior in photos. Never hide the message text itself, the sweets, or times.';
function firstJson(t) {
  if (t && typeof t === 'object') return t;
  t = String(t || ''); const a = t.indexOf('{'), b = t.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(t.slice(a, b + 1)); } catch (e) { return null; }
}
async function vision(env, prompt, image) {
  if (!env.AI) throw new Error('no_ai');
  let last;
  for (const model of MODELS) {
    try {
      const r = await env.AI.run(model, { messages: [{ role: 'user', content: [{ type: 'text', text: prompt }, { type: 'image_url', image_url: { url: image } }] }], max_tokens: 900, temperature: 0.1, ...(/qwen3/.test(model) ? { chat_template_kwargs: { enable_thinking: false } } : {}) });
      const j = firstJson(r && (r.response !== undefined ? r.response : r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content));
      if (j) return j;
      last = new Error('parse');
    } catch (e) { last = e; console.log('ai', model, e && e.message); }
  }
  throw last || new Error('ai');
}
const box = b => Array.isArray(b) && b.length === 4 && b.every(v => Number.isFinite(+v)) ? b.map(v => Math.max(0, Math.min(1, +v))) : null;
// some models answer in pixels of the image they saw, or in 0-1000; bring them back to fractions
function frac(b, w, h) {
  if (!b) return null;
  if (b.some(v => v > 1.5)) { const s = Math.max(...b) > Math.max(w, h) * 1.05 ? [1000, 1000] : [w, h]; b = [b[0] / s[0], b[1] / s[1], b[2] / s[0], b[3] / s[1]]; }
  return box(b);
}
export async function aiIdentify(req, env) {
  const b = await req.json().catch(() => null);
  if (!b || typeof b.image !== 'string' || !b.image.startsWith('data:image/jpeg;base64,') || b.image.length > 3e6) return fail('bad_request');
  const prompt = `This photo is from a Saudi home bakery. 1) Which item from the menu does it show? Menu:\n${MENU}\n2) Give the bounding box of that main product (the sweets and their plate or tray, not the table or room) as fractions of the image width and height: [x0,y0,x1,y1], top-left origin.\nAnswer with JSON only: {"product":"<one key from the list, or none>","box":[x0,y0,x1,y1]}`;
  try {
    const j = await vision(env, prompt, b.image);
    const raw = Array.isArray(j.box) ? j.box.map(Number) : null;
    return json({ product: PRODUCTS.includes(j.product) ? j.product : null, box: raw ? frac(raw, +b.w || 768, +b.h || 768) : null });
  } catch (e) { return fail(e && /limit|quota|429|neuron/i.test(e.message) ? 'ai_limit' : 'ai_failed', 503); }
}
export async function aiReview(req, env) {
  const b = await req.json().catch(() => null);
  if (!b || typeof b.image !== 'string' || !b.image.startsWith('data:image/jpeg;base64,') || b.image.length > 4e6) return fail('bad_request');
  const ask = str(b.request, 400), cur = Array.isArray(b.hide) ? b.hide.map(box).filter(Boolean).slice(0, 40) : [];
  const prompt = !ask
    ? `This is a screenshot of a customer's chat with a Saudi home bakery, to be shared publicly as a review. ${RULES}\nGive each area to hide as [x0,y0,x1,y1] fractions of the image width and height (top-left origin), with a small margin.\nWhich menu item is the message about? Menu:\n${MENU}\nAlso copy the customer's own message text exactly as written, emoji included (their words only, no names or numbers). The bakery is the phone's owner: its own messages are the green bubbles with the time and tick marks (✓✓), and must never be copied, even when they are the only clear text (for example a reply like «صحه وعافيه» or «بالعافية»). The customer's messages are the white or grey bubbles without ticks; copy only those, in order.\nAnswer with JSON only: {"product":"<key or none>","hide":[[x0,y0,x1,y1]],"text":"<the customer's message>","reply":"<one short sentence in Saudi Arabic saying what you hid>"}`
    : `This is a screenshot of a customer's chat with a Saudi home bakery, being prepared as a public review story. ${RULES}\nCurrent hidden areas (fractions [x0,y0,x1,y1], top-left origin), numbered from 1:\n${cur.map((x, i) => (i + 1) + ': [' + x.map(v => v.toFixed(3)).join(',') + ']').join('\n') || 'none'}\nCurrent product: ${PRODUCTS.includes(b.product) ? b.product : 'none'}. Menu:\n${MENU}\nThe owner asks (in Arabic): «${ask}»\nApply the request: add, move, enlarge or remove hidden areas, or change the product. Keep every current area unless the request says to remove or move it. Return the complete new list.\nAnswer with JSON only: {"product":"<key or none>","hide":[[x0,y0,x1,y1]],"reply":"<one short sentence in Saudi Arabic saying what you changed>"}`;
  try {
    const j = await vision(env, prompt, b.image);
    const w = +b.w || 1280, h = +b.h || 1280;
    return json({
      product: PRODUCTS.includes(j.product) ? j.product : null,
      hide: Array.isArray(j.hide) ? j.hide.map(x => frac(Array.isArray(x) ? x.map(Number) : null, w, h)).filter(Boolean).slice(0, 40) : null,
      text: typeof j.text === 'string' ? j.text.trim().slice(0, 1000) : null,
      reply: typeof j.reply === 'string' ? j.reply.slice(0, 300) : null
    });
  } catch (e) { return fail(e && /limit|quota|429|neuron/i.test(e.message) ? 'ai_limit' : 'ai_failed', 503); }
}

// ---------- Instagram (Graph API; needs the IG_TOKEN secret; the account id is found from the token) ----------
const G = 'https://graph.facebook.com/v23.0';
// the Instagram business account linked to the token's Facebook Page; IG_USER_ID (optional secret) wins
async function igUser(env) {
  if (env.IG_USER_ID) return env.IG_USER_ID;
  const c = await env.DB.prepare("SELECT value FROM settings WHERE key = 'ig_user'").first();
  if (c) { try { const v = JSON.parse(c.value); if (v.token === (await tokTag(env))) return v.id; } catch (e) {} }
  const r = await igCall(env, '/me/accounts', { fields: 'instagram_business_account{id,username}', limit: '50' }, 'GET');
  const a = (r.data || []).map(x => x.instagram_business_account).filter(Boolean);
  const pick = a.find(x => x.username === 'vofa_sa') || a[0];
  if (!pick) throw new Error('no instagram business account on this token');
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('ig_user', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify({ id: pick.id, username: pick.username, token: await tokTag(env) })).run();
  return pick.id;
}
const tokTag = async env => { const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(env.IG_TOKEN || '')); return [...new Uint8Array(d)].slice(0, 6).map(b => b.toString(16).padStart(2, '0')).join(''); };
async function igName(env) {
  try { await igUser(env); const c = await env.DB.prepare("SELECT value FROM settings WHERE key = 'ig_user'").first(); return c ? JSON.parse(c.value).username || '' : ''; } catch (e) { return null; }
}
// time of the account's newest post, so posts made outside the app count too
async function igCount(env) {
  try { const r = await igCall(env, '/' + await igUser(env), { fields: 'media_count' }, 'GET'); return +r.media_count || 0; } catch (e) { return 0; }
}
async function igLastPost(env) {
  try { const r = await igCall(env, '/' + await igUser(env) + '/media', { fields: 'timestamp', limit: '1' }, 'GET'); const t = r.data && r.data[0] && Date.parse(r.data[0].timestamp); return t || 0; } catch (e) { return 0; }
}
async function igCall(env, path, params, method = 'POST') {
  const q = new URLSearchParams({ ...params, access_token: env.IG_TOKEN });
  const r = await fetch(method === 'GET' ? `${G}${path}?${q}` : G + path, method === 'GET' ? {} : { method, body: q });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new Error((j.error && j.error.message) || 'instagram ' + r.status);
  return j;
}
async function igWait(env, id) {
  for (let i = 0; i < 40; i++) {
    const s = await igCall(env, '/' + id, { fields: 'status_code' }, 'GET');
    if (s.status_code === 'FINISHED') return;
    if (s.status_code === 'ERROR' || s.status_code === 'EXPIRED') throw new Error('instagram could not process the video');
    await new Promise(r => setTimeout(r, 5000));
  }
  throw new Error('instagram took too long to process the video');
}
export async function igPublish(env, s) {
  const base = pubBase(env), out = parse(s.out_keys) || [], url = k => base + '/pub/' + k, me = '/' + await igUser(env);
  if (!out.length) throw new Error('no finished file');
  const isVid = k => /\.(mp4|mov)$/.test(k);
  let id;
  if (s.kind === 'carousel' && out.length > 1) {
    const kids = [];
    for (const k of out) kids.push((await igCall(env, me + '/media', isVid(k) ? { media_type: 'VIDEO', video_url: url(k), is_carousel_item: 'true' } : { image_url: url(k), is_carousel_item: 'true' })).id);
    for (const k of kids) await igWait(env, k);
    id = (await igCall(env, me + '/media', { media_type: 'CAROUSEL', children: kids.join(','), caption: s.caption || '' })).id;
  } else if (s.kind === 'reel') {
    const p = { media_type: 'REELS', video_url: url(out[0]), caption: s.caption || '' };
    if (okKey(s.cover_key)) p.cover_url = url(s.cover_key);
    id = (await igCall(env, me + '/media', p)).id;
  } else if (s.kind === 'story' || s.kind === 'review') {
    id = (await igCall(env, me + '/media', isVid(out[0]) ? { media_type: 'STORIES', video_url: url(out[0]) } : { media_type: 'STORIES', image_url: url(out[0]) })).id;
  } else {
    id = (await igCall(env, me + '/media', { image_url: url(out[0]), caption: s.caption || '' })).id;
  }
  await igWait(env, id);
  return (await igCall(env, me + '/media_publish', { creation_id: id })).id;
}
export async function publishNow(env, user, log, id) {
  if (!env.IG_TOKEN) return fail('no_ig', 409);
  const s = await env.DB.prepare('SELECT * FROM schedule WHERE id = ?').bind(id).first();
  if (!s || s.status === 'published') return fail('not_found', 404);
  const r = await runOne(env, s, user.id);
  if (r.error) return fail('ig_failed', 502);
  await log(env, user, 'post_new', String(r.postId), { kind: s.kind, tone: s.tone });
  return json({ ok: true, id: r.postId });
}
async function runOne(env, s, userId) {
  await env.DB.prepare("UPDATE schedule SET status = 'publishing', updated_at = ? WHERE id = ?").bind(Date.now(), s.id).run();
  try {
    const mid = await igPublish(env, s);
    const rv = parse(s.review);
    const postId = await recordPost(env, { kind: s.kind, tone: s.tone, template: s.template, caption: s.caption, product: s.product, thumb_key: s.thumb_key, ig_media_id: mid, sched_id: s.id, review: rv && { ...rv, story_key: (parse(s.out_keys) || [])[0] } }, userId || s.created_by);
    return { postId };
  } catch (e) {
    await env.DB.prepare("UPDATE schedule SET status = 'failed', error = ?, updated_at = ? WHERE id = ?").bind(String(e && e.message || e).slice(0, 300), Date.now(), s.id).run();
    return { error: e };
  }
}

// ---------- the scheduled publisher and the daily reminder (Cron Triggers) ----------
const KN = { post: 'صورة', carousel: 'صور', reel: 'فيديو', story: 'ستوري', review: 'رأي عميل' };
const TN = { b: 'بني', c: 'كريمي' };
const firstLine = c => String(c || '').split('\n')[0].slice(0, 60);
// Publishing through Windsor.ai (Khalid, 14 Dec 2026): Windsor can only be driven from a Claude session, so a Claude
// scheduled task runs at fixed times (8:01 PM and 9:17 PM Riyadh, and 8:21 PM on 1 Feb 2027 for the Ramadan row),
// publishes what is due, and writes back: 'windsor' while it works, then 'posted' + ext_media_id, 'failed' + error,
// or 'held' (a picture row that would not line up). This cron finishes the job and tells the team.
export const AUTO_SLOTS = Array.from({ length: 12 }, (_, i) => [12 + i, 0]); // any hour 12 PM to 11 PM Riyadh (Khalid, 16 Dec 2026); the publishing task runs at 17 past each hour
async function windsorCron(env, notify, now) {
  const rows = (await env.DB.prepare("SELECT * FROM schedule WHERE status IN ('posted', 'failed', 'held', 'windsor', 'scheduled') AND publish_at <= ? ORDER BY publish_at LIMIT 20").bind(now).all()).results;
  for (const s of rows) {
    const what = `${KN[s.kind]}${s.caption ? ': ' + firstLine(s.caption) : ''}`;
    if (s.status === 'posted') {
      const rv = parse(s.review);
      await recordPost(env, { kind: s.kind, tone: s.tone, template: s.template, caption: s.caption, product: s.product, thumb_key: s.thumb_key, ig_media_id: s.ext_media_id, sched_id: s.id, review: rv && { ...rv, story_key: (parse(s.out_keys) || [])[0] } }, s.created_by);
      await notify(env, { title: 'نزل منشور جديد', body: what, url: '/#post', tag: 'post-' + s.id });
    } else if ((s.status === 'failed' || s.status === 'held') && !s.notified) {
      await env.DB.prepare("UPDATE schedule SET status = 'due', notified = 1, updated_at = ? WHERE id = ?").bind(now, s.id).run();
      await notify(env, s.status === 'held'
        ? { title: 'صف الصور ما نزل', body: 'عدد منشورات الحساب مو من مضاعفات 3، فما يركب الصف. افتح المجدول.', url: '/#p' + s.id, tag: 'post-' + s.id }
        : { title: 'ما انشر', body: what + ' · أنشره من التطبيق.', url: '/#p' + s.id, tag: 'post-' + s.id });
    } else if (s.status === 'windsor' && s.updated_at < now - 30 * 60e3) {
      await env.DB.prepare("UPDATE schedule SET status = 'due', notified = 1, updated_at = ? WHERE id = ?").bind(now, s.id).run();
      await notify(env, { title: 'تأكد من إنستغرام', body: 'بدأ النشر التلقائي وما وصلنا هل نزل. شيك على الحساب قبل ما تنشره مرة ثانية.', url: '/#p' + s.id, tag: 'post-' + s.id });
    } else if (s.status === 'scheduled' && s.publish_at < now - 90 * 60e3) {
      await env.DB.prepare("UPDATE schedule SET status = 'due', notified = 1, updated_at = ? WHERE id = ?").bind(now, s.id).run();
      await notify(env, { title: 'ما انشر', body: what + ' · ما نزل تلقائي، أنشره من التطبيق.', url: '/#p' + s.id, tag: 'post-' + s.id });
    }
  }
}
export async function cron(event, env, notify) {
  const now = Date.now();
  if (event.cron === '34 8 * * *') { try { await seasonCheck(env, notify, now); } catch (e) { console.log('season', e && e.message); } return gapCheck(env, notify, now); } // 11:34 AM Riyadh
  if (!env.IG_TOKEN && env.PUBLISHER === 'windsor') return windsorCron(env, notify, now);
  const due = (await env.DB.prepare("SELECT * FROM schedule WHERE status = 'scheduled' AND publish_at <= ? ORDER BY publish_at LIMIT 5").bind(now).all()).results;
  for (const s of due) {
    // A panorama row (template 'row-start' on its first post) only lines up when the account's feed count is a multiple of 3.
    if (s.template === 'row-start' && env.IG_TOKEN) {
      const n = await igCount(env);
      if (n % 3) {
        await env.DB.prepare("UPDATE schedule SET status = 'due', notified = 1, updated_at = ? WHERE status = 'scheduled' AND publish_at BETWEEN ? AND ?").bind(now, s.publish_at, s.publish_at + 15 * 60e3).run();
        await notify(env, { title: 'صف الصور ما نزل', body: `عدد منشورات الحساب ${n}، ولازم يكون من مضاعفات 3 عشان يركب الصف. افتح المجدول.`, url: '/#post', tag: 'post-' + s.id });
        return;
      }
    }
    if (env.IG_TOKEN && (parse(s.out_keys) || []).length) {
      const r = await runOne(env, s);
      await notify(env, r.error
        ? { title: 'ما انشر', body: `${KN[s.kind]}: ${firstLine(s.caption) || 'افتح المجدول'}`, url: '/#post', tag: 'post-' + s.id }
        : { title: 'نزل منشور جديد', body: `${KN[s.kind]}${s.caption ? ': ' + firstLine(s.caption) : ''}`, url: '/#post', tag: 'post-' + s.id });
    } else {
      // no Instagram connection yet: tell the team it's time, they publish from the app
      await env.DB.prepare("UPDATE schedule SET status = 'due', notified = 1, updated_at = ? WHERE id = ?").bind(now, s.id).run();
      await notify(env, { title: 'حان وقت المنشور', body: `${KN[s.kind]}${s.caption ? ': ' + firstLine(s.caption) : ''}`, url: '/#p' + s.id, tag: 'post-' + s.id });
    }
  }
}
// Seasons (the same list as the posting page; Hijri dates approximate): one push 10 days before, «جهّز منشور» (Khalid's list, 15 Dec 2026)
const SEASON_DAYS = [['رمضان', '2027-02-08'], ['رمضان', '2028-01-28'], ['يوم التأسيس', '02-22'], ['عيد الفطر', '2027-03-10'], ['عيد الفطر', '2028-02-27'], ['عيد الأضحى', '2027-05-16'], ['عيد الأضحى', '2028-05-05'], ['اليوم الوطني', '09-23']];
export async function seasonCheck(env, notify, now) {
  const today = new Date(now + 3 * 3600e3).toISOString().slice(0, 10), y = +today.slice(0, 4);
  for (const [n, d] of SEASON_DAYS) for (const full of d.length === 5 ? [y + '-' + d, (y + 1) + '-' + d] : [d]) {
    const left = Math.round((Date.parse(full) - Date.parse(today)) / 864e5); if (left !== 10) continue;
    const k = 'season_sent:' + n + ':' + full;
    if (await env.DB.prepare('SELECT 1 FROM settings WHERE key = ?').bind(k).first()) continue;
    await env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?)').bind(k, '1').run();
    await notify(env, { title: n + ' بعد 10 أيام', body: 'جهّز منشور ' + n + ' من صفحة «أنشر».', url: '/#post', tag: 'post-season' });
  }
}
// One feed post every 3 days (Khalid, 14 Dec 2026). On the day one is due, if nothing is scheduled for today, say so.
export const GAP_DAYS = 3;
const rDay = t => Math.floor((t + 3 * 3600e3) / 864e5); // day number in Riyadh time
async function gapCheck(env, notify, now) {
  const p = await env.DB.prepare("SELECT max(ts) t FROM posts WHERE kind IN ('post','carousel','reel')").first();
  let last = (p && p.t) || 0;
  if (env.IG_TOKEN) last = Math.max(last, await igLastPost(env));
  if (!last) return; // nothing known yet
  const today = rDay(now);
  if (today < rDay(last) + GAP_DAYS) return;
  const endToday = (today + 1) * 864e5 - 3 * 3600e3;
  const s = await env.DB.prepare("SELECT count(*) n FROM schedule WHERE kind IN ('post','carousel','reel') AND status IN ('scheduled','due','publishing','windsor','posted','held') AND publish_at < ?").bind(endToday).first();
  if (s && s.n) return;
  await notify(env, { title: 'ما فيه منشور اليوم', body: 'اليوم موعد منشور جديد وما فيه شي مجدول. أضف منشور.', url: '/#post', tag: 'post-gap' });
}
export { MIME };
