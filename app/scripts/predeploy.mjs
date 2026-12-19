// Runs before every deploy of the team app: `npm run deploy` (live) or `npm run deploy:test`. Never deploy with a bare `wrangler deploy`.
// Written 16 Dec 2026 after fixes kept coming undone. It stops the three mistakes that caused it:
//  1. deploying from a copy that lacks work already live (another chat deployed from another branch, and this deploy would wipe it);
//  2. style rules lost by accident (an edit deleted a whole block of CSS: the order chips, cards and tags);
//  3. one class name used by both the main page and the posting page (the posting page's .seg turned the store bar into a tall strip,
//     and the store bar's .seg painted a cream pill over the video trim bar).
// Each deploy records its commit (`--message "commit <sha>"`), so the next deploy knows exactly what is live.
import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const sh = (c, o = {}) => execSync(c, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...o }).trim();
const env = process.argv.includes('--env') ? process.argv[process.argv.indexOf('--env') + 1] : '';
const stop = msg => { console.error('\n✘ Deploy stopped: ' + msg + '\n'); process.exit(1); };
const root = sh('git rev-parse --show-toplevel');
const FILES = ['app/public/index.html', 'app/public/post.js.txt'];
// Cloudflare's build (Workers Builds) checks out only the newest commit; check 1 needs the history to find the live commit.
try { if (sh('git rev-parse --is-shallow-repository', { cwd: root }) === 'true') sh('git fetch -q --unshallow origin', { cwd: root }); } catch (e) { console.warn('! Could not fetch the full history: ' + String(e.message).split('\n')[0]); }

// 0. only committed work is deployed, so the live app always matches a commit
if (sh('git status --porcelain -- app', { cwd: root })) stop('app/ has uncommitted changes. Commit them first, so the live app matches a commit.');
const head = sh('git rev-parse HEAD', { cwd: root });

// 1. what is live now, and does this copy contain it?
let live = null;
try {
  const deps = JSON.parse(sh(`npx wrangler deployments list --json${env ? ' --env ' + env : ''}`));
  const vid = deps[deps.length - 1].versions[0].version_id;
  const ver = JSON.parse(sh(`npx wrangler versions view ${vid} --json${env ? ' --env ' + env : ''}`));
  const m = /commit ([0-9a-f]{7,40})/.exec((ver.annotations || {})['workers/message'] || '');
  live = m ? m[1] : null;
} catch (e) { stop('could not read what is live (' + String(e.message).split('\n')[0] + ').'); }
if (live) {
  try { sh(`git cat-file -e ${live}^{commit}`, { cwd: root }); } catch (e) { try { sh('git fetch -q origin', { cwd: root }); } catch (er) {} }
  try { sh(`git cat-file -e ${live}^{commit}`, { cwd: root }); } catch (e) { stop(`the live app came from commit ${live}, which this copy does not have. Fetch it and merge it first.`); }
  try { sh(`git merge-base --is-ancestor ${live} HEAD`, { cwd: root }); }
  catch (e) {
    let where = ''; try { where = sh(`git branch -a --contains ${live}`, { cwd: root }).replace(/\s+/g, ' '); } catch (er) {}
    stop(`the live app has work this copy does not have (commit ${live}${where ? ', on: ' + where : ''}). Merge it first; deploying now would undo it.`);
  }
} else console.warn('! The live app has no recorded commit (deployed before this check existed). Skipping checks 1 and 2 this once.');

// 2. style rules that existed in the live version and are gone now
const cssOf = (txt, f) => f.endsWith('.html') ? [...txt.matchAll(/<style>([\s\S]*?)<\/style>/g)].map(m => m[1]).join('\n') : (/const css = `([\s\S]*?)`;/.exec(txt) || [, ''])[1];
const selectors = css => {
  const out = new Set(); css = css.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const m of css.matchAll(/([^{}]+)\{/g)) { const s = m[1].trim(); if (!s.startsWith('@') && !/^(from|to|\d+%)/.test(s)) out.add(s); }
  return out;
};
if (live) {
  const gone = [];
  for (const f of FILES) {
    let old = ''; try { old = sh(`git show ${live}:${f}`, { cwd: root, maxBuffer: 64e6 }); } catch (e) { continue; }
    const now = selectors(cssOf(readFileSync(`${root}/${f}`, 'utf8'), f));
    for (const s of selectors(cssOf(old, f))) if (!now.has(s)) gone.push(`${f}: ${s}`);
  }
  if (gone.length && !process.env.VOFA_REMOVED_OK) stop(`${gone.length} style rule(s) that are live would be removed:\n  ` + gone.join('\n  ') +
    '\nIf every one is meant to go, deploy again with VOFA_REMOVED_OK=1.');
}

// 3. class names styled on both pages (the main page's CSS applies to the posting page and the other way round)
const SHARED = new Set(['b', 'box', 'btn', 'c', 'chip', 'drag', 'gold', 'head', 'line', 'n', 'on', 't', 'wrap']); // meant to be shared, or always scoped
const classes = css => new Set([...css.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}]+)\{/g)].filter(m => !m[1].trim().startsWith('@')).flatMap(m => [...m[1].matchAll(/\.([A-Za-z][\w-]*)/g)].map(x => x[1])));
const [a, b] = FILES.map(f => classes(cssOf(readFileSync(`${root}/${f}`, 'utf8'), f)));
const clash = [...a].filter(c => b.has(c) && !SHARED.has(c));
if (clash.length) stop('these class names are styled by both the main page and the posting page, so each page\'s style leaks into the other: .' + clash.join(', .') +
  '\nGive one of them its own name.');

console.log(`✓ Checks passed. Deploying commit ${head.slice(0, 7)}${live ? ' (live now: ' + live.slice(0, 7) + ')' : ''}.`);
