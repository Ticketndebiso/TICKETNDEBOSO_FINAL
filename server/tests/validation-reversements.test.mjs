// Version 2.6.0 — argent qui sort et comptes des organisateurs :
//   - l'équipe de validation (Chef d'entreprise, Responsable commercial région, Admin financier) est créée à
//     l'installation, avant toute configuration ;
//   - un reversement passe par trois validations, par trois personnes distinctes, dans l'ordre ;
//   - la demande n'est pas modifiable par l'organisateur : e-mail au service financier, modification par
//     l'Admin financier seulement (motif, circuit relancé) ;
//   - organisateurs et partenaires : plus d'inscription en ligne, comptes ouverts par l'administrateur après
//     vérification des documents ;
//   - deux comptes bancaires (encaissement, commissions), trace comptable de chaque paiement en ligne.
// Autonome : node server/tests/validation-reversements.test.mjs
import http from 'node:http';
import { createApp } from '../app.mjs';
import { createMemoryStore } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { setDataKey } from '../auth.mjs';
import { DEFAULT_DOCUMENTS_VERSION } from '../kolapass.mjs';
import { TEAM, MOMO_ACCOUNTS, approveAll, createOrganizer, relogin, teamClients, closeForPayout, secondFinance } from './equipe.mjs';

let passed = 0;
const ok = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 700) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };
setDataKey('cle-de-test-validation-reversements-2026-longue');

const mails = [];
const notifier = { mode: 'off', mailReady: true, problems: [], describe: 'test', sms: async () => {}, mail: async (to, subject, text) => { mails.push({ to, subject, text }); } };
const store = createMemoryStore();
const srv = await new Promise(r => { const s = http.createServer(createApp({ store, setupCode: 'code', trustProxy: true, notifier, payment: createPaymentProvider({}) })); s.listen(0, '127.0.0.1', () => r(s)); });
const B = `http://127.0.0.1:${srv.address().port}`;
let ipN = 10;
const mk = (ip = `198.18.0.${ipN++}`) => {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(B + url, { method, headers: { 'X-Requested-With': 'kolapass', 'X-Forwarded-For': ip, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const set = res.headers.get('set-cookie'); if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
    return { status: res.status, json: await res.json().catch(() => null) };
  };
};

// --- Installation : l'équipe d'abord ----------------------------------------------------------------------
const admin = mk();
const base = { setupCode: 'code', name: 'Admin Plateforme', login: 'chef', password: 'Gombe-Kin-2026' };
let r = await admin('POST', '/api/setup', base);
ok(r.status === 400 && store.read().users.length === 0, 'installation sans l\'équipe de validation : refusée, rien de créé', r.json);
r = await admin('POST', '/api/setup', { ...base, team: { ...TEAM, finance: { ...TEAM.finance, login: 'chef' } } });
ok(r.status === 400 && /quatre identifiants/.test(r.json.error), 'installation : quatre personnes distinctes exigées', r.json);
r = await admin('POST', '/api/setup', { ...base, team: { ...TEAM, finance: { ...TEAM.finance, email: '' } } });
ok(r.status === 400 && /Admin financier/.test(r.json.error), 'installation : e-mail de l\'Admin financier obligatoire');
r = await admin('POST', '/api/setup', { ...base, team: TEAM });
ok(r.status === 201 && r.json.team.length === 3 && r.json.team.every(t => t.temporaryPassword), 'installation : administrateur + Chef d\'entreprise + Responsable commercial + Admin financier', r.json.team?.map(t => t.role));
ok(store.read().settings.financeEmail === TEAM.finance.email, 'installation : adresse du service financier reprise');
const team = await teamClients(mk, r.json, admin, { momo: false });
ok(!!team.ceo && !!team.commercial && !!team.finance, 'les trois membres se connectent et choisissent leur mot de passe');

// --- Organisateurs et partenaires : pas d'inscription en ligne --------------------------------------------
const anon = mk();
r = await anon('POST', '/api/public/register', { accountType: 'organizer', name: 'Pirate Orga', organizationName: 'X', phone: '0812223344', email: 'x@ex.cd', password: 'Matadi-Kin-2026x', acceptPrivacy: true, eventType: 'online' });
ok(r.status === 403 && /Contactez-nous/.test(r.json.error), 'inscription en ligne d\'un organisateur : fermée (renvoi vers le contact)', r.json);
r = await anon('POST', '/api/public/register', { accountType: 'partner', name: 'Pirate Part', phone: '0812223345', email: 'y@ex.cd', password: 'Matadi-Kin-2026x', acceptPrivacy: true });
ok(r.status === 403, 'inscription en ligne d\'un partenaire : fermée');
ok(!store.read().users.some(u => u.role === 'organizer'), 'aucun compte organisateur créé par un internaute');
const cl = mk();
r = await cl('POST', '/api/public/register', { name: 'Client Public', phone: '0997770001', password: 'Kisangani-2026x', acceptPrivacy: true });
ok(r.status === 201, 'les acheteurs (clients) s\'inscrivent toujours en ligne');
r = await admin('POST', '/api/users', { role: 'organizer', name: 'Sans Pièces', login: 'sans.pieces@ex.cd' });
ok(r.status === 400 && /documents vérifiés/.test(r.json.error), 'admin : compte organisateur refusé sans documents vérifiés');
const orga = await createOrganizer(admin, mk, { name: 'Salle Lumière', organizationName: 'Salle Lumière SARL', email: 'lumiere@ex.cd' });
const partner = await createOrganizer(admin, mk, { name: 'Radio Mboka', email: 'radio@ex.cd', accountKind: 'partner' });
let u = store.read().users.find(x => x.id === orga.id);
ok(u.documentsVerified?.list.length === 2 && u.documentsVerified.by === 'Admin Plateforme' && u.controlled && u.organizerStatus === 'approved', 'organisateur ouvert par l\'admin : pièces vérifiées tracées, compte validé', u.documentsVerified);
ok(store.read().users.find(x => x.id === partner.id).accountKind === 'partner', 'partenaire ouvert par l\'admin');
for (const c of [orga.c, partner.c]) {
  await c('POST', '/api/organizer/documents', { version: DEFAULT_DOCUMENTS_VERSION, contract: true, partnership: true });
  await c('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'M-Pesa', accountNumber: c === orga.c ? '0815550199' : '0815550288', accountName: 'Titulaire Vérifié' });
}
r = await admin('POST', `/api/organizers/${orga.id}/verify-payout`, {});
ok(r.status === 403 && /Admin financier/.test(r.json.error), 'coordonnées de transfert : l\'administrateur ne peut plus les vérifier (séparation des tâches)');
await team.finance('POST', `/api/organizers/${orga.id}/verify-payout`, {});
await team.finance('POST', `/api/organizers/${partner.id}/verify-payout`, {});

// --- Quatre comptes Mobile Money (2.11.0 : plus de compte bancaire) ----------------------------------------
const momo = JSON.parse(JSON.stringify(MOMO_ACCOUNTS));
ok(store.read().settings.momoAccounts === undefined, 'à l\'installation : aucun compte Mobile Money configuré');
r = await admin('GET', '/api/state');
ok(r.json.treasury.momo.configured === false && r.json.treasury.momo.missing.length === 3, 'trésorerie : « à configurer », les trois opérateurs manquent', r.json.treasury.momo);
r = await team.finance('POST', '/api/deposits', { eventId: 'evt-x', amountUSD: 10, reference: 'MP-1' });
ok(r.status === 409 && /Mobile Money/.test(r.json.error), 'sans les trois comptes : aucun versement d\'espèces', r.json);
r = await admin('PUT', '/api/settings/momo', momo);
ok(r.status === 403, 'comptes Mobile Money : ni l\'administrateur ni le commercial ne les modifient (Chef d\'entreprise ou Admin financier)', r.json);
r = await team.commercial('PUT', '/api/settings/momo', momo);
ok(r.status === 403, 'comptes Mobile Money : refusé au Responsable commercial');
r = await team.ceo('PUT', '/api/settings/momo', { ...momo, accounts: momo.accounts.slice(0, 2) });
ok(r.status === 400 && /Airtel/.test(r.json.error), 'les trois opérateurs sont obligatoires', r.json);
r = await team.ceo('PUT', '/api/settings/momo', { ...momo, accounts: momo.accounts.map((a, i) => i === 1 ? { ...a, accountNumber: '12' } : a) });
ok(r.status === 400 && /invalide/.test(r.json.error), 'numéro Mobile Money invalide refusé', r.json);
r = await team.ceo('PUT', '/api/settings/momo', { ...momo, accounts: momo.accounts.map((a, i) => i === 1 ? { ...a, accountNumber: momo.accounts[0].accountNumber } : a) });
ok(r.status === 400 && /différents/.test(r.json.error), 'deux comptes avec le même numéro refusés', r.json);
r = await team.ceo('PUT', '/api/settings/momo', { ...momo, commissionOperator: 'M-Pesa' });
ok(r.status === 400 && /différents/.test(r.json.error), 'encaissement et commissions : deux opérateurs différents', r.json);
r = await team.ceo('PUT', '/api/settings/momo', { ...momo, collectionOperator: 'Visa' });
ok(r.status === 400, 'opérateur d\'encaissement hors des trois refusé');
r = await team.finance('PUT', '/api/settings/momo', momo);
ok(r.status === 200 && r.json.momo.configured === true && store.read().settings.momoAccounts.length === 3, 'Admin financier : les trois comptes enregistrés', r.json);
ok(r.json.momo.accounts.every(a => !/\d{6}/.test(a.label.replace(/243\d••••\d{4}/, ''))), 'comptes affichés masqués (indicatif et 4 derniers chiffres)', r.json.momo.accounts);
ok(store.read().audit.some(a => /Comptes Mobile Money configurés/.test(a.action)), 'journal d\'audit : configuration tracée');
r = await team.ceo('PUT', '/api/settings/momo', { ...momo, collectionOperator: 'Airtel Money' });
ok(r.status === 200 && r.json.momo.pending && store.read().settings.collectionOperator === 'M-Pesa', '2.12.0 : une modification est seulement proposée (rien ne change avant la seconde validation)', r.json);
r = await team.ceo('POST', '/api/settings/momo/confirm', {});
ok(r.status === 403, 'l\'auteur de la proposition ne peut pas la confirmer');
r = await team.finance('POST', '/api/settings/momo/confirm', { at: store.read().settings.momoPending.at });
ok(r.status === 200 && store.read().settings.collectionOperator === 'Airtel Money' && !r.json.momo.pending, 'l\'Admin financier confirme : changement d\'opérateur d\'encaissement appliqué');
await team.finance('PUT', '/api/settings/momo', momo);
r = await team.ceo('POST', '/api/settings/momo/confirm', { at: store.read().settings.momoPending.at });
ok(r.status === 200 && store.read().settings.collectionOperator === 'M-Pesa', 'retour sur M-Pesa (proposé par l\'Admin financier, confirmé par le Chef d\'entreprise)');
r = await admin('PUT', '/api/settings', { bankAccounts: { collection: { bankName: 'Rawbank', accountName: 'X', accountNumber: '123456' } } });
ok(store.read().settings.bankAccounts === undefined, 'compte bancaire : plus aucun réglage accepté');

// --- Paiement en ligne : trace comptable --------------------------------------------------------------------
r = await orga.c('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Concert Lumière', venue: 'Salle Lumière', eventDate: new Date(Date.now() - 86400_000 * -20).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() - 86400_000 * -20).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 50, standardCap: 100 });
const ev = r.json.result;
await orga.c('PATCH', `/api/events/${ev.id}`, { onlineSale: true });
r = await cl('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 4, method: 'mobile' });
ok(r.status === 201, 'achat en ligne : commande de 4 billets à 50 $', r.json);
const orderId = r.json.order.id;
r = await cl('POST', `/api/orders/${orderId}/simulate`, { outcome: 'paid' });
const order = store.read().orders.find(o => o.id === orderId);
ok(order.status === 'paid' && /M-Pesa/.test(order.collectionAccount) && order.commissionUSD === 16 && order.organizerNetUSD === 184, 'paiement : compte d\'encaissement Mobile Money, commission (16 $, 8 %) et part organisateur (184 $) tracés sur la commande', { a: order.collectionAccount, c: order.commissionUSD, n: order.organizerNetUSD });
ok(!/811111111/.test(order.collectionAccount), 'trace : numéro de compte masqué (4 derniers chiffres)');
r = await admin('GET', '/api/state');
let t = r.json.treasury;
ok(t.test.collectedUSD === 200 && t.collectedUSD === 0, 'trésorerie : paiement simulé (MODE TEST) affiché à part, jamais compté', t);
r = await admin('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Guichet administration', quantity: 4 });
await store.write(d => { d.events.find(e => e.id === ev.id).eventDate = new Date(Date.now() - 86400_000).toISOString(); }); // concert passé
// 2.8.0 : reversement seulement après la clôture (fin signalée par l'organisateur, déclarée close par l'administrateur)
r = await orga.c('POST', '/api/payouts', { eventId: ev.id, amountUSD: 60 });
ok(r.status === 409 && /clôture/.test(r.json.error), 'avant la clôture de l\'événement : aucune demande de reversement', r.json);
await closeForPayout(admin, orga.c, ev.id);
ok(mails.some(m => m.to === 'lumiere@ex.cd' && /clos/.test(m.subject)), 'événement clos : e-mail à l\'organisateur (reversement possible)');
mails.length = 0;
r = await admin('GET', '/api/state');
t = r.json.treasury;
ok(t.collectedUSD === 200 && t.cash.collectedUSD === 200 && t.commissionUSD === 16 && t.organizersShareUSD === 184 && t.commissionToTransferUSD === 16 && t.expectedCollectionBalanceUSD === 200, 'trésorerie : 200 $ encaissés (guichet administration), 16 $ de commission (8 %) à virer, 184 $ dus à l\'organisateur', t);
r = await orga.c('GET', '/api/state');
ok(r.json.settings && !('momoAccounts' in r.json.settings) && !('collectionOperator' in r.json.settings) && !r.json.treasury, 'organisateur : ne voit ni les comptes Mobile Money ni la trésorerie de l\'entreprise');

// --- Demande de reversement : non modifiable, e-mail au service financier ----------------------------------
r = await orga.c('POST', '/api/payouts', { eventId: ev.id, amountUSD: 60 });
ok(r.status === 200 && r.json.result.status === 'pending' && /^REV-\d{4}-\d{5}$/.test(r.json.result.reference), 'demande de reversement : référence REV et étape 1 (Chef d\'entreprise)', r.json.result);
const pay = r.json.result;
ok(mails.length === 1 && mails[0].to === TEAM.finance.email && mails[0].subject.includes(pay.reference) && !mails[0].text.includes('815550199'), 'e-mail au service financier (numéro de compte masqué dans le message)', mails[0]);
ok(store.read().payouts[0].financeNotified?.status === 'envoyé', 'envoi de l\'e-mail noté sur la demande');
for (const [m, url, b] of [['PATCH', `/api/payouts/${pay.id}`, { status: 'approved' }], ['PATCH', `/api/payouts/${pay.id}`, { status: 'completed', reference: 'X' }], ['POST', `/api/payouts/${pay.id}/amend`, { amountUSD: 90, reason: 'je change' }], ['PUT', `/api/payouts/${pay.id}`, { amountUSD: 90 }], ['DELETE', `/api/payouts/${pay.id}`]]) {
  r = await orga.c(m, url, b);
  ok([403, 404, 405].includes(r.status), `organisateur : ${m} sur sa demande refusé [${r.status}] (modification par e-mail seulement)`);
}
ok(store.read().payouts[0].amountUSD === 60, 'la demande reste inchangée');

// --- Circuit : Chef d'entreprise → Responsable commercial → administrateur (validation finale) → Admin financier
r = await admin('PATCH', `/api/payouts/${pay.id}`, { status: 'approved' });
ok(r.status === 409 && /Chef d'entreprise/.test(r.json.error), 'administrateur avant les deux confirmations : refusé (sa validation est la dernière)', r.json);
r = await team.commercial('PATCH', `/api/payouts/${pay.id}`, { status: 'approved' });
ok(r.status === 409 && /Chef d'entreprise/.test(r.json.error), 'Responsable commercial avant le Chef d\'entreprise : refusé', r.json);
r = await team.finance('PATCH', `/api/payouts/${pay.id}`, { status: 'completed', reference: 'TROP-TOT' });
ok(r.status === 409, 'Admin financier avant les deux confirmations : refusé');
r = await team.ceo('PATCH', `/api/payouts/${pay.id}`, { status: 'completed', reference: 'X' });
ok(r.status === 400, 'Chef d\'entreprise : ne fait pas le transfert (confirme seulement)');
r = await team.ceo('PATCH', `/api/payouts/${pay.id}`, { status: 'approved' });
ok(r.status === 200 && r.json.result.status === 'ceo_approved', 'étape 1 : Chef d\'entreprise confirme');
r = await team.ceo('PATCH', `/api/payouts/${pay.id}`, { status: 'approved' });
ok(r.status === 409, 'étape 1 : pas de double confirmation');
r = await team.commercial('PATCH', `/api/payouts/${pay.id}`, { status: 'approved' });
ok(r.status === 200 && r.json.result.status === 'commercial_approved', 'étape 2 : Responsable commercial confirme');
r = await team.finance('PATCH', `/api/payouts/${pay.id}`, { status: 'completed', reference: 'TROP-TOT-2' });
ok(r.status === 409 && /administrateur/.test(r.json.error), 'Admin financier avant la validation finale de l\'administrateur : refusé', r.json);
r = await admin('PATCH', `/api/payouts/${pay.id}`, { status: 'completed', reference: 'ADMIN-1' });
ok(r.status === 400, 'administrateur : valide, mais ne fait pas le transfert');
mails.length = 0;
r = await admin('PATCH', `/api/payouts/${pay.id}`, { status: 'approved' });
ok(r.status === 200 && r.json.result.status === 'admin_approved', 'étape 3 : validation finale de l\'administrateur');
ok(mails.some(m => m.to === TEAM.finance.email && /à payer/.test(m.subject)), 'e-mail aux Admins financiers : demande validée, transfert à effectuer', mails.map(m => m.subject));
r = await team.finance('PATCH', `/api/payouts/${pay.id}`, { status: 'completed', reference: 'TROP-TOT-ESPECES' });
ok(r.status === 409 && /pas encore versées/.test(r.json.error), 'étape 4 : espèces du guichet pas encore versées sur le compte Mobile Money, transfert refusé (2.9.0)', r.json);
r = await team.finance('POST', '/api/deposits', { eventId: ev.id, amountUSD: 200, reference: 'RAW-BORD-0001' });
ok(r.status === 200, 'dépôt des 200 $ d\'espèces du guichet enregistré');
r = await team.finance('PATCH', `/api/payouts/${pay.id}`, { status: 'approved' });
ok(r.status === 400, 'étape 4 : la référence du transfert est obligatoire');
r = await team.finance('PATCH', `/api/payouts/${pay.id}`, { status: 'completed', reference: 'RAW-TRF-2026-0001' });
let done = store.read().payouts.find(p => p.id === pay.id);
ok(r.status === 200 && done.status === 'completed' && done.approvals.length === 4 && new Set(done.approvals.map(a => a.byId)).size === 4 && done.approvals[2].role === 'admin' && /M-Pesa/.test(done.paidFrom), 'étape 4 : Admin financier transfère depuis le compte d\'encaissement ; quatre personnes distinctes tracées', done.approvals.map(a => a.role));
r = await team.finance('POST', `/api/payouts/${pay.id}/amend`, { amountUSD: 10, reason: 'Trop tard pour modifier' });
ok(r.status === 409, 'reversement payé : plus modifiable');

// --- Refus motivé --------------------------------------------------------------------------------------------
r = await orga.c('POST', '/api/payouts', { eventId: ev.id, amountUSD: 40 });
const pay2 = r.json.result;
r = await team.ceo('PATCH', `/api/payouts/${pay2.id}`, { status: 'rejected' });
ok(r.status === 400, 'refus sans motif : refusé');
r = await team.ceo('PATCH', `/api/payouts/${pay2.id}`, { status: 'rejected', reason: 'Événement pas encore eu lieu, attendre le bilan' });
ok(r.status === 200 && r.json.result.status === 'rejected', 'Chef d\'entreprise : refus motivé à l\'étape 1');
r = await admin('GET', '/api/state');
ok(r.json.balances[ev.id] === 124, 'refus : le montant revient au solde reversable (184 − 60 = 124 $)', r.json.balances[ev.id]);

// --- Modification par l'Admin financier seulement, circuit relancé ------------------------------------------
r = await orga.c('POST', '/api/payouts', { eventId: ev.id, amountUSD: 100 });
const pay3 = r.json.result;
await team.ceo('PATCH', `/api/payouts/${pay3.id}`, { status: 'approved' });
r = await team.ceo('POST', `/api/payouts/${pay3.id}/amend`, { amountUSD: 80, reason: 'demande écrite' });
ok(r.status === 403, 'modification : refusée au Chef d\'entreprise');
r = await team.finance('POST', `/api/payouts/${pay3.id}/amend`, { amountUSD: 80 });
ok(r.status === 400, 'modification : motif obligatoire');
r = await team.finance('POST', `/api/payouts/${pay3.id}/amend`, { amountUSD: 500, reason: 'E-mail de l\'organisateur du 14/10' });
ok(r.status === 409, 'modification : pas au-delà du solde');
r = await team.finance('POST', `/api/payouts/${pay3.id}/amend`, { amountUSD: 80, reason: 'E-mail de l\'organisateur du 14/10' });
let p3 = store.read().payouts.find(p => p.id === pay3.id);
ok(r.status === 200 && p3.amountUSD === 80 && p3.status === 'pending' && p3.approvals.length === 0 && p3.amendments[0].before.amountUSD === 100, 'Admin financier : montant corrigé (100 → 80 $), circuit relancé à l\'étape 1, avant/après conservés', p3.amendments);
r = await approveAll(team, pay3.id, 'RAW-TRF-2026-0002');
ok(r.status === 409 && /modifié cette demande/.test(r.json.error), 'l\'Admin financier qui a modifié la demande n\'effectue pas le transfert (2.9.0)', r.json);
const fin3 = await secondFinance(admin, mk, team, 'admin.finance3');
r = await fin3('PATCH', `/api/payouts/${pay3.id}`, { status: 'completed', reference: 'RAW-TRF-2026-0002' });
ok(r.status === 200 && store.read().payouts.find(p => p.id === pay3.id).status === 'completed', 'demande modifiée : de nouveau tout le circuit, puis payée par un autre Admin financier');
await admin('PATCH', `/api/users/${store.read().users.find(x => x.login === 'admin.finance3').id}`, { active: false });

// --- 2.9.0 : la destination ne devient jamais un compte saisi à la main ------------------------------------
r = await orga.c('POST', '/api/payouts', { eventId: ev.id, amountUSD: 5 });
const payD = r.json.result;
r = await team.finance('POST', `/api/payouts/${payD.id}/amend`, { destinationAccount: 'Airtel Money +243990000000 — Inconnu', reason: 'Demande reçue par téléphone' });
ok(r.status === 409 && /coordonnées vérifiées/.test(r.json.error), 'modification vers un compte saisi à la main : refusée (seules les coordonnées vérifiées du bénéficiaire)', r.json);
await team.ceo('PATCH', `/api/payouts/${payD.id}`, { status: 'rejected', reason: 'Test destination' });

// --- Falsification directe de la base ----------------------------------------------------------------------
r = await partner.c('GET', '/api/state');
r = await orga.c('POST', '/api/payouts', { eventId: ev.id, amountUSD: 20 });
const pay4 = r.json.result;
await store.write(d => { d.payouts.find(p => p.id === pay4.id).destinationAccount = 'Orange Money +243899999999 — Pirate'; });
r = await team.ceo('PATCH', `/api/payouts/${pay4.id}`, { status: 'approved' });
ok(r.status === 409 && /intégrité/.test(r.json.error), 'compte de destination changé dans la base : circuit bloqué dès l\'étape 1');
r = await team.ceo('PATCH', `/api/payouts/${pay4.id}`, { status: 'rejected', reason: 'Falsification détectée' });
ok(r.status === 200, 'demande falsifiée : refusée');

// --- Une même personne ne cumule pas deux étapes -----------------------------------------------------------
r = await orga.c('POST', '/api/payouts', { eventId: ev.id, amountUSD: 10 });
const pay5 = r.json.result;
await team.ceo('PATCH', `/api/payouts/${pay5.id}`, { status: 'approved' });
const ceoUser = store.read().users.find(x => x.role === 'ceo');
r = await admin('POST', '/api/users', { role: 'ceo', name: 'Directeur Adjoint', login: 'ceo.adjoint' });
ok(r.status === 201 && r.json.temporaryPassword && store.read().users.find(x => x.login === 'ceo.adjoint').teamPending, 'administrateur : nouveau membre de l\'équipe créé « à confirmer » (2.7.0)');
const adjId = r.json.user.id;
const adj = mk();
await adj('POST', '/api/auth/login', { login: 'ceo.adjoint', password: r.json.temporaryPassword });
await adj('POST', '/api/auth/password', { currentPassword: r.json.temporaryPassword, newPassword: 'Adjoint-Gombe-2026x' });
r = await orga.c('POST', '/api/payouts', { eventId: ev.id, amountUSD: 1 });
const pay6 = r.json.result;
r = await adj('PATCH', `/api/payouts/${pay6.id}`, { status: 'approved' });
ok(r.status === 403 && /confirmé/.test(r.json.error), 'membre non confirmé : ne valide rien (l\'administrateur ne peut pas se fabriquer une équipe)');
r = await admin('POST', `/api/team/${adjId}`, { action: 'approve' });
ok(r.status === 403, 'confirmation d\'un membre : refusée à l\'administrateur');
r = await adj('POST', `/api/team/${adjId}`, { action: 'approve' });
ok(r.status === 403, 'un membre non confirmé ne se confirme pas lui-même');
r = await team.finance('POST', `/api/team/${adjId}`, { action: 'approve' });
ok(r.status === 200 && !store.read().users.find(x => x.id === adjId).teamPending, 'confirmé par un autre membre de l\'équipe (Admin financier)');
r = await adj('PATCH', `/api/payouts/${pay6.id}`, { status: 'rejected', reason: 'Test adjoint' });
ok(r.status === 200, 'membre confirmé : peut agir à son étape');
r = await admin('PATCH', `/api/users/${ceoUser.id}`, { resetPassword: true });
ok(r.status === 403 && /autre membre/.test(r.json.error), 'administrateur : ne réinitialise pas le mot de passe d\'un membre de l\'équipe (il pourrait se connecter à sa place)');
r = await admin('PATCH', `/api/users/${ceoUser.id}`, { role: 'commercial', region: 'Kinshasa' });
ok(r.status === 403, 'administrateur : ne change pas le rôle d\'un membre de l\'équipe');
mails.length = 0;
r = await team.commercial('POST', `/api/team/${adjId}`, { action: 'resetPassword' });
ok(r.status === 200 && (r.json.temporaryPassword || r.json.sentTo) && store.read().users.find(x => x.id === adjId).teamPending?.byId, 'réinitialisation par un autre membre : possible, tracée, et le compte repasse « à confirmer » (2.9.0)', r.json);
ok(mails.some(m => m.to === TEAM.finance.email && /Réinitialisation d'un compte d'équipe/.test(m.subject)), 'les autres membres sont prévenus par e-mail de la réinitialisation');
const adj2 = mk();
await adj2('POST', '/api/auth/login', { login: 'ceo.adjoint', password: r.json.temporaryPassword });
r = await team.commercial('POST', `/api/team/${adjId}`, { action: 'approve' });
ok(r.status === 409, 'l\'auteur de la réinitialisation ne peut pas reconfirmer le compte (il pourrait s\'en servir pour valider deux étapes)');
r = await team.finance('POST', `/api/team/${adjId}`, { action: 'approve' });
ok(r.status === 200, 'compte reconfirmé par un troisième membre (Admin financier)');
// Rôle changé directement dans la base : la même personne ne valide toujours pas deux étapes.
await store.write(d => { d.users.find(x => x.id === ceoUser.id).role = 'commercial'; });
r = await team.ceo('PATCH', `/api/payouts/${pay5.id}`, { status: 'approved' });
ok(r.status === 409 && /même personne/.test(r.json.error), 'Chef d\'entreprise passé Responsable commercial : ne peut pas valider l\'étape 2 de la même demande', r.json);
await store.write(d => { d.users.find(x => x.id === ceoUser.id).role = 'ceo'; });

// --- Chaîne des validations signée : étape sautée ou validateur remplacé dans la base ----------------------
r = await orga.c('POST', '/api/payouts', { eventId: ev.id, amountUSD: 2 });
const pay7 = r.json.result;
await store.write(d => { Object.assign(d.payouts.find(p => p.id === pay7.id), { status: 'admin_approved', approvals: [] }); });
r = await team.finance('PATCH', `/api/payouts/${pay7.id}`, { status: 'completed', reference: 'FRAUDE-1' });
ok(r.status === 409 && /validations précédentes/.test(r.json.error), 'étapes sautées dans la base (directement « à payer ») : paiement bloqué', r.json);
await store.write(d => { Object.assign(d.payouts.find(p => p.id === pay7.id), { status: 'pending' }); });
await team.ceo('PATCH', `/api/payouts/${pay7.id}`, { status: 'approved' });
await team.commercial('PATCH', `/api/payouts/${pay7.id}`, { status: 'approved' });
await store.write(d => { d.payouts.find(p => p.id === pay7.id).approvals[1].by = 'Quelqu\'un d\'autre'; d.payouts.find(p => p.id === pay7.id).approvals[1].at = '2026-01-01T00:00:00Z'; });
r = await admin('PATCH', `/api/payouts/${pay7.id}`, { status: 'approved' });
ok(r.status === 409 && /sceau de la validation 2/.test(r.json.error), 'validation 2 falsifiée dans la base (date ou validateur) : validation finale bloquée', r.json);
r = await admin('PATCH', `/api/payouts/${pay7.id}`, { status: 'rejected', reason: 'Chaîne falsifiée' });
ok(r.status === 200, 'demande à la chaîne falsifiée : refusée');

// --- Configuration conditionnée à l'équipe -----------------------------------------------------------------
const finUser = store.read().users.find(x => x.role === 'finance');
r = await admin('PATCH', `/api/users/${finUser.id}`, { active: false });
r = await orga.c('POST', '/api/payouts', { eventId: ev.id, amountUSD: 5 });
ok(r.status === 409 && /Configuration incomplète/.test(r.json.error), 'Admin financier désactivé : plus aucune demande de reversement possible', r.json);
r = await admin('POST', '/api/users', { role: 'organizer', name: 'Trop Tôt', login: 'trop.tot@ex.cd', documents: ['RCCM'] });
ok(r.status === 409, 'équipe incomplète : aucun nouvel organisateur');
await admin('PATCH', `/api/users/${finUser.id}`, { active: true });

// --- Virement des commissions ------------------------------------------------------------------------------
r = await team.ceo('POST', '/api/transfers', { amountUSD: 10, reference: 'VIR-1' });
ok(r.status === 403, 'virement des commissions : réservé à l\'Admin financier');
const fin2 = await relogin(mk, 'finance'); // session coupée par la désactivation
r = await fin2('POST', '/api/transfers', { amountUSD: 25, reference: 'VIR-COM-001' });
ok(r.status === 409, 'virement : pas plus que les commissions dues (16 $)', r);
r = await fin2('POST', '/api/transfers', { amountUSD: 16, reference: 'VIR-COM-001' });
ok(r.status === 200 && store.read().transfers[0].seal, 'virement des 16 $ de commission enregistré et scellé');
r = await fin2('GET', '/api/state');
t = r.json.treasury;
ok(t.commissionToTransferUSD === 0 && t.commissionTransferredUSD === 16 && t.paidOutUSD === 140 && t.expectedCollectionBalanceUSD === 44, 'trésorerie : 200 encaissés − 140 reversés − 16 de commissions virées = 44 $ attendus sur le compte d\'encaissement', t);

// --- Demande lancée par l'Admin financier pour un organisateur (2.8.0) ---------------------------------------
r = await fin2('POST', '/api/payouts', { eventId: ev.id, amountUSD: 15 });
ok(r.status === 409 && /deuxième Admin financier/.test(r.json.error), 'Admin financier seul en service : ne lance pas de demande (il ne pourrait pas la payer)', r.json);
r = await admin('POST', '/api/payouts', { eventId: ev.id, amountUSD: 15 });
ok(r.status === 403, 'administrateur : ne lance pas de demande (il donne la validation finale)');
const finB = await secondFinance(admin, mk, team);
mails.length = 0;
r = await fin2('POST', '/api/payouts', { eventId: ev.id, amountUSD: 15, destinationAccount: 'Orange Money +243899999999 — Pirate' });
const payF = r.json.result;
ok(r.status === 200 && payF.initiatedBy === 'finance' && payF.beneficiaryId === orga.id && /815550199/.test(payF.destinationAccount) && !/Pirate/.test(payF.destinationAccount), 'Admin financier : demande lancée pour l\'organisateur, vers ses coordonnées vérifiées (destination saisie ignorée)', payF);
ok(mails.some(m => m.to === 'lumiere@ex.cd' && /lancée pour vous/.test(m.subject)), 'e-mail à l\'organisateur : une demande a été lancée pour lui', mails.map(m => [m.to, m.subject]));
r = await orga.c('GET', '/api/state');
ok(r.json.payouts.some(p => p.id === payF.id), 'l\'organisateur voit la demande lancée pour lui');
const teamF = { ...team, finance: fin2 };
r = await approveAll(teamF, payF.id, 'SELF-PAY');
ok(r.status === 409 && /même personne|propre demande/.test(r.json.error), 'l\'Admin financier qui a lancé la demande ne la paie pas lui-même', r.json);
mails.length = 0;
r = await finB('PATCH', `/api/payouts/${payF.id}`, { status: 'completed', reference: 'RAW-TRF-2026-0099' });
ok(r.status === 200 && r.json.result.status === 'completed', 'payée par un autre Admin financier');
ok(mails.some(m => m.to === 'lumiere@ex.cd' && /payée/.test(m.subject)), 'e-mail au bénéficiaire (organisateur) : demande payée');

// --- Vues de l'équipe --------------------------------------------------------------------------------------
r = await team.commercial('GET', '/api/state');
ok(r.json.passes.length === 0 && r.json.orders.length === 0 && r.json.payouts.every(p => !/815550199/.test(p.destinationAccount)), 'Responsable commercial : ni billets ni acheteurs, comptes de destination masqués');
r = await fin2('GET', '/api/state');
ok(r.json.payouts.some(p => /815550199/.test(p.destinationAccount)), 'Admin financier : coordonnées complètes (il effectue le transfert)');
r = await team.ceo('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'X', venue: 'Y', eventDate: new Date().toISOString(), endsAt: new Date(Date.parse(new Date().toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 1, standardCap: 1 });
ok(r.status === 403, 'équipe : ne crée pas d\'événement');

srv.close();
console.log(`\n${passed} vérifications réussies (circuit des reversements).`);
