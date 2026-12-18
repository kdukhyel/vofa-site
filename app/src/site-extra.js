// Store additions from Khaled's kept list (17 Dec 2026):
// S5  the customer's own order page (vofasweets.com/o/<track>): where the order stands, its items and total,
//     the bank details while it is unpaid, the pickup map once it is ready. No phone number or address on it.
// S22 a limit on the Vofa card check, per connection (hashed address), like the 8-orders limit on orders.
// A11 «غير متوفر حالياً» with an optional return day: on that day the item is switched back on by the cron.
import { finalTotal } from './accounts.js';
import { loadTemplates } from './templates.js';

export const TRACK = /^[A-Za-z0-9_-]{22,40}$/;
const PICKUP_MAP = 'https://www.google.com/maps?q=24.8096608,46.6127744';
const riyadhDay = (t = Date.now()) => new Date(t + 3 * 36e5).toISOString().slice(0, 10);

// The bank lines (amount, bank, beneficiary, IBAN) taken from the team's own «معلومات البنك» message,
// so the page always shows what the team sends, with any later edits.
function bankLines(text, amount, en) {
  const t = String(text || '').replace(/\[(المجموع|total)\]/g, String(amount));
  const want = en ? /^(Amount|Bank|Beneficiary|IBAN)\s*:/i : /^(المبلغ|البنك|اسم المستفيد|الآيبان)\s*:/;
  return t.split('\n').map(l => l.replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF\uFE0F]/gu, '').trim()).filter(l => want.test(l))
    .map(l => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()]; });
}

export async function orderTrack(env, tok, lang) {
  tok = String(tok || '');
  if (!TRACK.test(tok)) return null;
  const o = await env.DB.prepare('SELECT id, ref, lang, name, method, day, time, status, confirmed, paid, total, total_adj, tray, tray_price, gift, disc, created_at FROM orders WHERE track = ? AND deleted = 0').bind(tok).first();
  if (!o) return null;
  const en = lang ? lang === 'en' : o.lang === 'en', total = finalTotal(o);
  // item names in the page's own language (the stored name is in the language the order was placed in)
  const lines = (await env.DB.prepare(`SELECT l.name, l.qty, l.sum, l.item_id, i.name_ar, i.name_en, z.label_ar, z.label_en, z.kg FROM order_lines l
    LEFT JOIN items i ON i.id = l.item_id LEFT JOIN sizes z ON z.item_id = l.item_id AND z.id = l.size_id WHERE l.order_id = ? ORDER BY l.pos`).bind(o.id).all()).results
    .map(l => {
      const nm = en ? l.name_en : l.name_ar, lbl = en ? l.label_en : l.label_ar;
      return { name: nm ? nm + (lbl && !l.kg ? ' (' + lbl + ')' : '') : l.name, qty: l.qty, sum: l.sum };
    });
  const out = {
    ref: o.ref, lang: o.lang, first: String(o.name || '').trim().split(/\s+/)[0] || '', method: o.method, day: o.day, time: o.time,
    status: o.status, confirmed: !!o.confirmed, paid: !!o.paid, total, trayOpen: !!o.tray && o.tray_price == null && o.total_adj == null,
    gift: !!o.gift, disc: o.disc || 0, lines: lines.map(l => ({ name: l.name, qty: l.qty, sum: l.sum }))
  };
  // bank details only while the order is confirmed, unpaid and not finished or cancelled
  if (o.confirmed && !o.paid && !['picked_up', 'delivered', 'cancelled'].includes(o.status)) {
    const t = (await loadTemplates(env.DB)).find(x => x.key === 'bank');
    out.bank = t ? bankLines(en && t.en ? t.en : t.ar, total, en && !!t.en) : [];
    if (out.trayOpen) out.bank = out.bank.filter(([k]) => !/^(المبلغ|Amount)$/i.test(k)); // the tray price is agreed on WhatsApp first
  }
  if (o.method === 'pickup' && o.status === 'ready') out.map = PICKUP_MAP;
  return out;
}

// true when this key has been seen `max` times in the last `ms`; otherwise counts this one. Old rows are cleared now and then.
export async function overLimit(env, key, max, ms) {
  const now = Date.now();
  const r = await env.DB.prepare('SELECT COUNT(*) n FROM hits WHERE key = ? AND at > ?').bind(key, now - ms).first();
  if (r && r.n >= max) return true;
  await env.DB.prepare('INSERT INTO hits (key, at) VALUES (?, ?)').bind(key, now).run();
  if (Math.random() < 0.02) await env.DB.prepare('DELETE FROM hits WHERE at < ?').bind(now - 864e5).run();
  return false;
}

// A11: items whose return day has come are switched back on (runs in the 5-minute cron).
export async function backOnSweep(env) {
  const today = riyadhDay();
  const due = (await env.DB.prepare('SELECT id, name_ar FROM items WHERE soldout = 1 AND back_on IS NOT NULL AND back_on <= ?').bind(today).all()).results;
  if (!due.length) return [];
  await env.DB.batch(due.map(it => env.DB.prepare('UPDATE items SET soldout = 0, back_on = NULL WHERE id = ?').bind(it.id)));
  return due;
}

// A5 (17 Dec 2026): the evening summary, one push at 9 PM Riyadh (the first 5-minute run after 21:00), only when there is
// something to say: tomorrow's orders, unpaid orders, tray orders with no price, no feed post scheduled in the next 3 days.
// Each person can switch it off in «التنبيهات» (kind 'summary'). Wording is a placeholder until Khalid approves it.
export async function eveningSummary(env, notify, force) {
  const now = Date.now(), r = new Date(now + 3 * 36e5), today = r.toISOString().slice(0, 10);
  if (!force && r.getUTCHours() !== 21) return null;
  const sent = await env.DB.prepare("SELECT value FROM settings WHERE key = 'summary_sent'").first();
  if (!force && sent && sent.value === today) return null;
  await env.DB.prepare("INSERT INTO settings (key, value) VALUES ('summary_sent', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(today).run();
  const tmr = riyadhDay(now + 864e5), since = now - 30 * 864e5;
  const [a, b, c, d] = await env.DB.batch([
    env.DB.prepare("SELECT COUNT(*) n FROM orders WHERE deleted = 0 AND status != 'cancelled' AND day = ?").bind(tmr),
    env.DB.prepare("SELECT COUNT(*) n FROM orders WHERE deleted = 0 AND status != 'cancelled' AND confirmed = 1 AND paid = 0 AND created_at > ?").bind(since),
    env.DB.prepare("SELECT COUNT(*) n FROM orders WHERE deleted = 0 AND status != 'cancelled' AND tray = 1 AND tray_price IS NULL AND total_adj IS NULL AND created_at > ?").bind(since),
    env.DB.prepare("SELECT COUNT(*) n FROM schedule WHERE status IN ('scheduled','wait','windsor') AND kind IN ('post','carousel','reel') AND publish_at BETWEEN ? AND ?").bind(now, now + 3 * 864e5)
  ]);
  const n = x => (x.results[0] || {}).n || 0, tm = n(a), un = n(b), tr = n(c), po = n(d);
  const parts = [];
  if (tm) parts.push(`طلبات بكرة: ${tm}`);
  if (un) parts.push(`غير مدفوع: ${un}`);
  if (tr) parts.push(`صواني بلا سعر: ${tr}`);
  if (!po) parts.push('ما فيه منشور مجدول للأيام الجاية');
  if (!parts.length) return null;
  const data = { title: 'ملخص اليوم', body: parts.join(' · '), url: '/', tag: 'summary-' + today, kind: 'summary' };
  await notify(env, data);
  return data;
}
