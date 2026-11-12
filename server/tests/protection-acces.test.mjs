// Protection contre le moissonnage, les robots d'IA et l'intégration frauduleuse (3.10.92).
// Autonome : node server/tests/protection-acces.test.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { blockReason, robotsTxt, robotsHeader } from '../anti-copie.mjs';

let passed = 0, failed = 0;
const check = (c, m, x) => { if (c) { passed++; console.log(`✓ ${m}`); } else { failed++; console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 300) : ''); } };
const freePort = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const H = (ua, extra = {}) => ({ 'user-agent': ua, ...extra });
const CHROME = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

// ----- Règles pures -----
for (const ua of ['Mozilla/5.0 AppleWebKit/537.36 (compatible; GPTBot/1.1; +https://openai.com/gptbot)', 'ClaudeBot/1.0', 'anthropic-ai', 'CCBot/2.0', 'PerplexityBot/1.0', 'Bytespider', 'Google-Extended', 'Meta-ExternalAgent/1.1', 'Mozilla/5.0 (compatible; AhrefsBot/7.0)'])
  check(blockReason(H(ua), '/') && blockReason(H(ua), '/api/public/catalog'), `robot d'IA refusé : ${ua.slice(0, 40)}`);
for (const ua of ['HTTrack/3.0', 'python-requests/2.31', 'curl/8.5.0', 'Wget/1.21', 'Go-http-client/1.1', 'Scrapy/2.11', 'Mozilla/5.0 HeadlessChrome/120'])
  check(blockReason(H(ua), '/'), `aspirateur / script refusé sur les pages : ${ua}`);
check(blockReason(H('curl/8.5.0'), '/api/public/catalog') === null, 'un client technique reste admis sur l\'API (intégrations légitimes)');
check(blockReason(H(''), '/') !== null, 'client sans identité refusé sur les pages');
check(blockReason(H(CHROME), '/') === null && blockReason(H(CHROME), '/api/me') === null, 'navigateur normal admis');
check(blockReason(H('Mozilla/5.0 (Linux; Android 14) AppleWebKit Chrome/126 Mobile Safari/537.36'), '/') === null, 'navigateur mobile admis');
check(blockReason(H('okhttp/4.12.0'), '/api/events') === null, 'application Android (okhttp) admise');
check(blockReason(H('node'), '/api/health') === null && blockReason(H('Wget/1.21'), '/api/health') === null, 'supervision /api/health toujours admise (healthcheck Docker)');
check(blockReason(H('GPTBot'), '/robots.txt') === null, 'robots.txt lisible par tous');
check(blockReason(H('Googlebot/2.1 (+http://www.google.com/bot.html)'), '/') === null && blockReason(H('bingbot/2.0'), '/') === null, 'moteurs de recherche classiques admis (référencement)');
check(blockReason(H(CHROME, { 'sec-fetch-dest': 'iframe', 'sec-fetch-site': 'cross-site' }), '/') !== null, 'intégration en cadre depuis un autre site refusée');
check(blockReason(H(CHROME, { 'sec-fetch-dest': 'iframe', 'sec-fetch-site': 'same-origin' }), '/') === null, 'cadre du même site admis');
check(blockReason(H(CHROME, { 'sec-fetch-dest': 'document', 'sec-fetch-site': 'cross-site' }), '/') === null, 'lien depuis un autre site (navigation) admis');
check(blockReason(H(CHROME, { 'sec-fetch-dest': 'script', 'sec-fetch-site': 'cross-site' }), '/assets/index.js') !== null, 'script chargé depuis un autre site refusé');
check(blockReason(H(CHROME, { 'sec-fetch-dest': 'script', 'sec-fetch-site': 'same-origin' }), '/assets/index.js') === null, 'script du même site admis');
const rb = robotsTxt();
check(/User-agent: GPTBot\nDisallow: \//.test(rb) && /User-agent: ClaudeBot\nDisallow: \//.test(rb) && /User-agent: Google-Extended\nDisallow: \//.test(rb), 'robots.txt interdit les robots d\'IA');
check(/User-agent: \*\nDisallow: \/api\//.test(rb) && /Disallow: \/rsvp/.test(rb) && /Disallow: \/invitations/.test(rb), 'robots.txt protège API, RSVP et invitations');
check(/noindex/.test(robotsHeader('/rsvp')) && /noindex/.test(robotsHeader('/api/x')) && !/noindex/.test(robotsHeader('/')) && /noai/.test(robotsHeader('/')), 'X-Robots-Tag : privé = noindex, public = noai');

// ----- Vrai serveur -----
const port = await freePort();
const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-dist-'));
fs.mkdirSync(path.join(dist, 'assets'));
fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><html><head><title>t</title></head><body><div id="root"></div></body></html>');
fs.writeFileSync(path.join(dist, 'assets', 'a.js'), 'console.log(1)');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-prot-'));
const p = spawn(process.execPath, ['server/index.mjs', '--production'], { env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: dir, SETUP_CODE: 'code-protection', DIST_DIR: dist }, stdio: ['ignore', 'pipe', 'pipe'] });
let out = ''; p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
const B = `http://127.0.0.1:${port}`;
for (let i = 0; i < 150; i++) { try { if ((await fetch(`${B}/api/health`)).ok) break; } catch { /* attente */ } await new Promise(r => setTimeout(r, 200)); }
const get = (u, h = {}) => fetch(B + u, { headers: h });
try {
  let r = await get('/', { 'user-agent': CHROME });
  const csp = r.headers.get('content-security-policy') || '';
  check(r.status === 200 && /frame-ancestors 'none'/.test(csp) && r.headers.get('x-frame-options') === 'DENY', 'navigateur normal : page servie, intégration interdite par CSP et X-Frame-Options', csp);
  check(/noai/.test(r.headers.get('x-robots-tag') || ''), 'X-Robots-Tag noai sur les pages');
  r = await get('/', { 'user-agent': 'Mozilla/5.0 (compatible; GPTBot/1.1)' });
  check(r.status === 403 && (await r.text()) === 'Accès refusé.', 'GPTBot : 403 sur la page');
  r = await get('/api/public/catalog', { 'user-agent': 'ClaudeBot/1.0' });
  check(r.status === 403, 'ClaudeBot : 403 sur l\'API');
  r = await get('/', { 'user-agent': 'HTTrack/3.0' });
  check(r.status === 403, 'HTTrack : 403');
  r = await get('/api/health', { 'user-agent': 'Wget/1.21' });
  check(r.status === 200, 'healthcheck wget : 200');
  r = await get('/api/health');
  check(r.status === 200, 'client Node (tests) : 200 sur /api/health');
  r = await get('/robots.txt', { 'user-agent': 'GPTBot' });
  const t = await r.text();
  check(r.status === 200 && /User-agent: GPTBot/.test(t) && /Disallow: \/api\//.test(t), 'robots.txt servi', t.slice(0, 80));
  r = await get('/', { 'user-agent': CHROME, 'sec-fetch-dest': 'iframe', 'sec-fetch-site': 'cross-site' });
  check(r.status === 403, 'iframe depuis un autre site : 403');
  r = await get('/assets/a.js', { 'user-agent': CHROME, 'sec-fetch-dest': 'script', 'sec-fetch-site': 'cross-site' });
  check(r.status === 403, 'script chargé depuis un autre site : 403');
  r = await get('/assets/a.js', { 'user-agent': CHROME, 'sec-fetch-dest': 'script', 'sec-fetch-site': 'same-origin' });
  check(r.status === 200, 'script du même site : 200');
  r = await get('/assets/a.js.map', { 'user-agent': CHROME });
  check(r.status === 404, 'aucun fichier de correspondance du code servi');
  r = await get('/api/public/catalog', { 'user-agent': 'okhttp/4.12.0' });
  check(r.status !== 403, 'application Android non bloquée');
  r = await get('/api/health', { 'user-agent': 'GPTBot' });
  check(r.status === 200, 'même un robot d\'IA ne bloque pas la supervision (aucune donnée exposée)');
  check(/Accès refusé \(robot d'IA/.test(out), 'refus journalisés');
} finally { p.kill('SIGTERM'); }
console.log(`\n${passed} vérifications réussies, ${failed} échec(s).`);
process.exit(failed ? 1 : 0);
