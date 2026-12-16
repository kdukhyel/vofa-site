// The app's own files, bundled into the Worker (no separate asset upload needed).
import html from '../public/index.html';
import sw from '../public/sw.js.txt';
import postJs from '../public/post.js.txt';
import muxer from '../public/vendor/mp4-muxer.js.txt';
import manifest from '../public/manifest.webmanifest';
import arsenicaSub from '../public/fonts/Arsenica-sub.woff2';
import arsenicaTtf from '../public/fonts/Arsenica-Demibold.ttf';
import reginaWoff from '../public/fonts/Regina.woff2';
import reginaOtf from '../public/fonts/Regina.otf';
import icon64 from '../public/icon-64.png';
import icon192 from '../public/icon-192.png';
import icon512 from '../public/icon-512.png';
import touch from '../public/apple-touch-icon.png';
import tplB from '../public/tpl-post-b.png';
import tplC from '../public/tpl-post-c.png';
import tplRB from '../public/tpl-reel-b.png';
import tplRC from '../public/tpl-reel-c.png';

const FILES = {
  '/sw.js': [sw, 'text/javascript; charset=utf-8', 'no-cache'],
  '/post.js': [postJs, 'text/javascript; charset=utf-8', 'no-cache'],
  '/vendor/mp4-muxer.js': [muxer, 'text/javascript; charset=utf-8', 'public, max-age=2592000'],
  '/manifest.webmanifest': [manifest, 'application/manifest+json', 'no-cache'],
  '/fonts/Arsenica-sub.woff2': [arsenicaSub, 'font/woff2'],
  '/fonts/Arsenica-Demibold.ttf': [arsenicaTtf, 'font/ttf'],
  '/fonts/Regina.woff2': [reginaWoff, 'font/woff2'],
  '/fonts/Regina.otf': [reginaOtf, 'font/otf'],
  '/icon-64.png': [icon64, 'image/png'],
  '/icon-192.png': [icon192, 'image/png'],
  '/icon-512.png': [icon512, 'image/png'],
  '/apple-touch-icon.png': [touch, 'image/png'],
  '/tpl-post-b.png': [tplB, 'image/png'],
  '/tpl-post-c.png': [tplC, 'image/png'],
  '/tpl-reel-b.png': [tplRB, 'image/png'],
  '/tpl-reel-c.png': [tplRC, 'image/png']
};

export function serveStatic(req) {
  if (req.method !== 'GET' && req.method !== 'HEAD') return new Response('Method not allowed', { status: 405 });
  const f = FILES[new URL(req.url).pathname];
  // Every other path is the app page itself (single-page app).
  const [body, type, cache] = f || [html, 'text/html; charset=utf-8', 'no-cache'];
  return new Response(req.method === 'HEAD' ? null : body, { headers: { 'Content-Type': type, 'Cache-Control': cache || 'public, max-age=2592000' } });
}
