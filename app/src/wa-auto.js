// A19 (17 Dec 2026): automatic customer messages, PREPARED AND OFF.
// Vofa has no WhatsApp Business API yet. Until it does, the team sends every customer message by hand from the order page.
// Nothing imports this file's send path yet. Before it can send anything, ALL of these must be true:
//   1. the Cloudflare secrets WA_TOKEN (a Meta System User token) and WA_PHONE_ID (Vofa's number id in the Cloud API) are set;
//   2. settings 'wa_auto' = '1' (a switch to add in «الإعدادات» once Khalid approves);
//   3. settings 'wa_meta:<key>' names a Meta-approved template for that message, whose wording Khalid approved (CLAUDE.md §15).
// A message the customer starts (within 24 h) could go as plain text; outside that window Meta allows templates only,
// so this module only ever sends templates.

import { loadTemplates } from './templates.js';

// which message goes with which status (same map as the order page: new and «قيد التحضير» share the «received» message)
export const MSG_FOR = {
  pickup: { new: 'pickup_new', preparing: 'pickup_new', ready: 'pickup_ready', picked_up: 'pickup_picked' },
  delivery: { new: 'delivery_new', preparing: 'delivery_new', picked_up: 'delivery_picked', delivered: 'delivery_done' }
};

const PICKUP_MAP = 'https://www.google.com/maps?q=24.8096608,46.6127744';
const riyadhSlot = (o, lang) => {
  if (!o.day) return '';
  const d = new Date(o.day + 'T12:00:00+03:00');
  const day = d.toLocaleDateString(lang === 'en' ? 'en-GB' : 'ar-SA-u-nu-latn-ca-gregory', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Riyadh' });
  return o.time ? `${day}، ${o.time}` : day;
};

// the same filling rules as the app's fillTpl: a line whose [word] has no value is left out
export function fillText(text, o, lang) {
  const V = { 'الاسم': o.name, name: o.name, 'رقم الطلب': o.ref, order: o.ref, 'الموعد': riyadhSlot(o, lang), time: riyadhSlot(o, lang),
    'موقع الاستلام': PICKUP_MAP, 'pickup location': PICKUP_MAP };
  return String(text || '').split('\n').map(line => {
    let gone = false;
    const out = line.replace(/\[([^\]]+)\]/g, (m, k) => { if (!(k in V)) return m; if (!V[k]) gone = true; return V[k] || ''; });
    return gone ? null : out;
  }).filter(l => l != null).join('\n');
}

// what would be sent for this order now (used for a preview; sends nothing)
export async function previewAuto(env, o) {
  const key = (MSG_FOR[o.method] || {})[o.status];
  if (!key) return null;
  const t = (await loadTemplates(env.DB)).find(x => x.key === key);
  if (!t) return null;
  const lang = o.lang === 'en' && t.en ? 'en' : 'ar';
  return { key, lang, text: fillText(lang === 'en' ? t.en : t.ar, o, lang) };
}

// Sends the status message through the WhatsApp Cloud API, only when every condition above holds; otherwise does nothing.
export async function sendAuto(env, o) {
  if (!env.WA_TOKEN || !env.WA_PHONE_ID) return { sent: false, reason: 'no_api' };
  const on = await env.DB.prepare("SELECT value FROM settings WHERE key = 'wa_auto'").first();
  if (!on || on.value !== '1') return { sent: false, reason: 'off' };
  const key = (MSG_FOR[o.method] || {})[o.status];
  if (!key || !o.phone) return { sent: false, reason: 'no_message' };
  const meta = await env.DB.prepare('SELECT value FROM settings WHERE key = ?').bind('wa_meta:' + key).first();
  if (!meta || !meta.value) return { sent: false, reason: 'no_meta_template' };
  const lang = o.lang === 'en' ? 'en' : 'ar';
  const to = '966' + String(o.phone).replace(/\D/g, '').replace(/^0/, '');
  const params = [o.name, String(o.ref || ''), riyadhSlot(o, lang)].filter(Boolean).map(text => ({ type: 'text', text }));
  const r = await fetch(`https://graph.facebook.com/v21.0/${env.WA_PHONE_ID}/messages`, {
    method: 'POST',
    headers: { authorization: 'Bearer ' + env.WA_TOKEN, 'content-type': 'application/json' },
    body: JSON.stringify({ messaging_product: 'whatsapp', to, type: 'template',
      template: { name: meta.value, language: { code: lang }, components: [{ type: 'body', parameters: params }] } })
  });
  return { sent: r.ok, reason: r.ok ? 'ok' : 'api_' + r.status };
}
