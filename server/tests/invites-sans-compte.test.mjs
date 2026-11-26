// Invitations numériques SANS compte (2.13.0) : tout le monde peut créer son événement et ses invitations (6 modèles ou
// modèle personnalisé), à condition de payer 0,62 $ par QR code AVANT l'émission. Gestion par lien personnel secret.
// Autonome : TNB_VERIFY_TRACKING=1 node server/tests/invites-sans-compte.test.mjs
import { createPaymentProvider } from '../payments.mjs';
import { hostToken, purgeAbandonedGuests } from '../hotes.mjs';
import { bootApp, check, finish, newClient } from './qa-outils.mjs';

const sent = [];
const notifier = { mode: 'console', mailReady: false, sms: async (to, text) => { sent.push({ to, text }); }, mail: async () => {} };
const ctx = await bootApp({ payment: createPaymentProvider({}), notifier, baseUrl: 'https://tnb.test' });
const { store, B } = ctx;
const db = () => store.read();
const wait = ms => new Promise(r => setTimeout(r, ms));
const H = { 'content-type': 'application/json', 'x-requested-with': 'kolapass', origin: B };
const call = async (method, path, body, token) => {
  const r = await fetch(`${B}${path}`, { method, headers: { ...H, ...(token ? { 'x-host-token': token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) });
  let json = null; try { json = await r.json(); } catch { /* vide */ }
  return { status: r.status, json };
};
const ev = (over = {}) => ({ category: 'Mariage', title: 'Mariage de Jean et Marie', venue: 'Salle Royale', city: 'Kinshasa', eventDate: new Date(Date.now() + 20 * 86400_000).toISOString(), endsAt: new Date(Date.parse(new Date(Date.now() + 20 * 86400_000).toISOString()) + 4 * 3600_000).toISOString(), honorees: ['Jean', 'Marie'], ...over });
const start = (over = {}) => call('POST', '/api/public/invitations/start', { name: 'Papa Mukendi', phone: '0812345678', acceptPrivacy: true, event: ev(), ...over });

// ----- Démarrage sans compte -----
let r = await start({ acceptPrivacy: false });
check(r.status === 400, 'sans acceptation de la confidentialité : refusé');
r = await start({ phone: '123' });
check(r.status === 400, 'téléphone invalide : refusé');
r = await start({ name: '' });
check(r.status === 400, 'nom absent : refusé');
r = await start({ event: ev({ category: 'Concert' }) });
check(r.status === 400 && !db().users.some(u => u.guestHost), 'événement invalide : refusé, aucun compte invité créé');
r = await start();
check(r.status === 201 && r.json.token && r.json.eventId, 'création sans compte ni mot de passe : jeton personnel reçu', r.json);
const T = r.json.token; const EID = r.json.eventId;
const gu = db().users.find(u => u.guestHost);
check(gu && gu.role === 'client' && !gu.kyc && T === hostToken(db(), gu) && !JSON.stringify(db().users).includes(T.split('.')[1]), 'compte invité : jeton recalculable, jamais stocké en clair');
check(db().events.find(e => e.id === EID).ownerId === gu.id && !sent.length, 'événement rattaché ; aucun SMS avant paiement');

// ----- Connexion impossible avec ce compte -----
r = await call('POST', '/api/auth/login', { login: gu.login, password: 'x' });
check(r.status >= 400, 'le compte invité ne peut pas ouvrir de session');

// ----- Lien personnel : sécurité -----
check((await call('GET', '/api/host/me')).status === 401, 'sans session ni lien : refusé');
check((await call('GET', '/api/host/me', undefined, 'n.importe')).status === 401, 'lien inventé : refusé');
check((await call('GET', '/api/host/me', undefined, `${gu.id}.${'a'.repeat(32)}`)).status === 401, 'bonne identité, mauvaise signature : refusé');
check((await call('GET', '/api/host/me', undefined, `${T}x`)).status === 401, 'signature altérée : refusé');
const me = await call('GET', '/api/host/me', undefined, T);
check(me.status === 200 && me.json.guest === true && me.json.events.length === 1 && me.json.templates.length === 13 && me.json.priceUSD === 0.62, 'lien valide : espace de l\'organisateur (6 modèles, 0,62 $)', me.json);
const noCsrf = await fetch(`${B}/api/host/events/${EID}/cancel`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-host-token': T }, body: '{}' });
check(noCsrf.status === 403, 'écriture sans en-tête anti-CSRF : refusée');

// ----- Un autre organisateur ne voit pas cet événement -----
const r2 = await start({ name: 'Autre', phone: '0899999999', event: ev({ title: 'Autre fête', category: 'Fêtes' }) });
const T2 = r2.json.token;
check((await call('GET', `/api/host/events/${EID}/dashboard`, undefined, T2)).status === 404, 'le lien d\'un autre organisateur n\'ouvre pas mon événement');
check((await call('GET', `/api/host/events/${EID}/dashboard`, undefined, T)).status === 200, 'mon lien ouvre mon tableau de bord');

// ----- Payer avant l'émission : 0,62 $ par QR code -----
const order = { mode: 'group', template: 'mariage-royal', groups: [{ table: 'Famille Mukendi', members: [{ name: 'Papa Mukendi', phone: '0811111111' }, { name: 'Maman Mukendi', phone: '0822222222' }, { name: 'Tante Rose', phone: '0833333333' }] }, { table: 'Amis', members: [{ name: 'Paul', phone: '0844444444' }] }], payPhone: '0812345678' };
r = await call('POST', `/api/host/events/${EID}/orders`, order, T);
check(r.status === 201 && r.json.order.status === 'pending' && r.json.order.totalUSD === 2.48 && r.json.order.quantity === 4, '4 invitations × 0,62 $ = 2,48 $, en attente de paiement', r.json);
check(db().passes.filter(p => p.eventId === EID).length === 0 && !sent.length, 'rien n\'est émis ni envoyé avant paiement');
const oid = r.json.order.id;
check((await call('GET', `/api/orders/${oid}`, undefined, T2)).status === 404, 'la commande n\'est pas visible avec le lien d\'un autre');
r = await call('POST', `/api/orders/${oid}/simulate`, { outcome: 'failed' }, T);
check(r.json.order.status === 'failed' && db().passes.filter(p => p.eventId === EID).length === 0, 'paiement refusé : aucune invitation');
r = await call('POST', `/api/host/events/${EID}/orders`, order, T);
const oid2 = r.json.order.id;
r = await call('POST', `/api/orders/${oid2}/simulate`, { outcome: 'paid' }, T);
check(r.json.order.status === 'paid', 'paiement confirmé');
await wait(300);
const ps = db().passes.filter(p => p.eventId === EID);
check(ps.length === 4 && new Set(ps.map(p => p.qrPayload)).size === 4 && ps.every(p => p.hostInvitation), '4 invitations émises, un QR code distinct chacune');
const invSms = sent.filter(s => /rsvp\?c=/.test(s.text));
check(invSms.length === 4, 'un SMS de confirmation par invité', sent.map(s => s.text.slice(0, 40)));
const man = sent.filter(s => s.text.includes('/invitations?t='));
check(man.length === 1 && man[0].to === '+243812345678' && man[0].text.includes(T), 'SMS du lien de gestion envoyé au numéro de l\'organisateur seulement');
const dash = await call('GET', `/api/host/events/${EID}/dashboard`, undefined, T);
check(dash.status === 200 && dash.json.totals.invitations === 4 && dash.json.groups.length === 2, 'tableau de bord sans compte : 4 invitations, 2 groupes');

// ----- Individuel + modèle personnalisé + actions -----
r = await call('PUT', `/api/host/events/${EID}/design`, { from: '#14532d', to: '#166534', accent: '#fde68a', text: '#ffffff', pattern: 'frame', font: 'serif', icon: '💍', heading: 'Notre grand jour', note: 'Tenue élégante' }, T);
check(r.status === 200, 'modèle personnalisé enregistré sans compte');
r = await call('POST', `/api/host/events/${EID}/orders`, { mode: 'individual', template: 'custom', guests: [{ name: 'Invité Seul', phone: '0855555555' }], payPhone: '0812345678' }, T);
check(r.status === 201 && r.json.order.totalUSD === 0.62, 'une invitation individuelle personnalisée : 0,62 $');
await call('POST', `/api/orders/${r.json.order.id}/simulate`, { outcome: 'paid' }, T);
const solo = db().passes.find(p => p.holderName === 'Invité Seul');
check(solo && solo.invitation.template === 'custom', 'invitation personnalisée émise après paiement');
r = await call('POST', `/api/host/invitations/${solo.id}/cancel`, {}, T);
check(r.status === 200, 'annuler une invitation avec le lien');
check((await call('POST', `/api/host/invitations/${ps[0].id}/cancel`, {}, T2)).status === 404, 'l\'autre organisateur ne peut pas annuler mes invitations');
check(sent.filter(s => s.text.includes('/invitations?t=')).length === 1, 'le lien n\'est pas renvoyé à chaque paiement');

// ----- KYC facultatif pour un compte inscrit -----
const reg = await newClient(B);
await store.write(d => { for (const u of d.users) if (u.verifyRequired) u.verifyRequired = []; });
const withCookie = reg;
r = await withCookie('POST', '/api/host/events', ev({ title: 'Fête inscrit', category: 'Fêtes', honorees: [] }));
check(r.status === 201, 'un compte inscrit crée aussi son événement SANS KYC', r.json);

// ----- Lien perdu -----
sent.length = 0;
r = await call('POST', '/api/public/invitations/lien', { phone: '0812345678' });
await wait(300);
check(r.status === 200 && sent.length === 1 && sent[0].to === '+243812345678' && sent[0].text.includes(T), 'lien perdu : renvoyé par SMS au seul numéro de l\'organisateur');
r = await call('POST', '/api/public/invitations/lien', { phone: '0812345678' });
await wait(200);
check(sent.length === 1, 'lien perdu : un seul envoi par 10 minutes');
const unk = await call('POST', '/api/public/invitations/lien', { phone: '0866666666' });
check(unk.status === 200 && unk.json.message === r.json.message && sent.length === 1, 'numéro inconnu : même réponse, aucun SMS (pas d\'énumération)');

// ----- Limites et nettoyage -----
for (let i = 0; i < 3; i++) await start({ name: 'Spam', phone: '0866666666' });
r = await start({ name: 'Spam', phone: '0866666666' });
check(r.status === 429, 'au plus 3 événements non payés par numéro');
const before = db().users.filter(u => u.guestHost).length;
await store.write(d => { for (const u of d.users.filter(x => x.guestHost && x.phone === '+243866666666')) u.createdAt = new Date(Date.now() - 2 * 86400_000).toISOString(); });
const n = await store.write(d => purgeAbandonedGuests(d));
check(n === 3 && db().users.filter(u => u.guestHost).length === before - 3 && db().events.every(e => !e.ownerId || db().users.some(u => u.id === e.ownerId)), 'événements jamais payés depuis 24 h : supprimés (les payés restent)');
check(db().events.some(e => e.id === EID) && db().users.some(u => u.id === gu.id), 'l\'organisateur qui a payé n\'est jamais purgé');

finish('Invitations sans compte');
