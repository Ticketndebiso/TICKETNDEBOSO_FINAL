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
const kycBody = (over = {}) => ({ fullName: 'Jean Mukendi Tshala', idType: 'Passeport', idNumber: 'OB1234567', address: '12 avenue de la Paix, Gombe', phone: '0993000111', docDataUrl: PNG, ...over });
const eventBody = (over = {}) => ({ category: 'Mariage', title: 'Mariage de Jean et Marie', organizerName: 'Famille Mukendi', venue: 'Salle Fleur', city: 'Kinshasa', eventDate: days(10), honorees: ['Jean', 'Marie'], imageDataUrl: PNG, ...over });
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
check(r.status === 403 && /KYC/.test(r.json.error), 'sans KYC : création d\'événement refusée', r.json);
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
check(r.status === 403, 'KYC en attente : événement toujours refusé');
// Droits d'administration du KYC
const hostId = db().users.find(u => u.host?.kyc && u.phone && u.name.startsWith('Client QA')).id;
check((await hostC('GET', '/api/admin/kyc')).status === 403 && (await team.finance('GET', '/api/admin/kyc')).status === 403 && (await team.commercial('POST', `/api/admin/kyc/${hostId}/decision`, { decision: 'approved' })).status === 403, 'KYC : seul l\'administrateur voit et décide');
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
r = await admin('POST', `/api/admin/kyc/${hostId}/decision`, { decision: 'approved' });
check(r.status === 200 && (await admin('POST', `/api/admin/kyc/${hostId}/decision`, { decision: 'approved' })).status === 409, 'KYC validé ; second traitement refusé');

// ----- Événement -----
const bad = async (over, label) => { const y = await hostC('POST', '/api/host/events', eventBody(over)); check(y.status === 400, `événement : ${label} refusé (${y.status})`, y.json); };
await bad({ category: 'Concert & Festival' }, 'catégorie hors liste');
await bad({ title: '' }, 'intitulé vide');
await bad({ eventDate: days(-2) }, 'date passée');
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
const s1 = await ag('POST', '/api/scan', { code: mine.qrPayload, gate: 'Entrée principale' });
const s2 = await ag('POST', '/api/scan', { code: mine.qrPayload, gate: 'Entrée principale' });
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
check((await (await stranger())('POST', `/api/host/invitations/${ind[1].id}/cancel`, {})).status === 404, 'autre compte : annulation refusée');
const cancelled = await fetch(`${B}/api/public/rsvp?c=${ind[0].passCode}&s=${JSON.parse(ind[0].qrPayload).sig}`).then(z => z.json());
check(cancelled.invitation.cancelled === true && cancelled.invitation.qrPayload === null, 'invitation annulée : plus de QR code montré');
const sc = await ag('POST', '/api/scan', { code: ind[0].qrPayload, gate: 'Entrée principale' });
check(sc.json.result?.outcome !== 'valid_entry', 'invitation annulée : refusée au portique');

// ----- Rappel et échéance (J-3) -----
const near = await hostC('POST', '/api/host/events', eventBody({ title: 'Gala proche', category: 'Soirée de gala', honorees: [], imageDataUrl: undefined, eventDate: days(3.5) }));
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
const gl = `/api/public/rsvp?c=${gp.passCode}&s=${JSON.parse(gp.qrPayload).sig}`;
const view = await fetch(`${B}${gl}`).then(z => z.json());
check(view.invitation.late === false, 'à J-3,5 : réponse dans les temps');
// Événement dans 2 jours : échéance dépassée, la réponse reste possible mais marquée tardive.
const late = await hostC('POST', '/api/host/events', eventBody({ title: 'Conférence proche', category: 'Conférence', honorees: [], imageDataUrl: undefined, eventDate: days(2) }));
const o4 = await pay(hostC, (await hostC('POST', `/api/host/events/${late.json.event.id}/orders`, { mode: 'individual', guests: [{ name: 'Retardataire', phone: '0860000001' }] })).json.order);
await wait(400);
const lp = db().passes.find(p => p.orderId === o4.id);
check(/des que possible/.test(smsFor(lp)[0].text), 'invitation émise après l\'échéance : « dès que possible »');
const lr = await fetch(`${B}/api/public/rsvp?c=${lp.passCode}&s=${JSON.parse(lp.qrPayload).sig}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-requested-with': 'kolapass', origin: B }, body: JSON.stringify({ answer: 'confirmed' }) }).then(z => z.json());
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

ctx.srv.close();
finish('invitations-hotes');
