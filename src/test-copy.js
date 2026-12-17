// Test copy only (wrangler.test.jsonc -> https://vofa-test.vofasweets.workers.dev).
// Runs the real site Worker (src/index.js) with this branch's page bundled in;
// photos, fonts and icons are taken from the live site, which has the same files.
// Never used on vofasweets.com.
import site from './index.js';
import page from '../public/index.html';
import leafletJs from '../public/vendor/leaflet/leaflet.js.txt';
import leafletCss from '../public/vendor/leaflet/leaflet.css';
import cardPage from '../public/card.html';
import orderPage from '../public/order.html';

// Files on this branch that the live site doesn't have yet.
const NEW = {
  '/vendor/leaflet/leaflet.js': [leafletJs, 'text/javascript; charset=utf-8'],
  '/vendor/leaflet/leaflet.css': [leafletCss, 'text/css; charset=utf-8'],
  '/card.html': [cardPage, 'text/html; charset=utf-8'],
  '/order.html': [orderPage, 'text/html; charset=utf-8']
};

const LIVE = 'https://vofasweets.com';

const ASSETS = {
  async fetch(req) {
    const url = new URL(req.url);
    if (!/\.[a-z0-9]+$/i.test(url.pathname) || url.pathname === '/index.html')
      return new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    if (NEW[url.pathname]) return new Response(NEW[url.pathname][0], { headers: { 'Content-Type': NEW[url.pathname][1] } });
    const r = await fetch(LIVE + url.pathname + url.search, { method: req.method === 'HEAD' ? 'HEAD' : 'GET' });
    return new Response(r.body, r);
  }
};

export default {
  fetch: (req, env, ctx) => site.fetch(req, { ...env, ASSETS }, ctx)
};
