// Invitations numériques payantes des hôtes (2.13.0) : compte (téléphone ou Google), KYC, événement, commande
// par groupe ou par individu à 0,62 $, QR codes distincts signés, SMS avec lien de confirmation, rappel,
// confirmation de présence, tableau de bord, argent. Autonome : TNB_VERIFY_TRACKING=1 node server/tests/invitations-hotes.test.mjs
import { createPaymentProvider } from '../payments.mjs';
import { verifyPassSignature } from '../auth.mjs';
import { bootApp, check, client, finish, newClient } from './qa-outils.mjs';

const sent = [];
const notifier = { mode: 'on', mailReady: false, sms: async (to, text) => { if (/^\+243999000FAIL/.test(to)) throw new Error('SMS KO'); sent.push({ to, text }); }, mail: async () => {} };
const googleVerify = async cred => {
  if (!String(cred).startsWith('google-ok:')) throw Object.assign(new Error('Jeton Google invalide.'), { status: 401 });
  const [, sub, email, name] = cred.split(':');
  return { sub, email, name };
};
const ctx = await bootApp({ payment: createPaymentProvider({}), notifier, googleVerify, baseUrl: 'https://tnb.test' });
const { admin, team, store, B } = ctx;
const db = () => store.read();
const days = n => new Date(Date.now() + n * 86400_000).toISOString();
// Petite image PNG valide (1×1).
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const kycBody = (over = {}) => ({ fullName: 'Jean Mukendi Tshala', idType: 'Passeport', idNumber: 'OB1234567', address: '12 avenue de la Paix, Gombe', phone: '0993000111', birthDate: '1985-06-15', idExpiry: '2032-01-01', docDataUrl: PNG, selfieDataUrl: PNG, ...over });
const eventBody = (over = {}) => ({ category: 'Mariage', title: 'Mariage de Jean et Marie', organizerName: 'Famille Mukendi', venue: 'Salle Fleur', city: 'Kinshasa', eventDate: days(10), endsAt: new Date(Date.parse(days(10)) + 4 * 3600_000).toISOString(), honorees: ['Jean', 'Marie'], imageDataUrl: PNG, ...over });
const ALLCHECKS = { identity: true, photo: true, selfie: true };
const pay = async (c, order, outcome = 'paid') => (await c('POST', `/api/orders/${order.id}/simulate`, { outcome })).json.order;
const wait = ms => new Promise(r => setTimeout(r, ms));
// Les comptes « téléphone » exigent un code SMS : on les marque vérifiés (ce n'est pas l'objet de ce test).
const verifyAll = () => store.write(d => { for (const u of d.users) if (u.verifyRequired) u.verifyRequired = []; });

// ----- Compte : Google -----
const g = client(B);
let r = await g('POST', '/api/public/google', { credential: 'mauvais' });
check(r.status === 401, 'Google : jeton invalide refusé');
r = await g('POST', '/api/public/google', { credential: 'google-ok:sub1:marie@gmail.com:Marie Kabila' });
check(r.status === 400, 'Google : politique de confidentialité à accepter à la création');
r = await g('POST', '/api/public/google', { credential: 'google-ok:sub1:marie@gmail.com:Marie Kabila', acceptPrivacy: true });
check(r.status === 201 && r.json.user.role === 'client' && !r.json.user.passwordHash, 'Google : compte client créé', r.json);
const gm = await g('GET', '/api/host/me');
check(gm.status === 200 && gm.json.kyc.status === 'none' && gm.json.categories.length === 5 && gm.json.priceUSD === 0.62, 'espace hôte : KYC « none », 5 catégories, 0,62 $', gm.json);
check(JSON.stringify(gm.json.categories) === JSON.stringify(['Mariage', 'Fêtes', 'Soirée de gala', 'Conférence', 'Réunion d\'affaires']), 'catégories : Mariage, Fêtes, Soirée de gala, Conférence, Réunion d\'affaires');
const g2 = client(B);
r = await g2('POST', '/api/public/google', { credential: 'google-ok:sub1:marie@gmail.com:Marie Kabila' });
check(r.status === 200 && r.json.user.id === (await g('GET', '/api/auth/me')).json.user.id, 'Google : reconnexion sur le même compte');
const x = await newClient(B);
r = await client(B)('POST', '/api/public/google', { credential: 'google-ok:sub9:marie@gmail.com:Autre', acceptPrivacy: true });
check(r.status === 409, 'Google : e-mail déjà utilisé par un compte Google différent refusé');
// Compte « téléphone » existant avec le même e-mail : pas de fusion automatique.
const ph = client(B);
await ph('POST', '/api/public/register', { name: 'Paul', phone: '0993099001', email: 'paul@gmail.com', password: 'Paul-Gombe-2026x', acceptPrivacy: true });
r = await client(B)('POST', '/api/public/google', { credential: 'google-ok:sub7:paul@gmail.com:Paul', acceptPrivacy: true });
check(r.status === 409, 'Google : pas de fusion avec un compte existant de même e-mail');

// ----- KYC obligatoire -----
await verifyAll();
const hostC = x; // compte « téléphone »
r = await hostC('POST', '/api/host/events', eventBody());
check(r.status === 201, 'KYC facultatif : création d\'événement acceptée sans KYC', r.json);
await hostC('DELETE', `/api/host/events/${r.json.event.id}`);
r = await hostC('POST', '/api/host/kyc', kycBody({ idType: 'Facture' }));
check(r.status === 400, 'KYC : type de pièce invalide refusé');
r = await hostC('POST', '/api/host/kyc', kycBody({ docDataUrl: undefined }));
check(r.status === 400, 'KYC : photo de la pièce obligatoire');
r = await hostC('POST', '/api/host/kyc', kycBody({ docDataUrl: 'data:image/png;base64,AAAA' }));
check(r.status === 400, 'KYC : fichier qui n\'est pas une image refusé');
r = await hostC('POST', '/api/host/kyc', kycBody());
check(r.status === 201 && r.json.kyc.status === 'pending' && !r.json.kyc.docId, 'KYC : dossier soumis (en attente), pièce non renvoyée', r.json);
check((await hostC('POST', '/api/host/kyc', kycBody())).status === 409, 'KYC : second envoi pendant la revue refusé');
r = await hostC('POST', '/api/host/events', eventBody());
check(r.status === 201, 'KYC en attente : l\'événement reste possible (KYC facultatif)');
await hostC('DELETE', `/api/host/events/${r.json.event.id}`);
// Droits d'administration du KYC
const hostId = db().users.find(u => u.host?.kyc && u.phone && u.name.startsWith('Client QA')).id;
check((await hostC('GET', '/api/admin/kyc')).status === 403 && (await team.finance('GET', '/api/admin/kyc')).status === 403 && (await team.commercial('POST', `/api/admin/kyc/${hostId}/decision`, { decision: 'approved', checks: ALLCHECKS })).status === 403, 'KYC : seul l\'administrateur voit et décide');
r = await admin('GET', '/api/admin/kyc');
check(r.status === 200 && r.json.items[0].status === 'pending' && r.json.items[0].fullName === 'Jean Mukendi Tshala', 'administrateur : voit le dossier en attente');
r = await admin('GET', `/api/admin/kyc/${hostId}/document`);
check(r.status === 200, 'administrateur : consulte la pièce (tracé)', r.status);
check((await hostC('GET', `/api/admin/kyc/${hostId}/document`)).status === 403, 'la pièce n\'est pas servie à un autre');
const kycMedia = db().media.find(m => m.id.startsWith('kyc-'));
const pubMedia = await fetch(`${B}/api/public/media/${kycMedia.id}`);
check(pubMedia.status === 404, 'la pièce d\'identité n\'est jamais servie publiquement');
r = await admin('POST', `/api/admin/kyc/${hostId}/decision`, { decision: 'rejected' });
check(r.status === 400, 'refus sans motif impossible');
r = await admin('POST', `/api/admin/kyc/${hostId}/decision`, { decision: 'rejected', reason: 'Photo illisible' });
check(r.status === 200, 'KYC refusé avec motif');
check((await hostC('GET', '/api/host/me')).json.kyc.reason === 'Photo illisible', 'l\'hôte voit le motif du refus');
check((await hostC('POST', '/api/host/kyc', kycBody())).status === 201, 'après refus : nouveau dossier possible');
r = await admin('POST', `/api/admin/kyc/${hostId}/decision`, { decision: 'approved', checks: ALLCHECKS });
check(r.status === 200 && (await admin('POST', `/api/admin/kyc/${hostId}/decision`, { decision: 'approved', checks: ALLCHECKS })).status === 409, 'KYC validé ; second traitement refusé');

// ----- Événement -----
const bad = async (over, label) => { const y = await hostC('POST', '/api/host/events', eventBody(over)); check(y.status === 400, `événement : ${label} refusé (${y.status})`, y.json); };
await bad({ category: 'Concert & Festival' }, 'catégorie hors liste');
await bad({ endsAt: undefined }, 'heure de fin absente');
await bad({ endsAt: days(1) }, 'heure de fin avant le début');
await bad({ title: '' }, 'intitulé vide');
await bad({ eventDate: days(-2) , endsAt: new Date(Date.parse(days(-2)) + 4 * 3600_000).toISOString()}, 'date passée');
await bad({ eventDate: 'n\'importe quoi' }, 'date invalide');
await bad({ honorees: [] }, 'mariage sans mariés');
await bad({ imageDataUrl: 'data:image/png;base64,AAAA' }, 'photo invalide');
r = await hostC('POST', '/api/host/events', eventBody());
check(r.status === 201 && r.json.event.category === 'Mariage' && r.json.event.honorees.length === 2 && r.json.event.imageId, 'événement Mariage créé avec les deux mariés et leur photo', r.json);
const ev = r.json.event;
for (const cat of ['Fêtes', 'Soirée de gala', 'Conférence', 'Réunion d\'affaires']) {
  const y = await hostC('POST', '/api/host/events', eventBody({ category: cat, honorees: cat === 'Fêtes' ? ['Anniversaire de Papa'] : [], imageDataUrl: undefined, title: `Événement ${cat}` }));
  check(y.status === 201, `catégorie « ${cat} » acceptée`, y.json);
}
const evDb = db().events.find(e => e.id === ev.id);
check(evDb.hostEvent && evDb.onlineSale === false && evDb.tiers[0].priceUSD === 0 && evDb.ownerId === hostId, 'événement d\'hôte : hors vente en ligne, invitations seulement');
const pubCat = await fetch(`${B}/api/public/events`).then(z => z.json());
check(!pubCat.events.some(e => e.id === ev.id), 'l\'événement n\'apparaît pas au catalogue public des billets');
const stranger = async () => { const c = await newClient(B); await verifyAll(); return c; };
check((await (await stranger())('GET', `/api/host/events/${ev.id}/dashboard`)).status === 404, 'autre compte : tableau de bord introuvable');

// ----- Commande par GROUPE -----
const groupBody = () => ({ mode: 'group', groups: [
  { table: 'Table Famille', members: Array.from({ length: 10 }, (_, i) => ({ name: `Membre Famille ${i + 1}`, phone: `08100000${String(i).padStart(2, '0')}` })) },
  { table: 'Table Amis', members: [{ name: 'Ami Un', phone: '0820000001' }, { name: 'Ami Deux', phone: '0820000002' }] },
] });
const refuseOrder = async (b, label, st = 400) => { const y = await hostC('POST', `/api/host/events/${ev.id}/orders`, b); check(y.status === st, `commande : ${label} refusée (${y.status})`, y.json); };
await refuseOrder({ mode: 'x' }, 'mode inconnu');
await refuseOrder({ mode: 'group', groups: [] }, 'aucun groupe');
await refuseOrder({ mode: 'group', groups: [{ table: '', members: [{ name: 'A B', phone: '0810000001' }] }] }, 'groupe sans nom de table');
await refuseOrder({ mode: 'group', groups: [{ table: 'T', members: [] }] }, 'groupe sans personne');
await refuseOrder({ mode: 'group', groups: [{ table: 'T', members: [{ name: 'A B', phone: '12' }] }] }, 'téléphone invalide');
await refuseOrder({ mode: 'group', groups: [{ table: 'T', members: [{ name: '', phone: '0810000001' }] }] }, 'nom vide');
await refuseOrder({ mode: 'group', groups: [{ table: 'T', members: [{ name: 'A B', phone: '0810000001' }, { name: 'a b', phone: '0810000001' }] }] }, 'personne en double');
await refuseOrder({ mode: 'group', groups: [{ table: 'T', members: [{ name: 'A B', phone: '0810000001' }] }, { table: 't', members: [{ name: 'C D', phone: '0810000002' }] }] }, 'deux groupes de même nom');
await refuseOrder({ mode: 'individual', guests: Array.from({ length: 301 }, (_, i) => ({ name: `G ${i}`, phone: '0810000001' })) }, 'plus de 300 invitations');
const sentBefore = sent.length;
r = await hostC('POST', `/api/host/events/${ev.id}/orders`, groupBody());
check(r.status === 201 && r.json.order.status === 'pending' && r.json.order.kind === 'invitations' && r.json.order.quantity === 12 && r.json.order.totalUSD === 7.44 && r.json.order.unitPriceUSD === 0.62, '12 invitations × 0,62 $ = 7,44 $, en attente de paiement', r.json.order);
const order = r.json.order;
check(db().passes.filter(p => p.orderId === order.id).length === 0 && sent.length === sentBefore, 'avant paiement : aucune invitation émise, aucun SMS');
check(db().events.find(e => e.id === ev.id).tiers[0].sold === 0, 'avant paiement : aucune place consommée');
await wait(100);
check(sent.length === sentBefore, 'pas de SMS tant que non payé');
// Refus de paiement : rien n'est émis.
const failed = await hostC('POST', `/api/host/events/${ev.id}/orders`, { mode: 'individual', guests: [{ name: 'Refus Test', phone: '0830000001' }] });
const f = await pay(hostC, failed.json.order, 'failed');
check(f.status === 'failed' && db().passes.filter(p => p.orderId === failed.json.order.id).length === 0, 'paiement refusé : aucune invitation');
// Paiement
const paid = await pay(hostC, order);
check(paid.status === 'paid' && paid.passes.length === 12, 'paiement confirmé : 12 invitations émises', paid.status);
check(new Set(paid.passes.map(p => p.passCode)).size === 12 && new Set(paid.passes.map(p => p.qrPayload)).size === 12, 'douze QR codes distincts');
const rowsDb = db().passes.filter(p => p.orderId === order.id);
check(rowsDb.every(p => verifyPassSignature(db().secret, p, JSON.parse(p.qrPayload).sig) && p.isInvitation && p.hostInvitation && p.pricePaidUSD === 0), 'chaque QR code est signé par le serveur');
check(rowsDb.filter(p => p.invitation.group === 'Table Famille').length === 10 && rowsDb.filter(p => p.invitation.group === 'Table Amis').length === 2, 'groupes : 10 + 2, nom de table conservé');
check(db().events.find(e => e.id === ev.id).tiers[0].sold === 12, 'places consommées après paiement');
const again = await pay(hostC, order).catch(() => null);
check(db().passes.filter(p => p.orderId === order.id).length === 12, 'idempotent : pas de doublon');
// SMS
await wait(300);
await wait(300);
const smsFor = p => sent.filter(s => s.text.includes(`c=${encodeURIComponent(p.passCode)}`));
check(rowsDb.every(p => smsFor(p).length === 1), 'un SMS par invité, avec SON lien', `${sent.length - sentBefore} envoyés`);
const s0 = smsFor(rowsDb[0])[0];
check(/^\+243/.test(s0.to) && s0.text.includes('https://tnb.test/rsvp?c=') && s0.text.includes('Mariage de Jean et Marie') && s0.text.includes('Famille Mukendi') && /confirmez votre presence avant le/i.test(s0.text), 'SMS : invité, organisateur, événement, lien, échéance de confirmation', s0.text);
check(db().passes.filter(p => p.orderId === order.id).every(p => p.sms.status === 'sent'), 'SMS marqués « envoyés »');
// ----- Page de l'invité -----
const mine = rowsDb.find(p => p.holderName === 'Membre Famille 3');
const link = smsFor(mine)[0].text.match(/https:\/\/tnb\.test(\/rsvp\?[^ ]+)/)[1];
const q = link.split('?')[1];
let pub = await fetch(`${B}/api/public/rsvp?${q}`).then(async z => ({ status: z.status, json: await z.json() }));
const inv = pub.json.invitation;
check(pub.status === 200 && inv.guestName === 'Membre Famille 3' && inv.group === 'Table Famille' && inv.event.title === 'Mariage de Jean et Marie' && inv.event.organizerName === 'Famille Mukendi' && inv.event.honorees.join() === 'Jean,Marie' && inv.event.imageId && inv.qrPayload && inv.event.eventDate && inv.card.confirmation.includes('Membre Famille 3'), 'carte : intitulé, organisateur, texte « vous êtes invité » + nom, photo des mariés, QR code, date', inv);
const leak = JSON.stringify(pub.json.invitation).match(/phone|0810000|pricePaid|priceUSD|0\.62/);
check(!leak, 'page de l\'invité : ni téléphone ni prix', leak);
check((await fetch(`${B}/api/public/rsvp?c=${mine.passCode}&s=${'0'.repeat(64)}`)).status === 404, 'mauvaise signature : refusée');
check((await fetch(`${B}/api/public/rsvp?c=${rowsDb[1].passCode}&s=${q.split('s=')[1]}`)).status === 404, 'le lien d\'un invité n\'ouvre pas l\'invitation d\'un autre');
let a = await fetch(`${B}/api/public/rsvp?${q}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'kolapass', origin: B }, body: JSON.stringify({ answer: 'peut-etre' }) });
check(a.status === 400, 'réponse invalide refusée');
a = await fetch(`${B}/api/public/rsvp?${q}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'kolapass', origin: B }, body: JSON.stringify({ answer: 'confirmed' }) });
const aj = await a.json();
check(a.status === 200 && aj.rsvp.status === 'confirmed' && !aj.rsvp.late, 'confirmation de présence enregistrée', aj);
// ----- Tableau de bord -----
r = await hostC('GET', `/api/host/events/${ev.id}/dashboard`);
const dd = r.json;
check(r.status === 200 && dd.totals.invitations === 12 && dd.totals.confirmed === 1 && dd.totals.pending === 11 && dd.totals.present === 0 && dd.totals.smsSent === 12 && dd.groups.length === 2 && dd.individuals.length === 0, 'tableau de bord : 12 invitations, 1 confirmée, 11 sans réponse, 12 SMS', dd.totals);
const fam = dd.groups.find(z => z.name === 'Table Famille');
check(fam.total === 10 && fam.confirmed === 1 && fam.members.length === 10 && fam.members.every(m => m.passCode && m.name), 'suivi par table, une ligne par invité');
check(dd.rsvpDeadline === new Date(Date.parse(evDb.eventDate) - 3 * 86400_000).toISOString(), 'échéance de confirmation = 3 jours avant l\'événement');
// Présence : contrôle au portique
const agentPw = (await admin('POST', '/api/users', { name: 'agent.hotes', login: 'agent.hotes', role: 'agent' })).json.temporaryPassword;
const ag = client(B);
await ag('POST', '/api/auth/login', { login: 'agent.hotes', password: agentPw });
await ag('POST', '/api/auth/password', { currentPassword: agentPw, newPassword: 'Gombe-Porte-Hotes-2026x' });
// Le QR d'une invitation n'ouvre qu'une fenêtre autour de l'événement : on rapproche l'événement le temps du scan.
const doorsOpen = async (evId, f) => {
  const old = db().events.find(e => e.id === evId).eventDate;
  const set = iso => store.write(d => { d.events.find(e => e.id === evId).eventDate = iso; for (const q of d.passes) if (q.eventId === evId) q.eventDate = iso; });
  await set(new Date(Date.now() + 3600_000).toISOString());
  try { return await f(); } finally { await set(old); }
};
const early = await ag('POST', '/api/scan', { code: mine.qrPayload, gate: 'Entrée principale' });
check(early.json.result.outcome === 'not_found' && early.json.result.tooEarly === true && db().passes.find(p => p.id === mine.id).status === 'valid', 'QR présenté plus de 12 h avant l\'événement : refusé, invitation intacte');
const [s1, s2] = await doorsOpen(mine.eventId, async () => [await ag('POST', '/api/scan', { code: mine.qrPayload, gate: 'Entrée principale' }), await ag('POST', '/api/scan', { code: mine.qrPayload, gate: 'Entrée principale' })]);
check(s1.json.result?.outcome === 'valid_entry' && s2.json.result?.outcome !== 'valid_entry', 'portique : une invitation n\'entre qu\'une fois', [s1.json, s2.json]);
const d2 = (await hostC('GET', `/api/host/events/${ev.id}/dashboard`)).json;
check(d2.totals.present === 1 && d2.totals.confirmedAndAbsent === 0 && d2.groups.find(z => z.name === 'Table Famille').present === 1, 'tableau de bord : présence mise à jour par le portique');
r = await hostC('GET', `/api/host/events/${ev.id}/dashboard.csv`);
check(r.status === 200 && r.text?.includes('Table Famille') && r.text.includes('Membre Famille 3') && r.text.split('\n').length >= 13, 'export CSV du suivi', r.status);
// RSVP après la présence
a = await fetch(`${B}/api/public/rsvp?${q}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'kolapass', origin: B }, body: JSON.stringify({ answer: 'declined' }) });
check(a.status === 409, 'après l\'entrée : la réponse ne peut plus changer');

// ----- Commande par INDIVIDU -----
r = await hostC('POST', `/api/host/events/${ev.id}/orders`, { mode: 'individual', guests: [{ name: 'Tante Rose', phone: '0840000001' }, { name: 'Oncle Paul', phone: '+243840000002' }, { name: 'Numéro KO', phone: '0999000FAIL1'.replace('0999000FAIL1', '0840000003') }] });
check(r.status === 201 && r.json.order.quantity === 3 && r.json.order.totalUSD === 1.86 && r.json.order.mode === 'individual', 'individuel : 3 × 0,62 $ = 1,86 $', r.json.order);
const o2 = await pay(hostC, r.json.order);
await wait(400);
const ind = db().passes.filter(p => p.orderId === o2.id);
check(ind.length === 3 && ind.every(p => !p.invitation.group) && smsFor(ind[0]).length === 1, 'individuel : une invitation par personne, sans groupe, SMS envoyé');
const d3 = (await hostC('GET', `/api/host/events/${ev.id}/dashboard`)).json;
check(d3.totals.invitations === 15 && d3.individuals.length === 3 && d3.groups.length === 2, 'tableau de bord : groupes et individus séparés');

// ----- Annulation d'une invitation par l'hôte -----
const soldBefore = db().events.find(e => e.id === ev.id).tiers[0].sold;
r = await hostC('POST', `/api/host/invitations/${ind[0].id}/cancel`, {});
check(r.status === 200 && db().events.find(e => e.id === ev.id).tiers[0].sold === soldBefore - 1, 'l\'hôte retire une invitation non utilisée : place rendue');
check((await hostC('POST', `/api/host/invitations/${mine.id}/cancel`, {})).status === 409, 'invitation déjà utilisée : annulation refusée');
check((await (await stranger())('POST', `/api/host/invitations/${ind[1].id}/cancel`, {})).status === 404, 'autre compte (sans KYC) : annulation refusée');
const cancelled = await fetch(`${B}/api/public/rsvp?c=${ind[0].passCode}&s=${ind[0].rsvpSig}`).then(z => z.json());
check(cancelled.invitation.cancelled === true && cancelled.invitation.qrPayload === null, 'invitation annulée : plus de QR code montré');
const sc = await doorsOpen(ind[0].eventId, () => ag('POST', '/api/scan', { code: ind[0].qrPayload, gate: 'Entrée principale' }));
check(sc.json.result?.outcome !== 'valid_entry', 'invitation annulée : refusée au portique');

// ----- Rappel et échéance (J-3) -----
const near = await hostC('POST', '/api/host/events', eventBody({ title: 'Gala proche', category: 'Soirée de gala', honorees: [], imageDataUrl: undefined, eventDate: days(3.5) , endsAt: new Date(Date.parse(days(3.5)) + 4 * 3600_000).toISOString()}));
const o3 = await pay(hostC, (await hostC('POST', `/api/host/events/${near.json.event.id}/orders`, { mode: 'individual', guests: [{ name: 'Invité Gala', phone: '0850000001' }] })).json.order);
await wait(400);
const gp = db().passes.find(p => p.orderId === o3.id);
check(smsFor(gp).length === 1, 'invitation payée à J-3,5 : SMS d\'invitation envoyé');
const countBefore = smsFor(gp).length;
// Le sweeper tourne toutes les 30 s ; on déclenche l'envoi par une lecture de commande payée.
await hostC('GET', `/api/orders/${o3.id}`);
await wait(300);
check(smsFor(gp).length === 2 && /rappel/i.test(smsFor(gp)[1].text), 'la veille de l\'échéance : un rappel est envoyé (une seule fois)', smsFor(gp).map(s => s.text));
await hostC('GET', `/api/orders/${o3.id}`); await wait(300);
check(smsFor(gp).length === 2, 'pas de second rappel');
const gl = `/api/public/rsvp?c=${gp.passCode}&s=${gp.rsvpSig}`;
const view = await fetch(`${B}${gl}`).then(z => z.json());
check(view.invitation.late === false, 'à J-3,5 : réponse dans les temps');
// Événement dans 2 jours : échéance dépassée, la réponse reste possible mais marquée tardive.
const late = await hostC('POST', '/api/host/events', eventBody({ title: 'Conférence proche', category: 'Conférence', honorees: [], imageDataUrl: undefined, eventDate: days(2) , endsAt: new Date(Date.parse(days(2)) + 4 * 3600_000).toISOString()}));
const o4 = await pay(hostC, (await hostC('POST', `/api/host/events/${late.json.event.id}/orders`, { mode: 'individual', guests: [{ name: 'Retardataire', phone: '0860000001' }] })).json.order);
await wait(400);
const lp = db().passes.find(p => p.orderId === o4.id);
check(/des que possible/.test(smsFor(lp)[0].text), 'invitation émise après l\'échéance : « dès que possible »');
const lr = await fetch(`${B}/api/public/rsvp?c=${lp.passCode}&s=${lp.rsvpSig}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'kolapass', origin: B }, body: JSON.stringify({ answer: 'confirmed' }) }).then(z => z.json());
check(lr.rsvp.late === true, 'confirmation tardive signalée');
const dl = (await hostC('GET', `/api/host/events/${late.json.event.id}/dashboard`)).json;
check(dl.totals.confirmed === 1 && dl.totals.overdue === 0, 'tableau de bord : tardive comptée comme confirmée');

// ----- SMS en échec -----
const ko = await hostC('POST', `/api/host/events/${ev.id}/orders`, { mode: 'individual', guests: [{ name: 'Sans SMS', phone: '+243999000FAIL9' }] });
check(ko.status === 400, 'numéro non congolais invalide refusé à la commande', ko.json);

// ----- Argent -----
const orders = db().orders.filter(o => o.kind === 'invitations' && o.status === 'paid');
check(Math.round(orders.reduce((n, o) => n + o.totalUSD, 0) * 100) === 1054, 'recettes d\'invitations : 0,62 $ par invitation payée');
check(db().passes.filter(p => p.hostInvitation).every(p => p.pricePaidUSD === 0 && p.netOrganizerUSD === 0), 'aucune part à reverser à qui que ce soit');
check(db().payouts.length === 0, 'aucun reversement créé');
// Journal
const acts = new Set(db().audit.map(z => z.action));
check(['KYC soumis', 'KYC validé', 'KYC refusé', 'Événement d\'hôte créé', 'Commande d\'invitations', 'Invitations payées', 'Présence confirmée', 'Compte créé avec Google', 'Pièce KYC consultée'].every(k => acts.has(k)), 'journal d\'audit : KYC, événement, commande, paiement, confirmation, Google');
check(!db().audit.some(z => /Membre Famille|Tante Rose|OB1234567|Jean Mukendi/.test(z.details || '')), 'journal : ni noms d\'invités ni numéro de pièce');
const { verifyAudit } = await import('../audit.mjs');
check(verifyAudit(db()).ok, 'chaîne du journal intacte');
// Compte supprimé / autres rôles
check((await team.finance('POST', `/api/host/events/${ev.id}/orders`, groupBody())).status === 403, 'personnel : pas d\'espace hôte');
check((await client(B)('GET', '/api/host/me')).status === 401, 'visiteur : espace hôte refusé');


// ============ Vérification du compte et coordonnées ============
const codeFor = (to) => { const m = [...sent].reverse().find(s => s.to === to && /\b\d{6}\b/.test(s.text)); return m && m.text.match(/\b(\d{6})\b/)[1]; };
// Compte Google : e-mail vérifié d'office, pas de téléphone.
let gv = (await g('GET', '/api/host/me')).json.verification;
check(gv.google === true && gv.email.verified === true && gv.phone.value === '' && gv.enabled === true, 'Google : e-mail déjà vérifié, téléphone à ajouter', gv);
r = await g('POST', '/api/host/kyc', kycBody());
check(r.status === 400 && /téléphone/i.test(r.json.error), 'KYC refusé tant que le téléphone n\'est pas ajouté');
r = await g('POST', '/api/host/phone', { phone: '12' });
check(r.status === 400, 'téléphone invalide refusé');
r = await g('POST', '/api/host/phone', { phone: '0993000001' });
check(r.status === 409, 'téléphone déjà utilisé par un autre compte refusé', r.json);
r = await g('POST', '/api/host/phone', { phone: '0994000222' });
check(r.status === 200 && r.json.user.mustVerify?.includes('phone'), 'ajout du téléphone : vérification demandée', r.json.user?.mustVerify);
await wait(200);
r = await g('POST', '/api/host/kyc', kycBody());
check(r.status === 403, 'tant que le téléphone n\'est pas vérifié, le compte est bloqué');
r = await g('POST', '/api/verify/confirm', { channel: 'phone', code: '000000' });
check(r.status === 400, 'mauvais code refusé');
const gcode = codeFor('+243994000222');
check(!!gcode, 'le code arrive par SMS');
r = await g('POST', '/api/verify/confirm', { channel: 'phone', code: gcode });
check(r.status === 200, 'téléphone vérifié par code', r.json);
gv = (await g('GET', '/api/host/me')).json.verification;
check(gv.phone.verified === true && gv.phone.pending === false, 'état : téléphone vérifié');
r = await g('POST', '/api/host/phone', { phone: '0994000222' });
check(r.status === 409, 'numéro déjà vérifié : rien à refaire');
r = await g('POST', '/api/host/kyc', kycBody({ fullName: 'Marie Kabila Ngoy', idNumber: 'OB7654321' }));
check(r.status === 201, 'après vérification : KYC possible (téléphone du compte utilisé)');
check(db().users.find(u => u.googleSub === 'sub1').host.kyc.phone === '+243994000222', 'le KYC reprend le téléphone vérifié du compte');
r = await g('POST', '/api/host/email', { email: 'marie2@gmail.com' });
check(r.status === 409 && /e-mail/i.test(r.json.error), 'e-mail : refusé si la messagerie n\'est pas configurée');
r = await g('POST', '/api/host/email', { email: 'pas-un-mail' });
check(r.status === 400, 'e-mail invalide refusé');
// Compte téléphone : changement de numéro = nouvelle vérification
await store.write(d => { for (const u of d.users) u.verifyCodes = undefined; }); // délai de renvoi (60 s) de l'inscription levé
r = await hostC('POST', '/api/host/phone', { phone: '0995000333' });
check(r.status === 200 && r.json.user.mustVerify?.includes('phone'), 'changement de numéro : nouvelle vérification exigée');
r = await hostC('POST', `/api/host/events/${ev.id}/orders`, { mode: 'individual', guests: [{ name: 'X Y', phone: '0810000009' }] });
check(r.status === 403, 'numéro non vérifié : commande bloquée');
await wait(200);
r = await hostC('POST', '/api/verify/confirm', { channel: 'phone', code: codeFor('+243995000333') });
check(r.status === 200, 'nouveau numéro vérifié', [r.status, r.json, codeFor('+243995000333'), sent.slice(-3)]);

// ============ Actions complètes de l'hôte ============
// Commande en attente : abandon
r = await hostC('POST', `/api/host/events/${ev.id}/orders`, { mode: 'individual', guests: [{ name: 'Abandon Test', phone: '0880000001' }] });
const abandon = r.json.order;
r = await hostC('GET', '/api/host/orders');
check(r.status === 200 && r.json.orders.some(o => o.id === abandon.id && o.status === 'pending') && r.json.orders.some(o => o.status === 'paid'), 'liste des commandes : en attente et payées');
check((await (await stranger())('POST', `/api/host/orders/${abandon.id}/cancel`, {})).status === 404, 'autre compte : abandon refusé');
r = await hostC('POST', `/api/host/orders/${abandon.id}/cancel`, {});
check(r.status === 200 && db().orders.find(o => o.id === abandon.id).status === 'failed', 'paiement en attente abandonné');
check((await hostC('POST', `/api/host/orders/${order.id}/cancel`, {})).status === 409, 'commande payée : abandon refusé');

// Corriger un invité
const fix = db().passes.find(p => p.holderName === 'Membre Famille 5');
const codeBefore = fix.passCode, qrBefore = fix.qrPayload;
r = await hostC('PATCH', `/api/host/invitations/${fix.id}`, { name: '' });
check(r.status === 400, 'correction : nom vide refusé');
r = await hostC('PATCH', `/api/host/invitations/${fix.id}`, {});
check(r.status === 400, 'correction : rien à changer');
const nSms = sent.length;
r = await hostC('PATCH', `/api/host/invitations/${fix.id}`, { name: 'Membre Famille Cinq', phone: '0896000555' });
await wait(300);
const fixed = db().passes.find(p => p.id === fix.id);
check(r.status === 200 && fixed.invitation.guestName === 'Membre Famille Cinq' && fixed.holderName === 'Membre Famille Cinq' && fixed.holderPhone === '+243896000555', 'invité corrigé (nom et téléphone)');
check(fixed.passCode === codeBefore && fixed.qrPayload === qrBefore && verifyPassSignature(db().secret, fixed, JSON.parse(fixed.qrPayload).sig), 'le QR code et sa signature ne changent pas');
check(sent.length === nSms + 1 && sent[sent.length - 1].to === '+243896000555', 'nouveau numéro : SMS renvoyé automatiquement');
check((await (await stranger())('PATCH', `/api/host/invitations/${fix.id}`, { name: 'Pirate' })).status === 404, 'autre compte : correction refusée');
check((await hostC('PATCH', `/api/host/invitations/${mine.id}`, { name: 'Déjà entré' })).status === 409, 'invitation utilisée : correction refusée');

// Renvoyer un SMS
const nSms2 = sent.length;
const rs = db().passes.find(p => p.holderName === 'Membre Famille 6');
r = await hostC('POST', `/api/host/invitations/${rs.id}/resend`, {});
await wait(300);
check(r.status === 200 && sent.length === nSms2 + 1 && /rsvp\?c=/.test(sent[sent.length - 1].text), 'SMS renvoyé à un invité');
r = await hostC('POST', `/api/host/invitations/${rs.id}/resend`, {});
check(r.status === 429, 'renvoi répété : délai de 10 minutes');
check((await (await stranger())('POST', `/api/host/invitations/${rs.id}/resend`, {})).status === 404, 'autre compte : renvoi refusé');
// Relance de tous les sans-réponse
const nSms3 = sent.length;
r = await hostC('POST', `/api/host/events/${ev.id}/remind`, {});
await wait(500);
const waiting = db().passes.filter(p => p.eventId === ev.id && p.hostInvitation && p.status === 'valid' && p.rsvp.status === 'pending').length;
check(r.status === 200 && r.json.queued > 0 && r.json.queued + r.json.skipped === waiting && sent.length === nSms3 + r.json.queued, 'relance de tous les invités sans réponse', r.json);
r = await hostC('POST', `/api/host/events/${ev.id}/remind`, {});
check(r.status === 409, 'relance répétée : refusée (10 minutes)');

// Modifier l'événement
r = await hostC('PATCH', `/api/host/events/${ev.id}`, { eventDate: days(-1) });
check(r.status === 400, 'modification : date passée refusée');
r = await hostC('PATCH', `/api/host/events/${ev.id}`, {});
check(r.status === 400, 'modification : rien à changer');
r = await hostC('PATCH', `/api/host/events/${ev.id}`, { honorees: [] });
check(r.status === 400, 'modification : mariage sans mariés refusé');
check((await (await stranger())('PATCH', `/api/host/events/${ev.id}`, { title: 'Pirate' })).status === 404, 'autre compte : modification refusée');
const nSms4 = sent.length;
const newDate = days(12);
r = await hostC('PATCH', `/api/host/events/${ev.id}`, { title: 'Mariage de Jean et Marie (nouvelle salle)', venue: 'Salle Royale', eventDate: newDate, notifyGuests: true, imageDataUrl: PNG });
await wait(800);
check(r.status === 200 && r.json.changes.includes('venue') && r.json.changes.includes('eventDate') && r.json.notified > 0, 'événement modifié, invités à prévenir', r.json);
const live = db().passes.filter(p => p.eventId === ev.id && p.hostInvitation);
check(live.every(p => p.eventTitle === 'Mariage de Jean et Marie (nouvelle salle)' && p.venue === 'Salle Royale' && p.eventDate === new Date(newDate).toISOString()), 'les invitations émises reprennent le nouvel intitulé, lieu et date');
check(sent.length >= nSms4 + r.json.notified && sent.slice(nSms4).some(s => /changement/i.test(s.text) && /Salle Royale/.test(s.text)), 'SMS de changement envoyés aux invités');
const dd2 = (await hostC('GET', `/api/host/events/${ev.id}/dashboard`)).json;
check(dd2.rsvpDeadline === new Date(Date.parse(newDate) - 3 * 86400_000).toISOString() && dd2.event.venue === 'Salle Royale', 'la date limite de confirmation suit la nouvelle date');
check(live.some(p => JSON.parse(p.qrPayload).sig) && verifyPassSignature(db().secret, live[0], JSON.parse(live[0].qrPayload).sig), 'les QR codes restent valides après modification');

// Supprimer / annuler un événement
const spare = (await hostC('POST', '/api/host/events', eventBody({ title: 'Créé par erreur', imageDataUrl: undefined }))).json.event;
check((await (await stranger())('DELETE', `/api/host/events/${spare.id}`)).status === 404, 'autre compte : suppression refusée');
check((await hostC('DELETE', `/api/host/events/${spare.id}`)).status === 200 && !db().events.some(e => e.id === spare.id), 'événement vide supprimé');
check((await hostC('DELETE', `/api/host/events/${ev.id}`)).status === 409, 'événement avec invitations : suppression refusée');
const gone = (await hostC('POST', '/api/host/events', eventBody({ title: 'À annuler', category: 'Fêtes', honorees: [], imageDataUrl: undefined }))).json.event;
const go = await pay(hostC, (await hostC('POST', `/api/host/events/${gone.id}/orders`, { mode: 'individual', guests: [{ name: 'Invité Annulé', phone: '0891000001' }, { name: 'Autre Annulé', phone: '0891000002' }] })).json.order);
const pendingGone = (await hostC('POST', `/api/host/events/${gone.id}/orders`, { mode: 'individual', guests: [{ name: 'En Attente', phone: '0891000003' }] })).json.order;
await wait(400);
r = await hostC('POST', `/api/host/events/${gone.id}/cancel`, {});
check(r.status === 400, 'annulation : motif obligatoire');
check((await (await stranger())('POST', `/api/host/events/${gone.id}/cancel`, { reason: 'x' })).status === 404, 'autre compte : annulation refusée');
const nSms5 = sent.length;
r = await hostC('POST', `/api/host/events/${gone.id}/cancel`, { reason: 'Décès dans la famille' });
await wait(600);
check(r.status === 200 && r.json.cancelledInvitations === 2 && r.json.abandonedOrders === 1, 'événement annulé : 2 invitations annulées, 1 paiement en attente abandonné', r.json);
check(db().passes.filter(p => p.eventId === gone.id).every(p => p.status === 'cancelled'), 'toutes les invitations sont invalides');
check(sent.slice(nSms5).filter(s => /ANNULE/.test(s.text)).length === 2, 'les invités sont prévenus par SMS');
const sg = await ag('POST', '/api/scan', { code: db().passes.find(p => p.eventId === gone.id).qrPayload, gate: 'Entrée principale' });
check(sg.json.result?.outcome !== 'valid_entry', 'invitation d\'un événement annulé : refusée au portique');
check((await hostC('POST', `/api/host/events/${gone.id}/cancel`, { reason: 'bis' })).status === 409, 'annulation répétée refusée');
check((await hostC('POST', `/api/host/events/${gone.id}/orders`, { mode: 'individual', guests: [{ name: 'Tard Venu', phone: '0891000009' }] })).status === 409, 'plus de commande sur un événement annulé');
check(db().orders.find(o => o.id === pendingGone.id).status === 'failed', 'paiement en attente de l\'événement annulé : abandonné');

// Autre hôte DÉJÀ validé (KYC) : ne peut rien sur l'événement d'autrui
const rival = await stranger();
const rivalId = db().users.filter(u => u.role === 'client').at(-1).id;
await store.write(d => { d.users.find(u => u.id === rivalId).host = { kyc: { status: 'approved' } }; });
const rv = async (m, url, b) => (await rival(m, url, b)).status;
check(await rv('PATCH', `/api/host/events/${ev.id}`, { title: 'Pirate' }) === 404 && await rv('DELETE', `/api/host/events/${ev.id}`) === 404 && await rv('POST', `/api/host/events/${ev.id}/cancel`, { reason: 'x' }) === 404 && await rv('POST', `/api/host/events/${ev.id}/remind`, {}) === 404 && await rv('GET', `/api/host/events/${ev.id}/dashboard`) === 404 && await rv('POST', `/api/host/events/${ev.id}/orders`, { mode: 'individual', guests: [{ name: 'A B', phone: '0810000001' }] }) === 404, 'hôte validé mais autre : 404 sur modification, suppression, annulation, relance, suivi et commande');

// ============ Dix modèles prêts à l'emploi ============
{
  const tpls = (await hostC('GET', '/api/host/me')).json.templates;
  check(tpls.length === 13 && new Set(tpls.map(x => x.id)).size === 13, 'treize modèles proposés aux hôtes, identifiants distincts', tpls.map(x => x.id));
  check(tpls.every(x => x.name && x.icon && x.title && x.pattern && x.font && x.colors.from && x.colors.to && x.colors.accent && x.colors.text && !('message' in x)), 'chaque modèle : nom, icône, titre, couleurs, décor, police (sans message interne)');
  check(['Mariage', 'Fêtes', 'Soirée de gala', 'Conférence', 'Réunion d\'affaires'].every(c => tpls.some(x => x.occasion === c)) && tpls.filter(x => x.occasion === 'Mariage').length === 5, 'un modèle au moins par catégorie (cinq pour le mariage)');
  const contrast = c => { const L = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0); }; const a = L(c.text), b = L(c.from); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
  check(tpls.every(x => contrast(x.colors) >= 4.5), 'lisibilité : texte et fond de chaque modèle contrastés (≥ 4,5)', tpls.map(x => [x.id, contrast(x.colors).toFixed(1)]));
  const ev3 = (await hostC('POST', '/api/host/events', eventBody({ title: 'Test modèles', imageDataUrl: undefined }))).json.event;
  const g1 = [{ name: 'Modèle Un', phone: '0811000001' }];
  let rr = await hostC('POST', `/api/host/events/${ev3.id}/orders`, { mode: 'individual', template: 'concert', guests: g1 });
  check(rr.status === 400, 'un ancien modèle (concert) n\'est pas accepté pour un hôte');
  rr = await hostC('POST', `/api/host/events/${ev3.id}/orders`, { mode: 'individual', template: 'inconnu', guests: g1 });
  check(rr.status === 400, 'modèle inconnu refusé');
  const seenTpl = [];
  for (const x of tpls) {
    const o = await hostC('POST', `/api/host/events/${ev3.id}/orders`, { mode: 'individual', template: x.id, guests: [{ name: `Invité ${x.id}`, phone: '0811000002' }] });
    check(o.status === 201 && o.json.order.template === x.id, `commande avec le modèle « ${x.name} »`, o.json);
    const paidO = await pay(hostC, o.json.order);
    const ps = db().passes.find(p => p.orderId === paidO.id);
    const pv = await fetch(`${B}/api/public/rsvp?c=${ps.passCode}&s=${ps.rsvpSig}`).then(z => z.json());
    seenTpl.push(pv.invitation.card.template.id === x.id && pv.invitation.card.template.pattern === x.pattern && pv.invitation.card.template.font === x.font);
  }
  check(seenTpl.length === 13 && seenTpl.every(Boolean), 'la carte de l\'invité reprend le modèle choisi (couleurs, décor, police)');
  rr = await hostC('POST', `/api/host/events/${ev3.id}/orders`, { mode: 'individual', guests: [{ name: 'Par Défaut', phone: '0811000003' }] });
  const pd = await pay(hostC, rr.json.order);
  check(rr.json.order.template === 'mariage-royal', 'sans choix : modèle par défaut de la catégorie (Mariage → Mariage royal)');
  const staffTpls = (await admin('GET', '/api/invitation-templates')).json.templates;
  check(staffTpls.length >= 6 && !staffTpls.some(x => x.host), 'outil du personnel : ses six modèles restent inchangés');
}

// ============ Modèle personnalisé ============
// Treize modèles commandés un à un ont épuisé la limite d'actions sensibles (40 par minute et par adresse) : on attend la fenêtre suivante.
await new Promise(r => setTimeout(r, 61_000));
{
  const evC = (await hostC('POST', '/api/host/events', eventBody({ title: 'Mon mariage sur mesure', imageDataUrl: undefined }))).json.event;
  const me2 = (await hostC('GET', '/api/host/me')).json;
  check(me2.designOptions.patterns.length >= 6 && me2.designOptions.fonts.length === 3 && me2.designOptions.icons.length >= 20, 'options de personnalisation proposées (décors, polices, icônes)');
  const good = { from: '#14532d', to: '#166534', accent: '#fde68a', text: '#ffffff', pattern: 'floral', font: 'script', icon: '🕊️', heading: 'Notre union, votre présence', note: 'Venez nombreux, en tenue blanche.' };
  const put = (b, id = evC.id, c = hostC) => c('PUT', `/api/host/events/${id}/design`, b);
  let x = await hostC('POST', `/api/host/events/${evC.id}/orders`, { mode: 'individual', template: 'custom', guests: [{ name: 'Sans Modèle', phone: '0812000001' }] });
  check(x.status === 400, 'modèle personnalisé commandé avant d\'être créé : refusé');
  check((await put({ ...good, from: 'vert' })).status === 400, 'couleur invalide refusée');
  check((await put({ ...good, text: '#166534' })).status === 400, 'texte illisible sur le fond refusé (contraste)');
  check((await put({ ...good, accent: '#15803d' })).status === 400, 'accent invisible sur le fond refusé');
  check((await put({ ...good, pattern: 'url(x)' })).status === 400 && (await put({ ...good, font: 'Comic' })).status === 400 && (await put({ ...good, icon: '<script>' })).status === 400, 'décor, police et icône hors liste refusés');
  check((await put({ ...good, heading: '' })).status === 400 && (await put({ ...good, heading: '<b>x</b>' })).status === 400 && (await put({ ...good, note: 'x'.repeat(241) })).status === 400, 'titre vide, balises et mot trop long refusés');
  check((await put(good, evC.id, await stranger())).status === 404, 'modèle d\'un autre : refusé');
  x = await put(good);
  check(x.status === 200 && x.json.design.colors.from === '#14532d' && x.json.design.heading === 'Notre union, votre présence', 'modèle personnalisé enregistré');
  x = await hostC('POST', `/api/host/events/${evC.id}/orders`, { mode: 'individual', template: 'custom', guests: [{ name: 'Invité Sur Mesure', phone: '0812000002' }] });
  check(x.status === 201 && x.json.order.template === 'custom', 'commande avec le modèle personnalisé', x.json);
  const po = await pay(hostC, x.json.order);
  const pp = db().passes.find(p => p.orderId === po.id);
  let v = await fetch(`${B}/api/public/rsvp?c=${pp.passCode}&s=${pp.rsvpSig}`).then(z => z.json());
  check(v.invitation.card.template.id === 'custom' && v.invitation.card.template.colors.from === '#14532d' && v.invitation.card.template.title === 'Notre union, votre présence' && v.invitation.card.template.pattern === 'floral' && v.invitation.card.template.icon === '🕊️' && v.invitation.card.note === 'Venez nombreux, en tenue blanche.', 'la carte de l\'invité montre le titre, les couleurs, le décor, l\'icône et le mot de l\'hôte', v.invitation.card);
  x = await put({ ...good, from: '#7f1d1d', to: '#991b1b', heading: 'Titre modifié' });
  v = await fetch(`${B}/api/public/rsvp?c=${pp.passCode}&s=${pp.rsvpSig}`).then(z => z.json());
  check(x.status === 200 && v.invitation.card.template.title === 'Titre modifié' && v.invitation.card.template.colors.from === '#7f1d1d', 'modifier le modèle met à jour les cartes déjà émises');
  check((await hostC('DELETE', `/api/host/events/${evC.id}/design`)).status === 409, 'suppression refusée tant que des invitations l\'utilisent');
  check((await hostC('GET', `/api/host/events/${evC.id}/dashboard`)).json.design.heading === 'Titre modifié', 'tableau de bord : modèle personnalisé disponible');
  const evD = (await hostC('POST', '/api/host/events', eventBody({ title: 'Sans commande', imageDataUrl: undefined }))).json.event;
  await put(good, evD.id);
  check((await hostC('DELETE', `/api/host/events/${evD.id}/design`)).status === 200 && (await hostC('DELETE', `/api/host/events/${evD.id}/design`)).status === 404, 'modèle sans invitation : supprimable');
  const pc = await fetch(`${B}/api/public/events`).then(z => z.json());
  check(pc.invitationPriceUSD === 0.62, 'le tarif de l\'invitation est publié (0,62 $)');
}
const acts2 = new Set(db().audit.map(z => z.action));
check(['Téléphone modifié', 'Téléphone vérifié', 'Événement d\'hôte modifié', 'Événement d\'hôte annulé', 'Événement d\'hôte supprimé', 'SMS renvoyé', 'Relance des invités', 'Invitation corrigée', 'Commande d\'invitations abandonnée'].every(k => acts2.has(k)), 'journal d\'audit : toutes les nouvelles actions tracées');
check(verifyAudit(db()).ok, 'chaîne du journal toujours intacte');

// --- Droit aux invitations et accès gratuit / payant ---
{
  const mk = async over => hostC('POST', '/api/host/events', eventBody({ imageDataUrl: undefined, ...over }));
  let y = await mk({ title: 'Accès par défaut' });
  check(y.status === 201 && y.json.event.admission === 'free' && y.json.event.invitationsAllowed === true, 'événement : gratuit avec invitations par défaut');
  const evF = y.json.event;
  y = await mk({ title: 'Entrée payante', admission: 'paid', entryPriceUSD: 5 });
  check(y.status === 201 && y.json.event.admission === 'paid' && y.json.event.entryPriceUSD === 5, 'événement payant : prix d\'entrée enregistré');
  check((await mk({ admission: 'paid' })).status === 400, 'payant sans prix refusé');
  check((await mk({ admission: 'paid', entryPriceUSD: 0 })).status === 400 && (await mk({ admission: 'paid', entryPriceUSD: 99999 })).status === 400, 'prix d\'entrée hors bornes refusé');
  check((await mk({ admission: 'gratuit' })).status === 400, 'valeur d\'accès inconnue refusée');
  const evN = (await mk({ title: 'Sans invitations', invitationsAllowed: false })).json.event;
  check(evN.invitationsAllowed === false, 'événement sans droit aux invitations créé');
  const o = await hostC('POST', `/api/host/events/${evN.id}/orders`, { mode: 'individual', guests: [{ name: 'Test Refus', phone: '0812340000' }] });
  check(o.status === 409, 'commande refusée sur un événement sans invitations');
  check((await hostC('PATCH', `/api/host/events/${evN.id}`, { invitationsAllowed: true })).status === 200, 'droit aux invitations activé ensuite');
  const o2 = await hostC('POST', `/api/host/events/${evN.id}/orders`, { mode: 'individual', guests: [{ name: 'Test Accepte', phone: '0812340000' }] });
  check(o2.status === 201, 'commande acceptée une fois activé', o2.json);
  const pu = await hostC('PATCH', `/api/host/events/${evF.id}`, { admission: 'paid', entryPriceUSD: 3.5 });
  check(pu.status === 200 && (await hostC('GET', `/api/host/events/${evF.id}/dashboard`)).json.event.entryPriceUSD === 3.5, 'passage de free à payant');
  check((await hostC('PATCH', `/api/host/events/${evF.id}`, { admission: 'free' })).status === 200 && (await hostC('GET', `/api/host/events/${evF.id}/dashboard`)).json.event.entryPriceUSD === 0, 'retour à free : prix remis à zéro');
}

ctx.srv.close();
finish('invitations-hotes');
