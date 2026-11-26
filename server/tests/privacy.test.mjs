// Vie privée et protection des données : vues réduites des agents, énumération des comptes, blocage par
// adresse, 2FA obligatoire, chiffrement (TNB_DATA_KEY), consentement, export, effacement, conservation.
// Autonome : node server/tests/privacy.test.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createApp } from '../app.mjs';
import { createBackupManager } from '../backups.mjs';
import { createFileStore, createMemoryStore } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { decryptBuffer, isEncryptedBuffer, openSecret, sealDatabaseSecrets, sealSecret, setDataKey, totpCode, verifyPassSignature } from '../auth.mjs';
import zlib from 'node:zlib';
import { applyRetention, retentionDue } from '../kolapass.mjs';
import { TEAM } from './equipe.mjs';

let passed = 0;
const ok = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 500) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };
const listen = h => new Promise(r => { const s = http.createServer(h); s.listen(0, '127.0.0.1', () => r(s)); });
function client(base, ip) {
  let cookie = '';
  const call = async (method, url, body, raw) => {
    const isBuf = Buffer.isBuffer(body);
    const res = await fetch(base + url, {
      method,
      headers: { 'X-Requested-With': 'kolapass', ...(ip ? { 'X-Forwarded-For': ip } : {}), ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': isBuf ? 'application/octet-stream' : 'application/json' } : {}) },
      body: body ? (isBuf ? body : JSON.stringify(body)) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
    if (raw) return { status: res.status, headers: res.headers, buf: Buffer.from(await res.arrayBuffer()) };
    return { status: res.status, headers: res.headers, json: await res.json().catch(() => null) };
  };
  call.login = (login, password, otp) => call('POST', '/api/auth/login', { login, password, otp });
  call.cookie = () => cookie;
  return call;
}
const now30 = () => Math.floor(Date.now() / 30_000);
const KEY = 'a'.repeat(64);
setDataKey(KEY);

// ---------------------------------------------------------------------------
// 1. Chiffrement des secrets
// ---------------------------------------------------------------------------
const sealed = sealSecret('cle-de-signature');
ok(sealed.startsWith('enc1:') && openSecret(sealed) === 'cle-de-signature', 'TNB_DATA_KEY : secret chiffré (AES-256-GCM) puis relu');
setDataKey('b'.repeat(64));
let err = null; try { openSecret(sealed); } catch (e) { err = e.message; }
ok(/ne correspond pas/.test(err || ''), 'mauvaise clé : lecture refusée avec un message clair', err);
setDataKey(KEY);

// ---------------------------------------------------------------------------
// 2. Serveur de test : sécurité des comptes et vues des agents
// ---------------------------------------------------------------------------
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-priv-'));
const store = createMemoryStore();
await store.write(d => { sealDatabaseSecrets(d); });
ok(store.read().secret.startsWith('enc1:'), 'clé de signature des billets chiffrée dans la base');
const backups = createBackupManager({ store, dir, log: () => {} });
const srv = await listen(createApp({ store, setupCode: 'code', trustProxy: true, payment: createPaymentProvider({}), backups }));
const B = `http://127.0.0.1:${srv.address().port}`;
const admin = client(B, '198.51.100.1');
let r = await admin('POST', '/api/setup', { setupCode: 'code', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026' , team: TEAM });
ok(r.status === 201, 'administrateur créé');

r = await admin('POST', '/api/users', { name: 'Orga', login: 'orga', role: 'organizer' , documents: ['RCCM'] });
const orgaTemp = r.json.temporaryPassword;
const orga = client(B, '198.51.100.2');
await orga.login('orga', orgaTemp);
await orga('POST', '/api/auth/password', { currentPassword: orgaTemp, newPassword: 'Lingwala-77-ok' });
r = await admin('POST', '/api/users', { name: 'Agent', login: 'agent1', role: 'agent' });
const agTemp = r.json.temporaryPassword;
const agent = client(B, '198.51.100.3');
await agent.login('agent1', agTemp);
await agent('POST', '/api/auth/password', { currentPassword: agTemp, newPassword: 'Quai-Matadi-2026' });

r = await orga('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Concert', venue: 'Stade', city: 'Kinshasa', eventDate: new Date(Date.now() + 86400_000).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 86400_000).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 50 });
const ev = r.json.result;
r = await orga('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Marie K', holderPhone: '+243812345678', quantity: 2 });
ok(r.status === 200 || r.status === 201, 'vente de 2 billets', r.json);
const sold = r.json.result.passes;
ok(verifyPassSignature(store.read().secret, sold[0], sold[0].qrSignature.replace('HMAC-SHA256:', '')), 'billet signé avec la clé chiffrée : signature valide');

r = await agent('GET', '/api/state');
const ap = r.json.passes.find(p => p.id === sold[0].id);
ok(ap && !ap.qrSignature && !ap.holderPhone && !ap.pricePaidUSD, 'agent : billets sans signature, téléphone ni prix', ap);
ok(r.json.events.every(e => !e.organizerPhone && !e.ownerId && e.tiers.every(t => !t.priceUSD)), 'agent : événements sans téléphone de l\'organisateur ni prix');
r = await agent('POST', '/api/scan', { code: sold[0].passCode, gate: 'Porte A' });
ok(r.json.result?.pass && !r.json.result.pass.qrSignature && !r.json.result.pass.holderPhone, 'agent : réponse du scan sans signature ni téléphone', r.json);
r = await agent('GET', '/api/state');
ok(r.json.logs.every(l => !l.holderPhone), 'agent : journal des scans sans téléphone');

// Énumération des comptes : même réponse que le compte existe ou non
const e1 = await client(B, '198.51.100.20').login('orga', 'Mauvais-2026-x');
const e2 = await client(B, '198.51.100.21').login('personne-inconnue', 'Mauvais-2026-x');
ok(e1.status === 401 && e2.status === 401 && e1.json.error === e2.json.error, 'connexion : même message pour un compte existant ou inconnu', [e1.json, e2.json]);

// Blocage par (compte, adresse) : un tiers ne bloque pas le vrai titulaire
const pirate = client(B, '203.0.113.50');
for (let i = 0; i < 5; i++) r = await pirate.login('orga', 'Mauvais-2026-x');
ok(r.status === 423, 'pirate : bloqué après 5 essais');
r = await pirate.login('orga', 'Lingwala-77-ok');
ok(r.status === 423, 'pirate : même le bon mot de passe est refusé pendant le blocage');
r = await client(B, '198.51.100.2').login('orga', 'Lingwala-77-ok');
ok(r.status === 200, 'titulaire (autre adresse) : connexion toujours possible');
const ghost = client(B, '203.0.113.51');
for (let i = 0; i < 5; i++) r = await ghost.login('compte-inexistant', 'Mauvais-2026-x');
ok(r.status === 423, 'compte inexistant : blocage identique (pas d\'énumération)');

// ---------------------------------------------------------------------------
// 3. Double authentification obligatoire
// ---------------------------------------------------------------------------
r = await admin('PUT', '/api/settings', { require2fa: true });
ok(r.status === 200 && r.json.result.require2fa === true, 'administrateur : 2FA rendue obligatoire');
r = await admin('GET', '/api/state');
ok(r.status === 403 && r.json.need2faSetup === true, 'sans 2FA : accès aux données refusé tant qu\'elle n\'est pas activée', r.json);
r = await admin('GET', '/api/auth/me');
ok(r.status === 200 && r.json.user.mustSetup2fa === true, '/api/auth/me : écran d\'activation demandé');
r = await agent('GET', '/api/state');
ok(r.status === 200, 'agent : non concerné (application Android)');
for (const sneaky of ['/api/auth/../state', '/api/auth/%2e%2e/state', '/api/auth/me/../../users']) {
  const raw = await new Promise(res => {
    const req = http.request({ host: '127.0.0.1', port: srv.address().port, path: sneaky, method: sneaky.endsWith('users') ? 'POST' : 'GET', headers: { 'X-Requested-With': 'kolapass', 'X-Forwarded-For': '198.51.100.1', Cookie: admin.cookie(), 'Content-Type': 'application/json' } }, rs => { rs.resume(); rs.on('end', () => res(rs.statusCode)); });
    req.end(sneaky.endsWith('users') ? JSON.stringify({ name: 'Intrus', login: 'intrus', role: 'admin' }) : undefined);
  });
  ok(raw === 403 || raw === 404, `2FA obligatoire : contournement par le chemin ${sneaky} refusé`, raw);
}
r = await admin('POST', '/api/auth/2fa/setup');
const secret = r.json.secret;
ok(store.read().users.find(u => u.login === 'chef').totpPending.startsWith('enc1:'), 'secret 2FA chiffré dans la base');
r = await admin('POST', '/api/auth/2fa/enable', { code: totpCode(secret, now30()) });
ok(r.status === 200 && r.json.user.mustSetup2fa === false, '2FA activée : accès rétabli');
r = await admin('GET', '/api/state');
ok(r.status === 200, 'administrateur : données accessibles après activation');
r = await admin('POST', '/api/auth/2fa/disable', { password: 'Gombe-Kin-2026', code: totpCode(secret, now30() + 1) });
ok(r.status === 409, '2FA obligatoire : désactivation refusée');
r = await admin('POST', '/api/auth/2fa/setup');
ok(r.status === 409, '2FA déjà activée : pas de remplacement du secret sans la désactiver (session volée)');
r = await admin('PUT', '/api/settings', { retentionMonths: 3 });
ok(r.status === 400, 'conservation : moins de 6 mois refusé');
r = await admin('PUT', '/api/settings', { require2fa: false, retentionMonths: 12 });
ok(r.status === 200 && r.json.result.retentionMonths === 12, 'conservation réglée à 12 mois');

// ---------------------------------------------------------------------------
// 4. Sauvegardes chiffrées
// ---------------------------------------------------------------------------
r = await admin('POST', '/api/backups', { note: 'test' });
const bk = r.json.backup;
ok(r.status === 201 && /\.json\.gz\.enc$/.test(bk.name) && bk.encrypted === true, 'sauvegarde chiffrée (.json.gz.enc)', r.json);
const file = fs.readFileSync(path.join(dir, bk.name));
ok(file.subarray(0, 8).toString() === 'TNBENC1\n' && !file.includes('Marie'), 'fichier illisible sans la clé');
ok((fs.statSync(path.join(dir, bk.name)).mode & 0o077) === 0, 'fichier de sauvegarde lisible par le seul compte du serveur (0600)');
r = await admin('GET', `/api/backups/${bk.name}`, null, true);
ok(r.status === 200 && r.headers.get('content-type') === 'application/octet-stream' && r.buf.equals(file), 'téléchargement : fichier chiffré tel quel');
r = await admin('GET', '/api/backup', null, true);
ok(r.status === 200 && r.buf.subarray(0, 8).toString() === 'TNBENC1\n', 'copie complète (/api/backup) chiffrée aussi');
const full = r.buf;
await orga('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Après', venue: 'Salle', city: 'Matadi', eventDate: new Date(Date.now() + 2 * 86400_000).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 2 * 86400_000).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 5, standardCap: 10 });
r = await admin('POST', '/api/restore/file', full);
ok(r.status === 200, 'import du fichier chiffré : déchiffré et restauré', r.json);
r = await admin.login('chef', 'Gombe-Kin-2026', totpCode(secret, now30() + 1));
ok(r.status === 200, 'reconnexion après restauration (mot de passe + code)', r.json);
r = await admin('GET', '/api/state');
ok(r.status === 200 && !r.json.events.some(e => e.title === 'Après'), 'données revenues à l\'état du fichier');
r = await admin('POST', '/api/restore/file', Buffer.from('TNBENC1\n' + 'x'.repeat(64)));
ok(r.status === 422, 'fichier chiffré endommagé ou autre clé : refusé', r.json);
setDataKey('c'.repeat(64));
r = await admin('POST', `/api/backups/${bk.name}/restore`);
ok(r.status === 422 && /TNB_DATA_KEY|autre clé/.test(r.json.error), 'sauvegarde chiffrée avec une autre clé : restauration refusée', r.json);
setDataKey(KEY);

// ---------------------------------------------------------------------------
// 5. Clients : consentement, export, effacement
// ---------------------------------------------------------------------------
const cli = client(B, '198.51.100.30');
r = await cli('POST', '/api/public/register', { name: 'Jean Mbala', phone: '0991112233', password: 'Matadi-2026-ok' });
ok(r.status === 400 && /confidentialité/.test(r.json.error), 'inscription : acceptation de la politique de confidentialité obligatoire');
r = await cli('POST', '/api/public/register', { name: 'Jean Mbala', phone: '0991112233', email: 'jean@example.cd', password: 'Matadi-2026-ok', acceptPrivacy: true });
ok(r.status === 201 && r.json.user.consentAt && r.json.user.privacyVersion, 'inscription : consentement daté et versionné');
r = await cli('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 1, method: 'mobile', payPhone: '0991112233', currency: 'USD' });
const order = r.json.order;
await cli('POST', `/api/orders/${order.id}/simulate`, { outcome: 'paid' });
r = await cli('GET', '/api/me/donnees', null, true);
const exp = JSON.parse(r.buf.toString('utf8'));
ok(r.status === 200 && /attachment/.test(r.headers.get('content-disposition')) && exp.account.phone === '+243991112233' && exp.orders.length === 1 && exp.passes.length === 1 && !JSON.stringify(exp).includes('passwordHash'), 'client : téléchargement de toutes ses données (sans empreinte du mot de passe)', exp);
r = await cli('POST', '/api/me/supprimer', { password: 'faux' });
ok(r.status === 401, 'suppression : mot de passe exigé');
r = await cli('POST', '/api/me/supprimer', { password: 'Matadi-2026-ok' });
ok(r.status === 200, 'client : suppression de son compte');
const gone = store.read().users.find(u => u.id === exp.account.id);
ok(!gone.active && gone.name === 'Client supprimé' && !gone.phone && !gone.email && gone.deletedAt, 'compte anonymisé (nom, téléphone, e-mail effacés)');
const o2 = store.read().orders.find(o => o.id === order.id);
const p2 = store.read().passes.find(p => p.orderId === order.id);
ok(o2.userName === 'Client supprimé' && !o2.userPhone && o2.totalUSD === 10 && p2.holderName === 'Anonyme' && !p2.holderPhone, 'commandes et billets anonymisés, montants conservés');
ok(verifyPassSignature(store.read().secret, p2, p2.qrSignature.replace('HMAC-SHA256:', '')) && p2.status === 'valid', 'billet déjà acheté : toujours valable');
ok(!JSON.stringify(store.read().audit).includes('Jean Mbala') && !JSON.stringify(store.read().audit).includes('243991112233'), 'journal d\'audit : nom et téléphone du client effacés aussi');
r = await client(B, '198.51.100.31').login('0991112233', 'Matadi-2026-ok');
ok(r.status === 401, 'compte supprimé : connexion impossible');
r = await cli('GET', '/api/state');
ok(r.status === 401, 'compte supprimé : session fermée');
r = await client(B, '198.51.100.32')('POST', '/api/public/register', { name: 'Jean Mbala', phone: '0991112233', password: 'Matadi-2026-ok', acceptPrivacy: true });
ok(r.status === 201, 'numéro libéré : réinscription possible');
await orga.login('orga', 'Lingwala-77-ok');
const staffDel = await orga('POST', '/api/me/supprimer', { password: 'Lingwala-77-ok' });
ok(staffDel.status === 403, 'personnel : pas d\'auto-suppression (passe par l\'administrateur)');
r = await admin('PATCH', `/api/users/${r.json.user.id}`, { anonymize: true });
ok(r.status === 200 && r.json.user.deletedAt, 'administrateur : effacement sur demande d\'un client');

// ---------------------------------------------------------------------------
// 6. Durée de conservation
// ---------------------------------------------------------------------------
const later = Date.now() + 14 * 31 * 86400_000; // 14 mois après
ok(!retentionDue(store.read(), Date.now()), 'conservation : rien à anonymiser aujourd\'hui');
ok(retentionDue(store.read(), later), 'conservation : 14 mois plus tard (> 12), anonymisation due');
const n = await store.write(d => applyRetention(d, later));
const db = store.read();
ok(n > 0 && db.passes.filter(p => p.eventId === ev.id).every(p => p.holderName === 'Anonyme' && !p.holderPhone), 'billets de l\'événement passé : noms et téléphones anonymisés');
ok(db.logs.filter(l => l.eventId === ev.id).every(l => l.holderName === 'Anonyme'), 'journal des scans anonymisé');
ok(db.events.find(e => e.id === ev.id).personalDataPurgedAt, 'événement marqué « données anonymisées »');
ok(db.passes.filter(p => p.eventId === ev.id).every(p => p.pricePaidUSD >= 0) && db.users.find(u => u.login === 'chef').active, 'montants et comptes du personnel conservés');
ok(!retentionDue(store.read(), later), 'conservation : rien de plus à faire ensuite');
srv.close();

// ---------------------------------------------------------------------------
// 7. Démarrage : clé obligatoire en exploitation, clé erronée refusée, fichiers protégés
// ---------------------------------------------------------------------------
const run = (env, args = []) => spawnSync(process.execPath, ['server/index.mjs', '--production', ...args], { env: { PATH: process.env.PATH, PORT: '3398', ...env }, encoding: 'utf8', timeout: 20000 });
let p = run({ APP_ENV: 'production', SETUP_CODE: 'un-code-tres-long-2026', COOKIE_SECURE: 'true', PUBLIC_URL: 'https://b.exemple.cd', PAYMENT_PROVIDER: 'off', MYSQL_URL: 'mysql://x:y@127.0.0.1:1/z' });
ok(p.status === 1 && /TNB_DATA_KEY/.test(p.stderr), 'APP_ENV=production : TNB_DATA_KEY obligatoire', p.stderr);
const dd = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-key-'));
const fsStore = createFileStore(dd);
await fsStore.write(d => { sealDatabaseSecrets(d); });
fsStore.flush();
ok((fs.statSync(path.join(dd, 'kolapass.json')).mode & 0o077) === 0, 'fichier de données lisible par le seul compte du serveur (0600)');
const daily = fs.readdirSync(path.join(dd, 'sauvegardes')).find(f => f.startsWith('kolapass-'));
const dailyBuf = fs.readFileSync(path.join(dd, 'sauvegardes', daily));
ok(daily.endsWith('.json.gz.enc') && isEncryptedBuffer(dailyBuf), 'copie du jour chiffrée avec TNB_DATA_KEY');
ok(!('sessions' in JSON.parse(zlib.gunzipSync(decryptBuffer(dailyBuf)).toString('utf8'))), 'copie du jour sans les sessions de connexion');
p = run({ DATA_DIR: dd, TNB_DATA_KEY: 'd'.repeat(64), SETUP_CODE: 'x', DIST_DIR: dd, PAYMENT_PROVIDER: 'off' });
ok(p.status === 1 && /Démarrage refusé/.test(p.stderr) && /TNB_DATA_KEY/.test(p.stderr), 'clé différente de celle utilisée : démarrage refusé', p.stderr);
p = spawnSync(process.execPath, ['server/index.mjs', '--production'], { env: { PATH: process.env.PATH, PORT: '3397', DATA_DIR: dd, TNB_DATA_KEY: ` ${KEY}\r`, SETUP_CODE: 'x', DIST_DIR: dd, PAYMENT_PROVIDER: 'off' }, encoding: 'utf8', timeout: 4000 });
ok(!/Démarrage refusé/.test(p.stderr) && /prêt sur/.test(p.stdout), 'bonne clé (espaces et retour chariot ignorés) : démarrage accepté', p.stderr);

console.log(`\n${passed} vérifications réussies (vie privée et protection des données).`);
process.exit(0);
