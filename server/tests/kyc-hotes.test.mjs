// Contrôle d'identité (KYC) des hôtes (2.13.0) : dossier complet, majorité, pièce valide, doublons, tentatives, retrait,
// revue par l'administrateur (signaux, attestation des contrôles, images), SMS de décision, retrait de validation,
// pièce périmée, effacement à la suppression du compte. Autonome : TNB_VERIFY_TRACKING=1 node server/tests/kyc-hotes.test.mjs
import { createPaymentProvider } from '../payments.mjs';
import { namesMatch, kycDecisionSms } from '../hotes.mjs';
import { verifyAudit } from '../audit.mjs';
import { bootApp, check, client, finish, newClient } from './qa-outils.mjs';

const sent = [];
const notifier = { mode: 'console', mailReady: false, sms: async (to, text) => { sent.push({ to, text }); }, mail: async () => {} };
const ctx = await bootApp({ payment: createPaymentProvider({}), notifier });
const { admin, team, store, B } = ctx;
const db = () => store.read();
const wait = ms => new Promise(r => setTimeout(r, ms));
const verifyAll = () => store.write(d => { for (const u of d.users) if (u.verifyRequired) u.verifyRequired = []; });
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
const ALL = { identity: true, photo: true, selfie: true };
const body = (over = {}) => ({ fullName: 'Jean Mukendi Tshala', birthDate: '1985-06-15', idType: 'Passeport', idNumber: 'OB1234567', idExpiry: '2032-01-01', address: '12 avenue de la Paix, Gombe', docDataUrl: PNG, selfieDataUrl: PNG, ...over });
const host = async () => { const c = await newClient(B); await verifyAll(); return c; };
const idOf = () => db().users.filter(u => u.role === 'client').at(-1).id;
const status = async c => (await c('GET', '/api/host/me')).json.kyc;
const eventBody = () => ({ category: 'Fêtes', title: 'Fête test', venue: 'Salle', city: 'Kinshasa', eventDate: new Date(Date.now() + 9 * 86400_000).toISOString(), honorees: ['Papa'] });

// ----- Outils purs -----
check(namesMatch('Jean Mukendi Tshala', 'Jean Mukendi') && namesMatch('Mukendi Jean', 'jean mukendi tshala') && namesMatch('Éloïse Kabila', 'Eloise Kabila') && !namesMatch('Jean Mukendi', 'Client QA 0001') && !namesMatch('', 'Jean'), 'comparaison des noms : ordre, accents, différences');
check(/validee/.test(kycDecisionSms({ status: 'approved' })) && /refuse \(Photo floue\)/.test(kycDecisionSms({ status: 'rejected', reason: 'Photo floue' })), 'texte des SMS de décision');

// ----- Validation du dossier -----
const A = await host(); const Aid = idOf();
const refuse = async (over, label) => { const r = await A('POST', '/api/host/kyc', body(over)); check(r.status === 400 || r.status === 409, `dossier refusé : ${label} (${r.status})`, r.json); return r; };
await refuse({ birthDate: undefined }, 'date de naissance absente');
await refuse({ birthDate: '15/06/1985' }, 'date de naissance mal écrite');
await refuse({ birthDate: new Date(Date.now() - 17 * 365.25 * 86400_000).toISOString().slice(0, 10) }, 'mineur (17 ans)');
await refuse({ birthDate: '1890-01-01' }, 'âge impossible');
await refuse({ idExpiry: undefined }, 'passeport sans date de validité');
await refuse({ idExpiry: '2020-01-01' }, 'pièce périmée');
await refuse({ idType: 'Carte de service', docBackDataUrl: undefined }, 'pièce recto-verso sans verso');
await refuse({ selfieDataUrl: undefined }, 'selfie absent');
await refuse({ selfieDataUrl: 'data:image/png;base64,AAAA' }, 'selfie qui n\'est pas une image');
await refuse({ docBackDataUrl: 'data:text/html;base64,PGI+', idType: 'Permis de conduire' }, 'verso qui n\'est pas une image');
await refuse({ idNumber: 'AB' }, 'numéro trop court');
await refuse({ address: '' }, 'adresse vide');
check(!db().media?.some(m => m.userId === Aid), 'dossiers refusés : aucune image enregistrée');
check(!db().users.find(u => u.id === Aid).host?.kyc, 'dossiers refusés : aucun dossier créé');
// Carte d'électeur : validité facultative ; permis : recto + verso
let r = await A('POST', '/api/host/kyc', body({ idType: 'Carte d\'électeur', idExpiry: undefined, docBackDataUrl: PNG, idNumber: 'EL-998877' }));
check(r.status === 201 && r.json.kyc.status === 'pending' && !('docId' in r.json.kyc) && !('idHash' in r.json.kyc) && !('idNumber' in r.json.kyc), 'carte d\'électeur sans validité acceptée ; la réponse ne contient ni images ni numéro');
let k = db().users.find(u => u.id === Aid).host.kyc;
check(k.docId && k.backId && k.selfieId && k.birthDate === '1985-06-15' && k.idHash && db().media.filter(m => m.userId === Aid).length === 3, 'dossier complet : recto, verso, selfie, naissance, empreinte du numéro');
check((await status(A)).attemptsLeft === 4 && (await status(A)).minAge === 18, 'tentatives restantes affichées (4 sur 5)');

// ----- Retrait par l'hôte -----
r = await A('DELETE', '/api/host/kyc');
check(r.status === 200 && r.json.kyc.status === 'none' && !db().media.some(m => m.userId === Aid) && !db().users.find(u => u.id === Aid).host.kyc, 'dossier retiré : images effacées, statut remis à zéro');
check((await A('DELETE', '/api/host/kyc')).status === 409, 'retrait sans dossier en attente : refusé');

// ----- Doublons -----
r = await A('POST', '/api/host/kyc', body({ idNumber: 'OB 123-4567' }));
check(r.status === 201, 'nouveau dossier après retrait');
const Bc = await host(); const Bid = idOf();
r = await Bc('POST', '/api/host/kyc', body({ idNumber: 'ob1234567', fullName: 'Autre Personne' }));
check(r.status === 409 && /déjà utilisée/.test(r.json.error), 'même pièce (casse, espaces, tirets ignorés) sur un autre compte : refusée');
r = await Bc('POST', '/api/host/kyc', body({ idType: 'Permis de conduire', idNumber: 'OB1234567', docBackDataUrl: PNG }));
check(r.status === 201, 'même numéro mais autre type de pièce : accepté');
await Bc('DELETE', '/api/host/kyc');

// ----- Revue par l'administrateur -----
let q = (await admin('GET', '/api/admin/kyc')).json.items;
const it = q.find(x => x.userId === Aid);
check(it && it.status === 'pending' && it.fullName === 'Jean Mukendi Tshala' && it.flags.nameMismatch === true && it.flags.age >= 40 && it.flags.expired === false && it.flags.waitingDays === 0 && it.docs.front && !it.docs.back && it.docs.selfie && it.attempts === 2, 'file d\'attente : signaux (nom différent du compte, âge, validité, ancienneté, images présentes, tentatives)', it);
check(!JSON.stringify(q).match(/idHash|"docId"|"selfieId"|"backId"/), 'la file ne contient ni empreinte ni identifiants d\'images');
check((await team.finance('GET', '/api/admin/kyc')).status === 403 && (await A('GET', '/api/admin/kyc')).status === 403, 'file réservée à l\'administrateur');
// Images
check((await admin('GET', `/api/admin/kyc/${Aid}/document`)).status === 200 && (await admin('GET', `/api/admin/kyc/${Aid}/document?which=selfie`)).status === 200, 'administrateur : recto et selfie consultables');
check((await admin('GET', `/api/admin/kyc/${Aid}/document?which=back`)).status === 404, 'verso absent (passeport) : 404');
check((await admin('GET', `/api/admin/kyc/${Aid}/document?which=../etc`)).status === 400, 'type d\'image inconnu : refusé');
check((await A('GET', `/api/admin/kyc/${Aid}/document`)).status === 403 && (await team.ceo('GET', `/api/admin/kyc/${Aid}/document`)).status === 403, 'images : réservées à l\'administrateur (ni l\'hôte lui-même, ni le chef d\'entreprise)');
check(db().audit.filter(a => a.action === 'Pièce KYC consultée').some(a => /selfie/.test(a.details)) && db().audit.filter(a => a.action === 'Pièce KYC consultée').length >= 2, 'chaque consultation d\'image est au journal, avec le type');
// Décision
r = await admin('POST', `/api/admin/kyc/${Aid}/decision`, { decision: 'approved' });
check(r.status === 400 && /trois contrôles/.test(r.json.error), 'validation sans attestation : refusée');
r = await admin('POST', `/api/admin/kyc/${Aid}/decision`, { decision: 'approved', checks: { identity: true, photo: true } });
check(r.status === 400, 'validation avec contrôles incomplets : refusée');
check((await team.commercial('POST', `/api/admin/kyc/${Aid}/decision`, { decision: 'approved', checks: ALL })).status === 403, 'décision réservée à l\'administrateur');
check((await admin('POST', `/api/admin/kyc/${Aid}/decision`, { decision: 'x' })).status === 400, 'décision inconnue refusée');
const n0 = sent.length;
r = await admin('POST', `/api/admin/kyc/${Aid}/decision`, { decision: 'rejected', reason: 'Selfie flou' });
await wait(200);
check(r.status === 200 && sent.length === n0 + 1 && /refuse/.test(sent.at(-1).text) && /Selfie flou/.test(sent.at(-1).text) && sent.at(-1).to === db().users.find(u => u.id === Aid).phone, 'refus : SMS au titulaire avec le motif');
check(!JSON.stringify(r.json).match(/idHash|docId/) && (await status(A)).reason === 'Selfie flou', 'l\'hôte voit le motif du refus');
r = await A('POST', '/api/host/kyc', body({ idNumber: 'OB1234567' }));
check(r.status === 201, 'après un refus : nouveau dossier possible, même pièce (l\'ancien est refusé)');
r = await admin('POST', `/api/admin/kyc/${Aid}/decision`, { decision: 'approved', checks: ALL });
await wait(200);
k = db().users.find(u => u.id === Aid).host.kyc;
check(r.status === 200 && k.status === 'approved' && k.checks.selfie === true && k.decidedBy && /validee/.test(sent.at(-1).text), 'validation : attestation enregistrée, SMS « validée »');
check((await admin('POST', `/api/admin/kyc/${Aid}/decision`, { decision: 'approved', checks: ALL })).status === 409, 'dossier déjà traité : refusé');
check((await A('POST', '/api/host/kyc', body())).status === 409 && (await A('DELETE', '/api/host/kyc')).status === 409, 'identité validée : pas de nouveau dossier, pas de retrait');
r = await A('POST', '/api/host/events', eventBody());
check(r.status === 201, 'hôte validé : crée son événement');
const evId = r.json.event.id;

// ----- Retrait de la validation -----
check((await admin('POST', `/api/admin/kyc/${Aid}/revoke`, {})).status === 400, 'retrait de validation : motif obligatoire');
check((await team.finance('POST', `/api/admin/kyc/${Aid}/revoke`, { reason: 'x' })).status === 403, 'retrait de validation réservé à l\'administrateur');
const po = await A('POST', `/api/host/events/${evId}/orders`, { mode: 'individual', guests: [{ name: 'Invité Test', phone: '0811111111' }] });
await A('POST', `/api/orders/${po.json.order.id}/simulate`, { outcome: 'paid' });
const pass = db().passes.find(p => p.eventId === evId && p.hostInvitation);
r = await admin('POST', `/api/admin/kyc/${Aid}/revoke`, { reason: 'Pièce contestée par les autorités' });
check(r.status === 200 && (await status(A)).status === 'rejected', 'validation retirée : l\'hôte repasse en « refusé » avec le motif');
check((await A('POST', '/api/host/events', eventBody())).status === 403 && (await A('POST', `/api/host/events/${evId}/orders`, { mode: 'individual', guests: [{ name: 'Autre', phone: '0811111112' }] })).status === 403, 'sans validation : plus d\'événement ni de commande');
const view = await fetch(`${B}/api/public/rsvp?c=${pass.passCode}&s=${JSON.parse(pass.qrPayload).sig}`);
check(view.status === 200, 'les invitations déjà émises restent consultables par les invités');
check((await admin('POST', `/api/admin/kyc/${Aid}/revoke`, { reason: 'bis' })).status === 409, 'retrait sur un dossier non validé : refusé');

// ----- Pièce périmée -----
r = await A('POST', '/api/host/kyc', body({ idNumber: 'OB1234567' }));
await admin('POST', `/api/admin/kyc/${Aid}/decision`, { decision: 'approved', checks: ALL });
check((await A('POST', '/api/host/events', eventBody())).status === 201, 'revalidé : peut créer un événement');
await store.write(d => { d.users.find(u => u.id === Aid).host.kyc.idExpiry = new Date(Date.now() - 86400_000).toISOString().slice(0, 10); });
const me = (await A('GET', '/api/host/me')).json;
check(me.kyc.status === 'expired' && me.verification.kyc === 'expired', 'pièce arrivée à échéance : statut « expired »');
r = await A('POST', '/api/host/events', eventBody());
check(r.status === 403 && /échéance/.test(r.json.error), 'pièce périmée : création bloquée avec un message clair');
q = (await admin('GET', '/api/admin/kyc')).json.items.find(x => x.userId === Aid);
check(q.status === 'expired' && q.flags.expired === true, 'l\'administrateur voit « expiré »');
r = await A('POST', '/api/host/kyc', body({ idNumber: 'OB1234567', idExpiry: '2033-05-05' }));
check(r.status === 201, 'renouvellement : nouveau dossier possible');

// ----- Tentatives -----
const C = await host(); const Cid = idOf();
let last;
for (let i = 1; i <= 5; i++) { last = await C('POST', '/api/host/kyc', body({ idNumber: `ZZ00000${i}` })); if (i < 5) await C('DELETE', '/api/host/kyc'); }
check(last.status === 201, 'cinq dossiers envoyés');
await admin('POST', `/api/admin/kyc/${Cid}/decision`, { decision: 'rejected', reason: 'Illisible' });
r = await C('POST', '/api/host/kyc', body({ idNumber: 'ZZ000009' }));
check(r.status === 429 && /assistance/.test(r.json.error) && (await status(C)).attemptsLeft === 0, 'au-delà de cinq dossiers : refusé, assistance à contacter');

// ----- Suppression du compte : dossier et images effacés -----
const D = client(B);
await D('POST', '/api/public/register', { name: 'Hôte Supprimé', phone: '0993099777', password: 'Supprime-Moi-2026x', acceptPrivacy: true });
await verifyAll();
const Did = db().users.find(u => u.name === 'Hôte Supprimé').id;
check((await D('POST', '/api/host/kyc', body({ idNumber: 'DEL123456' }))).status === 201 && db().media.filter(m => m.userId === Did).length === 2, 'dossier avant suppression : 2 images');
r = await D('POST', '/api/me/supprimer', { password: 'Supprime-Moi-2026x' });
check(r.status === 200 && !db().media.some(m => m.userId === Did) && !db().users.find(u => u.id === Did).host, 'compte supprimé : images et dossier KYC effacés');
check(!JSON.stringify(db().users.find(u => u.id === Did)).includes('DEL123456'), 'le numéro de pièce n\'est plus nulle part dans le compte');

// ----- Journal -----
const acts = new Set(db().audit.map(a => a.action));
check(['KYC soumis', 'KYC retiré', 'KYC validé', 'KYC refusé', 'KYC retiré par l\'administrateur', 'Pièce KYC consultée'].every(a => acts.has(a)), 'journal : soumission, retrait, validation, refus, retrait de validation, consultation');
check(!db().audit.some(a => /OB1234567|Mukendi|1985-06-15/.test(a.details || '')) && verifyAudit(db()).ok, 'journal : ni numéro de pièce, ni nom, ni naissance ; chaîne intacte');

ctx.srv.close();
finish('kyc-hotes');
