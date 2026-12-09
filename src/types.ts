export type CurrencyCode = 'USD' | 'CDF' | 'XOF' | 'EUR';

export type BusinessSector = 'pharmacy' | 'salon';

export type SalonTier = 'Simple' | 'Haut de Gamme';

export type PharmacyCategory =
  | 'Antibiotiques & Anti-infectieux'
  | 'Antalgiques & Anti-inflammatoires'
  | 'Vitamines & Compléments DCI'
  | 'Dermatologie & Soins Plaies'
  | 'Matériel Médical & Injectables'
  | 'Pédiatrie & Sirop';

export type SalonCategory =
  | 'Coiffure & Coupe Homme/Femme'
  | 'Barbier & Soins Barbe VIP'
  | 'Tresses, Nattes & Extensions'
  | 'Coloration & Mèches Haute Couture'
  | 'Soins Kératine, Botox & Lissage'
  | 'Vente Produits Capillaires & Sérums';

export type ProductCategory = PharmacyCategory | SalonCategory;

export interface Product {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  category: ProductCategory;
  sector: BusinessSector;
  costPriceUSD: number;
  salePriceUSD: number;
  stock: number;
  minStockAlert: number;
  unit: string;
  supplier: string;
  updatedAt: string;
  // Spécifique Pharmacie & Dépôt pharmaceutique
  activeMolecule?: string; // DCI (Principe actif)
  dosage?: string; // ex: 500mg, Sirop 125ml
  batchNumber?: string; // N° de Lot
  expiryDate?: string; // Date de péremption YYYY-MM-DD
  requiresPrescription?: boolean; // Ordonnance médicale obligatoire
  // Spécifique Salon de Coiffure (Simple & Haut de Gamme)
  isService?: boolean; // Vrai si prestation coiffure, faux si produit de soin
  salonTier?: SalonTier; // Simple vs Haut de Gamme VIP
  durationMinutes?: number; // Durée de la prestation
  defaultStylist?: string; // Coiffeur / Styliste référent
}

export interface CartItem {
  product: Product;
  quantity: number;
  discountPercent: number;
  prescriptionNumber?: string;
  prescribingDoctor?: string;
  assignedStylist?: string;
  salonTier?: SalonTier;
}

export type PaymentMethod = 'cash' | 'mobile_money' | 'card' | 'credit';

export type MobileMoneyOperator =
  | 'M-Pesa'
  | 'Orange Money'
  | 'Airtel Money'
  | 'Wave'
  | 'MTN MoMo';

export interface SaleItemSnapshot {
  productId: string;
  sku: string;
  name: string;
  quantity: number;
  unitPriceUSD: number;
  costPriceUSD: number;
  discountPercent: number;
  lineTotalUSD: number;
  dosage?: string;
  batchNumber?: string;
  expiryDate?: string;
  requiresPrescription?: boolean;
  assignedStylist?: string;
  salonTier?: SalonTier;
  isService?: boolean;
}

export interface SaleRecord {
  id: string;
  receiptNumber: string;
  createdAt: string;
  cashierName: string;
  sector: BusinessSector;
  customerId?: string;
  customerName: string;
  customerPhone?: string;
  prescriptionRef?: string;
  prescribingDoctor?: string;
  assignedStylist?: string;
  tipAmountUSD?: number;
  items: SaleItemSnapshot[];
  subtotalUSD: number;
  discountUSD: number;
  taxUSD: number;
  totalUSD: number;
  profitUSD: number;
  currencyUsed: CurrencyCode;
  exchangeRateUsed: number;
  paymentMethod: PaymentMethod;
  mobileOperator?: MobileMoneyOperator;
  mobilePhone?: string;
  transactionRef?: string;
  amountTenderedUSD: number;
  changeDueUSD: number;
  status: 'completed' | 'refunded';
  note?: string;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  email?: string;
  totalPurchasesUSD: number;
  creditBalanceUSD: number;
  lastVisit: string;
  notes?: string;
}

export interface StockMovement {
  id: string;
  productId: string;
  productName: string;
  sku: string;
  type: 'in' | 'sale' | 'adjustment' | 'refund';
  quantityDelta: number;
  previousStock: number;
  newStock: number;
  note: string;
  createdAt: string;
}

export interface BarcodeBatchRecord {
  id: string;
  batchCode: string;
  startBarcode: string;
  endBarcode: string;
  quantity: number;
  codes: string[];
  label: string;
  authorizedBy: string;
  createdAt: string;
}

export interface SaaSTenant {
  id: string;
  storeName: string;
  ownerName: string;
  phone: string;
  city: string;
  businessType:
    | 'Pharmacie & Dépôt Pharmaceutique'
    | 'Salon de Coiffure Haut de Gamme'
    | 'Salon de Coiffure & Barbier Simple';
  plan: 'Starter' | 'Business' | 'Enterprise';
  monthlyFeeUSD: number;
  billingStatus: 'Actif' | 'Essai gratuit' | 'Retard de paiement';
  terminalsCount: number;
  joinedAt: string;
  nextBillingDate: string;
  licenseKey: string;
}

export interface StoreSettings {
  storeName: string;
  address: string;
  phone: string;
  taxId: string;
  cashierName: string;
  receiptFooter: string;
  defaultCurrency: CurrencyCode;
  taxRatePercent: number;
  adminPassword: string;
  rates: Record<CurrencyCode, number>;
  sector: BusinessSector;
  pharmacyLicenseNumber?: string;
  availableStylists: string[];
}

// ============================================================================
// PROJET 2 : KOLAPAY — LIENS DE PAIEMENT, FACTURATION & API FINTECH
// ============================================================================

export type FintechRail =
  | 'M-Pesa'
  | 'Orange Money'
  | 'Airtel Money'
  | 'Wave'
  | 'MTN MoMo'
  | 'Visa / Mastercard'
  | 'Mobile Money'
  | 'Espèces';

export interface PaymentLinkItem {
  id: string;
  shortCode: string;
  title: string;
  description: string;
  amountUSD: number;
  merchantName: string;
  clicksCount: number;
  salesCount: number;
  totalCollectedUSD: number;
  collectCustomerAddress: boolean;
  status: 'active' | 'archived';
  createdAt: string;
}

export interface InvoiceRecord {
  id: string;
  invoiceNumber: string;
  clientName: string;
  clientPhone: string;
  clientEmail?: string;
  description: string;
  amountUSD: number;
  dueDate: string;
  status: 'paid' | 'pending' | 'overdue';
  paidAt?: string;
  paymentRail?: FintechRail;
  createdAt: string;
}

export interface FintechTransaction {
  id: string;
  reference: string;
  sourceType: 'payment_link' | 'invoice' | 'api_web' | 'api_pos';
  sourceTitle: string;
  customerName: string;
  customerPhone: string;
  grossAmountUSD: number;
  platformFeeUSD: number;
  netMerchantUSD: number;
  paymentRail: FintechRail;
  status: 'succeeded' | 'pending' | 'failed';
  webhookStatus: '200 OK' | 'En attente';
  webhookSignature: string;
  createdAt: string;
}

export interface MerchantPayout {
  id: string;
  amountUSD: number;
  destination: string;
  status: 'completed' | 'processing';
  createdAt: string;
}

// ============================================================================
// PROJET 3 : KOLAPASS — BILLETTERIE EN LIGNE & CONTRÔLE D'ACCÈS QR CODE
// ============================================================================

export type EventCategory =
  | 'Concert & Festival'
  | 'Conférence & Business'
  | 'Formation & Masterclass'
  | 'Sport & Match'
  | 'Soirée & Gala';

export interface TicketTier {
  id: string;
  name: 'Standard' | 'VIP' | 'VVIP';
  priceUSD: number;
  capacity: number;
  sold: number;
}

export interface TicketingEvent {
  id: string;
  code: string;
  title: string;
  category: EventCategory;
  organizerName: string;
  organizerPhone: string;
  venue: string;
  city: string;
  eventDate: string;
  /** 3.10.92 : heure de fin (absente des événements créés avant : début + 6 h). Après elle, la vente se ferme et l'événement se clôture seul. */
  endsAt?: string;
  /** Clôture automatique suspendue par l'administrateur. */
  autoCloseOff?: boolean;
  tiers: TicketTier[];
  commissionRatePercent: number;
  status: 'upcoming' | 'completed';
  /** Présentation affichée aux clients sur la billetterie en ligne. */
  description?: string;
  /** Vente en ligne ouverte (défaut : oui). */
  onlineSale?: boolean;
  invitationsAllowed?: boolean;
  admission?: 'free' | 'paid';
  createdAt: string;
  /** Formule tarifaire (onglet Tarifs) : fixe la commission. */
  plan?: string;
  /** Propriétaire (organisateur). */
  ownerId?: string;
  /** Clôture (2.8.0) : fin signalée par l'auteur, puis événement déclaré clos par l'administrateur. */
  endSignaled?: { at: string; by: string; byId?: string };
  closed?: { at: string; by: string; byId?: string };
  /** 2.10.1 : événement annulé par l'administrateur (irréversible ; acheteurs remboursés). */
  cancelled?: { at: string; by: string; byId?: string; reason: string };
  /** 2.10.0 : portiques de l'événement (Standard, puis VIP et VVIP créés d'office). */
  gates?: Array<{ name: string; kind: 'Standard' | 'VIP' | 'VVIP' }>;
  /** 2.9.3 : contrôle hors ligne autorisé par l'administrateur (désactivé par défaut). */
  offlineScan?: { at: string; by: string; byId?: string; gates?: string[] };
  /** Validation par l'administrateur (absent : validé). */
  approval?: 'pending' | 'approved' | 'rejected';
  approvalReason?: string;
  approvalDecidedAt?: string;
  /** Photo affichée sur la billetterie publique. */
  imageId?: string;
  /** Événement archivé : billets, scans et commandes rangés dans un fichier d'archive ; résumé gardé ici. */
  archived?: EventArchiveSummary;
  /** 3.10.93 : événement passé « scellé » pour l'organisateur — fiche réduite, sans billets ni ventes (historique réservé à l'équipe de validation). */
  sealed?: boolean;
}

export interface EventArchiveSummary {
  at: string;
  by: string;
  file: string;
  sha256: string;
  bytes: number;
  counts: { passes: number; used: number; logs: number; orders: number; batches: number; payouts: number; media: number };
  totals: { grossUSD: number; platformFeeUSD: number; netOrganizerUSD: number; payoutsUSD: number };
  tiers: Array<{ name: string; sold: number; capacity: number }>;
}

/** admin : plateforme ; ceo, commercial, finance : équipe de validation des reversements (2.6.0). */
export type UserRole = 'admin' | 'organizer' | 'agent' | 'ceo' | 'commercial' | 'finance' | 'support';
export type TeamRole = 'ceo' | 'commercial' | 'finance';

export interface UserSession {
  id: string;
  name: string;
  phone: string;
  role: UserRole;
  token: string;
  twoFactorVerified: boolean;
  avatarUrl: string;
  assignedGate?: string;
  assignedEventId?: string;
}

export interface EventTicketPass {
  id: string;
  passCode: string; // e.g. EVT123-8F3K9X2Q (abrégé « E01-•••••••567 » pour les agents de contrôle)
  qrSignature: string;
  /** Agents : empreinte de la signature du QR, pour le contrôle hors ligne (ni code complet ni signature). */
  offlineKey?: string;
  /** 2.9.5 : portique du lot de ce billet quand le contrôle hors ligne est autorisé pour l'événement. */
  offlineGate?: string;
  jwtToken?: string;
  qrPayload?: string;
  avatarUrl?: string;
  eventId: string;
  eventTitle: string;
  eventDate: string;
  venue: string;
  tierName: 'Standard' | 'VIP' | 'VVIP';
  holderName: string;
  holderPhone: string;
  holderEmail?: string;
  /** 2.13.0 : invitation (billet gratuit et nominatif, modèle pré-établi). */
  isInvitation?: boolean;
  invitation?: { template: string; guestName: string; seat: number; seats: number; message: string; note?: string; hostName?: string };
  pricePaidUSD: number;
  platformFeeUSD: number;
  netOrganizerUSD: number;
  paymentRail: FintechRail;
  transactionReference?: string;
  status: 'valid' | 'used' | 'blacklisted' | 'cancelled';
  blacklistReason?: string;
  cancelReason?: string;
  blacklistedAt?: string;
  checkedInAt?: string;
  checkedInGate?: string;
  checkedInBy?: string;
  scanAttempts: number;
  purchasedAt: string;
  // Plage de billets (Lot organisateur)
  batchId?: string;
  batchNumber?: string;
  batchName?: string;
  rangeIndex?: number;
  rangeTotal?: number;
  // Vente en ligne
  orderId?: string;
  buyerUserId?: string;
  onlineSale?: boolean;
  testPayment?: boolean;
  isBatchTicket?: boolean;
  distributorName?: string;
  discountLabel?: string;
  soldByName?: string;
}

export interface TicketBatchRange {
  id: string;
  batchNumber: string;
  name: string;
  eventId: string;
  eventTitle: string;
  tierName: 'Standard' | 'VIP' | 'VVIP';
  unitPriceUSD: number;
  startNumber: number;
  endNumber: number;
  quantity: number;
  prefix: string;
  generatedBy: string;
  distributorName?: string;
  distributorPhone?: string;
  totalValueUSD: number;
  status: 'active' | 'archived' | 'exhausted';
  notes?: string;
  generatedAt: string;
  passIds: string[];
  scannedCount: number;
}

export interface AccessLogEntry {
  id: string;
  timestamp: string;
  passCode: string;
  eventId?: string;
  holderName: string;
  eventTitle: string;
  tierName: string;
  gate: string;
  scannedBy: string;
  result: 'granted' | 'duplicate_denied' | 'invalid_unknown' | 'blacklisted_denied';
  notes?: string;
  offlineSynced?: boolean;
  /** 2.9.3 : scan fait hors ligne alors que l'administrateur ne l'avait pas autorisé. */
  offlineUnauthorized?: boolean;
}

export interface OfflineScanItem {
  id: string;
  timestamp: string;
  passCode: string;
  /** Contenu complet du QR lu hors ligne : sa signature est vérifiée par le serveur à la synchronisation. */
  qr?: string;
  gate: string;
  scannedBy: string;
  scannedAtOffline: string;
  outcome: 'valid_entry' | 'fraud_duplicate' | 'not_found' | 'blacklisted';
}

export interface NotificationRecord {
  id: string;
  recipientPhone: string;
  recipientEmail?: string;
  recipientName: string;
  passCode: string;
  eventTitle: string;
  channel: 'whatsapp' | 'email' | 'sms';
  status: 'sent' | 'delivered';
  messageBody: string;
  sentAt: string;
}

export interface OrganizerPayout {
  id: string;
  eventId: string;
  eventTitle: string;
  organizerName: string;
  organizerPhone: string;
  amountUSD: number;
  paymentRail: FintechRail;
  destinationAccount: string;
  /**
   * Circuit (2.8.0) : pending (Chef d'entreprise) → ceo_approved (Responsable commercial) → commercial_approved
   * (administrateur, validation finale) → admin_approved (Admin financier, transfert) → completed.
   */
  status: 'pending' | 'ceo_approved' | 'commercial_approved' | 'admin_approved' | 'completed' | 'rejected';
  /** Qui a lancé la demande : l'organisateur / partenaire, ou l'Admin financier pour son compte. */
  initiatedBy?: 'organizer' | 'finance';
  beneficiaryId?: string;
  requestedAt: string;
  requestedBy?: string;
  requestedById?: string;
  /** Référence de la demande (REV-AAAA-NNNNN). */
  reference?: string;
  completedAt?: string;
  transferReference?: string;
  rejectReason?: string;
  /** Validations successives (trois personnes distinctes). */
  approvals?: Array<{ step: string; role: TeamRole | 'admin'; by: string; at: string; decision: 'approved' | 'completed' | 'rejected'; reason?: string }>;
  /** Modifications faites par l'Admin financier (sur demande écrite), avant/après. */
  amendments?: Array<{ at: string; by: string; reason: string; before: { amountUSD: number; destinationAccount: string }; after: { amountUSD: number; destinationAccount: string } }>;
  financeNotified?: { at?: string; status: string };
  paidFrom?: string;
}
