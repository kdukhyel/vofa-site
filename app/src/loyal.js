// Vofa card «بطاقة ڤوفا» (Khalid, 15 Dec 2026). Orders are counted by mobile number from launch day:
// every confirmed, not deleted order is one fan on the card; 5 fans give a gift, 20% off the next order (at most 100 SAR),
// with no expiry. The team can set a customer's count by hand (orders from before the launch); that goes in loyalty.extra.
export const LOYAL = { every: 5, pct: 20, cap: 100 };

const setting = async (env, k) => ((await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(k).first()) || {}).value;
export const loyalOn = async env => (await setting(env, 'loyal_on')) !== '0';
const startOf = async env => +(await setting(env, 'loyal_start')) || 0;
const newTok = () => { const a = 'abcdefghjkmnpqrstuvwxyz23456789', b = crypto.getRandomValues(new Uint8Array(8)); return [...b].map(x => a[x % a.length]).join(''); };

// The discount for a basket: 20% of the items (not gift wrap, delivery or tray filling), at most 100 SAR.
export const discFor = itemsSum => Math.min(Math.round(itemsSum * LOYAL.pct / 100), LOYAL.cap);

// A customer's card. except: an order left out of the count (the one asking for the gift, or being changed).
export async function loyalOf(env, phone, except = 0) {
  const s = await startOf(env);
  const r = await env.DB.prepare('SELECT SUM(CASE WHEN confirmed = 1 AND created_at >= ? AND id != ? THEN 1 ELSE 0 END) n, SUM(CASE WHEN coupon = 1 AND id != ? THEN 1 ELSE 0 END) used FROM orders WHERE deleted = 0 AND status != \'cancelled\' AND phone = ?')
    .bind(s, except, except, phone).first() || {};
  const l = await env.DB.prepare('SELECT extra, tok FROM loyalty WHERE phone = ?').bind(phone).first();
  const counted = r.n || 0, n = Math.max(0, counted + (l ? l.extra : 0)), used = r.used || 0;
  return { n, counted, extra: l ? l.extra : 0, used, avail: Math.max(0, Math.floor(n / LOYAL.every) - used), tok: l && l.tok };
}

async function ensureTok(env, phone) {
  const l = await env.DB.prepare('SELECT tok FROM loyalty WHERE phone = ?').bind(phone).first();
  if (l && l.tok) return l.tok;
  const t = newTok();
  await env.DB.prepare('INSERT INTO loyalty (phone, tok, updated_at) VALUES (?, ?, ?) ON CONFLICT(phone) DO UPDATE SET tok = COALESCE(loyalty.tok, excluded.tok)').bind(phone, t, Date.now()).run();
  return ((await env.DB.prepare('SELECT tok FROM loyalty WHERE phone = ?').bind(phone).first()) || {}).tok || t;
}

// For the orders list: each mobile's count, gifts used and card link, so the app can write the card into messages.
export async function loyalMap(env, phones) {
  const on = await loyalOn(env), out = { on, ...LOYAL, map: {} };
  if (!on || !phones.length) return out;
  const s = await startOf(env);
  const rows = (await env.DB.prepare("SELECT phone, SUM(CASE WHEN confirmed = 1 AND created_at >= ? THEN 1 ELSE 0 END) n, SUM(coupon) used FROM orders WHERE deleted = 0 AND status != 'cancelled' AND phone IS NOT NULL AND phone != '' GROUP BY phone").bind(s).all()).results;
  const L = Object.fromEntries((await env.DB.prepare('SELECT phone, extra, tok FROM loyalty').all()).results.map(r => [r.phone, r]));
  const by = Object.fromEntries(rows.map(r => [r.phone, r]));
  const need = [...new Set(phones)].filter(p => /^05\d{8}$/.test(p) && !(L[p] && L[p].tok));
  if (need.length) {
    const toks = need.map(() => newTok());
    await env.DB.batch(need.map((p, i) => env.DB.prepare('INSERT INTO loyalty (phone, tok, updated_at) VALUES (?, ?, ?) ON CONFLICT(phone) DO UPDATE SET tok = COALESCE(loyalty.tok, excluded.tok)').bind(p, toks[i], Date.now())));
    (await env.DB.prepare('SELECT phone, extra, tok FROM loyalty').all()).results.forEach(r => { L[r.phone] = r; });
  }
  for (const p of new Set(phones)) {
    if (!/^05\d{8}$/.test(p)) continue;
    const r = by[p] || {}, l = L[p] || {}, n = Math.max(0, (r.n || 0) + (l.extra || 0));
    out.map[p] = { n, counted: r.n || 0, used: r.used || 0, tok: l.tok || null };
  }
  return out;
}

// «تعديل» on the card: the team sets how many orders the card shows (customers who ordered before the launch).
export async function setCount(env, phone, n) {
  const c = await loyalOf(env, phone);
  const extra = n - c.counted;
  await env.DB.prepare('INSERT INTO loyalty (phone, extra, updated_at) VALUES (?, ?, ?) ON CONFLICT(phone) DO UPDATE SET extra = excluded.extra, updated_at = excluded.updated_at').bind(phone, extra, Date.now()).run();
  await ensureTok(env, phone);
  return { ...(await loyalOf(env, phone)), from: c.n };
}

// For the site: is there a gift for this mobile? (Only yes or no and the terms; never the count or the name.)
export async function siteLoyal(env, phone) {
  if (!/^05\d{8}$/.test(phone) || !(await loyalOn(env))) return { on: false };
  const c = await loyalOf(env, phone);
  return { on: true, avail: c.avail > 0, ...LOYAL };
}

// The card page vofasweets.com/c/<tok>: first name and count only.
export async function cardOf(env, tok) {
  if (!/^[a-z0-9]{6,12}$/.test(tok || '') || !(await loyalOn(env))) return null;
  const l = await env.DB.prepare('SELECT phone FROM loyalty WHERE tok = ?').bind(tok).first();
  if (!l) return null;
  const c = await loyalOf(env, l.phone);
  const o = await env.DB.prepare('SELECT name, lang FROM orders WHERE phone = ? AND deleted = 0 ORDER BY id DESC LIMIT 1').bind(l.phone).first();
  const first = String(o && o.name || '').trim().split(/\s+/)[0] || '';
  return { name: first.slice(0, 30), n: c.n, avail: c.avail, lang: o && o.lang || 'ar', ...LOYAL };
}
