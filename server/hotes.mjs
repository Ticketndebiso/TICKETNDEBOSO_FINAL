// server/hotes.mjs — invitations numériques PAYANTES pour les « hôtes » (2.13.0).
//
// Un hôte (mariage, fête, soirée de gala, conférence, réunion d'affaires) crée son compte en ligne (téléphone ou
// compte Google), passe un contrôle d'identité (KYC) validé par l'administrateur, crée son événement, puis
// commande ses invitations : 0,62 $ chacune, payées en Mobile Money AVANT l'émission.
//   - mode « groupe » : un groupe = une table ; chaque membre reçoit SON invitation (QR code distinct, unique,
//     signé par le serveur) ;
//   - mode « individu » : une invitation, une personne.
// Après paiement, chaque invité reçoit un SMS avec un lien pour confirmer sa présence (au plus tard 3 jours avant
// l'événement ; un rappel part la veille de cette échéance). L'hôte suit réponses et présence dans son tableau de bord.
//
// TNB ne fait que vendre l'invitation et contrôler l'entrée : l'organisateur de la fête, c'est l'hôte.
import crypto from 'node:crypto';
import { registerClientPurge, HttpError, ORDER_TTL_MS, internals, newId, nextReference, registerOrderIssuer, audit, seatsLeft, parseEventImage, failOrder, parseEndsAt, endsAtOf } from './kolapass.mjs';
import { INVITATION_TEMPLATES, HOST_TEMPLATES, templateById, templateView } from './invitation-templates.mjs';
import { amountIn, normalizePhone } from './payments.mjs';
import { DEFAULT_INVITATION_PRICE_USD, invitationPricing, unitPriceFor } from './invitation-pricing.mjs';
import { sealRecord } from './fieldcrypto.mjs';
import { verifyPassSignature, openSecret, signPass, signRsvp, verifyRsvpSignature } from './auth.mjs';
import { unwrap } from './tracking.mjs';

const { buildPass, findEvent, notArchived, usedPassCodes, gateNewPasses, attachEventImage, railForPhone, round2, nowIso, str } = internals;

export { HOST_TEMPLATES, templateView };
export const HOST_CATEGORIES = ['Mariage', 'Fêtes', 'Soirée de gala', 'Conférence', 'Réunion d\'affaires'];
export const INVITATION_PRICE_USD = DEFAULT_INVITATION_PRICE_USD; // prix par défaut ; l'administrateur peut le modifier (3.0.8)
export const MAX_INVITES_PER_ORDER = 300;
export const MAX_GROUP_MEMBERS = 100;
export const MAX_HOST_GUESTS = 3000;
export const MAX_HOST_EVENTS = 20;
export const RSVP_DEADLINE_DAYS = 3;
export const KYC_ID_TYPES = ['Carte d\'électeur', 'Passeport', 'Permis de conduire', 'Carte de service', 'Autre pièce officielle'];
const DAY = 86400_000;
const DEFAULT_TEMPLATE = { 'Mariage': 'mariage-royal', 'Fêtes': 'fete-confetti', 'Soirée de gala': 'gala-prestige', 'Conférence': 'conference-pro', 'Réunion d\'affaires': 'affaires-executif' };
const CONTROL = /[\u0000-\u001f\u007f\u2028\u2029<>]/;

/** Texte propre : sans contrôle, balise ni formule de tableur. */
/**
 * Adresses et liens web : refusés dans tous les textes saisis par un hôte. Ces textes partent par SMS depuis l'expéditeur
 * de la plateforme (intitulé, lieu, organisateur, noms, motif d'annulation) : sans ce filtre, un hôte pourrait faire
 * envoyer un lien d'hameçonnage à n'importe quel numéro en payant 0,62 $.
 */
const LINK = /(?:[a-z][a-z0-9+.-]{1,12}:\/\/|\bwww\.|\bwa\.me\b|\bt\.me\b|\bbit\.ly\b|\b[a-z0-9-]{2,}\.(?:com|net|org|info|biz|cd|io|co|me|app|link|ly|gl|xyz|top|site|online|shop|club|live|tk|ml|ga|cf|gq|ws|cc|tv|fr|be|cm|ug|rw)\b)/i;
export const hasLink = s => LINK.test(String(s ?? ''));
function clean(v, field, { max = 120, min = 0, required = false } = {}) {
  const s = String(v ?? '').normalize('NFC').replace(/\s+/g, ' ').trim();
  if (!s) { if (required) throw new HttpError(400, `${field} : champ obligatoire.`); return ''; }
  if (CONTROL.test(s)) throw new HttpError(400, `${field} : caractères interdits.`);
  if (/^[=@]|^\+(?![\d\s(])/.test(s)) throw new HttpError(400, `${field} : texte invalide.`);
  if (LINK.test(s)) throw new HttpError(400, `${field} : les adresses et liens web ne sont pas acceptés.`);
  if (s.length < min) throw new HttpError(400, `${field} : trop court.`);
  if (s.length > max) throw new HttpError(400, `${field} : ${max} caractères au plus.`);
  return s;
}
const phoneOf = (v, field) => {
  const p = normalizePhone(v);
  if (!p) throw new HttpError(400, `${field} : numéro de téléphone invalide (ex. 0812345678).`);
  return `+${p}`;
};
const isHost = u => u?.role === 'client';

// ---------------------------------------------------------------------------
// KYC
// ---------------------------------------------------------------------------
/** none | pending | approved | rejected | expired (pièce périmée : à renouveler). */
export function kycStatusOf(u, now = Date.now()) {
  const k = u?.host?.kyc;
  if (!k) return 'none';
  if (k.status === 'approved' && k.idExpiry && Date.parse(`${k.idExpiry}T23:59:59Z`) < now) return 'expired';
  return k.status;
}
export const KYC_MAX_ATTEMPTS = 5;
export const KYC_CHECKS = ['identity', 'photo', 'selfie'];
export const KYC_MIN_AGE = 18;
const DOC_KINDS = { front: 'docId', back: 'backId', selfie: 'selfieId' };

const normId = v => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
/** Empreinte du numéro de pièce (comparer deux comptes sans stocker le numéro en clair à côté). */
const idHashOf = (db, type, number) => crypto.createHmac('sha256', openSecret(db.secret)).update(`kyc|${type}|${normId(number)}`).digest('hex').slice(0, 32);
const ymd = (v, field, { required = false } = {}) => {
  const s = String(v ?? '').trim();
  if (!s) { if (required) throw new HttpError(400, `${field} : champ obligatoire.`); return ''; }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(Date.parse(`${s}T00:00:00Z`))) throw new HttpError(400, `${field} : date invalide (AAAA-MM-JJ).`);
  return s;
};
const ageOf = (birth, now = Date.now()) => { const b = new Date(`${birth}T00:00:00Z`); const n = new Date(now); let a = n.getUTCFullYear() - b.getUTCFullYear(); if (n.getUTCMonth() < b.getUTCMonth() || (n.getUTCMonth() === b.getUTCMonth() && n.getUTCDate() < b.getUTCDate())) a--; return a; };
const tokens = v => String(v || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^a-z]+/).filter(x => x.length > 1);
/** Les noms se ressemblent-ils ? (au moins la moitié des mots de l'un se retrouvent dans l'autre) */
export const namesMatch = (a, b) => { const x = tokens(a), y = new Set(tokens(b)); if (!x.length || !y.size) return false; return x.filter(t => y.has(t)).length >= Math.ceil(Math.min(x.length, y.size) / 2); };

function storeKycImage(db, u, dataUrl, label) {
  const img = parseEventImage(dataUrl);
  const media = { id: `kyc-${crypto.randomBytes(12).toString('hex')}`, mime: img.mime, data: img.clean.toString('base64'), size: img.clean.length, userId: u.id, private: true, label, createdAt: nowIso() };
  db.media.unshift(media);
  return media.id;
}
function purgeKycImages(db, k) {
  const ids = new Set(Object.values(DOC_KINDS).map(f => k?.[f]).filter(Boolean));
  if (ids.size) db.media = (db.media || []).filter(m => !ids.has(m.id));
}

/**
 * L'hôte envoie son dossier : identité (nom, naissance, pièce, numéro, validité, adresse), photo de la pièce (recto, et verso
 * sauf passeport) et un selfie. Majeur, pièce non périmée, pièce jamais utilisée par un autre compte. Revue par l'administrateur.
 */
export function submitKyc(db, u, body = {}) {
  if (!isHost(u)) throw new HttpError(403, 'Le contrôle d\'identité concerne les comptes clients.');
  const st = kycStatusOf(u);
  if (st === 'approved') throw new HttpError(409, 'Votre identité est déjà validée.');
  if (st === 'pending') throw new HttpError(409, 'Votre dossier est en cours de vérification.');
  if ((u.host?.kycAttempts || 0) >= KYC_MAX_ATTEMPTS) throw new HttpError(429, `${KYC_MAX_ATTEMPTS} dossiers déjà envoyés : contactez l'assistance de la billetterie.`);
  const fullName = clean(body.fullName, 'Nom complet', { min: 3, required: true });
  const birthDate = ymd(body.birthDate, 'Date de naissance', { required: true });
  const age = ageOf(birthDate);
  if (age < KYC_MIN_AGE) throw new HttpError(400, `Il faut avoir au moins ${KYC_MIN_AGE} ans pour ouvrir un compte hôte.`);
  if (age > 110) throw new HttpError(400, 'Date de naissance invalide.');
  const idType = KYC_ID_TYPES.includes(body.idType) ? body.idType : null;
  if (!idType) throw new HttpError(400, 'Type de pièce d\'identité invalide.');
  const idNumber = clean(body.idNumber, 'Numéro de la pièce', { max: 40, min: 4, required: true });
  const idExpiry = ymd(body.idExpiry, 'Date de fin de validité de la pièce', { required: idType !== 'Carte d\'électeur' });
  if (idExpiry && Date.parse(`${idExpiry}T23:59:59Z`) < Date.now()) throw new HttpError(400, 'Cette pièce est périmée : présentez une pièce en cours de validité.');
  const address = clean(body.address, 'Adresse', { max: 200, min: 5, required: true });
  if (!u.phone) throw new HttpError(400, 'Ajoutez d\'abord votre numéro de téléphone (Mon compte), puis faites-le vérifier.');
  if (!body.docDataUrl) throw new HttpError(400, 'Joignez la photo (recto) de votre pièce d\'identité.');
  if (idType !== 'Passeport' && !body.docBackDataUrl) throw new HttpError(400, 'Joignez aussi le verso de votre pièce d\'identité.');
  if (!body.selfieDataUrl) throw new HttpError(400, 'Joignez un selfie : votre visage, avec votre pièce à côté si possible.');
  const idHash = idHashOf(db, idType, idNumber);
  if (db.users.some(x => x.id !== u.id && x.host?.kyc?.idHash === idHash && ['pending', 'approved'].includes(x.host.kyc.status))) throw new HttpError(409, 'Cette pièce d\'identité est déjà utilisée par un autre compte.');
  // Toutes les images sont vérifiées AVANT d'écrire quoi que ce soit.
  parseEventImage(body.docDataUrl); if (body.docBackDataUrl) parseEventImage(body.docBackDataUrl); parseEventImage(body.selfieDataUrl);
  db.media ||= [];
  purgeKycImages(db, u.host?.kyc);
  const docId = storeKycImage(db, u, body.docDataUrl, 'recto');
  const backId = body.docBackDataUrl ? storeKycImage(db, u, body.docBackDataUrl, 'verso') : undefined;
  const selfieId = storeKycImage(db, u, body.selfieDataUrl, 'selfie');
  u.host = { ...(u.host || {}), kycAttempts: (u.host?.kycAttempts || 0) + 1, kyc: { status: 'pending', fullName, birthDate, idType, idNumber, idExpiry: idExpiry || undefined, address, phone: u.phone, docId, backId, selfieId, idHash, submittedAt: nowIso() } };
  audit(db, u, 'KYC soumis', `compte ${u.id} — dossier n° ${u.host.kycAttempts}`);
  return u.host.kyc;
}

/** L'hôte retire son dossier en attente (erreur de saisie) : les images sont effacées. */
export function withdrawKyc(db, u) {
  if (!isHost(u)) throw new HttpError(403, 'Réservé aux comptes clients.');
  if (kycStatusOf(u) !== 'pending') throw new HttpError(409, 'Aucun dossier en attente.');
  purgeKycImages(db, u.host.kyc);
  u.host = { ...u.host, kyc: undefined };
  audit(db, u, 'KYC retiré', `compte ${u.id}`);
}

/** Vue du dossier pour l'hôte : jamais les images ni l'empreinte. */
export function kycOwnView(u) {
  const k = u?.host?.kyc || {};
  return {
    status: kycStatusOf(u), reason: k.reason, submittedAt: k.submittedAt, decidedAt: k.decidedAt, idExpiry: k.idExpiry,
    attemptsLeft: Math.max(0, KYC_MAX_ATTEMPTS - (u?.host?.kycAttempts || 0)), minAge: KYC_MIN_AGE,
  };
}

/** Liste pour l'administrateur, avec les signaux utiles à la revue (doublon, nom différent, âge, pièce périmée, ancienneté). */
export function kycQueue(db, u, now = Date.now()) {
  if (u?.role !== 'admin') throw new HttpError(403, 'Réservé à l\'administrateur.');
  const byHash = new Map();
  for (const x of db.users) { const k = x.host?.kyc; if (k?.idHash && ['pending', 'approved'].includes(k.status)) byHash.set(k.idHash, [...(byHash.get(k.idHash) || []), x.id]); }
  const items = db.users.filter(x => x.host?.kyc).map(x => {
    const k = x.host.kyc;
    const { idHash, docId, backId, selfieId, ...pub } = k;
    return {
      userId: x.id, name: x.name, phone: x.phone, email: x.email, ...pub, status: kycStatusOf(x, now),
      docs: { front: !!docId, back: !!backId, selfie: !!selfieId },
      attempts: x.host.kycAttempts || 1, googleAccount: !!x.googleSub, phoneVerified: !!x.phoneVerifiedAt,
      flags: {
        duplicate: (byHash.get(idHash) || []).filter(id => id !== x.id).length > 0,
        nameMismatch: !namesMatch(k.fullName, x.name),
        age: k.birthDate ? ageOf(k.birthDate, now) : null,
        expired: !!k.idExpiry && Date.parse(`${k.idExpiry}T23:59:59Z`) < now,
        waitingDays: k.status === 'pending' ? Math.floor((now - Date.parse(k.submittedAt)) / 86400_000) : 0,
      },
    };
  });
  return items.sort((a, b) => (a.status === 'pending' ? 0 : 1) - (b.status === 'pending' ? 0 : 1) || String(a.status === 'pending' ? a.submittedAt : b.submittedAt).localeCompare(String(a.status === 'pending' ? b.submittedAt : a.submittedAt))).slice(0, 500);
}

/** Décision : approuver exige que l'administrateur atteste les trois contrôles (identité, photo de la pièce, selfie). */
export function decideKyc(db, u, userId, body = {}) {
  if (u?.role !== 'admin') throw new HttpError(403, 'Réservé à l\'administrateur.');
  const x = db.users.find(y => y.id === userId);
  if (!x?.host?.kyc) throw new HttpError(404, 'Dossier introuvable.');
  if (x.host.kyc.status !== 'pending') throw new HttpError(409, 'Ce dossier a déjà été traité.');
  const decision = body.decision;
  if (!['approved', 'rejected'].includes(decision)) throw new HttpError(400, 'Décision invalide.');
  const reason = clean(body.reason, 'Motif', { max: 300, required: decision === 'rejected' });
  if (decision === 'approved') {
    const checks = body.checks || {};
    if (!KYC_CHECKS.every(c => checks[c] === true)) throw new HttpError(400, 'Cochez les trois contrôles (identité conforme à la pièce, pièce lisible et valide, selfie correspondant) avant de valider.');
  }
  Object.assign(x.host.kyc, { status: decision, decidedAt: nowIso(), decidedBy: u.name, decidedById: u.id, reason: reason || undefined, checks: decision === 'approved' ? { identity: true, photo: true, selfie: true } : undefined });
  audit(db, u, decision === 'approved' ? 'KYC validé' : 'KYC refusé', `compte ${x.id}${reason ? ` — ${reason}` : ''}`);
  return x.host.kyc;
}

/** Retrait de la validation (fraude, pièce contestée) : l'hôte ne peut plus créer d'événement ni commander ; les invitations déjà émises restent valables. */
export function revokeKyc(db, u, userId, body = {}) {
  if (u?.role !== 'admin') throw new HttpError(403, 'Réservé à l\'administrateur.');
  const x = db.users.find(y => y.id === userId);
  if (!x?.host?.kyc) throw new HttpError(404, 'Dossier introuvable.');
  if (x.host.kyc.status !== 'approved') throw new HttpError(409, 'Seule une identité validée peut être retirée.');
  const reason = clean(body.reason, 'Motif', { max: 300, required: true });
  Object.assign(x.host.kyc, { status: 'rejected', reason, decidedAt: nowIso(), decidedBy: u.name, decidedById: u.id, revokedAt: nowIso(), checks: undefined });
  audit(db, u, 'KYC retiré par l\'administrateur', `compte ${x.id} — ${reason}`);
  return x.host.kyc;
}

/** Texte du SMS envoyé à l'hôte après la décision. */
export const kycDecisionSms = k => (k.status === 'approved'
  ? 'Ticket Nde Biso : votre identité est validee. Vous pouvez creer votre evenement et vos invitations.'
  : `Ticket Nde Biso : votre dossier d'identite est refuse${k.reason ? ` (${String(k.reason).slice(0, 90)})` : ''}. Vous pouvez envoyer un nouveau dossier.`);

/** Image d'un dossier (recto, verso, selfie) pour l'administrateur ; chaque consultation est tracée. */
export function kycDocument(db, u, userId, which = 'front') {
  if (u?.role !== 'admin') throw new HttpError(403, 'Réservé à l\'administrateur.');
  const field = DOC_KINDS[which];
  if (!field) throw new HttpError(400, 'Pièce inconnue.');
  const x = db.users.find(y => y.id === userId);
  const m = x?.host?.kyc && (db.media || []).find(z => z.id === x.host.kyc[field]);
  if (!m) throw new HttpError(404, 'Pièce introuvable.');
  audit(db, u, 'Pièce KYC consultée', `compte ${x.id} — ${which}`);
  return m;
}
/** Suppression du compte : images et dossier KYC effacés. */
export function purgeHostKyc(db, userId) {
  const x = db.users.find(y => y.id === userId);
  if (!x?.host) return;
  purgeKycImages(db, x.host.kyc);
  db.media = (db.media || []).filter(m => m.userId !== userId || !m.private);
  x.host = undefined;
}

/** 2.13.0 : aucun compte ni contrôle d'identité n'est exigé (le paiement avant émission est le garde-fou). Le KYC reste facultatif. */
function requireHost(db, u) {
  if (!isHost(u) || u.active === false) throw new HttpError(403, 'Accès réservé à l\'organisateur de l\'événement.');
}

// ---------------------------------------------------------------------------
// Événements de l'hôte
// ---------------------------------------------------------------------------
export const MAX_ENTRY_PRICE_USD = 10000;
/** Accès de l'événement : entrée gratuite (« free ») ou payante (« paid », prix d'entrée réglé sur place) ; les invitations numériques, elles, restent payantes (0,62 $). */
// ---------------------------------------------------------------------------
// Faire-part détaillé (3.0.4) : page d'invitation riche de l'événement (inspirée d'un éditeur de faire-part) :
// ambiance de couleurs, rendu des photos, lieux de la cérémonie et de la réception, programme, thème, contact.
// Tout est du texte court nettoyé (jamais du HTML) ; les liens « Ouvrir dans Maps » sont construits par l'écran
// à partir de l'adresse, sans adresse web saisie par l'utilisateur.
export const FAIRE_AMBIANCES = ['classique', 'africain', 'tradition', 'moderne', 'religieux', 'minimal', 'boheme', 'royal', 'champetre'];
export const FAIRE_FILTERS = ['natural', 'bright', 'warm', 'bw'];
export const FAIRE_MAX_STEPS = 12;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
function cleanPlace(x, field) {
  if (!x || typeof x !== 'object' || Array.isArray(x)) return undefined;
  const time = String(x.time ?? '').trim();
  if (time && !HHMM.test(time)) throw new HttpError(400, `${field} : heure au format HH:MM (ex. 15:30).`);
  const o = { label: clean(x.label, `${field} (intitulé)`, { max: 60 }), time, place: clean(x.place, `${field} (lieu)`, { max: 120 }), address: clean(x.address, `${field} (adresse)`, { max: 200 }) };
  return Object.values(o).some(Boolean) ? Object.fromEntries(Object.entries(o).filter(([, v]) => v)) : undefined;
}
export function cleanFaire(input) {
  if (input === null) return undefined;
  if (typeof input !== 'object' || Array.isArray(input)) throw new HttpError(400, 'Faire-part : format invalide.');
  const contrast = Math.round(Number(input.contrast ?? 100));
  if (!Number.isFinite(contrast)) throw new HttpError(400, 'Faire-part : contraste invalide.');
  if (input.program !== undefined && !Array.isArray(input.program)) throw new HttpError(400, 'Faire-part : programme invalide.');
  if ((input.program || []).length > FAIRE_MAX_STEPS) throw new HttpError(400, `Programme : ${FAIRE_MAX_STEPS} étapes au plus.`);
  const program = (input.program || []).map(st => {
    const time = String(st?.time ?? '').trim();
    if (!HHMM.test(time)) throw new HttpError(400, 'Programme : chaque étape a une heure au format HH:MM.');
    return { time, label: clean(st?.label, 'Programme (étape)', { max: 80, required: true }) };
  }).sort((a, b) => a.time.localeCompare(b.time));
  const f = {
    ambiance: FAIRE_AMBIANCES.includes(input.ambiance) ? input.ambiance : 'classique',
    photoFilter: FAIRE_FILTERS.includes(input.photoFilter) ? input.photoFilter : 'natural',
    contrast: Math.min(150, Math.max(50, contrast)),
    families: clean(input.families, 'Familles', { max: 100 }),
    intro: clean(input.intro, 'Texte d\'invitation', { max: 160 }),
    ceremony: cleanPlace(input.ceremony, 'Cérémonie'),
    reception: cleanPlace(input.reception, 'Réception'),
    theme: clean(input.theme, 'Thème', { max: 80 }),
    program: program.length ? program : undefined,
    contact: clean(input.contact, 'Contact', { max: 80 }),
    rsvpNote: clean(input.rsvpNote, 'Mot de confirmation', { max: 160 }),
  };
  return Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined && v !== ''));
}

function cleanAccess(body, prev = {}) {
  const admission = body.admission !== undefined ? body.admission : (prev.admission || 'free');
  if (!['free', 'paid'].includes(admission)) throw new HttpError(400, 'Entrée : « free » (gratuite) ou « paid » (payante).');
  let entryPriceUSD = 0;
  if (admission === 'paid') {
    entryPriceUSD = Math.round(Number(body.entryPriceUSD !== undefined ? body.entryPriceUSD : prev.entryPriceUSD) * 100) / 100;
    if (!Number.isFinite(entryPriceUSD) || entryPriceUSD <= 0 || entryPriceUSD > MAX_ENTRY_PRICE_USD) throw new HttpError(400, `Prix d'entrée : entre 0,01 $ et ${MAX_ENTRY_PRICE_USD} $.`);
  }
  const invitationsAllowed = body.invitationsAllowed !== undefined ? body.invitationsAllowed !== false : prev.invitationsAllowed !== false;
  return { admission, entryPriceUSD, invitationsAllowed };
}

export function createHostEvent(db, u, body = {}) {
  requireHost(db, u);
  const category = HOST_CATEGORIES.includes(body.category) ? body.category : null;
  if (!category) throw new HttpError(400, `Catégorie : ${HOST_CATEGORIES.join(', ')}.`);
  const title = clean(body.title, 'Intitulé de l\'invitation', { max: 120, min: 3, required: true });
  const venue = clean(body.venue, 'Lieu', { max: 120, required: true });
  const city = clean(body.city, 'Ville', { max: 80 });
  const date = new Date(body.eventDate);
  if (Number.isNaN(date.getTime())) throw new HttpError(400, 'Date de l\'événement invalide.');
  if (date.getTime() < Date.now() + 3600_000) throw new HttpError(400, 'La date de l\'événement doit être dans le futur.');
  const endsAt = parseEndsAt(body.endsAt, date.getTime());
  const honorees = (Array.isArray(body.honorees) ? body.honorees : []).map(h => clean(h, 'Personne à l\'honneur', { max: 80 })).filter(Boolean).slice(0, 2);
  if (category === 'Mariage' && !honorees.length) throw new HttpError(400, 'Indiquez le nom des mariés (une ou deux personnes à l\'honneur).');
  const access = cleanAccess(body);
  const faire = body.faire !== undefined ? cleanFaire(body.faire) : undefined;
  const image = body.imageDataUrl ? parseEventImage(body.imageDataUrl) : null;
  if (db.events.filter(e => e.ownerId === u.id && e.hostEvent && e.status !== 'completed' && !e.cancelled).length >= MAX_HOST_EVENTS) throw new HttpError(429, `${MAX_HOST_EVENTS} événements actifs au plus.`);
  const ev = {
    id: newId('evt'), code: nextReference('EVT', db.events.map(e => e.code), 2),
    title, category, hostEvent: true, honorees,
    organizerName: clean(body.organizerName, 'Organisateur', { max: 120 }) || u.name,
    organizerPhone: u.phone || '',
    venue, city, eventDate: date.toISOString(), endsAt: endsAt.toISOString(),
    tiers: [{ id: newId('tier'), name: 'Standard', priceUSD: access.entryPriceUSD, capacity: MAX_HOST_GUESTS, sold: 0 }],
    gates: [{ name: 'Entrée principale', kind: 'Standard' }],
    commissionRatePercent: 0, status: 'upcoming',
    description: clean(body.description, 'Description', { max: 600 }),
    onlineSale: false, ...(faire ? { faire } : {}), admission: access.admission, entryPriceUSD: access.entryPriceUSD, invitationsAllowed: access.invitationsAllowed, ownerId: u.id, approval: 'approved', createdAt: nowIso(),
  };
  db.events.unshift(ev);
  if (image) attachEventImage(db, ev, image);
  audit(db, u, 'Événement d\'hôte créé', `${ev.code} — ${category}`);
  return ev;
}

const myEvent = (db, u, id) => {
  const ev = db.events.find(e => e.id === id);
  if (!ev || !ev.hostEvent || ev.ownerId !== u.id) throw new HttpError(404, 'Événement introuvable.');
  notArchived(ev);
  return ev;
};
export const rsvpDeadlineOf = ev => new Date(Date.parse(ev.eventDate) - RSVP_DEADLINE_DAYS * DAY).toISOString();

export function hostEventsView(db, u) {
  return db.events.filter(e => e.hostEvent && e.ownerId === u.id).map(e => {
    const ps = unwrap(db.passes).filter(p => p.eventId === e.id && p.status !== 'cancelled');
    return { id: e.id, code: e.code, faire: e.faire || null, title: e.title, category: e.category, eventDate: e.eventDate, endsAt: new Date(endsAtOf(e)).toISOString(), venue: e.venue, city: e.city, honorees: e.honorees, imageId: e.imageId, organizerName: e.organizerName, admission: e.admission || 'free', entryPriceUSD: e.entryPriceUSD || 0, invitationsAllowed: e.invitationsAllowed !== false, invitations: ps.length, rsvpDeadline: rsvpDeadlineOf(e), published: isEventPublished(db, e), cancelled: !!e.cancelled, closed: !!e.hostClosed, eventOver: Date.parse(e.eventDate) <= Date.now() };
  });
}

// ---------------------------------------------------------------------------
// Modèle PERSONNALISÉ : l'hôte compose lui-même la carte de son événement (couleurs, décor, police, icône, titre, mot)
// ---------------------------------------------------------------------------
export const DESIGN_PATTERNS = ['plain', 'frame', 'floral', 'confetti', 'lines', 'grid', 'minimal', 'sparkles', 'deco', 'damask', 'foil'];
export const DESIGN_FONTS = ['sans', 'serif', 'script'];
export const DESIGN_ICONS = ['💍', '💐', '🌸', '🕊️', '❤️', '🎉', '🎂', '🎈', '🥂', '✨', '👑', '🎤', '🎓', '💼', '🤝', '🏆', '🌍', '🌟', '🎶', '🪩', '🍾', '📅', '🏛️', '☀️'];
const HEX = /^#[0-9a-fA-F]{6}$/;
const lum = hex => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0); };
/** Rapport de contraste WCAG entre deux couleurs (1 à 21). */
export const contrastRatio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/** Valide un modèle personnalisé : listes fermées, couleurs hexadécimales, texte lisible sur le fond (contraste ≥ 4,5 ; décor ≥ 3). */
export function cleanDesign(input = {}) {
  const color = (v, name) => { const s = String(v ?? '').trim(); if (!HEX.test(s)) throw new HttpError(400, `Couleur « ${name} » invalide (format #RRGGBB).`); return s.toLowerCase(); };
  const colors = { from: color(input.from, 'fond (début)'), to: color(input.to, 'fond (fin)'), accent: color(input.accent, 'accent'), text: color(input.text, 'texte') };
  const worst = Math.min(contrastRatio(colors.text, colors.from), contrastRatio(colors.text, colors.to));
  if (worst < 4.5) throw new HttpError(400, `Texte illisible sur ce fond (contraste ${worst.toFixed(1)} : 4,5 au moins). Choisissez un texte plus clair ou un fond plus foncé (ou l'inverse).`);
  const acc = Math.min(contrastRatio(colors.accent, colors.from), contrastRatio(colors.accent, colors.to));
  if (acc < 3) throw new HttpError(400, `La couleur d'accent se voit mal sur le fond (contraste ${acc.toFixed(1)} : 3 au moins).`);
  const pattern = DESIGN_PATTERNS.includes(input.pattern) ? input.pattern : null;
  if (!pattern) throw new HttpError(400, 'Décor invalide.');
  const font = DESIGN_FONTS.includes(input.font) ? input.font : null;
  if (!font) throw new HttpError(400, 'Police invalide.');
  const icon = DESIGN_ICONS.includes(input.icon) ? input.icon : null;
  if (!icon) throw new HttpError(400, 'Icône invalide.');
  return {
    colors, pattern, font, icon,
    heading: clean(input.heading, 'Titre de la carte', { max: 90, min: 3, required: true }),
    note: clean(input.note, 'Mot de l\'organisateur', { max: 240 }),
  };
}
/** Enregistre (ou remplace) le modèle personnalisé de l'événement : toutes les cartes déjà émises le reprennent. */
export function saveHostDesign(db, u, eventId, input = {}) {
  requireHost(db, u);
  const ev = myEvent(db, u, eventId);
  if (ev.cancelled) throw new HttpError(409, 'Événement annulé.');
  ev.design = cleanDesign(input);
  audit(db, u, 'Modèle personnalisé enregistré', ev.code);
  return ev.design;
}
export function removeHostDesign(db, u, eventId) {
  requireHost(db, u);
  const ev = myEvent(db, u, eventId);
  if (!ev.design) throw new HttpError(404, 'Aucun modèle personnalisé.');
  if (unwrap(db.passes).some(p => p.eventId === ev.id && p.hostInvitation && p.status !== 'cancelled' && p.invitation?.template === 'custom')) throw new HttpError(409, 'Des invitations émises utilisent ce modèle : modifiez-le plutôt que de le supprimer.');
  ev.design = undefined;
  audit(db, u, 'Modèle personnalisé supprimé', ev.code);
}
/** Habillage de la carte d'une invitation : modèle du catalogue, ou modèle personnalisé de l'événement. */
export function cardTemplateOf(ev, templateId) {
  if (templateId === 'custom' && ev.design) {
    const d = ev.design;
    return { id: 'custom', name: 'Personnalisé', icon: d.icon, title: d.heading, colors: d.colors, pattern: d.pattern, font: d.font, occasion: null };
  }
  return templateView(templateById(templateId) || HOST_TEMPLATES[0]);
}

// ---------------------------------------------------------------------------
// Commande d'invitations
// ---------------------------------------------------------------------------
export function createInviteOrder(db, u, eventId, input = {}, { provider }) {
  requireHost(db, u);
  db.orders ||= [];
  const ev = myEvent(db, u, eventId);
  if (ev.cancelled || ev.status === 'completed') throw new HttpError(409, 'Événement clos : plus d\'invitations.');
  if (ev.invitationsAllowed === false) throw new HttpError(409, 'Cet événement n\'a pas droit aux invitations : activez-les en modifiant l\'événement.');
  if (Date.parse(ev.eventDate) < Date.now()) throw new HttpError(409, 'Cet événement est passé.');
  const wanted = str(input.template, 40);
  let tpl;
  if (wanted === 'custom') {
    if (!ev.design) throw new HttpError(400, 'Créez d\'abord votre modèle personnalisé.');
    tpl = { id: 'custom' };
  } else tpl = wanted ? HOST_TEMPLATES.find(t => t.id === wanted) : templateById(DEFAULT_TEMPLATE[ev.category]);
  if (!tpl) throw new HttpError(400, 'Modèle d\'invitation inconnu.');
  const mode = input.mode === 'group' ? 'group' : input.mode === 'individual' ? 'individual' : null;
  if (!mode) throw new HttpError(400, 'Choisissez « groupe » ou « individu ».');
  const invitees = [];
  const seen = new Set();
  const addPerson = (g, group) => {
    const name = clean(g?.name, 'Nom complet', { max: 120, min: 2, required: true });
    const phone = phoneOf(g?.phone, `Téléphone de ${name}`);
    const key = `${group || ''}|${name.toLowerCase()}|${phone}`;
    if (seen.has(key)) throw new HttpError(400, `Invité en double : ${name}.`);
    seen.add(key);
    invitees.push({ name, phone, ...(group ? { group } : {}) });
  };
  if (mode === 'individual') {
    const list = Array.isArray(input.guests) ? input.guests : [];
    if (!list.length) throw new HttpError(400, 'Ajoutez au moins un invité.');
    list.forEach(g => addPerson(g, ''));
  } else {
    const groups = Array.isArray(input.groups) ? input.groups : [];
    if (!groups.length) throw new HttpError(400, 'Ajoutez au moins un groupe (une table).');
    const names = new Set();
    for (const g of groups) {
      const table = clean(g?.table, 'Nom du groupe (table)', { max: 60, required: true });
      if (names.has(table.toLowerCase())) throw new HttpError(400, `Groupe en double : ${table}.`);
      names.add(table.toLowerCase());
      const members = Array.isArray(g.members) ? g.members : [];
      if (!members.length) throw new HttpError(400, `Groupe « ${table} » : ajoutez au moins une personne.`);
      if (members.length > MAX_GROUP_MEMBERS) throw new HttpError(400, `Groupe « ${table} » : ${MAX_GROUP_MEMBERS} personnes au plus.`);
      members.forEach(x => addPerson(x, table));
    }
  }
  const qty = invitees.length;
  if (qty > MAX_INVITES_PER_ORDER) throw new HttpError(400, `${MAX_INVITES_PER_ORDER} invitations au plus par commande : ${qty} demandées.`);
  const tier = ev.tiers[0];
  const left = seatsLeft(db, ev, tier);
  if (qty > left) throw new HttpError(409, `Plus que ${left} invitation(s) possible(s) pour cet événement.`);
  const mine = db.orders.filter(o => o.userId === u.id && o.status === 'pending');
  if (mine.length >= 3) throw new HttpError(429, 'Vous avez déjà 3 paiements en cours : terminez-les ou attendez leur expiration.');
  const method = 'mobile';
  if (!provider.methods.includes(method)) throw new HttpError(400, 'Moyen de paiement indisponible.');
  const currency = input.currency === 'CDF' ? 'CDF' : 'USD';
  if (currency === 'CDF' && !(db.settings.rates?.CDF > 0)) throw new HttpError(400, 'Paiement en francs congolais indisponible (taux non défini).');
  const payDigits = normalizePhone(input.payPhone || u.phone);
  if (!payDigits) throw new HttpError(400, 'Numéro Mobile Money invalide (ex. 0812345678).');
  const pricing = invitationPricing(db.settings);
  const unitUSD = unitPriceFor(pricing, qty);
  // 3.10.92 : un événement non publié se publie en payant les frais de publication, ajoutés à sa première commande.
  const publishFeeUSD = isEventPublished(db, ev) ? 0 : pricing.publishFeeUSD;
  if (publishFeeUSD > 0 && db.orders.some(o => o.eventId === ev.id && o.status === 'pending' && o.publishFeeUSD > 0 && Date.parse(o.expiresAt) > Date.now())) {
    throw new HttpError(409, 'Un paiement de publication est déjà en cours pour cet événement : terminez-le ou abandonnez-le avant d\'en commencer un autre.');
  }
  const totalUSD = round2(publishFeeUSD + unitUSD * qty);
  const amount = amountIn(currency, totalUSD, db.settings.rates);
  if (!Number.isFinite(amount)) throw new HttpError(400, 'Montant invalide : vérifiez le taux de change.');
  const now = Date.now();
  const order = {
    id: newId('ord'), reference: nextReference('INV', db.orders.map(o => o.reference), 5), kind: 'invitations',
    userId: u.id, userName: u.name, userPhone: u.phone || '',
    eventId: ev.id, eventCode: ev.code, eventTitle: ev.title, eventDate: ev.eventDate, venue: ev.venue,
    tierName: tier.name, quantity: qty, holderNames: invitees.map(i => i.name), invitees, mode, template: tpl.id,
    unitPriceUSD: unitUSD, publishFeeUSD, totalUSD, currency, amount, method, payPhone: payDigits,
    provider: provider.name, testMode: provider.testMode, status: 'pending',
    createdAt: new Date(now).toISOString(), expiresAt: new Date(now + ORDER_TTL_MS.mobile).toISOString(),
  };
  sealRecord('orders', order);
  db.orders.unshift(order);
  audit(db, u, 'Commande d\'invitations', `${order.reference} — ${publishFeeUSD ? `publication ${publishFeeUSD} $ + ` : ''}${qty} × ${unitUSD} $ = ${totalUSD} $ — ${ev.code} — ${mode === 'group' ? 'groupes' : 'individus'}`);
  return order;
}

/**
 * Un événement d'hôte est « publié » quand ses frais de publication ont été payés (première commande d'invitations réglée).
 * Les événements d'avant la 3.10.92 qui ont déjà une commande réglée sont considérés comme publiés.
 */
export const isEventPublished = (db, ev) => !!ev.published || unwrap(db.orders || []).some(o => o.kind === 'invitations' && o.eventId === ev.id && ['paid', 'refund_required'].includes(o.status));

/** Paiement confirmé : une invitation par personne, QR code distinct signé par le serveur. Idempotent. */
function issueInviteOrder(db, order, note) {
  if (order.status === 'paid') return order;
  const ev = db.events.find(e => e.id === order.eventId);
  const tier = ev?.tiers[0];
  const others = tier ? unwrap(db.orders).filter(o => o.id !== order.id && o.eventId === ev.id && o.status === 'pending' && Date.parse(o.expiresAt) > Date.now()).reduce((n, o) => n + o.quantity, 0) : 0;
  if (!tier || ev.cancelled || ev.status === 'completed' || tier.sold + others + order.quantity > tier.capacity) {
    Object.assign(order, { status: 'refund_required', paidAt: nowIso(), failureReason: 'Paiement reçu mais les invitations ne peuvent plus être émises (événement clos ou complet) : à rembourser.' });
    audit(db, null, 'Commande à rembourser', `${order.reference} — ${order.totalUSD} $ (invitations)`);
    return order;
  }
  const used = usedPassCodes();
  const rail = railForPhone(order.payPhone);
  const hostName = ev.organizerName;
  const passes = (order.invitees || []).map(i => {
    const p = buildPass(db, ev, tier.name, {
      holderName: i.name, holderPhone: i.phone,
      pricePaidUSD: 0, platformFeeUSD: 0, netOrganizerUSD: 0, paymentRail: rail,
      transactionReference: order.reference, soldByName: 'Invitation numérique', buyerUserId: order.userId, orderId: order.id,
      isInvitation: true, hostInvitation: true,
      invitation: { template: order.template, templateVersion: 1, guestName: i.name, group: i.group || undefined, seat: 1, seats: 1, hostName, honorees: ev.honorees },
      rsvp: { status: 'pending' }, sms: { status: 'pending', tries: 0 },
    }, used);
    sealLink(db, p);
    return p;
  });
  tier.sold += passes.length;
  db.passes.unshift(...passes);
  gateNewPasses(db, ev);
  Object.assign(order, {
    status: 'paid', paidAt: nowIso(), passIds: passes.map(p => p.id), paymentNote: note || undefined, failureReason: undefined,
    invoicedUSD: order.totalUSD, commissionUSD: order.totalUSD, organizerNetUSD: 0,
  });
  if (!ev.published) { ev.published = true; ev.publishedAt = nowIso(); }
  const owner = db.users.find(x => x.id === order.userId);
  if (owner?.guestHost && !owner.manageSms) owner.manageSms = { status: 'pending', tries: 0 };
  audit(db, null, 'Invitations payées', `${order.reference} — ${passes.length} invitation(s) — ${order.amount} ${order.currency}`);
  return order;
}
registerOrderIssuer('invitations', issueInviteOrder);
registerClientPurge((db, userId) => purgeHostKyc(db, userId));

// ---------------------------------------------------------------------------
// Lien de confirmation, SMS
// ---------------------------------------------------------------------------
const sigOf = p => { try { return JSON.parse(p.qrPayload).sig; } catch { return ''; } };
// 2.13.0 : le lien SMS porte sa PROPRE signature (rsvpSig), distincte de celle du QR. Les invitations émises avant ce
// durcissement (sans rsvpSig) gardent l'ancien lien, qui reste accepté tant qu'elles n'ont pas été régénérées.
export const rsvpPath = p => `/rsvp?c=${encodeURIComponent(p.passCode)}&s=${encodeURIComponent(p.rsvpSig || sigOf(p))}`;
/** Fenêtre d'entrée d'une invitation : de 12 h avant le début à 48 h après (un QR n'est pas valable un an à l'avance). */
export const ENTRY_OPENS_BEFORE_H = 12;
export const ENTRY_CLOSES_AFTER_H = 48;
export const MAX_QR_REGENERATIONS = 3;
export const entryWindowOf = ev => { const t = Date.parse(ev?.eventDate); return Number.isFinite(t) ? { from: new Date(t - ENTRY_OPENS_BEFORE_H * 3600_000).toISOString(), to: new Date(t + ENTRY_CLOSES_AFTER_H * 3600_000).toISOString() } : null; };
const sealLink = (db, p) => { p.rsvpSig = signRsvp(db.secret, p); };
const icsText = t => String(t ?? '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const icsDate = ms => new Date(ms).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

const fmtDate = (iso, o) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Kinshasa', ...o }).format(new Date(iso));
export function inviteSmsText(ev, p, baseUrl, kind = 'invite') {
  const link = `${String(baseUrl || '').replace(/\/$/, '')}${rsvpPath(p)}`;
  const day = fmtDate(ev.eventDate, { day: 'numeric', month: 'long', year: 'numeric' });
  const limit = fmtDate(rsvpDeadlineOf(ev), { day: 'numeric', month: 'long' });
  const late = Date.parse(rsvpDeadlineOf(ev)) <= Date.now();
  const when = late ? 'des que possible' : `avant le ${limit}`;
  const who = ev.organizerName || 'Votre hote';
  return kind === 'reminder'
    ? `Ticket Nde Biso : rappel, ${who} attend votre reponse pour « ${ev.title} » (${day}). Confirmez votre presence ${when} : ${link}`
    : `Ticket Nde Biso : ${p.holderName}, ${who} vous invite a « ${ev.title} » le ${day}. Ouvrez votre invitation et confirmez votre presence ${when} : ${link}`;
}

export function noticeSmsText(ev, p, baseUrl, kind) {
  const link = `${String(baseUrl || '').replace(/\/$/, '')}${rsvpPath(p)}`;
  const day = fmtDate(ev.eventDate, { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const who = ev.organizerName || 'votre hote';
  return kind === 'cancel'
    ? `Ticket Nde Biso : « ${ev.title} » est ANNULE par ${who}. Votre invitation n'est plus valable.`
    : `Ticket Nde Biso : changement pour « ${ev.title} » : ${day}, ${[ev.venue, ev.city].filter(Boolean).join(', ')}. Votre invitation : ${link}`;
}

/** SMS à envoyer maintenant : invitations payées, renvois demandés, avis de changement ou d'annulation, rappels (veille de l'échéance). */
export function pendingInviteSms(db, baseUrl, now = Date.now(), limit = 50) {
  const out = [];
  const evs = new Map(db.events.filter(e => e.hostEvent).map(e => [e.id, e]));
  if (!evs.size) return out;
  for (const p of unwrap(db.passes)) {
    if (out.length >= limit) break;
    if (!p.hostInvitation || !p.sms) continue;
    const ev = evs.get(p.eventId);
    if (!ev) continue;
    const job = (kind, text) => out.push({ passId: p.id, phone: p.holderPhone, kind, text });
    if (p.sms.notice === 'cancel') { job('cancel', noticeSmsText(ev, p, baseUrl, 'cancel')); continue; }
    if (p.status !== 'valid' || ev.cancelled || Date.parse(ev.eventDate) < now) continue;
    if (p.sms.notice === 'update') job('update', noticeSmsText(ev, p, baseUrl, 'update'));
    else if (p.sms.resend) job('resend', inviteSmsText(ev, p, baseUrl));
    else if (p.sms.status === 'pending' && (p.sms.tries || 0) < 3) job('invite', inviteSmsText(ev, p, baseUrl));
    else if (p.sms.status === 'sent' && !p.sms.reminderAt && p.rsvp?.status === 'pending' && Date.parse(rsvpDeadlineOf(ev)) - DAY <= now) job('reminder', inviteSmsText(ev, p, baseUrl, 'reminder'));
  }
  return out;
}
export function markInviteSms(db, passId, kind, ok, now = nowIso()) {
  const p = db.passes.find(x => x.id === passId);
  if (!p?.sms) return;
  if (kind === 'reminder') { p.sms.reminderAt = now; return; }
  if (kind === 'update' || kind === 'cancel') { p.sms.notice = undefined; return; }
  if (kind === 'resend') { p.sms.resend = undefined; if (ok) { p.sms.status = 'sent'; p.sms.sentAt = now; } return; }
  p.sms.tries = (p.sms.tries || 0) + 1;
  if (ok) { p.sms.status = 'sent'; p.sms.sentAt = now; } else if (p.sms.tries >= 3) p.sms.status = 'failed';
}

// ---------------------------------------------------------------------------
// Page publique de l'invité : carte d'invitation + confirmation
// ---------------------------------------------------------------------------
function passBySig(db, code, sig) {
  const p = db.passes.find(x => x.passCode === String(code || ''));
  const s = String(sig || '');
  const ok = p?.hostInvitation && (p.rsvpSig ? verifyRsvpSignature(db.secret, p, s) : verifyPassSignature(db.secret, p, s));
  if (!ok) throw new HttpError(404, 'Invitation introuvable ou lien invalide.');
  return p;
}
/** Fichier calendrier (.ics) de l'événement, pour que l'invité l'ajoute à son agenda. */
export function rsvpIcs(db, code, sig) {
  const p = passBySig(db, code, sig);
  const ev = db.events.find(e => e.id === p.eventId);
  const t = Date.parse(ev.eventDate);
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ticket Nde Biso//Invitations//FR', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT',
    `UID:${p.passCode}@ticket-nde-biso`, `DTSTAMP:${icsDate(Date.now())}`, `DTSTART:${icsDate(t)}`, `DTEND:${icsDate(t + 4 * 3600_000)}`,
    `SUMMARY:${icsText(ev.title)}`, `LOCATION:${icsText([ev.venue, ev.city].filter(Boolean).join(', '))}`,
    `DESCRIPTION:${icsText(`Invitation de ${ev.organizerName}. Présentez votre QR code à l'entrée.`)}`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
}
export function rsvpView(db, code, sig) {
  const p = passBySig(db, code, sig);
  const ev = db.events.find(e => e.id === p.eventId);
  const deadline = rsvpDeadlineOf(ev);
  return {
    guestName: p.invitation.guestName, group: p.invitation.group || null, status: p.status,
    rsvp: p.rsvp || { status: 'pending' }, deadline, late: Date.parse(deadline) <= Date.now(),
    cancelled: p.status === 'cancelled' || !!ev.cancelled,
    event: { title: ev.title, category: ev.category, eventDate: ev.eventDate, endsAt: new Date(endsAtOf(ev)).toISOString(), venue: ev.venue, city: ev.city, organizerName: ev.organizerName, honorees: ev.honorees || [], imageId: ev.imageId || null, admission: ev.admission || 'free', entryPriceUSD: ev.entryPriceUSD || 0, faire: ev.faire || null },
    card: { template: cardTemplateOf(ev, p.invitation?.template), note: p.invitation?.template === 'custom' ? (ev.design?.note || '') : '', confirmation: `Vous êtes invité(e), ${p.invitation.guestName}` },
    qrPayload: p.status === 'cancelled' ? null : p.qrPayload, passCode: p.passCode, entryWindow: entryWindowOf(ev),
  };
}
export function rsvpAnswer(db, code, sig, answer) {
  const p = passBySig(db, code, sig);
  const ev = db.events.find(e => e.id === p.eventId);
  if (p.status === 'cancelled' || ev.cancelled) throw new HttpError(409, 'Cette invitation est annulée.');
  if (p.status === 'used') throw new HttpError(409, 'Invitation déjà utilisée à l\'entrée.');
  if (Date.parse(ev.eventDate) < Date.now()) throw new HttpError(409, 'L\'événement est passé.');
  if (!['confirmed', 'declined'].includes(answer)) throw new HttpError(400, 'Réponse invalide.');
  const late = Date.parse(rsvpDeadlineOf(ev)) <= Date.now();
  p.rsvp = { status: answer, at: nowIso(), ...(late ? { late: true } : {}) };
  audit(db, null, answer === 'confirmed' ? 'Présence confirmée' : 'Présence déclinée', `${p.passCode} — ${ev.code}`);
  return p.rsvp;
}

// ---------------------------------------------------------------------------
// Tableau de bord de l'hôte
// ---------------------------------------------------------------------------
export function hostDashboard(db, u, eventId) {
  if (!isHost(u)) throw new HttpError(403, 'Réservé aux comptes clients.');
  const ev = myEvent(db, u, eventId);
  const now = Date.now();
  const deadline = rsvpDeadlineOf(ev);
  const rows = unwrap(db.passes).filter(p => p.eventId === ev.id && p.hostInvitation && p.status !== 'cancelled').map(p => ({
    passId: p.id, passCode: p.passCode, name: p.invitation?.guestName || p.holderName, phone: p.holderPhone, group: p.invitation?.group || null,
    rsvp: p.rsvp?.status || 'pending', rsvpAt: p.rsvp?.at || null, rsvpLate: !!p.rsvp?.late,
    present: p.status === 'used', enteredAt: p.checkedInAt || null,
    sms: p.sms?.status || 'none', smsSentAt: p.sms?.sentAt || null, reminderAt: p.sms?.reminderAt || null,
    overdue: (p.rsvp?.status || 'pending') === 'pending' && Date.parse(deadline) <= now,
    link: rsvpPath(p), qrPayload: p.qrPayload, template: p.invitation?.template,
  }));
  const count = f => rows.filter(f).length;
  const totals = {
    invitations: rows.length, confirmed: count(r => r.rsvp === 'confirmed'), declined: count(r => r.rsvp === 'declined'), pending: count(r => r.rsvp === 'pending'),
    overdue: count(r => r.overdue), present: count(r => r.present), absent: count(r => !r.present),
    smsSent: count(r => r.sms === 'sent'), smsFailed: count(r => r.sms === 'failed'), smsWaiting: count(r => r.sms === 'pending'),
    confirmedAndAbsent: count(r => r.rsvp === 'confirmed' && !r.present), presentWithoutRsvp: count(r => r.present && r.rsvp !== 'confirmed'),
  };
  const tables = new Map();
  for (const r of rows.filter(x => x.group)) {
    const g = tables.get(r.group) || { name: r.group, total: 0, confirmed: 0, declined: 0, pending: 0, present: 0, members: [] };
    g.total++; g[r.rsvp]++; if (r.present) g.present++; g.members.push(r); tables.set(r.group, g);
  }
  const orders = unwrap(db.orders).filter(o => o.kind === 'invitations' && o.eventId === ev.id).map(o => ({ id: o.id, reference: o.reference, status: o.status, quantity: o.quantity, totalUSD: o.totalUSD, mode: o.mode, createdAt: o.createdAt, failureReason: o.failureReason }));
  return {
    event: { id: ev.id, code: ev.code, title: ev.title, category: ev.category, eventDate: ev.eventDate, endsAt: new Date(endsAtOf(ev)).toISOString(), venue: ev.venue, city: ev.city, honorees: ev.honorees, imageId: ev.imageId || null, admission: ev.admission || 'free', entryPriceUSD: ev.entryPriceUSD || 0, invitationsAllowed: ev.invitationsAllowed !== false, organizerName: ev.organizerName, faire: ev.faire || null, published: isEventPublished(db, ev) },
    rsvpDeadline: deadline, priceUSD: invitationPricing(db.settings).baseUSD, priceTiers: invitationPricing(db.settings).tiers, publishFeeUSD: isEventPublished(db, ev) ? 0 : invitationPricing(db.settings).publishFeeUSD, design: ev.design || null, totals, groups: [...tables.values()], individuals: rows.filter(r => !r.group), orders,
  };
}

const cell = v => {
  let s = v === undefined || v === null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
const RSVP_FR = { confirmed: 'confirmée', declined: 'déclinée', pending: 'sans réponse' };
export function hostDashboardCsv(db, u, eventId) {
  const d = hostDashboard(db, u, eventId);
  const all = [...d.groups.flatMap(g => g.members), ...d.individuals];
  const head = ['Groupe (table)', 'Nom', 'Téléphone', 'Code invitation', 'SMS', 'Réponse', 'Date de réponse', 'Présence', 'Entrée à'];
  const lines = all.map(r => [r.group || '', r.name, r.phone, r.passCode, r.sms, RSVP_FR[r.rsvp] + (r.rsvpLate ? ' (tardive)' : ''), r.rsvpAt || '', r.present ? 'présent' : 'absent', r.enteredAt || ''].map(cell).join(';'));
  return `﻿${[head.join(';'), ...lines].join('\r\n')}\r\n`;
}

/** Annule une invitation non utilisée (l'hôte retire une personne) : la place est rendue, aucun remboursement. */
export function cancelHostInvitation(db, u, passId) {
  if (!isHost(u)) throw new HttpError(403, 'Réservé aux comptes clients.');
  const p = db.passes.find(x => x.id === passId && x.hostInvitation);
  if (!p) throw new HttpError(404, 'Invitation introuvable.');
  const ev = myEvent(db, u, p.eventId);
  if (p.status === 'cancelled') throw new HttpError(409, 'Invitation déjà annulée.');
  if (p.status === 'used') throw new HttpError(409, 'Invitation déjà utilisée à l\'entrée.');
  p.status = 'cancelled'; p.cancelReason = 'Annulée par l\'hôte';
  const tier = ev.tiers[0]; tier.sold = Math.max(0, tier.sold - 1);
  audit(db, u, 'Invitation annulée par l\'hôte', `${p.passCode} — ${ev.code}`);
  return p;
}

// ---------------------------------------------------------------------------
// Autres actions de l'hôte : modifier, annuler, supprimer l'événement ; renvoyer un SMS ; corriger un invité ;
// annuler un paiement en attente ; liste de ses commandes
// ---------------------------------------------------------------------------
const hasGuests = (db, ev) => unwrap(db.passes).some(p => p.eventId === ev.id && p.hostInvitation);

/** Modifie l'événement (intitulé, organisateur, lieu, ville, date, personnes à l'honneur, description, photo). notifyGuests : SMS de changement. */
export function updateHostEvent(db, u, id, body = {}) {
  requireHost(db, u);
  const ev = myEvent(db, u, id);
  if (ev.cancelled) throw new HttpError(409, 'Événement annulé : plus de modification.');
  if (Date.parse(ev.eventDate) < Date.now()) throw new HttpError(409, 'Événement passé : plus de modification.');
  const changes = [];
  const next = {};
  if (body.title !== undefined) next.title = clean(body.title, 'Intitulé', { max: 120, min: 3, required: true });
  if (body.organizerName !== undefined) next.organizerName = clean(body.organizerName, 'Organisateur', { max: 120, required: true });
  if (body.venue !== undefined) next.venue = clean(body.venue, 'Lieu', { max: 120, required: true });
  if (body.city !== undefined) next.city = clean(body.city, 'Ville', { max: 80 });
  if (body.description !== undefined) next.description = clean(body.description, 'Description', { max: 600 });
  if (body.eventDate !== undefined) {
    const d = new Date(body.eventDate);
    if (Number.isNaN(d.getTime())) throw new HttpError(400, 'Date de l\'événement invalide.');
    if (d.getTime() < Date.now() + 3600_000) throw new HttpError(400, 'La date de l\'événement doit être dans le futur.');
    next.eventDate = d.toISOString();
  }
  // 3.10.92 : heure de fin (décalée avec le début si elle n'est pas fournie).
  {
    const startMs = Date.parse(next.eventDate || ev.eventDate);
    if (body.endsAt !== undefined) next.endsAt = parseEndsAt(body.endsAt, startMs).toISOString();
    else if (next.eventDate) { const sh = startMs + (endsAtOf(ev) - Date.parse(ev.eventDate)); if (sh > startMs) next.endsAt = new Date(sh).toISOString(); }
  }
  if (body.honorees !== undefined) {
    next.honorees = (Array.isArray(body.honorees) ? body.honorees : []).map(h => clean(h, 'Personne à l\'honneur', { max: 80 })).filter(Boolean).slice(0, 2);
    if (ev.category === 'Mariage' && !next.honorees.length) throw new HttpError(400, 'Indiquez le nom des mariés.');
  }
  if (body.faire !== undefined) next.faire = cleanFaire(body.faire);
  if (body.admission !== undefined || body.entryPriceUSD !== undefined || body.invitationsAllowed !== undefined) {
    const a = cleanAccess(body, ev);
    const was = { admission: ev.admission || 'free', entryPriceUSD: ev.entryPriceUSD || 0, invitationsAllowed: ev.invitationsAllowed !== false };
    for (const k of ['admission', 'entryPriceUSD', 'invitationsAllowed']) if (was[k] !== a[k]) { ev[k] = a[k]; changes.push(k); }
    if (ev.tiers?.[0] && ev.tiers[0].priceUSD !== a.entryPriceUSD) ev.tiers[0].priceUSD = a.entryPriceUSD;
  }
  const image = body.imageDataUrl ? parseEventImage(body.imageDataUrl) : null;
  for (const [k, v] of Object.entries(next)) {
    if (JSON.stringify(ev[k]) !== JSON.stringify(v)) { ev[k] = v; changes.push(k); }
  }
  if (body.removeImage === true && ev.imageId) { db.media = (db.media || []).filter(m => m.id !== ev.imageId); ev.imageId = undefined; changes.push('photo'); }
  if (image) { if (ev.imageId) db.media = (db.media || []).filter(m => m.id !== ev.imageId); attachEventImage(db, ev, image); changes.push('photo'); }
  if (!changes.length) throw new HttpError(400, 'Aucune modification.');
  // Les billets et commandes déjà émis recopient intitulé, lieu et date (la signature n'en dépend pas).
  const copy = {};
  if (changes.includes('title')) copy.eventTitle = ev.title;
  if (changes.includes('venue')) copy.venue = ev.venue;
  if (changes.includes('eventDate')) copy.eventDate = ev.eventDate;
  if (Object.keys(copy).length) {
    for (const p of db.passes) if (p.eventId === ev.id) Object.assign(p, copy);
    for (const o of db.orders || []) if (o.eventId === ev.id) Object.assign(o, copy);
  }
  if (changes.includes('organizerName') || changes.includes('honorees')) for (const p of db.passes) if (p.eventId === ev.id && p.invitation) Object.assign(p.invitation, { hostName: ev.organizerName, honorees: ev.honorees });
  let notified = 0;
  if (body.notifyGuests === true && changes.some(c => ['eventDate', 'venue', 'city', 'title'].includes(c))) {
    for (const p of db.passes) if (p.eventId === ev.id && p.hostInvitation && p.status === 'valid' && p.sms) { p.sms.notice = 'update'; notified++; }
  }
  // Date changée : la date limite de confirmation change aussi, le rappel est à refaire.
  if (changes.includes('eventDate')) for (const p of db.passes) if (p.eventId === ev.id && p.hostInvitation && p.sms) p.sms.reminderAt = undefined;
  audit(db, u, 'Événement d\'hôte modifié', `${ev.code} : ${changes.join(', ')}${notified ? ` — ${notified} invité(s) prévenu(s)` : ''}`);
  return { event: ev, changes, notified };
}

/**
 * Clôture l'événement APRÈS sa date (3.0.7) : il passe à « terminé », ne compte plus parmi les événements actifs de l'hôte
 * et n'accepte plus de nouvelles invitations. Les invitations existantes, les paiements et le suivi sont conservés
 * (contrairement à l'annulation, qui invalide tout et prévient les invités).
 */
export function closeHostEvent(db, u) {
  return (id) => {
    requireHost(db, u);
    const ev = myEvent(db, u, id);
    if (ev.cancelled) throw new HttpError(409, 'Événement annulé : il ne se clôture pas.');
    if (ev.hostClosed) throw new HttpError(409, 'Événement déjà clôturé.');
    if (Date.parse(ev.eventDate) > Date.now()) throw new HttpError(409, 'L\'événement n\'a pas encore eu lieu : clôturez-le après sa date (avant, vous pouvez l\'annuler).');
    ev.hostClosed = { at: nowIso(), by: u.id };
    ev.status = 'completed';
    audit(db, u, 'Événement d\'hôte clôturé', `${ev.code} ${ev.title}`);
    return ev;
  };
}

/** Annule l'événement : toutes les invitations deviennent invalides, les invités sont prévenus par SMS. Les invitations déjà payées ne sont pas remboursées. */
export function cancelHostEvent(db, u, id, body = {}) {
  requireHost(db, u);
  const ev = myEvent(db, u, id);
  if (ev.cancelled) throw new HttpError(409, 'Événement déjà annulé.');
  const reason = clean(body.reason, 'Motif', { max: 200, required: true });
  ev.cancelled = { reason, at: nowIso(), by: u.id };
  ev.status = 'completed';
  let n = 0;
  for (const p of db.passes) {
    if (p.eventId !== ev.id || !p.hostInvitation) continue;
    if (p.status === 'valid') { p.status = 'cancelled'; p.cancelReason = 'Événement annulé par l\'hôte'; if (p.sms) p.sms.notice = 'cancel'; n++; }
  }
  ev.tiers[0].sold = Math.max(0, ev.tiers[0].sold - n);
  let pending = 0;
  for (const o of db.orders || []) if (o.eventId === ev.id && o.kind === 'invitations' && ['pending', 'expired'].includes(o.status)) { failOrder(db, o, 'Événement annulé par l\'hôte.'); pending++; }
  audit(db, u, 'Événement d\'hôte annulé', `${ev.code} — ${n} invitation(s) annulée(s), ${pending} paiement(s) en attente abandonné(s) — ${reason}`);
  return { event: ev, cancelledInvitations: n, abandonedOrders: pending };
}

/** Supprime un événement sans aucune invitation ni commande (créé par erreur). */
export function deleteHostEvent(db, u, id) {
  requireHost(db, u);
  const ev = myEvent(db, u, id);
  if (hasGuests(db, ev) || unwrap(db.orders || []).some(o => o.eventId === ev.id && o.kind === 'invitations' && o.status !== 'failed')) throw new HttpError(409, 'Cet événement a des invitations ou des commandes : annulez-le plutôt que de le supprimer.');
  db.events = db.events.filter(e => e.id !== ev.id);
  if (ev.imageId) db.media = (db.media || []).filter(m => m.id !== ev.imageId);
  audit(db, u, 'Événement d\'hôte supprimé', ev.code);
  return { ok: true };
}

const myPass = (db, u, passId) => {
  if (!isHost(u)) throw new HttpError(403, 'Réservé aux comptes clients.');
  const p = db.passes.find(x => x.id === passId && x.hostInvitation);
  if (!p) throw new HttpError(404, 'Invitation introuvable.');
  return { p, ev: myEvent(db, u, p.eventId) };
};
const MANUAL_SMS_MAX = 5;
const MANUAL_SMS_GAP_MS = 10 * 60_000;
function queueResend(p, now) {
  p.sms ||= { status: 'pending', tries: 0 };
  if ((p.sms.manual || 0) >= MANUAL_SMS_MAX) throw new HttpError(429, `${MANUAL_SMS_MAX} renvois au plus par invité.`);
  if (p.sms.lastManualAt && now - Date.parse(p.sms.lastManualAt) < MANUAL_SMS_GAP_MS) throw new HttpError(429, 'Un SMS vient d\'être renvoyé à cet invité : patientez 10 minutes.');
  p.sms.resend = true; p.sms.manual = (p.sms.manual || 0) + 1; p.sms.lastManualAt = new Date(now).toISOString();
}
/** Renvoie le SMS d'invitation à un invité (numéro mal reçu, SMS perdu). */
export function resendInvitation(db, u, passId) {
  const { p, ev } = myPass(db, u, passId);
  if (p.status !== 'valid' || ev.cancelled) throw new HttpError(409, 'Invitation inactive.');
  queueResend(p, Date.now());
  audit(db, u, 'SMS renvoyé', `${p.passCode} — ${ev.code}`);
  return p;
}
/** Régénère le QR code d'une invitation (QR transféré, capturé ou publié) : l'ancien QR et l'ancien lien cessent de fonctionner. */
export function regenerateQr(db, u, passId) {
  const { p, ev } = myPass(db, u, passId);
  if (p.status === 'used') throw new HttpError(409, 'Invitation déjà utilisée à l\'entrée.');
  if (p.status !== 'valid' || ev.cancelled) throw new HttpError(409, 'Invitation inactive.');
  if ((p.qrRev || 0) >= MAX_QR_REGENERATIONS) throw new HttpError(429, `${MAX_QR_REGENERATIONS} régénérations au plus par invitation : contactez le support.`);
  p.qrRev = (p.qrRev || 0) + 1;
  const sig = signPass(db.secret, p);
  p.qrSignature = `HMAC-SHA256:${sig}`;
  p.qrPayload = JSON.stringify({ v: 2, code: p.passCode, sig });
  sealLink(db, p);
  p.sms ||= { status: 'pending', tries: 0 };
  p.sms.resend = true; p.sms.regenerated = true; // nouveau lien envoyé tout de suite (hors limite de renvois)
  audit(db, u, 'QR régénéré (ancien QR invalidé)', `${p.passCode} — ${ev.code}`);
  return p;
}
/** Relance tous les invités sans réponse (au plus un renvoi par invité toutes les 10 minutes). */
export function remindPending(db, u, eventId) {
  if (!isHost(u)) throw new HttpError(403, 'Réservé aux comptes clients.');
  const ev = myEvent(db, u, eventId);
  if (ev.cancelled) throw new HttpError(409, 'Événement annulé.');
  const now = Date.now();
  let n = 0, skipped = 0;
  for (const p of db.passes) {
    if (p.eventId !== ev.id || !p.hostInvitation || p.status !== 'valid' || (p.rsvp?.status || 'pending') !== 'pending') continue;
    try { queueResend(p, now); n++; } catch { skipped++; }
  }
  if (!n) throw new HttpError(409, skipped ? 'Relance déjà faite il y a moins de 10 minutes (ou limite atteinte).' : 'Aucun invité sans réponse.');
  audit(db, u, 'Relance des invités', `${ev.code} — ${n} SMS`);
  return { queued: n, skipped };
}

/** Corrige le nom ou le téléphone d'un invité (invitation non utilisée). Nouveau numéro : SMS renvoyé. Le QR code ne change pas. */
export function editInvitation(db, u, passId, body = {}) {
  const { p, ev } = myPass(db, u, passId);
  if (p.status === 'used') throw new HttpError(409, 'Invitation déjà utilisée à l\'entrée.');
  if (p.status !== 'valid' || ev.cancelled) throw new HttpError(409, 'Invitation inactive.');
  const changes = [];
  if (body.name !== undefined) {
    const name = clean(body.name, 'Nom complet', { max: 120, min: 2, required: true });
    if (name !== p.invitation.guestName) { p.invitation.guestName = name; p.holderName = name; changes.push('nom'); }
  }
  if (body.phone !== undefined) {
    const phone = phoneOf(body.phone, 'Téléphone');
    if (phone !== p.holderPhone) { p.holderPhone = phone; changes.push('téléphone'); }
  }
  if (!changes.length) throw new HttpError(400, 'Aucune modification.');
  if (changes.includes('téléphone')) { p.sms ||= { status: 'pending', tries: 0 }; p.sms.manual = 0; p.sms.lastManualAt = undefined; p.sms.resend = true; p.sms.reminderAt = undefined; }
  audit(db, u, 'Invitation corrigée', `${p.passCode} — ${changes.join(', ')}`);
  return p;
}

/** Abandonne un paiement en attente (l'hôte s'est trompé de groupe ou de numéro). Rien n'est émis. */
export function cancelInviteOrder(db, u, orderId) {
  if (!isHost(u)) throw new HttpError(403, 'Réservé aux comptes clients.');
  const o = db.orders?.find(x => x.id === orderId && x.kind === 'invitations' && x.userId === u.id);
  if (!o) throw new HttpError(404, 'Commande introuvable.');
  if (!['pending', 'expired'].includes(o.status)) throw new HttpError(409, o.status === 'paid' ? 'Commande déjà payée : retirez les invitations une à une.' : 'Commande déjà close.');
  failOrder(db, o, 'Commande abandonnée par l\'hôte.');
  audit(db, u, 'Commande d\'invitations abandonnée', o.reference);
  return o;
}

/** Toutes les commandes d'invitations de l'hôte (reçus, paiements en attente). */
export function hostOrdersView(db, u) {
  if (!isHost(u)) throw new HttpError(403, 'Réservé aux comptes clients.');
  return unwrap(db.orders || []).filter(o => o.kind === 'invitations' && o.userId === u.id).slice(0, 200).map(o => ({
    id: o.id, reference: o.reference, eventId: o.eventId, eventTitle: o.eventTitle, status: o.status, quantity: o.quantity, totalUSD: o.totalUSD, currency: o.currency, amount: o.amount,
    mode: o.mode, createdAt: o.createdAt, paidAt: o.paidAt, expiresAt: o.expiresAt, failureReason: o.failureReason, paymentAction: o.status === 'pending' ? o.paymentAction : undefined,
  }));
}

// ---------------------------------------------------------------------------
// Organisateur SANS compte (2.13.0) : tout le monde peut créer ses invitations.
// Un « compte invité » est créé en silence (sans mot de passe, connexion impossible). Il se gère avec un lien personnel
// secret (jeton signé par le serveur, jamais stocké en clair), envoyé par SMS après le premier paiement.
// ---------------------------------------------------------------------------
export const MAX_UNPAID_GUESTS_PER_PHONE = 3;
export const MAX_UNPAID_GUESTS = 3000;
export const GUEST_PURGE_MS = DAY;
// 3.1.0 : le lien personnel peut être renouvelé (u.linkRev) : l'ancien cesse aussitôt de fonctionner (lien divulgué, téléphone prêté).
const hostSig = (db, id, rev = 0) => crypto.createHmac('sha256', openSecret(db.secret)).update(rev ? `host-link|${id}|${rev}` : `host-link|${id}`).digest('base64url').slice(0, 32);
export const hostToken = (db, u) => `${u.id}.${hostSig(db, u.id, u.linkRev || 0)}`;
export const MAX_LINK_ROTATIONS_PER_DAY = 5;
/** Renouvelle le lien personnel d'un organisateur sans compte : ancien lien invalidé, nouveau lien renvoyé par SMS à son numéro. */
export function rotateHostLink(db, u, now = Date.now()) {
  if (!u?.guestHost) throw new HttpError(403, 'Réservé aux organisateurs sans compte (un compte se protège par son mot de passe).');
  const recent = (u.linkRotations || []).filter(t => now - Date.parse(t) < DAY);
  if (recent.length >= MAX_LINK_ROTATIONS_PER_DAY) throw new HttpError(429, `${MAX_LINK_ROTATIONS_PER_DAY} renouvellements au plus par 24 h.`);
  u.linkRev = (u.linkRev || 0) + 1;
  u.linkRotations = [...recent, new Date(now).toISOString()];
  u.manageSms = { status: 'pending', tries: 0, requestedAt: new Date(now).toISOString() };
  audit(db, u, 'Lien personnel renouvelé', u.id);
  return hostToken(db, u);
}
/** Retrouve l'organisateur sans compte d'après son lien personnel (comparaison à temps constant). */
export function hostByToken(db, token) {
  const t = String(token || '');
  const i = t.indexOf('.');
  if (i < 3 || t.length > 120) return null;
  const u = db.users.find(x => x.id === t.slice(0, i) && x.guestHost && x.active !== false);
  if (!u) return null;
  const a = Buffer.from(t.slice(i + 1)), b = Buffer.from(hostSig(db, u.id, u.linkRev || 0));
  return a.length === b.length && crypto.timingSafeEqual(a, b) ? u : null;
}
const hasPaid = (db, id) => unwrap(db.orders || []).some(o => o.userId === id && o.kind === 'invitations' && ['paid', 'refund_required', 'pending'].includes(o.status));

/** Premier pas sans compte : coordonnées + événement. Rien n'est facturé ni envoyé avant le paiement des invitations. */
export function startGuestHost(db, body = {}, passwordHash, privacyVersion) {
  if (body.acceptPrivacy !== true) throw new HttpError(400, 'Lisez et acceptez la politique de confidentialité pour continuer.');
  const name = clean(body.name, 'Votre nom', { max: 120, min: 2, required: true });
  const phone = phoneOf(body.phone, 'Votre téléphone');
  const unpaid = db.users.filter(x => x.guestHost && !hasPaid(db, x.id));
  if (unpaid.filter(x => x.phone === phone).length >= MAX_UNPAID_GUESTS_PER_PHONE) throw new HttpError(429, 'Vous avez déjà des événements en attente de paiement : ouvrez-les avec votre lien ou payez-les d\'abord.');
  if (unpaid.length >= MAX_UNPAID_GUESTS) throw new HttpError(503, 'Service momentanément saturé : réessayez plus tard.');
  const id = newId('cli');
  const u = { id, name, login: `invite-${id}`, phone, role: 'client', guestHost: true, passwordHash, mustChangePassword: false, active: true, failedAttempts: 0, createdAt: nowIso(), consentAt: nowIso(), privacyVersion };
  const ev = createHostEvent(db, u, { ...(body.event || {}), organizerName: body.event?.organizerName || name });
  db.users.push(u);
  audit(db, u, 'Organisateur sans compte : événement créé', ev.code);
  return { user: u, event: ev, token: hostToken(db, u) };
}

/** SMS du lien de gestion : après le premier paiement, ou sur demande (« lien perdu »). */
export function pendingManageSms(db, baseUrl) {
  return db.users.filter(u => u.guestHost && u.phone && u.manageSms?.status === 'pending' && (u.manageSms.tries || 0) < 3).slice(0, 20).map(u => ({
    userId: u.id, phone: u.phone,
    text: `Ticket Nde Biso : vos invitations sont enregistrées. Suivez-les et gérez-les ici (lien personnel, ne le partagez pas) : ${baseUrl}/invitations?t=${hostToken(db, u)}`,
  }));
}
export function markManageSms(db, userId, ok, now = nowIso()) {
  const u = db.users.find(x => x.id === userId);
  if (!u?.manageSms) return;
  u.manageSms.tries = (u.manageSms.tries || 0) + 1;
  if (ok) { u.manageSms.status = 'sent'; u.manageSms.sentAt = now; } else if (u.manageSms.tries >= 3) u.manageSms.status = 'failed';
}
/** « J'ai perdu mon lien » : renvoie le lien par SMS au numéro de l'organisateur (jamais ailleurs), au plus un envoi par 10 minutes. */
export function requestManageLink(db, phoneInput, now = Date.now()) {
  const d = normalizePhone(phoneInput);
  if (!d) throw new HttpError(400, 'Numéro de téléphone invalide (ex. 0812345678).');
  let n = 0;
  for (const u of db.users) {
    if (!u.guestHost || u.phone !== `+${d}` || !hasPaid(db, u.id)) continue;
    if (u.manageSms?.requestedAt && now - Date.parse(u.manageSms.requestedAt) < 10 * 60_000) continue;
    u.manageSms = { status: 'pending', tries: 0, requestedAt: new Date(now).toISOString() };
    n++;
  }
  return n;
}
/** Événements créés sans compte et jamais payés au bout de 24 h : supprimés (rien n'a été facturé ni envoyé). */
export function purgeAbandonedGuests(db, now = Date.now()) {
  const dead = new Set(db.users.filter(u => u.guestHost && now - Date.parse(u.createdAt) > GUEST_PURGE_MS && !hasPaid(db, u.id)).map(u => u.id));
  if (!dead.size) return 0;
  const imgs = new Set(db.events.filter(e => dead.has(e.ownerId)).map(e => e.imageId).filter(Boolean));
  db.events = db.events.filter(e => !dead.has(e.ownerId));
  if (imgs.size) db.media = (db.media || []).filter(m => !imgs.has(m.id));
  db.users = db.users.filter(u => !dead.has(u.id));
  db.sessions = (db.sessions || []).filter(x => !dead.has(x.userId));
  return dead.size;
}

/* ───────────── 3.0.0 : revenu des invitations pour le Chef d'entreprise et l'administrateur ───────────── */

const money2 = n => Math.round((Number(n) || 0) * 100) / 100;

/**
 * Tableau « Revenus invitations » : combien rapportent les invitations, par événement d'hôte et par créateur.
 * Réservé à l'administrateur et au Chef d'entreprise. Seules les commandes PAYÉES comptent comme revenu ;
 * les paiements simulés (mode test) sont comptés à part pour ne pas gonfler le chiffre réel.
 * Filtre optionnel sur la date de paiement : { from, to } (AAAA-MM-JJ).
 */
export function invitationRevenue(db, u, { from, to } = {}) {
  if (!['admin', 'ceo'].includes(u?.role)) throw new HttpError(403, 'Réservé à l\'administrateur et au chef d\'entreprise.');
  const t0 = from && /^\d{4}-\d{2}-\d{2}$/.test(from) ? Date.parse(from + 'T00:00:00.000Z') : -Infinity;
  const t1 = to && /^\d{4}-\d{2}-\d{2}$/.test(to) ? Date.parse(to + 'T23:59:59.999Z') : Infinity;
  const inRange = o => { const t = Date.parse(o.paidAt || o.createdAt); return t >= t0 && t <= t1; };
  const orders = unwrap(db.orders || []).filter(o => o.kind === 'invitations');
  const users = new Map(unwrap(db.users).map(x => [x.id, x]));
  const events = new Map(unwrap(db.events).map(e => [e.id, e]));
  const passes = unwrap(db.passes).filter(p => p.hostInvitation && p.status !== 'cancelled');
  const totals = { publishFeesUSD: 0, revenueUSD: 0, testRevenueUSD: 0, paidOrders: 0, invitations: 0, pendingUSD: 0, refundDueUSD: 0, failedOrders: 0 };
  const byEvent = new Map(), byCreator = new Map(), byDay = new Map();
  for (const o of orders) {
    if (!inRange(o)) continue;
    const usd = money2(o.totalUSD);
    if (o.status === 'pending') { totals.pendingUSD += usd; continue; }
    if (o.status === 'refund_required') { totals.refundDueUSD += usd; continue; }
    if (o.status !== 'paid') { totals.failedOrders++; continue; }
    if (o.testMode) { totals.testRevenueUSD += usd; continue; }
    totals.revenueUSD += usd; totals.publishFeesUSD += money2(o.publishFeeUSD || 0); totals.paidOrders++; totals.invitations += o.quantity || 0;
    const ev = events.get(o.eventId), owner = users.get(o.userId);
    const e = byEvent.get(o.eventId) || { id: o.eventId, code: o.eventCode || ev?.code || '', title: o.eventTitle || ev?.title || '', category: ev?.category || '', eventDate: o.eventDate || ev?.eventDate || '', status: ev ? (ev.cancelled ? 'cancelled' : ev.status) : 'deleted', creatorId: o.userId, orders: 0, invitations: 0, revenueUSD: 0 };
    e.orders++; e.invitations += o.quantity || 0; e.revenueUSD += usd; byEvent.set(o.eventId, e);
    const c = byCreator.get(o.userId) || { id: o.userId, name: owner?.name || o.userName || '—', phone: owner?.phone || o.userPhone || '', guest: !!owner?.guestHost, kyc: owner ? kycStatusOf(owner) : 'none', events: new Set(), orders: 0, invitations: 0, revenueUSD: 0, firstAt: o.paidAt || o.createdAt, lastAt: o.paidAt || o.createdAt };
    c.events.add(o.eventId); c.orders++; c.invitations += o.quantity || 0; c.revenueUSD += usd;
    const at = o.paidAt || o.createdAt; if (at < c.firstAt) c.firstAt = at; if (at > c.lastAt) c.lastAt = at;
    byCreator.set(o.userId, c);
    const day = String(o.paidAt || o.createdAt).slice(0, 10), d = byDay.get(day) || { day, revenueUSD: 0, invitations: 0 };
    d.revenueUSD += usd; d.invitations += o.quantity || 0; byDay.set(day, d);
  }
  const eventRows = [...byEvent.values()].map(e => {
    const c = users.get(e.creatorId);
    const ps = passes.filter(p => p.eventId === e.id);
    return { ...e, revenueUSD: money2(e.revenueUSD), creatorName: c?.name || '—', creatorPhone: c?.phone || '', creatorGuest: !!c?.guestHost,
      confirmed: ps.filter(p => p.rsvp?.status === 'confirmed').length, declined: ps.filter(p => p.rsvp?.status === 'declined').length,
      pending: ps.filter(p => (p.rsvp?.status || 'pending') === 'pending').length, present: ps.filter(p => p.status === 'used').length };
  }).sort((a, b) => b.revenueUSD - a.revenueUSD);
  const creatorRows = [...byCreator.values()].map(c => ({ ...c, events: c.events.size, revenueUSD: money2(c.revenueUSD) })).sort((a, b) => b.revenueUSD - a.revenueUSD);
  for (const k of ['revenueUSD', 'testRevenueUSD', 'pendingUSD', 'refundDueUSD']) totals[k] = money2(totals[k]);
  totals.events = eventRows.length; totals.creators = creatorRows.length;
  totals.guestCreators = creatorRows.filter(c => c.guest).length; totals.accountCreators = creatorRows.length - totals.guestCreators;
  audit(db, u, 'Consultation des revenus invitations', `${eventRows.length} événement(s), ${creatorRows.length} créateur(s)`);
  return { priceUSD: invitationPricing(db.settings).baseUSD, range: { from: from || null, to: to || null }, totals, events: eventRows, creators: creatorRows, days: [...byDay.values()].map(d => ({ ...d, revenueUSD: money2(d.revenueUSD) })).sort((a, b) => a.day.localeCompare(b.day)), generatedAt: nowIso() };
}

export function invitationRevenueCsv(db, u, range) {
  const r = invitationRevenue(db, u, range);
  const head = ['Code événement', 'Événement', 'Type', 'Date', 'État', 'Créateur', 'Téléphone', 'Sans compte', 'Commandes', 'Invitations', 'Revenu USD', 'Confirmées', 'Déclinées', 'Sans réponse', 'Présentes'];
  const lines = [head.join(';'), ...r.events.map(e => [e.code, e.title, e.category, String(e.eventDate).slice(0, 10), e.status, e.creatorName, e.creatorPhone, e.creatorGuest ? 'oui' : 'non', e.orders, e.invitations, e.revenueUSD.toFixed(2), e.confirmed, e.declined, e.pending, e.present].map(cell).join(';'))];
  return '﻿' + lines.join('\r\n') + '\r\n';
}
