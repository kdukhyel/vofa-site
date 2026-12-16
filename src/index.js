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

async function menuJson(env) {
  if (!env.APP) return null;
  if (menuCache && Date.now() - menuAt < 3000) return menuCache;
  const m = await Promise.race([env.APP.menu(env.VER ? { v: env.VER.id, ...BUILD } : undefined), new Promise((_, rej) => setTimeout(() => rej(new Error('slow')), MENU_WAIT))]);
  menuCache = JSON.stringify(m).replace(/</g, '\\u003c'); menuAt = Date.now();
  return menuCache;
}

function productOf(data, id) {
  if (!data || !id || !/^[a-z0-9_-]{1,40}$/.test(id)) return null;
  try { const it = (JSON.parse(data).items || []).find(x => x.id === id); return it && typeof it.img === 'string' && /^(img|m)\/[\w./-]+\.(jpg|jpeg|png|webp)$/.test(it.img) ? it : null; } catch (e) { return null; }
}

function secure(res, path) {
  const h = new Headers(res.headers);
  h.set('Strict-Transport-Security', 'max-age=31536000');
  h.set('X-Content-Type-Options', 'nosniff');
  h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=(self)'); // the order form's «موقعي الحالي» button
  h.set('X-Frame-Options', 'SAMEORIGIN');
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
      try { return new Response(JSON.stringify(await env.APP.loyal(url.searchParams.get('phone') || '')), { headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } }); }
      catch (e) { return new Response(null, { status: 502 }); }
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
      try { data = await menuJson(env); } catch (e) { data = null; }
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
      if (data || env.GOOGLE_MAPS_KEY) res = rw.transform(res);
      res = new Response(res.body, res);
      res.headers.delete('ETag'); res.headers.delete('Last-Modified');
      res.headers.set('Cache-Control', 'no-cache');
    }
    return secure(res, url.pathname);
  }
};
