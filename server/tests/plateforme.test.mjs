// Fond de la plateforme (3.1.1) : le VRAI serveur démarre, répond avec ses en-têtes de sécurité, refuse les requêtes abusives,
// s'arrête proprement sur SIGTERM et, sur une erreur imprévue, enregistre puis s'arrête (code 1) au lieu de rester dans un état inconnu.
// Autonome : node server/tests/plateforme.test.mjs
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import net from 'node:net';
import { fileURLToPath } from 'node:url';

let passed = 0, failed = 0;
const check = (c, m, x) => { if (c) { passed++; console.log(`✓ ${m}`); } else { failed++; console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 300) : ''); } };
const here = path.dirname(fileURLToPath(import.meta.url));
const freePort = () => new Promise(r => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });

function start(port, extraArgs = [], extraEnv = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-plateforme-'));
  const p = spawn(process.execPath, [...extraArgs, 'server/index.mjs', '--production'], { env: { ...process.env, PORT: String(port), HOST: '127.0.0.1', DATA_DIR: dir, SETUP_CODE: 'code-plateforme', ...extraEnv }, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  p.log = () => out; p.dir = dir;
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const tick = async () => {
      try { const r = await fetch(`http://127.0.0.1:${port}/api/health`); if (r.ok) return resolve(p); } catch { /* pas encore prêt */ }
      if (p.exitCode !== null || Date.now() - t0 > 30000) return reject(new Error(`serveur non démarré :\n${out}`));
      setTimeout(tick, 200);
    };
    tick();
  });
}
const exited = (p, ms) => new Promise(r => { if (p.exitCode !== null) return r(p.exitCode); const t = setTimeout(() => r('timeout'), ms); p.on('exit', c => { clearTimeout(t); r(c); }); });

// ----- Démarrage, en-têtes, requêtes abusives -----
const port = await freePort();
const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-dist-'));
fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><html><head><title>t</title></head><body><div id="root"></div></body></html>');
const srv = await start(port, [], { DIST_DIR: dist });
const B = `http://127.0.0.1:${port}`;
let r = await fetch(`${B}/api/health`);
check(r.status === 200 && (await r.json()).ok === true, 'le serveur démarre et se déclare en bonne santé');
const h = r.headers;
check(h.get('x-content-type-options') === 'nosniff' && h.get('x-frame-options') === 'DENY' && h.get('referrer-policy') === 'no-referrer', 'en-têtes de sécurité présents (nosniff, DENY, no-referrer)');
check(h.get('cache-control') === 'no-store', 'réponses de l\'API jamais mises en cache');
check(!h.get('x-powered-by') && !/node|express/i.test(h.get('server') || ''), 'aucune signature de technologie dans les en-têtes');
r = await fetch(`${B}/`);
const csp = r.headers.get('content-security-policy') || '';
check(/default-src 'self'/.test(csp) && /object-src 'none'/.test(csp) && !/script-src[^;]*unsafe-inline/.test(csp) && !/unsafe-eval/.test(csp), 'CSP stricte : pas de script en ligne ni d\'eval', csp);
r = await fetch(`${B}/api/inconnu`); const t404 = await r.text();
check(r.status === 404 && !/at\s+\S+\s+\(|node:internal|\.mjs:\d+/.test(t404), 'route inconnue : 404 sans trace de pile', t404);
r = await fetch(`${B}/api/public/invitations/start`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'kolapass', origin: B }, body: '{pas du json' });
const tj = await r.text();
check(r.status === 400 && !/at\s+\S+\s+\(|\.mjs:\d+/.test(tj), 'JSON invalide : 400 sans trace de pile', tj);
r = await fetch(`${B}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'kolapass', origin: B }, body: JSON.stringify({ x: 'a'.repeat(3 * 1024 * 1024) }) });
const tb = await r.text();
check(r.status === 413, 'corps de 3 Mo : refusé (413)', [r.status, tb]);
r = await fetch(`${B}/api/public/invitations/start`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: '{}' });
check(r.status >= 400 && r.status < 500, 'requête d\'une autre origine sans en-tête de protection : refusée', r.status);
r = await fetch(`${B}/..%2f..%2fetc%2fpasswd`); const tp = await r.text();
check(!/root:/.test(tp), 'traversée de dossiers : aucun fichier système servi');
r = await fetch(`${B}/server/index.mjs`); const ts = await r.text();
check(!/createServer|SETUP_CODE/.test(ts), 'le code du serveur n\'est jamais servi aux navigateurs');
r = await fetch(`${B}/api/state`);
check(r.status === 401 || r.status === 403, 'état complet de la plateforme : réservé aux comptes connectés', r.status);

// ----- Arrêt propre -----
srv.kill('SIGTERM');
check(await exited(srv, 12000) === 0, 'SIGTERM : arrêt propre (code 0)');

// ----- Erreur imprévue : enregistre puis s'arrête avec le code 1 -----
const boom = path.join(os.tmpdir(), `tnb-boom-${process.pid}.mjs`);
fs.writeFileSync(boom, "setTimeout(() => { Promise.reject(new Error('boom-test')); }, 1500);\n");
const port2 = await freePort();
const srv2 = await start(port2, ['--import', boom]);
const code = await exited(srv2, 15000);
check(code === 1, 'promesse rejetée non rattrapée : le serveur s\'arrête (code 1) pour être relancé', code);
check(/promesse rejetée non rattrapée/.test(srv2.log()) && /boom-test/.test(srv2.log()), 'l\'erreur est journalisée');
fs.rmSync(boom, { force: true });
const port3 = await freePort();
const srv3 = await start(port3);
check((await fetch(`http://127.0.0.1:${port3}/api/health`)).ok, 'le serveur redémarre normalement après un arrêt sur erreur');
srv3.kill('SIGTERM'); await exited(srv3, 12000);
for (const s of [srv, srv2, srv3]) fs.rmSync(s.dir, { recursive: true, force: true });
console.log(`plateforme : ${passed} réussie(s), ${failed} échec(s).`);
process.exit(failed ? 1 : 0);
