// Tests de sécurité avancés 2.5.0 (défensifs, sur notre propre application) : en-têtes HTTP, cookies,
// protection CSRF, corps de requête énormes ou malformés, fichiers statiques hors du dossier, fuites
// d'informations dans les erreurs, confusion de types, escalade de rôle, énumération de comptes,
// et contrôle global : aucune donnée personnelle ni secret dans les réponses publiques.
// Autonome : node server/tests/securite-avancee.test.mjs
import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../app.mjs';
import { createMemoryStore } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { DEFAULT_DOCUMENTS_VERSION } from '../kolapass.mjs';
import { TEAM, createOrganizer } from './equipe.mjs';

let passed = 0;
const ok = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 600) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };

const dist = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-dist-'));
fs.writeFileSync(path.join(dist, 'index.html'), '<!doctype html><div id="root"></div>');
fs.mkdirSync(path.join(dist, 'assets'));
fs.writeFileSync(path.join(dist, 'assets', 'app.js'), 'console.log(1)');
fs.writeFileSync(path.join(path.dirname(dist), 'tnb-secret-voisin.txt'), 'SECRET-VOISIN');

const store = createMemoryStore();
const srv = await new Promise(r => { const s = http.createServer(createApp({ store, setupCode: 'code', distDir: dist, secureCookies: true, trustProxy: true, payment: createPaymentProvider({}) })); s.listen(0, '127.0.0.1', () => r(s)); });
const PORT = srv.address().port;
const B = `http://127.0.0.1:${PORT}`;
let ipN = 80;
function client(ip = `198.51.100.${ipN++}`) {
  let cookie = '';
  const c = async (method, url, body, extra = {}) => {
    const res = await fetch(B + url, { method, headers: { 'X-Requested-With': 'kolapass', 'X-Forwarded-For': ip, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}), ...extra }, body: body ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined });
    const set = res.headers.get('set-cookie'); if (set) { c.rawCookie = set; cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0]; }
    const text = await res.text();
    let json = null; try { json = JSON.parse(text); } catch { /* pas du JSON */ }
    return { status: res.status, headers: res.headers, json, text };
  };
  return c;
}
/** Requête brute (chemins non normalisés par fetch). */
function raw(request) {
  return new Promise(resolve => {
    const sock = net.connect(PORT, '127.0.0.1', () => sock.write(request));
    let out = '';
    sock.on('data', d => { out += d; });
    sock.on('end', () => resolve(out));
    sock.on('error', () => resolve(out));
    setTimeout(() => sock.destroy(), 3000);
  });
}

const admin = client();
await admin('POST', '/api/setup', { setupCode: 'code', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026' , team: TEAM });

// --- En-têtes ------------------------------------------------------------------------------------------
let r = await admin('GET', '/');
const h = r.headers;
ok(/default-src 'self'/.test(h.get('content-security-policy') || '') && /frame-ancestors 'none'/.test(h.get('content-security-policy')) && /object-src 'none'/.test(h.get('content-security-policy')), 'page : CSP stricte (pas de script externe, pas d\'intégration dans un cadre)');
ok(h.get('x-frame-options') === 'DENY' && h.get('x-content-type-options') === 'nosniff' && h.get('referrer-policy') === 'no-referrer', 'page : anti-clickjacking, nosniff, aucune fuite d\'adresse (Referrer)');
ok(!h.get('x-powered-by') && !/node|express/i.test(h.get('server') || ''), 'page : technologie du serveur non annoncée');
r = await admin('GET', '/api/state');
ok(/no-store/.test(r.headers.get('cache-control')), 'API : réponses jamais mises en cache (données personnelles)');
ok(/HttpOnly/i.test(admin.rawCookie) && /SameSite=(Strict|Lax)/i.test(admin.rawCookie) && /Secure/i.test(admin.rawCookie), 'cookie de session : HttpOnly, SameSite, Secure', admin.rawCookie);

// --- CSRF et types ----------------------------------------------------------------------------------------
r = await fetch(`${B}/api/users`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: admin.rawCookie.split(';')[0] }, body: JSON.stringify({ name: 'Pirate', login: 'pirate', role: 'admin' }) });
ok(r.status === 403 && !store.read().users.some(u => u.login === 'pirate'), 'CSRF : requête d\'un autre site (sans en-tête X-Requested-With) refusée, aucun compte créé');
r = await fetch(`${B}/api/users`, { method: 'POST', headers: { 'Content-Type': 'text/plain', Cookie: admin.rawCookie.split(';')[0] }, body: '{"name":"Pirate","login":"pirate2","role":"admin"}' });
ok(r.status === 403, 'CSRF : formulaire « text/plain » forgé refusé');
r = await admin('POST', '/api/auth/login', '{"login": "chef", "password": ', {});
ok(r.status === 400 && r.json?.error === 'JSON invalide.', 'JSON tronqué : 400 sans détail interne');
r = await admin('POST', '/api/auth/login', JSON.stringify({ login: ['chef'], password: { $ne: null } }));
ok(r.status === 400 || r.status === 401, 'injection d\'objet ({$ne:null}, tableau) dans la connexion : refusée', r.status);
let deep = '1'; for (let i = 0; i < 5000; i++) deep = `[${deep}]`;
r = await admin('POST', '/api/auth/login', `{"login":${deep}}`);
ok(r.status >= 400 && r.status < 500, 'JSON imbriqué 5 000 fois : refusé proprement, serveur toujours en vie', r.status);
r = await admin('POST', '/api/auth/login', 'x'.repeat(3 * 1024 * 1024));
ok(r.status === 413, 'corps de 3 Mo : 413 (trop volumineux)');
r = await admin('GET', '/api/health');
ok(r.status === 200, 'serveur toujours disponible après les requêtes piégées');

// --- Fichiers statiques et chemins ----------------------------------------------------------------------
for (const p of ['/../tnb-secret-voisin.txt', '/assets/../../tnb-secret-voisin.txt', '/%2e%2e/tnb-secret-voisin.txt', '/assets/%2e%2e%2f%2e%2e%2ftnb-secret-voisin.txt', '/..%5ctnb-secret-voisin.txt', '/assets/app.js%00.html', '/%c0%ae%c0%ae/tnb-secret-voisin.txt']) {
  const out = await raw(`GET ${p} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`);
  ok(!out.includes('SECRET-VOISIN'), `fichiers : ${p} ne sort pas du dossier de l'application`);
}
r = await admin('GET', '/assets/app.js');
ok(r.status === 200 && /javascript/.test(r.headers.get('content-type')), 'fichiers : les vrais fichiers de l\'application sont servis');

// --- Fuites dans les erreurs --------------------------------------------------------------------------------
const errs = [await admin('GET', '/api/events/%E0%A4%A'), await admin('PATCH', '/api/payouts/inexistant', { status: 'completed', reference: 'x' }), await admin('POST', '/api/scan', { code: '{"code":' }), await admin('DELETE', '/api/users/' + 'x'.repeat(500))];
ok(errs.every(e => e.status < 500 && !/at .*\.mjs|node:internal|\/home\/|TypeError|SyntaxError/.test(e.text)), 'erreurs : aucun chemin de fichier, trace ou type d\'erreur interne renvoyé', errs.map(e => [e.status, e.text.slice(0, 80)]));
const trace = await raw('TRACE /api/state HTTP/1.1\r\nHost: x\r\nX-Requested-With: kolapass\r\nConnection: close\r\n\r\n');
ok(/^HTTP\/1\.1 [45]\d\d/.test(trace) && !/TRACE \/api\/state/.test(trace.split('\r\n\r\n').slice(1).join('')), 'méthode TRACE refusée (requête jamais renvoyée en écho)', trace.slice(0, 120));

// --- Comptes : énumération et escalade ----------------------------------------------------------------------
const anon = client();
const a1 = await anon('POST', '/api/auth/login', { login: 'chef', password: 'Mauvais-Mot-2026' });
const a2 = await anon('POST', '/api/auth/login', { login: 'personne-inconnue', password: 'Mauvais-Mot-2026' });
ok(a1.status === a2.status && a1.json?.error === a2.json?.error, 'connexion : même réponse pour un compte existant ou non (pas d\'énumération)', [a1.json, a2.json]);
const pirate = client();
r = await pirate('POST', '/api/public/register', { accountType: 'organizer', name: 'Orga Sec', organizationName: 'Sec SARL', phone: '0813330303', email: 'sec@ex.cd', password: 'Lubumbashi-2026x', acceptPrivacy: true, eventType: 'online', role: 'admin', organizerStatus: 'approved', commissionRatePercent: 0 });
ok(r.status === 403 && !store.read().users.some(u => u.email === 'sec@ex.cd'), 'inscription en ligne d\'un organisateur (avec rôle « admin » imposé) : refusée, aucun compte');
r = await pirate('POST', '/api/public/register', { name: 'Client Escalade', phone: '0813330399', password: 'Lubumbashi-2026x', acceptPrivacy: true, role: 'finance', organizerStatus: 'approved' });
ok(r.status === 201 && store.read().users.find(u => u.phone === '+243813330399').role === 'client', 'inscription client : rôle « finance » imposé ignoré');
const created = await createOrganizer(admin, () => client(), { name: 'Orga Sec', organizationName: 'Sec SARL', phone: '0813330303', email: 'sec@ex.cd' });
const orga = created.c;
await admin('PATCH', `/api/organizers/${created.id}`, { status: 'pending' });
const orgaUser = store.read().users.find(u => u.email === 'sec@ex.cd');
await orga('POST', '/api/organizer/documents', { version: DEFAULT_DOCUMENTS_VERSION, contract: true, partnership: true });
await orga('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'M-Pesa', accountNumber: '0813330303', accountName: 'Orga Sec' });
for (const [m, u, b] of [['GET', '/api/users'], ['PUT', '/api/settings', { defaultCommissionPercent: 0 }], ['GET', '/api/backups'], ['GET', '/api/partners/check'], ['GET', '/api/visits'], ['PATCH', `/api/organizers/${orgaUser.id}`, { status: 'approved' }], ['POST', `/api/organizers/${orgaUser.id}/verify-payout`, {}], ['PATCH', '/api/payouts/x', { status: 'approved' }], ['POST', '/api/payouts/x/amend', { amountUSD: 1, reason: 'escalade' }], ['POST', '/api/transfers', { amountUSD: 1, reference: 'X' }], ['POST', '/api/users', { role: 'finance', name: 'Pirate', login: 'pirate.fin', email: 'p@x.cd' }]]) {
  r = await orga(m, u, b);
  ok([401, 403, 404].includes(r.status), `organisateur non validé → ${m} ${u} refusé [${r.status}]`);
}
const cl = client();
await cl('POST', '/api/public/register', { name: 'Client Sec', phone: '0994440404', password: 'Kisangani-2026', acceptPrivacy: true });
r = await cl('GET', '/api/state');
const st = JSON.stringify(r.json || {});
ok(!st.includes('0813330303') && !st.includes('sec@ex.cd') && !st.includes('passwordHash') && !st.includes('"secret"'), 'client : ne voit ni les organisateurs, ni les mots de passe, ni la clé de signature');

// --- Réponses publiques : aucune donnée personnelle ni secret --------------------------------------------------
await admin('PATCH', `/api/organizers/${orgaUser.id}`, { status: 'approved', plan: 'online' });
r = await orga('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Concert Public', venue: 'Stade', eventDate: new Date(Date.now() + 9 * 86400_000).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 9 * 86400_000).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 15, standardCap: 50 });
ok(r.status === 200 || r.status === 201, 'organisateur validé : événement publié (pour le contrôle du catalogue public)', r.json);
const db = store.read();
const SECRETS = [db.secret, ...db.users.map(u => u.passwordHash), ...db.users.map(u => u.phone).filter(Boolean), ...db.users.map(u => u.email).filter(Boolean)].filter(Boolean).map(String);
for (const url of ['/api/public/status', '/api/public/events', '/api/public/partners', '/api/health']) {
  r = await anon('GET', url);
  const leak = SECRETS.filter(s => r.text.includes(s));
  ok(r.status === 200 && leak.length === 0, `public ${url} : aucune donnée personnelle ni secret`, leak);
  if (url === '/api/public/events') ok(r.text.includes('Concert Public'), 'catalogue public : l\'événement de l\'organisateur y figure bien');
}

srv.close();
fs.rmSync(dist, { recursive: true, force: true });
fs.rmSync(path.join(path.dirname(dist), 'tnb-secret-voisin.txt'), { force: true });
console.log(`\n${passed} vérifications réussies (sécurité avancée).`);
