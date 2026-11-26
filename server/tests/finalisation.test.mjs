// Version 2.7.0 — sommes dues par événement, dépôts des espèces du guichet, e-mails à l'organisateur,
// limites anti-inondation, logos des partenaires gérés depuis l'administration.
// Autonome : node server/tests/finalisation.test.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { createApp } from '../app.mjs';
import { createMemoryStore } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { setDataKey } from '../auth.mjs';
import { createPartners } from '../partners.mjs';
import { DEFAULT_DOCUMENTS_VERSION } from '../kolapass.mjs';
import { TEAM, approveAll, closeForPayout, createOrganizer, teamClients } from './equipe.mjs';

let passed = 0;
const ok = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 700) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };
setDataKey('cle-de-test-finalisation-2-7-0-assez-longue');
const mails = [];
const notifier = { mode: 'off', mailReady: true, problems: [], describe: 'test', sms: async () => {}, mail: async (to, subject, text) => { mails.push({ to, subject, text }); } };
const pdir = fs.mkdtempSync(path.join(os.tmpdir(), 'tnb-part27-'));
const partners = createPartners(path.join(pdir, 'partenaires'));
const store = createMemoryStore();
const srv = await new Promise(r => { const s = http.createServer(createApp({ store, setupCode: 'code', trustProxy: true, notifier, partners, payment: createPaymentProvider({}) })); s.listen(0, '127.0.0.1', () => r(s)); });
const B = `http://127.0.0.1:${srv.address().port}`;
let ipN = 10;
const mk = (ip = `198.19.0.${ipN++}`) => {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(B + url, { method, headers: { 'X-Requested-With': 'kolapass', 'X-Forwarded-For': ip, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie'); if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
    return { status: res.status, json: await res.json().catch(() => null) };
  };
};
const admin = mk();
let r = await admin('POST', '/api/setup', { setupCode: 'code', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026', team: TEAM });
const team = await teamClients(mk, r.json, admin);
const orga = await createOrganizer(admin, mk, { name: 'Grace Ndaya', organizationName: 'Ndako Prod', email: 'grace@ndako.cd' });
const other = await createOrganizer(admin, mk, { name: 'Autre Orga', email: 'autre@ex.cd' });
for (const o of [orga, other]) {
  await o.c('POST', '/api/organizer/documents', { version: DEFAULT_DOCUMENTS_VERSION, contract: true, partnership: true });
  await o.c('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'M-Pesa', accountNumber: o === orga ? '0815550199' : '0815550288', accountName: 'Titulaire' });
  await team.finance('POST', `/api/organizers/${o.id}/verify-payout`, {});
}

// --- Sommes dues par événement ----------------------------------------------------------------------------
r = await orga.c('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Festival Ndako', venue: 'Salle', eventDate: new Date(Date.now() + 10 * 86400_000).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 10 * 86400_000).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 20, standardCap: 500 });
const ev = r.json.result;
r = await other.c('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Soirée Autre', venue: 'Bar', eventDate: new Date(Date.now() + 10 * 86400_000).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 10 * 86400_000).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 100 });
const evOther = r.json.result;
await admin('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Guichet', quantity: 10 }); // 200 $ espèces administration
await orga.c('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Guichet orga', quantity: 3 }); // espèces gardées par l'organisateur
await admin('POST', '/api/passes/sell', { eventId: evOther.id, tierName: 'Standard', holderName: 'Guichet', quantity: 5 });
// Billets « en ligne » réels (simulés comme payés hors mode test) et passages au portique
const cl = mk();
await cl('POST', '/api/public/register', { name: 'Client Un', phone: '0997770001', password: 'Kisangani-2026x', acceptPrivacy: true });
r = await cl('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 5, method: 'mobile' });
await cl('POST', `/api/orders/${r.json.order.id}/simulate`, { outcome: 'paid' });
await store.write(d => { d.passes.forEach(p => { p.testPayment = undefined; }); });
const agentPw = (await admin('POST', '/api/users', { name: 'Agent', login: 'agent.porte', role: 'agent' })).json.temporaryPassword;
const ag = mk(); await ag('POST', '/api/auth/login', { login: 'agent.porte', password: agentPw }); await ag('POST', '/api/auth/password', { currentPassword: agentPw, newPassword: 'Porte-Kin-2026x' });
const toScan = store.read().passes.filter(p => p.eventId === ev.id && (p.onlineSale || p.soldByName === 'Admin')).slice(0, 4);
for (const p of toScan) await ag('POST', '/api/scan', { code: JSON.stringify({ code: p.passCode, sig: p.qrSignature.replace('HMAC-SHA256:', '') }), gate: 'A' });
r = await orga.c('GET', '/api/state');
let d = r.json.dues;
let row = d.events.find(e => e.eventId === ev.id);
ok(d.events.length === 1 && !d.events.some(e => e.eventId === evOther.id), 'organisateur : ne voit que ses propres sommes dues', d.events.map(e => e.code));
ok(row.online.tickets === 5 && row.online.grossUSD === 100 && row.online.netUSD === 92, 'en ligne : 5 billets, 100 $ encaissés, 92 $ nets (commission 8 %)', row.online);
ok(row.adminCash.tickets === 10 && row.adminCash.netUSD === 184, 'guichet administration : 10 billets, 184 $ nets', row.adminCash);
ok(row.organizerSales.tickets === 3 && row.netUSD === 276, 'ventes de l\'organisateur lui-même : affichées pour information, non dues (dû = 92 + 184 = 276 $)', row);
ok(row.validated.tickets === 4 && row.validated.netUSD === 73.6, 'validés au portique : 4 billets, 73,6 $ nets acquis', row.validated);
ok(row.remainingUSD === 276 && row.cashNotDepositedUSD === 200, 'reste dû 276 $ ; 200 $ d\'espèces du guichet pas encore déposés', row);
r = await team.commercial('GET', '/api/state');
ok(r.json.dues.events.length === 2 && r.json.dues.totals.remainingUSD === 322, 'équipe : sommes dues de tous les organisateurs (276 + 46 = 322 $)', r.json.dues.totals);
r = await admin('GET', '/api/state');
ok(r.json.dues.totals.validatedNetUSD === 73.6, 'administrateur : totaux des sommes dues');

// --- Reversement : le demandeur suit et est prévenu ----------------------------------------------------------
r = await orga.c('POST', '/api/payouts', { eventId: ev.id, amountUSD: 100 });
ok(r.status === 409 && /clôture/.test(r.json.error), 'l\'organisateur voit ses sommes dues mais ne demande rien avant la clôture de l\'événement', r.json);
r = await orga.c('GET', '/api/state');
row = r.json.dues.events.find(e => e.eventId === ev.id);
ok(row.payoutOpen === false && row.needsAuthorSignal && !row.endSignaledAt && !row.closedAt, 'sommes dues : état de clôture affiché (fin à signaler, puis clôture par l\'administrateur)', row);
mails.length = 0;
await store.write(d => { d.events.find(e => e.id === ev.id).eventDate = new Date(Date.now() - 86400_000).toISOString(); });
r = await orga.c('POST', `/api/events/${ev.id}/end`);
ok(r.status === 200 && r.json.result.endSignaled?.by === 'Grace Ndaya', 'fin de l\'événement signalée par l\'organisatrice', r.json);
r = await admin('POST', `/api/events/${ev.id}/close`);
ok(r.status === 200 && mails.some(m => m.to === 'grace@ndako.cd' && /clos/.test(m.subject)), 'événement déclaré clos par l\'administrateur : e-mail à l\'organisatrice', mails.map(m => m.subject));
r = await orga.c('GET', '/api/state');
ok(r.json.dues.events.find(e => e.eventId === ev.id).payoutOpen === true, 'sommes dues : reversement désormais possible');
r = await orga.c('POST', '/api/payouts', { eventId: ev.id, amountUSD: 80 }); // part en ligne : 92 $ (les espèces ne sont pas encore déposées)
const pay = r.json.result;
ok(pay.chain === 2 && pay.reference, 'demande créée avec la chaîne de validations signée');
r = await orga.c('GET', '/api/state');
row = r.json.dues.events.find(e => e.eventId === ev.id);
ok(row.inProgressUSD === 80 && row.remainingUSD === 196, 'sommes dues : 80 $ en cours de validation, 196 $ restants', row);
mails.length = 0;
r = await approveAll(team, pay.id, 'MPESA-B2C-0001');
ok(r.status === 200, 'demande payée après le circuit complet (Chef d\'entreprise, Responsable commercial, administrateur, Admin financier)');
const toOrga = mails.find(m => m.to === 'grace@ndako.cd');
ok(toOrga && /payée/.test(toOrga.subject) && /MPESA-B2C-0001/.test(toOrga.text) && !/815550199/.test(toOrga.text), 'e-mail au demandeur : demande payée, référence du transfert, compte masqué', toOrga);
r = await orga.c('GET', '/api/state');
row = r.json.dues.events.find(e => e.eventId === ev.id);
ok(row.paidOutUSD === 80 && row.remainingUSD === 196, 'sommes dues : 80 $ reversés, 196 $ restants');
const sig = store.read().payouts.find(p => p.id === pay.id).approvals.every(a => typeof a.sig === 'string' && a.sig.length > 20);
ok(sig, 'chaque validation porte un sceau (chaîne signée)');
r = await orga.c('POST', '/api/payouts', { eventId: ev.id, amountUSD: 30 });
mails.length = 0;
await team.ceo('PATCH', `/api/payouts/${r.json.result.id}`, { status: 'rejected', reason: 'Attendre le dépôt des espèces' });
ok(mails.some(m => m.to === 'grace@ndako.cd' && /refusée/.test(m.subject) && /dépôt des espèces/.test(m.text)), 'e-mail au demandeur : demande refusée avec le motif');
r = await orga.c('POST', '/api/payouts', { eventId: ev.id, amountUSD: 40 });
mails.length = 0;
await team.finance('POST', `/api/payouts/${r.json.result.id}/amend`, { amountUSD: 35, reason: 'E-mail de l\'organisatrice du 15/10' });
ok(mails.some(m => m.to === 'grace@ndako.cd' && /modifiée/.test(m.subject) && /40 \$ → 35 \$/.test(m.text)), 'e-mail au demandeur : demande modifiée par le service financier (avant → après)');

// --- Changement des coordonnées et réinitialisation : le titulaire est prévenu -------------------------------
mails.length = 0;
await orga.c('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'Airtel Money', accountNumber: '0990000000', accountName: 'Inconnu' });
ok(mails.some(m => m.to === 'grace@ndako.cd' && /Coordonnées de transfert modifiées/.test(m.subject)), 'coordonnées modifiées : e-mail au titulaire');
ok(!store.read().users.find(u => u.id === orga.id).payoutInfo.verifiedAt, 'nouvelles coordonnées : à revérifier par l\'Admin financier');
mails.length = 0;
r = await admin('PATCH', `/api/users/${orga.id}`, { resetPassword: true });
ok(r.status === 200 && mails.some(m => m.to === 'grace@ndako.cd' && /réinitialisé/.test(m.subject)), 'mot de passe d\'un organisateur réinitialisé par l\'admin : l\'organisateur est prévenu');

// --- Dépôt des espèces du guichet ----------------------------------------------------------------------------
r = await team.ceo('POST', '/api/deposits', { eventId: ev.id, amountUSD: 100, reference: 'BORD-1' });
ok(r.status === 403, 'dépôt des espèces : réservé à l\'Admin financier');
r = await team.finance('POST', '/api/deposits', { eventId: ev.id, amountUSD: 250, reference: 'BORD-1' });
ok(r.status === 409, 'dépôt : pas plus que les espèces encaissées par l\'administration (200 $)');
r = await team.finance('POST', '/api/deposits', { eventId: ev.id, amountUSD: 200, reference: 'RAW-BORD-0042' });
ok(r.status === 200, 'dépôt de 200 $ enregistré (référence du transfert Mobile Money)');
r = await team.finance('GET', '/api/state');
row = r.json.dues.events.find(e => e.eventId === ev.id);
ok(row.cashDepositedUSD === 200 && row.cashNotDepositedUSD === 0 && r.json.treasury.cashDepositedUSD === 200, 'sommes dues et trésorerie : espèces déposées', row);

// --- Limite des demandes ------------------------------------------------------------------------------------
await store.write(d => { d.payouts.forEach(p => { if (p.status === 'completed' || p.status === 'rejected') return; p.status = 'rejected'; }); });
await closeForPayout(admin, other.c, evOther.id);
let last;
for (let i = 0; i < 9; i++) last = await other.c('POST', '/api/payouts', { eventId: evOther.id, amountUSD: 1 });
ok(last.status === 409 || last.status === 200, 'demandes successives');
await store.write(d => { for (let i = 0; i < 10; i++) d.payouts.unshift({ id: `pay-x${i}`, eventId: evOther.id, amountUSD: 0.01, status: 'rejected', requestedAt: new Date().toISOString(), requestedById: other.id }); });
r = await other.c('POST', '/api/payouts', { eventId: evOther.id, amountUSD: 1 });
ok(r.status === 429, 'au plus 10 demandes de reversement par 24 h et par compte');

// --- Logos des partenaires depuis l'administration -----------------------------------------------------------
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)]).toString('base64');
r = await mk()('GET', '/api/public/partners');
ok(r.status === 200 && r.json.partners.length === 0, 'accueil : aucun logo au départ');
r = await other.c('POST', '/api/partners/logo', { name: 'X', dataUrl: `data:image/png;base64,${PNG}` });
ok(r.status === 403, 'ajout d\'un logo : réservé à l\'administrateur');
r = await admin('POST', '/api/partners/logo', { name: 'Faux', dataUrl: `data:image/png;base64,${Buffer.from('<html>').toString('base64')}` });
ok(r.status === 400, 'ajout : fausse image refusée');
r = await admin('POST', '/api/partners/logo', { name: 'Script', dataUrl: `data:image/svg+xml;base64,${Buffer.from('<svg onload="x()"></svg>').toString('base64')}` });
ok(r.status === 400, 'ajout : SVG avec script refusé');
r = await admin('POST', '/api/partners/logo', { name: 'Salle Lumière', url: 'javascript:alert(1)', dataUrl: `data:image/png;base64,${PNG}` });
ok(r.status === 400, 'ajout : lien non https refusé');
r = await admin('POST', '/api/partners/logo', { name: 'Salle Lumière', url: 'https://salle.example', dataUrl: `data:image/png;base64,${PNG}` });
ok(r.status === 201 && r.json.partners.length === 1 && r.json.partners[0].name === 'Salle Lumière', 'ajout d\'un logo depuis l\'administration', r.json);
const logoUrl = r.json.partners[0].logo;
r = await fetch(B + logoUrl);
ok(r.status === 200 && r.headers.get('content-type') === 'image/png', 'logo servi sur l\'accueil');
r = await mk()('GET', '/api/public/partners');
ok(r.json.partners.length === 1, 'accueil : section « Ils nous font confiance » alimentée');
const file = decodeURIComponent(logoUrl.split('/').pop().split('?')[0]);
r = await admin('DELETE', `/api/partners/logo/${encodeURIComponent('../secret.json')}`);
ok(r.status === 400 || r.status === 404, 'retrait : nom de fichier piégé refusé');
r = await admin('DELETE', `/api/partners/logo/${encodeURIComponent(file)}`);
ok(r.status === 200 && r.json.partners.length === 0 && !fs.existsSync(path.join(pdir, 'partenaires', file)), 'retrait d\'un logo : liste et fichier');
ok(store.read().audit.some(a => a.action === 'Partenaire ajouté (logo)') && store.read().audit.some(a => a.action === 'Partenaire retiré (logo)'), 'ajouts et retraits tracés dans le journal');

srv.close();
fs.rmSync(pdir, { recursive: true, force: true });
console.log(`\n${passed} vérifications réussies (finalisation 2.7.0).`);
