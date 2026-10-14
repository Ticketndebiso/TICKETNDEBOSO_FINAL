// Sécurité : double authentification, limitation de débit, en-têtes, mode exploitation.
// Autonome : node server/tests/security.test.mjs
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { createApp } from '../app.mjs';
import { createMemoryStore } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { totpCode } from '../auth.mjs';
import { TEAM } from './equipe.mjs';

let passed = 0;
const ok = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 400) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };
const listen = h => new Promise(r => { const s = http.createServer(h); s.listen(0, '127.0.0.1', () => r(s)); });
function client(base, ip) {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(base + url, {
      method,
      headers: { 'X-Requested-With': 'kolapass', ...(ip ? { 'X-Forwarded-For': ip } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
    return { status: res.status, headers: res.headers, json: await res.json().catch(() => null) };
  };
}
const now30 = () => Math.floor(Date.now() / 30_000);

const store = createMemoryStore();
const srv = await listen(createApp({ store, setupCode: 'code', secureCookies: true, trustProxy: true, payment: createPaymentProvider({}) }));
const B = `http://127.0.0.1:${srv.address().port}`;
const admin = client(B, '198.51.100.1');
let r = await admin('POST', '/api/setup', { setupCode: 'code', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026' , team: TEAM });
ok(r.status === 201, 'administrateur créé');
ok(/max-age=31536000/.test(r.headers.get('strict-transport-security') || ''), 'HTTPS imposé au navigateur (HSTS)');

// ----- Double authentification -----
r = await admin('POST', '/api/auth/2fa/setup');
ok(r.status === 200 && /^otpauth:\/\/totp\/Ticket%20Nde%20Biso:chef\?secret=[A-Z2-7]{32}/.test(r.json.uri), 'activation 2FA : QR code otpauth pour l\'application d\'authentification', r.json);
const secret = r.json.secret;
r = await admin('POST', '/api/auth/2fa/enable', { code: '000000' });
ok(r.status === 400, '2FA : code faux refusé à l\'activation');
r = await admin('POST', '/api/auth/2fa/enable', { code: totpCode(secret, now30()) });
ok(r.status === 200 && r.json.user.totpEnabled === true && !('totpSecret' in r.json.user), '2FA activée, secret jamais renvoyé au navigateur');
r = await admin('GET', '/api/state');
ok(!JSON.stringify(r.json.users).includes(secret), 'secret 2FA absent de la liste des comptes');

const c2 = client(B, '198.51.100.2');
r = await c2('POST', '/api/auth/login', { login: 'chef', password: 'Gombe-Kin-2026' });
ok(r.status === 401 && r.json.needOtp === true, 'connexion avec le seul mot de passe : code 2FA demandé');
r = await c2('GET', '/api/auth/me');
ok(r.status === 401, 'pas de session sans le code');
r = await c2('POST', '/api/auth/login', { login: 'chef', password: 'Gombe-Kin-2026', otp: '123456' });
ok(r.status === 401 && r.json.needOtp, 'code 2FA faux refusé');
r = await c2('POST', '/api/auth/login', { login: 'chef', password: 'Gombe-Kin-2026', otp: totpCode(secret, now30()) });
ok(r.status === 401, 'code 2FA déjà utilisé (rejeu) refusé');
r = await c2('POST', '/api/auth/login', { login: 'chef', password: 'Gombe-Kin-2026', otp: totpCode(secret, now30() + 1) });
ok(r.status === 200, 'connexion avec mot de passe + nouveau code 2FA');

// Réinitialisation par un autre administrateur
r = await admin('POST', '/api/users', { name: 'Adjoint', login: 'adjoint', role: 'admin' });
const adjId = r.json.user.id;
await store.write(d => { const u = d.users.find(x => x.id === adjId); Object.assign(u, { totpEnabled: true, totpSecret: 'AAAA' }); });
r = await admin('PATCH', `/api/users/${adjId}`, { resetTotp: true });
ok(r.status === 200 && r.json.user.totpEnabled === false, 'administrateur : réinitialise la 2FA d\'un compte (téléphone perdu)');

// Désactivation par l'utilisateur (mot de passe + code)
r = await c2('POST', '/api/auth/2fa/disable', { password: 'faux', code: totpCode(secret, now30()) });
ok(r.status === 401, 'désactivation 2FA : mot de passe exigé');

// Agents et clients : pas de 2FA (l'application Android ne la gère pas)
r = await admin('POST', '/api/users', { name: 'Agent', login: 'agent1', role: 'agent' });
const agentTemp = r.json.temporaryPassword;
const ag = client(B, '198.51.100.3');
await ag('POST', '/api/auth/login', { login: 'agent1', password: agentTemp });
await ag('POST', '/api/auth/password', { currentPassword: agentTemp, newPassword: 'Quai-Matadi-2026' });
r = await ag('POST', '/api/auth/2fa/setup');
ok(r.status === 403, 'agent : 2FA non proposée');

// ----- Limitation de débit -----
const flood = client(B, '203.0.113.9');
let got429 = false;
for (let i = 0; i < 45 && !got429; i++) {
  r = await flood('POST', '/api/auth/login', { login: 'personne', password: 'x' });
  if (r.status === 429) got429 = true;
}
ok(got429, 'connexions en rafale depuis une même adresse : bloquées (429)');
r = await client(B, '203.0.113.10')('GET', '/api/public/status');
ok(r.status === 200, 'les autres adresses ne sont pas affectées');
r = await fetch(`${B}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' });
ok(r.status === 403, 'requête sans en-tête de l\'application refusée (anti-CSRF)');
srv.close();

// ----- Mode exploitation : réglages dangereux refusés -----
const run = env => spawnSync(process.execPath, ['server/index.mjs', '--production'], { env: { PATH: process.env.PATH, APP_ENV: 'production', PORT: '3399', ...env }, encoding: 'utf8', timeout: 20000 });
let p = run({ SETUP_CODE: 'court', PAYMENT_PROVIDER: 'simulation' });
ok(p.status === 1 && /Démarrage refusé/.test(p.stderr) && /simulation est interdite/.test(p.stderr) && /COOKIE_SECURE/.test(p.stderr) && /MYSQL_URL/.test(p.stderr), 'APP_ENV=production : démarrage refusé si simulation, pas de HTTPS ou pas de MySQL', p.stderr);
p = run({ SETUP_CODE: 'un-code-tres-long-2026', COOKIE_SECURE: 'true', PUBLIC_URL: 'https://billets.exemple.cd', PAYMENT_PROVIDER: 'flexpay', FLEXPAY_ENV: 'sandbox', MYSQL_URL: 'mysql://x:y@127.0.0.1:1/z' });
ok(p.status === 1 && /FLEXPAY_ENV=live/.test(p.stderr), 'APP_ENV=production : FlexPay sandbox refusé', p.stderr);

console.log(`\n${passed} vérifications réussies (sécurité).`);
process.exit(0);
