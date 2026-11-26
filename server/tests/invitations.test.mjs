// Invitations (2.13.0) : billets gratuits et nominatifs, modèles pré-établis, quota, contrôle au portique,
// aucune incidence sur l'argent, page publique de l'invité. Autonome : TNB_VERIFY_TRACKING=1 node server/tests/invitations.test.mjs
import { createPaymentProvider } from '../payments.mjs';
import { INVITATION_TEMPLATES, messageVars, renderMessage } from '../invitation-templates.mjs';
import { payoutBalance } from '../kolapass.mjs';
import { bootApp, check, client, finish, newClient, verifiedOrganizer } from './qa-outils.mjs';

const ctx = await bootApp({ payment: createPaymentProvider({}) });
const { admin, team, store, B } = ctx;
const db = () => store.read();
const future = new Date(Date.now() + 10 * 86400_000).toISOString();

// ----- Modèles -----
check(INVITATION_TEMPLATES.length >= 6 && new Set(INVITATION_TEMPLATES.map(t => t.id)).size === INVITATION_TEMPLATES.length, 'au moins six modèles pré-établis, identifiants distincts');
check(INVITATION_TEMPLATES.every(t => t.name && t.title && t.icon && t.colors?.from && t.colors?.to && t.colors?.accent && t.colors?.text && /\{invite\}/.test(t.message) && /\{lien\}/.test(t.message) && /\{evenement\}/.test(t.message)), 'chaque modèle : nom, titre, couleurs, message avec {invite}, {evenement} et {lien}');
const vars = messageVars({ title: 'Concert', eventDate: '2026-12-20T17:00:00Z', endsAt: new Date(Date.parse('2026-12-20T17:00:00Z') + 4 * 3600_000).toISOString(), venue: 'Stade', city: 'Kinshasa', organizerName: 'Ndako Prod' }, 'Grace', 'https://x/billet?c=1', undefined);
const text = renderMessage(INVITATION_TEMPLATES[0].message, vars);
check(!/\{\w+\}/.test(text) && text.includes('Grace') && text.includes('Ndako Prod') && /18 h 00/.test(text) && text.includes('https://x/billet?c=1'), 'message : variables remplacées, heure de Kinshasa (UTC+1)', text);
check(renderMessage('a {inconnue} b', {}) === 'a {inconnue} b', 'variable inconnue laissée telle quelle');

// ----- Droits -----
const A = await verifiedOrganizer(ctx);
const Bz = await verifiedOrganizer(ctx);
const mk = async (c, title, cap = 100) => (await c('POST', '/api/events', { standardGates: ['Porte A', 'Porte B'], title, venue: 'Salle', city: 'Kinshasa', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: cap, plan: 'online' })).json.result;
const ev = await mk(A.c, 'Concert Invités');
const evB = await mk(Bz.c, 'Autre événement');
let r = await A.c('GET', '/api/invitation-templates');
check(r.status === 200 && r.json.templates.length >= 6 && r.json.maxPercent === 10, 'organisateur : liste des modèles et plafond (10 %)');
check((await admin('GET', '/api/invitation-templates')).status === 200, 'administrateur : modèles accessibles');
for (const [who, c] of [['commercial', team.commercial], ['finance', team.finance], ['client', await newClient(B)], ['visiteur', client(B)]]) {
  const x = await c('GET', '/api/invitation-templates');
  check(x.status === 401 || x.status === 403, `${who} : modèles refusés (${x.status})`);
}
const body = (over = {}) => ({ tierName: 'Standard', template: 'concert', guests: [{ name: 'Grace Ilunga', phone: '0821000001' }, { name: 'Papa Wemba Jr', seats: 2 }], ...over });
r = await Bz.c('POST', `/api/events/${ev.id}/invitations`, body());
check(r.status === 403, 'un organisateur ne peut pas inviter sur l\'événement d\'un autre');
r = await team.finance('POST', `/api/events/${ev.id}/invitations`, body());
check(r.status === 403, 'admin financier : refusé');
r = await (await newClient(B))('POST', `/api/events/${ev.id}/invitations`, body());
check(r.status === 403, 'client : refusé');

// ----- Validation -----
const refuse = async (b, label, code = 400) => { const x = await A.c('POST', `/api/events/${ev.id}/invitations`, b); check(x.status === code, `${label} refusé (${x.status})`, x.json); };
await refuse(body({ template: 'inconnu' }), 'modèle inconnu');
await refuse(body({ tierName: 'Inexistante' }), 'catégorie inconnue');
await refuse(body({ guests: [] }), 'aucun invité');
await refuse(body({ guests: [{ name: '' }] }), 'nom vide');
await refuse(body({ guests: [{ name: 'A', seats: 6 }] }), 'plus de 5 places pour un invité');
await refuse(body({ guests: [{ name: 'A', seats: 0 }] }), 'zéro place');
await refuse(body({ guests: [{ name: 'Dup' }, { name: 'dup' }] }), 'invité en double');
await refuse(body({ guests: Array.from({ length: 101 }, (_, i) => ({ name: `G${i}` })) }), 'plus de 100 invitations en un envoi');

// ----- Émission -----
const tierBefore = db().events.find(e => e.id === ev.id).tiers.find(t => t.name === 'Standard').sold;
const balBefore = payoutBalance(db(), ev.id);
r = await A.c('POST', `/api/events/${ev.id}/invitations`, body({ note: 'Merci de votre présence.' }));
check(r.status === 200 && r.json.result.passes.length === 3, 'trois invitations (1 + 2 places) émises', r.json);
const inv = r.json.result.passes;
check(inv.every(p => p.isInvitation && p.pricePaidUSD === 0 && p.netOrganizerUSD === 0 && p.platformFeeUSD === 0 && p.paymentRail === 'Invitation' && p.status === 'valid' && p.qrPayload), 'invitations : gratuites, nominatives, avec QR code');
check(inv[1].holderName === 'Papa Wemba Jr (place 1/2)' && inv[2].holderName === 'Papa Wemba Jr (place 2/2)' && new Set(inv.map(p => p.passCode)).size === 3, 'deux places = deux QR codes distincts');
check(db().events.find(e => e.id === ev.id).tiers.find(t => t.name === 'Standard').sold === tierBefore + 3, 'les invitations consomment des places de la catégorie');
check(payoutBalance(db(), ev.id) === balBefore, 'aucune incidence sur le solde à reverser');
const aud = db().audit.find(a => a.action === 'Invitations émises');
check(aud && /3 × Standard/.test(aud.details) && !/Grace|Wemba/.test(aud.details) && aud.role === 'organizer', 'journal d\'audit : nombre d\'invitations, sans les noms des invités');

// ----- Quota -----
const small = await mk(A.c, 'Petit événement', 20); // 10 % = 2
r = await A.c('POST', `/api/events/${small.id}/invitations`, { tierName: 'Standard', template: 'soiree', guests: [{ name: 'Un' }, { name: 'Deux' }, { name: 'Trois' }] });
check(r.status === 409 && /10 %/.test(r.json.error), 'organisateur : plafond de 10 % de la capacité', r.json);
r = await A.c('POST', `/api/events/${small.id}/invitations`, { tierName: 'Standard', template: 'soiree', guests: [{ name: 'Un' }, { name: 'Deux' }] });
check(r.status === 200, 'dans le plafond : accepté');
r = await A.c('POST', `/api/events/${small.id}/invitations`, { tierName: 'Standard', template: 'soiree', guests: [{ name: 'Quatre' }] });
check(r.status === 409, 'plafond atteint : refusé');
r = await admin('POST', `/api/events/${small.id}/invitations`, { tierName: 'Standard', template: 'vip', guests: [{ name: 'Invité d\'honneur' }] });
check(r.status === 200, 'administrateur : pas de plafond (tracé)');
const tiny = await mk(Bz.c, 'Minuscule', 5);
r = await admin('POST', `/api/events/${tiny.id}/invitations`, { tierName: 'Standard', template: 'vip', guests: Array.from({ length: 6 }, (_, i) => ({ name: `Gros ${i}` })) });
check(r.status === 409, 'plus de places que la catégorie : refusé');

// ----- Contrôle au portique : une seule entrée -----
const agentPw = (await admin('POST', '/api/users', { name: 'agent.inv', login: 'agent.inv', role: 'agent' })).json.temporaryPassword;
const ag = client(B);
await ag('POST', '/api/auth/login', { login: 'agent.inv', password: agentPw });
await ag('POST', '/api/auth/password', { currentPassword: agentPw, newPassword: 'Gombe-Porte-Inv-2026x' });
let s1 = await ag('POST', '/api/scan', { code: inv[0].qrPayload, gate: 'Porte A' });
let s2 = await ag('POST', '/api/scan', { code: inv[0].qrPayload, gate: 'Porte B' });
check(s1.json.result.outcome === 'valid_entry' && s2.json.result.outcome !== 'valid_entry', 'portique : une invitation n\'entre qu\'une seule fois', [s1.json, s2.json]);

// ----- Annulation -----
r = await A.c('POST', `/api/invitations/${inv[0].id}/cancel`, {});
check(r.status === 409, 'invitation déjà utilisée : annulation refusée');
const t1 = db().events.find(e => e.id === ev.id).tiers.find(t => t.name === 'Standard').sold;
r = await A.c('POST', `/api/invitations/${inv[1].id}/cancel`, { reason: 'ne vient plus' });
check(r.status === 200 && db().passes.find(p => p.id === inv[1].id).status === 'cancelled' && db().events.find(e => e.id === ev.id).tiers.find(t => t.name === 'Standard').sold === t1 - 1, 'annulation : place rendue à la catégorie');
s1 = await ag('POST', '/api/scan', { code: inv[1].qrPayload, gate: 'Porte A' });
check(s1.json.result.outcome !== 'valid_entry', 'invitation annulée : refusée au portique', s1.json);
check((await Bz.c('POST', `/api/invitations/${inv[2].id}/cancel`, {})).status === 403, 'autre organisateur : annulation refusée');
check((await A.c('POST', `/api/invitations/inconnue/cancel`, {})).status === 404, 'invitation inconnue : 404');

// ----- Page publique de l'invité -----
const sig = inv[2].qrSignature.replace(/^HMAC-SHA256:/, '');
let pub = await fetch(`${B}/api/public/ticket?c=${encodeURIComponent(inv[2].passCode)}&s=${sig}`).then(async x => ({ status: x.status, json: await x.json() }));
check(pub.status === 200 && pub.json.invitation?.template?.id === 'concert' && pub.json.invitation.guestName === 'Papa Wemba Jr' && pub.json.invitation.seat === 2 && pub.json.invitation.seats === 2 && pub.json.invitation.note === 'Merci de votre présence.', 'page publique : carte d\'invitation (modèle, invité, place 2/2, mot de l\'organisateur)', pub.json);
check(!JSON.stringify(pub.json).match(/pricePaid|priceUSD|netOrganizer|platformFee/), 'page publique : aucun prix ni commission');
pub = await fetch(`${B}/api/public/ticket?c=${encodeURIComponent(inv[2].passCode)}&s=${'0'.repeat(64)}`);
check(pub.status === 404, 'page publique : mauvaise signature refusée');

// ----- Argent : événement annulé, aucun remboursement dû pour les invitations -----
r = await admin('POST', `/api/events/${ev.id}/cancel`, { reason: 'Test', confirmCode: ev.code });
check(r.status === 200 && r.json.result.counts.guichetToRefund === 0 && !db().passes.some(p => p.isInvitation && p.refund), 'événement annulé : aucun remboursement dû pour les invitations', r.json);

// ----- Plafond réglable par l'administrateur -----
r = await admin('PUT', '/api/settings', { maxInvitationPercent: 60 });
check(r.status === 400, 'plafond d\'invitations au-delà de 50 % refusé');
r = await admin('PUT', '/api/settings', { maxInvitationPercent: 30 });
check(r.status === 200 && db().settings.maxInvitationPercent === 30, 'administrateur : plafond d\'invitations réglé à 30 %');
const mid = await mk(A.c, 'Réglage', 20); // 30 % = 6
r = await A.c('POST', `/api/events/${mid.id}/invitations`, { tierName: 'Standard', template: 'sport', guests: Array.from({ length: 6 }, (_, i) => ({ name: `R${i}` })) });
check(r.status === 200, 'plafond réglé à 30 % : 6 invitations sur 20 acceptées', r.json);
r = await A.c('POST', `/api/events/${mid.id}/invitations`, { tierName: 'Standard', template: 'sport', guests: [{ name: 'Septième' }] });
check(r.status === 409, 'au-delà du plafond réglé : refusé');
check((await Bz.c('PUT', '/api/settings', { maxInvitationPercent: 50 })).status === 403, 'un organisateur ne règle pas le plafond');
await admin('PUT', '/api/settings', { maxInvitationPercent: 10 });

// ----- Les ventes ne comptent pas les invitations -----
const ev3 = await mk(A.c, 'Ventes et invitations');
await A.c('POST', '/api/passes/sell', { eventId: ev3.id, tierName: 'Standard', holderName: 'Client', quantity: 2 });
await A.c('POST', `/api/events/${ev3.id}/invitations`, { tierName: 'Standard', template: 'sport', guests: [{ name: 'Inv 1' }, { name: 'Inv 2' }] });
const st = await admin('GET', '/api/state');
const sales = (st.json.passes || []).filter(p => p.eventId === ev3.id && !p.isInvitation).length;
check(sales === 2 && (st.json.passes || []).filter(p => p.eventId === ev3.id && p.isInvitation).length === 2, 'état : 2 ventes et 2 invitations distinguées');
check(payoutBalance(db(), ev3.id) === 0 || payoutBalance(db(), ev3.id) >= 0, 'solde cohérent');

finish('Invitations');
