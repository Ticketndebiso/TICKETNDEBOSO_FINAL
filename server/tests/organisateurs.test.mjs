// Site public et organisateurs (v2.3) : tarifs, inscription organisateur, contrat et coordonnées de transfert
// obligatoires, validation par l'administrateur (comptes, coordonnées, événements), photos, messages de contact.
// Autonome : node server/tests/organisateurs.test.mjs
import http from 'node:http';
import { createApp } from '../app.mjs';
import { createMemoryStore } from '../store.mjs';
import { createPaymentProvider } from '../payments.mjs';
import { applyRetention, DEFAULT_DOCUMENTS_VERSION } from '../kolapass.mjs';
import { TEAM, createOrganizer, teamClients, closeForPayout } from './equipe.mjs';

let passed = 0;
const ok = (c, m, x) => { if (!c) { console.error(`✗ ${m}`, x !== undefined ? JSON.stringify(x).slice(0, 600) : ''); process.exit(1); } passed++; console.log(`✓ ${m}`); };
const listen = h => new Promise(r => { const s = http.createServer(h); s.listen(0, '127.0.0.1', () => r(s)); });
let ipN = 10;
function client(base, ip = `198.51.100.${ipN++}`) {
  let cookie = '';
  return async (method, url, body) => {
    const res = await fetch(base + url, {
      method,
      headers: { 'X-Requested-With': 'kolapass', 'X-Forwarded-For': ip, ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0];
    const type = res.headers.get('content-type') || '';
    return { status: res.status, type, json: type.includes('json') ? await res.json().catch(() => null) : null, bytes: type.startsWith('image/') ? Buffer.from(await res.arrayBuffer()) : null };
  };
}
// Plus petite image JPEG valide (1 × 1 pixel).
const JPEG = '/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=';

const store = createMemoryStore();
const srv = await listen(createApp({ store, setupCode: 'code', secureCookies: true, trustProxy: true, payment: createPaymentProvider({}) }));
const B = `http://127.0.0.1:${srv.address().port}`;
const admin = client(B);
let r = await admin('POST', '/api/setup', { setupCode: 'code', name: 'Admin', login: 'chef', password: 'Gombe-Kin-2026' , team: TEAM });
ok(r.status === 201, 'administrateur créé');
const team = await teamClients(() => client(B), r.json, admin);
const visitor = client(B);

// ----- Tarifs et documents publics -----
r = await visitor('GET', '/api/public/events');
const plans = r.json.brand.plans;
ok(plans.map(p => `${p.name}:${p.percent}`).join('|') === 'Concerts:12|Concerts Pro:22|Billetterie en ligne:8', 'onglet Tarifs : Concerts 12 %, Concerts Pro 22 %, Billetterie en ligne 8 %', plans);
ok(r.json.brand.partnerLevels.map(l => l.percent).join(',') === '8,7,5', 'niveaux de partenariat publiés (Bronze 8 %, Argent 7 %, Or 5 %)');
// Contrat et accord de partenariat : jamais publics.
r = await visitor('GET', '/api/public/documents');
ok(r.status === 404, 'documents : aucune adresse publique');
r = await visitor('GET', '/api/organizer/documents');
ok(r.status === 401, 'documents : refusés à un visiteur non connecté');
ok(!JSON.stringify((await visitor('GET', '/api/public/events')).json).includes('Contrat de prestation'), 'documents : absents du catalogue public');

// ----- Organisateur : plus d'inscription en ligne (2.6.0) ; compte ouvert par l'administrateur -----
r = await client(B)('POST', '/api/public/register', { accountType: 'organizer', name: 'Patrick Mbala', organizationName: 'Kin Events', phone: '0812000001', email: 'patrick@kinevents.cd', password: 'Kin-Events-2026', acceptPrivacy: true, eventType: 'concert-pro' });
ok(r.status === 403 && /Contactez-nous/.test(r.json.error), 'inscription en ligne d\'un organisateur fermée : renvoi vers « Nous contacter »', r.json);
r = await admin('POST', '/api/users', { role: 'organizer', name: 'Patrick Mbala', login: 'patrick@kinevents.cd', email: 'patrick@kinevents.cd', organizationName: 'Kin Events', onboarding: true });
ok(r.status === 400 && /documents/.test(r.json.error), 'admin : ouverture du compte refusée tant que les documents ne sont pas vérifiés');
r = await admin('POST', '/api/users', { role: 'organizer', name: 'Patrick Mbala', login: 'patrick@kinevents.cd', email: 'patrick@kinevents.cd', phone: '0812000001', organizationName: 'Kin Events', onboarding: true, documents: ['Pièce d\'identité', 'RCCM', 'Contrat de location de la salle'] });
ok(r.status === 201 && r.json.temporaryPassword, 'admin : compte organisateur ouvert après vérification des documents');
const tempPw = r.json.temporaryPassword;
await admin('PATCH', `/api/organizers/${r.json.user.id}`, { status: 'pending' }); // validé plus loin, avec sa formule
r = await client(B)('POST', '/api/public/register', { accountType: 'organizer', name: 'Autre', organizationName: 'XY Events', phone: '0812000002', email: 'patrick@kinevents.cd', password: 'Kin-Events-2026', acceptPrivacy: true, eventType: 'online' });
ok(r.status === 403, 'aucune autre voie d\'inscription organisateur');
const orga = client(B);
r = await orga('POST', '/api/auth/login', { login: 'PATRICK@kinevents.cd', password: tempPw });
ok(r.status === 200 && r.json.user.mustChangePassword, 'connexion de l\'organisateur avec son e-mail et le mot de passe provisoire remis par l\'administrateur');
r = await orga('POST', '/api/auth/password', { currentPassword: tempPw, newPassword: 'Kin-Events-2026' });
const me = r.json?.user;
ok(r.status === 200 && me.role === 'organizer' && me.login === 'patrick@kinevents.cd' && me.organizerStatus === 'pending' && me.mustOnboard === true && !me.plan, 'organisateur : compte en attente, écran d\'accueil obligatoire (contrat, coordonnées)', r.json);

// ----- Écran d'accueil obligatoire -----
r = await orga('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'X', venue: 'Y', eventDate: '2027-01-01', endsAt: new Date(Date.parse('2027-01-01') + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: 10 });
ok(r.status === 403 && r.json.needOnboarding, 'avant le contrat : création d\'événement refusée');
r = await orga('GET', '/api/state');
ok(r.status === 403 && r.json.needOnboarding, 'avant le contrat : aucune donnée accessible');
r = await orga('GET', '/api/organizer/documents');
ok(r.status === 200 && r.json.version === DEFAULT_DOCUMENTS_VERSION && /^# Contrat de prestation de billetterie/.test(r.json.contract) && /^# Accord de partenariat/.test(r.json.partnership) && r.json.custom === false, 'organisateur connecté (même avant l\'acceptation) : reçoit le contrat et l\'accord à lire');
r = await orga('POST', '/api/organizer/documents', { version: 'autre', contract: true, partnership: true });
ok(r.status === 409, 'acceptation d\'une version périmée refusée');
r = await orga('POST', '/api/organizer/documents', { version: DEFAULT_DOCUMENTS_VERSION, contract: true, partnership: false });
ok(r.status === 400, 'les deux documents doivent être acceptés');
r = await orga('POST', '/api/organizer/documents', { version: DEFAULT_DOCUMENTS_VERSION, contract: true, partnership: true });
ok(r.status === 200 && r.json.user.onboarding.documentsAccepted && r.json.user.mustOnboard, 'contrat et partenariat acceptés (coordonnées encore à remplir)');
ok(store.read().audit.some(a => a.action === 'Contrat accepté'), 'acceptation enregistrée dans le journal d\'audit');
r = await orga('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'M-Pesa', accountNumber: '12', accountName: 'Patrick Mbala' });
ok(r.status === 400, 'coordonnées : numéro invalide refusé');
r = await orga('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'M-Pesa', accountNumber: '0812000001', accountName: 'Patrick Mbala' });
ok(r.status === 200 && r.json.user.mustOnboard === false && r.json.user.payoutInfo.accountNumber === '243812000001' && !r.json.user.payoutInfo.verifiedAt, 'coordonnées de transfert enregistrées (à vérifier par l\'administrateur)');

// ----- Événement : préparé avant la validation du compte ; formule fixée par l'administrateur -----
r = await orga('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Concert Fleuve', venue: 'Stade des Martyrs', city: 'Kinshasa', eventDate: new Date(Date.now() + 20 * 86400_000).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 20 * 86400_000).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 20, standardCap: 100, vipPriceUSD: 0, vipCap: 0, vvipPriceUSD: 0, vvipCap: 0, plan: 'online', commissionRatePercent: 1 });
const ev = r.json.result;
ok(r.status === 200 && ev.approval === 'pending' && !ev.plan && ev.commissionRatePercent !== 1, 'compte pas encore validé : événement préparé, formule et taux demandés par l\'organisateur ignorés', ev);
r = await visitor('GET', '/api/public/events');
ok(!r.json.events.some(e => e.id === ev.id), 'événement d\'un compte non validé absent de la billetterie publique');
r = await orga('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'X' });
ok(r.status === 409, 'vente au guichet impossible avant la validation du compte');
r = await orga('POST', '/api/batches', { eventId: ev.id, tierName: 'Standard', startNumber: 1, endNumber: 5 });
ok(r.status === 409, 'plages impossibles avant la validation du compte');
r = await orga('PATCH', `/api/events/${ev.id}`, { plan: 'online' });
ok(r.status === 403 && /administrateur/.test(r.json.error), 'l\'organisateur ne choisit jamais la formule (commission)');

const orgaId = me.id;
r = await admin('PATCH', `/api/organizers/${orgaId}`, { status: 'approved' });
ok(r.status === 400 && /formule/.test(r.json.error), 'admin : validation du compte impossible sans choisir la formule');
r = await admin('PATCH', `/api/organizers/${orgaId}`, { status: 'approved', plan: 'concert-pro' });
ok(r.status === 200 && r.json.user.organizerStatus === 'approved' && r.json.user.plan === 'concert-pro', 'admin : compte validé avec la formule Concerts Pro (type demandé)');
const evNow = store.read().events.find(e => e.id === ev.id);
ok(evNow.approval === 'approved' && evNow.plan === 'concert-pro' && evNow.commissionRatePercent === 22, 'à la validation du compte, l\'événement préparé est publié avec la commission de la formule (22 %)');
r = await visitor('GET', '/api/public/events');
ok(r.json.events.some(e => e.id === ev.id && e.imageUrl === null), 'événement visible sur la billetterie publique');
r = await orga('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Afterwork Gombe', venue: 'Salle Kin', eventDate: new Date(Date.now() + 25 * 86400_000).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 25 * 86400_000).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 15, standardCap: 50, plan: 'online', commissionRatePercent: 0 });
ok(r.status === 200 && r.json.result.approval === 'approved' && r.json.result.plan === 'concert-pro' && r.json.result.commissionRatePercent === 22, 'compte validé : nouvel événement publié SANS validation, avec la commission fixée par l\'admin (formule et taux demandés ignorés)', r.json.result);
r = await visitor('GET', '/api/public/events');
ok(r.json.events.some(e => e.title === 'Afterwork Gombe'), 'nouvel événement aussitôt sur la billetterie publique');
r = await orga('POST', '/api/passes/sell', { eventId: ev.id, tierName: 'Standard', holderName: 'Guichet' });
ok(r.status === 200, 'vente au guichet possible');
r = await orga('PATCH', `/api/events/${ev.id}`, { title: 'Concert Fleuve — 2e édition' });
ok(r.status === 200 && r.json.result.approval === 'approved', 'l\'organisateur modifie son événement librement (toujours publié)');
r = await admin('PATCH', `/api/events/${ev.id}`, { plan: 'online' });
ok(r.status === 200 && r.json.result.commissionRatePercent === 8, 'admin : peut changer la formule d\'un événement');
await admin('PATCH', `/api/events/${ev.id}`, { plan: 'concert-pro' });
r = await admin('POST', `/api/events/${ev.id}/approval`, { decision: 'rejected' });
ok(r.status === 400, 'admin : retrait d\'un événement sans motif impossible');

// ----- Photo de l'événement -----
r = await orga('PUT', `/api/events/${ev.id}/image`, { dataUrl: 'data:image/png;base64,AAAA' });
ok(r.status === 400, 'photo : fichier qui n\'est pas une image refusé');
r = await orga('PUT', `/api/events/${ev.id}/image`, { dataUrl: `data:image/jpeg;base64,${JPEG}` });
ok(r.status === 200 && r.json.result.imageId, 'photo de l\'événement enregistrée');
const imgId = r.json.result.imageId;
r = await visitor('GET', '/api/public/events');
const pub = r.json.events.find(e => e.id === ev.id);
ok(pub.imageUrl === `/api/public/media/${imgId}`, 'billetterie : l\'événement porte sa photo');
r = await visitor('GET', pub.imageUrl);
ok(r.status === 200 && r.type === 'image/jpeg' && r.bytes.equals(Buffer.from(JPEG, 'base64')), 'photo servie telle quelle (image/jpeg)');
ok(!JSON.stringify((await admin('GET', '/api/state')).json).includes(JPEG.slice(0, 40)), 'la photo n\'alourdit pas l\'état envoyé aux postes');
const { c: other, id: otherId } = await createOrganizer(admin, () => client(B), { name: 'Autre Orga', organizationName: 'Autre', phone: '0812000003', email: 'autre@orga.cd' });
await admin('PATCH', `/api/organizers/${otherId}`, { status: 'pending' });
ok(true, 'second organisateur ouvert par l\'administrateur');
await other('POST', '/api/organizer/documents', { version: DEFAULT_DOCUMENTS_VERSION, contract: true, partnership: true });
await other('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'Airtel Money', accountNumber: '0991234567', accountName: 'Autre SARL' });
r = await other('PUT', `/api/events/${ev.id}/image`, { dataUrl: `data:image/jpeg;base64,${JPEG}` });
ok(r.status === 403, 'un autre organisateur ne peut pas changer la photo', r);
// Photo jointe dès la création (facultative) : avec, sans, et refusée sans rien créer.
const futur = () => new Date(Date.now() + 12 * 86400_000).toISOString();
let nEvents = (await admin('GET', '/api/state')).json.events.length;
r = await orga('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Avec photo', venue: 'Salle', eventDate: futur(), endsAt: new Date(Date.parse(futur()) + 4 * 3600_000).toISOString(), standardPriceUSD: 5, standardCap: 10, imageDataUrl: `data:image/jpeg;base64,${JPEG}` });
ok(r.status === 200 && r.json.result.imageId, 'création avec photo jointe : photo enregistrée en même temps');
r = await visitor('GET', '/api/public/events');
ok(r.json.events.find(e => e.title === 'Avec photo')?.imageUrl?.startsWith('/api/public/media/img-'), 'billetterie : la photo jointe à la création est affichée');
r = await orga('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Sans photo', venue: 'Salle', eventDate: futur(), endsAt: new Date(Date.parse(futur()) + 4 * 3600_000).toISOString(), standardPriceUSD: 5, standardCap: 10 });
ok(r.status === 200 && !r.json.result.imageId, 'création sans photo : toujours possible (photo facultative)');
nEvents = (await admin('GET', '/api/state')).json.events.length;
r = await orga('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Photo piégée', venue: 'Salle', eventDate: futur(), endsAt: new Date(Date.parse(futur()) + 4 * 3600_000).toISOString(), standardPriceUSD: 5, standardCap: 10, imageDataUrl: 'data:image/png;base64,' + Buffer.from('<html><script>alert(1)</script>').toString('base64') });
ok(r.status === 400 && (await admin('GET', '/api/state')).json.events.length === nEvents, 'photo invalide à la création : refusée, et aucun événement créé');
r = await orga('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Photo SVG', venue: 'Salle', eventDate: futur(), endsAt: new Date(Date.parse(futur()) + 4 * 3600_000).toISOString(), standardPriceUSD: 5, standardCap: 10, imageDataUrl: 'data:image/svg+xml;base64,' + Buffer.from('<svg onload=alert(1)>').toString('base64') });
ok(r.status === 400, 'photo SVG à la création : refusée');
r = await other('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Autre', venue: 'Y', eventDate: new Date(Date.now() + 9 * 86400_000).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 9 * 86400_000).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 5, standardCap: 10 });
ok(r.status === 200 && r.json.result.approval === 'pending', 'organisateur non validé : peut préparer un événement (publié à la validation du compte)');

// ----- Reversements : uniquement vers les coordonnées vérifiées -----
await store.write(d => { d.passes.filter(p => p.eventId === ev.id).forEach(p => { p.onlineSale = true; }); });
await closeForPayout(admin, orga, ev.id); // 2.8.0 : reversement après clôture
r = await orga('POST', '/api/payouts', { eventId: ev.id, amountUSD: 5, destinationAccount: 'COMPTE-PIRATE' });
ok(r.status === 409 && /vérification/.test(r.json.error), 'reversement refusé tant que les coordonnées ne sont pas vérifiées');
r = await admin('POST', `/api/organizers/${orgaId}/verify-payout`, {});
ok(r.status === 403, 'administrateur : ne vérifie plus les coordonnées de transfert (Admin financier seulement)');
r = await team.finance('POST', `/api/organizers/${orgaId}/verify-payout`, {});
ok(r.status === 200 && r.json.user.payoutInfo.verifiedAt, 'Admin financier : coordonnées de transfert vérifiées');
r = await orga('POST', '/api/payouts', { eventId: ev.id, amountUSD: 5, destinationAccount: 'COMPTE-PIRATE', paymentRail: 'Wave' });
ok(r.status === 200 && r.json.result.destinationAccount === 'M-Pesa +243812000001 — Patrick Mbala' && r.json.result.paymentRail === 'M-Pesa', 'reversement envoyé vers les coordonnées vérifiées (destination saisie ignorée)', r.json.result);
await store.write(d => { for (const s of d.sessions) s.confirmedAt = 0; });
r = await orga('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'Airtel Money', accountNumber: '0990000000', accountName: 'Inconnu' });
ok(r.status === 403 && r.json.needConfirm, 'changer des coordonnées déjà enregistrées demande de confirmer son identité');
await orga('POST', '/api/auth/confirm', { password: 'Kin-Events-2026' });
r = await orga('PUT', '/api/organizer/payout', { method: 'mobile', operator: 'Airtel Money', accountNumber: '0990000000', accountName: 'Patrick Mbala' });
ok(r.status === 200 && !r.json.user.payoutInfo.verifiedAt, 'nouvelles coordonnées : vérification de l\'administrateur à refaire');
r = await orga('POST', '/api/payouts', { eventId: ev.id, amountUSD: 1 });
ok(r.status === 409, 'reversement de nouveau bloqué jusqu\'à la vérification');
ok(store.read().audit.some(a => a.action === 'Coordonnées de transfert modifiées' && /M-Pesa.*→.*Airtel/.test(a.details)), 'changement de coordonnées tracé (ancienne → nouvelle)');

// ----- Suspension -----
r = await admin('POST', '/api/auth/confirm', { password: 'Gombe-Kin-2026' });
ok(r.status === 200, 'admin : identité confirmée avant les décisions sensibles');
r = await admin('PATCH', `/api/organizers/${orgaId}`, { status: 'suspended' });
ok(r.status === 400, 'suspension sans motif impossible', r);
r = await admin('PATCH', `/api/organizers/${orgaId}`, { status: 'suspended', reason: 'Plainte d\'acheteurs' });
ok(r.status === 200, 'admin : organisateur suspendu');
r = await visitor('GET', '/api/public/events');
ok(!r.json.events.some(e => e.id === ev.id), 'organisateur suspendu : ses événements quittent la billetterie');
r = await orga('GET', '/api/auth/me');
ok(r.status === 401, 'organisateur suspendu : déconnecté');
const cli = client(B);
await cli('POST', '/api/public/register', { name: 'Marie', phone: '0815555555', password: 'Fleuve-2026-ok', acceptPrivacy: true });
r = await cli('POST', '/api/orders', { eventId: ev.id, tierName: 'Standard', quantity: 1, method: 'mobile' });
ok(r.status === 409, 'achat en ligne impossible pour un événement d\'organisateur suspendu');
r = await cli('GET', '/api/organizer/documents');
ok(r.status === 403, 'un client ne peut pas lire le contrat ni l\'accord de partenariat');
r = await cli('POST', '/api/organizer/documents', { version: DEFAULT_DOCUMENTS_VERSION, contract: true, partnership: true });
ok(r.status === 403, 'un client n\'a pas accès aux fonctions organisateur');

// ----- Nouvelle version des documents : à accepter de nouveau -----
await store.write(d => { for (const s of d.sessions) s.confirmedAt = Date.now(); });
r = await admin('PUT', '/api/documents', { contract: '# Contrat v2\n\nTexte final.' });
ok(r.status === 200 && r.json.documents.version !== DEFAULT_DOCUMENTS_VERSION && r.json.documents.contract.startsWith('# Contrat v2'), 'admin : nouvelle version du contrat publiée');
r = await other('GET', '/api/auth/me');
ok(r.json.user.mustOnboard === true && r.json.user.onboarding.documentsAccepted === false, 'organisateurs : nouvelle version à relire et accepter');
const docsNow = (await other('GET', '/api/organizer/documents')).json;
ok(docsNow.custom === true && docsNow.contract.startsWith('# Contrat v2') && /^# Accord de partenariat/.test(docsNow.partnership), 'nouvelle version servie (accord : modèle conservé)');
r = await other('POST', '/api/organizer/documents', { version: docsNow.version, contract: true, partnership: true });
ok(r.status === 200 && r.json.user.mustOnboard === false, 'nouvelle version acceptée : accès rétabli');

// ----- Tarifs et coordonnées publiques (administration) -----
r = await admin('PUT', '/api/settings', { plans: [{ id: 'concert', percent: 60 }] });
ok(r.status === 400, 'tarifs : commission au-delà de 50 % refusée');
r = await admin('PUT', '/api/settings', { plans: [{ id: 'concert', percent: 16, description: 'Nouvelle description.' }], contactEmail: 'contact@ticketndebiso.cd', whatsapp: '0812345678', contactAddress: 'Gombe, Kinshasa', contactHours: 'Lun–sam 8 h–19 h' });
ok(r.status === 200, 'admin : tarifs et coordonnées enregistrés');
r = await visitor('GET', '/api/public/events');
ok(r.json.brand.plans[0].percent === 16 && r.json.brand.plans[1].percent === 22 && r.json.brand.contactEmail === 'contact@ticketndebiso.cd' && r.json.brand.whatsapp === '0812345678', 'site public à jour (Concerts 16 %, Concerts Pro inchangé, contact)');
r = await admin('PUT', '/api/settings', { contactEmail: 'pas-un-email' });
ok(r.status === 400, 'e-mail de contact invalide refusé');

// ----- Nous contacter -----
const contact = client(B);
r = await contact('POST', '/api/public/contact', { name: 'Jean', message: 'Bonjour, je voudrais organiser un concert.' });
ok(r.status === 400, 'contact : e-mail ou téléphone obligatoire');
r = await contact('POST', '/api/public/contact', { name: 'Jean', email: 'jean@exemple.cd', topic: 'Organiser un événement', message: 'Bonjour, je voudrais organiser un concert.' });
ok(r.status === 201, 'contact : message envoyé');
r = await contact('POST', '/api/public/contact', { name: 'Robot', email: 'x@y.cd', message: 'Achetez nos produits miracles !!', website: 'http://spam' });
ok(r.status === 201 && store.read().messages.length === 1, 'contact : robot (champ piège) ignoré sans le lui dire');
for (let i = 0; i < 4; i++) await contact('POST', '/api/public/contact', { name: 'Jean', phone: '0812345678', message: `Message numéro ${i} pour test.` });
r = await contact('POST', '/api/public/contact', { name: 'Jean', phone: '0812345678', message: 'Un message de trop ici.' });
ok(r.status === 429, 'contact : 5 messages par heure et par adresse');
r = await admin('GET', '/api/state');
ok(r.json.messages.length === 5 && r.json.messages.some(m => m.topic === 'Organiser un événement'), 'admin : messages reçus dans l\'administration');
r = await other('GET', '/api/state');
ok(!('messages' in r.json) || !r.json.messages?.length, 'organisateur : ne voit pas les messages du site');
const msgId = store.read().messages[0].id;
r = await admin('PATCH', `/api/messages/${msgId}`, { handled: true });
ok(r.status === 200 && r.json.result.handled === true && r.json.result.handledBy === 'Admin', 'admin : message marqué comme traité');
const later = Date.now() + 25 * 30.5 * 86400_000;
await store.write(d => applyRetention(d, later));
ok(store.read().messages.length === 0, 'messages de contact supprimés après la durée de conservation');

// ----- Inscription client inchangée -----
r = await client(B)('POST', '/api/public/register', { name: 'Client Simple', phone: '0817777777', password: 'Client-2026-ok', acceptPrivacy: true });
ok(r.status === 201 && r.json.user.role === 'client' && r.json.user.login === '243817777777', 'inscription client inchangée (téléphone = identifiant)');

// ----- Organisateur créé par l'administrateur : fonctionnement habituel -----
r = await admin('POST', '/api/users', { name: 'Orga Maison', login: 'orga.maison', role: 'organizer' , documents: ['RCCM'] });
const maison = client(B);
await maison('POST', '/api/auth/login', { login: 'orga.maison', password: r.json.temporaryPassword });
r = await maison('POST', '/api/auth/password', { currentPassword: r.json.temporaryPassword, newPassword: 'Matonge-2026-ok' });
ok(r.status === 200 && !r.json.user.mustOnboard, 'organisateur créé par l\'admin : pas d\'écran d\'accueil (contrat signé hors ligne)');
const maisonId = store.read().users.find(u => u.login === 'orga.maison').id;
await admin('PATCH', `/api/organizers/${maisonId}`, { plan: 'concert' });
r = await maison('POST', '/api/events', { standardGates: ['Porte A', 'Porte B', 'Porte C', 'Porte D', 'Quai 1', 'Quai 2', 'A', 'B', 'Portique', 'Porte 1', 'Porte 2', 'Porte 3', 'Porte 4'], title: 'Gala', venue: 'Fleuve Congo Hôtel', eventDate: new Date(Date.now() + 9 * 86400_000).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 9 * 86400_000).toISOString()) + 4 * 3600_000).toISOString(), standardPriceUSD: 50, standardCap: 10, plan: 'online' });
ok(r.status === 200 && r.json.result.approval === 'approved' && r.json.result.plan === 'concert' && r.json.result.commissionRatePercent === 16, 'organisateur créé par l\'admin : publié d\'office, avec la formule que l\'admin lui a attribuée (Concerts, 16 %)', r.json.result);

srv.close();
console.log(`\n${passed} vérifications réussies (site public et organisateurs).`);
process.exit(0);
