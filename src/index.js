// Vofa site worker: serves the static site from ./public and sends every
// other address (vofa.vofasweets.workers.dev, www.vofasweets.com) to the main
// domain. Images under /ig/ are never redirected: scheduled Instagram posts
// fetch them from the old address.
const CANON = 'vofasweets.com';
const REDIRECT = false; // paused 5 Dec 2026: some networks can't find vofasweets.com yet (new domain); turn back on when it opens everywhere

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (REDIRECT && url.hostname !== CANON && !url.pathname.startsWith('/ig/')) {
      url.hostname = CANON; url.protocol = 'https:'; url.port = '';
      return Response.redirect(url.toString(), 301);
    }
    const res = await env.ASSETS.fetch(req);
    const h = new Headers(res.headers);
    h.set('Strict-Transport-Security', 'max-age=31536000');
    h.set('X-Content-Type-Options', 'nosniff');
    h.set('Referrer-Policy', 'strict-origin-when-cross-origin');
    h.set('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    h.set('X-Frame-Options', 'SAMEORIGIN');
    if (/\.(woff2|otf|ttf|jpg|jpeg|webp|png|svg)$/i.test(url.pathname)) h.set('Cache-Control', 'public, max-age=2592000');
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  }
};
