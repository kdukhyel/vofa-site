// Vofa team app (app.vofasweets.com): store editor and orders.
// Public pages come from ./public; everything under /api needs a signed-in team member.
// The customer site talks to this Worker only through the `Site` RPC entrypoint (service binding),
// which the internet cannot reach.
import { serveStatic } from './static.js';
import BUILD from './build.js'; // written by scripts/build-info.mjs on every build
import { WorkerEntrypoint } from 'cloudflare:workers';
import { generateRegistrationOptions, verifyRegistrationResponse, generateAuthenticationOptions, verifyAuthenticationResponse } from '@simplewebauthn/server';
import { loadMenu, siteShape, priceLines, GIFT, DEL } from './menu.js';
import { orderTrack, overLimit, backOnSweep, eveningSummary, TRACK } from './site-extra.js';
import { sendPush, vapidPublic, b64u } from './push.js';
import { TEMPLATES, loadTemplates } from './templates.js';
import { monthView, checkEntry, sheetFeed, CATS, PAYS } from './accounts.js';
import * as P from './posting.js';
import { loyalOf, loyalMap, loyalOn, discFor, setCount, siteLoyal, cardOf as loyalCard } from './loyal.js';
import { invView, saveMaterial, saveRecipe, stockForOrder, stockBeforeEdit, aiInv, aiTr } from './inventory.js';

const DAY = 864e5;
const SESSION_DAYS = 30;
const COOKIE = '__Host-vs';
const STATUSES = ['new', 'preparing', 'ready', 'picked_up', 'delivered', 'cancelled'];
const enc = new TextEncoder();

const json = (data, status = 200, headers = {}) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers } });
const fail = (code, status = 400) => json({ error: code }, status);
const sha256 = async s => b64u.enc(await crypto.subtle.digest('SHA-256', enc.encode(s)));
const token = (n = 32) => b64u.enc(crypto.getRandomValues(new Uint8Array(n)));
const str = (v, max) => typeof v === 'string' ? v.trim().slice(0, max) : '';
const int = (v, lo, hi) => { const n = Number(v); return Number.isInteger(n) && n >= lo && n <= hi ? n : null; };

export function normPhone(v) {
  v = String(v || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, d => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d)).replace(/[\s\-()]/g, '');
  if (/^\+?9665\d{8}$/.test(v)) v = '0' + v.replace(/^\+?966/, ''); else if (/^009665\d{8}$/.test(v)) v = '0' + v.slice(5); else if (/^5\d{8}$/.test(v)) v = '0' + v;
  return v;
}

async function log(env, user, action, target, detail) {
  await env.DB.prepare('INSERT INTO log (at, user_id, user_name, action, target, detail) VALUES (?, ?, ?, ?, ?, ?)')
    .bind(Date.now(), user ? user.id : null, user ? user.name : null, action, target || null, detail == null ? null : JSON.stringify(detail)).run();
}

// ---------- sessions ----------
function cookieOf(req, name) { const m = (req.headers.get('Cookie') || '').match(new RegExp('(?:^|; )' + name.replace(/[$^]/g, '\\$&') + '=([^;]+)')); return m ? m[1] : null; }
const setCookie = (name, value, maxAge) => `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;

async function currentUser(req, env) {
  const t = cookieOf(req, COOKIE); if (!t) return null;
  const row = await env.DB.prepare('SELECT s.id sid, s.challenge, u.id, u.name, u.email FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.id = ? AND s.expires_at > ? AND u.active = 1')
    .bind(await sha256(t), Date.now()).first();
  return row || null;
}
async function newSession(env, userId) {
  const t = token(), now = Date.now();
  await env.DB.prepare('INSERT INTO sessions (id, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').bind(await sha256(t), userId, now, now + SESSION_DAYS * DAY).run();
  return setCookie(COOKIE, t, SESSION_DAYS * 86400);
}

// Face ID is tied to the app's own address; APP_ORIGIN is only set for local testing
const rp = (req, env) => { const rpID = env.RP_ID || new URL(req.url).hostname; return { rpID, origin: env.APP_ORIGIN || 'https://' + rpID }; };

// ---------- login by email code ----------
async function authStart(req, env) {
  const { email } = await req.json().catch(() => ({}));
  const addr = str(email, 200).toLowerCase();
  const user = addr && await env.DB.prepare('SELECT * FROM users WHERE email = ? AND active = 1').bind(addr).first();
  // Same answer whether or not the address is on the team, so nobody can probe for addresses.
  if (!user) return json({ ok: true });
  const now = Date.now();
  const recent = await env.DB.prepare('SELECT COUNT(*) n FROM login_codes WHERE user_id = ? AND created_at > ?').bind(user.id, now - 15 * 6e4).first();
  if (recent.n >= 3) return fail('too_many', 429);
  const code = String(100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000));
  await env.DB.prepare('UPDATE login_codes SET used = 1 WHERE user_id = ? AND used = 0').bind(user.id).run();
  await env.DB.prepare('INSERT INTO login_codes (user_id, code_hash, created_at, expires_at) VALUES (?, ?, ?, ?)').bind(user.id, await sha256(user.id + ':' + code), now, now + 10 * 6e4).run();
  await sendCode(env, user, code);
  return json({ ok: true });
}

// Wording to be approved by Khalid before the first real send.
export function codeEmail(code) {
  return {
    subject: `رمز الدخول لتطبيق ڤوفا: ${code}`,
    text: `رمز الدخول: ${code}\nصالح لمدة 10 دقائق.\nإذا لم تطلب هذا الرمز فتجاهل هذه الرسالة.\n\nVofa Sweets`
  };
}
async function sendCode(env, user, code) {
  const m = codeEmail(code);
  if (!env.MAIL || env.DEV_SHOW_CODE === '1') { console.log(`[dev] login code for ${user.email}: ${code}`); if (!env.MAIL) return; }
  await env.MAIL.send({ from: { email: env.MAIL_FROM, name: 'Vofa Sweets' }, to: user.email, subject: m.subject, text: m.text });
}

async function authVerify(req, env) {
  const { email, code } = await req.json().catch(() => ({}));
  const user = await env.DB.prepare('SELECT * FROM users WHERE email = ? AND active = 1').bind(str(email, 200).toLowerCase()).first();
  if (!user) return fail('bad_code', 401);
  const row = await env.DB.prepare('SELECT * FROM login_codes WHERE user_id = ? AND used = 0 AND expires_at > ? ORDER BY id DESC LIMIT 1').bind(user.id, Date.now()).first();
  if (!row || row.tries >= 5) return fail('bad_code', 401);
  const c = String(code || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/\D/g, '');
  if (await sha256(user.id + ':' + c) !== row.code_hash) {
    await env.DB.prepare('UPDATE login_codes SET tries = tries + 1 WHERE id = ?').bind(row.id).run();
    return fail('bad_code', 401);
  }
  await env.DB.prepare('UPDATE login_codes SET used = 1 WHERE id = ?').bind(row.id).run();
  await log(env, user, 'login', 'email');
  return json({ ok: true, user: { name: user.name } }, 200, { 'Set-Cookie': await newSession(env, user.id) });
}

// ---------- Face ID (passkeys) ----------
async function passkeyRegOptions(req, env, user) {
  const { rpID } = rp(req, env);
  const existing = await env.DB.prepare('SELECT id, transports FROM passkeys WHERE user_id = ?').bind(user.id).all();
  const opts = await generateRegistrationOptions({
    rpName: 'Vofa', rpID, userName: user.email, userDisplayName: user.name, userID: enc.encode('u' + user.id),
    attestationType: 'none',
    excludeCredentials: existing.results.map(c => ({ id: c.id, transports: c.transports ? JSON.parse(c.transports) : undefined })),
    authenticatorSelection: { residentKey: 'required', userVerification: 'required' }
  });
  await env.DB.prepare('UPDATE sessions SET challenge = ? WHERE id = ?').bind(opts.challenge, user.sid).run();
  return json(opts);
}
async function passkeyRegister(req, env, user) {
  const body = await req.json().catch(() => null);
  if (!body || !user.challenge) return fail('bad_request');
  const { rpID, origin } = rp(req, env);
  let v;
  try { v = await verifyRegistrationResponse({ response: body.credential, expectedChallenge: user.challenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true }); }
  catch (e) { console.log('passkey register', e && e.message); return fail('passkey_failed'); }
  await env.DB.prepare('UPDATE sessions SET challenge = NULL WHERE id = ?').bind(user.sid).run();
  if (!v.verified) return fail('passkey_failed');
  const c = v.registrationInfo.credential;
  await env.DB.prepare('INSERT OR REPLACE INTO passkeys (id, user_id, public_key, counter, transports, label, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(c.id, user.id, b64u.enc(c.publicKey), c.counter, JSON.stringify(c.transports || []), str(body.label, 60) || null, Date.now()).run();
  await log(env, user, 'passkey_add');
  return json({ ok: true });
}
async function passkeyLoginOptions(req, env) {
  const { rpID } = rp(req, env);
  const opts = await generateAuthenticationOptions({ rpID, userVerification: 'required' });
  const id = token(16);
  await env.DB.prepare('DELETE FROM challenges WHERE expires_at < ?').bind(Date.now()).run();
  await env.DB.prepare('INSERT INTO challenges (id, challenge, expires_at) VALUES (?, ?, ?)').bind(id, opts.challenge, Date.now() + 5 * 6e4).run();
  return json(opts, 200, { 'Set-Cookie': setCookie('__Host-vc', id, 300) });
}
async function passkeyLogin(req, env) {
  const body = await req.json().catch(() => null);
  const cid = cookieOf(req, '__Host-vc');
  const ch = cid && await env.DB.prepare('SELECT * FROM challenges WHERE id = ? AND expires_at > ?').bind(cid, Date.now()).first();
  if (!body || !ch) return fail('expired', 401);
  await env.DB.prepare('DELETE FROM challenges WHERE id = ?').bind(cid).run();
  const cred = await env.DB.prepare('SELECT p.*, u.name, u.email, u.active FROM passkeys p JOIN users u ON u.id = p.user_id WHERE p.id = ?').bind(str(body.credential && body.credential.id, 400)).first();
  if (!cred || !cred.active) return fail('unknown_passkey', 401);
  const { rpID, origin } = rp(req, env);
  let v;
  try {
    v = await verifyAuthenticationResponse({ response: body.credential, expectedChallenge: ch.challenge, expectedOrigin: origin, expectedRPID: rpID, requireUserVerification: true,
      credential: { id: cred.id, publicKey: b64u.dec(cred.public_key), counter: cred.counter, transports: cred.transports ? JSON.parse(cred.transports) : undefined } });
  } catch (e) { return fail('passkey_failed', 401); }
  if (!v.verified) return fail('passkey_failed', 401);
  await env.DB.prepare('UPDATE passkeys SET counter = ?, last_used_at = ? WHERE id = ?').bind(v.authenticationInfo.newCounter, Date.now(), cred.id).run();
  const user = { id: cred.user_id, name: cred.name };
  await log(env, user, 'login', 'faceid');
  return json({ ok: true, user: { name: cred.name } }, 200, { 'Set-Cookie': [await newSession(env, cred.user_id)].join() });
}

// ---------- store editor ----------
async function getStore(env) {
  const menu = await loadMenu(env.DB, { includeHidden: true });
  // how often each item was ordered (the store page lists the most ordered first; Khalid, 14 Dec 2026)
  const sold = Object.fromEntries((await env.DB.prepare('SELECT l.item_id, SUM(l.qty) q FROM order_lines l JOIN orders o ON o.id = l.order_id WHERE o.deleted = 0 AND l.item_id IS NOT NULL GROUP BY l.item_id').all()).results.map(r => [r.item_id, r.q]));
  const sold30 = Object.fromEntries((await env.DB.prepare("SELECT l.item_id, COUNT(DISTINCT o.id) n FROM order_lines l JOIN orders o ON o.id = l.order_id WHERE o.deleted = 0 AND o.status != 'cancelled' AND o.created_at > ? AND l.item_id IS NOT NULL GROUP BY l.item_id").bind(Date.now() - 30 * DAY).all()).results.map(r => [r.item_id, r.n]));
  return json({ items: menu.items, settings: menu.settings, site: env.SITE, sold, sold30 });
}

async function saveItem(req, env, user, id) {
  const b = await req.json().catch(() => null);
  const it = await env.DB.prepare('SELECT * FROM items WHERE id = ?').bind(id).first();
  if (!it || !b) return fail('not_found', 404);
  const sizes = (await env.DB.prepare('SELECT * FROM sizes WHERE item_id = ? ORDER BY pos').bind(id).all()).results;
  const tiers = (await env.DB.prepare('SELECT * FROM tiers WHERE item_id = ? ORDER BY kg').bind(id).all()).results;
  const photos = (await env.DB.prepare('SELECT * FROM photos WHERE item_id = ?').bind(id).all()).results;
  const changes = {}, stmts = [], now = Date.now();

  const F = { name_ar: 120, short_en: 120, name_en: 120, desc_ar: 600, desc_en: 600 };
  const upd = {};
  for (const [k, max] of Object.entries(F)) if (k in b) { const v = str(b[k], max); if (!v) return fail('empty_' + k); if (v !== it[k]) { upd[k] = v; changes[k] = [it[k], v]; } }
  for (const k of ['best', 'hidden', 'soldout']) if (k in b) { const v = b[k] ? 1 : 0; if (v !== it[k]) { upd[k] = v; changes[k] = [it[k], v]; } }
  // A11 (17 Dec 2026): «يرجع يوم …», the day a sold-out item comes back by itself; cleared when it is switched on
  if ('back_on' in b || upd.soldout === 0) { const v = upd.soldout === 0 ? null : (/^\d{4}-\d{2}-\d{2}$/.test(b.back_on || '') ? b.back_on : null); if (v !== (it.back_on || null)) { upd.back_on = v; changes.back_on = [it.back_on || null, v]; } }
  if (Object.keys(upd).length) stmts.push(env.DB.prepare(`UPDATE items SET ${Object.keys(upd).map(k => k + ' = ?').join(', ')}, updated_at = ? WHERE id = ?`).bind(...Object.values(upd), now, id));
  if (upd.best === 1) stmts.push(env.DB.prepare('UPDATE items SET best = 0 WHERE id != ?').bind(id)); // one best seller

  if (Array.isArray(b.sizes)) for (const s of b.sizes) {
    const z = sizes.find(x => x.id === s.id); if (!z) continue;
    if (!z.kg) { const p = int(s.price, 1, 100000); if (p == null) return fail('bad_price'); if (p !== z.price) { changes['price:' + z.id] = [z.price, p]; stmts.push(env.DB.prepare('UPDATE sizes SET price = ? WHERE item_id = ? AND id = ?').bind(p, id, z.id)); } }
    for (const [k, max] of [['label_ar', 60], ['label_en', 60]]) if (k in s && sizes.length > 1) { const v = str(s[k], max); if (!v) return fail('empty_label'); if (v !== z[k]) { changes[k + ':' + z.id] = [z[k], v]; stmts.push(env.DB.prepare(`UPDATE sizes SET ${k} = ? WHERE item_id = ? AND id = ?`).bind(v, id, z.id)); } }
  }
  if (Array.isArray(b.tiers)) for (const t of b.tiers) {
    const row = tiers.find(x => x.kg === t.kg); const p = int(t.price, 1, 100000); if (!row) continue; if (p == null) return fail('bad_price');
    if (p !== row.price) { changes['tier:' + row.kg] = [row.price, p]; stmts.push(env.DB.prepare('UPDATE tiers SET price = ? WHERE item_id = ? AND kg = ?').bind(p, id, row.kg)); }
  }
  if (Array.isArray(b.photos)) { // full list in the new order: [{id, zoom, fx, fy}]
    const keep = b.photos.filter(p => photos.some(x => x.id === p.id));
    if (!keep.length) return fail('need_photo');
    const gone = photos.filter(x => !keep.some(p => p.id === x.id) && !x.draft);
    if (gone.length) changes.photos_removed = gone.length;
    const added = keep.filter(p => photos.find(x => x.id === p.id).draft).length; if (added) changes.photos_added = added;
    const old = photos.filter(x => !x.draft).sort((a, c) => a.pos - c.pos).map(x => x.id).join(), now2 = keep.filter(p => !photos.find(x => x.id === p.id).draft).map(p => p.id).join();
    if (!added && !gone.length && old !== now2) changes.photos_order = 1;
    keep.forEach((p, pos) => {
      const x = photos.find(y => y.id === p.id), zoom = Math.min(3, Math.max(1, Number(p.zoom) || 1)), fx = Math.min(100, Math.max(0, Number(p.fx))), fy = Math.min(100, Math.max(0, Number(p.fy)));
      if (!x.draft && (Math.abs(zoom - x.zoom) > .001 || Math.abs(fx - x.fx) > .01 || Math.abs(fy - x.fy) > .01)) changes.photos_zoom = 1;
      stmts.push(env.DB.prepare('UPDATE photos SET pos = ?, zoom = ?, fx = ?, fy = ?, draft = 0 WHERE id = ?').bind(pos, zoom, isNaN(fx) ? 50 : fx, isNaN(fy) ? 50 : fy, p.id));
    });
    for (const x of photos.filter(x => !keep.some(p => p.id === x.id))) stmts.push(env.DB.prepare('DELETE FROM photos WHERE id = ?').bind(x.id));
    // the files of removed uploads stay in storage for now (old baskets and caches may still point at them)
  }
  if (!stmts.length) return json({ ok: true, changed: false });
  await env.DB.batch(stmts);
  await log(env, user, 'item_edit', id, changes);
  return json({ ok: true, changed: true });
}

// A new item from the store page (Khalid's list, 15 Dec 2026). It shows on the site only once it has a photo.
// sizes: [{label_ar, label_en, price}] (one size: labels may be empty), or kilo: {half, tiers: [p1, p2, p3]} like the Ajwa.
async function newItem(req, env, user) {
  const b = await req.json().catch(() => null); if (!b) return fail('bad_request');
  const v = { name_ar: str(b.name_ar, 120), name_en: str(b.name_en, 120), desc_ar: str(b.desc_ar, 600), desc_en: str(b.desc_en, 600) };
  for (const k in v) if (!v[k]) return fail('empty_' + k);
  v.short_en = str(b.short_en, 120) || v.name_en;
  const cat = b.cat === 'dates' ? 'dates' : 'sweets';
  const base = v.name_en.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 30) || 'item';
  const ids = new Set((await env.DB.prepare('SELECT id FROM items').all()).results.map(r => r.id));
  let id = base, n = 2; while (ids.has(id)) id = base + '-' + n++; // never reuse an id
  const stmts = [], now = Date.now(), pos = ((await env.DB.prepare('SELECT COALESCE(MAX(pos), -1) + 1 p FROM items').first()) || {}).p || 0;
  stmts.push(env.DB.prepare('INSERT INTO items (id, pos, cat, name_ar, short_en, name_en, desc_ar, desc_en, best, hidden, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)').bind(id, pos, cat, v.name_ar, v.short_en, v.name_en, v.desc_ar, v.desc_en, now));
  if (b.kilo) {
    const t = (b.kilo.tiers || []).map(x => int(Number(x), 1, 100000)); if (t.length !== 3 || t.some(x => x == null)) return fail('bad_price');
    const h = b.kilo.half == null || b.kilo.half === '' ? null : int(Number(b.kilo.half), 1, 100000);
    let zp = 0; if (h != null) stmts.push(env.DB.prepare('INSERT INTO sizes (item_id, id, pos, label_ar, label_en, price, kg) VALUES (?, ?, ?, ?, ?, ?, NULL)').bind(id, 'h', zp++, 'نصف كيلو', '½ kg', h));
    stmts.push(env.DB.prepare('INSERT INTO sizes (item_id, id, pos, label_ar, label_en, price, kg) VALUES (?, ?, ?, ?, ?, NULL, 1)').bind(id, 'k', zp, 'بالكيلو', 'By the kilo'));
    t.forEach((p, i) => stmts.push(env.DB.prepare('INSERT INTO tiers (item_id, kg, price) VALUES (?, ?, ?)').bind(id, i + 1, p)));
  } else {
    const S = (Array.isArray(b.sizes) ? b.sizes : []).slice(0, 6); if (!S.length) return fail('bad_price');
    for (const [i, z] of S.entries()) {
      const p = int(Number(z.price), 1, 100000); if (p == null) return fail('bad_price');
      const la = str(z.label_ar, 60), le = str(z.label_en, 60); if (S.length > 1 && (!la || !le)) return fail('empty_label');
      stmts.push(env.DB.prepare('INSERT INTO sizes (item_id, id, pos, label_ar, label_en, price, kg) VALUES (?, ?, ?, ?, ?, ?, NULL)').bind(id, S.length === 1 ? 's' : 's' + (i + 1), i, la, le, p));
    }
  }
  await env.DB.batch(stmts);
  await log(env, user, 'item_new', id, { name_ar: v.name_ar });
  return json({ ok: true, id });
}

async function uploadPhoto(req, env, user, id) {
  if (!env.MEDIA) return fail('no_storage', 503);
  const it = await env.DB.prepare('SELECT id FROM items WHERE id = ?').bind(id).first();
  if (!it) return fail('not_found', 404);
  const form = await req.formData().catch(() => null);
  const full = form && form.get('full'), card = form && form.get('card');
  const ok = f => f && typeof f === 'object' && /^image\/(jpeg|webp)$/.test(f.type) && f.size > 0 && f.size < 6e6;
  if (!ok(full) || !ok(card)) return fail('bad_image');
  const ext = full.type === 'image/webp' ? 'webp' : 'jpg', key = id + '-' + Date.now().toString(36) + token(4);
  await env.MEDIA.put(`${key}.${ext}`, full.stream(), { httpMetadata: { contentType: full.type, cacheControl: 'public, max-age=31536000, immutable' } });
  await env.MEDIA.put(`${key}-600.${ext}`, card.stream(), { httpMetadata: { contentType: card.type, cacheControl: 'public, max-age=31536000, immutable' } });
  const pos = (await env.DB.prepare('SELECT COALESCE(MAX(pos), -1) + 1 p FROM photos WHERE item_id = ?').bind(id).first()).p;
  const r = await env.DB.prepare('INSERT INTO photos (item_id, pos, full, draft, created_at) VALUES (?, ?, ?, 1, ?) RETURNING *').bind(id, pos, `m/${key}.${ext}`, Date.now()).first();
  return json({ ok: true, photo: r });
}

async function moveItems(req, env, user) {
  const { order } = await req.json().catch(() => ({}));
  if (!Array.isArray(order)) return fail('bad_request');
  const ids = (await env.DB.prepare('SELECT id FROM items').all()).results.map(r => r.id);
  if (order.length !== ids.length || !ids.every(id => order.includes(id))) return fail('bad_request');
  await env.DB.batch(order.map((id, pos) => env.DB.prepare('UPDATE items SET pos = ? WHERE id = ?').bind(pos, id)));
  await log(env, user, 'items_order', null, order);
  return json({ ok: true });
}

async function saveSettings(req, env, user) {
  const b = await req.json().catch(() => ({}));
  const allowed = { remind_on: v => v ? '1' : '0', prep_on: v => v ? '1' : '0', drivers: v => { if (!Array.isArray(v)) return null; const L = v.slice(0, 10).map(d => ({ n: str(d && d.n, 40), p: String((d && d.p) || '').replace(/\D/g, '').replace(/^(966|00966)/, '0').replace(/^5/, '05') })); return L.every(d => d.n && /^05\d{8}$/.test(d.p)) ? JSON.stringify(L) : null; }, msg_on: v => v ? '1' : '0', driver_phone: v => { const d = String(v || '').replace(/\D/g, '').replace(/^(966|00966)/, '0').replace(/^5/, '05'); return d === '' ? '' : /^05\d{8}$/.test(d) ? d : null; }, loyal_on: v => v ? '1' : '0', inv_on: v => v ? '1' : '0', inv_low: v => { const n = int(Number(v), 5, 80); return n == null ? null : String(n); }, sheet_url: v => /^https:\/\/docs\.google\.com\/spreadsheets\/d\/[\w-]+/.test(String(v)) ? String(v).slice(0, 300) : null };
  const stmts = [], changes = {};
  const cur = Object.fromEntries((await env.DB.prepare('SELECT key, value FROM settings').all()).results.map(r => [r.key, r.value]));
  for (const [k, f] of Object.entries(allowed)) if (k in b) { const v = f(b[k]); if (v == null) return fail('bad_' + k); if (v !== cur[k]) { changes[k] = [cur[k], v]; stmts.push(env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(k, v)); } }
  if (stmts.length) { await env.DB.batch(stmts); await log(env, user, 'settings', null, changes); }
  return json({ ok: true });
}

async function saveTemplate(req, env, user) {
  const b = await req.json().catch(() => ({}));
  const t = TEMPLATES.find(x => x.key === b.key); if (!t) return fail('bad_request');
  const key = 'tpl:' + t.key;
  const cur = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(key).first();
  if (b.reset) { if (cur) { await env.DB.prepare('DELETE FROM settings WHERE key = ?').bind(key).run(); await log(env, user, 'template', t.key, { reset: true }); } return json({ ok: true }); }
  const ar = str(b.ar, 1500), en = t.en == null ? null : str(b.en, 1500);
  if (!ar || (t.en != null && !en)) return fail('empty');
  const v = JSON.stringify(ar === t.ar && en === t.en ? null : { ar, en });
  if (v === 'null') { if (cur) await env.DB.prepare('DELETE FROM settings WHERE key = ?').bind(key).run(); }
  else if (!cur || cur.value !== v) await env.DB.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').bind(key, v).run();
  else return json({ ok: true, changed: false });
  await log(env, user, 'template', t.key, {});
  return json({ ok: true, changed: true });
}

// ---------- orders ----------
async function listOrders(req, env) {
  const u = new URL(req.url), since = Number(u.searchParams.get('since')) || 0;
  const rows = since
    ? await env.DB.prepare('SELECT * FROM orders WHERE updated_at > ? ORDER BY created_at DESC LIMIT 500').bind(since).all()
    : await env.DB.prepare("SELECT * FROM orders WHERE (deleted = 0 AND status != 'delivered' AND NOT (method = 'pickup' AND status = 'picked_up')) OR created_at > ? ORDER BY created_at DESC LIMIT 500").bind(Date.now() - 120 * DAY).all();
  const orders = rows.results;
  if (orders.length) {
    // lines for the same orders by a join (D1 takes at most 100 values per query, so no list of ids)
    const lines = (since
      ? await env.DB.prepare('SELECT l.* FROM order_lines l JOIN orders o ON o.id = l.order_id WHERE o.updated_at > ? ORDER BY l.order_id, l.pos').bind(since).all()
      : await env.DB.prepare("SELECT l.* FROM order_lines l JOIN orders o ON o.id = l.order_id WHERE (o.deleted = 0 AND o.status != 'delivered' AND NOT (o.method = 'pickup' AND o.status = 'picked_up')) OR o.created_at > ? ORDER BY l.order_id, l.pos").bind(Date.now() - 120 * DAY).all()).results;
    orders.forEach(o => { o.lines = lines.filter(l => l.order_id === o.id); delete o.ip_hash; });
  }
  // orders per mobile number, so a customer who orders again shows as «عميل مميز» (Khalid, 14 Dec 2026)
  const cust = Object.fromEntries((await env.DB.prepare("SELECT phone, COUNT(*) n FROM orders WHERE deleted = 0 AND phone IS NOT NULL AND phone != '' GROUP BY phone HAVING n > 1").all()).results.map(r => [r.phone, r.n]));
  const loyal = await loyalMap(env, orders.map(o => o.phone).filter(Boolean));
  return json({ orders, cust, loyal, now: Date.now() });
}

// order search (Khalid, 14 Dec 2026): name, mobile or order number, across every order, old ones included
async function searchOrders(req, env) {
  let q = String(new URL(req.url).searchParams.get('q') || '').replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).trim().slice(0, 40);
  if (q.length < 2) return json({ orders: [] });
  const esc = v => v.replace(/[\\%_]/g, m => '\\' + m);
  const digits = q.replace(/\D/g, ''), conds = [], args = [];
  conds.push("name LIKE ? ESCAPE '\\'"); args.push('%' + esc(q) + '%');
  const refq = q.replace(/[\s-]/g, '').toUpperCase();
  if (refq) { conds.push("REPLACE(UPPER(ref), '-', '') LIKE ? ESCAPE '\\'"); args.push('%' + esc(refq) + '%'); }
  if (digits.length >= 3 && digits.length === q.replace(/[\s+-]/g, '').length) {
    const ph = digits.length >= 9 ? digits.replace(/^(00966|966)/, '0').replace(/^5/, '05') : digits; // a whole number in any form, or a part of one
    conds.push("REPLACE(phone, ' ', '') LIKE ?"); args.push('%' + ph + '%');
  }
  const orders = (await env.DB.prepare(`SELECT * FROM orders WHERE ${conds.join(' OR ')} ORDER BY created_at DESC LIMIT 50`).bind(...args).all()).results;
  if (orders.length) {
    const lines = (await env.DB.prepare(`SELECT l.* FROM order_lines l JOIN orders o ON o.id = l.order_id WHERE ${conds.map(c => c.replace(/\b(name|ref|phone)\b/g, 'o.$1')).join(' OR ')} ORDER BY l.order_id, l.pos`).bind(...args).all()).results;
    orders.forEach(o => { o.lines = lines.filter(l => l.order_id === o.id); delete o.ip_hash; });
  }
  return json({ orders });
}

async function updateOrder(req, env, user, id) {
  const b = await req.json().catch(() => ({}));
  const o = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(id).first();
  if (!o) return fail('not_found', 404);
  const upd = {}, changes = {};
  if ('status' in b) { if (!STATUSES.includes(b.status)) return fail('bad_status'); if (b.status !== o.status) upd.status = b.status; }
  for (const k of ['paid', 'confirmed', 'deleted', 'pay_checked', 'bank_sent', 'reminded']) if (k in b) { const v = b[k] ? 1 : 0; if (v !== o[k]) upd[k] = v; }
  if ('pay' in b) { if (b.pay && !PAYS[b.pay]) return fail('bad_pay'); if ((b.pay || null) !== o.pay) upd.pay = b.pay || null; }
  // total set by hand (SAR, null = worked out) and the tray-filling price, single or itemised
  if ('total_adj' in b) { const v = b.total_adj == null || b.total_adj === '' ? null : int(Math.round(Number(b.total_adj)), 0, 1e6); if (v == null && b.total_adj != null && b.total_adj !== '') return fail('bad_amount'); if (v !== o.total_adj) upd.total_adj = v; }
  if ('adj_note' in b) { const v = str(b.adj_note, 120) || null; if (v !== o.adj_note) upd.adj_note = v; }
  if ('tray_price' in b || 'tray_lines' in b) {
    const t = trayOf(b); if (t.error) return fail(t.error);
    if (t.price !== o.tray_price) upd.tray_price = t.price;
    if (t.lines !== o.tray_lines) upd.tray_lines = t.lines;
  }
  if (upd.status && upd.status !== 'new' && upd.status !== 'cancelled' && !o.confirmed && !('confirmed' in upd)) upd.confirmed = 1; // moving it forward confirms it
  if ('paid' in b && !o.pay_checked) upd.pay_checked = 1; // the paid question is answered
  if ('thanks' in b) { const v = int(Number(b.thanks), 0, 2); if (v == null) return fail('bad_request'); if (v !== o.thanks) upd.thanks = v; }
  // the Vofa card gift on this order (20% of the items, at most 100 SAR), on or off by hand
  if ('coupon' in b && (b.coupon ? 1 : 0) !== o.coupon) {
    if (b.coupon) {
      if (!o.phone || !(await loyalOn(env))) return fail('no_coupon');
      const c = await loyalOf(env, o.phone, o.id); if (c.avail < 1) return fail('no_coupon');
      const sub = ((await env.DB.prepare('SELECT SUM(sum) s FROM order_lines WHERE order_id = ?').bind(o.id).first()) || {}).s || 0;
      const d = discFor(sub); upd.coupon = 1; upd.disc = d; upd.total = o.total + (o.disc || 0) - d;
    } else { upd.coupon = 0; upd.disc = 0; upd.total = o.total + (o.disc || 0); }
  }
  // cancelled with a short reason (separate from delete; left out of accounts, reports and the Vofa card)
  if ('cancel_note' in b) { const v = str(b.cancel_note, 120) || null; if (v !== o.cancel_note) upd.cancel_note = v; }
  // editing a saved order (Khalid's list, 15 Dec 2026): items, day, time, method, location, gift, note; priced again like the site
  let newLines = null;
  if (b.edit && typeof b.edit === 'object') {
    const e = b.edit;
    if ('name' in e) { const v = str(e.name, 80); if (!v) return fail('bad_name'); if (v !== o.name) upd.name = v; }
    if ('day' in e) { const v = /^\d{4}-\d{2}-\d{2}$/.test(e.day || '') ? e.day : null; if (v !== o.day) upd.day = v; }
    if ('time' in e) { const v = str(e.time, 30) || null; if (v !== o.time) upd.time = v; }
    if ('note' in e) { const v = str(e.note, 600) || null; if (v !== o.note) upd.note = v; }
    const method = 'method' in e ? (e.method === 'delivery' ? 'delivery' : 'pickup') : o.method; if (method !== o.method) upd.method = method;
    if ('loc' in e) {
      const raw = str(e.loc, 300), pt = raw.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
      const loc = method === 'delivery' && pt ? normLoc(pt[1] + ',' + pt[2]) : null, addr = method === 'delivery' ? (pt ? null : raw || null) : null;
      if (loc !== o.loc) upd.loc = loc; if (addr !== o.address) upd.address = addr;
    } else if (method === 'pickup') { if (o.loc) upd.loc = null; if (o.address) upd.address = null; }
    if ('naddr' in e || method === 'pickup') { const v = method === 'delivery' ? normNaddr(e.naddr) : null; if (v !== o.naddr) upd.naddr = v; }
    const gift = 'gift' in e ? (e.gift ? 1 : 0) : o.gift; if (gift !== o.gift) upd.gift = gift;
    let sub;
    if (Array.isArray(e.lines)) {
      const want = e.lines.slice(0, 30).map(l => ({ item: str(l && l.item, 40), size: str(l && l.size, 10), qty: int(l && l.qty, 1, 99) })).filter(l => l.item && l.size && l.qty);
      newLines = priceLines(await loadMenu(env.DB, { includeHidden: true }), want, o.lang || 'ar');
      if (!newLines.length && !o.tray) return fail('empty');
      sub = newLines.reduce((a, l) => a + l.sum, 0);
      const old = (await env.DB.prepare('SELECT item_id, size_id, qty FROM order_lines WHERE order_id = ? ORDER BY pos').bind(o.id).all()).results;
      if (JSON.stringify(old.map(l => [l.item_id, l.size_id, l.qty])) === JSON.stringify(newLines.map(l => [l.item_id, l.size_id, l.qty]))) newLines = null;
      else changes.lines = [old.map(l => l.item_id + ':' + l.size_id + 'x' + l.qty).join(' '), newLines.map(l => l.item_id + ':' + l.size_id + 'x' + l.qty).join(' ')];
    }
    if (sub == null) sub = ((await env.DB.prepare('SELECT SUM(sum) s FROM order_lines WHERE order_id = ?').bind(o.id).first()) || {}).s || 0;
    const disc = o.coupon ? discFor(sub) : 0;
    const total = sub + (gift ? GIFT : 0) + (method === 'delivery' ? DEL : 0) - disc;
    if (total !== o.total) upd.total = total; if (disc !== (o.disc || 0)) upd.disc = disc;
  }
  if (!Object.keys(upd).length && !newLines) return json({ ok: true });
  for (const k in upd) changes[k] = [o[k], upd[k]];
  if (newLines) {
    try { await stockBeforeEdit(env, o, user); } catch (e) { console.log('stock failed', e && e.message); }
    await env.DB.batch([env.DB.prepare('DELETE FROM order_lines WHERE order_id = ?').bind(o.id), ...newLines.map(l => env.DB.prepare('INSERT INTO order_lines (order_id, pos, item_id, size_id, name, qty, unit, sum) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(o.id, l.pos, l.item_id, l.size_id, l.name, l.qty, l.unit, l.sum))]);
  }
  // when the order reaches its last step, note the time: the thank-you message comes 24 hours later
  if (upd.status) { const fin = s => s === 'delivered' || (o.method === 'pickup' && s === 'picked_up'); if (fin(upd.status) && !fin(o.status)) upd.done_at = Date.now(); else if (!fin(upd.status) && fin(o.status)) upd.done_at = null; }
  await env.DB.prepare(`UPDATE orders SET ${[...Object.keys(upd).map(k => k + ' = ?'), 'updated_at = ?'].join(', ')} WHERE id = ?`).bind(...Object.values(upd), Date.now(), id).run();
  await log(env, user, 'order', o.ref, changes);
  try { await stockForOrder(env, o, newLines ? { ...upd, relines: 1 } : upd, user, notifyTeam); } catch (e) { console.log('stock failed', e && e.message); } // never blocks the order
  return json({ ok: true });
}

// Tray filling price: a single amount, or lines (name, qty, unit price) that add up to it.
function trayOf(b) {
  if (Array.isArray(b.tray_lines) && b.tray_lines.length) {
    const lines = b.tray_lines.slice(0, 20).map(l => ({ n: str(l && l.n, 60), q: int(Number(l && l.q), 1, 999), u: int(Math.round(Number(l && l.u)), 0, 1e6) }));
    if (lines.some(l => !l.n || l.q == null || l.u == null)) return { error: 'bad_tray' };
    return { price: lines.reduce((a, l) => a + l.q * l.u, 0), lines: JSON.stringify(lines) };
  }
  if (b.tray_price == null || b.tray_price === '') return { price: null, lines: null };
  const v = int(Math.round(Number(b.tray_price)), 0, 1e6);
  return v == null ? { error: 'bad_amount' } : { price: v, lines: null };
}

// An order the customer sent on WhatsApp, added by the team. Priced like the site, then confirmed at once.
async function createOrder(req, env, user) {
  const b = await req.json().catch(() => null);
  if (!b) return fail('bad_request');
  const name = str(b.name, 80), phone = normPhone(str(b.phone, 30)), method = b.method === 'delivery' ? 'delivery' : 'pickup';
  if (!name) return fail('bad_name');
  if (!/^05\d{8}$/.test(phone)) return fail('bad_phone');
  const want = (Array.isArray(b.lines) ? b.lines.slice(0, 30) : []).map(l => ({ item: str(l && l.item, 40), size: str(l && l.size, 10), qty: int(l && l.qty, 1, 99) })).filter(l => l.item && l.size && l.qty);
  const menu = await loadMenu(env.DB, { includeHidden: true });
  const lines = priceLines(menu, want, 'ar');
  const tray = b.tray ? 1 : 0, gift = b.gift ? 1 : 0;
  if (!lines.length && !tray) return fail('empty');
  const day = /^\d{4}-\d{2}-\d{2}$/.test(b.day || '') ? b.day : null;
  // a location link pasted from WhatsApp: keep the point when it has one, otherwise the link as the address
  const locRaw = str(b.loc, 300), pt = locRaw.match(/(-?\d{1,2}\.\d+)\s*,\s*(-?\d{1,3}\.\d+)/);
  const t = trayOf(tray ? b : {}); if (t.error) return fail(t.error);
  let total = lines.reduce((a, l) => a + l.sum, 0) + (gift ? GIFT : 0) + (method === 'delivery' ? DEL : 0);
  // the Vofa card gift, when the customer has one
  let coupon = 0, disc = 0;
  if (b.coupon && lines.length && (await loyalOn(env)) && (await loyalOf(env, phone)).avail > 0) { coupon = 1; disc = discFor(lines.reduce((a, l) => a + l.sum, 0)); total -= disc; }
  let adj = b.total_adj == null || b.total_adj === '' ? null : int(Math.round(Number(b.total_adj)), 0, 1e6);
  if (adj == null && b.total_adj != null && b.total_adj !== '') return fail('bad_amount');
  if (adj === total + (t.price || 0)) adj = null;
  const now = Date.now(), ref = await nextRef(env);
  const vals = {
    ref, created_at: now, updated_at: now, lang: 'ar', name, phone, method, source: 'wa', confirmed: 1, pay_checked: 1, paid: b.paid ? 1 : 0,
    address: method === 'delivery' ? (pt ? null : locRaw || null) : null, loc: method === 'delivery' && pt ? normLoc(pt[1] + ',' + pt[2]) : null,
    naddr: method === 'delivery' ? normNaddr(b.naddr) : null, day, time: str(b.time, 30) || null,
    tray, tray_price: t.price, tray_lines: t.lines, gift, note: str(b.note, 600) || null, total, coupon, disc, total_adj: adj, adj_note: adj != null ? str(b.adj_note, 120) || null : null
  };
  const r = await env.DB.prepare(`INSERT INTO orders (${Object.keys(vals).join(', ')}) VALUES (${Object.keys(vals).map(() => '?').join(', ')}) RETURNING id`).bind(...Object.values(vals)).first();
  if (lines.length) await env.DB.batch(lines.map(l => env.DB.prepare('INSERT INTO order_lines (order_id, pos, item_id, size_id, name, qty, unit, sum) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(r.id, l.pos, l.item_id, l.size_id, l.name, l.qty, l.unit, l.sum)));
  await log(env, user, 'order_new', ref, { name, total: adj != null ? adj : total + (t.price || 0) });
  return json({ ok: true, id: r.id, ref });
}

// ---------- accounting ----------
async function saveEntry(req, env, user, id) {
  const b = await req.json().catch(() => null);
  if (!b) return fail('bad_request');
  const old = id ? await env.DB.prepare('SELECT * FROM entries WHERE id = ?').bind(id).first() : null;
  if (id && !old) return fail('not_found', 404);
  if (id && 'deleted' in b) {
    const v = b.deleted ? 1 : 0;
    if (v !== old.deleted) { await env.DB.prepare('UPDATE entries SET deleted = ?, updated_at = ? WHERE id = ?').bind(v, Date.now(), id).run(); await log(env, user, 'entry', String(id), { deleted: [old.deleted, v], kind: old.kind, amount: old.amount, note: old.note }); }
    return json({ ok: true });
  }
  const c = checkEntry(b, !id); if (c.error) return fail(c.error);
  const v = c.vals, kind = v.kind || old.kind;
  if ('cat' in v && !CATS[kind][v.cat]) return fail('bad_cat');
  if (!id) {
    const now = Date.now();
    const r = await env.DB.prepare('INSERT INTO entries (kind, day, amount, cat, note, pay, order_ref, user_id, user_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id')
      .bind(v.kind, v.day, v.amount, v.cat, v.note || null, v.pay || null, v.order_ref || null, user.id, user.name, now, now).first();
    await log(env, user, 'entry', String(r.id), { add: 1, kind: v.kind, amount: v.amount, note: v.note || null, cat: v.cat });
    return json({ ok: true, id: r.id });
  }
  delete v.kind; // an entry keeps its kind
  const ch = {}; for (const k in v) if (v[k] !== old[k]) ch[k] = [old[k], v[k]];
  if (!Object.keys(ch).length) return json({ ok: true, changed: false });
  await env.DB.prepare(`UPDATE entries SET ${Object.keys(ch).map(k => k + ' = ?').join(', ')}, updated_at = ? WHERE id = ?`).bind(...Object.keys(ch).map(k => v[k]), Date.now(), id).run();
  await log(env, user, 'entry', String(id), { ...ch, kind: old.kind, note: old.note });
  return json({ ok: true, changed: true });
}

// The Google Sheet's script reads /feed/accounts?key=… every minute. The key is shown once in the app; only its hash is kept.
async function newSheetKey(env, user) {
  const k = 'vs_' + token(24);
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('sheet_key', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(await sha256(k)).run();
  await log(env, user, 'sheet_key');
  return json({ ok: true, key: k });
}
async function feed(req, env) {
  const u = new URL(req.url), k = u.searchParams.get('key') || '';
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'sheet_key'").first();
  if (!row || !k || await sha256(k) !== row.value) return fail('bad_key', 403);
  const f = await sheetFeed(env);
  return json(u.searchParams.get('v') === f.v ? { same: true, v: f.v } : f);
}

// Map pin from the site ("lat,lng"), kept only if it is a real point.
const normLoc = v => { const m = String(v || '').match(/^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/); if (!m) return null; const a = +m[1], b = +m[2]; return Math.abs(a) <= 90 && Math.abs(b) <= 180 ? a.toFixed(6) + ',' + b.toFixed(6) : null; };
// Saudi short national address: 4 letters + 4 digits (e.g. RRRD2929).
const normNaddr = v => { const x = String(v || '').toUpperCase().replace(/[\s-]/g, ''); return /^[A-Z]{4}\d{4}$/.test(x) ? x : null; };

// Order numbers (Khalid, 14 Dec 2026): V-101, V-102, V-103 …, one count shared by site and WhatsApp orders.
export async function nextRef(env) {
  const r = await env.DB.prepare("UPDATE settings SET value = CAST(value AS INTEGER) + 1 WHERE key = 'order_seq' RETURNING value").first();
  if (r) return 'V-' + r.value;
  await env.DB.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('order_seq', '101')").run();
  return 'V-101';
}
const OLD_REF = /^V-\d{4}-\d{3}$/; // the earlier format, still accepted from pages opened before the change

// Saves an order sent from the customer site. Prices are worked out again here from the menu.
export async function saveOrder(env, p, ipHash) {
  if (!p || typeof p !== 'object') return { error: 'bad_request' };
  let ref = str(p.ref, 20);
  if (ref && !OLD_REF.test(ref)) {
    // a number the site got from /api/ref; never one that hasn't been handed out yet
    const seq = await env.DB.prepare("SELECT value FROM settings WHERE key = 'order_seq'").first();
    // pages opened before the V- prefix still send the bare number (101): it becomes V-101
    const m = ref.match(/^(?:V-)?(\d{1,7})$/i);
    ref = m && +m[1] <= +(seq && seq.value || 0) ? 'V-' + +m[1] : '';
  }
  const name = str(p.name, 80), phone = normPhone(str(p.phone, 30)), method = p.method === 'delivery' ? 'delivery' : 'pickup';
  if (!name || !/^05\d{8}$/.test(phone)) return { error: 'bad_customer' };
  const now = Date.now();
  if (ipHash) { const r = await env.DB.prepare('SELECT COUNT(*) n FROM orders WHERE ip_hash = ? AND created_at > ?').bind(ipHash, now - 10 * 6e4).first(); if (r.n >= 8) return { error: 'too_many' }; }
  const raw = Array.isArray(p.lines) ? p.lines.slice(0, 30) : [];
  const want = raw.map(l => ({ item: str(l && l.item, 40), size: str(l && l.size, 10), qty: int(l && l.qty, 1, 99) })).filter(l => l.item && l.size && l.qty);
  const lang = p.lang === 'en' ? 'en' : 'ar';
  const menu = await loadMenu(env.DB, { includeHidden: true });
  const lines = priceLines(menu, want, lang);
  if (!lines.length) return { error: 'empty' };
  const gift = p.gift ? 1 : 0, sendFor = gift && method === 'delivery' && p.sendFor ? 1 : 0;
  const total = lines.reduce((a, l) => a + l.sum, 0) + (gift ? GIFT : 0) + (method === 'delivery' ? DEL : 0);
  const day = /^\d{4}-\d{2}-\d{2}$/.test(p.day || '') ? p.day : null;
  const vals = {
    lang, name, phone, method, address: method === 'delivery' ? str(p.address, 300) || null : null, loc: method === 'delivery' ? normLoc(p.loc) : null,
    naddr: method === 'delivery' ? normNaddr(p.naddr) : null, day, time: str(p.time, 30) || null,
    tray: p.tray ? 1 : 0, gift, send_for: sendFor, rcp_name: sendFor ? str(p.rcpName, 80) || null : null, rcp_phone: sendFor ? normPhone(str(p.rcpPhone, 30)) || null : null,
    gift_msg: gift ? str(p.giftMsg, 200) || null : null, note: str(p.note, 600) || null, total, client_total: int(p.total, 0, 1e7)
  };
  if (!ref) ref = await nextRef(env);
  // The same order number from the same mobile within two days is the same order sent again (edited): update it.
  const prev = await env.DB.prepare('SELECT id, status FROM orders WHERE ref = ? AND phone = ? AND deleted = 0 AND created_at > ? ORDER BY id DESC LIMIT 1').bind(ref, phone, now - 2 * DAY).first();
  let id, isNew = false;
  // the Vofa card gift: the site asks for it when the mobile has one; checked again here
  vals.coupon = 0; vals.disc = 0;
  if (p.coupon && (await loyalOn(env)) && (await loyalOf(env, phone, prev ? prev.id : 0)).avail > 0) {
    vals.coupon = 1; vals.disc = discFor(lines.reduce((a, l) => a + l.sum, 0)); vals.total = total - vals.disc;
  }
  if (prev && prev.status === 'new') {
    id = prev.id;
    await env.DB.batch([
      env.DB.prepare(`UPDATE orders SET ${Object.keys(vals).map(k => k + ' = ?').join(', ')}, updated_at = ? WHERE id = ?`).bind(...Object.values(vals), now, id),
      env.DB.prepare('DELETE FROM order_lines WHERE order_id = ?').bind(id)
    ]);
  } else {
    const r = await env.DB.prepare(`INSERT INTO orders (ref, created_at, updated_at, ip_hash, ${Object.keys(vals).join(', ')}) VALUES (?, ?, ?, ?, ${Object.keys(vals).map(() => '?').join(', ')}) RETURNING id`)
      .bind(ref, now, now, ipHash || null, ...Object.values(vals)).first();
    id = r.id; isNew = true;
  }
  await env.DB.batch(lines.map(l => env.DB.prepare('INSERT INTO order_lines (order_id, pos, item_id, size_id, name, qty, unit, sum) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(id, l.pos, l.item_id, l.size_id, l.name, l.qty, l.unit, l.sum)));
  // S5 (17 Dec 2026): the long random code the page made for this order's own page; kept from the first send
  if (TRACK.test(String(p.track || ''))) { try { await env.DB.prepare('UPDATE orders SET track = ? WHERE id = ? AND track IS NULL').bind(p.track, id).run(); } catch (e) { /* already used: no page for this one */ } }
  return { ok: true, id, isNew, ref, name, total: vals.total };
}

// outage alerts (Khalid, 14 Dec 2026): every 5 minutes the site is opened; after two failed checks in a row
// (10 minutes) the team gets one push, and one more when it opens again. The site also has to carry the menu
// from the app (menu-data filled): if not, the link to the app (or its database) is broken and the site is
// showing its built-in menu. (The app can't usefully check itself: if it is down, this never runs.)
const HEALTH = [
  { key: 'site', path: '/', ok: t => /id="menu-data">\s*\{/.test(t), down: ['الموقع ما يفتح', 'موقع ڤوفا ما يفتح من 10 دقائق. بنرسل لك أول ما يرجع.'], back: ['الموقع رجع', 'موقع ڤوفا يفتح الآن.'],
    half: ['الموقع ما يقرأ القائمة', 'الموقع يفتح، لكنه ما يقرأ القائمة من التطبيق من 10 دقائق، فيعرض القائمة المحفوظة فيه. الطلبات توصل واتساب عادي.'] }
];
export async function healthCheck(env) {
  if (!env.SITE) return null;
  const st = JSON.parse((await env.DB.prepare("SELECT value FROM settings WHERE key = 'health'").first() || {}).value || '{}'), out = [];
  for (const h of HEALTH) {
    let state = 'ok';
    try {
      const r = await fetch(env.SITE + h.path, { headers: { 'User-Agent': 'vofa-health' }, signal: AbortSignal.timeout(15000), cf: { cacheTtl: 0 } });
      const t = r.ok ? await r.text() : '';
      state = !r.ok ? 'down' : h.ok(t) ? 'ok' : 'half';
    } catch (e) { state = 'down'; }
    const c = st[h.key] || { fails: 0, sent: '' };
    if (state === 'ok') {
      if (c.sent) { await notifyTeam(env, { title: h.back[0], body: h.back[1], url: '/', tag: 'health-' + h.key }); out.push(h.key + ' back'); }
      st[h.key] = { fails: 0, sent: '' };
    } else {
      c.fails = c.last === state ? c.fails + 1 : 1; c.last = state;
      if (c.fails >= 2 && c.sent !== state) { const m = h[state] || h.down; await notifyTeam(env, { title: m[0], body: m[1], url: '/', tag: 'health-' + h.key }); c.sent = state; out.push(h.key + ' ' + state); }
      st[h.key] = c;
    }
  }
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('health', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(st)).run();
  return { st, out };
}

async function notifyTeam(env, data) {
  if (!env.VAPID_JWK) return;
  const jwk = JSON.parse(env.VAPID_JWK);
  // each person chooses the kinds they get (settings «التنبيهات»); NULL = all. Outage alerts and tests always go.
  const kind = data.kind || (/^\/#o/.test(data.url || '') ? 'order' : /^(post|p-|row)/.test(data.tag || '') || /^\/#p/.test(data.url || '') ? 'post' : /^low-/.test(data.tag || '') ? 'stock' : /^report-/.test(data.tag || '') ? 'report' : '');
  const subs = (await env.DB.prepare('SELECT s.*, u.notify FROM push_subs s LEFT JOIN users u ON u.id = s.user_id').all()).results
    .filter(s => !data.only || s.user_id === data.only).filter(s => { if (!kind || !s.notify) return true; try { return JSON.parse(s.notify)[kind] !== 0; } catch (e) { return true; } });
  await Promise.all(subs.map(async s => {
    try { const st = await sendPush(s, data, jwk, 'mailto:hello@vofasweets.com'); if (st === 404 || st === 410) await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ?').bind(s.endpoint).run(); }
    catch (e) { console.log('push failed', e && e.message); }
  }));
}

// Publishing watch (Khalid, 16 Dec 2026: «إذا في أي نشر صاير من محادثتين أو أكثر في وقتين متقاربين عطني تنبيه»). Every build records
// its commit and branch (scripts/build-info.mjs). The app checks its own version every 5 minutes; the site sends its version with
// each menu call. A new version is compared with the one before, and Khalid alone gets a push when: two chats published within
// 3 hours (different branches); the app was published without app/scripts/predeploy.mjs; the site was published from anywhere but
// main through GitHub; or the database is missing an update the new app needs. History: settings `deploys` (last 10 of each).
const OWNER = 1; // Khalid's user id: technical alerts go to him only
const seenV = { app: '', site: '' };
export async function watchDeploy(env, which, info) {
  if (!info || !info.v || seenV[which] === info.v) return;
  const st = JSON.parse((await env.DB.prepare("SELECT value FROM settings WHERE key = 'deploys'").first() || {}).value || '{}');
  const L = st[which] || [], prev = L[L.length - 1];
  if (prev && prev.v === info.v) { seenV[which] = info.v; return; }
  const e = { v: info.v, at: Date.now(), c: String(info.commit || '').slice(0, 7), b: String(info.branch || '').replace(/^claude\//, '').slice(0, 60), ci: !!info.ci, ck: !!info.checked, d: !!info.dirty };
  st[which] = L.concat(e).slice(-10);
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('deploys', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(st)).run();
  seenV[which] = info.v;
  if (!prev) return; // the first version recorded: nothing to compare with yet
  const W = which === 'app' ? 'التطبيق' : 'الموقع', from = e.b ? 'من نسخة ' + e.b : 'من نسخة غير معروفة', say = [];
  // the same work moving on (the new copy contains the one before, e.g. a branch then main) is not two chats; only a copy
  // missing the previous one's commit is. Without the commit list (an older build, or a shallow clone) the branches are compared.
  const anc = Array.isArray(info.anc) ? info.anc : [], known = anc.length > 1 && prev.c;
  const apart = known ? !anc.includes(prev.c) : prev.b && e.b && prev.b !== e.b;
  if (apart && e.at - prev.at < 3 * 3600e3)
    say.push(['نشر من محادثتين', `${W} انشر مرتين خلال ${Math.max(1, Math.round((e.at - prev.at) / 60e3))} دقيقة من نسختين مختلفتين (${prev.b} ثم ${e.b}). ممكن وحدة تمسح شغل الثانية. خل الشغل في محادثة وحدة.`]);
  if (which === 'app' && !e.ck)
    say.push(['التطبيق انشر بدون فحص', `نسخة جديدة من التطبيق نزلت ${from} بدون الفحص اللي قبل النشر${e.d ? '، وفيها تعديلات غير محفوظة' : ''}. ممكن ترجع أعطال قديمة.`]);
  if (which === 'site' && (!e.ci || e.b !== 'main'))
    say.push(['الموقع انشر من غير main', `نسخة الموقع الجديدة نزلت ${from}${e.ci ? '' : ' مباشرة'}، مو من main. ممكن تمسح آخر تعديلات الموقع.`]);
  if (which === 'app' && Array.isArray(info.migrations) && info.migrations.length) {
    const done = new Set(((await env.DB.prepare('SELECT name FROM d1_migrations').all()).results || []).map(r => r.name)), miss = info.migrations.filter(m => !done.has(m));
    if (miss.length) say.push(['قاعدة البيانات ناقصها تحديث', `التطبيق الجديد يحتاج تحديث قاعدة البيانات (${miss.join('، ')}) وما انطبق. بعض الصفحات ممكن ما تشتغل.`]);
  }
  for (let i = 0; i < say.length; i++) console.log('deploy alert:', say[i][0], '|', say[i][1]);
  for (let i = 0; i < say.length; i++) await notifyTeam(env, { title: say[i][0], body: say[i][1], url: '/', tag: 'deploy-' + which + i, kind: 'tech', only: OWNER });
}

// 24 hours after an order finished, its thank-you message shows on the home page; tell the team once (Khalid, 14 Dec 2026).
// The month's report, once on the 1st at the 11:34 AM Riyadh run (Khalid, 14 Dec 2026, suggestion 57); opens the report in «الحسابات».
const AR_MONTHS = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
export async function monthReport(env, force) {
  const today = new Date(Date.now() + 3 * 36e5).toISOString().slice(0, 10);
  if (!force && today.slice(8) !== '01') return null;
  const [y, mo] = today.split('-').map(Number), m = mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`;
  const done = await env.DB.prepare("SELECT value FROM settings WHERE key = 'report_sent'").first();
  if (!force && done && done.value === m) return null;
  const a = await monthView(env, m), r = h => Math.round(h / 100).toLocaleString('en-US');
  const body = `الصافي ${a.net < 0 ? '-' : ''}${r(Math.abs(a.net))} ر.س · الدخل ${r(a.income)} · المصروفات ${r(a.expense)} · ${a.orders} طلب`;
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('report_sent', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(m).run();
  const data = { title: 'تقرير شهر ' + AR_MONTHS[+m.slice(5) - 1], body, url: '/#r' + m, tag: 'report-' + m };
  await notifyTeam(env, data);
  return data;
}

async function thanksDue(env) {
  const now = Date.now();
  const rows = (await env.DB.prepare("SELECT id, name FROM orders WHERE deleted = 0 AND thanks = 0 AND thanks_push = 0 AND phone IS NOT NULL AND phone != '' AND done_at IS NOT NULL AND done_at <= ? AND done_at > ? ORDER BY done_at LIMIT 10").bind(now - 864e5, now - 7 * 864e5).all()).results;
  for (const o of rows) {
    const r = await env.DB.prepare('UPDATE orders SET thanks_push = 1 WHERE id = ? AND thanks_push = 0').bind(o.id).run();
    if (!r.meta.changes) continue;
    await notifyTeam(env, { title: 'رسالة شكر', body: `طلب ${o.name} اكتمل من يوم. رسالة الشكر جاهزة في الرئيسية.`, url: '/#o' + o.id, tag: 'thanks-' + o.id });
  }
}

// ---------- router ----------
async function api(req, env, ctx, path) {
  const m = req.method;
  // Sign-in routes
  if (path === '/api/auth/start' && m === 'POST') return authStart(req, env);
  if (path === '/api/auth/verify' && m === 'POST') return authVerify(req, env);
  if (path === '/api/auth/passkey/login-options' && m === 'POST') return passkeyLoginOptions(req, env);
  if (path === '/api/auth/passkey/login' && m === 'POST') return passkeyLogin(req, env);

  const user = await currentUser(req, env);
  if (!user) return fail('signed_out', 401);
  if (path === '/api/me') {
    const pk = await env.DB.prepare('SELECT COUNT(*) n FROM passkeys WHERE user_id = ?').bind(user.id).first();
    const st = Object.fromEntries((await env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('driver_phone', 'drivers', 'remind_on', 'prep_on')").all()).results.map(r => [r.key, r.value]));
    const nf = await env.DB.prepare('SELECT notify FROM users WHERE id = ?').bind(user.id).first();
    let drivers = []; try { drivers = JSON.parse(st.drivers || '[]'); } catch (e) {}
    if (!drivers.length && st.driver_phone) drivers = [{ n: 'المندوب', p: st.driver_phone }];
    let notify = {}; try { notify = JSON.parse((nf && nf.notify) || '{}') || {}; } catch (e) {}
    return json({ driver: drivers.length ? drivers[0].p : '', drivers, notify, remind_on: st.remind_on === '1', prep_on: st.prep_on === '1', name: user.name, email: user.email, passkeys: pk.n, pushKey: env.VAPID_JWK ? vapidPublic(JSON.parse(env.VAPID_JWK)) : null, site: env.SITE });
  }
  if (path === '/api/me/notify' && m === 'PUT') {
    const b = await req.json().catch(() => ({})), v = {};
    for (const k of ['order', 'post', 'stock', 'report', 'summary']) if (k in b) v[k] = b[k] ? 1 : 0;
    await env.DB.prepare('UPDATE users SET notify = ? WHERE id = ?').bind(JSON.stringify(v), user.id).run();
    return json({ ok: true });
  }
  if (path === '/api/auth/logout' && m === 'POST') { await env.DB.prepare('DELETE FROM sessions WHERE id = ?').bind(user.sid).run(); return json({ ok: true }, 200, { 'Set-Cookie': setCookie(COOKIE, '', 0) }); }
  if (path === '/api/auth/passkey/register-options' && m === 'POST') return passkeyRegOptions(req, env, user);
  if (path === '/api/auth/passkey/register' && m === 'POST') return passkeyRegister(req, env, user);

  if (path === '/api/store' && m === 'GET') return getStore(env);
  if (path === '/api/items' && m === 'POST') return newItem(req, env, user);
  if (path === '/api/store/order' && m === 'PUT') return moveItems(req, env, user);
  if (path === '/api/settings' && m === 'PUT') return saveSettings(req, env, user);
  if (path === '/api/templates' && m === 'GET') return json({ templates: await loadTemplates(env.DB) });
  if (path === '/api/templates' && m === 'PUT') return saveTemplate(req, env, user);
  let r;
  if ((r = path.match(/^\/api\/items\/([a-z0-9-]+)$/)) && m === 'PUT') return saveItem(req, env, user, r[1]);
  if ((r = path.match(/^\/api\/items\/([a-z0-9-]+)\/photos$/)) && m === 'POST') return uploadPhoto(req, env, user, r[1]);

  if (path === '/api/orders' && m === 'GET') return listOrders(req, env);
  if (path === '/api/orders/search' && m === 'GET') return searchOrders(req, env);
  if (path === '/api/orders' && m === 'POST') return createOrder(req, env, user);
  if ((r = path.match(/^\/api\/orders\/(\d+)$/)) && m === 'PUT') return updateOrder(req, env, user, +r[1]);
  if (path === '/api/loyal' && m === 'GET') { const ph = normPhone(new URL(req.url).searchParams.get('phone') || ''); if (!/^05\d{8}$/.test(ph)) return fail('bad_phone'); return json({ on: await loyalOn(env), ...(await loyalOf(env, ph)) }); }
  if (path === '/api/loyal' && m === 'PUT') {
    const b = await req.json().catch(() => ({})), ph = normPhone(str(b.phone, 30)), n = int(Number(b.n), 0, 500);
    if (!/^05\d{8}$/.test(ph) || n == null) return fail('bad_request');
    const r2 = await setCount(env, ph, n); await log(env, user, 'loyal', ph.slice(0, 3) + '…' + ph.slice(-3), { n: [r2.from, r2.n] });
    return json({ ok: true, ...r2 });
  }

  // inventory and profit per product (switch inv_on in «الإعدادات»)
  if (path === '/api/inv' && m === 'GET') return json(await invView(env));
  if ((r = path.match(/^\/api\/inv\/material(?:\/(\d+))?$/)) && (m === 'POST' || m === 'PUT')) {
    const x = await saveMaterial(env, user, r[1] ? +r[1] : 0, await req.json().catch(() => ({})), log);
    return x.error ? fail(x.error, x.error === 'not_found' ? 404 : 400) : json(x);
  }
  if (path === '/api/inv/recipe' && m === 'PUT') { const x = await saveRecipe(env, user, await req.json().catch(() => ({})), log); return x.error ? fail(x.error, 404) : json(x); }

  if (path === '/api/accounts' && m === 'GET') return json(await monthView(env, new URL(req.url).searchParams.get('month')));
  if (path === '/api/entries' && m === 'POST') return saveEntry(req, env, user, 0);
  if ((r = path.match(/^\/api\/entries\/(\d+)$/)) && m === 'PUT') return saveEntry(req, env, user, +r[1]);
  if (path === '/api/sheet' && m === 'GET') { const x = Object.fromEntries((await env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('sheet_key', 'sheet_url')").all()).results.map(r => [r.key, r.value])); return json({ linked: !!x.sheet_key, url: x.sheet_url || null }); }
  if (path === '/api/sheet/key' && m === 'POST') return newSheetKey(env, user);

  // posting page «أنشر»
  if (path === '/api/posting' && m === 'GET') return json(await P.postingView(env));
  if (path === '/api/media' && m === 'PUT') return P.putMedia(req, env);
  if (path === '/api/media/start' && m === 'POST') return P.startUpload(req, env);
  if (path === '/api/media/part' && m === 'PUT') return P.putPart(req, env, new URL(req.url));
  if (path === '/api/media/done' && m === 'POST') return P.finishUpload(req, env);
  if (path === '/api/schedule' && m === 'POST') return P.saveSchedule(req, env, user, log, 0);
  if ((r = path.match(/^\/api\/schedule\/(\d+)$/)) && m === 'PUT') return P.saveSchedule(req, env, user, log, +r[1]);
  if ((r = path.match(/^\/api\/schedule\/(\d+)$/)) && m === 'DELETE') return P.deleteSchedule(env, user, log, +r[1]);
  if ((r = path.match(/^\/api\/schedule\/(\d+)\/publish$/)) && m === 'POST') return P.publishNow(env, user, log, +r[1]);
  if (path === '/api/posts' && m === 'POST') return P.addPost(req, env, user, log);
  if ((r = path.match(/^\/api\/posts\/(\d+)$/)) && m === 'DELETE') return P.deletePost(env, user, log, +r[1]);
  if (path === '/api/posting/last-tone' && m === 'POST') return P.setLastTone(req, env, user, log);
  if (path === '/api/ai/identify' && m === 'POST') return P.aiIdentify(req, env);
  if (path === '/api/ai/order' && m === 'POST') return aiOrder(req, env);
  if (path === '/api/ai/inv' && m === 'POST') { const x = await aiInv(env, await req.json().catch(() => null)); return x.error ? fail(x.error, x.error === 'bad_request' ? 400 : x.error === 'ai_empty' ? 422 : 503) : json(x); }
  if (path === '/api/ai/tr' && m === 'POST') { const x = await aiTr(env, await req.json().catch(() => null)); return x.error ? fail(x.error, x.error === 'bad_request' ? 400 : 503) : json(x); }
  if (path === '/api/ai/review' && m === 'POST') return P.aiReview(req, env);

  if (path === '/api/log' && m === 'GET') return json({ log: (await env.DB.prepare('SELECT * FROM log ORDER BY id DESC LIMIT 200').all()).results });

  if (path === '/api/push' && m === 'POST') {
    const s = await req.json().catch(() => null);
    if (!s || !s.endpoint || !s.keys || !/^https:\/\//.test(s.endpoint)) return fail('bad_request');
    await env.DB.prepare('INSERT OR REPLACE INTO push_subs (endpoint, user_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?)').bind(String(s.endpoint).slice(0, 1000), user.id, str(s.keys.p256dh, 200), str(s.keys.auth, 100), Date.now()).run();
    return json({ ok: true });
  }
  if (path === '/api/push/test' && m === 'POST') { ctx.waitUntil(notifyTeam(env, { title: 'ڤوفا', body: 'التنبيهات تعمل', url: '/' })); return json({ ok: true }); }
  return fail('not_found', 404);
}

async function media(env, key) {
  if (!env.MEDIA || !/^[\w-]+\.(jpg|webp)$/.test(key)) return new Response('Not found', { status: 404 });
  const obj = await env.MEDIA.get(key);
  if (!obj) return new Response('Not found', { status: 404 });
  const h = new Headers(); obj.writeHttpMetadata(h); h.set('ETag', obj.httpEtag); h.set('Cache-Control', 'public, max-age=31536000, immutable');
  return new Response(obj.body, { headers: h });
}

const SEC = {
  'Strict-Transport-Security': 'max-age=31536000', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(self), geolocation=()', 'X-Frame-Options': 'DENY'
};

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url), path = url.pathname;
    let res;
    if (path.startsWith('/api/')) {
      // Mutating calls must come from the app's own pages.
      if (req.method !== 'GET' && req.headers.get('Origin') !== url.origin) res = fail('bad_origin', 403);
      else { try { res = await api(req, env, ctx, path); } catch (e) { console.log(e && e.stack || e); res = fail('server', 500); } }
    } else if (path === '/feed/accounts' && req.method === 'GET') { try { res = await feed(req, env); } catch (e) { console.log(e && e.stack || e); res = fail('server', 500); } }
    else if (path.startsWith('/m/')) res = await media(env, path.slice(3));
    else if (path.startsWith('/pub/') && (req.method === 'GET' || req.method === 'HEAD')) res = await P.pub(req, env, path.slice(5));
    else res = serveStatic(req);
    const h = new Headers(res.headers);
    for (const [k, v] of Object.entries(SEC)) h.set(k, v);
    if (/\.(woff2|otf|ttf|png)$/i.test(path) && !path.startsWith('/pub/')) h.set('Cache-Control', 'public, max-age=2592000');
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  },
  // Cron Triggers (wrangler.jsonc): scheduled posts every 5 minutes, the posting reminder at 7:34 PM Riyadh
  async scheduled(event, env, ctx) {
    ctx.waitUntil(P.cron(event, env, notifyTeam).catch(e => console.log('cron', e && e.stack || e)));
    if (event.cron === '34 8 * * *') ctx.waitUntil(monthReport(env).catch(e => console.log('report', e && e.stack || e)));
    if (event.cron !== '34 8 * * *') ctx.waitUntil(thanksDue(env).catch(e => console.log('thanks', e && e.stack || e)));
    if (event.cron !== '34 8 * * *') ctx.waitUntil(watchDeploy(env, 'app', env.VER && { v: env.VER.id, ...BUILD }).catch(e => console.log('watch', e && e.stack || e)));
    if (event.cron !== '34 8 * * *') ctx.waitUntil(healthCheck(env).catch(e => console.log('health', e && e.stack || e)));
    if (event.cron !== '34 8 * * *') ctx.waitUntil(eveningSummary(env, notifyTeam).catch(e => console.log('summary', e && e.stack || e)));
    if (event.cron !== '34 8 * * *') ctx.waitUntil(backOnSweep(env).then(d => d.length && log(env, null, 'item.back_on', d.map(x => x.id).join(','), null)).catch(e => console.log('back_on', e && e.stack || e)));
  }
};

// Called by the customer site Worker over its service binding (not reachable from the internet).
export class Site extends WorkerEntrypoint {
  async menu(info) { if (info && info.v) this.ctx.waitUntil(watchDeploy(this.env, 'site', info).catch(e => console.log('watch', e && e.stack || e))); const m = siteShape(await loadMenu(this.env.DB)); try { m.reviews = await P.siteReviews(this.env); } catch (e) { m.reviews = []; } return m; }
  async media(key) { return media(this.env, key); }
  async newRef() { return nextRef(this.env); }
  // S22 (17 Dec 2026): at most 20 checks per connection in 10 minutes, so nobody can test which numbers are regular customers
  async loyal(phone, ip) { if (ip && await overLimit(this.env, 'loyal:' + await sha256('ip:' + ip), 20, 10 * 6e4)) return { on: false, limited: true }; return siteLoyal(this.env, normPhone(String(phone || ''))); }
  async track(tok, lang) { return orderTrack(this.env, tok, lang); }
  async card(tok) { return loyalCard(this.env, String(tok || '')); }
  async order(payload, ip) {
    const r = await saveOrder(this.env, payload, ip ? await sha256('ip:' + ip) : null);
    if (r.ok && r.isNew) this.ctx.waitUntil(notifyTeam(this.env, { title: 'طلب جديد ' + r.ref, body: `${r.name} · ${r.total} ر.س`, url: '/#o' + r.id }));
    return r.ok ? { ok: true } : { error: r.error };
  }
}

// ---------- WhatsApp order by voice (Khalid, 14 Dec 2026) ----------
// The phone records the team member speaking the order (16 kHz WAV); Whisper writes it down and a text model
// fills the form's fields. Both run on Workers AI's free daily allowance. Nothing is saved: the team checks and saves.
const AR_DAYS = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];
async function aiOrder(req, env) {
  const b = await req.json().catch(() => null);
  // audio (base64 WAV) from the microphone, or text already written down
  const typed = b && typeof b.text === 'string' ? str(b.text, 1500) : '';
  if (!b || (!typed && (typeof b.audio !== 'string' || b.audio.length < 1000 || b.audio.length > 8e6))) return fail('bad_request');
  if (!env.AI) return fail('ai_failed', 503);
  const menu = await loadMenu(env.DB);
  const names = menu.items.map(it => it.name_ar).join('، ');
  let text = typed;
  if (!typed) try {
    const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: b.audio, language: 'ar', task: 'transcribe', initial_prompt: 'طلب حلويات من ڤوفا باللهجة السعودية: ' + names + '. الجوال صفر خمسة، الاسم، يبي استلام ولا توصيل، بكرة العصر الساعة خمسة، بعد بكرة المغرب، نص كيلو عجوة، صينية بسبوسة، تغليف هدية، تعبئة صواني.' });
    text = String((r && r.text) || '').trim();
  } catch (e) { console.log('whisper', e && e.message); return fail(e && /limit|quota|429|neuron/i.test(e.message) ? 'ai_limit' : 'ai_failed', 503); }
  if (!text) return fail('ai_empty', 422);
  const now = new Date(Date.now() + 3 * 3600e3), today = now.toISOString().slice(0, 10);
  const week = Array.from({ length: 8 }, (_, i) => { const d = new Date(now.getTime() + i * 864e5); return d.toISOString().slice(0, 10) + ' ' + AR_DAYS[d.getUTCDay()]; }).join('\n');
  const list = menu.items.filter(it => it.sizes.length).map(it => `- item "${it.id}": ${it.name_ar} (${it.name_en}); sizes: ` + it.sizes.map(z => `"${z.id}" = ${z.kg ? 'by the kilo (1 kg each)' : (z.label_ar || 'one') + ' ' + z.price + ' SAR'}`).join(', ')).join('\n');
  const slots = Array.isArray(b.slots) ? b.slots.slice(0, 20).map(x => str(x, 20)).filter(Boolean) : [];
  const prompt = `A team member of a Saudi home bakery spoke a customer's order (Saudi Arabic). Transcript:\n«${text}»\n\nMenu:\n${list}\nNotes: "نص كيلو" or half a kilo of Ajwa dates means size "h"; one kilo or more by weight means size "k" with qty = number of kilos.\nToday in Riyadh is ${today}. The next days:\n${week}\n(اليوم = today, بكرة = tomorrow, بعد بكرة = the day after.)\nTime slots (use one exactly as written, or ""): ${slots.join(' | ')}\n\nFill only what was clearly said; when a detail was not said or is unclear, leave it empty. Never guess or invent a phone number, a name or an item. Write numbers as 0-9. A Saudi mobile is 10 digits starting with 05 (convert +966 5... to 05...). The national short address is 4 letters + 4 digits (e.g. RRRD2929).\nAnswer with JSON only:\n{"phone":"","name":"","method":"pickup|delivery|","day":"YYYY-MM-DD or ''","time":"","items":[{"item":"","size":"","qty":1}],"gift":false,"tray":false,"tray_price":null,"naddr":"","note":"anything else said that does not fit the fields, in Arabic, or ''"}`;
  let j = null;
  for (const model of ['@cf/qwen/qwen3.8-27b', '@cf/meta/llama-4-scout-17b-16e-instruct']) {
    try {
      const r = await env.AI.run(model, { messages: [{ role: 'user', content: prompt }], max_tokens: 700, temperature: 0.1, ...(/qwen3/.test(model) ? { chat_template_kwargs: { enable_thinking: false } } : {}) });
      const out = r && (r.response !== undefined ? r.response : r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content);
      j = typeof out === 'object' && out ? out : (() => { const t = String(out || ''), a = t.indexOf('{'), z = t.lastIndexOf('}'); try { return a >= 0 && z > a ? JSON.parse(t.slice(a, z + 1)) : null; } catch (e) { return null; } })();
      if (j) break;
    } catch (e) { console.log('ai order', model, e && e.message); if (/limit|quota|429|neuron/i.test(e && e.message)) return fail('ai_limit', 503); }
  }
  if (!j) return json({ text, order: null });
  const byId = Object.fromEntries(menu.items.map(it => [it.id, it]));
  const order = {
    phone: normPhone(str(String(j.phone || ''), 30)), name: str(String(j.name || ''), 80), method: ['pickup', 'delivery'].includes(j.method) ? j.method : '',
    day: /^\d{4}-\d{2}-\d{2}$/.test(j.day || '') && j.day >= today ? j.day : '', time: slots.includes(j.time) ? j.time : '',
    items: (Array.isArray(j.items) ? j.items : []).slice(0, 20).map(l => ({ item: str(l && l.item, 40), size: str(l && l.size, 10), qty: int(Number(l && l.qty), 1, 99) }))
      .filter(l => l.qty && byId[l.item] && byId[l.item].sizes.some(z => z.id === l.size)),
    gift: j.gift === true, tray: j.tray === true, tray_price: Number.isFinite(+j.tray_price) && j.tray_price !== null && j.tray_price !== '' ? Math.round(+j.tray_price) : null,
    naddr: /^[A-Za-z]{4}\d{4}$/.test(String(j.naddr || '').replace(/\s/g, '')) ? String(j.naddr).replace(/\s/g, '').toUpperCase() : '', note: str(j.note, 400)
  };
  if (!/^05\d{8}$/.test(order.phone)) order.phone = '';
  return json({ text, order });
}
