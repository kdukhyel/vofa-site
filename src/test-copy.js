// Test copy only (wrangler.test.jsonc -> https://vofa-test.vofasweets.workers.dev).
// Runs the real site Worker (src/index.js) with this branch's page bundled in;
// photos, fonts and icons are taken from the live site, which has the same files.
// Never used on vofasweets.com.
import site from './index.js';
import page from '../public/index.html';

const LIVE = 'https://vofasweets.com';

const ASSETS = {
  async fetch(req) {
    const url = new URL(req.url);
    if (!/\.[a-z0-9]+$/i.test(url.pathname) || url.pathname === '/index.html')
      return new Response(page, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
    const r = await fetch(LIVE + url.pathname + url.search, { method: req.method === 'HEAD' ? 'HEAD' : 'GET' });
    return new Response(r.body, r);
  }
};

export default {
  fetch: (req, env, ctx) => site.fetch(req, { ...env, ASSETS }, ctx)
};
