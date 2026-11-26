// Version 3.10.92 — cohérence et sécurité de l'argent (suite à l'audit du 16 novembre 2026) :
//   - report de date : encadré (365 jours, 3 reports) et impossible sur un événement clos, signalé ou annulé ;
//   - plafond des reversements avant l'événement : pour tout organisateur (pas seulement ceux inscrits en ligne) ;
//   - paiement d'un reversement : revérification au moment du transfert (clôture, coordonnées, plafond) ;
//   - trésorerie : solde attendu / solde réel (espèces réellement déposées) ;
//   - sans clé de chiffrement en exploitation : rappel FlexPay et sceaux refusés ;
//   - /api/health indique la version (source unique : package.json).
// Autonome : node server/tests/coherence-3-10-92.test.mjs
import http from 'node:http';
import fs from 'node:fs';
import { createApp } from '../app.mjs';
import { createMemoryStore } from '../store.mjs';
import { createPaymentProvider, callbackTokenValid } from '../payments.mjs';
import { setDataKey } from '../auth.mjs';
import { checkSeal } from '../fieldcrypto.mjs';
import { DEFAULT_DOCUMENTS_VERSION, POSTPONE_MAX_DAYS, POSTPONE_MAX_COUNT } from '../kolapass.mjs';
import { TEAM, approveAll, createOrganizer, teamClients, closeForPayout } from './equipe.mjs';

let passed = 0;
const ok = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 700) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };
setDataKey('cle-de-test-coherence-3-10-92-2026-longue');

const notifier = { mode: 'off', mailReady: true, problems: [], describe: 'test', sms: async () => {}, mail: async () => {} };
const store = createMemoryStore();
const srv = await new Promise(r => { const s = http.createServer(createApp({ store, setupCode: 'code', trustProxy: true, notifier, payment: createPaymentProvider({}) })); s.listen(0, '127.0.0.1', () => r(s)); });
const B = `http://127.0.0.1:${srv.address().port}`;
let ipN = 20;
const mk = (ip = `198.18.1.${ipN++}`) => {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(B + url, { method, headers: { 'X-Requested-With': 'kolapass', 'X-Forwarded-For': ip, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie'); if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
    return { status: res.status, json: await res.json().catch(() => null) };
  };
};
const DAY = 86400_000;
const GATES = ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'];

// --- Installation, équipe, organisateurs (un « contrôlé » et un ouvert par l'administration sans contrôle) --------
const admin = mk();
let r = await admin('POST', '/api/setup', { setupCode: 'code', name: 'Admin Plateforme', login: 'chef', password: 'Gombe-Kin-2026', team: TEAM });
const team = await teamClients(mk, r.json, admin);
const orga = await createOrganizer(admin, mk, { name: 'Salle Cohérence', organizationName: 'Cohérence SARL', email: 'coherence@ex.cd' });
const libre = await createOrganizer(admin, mk, { name: 'Partenaire Libre', email: 'libre@ex.cd', onboarding: false });
for (const [c, num, id] of [[orga.c, '0815550301', orga.id], [libre.c, '0815550302', libre.id]]) {
  await c('POST', '/api/organizer/documents', { version: DEFAULT_DOCUMENTS_VERSION, contract: true, partnership: true });
  await c('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'M-Pesa', accountNumber: num, accountName: 'Titulaire Vérifié' });
  await team.finance('POST', `/api/organizers/${id}/verify-payout`, {});
}

// --- /api/health : version ---------------------------------------------------------------------------------
const pkg = JSON.parse(fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
r = await mk()('GET', '/api/health');
ok(r.status === 200 && r.json.ok === true && r.json.version === pkg.version && /^\d+\.\d+\.\d+$/.test(pkg.version), `/api/health indique la version (${pkg.version}, source : package.json)`, r.json);

// --- Report de date -----------------------------------------------------------------------------------------
const date0 = Date.now() + 20 * DAY;
r = await orga.c('POST', '/api/events', { standardGates: GATES, title: 'Concert Cohérence', venue: 'Salle Cohérence', eventDate: new Date(date0).toISOString(), endsAt: new Date(Date.parse(new Date(date0).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 50, standardCap: 100 });
ok(r.status === 200 || r.status === 201, 'événement créé', r.json);
const ev = r.json.result;
await orga.c('PATCH', `/api/events/${ev.id}`, { onlineSale: true });
r = await admin('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Guichet administration', quantity: 4 });
ok(r.status === 200 || r.status === 201, 'guichet administration : 4 billets (200 $ en espèces)', r.json);
r = await orga.c('PATCH', `/api/events/${ev.id}`, { eventDate: new Date(date0 + (POSTPONE_MAX_DAYS + 5) * DAY).toISOString() });
ok(r.status === 409 && /365 jours/.test(r.json.error), 'report de plus de 365 jours (billets vendus) : refusé', r.json);
let d = date0;
for (let i = 1; i <= POSTPONE_MAX_COUNT; i++) {
  d += 10 * DAY;
  r = await orga.c('PATCH', `/api/events/${ev.id}`, { eventDate: new Date(d).toISOString() });
  ok(r.status === 200, `report n° ${i} sur ${POSTPONE_MAX_COUNT} : accepté`, r.json);
}
ok((store.read().events.find(e => e.id === ev.id).postponements || []).length === POSTPONE_MAX_COUNT, 'historique des reports conservé sur l\'événement');
r = await orga.c('PATCH', `/api/events/${ev.id}`, { eventDate: new Date(d + 5 * DAY).toISOString() });
ok(r.status === 409 && /reporté 3 fois/.test(r.json.error), 'quatrième report par l\'organisateur : refusé (contacter l\'administrateur)', r.json);
r = await admin('PATCH', `/api/events/${ev.id}`, { eventDate: new Date(d + 5 * DAY).toISOString() });
ok(r.status === 200, 'l\'administrateur peut déroger à la limite de reports', r.json);
r = await orga.c('PATCH', `/api/events/${ev.id}`, { title: 'Concert Cohérence (nouveau titre)' });
ok(r.status === 200, 'modifier le titre reste possible (seule la date est encadrée)', r.json);

// --- Clôture : la date ne bouge plus ------------------------------------------------------------------------
r = await team.finance('POST', '/api/deposits', { eventId: ev.id, amountUSD: 150, reference: 'RAW-BORD-3001' });
ok(r.status === 200 || r.status === 201, 'versement de 150 $ d\'espèces sur le compte d\'encaissement (50 $ restent à déposer)', r.json);
r = await admin('GET', '/api/state');
const t = r.json.treasury;
ok(t.cash.collectedUSD === 200 && t.cashDepositedUSD === 150 && t.cashNotDepositedUSD === 50, 'trésorerie : 200 $ encaissés, 150 $ déposés, 50 $ à déposer', t);
ok(t.expectedCollectionBalanceUSD - t.realCollectionBalanceUSD === 50 && t.realCollectionBalanceUSD === 150 + 0 - 0, 'trésorerie : solde réel (150 $, à comparer au relevé) = solde attendu − espèces non déposées', { exp: t.expectedCollectionBalanceUSD, real: t.realCollectionBalanceUSD });
r = await team.finance('POST', '/api/deposits', { eventId: ev.id, amountUSD: 50, reference: 'RAW-BORD-3002' });
await closeForPayout(admin, orga.c, ev.id);
r = await orga.c('PATCH', `/api/events/${ev.id}`, { eventDate: new Date(Date.now() + 30 * DAY).toISOString() });
ok(r.status === 409 && /clos/.test(r.json.error), 'événement clos : l\'organisateur ne peut plus reporter la date', r.json);
r = await admin('PATCH', `/api/events/${ev.id}`, { eventDate: new Date(Date.now() + 30 * DAY).toISOString() });
ok(r.status === 409 && /clos/.test(r.json.error), 'événement clos : même l\'administrateur ne peut plus changer la date', r.json);

// --- Revérification au moment du transfert ----------------------------------------------------------------
r = await orga.c('POST', '/api/payouts', { eventId: ev.id, amountUSD: 60 });
ok(r.status === 200 && r.json.result.status === 'pending', 'demande de reversement de 60 $ (événement clos)', r.json);
const pay = r.json.result;
for (const who of [team.ceo, team.commercial, team.admin]) r = await who('PATCH', `/api/payouts/${pay.id}`, { status: 'approved' });
ok(r.status === 200 && r.json.result.status === 'admin_approved', 'trois validations données : en attente du transfert', r.json);
// coordonnées de l'organisateur modifiées après la demande
const numOrig = store.read().users.find(u => u.id === orga.id).payoutInfo.accountNumber;
await store.write(db => { db.users.find(u => u.id === orga.id).payoutInfo.accountNumber = '243899990000'; });
r = await team.finance('PATCH', `/api/payouts/${pay.id}`, { status: 'completed', reference: 'MP-TEST-3001' });
ok(r.status === 409 && /coordonnées/.test(r.json.error), 'coordonnées modifiées après la demande : le transfert est refusé', r.json);
await store.write(db => { db.users.find(u => u.id === orga.id).payoutInfo.accountNumber = numOrig; });
// événement dé-clos (base modifiée hors application) ou annulé entre-temps
await store.write(db => { db.events.find(e => e.id === ev.id).closed = undefined; });
r = await team.finance('PATCH', `/api/payouts/${pay.id}`, { status: 'completed', reference: 'MP-TEST-3001' });
ok(r.status === 409 && /clôture/.test(r.json.error), 'événement plus clos au moment du transfert : refusé', r.json);
await store.write(db => { db.events.find(e => e.id === ev.id).closed = { at: new Date().toISOString(), by: 'Admin Plateforme', byId: 'x' }; });
// date repoussée dans le futur après coup (base modifiée) : plafond de 50 % sur le total payé
await store.write(db => { db.events.find(e => e.id === ev.id).eventDate = new Date(Date.now() + 30 * DAY).toISOString(); });
r = await team.finance('PATCH', `/api/payouts/${pay.id}`, { status: 'completed', reference: 'MP-TEST-3001' });
ok(r.status === 200 && r.json.result.status === 'completed', '60 $ sur 184 $ nets (moins de 50 %) : le transfert passe', r.json);

// --- Plafond avant l'événement : aussi pour un organisateur non contrôlé ------------------------------------------
r = await libre.c('POST', '/api/events', { standardGates: GATES, title: 'Concert Libre', venue: 'Salle Libre', eventDate: new Date(Date.now() + 20 * DAY).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 20 * DAY).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 50, standardCap: 100 });
const ev2 = r.json.result;
await libre.c('PATCH', `/api/events/${ev2.id}`, { onlineSale: true });
await admin('POST', '/api/passes/sell', { eventId: ev2.id, tierName: 'Standard', holderName: 'Guichet', quantity: 4 });
await team.finance('POST', '/api/deposits', { eventId: ev2.id, amountUSD: 200, reference: 'RAW-BORD-3003' });
await closeForPayout(admin, libre.c, ev2.id);
await store.write(db => { db.events.find(e => e.id === ev2.id).eventDate = new Date(Date.now() + 30 * DAY).toISOString(); }); // événement clos puis reporté (base modifiée)
ok(store.read().users.find(u => u.id === libre.id).controlled !== true, 'organisateur sans contrôle en ligne (compte ouvert par l\'administration)');
r = await libre.c('POST', '/api/payouts', { eventId: ev2.id, amountUSD: 150 });
ok(r.status === 409 && /50 %/.test(r.json.error), 'avant l\'événement : plafond de 50 % appliqué aussi à ce compte', r.json);
r = await libre.c('POST', '/api/payouts', { eventId: ev2.id, amountUSD: 90 });
ok(r.status === 200, 'dans la limite des 50 % (92 $) : demande acceptée', r.json);

// --- Sans clé de chiffrement en exploitation ---------------------------------------------------------------
setDataKey('');
const saved = { app: process.env.APP_ENV, node: process.env.NODE_ENV };
delete process.env.APP_ENV; delete process.env.NODE_ENV;
ok(callbackTokenValid('REF-1', 'nimporte') === true && checkSeal('orders', {}) === true, 'hors exploitation et sans clé : comportement d\'essai conservé');
process.env.APP_ENV = 'production';
ok(callbackTokenValid('REF-1', 'nimporte') === false, 'exploitation sans clé : rappel FlexPay refusé');
ok(checkSeal('orders', { id: 'x' }) === false, 'exploitation sans clé : sceau invérifiable refusé');
if (saved.app === undefined) delete process.env.APP_ENV; else process.env.APP_ENV = saved.app;
if (saved.node !== undefined) process.env.NODE_ENV = saved.node;

srv.close();
console.log(`\n${passed} vérifications réussies (cohérence et sécurité 3.10.92).`);
process.exit(0);
