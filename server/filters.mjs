// server/filters.mjs — filtrage strict des données d'entrée de l'argent qui entre (achat de billets en ligne et
// au guichet) et de l'argent qui sort (reversements aux organisateurs et partenaires).
//
// Principe : liste blanche. Chaque opération déclare ses champs ; tout autre champ envoyé est IGNORÉ (il
// n'atteint jamais la logique métier). Chaque champ connu est vérifié (type, longueur, format) ; une valeur
// douteuse est REFUSÉE avec un message clair, jamais « corrigée » en silence :
//   - caractères de contrôle (retour chariot, tabulation, octet nul…) : refusés partout ;
//   - balises < > : refusées dans les noms et textes (rien d'exécutable ne peut être enregistré) ;
//   - texte commençant par = ou @, ou + non suivi d'un chiffre : refusé (formules dans un export tableur) ;
//   - montants : nombres finis, positifs, 2 décimales au plus, plafonnés ;
//   - identifiants, références, numéros : formats fixes.

const CONTROL = /[\u0000-\u001f\u007f\u2028\u2029]/;
const MARKUP = /[<>]/;
// « + » suivi d'un chiffre reste permis (numéro international +243…).
const FORMULA = /^(=|@|\+(?![\d\s(]))/;
const ID = /^[A-Za-z0-9_-]{1,80}$/;

/** Refus d'une donnée d'entrée : réponse 400 avec le champ en cause (traitée par app.mjs). */
export class FilterError extends Error {
  constructor(field, why) { super(`Donnée refusée (${field}) : ${why}.`); this.status = 400; this.field = field; }
}

/** Corps de requête : un objet simple, sans clé spéciale. */
function plain(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new FilterError('requête', 'format invalide');
  for (const k of Object.keys(body)) if (k === '__proto__' || k === 'constructor' || k === 'prototype') throw new FilterError(k, 'clé interdite');
  return body;
}

/** Texte libre (nom, référence, motif) : longueur bornée, sans contrôle, sans balise, sans formule. */
export function text(v, field, { max = 120, required = false, min = 0 } = {}) {
  if (v === undefined || v === null || v === '') {
    if (required) throw new FilterError(field, 'champ obligatoire');
    return '';
  }
  if (typeof v !== 'string' && typeof v !== 'number') throw new FilterError(field, 'texte attendu');
  const s = String(v).normalize('NFC').trim();
  if (CONTROL.test(s)) throw new FilterError(field, 'caractères de contrôle interdits');
  if (MARKUP.test(s)) throw new FilterError(field, 'les signes < et > sont interdits');
  if (FORMULA.test(s)) throw new FilterError(field, 'ne peut pas commencer par =, + ou @');
  if (s.length > max) throw new FilterError(field, `${max} caractères au plus`);
  if (required && s.length < Math.max(1, min)) throw new FilterError(field, min > 1 ? `${min} caractères au moins` : 'champ obligatoire');
  return s;
}

export function id(v, field, { required = true } = {}) {
  if ((v === undefined || v === null || v === '') && !required) return undefined;
  const s = String(v ?? '');
  if (!ID.test(s)) throw new FilterError(field, 'identifiant invalide');
  return s;
}

export function int(v, field, { min, max, fallback } = {}) {
  if ((v === undefined || v === null || v === '') && fallback !== undefined) return fallback;
  const n = typeof v === 'number' ? v : Number(String(v ?? '').trim());
  if (!Number.isInteger(n)) throw new FilterError(field, 'nombre entier attendu');
  if (n < min || n > max) throw new FilterError(field, `entre ${min} et ${max}`);
  return n;
}

/** Montant en dollars : fini, positif, 2 décimales au plus, plafonné. */
export function money(v, field, { max = 1_000_000, allowZero = false } = {}) {
  const raw = typeof v === 'number' ? String(v) : String(v ?? '').trim().replace(',', '.');
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(raw)) throw new FilterError(field, 'montant invalide (ex. 125.50)');
  const n = Number(raw);
  if (!Number.isFinite(n) || (!allowZero && n <= 0) || n > max) throw new FilterError(field, `montant entre ${allowZero ? 0 : 0.01} et ${max.toLocaleString('fr-FR')} $`);
  return n;
}

export function oneOf(v, field, values, fallback) {
  if ((v === undefined || v === null || v === '') && fallback !== undefined) return fallback;
  if (!values.includes(v)) throw new FilterError(field, 'valeur non autorisée');
  return v;
}

/** Téléphone : chiffres, espaces, +, tirets, parenthèses ; 8 à 15 chiffres. */
export function phone(v, field, { required = false } = {}) {
  if (v === undefined || v === null || v === '') {
    if (required) throw new FilterError(field, 'numéro obligatoire');
    return '';
  }
  const s = String(v).trim();
  if (!/^[+\d][\d\s().-]{6,24}$/.test(s)) throw new FilterError(field, 'numéro de téléphone invalide');
  const digits = s.replace(/\D/g, '');
  if (digits.length < 8 || digits.length > 15) throw new FilterError(field, 'numéro de téléphone invalide');
  return s;
}

export function list(v, field, { max = 50, item }) {
  if (v === undefined || v === null) return [];
  if (!Array.isArray(v)) throw new FilterError(field, 'liste attendue');
  if (v.length > max) throw new FilterError(field, `${max} éléments au plus`);
  return v.map((x, i) => item(x, `${field} ${i + 1}`));
}

const promo = v => {
  if (v === undefined || v === null || v === '') return undefined;
  const s = String(v).trim().toUpperCase();
  if (!/^[A-Z0-9_-]{2,40}$/.test(s)) throw new FilterError('code promotionnel', 'lettres et chiffres seulement');
  return s;
};

// ---------------------------------------------------------------------------
// Opérations
// ---------------------------------------------------------------------------

/** Achat en ligne (client). */
export function filterOrder(body) {
  const b = plain(body);
  return {
    eventId: id(b.eventId, 'événement'),
    tierName: oneOf(b.tierName, 'catégorie', ['Standard', 'VIP', 'VVIP']),
    quantity: int(b.quantity, 'quantité', { min: 1, max: 10, fallback: 1 }),
    holderNames: list(b.holderNames, 'nom sur le billet', { max: 10, item: (x, f) => text(x, f, { max: 120 }) }),
    promoCode: promo(b.promoCode),
    currency: oneOf(b.currency, 'devise', ['USD', 'CDF'], 'USD'),
    method: oneOf(b.method, 'moyen de paiement', ['mobile', 'card'], 'mobile'),
    payPhone: phone(b.payPhone, 'numéro Mobile Money') || undefined,
  };
}

/** Vente au guichet (organisateur, administrateur). */
export function filterSale(body, rails) {
  const b = plain(body);
  return {
    eventId: id(b.eventId, 'événement'),
    tierName: oneOf(b.tierName, 'catégorie', ['Standard', 'VIP', 'VVIP']),
    quantity: int(b.quantity, 'quantité', { min: 1, max: 50, fallback: 1 }),
    holderName: text(b.holderName, 'nom de l\'acheteur', { max: 120, required: true }),
    holderPhone: phone(b.holderPhone, 'téléphone de l\'acheteur'),
    paymentRail: oneOf(b.paymentRail, 'moyen de paiement', rails, 'Espèces'),
    paymentReference: text(b.paymentReference, 'référence du paiement', { max: 60 }) || undefined,
    promoCode: promo(b.promoCode),
    discountPercent: b.discountPercent === undefined || b.discountPercent === '' || b.discountPercent === null ? undefined : int(b.discountPercent, 'remise', { min: 0, max: 100 }),
    guestNames: list(b.guestNames, 'nom d\'invité', { max: 50, item: (x, f) => text(x, f, { max: 120 }) }),
  };
}

/** Demande de reversement. */
export function filterPayoutRequest(body, rails) {
  const b = plain(body);
  return {
    eventId: id(b.eventId, 'événement'),
    amountUSD: money(b.amountUSD, 'montant'),
    paymentRail: oneOf(b.paymentRail, 'canal de reversement', rails, 'M-Pesa'),
    destinationAccount: text(b.destinationAccount, 'compte de destination', { max: 80 }),
  };
}

/** Décision d'un membre de l'équipe de validation sur un reversement (confirmer, transférer, refuser). */
export function filterPayoutDecision(body) {
  const b = plain(body);
  const status = oneOf(b.status, 'décision', ['approved', 'completed', 'rejected']);
  return {
    status,
    reference: status === 'completed' ? text(b.reference, 'référence du transfert', { max: 80, required: true }) : undefined,
    reason: status === 'rejected' ? text(b.reason, 'motif', { max: 200 }) : undefined,
  };
}

/** Coordonnées de transfert de l'organisateur (là où part l'argent). */
export function filterPayoutInfo(body, operators) {
  const b = plain(body);
  const method = oneOf(b.method, 'type de compte', ['mobile', 'bank'], 'mobile');
  return {
    method,
    operator: method === 'mobile' ? oneOf(b.operator, 'opérateur', operators) : undefined,
    bankName: method === 'bank' ? text(b.bankName, 'banque', { max: 80, required: true }) : undefined,
    accountNumber: text(b.accountNumber, 'numéro de compte', { max: 40, required: true }),
    accountName: text(b.accountName, 'titulaire du compte', { max: 120, required: true, min: 3 }),
  };
}
