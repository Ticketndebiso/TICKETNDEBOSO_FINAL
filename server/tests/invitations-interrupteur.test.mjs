// 3.10.93 — Onglet Invitations : activé / désactivé par l'administrateur ou le Chef d'entreprise (réactivation par l'administrateur
// validée par le Chef d'entreprise) ; photo jointe aux invitations. Autonome : TNB_VERIFY_TRACKING=1 node server/tests/invitations-interrupteur.test.mjs
import { createPaymentProvider } from '../payments.mjs';
import { bootApp, check, client, finish, newClient, verifiedOrganizer } from './qa-outils.mjs';

const ctx = await bootApp({ payment: createPaymentProvider({}) });
const { admin, team, store, B } = ctx;
const db = () => store.read();
const future = new Date(Date.now() + 10 * 86400_000).toISOString();
const A = await verifiedOrganizer(ctx);
const mk = async (c, title, cap = 200) => (await c('POST', '/api/events', { standardGates: ['Porte A'], title, venue: 'Salle', city: 'Kinshasa', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), standardPriceUSD: 10, standardCap: cap, plan: 'online' })).json.result;
const ev = await mk(A.c, 'Fête des invités');
const guests = n => Array.from({ length: n }, (_, i) => ({ name: `Invité ${Math.random().toString(36).slice(2, 7)}${i}` }));
const send = (c, body = {}, id = ev.id) => c('POST', `/api/events/${id}/invitations`, { tierName: 'Standard', template: 'concert', guests: guests(1), ...body });
const tab = (c, action, reason) => c('PUT', '/api/settings/invitations-tab', { action, ...(reason ? { reason } : {}) });
const stateOf = async c => (await c('GET', '/api/state')).json.settings.invitationsTab;

// ----- État initial : actif, et seule la direction voit le détail -----
check((await stateOf(A.c)).enabled === true && Object.keys(await stateOf(A.c)).join() === 'enabled', 'par défaut : actif ; l\'organisateur ne voit que « actif / inactif »');
let st = await stateOf(admin);
check(st.enabled === true && st.canDisable === true && st.canEnable === false && Array.isArray(st.history), 'administrateur : voit le détail, peut désactiver', st);
check((await stateOf(team.ceo)).canDisable === true, 'Chef d\'entreprise : peut désactiver');
check((await send(A.c)).status === 200, 'actif : l\'organisateur émet une invitation');

// ----- Habilitations -----
for (const [who, c] of [['organisateur', A.c], ['commercial', team.commercial], ['admin financier', team.finance], ['client', await newClient(B)], ['visiteur', client(B)]]) {
  const x = await tab(c, 'disable');
  check(x.status === 401 || x.status === 403, `${who} : ne peut pas désactiver l'onglet (${x.status})`);
}
check((await stateOf(A.c)).enabled === true, 'les refus n\'ont rien changé');
check((await tab(admin, 'nimporte')).status === 400 && (await tab(admin, undefined)).status === 400, 'action inconnue ou absente : 400');
check((await tab(admin, 'enable')).status === 409, 'activer ce qui est déjà actif : 409');
check((await tab(team.ceo, 'approve')).status === 409 && (await tab(team.ceo, 'reject')).status === 409, 'valider ou refuser sans demande : 409');

// ----- Site public : espace des hôtes (invitations payantes) -----
const H = { 'content-type': 'application/json', 'x-requested-with': 'kolapass', origin: B };
const pubCall = async (method, path, body, token) => { const r = await fetch(`${B}${path}`, { method, headers: { ...H, ...(token ? { 'x-host-token': token } : {}) }, body: body === undefined ? undefined : JSON.stringify(body) }); let json = null; try { json = await r.json(); } catch { /* vide */ } return { status: r.status, json }; };
const hostEv = { category: 'Mariage', title: 'Mariage de Jean et Marie', venue: 'Salle', city: 'Kinshasa', eventDate: future, endsAt: new Date(Date.parse(future) + 4 * 3600_000).toISOString(), honorees: ['Jean', 'Marie'] };
let seq = 0;
const startHost = () => { seq++; return pubCall('POST', '/api/public/invitations/start', { name: `Papa ${seq}`, phone: `08123459${String(10 + seq)}`, acceptPrivacy: true, event: hostEv }); };
let hs = await startHost();
check(hs.status === 201 && hs.json.token, 'actif : un hôte crée son espace', hs.json);
check((await pubCall('GET', '/api/public/events')).json.invitationsEnabled === true && (await pubCall('GET', '/api/public/invitations/config')).json.enabled === true, 'actif : le site public annonce le service ouvert');

// ----- L'administrateur désactive : tout s'arrête, les invitations déjà envoyées restent valables -----
const first = (await send(A.c)).json.result.passes[0];
let r = await tab(admin, 'disable', 'Audit en cours');
check(r.status === 200 && r.json.result.enabled === false && r.json.result.offBy === 'admin', 'administrateur : désactive', r.json);
check((await stateOf(A.c)).enabled === false, 'l\'organisateur voit « inactif »');
r = await send(A.c);
check(r.status === 403 && /désactivées/.test(r.json.error), 'organisateur : émission refusée', r.json);
check((await send(admin)).status === 403, 'administrateur : émission refusée aussi tant que l\'onglet est désactivé');
check((await A.c('GET', '/api/invitation-templates')).json.enabled === false, 'la liste des modèles annonce l\'état');
const sig = String(db().passes.find(p => p.id === first.id).qrSignature).replace(/^HMAC-SHA256:/, '');
const pub = await client(B)('GET', `/api/public/ticket?c=${encodeURIComponent(first.passCode)}&s=${encodeURIComponent(sig)}`);
check(pub.status === 200 && pub.json.status === 'valid', 'une invitation déjà envoyée reste valable (page publique)', pub.json);
check((await tab(admin, 'disable')).status === 409, 'désactiver deux fois : 409');
check((await pubCall('GET', '/api/public/events')).json.invitationsEnabled === false && (await pubCall('GET', '/api/public/invitations/config')).json.enabled === false, 'le site public annonce le service fermé (l\'onglet public disparaît)');
r = await startHost(); check(r.status === 403 && /momentanément fermé/.test(r.json.error), 'public : plus de nouvel hôte', r.json);
r = await pubCall('POST', '/api/host/events', hostEv, hs.json.token); check(r.status === 403, 'public : plus de nouvel événement d\'hôte');
r = await pubCall('POST', `/api/host/events/${hs.json.eventId}/orders`, { mode: 'individual', template: 'mariage-royal', guests: [{ name: 'Ami' }] }, hs.json.token); check(r.status === 403, 'public : plus de nouvelle commande d\'invitations');
check((await pubCall('GET', `/api/host/events/${hs.json.eventId}/dashboard`, undefined, hs.json.token)).status === 200, 'public : l\'hôte existant garde l\'accès à son tableau de bord');
check((await tab(team.ceo, 'disable')).status === 409, 'le Chef d\'entreprise ne re-désactive pas non plus');

// ----- Réactivation par l'administrateur : demande, puis validation du Chef d'entreprise -----
check((await tab(team.ceo, 'approve')).status === 409, 'aucune demande : rien à valider');
st = await stateOf(admin);
check(st.canEnable === true && st.canWithdraw === false, 'administrateur : peut demander la réactivation', st);
r = await tab(admin, 'enable', 'Contrôle terminé');
check(r.status === 200 && r.json.result.enabled === false && r.json.result.pending?.by, 'la demande ne réactive PAS l\'onglet : elle attend le Chef d\'entreprise', r.json);
check((await send(A.c)).status === 403, 'toujours désactivé pendant la demande');
check((await tab(admin, 'enable')).status === 409, 'deuxième demande : 409');
st = await stateOf(team.ceo);
check(st.canApprove === true && st.pending?.reason === 'Contrôle terminé', 'Chef d\'entreprise : voit la demande et peut la traiter', st);
check((await tab(admin, 'approve')).status === 403, 'l\'administrateur ne peut pas valider sa propre demande');
check((await tab(team.commercial, 'approve')).status === 403, 'le commercial non plus');
r = await tab(team.ceo, 'reject', 'Pas maintenant');
check(r.status === 200 && r.json.result.enabled === false && !r.json.result.pending, 'refus : reste désactivé, la demande est effacée', r.json);
r = await tab(admin, 'enable'); check(r.status === 200 && r.json.result.pending, 'l\'administrateur peut redemander');
r = await tab(admin, 'withdraw'); check(r.status === 200 && !r.json.result.pending, 'l\'administrateur retire sa demande');
check((await tab(admin, 'withdraw')).status === 409, 'rien à retirer : 409');
await tab(admin, 'enable', 'Nouvelle demande');
r = await tab(team.ceo, 'approve');
check(r.status === 200 && r.json.result.enabled === true && r.json.result.offBy === null, 'Chef d\'entreprise : valide, l\'onglet est actif', r.json);
check((await send(A.c)).status === 200, 'après validation : l\'organisateur émet de nouveau');
check((await startHost()).status === 201 && (await pubCall('GET', '/api/public/events')).json.invitationsEnabled === true, 'après validation : le site public rouvre le service');

// ----- Le Chef d'entreprise désactive : lui seul réactive -----
r = await tab(team.ceo, 'disable', 'Décision de la direction');
check(r.status === 200 && r.json.result.offBy === 'ceo', 'Chef d\'entreprise : désactive', r.json);
r = await tab(admin, 'enable');
check(r.status === 403 && /lui seul/.test(r.json.error), 'administrateur : ne peut même pas demander la réactivation', r.json);
st = await stateOf(admin);
check(st.canEnable === false && st.offBy === 'ceo', 'administrateur : l\'interface n\'offre pas la réactivation', st);
check((await tab(admin, 'approve')).status === 403 && (await tab(admin, 'withdraw')).status === 409, 'administrateur : ne valide pas, et n\'a aucune demande à retirer');
check((await send(admin)).status === 403 && (await send(A.c)).status === 403, 'émission refusée');
r = await tab(team.ceo, 'enable');
check(r.status === 200 && r.json.result.enabled === true, 'Chef d\'entreprise : réactive directement', r.json);
check((await send(A.c)).status === 200, 'réactivé : émission possible');

// ----- Journal d'audit et historique -----
const acts = db().audit.filter(a => /^Onglet Invitations/.test(a.action));
check(acts.length >= 8 && acts.some(a => /désactivé/.test(a.action) && a.role === 'admin') && acts.some(a => /réactivation validée/.test(a.action) && a.role === 'ceo') && acts.some(a => /réactivation refusée/.test(a.action)), 'chaque décision est dans le journal d\'audit (qui, rôle)', acts.map(a => a.action));
st = await stateOf(team.ceo);
check(st.history.length >= 8 && st.history.length <= 20 && st.history[0].byRole === 'ceo', 'historique gardé (20 au plus), le plus récent en tête');
check(!JSON.stringify((await A.c('GET', '/api/state')).json.settings).includes('Décision de la direction'), 'l\'organisateur ne reçoit ni les motifs ni les noms');

// ----- Photo jointe -----
const jpeg = (extra = 0) => `data:image/jpeg;base64,${Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00]), Buffer.alloc(extra, 7), Buffer.from([0xff, 0xd9])]).toString('base64')}`;
r = await send(A.c, { photo: jpeg(2000), guests: [{ name: 'Mariée Photo' }, { name: 'Famille Photo', seats: 2 }] });
check(r.status === 200 && r.json.result.passes.length === 3, 'invitations avec photo émises', r.json);
const withPhoto = r.json.result.passes;
const photoId = withPhoto[0].invitation.photoId;
check(/^img-[a-f0-9]{24}$/.test(photoId) && withPhoto.every(p => p.invitation.photoId === photoId), 'une seule photo, partagée par les trois invitations');
const media = db().media.filter(m => m.id === photoId);
check(media.length === 1 && media[0].invitationPhoto === true && media[0].eventId === ev.id && media[0].mime === 'image/jpeg', 'photo stockée une seule fois dans « media »');
const sig2 = String(db().passes.find(p => p.id === withPhoto[0].id).qrSignature).replace(/^HMAC-SHA256:/, '');
const pub2 = await client(B)('GET', `/api/public/ticket?c=${encodeURIComponent(withPhoto[0].passCode)}&s=${encodeURIComponent(sig2)}`);
check(pub2.status === 200 && pub2.json.invitation.photoId === photoId, 'la page publique de l\'invité donne la photo', pub2.json.invitation);
const img = await fetch(`${B}/api/public/media/${photoId}`);
check(img.status === 200 && img.headers.get('content-type') === 'image/jpeg', 'la photo se charge');
check(db().audit.some(a => a.action === 'Invitations émises' && /avec photo/.test(a.details)), 'journal : « avec photo »');
r = await send(A.c, { photo: 'data:image/jpeg;base64,AAAA' }); check(r.status === 400, 'fichier qui n\'est pas une image : refusé', r.json);
r = await send(A.c, { photo: 'http://exemple.cd/photo.jpg' }); check(r.status === 400, 'adresse au lieu d\'une image : refusé');
r = await send(A.c, { photo: jpeg(450 * 1024) }); check(r.status === 413 && /400 Ko/.test(r.json.error), 'photo de plus de 400 Ko : refusée', r.json);
const countBefore = db().media.length;
r = await send(A.c, { photo: jpeg(10), guests: [] }); check(r.status === 400 && db().media.length === countBefore, 'refus (aucun invité) : aucune photo orpheline conservée');
r = await send(A.c, { photoId, guests: [{ name: 'Cousin Réutilisé' }] });
check(r.status === 200 && r.json.result.passes[0].invitation.photoId === photoId && db().media.filter(m => m.invitationPhoto).length === 1, 'réutilisation de la photo d\'un lot précédent : pas de nouvelle copie');
const ev2 = await mk(A.c, 'Autre fête');
r = await send(A.c, { photoId }, ev2.id); check(r.status === 400, 'photo d\'un autre événement : refusée');
r = await send(A.c, { photoId: 'img-inconnue' }); check(r.status === 400, 'photo inconnue : refusée');
// Annulation : la photo disparaît quand plus aucune invitation active ne l'utilise
const all = db().passes.filter(p => p.isInvitation && p.invitation?.photoId === photoId);
for (const p of all.slice(0, -1)) await A.c('POST', `/api/invitations/${p.id}/cancel`, {});
check(db().media.some(m => m.id === photoId), 'photo gardée tant qu\'une invitation active l\'utilise');
await A.c('POST', `/api/invitations/${all.at(-1).id}/cancel`, {});
check(!db().media.some(m => m.id === photoId), 'dernière invitation annulée : photo retirée de la base');
// Plafond de photos par événement
const big = await mk(A.c, 'Grande salle', 2000);
let n = 0, last;
do { last = await send(admin, { photo: jpeg(10 + n), guests: guests(1) }, big.id); n++; } while (last.status === 200 && n < 40);
check(last.status === 409 && /30 photos/.test(last.json.error), 'au plus 30 photos par événement', last.json);

// ----- Les invitations d'un événement sans photo restent inchangées -----
r = await send(A.c, {}, ev2.id);
check(r.status === 200 && r.json.result.passes[0].invitation.photoId === undefined, 'sans photo : aucun champ photo', r.json);

// ----- Interface (contrôles de source : l'interface se compile chez l'utilisateur) -----
import { readFileSync } from 'node:fs';
const src = f => readFileSync(new URL(`../../src/${f}`, import.meta.url), 'utf8');
const app = src('KolaPassApp.tsx'), portal = src('components/ClientPortal.tsx'), tick = src('components/PublicTicket.tsx'), view = src('components/InvitationsView.tsx'), card = src('components/InvitationsTabCard.tsx'), revenue = src('components/InvitationRevenueView.tsx');
check(/id !== 'invitations' \|\| counts\.invitationsOn !== false/.test(app) && /invitationsOn: state\.settings\.invitationsTab\?\.enabled !== false/.test(app), 'interface : l\'onglet « Invitations offertes » est masqué quand il est désactivé');
check(/canApprove/.test(app) && /Traiter la demande/.test(app), 'interface : le Chef d\'entreprise est alerté d\'une demande de réactivation');
check(/<InvitationsTabCard/.test(revenue) && /Désactiver l'onglet/.test(card) && /Demander la réactivation/.test(card) && /Valider la réactivation/.test(card) && /Retirer ma demande/.test(card), 'interface : carte de contrôle (désactiver, demander, valider, retirer) dans Revenus invitations');
check(/invitationsEnabled !== false/.test(portal) && /invitationsOn \? \[\['invitations'/.test(portal) && /Invitations momentanément indisponibles/.test(portal), 'interface : l\'onglet public « Invitations » disparaît quand le service est fermé');
check(/InvitationCard/.test(tick) && /photoId/.test(tick), 'interface : la page de l\'invité affiche la carte du modèle avec la photo');
check(/type="file" accept="image\/\*"/.test(view) && /compressImage\(file, \{ maxSide: 1000, maxBytes: PHOTO_MAX_BYTES \}\)/.test(view) && /photoId/.test(view) && /Retirer la photo/.test(view), 'interface : choix, réduction, réutilisation et retrait de la photo');
check(/Pour quel événement/.test(view) && /Choisissez un modèle/.test(view) && /Ajoutez une photo/.test(view) && /Ajoutez vos invités/.test(view) && /Vérifiez et envoyez/.test(view) && /Aperçu de l'invitation/.test(view), 'interface : cinq étapes en langage simple et aperçu en direct');

await ctx.srv.close?.();
finish();
