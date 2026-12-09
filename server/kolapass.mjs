// server/kolapass.mjs — règles métier de la billetterie (fonctions pures sur la base `db`).
//
// Le serveur est la seule source de vérité : il calcule les prix, attribue les codes, signe les
// billets et valide les entrées. Un billet ne peut donc être validé qu'une seule fois, même si
// plusieurs portiques scannent en même temps.
import { randomHex } from './random.mjs';
import crypto from 'node:crypto';
import { appendAudit } from './audit.mjs';
import { cleanInvitationPricing, publishFeeIsEnabled, publishFeeStatus, quarterInfo } from './invitation-pricing.mjs';
import { INVITATION_TEMPLATES, templateById } from './invitation-templates.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { openSecret, randomPassCode, sealSecret, signPass, verifyPassSignature } from './auth.mjs';
import { findBy, unwrap } from './tracking.mjs';
import { amountIn, normalizePhone } from './payments.mjs';
import { filterOrder, filterPayoutDecision, filterPayoutInfo, filterPayoutRequest, filterSale } from './filters.mjs';
import { checkSeal, sealRecord } from './fieldcrypto.mjs';
import { parseStatement } from './releve-agregateur.mjs';
import { integrityTag, integrityTagsAll } from './auth.mjs';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/** Rôles du personnel (créés par l'administrateur). Le rôle « client » s'inscrit lui-même en ligne. */
export const ROLES = ['admin', 'organizer', 'agent', 'ceo', 'commercial', 'finance', 'support'];
export const CLIENT = 'client';
/** Durée de réservation des places pendant le paiement en ligne. */
export const ORDER_TTL_MS = { mobile: 15 * 60_000, card: 20 * 60_000 };
/** Limites anti-accaparement des places en ligne. */
export const MAX_PENDING_SEATS = 10;
export const MAX_TICKETS_PER_EVENT = 20;
export const TIERS = ['Standard', 'VIP', 'VVIP'];
export const RAILS = ['M-Pesa', 'Orange Money', 'Airtel Money', 'Wave', 'MTN MoMo', 'Visa / Mastercard', 'Espèces'];
export const CATEGORIES = ['Concert & Festival', 'Conférence & Business', 'Formation & Masterclass', 'Sport & Match', 'Soirée & Gala'];

const round2 = n => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const nowIso = () => new Date().toISOString();
export const newId = prefix => `${prefix}-${Date.now().toString(36)}-${randomHex(4)}`;
const str = (v, max = 200) => String(v ?? '').trim().slice(0, max);
const num = v => (typeof v === 'number' ? v : Number(String(v ?? '').replace(',', '.')));

/** Prochaine référence PREFIXE-AAAA-NNN (plus grand numéro de l'année + 1). */
export function nextReference(prefix, existing, width = 3) {
  const year = new Date().getFullYear();
  const re = new RegExp(`^${prefix}-${year}-(\\d+)$`);
  let max = 0;
  for (const ref of existing) { const m = re.exec(ref || ''); if (m) max = Math.max(max, Number(m[1])); }
  return `${prefix}-${year}-${String(max + 1).padStart(width, '0')}`;
}

/** Textes de la marque (avec valeurs par défaut pour les bases créées avant la personnalisation). */
export const BRAND_DEFAULTS = {
  brandName: 'Ticket Nde Biso',
  logoText: 'TNB',
  homeTitle: 'Vos billets en quelques minutes',
  homeSubtitle: 'Choisissez un événement, payez par Mobile Money ou par carte, et recevez aussitôt votre billet avec QR code, à présenter à l\'entrée depuis votre téléphone.',
  footerText: '',
};
export function brandOf(settings = {}) {
  const b = {};
  for (const [k, v] of Object.entries(BRAND_DEFAULTS)) b[k] = typeof settings[k] === 'string' && (settings[k] || k === 'footerText') ? settings[k] : v;
  return {
    ...b, organizationName: settings.organizationName || '', phone: settings.phone || '',
    // Site public : coordonnées (onglet Contact, pied de page) et grille tarifaire (onglet Tarifs).
    contactEmail: settings.contactEmail || '', contactAddress: settings.contactAddress || '',
    whatsapp: settings.whatsapp || '', contactHours: settings.contactHours || '',
    plans: plansOf(settings), partnerLevels: partnerLevelsOf(settings),
    showVisitorCounter: settings.showVisitorCounter !== false,
    // 2.10.2 : logo de la marque (image ajoutée par l'administrateur) ; à défaut, le sigle (logoText).
    logoUrl: settings.logoImageId ? `/api/public/media/${settings.logoImageId}` : '',
  };
}

// ---------------------------------------------------------------------------
// Tarifs (contrat de billetterie, article 6.1) : chaque événement relève d'une formule, qui fixe sa commission.
// ---------------------------------------------------------------------------
export const DEFAULT_PLANS = [
  { id: 'concert', name: 'Concerts', percent: 12, description: 'Partenariat billetterie concerts : vous indiquez le nombre de places, Ticket Nde Biso gère la vente (en ligne, guichet et revendeurs) et le contrôle des entrées.' },
  { id: 'concert-pro', name: 'Concerts Pro', percent: 22, description: 'Formule complète : billetterie en salle et en ligne, gestion des comptes, émission des billets, contrôle d\'accès aux portes avec l\'application des agents, suivi des paiements et des reversements.' },
  { id: 'online', name: 'Billetterie en ligne', percent: 8, description: 'Événement standard : page dédiée sur la billetterie, paiement Mobile Money, billets électroniques nominatifs à QR code signé.' },
];
/** Niveaux de l'accord de partenariat (annexe A) : commission réduite sur les événements du Partenaire. */
export const DEFAULT_PARTNER_LEVELS = [
  { name: 'Bronze', percent: 8, condition: 'au moins 3 événements par an, ou un lieu ou média actif' },
  { name: 'Argent', percent: 7, condition: 'au moins 8 événements par an, ou 2 000 billets par an' },
  { name: 'Or', percent: 5, condition: 'au moins 15 événements ou 10 000 billets par an, avec exclusivité' },
];
export function plansOf(settings = {}) {
  const custom = Array.isArray(settings.plans) ? settings.plans : [];
  return DEFAULT_PLANS.map(p => {
    const c = custom.find(x => x && x.id === p.id) || {};
    return { ...p, percent: Number.isFinite(c.percent) ? c.percent : p.percent, description: typeof c.description === 'string' && c.description ? c.description : p.description };
  });
}
export function partnerLevelsOf(settings = {}) {
  const custom = Array.isArray(settings.partnerLevels) ? settings.partnerLevels : [];
  return DEFAULT_PARTNER_LEVELS.map(l => {
    const c = custom.find(x => x && x.name === l.name) || {};
    return { ...l, percent: Number.isFinite(c.percent) ? c.percent : l.percent };
  });
}

// ---------------------------------------------------------------------------
// Contrat de billetterie et accord de partenariat : lus et acceptés par chaque organisateur.
// Tant que l'administrateur n'a pas personnalisé les textes, ce sont les modèles livrés avec l'application
// (docs/entreprise) ; toute modification crée une nouvelle version, à accepter de nouveau.
// ---------------------------------------------------------------------------
export const DEFAULT_DOCUMENTS_VERSION = 'modele-2026-11';
// Modèles livrés avec le serveur (server/modeles). Ils ne sont JAMAIS publics : seuls les organisateurs connectés
// et l'administrateur les reçoivent (GET /api/organizer/documents).
const MODELES = path.join(path.dirname(fileURLToPath(import.meta.url)), 'modeles');
const readModel = f => { try { return fs.readFileSync(path.join(MODELES, f), 'utf8'); } catch { return null; } };
export const CONTRACT_TEMPLATE = readModel('CONTRAT-BILLETTERIE-ORGANISATEUR.md');
export const PARTNERSHIP_TEMPLATE = readModel('ACCORD-PARTENARIAT.md');
/** Textes en vigueur, complets (version personnalisée par l'administrateur, sinon les modèles). */
export const documentTextsOf = db => {
  const d = documentsOf(db);
  return { ...d, custom: !!(d.contract || d.partnership), contract: d.contract || CONTRACT_TEMPLATE, partnership: d.partnership || PARTNERSHIP_TEMPLATE };
};
export const documentsOf = db => ({
  version: db.documents?.version || DEFAULT_DOCUMENTS_VERSION,
  contract: db.documents?.contract || null,
  partnership: db.documents?.partnership || null,
  updatedAt: db.documents?.updatedAt || null,
});

/** Événements préparés tant que le compte n'est pas validé par l'administrateur. */
export const MAX_EVENTS_BEFORE_APPROVAL = 3;
// Organisateurs inscrits en ligne (publication libre après validation) : garde-fous contre l'inondation
// (compte piraté ou malveillant qui saturerait la mémoire du serveur ou le site public). L'administrateur
// n'est pas limité ; au-delà, l'organisateur s'adresse à lui.
/** Nouveaux événements par 24 h. */
export const MAX_EVENTS_PER_DAY = 10;
/** Capacité totale d'un événement (toutes catégories). */
export const MAX_EVENT_CAPACITY = 120_000;
/** Billets émis au guichet et en plages par 24 h. */
export const MAX_ISSUED_PER_DAY = 30_000;
/** Contrat, article 7.3 : avant la date de l'événement, part du solde reversable (en %). */
export const DEFAULT_PAYOUT_BEFORE_EVENT_PERCENT = 50;
/** Report d'événement avec billets vendus (3.10.92) : durée maximale d'un report et nombre de reports par l'organisateur. */
export const POSTPONE_MAX_DAYS = 365;
export const POSTPONE_MAX_COUNT = 3;

/** Organisateur : statut de son compte (validé par l'administrateur). Comptes créés par l'admin : validés. */
export const organizerStatusOf = u => (u?.role === 'organizer' ? u.organizerStatus || 'approved' : null);
/**
 * Organisateur inscrit lui-même sur le site public : tout ce qu'il fait passe par l'administrateur (contrat,
 * coordonnées de transfert, validation de chaque événement). Les organisateurs créés par l'administrateur
 * (contrat signé hors ligne) gardent le fonctionnement habituel.
 */
export const isControlledOrganizer = u => u?.role === 'organizer' && (u.selfRegistered === true || u.controlled === true);
/** Événement validé par l'administrateur (les événements créés avant cette règle le sont d'office). */
export const isEventApproved = ev => !ev?.approval || ev.approval === 'approved';
/** Écran d'accueil de l'organisateur : contrat et partenariat à accepter, coordonnées de transfert à remplir. */
export function onboardingOf(db, u) {
  if (!isControlledOrganizer(u)) return null;
  const version = documentsOf(db).version;
  const documentsAccepted = u.contractVersion === version;
  return { documentsAccepted, payoutInfo: !!u.payoutInfo, done: documentsAccepted && !!u.payoutInfo, version };
}

export function publicUser(u) {
  const { passwordHash, failedAttempts, totpSecret, totpPending, totpLastCounter, verifyCodes, ...rest } = u;
  return rest;
}

/** Trace une action dans le journal d'audit chaîné (voir audit.mjs). */
export function audit(db, user, action, details) {
  appendAudit(db, user, action, details);
}

// ---------------------------------------------------------------------------
// Droits
// ---------------------------------------------------------------------------
export const isAdmin = u => u?.role === 'admin';
/** Compte de destination masqué (« M-Pesa +2438•••••678 — Titulaire ») pour qui n'effectue pas le transfert. */
export const maskAccount = v => String(v || '').replace(/\d{4,}/g, d => `${d.slice(0, 4)}${'•'.repeat(Math.max(0, d.length - 7))}${d.slice(-3)}`);
export function canManageEvent(u, ev) {
  return isAdmin(u) || (u?.role === 'organizer' && ev?.ownerId === u.id);
}
function requireRole(u, ...roles) {
  if (!u || !roles.includes(u.role)) throw new HttpError(403, 'Action non autorisée pour votre rôle.');
}
/** Événement archivé : ses billets ne sont plus dans la base ; il faut d'abord restaurer l'archive. */
function notArchived(ev) {
  if (ev?.archived) throw new HttpError(409, 'Événement archivé : restaurez son archive (Administration → Contrôle → Archives) avant toute opération.');
}
function findEvent(db, id) {
  const ev = db.events.find(e => e.id === id);
  if (!ev) throw new HttpError(404, 'Événement introuvable.');
  return ev;
}

// ---------------------------------------------------------------------------
// Vue des données selon le rôle
// ---------------------------------------------------------------------------
export function stateFor(db, u, opts = {}) {
  // 2.12.0 : les numéros Mobile Money de l'entreprise sont chiffrés en base ; seuls le Chef d'entreprise et l'Admin
  // financier les reçoivent en clair (pour les modifier). Tous les autres rôles n'en voient que le libellé masqué.
  const settings = { ...db.settings, ...brandOf(db.settings) };
  settings.invitationsTab = invitationsTabView(db.settings, u); // 3.10.93 : onglet Invitations (activé / désactivé par la direction)
  settings.publishFee = publishFeeStatus(db.settings); // 3.10.92 : paiement de publication (activé / désactivé, trimestre, rappel)
  if (u && (u.role === 'ceo' || u.role === 'finance')) {
    if (Array.isArray(settings.momoAccounts)) settings.momoAccounts = momoPlain(db.settings);
    if (settings.momoPending) settings.momoPending = { ...settings.momoPending, accounts: momoPlain({ momoAccounts: settings.momoPending.accounts }) };
  } else { delete settings.momoAccounts; delete settings.momoPending; }
  if (!isAdmin(u)) settings.promoCodes = (settings.promoCodes || []).filter(p => p.active).map(({ code, percent }) => ({ code, percent }));
  if (!isAdmin(u) && u.role !== 'ceo') delete settings.objectives; // objectifs de l'entreprise : direction seulement
  const orders = db.orders || [];
  // Le contenu du QR (qrPayload) se déduit du code et de la signature : on ne l'envoie pas en double.
  const lean = ({ qrPayload, jwtToken, ...p }) => p;
  // Organisateur : ni le numéro Mobile Money qui a payé (donnée financière inutile à l'organisation), ni les
  // détails techniques de la passerelle. Il garde le nom et le téléphone du client (contrat, article 9).
  const orderForOrganizer = ({ payPhone, paymentAction, providerOrderNumber, providerCandidates, gatewayUncertain, ...o }) => o;
  const staffView = eventIds => {
    // 3.10.93 : l'organisateur ne reçoit plus le détail de ses événements passés (scellés) : seulement une fiche réduite,
    // ses reversements et ses soldes (l'argent qui lui revient). L'administrateur reçoit tout.
    const sealed = eventIds ? new Set(db.events.filter(e => eventIds.has(e.id) && isEventSealed(db, e)).map(e => e.id)) : new Set();
    const inScope = x => (!eventIds || eventIds.has(x.eventId)) && !sealed.has(x.eventId);
    const scopedOrders = eventIds ? orders.filter(inScope).map(orderForOrganizer) : orders;
    const owned = eventIds ? db.events.filter(e => eventIds.has(e.id)) : db.events;
    const events = owned.map(e => (sealed.has(e.id) ? sealedStub(e) : e));
    return {
      version: db.version, settings, events,
      batches: db.batches.filter(inScope),
      passes: db.passes.filter(inScope).map(lean),
      logs: db.logs.filter(inScope).slice(0, 3000),
      payouts: db.payouts.filter(x => !eventIds || eventIds.has(x.eventId)),
      orders: scopedOrders.slice(0, 2000),
      orderStats: orderStats(scopedOrders),
      balances: payoutBalances(db, owned.map(e => e.id)),
    };
  };
  if (isAdmin(u)) {
    return { ...staffView(null), refunds: refundsView(db, u), users: db.users.map(publicUser), audit: db.audit.slice(0, 500), messages: (db.messages || []).slice(0, 500), chatUnread: chatUnreadCount(db, u), chatQueue: chatQueueCount(db), piecesSummary: piecesSummary(db), documents: documentsOf(db), treasury: treasuryOf(db), transfers: (db.transfers || []).slice(0, 500), team: teamStatus(db), dues: duesOf(db), analytics: analyticsOf(db) };
  }
  if (u.role === 'organizer') {
    const mine = new Set(db.events.filter(e => e.ownerId === u.id).map(e => e.id));
    const { bankAccounts, momoAccounts, momoPending, collectionOperator, commissionOperator, momoUpdatedAt, momoUpdatedBy, ...orgSettings } = settings; // comptes Mobile Money de l'entreprise : réservés à l'équipe
    return { ...staffView(mine), settings: orgSettings, users: [], audit: [], dues: duesOf(db, mine) };
  }
  if (isTeam(u)) {
    // Équipe de validation : reversements, trésorerie, événements et organisateurs concernés. Ni billets, ni
    // données des acheteurs. Les coordonnées complètes de transfert sont réservées à l'Admin financier.
    const organizers = db.users.filter(x => x.role === 'organizer').map(x => ({
      id: x.id, name: x.name, organizationName: x.organizationName, role: x.role, active: x.active, organizerStatus: x.organizerStatus, accountKind: x.accountKind,
      payoutInfo: x.payoutInfo ? (u.role === 'finance' ? x.payoutInfo : { method: x.payoutInfo.method, operator: x.payoutInfo.operator, bankName: x.payoutInfo.bankName, accountName: x.payoutInfo.accountName, verifiedAt: x.payoutInfo.verifiedAt }) : undefined,
    }));
    const events = db.events.map(e => ({ id: e.id, code: e.code, title: e.title, eventDate: e.eventDate, endsAt: new Date(endsAtOf(e)).toISOString(), venue: e.venue, city: e.city, category: e.category, organizerName: e.organizerName, ownerId: e.ownerId, status: e.status, commissionRatePercent: e.commissionRatePercent, endSignaled: e.endSignaled, closed: e.closed, cancelled: e.cancelled ? { at: e.cancelled.at, reason: e.cancelled.reason } : undefined, createdAt: e.createdAt, tiers: (e.tiers || []).map(t => ({ name: t.name, priceUSD: t.priceUSD, capacity: t.capacity, sold: t.sold })) }));
    return {
      version: db.version, settings, events, batches: [], passes: [], logs: [], orders: [], audit: [],
      payouts: db.payouts.map(p => (u.role === 'finance' ? p : { ...p, destinationAccount: maskAccount(p.destinationAccount) })),
      users: organizers, piecesSummary: piecesSummary(db), balances: payoutBalances(db, db.events.map(e => e.id)),
      treasury: treasuryOf(db), transfers: (db.transfers || []).slice(0, 500), team: teamStatus(db), dues: duesOf(db),
      refunds: refundsView(db, u),
      ...(u.role === 'ceo' ? { analytics: analyticsOf(db) } : {}),
    };
  }
  if (u.role === CLIENT) {
    // Client : uniquement ses commandes et ses billets.
    return {
      version: db.version,
      settings: { ...brandOf(settings), rates: settings.rates },
      events: [], batches: [], logs: [], payouts: [], users: [], audit: [],
      passes: db.passes.filter(p => p.buyerUserId === u.id).map(({ platformFeeUSD, netOrganizerUSD, soldById, qrPayload, ...p }) => ({ ...p, offlineGate: entryGateOf(db, p) || undefined })),
      orders: orders.filter(o => o.userId === u.id).slice(0, 200),
    };
  }
  if (u.role === SUPPORT_ROLE) {
    // Support Client TNB : aucune donnée d'argent, de billet ou d'organisateur. Les discussions arrivent par /api/chats.
    return {
      version: db.version, settings: { ...brandOf(settings), rates: settings.rates },
      events: [], batches: [], logs: [], payouts: [], users: [], audit: [], passes: [], orders: [],
      chatUnread: chatUnreadCount(db, u), chatQueue: chatQueueCount(db),
    };
  }
  // Agent de contrôle : événements à venir et billets correspondants, réduits au strict nécessaire
  // pour contrôler (même hors ligne) : ni téléphone, ni montant, ni signature, ni acheteur.
  const active = new Set(db.events.filter(e => e.status !== 'completed' && !isEventSealed(db, e)).map(e => e.id)); // 3.10.93 : les événements passés ne sont plus envoyés aux agents
  // 2.10.0 : les agents reçoivent à l'avance les listes de tous les billets achetés des événements en cours (le
  // téléphone ne s'en sert sans réseau que si le hors ligne est autorisé pour l'événement). Agent à un portique VIP
  // ou VVIP (opts.premium) : seulement les billets VIP et VVIP.
  const offlineOk = new Set(db.events.filter(e => active.has(e.id)).map(e => e.id));
  const inList = p => !opts.premium || gateKindOf(p.tierName) !== 'Standard';
  // 2.10.1 : sur les listes reçues à l'avance, le nom complet du porteur n'est envoyé que pour les événements en
  // contrôle hors ligne autorisé (il sert alors à l'écran sans réseau) ; ailleurs, initiales seulement. En ligne,
  // la réponse du serveur au scan donne le nom complet.
  const namesOk = new Set(db.events.filter(e => e.offlineScan?.gates?.length).map(e => e.id));
  return {
    version: db.version,
    settings: { ...brandOf(settings), gates: [...new Set([...(settings.gates || []), ...db.events.filter(e => active.has(e.id)).flatMap(e => [...(e.gates || []).map(g => g.name), ...(e.offlineScan?.gates || [])])])], rates: settings.rates },
    events: db.events.filter(e => active.has(e.id)).map(agentEventView),
    batches: [],
    passes: db.passes.filter(p => active.has(p.eventId) && inList(p)).map(p => agentPassView(p, offlineOk.has(p.eventId), namesOk.has(p.eventId))),
    logs: db.logs.filter(l => active.has(l.eventId)).slice(0, 1000).map(agentLogView),
    payouts: [], orders: [], users: [], audit: [],
  };
}

/**
 * Les agents ne reçoivent ni la signature ni le code complet des billets : sinon un agent (ou un téléphone
 * volé) pourrait faire entrer quelqu'un en tapant un code encore valide. Pour le contrôle hors ligne, chaque
 * billet porte une EMPREINTE de sa signature : l'application calcule l'empreinte de la signature lue dans le
 * QR et la cherche dans la liste. L'empreinte ne permet pas de retrouver la signature, donc pas de fabriquer
 * un QR. La saisie manuelle d'un code (QR abîmé) reste possible en ligne, tracée et limitée.
 */
export const offlineKeyOf = sig => crypto.createHash('sha256').update(`tnb-off|${String(sig || '').replace(/^HMAC-SHA256:/, '').toLowerCase()}`).digest('hex').slice(0, 32);
/** Code abrégé pour l'affichage chez les agents : « E01-•••••••567 ». */
export const codeHint = code => {
  const c = String(code || '');
  const i = c.indexOf('-');
  return i < 0 || c.length - i <= 4 ? c : `${c.slice(0, i + 1)}${'•'.repeat(c.length - i - 4)}${c.slice(-3)}`;
};
/** Saisies manuelles (sans QR signé) autorisées par agent et par heure. */
export const MAX_MANUAL_SCANS_PER_HOUR = 30;

/** Billet vu par un agent de contrôle (liste blanche) : jamais de signature, de code complet, de téléphone ni de montant. */
/** « Jean-Paul Mukendi » → « J.-P. M. » (liste d'un agent hors des événements en contrôle hors ligne). */
export const initialsOf = name => String(name || '').trim().split(/\s+/).filter(w => /^\p{L}/u.test(w)).slice(0, 4).map(w => w.split('-').filter(x => /^\p{L}/u.test(x)).map(x => `${x[0].toUpperCase()}.`).join('-')).join(' ');
export function agentPassView(p, offlineAllowed = true, fullName = true) {
  return {
    id: p.id, passCode: codeHint(p.passCode), offlineKey: offlineAllowed && p.qrSignature ? offlineKeyOf(p.qrSignature) : '',
    eventId: p.eventId, eventTitle: p.eventTitle, eventDate: p.eventDate, venue: p.venue,
    tierName: p.tierName, holderName: fullName ? p.holderName : initialsOf(p.holderName), status: p.status, checkedInAt: p.checkedInAt, checkedInGate: p.checkedInGate,
    checkedInBy: p.checkedInBy, blacklistReason: p.blacklistReason, rangeIndex: p.rangeIndex, batchNumber: p.batchNumber,
    isBatchTicket: p.isBatchTicket, isInvitation: p.isInvitation, hostInvitation: p.hostInvitation || undefined, rsvpStatus: p.hostInvitation ? (p.rsvp?.status || '') : undefined, testPayment: p.testPayment, scanAttempts: p.scanAttempts,
    offlineGate: p.offlineGate,
    qrSignature: '', holderPhone: '', pricePaidUSD: 0,
  };
}
/** Événement vu par un agent : ni téléphone de l'organisateur, ni prix, ni commission. */
export function agentEventView(e) {
  return {
    id: e.id, code: e.code, title: e.title, category: e.category, organizerName: e.organizerName, venue: e.venue, city: e.city,
    eventDate: e.eventDate, endsAt: new Date(endsAtOf(e)).toISOString(), status: e.status, onlineSale: e.onlineSale, description: '', organizerPhone: '', ownerId: '',
    offlineScan: e.offlineScan ? { at: e.offlineScan.at, by: e.offlineScan.by, gates: e.offlineScan.gates } : undefined,
    gates: e.gates,
    commissionRatePercent: 0, tiers: (e.tiers || []).map(t => ({ id: t.id, name: t.name, capacity: t.capacity, sold: t.sold, priceUSD: 0 })),
  };
}
const agentLogView = l => ({ ...l, passCode: codeHint(l.passCode), holderPhone: undefined });

/**
 * 3.10.93 : résumé du contrôle d'accès pour l'écran « Billets » de l'application des agents : billets scannés et non
 * scannés par événement et par catégorie, entrées par portique, nombre et coût total des billets non scannés.
 * Que des totaux : ni nom, ni téléphone, ni code, ni prix d'un billet isolé. Un billet de plage ou d'invitation
 * (hors ventes) compte dans les billets mais pas dans le coût ; un billet de test (paiement simulé) non plus.
 */
export function scanSummary(db, u, eventId) {
  requireRole(u, 'admin', 'organizer', 'agent');
  const wanted = str(eventId, 80);
  const evs = db.events.filter(e => e.status !== 'completed' && !e.archived && (!wanted || e.id === wanted) && (u.role === 'agent' || canManageEvent(u, e)) && canViewEventDetails(db, u, e));
  if (wanted && !evs.length) throw new HttpError(404, 'Événement introuvable ou terminé.');
  const by = new Map(evs.map(e => [e.id, { id: e.id, code: e.code, title: e.title, eventDate: e.eventDate, total: 0, scanned: 0, unscanned: 0, blocked: 0, unscannedValueUSD: 0, tiers: new Map(), gates: new Map() }]));
  for (const p of db.passes) {
    const r = by.get(p.eventId);
    if (!r) continue;
    if (p.status === 'cancelled' || p.status === 'blacklisted') { r.blocked++; continue; }
    if (p.status !== 'valid' && p.status !== 'used') continue;
    const t = r.tiers.get(p.tierName) || r.tiers.set(p.tierName, { name: p.tierName, total: 0, scanned: 0, unscanned: 0, unscannedValueUSD: 0 }).get(p.tierName);
    r.total++; t.total++;
    if (p.status === 'used') {
      r.scanned++; t.scanned++;
      const g = p.checkedInGate || '—';
      r.gates.set(g, (r.gates.get(g) || 0) + 1);
    } else {
      r.unscanned++; t.unscanned++;
      if (!isNoSale(p) && !p.testPayment) { const v = round2(num(p.pricePaidUSD)); r.unscannedValueUSD = round2(r.unscannedValueUSD + v); t.unscannedValueUSD = round2(t.unscannedValueUSD + v); }
    }
  }
  const events = [...by.values()].sort((a, b) => Date.parse(a.eventDate) - Date.parse(b.eventDate)).map(r => ({
    ...r, rate: r.total ? Math.round(r.scanned / r.total * 1000) / 10 : 0,
    tiers: [...r.tiers.values()].sort((a, b) => b.total - a.total),
    gates: [...r.gates].map(([gate, count]) => ({ gate, count })).sort((a, b) => b.count - a.count),
  }));
  const totals = events.reduce((n, e) => ({ total: n.total + e.total, scanned: n.scanned + e.scanned, unscanned: n.unscanned + e.unscanned, unscannedValueUSD: round2(n.unscannedValueUSD + e.unscannedValueUSD) }), { total: 0, scanned: 0, unscanned: 0, unscannedValueUSD: 0 });
  return { at: nowIso(), events, totals };
}

// ---------------------------------------------------------------------------
// Événements
// ---------------------------------------------------------------------------
export function createEvent(db, u, body) {
  requireRole(u, 'admin', 'organizer');
  const title = str(body.title, 120);
  const venue = str(body.venue, 120);
  if (!title || !venue) throw new HttpError(400, 'Titre et lieu obligatoires.');
  const date = new Date(body.eventDate);
  if (Number.isNaN(date.getTime())) throw new HttpError(400, 'Date de l\'événement invalide.');
  const endsAt = parseEndsAt(body.endsAt, date.getTime());
  const ownerId = isAdmin(u) && body.ownerId ? str(body.ownerId, 80) : u.id;
  const owner = db.users.find(x => x.id === ownerId);
  if (!owner) throw new HttpError(400, 'Organisateur introuvable.');
  if (organizerStatusOf(u) === 'suspended') throw new HttpError(403, 'Compte organisateur suspendu : contactez l\'administrateur.');
  // Compte organisateur inscrit en ligne pas encore validé : il prépare ses événements (3 au plus), qui seront
  // publiés à la validation de son compte.
  const waitingAccount = isControlledOrganizer(u) && organizerStatusOf(u) !== 'approved';
  if (waitingAccount) {
    const waiting = db.events.filter(e => e.ownerId === u.id && e.approval === 'pending').length;
    if (waiting >= MAX_EVENTS_BEFORE_APPROVAL) throw new HttpError(429, `Vous avez déjà ${waiting} événement(s) préparé(s) : ils seront publiés dès la validation de votre compte par l'administrateur.`);
  }
  // Formule tarifaire (type d'événements) : l'organisateur ne la choisit JAMAIS. C'est celle que l'administrateur
  // a attribuée à son compte lors de la validation. L'administrateur, lui, peut choisir la formule d'un événement
  // ou négocier un taux.
  const plans = plansOf(db.settings);
  const plan = isAdmin(u)
    ? plans.find(p => p.id === body.plan) || plans.find(p => p.id === owner.plan) || null
    : plans.find(p => p.id === u.plan) || null;
  const commission = isAdmin(u) && body.commissionRatePercent !== undefined && body.commissionRatePercent !== '' && Number.isFinite(num(body.commissionRatePercent))
    ? Math.min(50, Math.max(0, num(body.commissionRatePercent)))
    : plan ? plan.percent : db.settings.defaultCommissionPercent;
  const tier = (name, price, cap) => {
    const p = num(price); const c = Math.floor(num(cap));
    if (!(p >= 0) || !(c >= 0) || c > 200000) throw new HttpError(400, `Prix ou capacité invalide (${name}).`);
    return { id: newId('tier'), name, priceUSD: round2(p), capacity: c, sold: 0 };
  };
  // 2.13.0 : l'organisateur déclare l'entrée « gratuite » ou « payante » et si l'événement donne droit aux invitations.
  // Entrée gratuite = tous les billets à 0 $ (aucune commission) ; les invitations nominatives restent possibles.
  if (body.admission !== undefined && !['free', 'paid'].includes(body.admission)) throw new HttpError(400, 'Entrée : « free » (gratuite) ou « paid » (payante).');
  const admission = body.admission;
  const tiers = [
    tier('Standard', admission === 'free' ? 0 : body.standardPriceUSD, body.standardCap),
    tier('VIP', admission === 'free' ? 0 : body.vipPriceUSD, body.vipCap),
    tier('VVIP', admission === 'free' ? 0 : body.vvipPriceUSD, body.vvipCap),
  ];
  if (!tiers.some(t => t.capacity > 0)) throw new HttpError(400, 'Au moins une catégorie doit avoir une capacité.');
  if (admission === 'paid' && !tiers.some(t => t.capacity > 0 && t.priceUSD > 0)) throw new HttpError(400, 'Entrée payante : fixez un prix supérieur à 0 pour au moins une catégorie (ou choisissez « gratuite »).');
  // 2.10.0 : portiques définis dès la création (N portiques Standard ; VIP et VVIP ajoutés d'office).
  const gates = eventGatesInput(body, tiers, true);
  // Photo facultative, jointe dès la création : vérifiée AVANT toute écriture (rien n'est créé si elle est refusée).
  const image = body.imageDataUrl ? parseEventImage(body.imageDataUrl) : null;
  if (isControlledOrganizer(u)) {
    const total = tiers.reduce((n, t) => n + t.capacity, 0);
    if (total > MAX_EVENT_CAPACITY) throw new HttpError(400, `Capacité totale limitée à ${MAX_EVENT_CAPACITY.toLocaleString('fr-FR')} places par événement : pour plus, contactez l'administrateur.`);
    const since = Date.now() - 86400_000;
    const today = db.events.filter(e => e.ownerId === u.id && Date.parse(e.createdAt) >= since).length;
    if (today >= MAX_EVENTS_PER_DAY) throw new HttpError(429, `${MAX_EVENTS_PER_DAY} nouveaux événements par jour au plus : réessayez demain ou contactez l'administrateur.`);
  }
  const ev = {
    id: newId('evt'),
    code: nextReference('EVT', db.events.map(e => e.code), 2),
    title,
    category: CATEGORIES.includes(body.category) ? body.category : CATEGORIES[0],
    organizerName: str(body.organizerName, 120) || owner.name,
    organizerPhone: str(body.organizerPhone, 40) || owner.phone || '',
    venue,
    city: str(body.city, 80),
    eventDate: date.toISOString(),
    endsAt: endsAt.toISOString(),
    tiers,
    gates,
    commissionRatePercent: commission,
    status: 'upcoming',
    description: str(body.description, 1500),
    onlineSale: body.onlineSale !== false,
    admission: admission || (tiers.every(t => t.priceUSD === 0) ? 'free' : 'paid'),
    invitationsAllowed: body.invitationsAllowed !== false,
    plan: plan?.id,
    ownerId,
    // Publié tout de suite (pas de validation par événement). Seul un organisateur dont le compte attend encore
    // la validation de l'administrateur voit ses événements en attente : ils sont publiés à cette validation.
    approval: waitingAccount ? 'pending' : 'approved',
    createdAt: nowIso(),
  };
  db.events.unshift(ev);
  if (image) attachEventImage(db, ev, image);
  audit(db, u, 'Création événement', `${ev.code} — ${ev.title}${image ? ' (avec photo)' : ''}${ev.approval === 'pending' ? ' (publié à la validation du compte)' : ''}`);
  return ev;
}

/** Modification d'un événement : statut (clôture), vente en ligne, description. */
export function updateEvent(db, u, id, body) {
  const ev = findEvent(db, id);
  notArchived(ev);
  if (!canManageEvent(u, ev)) throw new HttpError(403, 'Seul l\'organisateur de l\'événement ou l\'administrateur peut le modifier.');
  const changes = [];
  // Titre, lieu, ville, date, catégorie : validés d'abord, puis appliqués (et recopiés sur les billets
  // et commandes déjà émis ; la signature des billets ne dépend pas de ces textes).
  const next = {};
  if (body.title !== undefined) { next.title = str(body.title, 120); if (!next.title) throw new HttpError(400, 'Titre obligatoire.'); }
  if (body.venue !== undefined) { next.venue = str(body.venue, 120); if (!next.venue) throw new HttpError(400, 'Lieu obligatoire.'); }
  if (body.city !== undefined) next.city = str(body.city, 80);
  if (body.category !== undefined) { if (!CATEGORIES.includes(body.category)) throw new HttpError(400, 'Catégorie invalide.'); next.category = body.category; }
  if (body.eventDate !== undefined) {
    const d = new Date(body.eventDate);
    if (Number.isNaN(d.getTime())) throw new HttpError(400, 'Date de l\'événement invalide.');
    // Billets déjà vendus : l'organisateur peut reporter l'événement, pas l'avancer (ni le placer dans le passé).
    // Sinon il contournerait le plafond des reversements avant l'événement (contrat, article 7.3) et les
    // acheteurs seraient pris de court. L'administrateur, lui, le peut.
    if (!isAdmin(u) && d.getTime() < Date.parse(ev.eventDate) && ev.tiers.some(t => t.sold > 0)) {
      throw new HttpError(409, 'Des billets sont déjà vendus : vous pouvez reporter l\'événement, mais pas avancer sa date. Pour l\'avancer, contactez l\'administrateur (les acheteurs doivent être prévenus).');
    }
    if (!isAdmin(u) && d.getTime() < Date.now() - 6 * 3600_000 && ev.tiers.some(t => t.sold > 0)) {
      throw new HttpError(409, 'Date passée impossible pour un événement dont des billets sont vendus.');
    }
    // 3.10.92 : la date d'un événement annulé, dont la fin est signalée ou qui est déclaré clos ne change plus
    // (sinon, un événement clos reporté dans le futur retarderait les remboursements et fausserait le plafond
    // des reversements avant l'événement).
    if (d.getTime() !== Date.parse(ev.eventDate)) {
      if (ev.cancelled) throw new HttpError(409, 'Événement annulé : sa date ne peut plus être modifiée.');
      if (ev.closed || ev.endSignaled) throw new HttpError(409, 'Événement clos (ou fin signalée) : sa date ne peut plus être modifiée.');
      // Report encadré : au plus 365 jours d'un coup et 3 reports par événement dès que des billets sont vendus
      // (l'administrateur peut déroger).
      if (!isAdmin(u) && ev.tiers.some(t => t.sold > 0) && d.getTime() > Date.parse(ev.eventDate)) {
        if (d.getTime() - Date.parse(ev.eventDate) > POSTPONE_MAX_DAYS * DAY_MS) throw new HttpError(409, `Report limité à ${POSTPONE_MAX_DAYS} jours : au-delà, contactez l'administrateur (les acheteurs doivent être prévenus).`);
        if ((ev.postponements || []).length >= POSTPONE_MAX_COUNT) throw new HttpError(409, `Cet événement a déjà été reporté ${POSTPONE_MAX_COUNT} fois : contactez l'administrateur.`);
      }
      if (d.getTime() > Date.parse(ev.eventDate)) next.postponements = [...(ev.postponements || []), { from: ev.eventDate, to: d.toISOString(), at: nowIso(), by: u.name }];
    }
    next.eventDate = d.toISOString();
  }
  // 3.10.92 : heure de fin. Reporter le début décale la fin (même durée) ; la fin se modifie aussi seule.
  {
    const startMs = Date.parse(next.eventDate || ev.eventDate);
    if (body.endsAt !== undefined) {
      const e = parseEndsAt(body.endsAt, startMs);
      if (e.getTime() !== endsAtOf(ev)) {
        if (ev.cancelled) throw new HttpError(409, 'Événement annulé : l\'heure de fin ne peut plus être modifiée.');
        if (ev.closed || ev.endSignaled) throw new HttpError(409, 'Événement clos (ou fin signalée) : l\'heure de fin ne peut plus être modifiée.');
        // Un organisateur ne peut pas placer la fin dans le passé pour provoquer la clôture : seul l'administrateur le peut.
        if (!isAdmin(u) && e.getTime() < Date.now() && ev.tiers.some(t => t.sold > 0)) throw new HttpError(409, 'Des billets sont vendus : l\'heure de fin ne peut pas être placée dans le passé. Pour clore plus tôt, signalez la fin de l\'événement.');
      }
      next.endsAt = e.toISOString();
    } else if (next.eventDate) {
      const shifted = new Date(startMs + (endsAtOf(ev) - Date.parse(ev.eventDate)));
      if (shifted.getTime() > startMs) next.endsAt = shifted.toISOString();
    }
  }
  if (body.status !== undefined && !['upcoming', 'completed'].includes(body.status)) throw new HttpError(400, 'Statut invalide.');
  if (body.status !== undefined && ev.cancelled) throw new HttpError(409, 'Événement annulé : il ne peut pas être rouvert (les acheteurs sont remboursés).');
  if (body.onlineSale && ev.cancelled) throw new HttpError(409, 'Événement annulé : vente impossible.');
  if (body.status !== undefined) {
    if (ev.closed && !isAdmin(u)) throw new HttpError(409, 'Événement déclaré clos par l\'administrateur : seul lui peut le rouvrir.');
    if (ev.closed && body.status === 'upcoming') {
      if (db.payouts.some(p => p.eventId === ev.id && PAYOUT_OPEN.has(p.status))) throw new HttpError(409, 'Un reversement est en cours de validation pour cet événement : il ne peut pas être rouvert.');
      changes.push('clôture annulée, clôture automatique suspendue'); ev.closed = undefined; ev.endSignaled = undefined; ev.autoCloseOff = true;
    }
    ev.status = body.status; changes.push(`statut → ${({ upcoming: 'à venir', ongoing: 'en cours', completed: 'terminé' })[body.status] || body.status}`);
  }
  if (body.autoClose !== undefined) {
    if (!isAdmin(u)) throw new HttpError(403, 'Seul l\'administrateur suspend ou rétablit la clôture automatique.');
    ev.autoCloseOff = body.autoClose === false ? true : undefined;
    changes.push(`clôture automatique ${ev.autoCloseOff ? 'suspendue' : 'rétablie'}`);
  }
  if (body.onlineSale !== undefined) { ev.onlineSale = !!body.onlineSale; changes.push(`vente en ligne → ${ev.onlineSale ? 'ouverte' : 'fermée'}`); }
  if (body.invitationsAllowed !== undefined) { ev.invitationsAllowed = !!body.invitationsAllowed; changes.push(`invitations → ${ev.invitationsAllowed ? 'autorisées' : 'non autorisées'}`); }
  if (body.plan !== undefined && body.plan !== ev.plan) {
    // La formule (donc la commission) n'est fixée que par l'administrateur.
    if (!isAdmin(u)) throw new HttpError(403, 'La formule et la commission sont fixées par l\'administrateur.');
    const plan = plansOf(db.settings).find(p => p.id === body.plan);
    if (!plan) throw new HttpError(400, 'Formule inconnue.');
    ev.plan = plan.id; ev.commissionRatePercent = plan.percent;
    changes.push(`formule → ${plan.name} (${plan.percent} %)`);
  }
  if (body.description !== undefined) { ev.description = str(body.description, 1500); changes.push('description'); }
  if (body.gateCount !== undefined || body.standardGates !== undefined) {
    // Portiques modifiés : en contrôle hors ligne, les billets dont le portique disparaît sont répartis à nouveau.
    const next = eventGatesInput(body, ev.tiers, true);
    if (JSON.stringify(next) !== JSON.stringify(ev.gates || [])) {
      ev.gates = next;
      changes.push(`portiques : ${next.map(g => g.name).join(', ')}`);
      if (ev.offlineScan) { ev.offlineScan.gates = next.map(g => g.name); assignOfflineGates(db, ev); }
    }
  }
  if (body.offlineScan !== undefined && !!body.offlineScan !== !!ev.offlineScan) {
    // 2.9.3 : le contrôle hors ligne est désactivé par défaut. Hors ligne, deux portiques ne se voient pas :
    // un même billet copié peut entrer deux fois. Seul l'administrateur l'autorise, événement par événement.
    // 2.10.0 : l'administrateur, ou l'organisateur / le partenaire propriétaire de l'événement (canManageEvent
    // vérifié plus haut). Un agent ne peut jamais l'activer.
    if (body.offlineScan) {
      // 2.9.5 : chaque billet passe par UN seul portique. 2.10.0 : portiques de l'événement (définis à sa
      // création) ; pour un événement plus ancien sans portiques, ils sont saisis ici.
      if (!ev.gates?.length) ev.gates = eventGatesInput({ standardGates: body.offlineGates }, ev.tiers, true);
      const gates = ev.gates.map(g => g.name);
      ev.offlineScan = { at: nowIso(), by: u.name, byId: u.id, gates };
      const counts = assignOfflineGates(db, ev);
      changes.push(`contrôle hors ligne AUTORISÉ — ${gates.length} portique(s) : ${gates.map(g => `${g} (${counts[g]} billet(s))`).join(', ')}`);
    } else {
      ev.offlineScan = undefined;
      for (const p of db.passes) if (p.eventId === ev.id && p.offlineGate) p.offlineGate = undefined;
      changes.push('contrôle hors ligne désactivé (portiques des lots retirés)');
    }
  }
  if (Object.keys(next).length) {
    Object.assign(ev, next);
    changes.push(...Object.keys(next).filter(k => k !== 'postponements').map(k => ({ title: 'titre', venue: 'lieu', city: 'ville', category: 'catégorie', eventDate: 'date de début', endsAt: 'heure de fin' })[k]));
    const copy = {};
    if (next.title) copy.eventTitle = next.title;
    if (next.venue) copy.venue = next.venue;
    if (next.eventDate) copy.eventDate = next.eventDate;
    if (Object.keys(copy).length) {
      for (const p of db.passes) if (p.eventId === ev.id) Object.assign(p, copy);
      for (const o of db.orders || []) if (o.eventId === ev.id) Object.assign(o, copy);
      if (copy.eventTitle) for (const b of db.batches) if (b.eventId === ev.id) b.eventTitle = copy.eventTitle;
    }
  }
  if (!changes.length) throw new HttpError(400, 'Aucune modification.');
  audit(db, u, 'Événement modifié', `${ev.code} : ${changes.join(', ')}`);
  return ev;
}
export const updateEventStatus = (db, u, id, status) => updateEvent(db, u, id, { status });

// ---------------------------------------------------------------------------
// Contrôle hors ligne : un portique par lot de billets (2.9.5)
// ---------------------------------------------------------------------------
/** Portiques Standard d'un événement : 1 à 20. Les portiques « VIP » et « VVIP » s'ajoutent d'office. */
export const MAX_OFFLINE_GATES = 20;
export const MAX_STANDARD_GATES = 20;
/** Catégorie de portique d'un billet : Standard, VIP ou VVIP (nom de sa catégorie de billet). */
export const gateKindOf = tierName => (tierName === 'VIP' || tierName === 'VVIP' ? tierName : 'Standard');
/**
 * Portiques d'un événement (2.10.0) : `standardGates` (noms) ou `gateCount` (nombre → « Porte 1 », « Porte 2 »…),
 * puis « VIP » et « VVIP » si l'événement a ces catégories. Un billet Standard n'entre jamais par VIP ou VVIP.
 */
export function eventGatesInput(body, tiers, required) {
  const hasStd = (tiers || []).some(t => t.name === 'Standard' && t.capacity > 0);
  let names = [];
  if (Array.isArray(body.standardGates)) {
    for (const g of body.standardGates) {
      const name = str(g, 60);
      if (name && !names.some(x => x.toLowerCase() === name.toLowerCase())) names.push(name);
    }
  } else if (body.gateCount !== undefined && body.gateCount !== '') {
    const n = Math.floor(num(body.gateCount));
    if (!(n >= 0)) throw new HttpError(400, 'Nombre de portiques invalide.');
    names = Array.from({ length: n }, (_, i) => `Porte ${i + 1}`);
  }
  if (names.some(n => /^v?vip$/i.test(n))) throw new HttpError(400, 'Les noms « VIP » et « VVIP » sont réservés aux portiques de ces catégories (créés d\'office).');
  if (names.length > MAX_STANDARD_GATES) throw new HttpError(400, `${MAX_STANDARD_GATES} portiques Standard au plus.`);
  if (required && hasStd && !names.length) throw new HttpError(400, 'Définissez d\'abord le nombre de portiques Standard prévus pour l\'événement : chaque billet est rattaché à sa catégorie de portique.');
  const gates = (hasStd ? names : []).map(name => ({ name, kind: 'Standard' }));
  for (const k of ['VIP', 'VVIP']) if ((tiers || []).some(t => t.name === k && t.capacity > 0)) gates.push({ name: k, kind: k });
  return gates;
}
/**
 * Lot de billets : une plage (billets imprimés pour un revendeur), une commande en ligne, ou une vente au guichet
 * (même référence de vente). Les billets d'un même lot passent par le même portique : une famille entre ensemble.
 */
export const lotOf = p => (p.batchId ? `plage:${p.batchId}` : p.orderId ? `cmd:${p.orderId}` : p.transactionReference ? `vente:${p.transactionReference}` : `billet:${p.id}`);
/**
 * Rattache chaque lot sans portique au portique le moins chargé (les plus gros lots d'abord). Un billet copié a le
 * même code, donc le même portique : présenté une seconde fois, il est refusé par le téléphone de ce portique,
 * même sans réseau. Renvoie le nombre de billets par portique.
 */
export function assignOfflineGates(db, ev) {
  // 2.10.0 : billets VIP → portique VIP, VVIP → portique VVIP ; Standard → répartis par lot entre les portiques
  // Standard. Événement plus ancien sans portiques par catégorie : tous les billets entre ses portiques.
  const evGates = ev.gates?.length ? ev.gates : (ev.offlineScan?.gates || []).map(name => ({ name, kind: 'Standard' }));
  const counts = Object.fromEntries(evGates.map(g => [g.name, 0]));
  if (!evGates.length) return counts;
  const byKind = k => evGates.filter(g => g.kind === k).map(g => g.name);
  const poolOf = p => { const own = byKind(gateKindOf(p.tierName)); return own.length ? own : byKind('Standard').length ? byKind('Standard') : evGates.map(g => g.name); };
  const lots = new Map();
  for (const p of db.passes) {
    if (p.eventId !== ev.id || p.status === 'cancelled') continue; // 2.10.2 : un billet annulé n'entre plus
    if (p.offlineGate && !poolOf(p).includes(p.offlineGate)) p.offlineGate = undefined;
    if (p.offlineGate) { counts[p.offlineGate]++; continue; }
    const k = `${gateKindOf(p.tierName)}|${lotOf(p)}`;
    if (!lots.has(k)) lots.set(k, []);
    lots.get(k).push(p);
  }
  // Un lot dont une partie a déjà un portique garde ce portique.
  const known = new Map();
  for (const p of db.passes) if (p.eventId === ev.id && p.status !== 'cancelled' && p.offlineGate) known.set(`${gateKindOf(p.tierName)}|${lotOf(p)}`, p.offlineGate);
  const pending = [...lots.entries()].sort((a, b) => b[1].length - a[1].length || (a[0] < b[0] ? -1 : 1));
  for (const [k, list] of pending) {
    const pool = poolOf(list[0]);
    const gate = known.get(k) || pool.reduce((best, g) => (counts[g] < counts[best] ? g : best), pool[0]);
    for (const p of list) p.offlineGate = gate;
    counts[gate] += list.length;
  }
  return counts;
}
/** Portique à indiquer à l'acheteur : celui de son lot (hors ligne), ou VIP / VVIP pour ces catégories. */
export function entryGateOf(db, p) {
  if (p.offlineGate) return p.offlineGate;
  const ev = db.events.find(e => e.id === p.eventId);
  const kind = gateKindOf(p.tierName);
  return kind !== 'Standard' && ev?.gates?.some(g => g.kind === kind) ? kind : null;
}
/** Portiques par lesquels un billet peut entrer (null : pas de contrainte, événement sans portiques). */
export function expectedGatesOf(ev, pass) {
  if (ev?.offlineScan && pass.offlineGate) return [pass.offlineGate];
  if (!ev?.gates?.length) return null;
  const own = ev.gates.filter(g => g.kind === gateKindOf(pass.tierName)).map(g => g.name);
  return own.length ? own : null;
}
/** Billets créés pour un événement en contrôle hors ligne : leur lot reçoit aussitôt un portique. */
function gateNewPasses(db, ev) { if (ev?.offlineScan?.gates?.length) assignOfflineGates(db, ev); }

/** Places réservées par des paiements en ligne en cours, par « événement|catégorie ». */
function reservedMap(db, now = Date.now()) {
  const m = new Map();
  for (const o of unwrap(db.orders || [])) {
    if (o.status === 'pending' && Date.parse(o.expiresAt) > now) {
      const k = `${o.eventId}|${o.tierName}`;
      m.set(k, (m.get(k) || 0) + o.quantity);
    }
  }
  return m;
}
function reservedSeats(db, eventId, tierName) {
  return reservedMap(db).get(`${eventId}|${tierName}`) || 0;
}
export function seatsLeft(db, ev, tier, reserved = null) {
  const r = reserved ? (reserved.get(`${ev.id}|${tier.name}`) || 0) : reservedSeats(db, ev.id, tier.name);
  return Math.max(0, tier.capacity - tier.sold - r);
}

// ---------------------------------------------------------------------------
// Billets
// ---------------------------------------------------------------------------
/** Codes générés dans l'opération en cours (pas encore dans la base) ; les autres sont vérifiés par l'index. */
function usedPassCodes() {
  return new Set();
}
function buildPass(db, ev, tierName, fields, used = usedPassCodes()) {
  const passCode = (() => {
    for (;;) {
      const c = randomPassCode(ev.code.replace(/^EVT-\d{4}-/, 'E'));
      if (!used.has(c) && !findBy(db, 'passes', 'passCode', c)) { used.add(c); return c; }
    }
  })();
  const pass = {
    id: newId('pass'),
    passCode,
    eventId: ev.id,
    eventTitle: ev.title,
    eventDate: ev.eventDate,
    venue: ev.venue,
    tierName,
    status: 'valid',
    scanAttempts: 0,
    purchasedAt: nowIso(),
    ...fields,
  };
  const sig = signPass(db.secret, pass);
  pass.qrSignature = `HMAC-SHA256:${sig}`;
  // Contenu du QR code : code + signature (vérifiée par le serveur au portique).
  pass.qrPayload = JSON.stringify({ v: 2, code: passCode, sig });
  return pass;
}

function discountFor(db, u, body) {
  const code = str(body.promoCode, 40).toUpperCase();
  if (code) {
    const promo = (db.settings.promoCodes || []).find(p => p.active && p.code.toUpperCase() === code);
    if (!promo) throw new HttpError(400, 'Code promotionnel invalide ou désactivé.');
    return { percent: promo.percent, label: `Code ${promo.code}` };
  }
  const manual = Math.max(0, num(body.discountPercent) || 0);
  const max = isAdmin(u) ? 100 : db.settings.maxDiscountPercent;
  if (manual > max) throw new HttpError(403, `Remise maximale autorisée : ${max} %.`);
  return { percent: manual, label: manual ? 'Remise manuelle' : '' };
}

/** Organisateur inscrit en ligne : billets émis (guichet, plages) sur 24 h, contrôlés avant chaque émission. */
function checkDailyIssue(db, u, qty) {
  if (!isControlledOrganizer(u)) return;
  const since = Date.now() - 86400_000;
  let n = 0;
  for (const p of unwrap(db.passes)) {
    if (p.soldById === u.id && Date.parse(p.purchasedAt) >= since) n++;
    else if (Date.parse(p.purchasedAt) < since) break; // liste du plus récent au plus ancien
  }
  if (n + qty > MAX_ISSUED_PER_DAY) throw new HttpError(429, `Au plus ${MAX_ISSUED_PER_DAY.toLocaleString('fr-FR')} billets émis (guichet et plages) par 24 h : ${Math.max(0, MAX_ISSUED_PER_DAY - n).toLocaleString('fr-FR')} encore possibles. Pour plus, contactez l'administrateur.`);
}

export function sellPasses(db, u, input) {
  requireRole(u, 'admin', 'organizer');
  const body = filterSale(input, RAILS);
  const ev = findEvent(db, body.eventId);
  notArchived(ev);
  if (!canManageEvent(u, ev)) throw new HttpError(403, 'Vous ne pouvez vendre que les billets de vos événements.');
  if (u.role === 'organizer' && isEventSealed(db, ev)) throw new HttpError(403, SEALED_MESSAGE); // 3.10.93
  if (!isEventApproved(ev)) throw new HttpError(409, 'Événement en attente de validation par l\'administrateur : vente impossible pour l\'instant.');
  if (organizerStatusOf(u) && organizerStatusOf(u) !== 'approved') throw new HttpError(403, 'Compte organisateur pas encore validé par l\'administrateur.');
  if (ev.cancelled) throw new HttpError(409, 'Événement annulé : aucun billet ne peut plus être émis.');
  if (ev.status === 'completed') throw new HttpError(400, 'Événement terminé : vente fermée.');
  if (endsAtOf(ev) < Date.now()) throw new HttpError(409, 'Heure de fin de l\'événement dépassée : vente fermée.');
  const tier = ev.tiers.find(t => t.name === body.tierName);
  if (!tier) throw new HttpError(400, 'Catégorie introuvable.');
  const qty = Math.floor(num(body.quantity) || 1);
  if (qty < 1 || qty > 50) throw new HttpError(400, 'Quantité entre 1 et 50.');
  if (qty > seatsLeft(db, ev, tier)) throw new HttpError(409, `Plus que ${seatsLeft(db, ev, tier)} place(s) en ${tier.name}.`);
  checkDailyIssue(db, u, qty);
  const holderName = str(body.holderName, 120);
  if (!holderName) throw new HttpError(400, 'Nom de l\'acheteur obligatoire.');
  const rail = RAILS.includes(body.paymentRail) ? body.paymentRail : 'Espèces';
  const discount = discountFor(db, u, body);
  const unit = round2(tier.priceUSD * (1 - discount.percent / 100));
  const fee = round2(unit * (ev.commissionRatePercent / 100));
  const txRef = str(body.paymentReference, 60) || nextReference('VTE', unwrap(db.passes).map(p => p.transactionReference), 5);
  const guests = Array.isArray(body.guestNames) ? body.guestNames : [];
  const created = [];
  const used = usedPassCodes();
  for (let i = 0; i < qty; i++) {
    created.push(buildPass(db, ev, tier.name, {
      holderName: qty === 1 ? holderName : (str(guests[i], 120) || `${holderName} (invité ${i + 1})`),
      holderPhone: str(body.holderPhone, 40),
      pricePaidUSD: unit,
      platformFeeUSD: fee,
      netOrganizerUSD: round2(unit - fee),
      paymentRail: rail,
      transactionReference: txRef,
      discountLabel: discount.label || undefined,
      soldById: u.id,
      soldByName: u.name,
      soldByAdmin: isAdmin(u), // 2.10.0 : figé à la vente (un changement de rôle ne déplace pas l'argent)
    }, used));
  }
  tier.sold += qty;
  db.passes.unshift(...created);
  gateNewPasses(db, ev);
  audit(db, u, 'Vente billets', `${qty} × ${tier.name} — ${ev.code} — ${holderName} — ${txRef}`);
  return created;
}

// ---------------------------------------------------------------------------
// Invitations (2.13.0) : billets GRATUITS et nominatifs, avec modèles pré-établis
// ---------------------------------------------------------------------------
export const MAX_INVITATIONS_PER_CALL = 100;
export const MAX_SEATS_PER_GUEST = 5;
export const DEFAULT_MAX_INVITATION_PERCENT = 10;
/** Billet qui n'apporte aucun argent (plage distribuée, invitation) : hors ventes, commissions et remboursements. */
export const isNoSale = p => !!(p.isBatchTicket || p.isInvitation);
export { INVITATION_TEMPLATES };

// ---------------------------------------------------------------------------
// 3.10.93 — Onglet « Invitations » du SITE PUBLIC (espace des hôtes) : seuls l'administrateur et le Chef d'entreprise
// peuvent l'activer ou le désactiver. L'onglet « Invitations offertes » des organisateurs n'est pas concerné.
//   - Actif par défaut. Désactivé : l'onglet disparaît du site et plus aucun nouvel hôte, événement d'hôte ou commande n'est
//     accepté (les invitations déjà envoyées gardent leur QR code et restent valables au portique).
//   - Désactivé par le CHEF D'ENTREPRISE : lui seul peut le réactiver.
//   - Désactivé par l'ADMINISTRATEUR : il peut demander la réactivation, qui ne prend effet qu'une fois VALIDÉE par le Chef
//     d'entreprise (qui peut aussi réactiver directement, ou refuser la demande).
//   Chaque décision est journalisée (qui, quand, motif) ; l'historique garde les 20 dernières.
// Body : { action: 'disable' | 'enable' | 'approve' | 'reject' | 'withdraw', reason?: texte }.
// ---------------------------------------------------------------------------
export const invitationsEnabled = db => db?.settings?.invitationsTab?.enabled !== false;
const TAB_ROLE = { admin: 'Administrateur', ceo: 'Chef d\'entreprise' };
/** Vue de l'interrupteur : tout le monde sait s'il est actif ; seules l'administration et la direction voient le détail. */
export function invitationsTabView(settings, u) {
  const t = settings?.invitationsTab || {};
  const enabled = t.enabled !== false;
  if (!u || (u.role !== 'admin' && u.role !== 'ceo')) return { enabled };
  return {
    enabled,
    offBy: enabled ? null : (t.offBy || null), offByName: enabled ? null : (t.offByName || null), offAt: enabled ? null : (t.offAt || null), offReason: enabled ? null : (t.offReason || null),
    pending: !enabled && t.pending ? { at: t.pending.at, by: t.pending.by, reason: t.pending.reason || null } : null,
    history: Array.isArray(t.history) ? t.history : [],
    canDisable: enabled,
    canEnable: !enabled && (u.role === 'ceo' || t.offBy !== 'ceo') && !(u.role === 'admin' && t.pending),
    canApprove: !enabled && u.role === 'ceo' && !!t.pending,
    canWithdraw: !enabled && u.role === 'admin' && !!t.pending,
  };
}
export function setInvitationsTab(db, u, body = {}) {
  requireRole(u, 'admin', 'ceo');
  if (u.teamPending) throw new HttpError(403, 'Compte d\'équipe à confirmer par un autre membre.');
  const action = str(body.action, 20);
  const reason = str(body.reason, 200);
  if (!db.settings.invitationsTab) db.settings.invitationsTab = { enabled: true };
  const t = db.settings.invitationsTab; // relu via la base : les modifications restent suivies (transaction)
  const on = t.enabled !== false;
  const log = (what, details) => {
    const rec = { at: nowIso(), by: u.name, byId: u.id, byRole: u.role, action: what, ...(reason ? { reason } : {}) };
    t.history = [rec, ...(Array.isArray(t.history) ? t.history : [])].slice(0, 20);
    audit(db, u, `Onglet Invitations : ${what}`, `${details}${reason ? ` — ${reason}` : ''}`);
  };
  switch (action) {
    case 'disable': {
      if (!on) throw new HttpError(409, 'L\'onglet Invitations est déjà désactivé.');
      Object.assign(t, { enabled: false, offBy: u.role, offByName: u.name, offAt: nowIso(), offReason: reason || undefined, pending: undefined });
      log('désactivé', TAB_ROLE[u.role]);
      break;
    }
    case 'enable': {
      if (on) throw new HttpError(409, 'L\'onglet Invitations est déjà actif.');
      if (u.role === 'ceo') {
        Object.assign(t, { enabled: true, pending: undefined, offBy: undefined, offByName: undefined, offAt: undefined, offReason: undefined });
        log('réactivé', 'Chef d\'entreprise');
        break;
      }
      if (t.offBy === 'ceo') throw new HttpError(403, `Désactivé par le Chef d'entreprise${t.offByName ? ` (${t.offByName})` : ''} : lui seul peut le réactiver.`);
      if (t.pending) throw new HttpError(409, 'Une demande de réactivation attend déjà la validation du Chef d\'entreprise.');
      t.pending = { at: nowIso(), by: u.name, byId: u.id, ...(reason ? { reason } : {}) };
      log('réactivation demandée', 'à valider par le Chef d\'entreprise');
      break;
    }
    case 'approve': case 'reject': {
      if (u.role !== 'ceo') throw new HttpError(403, 'Seul le Chef d\'entreprise valide ou refuse une demande de réactivation.');
      if (on || !t.pending) throw new HttpError(409, 'Aucune demande de réactivation à traiter.');
      if (action === 'approve') {
        Object.assign(t, { enabled: true, pending: undefined, offBy: undefined, offByName: undefined, offAt: undefined, offReason: undefined });
        log('réactivation validée', 'Chef d\'entreprise');
      } else { const by = t.pending.by; t.pending = undefined; log('réactivation refusée', `demande de ${by}`); }
      break;
    }
    case 'withdraw': {
      if (u.role !== 'admin') throw new HttpError(403, 'Seul l\'administrateur peut retirer sa demande.');
      if (on || !t.pending) throw new HttpError(409, 'Aucune demande de réactivation en cours.');
      t.pending = undefined;
      log('demande retirée', 'Administrateur');
      break;
    }
    default: throw new HttpError(400, 'Action inconnue : disable, enable, approve, reject ou withdraw.');
  }
  return invitationsTabView(db.settings, u);
}

/** Photo jointe à un lot d'invitations (3.10.93) : stockée une seule fois dans « media », partagée par les invitations du lot. */
export const MAX_INVITATION_PHOTO_BYTES = 400 * 1024;
export const MAX_INVITATION_PHOTOS_PER_EVENT = 30;

/**
 * Émet des invitations : un billet par personne (un QR code = une entrée), prix 0, rattaché à une catégorie de
 * l'événement dont il consomme la place. Un organisateur ne peut inviter que dans la limite de 10 % de la
 * capacité de l'événement (réglage maxInvitationPercent) ; l'administrateur n'a pas de plafond mais tout est tracé.
 */
export function createInvitations(db, u, eventId, input = {}) {
  requireRole(u, 'admin', 'organizer');
  const ev = findEvent(db, eventId);
  notArchived(ev);
  if (!canManageEvent(u, ev)) throw new HttpError(403, 'Vous ne pouvez inviter que sur vos événements.');
  if (u.role === 'organizer' && isEventSealed(db, ev)) throw new HttpError(403, SEALED_MESSAGE); // 3.10.93
  if (!isEventApproved(ev)) throw new HttpError(409, 'Événement en attente de validation par l\'administrateur : invitations impossibles pour l\'instant.');
  if (organizerStatusOf(u) && organizerStatusOf(u) !== 'approved') throw new HttpError(403, 'Compte organisateur pas encore validé par l\'administrateur.');
  if (ev.cancelled) throw new HttpError(409, 'Événement annulé : aucune invitation ne peut plus être émise.');
  if (ev.status === 'completed') throw new HttpError(400, 'Événement terminé : invitations fermées.');
  if (ev.invitationsAllowed === false) throw new HttpError(409, 'Cet événement n\'a pas droit aux invitations (réglage choisi à sa création). L\'organisateur peut l\'activer en modifiant l\'événement.');
  const tpl = templateById(str(input.template, 40));
  if (!tpl) throw new HttpError(400, 'Modèle d\'invitation inconnu.');
  const tier = (ev.tiers || []).find(t => t.name === input.tierName);
  if (!tier) throw new HttpError(400, 'Catégorie introuvable.');
  const rawGuests = Array.isArray(input.guests) ? input.guests : [];
  if (!rawGuests.length) throw new HttpError(400, 'Ajoutez au moins un invité.');
  const seen = new Set();
  const guests = rawGuests.map((g, i) => {
    const name = str(g?.name, 120);
    if (!name) throw new HttpError(400, `Invité n° ${i + 1} : nom obligatoire.`);
    const rawSeats = g?.seats;
    const seats = rawSeats === undefined || rawSeats === null || rawSeats === '' ? 1 : Math.floor(num(rawSeats));
    if (!(seats >= 1 && seats <= MAX_SEATS_PER_GUEST)) throw new HttpError(400, `${name} : entre 1 et ${MAX_SEATS_PER_GUEST} places par invité.`);
    const phone = str(g?.phone, 40);
    const key = `${name.toLowerCase()}|${phone}`;
    if (seen.has(key)) throw new HttpError(400, `Invité en double : ${name}.`);
    seen.add(key);
    return { name, phone, seats };
  });
  const total = guests.reduce((n, g) => n + g.seats, 0);
  if (total > MAX_INVITATIONS_PER_CALL) throw new HttpError(400, `Au plus ${MAX_INVITATIONS_PER_CALL} invitations (places comprises) par envoi : ${total} demandées.`);
  if (total > seatsLeft(db, ev, tier)) throw new HttpError(409, `Plus que ${seatsLeft(db, ev, tier)} place(s) en ${tier.name}.`);
  const capacity = (ev.tiers || []).reduce((n, t) => n + (t.capacity || 0), 0);
  const cfg = num(db.settings?.maxInvitationPercent);
  const pct = Math.min(100, Math.max(0, Number.isFinite(cfg) && db.settings?.maxInvitationPercent !== '' && db.settings?.maxInvitationPercent != null ? cfg : DEFAULT_MAX_INVITATION_PERCENT));
  const already = unwrap(db.passes).filter(p => p.eventId === ev.id && p.isInvitation && p.status !== 'cancelled').length;
  const cap = Math.max(1, Math.floor(capacity * pct / 100));
  if (!isAdmin(u) && already + total > cap) throw new HttpError(409, `Limite d'invitations : ${pct} % de la capacité de l'événement, soit ${cap} (déjà ${already}). Pour plus, contactez l'administrateur.`);
  checkDailyIssue(db, u, total);
  const message = str(input.message, 600) || tpl.message;
  const note = str(input.note, 300) || undefined;
  const hostName = str(input.hostName, 120) || ev.organizerName || u.name;
  // Photo facultative (3.10.93) : mêmes contrôles que la photo d'un événement (type, signature, métadonnées retirées), 400 Ko au plus.
  let photoId;
  if (input.photo !== undefined && input.photo !== null && input.photo !== '') {
    const img = parseEventImage(input.photo);
    if (img.clean.length > MAX_INVITATION_PHOTO_BYTES) throw new HttpError(413, `Photo trop lourde pour une invitation (${Math.round(MAX_INVITATION_PHOTO_BYTES / 1024)} Ko au maximum).`);
    db.media ||= [];
    if (db.media.filter(m => m.eventId === ev.id && m.invitationPhoto).length >= MAX_INVITATION_PHOTOS_PER_EVENT) throw new HttpError(409, `Au plus ${MAX_INVITATION_PHOTOS_PER_EVENT} photos d'invitation par événement : annulez d'anciennes invitations ou réutilisez une photo déjà envoyée.`);
    const media = { id: `img-${crypto.randomBytes(12).toString('hex')}`, mime: img.mime, data: img.clean.toString('base64'), size: img.clean.length, eventId: ev.id, invitationPhoto: true, createdAt: nowIso() };
    db.media.unshift(media);
    photoId = media.id;
  } else if (typeof input.photoId === 'string' && input.photoId) {
    // Réutilise la photo d'un lot précédent du même événement (pas de nouvel envoi).
    const m = (db.media || []).find(x => x.id === input.photoId && x.invitationPhoto && x.eventId === ev.id);
    if (!m) throw new HttpError(400, 'Photo d\'invitation introuvable pour cet événement.');
    photoId = m.id;
  }
  const ref = nextReference('INV', unwrap(db.passes).map(p => p.transactionReference), 5);
  const created = [];
  const used = usedPassCodes();
  for (const g of guests) {
    for (let k = 1; k <= g.seats; k++) {
      created.push(buildPass(db, ev, tier.name, {
        holderName: g.seats > 1 ? `${g.name} (place ${k}/${g.seats})` : g.name,
        holderPhone: g.phone,
        pricePaidUSD: 0, platformFeeUSD: 0, netOrganizerUSD: 0,
        paymentRail: 'Invitation',
        transactionReference: ref,
        isInvitation: true,
        invitation: { template: tpl.id, templateVersion: 1, guestName: g.name, seat: k, seats: g.seats, message, note, hostName, photoId },
        soldById: u.id, soldByName: u.name, soldByAdmin: isAdmin(u),
      }, used));
    }
  }
  tier.sold += total;
  db.passes.unshift(...created);
  gateNewPasses(db, ev);
  // Les noms des invités ne sont pas recopiés dans le journal (données personnelles) : seulement le nombre.
  audit(db, u, 'Invitations émises', `${total} × ${tier.name} (${guests.length} invité(s)) — ${ev.code} — modèle ${tpl.id}${photoId ? ' — avec photo' : ''} — ${ref}`);
  return created;
}

/** Carte d'invitation montrée à l'invité (page publique du billet) : habillage du modèle, mot de l'organisateur. Jamais de prix. */
export function invitationCardOf(pass) {
  const i = pass.invitation || {};
  const t = templateById(i.template) || INVITATION_TEMPLATES[0];
  return { template: { id: t.id, name: t.name, icon: t.icon, title: t.title, colors: t.colors, pattern: t.pattern || 'plain', font: t.font || 'sans' }, guestName: i.guestName || pass.holderName, seat: i.seat || 1, seats: i.seats || 1, note: i.note, hostName: i.hostName, photoId: i.photoId || null };
}

/** Annule une invitation non utilisée : la place est rendue à la catégorie. */
export function cancelInvitation(db, u, passId, body = {}) {
  requireRole(u, 'admin', 'organizer');
  const p = db.passes.find(x => x.id === passId);
  if (!p || !p.isInvitation) throw new HttpError(404, 'Invitation introuvable.');
  const ev = findEvent(db, p.eventId);
  notArchived(ev);
  if (!canManageEvent(u, ev)) throw new HttpError(403, 'Vous ne pouvez annuler que les invitations de vos événements.');
  if (u.role === 'organizer' && isEventSealed(db, ev)) throw new HttpError(403, SEALED_MESSAGE); // 3.10.93
  if (p.status === 'cancelled') throw new HttpError(409, 'Invitation déjà annulée.');
  if (p.status === 'used') throw new HttpError(409, 'Invitation déjà utilisée à l\'entrée : elle ne peut plus être annulée.');
  p.statusBeforeCancel = p.status;
  p.status = 'cancelled';
  p.cancelReason = str(body?.reason, 200) || 'Invitation annulée';
  const tier = (ev.tiers || []).find(t => t.name === p.tierName);
  if (tier) tier.sold = Math.max(0, tier.sold - 1);
  audit(db, u, 'Invitation annulée', `${p.passCode} — ${ev.code} — ${p.cancelReason}`);
  // Photo du lot : retirée de la base quand plus aucune invitation active ne l'utilise.
  const ph = p.invitation?.photoId;
  if (ph && !unwrap(db.passes).some(x => x.isInvitation && x.status !== 'cancelled' && x.invitation?.photoId === ph)) db.media = (db.media || []).filter(m => m.id !== ph);
  return p;
}

export function generateBatch(db, u, body) {
  requireRole(u, 'admin', 'organizer');
  const ev = findEvent(db, body.eventId);
  notArchived(ev);
  if (!canManageEvent(u, ev)) throw new HttpError(403, 'Vous ne pouvez générer des billets que pour vos événements.');
  if (u.role === 'organizer' && isEventSealed(db, ev)) throw new HttpError(403, SEALED_MESSAGE); // 3.10.93
  if (ev.cancelled) throw new HttpError(409, 'Événement annulé : aucun billet ne peut plus être émis.');
  if (ev.status === 'completed') throw new HttpError(400, 'Événement terminé : vente fermée.');
  if (endsAtOf(ev) < Date.now()) throw new HttpError(409, 'Heure de fin de l\'événement dépassée : vente fermée.');
  if (salesCutoffOf(db, ev) < Date.now()) throw new HttpError(409, `Génération de plages fermée : plus de ${cutoffLabel(db)} après l'heure de début de l'événement.`);
  if (!isEventApproved(ev)) throw new HttpError(409, 'Événement en attente de validation par l\'administrateur : vente impossible pour l\'instant.');
  if (organizerStatusOf(u) && organizerStatusOf(u) !== 'approved') throw new HttpError(403, 'Compte organisateur pas encore validé par l\'administrateur.');
  const tier = ev.tiers.find(t => t.name === body.tierName);
  if (!tier) throw new HttpError(400, `Catégorie ${body.tierName} introuvable.`);
  const start = Math.floor(num(body.startNumber));
  const end = Math.floor(num(body.endNumber));
  const quantity = end - start + 1;
  if (!(start >= 1) || !(quantity >= 1)) throw new HttpError(400, 'La plage de numéros est invalide.');
  if (quantity > 5000) throw new HttpError(400, '5 000 billets maximum par plage.');
  checkDailyIssue(db, u, quantity);
  if (quantity > seatsLeft(db, ev, tier)) throw new HttpError(409, `Capacité insuffisante : seulement ${seatsLeft(db, ev, tier)} places disponibles.`);
  const unit = num(body.unitPriceUSD) > 0 ? round2(num(body.unitPriceUSD)) : tier.priceUSD;
  const fee = round2(unit * (ev.commissionRatePercent / 100));
  const batchId = newId('batch');
  const batchNumber = nextReference('PLG', db.batches.map(b => b.batchNumber));
  const label = str(body.distributorName, 120) || 'Porteur';
  const passes = [];
  const used = usedPassCodes();
  for (let n = start; n <= end; n++) {
    passes.push(buildPass(db, ev, tier.name, {
      // Le numéro imprimé (N°) sert au rangement ; le code d'entrée reste aléatoire et imprévisible.
      holderName: `${label} (N° ${n})`,
      holderPhone: str(body.distributorPhone, 40),
      pricePaidUSD: unit,
      platformFeeUSD: fee,
      netOrganizerUSD: round2(unit - fee),
      paymentRail: 'Espèces',
      transactionReference: `${batchNumber}-N${n}`,
      batchId, batchNumber, batchName: str(body.name, 120), rangeIndex: n, rangeTotal: quantity,
      isBatchTicket: true, distributorName: str(body.distributorName, 120) || undefined,
      soldById: u.id, soldByName: u.name, soldByAdmin: isAdmin(u),
    }, used));
  }
  const batch = {
    id: batchId, batchNumber, name: str(body.name, 120) || batchNumber,
    eventId: ev.id, eventTitle: ev.title, tierName: tier.name, unitPriceUSD: unit,
    startNumber: start, endNumber: end, quantity, prefix: passes[0].passCode.split('-')[0],
    generatedBy: u.name, distributorName: str(body.distributorName, 120) || undefined,
    distributorPhone: str(body.distributorPhone, 40) || undefined,
    totalValueUSD: round2(unit * quantity), status: 'active', notes: str(body.notes, 500) || undefined,
    generatedAt: nowIso(), passIds: passes.map(p => p.id), scannedCount: 0,
  };
  tier.sold += quantity;
  db.passes.unshift(...passes);
  db.batches.unshift(batch);
  gateNewPasses(db, ev);
  audit(db, u, 'Génération plage', `${batchNumber} — ${quantity} × ${tier.name} — ${ev.code}`);
  return { batch, passes };
}

export function setPassBlacklist(db, u, id, blacklisted, reason) {
  const pass = db.passes.find(p => p.id === id);
  if (!pass) throw new HttpError(404, 'Billet introuvable.');
  const ev = db.events.find(e => e.id === pass.eventId);
  if (!canManageEvent(u, ev)) throw new HttpError(403, 'Action réservée à l\'organisateur de l\'événement ou à l\'administrateur.');
  // 2.10.2 : un billet annulé (événement annulé) ne se bloque ni ne se réactive : il resterait « valide » et son
  // argent serait compté deux fois (encaissé et à rembourser).
  if (ev?.cancelled || pass.status === 'cancelled' || pass.statusBeforeBlacklist === 'cancelled') throw new HttpError(409, 'Billet annulé (événement annulé) : il ne peut être ni bloqué ni réactivé.');
  if (blacklisted) {
    const why = str(reason, 200);
    if (!why) throw new HttpError(400, 'Motif obligatoire.');
    Object.assign(pass, { status: 'blacklisted', blacklistReason: why, blacklistedAt: nowIso(), statusBeforeBlacklist: pass.status });
    audit(db, u, 'Billet bloqué', `${pass.passCode} — ${why}`);
  } else {
    if (pass.status !== 'blacklisted') return pass;
    // Un billet déjà utilisé redevient « utilisé », jamais « valide » (pas de seconde entrée).
    Object.assign(pass, { status: pass.checkedInAt ? 'used' : 'valid', blacklistReason: undefined, blacklistedAt: undefined, statusBeforeBlacklist: undefined });
    audit(db, u, 'Billet réactivé', pass.passCode);
  }
  return pass;
}

// ---------------------------------------------------------------------------
// Contrôle d'accès (scan)
// ---------------------------------------------------------------------------
/** Lit ce que le portique a scanné : contenu JSON du QR, code seul, ou code#suffixe. */
export function parseScanned(raw) {
  const s = String(raw ?? '').trim();
  if (s.startsWith('{')) {
    try {
      const o = JSON.parse(s);
      if (o && typeof o.code === 'string') return { code: o.code.trim().toUpperCase(), sig: typeof o.sig === 'string' ? o.sig : null };
    } catch { /* texte libre */ }
  }
  return { code: s.split('#')[0].trim().toUpperCase(), sig: null };
}

export function scan(db, u, body, opts = {}) {
  requireRole(u, 'admin', 'organizer', 'agent');
  const { code, sig } = parseScanned(body.code);
  if (!code) throw new HttpError(400, 'Code vide.');
  const gate = str(body.gate, 60) || 'Portique';
  const at = opts.timestamp || nowIso();
  const restrictEvent = str(body.eventId, 80);
  // Sans signature : code tapé à la main (QR abîmé, billet imprimé illisible). Accepté, mais tracé, et
  // limité pour les agents (qui n'ont plus les codes : un agent ne peut taper que ce qu'il voit sur un billet).
  const manual = sig === null;
  if (manual && u.role === 'agent') {
    // Compté à l'heure d'ENREGISTREMENT (un scan hors ligne antidaté n'échappe pas à la limite).
    const since = Date.now() - 3600_000;
    let n = 0;
    for (let i = 0; i < db.logs.length && i < 20000; i++) {
      const l = db.logs[i];
      if (l.manual && l.scannedById === u.id && Date.parse(l.recordedAt || l.timestamp) >= since) n++;
    }
    if (n >= MAX_MANUAL_SCANS_PER_HOUR) {
      throw new HttpError(429, `Limite de ${MAX_MANUAL_SCANS_PER_HOUR} saisies manuelles par heure atteinte : scannez le QR code, ou faites contrôler ce billet par un responsable.`);
    }
  }
  const pass = findBy(db, 'passes', 'passCode', code); // index : instantané quelle que soit la taille de la base
  let log = (result, notes, p) => {
    const entry = {
      id: newId('log'), timestamp: at, passId: p?.id, passCode: p?.passCode || code,
      holderName: p?.holderName || 'Inconnu', eventId: p?.eventId || '', eventTitle: p?.eventTitle || 'Non identifié',
      tierName: p?.tierName || '—', gate, scannedBy: u.name, scannedById: u.id, result,
      notes: manual ? `Saisie manuelle — ${notes}` : notes,
      manual: manual || undefined,
      recordedAt: manual ? nowIso() : undefined,
      offlineSynced: (opts.offline && !opts.confirmed) || undefined, // 3.10.93 : « confirmé » = scan accepté en ligne à l'instant, confirmé après coup
    };
    db.logs.unshift(entry);
    if (db.logs.length > 100000) db.logs.length = 100000;
    return entry;
  };

  if (!pass) {
    log('invalid_unknown', 'Code inconnu : billet inexistant ou contrefait');
    return { outcome: 'not_found' };
  }
  if (u.role === 'organizer' && !canManageEvent(u, db.events.find(e => e.id === pass.eventId))) {
    throw new HttpError(403, 'Ce billet appartient à un autre organisateur.');
  }
  if (u.role === 'organizer' && isEventSealed(db, db.events.find(e => e.id === pass.eventId))) throw new HttpError(403, SEALED_MESSAGE);
  if (sig !== null && !verifyPassSignature(db.secret, pass, sig)) {
    log('invalid_unknown', 'Signature du QR invalide : billet falsifié', pass);
    return { outcome: 'not_found' };
  }
  if (opts.rejectTestPasses && pass.testPayment) {
    log('invalid_unknown', 'Billet de test (paiement simulé) : non valable en exploitation', pass);
    return { outcome: 'not_found', pass, testPass: true };
  }
  const passEvent = db.events.find(e => e.id === pass.eventId);
  if (passEvent?.cancelled) {
    log('invalid_unknown', `Événement ANNULÉ (${pass.eventTitle}) : billet remboursable, entrée refusée`, pass);
    return { outcome: 'not_found', pass, eventClosed: true, eventCancelled: true };
  }
  // 3.10.92 : un scan fait hors ligne AVANT la clôture (automatique ou non) reste valable à la synchronisation.
  const offlineBeforeClose = opts.offline && passEvent?.closed && Date.parse(at) <= Date.parse(passEvent.closed.at);
  if (passEvent && passEvent.status === 'completed' && !offlineBeforeClose) {
    log('invalid_unknown', `Événement clôturé (${pass.eventTitle})`, pass);
    return { outcome: 'not_found', pass, eventClosed: true };
  }
  if (restrictEvent && pass.eventId !== restrictEvent) {
    log('invalid_unknown', `Billet d'un autre événement (${pass.eventTitle})`, pass);
    return { outcome: 'not_found', pass, wrongEvent: true };
  }
  // Scan fait hors ligne alors que l'administrateur ne l'avait pas autorisé (ancienne application, téléphone
  // modifié) : le billet est quand même marqué utilisé (pas de seconde entrée), mais l'anomalie est tracée.
  // Autorisation 2.9.3 sans portiques définis (avant la 2.9.5) : ne vaut plus autorisation.
  const offlineUnauthorized = !!opts.offline && !opts.confirmed && !passEvent?.offlineScan?.gates?.length;
  if (offlineUnauthorized) {
    const g = log;
    log = (result, notes, p) => { const e = g(result, `${notes} — SCAN HORS LIGNE NON AUTORISÉ`, p); e.offlineUnauthorized = true; return e; };
  }
  // 2.10.0 : portiques par catégorie (en ligne : un Standard passe par n'importe quel portique Standard, jamais
  // par VIP ou VVIP) ; contrôle hors ligne autorisé : chaque billet par SON portique. L'administrateur, au bureau,
  // n'est pas limité.
  const expected = !isAdmin(u) && pass.status === 'valid' ? expectedGatesOf(passEvent, pass) : null;
  if (expected && !expected.some(g => g.toLowerCase() === gate.toLowerCase())) {
    const where = expected.length === 1 ? expected[0] : `${expected.slice(0, -1).join(', ')} ou ${expected[expected.length - 1]}`;
    log('invalid_unknown', `Mauvais portique : ce billet passe par « ${where} »`, pass);
    return { outcome: 'not_found', pass, wrongGate: true, expectedGate: where, gateMessage: `Veuillez vous présenter au portique : ${where} pour un scan sécurisé.`, offlineUnauthorized: offlineUnauthorized || undefined };
  }
  // 2.13.0 : un QR d'invitation n'ouvre qu'une fenêtre autour de l'événement (12 h avant, 48 h après).
  if (pass.hostInvitation && pass.status === 'valid' && passEvent?.eventDate) {
    const t = Date.parse(passEvent.eventDate), now = Date.parse(at);
    if (now < t - 12 * 3600_000) { log('invalid_unknown', `Invitation présentée trop tôt (entrée ouverte 12 h avant ${new Date(t).toLocaleString('fr-FR', { timeZone: 'Africa/Kinshasa' })})`, pass); return { outcome: 'not_found', pass, tooEarly: true, entryOpensAt: new Date(t - 12 * 3600_000).toISOString() }; }
    if (now > t + 48 * 3600_000) { log('invalid_unknown', 'Invitation présentée trop tard (événement terminé depuis plus de 48 h)', pass); return { outcome: 'not_found', pass, tooLate: true }; }
  }
  pass.scanAttempts = (pass.scanAttempts || 0) + 1;
  if (pass.status === 'blacklisted' || pass.status === 'cancelled') {
    log('blacklisted_denied', `Billet bloqué : ${pass.blacklistReason || pass.status}`, pass);
    return { outcome: 'blacklisted', pass, offlineUnauthorized: offlineUnauthorized || undefined };
  }
  if (pass.status === 'used' && opts.offline && pass.checkedInAt === at && pass.checkedInBy === u.name && (pass.checkedInGate || '').toLowerCase() === gate.toLowerCase()) {
    // 2.10.0 : même scan renvoyé (synchronisation répétée après une coupure) : ce n'est pas une fraude.
    return { outcome: 'already_synced', pass };
  }
  if (pass.status === 'used') {
    log('duplicate_denied', `Déjà entré le ${new Date(pass.checkedInAt).toLocaleString('fr-FR', { timeZone: 'Africa/Kinshasa' })} (${pass.checkedInGate || ''}, ${pass.checkedInBy || ''})`, pass);
    return { outcome: 'fraud_duplicate', pass, previousCheckIn: pass.checkedInAt, offlineUnauthorized: offlineUnauthorized || undefined };
  }
  Object.assign(pass, { status: 'used', checkedInAt: at, checkedInGate: gate, checkedInBy: u.name });
  opts.onGranted?.(pass, gate, at, u.name); // 3.10.93 : diffusion immédiate aux autres portiques (flux temps réel)
  if (pass.batchId) {
    const b = db.batches.find(x => x.id === pass.batchId);
    if (b) b.scannedCount = (b.scannedCount || 0) + 1;
  }
  log('granted', `Entrée autorisée — ${pass.tierName}${pass.rangeIndex ? ` (N° ${pass.rangeIndex})` : ''}${pass.hostInvitation && pass.rsvp?.status === 'declined' ? ' — avait DÉCLINÉ sa présence' : ''}`, pass);
  return { outcome: 'valid_entry', pass, invitation: pass.hostInvitation || undefined, declined: (pass.hostInvitation && pass.rsvp?.status === 'declined') || undefined, offlineUnauthorized: offlineUnauthorized || undefined };
}

/** Pourquoi le serveur refuse un scan (réponse à la synchronisation) : nom, motif, première entrée. */
export function refusalDetail(r) {
  const p = r.pass;
  const reason = r.outcome === 'fraud_duplicate' ? 'duplicate'
    : r.outcome === 'blacklisted' ? 'blocked'
    : r.eventCancelled ? 'cancelled' : r.eventClosed ? 'closed' : r.wrongGate ? 'wrong_gate' : r.wrongEvent ? 'wrong_event'
    : r.testPass ? 'test' : r.tooEarly ? 'too_early' : r.tooLate ? 'too_late' : 'unknown';
  return {
    reason, holderName: p?.holderName || '', tierName: p?.tierName || '',
    previousCheckIn: r.previousCheckIn || undefined, previousGate: r.outcome === 'fraud_duplicate' ? p?.checkedInGate || '' : undefined,
    previousBy: r.outcome === 'fraud_duplicate' ? p?.checkedInBy || '' : undefined,
    expectedGate: r.expectedGate || undefined,
  };
}

/** Scans faits hors connexion, rejoués dans l'ordre chronologique. */
export function syncOfflineScans(db, u, scans, opts = {}) {
  requireRole(u, 'admin', 'organizer', 'agent');
  if (!Array.isArray(scans)) throw new HttpError(400, 'Liste de scans attendue.');
  const now = Date.now();
  // « qr » : contenu complet du QR lu hors ligne (signature vérifiée ici) ; « passCode » seul : saisie manuelle
  // (ou ancienne version de l'application), comptée dans la limite des saisies manuelles.
  const ordered = scans
    .slice(0, 5000)
    .map(s => ({ raw: String(s?.qr || s?.passCode || s?.code || ''), gate: s?.gate, t: Date.parse(s?.timestamp), confirm: s?.confirm === true }))
    .map(s => ({ ...s, t: Number.isFinite(s.t) && s.t <= now && s.t > now - 7 * 86400000 ? s.t : now }))
    .sort((a, b) => a.t - b.t);
  return ordered.map(s => {
    const code = parseScanned(s.raw).code;
    try {
      const r = scan(db, u, { code: s.raw, gate: s.gate }, { ...opts, timestamp: new Date(s.t).toISOString(), offline: true, confirmed: s.confirm });
      const out = { code, outcome: r.outcome, offlineUnauthorized: r.offlineUnauthorized };
      // 3.10.93 : le téléphone qui a laissé entrer sur sa liste locale apprend pourquoi le serveur refuse (alerte immédiate).
      if (r.outcome !== 'valid_entry' && r.outcome !== 'already_synced') Object.assign(out, refusalDetail(r));
      return out;
    } catch (e) {
      if (e instanceof HttpError && e.status !== 500) return { code, outcome: 'refused', error: e.message };
      throw e;
    }
  });
}

// ---------------------------------------------------------------------------
// Vente en ligne (clients)
// ---------------------------------------------------------------------------
const SIX_HOURS = 6 * 3600_000;
// 3.10.92 : un événement a une heure de début (eventDate) ET une heure de fin (endsAt) ; il se clôture seul après la fin.
export const EVENT_MAX_DURATION_MS = 14 * 86400_000;
export const DEFAULT_AUTO_CLOSE_GRACE_HOURS = 6;
/** Fin de l'événement (ms). Événements créés avant 3.10.92 sans heure de fin : début + 6 h (règle d'avant). */
export function endsAtOf(ev) {
  const t = Date.parse(ev?.endsAt);
  return Number.isFinite(t) ? t : Date.parse(ev.eventDate) + SIX_HOURS;
}
export const DEFAULT_SALES_CUTOFF_MINUTES = 150;
/** Heure limite (ms) de la vente en ligne et de la génération de plages : début + 2 h 30 (réglable), sans jamais dépasser la fin. */
export function salesCutoffOf(db, ev) {
  const m = db?.settings?.salesCutoffMinutes;
  const min = Number.isFinite(m) && m >= 0 ? m : DEFAULT_SALES_CUTOFF_MINUTES;
  return Math.min(endsAtOf(ev), Date.parse(ev.eventDate) + min * 60_000);
}
const cutoffLabel = db => { const m = db?.settings?.salesCutoffMinutes; const v = Number.isFinite(m) && m >= 0 ? m : DEFAULT_SALES_CUTOFF_MINUTES; return `${Math.floor(v / 60)} h ${String(v % 60).padStart(2, '0')}`; };
/** Délai entre la fin de l'événement et sa clôture automatique (réglage de l'administrateur, 6 h par défaut). */
export function autoCloseGraceMs(db) {
  const h = db?.settings?.autoCloseGraceHours;
  return (Number.isFinite(h) && h >= 0 ? h : DEFAULT_AUTO_CLOSE_GRACE_HOURS) * 3600_000;
}
/** Moment où le système clôture l'événement (ms), ou null s'il est déjà clos, annulé, archivé ou suspendu. */
export function autoCloseAtOf(db, ev) {
  if (ev.closed || ev.cancelled || ev.archived || ev.autoCloseOff) return null;
  return endsAtOf(ev) + autoCloseGraceMs(db);
}
// 3.10.93 : trois rubriques d'événements — « en cours » (en direct, ou dans 14 jours au plus), « à venir » (dans plus de
// 14 jours), « passés » (heure de fin dépassée, ou événement clos). Même règle que l'interface (src/utils/eventPhase.ts).
export const UPCOMING_FAR_DAYS = 14;
export function eventPhaseOf(ev, now = Date.now()) {
  if (ev.closed || ev.status === 'completed' || endsAtOf(ev) < now) return 'past';
  return Date.parse(ev.eventDate) - now > UPCOMING_FAR_DAYS * 86400_000 ? 'upcoming' : 'ongoing';
}
/**
 * 3.10.93 : un événement passé reste dans l'historique mais n'est plus accessible qu'à l'équipe de validation
 * (administrateur, Chef d'entreprise, Responsable commercial, Admin financier). Il est « scellé » pour les
 * organisateurs et les agents dès qu'il est clos, ou une fois écoulé le délai de clôture automatique après sa fin
 * (6 h par défaut) : ce délai laisse à l'organisateur le temps de signaler la fin et de relever ses chiffres.
 * Exception : fin non encore signalée sur un événement dont la clôture automatique est suspendue — l'organisateur
 * doit pouvoir la signaler (sinon aucun reversement).
 */
export function isEventSealed(db, ev, now = Date.now()) {
  if (!ev) return false;
  if (ev.closed) return true;
  if (ev.autoCloseOff && !ev.endSignaled) return false;
  return endsAtOf(ev) + autoCloseGraceMs(db) < now;
}
/** Qui peut lire le détail d'un événement (billets, scans, commandes, rapports) : l'équipe toujours ; organisateur et agent tant qu'il n'est pas scellé. */
export function canViewEventDetails(db, u, ev, now = Date.now()) {
  if (!u || !ev) return false;
  if (isAdmin(u) || isTeam(u)) return true;
  if (u.role === 'organizer' && ev.ownerId !== u.id) return false;
  return !isEventSealed(db, ev, now);
}
export const SEALED_MESSAGE = 'Événement passé : son historique est réservé à l\'équipe de validation (administrateur, Chef d\'entreprise, Responsable commercial, Admin financier).';
/** Fiche réduite d'un événement scellé (organisateur) : de quoi l'identifier dans ses reversements, rien d'autre. */
const sealedStub = e => ({
  id: e.id, code: e.code, title: e.title, eventDate: e.eventDate, endsAt: new Date(endsAtOf(e)).toISOString(), venue: e.venue, city: e.city, category: e.category,
  organizerName: e.organizerName, ownerId: e.ownerId, status: e.status, approval: e.approval, plan: e.plan, commissionRatePercent: e.commissionRatePercent,
  closed: e.closed, endSignaled: e.endSignaled, cancelled: e.cancelled, onlineSale: false, tiers: [], gates: [], sealed: true,
});
/** Valide l'heure de fin par rapport au début : après le début, 14 jours au plus. */
export function parseEndsAt(value, startMs) {
  const d = new Date(value);
  if (value === undefined || value === null || value === '' || Number.isNaN(d.getTime())) throw new HttpError(400, 'Heure de fin de l\'événement obligatoire (date et heure).');
  if (d.getTime() <= startMs) throw new HttpError(400, 'L\'heure de fin doit être après l\'heure de début.');
  if (d.getTime() - startMs > EVENT_MAX_DURATION_MS) throw new HttpError(400, 'Un événement dure 14 jours au plus : vérifiez la date de fin.');
  return d;
}

/** Événement visible du public : validé par l'administrateur, organisateur ni suspendu ni désactivé. */
function publiclyListed(db, e) {
  if (!isEventApproved(e)) return false;
  const owner = db.users.find(x => x.id === e.ownerId);
  return !owner || (owner.active !== false && (organizerStatusOf(owner) || 'approved') === 'approved');
}

/** Catalogue public : événements ouverts à la vente en ligne, places restantes par catégorie. */
export function publicCatalog(db, now = Date.now()) {
  const reserved = reservedMap(db, now);
  return db.events
    .filter(e => e.status !== 'completed' && e.onlineSale !== false && salesCutoffOf(db, e) > now && publiclyListed(db, e))
    .sort((a, b) => Date.parse(a.eventDate) - Date.parse(b.eventDate))
    .map(e => ({
      id: e.id, code: e.code, title: e.title, category: e.category, description: e.description || '',
      venue: e.venue, city: e.city, eventDate: e.eventDate, endsAt: new Date(endsAtOf(e)).toISOString(), salesClosesAt: new Date(salesCutoffOf(db, e)).toISOString(), organizerName: e.organizerName,
      imageUrl: e.imageId ? `/api/public/media/${e.imageId}` : null,
      tiers: e.tiers.filter(t => t.capacity > 0).map(t => ({ name: t.name, priceUSD: t.priceUSD, available: seatsLeft(db, e, t, reserved) })),
    }))
    .filter(e => e.tiers.length);
}

/** Opérateur probable d'après le préfixe du numéro (affichage seulement). */
function railForPhone(phone) {
  const p = String(phone || '').slice(3, 5);
  if (['81', '82', '83'].includes(p)) return 'M-Pesa';
  if (['84', '85', '89', '80'].includes(p)) return 'Orange Money';
  if (['97', '98', '99'].includes(p)) return 'Airtel Money';
  return 'Mobile Money';
}

/** Totaux des ventes en ligne (sur toutes les commandes, pas seulement celles affichées). */
export function orderStats(orders) {
  const st = { paid: 0, tickets: 0, totalUSD: 0, pending: 0, failed: 0, refund: 0 };
  for (const o of orders) {
    if (o.status === 'paid') { st.paid++; st.tickets += o.quantity; if (!o.testMode) st.totalUSD += o.totalUSD; }
    else if (o.status === 'pending') st.pending++;
    else if (o.status === 'refund_required') st.refund++;
    else st.failed++;
  }
  st.totalUSD = round2(st.totalUSD);
  return st;
}

/** Commandes en attente dont le délai de paiement est dépassé → « expirée » (places libérées). */
export function expireOrders(db, now = Date.now()) {
  let n = 0;
  for (const o of db.orders || []) {
    if (o.status === 'pending' && Date.parse(o.expiresAt) <= now) { o.status = 'expired'; n++; }
  }
  return n;
}

export function createOrder(db, u, input, { provider }) {
  requireRole(u, CLIENT);
  const body = filterOrder(input);
  db.orders ||= [];
  expireOrders(db);
  const ev = findEvent(db, str(body.eventId, 80));
  if (ev.status === 'completed' || ev.onlineSale === false || !publiclyListed(db, ev)) throw new HttpError(409, 'La vente en ligne est fermée pour cet événement.');
  if (endsAtOf(ev) < Date.now()) throw new HttpError(409, 'Cet événement est terminé : la vente est fermée.');
  if (salesCutoffOf(db, ev) < Date.now()) throw new HttpError(409, `La vente en ligne est fermée : l'événement a commencé il y a plus de ${cutoffLabel(db)}. Les billets restent vendus au guichet jusqu'à la fin.`);
  const tier = ev.tiers.find(t => t.name === body.tierName && t.capacity > 0);
  if (!tier) throw new HttpError(400, 'Catégorie introuvable.');
  const qty = Math.floor(num(body.quantity) || 1);
  if (!(qty >= 1 && qty <= 10)) throw new HttpError(400, 'Entre 1 et 10 billets par commande.');
  const mine = db.orders.filter(o => o.userId === u.id && o.status === 'pending');
  if (mine.length >= 3) throw new HttpError(429, 'Vous avez déjà 3 paiements en cours : terminez-les ou attendez leur expiration.');
  if (mine.reduce((n, o) => n + o.quantity, 0) + qty > MAX_PENDING_SEATS) throw new HttpError(429, `Au plus ${MAX_PENDING_SEATS} billets en attente de paiement à la fois.`);
  const recent = db.orders.filter(o => o.userId === u.id && Date.now() - Date.parse(o.createdAt) < 3600_000).length;
  if (recent >= 10) throw new HttpError(429, 'Trop de commandes en une heure : réessayez plus tard.');
  const heldForEvent = db.orders
    .filter(o => o.userId === u.id && o.eventId === ev.id && (o.status === 'paid' || o.status === 'pending'))
    .reduce((n, o) => n + o.quantity, 0);
  if (heldForEvent + qty > MAX_TICKETS_PER_EVENT) throw new HttpError(409, `Au plus ${MAX_TICKETS_PER_EVENT} billets par client pour un même événement en ligne. Pour un groupe, adressez-vous au guichet.`);
  const left = seatsLeft(db, ev, tier);
  if (qty > left) throw new HttpError(409, left ? `Plus que ${left} place(s) en ${tier.name}.` : `${tier.name} : complet.`);

  if (body.method === 'card') throw new HttpError(400, 'Seul le paiement par Mobile Money est accepté.');
  const method = 'mobile';
  if (!provider.methods.includes(method)) throw new HttpError(400, 'Moyen de paiement indisponible.');
  const currency = body.currency === 'CDF' ? 'CDF' : 'USD';
  let payPhone = null;
  if (method === 'mobile') {
    payPhone = normalizePhone(body.payPhone || u.phone);
    if (!payPhone) throw new HttpError(400, 'Numéro Mobile Money invalide (ex. 0812345678).');
  }

  let discount = { percent: 0, label: '' };
  const code = str(body.promoCode, 40).toUpperCase();
  if (code) {
    const promo = (db.settings.promoCodes || []).find(p => p.active && p.online === true && p.code.toUpperCase() === code);
    if (!promo) throw new HttpError(400, 'Code promotionnel invalide ou expiré.');
    discount = { percent: promo.percent, label: `Code ${promo.code}` };
  }
  const unit = round2(tier.priceUSD * (1 - discount.percent / 100));
  const totalUSD = round2(unit * qty);
  if (currency === 'CDF' && !(db.settings.rates?.CDF > 0)) throw new HttpError(400, 'Paiement en francs congolais indisponible (taux non défini).');
  if (!Number.isFinite(amountIn(currency, totalUSD, db.settings.rates))) throw new HttpError(400, 'Montant invalide : vérifiez le taux de change.');
  const names = Array.isArray(body.holderNames) ? body.holderNames : [];
  const holderNames = Array.from({ length: qty }, (_, i) => str(names[i], 120) || (i === 0 ? u.name : `${u.name} (invité ${i})`));

  const now = Date.now();
  const order = {
    id: newId('ord'),
    reference: nextReference('CMD', db.orders.map(o => o.reference), 5),
    userId: u.id, userName: u.name, userPhone: u.phone || '',
    eventId: ev.id, eventCode: ev.code, eventTitle: ev.title, eventDate: ev.eventDate, venue: ev.venue,
    tierName: tier.name, quantity: qty, holderNames,
    unitPriceUSD: unit, totalUSD, discountLabel: discount.label || undefined,
    currency, amount: amountIn(currency, totalUSD, db.settings.rates), method, payPhone,
    provider: totalUSD === 0 ? 'gratuit' : provider.name, testMode: totalUSD === 0 ? false : provider.testMode,
    status: 'pending',
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + ORDER_TTL_MS[method]).toISOString(),
  };
  sealRecord('orders', order); // sceau d'intégrité : montant, quantité, événement, client
  db.orders.unshift(order);
  if (db.orders.length > 200000) db.orders = db.orders.filter((o, i) => i < 150000 || o.status === 'paid' || o.status === 'pending' || o.status === 'refund_required');
  audit(db, u, 'Commande en ligne', `${order.reference} — ${qty} × ${tier.name} — ${ev.code} — ${totalUSD} $`);
  if (totalUSD === 0) issueOrder(db, order, 'Billet gratuit');
  return order;
}

/** Paiement confirmé : émission des billets (idempotent). */
const CLIENT_PURGERS = [];
/** Modules voisins qui doivent effacer leurs données à la suppression d'un compte client (ex. dossier KYC). */
export function registerClientPurge(fn) { CLIENT_PURGERS.push(fn); }
const ORDER_ISSUERS = {};
/** Commandes d'un autre type que « billets » (ex. invitations payantes) : leur module enregistre sa propre émission. */
export function registerOrderIssuer(kind, fn) { ORDER_ISSUERS[kind] = fn; }
export function issueOrder(db, order, note) {
  if (order.status === 'paid') return order;
  // Commande modifiée directement dans la base (montant, quantité, catégorie…) : aucun billet émis.
  if (!checkSeal('orders', order)) {
    console.error(`INTÉGRITÉ : la commande ${order.reference || order.id} a été modifiée hors de l'application — billets NON émis.`);
    throw new HttpError(409, `Commande ${order.reference || order.id} : contrôle d'intégrité échoué (modifiée hors de l'application). Aucun billet émis ; vérifiez le paiement auprès de l'opérateur.`);
  }
  if (order.kind && ORDER_ISSUERS[order.kind]) return ORDER_ISSUERS[order.kind](db, order, note);
  const ev = db.events.find(e => e.id === order.eventId);
  const tier = ev?.tiers.find(t => t.name === order.tierName);
  const stillReserved = order.status === 'pending' && Date.parse(order.expiresAt) > Date.now();
  const others = tier ? reservedSeats(db, ev.id, tier.name) - (stillReserved ? order.quantity : 0) : 0;
  if (!tier || tier.sold + others + order.quantity > tier.capacity) {
    Object.assign(order, { status: 'refund_required', paidAt: nowIso(), failureReason: 'Paiement reçu mais plus de places disponibles : à rembourser au client.' });
    audit(db, null, 'Commande à rembourser', `${order.reference} — ${order.totalUSD} $ (complet)`);
    return order;
  }
  const fee = round2(order.unitPriceUSD * (ev.commissionRatePercent / 100));
  const rail = order.method === 'card' ? 'Visa / Mastercard' : railForPhone(order.payPhone);
  const used = usedPassCodes();
  const passes = order.holderNames.map(holderName => buildPass(db, ev, tier.name, {
    holderName, holderPhone: order.userPhone,
    pricePaidUSD: order.unitPriceUSD, platformFeeUSD: fee, netOrganizerUSD: round2(order.unitPriceUSD - fee),
    paymentRail: rail, transactionReference: order.reference, discountLabel: order.discountLabel,
    soldByName: 'Vente en ligne', buyerUserId: order.userId, orderId: order.id, onlineSale: true,
    testPayment: order.testMode || undefined,
  }, used));
  tier.sold += passes.length;
  db.passes.unshift(...passes);
  gateNewPasses(db, ev);
  // Trace comptable : l'argent arrive sur le compte d'encaissement ; la part de la commission est à virer sur le
  // compte des commissions, le reste revient à l'organisateur (reversement après clôture de l'événement, circuit de validation en quatre décisions).
  const commissionUSD = round2(fee * passes.length);
  Object.assign(order, {
    status: 'paid', paidAt: nowIso(), passIds: passes.map(p => p.id), paymentNote: note || undefined, failureReason: undefined,
    collectionAccount: accountLabel(momoCollection(db.settings)) || 'Compte d\'encaissement Mobile Money (à renseigner)',
    commissionUSD, organizerNetUSD: round2(order.totalUSD - commissionUSD),
  });
  audit(db, null, 'Vente en ligne payée', `${order.reference} — ${passes.length} billet(s) — ${order.amount} ${order.currency}`);
  return order;
}

/** Commandes à rembourser ou remboursées (2.10.0) ; le numéro qui a payé n'est montré qu'à l'Admin financier. */
export function refundsView(db, u) {
  const online = unwrap(db.orders || []).filter(o => !o.testMode && (o.status === 'refund_required' || o.status === 'refunded')).slice(0, 300).map(o => ({
    id: o.id, kind: 'order', reference: o.reference, eventId: o.eventId, eventTitle: db.events.find(e => e.id === o.eventId)?.title || '', status: o.status,
    totalUSD: o.totalUSD, amount: o.amount, currency: o.currency, method: o.method, userName: seesBuyers(u) ? o.userName : initialsOf(o.userName), userPhone: u.role === 'finance' ? o.userPhone : undefined,
    payPhone: u.role === 'finance' ? o.payPhone : undefined, failureReason: o.failureReason, paidAt: o.paidAt,
    refundedAt: o.refundedAt, refundedBy: o.refundedBy, refundReference: o.refundReference,
  }));
  return [...online, ...guichetRefunds(db, u, 300)];
}
/**
 * 2.10.1 : ventes au guichet de l'administration d'un événement annulé, à rembourser (une ligne par vente,
 * c'est-à-dire par référence de vente). L'argent des ventes de l'organisateur et des plages n'est jamais passé
 * par la plateforme : c'est l'organisateur qui rembourse ses acheteurs.
 */
/**
 * 2.10.2 : identifiant d'une vente à rembourser, calculé par le serveur (la référence de vente peut être un texte
 * libre avec espaces ou barres obliques, et deux ventes peuvent porter la même référence) : événement, référence,
 * vendeur et minute de la vente.
 */
export const saleRefundId = p => `vente-${crypto.createHash('sha256').update(`${p.eventId}|${p.transactionReference || p.id}|${p.soldById || ''}|${String(p.purchasedAt || '').slice(0, 16)}`).digest('hex').slice(0, 16)}`;
/** Nom de l'acheteur sans le suffixe ajouté sur chaque billet d'une vente groupée (« (invité 2) », « (Billet #1) »). */
export const buyerNameOf = name => String(name || '').replace(/\s*\((?:invité|billet\s*#?)\s*\d+\)\s*$/iu, '');
const seesBuyers = u => u.role === 'finance' || isAdmin(u);
export function guichetRefunds(db, u = { role: 'admin' }, limit = Infinity) {
  const sales = new Map();
  for (const p of unwrap(db.passes)) {
    if (!p.refund) continue;
    const k = saleRefundId(p);
    let r = sales.get(k);
    if (!r) {
      const name = buyerNameOf(p.holderName);
      r = { id: k, kind: 'guichet', reference: p.transactionReference || p.passCode, eventId: p.eventId, eventTitle: p.eventTitle, status: 'refund_required', totalUSD: 0, amount: 0, currency: 'USD', method: p.paymentRail,
        userName: seesBuyers(u) ? name : initialsOf(name), userPhone: u.role === 'finance' ? p.holderPhone : undefined, failureReason: p.refund.reason, paidAt: p.purchasedAt, tickets: 0 };
      sales.set(k, r);
    }
    r.tickets++; r.totalUSD = round2(r.totalUSD + (p.pricePaidUSD || 0)); r.amount = r.totalUSD;
    if (p.refund.status === 'done') Object.assign(r, { status: 'refunded', refundedAt: p.refund.at, refundedBy: p.refund.by, refundReference: p.refund.reference });
  }
  return [...sales.values()].slice(0, limit);
}
/** L'Admin financier enregistre le remboursement d'une vente au guichet d'un événement annulé. */
export function markSaleRefunded(db, u, saleRef, body) {
  requireRole(u, 'finance');
  const reference = str(body?.reference, 80);
  if (!reference) throw new HttpError(400, 'Référence du remboursement (Mobile Money ou reçu d\'espèces) obligatoire.');
  const passes = db.passes.filter(p => p.refund && saleRefundId(p) === saleRef);
  if (!passes.length) throw new HttpError(404, 'Vente à rembourser introuvable.');
  if (passes.every(p => p.refund.status === 'done')) throw new HttpError(409, 'Vente déjà remboursée.');
  const at = nowIso();
  for (const p of passes) p.refund = { ...p.refund, status: 'done', at, by: u.name, byId: u.id, reference };
  audit(db, u, 'Remboursement effectué (guichet)', `${passes[0].transactionReference || saleRef} — ${round2(passes.reduce((n, p) => n + (p.pricePaidUSD || 0), 0))} $ — ${passes.length} billet(s) — réf. ${reference}`);
  return { saleRef, tickets: passes.length };
}

/**
 * 2.10.1 : annulation d'un événement par l'administrateur. Irréversible : vente fermée, billets annulés (refusés
 * au portique), paiements en cours abandonnés, commandes payées « à rembourser », ventes au guichet de
 * l'administration « à rembourser », demandes de reversement ouvertes refusées, aucun reversement possible.
 */
export function cancelEvent(db, u, id, body) {
  requireRole(u, 'admin');
  const ev = findEvent(db, id);
  notArchived(ev);
  if (ev.cancelled) throw new HttpError(409, 'Événement déjà annulé.');
  const reason = str(body?.reason, 300);
  if (!reason) throw new HttpError(400, 'Motif de l\'annulation obligatoire (communiqué aux acheteurs).');
  if (str(body?.confirmCode, 40).toUpperCase() !== ev.code.toUpperCase()) throw new HttpError(400, `Pour confirmer, saisissez le code de l'événement (${ev.code}).`);
  if (db.payouts.some(p => p.eventId === ev.id && p.status === 'completed')) throw new HttpError(409, 'Un reversement a déjà été payé pour cet événement : annulation impossible ici. Contactez le service financier (l\'organisateur doit d\'abord restituer les fonds).');
  const at = nowIso();
  const admins = adminIds(db);
  const counts = { tickets: 0, ordersToRefund: 0, ordersAbandoned: 0, guichetToRefund: 0, organizerTickets: 0, payoutsRejected: 0 };
  const cancelledByTier = {};
  for (const p of db.passes) {
    if (p.eventId !== ev.id || p.status === 'cancelled') continue;
    cancelledByTier[p.tierName] = (cancelledByTier[p.tierName] || 0) + 1;
    const wasTest = p.testPayment;
    p.statusBeforeCancel = p.status;
    p.status = 'cancelled';
    p.cancelReason = `Événement annulé : ${reason}`;
    counts.tickets++;
    if (!wasTest && !p.onlineSale && !isNoSale(p) && soldByAdmin(p, admins)) { p.refund = { status: 'due', reason: `Événement annulé : ${reason}` }; counts.guichetToRefund++; }
    else if (!p.onlineSale) counts.organizerTickets++;
  }
  for (const o of db.orders || []) {
    if (o.eventId !== ev.id) continue;
    if (o.status === 'pending') { Object.assign(o, { status: 'failed', failureReason: `Événement annulé : ${reason}` }); counts.ordersAbandoned++; }
    else if (o.status === 'paid' && !o.testMode) { Object.assign(o, { status: 'refund_required', failureReason: `Événement annulé : ${reason}`, cancelledAt: at }); counts.ordersToRefund++; }
    // 2.10.2 : commande de test (paiement simulé) : rien à rembourser, mais elle ne reste pas « Payée ».
    else if (o.status === 'paid' && o.testMode) Object.assign(o, { status: 'failed', failureReason: `Événement annulé : ${reason} (paiement simulé, rien à rembourser)`, cancelledAt: at });
  }
  for (const p of db.payouts) {
    if (p.eventId !== ev.id || !PAYOUT_OPEN.has(p.status)) continue;
    Object.assign(p, { status: 'rejected', completedAt: at, decidedBy: u.name, rejectReason: `Événement annulé : ${reason}` });
    counts.payoutsRejected++;
  }
  // 2.10.2 : les billets annulés ne comptent plus comme places écoulées (taux de remplissage, ventes de l'équipe).
  for (const t of ev.tiers || []) if (cancelledByTier[t.name]) { t.soldBeforeCancel = t.sold; t.sold = Math.max(0, t.sold - cancelledByTier[t.name]); }
  Object.assign(ev, { cancelled: { at, by: u.name, byId: u.id, reason }, status: 'completed', onlineSale: false });
  audit(db, u, 'Événement ANNULÉ', `${ev.code} ${ev.title} — ${reason} — ${counts.tickets} billet(s) annulé(s), ${counts.ordersToRefund} commande(s) en ligne et ${counts.guichetToRefund} billet(s) du guichet à rembourser`);
  return { event: ev, counts };
}
/** Argent reçu mais aucun billet émis : la commande est à rembourser au client (2.10.0). */
export function refundOrder(db, order, reason) {
  if (['paid', 'refund_required', 'refunded'].includes(order.status)) return order;
  Object.assign(order, { status: 'refund_required', paidAt: nowIso(), failureReason: str(reason, 300) });
  audit(db, null, 'Commande à rembourser', `${order.reference} — ${order.totalUSD} $ — ${str(reason, 120)}`);
  return order;
}
/** L'Admin financier enregistre le remboursement fait au client (référence du transfert obligatoire). */
export function markRefunded(db, u, id, body) {
  requireRole(u, 'finance');
  const order = (db.orders || []).find(o => o.id === id);
  if (!order) throw new HttpError(404, 'Commande introuvable.');
  if (order.status !== 'refund_required') throw new HttpError(409, 'Cette commande n\'est pas à rembourser.');
  const reference = str(body?.reference, 80);
  if (!reference) throw new HttpError(400, 'Référence du remboursement (Mobile Money) obligatoire.');
  Object.assign(order, { status: 'refunded', refundedAt: nowIso(), refundedBy: u.name, refundedById: u.id, refundReference: reference });
  audit(db, u, 'Remboursement effectué', `${order.reference} — ${order.totalUSD} $ — réf. ${reference}`);
  return order;
}

export function failOrder(db, order, reason) {
  if (!['pending', 'expired'].includes(order.status)) return order;
  Object.assign(order, { status: 'failed', failureReason: str(reason, 300) || 'Paiement refusé.' });
  return order;
}

/** Commande vue par son client (avec ses billets une fois payée). */
export function orderView(db, order) {
  const passes = order.status === 'paid'
    ? db.passes.filter(p => p.orderId === order.id).map(({ platformFeeUSD, netOrganizerUSD, ...p }) => p)
    : [];
  return { ...order, passes };
}

// ---------------------------------------------------------------------------
// Reversements aux organisateurs
// ---------------------------------------------------------------------------
/**
 * Argent encaissé par la plateforme pour l'organisateur : ventes en ligne réelles et ventes faites
 * par un administrateur. Les ventes en espèces de l'organisateur et les plages remises aux
 * revendeurs ne passent pas par la plateforme : elles ne donnent pas droit à reversement.
 */
function adminIds(db) { return new Set(db.users.filter(isAdmin).map(x => x.id)); }
/**
 * Vente faite par l'administration (argent encaissé par la plateforme) : 2.10.0, figé sur le billet au moment de
 * la vente (soldByAdmin). Les billets plus anciens sont marqués au démarrage ; à défaut, rôle actuel du vendeur.
 */
export const soldByAdmin = (p, admins) => (p.soldByAdmin !== undefined ? !!p.soldByAdmin : admins.has(p.soldById));
/** Événements annulés avant la 2.10.2 : retire les billets annulés des places écoulées (une fois, au démarrage). */
export function fixCancelledSold(db) {
  let n = 0;
  for (const ev of db.events) {
    if (!ev.cancelled || (ev.tiers || []).some(t => t.soldBeforeCancel !== undefined)) continue;
    const live = {};
    for (const p of db.passes) if (p.eventId === ev.id && p.status !== 'cancelled') live[p.tierName] = (live[p.tierName] || 0) + 1;
    for (const t of ev.tiers || []) { t.soldBeforeCancel = t.sold; t.sold = live[t.name] || 0; }
    n++;
  }
  return n;
}
/** Marque les billets vendus avant la 2.10.0 (une fois, au démarrage). */
export function stampSoldByAdmin(db) {
  const admins = adminIds(db);
  let n = 0;
  for (const p of db.passes) if (p.soldById && p.soldByAdmin === undefined) { p.soldByAdmin = admins.has(p.soldById); n++; }
  return n;
}
export function collectedByPlatform(p, admins) {
  if (p.status === 'cancelled' || p.testPayment || isNoSale(p)) return false;
  return !!p.onlineSale || soldByAdmin(p, admins);
}

/** Solde reversable par événement (un seul passage sur les billets). */
export function payoutBalances(db, eventIds) {
  const admins = adminIds(db);
  const bal = new Map(eventIds.map(id => [id, 0]));
  for (const p of db.passes) if (bal.has(p.eventId) && collectedByPlatform(p, admins)) bal.set(p.eventId, bal.get(p.eventId) + (p.netOrganizerUSD || 0));
  for (const p of db.payouts) if (bal.has(p.eventId) && p.status !== 'rejected') bal.set(p.eventId, bal.get(p.eventId) - p.amountUSD);
  return Object.fromEntries([...bal].map(([k, v]) => [k, round2(v)]));
}
export function payoutBalance(db, eventId) {
  return payoutBalances(db, [eventId])[eventId];
}

// ---------------------------------------------------------------------------
// Clôture d'un événement (2.8.0) : condition des reversements
// ---------------------------------------------------------------------------
/** L'événement appartient à un compte organisateur / partenaire : c'est lui qui en signale la fin. */
export function hasAuthorAccount(db, ev) {
  return !!db.users.find(x => x.id === ev.ownerId && x.role === 'organizer');
}
/** Raison pour laquelle aucun reversement n'est encore possible sur cet événement (null = possible). */
export function payoutClosureProblem(db, ev) {
  if (ev.cancelled) return 'Événement annulé : les acheteurs sont remboursés, aucun reversement n\'est possible.';
  const author = hasAuthorAccount(db, ev);
  if (author && !ev.endSignaled) return 'Reversement possible après la clôture de l\'événement : l\'organisateur doit d\'abord en signaler la fin, puis l\'administrateur le déclarer clos.';
  if (!ev.closed) return 'Reversement possible après la clôture de l\'événement : l\'administrateur doit le déclarer clos.';
  return null;
}
/** L'auteur (organisateur ou partenaire propriétaire) signale la fin de son événement, une fois sa date passée. */
export function signalEventEnd(db, u, id) {
  const ev = findEvent(db, id);
  notArchived(ev);
  const author = hasAuthorAccount(db, ev);
  if (author ? ev.ownerId !== u.id : !isAdmin(u)) throw new HttpError(403, 'Seul l\'auteur de l\'événement (organisateur ou partenaire) en signale la fin.');
  if (ev.cancelled) throw new HttpError(409, 'Événement annulé : il n\'y a pas de fin à signaler.');
  if (ev.endSignaled) throw new HttpError(409, 'Fin de l\'événement déjà signalée.');
  if (Date.parse(ev.eventDate) > Date.now()) throw new HttpError(409, 'L\'événement n\'a pas encore eu lieu : signalez sa fin après la date de l\'événement.');
  ev.endSignaled = { at: nowIso(), by: u.name, byId: u.id };
  audit(db, u, 'Fin d\'événement signalée', `${ev.code} ${ev.title}`);
  return ev;
}
/**
 * Clôture automatique (3.10.92) : une fois l'heure de fin passée + le délai de grâce (6 h par défaut, réglable),
 * le système signale la fin et déclare l'événement clos, comme le ferait l'administrateur : vente et portique fermés,
 * reversements possibles (qui gardent leurs quatre validations). Jamais pour un événement annulé, archivé ou dont
 * l'administrateur a suspendu la clôture automatique. Renvoie les événements clos (pour les notifier).
 */
export function autoCloseEvents(db, now = Date.now()) {
  const closed = [];
  for (const ev of db.events) {
    const due = autoCloseAtOf(db, ev);
    if (due === null || due > now) continue;
    const at = new Date(now).toISOString();
    if (!ev.endSignaled) ev.endSignaled = { at, by: 'Système (fin automatique)', byId: 'system', auto: true };
    ev.closed = { at, by: 'Système (clôture automatique)', byId: 'system', auto: true };
    ev.status = 'completed';
    audit(db, { id: 'system', name: 'Système', role: 'system' }, 'Événement clos automatiquement', `${ev.code} ${ev.title} — fin prévue le ${new Date(endsAtOf(ev)).toISOString()}, reversements possibles`);
    closed.push(ev);
  }
  return closed;
}
/** L'administrateur déclare l'événement clos : vente et portique fermés ; les reversements deviennent possibles. */
export function closeEvent(db, u, id) {
  requireRole(u, 'admin');
  const ev = findEvent(db, id);
  notArchived(ev);
  if (ev.cancelled) throw new HttpError(409, 'Événement annulé : il ne se déclare pas clos (aucun reversement possible).');
  if (ev.closed) throw new HttpError(409, 'Événement déjà déclaré clos.');
  if (hasAuthorAccount(db, ev) && !ev.endSignaled) throw new HttpError(409, 'L\'organisateur n\'a pas encore signalé la fin de cet événement.');
  if (Date.parse(ev.eventDate) > Date.now()) throw new HttpError(409, 'L\'événement n\'a pas encore eu lieu.');
  if (!ev.endSignaled) ev.endSignaled = { at: nowIso(), by: u.name, byId: u.id }; // événement de l'administration
  ev.closed = { at: nowIso(), by: u.name, byId: u.id };
  ev.status = 'completed';
  audit(db, u, 'Événement déclaré clos', `${ev.code} ${ev.title} — reversements possibles`);
  return ev;
}

export function requestPayout(db, u, input) {
  // 2.8.0 : la demande est lancée par l'organisateur ou le partenaire lui-même, ou par l'Admin financier pour
  // son compte. L'administrateur de la plateforme ne lance pas de demande : il donne la validation finale.
  requireRole(u, 'organizer', 'finance');
  requireTeam(db); // pas de reversement tant que l'équipe de validation n'existe pas
  const byFinance = u.role === 'finance';
  if (byFinance && u.teamPending) throw new HttpError(403, 'Compte d\'équipe à confirmer par un autre membre.');
  // Celui qui lance ne peut pas payer sa propre demande : un deuxième Admin financier en service est nécessaire.
  if (byFinance && !db.users.some(x => x.id !== u.id && x.role === 'finance' && isTeamMemberActive(x))) throw new HttpError(409, 'Pour lancer une demande vous-même, un deuxième Admin financier doit être en service : c\'est lui qui effectuera le transfert (vous ne pouvez pas payer votre propre demande).');
  const body = filterPayoutRequest(input, RAILS);
  // Anti-inondation : au plus 10 demandes par compte et par 24 h.
  const dayAgo = Date.now() - 86400_000;
  if (db.payouts.filter(x => x.requestedById === u.id && Date.parse(x.requestedAt) > dayAgo).length >= 10) throw new HttpError(429, 'Au plus 10 demandes de reversement par 24 h : regroupez vos demandes.');
  const ev = findEvent(db, body.eventId);
  notArchived(ev);
  if (!byFinance && !canManageEvent(u, ev)) throw new HttpError(403, 'Reversement réservé à l\'organisateur de l\'événement.');
  // 2.8.0 : pas de reversement avant la clôture (fin signalée par l'auteur, événement déclaré clos par l'administrateur).
  const closure = payoutClosureProblem(db, ev);
  if (closure) throw new HttpError(409, closure);
  // Bénéficiaire : le compte organisateur / partenaire propriétaire de l'événement.
  const owner = db.users.find(x => x.id === ev.ownerId && x.role === 'organizer') || null;
  const beneficiary = byFinance ? owner : u;
  // 2.9.0 : l'argent ne part que vers des coordonnées VÉRIFIÉES. Un événement sans compte organisateur (créé par
  // l'administrateur pour un tiers) doit d'abord être rattaché au compte de ce tiers.
  if (!beneficiary) throw new HttpError(409, 'Cet événement n\'est rattaché à aucun compte organisateur : rattachez-le au compte du bénéficiaire (coordonnées de transfert vérifiées) avant tout reversement.');
  const amount = round2(num(body.amountUSD));
  if (!(amount > 0)) throw new HttpError(400, 'Montant invalide.');
  const available = payoutBalance(db, ev.id);
  if (amount > available) throw new HttpError(409, `Montant supérieur au solde reversable (${available} $ : ventes en ligne et ventes encaissées par l'administration, moins les reversements déjà demandés).`);
  // Contrat, article 7.3 : avant l'événement, tout organisateur ou partenaire ne retire qu'une part du solde
  // (le reste couvre d'éventuels remboursements aux acheteurs). L'administrateur peut toujours décider autrement.
  if (beneficiary && Date.parse(ev.eventDate) > Date.now()) {
    const pct = Number.isFinite(db.settings.payoutBeforeEventPercent) ? db.settings.payoutBeforeEventPercent : DEFAULT_PAYOUT_BEFORE_EVENT_PERCENT;
    const requested = db.payouts.filter(p => p.eventId === ev.id && p.status !== 'rejected').reduce((n, p) => n + p.amountUSD, 0);
    const cap = round2(Math.max(0, (available + requested) * pct / 100 - requested));
    if (amount > cap) throw new HttpError(409, `Avant l'événement, les reversements sont limités à ${pct} % du solde (contrat, article 7.3) : ${cap} $ disponibles maintenant ; le reste est reversable après l'événement.`);
  }
  // Organisateur : l'argent part uniquement vers les coordonnées de transfert enregistrées sur son compte
  // et vérifiées par l'administrateur (un compte piraté ne peut pas détourner un reversement).
  let dest = str(body.destinationAccount, 80);
  let rail = RAILS.includes(body.paymentRail) ? body.paymentRail : 'M-Pesa';
  // Un compte organisateur existe : l'argent part uniquement vers ses coordonnées vérifiées, que la demande
  // vienne de lui ou de l'Admin financier (qui ne peut pas saisir un autre compte de destination).
  // 2.9.0 : sans exception (les anciens comptes « non contrôlés » saisissaient la destination librement).
  if (beneficiary) {
    const who = byFinance ? `${beneficiary.name} : ` : '';
    if (organizerStatusOf(beneficiary) !== 'approved') throw new HttpError(403, `${who}compte organisateur pas encore validé par l'administrateur.`);
    if (!beneficiary.payoutInfo) throw new HttpError(409, byFinance ? `${who}coordonnées de transfert pas encore renseignées par l'organisateur.` : 'Renseignez d\'abord vos coordonnées de transfert.');
    if (!beneficiary.payoutInfo.verifiedAt) throw new HttpError(409, `${who}coordonnées de transfert en cours de vérification par l'Admin financier : reversement possible dès leur validation.`);
    dest = payoutLabel(beneficiary.payoutInfo);
    rail = beneficiary.payoutInfo.operator;
  }
  if (!dest) throw new HttpError(400, 'Compte de destination obligatoire.');
  const p = {
    id: newId('pay'), eventId: ev.id, eventTitle: ev.title, organizerName: ev.organizerName, organizerPhone: ev.organizerPhone,
    amountUSD: amount, availableAtRequestUSD: available, paymentRail: rail, destinationAccount: dest,
    // Étape 1 du circuit : confirmation du Chef d'entreprise. La demande n'est plus modifiable par le demandeur.
    status: 'pending', approvals: [], requestedAt: nowIso(), requestedBy: u.name, requestedById: u.id,
    initiatedBy: byFinance ? 'finance' : 'organizer', beneficiaryId: beneficiary?.id,
    reference: nextReference('REV', db.payouts.map(x => x.reference), 5),
    chain: 2, // validations signées (2.7.0)
    circuit: 4, // 2.8.0 : Chef d'entreprise → Responsable commercial → Administrateur → Admin financier
  };
  sealRecord('payouts', p); // sceau d'intégrité : montant, canal et compte de destination
  db.payouts.unshift(p);
  audit(db, u, byFinance ? 'Demande de reversement lancée par l\'Admin financier' : 'Demande de reversement', `${amount} $ — ${ev.code} — ${dest}${byFinance ? ` — pour ${ev.organizerName}` : ''}`);
  return p;
}

// ---------------------------------------------------------------------------
// Équipe de validation des reversements (créée à l'installation, avant toute configuration)
// ---------------------------------------------------------------------------
/**
 * Un reversement (argent qui sort vers un organisateur ou un partenaire) est lancé par l'organisateur / le
 * partenaire, ou par l'Admin financier pour son compte (2.8.0). Il n'est payé qu'après QUATRE décisions de
 * quatre personnes distinctes, dans cet ordre :
 *   1. le Chef d'entreprise confirme,
 *   2. le Responsable commercial (région) confirme,
 *   3. l'administrateur de la plateforme donne la validation finale (aucun argent ne sort avant),
 *   4. l'Admin financier effectue le transfert (référence obligatoire) — jamais celui qui a lancé la demande.
 */
export const TEAM_ROLES = ['ceo', 'commercial', 'finance'];
export const TEAM_LABEL = { ceo: 'Chef d\'entreprise', commercial: 'Responsable commercial (région)', finance: 'Admin financier' };
export const PAYOUT_STEPS = [
  { status: 'pending', role: 'ceo', next: 'ceo_approved', label: 'Confirmation du Chef d\'entreprise' },
  { status: 'ceo_approved', role: 'commercial', next: 'commercial_approved', label: 'Confirmation du Responsable commercial' },
  { status: 'commercial_approved', role: 'admin', next: 'admin_approved', label: 'Validation finale de l\'administrateur' },
  { status: 'admin_approved', role: 'finance', next: 'completed', label: 'Transfert par l\'Admin financier' },
];
export const PAYOUT_OPEN = new Set(PAYOUT_STEPS.map(x => x.status));
export const isTeam = u => TEAM_ROLES.includes(u?.role);

/** Membres actifs de l'équipe de validation, par rôle. */
export function teamStatus(db) {
  const out = {};
  for (const r of TEAM_ROLES) out[r] = db.users.filter(u => u.role === r && u.active !== false).map(u => ({ id: u.id, name: u.name, login: u.login, region: u.region, pending: !!u.teamPending, createdBy: u.teamPending?.by }));
  return out;
}
/**
 * Membre de l'équipe en service : actif ET confirmé. Un membre ajouté (ou promu) par l'administrateur après
 * l'installation reste « à confirmer » tant qu'un autre membre de l'équipe ne l'a pas confirmé (2.7.0) :
 * l'administrateur ne peut donc pas se fabriquer seul une équipe complète.
 */
export const isTeamMemberActive = u => isTeam(u) && u.active !== false && !u.teamPending;
export const teamComplete = db => TEAM_ROLES.every(r => db.users.some(u => u.role === r && isTeamMemberActive(u)));
/** Configuration de la plateforme conditionnée à l'existence des trois personnes. */
export function requireTeam(db) {
  if (teamComplete(db)) return;
  const missing = TEAM_ROLES.filter(r => !db.users.some(u => u.role === r && isTeamMemberActive(u))).map(r => TEAM_LABEL[r]);
  throw new HttpError(409, `Configuration incomplète : créez d'abord l'équipe de validation des reversements (manque : ${missing.join(', ')}). Administration → Comptes.`);
}

/** Données d'un membre de l'équipe, validées (installation ou création par l'administrateur). */
export function teamMemberInput(role, body = {}) {
  if (!TEAM_ROLES.includes(role)) throw new HttpError(400, 'Rôle d\'équipe invalide.');
  const label = TEAM_LABEL[role];
  const name = str(body.name, 120).replace(/[<>]/g, '');
  if (name.length < 3) throw new HttpError(400, `${label} : nom complet obligatoire.`);
  const email = str(body.email, 120);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, `${label} : adresse e-mail invalide.`);
  if (role === 'finance' && !email) throw new HttpError(400, `${label} : adresse e-mail obligatoire (les demandes de reversement y sont envoyées).`);
  const region = role === 'commercial' ? str(body.region, 60).replace(/[<>]/g, '') : undefined;
  if (role === 'commercial' && region.length < 2) throw new HttpError(400, `${label} : région obligatoire (ex. Kinshasa).`);
  return { name, email: email || undefined, phone: str(body.phone, 40) || undefined, region };
}

// ---------------------------------------------------------------------------
// Reversements : circuit de validation (2.8.0 : quatre décisions)
// ---------------------------------------------------------------------------
export const payoutStepOf = p => PAYOUT_STEPS.find(x => x.status === p.status) || null;

/**
 * Chaîne des validations signée (2.7.0) : chaque validation porte un sceau HMAC qui inclut le sceau de la
 * précédente. Passer une demande à « étape 3 » directement dans la base (sans les deux confirmations), ou
 * remplacer le nom d'un validateur, casse la chaîne : la demande est bloquée.
 */
const approvalPayload = (p, prev, a) => `appr|${p.id}|${prev || ''}|${a.step}|${a.role}|${a.byId}|${a.decision}|${a.at}`;
export function signApproval(p, a) {
  const prev = (p.approvals || []).at(-1)?.sig;
  const sig = integrityTag(approvalPayload(p, prev, a));
  return sig ? { ...a, sig } : a;
}
/**
 * Rotation de TNB_DATA_KEY : renouvelle la chaîne des validations avec la clé courante. Chaque sceau est d'abord
 * vérifié (clé courante ou ancienne) ; à la première validation invalide la chaîne est laissée telle quelle.
 * Renvoie le nombre de validations renouvelées.
 */
export function rekeyApprovals(db) {
  let n = 0;
  for (const p of db.payouts || []) {
    const approvals = p.approvals || [];
    if (!approvals.length) continue;
    let prevOld, prevNew;
    for (const a of approvals) {
      if (!a.sig || !integrityTagsAll(approvalPayload(p, prevOld, a)).includes(a.sig)) break;
      const sig = integrityTag(approvalPayload(p, prevNew, a));
      prevOld = a.sig;
      if (sig !== a.sig) { a.sig = sig; n++; }
      prevNew = sig;
    }
  }
  return n;
}
/** Vérifie que les validations déjà faites correspondent exactement à l'étape où se trouve la demande. */
export function approvalChainProblem(db, p) {
  const step = payoutStepOf(p);
  const expected = step ? PAYOUT_STEPS.indexOf(step) : null;
  const approvals = p.approvals || [];
  if (expected !== null && approvals.length !== expected) return 'nombre de validations incohérent avec l\'étape';
  const ids = new Set();
  let prev;
  for (const [i, a] of approvals.entries()) {
    if (a.role !== PAYOUT_STEPS[i]?.role || a.step !== PAYOUT_STEPS[i]?.status || a.decision !== 'approved') return `validation ${i + 1} incohérente`;
    if (ids.has(a.byId)) return 'même personne sur deux étapes';
    ids.add(a.byId);
    if (!db.users.some(u => u.id === a.byId)) return `validateur ${i + 1} inconnu`;
    // 2.9.0 : toute validation doit porter un sceau exact, que le champ « chain » soit présent ou non (il pouvait
    // être effacé dans la base pour sauter le contrôle). Validations non signées (avant la 2.7.0) : refus seul.
    if (integrityTag('x') !== null && a.sig !== integrityTag(approvalPayload(p, prev, a))) return a.sig ? `sceau de la validation ${i + 1} invalide` : `validation ${i + 1} non signée (rejetez la demande et relancez-la)`;
    prev = a.sig;
  }
  return null;
}

/**
 * Décision d'un membre de l'équipe sur un reversement.
 *   { status: 'approved' }                      Chef d'entreprise, Responsable commercial, administrateur : son étape
 *   { status: 'completed', reference }          Admin financier : transfert effectué (dernière étape)
 *   { status: 'rejected', reason }              chacun à son étape : refus motivé
 */
export function decidePayout(db, u, id, input) {
  if (!isTeam(u) && !isAdmin(u)) throw new HttpError(403, 'Les reversements sont validés par le Chef d\'entreprise, le Responsable commercial, l\'administrateur (validation finale), puis payés par l\'Admin financier.');
  if (u.teamPending) throw new HttpError(403, 'Votre compte d\'équipe doit d\'abord être confirmé par un autre membre de l\'équipe.');
  requireTeam(db);
  const body = filterPayoutDecision(input);
  const p = db.payouts.find(x => x.id === id);
  if (!p) throw new HttpError(404, 'Reversement introuvable.');
  const step = payoutStepOf(p);
  if (!step) throw new HttpError(409, 'Reversement déjà traité.');
  if (step.role !== u.role) throw new HttpError(409, `Ce reversement attend : ${step.label}.`);
  const approvals = p.approvals || [];
  if (approvals.some(a => a.byId === u.id) || p.requestedById === u.id) throw new HttpError(409, 'Une même personne ne peut pas valider deux étapes, ni sa propre demande.');
  // 2.9.0 : l'Admin financier qui a modifié la demande (montant ou destination) n'effectue pas le transfert.
  if (step.role === 'finance' && body.status !== 'rejected' && (p.amendments || []).some(a => a.byId === u.id)) throw new HttpError(409, 'Vous avez modifié cette demande : le transfert est effectué par un autre Admin financier.');
  // Validations précédentes falsifiées (étape sautée, validateur remplacé) : circuit bloqué (rejet seul possible).
  const chainProblem = approvalChainProblem(db, p);
  if (body.status !== 'rejected' && chainProblem) {
    console.error(`INTÉGRITÉ : chaîne de validation du reversement ${p.reference || p.id} invalide (${chainProblem}).`);
    throw new HttpError(409, `Contrôle d'intégrité échoué : les validations précédentes de ce reversement ne sont pas valables (${chainProblem}). Ne payez pas ; rejetez-le et vérifiez la base.`);
  }
  // Montant ou compte de destination modifié directement dans la base : circuit bloqué (rejet seul possible).
  if (body.status !== 'rejected' && !checkSeal('payouts', p)) {
    console.error(`INTÉGRITÉ : le reversement ${p.reference || p.id} a été modifié hors de l'application — validation bloquée.`);
    throw new HttpError(409, 'Contrôle d\'intégrité échoué : ce reversement a été modifié hors de l\'application (montant ou compte de destination). Ne payez pas ; rejetez-le et vérifiez la base.');
  }
  const at = nowIso();
  if (body.status === 'rejected') {
    const reason = str(body.reason, 200);
    if (!reason) throw new HttpError(400, 'Motif du refus obligatoire (il est communiqué au demandeur).');
    approvals.push(signApproval(p, { step: step.status, role: u.role, byId: u.id, by: u.name, at, decision: 'rejected', reason }));
    Object.assign(p, { approvals, status: 'rejected', completedAt: at, rejectReason: reason, decidedBy: u.name });
  } else if (u.role === 'finance') {
    if (body.status !== 'completed') throw new HttpError(400, 'Admin financier : indiquez la référence du transfert effectué pour valider.');
    requireMomoConfigured(db); // 2.11.0 : les trois comptes Mobile Money de l'entreprise doivent être configurés avant tout transfert
    // 2.9.0 : on ne reverse que l'argent réellement arrivé sur le compte d'encaissement : ventes en ligne, plus les
    // espèces du guichet de l'administration DÉJÀ versées sur le compte d'encaissement (sinon une vente fictive au guichet gonflerait
    // le reversement, payé avec l'argent des autres organisateurs).
    // 3.10.92 : le paiement revérifie l'état au moment du transfert (et pas seulement à la demande) : événement
    // annulé ou plus clos depuis, coordonnées de l'organisateur modifiées ou retirées, plafond d'avant événement.
    const evNow = db.events.find(x => x.id === p.eventId);
    if (evNow) {
      const closureNow = payoutClosureProblem(db, evNow);
      if (closureNow) throw new HttpError(409, `${closureNow} Ne payez pas ; rejetez la demande si elle n'a plus lieu d'être.`);
    }
    const benef = db.users.find(x => x.id === p.beneficiaryId);
    if (p.beneficiaryId && !benef) throw new HttpError(409, 'Le bénéficiaire de ce reversement n\'existe plus : ne payez pas, rejetez la demande.');
    if (benef) {
      if (organizerStatusOf(benef) !== 'approved') throw new HttpError(409, 'Le compte du bénéficiaire n\'est plus validé : ne payez pas, rejetez la demande.');
      if (!benef.payoutInfo?.verifiedAt || payoutLabel(benef.payoutInfo) !== p.destinationAccount) throw new HttpError(409, 'Les coordonnées de transfert du bénéficiaire ont changé (ou ne sont plus vérifiées) depuis la demande : ne payez pas ; rejetez la demande, une nouvelle sera lancée vers les coordonnées vérifiées.');
    }
    const due = duesOf(db, new Set([p.eventId])).events[0];
    if (due && evNow && Date.parse(evNow.eventDate) > Date.now()) {
      const pct = Number.isFinite(db.settings.payoutBeforeEventPercent) ? db.settings.payoutBeforeEventPercent : DEFAULT_PAYOUT_BEFORE_EVENT_PERCENT;
      const ceiling = round2(due.netUSD * pct / 100);
      if (due.paidOutUSD + p.amountUSD > ceiling + 0.005) throw new HttpError(409, `L'événement n'a pas encore eu lieu (date reportée depuis la demande ?) : les reversements sont limités à ${pct} % du net (${ceiling} $ au total, contrat 7.3). Rejetez la demande ou attendez l'événement.`);
    }
    if (due) {
      const depositedShare = due.adminCash.grossUSD > 0 ? Math.min(1, due.cashDepositedUSD / due.adminCash.grossUSD) : 0;
      const payable = round2(due.online.netUSD + due.adminCash.netUSD * depositedShare - due.paidOutUSD);
      if (p.amountUSD > payable + 0.005) throw new HttpError(409, `Espèces du guichet pas encore versées sur le compte d'encaissement Mobile Money (${round2(due.cashNotDepositedUSD)} $ pour cet événement) : enregistrez le versement avant ce transfert. Payable maintenant : ${Math.max(0, payable)} $.`);
    }
    approvals.push(signApproval(p, { step: step.status, role: u.role, byId: u.id, by: u.name, at, decision: 'completed' }));
    Object.assign(p, { approvals, status: 'completed', completedAt: at, transferReference: body.reference, decidedBy: u.name, paidFrom: accountLabel(momoCollection(db.settings)) || undefined });
  } else {
    if (body.status !== 'approved') throw new HttpError(400, `${TEAM_LABEL[u.role] || 'Administrateur'} : confirmez (ou refusez) ; le transfert est fait par l'Admin financier.`);
    approvals.push(signApproval(p, { step: step.status, role: u.role, byId: u.id, by: u.name, at, decision: 'approved' }));
    Object.assign(p, { approvals, status: step.next });
  }
  audit(db, u, 'Reversement', `${p.reference || p.id} — ${step.label} → ${PAYOUT_STATUS_FR[p.status] || p.status}`);
  return p;
}

/**
 * Modification d'une demande de reversement : jamais par l'organisateur (il écrit au service financier),
 * seulement par l'Admin financier, motif obligatoire. Le circuit repart de l'étape 1 et la demande est rescellée.
 */
export function amendPayout(db, u, id, input = {}) {
  requireRole(u, 'finance');
  if (u.teamPending) throw new HttpError(403, 'Compte d\'équipe à confirmer par un autre membre.');
  const p = db.payouts.find(x => x.id === id);
  if (!p) throw new HttpError(404, 'Reversement introuvable.');
  if (!PAYOUT_OPEN.has(p.status)) throw new HttpError(409, 'Reversement déjà traité : il ne peut plus être modifié.');
  if (!checkSeal('payouts', p)) throw new HttpError(409, 'Contrôle d\'intégrité échoué : rejetez ce reversement au lieu de le modifier.');
  const reason = str(input.reason, 300).replace(/[<>]/g, '');
  if (reason.length < 5) throw new HttpError(400, 'Motif de la modification obligatoire (ex. « e-mail de l\'organisateur du 14/10 »).');
  const before = { amountUSD: p.amountUSD, destinationAccount: p.destinationAccount };
  const after = { ...before };
  if (input.amountUSD !== undefined && input.amountUSD !== '') {
    const amount = round2(num(input.amountUSD));
    if (!(amount > 0) || !/^\d{1,9}(\.\d{1,2})?$/.test(String(input.amountUSD).replace(',', '.'))) throw new HttpError(400, 'Montant invalide.');
    const available = payoutBalance(db, p.eventId) + p.amountUSD;
    if (amount > available) throw new HttpError(409, `Montant supérieur au solde reversable (${round2(available)} $).`);
    after.amountUSD = amount;
  }
  if (input.destinationAccount !== undefined && input.destinationAccount !== '') {
    const dest = str(input.destinationAccount, 80);
    if (/[<>\u0000-\u001f]/.test(dest) || /^[=@]/.test(dest)) throw new HttpError(400, 'Compte de destination invalide.');
    // 2.9.0 : la destination ne peut devenir que les coordonnées VÉRIFIÉES du bénéficiaire (après un changement
    // fait par l'organisateur et revérifié). Jamais un compte saisi ici à la main.
    const ben = db.users.find(x => x.id === (p.beneficiaryId || db.events.find(e => e.id === p.eventId)?.ownerId) && x.role === 'organizer');
    const verified = ben?.payoutInfo?.verifiedAt ? payoutLabel(ben.payoutInfo) : null;
    if (ben && dest !== verified) throw new HttpError(409, 'Destination : seules les coordonnées vérifiées du bénéficiaire sont acceptées. L\'organisateur modifie ses coordonnées, elles sont revérifiées, puis vous les reprenez ici.');
    after.destinationAccount = dest;
    if (ben) after.paymentRail = ben.payoutInfo.operator;
  }
  if (after.amountUSD === before.amountUSD && after.destinationAccount === before.destinationAccount) throw new HttpError(400, 'Aucune modification.');
  if (after.paymentRail === undefined) delete after.paymentRail;
  const amendments = p.amendments || [];
  amendments.push({ at: nowIso(), byId: u.id, by: u.name, reason, before, after });
  Object.assign(p, after, { amendments, approvals: [], status: 'pending', chain: 2 });
  sealRecord('payouts', p);
  audit(db, u, 'Reversement modifié', `${p.reference || p.id} — ${before.amountUSD} $ → ${after.amountUSD} $${after.destinationAccount !== before.destinationAccount ? ' — destination changée' : ''} — ${reason} (circuit relancé)`);
  return p;
}

// ---------------------------------------------------------------------------
// Comptes bancaires de l'entreprise et trésorerie
// ---------------------------------------------------------------------------
/**
 * 2.11.0 : plus de compte bancaire. L'entreprise encaisse et verse uniquement par Mobile Money.
 * Trois comptes Mobile Money (un par opérateur : M-Pesa, Orange Money, Airtel Money) sont à configurer par le Chef d'entreprise ou l'Admin financier :
 *   collection  reçoit le paiement de chaque achat en ligne (compte déclaré chez FlexPay) ;
 *   commission  reçoit le pourcentage de Ticket Nde Biso sur chaque paiement en ligne (transfert depuis le
 *               compte d'encaissement, enregistré par l'Admin financier avec sa référence Mobile Money).
 * Les reversements aux organisateurs partent du compte d'encaissement. Le troisième compte sert de
 * relais (plafonds journaliers, indisponibilité d'un opérateur).
 */
export const MOMO_OPERATORS = ['M-Pesa', 'Orange Money', 'Airtel Money']; // 3.10.92 : trois comptes (Afrimoney retiré)
export const MOMO_ROLE_LABEL = { collection: 'Compte d\'encaissement des achats en ligne', commission: 'Compte des commissions Ticket Nde Biso' };
/** Numéro Mobile Money RDC → 243XXXXXXXXX, ou '' si invalide. */
export function normalizeMomoNumber(v) {
  const d = String(v ?? '').replace(/\D/g, '');
  return d.startsWith('243') && d.length === 12 ? d : d.startsWith('0') && d.length === 10 ? `243${d.slice(1)}` : d.length === 9 ? `243${d}` : '';
}
export function accountLabel(a) {
  if (!a?.accountNumber) return '';
  const n = String(a.accountNumber);
  return `${a.operator} +${n.slice(0, 3)}••••${n.slice(-4)} — ${a.accountName}`;
}
/** Comptes tels qu'enregistrés (numéro et titulaire chiffrés en base par la clé TNB_DATA_KEY) → en clair, en mémoire. */
const openAccount = a => ({ operator: a.operator, accountNumber: openSecret(a.accountNumber), accountName: openSecret(a.accountName) });
const sealAccount = a => ({ operator: a.operator, accountNumber: sealSecret(a.accountNumber), accountName: sealSecret(a.accountName) });
export const momoPlain = settings => (Array.isArray(settings?.momoAccounts) ? settings.momoAccounts : []).filter(a => a && a.accountNumber).map(openAccount);
const momoAccountOf = (settings, operator) => momoPlain(settings).find(a => a.operator === operator) || null;
export const momoCollection = settings => momoAccountOf(settings, settings?.collectionOperator);
export const momoCommission = settings => momoAccountOf(settings, settings?.commissionOperator);
/** Les trois comptes sont renseignés, avec un compte d'encaissement et un compte des commissions distincts (parmi ces trois opérateurs). */
export function momoConfigured(settings) {
  const ok = MOMO_OPERATORS.every(o => momoAccountOf(settings, o));
  // Une ancienne configuration à quatre comptes dont l'encaissement ou les commissions reposaient sur Afrimoney doit être refaite.
  return ok && MOMO_OPERATORS.includes(settings.collectionOperator) && MOMO_OPERATORS.includes(settings.commissionOperator) && !!momoCollection(settings) && !!momoCommission(settings) && settings.collectionOperator !== settings.commissionOperator;
}
export function momoStatus(settings) {
  const accounts = MOMO_OPERATORS.map(o => { const a = momoAccountOf(settings, o); return a ? { operator: o, label: accountLabel(a) } : { operator: o, label: '' }; });
  return { configured: momoConfigured(settings), accounts, missing: accounts.filter(a => !a.label).map(a => a.operator), collectionOperator: settings?.collectionOperator || '', commissionOperator: settings?.commissionOperator || '', updatedAt: settings?.momoUpdatedAt || null, updatedBy: settings?.momoUpdatedBy || null, pending: momoPendingView(settings) };
}
export function requireMomoConfigured(db) {
  if (!momoConfigured(db.settings)) throw new HttpError(409, 'Configurez d\'abord les trois comptes Mobile Money de l\'entreprise (Finance → Comptes Mobile Money).');
}
const MOMO_PENDING_MS = 72 * 3600_000;
/** Modification en attente de la seconde validation (libellés masqués seulement). */
function momoPendingView(settings) {
  const p = settings?.momoPending;
  if (!p || Date.now() - Date.parse(p.at) > MOMO_PENDING_MS) return null;
  return { by: p.by, byRole: p.byRole, at: p.at, collectionOperator: p.collectionOperator, commissionOperator: p.commissionOperator, accounts: (p.accounts || []).map(a => accountLabel(openAccount(a))) };
}
function cleanMomoBody(body) {
  const clean = (x, max) => str(x, max).replace(/[<>\u0000-\u001f]/g, '');
  const given = Array.isArray(body.accounts) ? body.accounts : [];
  const accounts = MOMO_OPERATORS.map(op => {
    const a = given.find(x => x && x.operator === op);
    const accountNumber = normalizeMomoNumber(a?.accountNumber);
    const accountName = clean(a?.accountName, 120);
    if (!accountNumber) throw new HttpError(400, `${op} : numéro Mobile Money invalide (ex. 0812345678).`);
    if (accountName.length < 3) throw new HttpError(400, `${op} : nom du titulaire du compte obligatoire.`);
    return { operator: op, accountNumber, accountName };
  });
  if (new Set(accounts.map(a => a.accountNumber)).size !== accounts.length) throw new HttpError(400, 'Les trois comptes Mobile Money doivent avoir des numéros différents.');
  const collectionOperator = str(body.collectionOperator, 40), commissionOperator = str(body.commissionOperator, 40);
  if (!MOMO_OPERATORS.includes(collectionOperator) || !MOMO_OPERATORS.includes(commissionOperator)) throw new HttpError(400, 'Choisissez le compte d\'encaissement et le compte des commissions parmi les quatre opérateurs.');
  if (collectionOperator === commissionOperator) throw new HttpError(400, 'Le compte d\'encaissement et le compte des commissions doivent être deux opérateurs différents.');
  return { accounts, collectionOperator, commissionOperator };
}
function applyMomo(db, who, cfg, how) {
  const before = momoConfigured(db.settings) ? MOMO_OPERATORS.map(o => accountLabel(momoAccountOf(db.settings, o))).join(' | ') : null;
  Object.assign(db.settings, { momoAccounts: cfg.accounts.map(sealAccount), collectionOperator: cfg.collectionOperator, commissionOperator: cfg.commissionOperator, momoUpdatedAt: nowIso(), momoUpdatedBy: who });
  delete db.settings.bankAccounts; delete db.settings.momoPending;
  return before;
}
/**
 * Chef d'entreprise ou Admin financier : configure les trois comptes Mobile Money (un par opérateur), et désigne
 * lequel encaisse les achats en ligne et lequel reçoit les commissions. Les quatre sont obligatoires.
 * 2.12.0 : la PREMIÈRE configuration est directe. Ensuite, toute modification est une PROPOSITION que l'autre des
 * deux (Chef d'entreprise ↔ Admin financier) doit confirmer : une seule personne ne peut pas rediriger l'argent.
 * Numéros et titulaires sont chiffrés en base. Une proposition expire après 72 h.
 */
export function setMomoAccounts(db, u, body = {}) {
  requireRole(u, 'ceo', 'finance');
  if (u.teamPending) throw new HttpError(403, 'Compte d\'équipe à confirmer par un autre membre.');
  const cfg = cleanMomoBody(body);
  if (!momoConfigured(db.settings)) {
    applyMomo(db, u.name, cfg);
    audit(db, u, 'Comptes Mobile Money configurés', `${cfg.accounts.map(a => accountLabel(a)).join(' | ')} — encaissement : ${cfg.collectionOperator}, commissions : ${cfg.commissionOperator}`);
    return momoStatus(db.settings);
  }
  db.settings.momoPending = { ...cfg, accounts: cfg.accounts.map(sealAccount), by: u.name, byId: u.id, byRole: u.role, at: nowIso() };
  audit(db, u, 'Modification des comptes Mobile Money proposée', `${cfg.accounts.map(a => accountLabel(a)).join(' | ')} — encaissement : ${cfg.collectionOperator}, commissions : ${cfg.commissionOperator} (en attente de ${u.role === 'ceo' ? 'l\'Admin financier' : 'le Chef d\'entreprise'})`);
  return momoStatus(db.settings);
}
/** L'autre des deux confirme (ou refuse) la modification proposée ; le proposant peut seulement l'annuler. */
export function decideMomoChange(db, u, decision, at) {
  requireRole(u, 'ceo', 'finance');
  if (u.teamPending) throw new HttpError(403, 'Compte d\'équipe à confirmer par un autre membre.');
  const p = db.settings.momoPending;
  if (!p) throw new HttpError(404, 'Aucune modification des comptes Mobile Money en attente.');
  if (Date.now() - Date.parse(p.at) > MOMO_PENDING_MS) { delete db.settings.momoPending; audit(db, u, 'Modification des comptes Mobile Money expirée', `proposée par ${p.by}`); throw new HttpError(410, 'Cette proposition a expiré (72 h). Elle doit être refaite.'); }
  const mine = p.byId === u.id;
  if (decision === 'confirm') {
    // 2.12.0 : on confirme la proposition RELUE (son horodatage), pas « la dernière » : si elle a été remplacée entre-temps, relire.
    if (mine || p.byRole === u.role) throw new HttpError(403, `La modification doit être confirmée par ${p.byRole === 'ceo' ? 'l\'Admin financier' : 'le Chef d\'entreprise'}, pas par son auteur.`);
    if (!at || at !== p.at) throw new HttpError(409, 'La proposition a changé depuis votre lecture : relisez-la avant de confirmer.');
    const proposer = db.users.find(x => x.id === p.byId);
    if (!proposer || !isTeamMemberActive(proposer)) throw new HttpError(409, 'L\'auteur de la proposition n\'est plus actif : refusez-la et faites-la refaire.');
    if (mine || p.byRole === u.role) throw new HttpError(403, `La modification doit être confirmée par ${p.byRole === 'ceo' ? 'l\'Admin financier' : 'le Chef d\'entreprise'}, pas par son auteur.`);
    const cfg = { accounts: p.accounts.map(openAccount), collectionOperator: p.collectionOperator, commissionOperator: p.commissionOperator };
    const before = applyMomo(db, u.name, cfg);
    audit(db, u, 'Comptes Mobile Money modifiés', `${cfg.accounts.map(a => accountLabel(a)).join(' | ')} — encaissement : ${cfg.collectionOperator}, commissions : ${cfg.commissionOperator} (proposé par ${p.by}${before ? `, avant : ${before}` : ''})`);
  } else {
    delete db.settings.momoPending;
    audit(db, u, mine ? 'Modification des comptes Mobile Money annulée' : 'Modification des comptes Mobile Money refusée', `proposée par ${p.by}`);
  }
  return momoStatus(db.settings);
}

/**
 * 2.11.0 (une fois, au démarrage) : nouveaux taux de commission (en ligne 10 → 8 %, concerts 15 → 12 %), seulement
 * là où l'administrateur n'avait pas fixé un autre taux ; plus de compte bancaire (les anciens comptes sont retirés) ;
 * les organisateurs qui avaient indiqué un compte bancaire doivent renseigner un compte Mobile Money.
 */
export function migrateMobileMoney(db) {
  let n = 0;
  const s = db.settings;
  const OLD = { online: 10, concert: 15 }, NEW = { online: 8, concert: 12 };
  if (Array.isArray(s.plans)) for (const p of s.plans) if (p && OLD[p.id] === p.percent) { p.percent = NEW[p.id]; n++; }
  if (s.defaultCommissionPercent === 10) { s.defaultCommissionPercent = 8; n++; }
  if (s.bankAccounts) { delete s.bankAccounts; n++; }
  // 2.12.0 : numéros et titulaires des comptes Mobile Money déjà enregistrés en clair → chiffrés. Sans clé : rien à faire
  // (et jamais d'erreur au démarrage, même si certaines valeurs sont déjà chiffrées). 2.12.0 : la proposition en attente aussi.
  if (sealSecret('x') !== 'x') {
    const plainAcc = a => a && typeof a.accountNumber === 'string' && !a.accountNumber.startsWith('enc1:');
    const seal = list => list.map(a => (plainAcc(a) ? sealAccount(a) : a));
    if (Array.isArray(s.momoAccounts) && s.momoAccounts.some(plainAcc)) { s.momoAccounts = seal(s.momoAccounts); n++; }
    if (Array.isArray(s.momoPending?.accounts) && s.momoPending.accounts.some(plainAcc)) { s.momoPending.accounts = seal(s.momoPending.accounts); n++; }
  }
  if (Array.isArray(s.momoAccounts) && s.momoAccounts.some(x => x && typeof x.accountNumber === 'string' && !x.accountNumber.startsWith('enc1:'))) { const plain = momoPlain(s); if (sealSecret('x') !== 'x') { s.momoAccounts = plain.map(sealAccount); n++; } }
  for (const u of db.users) if (u.role === 'organizer' && u.payoutInfo?.method === 'bank') {
    audit(db, null, 'Coordonnées bancaires retirées', `${u.name} : à remplacer par un compte Mobile Money (la banque n'est plus acceptée)`);
    delete u.payoutInfo; n++;
  }
  return n;
}

/**
 * 2.12.0 : rapprochement. Fichier CSV des paiements en ligne réels (hors mode test) d'une période, à comparer
 * ligne à ligne avec le relevé de l'agrégateur (FlexPay) et l'historique de chaque opérateur Mobile Money.
 * Le numéro du payeur est masqué. Chaque cellule est protégée contre l'injection de formule (Excel).
 */
export function reconciliationCsv(db, u, { from, to } = {}) {
  requireRole(u, 'ceo', 'finance', 'admin');
  if (u.teamPending) throw new HttpError(403, 'Compte d\'équipe à confirmer par un autre membre.');
  const day = v => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');
  const f = day(from), t = day(to);
  const cell = v => { let x = String(v ?? '').replace(/[\r\n]+/g, ' '); if (/^[=+\-@\t]/.test(x)) x = `'${x}`; return /[;"]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
  const rows = unwrap(db.orders || []).filter(o => !o.testMode && o.provider !== 'gratuit' && o.provider !== 'simulation')
    .filter(o => (!f || o.createdAt.slice(0, 10) >= f) && (!t || o.createdAt.slice(0, 10) <= t))
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const head = ['Date', 'Référence', 'N° FlexPay', 'Opérateur', 'Téléphone (masqué)', 'Devise', 'Montant', 'Total USD', 'Billets', 'Statut', 'Remarque'];
  const mask = ph => (ph ? `+${String(ph).slice(0, 3)}••••${String(ph).slice(-3)}` : '');
  const note = o => (o.status === 'paid' && !o.providerOrderNumber ? 'payé sans n° FlexPay : à vérifier' : o.status === 'refund_required' ? 'à rembourser' : o.status === 'pending' && Date.parse(o.expiresAt) < Date.now() ? 'en attente expirée' : '');
  const lines = [head, ...rows.map(o => [o.createdAt, o.reference, o.providerOrderNumber || '', railForPhone(o.payPhone), mask(o.payPhone), o.currency, o.amount, o.totalUSD, o.quantity, ({ pending: 'en attente', paid: 'payé', failed: 'échoué', expired: 'expiré', refund_required: 'à rembourser', refunded: 'remboursé' })[o.status] || o.status, note(o)])];
  const paid = rows.filter(o => o.status === 'paid');
  const total = { USD: 0, CDF: 0 }; for (const o of paid) total[o.currency] = round2((total[o.currency] || 0) + Number(o.amount));
  lines.push([], ['Total encaissé (statut payé)', `${total.USD} USD`, `${total.CDF} CDF`, `${paid.length} commande(s)`]);
  audit(db, u, 'Rapprochement exporté', `${f || 'début'} → ${t || 'aujourd\'hui'} : ${rows.length} commande(s)`);
  return '\ufeff' + lines.map(l => l.map(cell).join(';')).join('\r\n') + '\r\n';
}

/**
 * Rapprochement du relevé de l'agrégateur (3.10.92) : compare le CSV exporté du portail de l'agrégateur de paiement aux
 * commandes de l'application. Détecte l'argent encaissé par l'agrégateur mais absent chez nous, les paiements enregistrés
 * chez nous mais refusés chez lui, les montants différents, les doublons et les commandes absentes du relevé. Le relevé
 * n'est pas conservé ; aucun nom ni téléphone n'est renvoyé. Chef d'entreprise, Admin financier, administrateur.
 */
export function reconcileStatement(db, u, { csv, from, to } = {}) {
  requireRole(u, 'ceo', 'finance', 'admin');
  if (u.teamPending) throw new HttpError(403, 'Compte d\'équipe à confirmer par un autre membre.');
  const st = parseStatement(csv);
  if (st.problems.length) throw new HttpError(400, st.problems[0]);
  if (!st.lines.length) throw new HttpError(400, 'Le relevé ne contient aucune transaction.');
  const day = v => (/^\d{4}-\d{2}-\d{2}$/.test(String(v || '')) ? String(v) : '');
  const orders = unwrap(db.orders || []).filter(o => !o.testMode && o.provider !== 'gratuit' && o.provider !== 'simulation');
  const byRef = new Map(), byNum = new Map();
  for (const o of orders) { if (o.reference) byRef.set(String(o.reference), o); if (o.providerOrderNumber) byNum.set(String(o.providerOrderNumber), o); }
  const SEV = { critical: 0, warn: 1, info: 2 };
  const items = [];
  const add = (kind, severity, label, hint, line, o) => items.push({
    kind, severity, label, hint, line: line?.n, reference: line?.reference || undefined, providerNumber: line?.providerNumber || undefined,
    statementAmount: line?.amount ?? undefined, statementCurrency: line?.currency || undefined, statementStatus: line?.status, statementDate: line?.date || undefined,
    orderReference: o?.reference, orderStatus: o?.status, orderAmount: o?.amount, orderCurrency: o?.currency, orderPaidAt: o?.paidAt || o?.createdAt,
  });
  const matched = new Set(), seen = new Map();
  const totals = { statement: {}, fees: {}, app: {} };
  const addTo = (bag, cur, n) => { const k = cur || '?'; bag[k] = round2((bag[k] || 0) + (n || 0)); };
  let ok = 0, ignored = 0, dates = [];
  for (const line of st.lines) {
    if (line.date) dates.push(line.date);
    const o = byRef.get(line.reference) || byNum.get(line.providerNumber) || byRef.get(line.providerNumber) || byNum.get(line.reference);
    const key = line.reference || line.providerNumber;
    if (line.status === 'success') {
      if (key && seen.has(key)) { add('duplicate', 'warn', 'Ligne en double dans le relevé', `Déjà vue à la ligne ${seen.get(key)} : à vérifier auprès de l'agrégateur (double débit ?).`, line, o); continue; }
      if (key) seen.set(key, line.n);
      addTo(totals.statement, line.currency || o?.currency, line.amount); if (line.fee) addTo(totals.fees, line.currency || o?.currency, line.fee);
    }
    if (!o) {
      if (line.status === 'success') add('missing_in_app', 'critical', 'Encaissé par l\'agrégateur, introuvable dans l\'application', 'De l\'argent est arrivé sans commande correspondante : retrouver l\'acheteur par le numéro de transaction, puis rembourser ou régulariser.', line);
      else if (line.status === 'unknown') add('unknown_status', 'info', 'Statut du relevé non reconnu', 'La ligne n\'est pas comptée : vérifier la colonne « statut ».', line);
      else ignored++;
      continue;
    }
    matched.add(o.id);
    const curDiff = line.currency && o.currency && line.currency !== o.currency;
    if (line.amount !== null && (Math.abs(line.amount - Number(o.amount)) > 0.01 || curDiff)) {
      add('amount_mismatch', 'critical', 'Montant différent', `Relevé : ${line.amount} ${line.currency || o.currency}. Application : ${o.amount} ${o.currency}.`, line, o); continue;
    }
    if (line.status === 'success') {
      if (o.status === 'paid') ok++;
      else if (o.status === 'refund_required' || o.status === 'refunded') { ok++; add('refund_known', 'info', o.status === 'refunded' ? 'Encaissé puis remboursé' : 'Encaissé, remboursement à faire', 'Plus de place ou événement annulé : déjà signalé dans l\'application.', line, o); }
      else add('paid_not_confirmed', 'warn', 'Payé chez l\'agrégateur, pas confirmé dans l\'application', `La commande est « ${o.status} » : confirmation tardive à traiter (billets à émettre ou remboursement).`, line, o);
    } else if (line.status === 'failure') {
      if (o.status === 'paid') add('paid_but_failed', 'critical', 'Payé dans l\'application, refusé chez l\'agrégateur', 'Les billets ont été émis sans argent reçu : bloquer ou annuler les billets de cette commande.', line, o);
      else ignored++;
    } else if (line.status === 'pending') {
      if (o.status === 'paid') add('pending_at_aggregator', 'warn', 'En attente chez l\'agrégateur, payé dans l\'application', 'À revérifier sur le relevé suivant.', line, o); else ignored++;
    } else add('unknown_status', 'info', 'Statut du relevé non reconnu', 'La ligne n\'est pas comptée : vérifier la colonne « statut ».', line, o);
  }
  // Commandes payées chez nous mais absentes du relevé, sur la période du relevé (premier et dernier jour exclus si la
  // période vient du relevé : l'heure de coupure peut différer).
  const f = day(from), t = day(to);
  dates.sort();
  const auto = !f && !t;
  const lo = f || (dates.length ? dates[0] : ''), hi = t || (dates.length ? dates[dates.length - 1] : '');
  let range = null;
  if (lo && hi) {
    const inner = d => (auto ? d > lo && d < hi : d >= lo && d <= hi);
    range = { from: lo, to: hi, edgeDaysExcluded: auto };
    for (const o of orders) {
      if (o.status !== 'paid' || matched.has(o.id)) continue;
      const d = String(o.paidAt || o.createdAt || '').slice(0, 10);
      if (inner(d)) add('missing_in_statement', 'warn', 'Payé dans l\'application, absent du relevé', 'Vérifier auprès de l\'agrégateur que cet argent est bien arrivé (ou que le relevé couvre toute la période).', undefined, o);
    }
  }
  for (const o of orders) if (o.status === 'paid' && (!range || (String(o.paidAt || o.createdAt || '').slice(0, 10) >= range.from && String(o.paidAt || o.createdAt || '').slice(0, 10) <= range.to))) addTo(totals.app, o.currency, o.amount);
  items.sort((a, b) => SEV[a.severity] - SEV[b.severity] || (a.line || 1e9) - (b.line || 1e9));
  const count = sev => items.filter(i => i.severity === sev).length;
  const diff = {};
  for (const k of new Set([...Object.keys(totals.statement), ...Object.keys(totals.app)])) diff[k] = round2((totals.statement[k] || 0) - (totals.app[k] || 0));
  const result = {
    generatedAt: nowIso(), range,
    columns: Object.keys(st.columns),
    summary: { lines: st.lines.length, ok, ignored, critical: count('critical'), warn: count('warn'), info: count('info') },
    totals: { ...totals, differenceStatementMinusApp: diff },
    items: items.slice(0, 500), truncated: items.length > 500,
    conclusion: count('critical') ? 'Écarts graves : de l\'argent ou des billets ne correspondent pas. À traiter avant tout reversement.' : count('warn') ? 'Pas d\'écart grave, des points à vérifier.' : 'Relevé et application concordent.',
  };
  audit(db, u, 'Relevé agrégateur rapproché', `${st.lines.length} ligne(s) : ${result.summary.critical} écart(s) grave(s), ${result.summary.warn} à vérifier${range ? `, du ${range.from} au ${range.to}` : ''}`);
  return result;
}

/**
 * Synthèse de la trésorerie (tout est recalculé à partir des billets et des opérations) :
 *   en ligne   paiements réels reçus sur le compte d'encaissement ;
 *   guichet    ventes encaissées en espèces par l'administration (à déposer sur le compte d'encaissement) ;
 *   test       paiements simulés (MODE TEST) : affichés à part, jamais comptés.
 */
const PAYOUT_STATUS_FR = { pending: 'attente du Chef d\'entreprise', ceo_approved: 'attente du Responsable commercial', commercial_approved: 'attente de la validation finale', admin_approved: 'attente du transfert', completed: 'payé', rejected: 'refusé' };
export function treasuryOf(db) {
  const admins = new Set(db.users.filter(isAdmin).map(x => x.id));
  const z = () => ({ tickets: 0, collectedUSD: 0, commissionUSD: 0, organizersShareUSD: 0 });
  const online = z(), cash = z(), test = z();
  for (const p of db.passes) {
    if (p.status === 'cancelled' || isNoSale(p)) continue;
    const bucket = p.onlineSale ? (p.testPayment ? test : online) : soldByAdmin(p, admins) && !p.testPayment ? cash : null;
    if (!bucket) continue;
    bucket.tickets++; bucket.collectedUSD += p.pricePaidUSD || 0; bucket.commissionUSD += p.platformFeeUSD || 0; bucket.organizersShareUSD += p.netOrganizerUSD || 0;
  }
  let paidOutUSD = 0, inProgressUSD = 0, inProgress = 0;
  for (const p of db.payouts) {
    if (p.status === 'completed') paidOutUSD += p.amountUSD;
    else if (PAYOUT_OPEN.has(p.status)) { inProgressUSD += p.amountUSD; inProgress++; }
  }
  // 2.10.2 : un retour de commission (compte 2 → compte 1, après une annulation) se déduit des commissions virées.
  const commissionTransferredUSD = (db.transfers || []).reduce((n, t) => n + (t.kind === 'commission' ? t.amountUSD : t.kind === 'commission_return' ? -t.amountUSD : 0), 0);
  const cashDepositedUSD = (db.transfers || []).filter(t => t.kind === 'deposit').reduce((n, t) => n + t.amountUSD, 0);
  const commissionUSD = online.commissionUSD + cash.commissionUSD;
  // 2.10.0 : argent reçu pour des commandes sans billet (complet, montant ou devise différents) : dû aux clients.
  let refundDueUSD = 0, refundDue = 0, refundedUSD = 0;
  for (const o of unwrap(db.orders || [])) {
    if (o.testMode) continue;
    if (o.status === 'refund_required') { refundDueUSD += Number(o.totalUSD) || 0; refundDue++; }
    else if (o.status === 'refunded') refundedUSD += Number(o.totalUSD) || 0;
  }
  // 2.10.1 : ventes au guichet de l'administration d'un événement annulé.
  for (const r of guichetRefunds(db)) {
    if (r.status === 'refund_required') { refundDueUSD += r.totalUSD; refundDue++; } else refundedUSD += r.totalUSD;
  }
  const r2 = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, k.endsWith('USD') ? round2(v) : v]));
  return {
    online: r2(online), cash: r2(cash), test: r2(test),
    ...r2({
      collectedUSD: online.collectedUSD + cash.collectedUSD, commissionUSD,
      organizersShareUSD: online.organizersShareUSD + cash.organizersShareUSD,
      paidOutUSD, inProgressUSD, commissionTransferredUSD, commissionToTransferUSD: Math.max(0, commissionUSD - commissionTransferredUSD),
      // Commissions déjà virées sur des billets annulés depuis : à ramener du compte 2 vers le compte 1 pour rembourser.
      commissionToReturnUSD: Math.max(0, commissionTransferredUSD - commissionUSD),
      // Solde ATTENDU sur le compte d'encaissement, une fois toutes les espèces du guichet déposées :
      // encaissé − reversé − commissions virées, + argent reçu pour des commandes à rembourser, pas encore rendu.
      expectedCollectionBalanceUSD: online.collectedUSD + cash.collectedUSD - paidOutUSD - commissionTransferredUSD + refundDueUSD,
      // 3.10.92 — Solde RÉEL attendu aujourd'hui (seules les espèces réellement déposées y comptent) : c'est lui
      // qu'il faut rapprocher du relevé Mobile Money ; l'écart avec le précédent = espèces encore à déposer.
      realCollectionBalanceUSD: online.collectedUSD + Math.min(cashDepositedUSD, cash.collectedUSD) - paidOutUSD - commissionTransferredUSD + refundDueUSD,
      refundDueUSD, refundedUSD,
      owedToOrganizersUSD: online.organizersShareUSD + cash.organizersShareUSD - paidOutUSD,
      cashDepositedUSD, cashNotDepositedUSD: Math.max(0, cash.collectedUSD - cashDepositedUSD),
    }),
    inProgress, refundDue,
    accounts: { collection: accountLabel(momoCollection(db.settings)), commission: accountLabel(momoCommission(db.settings)) },
    momo: momoStatus(db.settings),
  };
}

/**
 * Sommes dues par événement (2.7.0) : ce que Ticket Nde Biso doit à chaque organisateur ou partenaire.
 *   en ligne        billets payés en ligne (paiements réels), arrivés sur le compte d'encaissement ;
 *   guichet admin   billets vendus par l'administration (espèces à déposer sur le compte d'encaissement) ;
 *   au portique     billets de ces deux sources déjà validés à l'entrée (l'événement a bien eu lieu) ;
 *   reste dû        part nette − reversements payés − reversements en cours de validation.
 * Les ventes faites par l'organisateur lui-même (espèces qu'il garde) ne sont pas dues : affichées pour info.
 */
export function duesOf(db, eventIds = null) {
  const admins = new Set(db.users.filter(isAdmin).map(x => x.id));
  const events = eventIds ? db.events.filter(e => eventIds.has(e.id)) : db.events;
  const byEvent = new Map(events.map(e => [e.id, {
    eventId: e.id, code: e.code, title: e.title, eventDate: e.eventDate, organizerName: e.organizerName, ownerId: e.ownerId, status: e.status,
    commissionRatePercent: e.commissionRatePercent,
    // 2.8.0 : clôture (fin signalée par l'auteur, puis événement déclaré clos par l'administrateur)
    endSignaledAt: e.endSignaled?.at, endSignaledBy: e.endSignaled?.by, closedAt: e.closed?.at, closedBy: e.closed?.by,
    needsAuthorSignal: hasAuthorAccount(db, e), payoutOpen: payoutClosureProblem(db, e) === null,
    online: { tickets: 0, grossUSD: 0, commissionUSD: 0, netUSD: 0 },
    adminCash: { tickets: 0, grossUSD: 0, commissionUSD: 0, netUSD: 0 },
    organizerSales: { tickets: 0, grossUSD: 0 },
    validated: { tickets: 0, netUSD: 0 },
    paidOutUSD: 0, inProgressUSD: 0, inProgress: 0, cashDepositedUSD: 0,
  }]));
  for (const p of db.passes) {
    const d = byEvent.get(p.eventId);
    if (!d || p.status === 'cancelled' || p.testPayment) continue;
    const platform = p.onlineSale ? d.online : !isNoSale(p) && soldByAdmin(p, admins) ? d.adminCash : null;
    if (!platform) {
      if (!isNoSale(p)) { d.organizerSales.tickets++; d.organizerSales.grossUSD += p.pricePaidUSD || 0; }
      continue;
    }
    platform.tickets++; platform.grossUSD += p.pricePaidUSD || 0; platform.commissionUSD += p.platformFeeUSD || 0; platform.netUSD += p.netOrganizerUSD || 0;
    if (p.checkedInAt) { d.validated.tickets++; d.validated.netUSD += p.netOrganizerUSD || 0; }
  }
  for (const p of db.payouts) {
    const d = byEvent.get(p.eventId);
    if (!d) continue;
    if (p.status === 'completed') d.paidOutUSD += p.amountUSD;
    else if (PAYOUT_OPEN.has(p.status)) { d.inProgressUSD += p.amountUSD; d.inProgress++; }
  }
  for (const t of db.transfers || []) if (t.kind === 'deposit' && byEvent.has(t.eventId)) byEvent.get(t.eventId).cashDepositedUSD += t.amountUSD;
  const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
  const rows = [...byEvent.values()].map(d => {
    for (const k of ['online', 'adminCash', 'organizerSales', 'validated']) for (const f of Object.keys(d[k])) if (f.endsWith('USD')) d[k][f] = r2(d[k][f]);
    const netUSD = r2(d.online.netUSD + d.adminCash.netUSD);
    return {
      ...d, paidOutUSD: r2(d.paidOutUSD), inProgressUSD: r2(d.inProgressUSD), cashDepositedUSD: r2(d.cashDepositedUSD),
      netUSD, remainingUSD: r2(netUSD - d.paidOutUSD - d.inProgressUSD),
      // Espèces du guichet de l'administration pas encore versées sur le compte d'encaissement (à contrôler avant de payer).
      cashNotDepositedUSD: r2(Math.max(0, d.adminCash.grossUSD - d.cashDepositedUSD)),
    };
  }).filter(d => d.netUSD > 0 || d.paidOutUSD > 0 || d.inProgressUSD > 0 || d.organizerSales.tickets > 0)
    .sort((a, b) => b.remainingUSD - a.remainingUSD || String(b.eventDate).localeCompare(String(a.eventDate)));
  const sum = f => r2(rows.reduce((n, d) => n + f(d), 0));
  return {
    events: rows,
    totals: {
      netUSD: sum(d => d.netUSD), validatedNetUSD: sum(d => d.validated.netUSD), paidOutUSD: sum(d => d.paidOutUSD),
      inProgressUSD: sum(d => d.inProgressUSD), remainingUSD: sum(d => d.remainingUSD), cashNotDepositedUSD: sum(d => d.cashNotDepositedUSD),
    },
  };
}

// ---------------------------------------------------------------------------
// Analyse prédictive et objectifs (2.9.0) : tableau du Chef d'entreprise
// ---------------------------------------------------------------------------
/**
 * Chiffres agrégés seulement (aucune donnée d'acheteur) : ventes par mois, rythme actuel, projection de fin de
 * période, prévision des trois prochains mois (régression linéaire sur les six derniers mois complets) et
 * remplissage prévu de chaque événement à venir (vitesse de vente des sept derniers jours).
 */
export const OBJECTIVE_METRICS = ['grossUSD', 'commissionUSD', 'tickets', 'events', 'organizers'];
export const OBJECTIVE_PERIODS = ['month', 'quarter', 'year'];
const KIN_OFFSET = 3600_000; // Kinshasa : UTC+1, sans heure d'été
const DAY_MS = 86400_000;
const kin = t => new Date(t + KIN_OFFSET);
const monthKey = t => { const d = kin(t); return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`; };
function periodBounds(period, now) {
  const d = kin(now); const y = d.getUTCFullYear(); const m = d.getUTCMonth();
  const startM = period === 'month' ? m : period === 'quarter' ? m - (m % 3) : 0;
  const len = period === 'month' ? 1 : period === 'quarter' ? 3 : 12;
  const start = Date.UTC(y, startM, 1) - KIN_OFFSET;
  const end = Date.UTC(y, startM + len, 1) - KIN_OFFSET;
  return { start, end };
}
/** Régression linéaire y = a + b·x ; renvoie aussi l'écart type des résidus. */
function linearFit(ys) {
  const n = ys.length; if (n < 2) return { a: ys[0] || 0, b: 0, sd: 0 };
  const mx = (n - 1) / 2; const my = ys.reduce((s, v) => s + v, 0) / n;
  let sxy = 0, sxx = 0; ys.forEach((v, i) => { sxy += (i - mx) * (v - my); sxx += (i - mx) ** 2; });
  const b = sxx ? sxy / sxx : 0; const a = my - b * mx;
  const sd = Math.sqrt(ys.reduce((s, v, i) => s + (v - (a + b * i)) ** 2, 0) / Math.max(1, n - 2));
  return { a, b, sd };
}
export function analyticsOf(db, now = Date.now()) {
  const r2 = x => Math.round((x + Number.EPSILON) * 100) / 100;
  const sales = db.passes.filter(p => p.status !== 'cancelled' && !p.testPayment && !isNoSale(p) && p.purchasedAt);
  const evById = new Map(db.events.map(e => [e.id, e]));
  // 12 derniers mois (mois en cours compris)
  const months = [];
  { const d = kin(now); for (let i = 11; i >= 0; i--) { const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - i, 1); const k = new Date(t); months.push({ key: `${k.getUTCFullYear()}-${String(k.getUTCMonth() + 1).padStart(2, '0')}`, tickets: 0, grossUSD: 0, commissionUSD: 0, events: 0, organizers: 0 }); } }
  const mIdx = new Map(months.map((m, i) => [m.key, i]));
  const orgByMonth = months.map(() => new Set());
  const sum = (from, to) => {
    const out = { grossUSD: 0, commissionUSD: 0, tickets: 0, events: 0, organizers: 0 }; const orgs = new Set();
    for (const p of sales) { const t = Date.parse(p.purchasedAt); if (t >= from && t < to) { out.tickets++; out.grossUSD += p.pricePaidUSD || 0; out.commissionUSD += p.platformFeeUSD || 0; const o = evById.get(p.eventId)?.ownerId; if (o) orgs.add(o); } }
    for (const e of db.events) { const t = Date.parse(e.createdAt); if (t >= from && t < to) out.events++; }
    out.organizers = orgs.size; out.grossUSD = r2(out.grossUSD); out.commissionUSD = r2(out.commissionUSD);
    return out;
  };
  for (const p of sales) {
    const i = mIdx.get(monthKey(Date.parse(p.purchasedAt))); if (i === undefined) continue;
    months[i].tickets++; months[i].grossUSD += p.pricePaidUSD || 0; months[i].commissionUSD += p.platformFeeUSD || 0;
    const o = evById.get(p.eventId)?.ownerId; if (o) orgByMonth[i].add(o);
  }
  for (const e of db.events) { const i = mIdx.get(monthKey(Date.parse(e.createdAt))); if (i !== undefined) months[i].events++; }
  months.forEach((m, i) => { m.grossUSD = r2(m.grossUSD); m.commissionUSD = r2(m.commissionUSD); m.organizers = orgByMonth[i].size; });
  // Prévision : six derniers mois complets (hors mois en cours), à partir du premier mois avec des ventes.
  const complete = months.slice(0, 11);
  const firstActive = complete.findIndex(m => m.tickets > 0);
  const hist = firstActive < 0 ? [] : complete.slice(Math.max(firstActive, complete.length - 6));
  const forecast = [];
  const fits = {};
  for (const k of ['grossUSD', 'commissionUSD', 'tickets']) fits[k] = linearFit(hist.map(m => m[k]));
  { const d = kin(now); for (let i = 1; i <= 3; i++) { const t = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + i, 1)); const x = hist.length + i; // le mois en cours occupe la position hist.length
    const row = { key: `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, '0')}` };
    for (const k of ['grossUSD', 'commissionUSD', 'tickets']) { const f = fits[k]; const v = Math.max(0, f.a + f.b * x); row[k] = k === 'tickets' ? Math.round(v) : r2(v); row[`${k}Low`] = k === 'tickets' ? Math.max(0, Math.round(v - f.sd)) : r2(Math.max(0, v - f.sd)); row[`${k}High`] = k === 'tickets' ? Math.round(v + f.sd) : r2(v + f.sd); }
    forecast.push(row); } }
  const reliable = hist.length >= 3;
  // Rythme des 30 derniers jours
  const last30 = sum(now - 30 * DAY_MS, now);
  const periods = {};
  for (const period of OBJECTIVE_PERIODS) {
    const { start, end } = periodBounds(period, now);
    const actual = sum(start, now);
    const elapsed = Math.max(1, (now - start) / DAY_MS); const remaining = Math.max(0, (end - now) / DAY_MS); const total = (end - start) / DAY_MS;
    const projected = {};
    for (const k of OBJECTIVE_METRICS) {
      if (k === 'organizers') { projected[k] = Math.max(actual[k], last30[k]); continue; }
      // Rythme quotidien : moyenne des 30 derniers jours, mêlée à la tendance des mois passés si elle est fiable.
      let daily = last30[k] / 30;
      if (reliable && fits[k]) daily = 0.5 * daily + 0.5 * Math.max(0, fits[k].a + fits[k].b * hist.length) / 30;
      const v = actual[k] + daily * remaining;
      projected[k] = k === 'tickets' || k === 'events' ? Math.round(v) : r2(v);
    }
    const target = db.settings.objectives?.[period] || {};
    periods[period] = { start: new Date(start).toISOString(), end: new Date(end).toISOString(), elapsedDays: r2(elapsed), remainingDays: r2(remaining), totalDays: r2(total), actual, projected, target };
  }
  // Remplissage prévu des événements à venir
  const events = db.events.filter(e => !e.closed && e.status !== 'completed' && Date.parse(e.eventDate) > now).map(e => {
    const cap = (e.tiers || []).reduce((s, t) => s + (t.capacity || 0), 0);
    const sold = (e.tiers || []).reduce((s, t) => s + (t.sold || 0), 0);
    const recent = sales.filter(p => p.eventId === e.id && Date.parse(p.purchasedAt) > now - 7 * DAY_MS).length;
    const velocity = recent / 7; const daysLeft = Math.max(0, (Date.parse(e.eventDate) - now) / DAY_MS);
    const projectedSold = Math.min(cap, Math.round(sold + velocity * daysLeft));
    const fill = cap ? projectedSold / cap : 0;
    return { eventId: e.id, code: e.code, title: e.title, eventDate: e.eventDate, organizerName: e.organizerName, sold, capacity: cap, velocityPerDay: r2(velocity), daysLeft: r2(daysLeft), projectedSold, projectedFillPercent: Math.round(fill * 100), risk: fill < 0.3 ? 'high' : fill < 0.6 ? 'medium' : 'low' };
  }).sort((a, b) => Date.parse(a.eventDate) - Date.parse(b.eventDate));
  return { generatedAt: new Date(now).toISOString(), months, forecast, reliable, historyMonths: hist.length, last30, periods, events, objectives: db.settings.objectives || {} };
}

/** Objectifs fixés par le Chef d'entreprise (par mois, trimestre, année). */
export function setObjectives(db, u, input = {}) {
  requireRole(u, 'ceo');
  if (u.teamPending) throw new HttpError(403, 'Compte d\'équipe à confirmer par un autre membre.');
  const period = OBJECTIVE_PERIODS.includes(input.period) ? input.period : null;
  if (!period) throw new HttpError(400, 'Période invalide (mois, trimestre ou année).');
  const targets = {};
  for (const k of OBJECTIVE_METRICS) {
    const v = input.targets?.[k];
    if (v === undefined || v === null || v === '') continue;
    const n = Number(String(v).replace(',', '.'));
    if (!Number.isFinite(n) || n < 0 || n > 1e9) throw new HttpError(400, 'Objectif invalide : nombre positif attendu.');
    targets[k] = k === 'tickets' || k === 'events' || k === 'organizers' ? Math.round(n) : Math.round(n * 100) / 100;
  }
  db.settings.objectives = { ...(db.settings.objectives || {}), [period]: { ...targets, updatedAt: nowIso(), updatedBy: u.name } };
  audit(db, u, 'Objectifs fixés', `${period} : ${Object.entries(targets).map(([k, v]) => `${k}=${v}`).join(', ') || 'effacés'}`);
  return db.settings.objectives;
}

/** Admin financier : versement (Mobile Money) des espèces encaissées au guichet de l'administration pour un événement. */
export function recordCashDeposit(db, u, input = {}) {
  requireRole(u, 'finance');
  if (u.teamPending) throw new HttpError(403, 'Compte d\'équipe à confirmer par un autre membre.');
  requireMomoConfigured(db);
  const ev = findEvent(db, str(input.eventId, 80));
  const amount = round2(num(input.amountUSD));
  if (!(amount > 0) || !/^\d{1,9}(\.\d{1,2})?$/.test(String(input.amountUSD ?? '').replace(',', '.'))) throw new HttpError(400, 'Montant invalide.');
  const due = duesOf(db, new Set([ev.id])).events[0]?.cashNotDepositedUSD || 0;
  if (amount > due) throw new HttpError(409, `Montant supérieur aux espèces du guichet restant à déposer pour cet événement (${due} $).`);
  const reference = str(input.reference, 80).replace(/[<>]/g, '');
  if (reference.length < 3) throw new HttpError(400, 'Référence du transfert Mobile Money (versement des espèces) obligatoire.');
  db.transfers ||= [];
  const t = { id: newId('dep'), kind: 'deposit', eventId: ev.id, amountUSD: amount, reference, fromAccount: 'Espèces du guichet (administration)', toAccount: accountLabel(momoCollection(db.settings)) || 'Compte d\'encaissement', at: nowIso(), by: u.name, byId: u.id };
  sealRecord('transfers', t);
  db.transfers.unshift(t);
  audit(db, u, 'Dépôt des espèces du guichet', `${ev.code} — ${amount} $ — ${reference}`);
  return t;
}

/** Admin financier : virement des commissions du compte d'encaissement vers le compte des commissions. */
export function recordCommissionTransfer(db, u, input = {}) {
  requireRole(u, 'finance');
  if (u.teamPending) throw new HttpError(403, 'Compte d\'équipe à confirmer par un autre membre.');
  requireTeam(db);
  requireMomoConfigured(db);
  const accounts = { collection: momoCollection(db.settings), commission: momoCommission(db.settings) };
  const amount = round2(num(input.amountUSD));
  if (!(amount > 0) || !/^\d{1,9}(\.\d{1,2})?$/.test(String(input.amountUSD ?? '').replace(',', '.'))) throw new HttpError(400, 'Montant invalide.');
  const back = input.direction === 'return';
  const tr = treasuryOf(db);
  const due = back ? tr.commissionToReturnUSD : tr.commissionToTransferUSD;
  if (amount > due) throw new HttpError(409, back ? `Montant supérieur aux commissions à ramener sur le compte d'encaissement (${due} $).` : `Montant supérieur aux commissions restant à virer (${due} $).`);
  const reference = str(input.reference, 80).replace(/[<>]/g, '');
  if (reference.length < 3) throw new HttpError(400, 'Référence du transfert Mobile Money obligatoire.');
  db.transfers ||= [];
  const t = {
    id: newId('vir'), kind: back ? 'commission_return' : 'commission', amountUSD: amount, reference,
    fromAccount: accountLabel(back ? accounts.commission : accounts.collection), toAccount: accountLabel(back ? accounts.collection : accounts.commission),
    at: nowIso(), by: u.name, byId: u.id, note: str(input.note, 200).replace(/[<>]/g, '') || undefined,
  };
  sealRecord('transfers', t);
  db.transfers.unshift(t);
  audit(db, u, back ? 'Retour de commissions (annulation)' : 'Virement des commissions', `${amount} $ — ${reference} — ${t.fromAccount} → ${t.toAccount}`);
  return t;
}

// ---------------------------------------------------------------------------
// Paramètres
// ---------------------------------------------------------------------------
/**
 * 3.10.92 — Paiement de publication d'un événement d'hôte (3 $ par défaut) : l'Administrateur ou le Chef d'entreprise
 * l'active ou le désactive, en début ou en fin de trimestre (rappel dans l'application). Chaque décision est journalisée
 * (qui, quand, trimestre, motif) et l'historique garde les 20 dernières. Le montant réglé est conservé quand il est désactivé.
 * Body : { enabled: boolean, amountUSD?: nombre (0 à 50), reason?: texte }.
 */
export function setPublishFee(db, u, body = {}) {
  requireRole(u, 'admin', 'ceo');
  if (u.teamPending) throw new HttpError(403, 'Compte d\'équipe à confirmer par un autre membre.');
  if (typeof body.enabled !== 'boolean') throw new HttpError(400, 'Indiquez si le paiement de publication est activé (true) ou désactivé (false).');
  const reason = str(body.reason, 200);
  const before = publishFeeStatus(db.settings);
  let amount = before.amountUSD;
  if (body.amountUSD !== undefined) {
    const c = cleanInvitationPricing({ eventPublishFeeUSD: body.amountUSD }, db.settings, m => { throw new HttpError(400, m); });
    amount = c.eventPublishFeeUSD;
  }
  // Sans changement : accepté seulement pour confirmer l'état en début ou en fin de trimestre (ce qui lève le rappel) ; sinon 409.
  const unchanged = body.enabled === before.enabled && amount === before.amountUSD;
  if (unchanged && !before.dueNow) throw new HttpError(409, `Aucun changement : le paiement de publication est déjà ${before.enabled ? `activé (${amount} $)` : 'désactivé'}.`);
  if (body.enabled && amount <= 0) throw new HttpError(400, 'Pour activer le paiement de publication, le montant doit être supérieur à 0 $ (0 revient à la gratuité : désactivez-le plutôt).');
  const qi = quarterInfo();
  const decision = { enabled: body.enabled, amountUSD: amount, at: nowIso(), by: u.name, byId: u.id, byRole: u.role, quarter: qi.label, ...(unchanged ? { confirmed: true } : {}), ...(qi.windowKind ? { window: qi.windowKind } : { outsideWindow: true }), ...(reason ? { reason } : {}) };
  db.settings.eventPublishFeeEnabled = body.enabled;
  db.settings.eventPublishFeeUSD = amount;
  db.settings.publishFeeDecision = decision;
  db.settings.publishFeeHistory = [decision, ...(Array.isArray(db.settings.publishFeeHistory) ? db.settings.publishFeeHistory : [])].slice(0, 20);
  audit(db, u, unchanged ? (body.enabled ? 'Paiement de publication maintenu activé' : 'Paiement de publication maintenu désactivé') : body.enabled ? 'Paiement de publication activé' : 'Paiement de publication désactivé',
    `${amount} $ — ${qi.label}${qi.windowKind ? ` (${qi.windowKind} de trimestre)` : ' (hors fenêtre de début ou de fin de trimestre)'}${reason ? ` — ${reason}` : ''}`);
  return publishFeeStatus(db.settings);
}

export function updateSettings(db, u, body) {
  requireRole(u, 'admin');
  // Tout est validé sur une copie, puis appliqué d'un coup (pas de réglage à moitié enregistré).
  const s = JSON.parse(JSON.stringify(db.settings));
  if (body.organizationName !== undefined) s.organizationName = str(body.organizationName, 120);
  if (body.brandName !== undefined) s.brandName = str(body.brandName, 60) || BRAND_DEFAULTS.brandName;
  if (body.logoText !== undefined) s.logoText = str(body.logoText, 4).toUpperCase() || BRAND_DEFAULTS.logoText;
  if (body.homeTitle !== undefined) s.homeTitle = str(body.homeTitle, 120) || BRAND_DEFAULTS.homeTitle;
  if (body.homeSubtitle !== undefined) s.homeSubtitle = str(body.homeSubtitle, 400);
  if (body.footerText !== undefined) s.footerText = str(body.footerText, 200);
  if (body.showVisitorCounter !== undefined) s.showVisitorCounter = body.showVisitorCounter !== false;
  if (body.phone !== undefined) s.phone = str(body.phone, 40);
  // Coordonnées affichées sur le site public (onglet Contact, pied de page).
  if (body.contactEmail !== undefined) {
    s.contactEmail = str(body.contactEmail, 120);
    if (s.contactEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.contactEmail)) throw new HttpError(400, 'Adresse e-mail de contact invalide.');
  }
  if (body.contactAddress !== undefined) s.contactAddress = str(body.contactAddress, 200);
  if (body.whatsapp !== undefined) s.whatsapp = str(body.whatsapp, 40);
  if (body.contactHours !== undefined) s.contactHours = str(body.contactHours, 120);
  // Grille tarifaire (onglet Tarifs) : pourcentage et description de chaque formule.
  if (Array.isArray(body.plans)) {
    s.plans = DEFAULT_PLANS.map(p => {
      const c = body.plans.find(x => x && x.id === p.id);
      if (!c) return (s.plans || []).find(x => x.id === p.id) || { id: p.id };
      const percent = num(c.percent);
      if (!(percent >= 0 && percent <= 50)) throw new HttpError(400, `Commission de la formule ${p.name} : entre 0 et 50 %.`);
      return { id: p.id, percent: round2(percent), description: str(c.description, 500) || undefined };
    });
  }
  if (Array.isArray(body.partnerLevels)) {
    s.partnerLevels = DEFAULT_PARTNER_LEVELS.map(l => {
      const c = body.partnerLevels.find(x => x && x.name === l.name);
      const percent = c ? num(c.percent) : l.percent;
      if (!(percent >= 0 && percent <= 50)) throw new HttpError(400, `Commission du niveau ${l.name} : entre 0 et 50 %.`);
      return { name: l.name, percent: round2(percent) };
    });
  }
  if (body.defaultCommissionPercent !== undefined) {
    const c = num(body.defaultCommissionPercent);
    if (!(c >= 0 && c <= 50)) throw new HttpError(400, 'Commission entre 0 et 50 %.');
    s.defaultCommissionPercent = c;
  }
  if (body.maxDiscountPercent !== undefined) {
    const c = num(body.maxDiscountPercent);
    if (!(c >= 0 && c <= 100)) throw new HttpError(400, 'Remise maximale entre 0 et 100 %.');
    s.maxDiscountPercent = c;
  }
  // 2.13.0 : part de la capacité qu'un organisateur peut inviter gratuitement.
  if (body.maxInvitationPercent !== undefined) {
    const c = num(body.maxInvitationPercent);
    if (!(c >= 0 && c <= 50)) throw new HttpError(400, 'Invitations maximales entre 0 et 50 % de la capacité.');
    s.maxInvitationPercent = c;
  }
  if (Array.isArray(body.gates)) s.gates = body.gates.map(g => str(g, 40)).filter(Boolean).slice(0, 30);
  if (Array.isArray(body.promoCodes)) {
    s.promoCodes = body.promoCodes.slice(0, 100).map(p => {
      const code = str(p.code, 30).toUpperCase().replace(/\s+/g, '');
      const percent = num(p.percent);
      if (!code || !(percent > 0 && percent <= 100)) throw new HttpError(400, `Code promo invalide : ${code || '(vide)'}.`);
      return { code, percent, active: p.active !== false, online: p.online === true };
    });
  }
  if (body.rates && typeof body.rates === 'object') {
    const r = { USD: 1 };
    // 2.12.0 : bornes réalistes (une faute de frappe ou un taux absurde donnerait un montant faux envoyé à l'agrégateur).
    const BOUNDS = { CDF: [500, 20000], XOF: [300, 1500], EUR: [0.2, 3] };
    for (const k of ['CDF', 'XOF', 'EUR']) {
      const v = num(body.rates[k]);
      if (!(v > 0)) throw new HttpError(400, `Taux ${k} invalide.`);
      if (!(v >= BOUNDS[k][0] && v <= BOUNDS[k][1])) throw new HttpError(400, `Taux ${k} : entre ${BOUNDS[k][0]} et ${BOUNDS[k][1]} pour 1 $ (vérifiez la saisie).`);
      r[k] = v;
    }
    s.rates = r;
    s.ratesUpdatedAt = nowIso();
  }
  // 3.0.8 : prix des invitations des hôtes (prix de base et paliers dégressifs par commande).
  if (body.invitationPriceUSD !== undefined || body.invitationTiers !== undefined || body.eventPublishFeeUSD !== undefined) {
    const c = cleanInvitationPricing(body, s, m => { throw new HttpError(400, m); });
    s.invitationPriceUSD = c.invitationPriceUSD; s.invitationTiers = c.invitationTiers; s.eventPublishFeeUSD = c.eventPublishFeeUSD;
  }
  if (body.require2fa !== undefined) s.require2fa = body.require2fa === true;
  if (body.orgDocsRequired !== undefined) s.orgDocsRequired = body.orgDocsRequired === true; // 3.10.93 : pièces justificatives obligatoires avant validation d'un compte organisateur
  if (body.payoutBeforeEventPercent !== undefined) {
    const v = num(body.payoutBeforeEventPercent);
    if (!(v >= 0 && v <= 100)) throw new HttpError(400, 'Part reversable avant l\'événement : entre 0 et 100 %.');
    s.payoutBeforeEventPercent = v;
  }
  if (body.salesCutoffMinutes !== undefined) {
    const v = Math.round(num(body.salesCutoffMinutes));
    if (!(v >= 0 && v <= 720)) throw new HttpError(400, 'Fermeture de la vente en ligne : entre 0 et 720 minutes après l\'heure de début.');
    s.salesCutoffMinutes = v;
  }
  if (body.autoCloseGraceHours !== undefined) {
    const v = num(body.autoCloseGraceHours);
    if (!(v >= 0 && v <= 72)) throw new HttpError(400, 'Délai de clôture automatique : entre 0 et 72 heures après la fin de l\'événement.');
    s.autoCloseGraceHours = v;
  }
  if (body.retentionMonths !== undefined) {
    const r = Math.round(num(body.retentionMonths));
    if (!(r === 0 || (r >= 6 && r <= 120))) throw new HttpError(400, 'Conservation des données personnelles : 0 (illimitée) ou entre 6 et 120 mois.');
    s.retentionMonths = r;
  }
  if (body.backup && typeof body.backup === 'object') {
    const b = { ...(s.backup || {}) };
    if (body.backup.enabled !== undefined) b.enabled = body.backup.enabled !== false;
    if (body.backup.intervalHours !== undefined) {
      const h = num(body.backup.intervalHours);
      if (!(h >= 1 && h <= 168)) throw new HttpError(400, 'Fréquence des sauvegardes : entre 1 et 168 heures.');
      b.intervalHours = h;
    }
    if (body.backup.keep !== undefined) {
      const k = Math.round(num(body.backup.keep));
      if (!(k >= 1 && k <= 365)) throw new HttpError(400, 'Nombre de sauvegardes conservées : entre 1 et 365.');
      b.keep = k;
    }
    s.backup = b;
  }
  // Adresse du service financier : demandes de reversement et demandes de modification.
  if (body.financeEmail !== undefined) {
    s.financeEmail = str(body.financeEmail, 120);
    if (s.financeEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(s.financeEmail)) throw new HttpError(400, 'Adresse e-mail du service financier invalide.');
  }
  db.settings = s;
  audit(db, u, 'Paramètres modifiés', Object.keys(body).join(', '));
  return s;
}

// ---------------------------------------------------------------------------
// Vie privée : consentement, export des données d'un client, suppression (anonymisation), durée de conservation
// ---------------------------------------------------------------------------
/** Version de la politique de confidentialité acceptée à l'inscription (page /confidentialite). */
export const PRIVACY_VERSION = '2026-10';
export const DEFAULT_RETENTION_MONTHS = 24;
export const ANON = 'Anonyme';

/** Toutes les données personnelles d'un compte (droit d'accès et de portabilité), au format JSON. */
export function exportPersonalData(db, u) {
  const own = db.passes.filter(p => p.buyerUserId === u.id);
  return {
    exportedAt: nowIso(),
    privacyPolicyVersion: PRIVACY_VERSION,
    account: (({ id, name, login, phone, email, role, createdAt, lastLoginAt, consentAt, privacyVersion, totpEnabled, organizationName, payoutInfo, contractVersion, contractAcceptedAt }) =>
      ({ id, name, login, phone, email, role, createdAt, lastLoginAt, consentAt, privacyVersion, totpEnabled: !!totpEnabled, organizationName, payoutInfo, contractVersion, contractAcceptedAt }))(u),
    orders: (db.orders || []).filter(o => o.userId === u.id).map(({ paymentAction, ...o }) => o),
    passes: own.map(p => ({
      passCode: p.passCode, eventTitle: p.eventTitle, eventDate: p.eventDate, venue: p.venue, tierName: p.tierName,
      holderName: p.holderName, holderPhone: p.holderPhone, status: p.status, checkedInAt: p.checkedInAt || null,
      pricePaidUSD: p.pricePaidUSD, transactionReference: p.transactionReference, createdAt: p.createdAt,
    })),
    sessions: db.sessions.filter(s => s.userId === u.id).map(s => ({ createdAt: s.createdAt ? new Date(s.createdAt).toISOString() : null, lastSeenAt: s.lastSeen ? new Date(s.lastSeen).toISOString() : null })),
  };
}

/** Efface les données d'identification d'un client (droit à l'effacement). Les montants restent (comptabilité). */
export function anonymizeClient(db, u, reason = 'demande du client') {
  if (u.role !== CLIENT) throw new HttpError(403, 'Seuls les comptes clients se suppriment eux-mêmes ; pour le personnel, voyez l\'administrateur.');
  anonymizeClients(db, [u], reason, { cleanAudit: true });
  return u;
}

/** Anonymisation de plusieurs clients en un seul passage sur les données (rapide même sur une grosse base). */
function anonymizeClients(db, users, reason, { cleanAudit }) {
  if (!users.length) return;
  const label = 'Client supprimé';
  const ids = new Set(users.map(u => u.id));
  for (const o of db.orders || []) {
    if (!ids.has(o.userId)) continue;
    Object.assign(o, { userName: label, userPhone: '', payPhone: o.payPhone ? '••••' : o.payPhone, holderNames: (o.holderNames || []).map(() => ANON) });
  }
  const passIds = new Set();
  const passCodes = new Set();
  for (const p of db.passes) {
    if (!ids.has(p.buyerUserId)) continue;
    passIds.add(p.id);
    passCodes.add(p.passCode);
    Object.assign(p, { holderName: ANON, holderPhone: '' }); // le billet reste valable (il n'est pas lié au nom)
  }
  // Journal des scans : par l'identifiant du billet, ou par son code (entrées enregistrées avant la v2.2.2).
  if (passIds.size) for (const l of db.logs) if (passIds.has(l.passId) || passCodes.has(l.passCode)) { l.holderName = ANON; l.holderPhone = undefined; }
  const traces = cleanAudit ? users.flatMap(u => [u.name, u.login, u.phone, u.phone?.replace(/^\+/, ''), u.email]).filter(x => x && String(x).length >= 4) : [];
  for (const u of users) {
    for (const purge of CLIENT_PURGERS) purge(db, u.id);
    Object.assign(u, {
      name: label, phone: '', email: undefined, login: `supprime-${u.id}`, active: false,
      passwordHash: `supprime:${crypto.randomBytes(16).toString('hex')}`, deletedAt: nowIso(),
    });
  }
  // Journal d'audit : nom, identifiant (téléphone) et e-mail du client remplacés.
  if (cleanAudit) {
    for (const a of db.audit) {
      if (ids.has(a.userId)) a.userName = label;
      if (traces.some(t => String(a.details).includes(t))) { a.details = traces.reduce((d, t) => d.split(t).join(ANON), String(a.details)); a.anonymized = true; }
    }
  }
  db.sessions = db.sessions.filter(s => !ids.has(s.userId));
  audit(db, null, 'Compte client anonymisé', users.length === 1 ? `${users[0].id} — ${reason}` : `${users.length} comptes — ${reason}`);
}

/**
 * Durée de conservation : passé `retentionMonths` après la date d'un événement, noms et téléphones des
 * acheteurs de cet événement sont anonymisés (billets, commandes, journal des scans) ; les comptes clients
 * sans activité depuis ce délai sont anonymisés aussi. Renvoie le nombre d'éléments traités.
 */
export function applyRetention(db, now = Date.now()) {
  const months = db.settings?.retentionMonths ?? DEFAULT_RETENTION_MONTHS;
  if (!(months > 0)) return 0;
  const cutoff = now - months * 30.44 * 86400_000;
  let n = 0;
  const oldEvents = new Set(db.events.filter(e => !e.personalDataPurgedAt && Date.parse(e.eventDate) < cutoff).map(e => e.id));
  if (oldEvents.size) {
    for (const p of db.passes) if (oldEvents.has(p.eventId) && (p.holderName !== ANON || p.holderPhone)) { Object.assign(p, { holderName: ANON, holderPhone: '' }); n++; }
    for (const l of db.logs) if (oldEvents.has(l.eventId) && l.holderName && l.holderName !== ANON) { l.holderName = ANON; n++; }
    for (const o of db.orders || []) {
      if (!oldEvents.has(o.eventId)) continue;
      Object.assign(o, { userName: ANON, userPhone: '', payPhone: o.payPhone ? '••••' : o.payPhone, holderNames: (o.holderNames || []).map(() => ANON) });
      n++;
    }
    for (const e of db.events) if (oldEvents.has(e.id)) e.personalDataPurgedAt = new Date(now).toISOString();
  }
  const lastOrder = lastOrderByUser(db);
  const dormant = db.users.filter(u => u.role === CLIENT && !u.deletedAt && (lastActivity(u, lastOrder) || Infinity) < cutoff);
  anonymizeClients(db, dormant, `inactif depuis plus de ${months} mois`, { cleanAudit: false });
  n += dormant.length;
  for (const a of db.audit) {
    if (Date.parse(a.at) < cutoff && a.action === 'Vente billets' && !a.anonymized) {
      a.details = String(a.details).split(' — ').map((x, i) => (i === 2 ? ANON : x)).join(' — ');
      a.anonymized = true; n++;
    }
  }
  // Journal d'audit : adresses IP (donnée personnelle) masquées après la même durée.
  const IP_RE = /\b(?:\d{1,3}\.){3}\d{1,3}\b|\b(?:[0-9a-f]{1,4}:){3,7}[0-9a-f]{1,4}\b/gi;
  for (const a of db.audit) {
    if (!a.ipMasked && Date.parse(a.at) < cutoff && IP_RE.test(String(a.details))) {
      IP_RE.lastIndex = 0;
      a.details = String(a.details).replace(IP_RE, 'adresse masquée');
      a.ipMasked = true; n++;
    }
    IP_RE.lastIndex = 0;
    // 2.13.0 : l'adresse enregistrée à part est masquée à la même échéance (la chaîne du journal reste valable).
    if (a.ip && Date.parse(a.at) < cutoff) { a.ip = undefined; a.ipMasked = true; n++; }
  }
  for (const u of db.users) if (u.contractAcceptedIp && Date.parse(u.contractAcceptedAt) < cutoff) { u.contractAcceptedIp = undefined; n++; }
  // Messages du formulaire de contact : supprimés après la même durée.
  const before = (db.messages || []).length;
  if (before) db.messages = db.messages.filter(m => !(Date.parse(m.at) < cutoff));
  n += before - (db.messages || []).length;
  // Conversations du chat : supprimées après la même durée (depuis le dernier message).
  const chatsBefore = (db.chats || []).length;
  if (chatsBefore) db.chats = db.chats.filter(c => !(Date.parse(c.lastAt || c.at) < cutoff));
  n += chatsBefore - (db.chats || []).length;
  if (n) audit(db, null, 'Conservation des données', `${n} élément(s) anonymisé(s) ou supprimé(s) (plus de ${months} mois)`);
  return n;
}

/** Y a-t-il quelque chose à anonymiser ? (lecture seule, pour ne pas écrire inutilement) */
export function retentionDue(db, now = Date.now()) {
  const months = db.settings?.retentionMonths ?? DEFAULT_RETENTION_MONTHS;
  if (!(months > 0)) return false;
  const cutoff = now - months * 30.44 * 86400_000;
  if (db.events.some(e => !e.personalDataPurgedAt && Date.parse(e.eventDate) < cutoff)) return true;
  if (db.audit.some(a => !a.anonymized && a.action === 'Vente billets' && Date.parse(a.at) < cutoff)) return true;
  if (db.audit.some(a => a.ip && Date.parse(a.at) < cutoff)) return true;
  if ((db.messages || []).some(m => Date.parse(m.at) < cutoff)) return true;
  if ((db.chats || []).some(c => Date.parse(c.lastAt || c.at) < cutoff)) return true;
  const lastOrder = lastOrderByUser(db);
  return db.users.some(u => u.role === CLIENT && !u.deletedAt && (lastActivity(u, lastOrder) || Infinity) < cutoff);
}

/** Date de la dernière commande de chaque client (un seul passage sur les commandes). */
function lastOrderByUser(db) {
  const m = new Map();
  for (const o of db.orders || []) {
    const t = Date.parse(o.createdAt) || 0;
    if (t > (m.get(o.userId) || 0)) m.set(o.userId, t);
  }
  return m;
}
const lastActivity = (u, lastOrder) => Math.max(Date.parse(u.lastLoginAt || 0) || 0, Date.parse(u.createdAt || 0) || 0, lastOrder.get(u.id) || 0);

// ---------------------------------------------------------------------------
// Organisateurs inscrits en ligne : contrat, coordonnées de transfert, validation par l'administrateur
// ---------------------------------------------------------------------------
export const PAYOUT_OPERATORS = ['M-Pesa', 'Orange Money', 'Airtel Money', 'Afrimoney'];
/** Coordonnées de transfert lisibles (relevés, demandes de reversement). */
export function payoutLabel(info) {
  if (!info) return '';
  return info.method === 'bank' // anciens comptes (avant 2.11.0)
    ? `${info.bankName} — ${info.accountNumber} — ${info.accountName}`
    : `${info.operator} +${info.accountNumber} — ${info.accountName}`;
}

/** L'organisateur a lu et accepte le contrat de billetterie et l'accord de partenariat (version en vigueur). */
export function acceptDocuments(db, u, body, ip = '') {
  requireRole(u, 'organizer');
  const { version } = documentsOf(db);
  if (body.version !== version) throw new HttpError(409, 'Les documents ont changé entre-temps : relisez la nouvelle version.');
  if (body.contract !== true || body.partnership !== true) throw new HttpError(400, 'Lisez et acceptez le contrat de billetterie et l\'accord de partenariat.');
  Object.assign(u, { contractVersion: version, contractAcceptedAt: nowIso(), contractAcceptedIp: str(ip, 60) || undefined });
  audit(db, u, 'Contrat accepté', `contrat de billetterie et accord de partenariat, version ${version}`);
  return u;
}

/** Coordonnées de transfert de l'organisateur. Toute modification doit être revérifiée par l'administrateur. */
export function setPayoutInfo(db, u, input) {
  requireRole(u, 'organizer');
  const body = filterPayoutInfo(input, PAYOUT_OPERATORS);
  const accountName = str(body.accountName, 120);
  if (accountName.length < 3) throw new HttpError(400, 'Nom du titulaire du compte obligatoire.');
  if (body.method === 'bank') throw new HttpError(400, 'Le compte bancaire n\'est plus accepté : indiquez un compte Mobile Money.');
  if (!PAYOUT_OPERATORS.includes(body.operator)) throw new HttpError(400, 'Opérateur Mobile Money invalide.');
  const number = normalizeMomoNumber(body.accountNumber);
  if (!number) throw new HttpError(400, 'Numéro Mobile Money invalide (ex. 0812345678).');
  const info = { method: 'mobile', operator: body.operator, accountNumber: number, accountName };
  const before = u.payoutInfo ? payoutLabel(u.payoutInfo) : null;
  u.payoutInfo = { ...info, updatedAt: nowIso() }; // verifiedAt effacé : l'administrateur doit revérifier
  audit(db, u, before ? 'Coordonnées de transfert modifiées' : 'Coordonnées de transfert enregistrées', before ? `${before} → ${payoutLabel(info)}` : payoutLabel(info));
  return u;
}

// ---------------------------------------------------------------------------
// Pièces justificatives des établissements (3.10.93) : le coffre chiffré est dans pieces.mjs ; ces deux fonctions
// vivent ici parce que l'état des écrans de validation et la validation d'un compte en dépendent.
// ---------------------------------------------------------------------------
/** Pièces qui prouvent l'existence de l'établissement / l'identité de son représentant (réglage « pièces obligatoires »). */
export const ESTABLISHMENT_KINDS = ['registre', 'idnat', 'nif', 'statuts', 'attestation'];
export const IDENTITY_KINDS = ['identite'];
/** Résumé par compte pour les écrans de validation : nombre de pièces et état (jamais le contenu). */
export function piecesSummary(db) {
  const out = {};
  for (const p of db.pieces || []) {
    const s = (out[p.userId] ||= { n: 0, ok: 0, refused: 0, pending: 0, establishment: false, identity: false });
    s.n++; s[p.review?.status || 'pending']++;
    if (p.review?.status === 'ok') { if (ESTABLISHMENT_KINDS.includes(p.kind)) s.establishment = true; if (IDENTITY_KINDS.includes(p.kind)) s.identity = true; }
  }
  return out;
}
/** Réglage « pièces obligatoires » : sans une pièce d'établissement ET une pièce d'identité jugées conformes, le compte ne peut pas être validé. */
export function assertPiecesForApproval(db, x) {
  if (db.settings?.orgDocsRequired !== true) return;
  const s = piecesSummary(db)[x.id] || {};
  if (!s.establishment || !s.identity) throw new HttpError(409, 'Validation impossible : joignez, et faites juger « conformes » par l\'équipe de validation, au moins une pièce de l\'établissement (RCCM, Id. Nat., NIF, statuts ou agrément) et la pièce d\'identité du représentant (réglage « pièces obligatoires »).');
}

/** Administrateur : valide, suspend ou remet en attente un compte organisateur. */
export function decideOrganizer(db, admin, id, body) {
  requireRole(admin, 'admin');
  if (body.status === 'approved') requireTeam(db);
  const x = db.users.find(y => y.id === id && y.role === 'organizer');
  if (!x) throw new HttpError(404, 'Organisateur introuvable.');
  // Formule (type d'événements → commission) : choisie par l'administrateur, obligatoire pour valider le compte.
  const plans = plansOf(db.settings);
  let plan = null;
  if (body.plan !== undefined) {
    plan = plans.find(p => p.id === body.plan);
    if (!plan) throw new HttpError(400, 'Formule inconnue.');
  }
  const status = body.status === undefined ? organizerStatusOf(x) : body.status;
  if (!['approved', 'suspended', 'pending'].includes(status)) throw new HttpError(400, 'Décision invalide.');
  const reason = str(body.reason, 200);
  if (body.status === 'suspended' && !reason) throw new HttpError(400, 'Motif de la suspension obligatoire.');
  if (status === 'approved' && !plan && !plans.some(p => p.id === x.plan)) throw new HttpError(400, 'Choisissez la formule (commission) de cet organisateur pour valider son compte.');
  if (body.status === 'approved') assertPiecesForApproval(db, x);
  const changes = [];
  if (plan && plan.id !== x.plan) { x.plan = plan.id; changes.push(`formule ${plan.name} (${plan.percent} %)`); }
  if (body.status !== undefined) {
    Object.assign(x, { organizerStatus: status, organizerDecidedAt: nowIso(), organizerDecidedBy: admin.name, organizerReason: reason || undefined });
    changes.unshift(({ approved: 'validé', suspended: 'suspendu', pending: 'en attente' })[status] + (reason ? ` — ${reason}` : ''));
  }
  if (status === 'suspended') db.sessions = db.sessions.filter(s => s.userId !== x.id);
  // Compte validé : les événements préparés en attendant sont publiés, avec la commission de sa formule.
  if (status === 'approved') {
    const p = plans.find(y => y.id === x.plan);
    let n = 0;
    for (const e of db.events) {
      if (e.ownerId !== x.id || e.approval !== 'pending') continue;
      Object.assign(e, { approval: 'approved', plan: p.id, commissionRatePercent: p.percent, approvalDecidedAt: nowIso(), approvalDecidedBy: admin.name });
      n++;
    }
    if (n) changes.push(`${n} événement(s) publié(s)`);
  }
  audit(db, admin, 'Organisateur', `${x.login} → ${changes.join(' · ') || 'inchangé'}`);
  return x;
}

/** Administrateur : coordonnées de transfert vérifiées (appel au titulaire, pièce d'identité…). */
export function verifyPayoutInfo(db, admin, id) {
  // 2.7.0 : séparation des tâches — celui qui paie (Admin financier) vérifie aussi là où part l'argent.
  // L'administrateur de la plateforme ne peut plus valider des coordonnées de transfert.
  requireRole(admin, 'finance');
  if (admin.teamPending) throw new HttpError(403, 'Compte d\'équipe à confirmer par un autre membre.');
  const x = db.users.find(y => y.id === id && y.role === 'organizer');
  if (!x?.payoutInfo) throw new HttpError(404, 'Aucune coordonnée de transfert à vérifier.');
  x.payoutInfo = { ...x.payoutInfo, verifiedAt: nowIso(), verifiedBy: admin.name };
  audit(db, admin, 'Coordonnées de transfert vérifiées', `${x.login} — ${payoutLabel(x.payoutInfo)}`);
  return x;
}

/** Administrateur : valide ou refuse un événement proposé par un organisateur. */
export function decideEvent(db, admin, id, body) {
  requireRole(admin, 'admin');
  const ev = findEvent(db, id);
  if (!['approved', 'rejected', 'pending'].includes(body.decision)) throw new HttpError(400, 'Décision invalide.');
  const reason = str(body.reason, 300);
  if (body.decision === 'rejected' && !reason) throw new HttpError(400, 'Motif du refus obligatoire (il est affiché à l\'organisateur).');
  if (body.decision === 'approved') {
    const owner = db.users.find(x => x.id === ev.ownerId);
    if (owner && organizerStatusOf(owner) !== null && organizerStatusOf(owner) !== 'approved') throw new HttpError(409, 'Validez d\'abord le compte de l\'organisateur (et choisissez sa formule).');
  }
  Object.assign(ev, { approval: body.decision, approvalReason: reason || undefined, approvalDecidedAt: nowIso(), approvalDecidedBy: admin.name });
  audit(db, admin, 'Validation événement', `${ev.code} — ${({ approved: 'validé', rejected: 'refusé', pending: 'en attente' })[body.decision]}${reason ? ` — ${reason}` : ''}`);
  return ev;
}

// ---------------------------------------------------------------------------
// Photo d'un événement (billetterie publique). Stockée à part (collection « media »), jamais dans l'état.
// ---------------------------------------------------------------------------
export const MAX_IMAGE_BYTES = 700 * 1024;
/**
 * Retire d'une photo JPEG les métadonnées (EXIF : position GPS, modèle du téléphone, date ; XMP ; commentaires).
 * Les segments APP1 à APP15 et COM sont supprimés ; l'image elle-même n'est pas modifiée.
 */
export function stripJpegMetadata(buf) {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return buf;
  const parts = [buf.subarray(0, 2)];
  let i = 2;
  while (i + 4 <= buf.length && buf[i] === 0xff) {
    const marker = buf[i + 1];
    if (marker === 0xda) break; // début des données de l'image : le reste est copié tel quel
    const len = buf.readUInt16BE(i + 2);
    if (len < 2 || i + 2 + len > buf.length) return buf; // structure inattendue : on ne touche à rien
    const drop = (marker >= 0xe1 && marker <= 0xef) || marker === 0xfe;
    if (!drop) parts.push(buf.subarray(i, i + 2 + len));
    i += 2 + len;
  }
  parts.push(buf.subarray(i));
  return Buffer.concat(parts);
}
const IMAGE_TYPES = { 'image/jpeg': [0xff, 0xd8, 0xff], 'image/png': [0x89, 0x50, 0x4e, 0x47], 'image/webp': [0x52, 0x49, 0x46, 0x46] };
export function setEventImage(db, u, id, body) {
  const ev = findEvent(db, id);
  notArchived(ev);
  if (!canManageEvent(u, ev)) throw new HttpError(403, 'Seul l\'organisateur de l\'événement ou l\'administrateur peut changer sa photo.');
  db.media ||= [];
  const drop = () => { if (ev.imageId) db.media = db.media.filter(m => m.id !== ev.imageId); };
  if (body.remove === true) { drop(); ev.imageId = undefined; audit(db, u, 'Photo retirée', ev.code); return ev; }
  const img = parseEventImage(body.dataUrl);
  drop();
  attachEventImage(db, ev, img);
  audit(db, u, 'Photo de l\'événement', ev.code);
  return ev;
}

/** Image envoyée en data URL : type autorisé, taille, signature du fichier, métadonnées (GPS…) retirées. */
export function parseEventImage(dataUrl) {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(String(dataUrl || ''));
  if (!m) throw new HttpError(400, 'Image invalide (JPEG, PNG ou WebP).');
  const buf = Buffer.from(m[2], 'base64');
  if (buf.length > MAX_IMAGE_BYTES) throw new HttpError(413, 'Image trop lourde (700 Ko au maximum).');
  const magic = IMAGE_TYPES[m[1]];
  if (!magic.every((b, i) => buf[i] === b)) throw new HttpError(400, 'Le fichier n\'est pas une image valide.');
  return { mime: m[1], clean: m[1] === 'image/jpeg' ? stripJpegMetadata(buf) : buf };
}
/**
 * 2.10.2 : logo de Ticket Nde Biso, ajouté ou retiré par l'administrateur (Administration → Identité). Même contrôle
 * que les photos (type, signature du fichier, métadonnées retirées), 300 Ko au plus ; stocké dans « media » et servi
 * par /api/public/media/:id (nouvel identifiant à chaque changement : pas d'ancien logo gardé en cache).
 */
export const MAX_LOGO_BYTES = 300 * 1024;
export function setBrandLogo(db, u, body = {}) {
  requireRole(u, 'admin');
  db.media ||= [];
  const old = db.settings.logoImageId;
  const drop = () => { if (old) db.media = db.media.filter(m => m.id !== old); };
  if (body.remove === true) {
    drop(); db.settings.logoImageId = undefined;
    audit(db, u, 'Logo retiré', 'retour au sigle');
    return brandOf(db.settings);
  }
  const { mime, clean } = parseEventImage(body.dataUrl);
  if (clean.length > MAX_LOGO_BYTES) throw new HttpError(413, 'Logo trop lourd (300 Ko au maximum) : réduisez-le (par exemple 512 × 512 pixels).');
  drop();
  const media = { id: `img-${crypto.randomBytes(12).toString('hex')}`, mime, data: clean.toString('base64'), size: clean.length, brandLogo: true, createdAt: nowIso() };
  db.media.unshift(media);
  db.settings.logoImageId = media.id;
  audit(db, u, 'Logo de la marque', `${mime} — ${Math.round(clean.length / 1024)} Ko`);
  return brandOf(db.settings);
}
function attachEventImage(db, ev, { mime, clean }) {
  db.media ||= [];
  const media = { id: `img-${crypto.randomBytes(12).toString('hex')}`, mime, data: clean.toString('base64'), size: clean.length, eventId: ev.id, createdAt: nowIso() };
  db.media.unshift(media);
  ev.imageId = media.id;
}

// ---------------------------------------------------------------------------
// Messages du formulaire « Nous contacter » (lus par l'administrateur)
// ---------------------------------------------------------------------------
export const CONTACT_TOPICS = ['Acheter un billet', 'Organiser un événement', 'Partenariat', 'Paiement ou remboursement', 'Autre'];
export function createContactMessage(db, body) {
  const name = str(body.name, 120);
  const email = str(body.email, 120);
  const phone = str(body.phone, 40);
  const message = str(body.message, 2000);
  if (name.length < 2) throw new HttpError(400, 'Indiquez votre nom.');
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, 'Adresse e-mail invalide.');
  if (!email && phone.replace(/\D/g, '').length < 9) throw new HttpError(400, 'Indiquez un e-mail ou un numéro de téléphone pour qu\'on vous réponde.');
  if (message.length < 10) throw new HttpError(400, 'Votre message est trop court.');
  db.messages ||= [];
  const msg = { id: newId('msg'), at: nowIso(), name, email: email || undefined, phone: phone || undefined, topic: CONTACT_TOPICS.includes(body.topic) ? body.topic : 'Autre', message, handled: false };
  db.messages.unshift(msg);
  if (db.messages.length > 5000) db.messages.length = 5000;
  return { id: msg.id };
}
export function setMessageHandled(db, admin, id, handled) {
  requireRole(admin, 'admin');
  const msg = (db.messages || []).find(x => x.id === id);
  if (!msg) throw new HttpError(404, 'Message introuvable.');
  Object.assign(msg, { handled: !!handled, handledBy: handled ? admin.name : undefined, handledAt: handled ? nowIso() : undefined });
  return msg;
}

// ---------------------------------------------------------------------------
// Chat en direct avec le support (3.10.93) : le visiteur écrit depuis « Nous contacter ».
// Le visiteur n'a pas de compte : il reçoit un jeton secret (gardé dans son navigateur) ; la base ne garde que son
// empreinte. Les conversations sont supprimées avec les messages de contact (durée de conservation).
//
// Rôle « Support Client TNB » (3.10.93) : autant de comptes que nécessaire.
//  - Un nouveau message arrive dans la FILE, visible de tout le Support (et de l'administrateur).
//  - Le premier qui clique « Je prends la main » devient le conseiller de la discussion (prise atomique : le second reçoit
//    une erreur 409). Dès lors la discussion n'est lisible QUE par ce conseiller et par le visiteur : elle disparaît de la
//    file et de l'écran des autres, administrateur compris (il n'en voit que l'existence : nom du visiteur, date, conseiller,
//    nombre de messages, jamais le contenu ni les coordonnées).
//  - Le conseiller peut remettre la discussion dans la file (« Libérer ») ; l'administrateur aussi, sans la lire, si le
//    conseiller est absent. Désactiver un compte Support libère ses discussions ouvertes.
//  - L'historique reste dans la base (donc dans les sauvegardes) ; chaque conseiller exporte et importe SES discussions.
// ---------------------------------------------------------------------------
export const SUPPORT_ROLE = 'support';
export const SUPPORT_LABEL = 'Support Client TNB';
export const CHAT_MAX_TEXT = 1000;
export const CHAT_MAX_MESSAGES = 300;
export const CHAT_MAX_CHATS = 5000;
export const CHAT_IMPORT_MAX_CHATS = 500;
export const CHAT_BUNDLE_FORMAT = 'TNB-CHAT';
const chatHash = token => crypto.createHash('sha256').update(String(token || '')).digest('hex');
function chatTokenOk(chat, token) {
  if (!chat || !token) return false;
  const a = Buffer.from(chat.tokenHash, 'hex'), b = Buffer.from(chatHash(token), 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}
const cleanChatText = v => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f<>]/g, '').trim();
function chatText(v) {
  const t = String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim();
  if (t.length < 1) throw new HttpError(400, 'Écrivez votre message.');
  if (t.length > CHAT_MAX_TEXT) throw new HttpError(400, `Message trop long (${CHAT_MAX_TEXT} caractères au plus).`);
  return t;
}
const firstWord = n => String(n || '').trim().split(/\s+/)[0] || 'Support';
/** Administrateur et Support Client TNB : les deux seuls rôles qui répondent au chat. */
function chatStaff(u) {
  if (!u || (u.role !== 'admin' && u.role !== SUPPORT_ROLE)) throw new HttpError(403, 'Réservé au Support Client TNB et à l\'administrateur.');
}
const findChat = (db, id) => {
  const chat = (db.chats || []).find(c => c.id === id);
  if (!chat) throw new HttpError(404, 'Conversation introuvable.');
  return chat;
};
/** « from » : visitor (le client), admin (côté conseiller : Support ou administrateur), system (annonce automatique). */
const publicNameOf = u => (u.role === SUPPORT_ROLE ? firstWord(u.name) : 'Support'); // le visiteur voit le prénom d'un conseiller, pas le nom de l'administrateur
function pushChat(chat, from, text, by, byId, pub) {
  if (chat.messages.length >= CHAT_MAX_MESSAGES) throw new HttpError(429, 'Cette conversation est pleine : écrivez-nous par le formulaire ci-dessus ou appelez-nous.');
  const m = { n: chat.messages.length, from, at: nowIso(), text, ...(by ? { by } : {}), ...(byId ? { byId } : {}), ...(pub ? { pub } : {}) };
  chat.messages.push(m);
  if (from !== 'system') { chat.lastAt = m.at; chat.lastFrom = from; }
  if (from === 'visitor') chat.unreadAdmin = (chat.unreadAdmin || 0) + 1;
  return m;
}
/** Ce que le visiteur voit : les messages à partir du numéro `since`, le prénom de son conseiller, le nombre de conseillers en ligne. */
function chatPublicView(chat, since = 0, online = 0) {
  const s = Math.max(0, Math.floor(Number(since) || 0));
  return {
    id: chat.id, status: chat.status, total: chat.messages.length, online,
    waiting: chat.status === 'open' && !chat.handlerId,
    handler: chat.handlerId ? (chat.handlerPub || 'Support') : undefined,
    messages: chat.messages.slice(s).map(m => ({ n: m.n, from: m.from, at: m.at, text: m.text, by: m.from === 'admin' ? (m.pub || 'Support') : undefined })),
  };
}
/** Le visiteur ouvre une conversation (nom + premier message). */
export function chatStart(db, body, online = 0) {
  const name = str(body.name, 80);
  if (name.length < 2) throw new HttpError(400, 'Indiquez votre nom.');
  const email = str(body.email, 120);
  if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, 'Adresse e-mail invalide.');
  const phone = str(body.phone, 40);
  const text = chatText(body.text);
  db.chats ||= [];
  const token = crypto.randomBytes(24).toString('hex');
  const chat = { id: newId('chat'), at: nowIso(), name, email: email || undefined, phone: phone || undefined, tokenHash: chatHash(token), status: 'open', messages: [], unreadAdmin: 0, lastAt: nowIso(), lastFrom: 'visitor' };
  pushChat(chat, 'visitor', text);
  db.chats.unshift(chat);
  if (db.chats.length > CHAT_MAX_CHATS) db.chats.length = CHAT_MAX_CHATS;
  return { id: chat.id, token, name, chat: chatPublicView(chat, 0, online) };
}
/** Le visiteur écrit dans sa conversation. Une conversation close se rouvre (chez le même conseiller, ou dans la file s'il n'y en a plus). */
export function chatVisitorPost(db, id, token, textRaw) {
  const chat = (db.chats || []).find(c => c.id === id);
  if (!chatTokenOk(chat, token)) throw new HttpError(404, 'Conversation introuvable : démarrez-en une nouvelle.');
  const text = chatText(textRaw);
  if (chat.status === 'closed') chat.status = 'open';
  // Le conseiller n'existe plus (compte désactivé ou changé de rôle) : la discussion retourne dans la file.
  if (chat.handlerId) {
    const h = db.users.find(u => u.id === chat.handlerId);
    if (!h || h.active === false || (h.role !== 'admin' && h.role !== SUPPORT_ROLE)) { chat.handlerId = undefined; chat.handlerName = undefined; chat.handlerPub = undefined; chat.takenAt = undefined; }
  }
  const m = pushChat(chat, 'visitor', text);
  return { n: m.n, status: chat.status };
}
/** Le visiteur relève les réponses (lecture seule : aucune écriture). */
export function chatVisitorPoll(db, id, token, since, online = 0) {
  const chat = (db.chats || []).find(c => c.id === id);
  if (!chatTokenOk(chat, token)) throw new HttpError(404, 'Conversation introuvable : démarrez-en une nouvelle.');
  return chatPublicView(chat, since, online);
}

const chatBrief = c => ({ id: c.id, at: c.at, name: c.name, status: c.status, lastAt: c.lastAt, lastFrom: c.lastFrom, total: c.messages.length, handlerName: c.handlerName || undefined });
const chatFull = (c, me) => ({
  ...chatBrief(c), email: c.email, phone: c.phone, unreadAdmin: c.unreadAdmin || 0, takenAt: c.takenAt,
  mine: !!c.handlerId && c.handlerId === me.id, queue: !c.handlerId, imported: c.importedAt ? true : undefined,
  messages: c.messages.slice(-100).map(({ tokenHash, byId, pub, ...m }) => m),
});
/**
 * Écran « Discussions » : la file (non prises, ouvertes ou non), mes discussions (celles dont je suis le conseiller), et, pour
 * l'administrateur seulement, la liste SANS CONTENU des discussions prises par d'autres conseillers.
 */
export function chatAdminList(db, user) {
  chatStaff(user);
  const all = (db.chats || []).slice().sort((a, b) => (b.lastAt || '').localeCompare(a.lastAt || ''));
  const visible = all.filter(c => !c.handlerId ? c.status === 'open' : c.handlerId === user.id);
  const out = { chats: visible.slice(0, 300).map(c => chatFull(c, user)) };
  if (user.role === 'admin') out.others = all.filter(c => c.handlerId && c.handlerId !== user.id).slice(0, 300).map(chatBrief);
  return out;
}
/** « Je prends la main » : prise atomique (l'écriture dans la base est sérialisée : un seul conseiller l'emporte). */
export function chatTake(db, user, id) {
  chatStaff(user);
  const chat = findChat(db, id);
  if (chat.handlerId === user.id) return { id: chat.id, handlerName: chat.handlerName, already: true };
  if (chat.handlerId) throw new HttpError(409, `Cette discussion vient d'être prise en main par ${firstWord(chat.handlerName)}.`);
  if (chat.status === 'closed') throw new HttpError(409, 'Cette discussion est close.');
  chat.handlerId = user.id; chat.handlerName = user.name; chat.handlerPub = publicNameOf(user); chat.takenAt = nowIso();
  pushChat(chat, 'system', user.role === SUPPORT_ROLE ? `${chat.handlerPub} (${SUPPORT_LABEL}) a pris en main votre discussion.` : `Un responsable (${SUPPORT_LABEL}) a pris en main votre discussion.`);
  audit(db, user, 'Chat : discussion prise en main', chat.id);
  return { id: chat.id, handlerName: chat.handlerName };
}
/** Remet la discussion dans la file : par son conseiller, ou par l'administrateur (sans la lire) si le conseiller est absent. */
export function chatRelease(db, user, id) {
  chatStaff(user);
  const chat = findChat(db, id);
  if (!chat.handlerId) throw new HttpError(409, 'Cette discussion est déjà dans la file.');
  if (chat.handlerId !== user.id && user.role !== 'admin') throw new HttpError(403, 'Seul son conseiller (ou l\'administrateur) peut la remettre dans la file.');
  const was = chat.handlerName;
  chat.handlerId = undefined; chat.handlerName = undefined; chat.handlerPub = undefined; chat.takenAt = undefined;
  if (chat.status === 'open') pushChat(chat, 'system', 'Votre discussion est remise dans la file : un autre conseiller va vous répondre.');
  audit(db, user, 'Chat : discussion remise dans la file', `${chat.id} (conseiller : ${was || '—'})`);
  return { id: chat.id };
}
/** Libère les discussions ouvertes d'un compte Support désactivé, supprimé ou changé de rôle (appelé par la gestion des comptes). */
export function chatReleaseAllOf(db, userId) {
  let n = 0;
  for (const chat of db.chats || []) {
    if (chat.handlerId !== userId || chat.status !== 'open') continue;
    chat.handlerId = undefined; chat.handlerName = undefined; chat.handlerPub = undefined; chat.takenAt = undefined;
    pushChat(chat, 'system', 'Votre discussion est remise dans la file : un autre conseiller va vous répondre.');
    n++;
  }
  return n;
}
export function chatAdminReply(db, user, id, textRaw) {
  chatStaff(user);
  const chat = findChat(db, id);
  if (chat.handlerId && chat.handlerId !== user.id) throw new HttpError(403, `Cette discussion est prise en main par ${firstWord(chat.handlerName)}.`);
  const text = chatText(textRaw); // validé avant toute modification
  if (!chat.handlerId) {
    // L'administrateur qui répond prend la main d'office (comme avant 3.10.93) ; le Support doit d'abord la prendre.
    if (user.role !== 'admin') throw new HttpError(409, 'Cliquez d\'abord sur « Je prends la main ».');
    if (chat.status === 'closed') chat.status = 'open';
    chatTake(db, user, id);
  }
  pushChat(chat, 'admin', text, user.name, user.id, publicNameOf(user));
  chat.unreadAdmin = 0;
  if (chat.status === 'closed') chat.status = 'open';
  return { id: chat.id };
}
export function chatAdminSet(db, user, id, body) {
  chatStaff(user);
  const chat = findChat(db, id);
  const mine = chat.handlerId === user.id;
  if (chat.handlerId && !mine) {
    // L'administrateur peut seulement clore une discussion d'un autre conseiller (sans la lire) ; rien d'autre.
    if (user.role !== 'admin' || body.read !== undefined || body.closed !== true) throw new HttpError(403, `Cette discussion est prise en main par ${firstWord(chat.handlerName)}.`);
    chat.status = 'closed';
    return { id: chat.id, status: chat.status };
  }
  if (body.read) chat.unreadAdmin = 0;
  if (body.closed !== undefined) { chat.status = body.closed ? 'closed' : 'open'; if (body.closed) chat.unreadAdmin = 0; }
  return { id: chat.id, status: chat.status };
}
/** Nombre de discussions avec un message du visiteur pas encore lu : la file et mes discussions (pastille de l'onglet). */
export const chatUnreadCount = (db, user) => (db.chats || []).filter(c => (c.unreadAdmin || 0) > 0 && c.status === 'open' && (!c.handlerId || (user && c.handlerId === user.id))).length;
/** Discussions en attente dans la file (pour l'indicateur « n en attente »). */
export const chatQueueCount = db => (db.chats || []).filter(c => !c.handlerId && c.status === 'open').length;

// --- Historique : export et import -------------------------------------------------------------------------------
/** Mes discussions (celles dont je suis le conseiller), de la plus ancienne à la plus récente. Jamais le jeton secret du visiteur. */
export function chatHistory(db, user) {
  chatStaff(user);
  return (db.chats || []).filter(c => c.handlerId === user.id).slice().sort((a, b) => (a.at || '').localeCompare(b.at || ''));
}
export function chatExportBundle(db, user) {
  const chats = chatHistory(db, user).map(c => ({
    id: c.id, at: c.at, name: c.name, email: c.email, phone: c.phone, status: c.status, takenAt: c.takenAt, lastAt: c.lastAt, handlerName: c.handlerName,
    messages: c.messages.map(m => ({ n: m.n, from: m.from, at: m.at, text: m.text, ...(m.by ? { by: m.by } : {}) })),
  }));
  return { format: CHAT_BUNDLE_FORMAT, version: 1, exportedAt: nowIso(), exportedBy: user.name, count: chats.length, chats };
}
export const CHAT_CSV_HEADERS = ['Discussion', 'Client', 'E-mail', 'Téléphone', 'Statut', 'Conseiller', 'Date du message', 'Auteur', 'Message'];
export function chatExportRows(db, user) {
  const rows = [];
  for (const c of chatHistory(db, user)) {
    for (const m of c.messages) rows.push([c.id, c.name, c.email || '', c.phone || '', c.status === 'closed' ? 'Close' : 'Ouverte', c.handlerName || '', m.at, m.from === 'visitor' ? c.name : m.from === 'admin' ? (m.by || 'Support') : 'Système', m.text]);
  }
  return rows;
}
const ISO_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
/**
 * Importe un fichier d'historique (format TNB-CHAT) : les discussions deviennent les discussions du conseiller qui importe (visibles de
 * lui seul). Tout est revalidé (rien n'est copié tel quel) ; une discussion déjà présente (même identifiant) est ignorée ; aucune
 * discussion importée n'est accessible par un visiteur (jeton aléatoire jamais communiqué).
 */
export function chatImport(db, user, bundle) {
  chatStaff(user);
  if (!bundle || typeof bundle !== 'object' || bundle.format !== CHAT_BUNDLE_FORMAT || bundle.version !== 1 || !Array.isArray(bundle.chats)) throw new HttpError(400, 'Fichier invalide : ce n\'est pas un export d\'historique du Support Client TNB.');
  if (bundle.chats.length > CHAT_IMPORT_MAX_CHATS) throw new HttpError(400, `Trop de discussions dans ce fichier (${CHAT_IMPORT_MAX_CHATS} au plus par import).`);
  db.chats ||= [];
  const known = new Set(db.chats.map(c => c.id));
  let added = 0, skipped = 0, messages = 0, invalid = 0;
  for (const raw of bundle.chats) {
    const id = String(raw?.id ?? '');
    if (!/^[\w-]{3,60}$/.test(id) || !Array.isArray(raw?.messages) || !raw.messages.length) { invalid++; continue; }
    if (known.has(id)) { skipped++; continue; }
    const name = cleanChatText(raw.name).slice(0, 80);
    if (name.length < 2) { invalid++; continue; }
    const msgs = [];
    for (const m of raw.messages.slice(0, CHAT_MAX_MESSAGES)) {
      const from = m?.from === 'visitor' || m?.from === 'admin' || m?.from === 'system' ? m.from : null;
      const text = cleanChatText(m?.text).slice(0, CHAT_MAX_TEXT);
      if (!from || !text) continue;
      msgs.push({ n: msgs.length, from, at: ISO_RE.test(String(m.at)) ? m.at : nowIso(), text, ...(from === 'admin' && m.by ? { by: cleanChatText(m.by).slice(0, 80) } : {}) });
    }
    if (!msgs.length) { invalid++; continue; }
    const email = cleanChatText(raw.email).slice(0, 120);
    const at = ISO_RE.test(String(raw.at)) ? raw.at : msgs[0].at;
    db.chats.push({
      id, at, name, email: /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ? email : undefined, phone: cleanChatText(raw.phone).slice(0, 40) || undefined,
      tokenHash: chatHash(crypto.randomBytes(24).toString('hex')), status: 'closed', messages: msgs, unreadAdmin: 0,
      lastAt: ISO_RE.test(String(raw.lastAt)) ? raw.lastAt : msgs[msgs.length - 1].at, lastFrom: msgs[msgs.length - 1].from === 'system' ? 'admin' : msgs[msgs.length - 1].from,
      handlerId: user.id, handlerName: user.name, handlerPub: publicNameOf(user), takenAt: nowIso(), importedAt: nowIso(),
    });
    known.add(id); added++; messages += msgs.length;
  }
  if (db.chats.length > CHAT_MAX_CHATS) db.chats.length = CHAT_MAX_CHATS;
  audit(db, user, 'Chat : historique importé', `${added} discussion(s), ${messages} message(s) ; ${skipped} déjà présente(s), ${invalid} ignorée(s)`);
  return { added, skipped, invalid, messages };
}

/** Administrateur : nouvelle version du contrat et/ou de l'accord de partenariat (à accepter de nouveau). */
export function updateDocuments(db, admin, body) {
  requireRole(admin, 'admin');
  const cur = documentsOf(db);
  const pick = (v, old) => (v === undefined ? old : v === null || String(v).trim() === '' ? null : String(v).slice(0, 200_000));
  const contract = pick(body.contract, cur.contract);
  const partnership = pick(body.partnership, cur.partnership);
  const version = `v${new Date().toISOString().slice(0, 16).replace(/[-:T]/g, '')}`;
  db.documents = { version, contract, partnership, updatedAt: nowIso(), updatedBy: admin.name };
  audit(db, admin, 'Documents organisateurs', `nouvelle version ${version} : à accepter de nouveau par les organisateurs`);
  return documentsOf(db);
}

// ---------------------------------------------------------------------------
// Dossier d'événement (3.10.92) : toute l'administration d'un événement en un seul écran
// ---------------------------------------------------------------------------
/** Rôles qui ouvrent le dossier d'un événement : l'équipe de gestion (tous les événements) et l'organisateur (les siens). */
export const DOSSIER_ROLES = ['admin', 'ceo', 'finance', 'commercial', 'organizer'];
/**
 * Dossier d'un événement, calculé côté serveur en chiffres agrégés : ventes par canal et par catégorie, entrées aux
 * portiques, commissions, reversements (avec leur circuit de validation), remboursements, espèces du guichet,
 * clôture, alertes. Les rôles d'équipe ne reçoivent ni billets, ni commandes, ni journal de scans (confidentialité,
 * voir stateFor) : tout est calculé ici. Noms d'acheteurs : initiales seulement (noms complets pour l'Admin financier
 * et l'administrateur, comme dans les remboursements) ; comptes de destination masqués sauf pour l'Admin financier.
 */
export function eventDossier(db, u, eventId) {
  requireRole(u, ...DOSSIER_ROLES);
  const ev = findEvent(db, eventId);
  if (u.role === 'organizer' && ev.ownerId !== u.id) throw new HttpError(403, 'Vous ne pouvez ouvrir que le dossier de vos événements.');
  if (u.role === 'organizer' && organizerStatusOf(u) !== 'approved') throw new HttpError(403, organizerStatusOf(u) === 'suspended' ? 'Compte organisateur suspendu : dossier indisponible, contactez l\'administrateur.' : 'Compte organisateur pas encore validé par l\'administrateur : dossier indisponible.');
  if (u.role === 'organizer' && isEventSealed(db, ev)) throw new HttpError(403, SEALED_MESSAGE);
  const admins = adminIds(db);
  const now = Date.now();
  const money = x => round2(x);
  const past = endsAtOf(ev) < now;
  const autoAt = autoCloseAtOf(db, ev);

  // --- Ventes par canal et par catégorie ---------------------------------------------------------------
  const z = () => ({ tickets: 0, grossUSD: 0, commissionUSD: 0, netUSD: 0 });
  const channels = { online: z(), guichetAdmin: z(), organizer: z() };
  const tierRows = new Map((ev.tiers || []).map(t => [t.name, { name: t.name, priceUSD: t.priceUSD || 0, capacity: t.capacity || 0, sold: t.sold || 0, issued: 0, grossUSD: 0, checkedIn: 0, invitations: 0, batch: 0 }]));
  const gateIn = new Map(); // porte → entrées validées (billets)
  let invitations = { issued: 0, checkedIn: 0 }, batches = { issued: 0, checkedIn: 0 }, cancelledTickets = 0, testTickets = 0, checkedIn = 0, paidTickets = 0;
  for (const p of unwrap(db.passes)) {
    if (p.eventId !== ev.id) continue;
    if (p.status === 'cancelled') { cancelledTickets++; continue; }
    if (p.testPayment) { testTickets++; continue; }
    const row = tierRows.get(p.tierName) || tierRows.set(p.tierName, { name: p.tierName, priceUSD: 0, capacity: 0, sold: 0, issued: 0, grossUSD: 0, checkedIn: 0, invitations: 0, batch: 0 }).get(p.tierName);
    row.issued++;
    if (p.checkedInAt) { checkedIn++; row.checkedIn++; }
    if (p.isInvitation) { invitations.issued++; row.invitations++; if (p.checkedInAt) invitations.checkedIn++; continue; }
    if (p.isBatchTicket) { batches.issued++; row.batch++; if (p.checkedInAt) batches.checkedIn++; continue; }
    paidTickets++;
    row.grossUSD += p.pricePaidUSD || 0;
    const ch = p.onlineSale ? channels.online : soldByAdmin(p, admins) ? channels.guichetAdmin : channels.organizer;
    ch.tickets++; ch.grossUSD += p.pricePaidUSD || 0; ch.commissionUSD += p.platformFeeUSD || 0; ch.netUSD += p.netOrganizerUSD || 0;
  }
  for (const c of Object.values(channels)) for (const k of Object.keys(c)) if (k.endsWith('USD')) c[k] = money(c[k]);
  const salesTotal = { tickets: paidTickets, grossUSD: money(channels.online.grossUSD + channels.guichetAdmin.grossUSD + channels.organizer.grossUSD) };
  const capacity = (ev.tiers || []).reduce((n, t) => n + (t.capacity || 0), 0);
  const sold = (ev.tiers || []).reduce((n, t) => n + (t.sold || 0), 0);

  // --- Commandes en ligne ------------------------------------------------------------------------------
  const orders = { paid: 0, pending: 0, failed: 0, refundRequired: 0, refunded: 0, paidUSD: 0, byMethod: {} };
  for (const o of unwrap(db.orders || [])) {
    if (o.eventId !== ev.id || o.testMode) continue;
    if (o.status === 'paid') { orders.paid++; orders.paidUSD += o.totalUSD || 0; const m = orders.byMethod[o.method || '—'] ||= { orders: 0, tickets: 0, totalUSD: 0 }; m.orders++; m.tickets += o.quantity || 0; m.totalUSD += o.totalUSD || 0; }
    else if (o.status === 'pending') orders.pending++;
    else if (o.status === 'refund_required') orders.refundRequired++;
    else if (o.status === 'refunded') orders.refunded++;
    else orders.failed++;
  }
  orders.paidUSD = money(orders.paidUSD);
  for (const m of Object.values(orders.byMethod)) m.totalUSD = money(m.totalUSD);

  // --- Entrées aux portiques (journal des scans) -------------------------------------------------------
  const scans = { total: 0, granted: 0, duplicates: 0, blacklisted: 0, unknown: 0, manual: 0, offlineSynced: 0, byGate: [], byHour: [], firstEntryAt: null, lastEntryAt: null, peakHour: null };
  const gates = new Map(), hours = new Map();
  for (const l of db.logs) {
    if (l.eventId !== ev.id) continue;
    scans.total++;
    if (l.manual) scans.manual++;
    if (l.offlineSynced) scans.offlineSynced++;
    const g = gates.get(l.gate || '—') || gates.set(l.gate || '—', { gate: l.gate || '—', granted: 0, refused: 0, agents: new Set() }).get(l.gate || '—');
    if (l.scannedBy) g.agents.add(l.scannedBy);
    if (l.result === 'granted') {
      scans.granted++; g.granted++;
      if (!scans.firstEntryAt || l.timestamp < scans.firstEntryAt) scans.firstEntryAt = l.timestamp;
      if (!scans.lastEntryAt || l.timestamp > scans.lastEntryAt) scans.lastEntryAt = l.timestamp;
      const h = String(l.timestamp || '').slice(0, 13);
      if (h) hours.set(h, (hours.get(h) || 0) + 1);
    } else {
      g.refused++;
      if (l.result === 'duplicate_denied') scans.duplicates++;
      else if (l.result === 'blacklisted_denied') scans.blacklisted++;
      else scans.unknown++;
    }
  }
  scans.byGate = [...gates.values()].map(g => ({ gate: g.gate, granted: g.granted, refused: g.refused, agents: g.agents.size })).sort((a, b) => b.granted - a.granted);
  scans.byHour = [...hours].sort(([a], [b]) => a.localeCompare(b)).map(([hour, granted]) => ({ hour: `${hour}:00:00.000Z`, granted }));
  const peak = [...hours].sort((a, b) => b[1] - a[1])[0];
  scans.peakHour = peak ? { hour: `${peak[0]}:00:00.000Z`, granted: peak[1] } : null;
  const eligible = paidTickets + invitations.issued + batches.issued;
  const entries = { eligible, checkedIn, rate: eligible ? Math.round(checkedIn / eligible * 1000) / 10 : 0, invitations, batches, cancelledTickets, scans, plannedGates: (ev.gates || []).map(g => g.name) };

  // --- Commissions de l'événement ----------------------------------------------------------------------
  const commission = {
    ratePercent: ev.commissionRatePercent,
    onlineUSD: channels.online.commissionUSD, guichetAdminUSD: channels.guichetAdmin.commissionUSD, organizerUSD: channels.organizer.commissionUSD,
    // La commission des ventes de l'organisateur n'est pas prélevée par la plateforme (l'argent n'est pas passé par elle).
    collectedByPlatformUSD: money(channels.online.commissionUSD + channels.guichetAdmin.commissionUSD),
    organizerNetUSD: money(channels.online.netUSD + channels.guichetAdmin.netUSD + channels.organizer.netUSD),
    note: 'Les virements de commissions vers le compte des commissions sont faits en bloc pour toute la plateforme (Finance → Trésorerie), pas événement par événement.',
  };

  // --- Reversements ------------------------------------------------------------------------------------
  const fullAccount = u.role === 'finance';
  const payouts = db.payouts.filter(p => p.eventId === ev.id).map(p => ({
    id: p.id, reference: p.reference, amountUSD: p.amountUSD, status: p.status, statusLabel: PAYOUT_STATUS_FR[p.status] || p.status,
    nextStep: payoutStepOf(p)?.label || null, requestedAt: p.requestedAt, requestedBy: p.requestedBy, initiatedBy: p.initiatedBy,
    paymentRail: p.paymentRail, destinationAccount: fullAccount ? p.destinationAccount : maskAccount(p.destinationAccount),
    approvals: (p.approvals || []).map(a => ({ step: a.step, role: a.role, by: a.by, at: a.at, decision: a.decision, reason: a.reason })),
    completedAt: p.completedAt, transferReference: ['admin', 'finance', 'ceo'].includes(u.role) || u.role === 'organizer' ? p.transferReference : undefined,
  })).sort((a, b) => String(b.requestedAt).localeCompare(String(a.requestedAt)));
  const due = duesOf(db, new Set([ev.id])).events[0];
  const closureProblem = payoutClosureProblem(db, ev);
  const balances = {
    netUSD: due?.netUSD || 0, paidOutUSD: due?.paidOutUSD || 0, inProgressUSD: due?.inProgressUSD || 0, remainingUSD: due?.remainingUSD || 0,
    reversibleUSD: ev.archived ? 0 : payoutBalance(db, ev.id), validatedNetUSD: due?.validated?.netUSD || 0,
    payoutOpen: closureProblem === null, closureProblem,
    beforeEventLimitPercent: Date.parse(ev.eventDate) > now ? (Number.isFinite(db.settings.payoutBeforeEventPercent) ? db.settings.payoutBeforeEventPercent : DEFAULT_PAYOUT_BEFORE_EVENT_PERCENT) : null,
  };

  // --- Remboursements ----------------------------------------------------------------------------------
  const refundList = refundsView(db, u).filter(r => r.eventId === ev.id);
  const refunds = {
    toDo: refundList.filter(r => r.status === 'refund_required').length, done: refundList.filter(r => r.status === 'refunded').length,
    toDoUSD: money(refundList.filter(r => r.status === 'refund_required').reduce((n, r) => n + (r.totalUSD || 0), 0)),
    doneUSD: money(refundList.filter(r => r.status === 'refunded').reduce((n, r) => n + (r.totalUSD || 0), 0)),
    items: refundList.slice(0, 50).map(r => ({ reference: r.reference, kind: r.kind, status: r.status, totalUSD: r.totalUSD, method: r.method, userName: r.userName, paidAt: r.paidAt, refundedAt: r.refundedAt, refundedBy: r.refundedBy, refundReference: r.refundReference })),
  };

  // --- Espèces du guichet de l'administration ----------------------------------------------------------
  const deposits = (db.transfers || []).filter(t => t.kind === 'deposit' && t.eventId === ev.id).map(t => ({ at: t.at, by: t.by, amountUSD: t.amountUSD, reference: t.reference, toAccount: t.toAccount }));
  const cash = { collectedUSD: channels.guichetAdmin.grossUSD, depositedUSD: money(deposits.reduce((n, t) => n + t.amountUSD, 0)), notDepositedUSD: due?.cashNotDepositedUSD || 0, deposits };

  // --- Clôture et chronologie --------------------------------------------------------------------------
  const timeline = [
    { at: ev.createdAt, label: 'Événement créé', by: undefined },
    { at: ev.eventDate, label: 'Début de l\'événement', by: undefined },
    { at: new Date(endsAtOf(ev)).toISOString(), label: 'Fin prévue de l\'événement', by: undefined },
    autoAt !== null && { at: new Date(autoAt).toISOString(), label: 'Clôture automatique prévue', by: undefined },
    ev.endSignaled && { at: ev.endSignaled.at, label: 'Fin signalée par l\'auteur', by: ev.endSignaled.by },
    ev.closed && { at: ev.closed.at, label: 'Événement déclaré clos', by: ev.closed.by },
    ev.cancelled && { at: ev.cancelled.at, label: `Événement annulé : ${ev.cancelled.reason || '—'}`, by: ev.cancelled.by },
    ...payouts.flatMap(p => [{ at: p.requestedAt, label: `Demande de reversement ${p.reference || ''} : ${p.amountUSD} $`, by: p.requestedBy }, ...p.approvals.map(a => ({ at: a.at, label: `Reversement ${p.reference || ''} : ${a.decision === 'rejected' ? 'refusé' : a.decision === 'completed' ? 'transfert effectué' : 'confirmé'} (${TEAM_LABEL[a.role] || (a.role === 'admin' ? 'Administrateur' : a.role)})`, by: a.by }))]),
    ...deposits.map(d => ({ at: d.at, label: `Espèces du guichet versées : ${d.amountUSD} $`, by: d.by })),
  ].filter(Boolean).sort((a, b) => String(b.at).localeCompare(String(a.at)));

  // --- Alertes -----------------------------------------------------------------------------------------
  const alerts = [];
  if (ev.archived) alerts.push({ level: 'info', text: 'Événement archivé : billets et scans détaillés restaurables depuis Administration → Contrôle → Archives.' });
  if (ev.cancelled) alerts.push({ level: 'danger', text: 'Événement annulé : acheteurs à rembourser, aucun reversement.' });
  const fr = ms => new Date(ms).toLocaleString('fr-FR', { timeZone: 'Africa/Kinshasa', day: '2-digit', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  if (!ev.cancelled && !ev.closed && !ev.archived) {
    if (ev.autoCloseOff) alerts.push({ level: 'warn', text: past ? 'Événement terminé, clôture automatique suspendue : l\'administrateur doit le déclarer clos.' : 'Clôture automatique suspendue par l\'administrateur.' });
    else if (autoAt !== null) alerts.push({ level: past ? 'warn' : 'info', text: past ? `Événement terminé : clôture automatique le ${fr(autoAt)} (heure de Kinshasa).` : `Fin prévue le ${fr(endsAtOf(ev))} ; clôture automatique le ${fr(autoAt)}.` });
  }
  if (ev.closed?.auto) alerts.push({ level: 'info', text: `Événement clos automatiquement le ${fr(Date.parse(ev.closed.at))}.` });
  if (refunds.toDo) alerts.push({ level: 'danger', text: `${refunds.toDo} remboursement(s) à effectuer (${refunds.toDoUSD} $).` });
  if (cash.notDepositedUSD > 0) alerts.push({ level: 'warn', text: `${cash.notDepositedUSD} $ d'espèces du guichet pas encore versés sur le compte d'encaissement.` });
  const inCircuit = payouts.filter(p => PAYOUT_OPEN.has(p.status));
  if (inCircuit.length) alerts.push({ level: 'info', text: `${inCircuit.length} demande(s) de reversement en cours de validation (${money(inCircuit.reduce((n, p) => n + p.amountUSD, 0))} $).` });
  if (orders.pending) alerts.push({ level: 'info', text: `${orders.pending} commande(s) en ligne en attente de paiement.` });

  const staff = ['admin', 'ceo'].includes(u.role);
  const code = String(ev.code);
  const journal = staff ? db.audit.filter(a => typeof a.details === 'string' && a.details.includes(code)).slice(0, 60).map(a => ({
    at: a.at, by: a.userName, role: a.role, action: a.action,
    // Pas de nom d'acheteur dans le dossier du Chef d'entreprise (« 3 × Standard — EVT-001 — Nom — référence » → sans les deux derniers segments).
    details: u.role !== 'admin' && /^Vente billets/.test(a.action) ? a.details.split(' — ').slice(0, 2).join(' — ') : a.details,
  })) : [];

  return {
    generatedAt: nowIso(), viewerRole: u.role,
    event: {
      id: ev.id, code: ev.code, title: ev.title, category: ev.category, eventDate: ev.eventDate, venue: ev.venue, city: ev.city, organizerName: ev.organizerName, organizerPhone: u.role === 'organizer' || staff || u.role === 'finance' ? ev.organizerPhone : undefined,
      endsAt: new Date(endsAtOf(ev)).toISOString(), autoCloseAt: autoAt === null ? null : new Date(autoAt).toISOString(), autoCloseOff: !!ev.autoCloseOff, endTimeMissing: !ev.endsAt,
      status: ev.status, approval: ev.approval, onlineSale: ev.onlineSale !== false, plan: ev.plan, admission: ev.admission, imageId: ev.imageId,
      cancelled: ev.cancelled ? { at: ev.cancelled.at, by: ev.cancelled.by, reason: ev.cancelled.reason } : undefined,
      endSignaled: ev.endSignaled ? { at: ev.endSignaled.at, by: ev.endSignaled.by } : undefined,
      closed: ev.closed ? { at: ev.closed.at, by: ev.closed.by } : undefined, archived: !!ev.archived, isPast: past || !!ev.closed || ev.status === 'completed',
    },
    alerts,
    sales: { capacity, sold, fillPercent: capacity ? Math.round(sold / capacity * 100) : 0, total: salesTotal, channels, tiers: [...tierRows.values()].map(t => ({ ...t, grossUSD: money(t.grossUSD) })), orders, testTickets },
    entries, commission, payouts, balances, refunds, cash, timeline,
    journal: staff ? journal : undefined,
  };
}

/** Éléments internes partagés avec les modules voisins (invitations payantes des hôtes). */
export const internals = { buildPass, findEvent, notArchived, usedPassCodes, gateNewPasses, attachEventImage, requireRole, railForPhone, round2, nowIso, str, num };
