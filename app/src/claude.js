// Claude bar: the team speaks or writes a request, Claude answers or proposes actions.
// Claude never changes anything itself. Actions come back as proposals; the app shows them and
// runs them through the normal API only after the team member taps «نفّذ».
import Anthropic from '@anthropic-ai/sdk';
import { loadMenu, rateFor } from './menu.js';

// Models the team can choose in «الحساب». Prices: USD per million tokens (input, output, cache read, cache write).
export const MODELS = {
  opus: { id: 'claude-opus-5-5', label: 'Claude Opus 5.5', price: [4, 20, 0.2, 5] },
  sonnet: { id: 'claude-sonnet-5-5', label: 'Claude Sonnet 5.5', price: [2, 10, 0.1, 2.5] },
  haiku: { id: 'claude-haiku-5-5', label: 'Claude Haiku 5.5', price: [0.1, 0.5, 0.01, 0.125] }
};
const PRICE_BY_ID = Object.fromEntries(Object.values(MODELS).map(m => [m.id, m.price]));
export const USD_SAR = 3.75;
export const DEFAULT_DAILY = 100;

const STATUS_AR = { new: 'جديد', preparing: 'قيد التحضير', ready: 'جاهز', picked_up: 'استلمه المندوب', delivered: 'تم التسليم' };

const SYSTEM = `You are the assistant inside «فريق ڤوفا», the private team app of Vofa Sweets (حلويات ڤوفا), a Saudi home bakery in Riyadh.
The person talking to you is a team member (usually Khalid, the owner). They speak Saudi Arabic or English, often by voice, so expect speech-to-text mistakes and short commands.

What you do:
- Answer questions about orders, sales and the menu from the context and the search_orders tool.
- Carry out requests by calling the action tools. Calling an action tool does NOT run it: the app shows the team member a list of what you propose and runs it only when they tap «نفّذ». So call the tools directly; don't ask "shall I?" first.
- When a request is unclear (two orders match a name, no price given, which photo), ask one short question instead of guessing.

Rules:
- Reply in the language of the latest message: Saudi Arabic or English. Keep replies very short (one or two lines), plain text, no emoji, no markdown headings or tables.
- Show prices, times, quantities and order numbers with Western digits (0-9). Order numbers look like V-1214-237.
- Never write or send a message to a customer yourself. To message a customer, call send_customer_message: it opens WhatsApp with the team's approved message for the order's status, and the team member presses send.
- Order statuses, in order: new (جديد), preparing (قيد التحضير), ready (جاهز), picked_up (استلمه المندوب), delivered (تم التسليم). Pickup orders end at picked_up; only delivery orders have delivered.
- When asked to message a customer after changing the status, call set_order_status first, then send_customer_message, in the same reply.
- The customer message for a new order is the "received, being prepared" message; sending it also moves the order to preparing, so don't add a status change for that.
- Change a price, name, description or photo only when the team member clearly asks for it. Use the item and size ids from the menu.
- "Hide"/"stop"/"sold out" an item means hidden: true; "show it again" means hidden: false.
- Photos the team member attaches are numbered 1, 2, 3 in the order they were attached in their latest message.
- Today's date and the live orders are in the first message. Use search_orders for anything older or for totals over a period.`;

const T = (name, description, properties, required) => ({ name, description, input_schema: { type: 'object', properties, required, additionalProperties: false } });
const REF = { type: 'string', description: 'Order number, e.g. V-1214-237' };
const TOOLS = [
  T('search_orders', 'Look up orders (read only). Use for past or future days, totals and counts. Returns up to 60 orders, newest first, with a total.', {
    from_day: { type: 'string', description: 'First day YYYY-MM-DD (the order day, not when it was placed). Optional.' },
    to_day: { type: 'string', description: 'Last day YYYY-MM-DD. Optional.' },
    status: { type: 'string', enum: ['new', 'preparing', 'ready', 'picked_up', 'delivered', 'active', 'any'], description: 'active = not finished. Default any.' },
    text: { type: 'string', description: 'Part of a customer name, phone or order number. Optional.' }
  }, []),
  T('set_order_status', 'Propose moving an order to a status.', { order_ref: REF, status: { type: 'string', enum: ['new', 'preparing', 'ready', 'picked_up', 'delivered'] } }, ['order_ref', 'status']),
  T('set_order_paid', 'Propose marking an order paid or not paid.', { order_ref: REF, paid: { type: 'boolean' } }, ['order_ref', 'paid']),
  T('send_customer_message', "Propose opening the customer's WhatsApp chat with the team's approved message for the order's status (after any status change proposed before it). The team member presses send.", { order_ref: REF }, ['order_ref']),
  T('copy_driver_info', "Propose copying a delivery order's info for the driver (recipient, phone, location, time), to paste in the driver's chat.", { order_ref: REF }, ['order_ref']),
  T('update_item', 'Propose changes to a menu item. Give only the fields that change.', {
    item_id: { type: 'string' },
    name_ar: { type: 'string' }, desc_ar: { type: 'string' }, name_en: { type: 'string' }, short_en: { type: 'string' }, desc_en: { type: 'string' },
    hidden: { type: 'boolean', description: 'true hides it from the site' },
    best: { type: 'boolean', description: 'best seller (only one item)' },
    prices: { type: 'array', description: 'Fixed prices by size id, in SAR', items: { type: 'object', properties: { size_id: { type: 'string' }, price: { type: 'integer' } }, required: ['size_id', 'price'], additionalProperties: false } },
    kilo_prices: { type: 'array', description: 'Per-kilo prices by total kilos (1, 2, 3 = 3 kg or more), in SAR', items: { type: 'object', properties: { kg: { type: 'integer' }, price: { type: 'integer' } }, required: ['kg', 'price'], additionalProperties: false } }
  }, ['item_id']),
  T('add_item_photo', 'Propose adding a photo the team member attached to a menu item.', {
    item_id: { type: 'string' }, photo: { type: 'integer', description: 'Photo number from the latest message (1 = first)' },
    first: { type: 'boolean', description: 'true to make it the main (first) photo' }
  }, ['item_id', 'photo', 'first'])
];
const WRITE = new Set(TOOLS.map(t => t.name).filter(n => n !== 'search_orders'));

const riyadh = (t = Date.now()) => new Date(t + 3 * 36e5); // UTC+3, no daylight saving
const ymd = d => d.toISOString().slice(0, 10);
const isDone = o => o.status === 'delivered' || (o.method === 'pickup' && o.status === 'picked_up');

function orderLine(o, lines) {
  const items = lines.filter(l => l.order_id === o.id).map(l => `${l.qty}x ${l.name}`).join(', ');
  const bits = [o.ref, o.name, o.method === 'delivery' ? 'delivery' : 'pickup', `day ${o.day || '?'} ${o.time || ''}`.trim(), `status ${o.status}`, o.paid ? 'paid' : 'not paid',
    o.confirmed ? '' : 'unconfirmed', `total ${o.total} SAR`, items, o.gift ? 'gift wrap' : '', o.send_for ? `recipient ${o.rcp_name || ''}` : '', o.note ? `note: ${o.note.slice(0, 120)}` : ''];
  return '- ' + bits.filter(Boolean).join(' | ');
}

async function linesFor(db, orders) {
  if (!orders.length) return [];
  return (await db.prepare(`SELECT order_id, name, qty FROM order_lines WHERE order_id IN (${orders.map(() => '?').join(',')}) ORDER BY order_id, pos`).bind(...orders.map(o => o.id)).all()).results;
}

async function context(env) {
  const now = riyadh();
  const menu = await loadMenu(env.DB, { includeHidden: true });
  const mtxt = menu.items.map(it => {
    const sizes = it.sizes.map(z => z.kg ? `size ${z.id} by the kilo: ${it.tiers.map(t => `${t.kg}${t.kg === 3 ? '+' : ''} kg ${t.price}/kg`).join(', ')}` : `size ${z.id}${z.label_ar ? ' (' + z.label_ar + ')' : ''} ${z.price} SAR`).join('; ');
    return `- id ${it.id}: ${it.name_ar} / ${it.name_en}${it.hidden ? ' [hidden]' : ''}${it.best ? ' [best seller]' : ''} | ${sizes} | photos ${it.photos.length}`;
  }).join('\n');
  const rows = (await env.DB.prepare("SELECT * FROM orders WHERE deleted = 0 AND NOT (status = 'delivered' OR (method = 'pickup' AND status = 'picked_up')) ORDER BY day, created_at LIMIT 80").all()).results;
  const lines = await linesFor(env.DB, rows);
  const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  return `[App context, ${days[now.getUTCDay()]} ${ymd(now)} ${now.toISOString().slice(11, 16)} Riyadh time]
Menu:
${mtxt}
Delivery inside Riyadh 40 SAR; gift wrap 15 SAR.

Live orders (not finished):
${rows.length ? rows.map(o => orderLine(o, lines)).join('\n') : '(none)'}`;
}

async function searchOrders(env, a) {
  const w = ['deleted = 0'], b = [];
  if (/^\d{4}-\d{2}-\d{2}$/.test(a.from_day || '')) { w.push('day >= ?'); b.push(a.from_day); }
  if (/^\d{4}-\d{2}-\d{2}$/.test(a.to_day || '')) { w.push('day <= ?'); b.push(a.to_day); }
  if (a.status === 'active') w.push("NOT (status = 'delivered' OR (method = 'pickup' AND status = 'picked_up'))");
  else if (STATUS_AR[a.status]) { w.push('status = ?'); b.push(a.status); }
  const q = String(a.text || '').trim().slice(0, 40);
  if (q) { w.push('(name LIKE ? OR phone LIKE ? OR ref LIKE ?)'); b.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  const all = (await env.DB.prepare(`SELECT * FROM orders WHERE ${w.join(' AND ')} ORDER BY day DESC, created_at DESC LIMIT 500`).bind(...b).all()).results;
  const show = all.slice(0, 60), lines = await linesFor(env.DB, show);
  const sum = all.reduce((s, o) => s + (o.total || 0), 0), paid = all.filter(o => o.paid).reduce((s, o) => s + (o.total || 0), 0);
  return `${all.length} orders, total ${sum} SAR (paid ${paid} SAR)${all.length > 60 ? '; showing the newest 60' : ''}:\n` + (show.map(o => orderLine(o, lines)).join('\n') || '(none)');
}

// A readable line for each proposed action, checked against the data. Bad proposals come back as errors for Claude.
async function describe(env, name, a, images) {
  const order = async () => {
    const o = await env.DB.prepare('SELECT id, ref, name, method, status, paid, send_for, loc, naddr FROM orders WHERE ref = ? AND deleted = 0 ORDER BY id DESC LIMIT 1').bind(String(a.order_ref || '').toUpperCase().trim()).first();
    if (!o) throw new Error(`No order ${a.order_ref}.`);
    return o;
  };
  if (name === 'set_order_status') {
    const o = await order();
    if (!STATUS_AR[a.status]) throw new Error('Unknown status.');
    if (a.status === 'delivered' && o.method === 'pickup') throw new Error('Pickup orders end at picked_up.');
    return { order_id: o.id, ref: o.ref, text: `حالة طلب ${o.name} (${o.ref}): ${STATUS_AR[a.status]}` };
  }
  if (name === 'set_order_paid') { const o = await order(); return { order_id: o.id, ref: o.ref, text: `طلب ${o.name} (${o.ref}): ${a.paid ? 'مدفوع' : 'غير مدفوع'}` }; }
  if (name === 'send_customer_message') { const o = await order(); return { order_id: o.id, ref: o.ref, text: `فتح رسالة لـ ${o.name} (${o.ref}) في واتساب، وأنت تضغط إرسال` }; }
  if (name === 'copy_driver_info') {
    const o = await order(); if (o.method !== 'delivery') throw new Error('Only delivery orders have driver info.');
    return { order_id: o.id, ref: o.ref, text: `نسخ معلومات التوصيل للمندوب (${o.ref})` };
  }
  const menu = await loadMenu(env.DB, { includeHidden: true });
  const it = menu.items.find(x => x.id === a.item_id);
  if (!it) throw new Error(`No item ${a.item_id}. Use an id from the menu.`);
  if (name === 'add_item_photo') {
    if (!Number.isInteger(a.photo) || a.photo < 1 || a.photo > images) throw new Error(images ? `Photo must be 1 to ${images}.` : 'No photo was attached to the latest message.');
    return { item_id: it.id, photo: a.photo, first: !!a.first, text: `إضافة الصورة ${a.photo} إلى «${it.name_ar}»${a.first ? ' كصورة رئيسية' : ''}` };
  }
  // update_item
  const out = [], body = {};
  const F = { name_ar: 'الاسم', desc_ar: 'الوصف', name_en: 'الاسم بالإنجليزي', short_en: 'السطر الإنجليزي', desc_en: 'الوصف بالإنجليزي' };
  for (const k in F) if (typeof a[k] === 'string' && a[k].trim() && a[k].trim() !== it[k]) { body[k] = a[k].trim(); out.push(`${F[k]}: «${body[k]}»`); }
  if (typeof a.hidden === 'boolean' && +a.hidden !== it.hidden) { body.hidden = a.hidden; out.push(a.hidden ? 'إخفاء من الموقع' : 'إظهار في الموقع'); }
  if (typeof a.best === 'boolean' && +a.best !== it.best) { body.best = a.best; out.push(a.best ? 'الأكثر طلبًا' : 'إزالة «الأكثر طلبًا»'); }
  for (const p of a.prices || []) {
    const z = it.sizes.find(s => s.id === p.size_id && !s.kg);
    if (!z) throw new Error(`No fixed-price size ${p.size_id} in ${it.id}.`);
    if (!Number.isInteger(p.price) || p.price < 1 || p.price > 100000) throw new Error('Price must be a whole number of SAR.');
    if (p.price !== z.price) { (body.sizes = body.sizes || []).push({ id: z.id, price: p.price }); out.push(`السعر${z.label_ar ? ' (' + z.label_ar + ')' : ''}: ${z.price} ← ${p.price} ر.س`); }
  }
  for (const p of a.kilo_prices || []) {
    const t = it.tiers.find(x => x.kg === p.kg);
    if (!t) throw new Error(`No kilo price for ${p.kg} kg in ${it.id}.`);
    if (!Number.isInteger(p.price) || p.price < 1 || p.price > 100000) throw new Error('Price must be a whole number of SAR.');
    if (p.price !== t.price) { (body.tiers = body.tiers || []).push({ kg: p.kg, price: p.price }); out.push(`سعر الكيلو (${p.kg}${p.kg === 3 ? '+' : ''} كيلو): ${t.price} ← ${p.price} ر.س`); }
  }
  if (!out.length) throw new Error('Nothing would change: these values are already set.');
  return { item_id: it.id, body, text: `«${it.name_ar}»: ${out.join('، ')}` };
}

export async function usageSummary(env) {
  const now = riyadh(), start = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1) - 3 * 36e5, dayStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 3 * 36e5;
  const m = await env.DB.prepare('SELECT COUNT(*) n, COALESCE(SUM(cost), 0) c FROM ai_usage WHERE at >= ?').bind(start).first();
  const d = await env.DB.prepare('SELECT COUNT(*) n FROM ai_usage WHERE at >= ?').bind(dayStart).first();
  const s = Object.fromEntries((await env.DB.prepare("SELECT key, value FROM settings WHERE key IN ('ai_model', 'ai_daily')").all()).results.map(r => [r.key, r.value]));
  return { month_requests: m.n, month_usd: m.c / 1e6, month_sar: Math.round(m.c / 1e6 * USD_SAR * 100) / 100, today: d.n,
    model: MODELS[s.ai_model] ? s.ai_model : 'opus', daily: Number(s.ai_daily) || DEFAULT_DAILY, ready: !!env.ANTHROPIC_API_KEY,
    models: Object.fromEntries(Object.entries(MODELS).map(([k, v]) => [k, v.label])) };
}

// POST /api/claude  { messages?: [...earlier turns, returned by this endpoint], text, images?: [{type, data}], last?: 'done' | 'skipped' }
export async function claudeTurn(req, env, user) {
  if (!env.ANTHROPIC_API_KEY) return { status: 503, body: { error: 'no_key' } };
  const b = await req.json().catch(() => null);
  if (!b) return { status: 400, body: { error: 'bad_request' } };
  const text = typeof b.text === 'string' ? b.text.trim().slice(0, 2000) : '';
  const images = (Array.isArray(b.images) ? b.images : []).slice(0, 4).filter(i => i && /^image\/(jpeg|png|webp)$/.test(i.type) && typeof i.data === 'string' && i.data.length < 3e6);
  if (!text && !images.length) return { status: 400, body: { error: 'empty' } };
  const u = await usageSummary(env);
  if (u.today >= u.daily) return { status: 429, body: { error: 'daily_limit', daily: u.daily } };

  // Earlier turns come back exactly as this endpoint returned them (thinking blocks must not change).
  const messages = Array.isArray(b.messages) ? b.messages.slice(-30) : [];
  if (JSON.stringify(messages).length > 6e6) return { status: 413, body: { error: 'too_long' } };
  const content = [];
  const prev = messages[messages.length - 1];
  if (prev && prev.role === 'assistant' && Array.isArray(prev.content)) {
    // Close the tool calls of the last reply: the team member ran the proposals, skipped them, or wrote something new.
    for (const c of prev.content.filter(c => c.type === 'tool_use')) {
      if (c.name === 'search_orders') content.push({ type: 'tool_result', tool_use_id: c.id, content: await searchOrders(env, c.input || {}) });
      else content.push({ type: 'tool_result', tool_use_id: c.id, content: b.last === 'done' ? 'Done: the team member tapped «نفّذ».' : 'Not done: the team member did not run it.' });
    }
  }
  if (!messages.length) content.push({ type: 'text', text: await context(env) });
  images.forEach(i => content.push({ type: 'image', source: { type: 'base64', media_type: i.type, data: i.data } }));
  content.push({ type: 'text', text: text || '(photo)' });
  messages.push({ role: 'user', content });

  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1, timeout: 60000 });
  const model = MODELS[u.model];
  let proposals = [], reply = '', stop = '';
  for (let round = 0; round < 4; round++) {
    let res;
    try { res = await client.beta.messages.create({
      model: model.id, max_tokens: 8000,
      ...(u.model === 'haiku' ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' }), // a declined request is retried on another model
      thinking: { type: 'adaptive' }, output_config: { effort: 'low' },
      system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
      tools: TOOLS, messages
    }); } catch (e) {
      // Typed SDK errors: bad key, no credit, busy, or no connection.
      if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) return { status: 502, body: { error: 'claude_key' } };
      if (e instanceof Anthropic.RateLimitError) return { status: 502, body: { error: 'claude_busy' } };
      if (e instanceof Anthropic.APIError) { console.log('claude', e.status, e.message); return { status: 502, body: { error: /credit|billing/i.test(e.message) ? 'claude_credit' : 'claude' } }; }
      throw e;
    }
    await record(env, user, res);
    messages.push({ role: 'assistant', content: res.content });
    stop = res.stop_reason;
    reply = res.content.filter(c => c.type === 'text').map(c => c.text).join('\n').trim();
    if (stop !== 'tool_use') break;
    const calls = res.content.filter(c => c.type === 'tool_use');
    const results = [];
    let bad = false;
    proposals = [];
    for (const c of calls) {
      if (c.name === 'search_orders') { results.push({ type: 'tool_result', tool_use_id: c.id, content: await searchOrders(env, c.input || {}) }); continue; }
      if (!WRITE.has(c.name)) { bad = true; results.push({ type: 'tool_result', tool_use_id: c.id, content: 'Unknown tool.', is_error: true }); continue; }
      try { proposals.push({ tool: c.name, id: c.id, ...(await describe(env, c.name, c.input || {}, images.length)) }); results.push({ type: 'tool_result', tool_use_id: c.id, content: 'Proposed; waiting for the team member to tap «نفّذ».' }); }
      catch (e) { bad = true; results.push({ type: 'tool_result', tool_use_id: c.id, content: e.message, is_error: true }); }
    }
    if (bad) for (const r of results) if (!r.is_error && proposals.some(p => p.id === r.tool_use_id)) r.content = 'Not shown: another action in this reply had an error. Call it again together with the fixed one.';
    // Only read-only calls, or a proposal Claude must fix: give it the results and let it go on.
    if (!proposals.length || bad) { proposals = []; messages.push({ role: 'user', content: results }); continue; }
    break; // valid proposals: show them; the tool results are sent with the next turn
  }
  if (stop === 'refusal') reply = reply || 'ما أقدر أساعد في هذا الطلب.';
  // Without proposals, the conversation must not end on unanswered tool calls.
  if (!proposals.length && messages[messages.length - 1].role === 'user') { messages.pop(); messages.pop(); reply = reply || 'ما قدرت أكمل هذا الطلب، جرّب تكتبه بطريقة ثانية.'; }
  if (stop === 'max_tokens' && !proposals.length) reply = reply || 'الرد طويل جدًا، جرّب طلبًا أقصر.';
  return { status: 200, body: { reply, proposals, messages, usage: await usageSummary(env) } };
}

async function record(env, user, res) {
  const u = res.usage || {};
  const p = PRICE_BY_ID[res.model] || MODELS.opus.price;
  const cw = u.cache_creation_input_tokens || 0, cr = u.cache_read_input_tokens || 0;
  const cost = Math.round(((u.input_tokens || 0) * p[0] + (u.output_tokens || 0) * p[1] + cr * p[2] + cw * p[3])); // micro-USD (tokens × $/M)
  await env.DB.prepare('INSERT INTO ai_usage (at, user_id, model, input, output, cache_read, cache_write, cost) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(Date.now(), user.id, res.model || '', u.input_tokens || 0, u.output_tokens || 0, cr, cw, cost).run();
}
