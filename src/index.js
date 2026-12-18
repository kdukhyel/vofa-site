// Vofa site worker: serves the static site from ./public and sends every
// other address (vofa.vofasweets.workers.dev, www.vofasweets.com) to the main
// domain. Images under /ig/ are never redirected: scheduled Instagram posts
// fetch them from the old address.
//
// Team app link (env.APP, a service binding to the "vofa-app" Worker's Site entrypoint):
// - the menu is read from the app's database and put into the page (#menu-data);
//   if that fails or is slow, the page keeps its built-in menu
// - POST /api/order keeps a copy of each order for the team app
// - /m/... serves photos uploaded in the team app
// CANON is set in wrangler.jsonc; the test copy has none, so it never redirects.

import BUILD from './build.js'; // written by scripts/build-info.mjs on every build; the team app watches it (publishing alerts)

const MENU_WAIT = 1500; // ms; after this the page is sent with its built-in menu
let menuCache = null, menuAt = 0;

// S8 (17 Dec 2026): the last menu the app gave is kept in Cloudflare's cache at this location (30 days), so a slow or
// broken link to the app shows yesterday's menu (with the figs and today's prices) instead of the old built-in list.
const LAST_MENU = 'https://vofa-menu.internal/last-good-menu';
let lastPut = 0; // the saved copy is renewed at most once a minute per copy of the worker
async function lastGood() {
  try { const r = await caches.default.match(LAST_MENU); return r ? await r.text() : null; } catch (e) { return null; }
}
async function menuJson(env, ctx) {
  if (!env.APP) return null;
  if (menuCache && Date.now() - menuAt < 3000) return menuCache;
  try {
    const m = await Promise.race([env.APP.menu(env.VER ? { v: env.VER.id, ...BUILD } : undefined), new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), MENU_WAIT))]);
    if (!m || !Array.isArray(m.items) || !m.items.length) throw new Error('empty menu');
    menuCache = JSON.stringify(m).replace(/</g, '\\u003c'); menuAt = Date.now();
    const keep = new Response(menuCache, { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'public, max-age=2592000' } });
    if (Date.now() - lastPut > 6e4) try { lastPut = Date.now(); const p = caches.default.put(LAST_MENU, keep); if (ctx) ctx.waitUntil(p); else await p; } catch (e) {}
    return menuCache;
  } catch (e) {
    if (menuCache) return menuCache; // this copy's own last menu, even if older than 3 s
    return await lastGood();
  }
}

// S20 (17 Dec 2026): each product as schema.org Product + Offer, so search results can show the name, photo and price.
function productLd(data, base, en) {
  try {
    const items = (JSON.parse(data).items || []).filter(it => it && it.id && Array.isArray(it.sizes));
    const list = items.map(it => {
      const prices = it.sizes.map(z => z.kg ? (Array.isArray(it.tiers) && it.tiers.length ? z.kg * it.tiers[0][1] : null) : z.p).filter(p => typeof p === 'number' && p > 0);
      if (!prices.length) return null;
      const lo = Math.min(...prices), hi = Math.max(...prices);
      return {
        '@type': 'Product', name: en ? it.ne : it.ar, description: en ? it.de : it.d,
        image: typeof it.img === 'string' && /^(img|m)\//.test(it.img) ? base + it.img : undefined,
        url: base + '?p=' + encodeURIComponent(it.id) + (en ? '&lang=en' : ''),
        brand: { '@type': 'Brand', name: 'Vofa Sweets' },
        offers: lo === hi
          ? { '@type': 'Offer', price: String(lo), priceCurrency: 'SAR', availability: it.out ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock' }
          : { '@type': 'AggregateOffer', lowPrice: String(lo), highPrice: String(hi), offerCount: String(prices.length), priceCurrency: 'SAR', availability: it.out ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock' }
      };
    }).filter(Boolean);
    if (!list.length) return '';
    return JSON.stringify({ '@context': 'https://schema.org', '@graph': list }).replace(/</g, '\\u003c');
  } catch (e) { return ''; }
}

function productOf(data, id) {
  if (!data || !id || !/^[a-z0-9_-]{1,40}$/.test(id)) return null;
  try { const it = (JSON.parse(data).items || []).find(x => x.id === id); return it && typeof it.img === 'string' && /^(img|m)\/[\w./-]+\.(jpg|jpeg|png|webp)$/.test(it.img) ? it : null; } catch (e) { return null; }
}

// S21 (17 Dec 2026): Content Security Policy for the pages. The pages' own scripts and styles are inline, so those stay
// allowed; everything else is limited to this site, the two maps (Google Maps when its key is set, else OpenStreetMap
// tiles) and nothing more. Links out (WhatsApp, Instagram, Google Maps) are plain links and aren't affected.
const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://maps.googleapis.com https://maps.gstatic.com blob:",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "img-src 'self' data: blob: https://tile.openstreetmap.org https://*.tile.openstreetmap.org https://*.googleapis.com https://*.gstatic.com https://*.google.com https://*.googleusercontent.com",
  "font-src 'self' https://fonts.gstatic.com",
  "connect-src 'self' https://*.googleapis.com https://*.google.com https://*.gstatic.com data: blob:",
  "frame-src https://*.google.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://wa.me https://api.whatsapp.com",
  "frame-ancestors 'self'"
  // no upgrade-insecure-requests: HSTS already keeps visitors on https, and it broke every request on a local http test copy
].join('; ');

function secure(res, path) {
  const h = new Headers(res.headers);
  h.set('Strict-Transport-Security', 'max-age=31536000');
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)'); // the order form's «موقعي الحالي» button
  h.set('X-Frame-Options', 'SAMEORIGIN');
  if ((h.get('Content-Type') || '').includes('text/html')) h.set('Content-Security-Policy', CSP);
  if (/\.(woff2|otf|ttf|jpg|jpeg|webp|png|svg)$/i.test(path)) h.set('Cache-Control', 'public, max-age=2592000');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
}

const AR_LEFT = ['', 'باقي طلب واحد وتوصلك هديتك', 'باقي طلبين وتوصلك هديتك', 'باقي 3 طلبات وتوصلك هديتك', 'باقي 4 طلبات وتوصلك هديتك'];
const esc = v => String(v).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
async function cardPage(env, url, c) {
  const en = url.searchParams.get('lang') === 'en';
  const every = c.every || 5, k = c.n > 0 && c.n % every === 0 ? every : c.n % every, gift = c.avail > 0;
  const base = (env.CANON ? 'https://' + env.CANON : url.origin) + '/';
  const N = v => `<span class="num">${v}</span>`;
  const fan = on => `<svg viewBox="0 0 182.26 204.89"${on ? ' class="on"' : ''}><use href="#m"/></svg>`;
  const title = gift && k === every ? (en ? 'Your Vofa card is complete' : 'اكتملت بطاقتك') : (en ? 'Vofa card' : 'بطاقة ڤوفا');
  const left = every - k, leftTxt = en ? (left === 1 ? 'One more order and your gift is yours' : `${left} more orders and your gift is yours`) : AR_LEFT[left];
  const body = `<div class="card"><svg class="logo" viewBox="0 0 271.12 259.14" role="img" aria-label="${en ? 'Vofa Sweets' : 'حلويات ڤوفا'}"><use href="#vlogo"/></svg>
    <h1>${title}</h1>${c.name ? `<div class="nm">${esc(c.name)}</div>` : '<div class="nm"></div>'}
    <div class="fans" role="img" aria-label="${en ? `${k} of ${every}` : `${k} من ${every}`}">${Array.from({ length: every }, (_, i) => fan(i < k)).join('')}</div>
    ${k < every ? `<div class="cnt">${en ? `${N(k)} of ${N(every)} orders` : `${N(k)} من ${N(every)} طلبات`}</div><div class="left">${leftTxt}</div>` : ''}
    ${gift ? `<div class="gift">${en ? `Your gift: ${N(c.pct + '%')} off` : `هديتك: خصم <span class="num" dir="ltr">${c.pct}%</span>`}</div>` : ''}</div>
    <p class="rule">${en ? `Every ${N(every)} orders, you get ${N(c.pct + '%')} off the next one, up to ${N(c.cap)} SAR.` : `كل ${N(every)} طلبات، يجيك خصم <span class="num" dir="ltr">${c.pct}%</span> على طلبك اللي بعدها، حتى ${N(c.cap)} ر.س.`}</p>
    <p class="hint">${en ? 'The discount applies by itself when you order on the site with your mobile number.' : 'الخصم ينطبق تلقائي لما تطلب من الموقع برقم جوالك.'}</p>
    <a class="btn" href="/${en ? '?lang=en' : ''}#menu">${en ? 'Browse the menu' : 'تصفّح القائمة'}</a>`;
  const img = base + 'img/card/' + (en ? 'en' : 'ar') + '-' + (gift ? 'gift' : k) + '.jpg';
  const ogTitle = (gift ? (en ? 'Your Vofa card is complete' : 'اكتملت بطاقة ڤوفا') : (en ? `Vofa card · ${k} of ${every}` : `بطاقة ڤوفا · ${k} من ${every}`)) + (c.name ? ' · ' + c.name : '');
  const m = { 'og:title': ogTitle, 'og:image': img, 'og:url': base + url.pathname.slice(1) + (en ? '?lang=en' : ''), 'og:description': en ? 'Vofa Sweets · حلويات ڤوفا' : 'حلويات ڤوفا · Vofa Sweets' };
  const res = await env.ASSETS.fetch(new Request(url.origin + '/card.html'));
  const out = new HTMLRewriter()
    .on('main#card', { element(el) { el.setInnerContent(body, { html: true }); } })
    .on('meta[property]', { element(el) { const kk = el.getAttribute('property'); if (m[kk] !== undefined) el.setAttribute('content', m[kk]); } })
    .on('title', { element(el) { el.setInnerContent(ogTitle); } })
    .on('html', { element(el) { if (en) { el.setAttribute('lang', 'en'); el.setAttribute('dir', 'ltr'); } } })
    .transform(res);
  const r = new Response(out.body, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } });
  return r;
}

// S5 (17 Dec 2026): the customer's own order page, vofasweets.com/o/<code>. Wording is a placeholder until Khalid approves it.
const STEPS = {
  pickup: [['sent', 'وصلنا طلبك', 'We have your order'], ['confirmed', 'تأكد الطلب', 'Order confirmed'], ['preparing', 'قيد التحضير', 'Being prepared'], ['ready', 'جاهز للاستلام', 'Ready for pickup'], ['picked_up', 'تم الاستلام', 'Picked up']],
  delivery: [['sent', 'وصلنا طلبك', 'We have your order'], ['confirmed', 'تأكد الطلب', 'Order confirmed'], ['preparing', 'قيد التحضير', 'Being prepared'], ['ready', 'جاهز', 'Ready'], ['picked_up', 'مع المندوب في الطريق', 'On the way with our driver'], ['delivered', 'تم التوصيل', 'Delivered']]
};
const DAYS_AR = ['الأحد', 'الاثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'], DAYS_EN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const MONTHS_AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'], MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const N = v => `<span class="n">${esc(v)}</span>`;
function dayText(v, en) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v || '')) return '';
  const [y, m, d] = v.split('-').map(Number), w = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  return en ? `${DAYS_EN[w]} ${N(d)} ${MONTHS_EN[m - 1]}` : `${DAYS_AR[w]} ${N(d)} ${MONTHS_AR[m - 1]}`;
}
function orderBody(o, url) {
  const en = url.searchParams.get('lang') ? url.searchParams.get('lang') === 'en' : o.lang === 'en', T = (a, b) => en ? b : a;
  const steps = STEPS[o.method === 'delivery' ? 'delivery' : 'pickup'];
  const last = steps[steps.length - 1][0];
  const at = o.status === last ? steps.length : o.status === 'new' ? (o.confirmed ? 1 : 0) : Math.max(1, steps.findIndex(s => s[0] === o.status));
  const cur = T(' ر.س', ' SAR'), money = v => `${N(v)}${cur}`;
  const when = [dayText(o.day, en), o.time ? N(o.time) : ''].filter(Boolean).join(T('، ', ', '));
  let h = `<div class="card"><svg class="logo" viewBox="0 0 271.12 259.14" role="img" aria-label="${T('حلويات ڤوفا', 'Vofa Sweets')}"><use href="#vlogo"/></svg>
    <h1>${o.first ? T('أهلاً ', 'Hello ') + esc(o.first) : T('طلبك', 'Your order')}</h1>
    <p class="ref">${T('طلب رقم ', 'Order ')}${N(o.ref)}</p>${when ? `<p class="when">${T(o.method === 'delivery' ? 'موعد التوصيل: ' : 'موعد الاستلام: ', o.method === 'delivery' ? 'Delivery: ' : 'Pickup: ')}${when}</p>` : ''}`;
  if (o.status === 'cancelled') h += `</div><div class="cancel">${T('هذا الطلب ملغي. لأي سؤال راسلنا على واتساب.', 'This order was cancelled. Message us on WhatsApp with any question.')}</div>`;
  else h += `<ol class="steps">${steps.map((s, i) => `<li class="${i < at ? 'done' : i === at ? 'now' : ''}"><span class="dot">${i < at ? '&#10003;' : i + 1}</span><span class="lbl">${T(s[1], s[2])}${i === 0 && at === 0 ? `<small>${T('نراجع طلبك ونرد عليك على واتساب لتأكيده.', 'We are checking your order and will confirm it on WhatsApp.')}</small>` : ''}</span></li>`).join('')}</ol></div>`;
  h += `<section class="box"><h2>${T('الطلب', 'Your order')}</h2>${o.lines.map(l => `<div class="row"><span>${esc(l.name)} &times; ${N(l.qty)}</span><span>${money(l.sum)}</span></div>`).join('')}`
    + (o.gift ? `<div class="row"><span>${T('تغليف هدية مع بطاقة', 'Gift wrap with card')}</span><span>${money(15)}</span></div>` : '')
    + (o.method === 'delivery' ? `<div class="row"><span>${T('التوصيل داخل الرياض', 'Delivery within Riyadh')}</span><span>${money(40)}</span></div>` : '')
    + (o.disc ? `<div class="row"><span>${T('خصم بطاقة ڤوفا', 'Vofa card discount')}</span><span>&minus;${money(o.disc)}</span></div>` : '')
    + `<div class="row tot"><span>${T('المجموع', 'Total')}</span><span>${o.trayOpen ? T('نتفق على سعر الصواني في واتساب', 'Tray price agreed on WhatsApp') : money(o.total)}</span></div>`
    + `<p class="note">${o.paid ? T('تم الدفع، شكراً لك.', 'Paid, thank you.') : ''}</p></section>`;
  if (o.bank && o.bank.length) h += `<section class="box bank"><h2>${T('معلومات التحويل', 'Transfer details')}</h2>${o.bank.map(([k, v]) => `<div class="row"><span>${esc(k)}</span><span>${/^[A-Z]{2}\d/.test(v) ? N(v) : esc(v)}</span></div>`).join('')}<p class="note">${T('بعد التحويل، أرسل صورة الإيصال في محادثتنا على واتساب.', 'After the transfer, send a photo of the receipt in our WhatsApp chat.')}</p></section>`;
  if (o.map) h += `<a class="btn" href="${esc(o.map)}" rel="noopener">${T('موقع الاستلام على الخريطة', 'Pickup location on the map')}</a>`;
  h += `<a class="btn btn-line" href="https://wa.me/966535724622" rel="noopener">${T('راسلنا على واتساب', 'Message us on WhatsApp')}</a>`;
  h += `<p class="note">${T('تتحدّث هذه الصفحة كل ما تغيّرت حالة طلبك.', 'This page updates whenever your order moves on.')}</p>`;
  return { html: h, en };
}
async function orderPage(env, url, o) {
  const { html, en } = orderBody(o, url);
  const res = await env.ASSETS.fetch(new Request(url.origin + '/order.html'));
  const out = new HTMLRewriter()
    .on('main#order', { element(el) { el.setInnerContent(html, { html: true }); } })
    .on('title', { element(el) { el.setInnerContent((en ? 'Order ' : 'طلب ') + o.ref + (en ? ' · Vofa Sweets' : ' · حلويات ڤوفا')); } })
    .on('html', { element(el) { if (en) { el.setAttribute('lang', 'en'); el.setAttribute('dir', 'ltr'); } } })
    .transform(res);
  return new Response(out.body, { status: 200, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex', 'Referrer-Policy': 'no-referrer' } });
}

export default {
  async fetch(req, env, ctx) {
    const url = new URL(req.url);
    const CANON = env.CANON;
    if (CANON && url.hostname !== CANON && !url.pathname.startsWith('/ig/')) {
      url.hostname = CANON; url.protocol = 'https:'; url.port = '';
      return Response.redirect(url.toString(), 301);
    }

    // a new order number for the order form (101, 102 …), handed out by the team app
    if (url.pathname === '/api/ref') {
      if (req.method !== 'POST') return new Response(null, { status: 405 });
      const origin = req.headers.get('Origin');
      if (origin && origin !== url.origin) return new Response(null, { status: 403 });
      if (!env.APP) return new Response(null, { status: 503 });
      try { return new Response(JSON.stringify({ ref: await env.APP.newRef() }), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }); }
      catch (e) { return new Response(null, { status: 502 }); }
    }

    if (url.pathname === '/api/order') {
      if (req.method !== 'POST') return new Response(null, { status: 405 });
      const origin = req.headers.get('Origin');
      if (origin && origin !== url.origin) return new Response(null, { status: 403 });
      if (!env.APP) return new Response(null, { status: 503 });
      const text = await req.text();
      if (text.length > 20000) return new Response(null, { status: 413 });
      let body; try { body = JSON.parse(text); } catch (e) { return new Response(null, { status: 400 }); }
      try { const r = await env.APP.order(body, req.headers.get('CF-Connecting-IP') || ''); return new Response(null, { status: r && r.ok ? 204 : 400 }); }
      catch (e) { return new Response(null, { status: 502 }); }
    }

    // the Vofa card (Khalid, 15 Dec 2026): does this mobile have a gift? (yes or no and the terms; nothing else)
    if (url.pathname === '/api/loyal') {
      const origin = req.headers.get('Origin');
      if (origin && origin !== url.origin) return new Response(null, { status: 403 });
      if (!env.APP) return new Response(null, { status: 503 });
      try { return new Response(JSON.stringify(await env.APP.loyal(url.searchParams.get('phone') || '', req.headers.get('CF-Connecting-IP') || '')), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }); }
      catch (e) { return new Response(null, { status: 502 }); }
    }

    // S5: the customer's own order page, opened from the link on the order form's last screen
    const om = url.pathname.match(/^\/o\/([A-Za-z0-9_-]{22,40})\/?$/);
    if (om) {
      let o = null;
      try { o = env.APP ? await env.APP.track(om[1], url.searchParams.get('lang') === 'en' ? 'en' : url.searchParams.get('lang') === 'ar' ? 'ar' : '') : null; } catch (e) { o = null; }
      if (!o) return Response.redirect(url.origin + '/', 302);
      const r = secure(await orderPage(env, url, o), '/o');
      r.headers.set('Referrer-Policy', 'no-referrer');
      return r;
    }

    // S24 (17 Dec 2026): which copy of the site this is, from the build itself (never out of date)
    if (url.pathname === '/version.txt') {
      const t = [BUILD.commit || 'unknown', BUILD.branch || '', BUILD.ci ? 'cloudflare-build' : 'manual', env.VER && env.VER.timestamp ? env.VER.timestamp : ''].filter(Boolean).join(' ');
      return secure(new Response(t + '\n', { headers: { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store' } }), '/version.txt');
    }

    // a customer's card page, opened from the order-confirmation message: vofasweets.com/c/<card>-<count>
    const cm = url.pathname.match(/^\/c\/([a-z0-9]{6,12})(?:-\d{1,4})?\/?$/);
    if (cm) {
      let c = null;
      try { c = env.APP ? await env.APP.card(cm[1]) : null; } catch (e) { c = null; }
      if (!c) return Response.redirect(url.origin + '/', 302);
      return secure(await cardPage(env, url, c), '/c');
    }

    if (url.pathname.startsWith('/m/')) {
      if (!env.APP) return new Response('Not found', { status: 404 });
      try { return secure(await env.APP.media(url.pathname.slice(3)), url.pathname); } catch (e) { return new Response('Not found', { status: 404 }); }
    }

    // pages: always fresh, so menu changes show at once
    const page = !/\.[a-z0-9]+$/i.test(url.pathname) || /\.html$/i.test(url.pathname);
    let areq = req;
    if (page) { const h = new Headers(req.headers); h.delete('If-None-Match'); h.delete('If-Modified-Since'); areq = new Request(req, { headers: h }); }
    let res = await env.ASSETS.fetch(areq);
    if (page && (res.headers.get('Content-Type') || '').includes('text/html')) {
      let data = null;
      try { data = await menuJson(env, ctx); } catch (e) { data = null; }
      const rw = new HTMLRewriter();
      if (data) rw.on('script#menu-data', { element(el) { el.setInnerContent(data, { html: true }); } });
      // Google Maps browser key (Cloudflare secret; restricted to this site in Google Cloud). Without it the map is OpenStreetMap.
      if (env.GOOGLE_MAPS_KEY) rw.on('meta[name="gmaps-key"]', { element(el) { el.setAttribute('content', env.GOOGLE_MAPS_KEY); } });
      // a shared product link (?p=<item id>): the link preview shows that product's name, description and photo
      const it = productOf(data, url.searchParams.get('p'));
      if (it) {
        const en = url.searchParams.get('lang') === 'en', base = (CANON ? 'https://' + CANON : url.origin) + '/';
        const m = { 'og:title': (en ? it.ne : it.ar) + (en ? ' · Vofa Sweets' : ' · حلويات ڤوفا'), 'og:description': en ? it.de : it.d,
          'og:image': base + it.img, 'og:url': base + '?p=' + encodeURIComponent(it.id) + (en ? '&lang=en' : '') };
        rw.on('meta[property]', { element(el) { const k = el.getAttribute('property'); if (m[k] !== undefined) el.setAttribute('content', m[k]); else if (k === 'og:image:width' || k === 'og:image:height') el.remove(); } });
        rw.on('meta[name="description"]', { element(el) { if (m['og:description']) el.setAttribute('content', m['og:description']); } });
      }
      // S20: products for search results (on the main page only)
      const ld = data && (url.pathname === '/' || url.pathname === '/index.html') ? productLd(data, (CANON ? 'https://' + CANON : url.origin) + '/', url.searchParams.get('lang') === 'en') : '';
      if (ld) rw.on('head', { element(el) { el.append(`<script type="application/ld+json" id="ld-products">${ld}</script>`, { html: true }); } });
      if (data || env.GOOGLE_MAPS_KEY) res = rw.transform(res);
      res = new Response(res.body, res);
      res.headers.delete('ETag'); res.headers.delete('Last-Modified');
      res.headers.set('Cache-Control', 'no-cache');
    }
    return secure(res, url.pathname);
  }
};
