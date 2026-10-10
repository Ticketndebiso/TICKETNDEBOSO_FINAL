// server/kolapass.mjs — règles métier de la billetterie (fonctions pures sur la base `db`).
//
// Le serveur est la seule source de vérité : il calcule les prix, attribue les codes, signe les
// billets et valide les entrées. Un billet ne peut donc être validé qu'une seule fois, même si
// plusieurs portiques scannent en même temps.
import crypto from 'node:crypto';
import { randomPassCode, signPass, verifyPassSignature } from './auth.mjs';
import { amountIn, normalizePhone } from './payments.mjs';

export class HttpError extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

/** Rôles du personnel (créés par l'administrateur). Le rôle « client » s'inscrit lui-même en ligne. */
export const ROLES = ['admin', 'organizer', 'agent'];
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
export const newId = prefix => `${prefix}-${Date.now().toString(36)}-${crypto.randomBytes(4).toString('hex')}`;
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
  return { ...b, organizationName: settings.organizationName || '', phone: settings.phone || '' };
}

export function publicUser(u) {
  const { passwordHash, failedAttempts, totpSecret, totpPending, totpLastCounter, ...rest } = u;
  return rest;
}

export function audit(db, user, action, details) {
  db.audit.unshift({ id: newId('aud'), at: nowIso(), userId: user?.id, userName: user?.name || 'Système', action, details });
  if (db.audit.length > 5000) db.audit.length = 5000;
}

// ---------------------------------------------------------------------------
// Droits
// ---------------------------------------------------------------------------
export const isAdmin = u => u?.role === 'admin';
export function canManageEvent(u, ev) {
  return isAdmin(u) || (u?.role === 'organizer' && ev?.ownerId === u.id);
}
function requireRole(u, ...roles) {
  if (!u || !roles.includes(u.role)) throw new HttpError(403, 'Action non autorisée pour votre rôle.');
}
function findEvent(db, id) {
  const ev = db.events.find(e => e.id === id);
  if (!ev) throw new HttpError(404, 'Événement introuvable.');
  return ev;
}

// ---------------------------------------------------------------------------
// Vue des données selon le rôle
// ---------------------------------------------------------------------------
export function stateFor(db, u) {
  const settings = { ...db.settings, ...brandOf(db.settings) };
  if (!isAdmin(u)) settings.promoCodes = (settings.promoCodes || []).filter(p => p.active).map(({ code, percent }) => ({ code, percent }));
  const orders = db.orders || [];
  // Le contenu du QR (qrPayload) se déduit du code et de la signature : on ne l'envoie pas en double.
  const lean = ({ qrPayload, jwtToken, ...p }) => p;
  const staffView = eventIds => {
    const inScope = x => !eventIds || eventIds.has(x.eventId);
    const scopedOrders = orders.filter(inScope);
    const events = eventIds ? db.events.filter(e => eventIds.has(e.id)) : db.events;
    return {
      version: db.version, settings, events,
      batches: db.batches.filter(inScope),
      passes: db.passes.filter(inScope).map(lean),
      logs: db.logs.filter(inScope).slice(0, 3000),
      payouts: db.payouts.filter(inScope),
      orders: scopedOrders.slice(0, 2000),
      orderStats: orderStats(scopedOrders),
      balances: payoutBalances(db, events.map(e => e.id)),
    };
  };
  if (isAdmin(u)) {
    return { ...staffView(null), users: db.users.map(publicUser), audit: db.audit.slice(0, 500) };
  }
  if (u.role === 'organizer') {
    const mine = new Set(db.events.filter(e => e.ownerId === u.id).map(e => e.id));
    return { ...staffView(mine), users: [], audit: [] };
  }
  if (u.role === CLIENT) {
    // Client : uniquement ses commandes et ses billets.
    return {
      version: db.version,
      settings: { ...brandOf(settings), rates: settings.rates },
      events: [], batches: [], logs: [], payouts: [], users: [], audit: [],
      passes: db.passes.filter(p => p.buyerUserId === u.id).map(({ platformFeeUSD, netOrganizerUSD, soldById, qrPayload, ...p }) => p),
      orders: orders.filter(o => o.userId === u.id).slice(0, 200),
    };
  }
  // Agent de contrôle : événements à venir et billets correspondants, réduits au strict nécessaire
  // pour contrôler (même hors ligne) : ni téléphone, ni montant, ni signature, ni acheteur.
  const active = new Set(db.events.filter(e => e.status !== 'completed').map(e => e.id));
  return {
    version: db.version,
    settings: { ...brandOf(settings), gates: settings.gates, rates: settings.rates },
    events: db.events.filter(e => active.has(e.id)).map(agentEventView),
    batches: [],
    passes: db.passes.filter(p => active.has(p.eventId)).map(agentPassView),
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
export function agentPassView(p) {
  return {
    id: p.id, passCode: codeHint(p.passCode), offlineKey: p.qrSignature ? offlineKeyOf(p.qrSignature) : '',
    eventId: p.eventId, eventTitle: p.eventTitle, eventDate: p.eventDate, venue: p.venue,
    tierName: p.tierName, holderName: p.holderName, status: p.status, checkedInAt: p.checkedInAt, checkedInGate: p.checkedInGate,
    checkedInBy: p.checkedInBy, blacklistReason: p.blacklistReason, rangeIndex: p.rangeIndex, batchNumber: p.batchNumber,
    isBatchTicket: p.isBatchTicket, testPayment: p.testPayment, scanAttempts: p.scanAttempts,
    qrSignature: '', holderPhone: '', pricePaidUSD: 0,
  };
}
/** Événement vu par un agent : ni téléphone de l'organisateur, ni prix, ni commission. */
export function agentEventView(e) {
  return {
    id: e.id, code: e.code, title: e.title, category: e.category, organizerName: e.organizerName, venue: e.venue, city: e.city,
    eventDate: e.eventDate, status: e.status, onlineSale: e.onlineSale, description: '', organizerPhone: '', ownerId: '',
    commissionRatePercent: 0, tiers: (e.tiers || []).map(t => ({ id: t.id, name: t.name, capacity: t.capacity, sold: t.sold, priceUSD: 0 })),
  };
}
const agentLogView = l => ({ ...l, passCode: codeHint(l.passCode), holderPhone: undefined });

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
  const ownerId = isAdmin(u) && body.ownerId ? str(body.ownerId, 80) : u.id;
  const owner = db.users.find(x => x.id === ownerId);
  if (!owner) throw new HttpError(400, 'Organisateur introuvable.');
  const commission = isAdmin(u) && body.commissionRatePercent !== undefined && Number.isFinite(num(body.commissionRatePercent))
    ? Math.min(50, Math.max(0, num(body.commissionRatePercent)))
    : db.settings.defaultCommissionPercent;
  const tier = (name, price, cap) => {
    const p = num(price); const c = Math.floor(num(cap));
    if (!(p >= 0) || !(c >= 0) || c > 200000) throw new HttpError(400, `Prix ou capacité invalide (${name}).`);
    return { id: newId('tier'), name, priceUSD: round2(p), capacity: c, sold: 0 };
  };
  const tiers = [
    tier('Standard', body.standardPriceUSD, body.standardCap),
    tier('VIP', body.vipPriceUSD, body.vipCap),
    tier('VVIP', body.vvipPriceUSD, body.vvipCap),
  ];
  if (!tiers.some(t => t.capacity > 0)) throw new HttpError(400, 'Au moins une catégorie doit avoir une capacité.');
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
    tiers,
    commissionRatePercent: commission,
    status: 'upcoming',
    description: str(body.description, 1500),
    onlineSale: body.onlineSale !== false,
    ownerId,
    createdAt: nowIso(),
  };
  db.events.unshift(ev);
  audit(db, u, 'Création événement', `${ev.code} — ${ev.title}`);
  return ev;
}

/** Modification d'un événement : statut (clôture), vente en ligne, description. */
export function updateEvent(db, u, id, body) {
  const ev = findEvent(db, id);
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
    next.eventDate = d.toISOString();
  }
  if (body.status !== undefined && !['upcoming', 'completed'].includes(body.status)) throw new HttpError(400, 'Statut invalide.');
  if (body.status !== undefined) {
    ev.status = body.status; changes.push(`statut → ${body.status}`);
  }
  if (body.onlineSale !== undefined) { ev.onlineSale = !!body.onlineSale; changes.push(`vente en ligne → ${ev.onlineSale ? 'ouverte' : 'fermée'}`); }
  if (body.description !== undefined) { ev.description = str(body.description, 1500); changes.push('description'); }
  if (Object.keys(next).length) {
    Object.assign(ev, next);
    changes.push(...Object.keys(next).map(k => ({ title: 'titre', venue: 'lieu', city: 'ville', category: 'catégorie', eventDate: 'date' })[k]));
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

/** Places réservées par des paiements en ligne en cours, par « événement|catégorie ». */
function reservedMap(db, now = Date.now()) {
  const m = new Map();
  for (const o of db.orders || []) {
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
function buildPass(db, ev, tierName, fields) {
  const passCode = (() => {
    for (;;) {
      const c = randomPassCode(ev.code.replace(/^EVT-\d{4}-/, 'E'));
      if (!db.passes.some(p => p.passCode === c)) return c;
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

export function sellPasses(db, u, body) {
  requireRole(u, 'admin', 'organizer');
  const ev = findEvent(db, body.eventId);
  if (!canManageEvent(u, ev)) throw new HttpError(403, 'Vous ne pouvez vendre que les billets de vos événements.');
  if (ev.status === 'completed') throw new HttpError(400, 'Événement terminé : vente fermée.');
  const tier = ev.tiers.find(t => t.name === body.tierName);
  if (!tier) throw new HttpError(400, 'Catégorie introuvable.');
  const qty = Math.floor(num(body.quantity) || 1);
  if (qty < 1 || qty > 50) throw new HttpError(400, 'Quantité entre 1 et 50.');
  if (qty > seatsLeft(db, ev, tier)) throw new HttpError(409, `Plus que ${seatsLeft(db, ev, tier)} place(s) en ${tier.name}.`);
  const holderName = str(body.holderName, 120);
  if (!holderName) throw new HttpError(400, 'Nom de l\'acheteur obligatoire.');
  const rail = RAILS.includes(body.paymentRail) ? body.paymentRail : 'Espèces';
  const discount = discountFor(db, u, body);
  const unit = round2(tier.priceUSD * (1 - discount.percent / 100));
  const fee = round2(unit * (ev.commissionRatePercent / 100));
  const txRef = str(body.paymentReference, 60) || nextReference('VTE', db.passes.map(p => p.transactionReference), 5);
  const guests = Array.isArray(body.guestNames) ? body.guestNames : [];
  const created = [];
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
    }));
  }
  tier.sold += qty;
  db.passes.unshift(...created);
  audit(db, u, 'Vente billets', `${qty} × ${tier.name} — ${ev.code} — ${holderName} — ${txRef}`);
  return created;
}

export function generateBatch(db, u, body) {
  requireRole(u, 'admin', 'organizer');
  const ev = findEvent(db, body.eventId);
  if (!canManageEvent(u, ev)) throw new HttpError(403, 'Vous ne pouvez générer des billets que pour vos événements.');
  const tier = ev.tiers.find(t => t.name === body.tierName);
  if (!tier) throw new HttpError(400, `Catégorie ${body.tierName} introuvable.`);
  const start = Math.floor(num(body.startNumber));
  const end = Math.floor(num(body.endNumber));
  const quantity = end - start + 1;
  if (!(start >= 1) || !(quantity >= 1)) throw new HttpError(400, 'La plage de numéros est invalide.');
  if (quantity > 5000) throw new HttpError(400, '5 000 billets maximum par plage.');
  if (quantity > seatsLeft(db, ev, tier)) throw new HttpError(409, `Capacité insuffisante : seulement ${seatsLeft(db, ev, tier)} places disponibles.`);
  const unit = num(body.unitPriceUSD) > 0 ? round2(num(body.unitPriceUSD)) : tier.priceUSD;
  const fee = round2(unit * (ev.commissionRatePercent / 100));
  const batchId = newId('batch');
  const batchNumber = nextReference('PLG', db.batches.map(b => b.batchNumber));
  const label = str(body.distributorName, 120) || 'Porteur';
  const passes = [];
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
      soldById: u.id, soldByName: u.name,
    }));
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
  audit(db, u, 'Génération plage', `${batchNumber} — ${quantity} × ${tier.name} — ${ev.code}`);
  return { batch, passes };
}

export function setPassBlacklist(db, u, id, blacklisted, reason) {
  const pass = db.passes.find(p => p.id === id);
  if (!pass) throw new HttpError(404, 'Billet introuvable.');
  const ev = db.events.find(e => e.id === pass.eventId);
  if (!canManageEvent(u, ev)) throw new HttpError(403, 'Action réservée à l\'organisateur de l\'événement ou à l\'administrateur.');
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
  const pass = db.passes.find(p => p.passCode.toUpperCase() === code);
  const log = (result, notes, p) => {
    const entry = {
      id: newId('log'), timestamp: at, passId: p?.id, passCode: p?.passCode || code,
      holderName: p?.holderName || 'Inconnu', eventId: p?.eventId || '', eventTitle: p?.eventTitle || 'Non identifié',
      tierName: p?.tierName || '—', gate, scannedBy: u.name, scannedById: u.id, result,
      notes: manual ? `Saisie manuelle — ${notes}` : notes,
      manual: manual || undefined,
      recordedAt: manual ? nowIso() : undefined,
      offlineSynced: opts.offline || undefined,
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
  if (sig !== null && !verifyPassSignature(db.secret, pass, sig)) {
    log('invalid_unknown', 'Signature du QR invalide : billet falsifié', pass);
    return { outcome: 'not_found' };
  }
  if (opts.rejectTestPasses && pass.testPayment) {
    log('invalid_unknown', 'Billet de test (paiement simulé) : non valable en exploitation', pass);
    return { outcome: 'not_found', pass, testPass: true };
  }
  const passEvent = db.events.find(e => e.id === pass.eventId);
  if (passEvent && passEvent.status === 'completed') {
    log('invalid_unknown', `Événement clôturé (${pass.eventTitle})`, pass);
    return { outcome: 'not_found', pass, eventClosed: true };
  }
  if (restrictEvent && pass.eventId !== restrictEvent) {
    log('invalid_unknown', `Billet d'un autre événement (${pass.eventTitle})`, pass);
    return { outcome: 'not_found', pass, wrongEvent: true };
  }
  pass.scanAttempts = (pass.scanAttempts || 0) + 1;
  if (pass.status === 'blacklisted' || pass.status === 'cancelled') {
    log('blacklisted_denied', `Billet bloqué : ${pass.blacklistReason || pass.status}`, pass);
    return { outcome: 'blacklisted', pass };
  }
  if (pass.status === 'used') {
    log('duplicate_denied', `Déjà entré le ${new Date(pass.checkedInAt).toLocaleString('fr-FR', { timeZone: 'Africa/Kinshasa' })} (${pass.checkedInGate || ''}, ${pass.checkedInBy || ''})`, pass);
    return { outcome: 'fraud_duplicate', pass, previousCheckIn: pass.checkedInAt };
  }
  Object.assign(pass, { status: 'used', checkedInAt: at, checkedInGate: gate, checkedInBy: u.name });
  if (pass.batchId) {
    const b = db.batches.find(x => x.id === pass.batchId);
    if (b) b.scannedCount = (b.scannedCount || 0) + 1;
  }
  log('granted', `Entrée autorisée — ${pass.tierName}${pass.rangeIndex ? ` (N° ${pass.rangeIndex})` : ''}`, pass);
  return { outcome: 'valid_entry', pass };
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
    .map(s => ({ raw: String(s?.qr || s?.passCode || s?.code || ''), gate: s?.gate, t: Date.parse(s?.timestamp) }))
    .map(s => ({ ...s, t: Number.isFinite(s.t) && s.t <= now && s.t > now - 7 * 86400000 ? s.t : now }))
    .sort((a, b) => a.t - b.t);
  return ordered.map(s => {
    const code = parseScanned(s.raw).code;
    try {
      return { code, outcome: scan(db, u, { code: s.raw, gate: s.gate }, { ...opts, timestamp: new Date(s.t).toISOString(), offline: true }).outcome };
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

/** Catalogue public : événements ouverts à la vente en ligne, places restantes par catégorie. */
export function publicCatalog(db, now = Date.now()) {
  const reserved = reservedMap(db, now);
  return db.events
    .filter(e => e.status !== 'completed' && e.onlineSale !== false && Date.parse(e.eventDate) > now - SIX_HOURS)
    .sort((a, b) => Date.parse(a.eventDate) - Date.parse(b.eventDate))
    .map(e => ({
      id: e.id, code: e.code, title: e.title, category: e.category, description: e.description || '',
      venue: e.venue, city: e.city, eventDate: e.eventDate, organizerName: e.organizerName,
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

export function createOrder(db, u, body, { provider }) {
  requireRole(u, CLIENT);
  db.orders ||= [];
  expireOrders(db);
  const ev = findEvent(db, str(body.eventId, 80));
  if (ev.status === 'completed' || ev.onlineSale === false) throw new HttpError(409, 'La vente en ligne est fermée pour cet événement.');
  if (Date.parse(ev.eventDate) < Date.now() - SIX_HOURS) throw new HttpError(409, 'Cet événement est passé.');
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

  const method = body.method === 'card' ? 'card' : 'mobile';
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
  db.orders.unshift(order);
  if (db.orders.length > 200000) db.orders = db.orders.filter((o, i) => i < 150000 || o.status === 'paid' || o.status === 'pending' || o.status === 'refund_required');
  audit(db, u, 'Commande en ligne', `${order.reference} — ${qty} × ${tier.name} — ${ev.code} — ${totalUSD} $`);
  if (totalUSD === 0) issueOrder(db, order, 'Billet gratuit');
  return order;
}

/** Paiement confirmé : émission des billets (idempotent). */
export function issueOrder(db, order, note) {
  if (order.status === 'paid') return order;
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
  const passes = order.holderNames.map(holderName => buildPass(db, ev, tier.name, {
    holderName, holderPhone: order.userPhone,
    pricePaidUSD: order.unitPriceUSD, platformFeeUSD: fee, netOrganizerUSD: round2(order.unitPriceUSD - fee),
    paymentRail: rail, transactionReference: order.reference, discountLabel: order.discountLabel,
    soldByName: 'Vente en ligne', buyerUserId: order.userId, orderId: order.id, onlineSale: true,
    testPayment: order.testMode || undefined,
  }));
  tier.sold += passes.length;
  db.passes.unshift(...passes);
  Object.assign(order, { status: 'paid', paidAt: nowIso(), passIds: passes.map(p => p.id), paymentNote: note || undefined, failureReason: undefined });
  audit(db, null, 'Vente en ligne payée', `${order.reference} — ${passes.length} billet(s) — ${order.amount} ${order.currency}`);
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
export function collectedByPlatform(p, admins) {
  if (p.status === 'cancelled' || p.testPayment || p.isBatchTicket) return false;
  return !!p.onlineSale || admins.has(p.soldById);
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

export function requestPayout(db, u, body) {
  requireRole(u, 'admin', 'organizer');
  const ev = findEvent(db, body.eventId);
  if (!canManageEvent(u, ev)) throw new HttpError(403, 'Reversement réservé à l\'organisateur de l\'événement.');
  const amount = round2(num(body.amountUSD));
  if (!(amount > 0)) throw new HttpError(400, 'Montant invalide.');
  const available = payoutBalance(db, ev.id);
  if (amount > available) throw new HttpError(409, `Montant supérieur au solde reversable (${available} $ : ventes en ligne et ventes encaissées par l'administration, moins les reversements déjà demandés).`);
  const dest = str(body.destinationAccount, 80);
  if (!dest) throw new HttpError(400, 'Compte de destination obligatoire.');
  const p = {
    id: newId('pay'), eventId: ev.id, eventTitle: ev.title, organizerName: ev.organizerName, organizerPhone: ev.organizerPhone,
    amountUSD: amount, availableAtRequestUSD: available, paymentRail: RAILS.includes(body.paymentRail) ? body.paymentRail : 'M-Pesa', destinationAccount: dest,
    status: 'pending', requestedAt: nowIso(), requestedBy: u.name,
  };
  db.payouts.unshift(p);
  audit(db, u, 'Demande de reversement', `${amount} $ — ${ev.code} — ${dest}`);
  return p;
}

export function decidePayout(db, u, id, body) {
  requireRole(u, 'admin');
  const p = db.payouts.find(x => x.id === id);
  if (!p) throw new HttpError(404, 'Reversement introuvable.');
  if (p.status !== 'pending') throw new HttpError(409, 'Reversement déjà traité.');
  if (body.status === 'completed') {
    const ref = str(body.reference, 80);
    if (!ref) throw new HttpError(400, 'Référence du transfert obligatoire.');
    Object.assign(p, { status: 'completed', completedAt: nowIso(), transferReference: ref, decidedBy: u.name });
  } else if (body.status === 'rejected') {
    Object.assign(p, { status: 'rejected', completedAt: nowIso(), rejectReason: str(body.reason, 200), decidedBy: u.name });
  } else throw new HttpError(400, 'Décision invalide.');
  audit(db, u, 'Décision reversement', `${p.id} → ${p.status}`);
  return p;
}

// ---------------------------------------------------------------------------
// Paramètres
// ---------------------------------------------------------------------------
export function updateSettings(db, u, body) {
  requireRole(u, 'admin');
  // Tout est validé sur une copie, puis appliqué d'un coup (pas de réglage à moitié enregistré).
  const s = structuredClone(db.settings);
  if (body.organizationName !== undefined) s.organizationName = str(body.organizationName, 120);
  if (body.brandName !== undefined) s.brandName = str(body.brandName, 60) || BRAND_DEFAULTS.brandName;
  if (body.logoText !== undefined) s.logoText = str(body.logoText, 4).toUpperCase() || BRAND_DEFAULTS.logoText;
  if (body.homeTitle !== undefined) s.homeTitle = str(body.homeTitle, 120) || BRAND_DEFAULTS.homeTitle;
  if (body.homeSubtitle !== undefined) s.homeSubtitle = str(body.homeSubtitle, 400);
  if (body.footerText !== undefined) s.footerText = str(body.footerText, 200);
  if (body.phone !== undefined) s.phone = str(body.phone, 40);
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
    for (const k of ['CDF', 'XOF', 'EUR']) {
      const v = num(body.rates[k]);
      if (!(v > 0)) throw new HttpError(400, `Taux ${k} invalide.`);
      r[k] = v;
    }
    s.rates = r;
    s.ratesUpdatedAt = nowIso();
  }
  if (body.require2fa !== undefined) s.require2fa = body.require2fa === true;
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
const ANON = 'Anonyme';

/** Toutes les données personnelles d'un compte (droit d'accès et de portabilité), au format JSON. */
export function exportPersonalData(db, u) {
  const own = db.passes.filter(p => p.buyerUserId === u.id);
  return {
    exportedAt: nowIso(),
    privacyPolicyVersion: PRIVACY_VERSION,
    account: (({ id, name, login, phone, email, role, createdAt, lastLoginAt, consentAt, privacyVersion, totpEnabled }) =>
      ({ id, name, login, phone, email, role, createdAt, lastLoginAt, consentAt, privacyVersion, totpEnabled: !!totpEnabled }))(u),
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
    Object.assign(u, {
      name: label, phone: '', email: undefined, login: `supprime-${u.id}`, active: false,
      passwordHash: `supprime:${crypto.randomBytes(16).toString('hex')}`, deletedAt: nowIso(),
    });
  }
  // Journal d'audit : nom, identifiant (téléphone) et e-mail du client remplacés.
  if (cleanAudit) {
    for (const a of db.audit) {
      if (ids.has(a.userId)) a.userName = label;
      if (traces.some(t => String(a.details).includes(t))) a.details = traces.reduce((d, t) => d.split(t).join(ANON), String(a.details));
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
  if (n) audit(db, null, 'Conservation des données', `${n} élément(s) anonymisé(s) (plus de ${months} mois)`);
  return n;
}

/** Y a-t-il quelque chose à anonymiser ? (lecture seule, pour ne pas écrire inutilement) */
export function retentionDue(db, now = Date.now()) {
  const months = db.settings?.retentionMonths ?? DEFAULT_RETENTION_MONTHS;
  if (!(months > 0)) return false;
  const cutoff = now - months * 30.44 * 86400_000;
  if (db.events.some(e => !e.personalDataPurgedAt && Date.parse(e.eventDate) < cutoff)) return true;
  if (db.audit.some(a => !a.anonymized && a.action === 'Vente billets' && Date.parse(a.at) < cutoff)) return true;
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
