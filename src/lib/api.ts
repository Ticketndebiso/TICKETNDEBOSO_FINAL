// src/lib/api.ts — appels au serveur Ticket Nde Biso (session par cookie sécurisé).
import type { AccessLogEntry, EventTicketPass, OrganizerPayout, TicketBatchRange, TicketingEvent, UserRole } from '../types';

export interface ServerUser {
  id: string;
  name: string;
  login: string;
  phone: string;
  email?: string;
  /** Double authentification activée (administrateurs, organisateurs). */
  totpEnabled?: boolean;
  /** « client » : acheteur inscrit en ligne ; les autres rôles sont le personnel. */
  role: UserRole | 'client';
  active: boolean;
  mustChangePassword: boolean;
  /** Double authentification exigée par l'administrateur mais pas encore activée : écran d'activation. */
  mustSetup2fa?: boolean;
  /** Compte client anonymisé (droit à l'effacement). */
  deletedAt?: string;
  lockedUntil?: number;
  lastLoginAt?: string;
  createdAt: string;
  // ----- Organisateurs -----
  /** Structure (ou nom d'artiste) déclarée à l'inscription. */
  organizationName?: string;
  /** Inscrit lui-même sur le site public (sinon créé par l'administrateur). */
  selfRegistered?: boolean;
  /** Compte organisateur : en attente, validé ou suspendu par l'administrateur. */
  organizerStatus?: 'pending' | 'approved' | 'suspended';
  /** Type d'événements choisi à l'inscription (concert, concert-pro, online). */
  requestedPlan?: string;
  /** Formule (commission) attribuée par l'administrateur à la validation du compte. */
  plan?: string;
  organizerReason?: string;
  organizerDecidedAt?: string;
  /** Contrat de billetterie et accord de partenariat acceptés (version, date). */
  contractVersion?: string;
  contractAcceptedAt?: string;
  /** Coordonnées de transfert des reversements (vérifiées par l'Admin financier). */
  payoutInfo?: PayoutInfo;
  /** Écran d'accueil obligatoire de l'organisateur. */
  onboarding?: { documentsAccepted: boolean; payoutInfo: boolean; done: boolean; version: string } | null;
  mustOnboard?: boolean;
  /** Vérifications restantes (compte inscrit en ligne) : téléphone, et e-mail pour les organisateurs. */
  mustVerify?: Array<'phone' | 'email'>;
  /** Destinations masquées des codes (« +243 81•••••78 »). */
  verifyTo?: Partial<Record<'phone' | 'email', string>>;
  phoneVerifiedAt?: string;
  emailVerifiedAt?: string;
  verifyRequired?: Array<'phone' | 'email'>;
  // ----- 2.6.0 -----
  /** Responsable commercial : région. */
  region?: string;
  /** Organisateur ou partenaire (comptes ouverts par l'administrateur). */
  accountKind?: 'organizer' | 'partner';
  /** Pièces vérifiées par l'administrateur avant l'ouverture du compte. */
  documentsVerified?: { list: string[]; at: string; by: string; note?: string };
  controlled?: boolean;
  /** Membre de l'équipe ajouté après l'installation, en attente de confirmation par un autre membre. */
  teamPending?: { by: string; at: string };
}

export const TEAM_ROLES = ['ceo', 'commercial', 'finance'] as const;
export const TEAM_LABEL: Record<'ceo' | 'commercial' | 'finance', string> = { ceo: 'Chef d\'entreprise', commercial: 'Responsable commercial (région)', finance: 'Admin financier' };
/** 2.11.0 : compte Mobile Money de l'entreprise (un par opérateur). */
export interface MomoAccount { operator: string; accountNumber: string; accountName: string }
export interface MomoStatus { configured: boolean; accounts: Array<{ operator: string; label: string }>; missing: string[]; collectionOperator: string; commissionOperator: string; updatedAt: string | null; updatedBy: string | null; pending?: { by: string; byRole: string; at: string; collectionOperator: string; commissionOperator: string; accounts: string[] } | null }
export const MOMO_OPERATORS = ['M-Pesa', 'Orange Money', 'Airtel Money'] as const;
export interface TreasuryPart { tickets: number; collectedUSD: number; commissionUSD: number; organizersShareUSD: number }
export interface Treasury {
  online: TreasuryPart; cash: TreasuryPart; test: TreasuryPart;
  collectedUSD: number; commissionUSD: number; organizersShareUSD: number; paidOutUSD: number; inProgressUSD: number; inProgress: number;
  commissionTransferredUSD: number; commissionToTransferUSD: number; commissionToReturnUSD?: number; expectedCollectionBalanceUSD: number; realCollectionBalanceUSD?: number; owedToOrganizersUSD: number;
  cashDepositedUSD?: number; cashNotDepositedUSD?: number;
  /** 2.10.0 : argent reçu pour des commandes sans billet, à rendre aux clients ; déjà remboursé. */
  refundDueUSD?: number; refundDue?: number; refundedUSD?: number;
  accounts: { collection: string; commission: string };
  momo: MomoStatus;
}
export interface RefundRow { id: string; kind?: 'order' | 'guichet'; tickets?: number; reference: string; eventId: string; eventTitle: string; status: 'refund_required' | 'refunded'; totalUSD: number; amount: number; currency: string; method: string; userName?: string; userPhone?: string; payPhone?: string; failureReason?: string; paidAt?: string; refundedAt?: string; refundedBy?: string; refundReference?: string }
export interface Transfer { id: string; kind: 'commission' | 'commission_return' | 'deposit'; eventId?: string; amountUSD: number; reference: string; fromAccount: string; toAccount: string; at: string; by: string; note?: string }
/** Sommes dues par événement (2.7.0). */
export interface DuesPart { tickets: number; grossUSD: number; commissionUSD: number; netUSD: number }
export interface DuesRow {
  eventId: string; code: string; title: string; eventDate: string; organizerName: string; ownerId: string; status: string; commissionRatePercent: number;
  online: DuesPart; adminCash: DuesPart; organizerSales: { tickets: number; grossUSD: number }; validated: { tickets: number; netUSD: number };
  paidOutUSD: number; inProgressUSD: number; inProgress: number; cashDepositedUSD: number; netUSD: number; remainingUSD: number; cashNotDepositedUSD: number;
  /** Clôture (2.8.0) : fin signalée par l'auteur, puis événement déclaré clos par l'administrateur. */
  endSignaledAt?: string; endSignaledBy?: string; closedAt?: string; closedBy?: string;
  needsAuthorSignal: boolean; payoutOpen: boolean;
}
export interface Dues { events: DuesRow[]; totals: { netUSD: number; validatedNetUSD: number; paidOutUSD: number; inProgressUSD: number; remainingUSD: number; cashNotDepositedUSD: number } }
export type TeamStatus = Record<'ceo' | 'commercial' | 'finance', Array<{ id: string; name: string; login: string; region?: string; pending?: boolean; createdBy?: string }>>;
/** Étapes du circuit de validation d'un reversement. */
export const PAYOUT_STEPS = [
  { status: 'pending', role: 'ceo', label: 'Chef d\'entreprise' },
  { status: 'ceo_approved', role: 'commercial', label: 'Responsable commercial' },
  { status: 'commercial_approved', role: 'admin', label: 'Administrateur (validation finale)' },
  { status: 'admin_approved', role: 'finance', label: 'Admin financier (transfert)' },
] as const;
export const PAYOUT_STATUS_LABEL: Record<string, string> = {
  pending: 'Étape 1/4 — confirmation du Chef d\'entreprise',
  ceo_approved: 'Étape 2/4 — confirmation du Responsable commercial',
  commercial_approved: 'Étape 3/4 — validation finale de l\'administrateur',
  admin_approved: 'Étape 4/4 — transfert par l\'Admin financier',
  completed: 'Payé',
  rejected: 'Refusé',
};
export const isPayoutOpen = (s: string) => s === 'pending' || s === 'ceo_approved' || s === 'commercial_approved' || s === 'admin_approved';

export interface PayoutInfo {
  method: 'mobile' | 'bank';
  operator?: string; bankName?: string;
  accountNumber: string; accountName: string;
  updatedAt?: string; verifiedAt?: string; verifiedBy?: string;
}
/** Coordonnées de transfert lisibles. */
export const payoutLabel = (i?: PayoutInfo | null) => !i ? '' : i.method === 'bank'
  ? `${i.bankName} — ${i.accountNumber} — ${i.accountName}`
  : `${i.operator} +${i.accountNumber} — ${i.accountName}`;

export interface Plan { id: string; name: string; percent: number; description: string }
export interface PartnerLevel { name: string; percent: number; condition: string }
export interface ContactMessage { id: string; at: string; name: string; email?: string; phone?: string; topic: string; message: string; handled: boolean; handledBy?: string }

export interface PromoCode { code: string; percent: number; active?: boolean; /** utilisable sur la billetterie en ligne */ online?: boolean }

/** Textes personnalisables (Administration → Personnalisation). */
export interface Brand {
  brandName: string; logoText: string; /** 2.10.2 : logo ajouté par l'administrateur ('' : sigle) */ logoUrl?: string; homeTitle: string; homeSubtitle: string; footerText: string;
  organizationName?: string; phone?: string;
  contactEmail?: string; contactAddress?: string; whatsapp?: string; contactHours?: string;
  plans?: Plan[]; partnerLevels?: PartnerLevel[];
  showVisitorCounter?: boolean;
}
export const DEFAULT_BRAND: Brand = { brandName: 'Ticket Nde Biso', logoText: 'TNB', homeTitle: 'Vos billets en quelques minutes', homeSubtitle: '', footerText: '' };

export interface ServerSettings extends Partial<Brand> {
  organizationName: string;
  /** Objectifs de l'entreprise (Chef d'entreprise et administrateur seulement). */
  objectives?: Objectives;
  phone?: string;
  defaultCommissionPercent?: number;
  maxDiscountPercent?: number;
  /** 2.13.0 : invitations gratuites autorisées aux organisateurs (% de la capacité). */
  maxInvitationPercent?: number;
  promoCodes?: PromoCode[];
  gates?: string[];
  rates: { USD: number; CDF: number; XOF: number; EUR: number };
  ratesUpdatedAt?: string | null;
  backup?: { enabled?: boolean; intervalHours?: number; keep?: number };
  /** Double authentification obligatoire (administrateurs et organisateurs). */
  require2fa?: boolean;
  /** Durée de conservation des données personnelles après l'événement, en mois (0 = sans limite). */
  retentionMonths?: number;
  contactEmail?: string; contactAddress?: string; whatsapp?: string; contactHours?: string;
  plans?: Plan[]; partnerLevels?: PartnerLevel[];
  /** 3.0.8 : prix des invitations des hôtes et paliers dégressifs par commande. */
  invitationPriceUSD?: number; eventPublishFeeUSD?: number; invitationTiers?: Array<{ min: number; priceUSD: number }>;
  /** 3.10.92 : paiement de publication d'un événement d'hôte, activé ou désactivé par l'Administrateur ou le Chef d'entreprise. */
  publishFee?: PublishFeeStatus;
  /** Contrat, article 7.3 : part du solde reversable avant l'événement (tous les organisateurs). */
  payoutBeforeEventPercent?: number;
  /** Comptes Mobile Money de l'entreprise (équipe et administrateur seulement). */
  momoAccounts?: MomoAccount[]; collectionOperator?: string; commissionOperator?: string;
  /** Service financier : demandes de reversement et demandes de modification. */
  financeEmail?: string;
}

export interface AuditEntry {
  id: string; at: string; userName: string; action: string; details: string;
  /** 2.13.0 : journal chaîné (numéro d'ordre, adresse, requête, empreintes). */
  seq?: number; role?: string; ip?: string; req?: string; hash?: string; prev?: string;
}
export interface AuditVerification {
  ok: boolean; total: number; chained: number; legacy: number; masked: number; sealed: boolean;
  firstSeq: number | null; lastSeq: number | null;
  issues: Array<{ seq?: number; id?: string; at?: string; problem: string }>;
}

// ----- Vente en ligne -----
export interface PublicTier { name: string; priceUSD: number; available: number }
export interface PublicEvent {
  id: string; code: string; title: string; category: string; description: string;
  venue: string; city: string; eventDate: string; organizerName: string; tiers: PublicTier[];
  /** Photo de l'événement (null : pas de photo). */
  imageUrl?: string | null;
}
export interface PaymentInfo { provider: 'simulation' | 'flexpay' | 'off'; label: string; testMode: boolean; methods: Array<'mobile'>; available: boolean }
export interface PublicCatalog { eventPublishFeeUSD?: number; invitationPriceTiers?: Array<{ min: number; priceUSD: number }>; organizationName: string; phone: string; brand?: Brand; googleClientId?: string; invitationPriceUSD?: number; rates: { CDF: number }; payment: PaymentInfo; events: PublicEvent[] }

export type OrderStatus = 'pending' | 'paid' | 'failed' | 'expired' | 'refund_required' | 'refunded';
export interface OnlineOrder {
  id: string; reference: string; userId: string; userName: string; userPhone: string;
  eventId: string; eventCode: string; eventTitle: string; eventDate: string; venue: string;
  tierName: string; quantity: number; holderNames: string[];
  unitPriceUSD: number; totalUSD: number; discountLabel?: string;
  currency: 'USD' | 'CDF'; amount: number; method: 'mobile' | 'card'; payPhone: string | null;
  provider: string; testMode: boolean; status: OrderStatus;
  createdAt: string; expiresAt: string; paidAt?: string; failureReason?: string; paymentNote?: string;
  paymentAction?: { type: 'wait' | 'redirect' | 'simulate'; message?: string; url?: string };
  /** Réponse de la passerelle non reçue au lancement du paiement : à vérifier. */
  gatewayUncertain?: boolean;
  providerOrderNumber?: string | null;
  passes?: EventTicketPass[];
}

export interface OrderStats { paid: number; tickets: number; totalUSD: number; pending: number; failed: number; refund: number }

export interface PublishFeeDecision { enabled: boolean; amountUSD: number; at: string; by: string; byId: string; byRole: string; quarter: string; window?: 'début' | 'fin'; outsideWindow?: boolean; confirmed?: boolean; reason?: string }
export interface PublishFeeStatus { enabled: boolean; amountUSD: number; effectiveUSD: number; quarter: string; windowKind: 'début' | 'fin' | null; inWindow: boolean; dueNow: boolean; decision: PublishFeeDecision | null; history: PublishFeeDecision[] }
export interface ServerState {
  version: number;
  orders?: OnlineOrder[];
  orderStats?: OrderStats;
  /** Solde reversable par événement (argent encaissé par la plateforme). */
  balances?: Record<string, number>;
  settings: ServerSettings;
  events: TicketingEvent[];
  batches: TicketBatchRange[];
  passes: EventTicketPass[];
  logs: AccessLogEntry[];
  payouts: OrganizerPayout[];
  users: ServerUser[];
  audit: AuditEntry[];
  /** Administrateur : messages du formulaire « Nous contacter ». */
  messages?: ContactMessage[];
  /** Administrateur : version en vigueur du contrat et de l'accord de partenariat. */
  documents?: { version: string; contract: string | null; partnership: string | null; updatedAt: string | null };
  /** Administrateur et équipe : trésorerie, virements des commissions, équipe de validation. */
  treasury?: Treasury;
  transfers?: Transfer[];
  team?: TeamStatus;
  /** Sommes dues par événement (organisateur : les siennes ; équipe et administrateur : toutes). */
  dues?: Dues;
  /** 2.10.0 : commandes payées sans billet (à rembourser) ou remboursées. */
  refunds?: RefundRow[];
  /** Chef d'entreprise (et administrateur, en lecture) : analyse prédictive et objectifs (2.9.0). */
  analytics?: Analytics;
}

/** Analyse prédictive (2.9.0) : chiffres agrégés, aucune donnée d'acheteur. */
export type ObjectiveMetric = 'grossUSD' | 'commissionUSD' | 'tickets' | 'events' | 'organizers';
export type ObjectivePeriod = 'month' | 'quarter' | 'year';
export type MetricSet = Record<ObjectiveMetric, number>;
export interface Objectives { month?: Partial<MetricSet> & { updatedAt?: string; updatedBy?: string }; quarter?: Partial<MetricSet> & { updatedAt?: string; updatedBy?: string }; year?: Partial<MetricSet> & { updatedAt?: string; updatedBy?: string } }
export interface Analytics {
  generatedAt: string;
  months: Array<MetricSet & { key: string }>;
  forecast: Array<{ key: string; grossUSD: number; grossUSDLow: number; grossUSDHigh: number; commissionUSD: number; commissionUSDLow: number; commissionUSDHigh: number; tickets: number; ticketsLow: number; ticketsHigh: number }>;
  reliable: boolean;
  historyMonths: number;
  last30: MetricSet;
  periods: Record<ObjectivePeriod, { start: string; end: string; elapsedDays: number; remainingDays: number; totalDays: number; actual: MetricSet; projected: MetricSet; target: Partial<MetricSet> & { updatedAt?: string; updatedBy?: string } }>;
  events: Array<{ eventId: string; code: string; title: string; eventDate: string; organizerName: string; sold: number; capacity: number; velocityPerDay: number; daysLeft: number; projectedSold: number; projectedFillPercent: number; risk: 'low' | 'medium' | 'high' }>;
  objectives: Objectives;
}

/**
 * Le serveur n'envoie pas le contenu du QR en double : il se reconstruit à partir du code et de la
 * signature (même format que le serveur). Les agents ne reçoivent pas la signature : pas de QR.
 */
export function withQrPayload<T extends { passCode: string; qrSignature?: string; qrPayload?: string }>(p: T): T {
  if (p.qrPayload || !p.qrSignature) return p;
  const sig = p.qrSignature.replace(/^HMAC-SHA256:/, '');
  return { ...p, qrPayload: JSON.stringify({ v: 2, code: p.passCode, sig }) };
}

/** Numéro pour wa.me : 0812345678 / +243 81… → 243812345678. */
export function waNumber(phone: string): string {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('0') && d.length === 10) d = `243${d.slice(1)}`;
  return d;
}

export class ApiError extends Error {
  constructor(public status: number, message: string, public data: any = null) { super(message); }
  /** Le serveur attend le code de double authentification. */
  get needOtp() { return !!this.data?.needOtp; }
  /** Action sensible : confirmation d'identité demandée (et non faite). */
  get needConfirm() { return !!this.data?.needConfirm; }
}

export const SESSION_EXPIRED_EVENT = 'kolapass:session-expired';
/** La double authentification vient d'être rendue obligatoire pour ce compte : afficher l'écran d'activation. */
export const NEED_2FA_EVENT = 'kolapass:need-2fa';

/**
 * Actions sensibles : le serveur demande de confirmer son identité (mot de passe + code 2FA). L'application
 * enregistre ici la fenêtre de confirmation ; elle renvoie true une fois l'identité confirmée.
 */
let confirmIdentity: (() => Promise<boolean>) | null = null;
export function setConfirmIdentityHandler(fn: (() => Promise<boolean>) | null) { confirmIdentity = fn; }

/** À appeler avant un téléchargement ou un envoi de fichier sensible : demande la confirmation si besoin. */
export async function ensureConfirmed(): Promise<void> {
  await api('GET', '/api/auth/confirmed');
}

// 2.13.0 : organisateur d'invitations SANS compte : lien personnel (jeton) conservé dans ce navigateur.
const HOST_TOKEN_KEY = 'tnb-host-token';
let guestMode = false;
export const setGuestMode = (on: boolean) => { guestMode = on; };
export const getHostToken = (): string => { try { return localStorage.getItem(HOST_TOKEN_KEY) || ''; } catch { return ''; } };
export const setHostToken = (t: string) => { try { if (t) localStorage.setItem(HOST_TOKEN_KEY, t); else localStorage.removeItem(HOST_TOKEN_KEY); } catch { /* stockage indisponible */ } };

export async function api<T = any>(method: string, url: string, body?: unknown, retried = false): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      credentials: 'same-origin',
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        'X-Requested-With': 'kolapass',
        ...(guestMode && getHostToken() && /^\/api\/(host\/(?!kyc|phone|email)|orders\/)/.test(url) ? { 'X-Host-Token': getHostToken() } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError(0, 'Serveur injoignable : vérifiez le réseau.');
  }
  let json: any = null;
  try { json = await res.json(); } catch { /* réponse vide */ }
  if (!res.ok) {
    if (res.status === 401 && !url.startsWith('/api/auth/')) window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
    // 2FA à activer, ou écran d'accueil de l'organisateur à compléter : on recharge le compte (écran dédié).
    if (res.status === 403 && (json?.need2faSetup || json?.needOnboarding || json?.needVerification)) window.dispatchEvent(new Event(NEED_2FA_EVENT));
    // Confirmation d'identité demandée : on l'affiche, puis on refait la même requête une fois.
    if (res.status === 403 && json?.needConfirm && !retried && confirmIdentity && await confirmIdentity()) {
      return api<T>(method, url, body, true);
    }
    throw new ApiError(res.status, json?.error || `Erreur ${res.status}`, json);
  }
  return json as T;
}

/** Opération métier : renvoie `result` (le serveur renvoie { result, version }). */
export async function op<T = any>(method: string, url: string, body?: unknown): Promise<T> {
  const r = await api<{ result: T }>(method, url, body ?? {});
  return r.result;
}
