// Durcissement v2.2.2 : billets sans signature, codes chez les agents, effacement du journal des scans,
// limites de connexion, mode exploitation, confirmation d'identité avant les actions sensibles.
// Autonome : node server/tests/durcissement.test.mjs
import http from 'node:http';
import { spawnSync } from 'node:child_process';
import { createApp } from '../app.mjs';
import { createMemoryStore } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { totpCode } from '../auth.mjs';
import { MAX_MANUAL_SCANS_PER_HOUR, offlineKeyOf } from '../kolapass.mjs';
import { TEAM } from './equipe.mjs';

let passed = 0;
const ok = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 500) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };
const listen = h => new Promise(r => { const s = http.createServer(h); s.listen(0, '127.0.0.1', () => r(s)); });
function client(base, ip) {
  let cookie = '';
  const call = async (method, url, body) => {
    const res = await fetch(base + url, {
      method,
      headers: { 'X-Requested-With': 'kolapass', 'X-Forwarded-For': ip, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
    return { status: res.status, json: await res.json().catch(() => null) };
  };
  return call;
}
let ipN = 10;
const newIp = () => `203.0.113.${ipN++}`;
const now30 = () => Math.floor(Date.now() / 30_000);

const store = createMemoryStore();
const srv = await listen(createApp({ store, setupCode: 'code', secureCookies: true, trustProxy: true, payment: createPaymentProvider({}) }));
const B = `http://127.0.0.1:${srv.address().port}`;
const admin = client(B, newIp());
let r = await admin('POST', '/api/setup', { setupCode: 'code', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026' , team: TEAM });
ok(r.status === 201, 'administrateur créé');
r = await admin('POST', '/api/events', {
  title: 'Concert Fleuve', venue: 'Stade des Martyrs', city: 'Kinshasa', eventDate: new Date(Date.now() + 10 * 86400_000).toISOString(),
  standardPriceUSD: 10, standardCap: 200, vipPriceUSD: 0, vipCap: 0, vvipPriceUSD: 0, vvipCap: 0,
});
const ev = r.json.result;
r = await admin('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Guichet', quantity: 5 });
const sold = r.json.result.passes;
ok(sold.length === 5 && sold[0].qrPayload, '5 billets vendus au guichet (QR signés)');

// Agent de contrôle
r = await admin('POST', '/api/users', { name: 'Agent Porte A', login: 'agent.a', role: 'agent' });
const agent = client(B, newIp());
await agent('POST', '/api/auth/login', { login: 'agent.a', password: r.json.temporaryPassword });
r = await agent('POST', '/api/auth/password', { currentPassword: r.json.temporaryPassword, newPassword: 'Porte-A-Kin-2026' });
ok(r.status === 200, 'agent connecté (mot de passe personnel)');

// =====================================================================
// 1. Les agents n'ont plus les codes ; un code tapé à la main est tracé et limité
// =====================================================================
r = await agent('GET', '/api/state');
const st = JSON.stringify(r.json);
ok(sold.every(p => !st.includes(p.passCode)), 'point 1 : aucun code de billet complet dans la liste reçue par l\'agent');
const agentPass = r.json.passes.find(p => p.id === sold[0].id);
ok(/^E[^-]*-•+[A-Z2-9]{3}$/.test(agentPass.passCode), 'point 1 : l\'agent voit un code abrégé (affichage)', agentPass.passCode);
ok(agentPass.offlineKey === '' && !st.includes(sold[0].qrSignature.replace('HMAC-SHA256:', '')), 'point 1 (2.9.3) : sans autorisation de l\'administrateur, aucune empreinte hors ligne ; signature absente');
r = await admin('PATCH', `/api/events/${ev.id}`, { offlineScan: true, offlineGates: ['Porte A'] });
ok(r.status === 200 && r.json.result.offlineScan?.by, 'point 1 (2.9.3) : l\'administrateur autorise le contrôle hors ligne');
r = await agent('GET', '/api/state');
ok(r.json.passes.find(p => p.id === sold[0].id).offlineKey === offlineKeyOf(sold[0].qrSignature) && r.json.events.find(e => e.id === ev.id).offlineScan, 'point 1 : empreinte hors ligne présente une fois autorisé');

r = await agent('POST', '/api/scan', { code: sold[0].qrPayload, gate: 'Porte A' });
ok(r.json.result.outcome === 'valid_entry' && !r.json.result.pass.passCode.startsWith(sold[0].passCode.slice(0, 8)), 'point 1 : QR signé accepté ; la réponse ne renvoie pas le code complet');
r = await agent('POST', '/api/scan', { code: sold[1].passCode, gate: 'Porte A' });
ok(r.json.result.outcome === 'valid_entry', 'point 1 : code tapé à la main (QR abîmé) toujours accepté en ligne');
r = await admin('GET', '/api/state');
const manualLog = r.json.logs.find(l => l.passCode === sold[1].passCode);
ok(manualLog?.manual === true && /^Saisie manuelle/.test(manualLog.notes) && manualLog.passId === sold[1].id, 'point 1 : saisie manuelle signalée dans le journal (et liée au billet)', manualLog);
r = await agent('GET', '/api/state');
ok(r.json.logs.every(l => !sold.some(p => l.passCode === p.passCode)), 'point 1 : journal des scans de l\'agent sans code complet');

const fakeQr = JSON.stringify({ v: 2, code: sold[2].passCode, sig: 'f'.repeat(32) });
r = await agent('POST', '/api/scan/sync', { scans: [{ qr: fakeQr, gate: 'Porte A', timestamp: new Date().toISOString() }, { qr: sold[3].qrPayload, gate: 'Porte A', timestamp: new Date().toISOString() }] });
ok(r.json.result.results[0].outcome === 'not_found' && r.json.result.results[1].outcome === 'valid_entry', 'point 1 : synchronisation hors ligne : signature du QR revérifiée (faux QR refusé, vrai QR accepté)', r.json.result);

for (let i = 1; i < MAX_MANUAL_SCANS_PER_HOUR; i++) await agent('POST', '/api/scan', { code: `E1-ESSAI${String(i).padStart(4, '0')}`, gate: 'Porte A' });
r = await agent('POST', '/api/scan', { code: sold[4].passCode, gate: 'Porte A' });
ok(r.status === 429 && /saisies manuelles/.test(r.json.error), `point 1 : au-delà de ${MAX_MANUAL_SCANS_PER_HOUR} saisies manuelles par heure, l'agent est arrêté`, r);
r = await agent('POST', '/api/scan', { code: sold[4].qrPayload, gate: 'Porte A' });
ok(r.json.result.outcome === 'valid_entry', 'point 1 : les QR signés passent toujours après la limite');
r = await agent('POST', '/api/scan/sync', { scans: [{ passCode: sold[2].passCode, gate: 'Porte A', timestamp: new Date(Date.now() - 6 * 86400_000).toISOString() }] });
ok(r.status === 200 && r.json.result.results[0].outcome === 'refused', 'point 1 : saisie hors ligne antidatée aussi comptée dans la limite (refusée, sans bloquer la synchronisation)', r.json);
r = await admin('POST', '/api/scan', { code: sold[2].passCode, gate: 'Bureau' });
ok(r.json.result.outcome === 'valid_entry', 'point 1 : administrateur non limité');

// =====================================================================
// 2. Suppression d'un compte client : le nom disparaît aussi du journal des scans
// =====================================================================
const cli = client(B, newIp());
await cli('POST', '/api/public/register', { name: 'Jean Mukendi', phone: '0812345678', password: 'Fleuve-2026-ok', acceptPrivacy: true });
r = await cli('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 1, method: 'mobile' });
r = await cli('POST', `/api/orders/${r.json.order.id}/simulate`, { outcome: 'paid' });
const bought = r.json.order.passes[0];
r = await admin('POST', '/api/scan', { code: bought.qrPayload, gate: 'Porte B' });
// Entrée enregistrée par une version précédente (sans passId) : doit être effacée elle aussi.
await store.write(d => { d.logs.unshift({ id: 'log-ancien', timestamp: new Date().toISOString(), passCode: bought.passCode, holderName: 'Jean Mukendi', eventId: ev.id, result: 'granted' }); });
r = await cli('POST', '/api/me/supprimer', { password: 'Fleuve-2026-ok' });
ok(r.status === 200, 'client : compte supprimé');
const logs = store.read().logs.filter(l => l.passCode === bought.passCode);
ok(logs.length === 2 && logs.every(l => l.holderName === 'Anonyme'), 'point 2 : nom effacé de toutes les entrées du journal des scans (nouvelles et anciennes)', logs);
ok(!JSON.stringify(store.read().logs).includes('Mukendi'), 'point 2 : plus aucune trace du nom dans le journal');

// =====================================================================
// 3. Limite par adresse : une connexion réussie ne remet plus le compteur à zéro
// =====================================================================
const ipX = newIp();
const att = client(B, ipX);
await att('POST', '/api/public/register', { name: 'Attaquant', phone: '0899999999', password: 'Attaque-2026-x', acceptPrivacy: true });
for (let i = 0; i < 29; i++) await att('POST', '/api/auth/login', { login: `inconnu${i}`, password: 'Essai-2026-x' });
r = await att('POST', '/api/auth/login', { login: '0899999999', password: 'Attaque-2026-x' });
ok(r.status === 200, 'point 3 : connexion réussie à son propre compte (29 échecs ailleurs)');
r = await att('POST', '/api/auth/login', { login: 'inconnu-a', password: 'Essai-2026-x' });
ok(r.status === 401, 'point 3 : 30e échec');
r = await att('POST', '/api/auth/login', { login: 'inconnu-b', password: 'Essai-2026-x' });
ok(r.status === 429, 'point 3 : adresse bloquée malgré la connexion réussie entre-temps', r);
r = await client(B, newIp())('POST', '/api/auth/login', { login: '0899999999', password: 'Attaque-2026-x' });
ok(r.status === 200, 'point 3 : les autres adresses ne sont pas touchées');

// =====================================================================
// 4. Attaque répartie : le titulaire peut toujours se connecter
// =====================================================================
r = await admin('POST', '/api/users', { name: 'Orga', login: 'orga.kin', role: 'organizer' , documents: ['RCCM'] });
const orgaTemp = r.json.temporaryPassword;
const attackers = Array.from({ length: 5 }, () => client(B, newIp()));
for (const a of attackers) for (let i = 0; i < 5; i++) await a('POST', '/api/auth/login', { login: 'orga.kin', password: `Mauvais-${i}-2026` });
r = await client(B, newIp())('POST', '/api/auth/login', { login: 'orga.kin', password: orgaTemp });
ok(r.status === 200, 'point 4 : après 25 échecs depuis 5 adresses, le titulaire se connecte depuis la sienne', r);
ok(store.read().audit.some(a => a.action === 'Connexion ralentie'), 'point 4 : l\'administrateur est prévenu (journal d\'audit)');
for (const a of attackers.slice(0, 2)) for (let i = 0; i < 5; i++) await a('POST', '/api/auth/login', { login: 'orga.kin', password: `Mauvais-${i}-2026` });
const sixth = client(B, newIp());
for (let i = 0; i < 4; i++) await sixth('POST', '/api/auth/login', { login: 'orga.kin', password: `Encore-${i}-2026` });
ok(!store.read().users.find(u => u.login === 'orga.kin').lockedUntil, 'point 4 : le compte n\'est jamais bloqué globalement');
// Mode ralenti pour une adresse qui a déjà échoué : on remet le compteur au-dessus du seuil.
for (let i = 0; i < 25; i++) await client(B, newIp())('POST', '/api/auth/login', { login: 'compte-vise', password: 'Essai-2026-x' });
const slowIp = client(B, newIp());
await slowIp('POST', '/api/auth/login', { login: 'compte-vise', password: 'Essai-2026-x' });
r = await slowIp('POST', '/api/auth/login', { login: 'compte-vise', password: 'Essai-2026-y' });
ok(r.status === 429 && /patientez/.test(r.json.error), 'point 4 : une adresse qui a déjà échoué sur un compte visé est ralentie (un essai / 10 s)', r);

// =====================================================================
// 5. Mode exploitation : 2FA et TRUST_PROXY obligatoires
// =====================================================================
const run = env => spawnSync(process.execPath, ['server/index.mjs', '--production'], { env: { PATH: process.env.PATH, APP_ENV: 'production', PORT: '3398', ...env }, encoding: 'utf8', timeout: 20000 });
const base5 = { SETUP_CODE: 'un-code-tres-long-2026', COOKIE_SECURE: 'true', PUBLIC_URL: 'https://billets.exemple.cd', PAYMENT_PROVIDER: 'off', MYSQL_URL: 'mysql://x:y@127.0.0.1:1/z', TNB_DATA_KEY: '0123456789abcdef'.repeat(4) };
let p = run({ ...base5, REQUIRE_2FA: 'false', TRUST_PROXY: 'true' });
ok(p.status === 1 && /REQUIRE_2FA=true est obligatoire/.test(p.stderr), 'point 5 : démarrage refusé sans double authentification obligatoire', p.stderr);
p = run({ ...base5, REQUIRE_2FA: 'true' });
ok(p.status === 1 && /TRUST_PROXY=true est obligatoire/.test(p.stderr) && !/REQUIRE_2FA/.test(p.stderr), 'point 5 : démarrage refusé sans TRUST_PROXY', p.stderr);

// =====================================================================
// 6. Actions sensibles : mot de passe + code 2FA redemandés
// =====================================================================
r = await admin('POST', '/api/auth/2fa/setup');
const secret = r.json.secret;
await admin('POST', '/api/auth/2fa/enable', { code: totpCode(secret, now30()) });
const orgaId = store.read().users.find(u => u.login === 'orga.kin').id;
r = await admin('PATCH', `/api/users/${orgaId}`, { resetPassword: true });
ok(r.status === 200, 'point 6 : juste après la connexion, l\'identité est déjà confirmée (5 minutes)');
await store.write(d => { for (const s of d.sessions) s.confirmedAt = Date.now() - 6 * 60_000; });
const checks = [
  ['PATCH', `/api/users/${orgaId}`, { resetPassword: true }, 'réinitialiser un mot de passe'],
  ['PATCH', `/api/users/${orgaId}`, { resetTotp: true }, 'réinitialiser la 2FA'],
  ['PATCH', `/api/users/${orgaId}`, { role: 'admin' }, 'changer un rôle'],
  ['PATCH', `/api/users/${orgaId}`, { active: false }, 'désactiver un compte'],
  ['POST', '/api/users', { name: 'Nouvel admin', login: 'admin2', role: 'admin' }, 'créer un administrateur'],
  ['GET', '/api/backup', undefined, 'télécharger toutes les données'],
  ['POST', '/api/restore', { users: [] }, 'restaurer des données'],
  ['PUT', '/api/settings', { require2fa: false }, 'lever la 2FA obligatoire'],
];
for (const [m, u, b, label] of checks) {
  r = await admin(m, u, b);
  ok(r.status === 403 && r.json?.needConfirm === true, `point 6 : « ${label} » demande la confirmation d'identité`, r);
}
r = await admin('PATCH', `/api/users/${orgaId}`, { name: 'Orga Kinshasa' });
ok(r.status === 200, 'point 6 : une modification ordinaire (nom) ne demande rien');
r = await admin('POST', '/api/auth/confirm', { password: 'Gombe-Kin-2026', otp: '000000' });
ok(r.status === 400, 'point 6 : confirmation refusée avec un mauvais code 2FA');
r = await admin('POST', '/api/auth/confirm', { password: 'faux-mot-de-passe', otp: totpCode(secret, now30() + 1) });
ok(r.status === 400, 'point 6 : confirmation refusée avec un mauvais mot de passe');
r = await admin('POST', '/api/auth/confirm', { password: 'Gombe-Kin-2026', otp: totpCode(secret, now30() + 1) });
ok(r.status === 200, 'point 6 : confirmation acceptée (mot de passe + code)');
r = await admin('GET', '/api/auth/confirmed');
ok(r.status === 200, 'point 6 : identité confirmée');
r = await admin('PATCH', `/api/users/${orgaId}`, { resetPassword: true });
ok(r.status === 200 && r.json.temporaryPassword, 'point 6 : l\'action passe après confirmation');
r = await admin('POST', '/api/auth/confirm', { password: 'Gombe-Kin-2026', otp: totpCode(secret, now30() + 1) });
ok(r.status === 400, 'point 6 : un code 2FA déjà utilisé ne peut pas resservir');

// Poste resté ouvert : 5 confirmations fausses ferment la session.
await store.write(d => { for (const s of d.sessions) s.confirmedAt = 0; });
for (let i = 0; i < 4; i++) await admin('POST', '/api/auth/confirm', { password: `Devine-${i}-2026`, otp: '123456' });
r = await admin('POST', '/api/auth/confirm', { password: 'Devine-5-2026', otp: '123456' });
ok(r.status === 401, 'point 6 : 5 confirmations erronées → déconnexion');
r = await admin('GET', '/api/auth/me');
ok(r.status === 401, 'point 6 : la session volée ne sert plus à rien');

srv.close();
console.log(`\n${passed} vérifications réussies (durcissement v2.2.2).`);
process.exit(0);
