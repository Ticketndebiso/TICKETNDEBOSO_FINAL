// Audit final (v2.3.1) : minimisation des données des organisateurs, limites avant validation, photos sans
// métadonnées, reversements avant l'événement (contrat 7.3), conservation des adresses IP, copie quotidienne chiffrée.
// Autonome : node server/tests/audit-final.test.mjs
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { createApp } from '../app.mjs';
import { createFileStore, createMemoryStore } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { setDataKey } from '../auth.mjs';
import { applyRetention, DEFAULT_DOCUMENTS_VERSION, MAX_EVENTS_BEFORE_APPROVAL, stripJpegMetadata } from '../kolapass.mjs';
import { TEAM, createOrganizer, teamClients } from './equipe.mjs';

let passed = 0;
const ok = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 600) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };
const listen = h => new Promise(r => { const s = http.createServer(h); s.listen(0, '127.0.0.1', () => r(s)); });
let ipN = 10;
function client(base, ip = `192.0.2.${ipN++}`) {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(base + url, {
      method,
      headers: { 'X-Requested-With': 'kolapass', 'X-Forwarded-For': ip, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
    return { status: res.status, json: await res.json().catch(() => null) };
  };
}

const store = createMemoryStore();
const srv = await listen(createApp({ store, setupCode: 'code', secureCookies: true, trustProxy: true, payment: createPaymentProvider({}) }));
const B = `http://127.0.0.1:${srv.address().port}`;
const admin = client(B);
const setupR = await admin('POST', '/api/setup', { setupCode: 'code', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026' , team: TEAM });
const team = await teamClients(() => client(B), setupR.json, admin);

// Organisateur ouvert par l'administrateur (documents vérifiés), remis « en attente » pour tester les limites
const { c: orga, id: orgaId } = await createOrganizer(admin, () => client(B), { name: 'Grace Ilunga', organizationName: 'Ndako Prod', phone: '0821000001', email: 'grace@ndako.cd' });
await admin('PATCH', `/api/organizers/${orgaId}`, { status: 'pending' });
let r;
await orga('POST', '/api/organizer/documents', { version: DEFAULT_DOCUMENTS_VERSION, contract: true, partnership: true });
await orga('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'Orange Money', accountNumber: '0891000001', accountName: 'Grace Ilunga' });

// ----- Limites avant validation -----
const evBody = i => ({ gateCount: 2, title: `Soirée ${i}`, venue: 'Salle', eventDate: new Date(Date.now() + 15 * 86400_000).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 15 * 86400_000).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 100, plan: 'online' });
const ids = [];
for (let i = 0; i < MAX_EVENTS_BEFORE_APPROVAL; i++) ids.push((await orga('POST', '/api/events', evBody(i))).json.result.id);
r = await orga('POST', '/api/events', evBody(99));
ok(r.status === 429, `compte non validé : au plus ${MAX_EVENTS_BEFORE_APPROVAL} événements préparés (pas d'accumulation d'événements ni de photos)`, r);
await admin('PATCH', `/api/organizers/${orgaId}`, { status: 'approved', plan: 'online' });
r = await orga('POST', '/api/events', evBody(4));
ok(r.status === 200, 'compte validé : la limite s\'élargit');

// ----- Photos : métadonnées EXIF (position GPS…) retirées -----
const exif = Buffer.from('Exif\0\0GPS-LATITUDE-4.3217-LONGITUDE-15.3125');
const app1 = Buffer.concat([Buffer.from([0xff, 0xe1]), Buffer.from([(exif.length + 2) >> 8, (exif.length + 2) & 0xff]), exif]);
const app0 = Buffer.from('ffe000104a46494600010100000100010000', 'hex');
const body = Buffer.from('ffdb0004ffda0004deadbeefffd9', 'hex');
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), app0, app1, body]);
const cleaned = stripJpegMetadata(jpeg);
ok(!cleaned.includes(Buffer.from('GPS')) && cleaned.includes(app0) && cleaned.subarray(-body.length).equals(body), 'photo JPEG : segment EXIF (GPS) retiré, image intacte');
r = await orga('PUT', `/api/events/${ids[0]}/image`, { dataUrl: `data:image/jpeg;base64,${jpeg.toString('base64')}` });
const stored = Buffer.from(store.read().media.find(m => m.id === r.json.result.imageId).data, 'base64');
ok(r.status === 200 && !stored.includes(Buffer.from('GPS')), 'photo envoyée à l\'API : enregistrée sans ses métadonnées');

// ----- Client achète ; l'organisateur ne voit pas le numéro Mobile Money -----
const cli = client(B);
await cli('POST', '/api/public/register', { name: 'Jean Kabeya', phone: '0815000001', password: 'Fleuve-2026-ok', acceptPrivacy: true });
r = await cli('POST', '/api/orders', { eventId: ids[0], tierName: 'Standard', quantity: 10, method: 'mobile', payPhone: '0899111222' });
const order = r.json.order;
await cli('POST', `/api/orders/${order.id}/simulate`, { outcome: 'paid' });
await store.write(d => { d.passes.forEach(p => { p.testPayment = undefined; }); d.orders.forEach(o => { o.testMode = false; }); });
r = await orga('GET', '/api/state');
const seen = r.json.orders.find(o => o.id === order.id);
ok(seen && !('payPhone' in seen) && !('paymentAction' in seen) && !('providerOrderNumber' in seen) && seen.userName === 'Jean Kabeya', 'organisateur : ni numéro Mobile Money du payeur ni détails de passerelle (nom du client conservé)', seen);
ok(!JSON.stringify(r.json).includes('899111222'), 'organisateur : le numéro de paiement n\'apparaît nulle part');
r = await admin('GET', '/api/state');
ok(r.json.orders.find(o => o.id === order.id).payPhone === '243899111222', 'administrateur : numéro de paiement visible (rapprochement des paiements)');

// ----- Reversements avant l'événement : plafond du contrat (article 7.3) -----
await team.finance('POST', `/api/organizers/${orgaId}/verify-payout`, {});
const balance = (await orga('GET', '/api/state')).json.balances[ids[0]];
ok(balance === 92, 'solde reversable : 10 billets × 10 $ − 8 % de commission = 92 $', balance);
// 2.8.0 : reversement seulement après la clôture (fin signalée par l'organisateur, puis déclarée close par l'administrateur)
r = await orga('POST', '/api/payouts', { eventId: ids[0], amountUSD: 40 });
ok(r.status === 409 && /clôture/.test(r.json.error), 'avant l\'événement : aucun reversement (clôture obligatoire)', r.json);
r = await orga('POST', `/api/events/${ids[0]}/end`);
ok(r.status === 409, 'fin signalée avant la date de l\'événement : refusée', r.json);
await store.write(d => { d.events.find(e => e.id === ids[0]).eventDate = new Date(Date.now() - 86400_000).toISOString(); });
r = await orga('POST', '/api/payouts', { eventId: ids[0], amountUSD: 40 });
ok(r.status === 409, 'événement passé mais fin non signalée : refusé');
r = await admin('POST', `/api/events/${ids[0]}/end`);
ok(r.status === 403, 'seul l\'auteur (organisateur) signale la fin de son événement');
r = await orga('POST', `/api/events/${ids[0]}/end`);
ok(r.status === 200 && r.json.result.endSignaled, 'l\'organisateur signale la fin de son événement');
r = await orga('POST', '/api/payouts', { eventId: ids[0], amountUSD: 40 });
ok(r.status === 409 && /administrateur/.test(r.json.error), 'fin signalée mais pas encore déclarée close par l\'administrateur : refusé', r.json);
r = await orga('POST', `/api/events/${ids[0]}/close`);
ok(r.status === 403, 'l\'organisateur ne déclare pas lui-même son événement clos');
r = await admin('POST', `/api/events/${ids[0]}/close`);
ok(r.status === 200 && r.json.result.closed && r.json.result.status === 'completed', 'l\'administrateur déclare l\'événement clos (vente et portique fermés)');
r = await orga('POST', '/api/payouts', { eventId: ids[0], amountUSD: 60 });
ok(r.status === 200, 'événement clos : 60 $ demandés');
r = await orga('POST', '/api/payouts', { eventId: ids[0], amountUSD: 40 });
ok(r.status === 409, 'au-delà du solde (30 $ restants) : refusé', r.json);
r = await orga('POST', '/api/payouts', { eventId: ids[0], amountUSD: 30 });
ok(r.status === 200, 'le reste du solde est reversable');
r = await admin('PUT', '/api/settings', { payoutBeforeEventPercent: 120 });
ok(r.status === 400, 'réglage de la part avant l\'événement : 0 à 100 %');

// ----- Conservation : adresses IP masquées dans le journal d'audit -----
await store.write(d => {
  d.audit.unshift({ id: 'a-ip', at: '2020-01-01T00:00:00Z', action: 'Connexion bloquée', details: '5 essais erronés depuis 203.0.113.9 et 2001:db8:85a3:0:0:8a2e:370:7334' });
  d.audit.unshift({ id: 'a-time', at: '2020-01-01T00:00:00Z', action: 'Vente', details: 'à 18:30:45' });
  d.users.find(u => u.id === orgaId).contractAcceptedAt = '2020-01-01T00:00:00Z';
});
await store.write(d => applyRetention(d, Date.now()));
const aIp = store.read().audit.find(a => a.id === 'a-ip');
ok(!/203\.0\.113|2001:db8/.test(aIp.details) && /adresse masquée/.test(aIp.details), 'audit ancien : adresses IPv4 et IPv6 masquées', aIp);
ok(store.read().audit.find(a => a.id === 'a-time').details === 'à 18:30:45', 'audit : une heure n\'est pas prise pour une adresse IP');
ok(!store.read().users.find(u => u.id === orgaId).contractAcceptedIp, 'adresse IP de l\'acceptation du contrat effacée après la durée de conservation (date et version gardées)');

srv.close();

// ----- Copie quotidienne du stockage fichier : chiffrée avec TNB_DATA_KEY -----
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-audit-'));
setDataKey('0123456789abcdef'.repeat(4));
const fstore = createFileStore(dir);
await fstore.write(d => { d.users.push({ id: 'u1', name: 'Marie Secrète', login: '243810000000', role: 'client' }); });
fstore.flush();
const copies = fs.readdirSync(path.join(dir, 'sauvegardes'));
const enc = copies.find(f => f.endsWith('.json.gz.enc'));
ok(enc && !copies.some(f => f.endsWith('.json')), 'copie quotidienne chiffrée (aucune copie en clair)', copies);
ok(!fs.readFileSync(path.join(dir, 'sauvegardes', enc)).includes(Buffer.from('Marie')), 'copie quotidienne illisible sans la clé');
if (process.platform !== 'win32') ok((fs.statSync(path.join(dir, 'sauvegardes', enc)).mode & 0o077) === 0, 'copie quotidienne lisible par le seul compte du serveur (0600)');
fs.rmSync(dir, { recursive: true, force: true });

// ----- Commande de secours : mot de passe oublié du seul administrateur -----
const d2 = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-pwd-'));
setDataKey('');
const s2 = createFileStore(d2);
await s2.write(d => { d.users.push({ id: 'adm', login: 'chef', role: 'admin', active: true, passwordHash: 'ancien' }); d.sessions.push({ tokenHash: 'x', userId: 'adm', createdAt: Date.now() }); });
s2.flush();
const out = spawnSync(process.execPath, ['server/index.mjs', '--reset-password', 'chef'], { env: { PATH: process.env.PATH, DATA_DIR: d2 }, encoding: 'utf8', timeout: 15000 });
const temp = /provisoire de « chef » : (\S+)/.exec(out.stdout)?.[1];
const after = JSON.parse(fs.readFileSync(path.join(d2, 'kolapass.json'), 'utf8'));
const adm = after.users.find(u => u.id === 'adm');
ok(out.status === 0 && temp && adm.passwordHash !== 'ancien' && adm.mustChangePassword === true && after.sessions.length === 0, '--reset-password : mot de passe provisoire, à changer, sessions fermées', out.stdout + out.stderr);
const { verifyPassword } = await import('../auth.mjs');
ok(await verifyPassword(temp, adm.passwordHash), '--reset-password : le mot de passe affiché fonctionne');
ok(after.audit.some(a => a.action === 'Mot de passe réinitialisé'), '--reset-password : tracé dans le journal d\'audit');
fs.rmSync(d2, { recursive: true, force: true });

console.log(`\n${passed} vérifications réussies (audit final).`);
process.exit(0);
