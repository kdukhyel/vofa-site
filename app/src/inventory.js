// Inventory and profit per product «المخزون وربح المنتجات» (approved by Khalid, 14 Dec 2026; mockup t10).
// Off by default (settings inv_on); when on: materials with a full level and a cost per unit, a recipe for each
// item size (materials per unit sold), stock taken out when an order reaches «قيد التحضير» (orders.stock_out),
// given back if that order is deleted, and one push when a material falls under the low level (inv_low, % of full).
export const UNITS = ['كيلو', 'غرام', 'لتر', 'علبة', 'حبة', 'كيس', 'صينية'];
import { CATS } from './accounts.js';
const r3 = x => Math.round(x * 1000) / 1000;
const setting = async (env, k) => ((await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind(k).first()) || {}).value;
export const invOn = async env => (await setting(env, 'inv_on')) === '1';
const lowPct = async env => { const v = +(await setting(env, 'inv_low')); return v >= 5 && v <= 80 ? v : 20; };
const isLow = (m, pct) => !m.basic && m.full > 0 && m.qty <= m.full * pct / 100;

export async function invView(env) {
  const [on, low] = [await invOn(env), await lowPct(env)];
  const materials = (await env.DB.prepare('SELECT id, name, unit, qty, full, cost, basic, pack FROM materials WHERE deleted = 0 ORDER BY basic, pack, name').all()).results;
  const recipes = (await env.DB.prepare('SELECT r.item_id item, r.size_id size, r.material_id m, r.qty q FROM recipes r JOIN materials m ON m.id = r.material_id WHERE m.deleted = 0').all()).results;
  return { on, low, units: UNITS, materials, recipes };
}

const num = (v, max) => { const x = Number(String(v == null ? '' : v).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[٫,]/g, '.')); return Number.isFinite(x) && x >= 0 && x <= max ? r3(x) : null; };

// Add or change a material. b: name, unit, qty (set), add (bought, added to qty), full, cost (SAR per unit), pack (packaging), del
export async function saveMaterial(env, user, id, b, log) {
  const now = Date.now();
  const cur = id ? await env.DB.prepare('SELECT * FROM materials WHERE id = ? AND deleted = 0').bind(id).first() : null;
  if (id && !cur) return { error: 'not_found' };
  if (b.del) {
    await env.DB.batch([env.DB.prepare('UPDATE materials SET deleted = 1, updated_at = ? WHERE id = ?').bind(now, id), env.DB.prepare('DELETE FROM recipes WHERE material_id = ?').bind(id)]);
    await log(env, user, 'material', cur.name, { deleted: true }); return { ok: true };
  }
  const name = String(b.name == null ? (cur && cur.name) || '' : b.name).trim().slice(0, 60);
  const unit = UNITS.includes(b.unit) ? b.unit : cur ? cur.unit : UNITS[0];
  let full = 'full' in b ? num(b.full, 1e5) : cur ? cur.full : 0;
  // «اشتريت كمية»: what was paid for it sets the price per unit and goes into «الحسابات» as a raw-materials expense
  const paid = 'paid' in b && b.paid !== '' && b.paid != null ? num(b.paid, 1e6) : 0;
  if (paid == null) return { error: 'bad_amount' };
  let cost = 'cost' in b ? num(b.cost, 1e5) : cur ? cur.cost / 100 : 0;
  let qty = 'qty' in b ? num(b.qty, 1e5) : cur ? cur.qty : 0;
  const add = 'add' in b ? num(b.add, 1e5) : 0;
  const pack = 'pack' in b ? (b.pack ? 1 : 0) : cur ? cur.pack : 0;
  if (!name) return { error: 'bad_name' };
  if (full == null || cost == null || qty == null || add == null) return { error: 'bad_amount' };
  const basic = 'basic' in b ? (b.basic ? 1 : 0) : cur ? cur.basic : 0;
  qty = basic ? 0 : r3(qty + add);
  if (paid && add) cost = Math.round(paid / add * 100) / 100;
  if (basic) full = 0;
  const costH = Math.round(cost * 100), pct = await lowPct(env);
  const lowSent = isLow({ qty, full }, pct) ? (cur ? cur.low_sent : 0) : 0; // a restock above the low level allows the next warning
  let mid = id;
  if (cur) await env.DB.prepare('UPDATE materials SET name = ?, unit = ?, qty = ?, full = ?, cost = ?, pack = ?, low_sent = ?, basic = ?, updated_at = ? WHERE id = ?').bind(name, unit, qty, full, costH, pack, lowSent, basic, now, id).run();
  else mid = (await env.DB.prepare('INSERT INTO materials (name, unit, qty, full, cost, pack, basic, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(name, unit, qty, full, costH, pack, basic, now).run()).meta.last_row_id;
  const delta = basic ? 0 : r3(qty - (cur ? cur.qty : 0));
  if (delta) await env.DB.prepare('INSERT INTO stock_log (ts, material_id, delta, reason, user_id) VALUES (?, ?, ?, ?, ?)').bind(now, mid, delta, add ? 'buy' : cur ? 'fix' : 'start', user ? user.id : null).run();
  if (paid && add) {
    const day = new Date(now + 3 * 36e5).toISOString().slice(0, 10), note = `${name}: ${r3(add)} ${unit}`.slice(0, 120);
    await env.DB.prepare('INSERT INTO entries (kind, day, amount, cat, note, pay, order_ref, user_id, user_name, created_at, updated_at) VALUES (?, ?, ?, ?, ?, NULL, NULL, ?, ?, ?, ?)')
      .bind('out', day, Math.round(paid * 100), 'raw', note, user ? user.id : null, user ? user.name : null, now, now).run();
  }
  await log(env, user, 'material', name, cur ? { qty: [cur.qty, qty], full: [cur.full, full], cost: [cur.cost / 100, cost] } : { new: true, qty, full, cost, basic });
  return { ok: true, id: mid };
}

// The materials for one unit of an item size (a kilo, a half kilo, one box …). lines: [{ m, q }]
export async function saveRecipe(env, user, b, log) {
  const item = String(b.item || '').slice(0, 40), size = String(b.size || '').slice(0, 10);
  if (!item || !size || !(await env.DB.prepare('SELECT 1 FROM sizes WHERE item_id = ? AND id = ?').bind(item, size).first())) return { error: 'not_found' };
  const ids = new Set((await env.DB.prepare('SELECT id FROM materials WHERE deleted = 0').all()).results.map(r => r.id));
  let lines = (Array.isArray(b.lines) ? b.lines.slice(0, 30) : []).map(l => ({ m: +l.m, q: num(l.q, 1e4) })).filter(l => ids.has(l.m) && l.q > 0);
  // A product sold by the kilo has one recipe of ingredients, the kilo's (Khalid, 15 Dec 2026); its half kilo takes half of
  // those, and keeps only its own packaging (box, bag …).
  const PACK = 'SELECT id FROM materials WHERE pack = 1';
  const kg = await env.DB.prepare('SELECT 1 FROM sizes WHERE item_id = ? AND id = ? AND kg IS NOT NULL').bind(item, size).first();
  const halfOfKilo = size === 'h' && await env.DB.prepare('SELECT 1 FROM sizes WHERE item_id = ? AND kg IS NOT NULL').bind(item).first();
  if (halfOfKilo) { const packs = new Set((await env.DB.prepare(PACK).all()).results.map(r => r.id)); lines = lines.filter(l => packs.has(l.m)); }
  await env.DB.batch([env.DB.prepare(kg ? `DELETE FROM recipes WHERE item_id = ? AND (size_id = ? OR (size_id = 'h' AND material_id NOT IN (${PACK})))`
    : halfOfKilo ? `DELETE FROM recipes WHERE item_id = ? AND size_id = ? AND material_id IN (${PACK})` : 'DELETE FROM recipes WHERE item_id = ? AND size_id = ?').bind(item, size),
    ...lines.map(l => env.DB.prepare('INSERT INTO recipes (item_id, size_id, material_id, qty) VALUES (?, ?, ?, ?)').bind(item, size, l.m, l.q))]);
  await log(env, user, 'recipe', item + ':' + size, { lines });
  return { ok: true };
}


// An order's materials (its lines × the recipes); sign -1 takes them out, +1 gives them back.
async function moveStock(env, o, sign, user) {
  // a half kilo with no ingredients of its own takes half of the kilo's ingredients, plus its own packaging; basics never leave the stock
  const need = (await env.DB.prepare(`SELECT r.material_id m, SUM(r.qty * l.qty * CASE WHEN r.size_id = l.size_id THEN 1 ELSE 0.5 END) q FROM order_lines l JOIN recipes r ON r.item_id = l.item_id
    AND (r.size_id = l.size_id OR (l.size_id = 'h' AND r.size_id = 'k' AND r.material_id NOT IN (SELECT id FROM materials WHERE pack = 1)
      AND NOT EXISTS (SELECT 1 FROM recipes x JOIN materials xm ON xm.id = x.material_id WHERE x.item_id = l.item_id AND x.size_id = 'h' AND xm.pack = 0)))
    JOIN materials mt ON mt.id = r.material_id AND mt.basic = 0
    WHERE l.order_id = ? GROUP BY r.material_id`).bind(o.id).all()).results;
  const now = Date.now(), stmts = need.filter(n => n.q).flatMap(n => [
    env.DB.prepare('UPDATE materials SET qty = ROUND(qty + ?, 3), updated_at = ? WHERE id = ?').bind(sign * n.q, now, n.m),
    env.DB.prepare('INSERT INTO stock_log (ts, material_id, delta, reason, order_id, user_id) VALUES (?, ?, ?, ?, ?, ?)').bind(now, n.m, r3(sign * n.q), sign < 0 ? 'order' : 'back', o.id, user ? user.id : null)]);
  stmts.push(env.DB.prepare('UPDATE orders SET stock_out = ? WHERE id = ?').bind(sign < 0 ? 1 : 0, o.id));
  await env.DB.batch(stmts);
  return need.map(n => n.m);
}

// Before an order's items are edited: give back what it took, so the new items can be taken out after (stockForOrder with relines).
export async function stockBeforeEdit(env, o, user) { if (o.stock_out && (await invOn(env))) await moveStock(env, o, 1, user); }

// Called after an order changed: take its materials out once it is being prepared, give them back if it is deleted.
export async function stockForOrder(env, o, upd, user, notify) {
  if (!(await invOn(env))) return;
  // only when the order leaves «جديد» now: orders already past it when inventory was switched on are left alone
  // a cancelled order gives its materials back like a deleted one
  const deleted = ('deleted' in upd ? upd.deleted : o.deleted) || (upd.status || o.status) === 'cancelled';
  if (upd.relines) { if (o.stock_out && !deleted) { const ms = await moveStock(env, o, -1, user); if (ms.length) await lowAlerts(env, ms, notify); } return; }
  if (!o.stock_out && !deleted && upd.status && upd.status !== 'new' && upd.status !== 'cancelled' && o.status === 'new') {
    const ms = await moveStock(env, o, -1, user);
    if (ms.length) await lowAlerts(env, ms, notify);
  } else if (o.stock_out && deleted) await moveStock(env, o, 1, user);
}

// One push per material when it falls under the low level; a restock above it allows the next one.
async function lowAlerts(env, ids, notify) {
  const pct = await lowPct(env);
  const ms = (await env.DB.prepare(`SELECT * FROM materials WHERE deleted = 0 AND low_sent = 0 AND id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all()).results.filter(m => isLow(m, pct));
  for (const m of ms) {
    await env.DB.prepare('UPDATE materials SET low_sent = 1 WHERE id = ?').bind(m.id).run();
    const q = String(Math.max(0, r3(m.qty)));
    await notify(env, { title: m.name + ' قرب يخلص', body: `باقي ${q} ${m.unit}. افتح قائمة المشتريات في المتجر.`, url: '/#sinv', tag: 'low-' + m.id });
  }
}

// Voice fill for «إضافة مادة» and «الوصفة» (Khalid, 15 Dec 2026): the phone records, Workers AI Whisper writes it down
// (Saudi Arabic), and the text model turns it into the sheet's fields. Nothing is saved here: the team checks and presses «حفظ».
// Also «إضافة مصروف» / «إضافة دخل» (Khalid, 15 Dec 2026): kind 'entry', type 'out' | 'in'.
// b: { audio (base64 16 kHz WAV) | text, kind: 'material' | 'recipe' | 'entry', item, size (names, for the recipe's wording), type (entry) }
export async function aiInv(env, b) {
  const typed = b && typeof b.text === 'string' ? String(b.text).slice(0, 1500).trim() : '';
  if (!b || !['material', 'recipe', 'entry'].includes(b.kind) || (!typed && (typeof b.audio !== 'string' || b.audio.length < 1000 || b.audio.length > 8e6))) return { error: 'bad_request' };
  if (!env.AI) return { error: 'ai_failed' };
  const mats = (await env.DB.prepare('SELECT id, name, unit, cost FROM materials WHERE deleted = 0 ORDER BY name').all()).results;
  const names = mats.map(m => m.name).join('، ');
  let text = typed;
  if (!text) try {
    const r = await env.AI.run('@cf/openai/whisper-large-v3-turbo', { audio: b.audio, language: 'ar', task: 'transcribe',
      initial_prompt: b.kind === 'entry' ? 'مصروفات ودخل مخبز حلويات باللهجة السعودية: اشتريت بيكان بمية وخمسين ريال، علب وتغليف، توصيل، إعلان انستقرام، أدوات، اشتراك، تعبئة صواني، طلب خارج الموقع، اليوم، أمس، أول أمس، يوم الخميس، طلب رقم مية وخمسة.' : 'مواد مخزون مخبز حلويات باللهجة السعودية: ' + (names ? names + '، ' : '') + 'بيكان، تمر عجوة، تين مجفف، سمن، سكر، طحين، فستق، جوز، علب، كيلو، غرام، نص كيلو، ربع كيلو، لتر، حبة، كيس، صينية، الكيلو بخمسين ريال، المخزون المليان عشرة كيلو.' });
    text = String((r && r.text) || '').trim();
  } catch (e) { console.log('whisper inv', e && e.message); return { error: e && /limit|quota|429|neuron/i.test(e.message) ? 'ai_limit' : 'ai_failed' }; }
  if (!text) return { error: 'ai_empty' };
  const rules = 'Write numbers as 0-9 (decimals with a dot). نص = 0.5, ربع = 0.25, ثلث = 0.333, كيلو ونص = 1.5. Fill only what was clearly said; leave anything not said empty (null). Never invent a value.';
  // «إضافة مصروف» / «إضافة دخل» by voice (Khalid, 15 Dec 2026)
  const cats = b.kind === 'entry' && b.cats && typeof b.cats === 'object' ? Object.entries(b.cats).slice(0, 12).map(([k, l]) => [String(k).slice(0, 20), String(l).slice(0, 40)]) : [];
  if (b.kind === 'entry') {
    const today = new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
    const pr = `A team member of a Saudi home bakery said out loud one ${b.entry === 'in' ? 'income' : 'expense'} entry (Saudi Arabic). Transcript:\n«${text}»\n\nToday is ${today} (Riyadh).\nTypes (key: label): ${cats.map(([k, l]) => k + ': ' + l).join(' | ')}\n${rules}\nFields: amount = the money in SAR (number); cat = the key of the type that fits best, or null; note = a short description in Arabic of what it was (e.g. مكسرات بيكان), or null; day = the date as YYYY-MM-DD if a day was said (اليوم = today, أمس = yesterday), else null; ref = an order number like V-105 if said, else null.\nAnswer with JSON only: {"amount":…,"cat":…,"note":…,"day":…,"ref":…}`;
    let j = null;
    for (const model of ['@cf/qwen/qwen3.8-27b', '@cf/meta/llama-4-scout-17b-16e-instruct']) {
      try {
        const r = await env.AI.run(model, { messages: [{ role: 'user', content: pr }], max_tokens: 300, temperature: 0.1, ...(/qwen3/.test(model) ? { chat_template_kwargs: { enable_thinking: false } } : {}) });
        const out = r && (r.response !== undefined ? r.response : r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content);
        j = typeof out === 'object' && out ? out : (() => { const t = String(out || ''), a = t.indexOf('{'), z = t.lastIndexOf('}'); try { return a >= 0 && z > a ? JSON.parse(t.slice(a, z + 1)) : null; } catch (e) { return null; } })();
        if (j) break;
      } catch (e) { console.log('ai entry', model, e && e.message); if (/limit|quota|429|neuron/i.test(e && e.message)) return { error: 'ai_limit' }; }
    }
    if (!j) return { text, fill: null };
    const day = /^\d{4}-\d{2}-\d{2}$/.test(String(j.day || '')) && String(j.day) <= today ? String(j.day) : null;
    return { text, fill: { amount: j.amount == null || j.amount === '' ? null : num(j.amount, 1e7), cat: cats.some(([k]) => k === j.cat) ? j.cat : null, note: j.note ? String(j.note).trim().slice(0, 120) : '', day, ref: /^V-?\d{3,6}$/i.test(String(j.ref || '')) ? String(j.ref).toUpperCase().replace(/^V-?/, 'V-') : '' } };
  }
  const prompt = b.kind === 'material'
    ? `A team member of a Saudi home bakery described one stock material out loud (Saudi Arabic). Transcript:\n«${text}»\n\nUnits (use one exactly as written): ${UNITS.join(' | ')}\n${rules}\nFields: name = the material's short name in Arabic (e.g. بيكان, تمر عجوة, علب كرتون); unit = the unit it is counted in; qty = the amount there is now; full = the amount when the stock is full; cost = the price in SAR of ONE unit (if a total price for several units was said, divide it); add = an amount just bought (اشتريت/جبت), only if said.\nAnswer with JSON only:\n{"name":"","unit":"","qty":null,"full":null,"cost":null,"add":null}`
    : `A team member of a Saudi home bakery said out loud the materials used for one unit (${String(b.size || 'one').slice(0, 40)}) of the product «${String(b.item || '').slice(0, 80)}» (Saudi Arabic). Transcript:\n«${text}»\n\nThe stock materials (id: name, unit):\n${mats.map(m => `${m.id}: ${m.name} (${m.unit})`).join('\n')}\n${rules}\nGive each amount in that material's own unit: convert when another unit was said (غرام → كيلو: divide by 1000; كيلو → غرام: multiply by 1000; مل → لتر: divide by 1000). Use only the ids above; skip a material that is not in the list.\nAnswer with JSON only:\n{"lines":[{"m":0,"q":0}],"missing":["names said that are not in the list"]}`;
  let j = null;
  for (const model of ['@cf/qwen/qwen3.8-27b', '@cf/meta/llama-4-scout-17b-16e-instruct']) {
    try {
      const r = await env.AI.run(model, { messages: [{ role: 'user', content: prompt }], max_tokens: 500, temperature: 0.1, ...(/qwen3/.test(model) ? { chat_template_kwargs: { enable_thinking: false } } : {}) });
      const out = r && (r.response !== undefined ? r.response : r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content);
      j = typeof out === 'object' && out ? out : (() => { const t = String(out || ''), a = t.indexOf('{'), z = t.lastIndexOf('}'); try { return a >= 0 && z > a ? JSON.parse(t.slice(a, z + 1)) : null; } catch (e) { return null; } })();
      if (j) break;
    } catch (e) { console.log('ai inv', model, e && e.message); if (/limit|quota|429|neuron/i.test(e && e.message)) return { error: 'ai_limit' }; }
  }
  if (!j) return { text, fill: null };
  if (b.kind === 'entry') {
    const day = /^\d{4}-\d{2}-\d{2}$/.test(j.day || '') && j.day <= ymd(today) && j.day >= '2024-01-01' ? j.day : null;
    const ref = String(j.ref == null ? '' : j.ref).replace(/[٠-٩]/g, d => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[^\d]/g, '').slice(0, 8);
    return { text, fill: { amount: num(j.amount, 1e7) || null, cat: C[j.cat] ? j.cat : '', note: String(j.note || '').trim().slice(0, 120), day, ref: b.type === 'in' && ref ? ref : '' } };
  }
  if (b.kind === 'material') {
    const name = String(j.name || '').trim().slice(0, 60);
    const nn = v => v == null || v === '' ? null : num(v, 1e6); // not said stays empty, not 0
    return { text, fill: { name, unit: UNITS.includes(j.unit) ? j.unit : '', qty: nn(j.qty), full: nn(j.full), cost: nn(j.cost), add: nn(j.add) || null } };
  }
  const ids = new Set(mats.map(m => m.id)), seen = new Set();
  const lines = (Array.isArray(j.lines) ? j.lines : []).map(l => ({ m: Math.round(Number(l && l.m)), q: num(l && l.q, 1e5) }))
    .filter(l => ids.has(l.m) && l.q > 0 && !seen.has(l.m) && seen.add(l.m)).slice(0, 60);
  const missing = (Array.isArray(j.missing) ? j.missing : []).map(x => String(x || '').trim().slice(0, 40)).filter(Boolean).slice(0, 10);
  return { text, fill: { lines, missing } };
}

// «مشاركة الوصفة» in English or French (Khalid, 15 Dec 2026): the material names are typed in Arabic, so the text model
// gives each a name in that language. Nothing is saved; the share sheet shows the text so the team can fix it before sending.
// b: { names: [Arabic names], lang: 'en' | 'fr' }
const LANGS = { en: { name: 'English', eg: 'تمر عجوة = Ajwa dates, بيكان = pecans, سمن = ghee, علب كرتون = cardboard boxes' }, fr: { name: 'French', eg: 'تمر عجوة = dattes Ajwa, بيكان = noix de pécan, سمن = beurre clarifié, علب كرتون = boîtes en carton' } };
export async function aiTr(env, b) {
  const L = b && LANGS[b.lang];
  const names = (b && Array.isArray(b.names) ? b.names : []).map(x => String(x || '').trim().slice(0, 100)).filter(Boolean).slice(0, 80);
  if (!L || !names.length) return { error: 'bad_request' };
  if (!env.AI) return { error: 'ai_failed' };
  const prompt = `Translate these product, ingredient and packaging names from a Saudi home bakery (Arabic) into short, natural ${L.name} names as a baker would write them in a recipe (e.g. ${L.eg}). Keep the same order and give exactly one name for each line.\n${names.map((n, i) => i + ': ' + n).join('\n')}\nAnswer with JSON only: {"t":["..."]}`;
  for (const model of ['@cf/qwen/qwen3.8-27b', '@cf/meta/llama-4-scout-17b-16e-instruct']) {
    try {
      const r = await env.AI.run(model, { messages: [{ role: 'user', content: prompt }], max_tokens: 900, temperature: 0.1, ...(/qwen3/.test(model) ? { chat_template_kwargs: { enable_thinking: false } } : {}) });
      const out = r && (r.response !== undefined ? r.response : r.choices && r.choices[0] && r.choices[0].message && r.choices[0].message.content);
      const j = typeof out === 'object' && out ? out : (() => { const t = String(out || ''), a = t.indexOf('{'), z = t.lastIndexOf('}'); try { return a >= 0 && z > a ? JSON.parse(t.slice(a, z + 1)) : null; } catch (e) { return null; } })();
      if (j && Array.isArray(j.t)) return { map: Object.fromEntries(names.map((n, i) => [n, String(j.t[i] || '').trim().slice(0, 100) || n])) };
    } catch (e) { console.log('ai tr', model, e && e.message); if (/limit|quota|429|neuron/i.test(e && e.message)) return { error: 'ai_limit' }; }
  }
  return { error: 'ai_failed' };
}
