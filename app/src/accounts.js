// Accounting: monthly income and expenses.
// Order income = final total of a finished order (pickup at «استلمه المندوب», delivery at «تم التسليم»),
// without the 40 SAR delivery fee (Khalid, 14 Dec 2026), dated by the order's day. The final total is the
// one set by hand, or the worked-out total plus the tray-filling price once it is recorded.
// Other income and expenses are entries added by hand.
import { DEL, GIFT } from './menu.js';

export const CATS = {
  out: { raw: 'مواد خام', pack: 'تغليف وعلب', delivery: 'توصيل', marketing: 'تسويق', tools: 'أدوات ومعدات', fees: 'رسوم واشتراكات', other: 'أخرى' },
  in: { tray: 'تعبئة صواني', offsite: 'طلب خارج الموقع', other: 'أخرى' }
};
export const PAYS = { cash: 'نقداً', transfer: 'تحويل', card: 'بطاقة' };

const riyadhDay = (t = Date.now()) => new Date(t + 3 * 36e5).toISOString().slice(0, 10);
const FINISHED = "deleted = 0 AND (status = 'delivered' OR (method = 'pickup' AND status = 'picked_up'))";
const FIN_O = "o.deleted = 0 AND (o.status = 'delivered' OR (o.method = 'pickup' AND o.status = 'picked_up'))";
const DAY_O = "COALESCE(o.day, date((o.created_at / 1000) + 10800, 'unixepoch'))";
const orderDay = o => o.day || riyadhDay(o.created_at);
// The total the customer pays: set by hand, or worked out plus the tray-filling price.
export const finalTotal = o => o.total_adj != null ? o.total_adj : o.total + (o.tray_price || 0);
export const orderIncome = o => Math.max(0, finalTotal(o) - (o.method === 'delivery' ? DEL : 0)) * 100; // halalas
const prevMonth = m => { const [y, mo] = m.split('-').map(Number); return mo === 1 ? `${y - 1}-12` : `${y}-${String(mo - 1).padStart(2, '0')}`; };

async function finishedOrders(db, from, to) {
  // the order's own day, or the day it came in when it has none
  return (await db.prepare(`SELECT id, ref, name, phone, method, total, total_adj, tray, tray_price, source, gift, paid, day, time, created_at, status FROM orders WHERE ${FINISHED}
    AND COALESCE(day, date((created_at / 1000) + 10800, 'unixepoch')) BETWEEN ? AND ?`).bind(from, to).all()).results;
}
const range = m => [m + '-01', m + '-31'];
// «مادة أساسية» (Khalid, 15 Dec 2026): milk, butter, eggs … are never bought as expenses; each finished order takes
// their cost (recipe × price per unit) as an expense «تكلفة الأساسيات», so nothing is counted twice. halalas per order.
async function basicsCost(db, from, to) {
  return (await db.prepare(`SELECT l.order_id oid, ROUND(SUM(l.qty * r.qty * m.cost)) c FROM order_lines l JOIN orders o ON o.id = l.order_id
    JOIN recipes r ON r.item_id = l.item_id AND r.size_id = l.size_id JOIN materials m ON m.id = r.material_id AND m.basic = 1 AND m.deleted = 0
    WHERE ${FIN_O} AND ${DAY_O} BETWEEN ? AND ? GROUP BY l.order_id`).bind(from, to).all()).results.filter(x => x.c > 0);
}
export const BASICS = 'تكلفة الأساسيات';

async function totals(db, m) {
  const [a, b] = range(m);
  const os = await finishedOrders(db, a, b);
  const es = (await db.prepare('SELECT kind, amount FROM entries WHERE deleted = 0 AND day BETWEEN ? AND ?').bind(a, b).all()).results;
  const inc = os.reduce((s, o) => s + orderIncome(o), 0) + es.filter(e => e.kind === 'in').reduce((s, e) => s + e.amount, 0);
  const out = es.filter(e => e.kind === 'out').reduce((s, e) => s + e.amount, 0) + (await basicsCost(db, a, b)).reduce((s, x) => s + x.c, 0);
  return { income: inc, expense: out, net: inc - out };
}

export async function monthView(env, m) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(m || '')) m = riyadhDay().slice(0, 7);
  const db = env.DB, [a, b] = range(m);
  const os = await finishedOrders(db, a, b);
  const es = (await db.prepare('SELECT * FROM entries WHERE deleted = 0 AND day BETWEEN ? AND ? ORDER BY day DESC, id DESC').bind(a, b).all()).results;
  // a join, not a list of ids: D1 takes at most 100 values per query
  const lines = (await db.prepare(`SELECT l.order_id, l.item_id, l.qty, l.sum, COALESCE(i.name_ar, l.name) nm FROM order_lines l JOIN orders o ON o.id = l.order_id
    LEFT JOIN items i ON i.id = l.item_id WHERE ${FIN_O} AND ${DAY_O} BETWEEN ? AND ?`).bind(a, b).all()).results;
  const cur = { income: 0, expense: 0 };
  os.forEach(o => cur.income += orderIncome(o));
  es.forEach(e => e.kind === 'in' ? cur.income += e.amount : cur.expense += e.amount);
  const bas = await basicsCost(db, a, b), basT = bas.reduce((s, x) => s + x.c, 0);
  cur.expense += basT;
  cur.net = cur.income - cur.expense;

  // where the income came from: products, gift wrap, and income added by hand
  const src = {};
  const add = (k, v) => src[k] = (src[k] || 0) + v;
  lines.forEach(l => add(l.nm, l.sum * 100));
  os.filter(o => o.gift).forEach(() => add('تغليف هدايا', GIFT * 100));
  os.filter(o => o.tray_price && o.total_adj == null).forEach(o => add('تعبئة صواني', o.tray_price * 100));
  es.filter(e => e.kind === 'in').forEach(e => add(CATS.in[e.cat] || e.cat, e.amount));
  const outs = {};
  es.filter(e => e.kind === 'out').forEach(e => outs[e.cat] = (outs[e.cat] || 0) + e.amount);
  if (basT) outs.basics = basT;

  const list = [
    ...os.map(o => ({ type: 'order', id: o.id, kind: 'in', day: orderDay(o), amount: orderIncome(o), title: `طلب ${o.name}`, ref: o.ref, paid: o.paid, at: o.created_at })),
    ...es.map(e => ({ type: 'entry', id: e.id, kind: e.kind, day: e.day, amount: e.amount, cat: e.cat, title: e.note || (CATS[e.kind] || {})[e.cat] || '', note: e.note, pay: e.pay, ref: e.order_ref, by: e.user_name, at: e.created_at }))
  ].sort((x, y) => y.day.localeCompare(x.day) || y.at - x.at);

  // quick repeat: recent expenses and income added by hand, most used first
  const rec = (await db.prepare(`SELECT kind, cat, note, amount, pay, COUNT(*) n, MAX(id) last FROM entries WHERE deleted = 0 AND note IS NOT NULL AND created_at > ?
    GROUP BY kind, cat, note, amount ORDER BY n DESC, last DESC LIMIT 12`).bind(Date.now() - 120 * 864e5).all()).results;

  // customers this month (by mobile number), and how many of them had ordered before (monthly report, Khalid 14 Dec 2026)
  const phones = [...new Set(os.map(o => o.phone).filter(Boolean))];
  const before = new Set((await db.prepare(`SELECT DISTINCT phone FROM orders WHERE deleted = 0 AND phone IS NOT NULL AND phone != '' AND COALESCE(day, date((created_at / 1000) + 10800, 'unixepoch')) < ?`).bind(a).all()).results.map(r => r.phone));
  const perPhone = {}; os.forEach(o => { if (o.phone) perPhone[o.phone] = (perPhone[o.phone] || 0) + 1; });
  const qty = {}; lines.forEach(l => { qty[l.nm] = (qty[l.nm] || 0) + l.qty; });

  const pm = prevMonth(m);
  return {
    // busiest days and times, and delivery against pickup (report, Khalid's list, 15 Dec 2026)
    weekdays: os.reduce((w, o) => { const d = new Date(orderDay(o) + 'T12:00:00Z').getUTCDay(); w[d]++; return w; }, [0, 0, 0, 0, 0, 0, 0]),
    hours: os.reduce((h, o) => { const t = String(o.time || '').match(/^(\d{1,2})(?::\d{2})?\s*(AM|PM)?/i); if (t) { let x = +t[1]; if (/pm/i.test(t[2] || '') && x < 12) x += 12; if (!t[2] && x < 12 && x > 0) x += 12; h[x] = (h[x] || 0) + 1; } return h; }, {}),
    methods: { delivery: os.filter(o => o.method === 'delivery').length, pickup: os.filter(o => o.method !== 'delivery').length },
    customers: phones.length, returning: phones.filter(p => before.has(p) || perPhone[p] > 1).length,
    order_income: os.reduce((s, o) => s + orderIncome(o), 0),
    top_qty: Object.entries(qty).map(([label, n]) => ({ label, n })).sort((x, y) => y.n - x.n).slice(0, 5),
    month: m, today: riyadhDay(), ...cur, orders: os.length, entries_out: es.filter(e => e.kind === 'out').length, entries_in: es.filter(e => e.kind === 'in').length,
    prev: { month: pm, ...(await totals(db, pm)) },
    // tray filling with no price yet, from any month (the price is agreed on WhatsApp)
    tray_open: (await db.prepare(`SELECT id, ref, name FROM orders WHERE deleted = 0 AND tray = 1 AND tray_price IS NULL AND total_adj IS NULL ORDER BY created_at DESC LIMIT 30`).all()).results,
    unpaid: os.filter(o => !o.paid).map(o => ({ id: o.id, ref: o.ref, name: o.name, amount: orderIncome(o) })),
    basics: { amount: basT, orders: bas.length },
    by_out: Object.entries(outs).map(([k, v]) => ({ k, label: k === 'basics' ? BASICS : CATS.out[k] || k, v })).sort((x, y) => y.v - x.v),
    by_in: Object.entries(src).map(([k, v]) => ({ label: k, v })).sort((x, y) => y.v - x.v),
    list, recent: rec.map(r => ({ kind: r.kind, cat: r.cat, note: r.note, amount: r.amount, pay: r.pay })),
    cats: CATS, pays: PAYS
  };
}

// Checks a new or edited entry. Returns { ok, vals } or { error }.
export function checkEntry(b, isNew) {
  const v = {};
  if (isNew || 'kind' in b) { if (!CATS[b.kind]) return { error: 'bad_kind' }; v.kind = b.kind; }
  if (isNew || 'amount' in b) {
    const n = Math.round(Number(b.amount) * 100);
    if (!Number.isFinite(n) || n <= 0 || n > 1e9) return { error: 'bad_amount' };
    v.amount = n;
  }
  if (isNew || 'day' in b) {
    const d = String(b.day || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d) || d < '2024-01-01' || d > riyadhDay(Date.now() + 864e5)) return { error: 'bad_day' };
    v.day = d;
  }
  if ('cat' in b || isNew) v.cat = String(b.cat || '');
  if ('note' in b) v.note = String(b.note || '').trim().slice(0, 120) || null;
  if ('pay' in b) { if (b.pay && !PAYS[b.pay]) return { error: 'bad_pay' }; v.pay = b.pay || null; }
  if ('order_ref' in b) { const r = String(b.order_ref || '').trim().toUpperCase(); if (r && !/^V-\d{4}-\d{3}$/.test(r) && !/^V?-?\d{1,7}$/.test(r)) return { error: 'bad_ref' }; v.order_ref = r || null; }
  return { ok: true, vals: v };
}

// Everything the Google Sheet shows, newest first. `v` lets the sheet skip a run when nothing changed.
export async function sheetFeed(env) {
  const db = env.DB;
  const os = (await db.prepare(`SELECT id, ref, name, method, total, total_adj, tray, tray_price, source, gift, paid, day, created_at FROM orders WHERE ${FINISHED} ORDER BY COALESCE(day, '') DESC, created_at DESC`).all()).results;
  const es = (await db.prepare('SELECT * FROM entries WHERE deleted = 0 ORDER BY day DESC, id DESC').all()).results;
  const lines = (await db.prepare(`SELECT l.order_id, l.qty, l.sum, COALESCE(i.name_ar, l.name) nm FROM order_lines l JOIN orders o ON o.id = l.order_id LEFT JOIN items i ON i.id = l.item_id WHERE ${FIN_O}`).all()).results;
  const ver = await db.prepare(`SELECT (SELECT COALESCE(MAX(updated_at), 0) FROM orders) + (SELECT COALESCE(MAX(updated_at), 0) FROM entries) + (SELECT COUNT(*) FROM entries) v`).first();
  const sar = h => Math.round(h) / 100;
  const income = [
    ...os.map(o => ({ day: orderDay(o), type: o.source === 'wa' ? 'طلب واتساب' : 'طلب من الموقع', what: [...lines.filter(l => l.order_id === o.id).map(l => `${l.nm} ×${l.qty}`), o.gift ? 'تغليف هدية' : '', o.tray ? 'تعبئة صواني' + (o.tray_price == null ? ' (بلا سعر)' : '') : '', o.total_adj != null ? 'مجموع معدّل' : ''].filter(Boolean).join('، '), ref: o.ref, name: o.name, amount: sar(orderIncome(o)), paid: o.paid ? 'نعم' : 'لا' })),
    ...es.filter(e => e.kind === 'in').map(e => ({ day: e.day, type: CATS.in[e.cat] || e.cat, what: e.note || '', ref: e.order_ref || '', name: '', amount: sar(e.amount), paid: 'نعم' }))
  ].sort((x, y) => y.day.localeCompare(x.day));
  const bas = new Map((await basicsCost(db, '0000-01-01', '9999-12-31')).map(x => [x.oid, x.c]));
  const expenses = [...es.filter(e => e.kind === 'out').map(e => ({ day: e.day, type: CATS.out[e.cat] || e.cat, what: e.note || '', amount: sar(e.amount), by: e.user_name || '' })),
    ...os.filter(o => bas.get(o.id)).map(o => ({ day: orderDay(o), type: BASICS, what: `طلب ${o.ref || ''} ${o.name || ''}`.trim(), amount: sar(bas.get(o.id)), by: '' }))].sort((x, y) => y.day.localeCompare(x.day));
  const months = {};
  const M = d => (months[d.slice(0, 7)] = months[d.slice(0, 7)] || { income: 0, expense: 0, orders: 0, items: {} });
  os.forEach(o => { const x = M(orderDay(o)); x.income += orderIncome(o); x.orders++; });
  lines.forEach(l => { const o = os.find(z => z.id === l.order_id); if (!o) return; const it = M(orderDay(o)).items; it[l.nm] = it[l.nm] || { qty: 0, amount: 0 }; it[l.nm].qty += l.qty; it[l.nm].amount += l.sum; });
  es.forEach(e => { const x = M(e.day); e.kind === 'in' ? x.income += e.amount : x.expense += e.amount; });
  os.forEach(o => { if (bas.get(o.id)) M(orderDay(o)).expense += bas.get(o.id); });
  return {
    v: String(ver.v), updated: new Date().toISOString(), income, expenses,
    months: Object.entries(months).sort((a, b) => b[0].localeCompare(a[0])).map(([m, x]) => ({ month: m, income: sar(x.income), expense: sar(x.expense), net: sar(x.income - x.expense), orders: x.orders,
      items: Object.entries(x.items).map(([n, y]) => ({ name: n, qty: y.qty, amount: y.amount })).sort((a, b) => b.amount - a.amount) }))
  };
}
