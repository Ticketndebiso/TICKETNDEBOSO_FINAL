import React, { useEffect, useMemo, useRef, useState } from 'react';
import { EventPhaseTabs } from './EventPhaseTabs';
import { SealedCard } from './TeamEventsView';
import { PHASES, firstFilledPhase, splitByPhase, type EventPhase } from '../utils/eventPhase';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDownToLine,
  ArrowRight,
  BadgeCheck,
  Ban,
  Building2,
  Calendar,
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  Coins,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  Flame,
  KeyRound,
  Layers,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  Play,
  Plus,
  Printer,
  QrCode,
  Radio,
  RefreshCw,
  ScanLine,
  Search,
  Send,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Ticket,
  Trash2,
  User,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  Wifi,
  WifiOff,
  X,
  Barcode,
  Scissors,
  Video,
  ImagePlus,
} from 'lucide-react';
import {
  AccessLogEntry,
  CurrencyCode,
  EventCategory,
  EventTicketPass,
  FintechRail,
  OfflineScanItem,
  OrganizerPayout,
  StoreSettings,
  TicketBatchRange,
  TicketingEvent,
  UserRole,
  UserSession,
} from '../types';
import { formatDateTime, formatMoney, initialsAvatar } from '../utils/format';
import {
  playAlertBuzzer,
  playBlacklistAlarm,
  playSuccessChime,
} from '../utils/audioAlerts';
import { offlineKeyOf } from '../utils/sha256';
import { PAYOUT_STATUS_LABEL, type Plan } from '../lib/api';
import { Steps } from './FinanceView';
import { printPayoutReceipt } from '../utils/receipt';
import { SvgQrCode } from './SvgQrCode';
import { TicketPassDetailModal } from './TicketPassDetailModal';
import { TicketBatchModal } from './TicketBatchModal';
import { TicketBatchPrintModal } from './TicketBatchPrintModal';
import { EventEditModal, type EventEdit } from './EventEditModal';
import { compressImage } from '../utils/image';
import { INITIAL_USER_SESSIONS } from '../data/initialData';

export type SubTab =
  | 'events'
  | 'batches'
  | 'passes'
  | 'scanner'
  | 'logs'
  | 'organizers'
  | 'monetization';

interface TicketingProjectViewProps {
  events: TicketingEvent[];
  /** 3.10.93 : événements passés « scellés » de l'organisateur (fiches réduites), affichés verrouillés dans la rubrique « Passés ». */
  sealedEvents?: TicketingEvent[];
  passes: EventTicketPass[];
  batches?: TicketBatchRange[];
  accessLogs: AccessLogEntry[];
  organizerPayouts: OrganizerPayout[];
  displayCurrency: CurrencyCode;
  settings: StoreSettings;
  onCreateEvent: (data: {
    title: string;
    category: EventCategory;
    organizerName: string;
    organizerPhone: string;
    venue: string;
    city: string;
    eventDate: string;
    /** 3.10.92 : heure de fin obligatoire (l'événement se clôture automatiquement après elle). */
    endsAt: string;
    standardPriceUSD: number;
    standardCap: number;
    vipPriceUSD: number;
    vipCap: number;
    vvipPriceUSD: number;
    vvipCap: number;
    commissionRatePercent?: number;
    ownerId?: string;
    description?: string;
    onlineSale?: boolean;
    /** Formule tarifaire (Concerts, Concerts Pro, Billetterie en ligne) : fixe la commission. */
    plan?: string;
    /** Photo facultative (data URL JPEG compressée dans le navigateur). */
    imageDataUrl?: string;
    /** 2.10.0 : portiques Standard prévus (noms) ; VIP et VVIP sont créés d'office par le serveur. */
    standardGates?: string[];
  }) => TicketingEvent | Promise<TicketingEvent>;
  onPurchaseTicketPasses: (payload: {
    eventId: string;
    tierName: 'Standard' | 'VIP' | 'VVIP';
    holderName: string;
    holderPhone: string;
    paymentRail: FintechRail;
    quantity?: number;
    discountPercent?: number;
    promoCode?: string;
    guestNames?: string[];
  }) => EventTicketPass[] | Promise<EventTicketPass[]>;
  onGenerateBatch?: (payload: {
    eventId: string;
    tierName: 'Standard' | 'VIP' | 'VVIP';
    name: string;
    prefix: string;
    startNumber: number;
    endNumber: number;
    unitPriceUSD: number;
    generatedBy: string;
    distributorName?: string;
    distributorPhone?: string;
    notes?: string;
  }) => { batch: TicketBatchRange; passes: EventTicketPass[] } | Promise<{ batch: TicketBatchRange; passes: EventTicketPass[] }>;
  /** Validation au portique (par le serveur). `scanned` = contenu brut du QR ou code saisi. */
  onScanTicketPass: (
    scanned: string,
    gate?: string,
    eventId?: string
  ) => ScanOutcome | Promise<ScanOutcome>;
  onRequestOrganizerPayout: (payload: {
    eventId: string;
    amountUSD: number;
    paymentRail: FintechRail;
    destinationAccount: string;
  }) => void;
  onClearAccessLogs?: () => void;
  activeSubTab?: SubTab;
  onSubTabChange?: (tab: SubTab) => void;
  currentUserSession?: UserSession;
  onUpdateUserSession?: (session: UserSession) => void;
  onBlacklistPass?: (passId: string, reason: string) => void;
  onReactivatePass?: (passId: string) => void;
  onSyncOfflineScans?: (scans: OfflineScanItem[]) => void | Promise<void>;
  /** Clôture / réouverture d'un événement (organisateur propriétaire ou administrateur). */
  onSetEventStatus?: (eventId: string, status: 'upcoming' | 'completed') => void;
  /** Ouvre / ferme la vente en ligne d'un événement. */
  onSetOnlineSale?: (eventId: string, open: boolean) => void;
  /** 2.10.1 : annulation d'un événement (administrateur) : billets annulés, acheteurs remboursés. */
  onCancelEvent?: (eventId: string, reason: string, confirmCode: string) => void;
  /** 3.10.92 : ouvre le dossier complet de l'événement (administrateur, organisateur). */
  onOpenDossier?: (eventId: string) => void;
  /** 2.9.3 : autorise / retire le contrôle hors ligne d'un événement (administrateur seul) ; 2.9.5 : avec ses portiques. */
  onSetOfflineScan?: (eventId: string, allowed: boolean, gates?: string[]) => void;
  /** Modification d'un événement (titre, lieu, date…). */
  onUpdateEvent?: (eventId: string, data: EventEdit) => Promise<unknown>;
  /** Solde reversable par événement (calculé par le serveur). */
  balances?: Record<string, number>;
  /** Commission par défaut de la plateforme (paramètres). */
  defaultCommissionPercent?: number;
  /** Formules tarifaires (onglet Tarifs du site public). */
  plans?: Plan[];
  /** Organisateur connecté : formule attribuée par l'administrateur et état du compte (il ne choisit jamais sa formule). */
  organizerAccount?: { plan?: string; status?: 'pending' | 'approved' | 'suspended' };
  /** Organisateur : coordonnées de transfert enregistrées (les reversements y partent obligatoirement). */
  organizerPayoutLabel?: string;
  /** Service financier : seule voie pour demander la modification d'une demande de reversement. */
  financeEmail?: string;
  /** Ouvre le menu du compte connecté (remplace l'ancienne fenêtre de changement de rôle). */
  onOpenAccount?: () => void;
  /** Codes promo actifs définis par l'administrateur (vérifiés aussi par le serveur). */
  promoCodes?: Array<{ code: string; percent: number; active?: boolean }>;
  /** Remise manuelle maximale autorisée pour l'utilisateur connecté. */
  maxDiscountPercent?: number;
  /** Portiques configurés par l'administrateur. */
  gates?: string[];
  /** Organisateurs (administrateur uniquement) : à qui rattacher un nouvel événement. */
  organizers?: Array<{ id: string; name: string; phone?: string }>;
}

export interface ScanOutcome {
  outcome: 'valid_entry' | 'fraud_duplicate' | 'not_found' | 'blacklisted';
  pass?: EventTicketPass;
  previousCheckIn?: string;
  wrongEvent?: boolean;
  eventClosed?: boolean;
  testPass?: boolean;
  /** 2.9.5 : contrôle hors ligne autorisé → ce billet passe par un autre portique. */
  wrongGate?: boolean;
  expectedGate?: string;
  eventCancelled?: boolean;
}

/** Code du billet contenu dans ce qui a été scanné (QR JSON signé, code seul ou code#suffixe). */
/** Signature contenue dans un QR code (null pour un code tapé à la main ou lu sur un billet sans QR). */
export function extractQrSig(raw: string): string | null {
  const s = raw.trim();
  if (!s.startsWith('{')) return null;
  try {
    const o = JSON.parse(s);
    return o && typeof o.sig === 'string' && o.sig ? o.sig : null;
  } catch { return null; }
}

export function extractPassCode(raw: string): string {
  const s = raw.trim();
  if (s.startsWith('{')) {
    try {
      const o = JSON.parse(s);
      if (o && typeof o.code === 'string') return o.code.trim().toUpperCase();
    } catch { /* texte libre */ }
  }
  return s.split('#')[0].trim().toUpperCase();
}

const OFFLINE_QUEUE_KEY = 'kolapass_offline_queue_v1';
const OFFLINE_USED_KEY = 'kolapass_offline_used_v1';
const readLocal = <T,>(key: string, fallback: T): T => {
  try { const raw = localStorage.getItem(key); return raw ? (JSON.parse(raw) as T) : fallback; } catch { return fallback; }
};

const EVENT_CATEGORIES: EventCategory[] = [
  'Concert & Festival',
  'Conférence & Business',
  'Formation & Masterclass',
  'Sport & Match',
  'Soirée & Gala',
];

const RAILS: FintechRail[] = [
  'Espèces',
  'M-Pesa',
  'Orange Money',
  'Airtel Money',
  'Wave',
  'MTN MoMo',
  'Visa / Mastercard',
];


export const TicketingProjectView: React.FC<TicketingProjectViewProps> = ({
  events,
  sealedEvents,
  passes,
  accessLogs,
  organizerPayouts,
  displayCurrency,
  settings,
  onCreateEvent,
  onPurchaseTicketPasses,
  onGenerateBatch,
  onScanTicketPass,
  onRequestOrganizerPayout,
  onClearAccessLogs,
  batches = [],
  activeSubTab,
  onSubTabChange,
  currentUserSession = INITIAL_USER_SESSIONS.admin,
  onUpdateUserSession,
  onBlacklistPass,
  onReactivatePass,
  onSyncOfflineScans,
  onOpenAccount,
  financeEmail,
  onSetEventStatus,
  onSetOnlineSale,
  onSetOfflineScan,
  onCancelEvent,
  onOpenDossier,
  balances,
  defaultCommissionPercent = 10,
  plans = [],
  organizerAccount,
  organizerPayoutLabel,
  onUpdateEvent,
  promoCodes = [],
  maxDiscountPercent = 0,
  gates: configuredGates = ['Entrée principale'],
  organizers,
}) => {
  const role = currentUserSession.role;
  const canManage = role === 'admin' || role === 'organizer';
  const [internalSubTab, setInternalSubTab] = useState<SubTab>('events');
  const subTab = activeSubTab !== undefined ? activeSubTab : internalSubTab;
  const setSubTab = (tab: SubTab) => {
    setInternalSubTab(tab);
    onSubTabChange?.(tab);
  };
  const [soundEnabled, setSoundEnabled] = useState(true);


  // Offline Mode (Stade sans réseau) — la file des scans est conservée sur le poste
  // (rechargement, coupure) jusqu'à la synchronisation.
  const [isOfflineMode, setIsOfflineMode] = useState(() => readLocal<OfflineScanItem[]>(OFFLINE_QUEUE_KEY, []).length > 0);
  const [offlineScansQueue, setOfflineScansQueue] = useState<OfflineScanItem[]>(() => readLocal(OFFLINE_QUEUE_KEY, []));
  const [offlineUsedCodes, setOfflineUsedCodes] = useState<string[]>(() => readLocal(OFFLINE_USED_KEY, []));
  useEffect(() => {
    try {
      localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify(offlineScansQueue));
      localStorage.setItem(OFFLINE_USED_KEY, JSON.stringify(offlineUsedCodes));
    } catch { /* stockage indisponible */ }
  }, [offlineScansQueue, offlineUsedCodes]);

  // Live Camera stream state
  const [useLiveCamera, setUseLiveCamera] = useState(false);
  const [liveCameraError, setLiveCameraError] = useState<string | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const [cameraDecoding, setCameraDecoding] = useState(false);

  useEffect(() => {
    if (!useLiveCamera || subTab !== 'scanner') {
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((track) => track.stop());
        cameraStreamRef.current = null;
      }
      return;
    }

    let isMounted = true;
    let decodeTimer: number | undefined;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setLiveCameraError("L'accès à la caméra requiert une connexion HTTPS ou un appareil avec capteur vidéo.");
      setUseLiveCamera(false);
      return;
    }

    navigator.mediaDevices
      .getUserMedia({
        video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      })
      .then((stream) => {
        if (!isMounted) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        cameraStreamRef.current = stream;
        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = stream;
          cameraVideoRef.current.play().catch(() => {});
        }
        setLiveCameraError(null);
        // Lecture automatique des QR codes (API BarcodeDetector : Chrome Android, Edge, Chrome desktop récent).
        const Detector = (window as any).BarcodeDetector;
        if (!Detector) { setCameraDecoding(false); return; }
        let detector: any;
        try { detector = new Detector({ formats: ['qr_code'] }); } catch { setCameraDecoding(false); return; }
        setCameraDecoding(true);
        let last = '';
        let lastAt = 0;
        const tick = async () => {
          if (!isMounted) return;
          const video = cameraVideoRef.current;
          if (video && video.readyState >= 2) {
            try {
              const codes = await detector.detect(video);
              const value: string | undefined = codes?.[0]?.rawValue;
              // Le même QR n'est revalidé qu'après 4 secondes SANS le voir (billet resté devant la caméra).
              if (value) {
                const fresh = value !== last || Date.now() - lastAt > 4000;
                last = value;
                lastAt = Date.now();
                if (fresh) triggerScanRef.current(value);
              }
            } catch { /* image illisible : on réessaie */ }
          }
          decodeTimer = window.setTimeout(tick, 250);
        };
        tick();
      })
      .catch((err) => {
        console.warn('Live camera error:', err);
        setLiveCameraError('Accès caméra refusé. Utilisez la saisie manuelle du code ou une douchette.');
        setUseLiveCamera(false);
      });

    return () => {
      isMounted = false;
      window.clearTimeout(decodeTimer);
      if (cameraStreamRef.current) {
        cameraStreamRef.current.getTracks().forEach((track) => track.stop());
        cameraStreamRef.current = null;
      }
    };
  }, [useLiveCamera, subTab]);

  // Batch Ranges Modal State
  const [isBatchModalOpen, setIsBatchModalOpen] = useState(false);
  const [batchModalMode, setBatchModalMode] = useState<'create' | 'view'>('create');
  const [batchModalEventId, setBatchModalEventId] = useState<string>('');
  const [inspectingBatch, setInspectingBatch] = useState<TicketBatchRange | null>(null);
  const [isPrintBatchModalOpen, setIsPrintBatchModalOpen] = useState(false);
  const [printingBatch, setPrintingBatch] = useState<TicketBatchRange | null>(null);
  const [batchSearch, setBatchSearch] = useState('');
  const [batchEventFilter, setBatchEventFilter] = useState('all');

  // Create Event Modal state
  const [isCreateEventOpen, setIsCreateEventOpen] = useState(false);
  const [evtTitle, setEvtTitle] = useState('');
  const [evtCategory, setEvtCategory] = useState<EventCategory>('Concert & Festival');
  const [evtOrganizer, setEvtOrganizer] = useState(currentUserSession.name || '');
  const [evtPhone, setEvtPhone] = useState(currentUserSession.phone || '+243 ');
  const [evtVenue, setEvtVenue] = useState('');
  const [evtCity, setEvtCity] = useState('Kinshasa');
  const [evtDescription, setEvtDescription] = useState('');
  const [evtOnlineSale, setEvtOnlineSale] = useState(true);
  const [evtAdmission, setEvtAdmission] = useState<'paid' | 'free'>('paid');
  const [evtInvitations, setEvtInvitations] = useState(true);
  // 2.10.0 : portiques Standard prévus pour l'événement (VIP et VVIP ajoutés d'office).
  const [evtGates, setEvtGates] = useState<string[]>(['Porte 1']);
  // Photo facultative de l'événement : compressée dans le navigateur, envoyée avec la création.
  const [evtImage, setEvtImage] = useState<string | null>(null);
  const [evtImageBusy, setEvtImageBusy] = useState(false);
  const [evtImageError, setEvtImageError] = useState<string | null>(null);
  const evtImageRef = useRef<HTMLInputElement>(null);
  const pickEvtImage = async (file: File) => {
    setEvtImageBusy(true); setEvtImageError(null);
    try { setEvtImage(await compressImage(file)); }
    catch (err) { setEvtImageError(err instanceof Error ? err.message : 'Image illisible.'); }
    finally { setEvtImageBusy(false); if (evtImageRef.current) evtImageRef.current.value = ''; }
  };
  const [evtDate, setEvtDate] = useState(() => {
    const d = new Date(Date.now() + 30 * 86400000);
    d.setHours(19, 0, 0, 0);
    const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T19:00`;
  });
  // 3.10.92 : heure de fin obligatoire ; la fin suit le début (même durée) quand on change l'heure de début.
  const localInput = (ms: number) => {
    const d = new Date(ms); const p = (n: number) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
  };
  const [evtEnd, setEvtEnd] = useState(() => localInput(new Date(evtDate).getTime() + 4 * 3600_000));
  const evtSpanMs = new Date(evtEnd).getTime() - new Date(evtDate).getTime();
  const evtEndProblem = !evtEnd || !Number.isFinite(evtSpanMs) ? 'Indiquez l\'heure de fin.' : evtSpanMs <= 0 ? 'La fin doit être après le début.' : evtSpanMs > 14 * 86400_000 ? 'Un événement dure 14 jours au plus.' : '';
  const [evtOwnerId, setEvtOwnerId] = useState('');
  const [stdPrice, setStdPrice] = useState('');
  const [stdCap, setStdCap] = useState('');
  const [vipPrice, setVipPrice] = useState('');
  const [vipCap, setVipCap] = useState('0');
  const [vvipPrice, setVvipPrice] = useState('');
  const [vvipCap, setVvipCap] = useState('0');
  const [evtCommissionType, setEvtCommissionType] = useState<'default' | 'custom'>('default');
  const [evtPlan, setEvtPlan] = useState('online');
  const planPercent = plans.find(p => p.id === evtPlan)?.percent ?? defaultCommissionPercent;
  const isAdminUser = currentUserSession.role === 'admin';
  // 3.10.93 : trois rubriques — En cours · À venir (+ de 14 jours) · Passés.
  const [phaseView, setPhaseView] = useState<EventPhase | null>(null);
  const phaseGroups = useMemo(() => splitByPhase([...events, ...(sealedEvents || [])], Date.now()), [events, sealedEvents]);
  const phase: EventPhase = phaseView ?? firstFilledPhase(phaseGroups);
  const [evtCustomCommission, setEvtCustomCommission] = useState('10.0');

  // Purchase Modal with Mobile Money processing state
  const [buyingEvent, setBuyingEvent] = useState<TicketingEvent | null>(null);
  const [checkoutStep, setCheckoutStep] = useState<'form' | 'processing_payment' | 'confirmed'>('form');
  const [selectedTier, setSelectedTier] = useState<'Standard' | 'VIP' | 'VVIP'>('VIP');
  const [ticketQuantity, setTicketQuantity] = useState(1);
  const [promoCodeInput, setPromoCodeInput] = useState('');
  // Affichage progressif des longues listes (fluide même avec des dizaines de milliers de billets).
  const [passLimit, setPassLimit] = useState(200);
  const [editingEvent, setEditingEvent] = useState<TicketingEvent | null>(null);
  const [logLimit, setLogLimit] = useState(200);
  const [appliedPromoPercent, setAppliedPromoPercent] = useState(0);
  const [promoMessage, setPromoMessage] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerRail, setBuyerRail] = useState<FintechRail>('Espèces');
  const [guestNames, setGuestNames] = useState<string[]>(['']);
  const [generatedPurchasedPasses, setGeneratedPurchasedPasses] = useState<EventTicketPass[]>([]);
  const [paymentTransactionRef, setPaymentTransactionRef] = useState('');

  // Pass Detail Modal (Anti-screenshot QR & Share)
  const [inspectedPass, setInspectedPass] = useState<EventTicketPass | null>(null);

  // Scanner state
  const [selectedGate, setSelectedGate] = useState(configuredGates[0]);
  // 2.9.5 : définition des portiques avant d'autoriser le contrôle hors ligne.
  const [offlineSetup, setOfflineSetup] = useState<{ ev: TicketingEvent; names: string[]; checked: boolean } | null>(null);
  const [scanEventId, setScanEventId] = useState('');
  const [scanInput, setScanInput] = useState('');
  const [isScanningActive, setIsScanningActive] = useState(true);
  const [scanResult, setScanResult] = useState<{
    outcome: 'valid_entry' | 'fraud_duplicate' | 'not_found' | 'blacklisted';
    pass?: EventTicketPass;
    previousCheckIn?: string;
    wrongEvent?: boolean;
    eventClosed?: boolean;
    testPass?: boolean;
    scannedCode: string;
    gate?: string;
    scannedBy?: string;
    offlineModeActive?: boolean;
    wrongGate?: boolean;
    expectedGate?: string;
    eventCancelled?: boolean;
  } | null>(null);

  // Passes search & filters
  const [passSearch, setPassSearch] = useState('');
  const [passEventFilter, setPassEventFilter] = useState('all');
  const [passStatusFilter, setPassStatusFilter] = useState<
    'all' | 'valid' | 'used' | 'blacklisted' | 'batch'
  >('all');

  // Logs search & filters
  const [logSearch, setLogSearch] = useState('');
  const [logResultFilter, setLogResultFilter] = useState<'all' | 'granted' | 'duplicate_denied' | 'invalid_unknown' | 'blacklisted_denied'>('all');

  // Organizer Payout Modal
  const [payoutEvent, setPayoutEvent] = useState<TicketingEvent | null>(null);
  const [payoutRail, setPayoutRail] = useState<FintechRail>('M-Pesa');
  const [payoutDestination, setPayoutDestination] = useState('');
  const [payoutAmountUSD, setPayoutAmountUSD] = useState('');

  // Metrics calculation
  const metrics = useMemo(() => {
    let totalTicketsSold = 0;
    let totalGrossUSD = 0;
    let totalCommissionUSD = 0;

    // Montants réellement encaissés (remises comprises), billet par billet.
    for (const p of passes) {
      if (p.status === 'cancelled') continue;
      totalTicketsSold += 1;
      totalGrossUSD += p.pricePaidUSD || 0;
      totalCommissionUSD += p.platformFeeUSD || 0;
    }

    const checkedInPassesCount = passes.filter((p) => p.status === 'used').length;
    const blacklistedPassesCount = passes.filter((p) => p.status === 'blacklisted').length;
    const totalOrganizerPayoutsUSD = organizerPayouts.filter((p) => p.status === 'completed').reduce((acc, p) => acc + p.amountUSD, 0);

    const totalBatchPlacesSold = batches.reduce((acc, b) => acc + b.quantity, 0);
    const totalBatchPlacesScanned = batches.reduce((acc, b) => acc + (b.scannedCount || 0), 0);
    const totalBatchValueUSD = batches.reduce((acc, b) => acc + (b.totalValueUSD || 0), 0);

    return {
      totalTicketsSold,
      totalGrossUSD,
      totalCommissionUSD,
      checkedInPassesCount,
      blacklistedPassesCount,
      totalOrganizerPayoutsUSD,
      totalBatchPlacesSold,
      totalBatchPlacesScanned,
      totalBatchValueUSD,
    };
  }, [events, passes, organizerPayouts, batches]);

  // Handle Event Creation
  const handleCreateEventSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!evtTitle.trim() || !evtVenue.trim()) return;
    if (organizers && !evtOwnerId) return;
    if (evtEndProblem) return;
    const owner = organizers?.find(o => o.id === evtOwnerId);

    const chosenCommission =
      evtCommissionType === 'default'
        ? undefined // le serveur applique la commission par défaut des paramètres
        : Math.max(0, Math.min(50, parseFloat(evtCustomCommission) || defaultCommissionPercent));

    try {
    await onCreateEvent({
      title: evtTitle.trim(),
      category: evtCategory,
      organizerName: owner?.name || evtOrganizer.trim() || currentUserSession.name,
      organizerPhone: owner?.phone || evtPhone.trim(),
      ownerId: owner?.id,
      venue: evtVenue.trim(),
      city: evtCity.trim(),
      eventDate: new Date(evtDate).toISOString(),
      endsAt: new Date(evtEnd).toISOString(),
      // Aucune valeur inventée : une catégorie sans prix ni jauge est simplement fermée (capacité 0).
      standardPriceUSD: evtAdmission === 'free' ? 0 : parseFloat(stdPrice.replace(',', '.')) || 0,
      standardCap: Math.max(0, parseInt(stdCap, 10) || 0),
      vipPriceUSD: evtAdmission === 'free' ? 0 : parseFloat(vipPrice.replace(',', '.')) || 0,
      vipCap: Math.max(0, parseInt(vipCap, 10) || 0),
      vvipPriceUSD: evtAdmission === 'free' ? 0 : parseFloat(vvipPrice.replace(',', '.')) || 0,
      vvipCap: Math.max(0, parseInt(vvipCap, 10) || 0),
      commissionRatePercent: isAdminUser ? chosenCommission : undefined,
      description: evtDescription.trim(),
      onlineSale: evtOnlineSale,
      admission: evtAdmission,
      invitationsAllowed: evtInvitations,
      plan: plans.length && isAdminUser ? evtPlan : undefined,
      imageDataUrl: evtImage || undefined,
      standardGates: (parseInt(stdCap, 10) || 0) > 0 ? evtGates.map((g) => g.trim()).filter(Boolean) : [],
    });
    } catch {
      return; // message d'erreur affiché par l'application
    }
    setEvtTitle('');
    setEvtVenue('');
    setEvtDescription('');
    setEvtImage(null);
    setEvtImageError(null);
    setEvtOnlineSale(true);
    setEvtGates(['Porte 1']);
    setEvtCommissionType('default');
    setEvtCustomCommission('10.0');
    setIsCreateEventOpen(false);
  };

  // Promo Code Validation
  const handleApplyPromo = () => {
    const code = promoCodeInput.trim().toUpperCase();
    const promo = promoCodes.find(p => p.active !== false && p.code.toUpperCase() === code);
    if (promo) {
      setAppliedPromoPercent(promo.percent);
      setPromoMessage(`Code ${promo.code} validé : -${promo.percent} %`);
    } else {
      setAppliedPromoPercent(0);
      setPromoMessage(code ? 'Code promotionnel invalide' : '');
    }
  };

  // Step 1: Initiate Payment
  const handleProceedToPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buyingEvent || !buyerName.trim()) return;
    setCheckoutStep('processing_payment');
    try {
      const generated = await onPurchaseTicketPasses({
        eventId: buyingEvent.id,
        tierName: selectedTier,
        holderName: buyerName.trim(),
        holderPhone: buyerPhone.trim(),
        paymentRail: buyerRail,
        quantity: ticketQuantity,
        // Code saisi même sans « Appliquer » : le serveur le vérifie (refus explicite s'il est faux).
        promoCode: promoCodeInput.trim() ? promoCodeInput.trim().toUpperCase() : undefined,
        guestNames: guestNames.map((g, idx) =>
          g.trim() ? g.trim() : `${buyerName.trim()} (Billet #${idx + 1})`
        ),
      });
      setPaymentTransactionRef(generated[0]?.transactionReference || '');
      setGeneratedPurchasedPasses(generated);
      setCheckoutStep('confirmed');
    } catch {
      setCheckoutStep('form'); // le serveur a refusé : message affiché, l'acheteur n'est pas débité
    }
  };

  // 2.9.3 : contrôle hors ligne possible seulement si l'administrateur l'a autorisé pour l'événement contrôlé
  // (ou, sans événement choisi, pour au moins un événement en cours).
  const offlineAllowed = scanEventId
    ? !!events.find((e) => e.id === scanEventId)?.offlineScan?.gates?.length
    : events.some((e) => e.offlineScan?.gates?.length && e.status !== 'completed');
  // 2.9.5 : portiques proposés = ceux de l'événement contrôlé s'il est en contrôle hors ligne, sinon les portiques
  // des paramètres (plus ceux des événements en contrôle hors ligne).
  const scanEvent = scanEventId ? events.find((e) => e.id === scanEventId) : undefined;
  const gateOptions = scanEvent?.gates?.length
    ? scanEvent.gates.map((g) => g.name)
    : scanEvent?.offlineScan?.gates?.length
      ? scanEvent.offlineScan.gates
      : [...new Set([...configuredGates, ...events.filter((e) => e.status !== 'completed').flatMap((e) => [...(e.gates || []).map((g) => g.name), ...(e.offlineScan?.gates || [])])])];

  // Scan Verification Engine
  const scanBusyRef = useRef(false);
  const triggerScanVerification = async (codeToScan: string) => {
    const raw = codeToScan.trim();
    const cleanCode = extractPassCode(raw);
    if (!cleanCode || scanBusyRef.current) return;

    const showResult = (res: ScanOutcome, offline: boolean) => {
      if (res.outcome === 'valid_entry') { if (soundEnabled) playSuccessChime(); }
      else if (res.outcome === 'blacklisted') { if (soundEnabled) playBlacklistAlarm(); }
      else if (soundEnabled) playAlertBuzzer();
      setScanResult({ ...res, scannedCode: cleanCode, gate: selectedGate, scannedBy: currentUserSession.name, offlineModeActive: offline });
    };

    // MODE HORS-LIGNE : contrôle sur la dernière liste reçue + billets déjà entrés sur CE poste.
    if (isOfflineMode) {
      // Agents : la liste ne contient pas les codes complets, seulement l'empreinte de la signature de chaque
      // QR. Un QR lu est donc vérifié hors ligne ; un code tapé à la main ne peut l'être qu'en ligne.
      const sig = extractQrSig(raw);
      const agentList = passes.some((p) => !!p.offlineKey);
      let localPass: EventTicketPass | undefined;
      if (sig) {
        const key = offlineKeyOf(sig);
        localPass = passes.find((p) => p.offlineKey
          ? p.offlineKey === key
          : p.passCode.toUpperCase() === cleanCode && (!p.qrSignature || p.qrSignature.replace(/^HMAC-SHA256:/, '').toLowerCase() === sig.toLowerCase()));
      } else if (agentList) {
        if (soundEnabled) playAlertBuzzer();
        window.alert('Saisie manuelle impossible hors ligne : ce billet ne peut être vérifié qu\'avec son QR code, ou dès le retour du réseau.\n\nNe laissez pas entrer sans vérification : faites appel à un responsable.');
        return;
      } else {
        localPass = passes.find((p) => p.passCode.toUpperCase() === cleanCode);
      }
      let outcome: ScanOutcome['outcome'];
      const passEvent = localPass ? events.find((e) => e.id === localPass!.eventId) : undefined;
      // 2.9.3 : hors ligne, deux portiques ne se voient pas (un billet copié entrerait deux fois). Seuls les
      // événements pour lesquels l'administrateur a autorisé le contrôle hors ligne se vérifient sans réseau.
      if (localPass && !passEvent?.offlineScan?.gates?.length) {
        if (soundEnabled) playAlertBuzzer();
        window.alert(`CONNEXION REQUISE\n\nLe contrôle hors ligne n'est pas autorisé par l'administrateur pour « ${localPass.eventTitle} ».\n\nNe laissez pas entrer : attendez le retour du réseau ou faites appel à un responsable.`);
        return;
      }
      if (!localPass) outcome = 'not_found';
      // 2.9.0 : mêmes refus qu'en ligne — billet de test (paiement simulé), autre événement que celui contrôlé,
      // événement clos.
      else if (localPass.testPayment || (scanEventId && localPass.eventId !== scanEventId) || passEvent?.status === 'completed' || passEvent?.closed) outcome = 'not_found';
      else if (localPass.status === 'valid' && !offlineUsedCodes.includes(cleanCode) && (() => {
        // 2.9.5 / 2.10.0 : chaque billet passe par son portique (celui de son lot, ou de sa catégorie VIP / VVIP) ;
        // un billet copié est donc vu deux fois par le même poste.
        const expected = localPass.offlineGate ? [localPass.offlineGate] : (passEvent?.gates || []).filter((g) => g.kind === (localPass.tierName === 'Standard' ? 'Standard' : localPass.tierName)).map((g) => g.name);
        if (!expected.length || expected.some((g) => g.toLowerCase() === selectedGate.toLowerCase())) return false;
        const where = expected.length === 1 ? expected[0] : `${expected.slice(0, -1).join(', ')} ou ${expected[expected.length - 1]}`;
        if (soundEnabled) playAlertBuzzer();
        setScanResult({ outcome: 'not_found', pass: localPass, wrongGate: true, expectedGate: where, scannedCode: cleanCode, gate: selectedGate, scannedBy: currentUserSession.name, offlineModeActive: true });
        return true;
      })()) {
        return;
      }
      else if (localPass.status === 'blacklisted' || localPass.status === 'cancelled') outcome = 'blacklisted';
      else if (localPass.status === 'used' || offlineUsedCodes.includes(cleanCode)) outcome = 'fraud_duplicate';
      else outcome = 'valid_entry';

      if (outcome === 'valid_entry') setOfflineUsedCodes((prev) => [...prev, cleanCode]);
      const offlineItem: OfflineScanItem = {
        id: `off-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: new Date().toISOString(),
        passCode: cleanCode,
        qr: sig ? raw : undefined, // le serveur revérifie la signature à la synchronisation
        gate: selectedGate,
        scannedBy: currentUserSession.name,
        scannedAtOffline: new Date().toLocaleTimeString('fr-FR'),
        outcome,
      };
      // Seules les entrées acceptées sont envoyées au serveur (un refus local n'est pas rejoué).
      if (outcome === 'valid_entry') setOfflineScansQueue((prev) => [offlineItem, ...prev]);
      showResult({ outcome, pass: localPass }, true);
      return;
    }

    // EN LIGNE : le serveur valide (une seule entrée possible, même avec plusieurs portiques).
    scanBusyRef.current = true;
    try {
      const res = await onScanTicketPass(raw, selectedGate, scanEventId || undefined);
      showResult(res, false);
    } catch (err) {
      setScanResult(null);
      if (soundEnabled) playAlertBuzzer();
      const msg = (err as Error)?.message || 'Serveur injoignable.';
      const status = (err as { status?: number })?.status || 0;
      // Refus du serveur (limite des saisies manuelles, droits…) : ce n'est pas une panne réseau.
      if (status >= 400 && status < 500) { window.alert(`${msg}\n\nLe billet n'a PAS été validé.`); return; }
      if (!offlineAllowed) {
        window.alert(`${msg}\n\nLe billet n'a PAS été validé.\n\nCONNEXION REQUISE : le contrôle hors ligne n'est pas autorisé par l'administrateur. Ne laissez pas entrer sans vérification.`);
        return;
      }
      if (window.confirm(`${msg}\n\nLe billet n'a PAS été validé. Passer en mode hors ligne (contrôle sur la dernière liste reçue) ?`)) setIsOfflineMode(true);
    } finally {
      scanBusyRef.current = false;
    }
  };

  const triggerScanRef = useRef(triggerScanVerification);
  triggerScanRef.current = triggerScanVerification;

  const handleManualScanSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    triggerScanVerification(scanInput);
    setScanInput('');
  };

  // Sync Offline Scans to Main Server
  const handleSyncOfflineQueue = async () => {
    if (offlineScansQueue.length === 0) return;
    try {
      await onSyncOfflineScans?.(offlineScansQueue);
      setOfflineScansQueue([]);
      setOfflineUsedCodes([]);
      setIsOfflineMode(false);
    } catch {
      /* réseau encore indisponible : la file est conservée */
    }
  };

  // Filter Passes
  const filteredPasses = useMemo(() => {
    const q = passSearch.trim().toLowerCase();
    return passes.filter((p) => {
      const matchesQuery =
        !q ||
        p.passCode.toLowerCase().includes(q) ||
        p.holderName.toLowerCase().includes(q) ||
        p.eventTitle.toLowerCase().includes(q) ||
        p.tierName.toLowerCase().includes(q);

      const matchesEvent = passEventFilter === 'all' || p.eventId === passEventFilter;
      const matchesStatus =
        passStatusFilter === 'all'
          ? true
          : passStatusFilter === 'batch'
          ? Boolean(p.isBatchTicket)
          : p.status === passStatusFilter;

      return matchesQuery && matchesEvent && matchesStatus;
    });
  }, [passes, passSearch, passEventFilter, passStatusFilter]);

  // Filter Logs
  const filteredLogs = useMemo(() => {
    const q = logSearch.trim().toLowerCase();
    return accessLogs.filter((l) => {
      const matchesQuery =
        !q ||
        l.passCode.toLowerCase().includes(q) ||
        l.holderName.toLowerCase().includes(q) ||
        l.eventTitle.toLowerCase().includes(q) ||
        l.gate.toLowerCase().includes(q) ||
        l.scannedBy.toLowerCase().includes(q);

      const matchesResult = logResultFilter === 'all' || l.result === logResultFilter;
      return matchesQuery && matchesResult;
    });
  }, [accessLogs, logSearch, logResultFilter]);

  // Intercepted Fraud Scans (duplicate or blacklisted)
  const fraudLogs = useMemo(() => {
    return accessLogs.filter(
      (l) => l.result === 'duplicate_denied' || l.result === 'blacklisted_denied'
    );
  }, [accessLogs]);

  // Export CSV
  const handleExportAttendeesCSV = () => {
    const headers = [
      'Code Billet',
      'Participant',
      'Telephone',
      'Evenement',
      'Categorie',
      'Prix Paye USD',
      'Mode Paiement',
      'Date Achat',
      'Statut Entree',
      'Heure Entree',
      'Porte',
    ];

    // Cellule CSV sûre : guillemets doublés et pas de formule Excel (=, +, -, @) depuis un nom saisi.
    const cell = (v: unknown) => {
      let t = String(v ?? '');
      if (/^[=+\-@\t\r]/.test(t)) t = `'${t}`;
      return `"${t.replace(/"/g, '""')}"`;
    };
    const rows = filteredPasses.map((p) => [
      cell(p.passCode),
      cell(p.holderName),
      cell(p.holderPhone),
      cell(p.eventTitle),
      `"${p.tierName}"`,
      p.pricePaidUSD.toFixed(2),
      `"${p.paymentRail}"`,
      `"${p.purchasedAt}"`,
      `"${p.status === 'used' ? 'DEJA ENTRE' : p.status === 'blacklisted' ? 'BLACKLISTE' : 'VALIDE'}"`,
      `"${p.checkedInAt || ''}"`,
      `"${p.checkedInGate || ''}"`,
    ]);

    const csvContent =
      '\uFEFF' + [headers.join(';'), ...rows.map((r) => r.join(';'))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `kolapass_participants_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleRequestPayoutSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payoutEvent || (!organizerPayoutLabel && !payoutDestination.trim())) return;
    const amount = parseFloat(payoutAmountUSD) || 0;
    if (amount <= 0) return;

    onRequestOrganizerPayout({
      eventId: payoutEvent.id,
      amountUSD: amount,
      paymentRail: payoutRail,
      destinationAccount: payoutDestination.trim(),
    });

    setPayoutEvent(null);
    setPayoutDestination('');
    setPayoutAmountUSD('');
  };

  return (
    <div className="space-y-6">
      {/* Top Banner: Sky-Blue background with crisp Crimson accents and clear borders */}
      <div className="rounded-2xl border-2 border-sky-300 bg-white p-5 shadow-xs">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold text-rose-800 tracking-wide uppercase">
              <span className="rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5">
                {settings.storeName}
              </span>
              <span aria-hidden="true">·</span>
              <span>Billets signés HMAC-SHA256</span>
              <span aria-hidden="true">·</span>
              <span className="text-sky-800">QR signé par le serveur</span>
            </div>
            <h1 className="text-xl font-black text-slate-900 tracking-tight">
              Portique Anti-Fraude & Billetterie Mobile Money (Orange, Airtel, M-Pesa)
            </h1>
            <p className="text-xs text-slate-500 max-w-3xl">
              Billets à QR code signé (HMAC-SHA256), validés par le serveur au portique : une seule entrée par billet, même avec plusieurs portes. Scan uniquement en ligne ; hors ligne seulement si l'administrateur l'autorise pour l'événement.
            </p>
          </div>

          {/* Quick Action Buttons & Role Badge */}
          <div className="flex flex-wrap items-center gap-2.5 self-start lg:self-auto">
            {/* User Session Badge with click to open Auth Modal */}
            <button
              type="button"
              onClick={() => onOpenAccount?.()}
              className="inline-flex items-center gap-2 rounded-xl border-2 border-sky-300 bg-sky-50 px-3 py-2 text-xs font-bold text-sky-950 hover:bg-sky-100 transition-colors shadow-2xs"
              title="Mon compte (mot de passe, déconnexion)"
            >
              <span className="truncate max-w-[120px]">{currentUserSession.name.split(' ')[0]}</span>
              <span className="rounded-md border border-rose-300 bg-rose-50 px-1.5 py-0.2 text-[10px] uppercase font-mono font-bold text-rose-800">
                {currentUserSession.role}
              </span>
            </button>

            {/* Offline Mode Toggle Button */}
            <button
              type="button"
              onClick={() => {
                if (!isOfflineMode && !offlineAllowed) {
                  window.alert('Contrôle hors ligne non autorisé : le scan se fait uniquement avec une connexion internet.\n\nSeul l\'administrateur peut autoriser le contrôle hors ligne pour un événement (onglet Événements).');
                  return;
                }
                setIsOfflineMode((prev) => !prev);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl border-2 px-3 py-2 text-xs font-bold transition-all shadow-2xs ${
                isOfflineMode
                  ? 'border-amber-400 bg-amber-100 text-amber-950 animate-pulse'
                  : offlineAllowed ? 'border-sky-300 bg-white text-slate-700 hover:bg-sky-50' : 'border-slate-200 bg-slate-50 text-slate-500'
              }`}
              title={offlineAllowed ? 'Active la validation locale sur cache sans connexion Internet au stade' : 'Scan uniquement en ligne : le contrôle hors ligne n\'est pas autorisé par l\'administrateur'}
            >
              {isOfflineMode ? (
                <>
                  <WifiOff className="h-4 w-4 text-amber-700" />
                  <span>Mode Stade (Hors-Ligne)</span>
                </>
              ) : (
                <>
                  <Wifi className="h-4 w-4 text-emerald-600" />
                  <span>En Ligne</span>
                </>
              )}
            </button>

            {/* Create Event Button (for admin / organizer) */}
            {canManage && (<>
            <button
              type="button"
              onClick={() => setIsCreateEventOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-rose-600 bg-rose-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-800 transition-colors shadow-xs"
            >
              <Plus className="h-4 w-4" />
              <span>Créer Événement</span>
            </button>

            {/* Generate Batch Button (Plage de Billets) */}
            <button
              type="button"
              onClick={() => {
                setBatchModalMode('create');
                setBatchModalEventId(events[0]?.id || '');
                setIsBatchModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-purple-600 bg-purple-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-purple-800 transition-colors shadow-xs"
              title="Émettre une plage / série de billets physiques ou guichet comptabilisés comme vendus"
            >
              <Layers className="h-4 w-4" />
              <span>+ Plage de Billets</span>
            </button>
            </>)}

            {/* Sound Toggle */}
            <button
              type="button"
              onClick={() => setSoundEnabled((prev) => !prev)}
              className="inline-flex items-center gap-1 rounded-xl border-2 border-sky-200 bg-white px-2.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
              title={soundEnabled ? 'Désactiver les bips du scanner' : 'Activer les bips du scanner'}
            >
              {soundEnabled ? (
                <Volume2 className="h-4 w-4 text-emerald-600" />
              ) : (
                <VolumeX className="h-4 w-4 text-slate-400" />
              )}
            </button>
          </div>
        </div>

        {/* Offline Queue Sync Alert if scans in buffer */}
        {offlineScansQueue.length > 0 && (
          <div className="mt-4 flex items-center justify-between rounded-xl border-2 border-amber-300 bg-amber-50 p-3 text-xs font-bold text-amber-900">
            <div className="flex items-center gap-2">
              <WifiOff className="h-4 w-4 text-amber-700 shrink-0" />
              <span>
                {offlineScansQueue.length} scan(s) en attente de synchronisation réseau au stade !
              </span>
            </div>
            <button
              type="button"
              onClick={handleSyncOfflineQueue}
              className="rounded-lg border-2 border-amber-500 bg-amber-600 px-3 py-1 text-xs font-bold text-white hover:bg-amber-700 shadow-2xs"
            >
              Synchroniser Maintenant ({offlineScansQueue.length})
            </button>
          </div>
        )}

        {canManage && (<>
{/* SIGNALEMENT SYSTÈME ADMIN : PLAGES DE BILLETS ÉMISES & PLACES COMPTABILISÉES VENDUES */}
        <div className="mt-4 rounded-2xl border-2 border-purple-300 bg-gradient-to-r from-purple-50 via-white to-sky-50 p-4 shadow-2xs">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl border-2 border-purple-400 bg-purple-600 text-white shadow-xs shrink-0 mt-0.5">
                <Layers className="h-5 w-5" />
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="rounded-md border border-purple-400 bg-purple-100 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-purple-900 font-mono">
                    📡 Signalement Système Admin
                  </span>
                  <span className="text-xs font-black text-slate-900">
                    {batches.length} Plage(s) de Billets Émise(s) & Actives
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-600 leading-snug">
                  Les billets générés par plage/lot sont <strong>enregistrés et comptabilisés comme places vendues</strong>{' '}
                  au tableau de bord de l&apos;événement, et chaque billet individuel est <strong>vérifiable au scanner avant l&apos;entrée</strong>.
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2.5 text-xs font-mono">
                  <span className="rounded-lg border border-purple-200 bg-white px-2.5 py-1 text-purple-900 font-bold">
                    🎟️ <strong>{metrics.totalBatchPlacesSold}</strong> places vendues en plages
                  </span>
                  <span className="rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-emerald-800 font-bold">
                    ✓ <strong>{metrics.totalBatchPlacesScanned}</strong> scannées au portique (
                    {metrics.totalBatchPlacesSold > 0
                      ? Math.round((metrics.totalBatchPlacesScanned / metrics.totalBatchPlacesSold) * 100)
                      : 0}
                    %)
                  </span>
                  <span className="rounded-lg border border-sky-200 bg-white px-2.5 py-1 text-sky-900 font-bold">
                    💰 Valeur : <strong>{formatMoney(metrics.totalBatchValueUSD, displayCurrency, settings.rates)}</strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  setBatchModalMode('create');
                  setBatchModalEventId(events[0]?.id || '');
                  setIsBatchModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-purple-600 bg-purple-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-purple-800 transition-colors shadow-xs"
              >
                <Plus className="h-4 w-4" />
                <span>Générer Plage</span>
              </button>

              <button
                type="button"
                onClick={() => setSubTab('batches')}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-800 hover:border-slate-800 hover:bg-slate-100 transition-colors shadow-2xs"
              >
                <Eye className="h-4 w-4 text-slate-500" />
                <span>Gérer Lots ({batches.length})</span>
              </button>
            </div>
          </div>
        </div>
</>)}

      </div>

      {canManage && (<>
{/* 4 Crisp Metric Cards with Sky-Blue, Purple & Crimson Highlights */}
      <div className="tnb-tiles grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border-2 border-sky-300 bg-white p-5 shadow-xs">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Recettes Brutes Billetterie
          </span>
          <div className="mt-1 text-2xl font-black text-slate-900 font-mono tabular-nums">
            {formatMoney(metrics.totalGrossUSD, displayCurrency, settings.rates)}
          </div>
          <p className="mt-1 text-xs text-slate-500 font-mono">
            {metrics.totalTicketsSold.toLocaleString('fr-FR')} billet(s) écoulé(s)
            {metrics.totalBatchPlacesSold > 0 && (
              <span className="text-purple-700 font-bold block sm:inline sm:ml-1">
                (dont {metrics.totalBatchPlacesSold} en plages guichet)
              </span>
            )}
          </p>
        </div>

        <div className="rounded-2xl border-2 border-rose-300 bg-white p-5 shadow-xs">
          <span className="text-xs font-bold uppercase tracking-wider text-rose-800">
            Commission plateforme
          </span>
          <div className="mt-1 text-2xl font-black text-rose-700 font-mono tabular-nums">
            +{formatMoney(metrics.totalCommissionUSD, displayCurrency, settings.rates)}
          </div>
          <p className="mt-1 text-xs text-slate-500">
            Part de la plateforme sur les ventes enregistrées
          </p>
        </div>

        <div className="rounded-2xl border-2 border-sky-300 bg-white p-5 shadow-xs">
          <span className="text-xs font-bold uppercase tracking-wider text-slate-500">
            Entrées Émargées (Stade)
          </span>
          <div className="mt-1 text-2xl font-black text-emerald-700 font-mono tabular-nums">
            {metrics.checkedInPassesCount} / {passes.length}
          </div>
          <p className="mt-1 text-xs text-slate-500 font-mono">
            Taux de présence au portique :{' '}
            {passes.length > 0
              ? Math.round((metrics.checkedInPassesCount / passes.length) * 100)
              : 0}
            %
            {metrics.totalBatchPlacesScanned > 0 && (
              <span className="text-purple-700 font-bold block sm:inline sm:ml-1">
                · {metrics.totalBatchPlacesScanned} issu(s) de plages
              </span>
            )}
          </p>
        </div>

        <div className="rounded-2xl border-2 border-rose-300 bg-white p-5 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="text-xs font-bold uppercase tracking-wider text-rose-800">
              Tentatives Fraude / Doublons
            </span>
            <span className="rounded-md border border-rose-300 bg-rose-50 px-1.5 py-0.5 text-[10px] font-mono font-bold text-rose-700">
              {fraudLogs.length} bloqués
            </span>
          </div>
          <div className="mt-1 text-2xl font-black text-rose-800 font-mono tabular-nums">
            {metrics.blacklistedPassesCount} <span className="text-sm sm:text-base">Billet(s) Blacklisté(s)</span>
          </div>
          <p className="mt-1 text-xs text-rose-700 font-medium">
            Doublons et billets bloqués refusés au portique
          </p>
        </div>
      </div>
</>)}

      {/* SUBTAB 1: EVENTS CATALOG & SALES */}
      {subTab === 'events' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-sky-200 pb-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Événements Programmés & Guichet Mobile Money
              </h2>
              <p className="text-xs text-slate-500">
                Achat immédiat sécurisé par M-Pesa, Orange Money ou Airtel Money.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setIsCreateEventOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border-2 border-rose-600 bg-rose-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-800 transition-colors shadow-xs"
            >
              <Plus className="h-4 w-4" />
              <span>Nouveau Concert / Conférence</span>
            </button>
          </div>

          <EventPhaseTabs value={phase} onChange={setPhaseView} pastLocked={!isAdminUser}
            counts={{ ongoing: phaseGroups.ongoing.length, upcoming: phaseGroups.upcoming.length, past: phaseGroups.past.length }} />
          {phaseGroups[phase].length === 0 && (
            <p className="rounded-xl border-2 border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">{PHASES.find(x => x.key === phase)?.empty}</p>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {phaseGroups[phase].map((ev) => {
              if (ev.sealed) return <SealedCard key={ev.id} e={ev} />;
              const totalCap = ev.tiers.reduce((s, t) => s + t.capacity, 0);
              const totalSold = ev.tiers.reduce((s, t) => s + t.sold, 0);
              const fillPct = Math.min(100, Math.round((totalSold / totalCap) * 100));
              const eventRevenueUSD = ev.tiers.reduce((s, t) => s + t.sold * t.priceUSD, 0);
              const myCommissionUSD = eventRevenueUSD * (ev.commissionRatePercent / 100);

              const eventDateObj = new Date(ev.eventDate);
              const dayNum = eventDateObj.getDate();
              const monthStr = eventDateObj.toLocaleDateString('fr-FR', { month: 'short' }).toUpperCase();

              return (
                <div
                  key={ev.id}
                  className="rounded-2xl border-2 border-sky-300 bg-white overflow-hidden shadow-xs hover:border-sky-400 hover:shadow-md transition-all flex flex-col justify-between"
                >
                  <div className="p-5 space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-800 uppercase tracking-wider">
                            {ev.category}
                          </span>
                          {ev.archived ? (
                            <span title={`${ev.archived.counts.passes} billets, ${ev.archived.counts.used} entrées, recette ${ev.archived.totals.grossUSD} $ — fichier ${ev.archived.file}`} className="rounded-md border border-slate-400 bg-slate-100 px-1.5 py-0.5 text-[10px] font-bold text-slate-800">
                              Archivé : {ev.archived.counts.passes} billets · {ev.archived.totals.grossUSD} $
                            </span>
                          ) : ev.approval === 'pending' ? (
                            <span className="rounded-md border border-amber-400 bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-950">
                              {isAdminUser ? 'Compte organisateur à valider' : 'En attente de validation de votre compte'}
                            </span>
                          ) : ev.approval === 'rejected' ? (
                            <span title={ev.approvalReason} className="rounded-md border border-rose-400 bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-900">
                              Refusé{ev.approvalReason ? ` : ${ev.approvalReason}` : ''}
                            </span>
                          ) : ev.cancelled ? (
                            <span className="rounded-md border border-rose-500 bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-950 font-mono">
                              ✕ Annulé
                            </span>
                          ) : ev.status === 'completed' ? (
                            <span className="rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 font-mono">
                              ⏳ Clôturé
                            </span>
                          ) : (
                            <span className="rounded-md border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 font-mono">
                              🟢 Disponible
                            </span>
                          )}
                        </div>
                        <h3 className="text-base font-bold text-slate-900 leading-snug mt-1">
                          {ev.title}
                        </h3>
                      </div>

                      <div className="flex flex-col items-center justify-center rounded-xl border-2 border-sky-200 bg-sky-50 px-2.5 py-1 font-mono text-center shrink-0">
                        <span className="text-base font-black text-slate-900 leading-none">{dayNum}</span>
                        <span className="text-[10px] font-bold text-slate-500 uppercase leading-tight mt-0.5">{monthStr}</span>
                      </div>
                    </div>

                    <div className="space-y-1.5 text-xs text-slate-600 font-medium">
                      <div className="flex items-center gap-1.5">
                        <Clock className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                        <span className="font-mono">{formatDateTime(ev.eventDate)}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-rose-600 shrink-0" />
                        <span className="truncate">{ev.venue}{ev.city ? ` (${ev.city})` : ''}</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Users className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                        <span className="truncate">Promoteur : {ev.organizerName}</span>
                      </div>
                    </div>

                    {/* Progress Bar of Capacity */}
                    <div className="space-y-1 pt-1">
                      <div className="flex justify-between text-[11px] font-mono text-slate-500 font-bold">
                        <span>Places écoulées</span>
                        <span className="text-slate-900">{fillPct}% ({totalSold}/{totalCap})</span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden border border-slate-200">
                        <div
                          className={`h-full rounded-full transition-all ${
                            fillPct > 85 ? 'bg-rose-600' : 'bg-emerald-600'
                          }`}
                          style={{ width: `${fillPct}%` }}
                        />
                      </div>
                    </div>

                    {/* Tiers Pricing Grid */}
                    <div className="rounded-xl border-2 border-sky-200 bg-sky-50/50 p-3 space-y-1.5 text-xs font-mono">
                      <div className="flex justify-between text-[10px] font-sans font-bold text-slate-500 uppercase tracking-wider">
                        <span>Catégorie</span>
                        <span>Tarif</span>
                        <span>Dispo</span>
                      </div>
                      {ev.tiers.map((t) => (
                        <div key={t.id} className="flex items-center justify-between border-t border-sky-200/80 pt-1">
                          <span className="font-sans font-bold text-slate-800">{t.name}</span>
                          <span className="font-bold text-rose-800">{formatMoney(t.priceUSD, displayCurrency, settings.rates)}</span>
                          <span className="text-slate-500">{t.sold}/{t.capacity}</span>
                        </div>
                      ))}
                    </div>
                    {ev.cancelled && (
                      <p className="rounded-lg border-2 border-rose-400 bg-rose-50 px-2 py-1.5 text-[11px] font-bold text-rose-900">ANNULÉ le {new Date(ev.cancelled.at).toLocaleDateString('fr-FR')} par {ev.cancelled.by} : {ev.cancelled.reason}. Billets annulés ; remboursements dans l'onglet Finance.</p>
                    )}
                    {onOpenDossier && (
                      <button
                        type="button"
                        onClick={() => onOpenDossier(ev.id)}
                        aria-label={`Ouvrir le dossier de l'événement ${ev.title}`}
                        className="w-full rounded-lg border-2 border-slate-800 bg-slate-800 px-2 py-1.5 text-[11px] font-bold text-white hover:bg-slate-700"
                      >
                        Ouvrir le dossier (ventes, portiques, commissions, reversements)
                      </button>
                    )}
                    {role === 'admin' && onCancelEvent && !ev.cancelled && !ev.archived && (
                      <button
                        type="button"
                        onClick={() => {
                          const reason = window.prompt(`ANNULER « ${ev.title} » ?\n\nIrréversible : tous les billets sont annulés (refusés au portique), la vente est fermée, les commandes en ligne et les ventes au guichet de l'administration passent « à rembourser », les acheteurs reçoivent un SMS.\n\nMotif (communiqué aux acheteurs) :`);
                          if (!reason?.trim()) return;
                          const code = window.prompt(`Pour confirmer, saisissez le code de l'événement : ${ev.code}`);
                          if (code) onCancelEvent(ev.id, reason.trim(), code.trim());
                        }}
                        className="w-full rounded-lg border border-rose-300 bg-white px-2 py-1 text-[11px] font-bold text-rose-800 hover:bg-rose-50"
                      >
                        Annuler l'événement (remboursement des acheteurs)
                      </button>
                    )}
                    {canManage && onSetEventStatus && !ev.cancelled && (
                      <button
                        type="button"
                        onClick={() => {
                          const closing = ev.status !== 'completed';
                          if (window.confirm(closing ? `Clôturer « ${ev.title} » ? La vente sera fermée et l'événement n'apparaîtra plus aux portiques.` : `Rouvrir « ${ev.title} » ?`)) {
                            onSetEventStatus(ev.id, closing ? 'completed' : 'upcoming');
                          }
                        }}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                      >
                        {ev.status === 'completed' ? 'Rouvrir l\'événement' : 'Clôturer l\'événement'}
                      </button>
                    )}
                    {canManage && onUpdateEvent && (
                      <button
                        type="button"
                        onClick={() => setEditingEvent(ev)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-100"
                      >
                        ✏️ Modifier (titre, lieu, date, présentation)
                      </button>
                    )}
                    {canManage && onSetOfflineScan && ev.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => {
                          if (ev.offlineScan) {
                            if (window.confirm(`Retirer le contrôle hors ligne de « ${ev.title} » ?\n\nLe scan redevient uniquement en ligne et les billets ne sont plus rattachés à un portique.`)) onSetOfflineScan(ev.id, false);
                            return;
                          }
                          setOfflineSetup({ ev, names: ev.gates?.length ? ev.gates.filter((g) => g.kind === 'Standard').map((g) => g.name) : (configuredGates.length ? configuredGates : ['Porte 1']).slice(0, 20), checked: false });
                        }}
                        className={`w-full rounded-lg border px-2 py-1 text-[11px] font-bold ${ev.offlineScan ? 'border-amber-400 bg-amber-50 text-amber-900 hover:bg-amber-100' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'}`}
                        title="Contrôle au portique sans connexion internet (désactivé par défaut)"
                      >
                        {ev.offlineScan ? `⚠ Hors ligne autorisé (${ev.offlineScan.by}) — retirer` : 'Scan en ligne uniquement — autoriser le hors ligne'}
                      </button>
                    )}
                    {ev.gates?.length && !ev.offlineScan ? (
                      <p className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700"><span className="font-bold">Portiques :</span> {ev.gates.map((g) => g.name).join(' · ')}</p>
                    ) : null}
                    {canManage && ev.offlineScan?.gates?.length ? (
                      <div className="rounded-lg border border-amber-200 bg-amber-50/60 px-2 py-1.5 text-[11px] text-amber-950">
                        <p className="font-bold">Un portique par lot de billets :</p>
                        <ul className="mt-0.5 space-y-0.5">
                          {ev.offlineScan.gates.map((g) => (
                            <li key={g} className="flex justify-between gap-2"><span>{g}</span><span className="font-mono">{passes.filter((p) => p.eventId === ev.id && p.offlineGate === g).length} billet(s)</span></li>
                          ))}
                        </ul>
                      </div>
                    ) : null}
                    {canManage && onSetOnlineSale && ev.status !== 'completed' && (
                      <button
                        type="button"
                        onClick={() => onSetOnlineSale(ev.id, ev.onlineSale === false)}
                        className={`w-full rounded-lg border px-2 py-1 text-[11px] font-bold ${ev.onlineSale === false ? 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100' : 'border-emerald-400 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'}`}
                        title="Billetterie en ligne : les clients achètent et paient sur le site"
                      >
                        {ev.onlineSale === false ? 'Vente en ligne fermée — ouvrir' : '● En vente en ligne — fermer'}
                      </button>
                    )}
                  </div>

                  {/* Card Bottom CTA */}
                  <div className="border-t-2 border-sky-100 bg-slate-50/70 p-4 space-y-3">
                    <div className="flex items-center justify-between text-xs font-mono">
                      <span className="font-sans text-slate-500">Commission ({ev.commissionRatePercent}%) :</span>
                      <span className="font-bold text-rose-800">+{formatMoney(myCommissionUSD, displayCurrency, settings.rates)}</span>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {ev.status === 'completed' ? (
                        <button
                          type="button"
                          disabled
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-slate-300 bg-slate-200 py-2.5 px-3 text-xs font-bold text-slate-500 cursor-not-allowed shadow-2xs"
                        >
                          <Lock className="h-3.5 w-3.5" />
                          <span>{ev.cancelled ? 'Annulé' : 'Clôturé'}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setBuyingEvent(ev);
                            setCheckoutStep('form');
                            setSelectedTier('Standard');
                            setTicketQuantity(1);
                            setBuyerName('');
                            setBuyerPhone('');
                            setGuestNames(['']);
                          }}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-rose-600 bg-rose-700 py-2.5 px-3 text-xs font-bold text-white hover:bg-rose-800 transition-colors shadow-2xs"
                        >
                          <Ticket className="h-3.5 w-3.5" />
                          <span>Vendre des billets</span>
                        </button>
                      )}

                      {/* 2.10.2 : pas de reversement sur un événement annulé ; l'administrateur ne lance pas de demande. */}
                      {!ev.cancelled && role !== 'admin' && <button
                        type="button"
                        onClick={() => {
                          setPayoutEvent(ev);
                          setPayoutAmountUSD(Math.max(0, balances?.[ev.id] ?? 0).toFixed(2));
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-sky-300 bg-white py-2.5 px-3 text-xs font-bold text-sky-950 hover:bg-sky-50 transition-colors"
                      >
                        <Wallet className="h-3.5 w-3.5 text-sky-700" />
                        <span>Reversement{balances?.[ev.id] !== undefined ? ` (${formatMoney(balances[ev.id], displayCurrency, settings.rates)})` : ''}</span>
                      </button>}
                    </div>

                    {ev.status !== 'completed' && <button
                      type="button"
                      onClick={() => {
                        setBatchModalMode('create');
                        setBatchModalEventId(ev.id);
                        setIsBatchModalOpen(true);
                      }}
                      className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-purple-300 bg-purple-50 py-2 px-3 text-xs font-bold text-purple-950 hover:bg-purple-100 hover:border-purple-400 transition-colors shadow-2xs"
                    >
                      <Layers className="h-3.5 w-3.5 text-purple-700" />
                      <span>🏷️ Générer une Plage de Billets (Guichet / Lot)</span>
                    </button>}

                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUBTAB 2: PLAGES DE BILLETS (LOTS GUICHET & PARTENAIRES) */}
      {subTab === 'batches' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-purple-200 pb-3">
            <div>
              <div className="flex items-center gap-2">
                <Layers className="h-5 w-5 text-purple-700" />
                <h2 className="text-base font-extrabold text-slate-900">
                  Gestion & Traçabilité des Plages de Billets (Lots Guichet & Partenaires)
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Chaque plage générée est enregistrée au tableau de bord comme places vendues et chaque billet individuel est vérifiable au scanner avant l&apos;entrée.
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setBatchModalMode('create');
                  setBatchModalEventId(events[0]?.id || '');
                  setIsBatchModalOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-purple-600 bg-purple-700 px-3.5 py-2 text-xs font-bold text-white hover:bg-purple-800 transition-colors shadow-xs"
              >
                <Plus className="h-4 w-4" />
                <span>+ Nouvelle Plage de Billets</span>
              </button>
            </div>
          </div>

          {/* 4 Summary Stats Cards for Batches */}
          <div className="tnb-tiles grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4">
            <div className="rounded-2xl border-2 border-purple-300 bg-white p-4 shadow-2xs">
              <span className="text-[10px] font-sans font-bold uppercase tracking-wider text-purple-800">
                Plages Émises & Actives
              </span>
              <div className="mt-1 text-2xl font-black text-slate-900 font-mono">
                {batches.length}
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Lots de distribution physique
              </p>
            </div>

            <div className="rounded-2xl border-2 border-purple-300 bg-white p-4 shadow-2xs">
              <span className="text-[10px] font-sans font-bold uppercase tracking-wider text-purple-800">
                Places Comptabilisées Vendues
              </span>
              <div className="mt-1 text-2xl font-black text-purple-900 font-mono">
                {metrics.totalBatchPlacesSold.toLocaleString('fr-FR')}
              </div>
              <p className="text-[11px] text-purple-700 mt-0.5">
                Intégrées aux recettes de l&apos;événement
              </p>
            </div>

            <div className="rounded-2xl border-2 border-emerald-300 bg-white p-4 shadow-2xs">
              <span className="text-[10px] font-sans font-bold uppercase tracking-wider text-emerald-800">
                Billets Scannés au Portique
              </span>
              <div className="mt-1 text-2xl font-black text-emerald-700 font-mono">
                {metrics.totalBatchPlacesScanned} / {metrics.totalBatchPlacesSold}
              </div>
              <p className="text-[11px] text-emerald-700 mt-0.5">
                Taux de présence :{' '}
                {metrics.totalBatchPlacesSold > 0
                  ? Math.round((metrics.totalBatchPlacesScanned / metrics.totalBatchPlacesSold) * 100)
                  : 0}
                %
              </p>
            </div>

            <div className="rounded-2xl border-2 border-sky-300 bg-white p-4 shadow-2xs">
              <span className="text-[10px] font-sans font-bold uppercase tracking-wider text-slate-500">
                Valeur Totale Comptabilisée
              </span>
              <div className="mt-1 text-2xl font-black text-slate-900 font-mono">
                {formatMoney(metrics.totalBatchValueUSD, displayCurrency, settings.rates)}
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Équivalent double-devise
              </p>
            </div>
          </div>

          {/* Search & Event Filter */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={batchSearch}
                onChange={(e) => setBatchSearch(e.target.value)}
                placeholder="Rechercher par nom de lot, code, distributeur..."
                className="w-full rounded-xl border-2 border-purple-200 bg-white pl-9 pr-3 py-2 text-xs font-medium text-slate-900 focus:border-purple-600 focus:outline-none"
              />
            </div>

            <div>
              <select
                value={batchEventFilter}
                onChange={(e) => setBatchEventFilter(e.target.value)}
                className="w-full rounded-xl border-2 border-purple-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 focus:border-purple-600 focus:outline-none"
              >
                <option value="all">Tous les événements</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>
                    {ev.title}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Batches Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {batches
              .filter((b) => {
                if (batchEventFilter !== 'all' && b.eventId !== batchEventFilter) return false;
                if (batchSearch.trim()) {
                  const q = batchSearch.toLowerCase();
                  return (
                    b.name.toLowerCase().includes(q) ||
                    b.batchNumber.toLowerCase().includes(q) ||
                    b.eventTitle.toLowerCase().includes(q) ||
                    (b.distributorName && b.distributorName.toLowerCase().includes(q))
                  );
                }
                return true;
              })
              .map((b) => {
                const scanPercent =
                  b.quantity > 0 ? Math.round((b.scannedCount / b.quantity) * 100) : 0;
                const matchingPasses = passes.filter((p) => p.batchId === b.id);

                return (
                  <div
                    key={b.id}
                    className="rounded-2xl border-2 border-purple-300 bg-white overflow-hidden shadow-xs hover:border-purple-400 hover:shadow-md transition-all flex flex-col justify-between"
                  >
                    <div className="p-5 space-y-4">
                      {/* Header Badge & Number */}
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="rounded-md border border-purple-400 bg-purple-100 px-2 py-0.5 text-[10px] font-mono font-bold text-purple-900 uppercase">
                              {b.batchNumber}
                            </span>
                            <span
                              className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                                b.tierName === 'VVIP'
                                  ? 'border-amber-400 bg-amber-50 text-amber-900'
                                  : b.tierName === 'VIP'
                                  ? 'border-rose-300 bg-rose-50 text-rose-800'
                                  : 'border-sky-300 bg-sky-50 text-sky-800'
                              }`}
                            >
                              Catégorie {b.tierName}
                            </span>
                            <span className="rounded-md border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-800 font-mono">
                              ✓ Vendu
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-slate-900 leading-snug mt-1">
                            {b.name}
                          </h3>
                        </div>

                        <div className="flex flex-col items-center justify-center rounded-xl border-2 border-purple-200 bg-purple-50 px-2.5 py-1 font-mono text-center shrink-0">
                          <span className="text-base font-black text-purple-900 leading-none">
                            {b.quantity}
                          </span>
                          <span className="text-[10px] font-bold text-slate-500 uppercase leading-tight mt-0.5">
                            Places
                          </span>
                        </div>
                      </div>

                      {/* Event Details */}
                      <div className="space-y-1.5 text-xs text-slate-600 font-medium">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="h-3.5 w-3.5 text-sky-600 shrink-0" />
                          <span className="truncate font-semibold text-slate-800">
                            {b.eventTitle}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 font-mono text-slate-600">
                          <Barcode className="h-3.5 w-3.5 text-purple-600 shrink-0" />
                          <span>
                            Plage : <strong>N° {b.startNumber}</strong> à <strong>N° {b.endNumber}</strong> (Préfixe : {b.prefix})
                          </span>
                        </div>
                        {b.distributorName && (
                          <div className="flex items-center gap-1.5">
                            <Building2 className="h-3.5 w-3.5 text-slate-400 shrink-0" />
                            <span className="truncate">
                              Distributeur : {b.distributorName}
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Real-time Scan Progress Bar */}
                      <div className="space-y-1 pt-1">
                        <div className="flex justify-between text-[11px] font-mono text-slate-500 font-bold">
                          <span>Vérifiés au portique</span>
                          <span className="text-emerald-800 font-black">
                            {b.scannedCount} / {b.quantity} ({scanPercent}%)
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden border border-slate-200">
                          <div
                            className="h-full rounded-full transition-all bg-emerald-600"
                            style={{ width: `${scanPercent}%` }}
                          />
                        </div>
                      </div>

                      {/* Financial info */}
                      <div className="rounded-xl border border-purple-200 bg-purple-50/50 p-2.5 flex items-center justify-between text-xs font-mono">
                        <div>
                          <span className="text-[10px] font-sans text-slate-500 uppercase">Tarif unitaire :</span>{' '}
                          <strong className="text-slate-900">{b.unitPriceUSD} $</strong>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] font-sans text-slate-500 uppercase">Valeur totale :</span>{' '}
                          <strong className="text-purple-900 text-sm">
                            {formatMoney(b.totalValueUSD, displayCurrency, settings.rates)}
                          </strong>
                        </div>
                      </div>
                    </div>

                    {/* Action Buttons */}
                    <div className="border-t-2 border-purple-100 bg-slate-50/70 p-4 space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setInspectingBatch(b);
                            setBatchModalMode('view');
                            setIsBatchModalOpen(true);
                          }}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-slate-300 bg-white py-2 px-3 text-xs font-bold text-slate-800 hover:border-slate-800 hover:bg-slate-100 transition-colors shadow-2xs"
                        >
                          <Eye className="h-3.5 w-3.5 text-slate-600" />
                          <span>Voir Billets ({matchingPasses.length})</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            setPrintingBatch(b);
                            setIsPrintBatchModalOpen(true);
                          }}
                          className="inline-flex items-center justify-center gap-1.5 rounded-xl border-2 border-sky-400 bg-sky-600 py-2 px-3 text-xs font-bold text-white hover:bg-sky-700 transition-colors shadow-2xs"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          <span>Imprimer Planche</span>
                        </button>
                      </div>

                    </div>
                  </div>
                );
              })}
          </div>
        </div>
      )}

      {/* SUBTAB 3: SCANNER & CHECK-IN (CAMERA / OFFLINE STADIUM APP) */}
      {subTab === 'scanner' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column: Camera Viewfinder & Sound Flash */}
          <div className="lg:col-span-7 space-y-4">
            <div className="rounded-2xl border-2 border-sky-300 bg-white p-5 shadow-xs space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-sky-100 pb-3">
                <div className="flex items-center gap-2">
                  <Camera className="h-5 w-5 text-rose-700" />
                  <h3 className="text-base font-bold text-slate-900">
                    Viseur de Contrôle d&apos;Entrée (Portique Direct)
                  </h3>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                  <button
                    type="button"
                    onClick={() => {
                      setLiveCameraError(null);
                      setUseLiveCamera((prev) => !prev);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1 text-xs font-bold transition-colors ${
                      useLiveCamera
                        ? 'border-rose-500 bg-rose-50 text-rose-900 shadow-xs'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {useLiveCamera ? (
                      <CameraOff className="h-3.5 w-3.5 text-rose-600" />
                    ) : (
                      <Video className="h-3.5 w-3.5 text-slate-600" />
                    )}
                    <span>{useLiveCamera ? 'Arrêter Caméra' : 'Activer Caméra Réelle'}</span>
                  </button>

                  <span className={`inline-flex items-center gap-1.5 rounded-lg border-2 px-2.5 py-1 text-xs font-bold ${
                    isOfflineMode ? 'border-amber-400 bg-amber-50 text-amber-900' : 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  }`}>
                    <span className={`h-2 w-2 rounded-full ${isOfflineMode ? 'bg-amber-500' : 'bg-emerald-500'} animate-pulse`} />
                    <span>{isOfflineMode ? 'Mode Stade Hors-Ligne' : 'Connecté Serveur'}</span>
                  </span>
                </div>
              </div>

              {/* Live camera error banner if any */}
              {liveCameraError && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 p-2.5 text-xs text-amber-900">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                    <span>{liveCameraError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLiveCameraError(null)}
                    className="text-amber-700 hover:text-amber-950 font-bold"
                  >
                    Fermer
                  </button>
                </div>
              )}

              {/* Porte et événement contrôlés (l'agent est le compte connecté) */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div>
                  <label htmlFor="scan-gate" className="block font-bold text-slate-700 mb-1">Porte d&apos;accès :</label>
                  <select
                    id="scan-gate"
                    value={selectedGate}
                    onChange={(e) => setSelectedGate(e.target.value)}
                    className="w-full rounded-xl border-2 border-sky-200 bg-sky-50 px-3 py-2 font-bold text-slate-900 focus:border-rose-600 focus:outline-none"
                  >
                    {(gateOptions.includes(selectedGate) ? gateOptions : [selectedGate, ...gateOptions]).map((g) => (
                      <option key={g} value={g}>{g}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label htmlFor="scan-event" className="block font-bold text-slate-700 mb-1">Événement contrôlé :</label>
                  <select
                    id="scan-event"
                    value={scanEventId}
                    onChange={(e) => setScanEventId(e.target.value)}
                    className="w-full rounded-xl border-2 border-sky-200 bg-sky-50 px-3 py-2 font-bold text-slate-900 focus:border-rose-600 focus:outline-none"
                  >
                    <option value="">Tous les événements</option>
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>{ev.title}</option>
                    ))}
                  </select>
                </div>
                <p className="sm:col-span-2 text-[11px] text-slate-500">Agent : <strong>{currentUserSession.name}</strong> (enregistré automatiquement par le serveur)</p>
              </div>

              {/* Interactive Camera Viewfinder Box */}
              <div className="relative aspect-video w-full rounded-2xl border-4 border-slate-900 bg-slate-950 overflow-hidden flex flex-col items-center justify-center p-6 text-white shadow-inner">
                {/* Real Camera Live Feed video tag */}
                {useLiveCamera && (
                  <video
                    ref={cameraVideoRef}
                    autoPlay
                    playsInline
                    muted
                    className="absolute inset-0 h-full w-full object-cover z-0"
                  />
                )}
                {/* Visual Screen Flash when scanned */}
                {scanResult && (
                  <div
                    className={`absolute inset-0 pointer-events-none transition-opacity duration-700 z-10 ${
                      scanResult.outcome === 'valid_entry'
                        ? 'bg-emerald-600/30 ring-8 ring-emerald-500 inset-ring'
                        : scanResult.outcome === 'blacklisted'
                        ? 'bg-rose-700/50 ring-8 ring-rose-600 inset-ring animate-pulse'
                        : 'bg-rose-600/35 ring-8 ring-rose-500 inset-ring'
                    }`}
                  />
                )}

                {/* Laser scan line animation */}
                <div className="absolute inset-x-8 top-1/2 h-0.5 bg-rose-500 shadow-[0_0_15px_#f43f5e] animate-pulse" />

                {/* Reticle Finder Corners */}
                <div className="relative h-44 w-44 rounded-2xl border-2 border-dashed border-rose-400/80 flex items-center justify-center">
                  <div className="absolute top-0 left-0 h-4 w-4 border-t-2 border-l-2 border-rose-400" />
                  <div className="absolute top-0 right-0 h-4 w-4 border-t-2 border-r-2 border-rose-400" />
                  <div className="absolute bottom-0 left-0 h-4 w-4 border-b-2 border-l-2 border-rose-400" />
                  <div className="absolute bottom-0 right-0 h-4 w-4 border-b-2 border-r-2 border-rose-400" />
                  <ScanLine className="h-10 w-10 text-rose-400 animate-pulse" />
                </div>

                <div className="mt-4 text-center z-20">
                  <div className="font-mono text-xs font-bold text-rose-400 tracking-wider">
                    {useLiveCamera ? (cameraDecoding ? '[LECTURE AUTOMATIQUE DU QR ACTIVE]' : '[CAMÉRA ACTIVE — LECTURE AUTO INDISPONIBLE]') : '[CAMÉRA ARRÊTÉE]'}
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">
                    {useLiveCamera && !cameraDecoding
                      ? 'Ce navigateur ne lit pas les QR : utilisez Chrome sur Android, ou une douchette USB/Bluetooth dans le champ ci-dessous.'
                      : 'Présentez le QR du billet (téléphone ou papier) devant le viseur'}
                  </p>
                </div>
              </div>

              {/* Manual code input & Test Scan buttons */}
              <form onSubmit={handleManualScanSubmit} className="flex gap-2">
                <input
                  type="text"
                  value={scanInput}
                  onChange={(e) => setScanInput(e.target.value)}
                  placeholder="Code du billet ou lecture douchette (ex. E01-7KQ9MZ3XPA)"
                  aria-label="Code du billet"
                  className="flex-1 rounded-xl border-2 border-sky-300 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-900 focus:border-rose-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="rounded-xl border-2 border-rose-600 bg-rose-700 px-4 py-2 text-xs font-bold text-white hover:bg-rose-800 shadow-xs"
                >
                  Valider
                </button>
              </form>

            </div>
          </div>

          {/* Right Column: Scan Result Card & Check-in Photo/Name Card */}
          <div className="lg:col-span-5 space-y-4">
            <div className="rounded-2xl border-2 border-sky-300 bg-white p-5 shadow-xs">
              <h3 className="text-base font-bold text-slate-900 border-b-2 border-sky-100 pb-3">
                Résultat d&apos;Émargement en Direct
              </h3>

              {scanResult ? (
                <div className="mt-4 space-y-4">
                  {/* Outcome Banner */}
                  {scanResult.outcome === 'valid_entry' && (
                    <div className="rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-4 text-emerald-950">
                      <div className="flex items-center gap-2">
                        <CheckCircle2 className="h-6 w-6 text-emerald-600 shrink-0" />
                        <div>
                          <div className="text-base font-black">ACCÈS VALIDE & AUTORISÉ</div>
                          <div className="text-xs text-emerald-800 font-semibold">
                            Billet marqué USAGE UNIQUE dans le système
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {scanResult.outcome === 'blacklisted' && (
                    <div className="rounded-2xl border-2 border-rose-500 bg-rose-50 p-4 text-rose-950 animate-bounce">
                      <div className="flex items-center gap-2">
                        <ShieldAlert className="h-6 w-6 text-rose-600 shrink-0" />
                        <div>
                          <div className="text-base font-black uppercase">REFUS: BILLET SUR LISTE NOIRE</div>
                          <div className="text-xs text-rose-800 font-bold">
                            Opposition formelle: {scanResult.pass?.blacklistReason || 'Fraude signalée'}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {scanResult.outcome === 'fraud_duplicate' && (
                    <div className="rounded-2xl border-2 border-rose-400 bg-rose-50 p-4 text-rose-950">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="h-6 w-6 text-rose-600 shrink-0" />
                        <div>
                          <div className="text-base font-black uppercase">REFUS: DOUBLON DÉTECTÉ</div>
                          <div className="text-xs text-rose-800 font-semibold">
                            Tentative n°{scanResult.pass?.scanAttempts} · Déjà scanné à {scanResult.previousCheckIn ? new Date(scanResult.previousCheckIn).toLocaleTimeString('fr-FR') : 'N/A'}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {scanResult.outcome === 'not_found' && (
                    <div className="rounded-2xl border-2 border-slate-400 bg-slate-100 p-4 text-slate-900">
                      <div className="flex items-center gap-2">
                        <AlertCircle className="h-6 w-6 text-slate-500 shrink-0" />
                        <div>
                          <div className="text-base font-black">
                            {scanResult.wrongGate ? `MAUVAIS PORTIQUE → ${scanResult.expectedGate}` : scanResult.eventCancelled ? 'ÉVÉNEMENT ANNULÉ' : scanResult.wrongEvent ? 'AUTRE ÉVÉNEMENT' : scanResult.eventClosed ? 'ÉVÉNEMENT CLÔTURÉ' : scanResult.testPass ? 'BILLET DE TEST' : 'BILLET NON RÉPERTORIÉ'}
                          </div>
                          <div className="text-xs text-slate-600">
                            {scanResult.wrongGate ? `Veuillez vous présenter au portique : ${scanResult.expectedGate} pour un scan sécurisé.`
                              : scanResult.wrongEvent ? `Ce billet est pour : ${scanResult.pass?.eventTitle || 'un autre événement'}`
                              : scanResult.eventClosed ? 'Cet événement est terminé : entrée refusée.'
                              : scanResult.testPass ? 'Acheté en mode test (paiement simulé) : non valable.'
                              : 'Code QR introuvable ou signature invalide'}
                          </div>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* Attendee Details & Avatar Card */}
                  {scanResult.pass && (
                    <div className="rounded-2xl border-2 border-sky-200 bg-sky-50/50 p-4 space-y-3">
                      {/* Batch recognition highlight if batch ticket */}
                      {scanResult.pass.isBatchTicket && (
                        <div className="rounded-xl border-2 border-purple-300 bg-purple-100/80 p-3 space-y-1 text-purple-950 font-sans shadow-2xs">
                          <div className="flex items-center gap-1.5 text-xs font-black uppercase text-purple-900">
                            <Layers className="h-4 w-4 text-purple-700 shrink-0" />
                            <span>🏷️ Billet Issu d&apos;une Plage Organisateur (Lot Guichet)</span>
                          </div>
                          <div className="text-xs font-semibold">
                            Lot : <strong className="font-bold">{scanResult.pass.batchName || scanResult.pass.batchNumber}</strong>
                          </div>
                          <div className="flex flex-wrap items-center justify-between text-[11px] font-mono text-purple-800">
                            <span>Série : <strong>N° {scanResult.pass.rangeIndex} sur {scanResult.pass.rangeTotal}</strong></span>
                            {scanResult.pass.distributorName && (
                              <span>Point : <strong>{scanResult.pass.distributorName}</strong></span>
                            )}
                          </div>
                          <div className="pt-0.5 text-[10px] text-purple-700 font-medium">
                            ✓ Comptabilisé Vendu dès son émission & Contrôlé conforme au Portique
                          </div>
                        </div>
                      )}

                      <div className="flex items-center gap-3">
                        <img
                          src={
                            scanResult.pass.avatarUrl || initialsAvatar(scanResult.pass.holderName)
                          }
                          alt={scanResult.pass.holderName}
                          className="h-16 w-16 rounded-full border-2 border-sky-400 object-cover shadow-sm"
                        />
                        <div className="flex-1 min-w-0">
                          <span className="rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-800 uppercase">
                            Catégorie {scanResult.pass.tierName}
                          </span>
                          <h4 className="mt-1 text-base font-black text-slate-900 truncate">
                            {scanResult.pass.holderName}
                          </h4>
                          <p className="font-mono text-xs text-slate-500">
                            {scanResult.pass.holderPhone}
                          </p>
                        </div>
                      </div>

                      <div className="border-t border-sky-200/80 pt-2 text-xs space-y-1 font-mono">
                        <div className="flex justify-between">
                          <span className="text-slate-500 font-sans">Événement :</span>
                          <span className="font-bold text-slate-900 truncate max-w-[200px]">
                            {scanResult.pass.eventTitle}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500 font-sans">Lieu / Porte :</span>
                          <span className="font-bold text-slate-900">
                            {scanResult.gate}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-500 font-sans">Paiement :</span>
                          <span>
                            {scanResult.pass.paymentRail} · {formatMoney(scanResult.pass.pricePaidUSD, displayCurrency, settings.rates)}
                          </span>
                        </div>
                      </div>

                      <div className="pt-2 flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setInspectedPass(scanResult.pass || null)}
                          className="rounded-xl border-2 border-sky-300 bg-white px-3 py-1.5 text-xs font-bold text-sky-950 hover:bg-sky-50 shadow-2xs"
                        >
                          Détails Billet & WhatsApp
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="mt-8 flex flex-col items-center justify-center p-6 text-center text-slate-400">
                  <ScanLine className="h-12 w-12 text-slate-300 mb-2" />
                  <p className="text-xs font-semibold text-slate-500">
                    Aucun billet scanné pour le moment.
                  </p>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Les informations du participant s&apos;afficheront ici instantanément.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUBTAB 3: PASSES LIST & ANTI-FRAUD MANAGEMENT */}
      {subTab === 'passes' && (
        <div className="rounded-2xl border-2 border-sky-300 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-sky-100 pb-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Répertoire des Billets Émis & Gestion de la Sécurité
              </h2>
              <p className="text-xs text-slate-500">
                Consultation des pass QR dynamiques, envoi WhatsApp/Email/SMS et mise sur liste noire (Blacklist).
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleExportAttendeesCSV}
                className="inline-flex items-center gap-1.5 rounded-xl border-2 border-sky-300 bg-sky-50 px-3.5 py-2 text-xs font-bold text-sky-950 hover:bg-sky-100 transition-colors shadow-2xs"
              >
                <Download className="h-4 w-4 text-sky-700" />
                <span>Exporter CSV Participants</span>
              </button>
            </div>
          </div>

          {/* Search & Filters */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={passSearch}
                onChange={(e) => setPassSearch(e.target.value)}
                placeholder="Rechercher code, nom, concert..."
                className="w-full rounded-xl border-2 border-sky-200 bg-white pl-9 pr-3 py-2 text-xs font-medium text-slate-900 focus:border-rose-600 focus:outline-none"
              />
            </div>

            <div>
              <select
                value={passEventFilter}
                onChange={(e) => setPassEventFilter(e.target.value)}
                className="w-full rounded-xl border-2 border-sky-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 focus:border-rose-600 focus:outline-none"
              >
                <option value="all">Tous les événements</option>
                {events.map((ev) => (
                  <option key={ev.id} value={ev.id}>{ev.title}</option>
                ))}
              </select>
            </div>

            <div>
              <select
                value={passStatusFilter}
                onChange={(e) => setPassStatusFilter(e.target.value as any)}
                className="w-full rounded-xl border-2 border-sky-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 focus:border-rose-600 focus:outline-none"
              >
                <option value="all">Tous les statuts</option>
                <option value="batch">🏷️ Billets de Plages (Lots Guichet)</option>
                <option value="valid">Valides (Non émargés)</option>
                <option value="used">Déjà Utilisés (Émargés)</option>
                <option value="blacklisted">Blacklistés (Fraude)</option>
              </select>
            </div>
          </div>

          {/* Passes Table */}
          <div className="overflow-x-auto rounded-xl border-2 border-sky-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b-2 border-sky-200 bg-sky-50 font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="p-3">Code Billet (EVT)</th>
                  <th className="p-3">Participant</th>
                  <th className="p-3">Événement & Catégorie</th>
                  <th className="p-3">Montant / Canal</th>
                  <th className="p-3">Statut Entrée</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100 font-medium">
                {filteredPasses.length > 0 ? (
                  filteredPasses.slice(0, passLimit).map((p) => (
                    <tr key={p.id} className="hover:bg-sky-50/50 transition-colors">
                      <td className="p-3">
                        <div className="font-mono font-bold text-rose-800">{p.passCode}</div>
                        {p.isBatchTicket && (
                          <span className="inline-block mt-0.5 rounded-md border border-purple-300 bg-purple-50 px-1.5 py-0.2 text-[9px] font-bold text-purple-900 font-sans">
                            Lot: #{p.rangeIndex} ({p.batchNumber})
                          </span>
                        )}
                        <div className="text-[10px] font-mono text-slate-400 truncate max-w-[130px]">
                          {p.qrSignature ? 'QR signé (HMAC)' : ''}
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="flex items-center gap-2">
                          <img
                            src={
                              p.avatarUrl || initialsAvatar(p.holderName)
                            }
                            alt={p.holderName}
                            className="h-7 w-7 rounded-full border border-sky-300 object-cover shrink-0"
                          />
                          <div>
                            <div className="font-bold text-slate-900">{p.holderName}</div>
                            <div className="font-mono text-[10px] text-slate-500">{p.holderPhone}</div>
                          </div>
                        </div>
                      </td>
                      <td className="p-3">
                        <div className="font-bold text-slate-900 truncate max-w-[180px]">{p.eventTitle}</div>
                        <div className="text-[10px] font-semibold text-rose-700">ACCÈS {p.tierName}</div>
                      </td>
                      <td className="p-3 font-mono">
                        <div className="font-bold text-slate-900">
                          {formatMoney(p.pricePaidUSD, displayCurrency, settings.rates)}
                        </div>
                        <div className="text-[10px] text-slate-500">{p.paymentRail}</div>
                      </td>
                      <td className="p-3">
                        {p.status === 'valid' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                            Valide
                          </span>
                        )}
                        {p.status === 'used' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-slate-300 bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700">
                            <Clock className="h-3 w-3 text-slate-500" />
                            Émargé ({p.checkedInGate || 'Entrée'})
                          </span>
                        )}
                        {p.status === 'blacklisted' && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-rose-300 bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-900">
                            <Ban className="h-3 w-3 text-rose-600" />
                            Blacklisté
                          </span>
                        )}
                      </td>
                      <td className="p-3 text-right">
                        <button
                          type="button"
                          onClick={() => setInspectedPass(p)}
                          className="rounded-lg border-2 border-sky-300 bg-white px-3 py-1.5 text-xs font-bold text-sky-950 hover:bg-sky-50 shadow-2xs"
                        >
                          Gérer / QR & WhatsApp
                        </button>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={6} className="p-6 text-center text-slate-500">
                      Aucun billet ne correspond à votre recherche.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {filteredPasses.length > passLimit && (
              <div className="border-t border-sky-100 p-3 text-center text-xs text-slate-600">
                {Math.min(passLimit, filteredPasses.length)} sur {filteredPasses.length} billets affichés ·{' '}
                <button type="button" onClick={() => setPassLimit(n => n + 500)} className="font-bold text-sky-800 underline">Afficher 500 de plus</button>
                {' '}(ou affinez la recherche)
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 4: AUDIT LOGS & FRAUD INTERCEPTION */}
      {subTab === 'logs' && (
        <div className="rounded-2xl border-2 border-sky-300 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-sky-100 pb-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Journal d&apos;Audit des Scans & Alertes Fraude en Direct
              </h2>
              <p className="text-xs text-slate-500">
                Traçabilité seconde par seconde des passages au portique avec agent et porte d&apos;accès.
              </p>
            </div>
            {onClearAccessLogs && (
            <button
              type="button"
              onClick={onClearAccessLogs}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Trash2 className="h-3.5 w-3.5 text-slate-400" />
              <span>Vider le journal</span>
            </button>
            )}
          </div>

          {/* Search & Filter */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="relative">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={logSearch}
                onChange={(e) => setLogSearch(e.target.value)}
                placeholder="Filtrer par code, nom, porte ou agent..."
                className="w-full rounded-xl border-2 border-sky-200 bg-white pl-9 pr-3 py-2 text-xs font-medium text-slate-900 focus:border-rose-600 focus:outline-none"
              />
            </div>

            <div>
              <select
                value={logResultFilter}
                onChange={(e) => setLogResultFilter(e.target.value as any)}
                className="w-full rounded-xl border-2 border-sky-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 focus:border-rose-600 focus:outline-none"
              >
                <option value="all">Tous les résultats de scan</option>
                <option value="granted">Autorisés (Accès Valide)</option>
                <option value="duplicate_denied">Refusés (Fraude Doublon)</option>
                <option value="blacklisted_denied">Refusés (Billet Blacklisté)</option>
                <option value="invalid_unknown">Inconnus / Contrefaits</option>
              </select>
            </div>
          </div>

          {/* Logs Table */}
          <div className="overflow-x-auto rounded-xl border-2 border-sky-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b-2 border-sky-200 bg-sky-50 font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="p-3">Horodatage</th>
                  <th className="p-3">Code Billet</th>
                  <th className="p-3">Titulaire</th>
                  <th className="p-3">Porte / Agent</th>
                  <th className="p-3">Résultat & Motif</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100 font-medium">
                {filteredLogs.length > 0 ? (
                  filteredLogs.slice(0, logLimit).map((l) => (
                    <tr key={l.id} className="hover:bg-sky-50/50">
                      <td className="p-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                        {formatDateTime(l.timestamp)}
                      </td>
                      <td className="p-3 font-mono font-bold text-rose-800">
                        {l.passCode}
                      </td>
                      <td className="p-3 font-bold text-slate-900">
                        {l.holderName}
                      </td>
                      <td className="p-3 text-[11px]">
                        <div className="font-bold text-slate-800">{l.gate}</div>
                        <div className="text-slate-500">{l.scannedBy}</div>
                      </td>
                      <td className="p-3">
                        {l.result === 'granted' && (
                          <div className="flex items-center gap-1.5 text-emerald-800 font-bold">
                            <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                            <span>{l.notes || 'Entrée accordée'}</span>
                          </div>
                        )}
                        {l.result === 'duplicate_denied' && (
                          <div className="flex items-center gap-1.5 text-rose-800 font-bold">
                            <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0" />
                            <span>{l.notes || 'Fraude doublon interceptée'}</span>
                          </div>
                        )}
                        {l.result === 'blacklisted_denied' && (
                          <div className="flex items-center gap-1.5 text-rose-900 font-black">
                            <ShieldAlert className="h-4 w-4 text-rose-600 shrink-0" />
                            <span>{l.notes || 'Billet sur liste noire'}</span>
                          </div>
                        )}
                        {l.result === 'invalid_unknown' && (
                          <div className="flex items-center gap-1.5 text-slate-600 font-semibold">
                            <AlertCircle className="h-4 w-4 text-slate-400 shrink-0" />
                            <span>{l.notes || 'Code invalide'}</span>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="p-6 text-center text-slate-500">
                      Aucun scan enregistré dans cette vue.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
            {filteredLogs.length > logLimit && (
              <div className="border-t border-sky-100 p-3 text-center text-xs text-slate-600">
                {Math.min(logLimit, filteredLogs.length)} sur {filteredLogs.length} scans affichés ·{' '}
                <button type="button" onClick={() => setLogLimit(n => n + 500)} className="font-bold text-sky-800 underline">Afficher 500 de plus</button>
                {' '}(ou affinez la recherche)
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 5: ORGANIZER PAYOUTS (REVERSEMENTS PROMOTEURS) */}
      {subTab === 'organizers' && (
        <div className="rounded-2xl border-2 border-sky-300 bg-white p-5 shadow-xs space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b-2 border-sky-100 pb-3">
            <div>
              <h2 className="text-base font-extrabold text-slate-900">
                Reversements Financiers Promoteurs & Organisateurs
              </h2>
              <p className="text-xs text-slate-500">
                L&apos;organisateur demande un reversement après la clôture de l&apos;événement (fin signalée par lui, puis déclarée close par l&apos;administrateur), dans la limite de son solde net. Circuit : Chef d&apos;entreprise, Responsable commercial, validation finale de l&apos;administrateur, puis Admin financier, qui effectue le transfert et le marque « payé » avec sa référence. Une demande envoyée n&apos;est plus modifiable : toute correction se demande par e-mail au service financier{financeEmail ? ` (${financeEmail})` : ''}.
              </p>
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border-2 border-sky-200">
            <table className="w-full text-left text-xs">
              <thead className="border-b-2 border-sky-200 bg-sky-50 font-bold text-slate-700 uppercase tracking-wider text-[11px]">
                <tr>
                  <th className="p-3">ID Reversement</th>
                  <th className="p-3">Événement & Organisateur</th>
                  <th className="p-3">Montant</th>
                  <th className="p-3">Canal de Règlement</th>
                  <th className="p-3">Compte Réception</th>
                  <th className="p-3">Statut Virement</th>
                  <th className="p-3">Suivi des validations</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-sky-100 font-medium">
                {organizerPayouts.map((p) => (
                  <tr key={p.id} className="hover:bg-sky-50/50">
                    <td className="p-3 font-mono font-bold text-slate-900">
                      {p.reference || p.id}
                      {financeEmail && ['pending', 'ceo_approved', 'commercial_approved', 'admin_approved'].includes(p.status) && (
                        <a className="mt-1 block font-sans text-[10px] font-bold text-sky-800 underline" href={`mailto:${financeEmail}?subject=${encodeURIComponent(`Modification de la demande de reversement ${p.reference || p.id}`)}&body=${encodeURIComponent(`Bonjour,\n\nJe souhaite modifier ma demande ${p.reference || p.id} (${p.amountUSD} $, ${p.eventTitle}) :\n- \n\nMerci.`)}`}>Demander une modification</a>
                      )}
                    </td>
                    <td className="p-3">
                      <div className="font-bold text-slate-900">{p.eventTitle}</div>
                      <div className="text-[10px] text-slate-500">{p.organizerName}</div>
                    </td>
                    <td className="p-3 font-mono font-bold text-emerald-800">
                      {formatMoney(p.amountUSD, displayCurrency, settings.rates)}
                    </td>
                    <td className="p-3 font-bold text-slate-800">{p.paymentRail}</td>
                    <td className="p-3 font-mono text-[11px] text-slate-600">{p.destinationAccount}</td>
                    <td className="p-3">
                      {p.status === 'completed' ? (
                        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3 text-emerald-600" />
                          Payé{p.transferReference ? ` (${p.transferReference})` : ''}
                        </span>
                      ) : p.status === 'rejected' ? (
                        <span className="inline-flex rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-800" title={p.rejectReason}>Refusé{p.rejectReason ? ` : ${p.rejectReason}` : ''}</span>
                      ) : (
                        <span className="inline-flex rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-900">{PAYOUT_STATUS_LABEL[p.status] || 'En validation'}</span>
                      )}
                    </td>
                    <td className="p-3 min-w-[260px] space-y-1.5">
                      <Steps p={p} />
                      <button type="button" onClick={() => printPayoutReceipt(p, settings.storeName, { printedBy: currentUserSession.name, printedRole: role === 'admin' ? 'Administrateur' : 'Organisateur', cdfRate: Number(settings.rates?.CDF) || 0, eventCode: events.find(e => e.id === p.eventId)?.code })} className="text-[10px] font-bold text-sky-800 underline">🖨 Imprimer le bon de reversement</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* SUBTAB 6: MONETIZATION & PLATFORM ANNUAL REVENUE */}
      {subTab === 'monetization' && (
        <div className="rounded-2xl border-2 border-sky-300 bg-white p-6 shadow-xs space-y-6">
          <div className="border-b-2 border-sky-100 pb-4">
            <h2 className="text-base font-extrabold text-slate-900">
              Modèle économique & rentabilité (Commission par Défaut : {defaultCommissionPercent}%)
            </h2>
            <p className="text-xs text-slate-500">
              Chaque billet émis génère par défaut 10,0% de marge brute (configurable librement lors de la création de chaque événement) directement prélevée lors de la transaction Mobile Money.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="rounded-2xl border-2 border-sky-300 bg-sky-50/60 p-4">
              <span className="text-xs font-bold uppercase tracking-wider text-sky-800">
                Commission Plateforme
              </span>
              <div className="mt-1 text-2xl font-black text-slate-900">{defaultCommissionPercent.toLocaleString('fr-FR', { minimumFractionDigits: 1 })} %</div>
              <p className="mt-1 text-xs text-slate-500">
                Taux par défaut appliqué aux nouveaux événements (ajustable à la création).
              </p>
            </div>

            <div className="rounded-2xl border-2 border-rose-300 bg-rose-50/60 p-4">
              <span className="text-xs font-bold uppercase tracking-wider text-rose-800">
                Reversement Promoteur
              </span>
              <div className="mt-1 text-2xl font-black text-rose-900">{(100 - defaultCommissionPercent).toLocaleString('fr-FR', { minimumFractionDigits: 1 })} %</div>
              <p className="mt-1 text-xs text-slate-500">
                Des ventes encaissées par la plateforme (en ligne, administration), sur demande de reversement validée par l&apos;administrateur.
              </p>
            </div>

            <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50/60 p-4">
              <span className="text-xs font-bold uppercase tracking-wider text-emerald-800">
                Sécurité & Anti-Fraude
              </span>
              <div className="mt-1 text-2xl font-black text-emerald-900">Une entrée par billet</div>
              <p className="mt-1 text-xs text-slate-500">
                QR signé par le serveur (HMAC-SHA256), vérifié à chaque scan ; un billet déjà entré est refusé à toutes les portes.
              </p>
            </div>
          </div>
        </div>
      )}

      {offlineSetup && onSetOfflineScan && (() => {
        const names = offlineSetup.names;
        const clean = names.map((n) => n.trim()).filter(Boolean);
        const dup = new Set(clean.map((n) => n.toLowerCase())).size !== clean.length;
        const setCount = (n: number) => {
          const k = Math.max(1, Math.min(20, Math.floor(n) || 1));
          setOfflineSetup({ ...offlineSetup, names: Array.from({ length: k }, (_, i) => names[i] ?? `Porte ${i + 1}`) });
        };
        const ok = offlineSetup.checked && clean.length === names.length && !dup;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true" aria-labelledby="offline-setup-title">
            <div className="max-h-[92vh] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl border-2 border-amber-300 bg-white p-5 shadow-xl">
              <h2 id="offline-setup-title" className="text-base font-black text-slate-950">Contrôle hors ligne — {offlineSetup.ev.title}</h2>
              <p className="text-xs text-slate-700">Sans réseau, les portiques ne se voient pas. Pour qu'un billet copié ne puisse pas entrer deux fois, <strong>chaque lot de billets passe par un seul portique</strong> : une plage (revendeur), une commande en ligne ou une vente au guichet. Le système répartit les lots entre les portiques pour équilibrer les files ; les billets vendus ensuite reçoivent aussitôt leur portique.</p>
              {offlineSetup.ev.gates?.length ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800">
                  <p className="font-bold">Portiques de l'événement (définis à sa création) :</p>
                  <p>{offlineSetup.ev.gates.map((g) => `${g.name}${g.kind !== 'Standard' ? ` (billets ${g.kind})` : ''}`).join(' · ')}</p>
                  <p className="mt-1 text-[11px] text-slate-600">Billets VIP → portique VIP ; VVIP → portique VVIP ; Standard → répartis par lot entre les portiques Standard. Pour les changer : « Modifier » l'événement.</p>
                </div>
              ) : (<>
              <label className="flex items-center gap-2 text-xs font-bold text-slate-800">Nombre de portiques sur le site
                <input type="number" min={1} max={20} value={names.length} onChange={(e) => setCount(Number(e.target.value))} className="w-20 rounded-lg border-2 border-slate-300 px-2 py-1 text-xs" />
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                {names.map((n, i) => (
                  <input key={i} aria-label={`Nom du portique ${i + 1}`} value={n} maxLength={60} onChange={(e) => { const next = [...names]; next[i] = e.target.value; setOfflineSetup({ ...offlineSetup, names: next }); }} className="rounded-lg border-2 border-slate-300 px-2 py-1.5 text-xs" />
                ))}
              </div>
              </>)}
              {dup && <p className="text-xs font-bold text-rose-700">Deux portiques ont le même nom.</p>}
              <ul className="list-disc space-y-1 pl-5 text-[11px] text-slate-600">
                <li>Les noms doivent être ceux que les agents choisiront sur leur téléphone.</li>
                <li><strong>Un seul téléphone par portique</strong> : deux téléphones hors ligne au même portique ne se voient pas non plus.</li>
                <li>L'acheteur voit son portique sur son billet (« Entrée par : … ») ; imprimez la répartition (Rapports et exports) pour les revendeurs et les agents.</li>
                <li>Pour changer de portiques plus tard : retirez l'autorisation puis autorisez de nouveau (les lots sont alors répartis à nouveau).</li>
              </ul>
              <label className="flex items-start gap-2 text-xs font-semibold text-slate-800">
                <input type="checkbox" checked={offlineSetup.checked} onChange={(e) => setOfflineSetup({ ...offlineSetup, checked: e.target.checked })} className="mt-0.5" />
                J'ai vérifié sur le site le nombre de portiques et il y aura un seul téléphone par portique.
              </label>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setOfflineSetup(null)} className="rounded-lg border-2 border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700">Annuler</button>
                <button type="button" disabled={!(offlineSetup.ev.gates?.length ? offlineSetup.checked : ok)} onClick={() => { onSetOfflineScan(offlineSetup.ev.id, true, offlineSetup.ev.gates?.length ? undefined : clean); setOfflineSetup(null); }} className="rounded-lg border-2 border-amber-600 bg-amber-600 px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40">Autoriser et répartir les lots</button>
              </div>
            </div>
          </div>
        );
      })()}

      {editingEvent && onUpdateEvent && (
        <EventEditModal event={editingEvent} isAdmin={role === 'admin'} onClose={() => setEditingEvent(null)} onSave={data => onUpdateEvent(editingEvent.id, data)} />
      )}

      {/* MODAL 2: TICKET PASS DETAIL MODAL (ANTI-SCREENSHOT DYNAMIC QR, WHATSAPP, EMAIL, SMS & BLACKLIST) */}
      <TicketPassDetailModal
        pass={inspectedPass}
        displayCurrency={displayCurrency}
        settings={settings}
        currentUserRole={currentUserSession.role}
        onClose={() => setInspectedPass(null)}
        onBlacklistPass={!canManage ? undefined : (id, reason) => {
          onBlacklistPass?.(id, reason);
          setInspectedPass((prev) =>
            prev && prev.id === id ? { ...prev, status: 'blacklisted', blacklistReason: reason } : prev
          );
        }}
        onReactivatePass={!canManage ? undefined : (id) => {
          onReactivatePass?.(id);
          setInspectedPass((prev) =>
            prev && prev.id === id ? { ...prev, status: 'valid', blacklistReason: undefined } : prev
          );
        }}
      />

      {/* MODAL 3: CREATE EVENT */}
      {isCreateEventOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-2 sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setIsCreateEventOpen(false); }}>
          {/* Cadre : en-tête et boutons toujours visibles, contenu défilant entre les deux (tient dans tout écran). */}
          <div role="dialog" aria-modal="true" aria-labelledby="evt-create-title" className="relative flex max-h-[calc(100dvh-1rem)] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border-2 border-sky-300 bg-white shadow-2xl sm:max-h-[calc(100dvh-2rem)]">
            <div className="flex shrink-0 items-center justify-between border-b-2 border-sky-100 bg-white px-4 py-3 sm:px-6 sm:py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl border border-rose-300 bg-rose-100 text-rose-800">
                  <Calendar className="h-5 w-5" />
                </div>
                <div>
                  <h3 id="evt-create-title" className="text-base font-bold text-slate-900">
                    Créer un Nouvel Événement
                  </h3>
                  <p className="text-xs text-slate-500">
                    Configuration des jauges (VIP, Standard, VVIP) et du lieu
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCreateEventOpen(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateEventSubmit} className="flex min-h-0 flex-1 flex-col text-xs">
              <div className="min-h-0 flex-1 space-y-4 overflow-y-auto bg-slate-50/60 px-4 py-4 sm:px-6 sm:py-5">
              <div className="grid gap-4 lg:grid-cols-2">
              <fieldset className="min-w-0 space-y-3 rounded-xl border-2 border-sky-200 bg-white p-4">
                <legend className="px-1 text-[11px] font-bold uppercase text-slate-900">1. L&apos;événement</legend>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Titre de l&apos;événement</label>
                <input
                  type="text"
                  required
                  value={evtTitle}
                  onChange={(e) => setEvtTitle(e.target.value)}
                  placeholder="Ex : Concert de fin d'année"
                  className="w-full rounded-xl border-2 border-sky-200 bg-white px-3 py-2 font-bold text-slate-900 focus:border-rose-600 focus:outline-none"
                />
              </div>

              {organizers && (
                <div>
                  <label htmlFor="evt-owner" className="block font-bold text-slate-700 mb-1">Organisateur responsable</label>
                  <select
                    id="evt-owner"
                    required
                    value={evtOwnerId}
                    onChange={(e) => setEvtOwnerId(e.target.value)}
                    className="w-full rounded-xl border-2 border-sky-200 bg-white px-3 py-2 font-semibold text-slate-800 focus:border-rose-600 focus:outline-none"
                  >
                    <option value="">— Choisir —</option>
                    <option value={currentUserSession.id}>{currentUserSession.name} (moi, administrateur)</option>
                    {organizers.map((o) => (
                      <option key={o.id} value={o.id}>{o.name}</option>
                    ))}
                  </select>
                  {organizers.length === 0 && (
                    <p className="mt-1 text-[11px] text-amber-700">Aucun compte organisateur : créez-en un dans « Administration », ou rattachez l&apos;événement à vous-même.</p>
                  )}
                </div>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Catégorie</label>
                  <select
                    value={evtCategory}
                    onChange={(e) => setEvtCategory(e.target.value as EventCategory)}
                    className="w-full rounded-xl border-2 border-sky-200 bg-white px-3 py-2 font-semibold text-slate-800 focus:border-rose-600 focus:outline-none"
                  >
                    {EVENT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Début (date et heure)</label>
                  <input
                    type="datetime-local"
                    required
                    value={evtDate}
                    onChange={(e) => {
                      const keep = Number.isFinite(evtSpanMs) && evtSpanMs > 0 ? evtSpanMs : 4 * 3600_000;
                      setEvtDate(e.target.value);
                      const t = new Date(e.target.value).getTime();
                      if (Number.isFinite(t)) setEvtEnd(localInput(t + keep));
                    }}
                    className="w-full rounded-xl border-2 border-sky-200 bg-white px-3 py-2 font-mono font-semibold text-slate-800 focus:border-rose-600 focus:outline-none"
                  >
                  </input>
                </div>
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Fin (date et heure)</label>
                  <input
                    type="datetime-local"
                    required
                    value={evtEnd}
                    min={evtDate}
                    onChange={(e) => setEvtEnd(e.target.value)}
                    aria-invalid={!!evtEndProblem}
                    aria-describedby="evt-end-help"
                    className={`w-full rounded-xl border-2 bg-white px-3 py-2 font-mono font-semibold text-slate-800 focus:outline-none ${evtEndProblem ? 'border-rose-500' : 'border-sky-200 focus:border-rose-600'}`}
                  />
                  <p id="evt-end-help" className={`mt-1 text-[11px] ${evtEndProblem ? 'font-bold text-rose-700' : 'text-slate-500'}`}>
                    {evtEndProblem || 'Après l\'heure de fin, la vente se ferme ; quelques heures plus tard, l\'événement se clôture tout seul et les reversements deviennent possibles.'}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-slate-700 mb-1">Lieu / Salle</label>
                  <input
                    type="text"
                    required
                    value={evtVenue}
                    onChange={(e) => setEvtVenue(e.target.value)}
                    placeholder="Ex: Stade des Martyrs"
                    className="w-full rounded-xl border-2 border-sky-200 bg-white px-3 py-2 font-semibold text-slate-800"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">Ville</label>
                  <input
                    type="text"
                    required
                    value={evtCity}
                    onChange={(e) => setEvtCity(e.target.value)}
                    placeholder="Kinshasa"
                    className="w-full rounded-xl border-2 border-sky-200 bg-white px-3 py-2 font-semibold text-slate-800"
                  />
                </div>
              </div>

              </fieldset>

              <fieldset className="min-w-0 space-y-3 rounded-xl border-2 border-sky-200 bg-white p-4">
                <legend className="px-1 text-[11px] font-bold uppercase text-slate-900">2. Présentation et photo</legend>
              <div>
                <label htmlFor="evt-description" className="block font-bold text-slate-700 mb-1">Présentation pour la billetterie en ligne (facultatif)</label>
                <textarea
                  id="evt-description"
                  rows={3}
                  maxLength={1500}
                  value={evtDescription}
                  onChange={(e) => setEvtDescription(e.target.value)}
                  placeholder="Programme, artistes, horaires d'ouverture des portes, accès…"
                  className="w-full rounded-xl border-2 border-sky-200 bg-white px-3 py-2 text-slate-800"
                />
                <div className="mt-3 space-y-1.5">
                  <p className="font-bold text-slate-700">Photo de l'événement (facultatif)</p>
                  <div className="flex items-center gap-3">
                    <div className="flex aspect-[16/9] w-36 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-sky-200 bg-slate-50 text-[11px] text-slate-400">
                      {evtImage ? <img src={evtImage} alt="Aperçu de la photo" className="h-full w-full object-cover" /> : 'Aucune photo'}
                    </div>
                    <div className="space-y-1.5">
                      <input ref={evtImageRef} id="evt-image" type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) pickEvtImage(f); }} />
                      <button type="button" disabled={evtImageBusy} onClick={() => evtImageRef.current?.click()} className="flex items-center gap-1.5 rounded-xl border-2 border-slate-800 bg-white px-3 py-1.5 text-xs font-bold text-slate-900 disabled:opacity-60">
                        <ImagePlus className="h-4 w-4" /> {evtImageBusy ? 'Préparation…' : evtImage ? 'Changer la photo' : 'Joindre une photo'}
                      </button>
                      {evtImage && (
                        <button type="button" onClick={() => setEvtImage(null)} className="flex items-center gap-1.5 rounded-xl border-2 border-rose-300 bg-white px-3 py-1.5 text-xs font-bold text-rose-800">
                          <Trash2 className="h-4 w-4" /> Retirer
                        </button>
                      )}
                      <p className="text-[11px] text-slate-500">JPEG, PNG ou WebP, format paysage (16/9) conseillé ; compressée automatiquement. Sans photo, la carte affiche le titre.</p>
                    </div>
                  </div>
                  {evtImageError && <p role="alert" className="text-[11px] font-bold text-rose-800">{evtImageError}</p>}
                </div>
                <label className="mt-2 flex items-center gap-2 font-semibold text-slate-700">
                  <input type="checkbox" checked={evtOnlineSale} onChange={(e) => setEvtOnlineSale(e.target.checked)} className="h-4 w-4 accent-rose-700" />
                  Mettre en vente en ligne (les clients peuvent acheter et payer sur le site)
                </label>
                <fieldset className="mt-3 rounded-lg border border-slate-300 bg-white p-2.5">
                  <legend className="px-1 text-[11px] font-bold uppercase text-slate-700">Entrée et invitations</legend>
                  <div className="flex flex-wrap gap-4" role="radiogroup" aria-label="Type d'entrée">
                    <label className="flex items-center gap-2 font-semibold text-slate-700"><input type="radio" name="evt-admission" checked={evtAdmission === 'paid'} onChange={() => setEvtAdmission('paid')} className="h-4 w-4 accent-rose-700" /> Payant (billets avec prix)</label>
                    <label className="flex items-center gap-2 font-semibold text-slate-700"><input type="radio" name="evt-admission" checked={evtAdmission === 'free'} onChange={() => setEvtAdmission('free')} className="h-4 w-4 accent-rose-700" /> Free (entrée gratuite, billets à 0 $)</label>
                  </div>
                  <label className="mt-2 flex items-center gap-2 font-semibold text-slate-700">
                    <input type="checkbox" checked={evtInvitations} onChange={(e) => setEvtInvitations(e.target.checked)} className="h-4 w-4 accent-rose-700" />
                    Cet événement a droit aux invitations
                  </label>
                  <p className="mt-1 text-[11px] text-slate-500">Un événement gratuit peut avoir des invitations : l'entrée ne coûte rien, mais les invitations numériques personnalisées sont payantes (tarif dans « Tarifs »). Si vous décochez, aucune invitation ne pourra être émise pour cet événement.</p>
                </fieldset>
              </div>
              </fieldset>
              </div>

              {/* Tiers Config */}
              <div className="rounded-xl border-2 border-sky-200 bg-sky-50/60 p-3.5 space-y-3">
                <span className="font-bold text-slate-900 uppercase text-[11px] block">
                  3. Tarifs et jauges (places par catégorie)
                </span>
                {evtAdmission === 'free' && <p role="status" className="rounded-lg bg-emerald-50 px-2 py-1 text-[11px] font-bold text-emerald-900">Entrée gratuite : les prix sont fixés à 0 $, renseignez seulement les places.</p>}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">Standard (prix $ / places)</label>
                    <div className="flex gap-1">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        inputMode="decimal"
                        placeholder="Prix $"
                        aria-label="Standard : prix en dollars"
                        value={stdPrice}
                        disabled={evtAdmission === 'free'}
                        onChange={(e) => setStdPrice(e.target.value)}
                        className="w-1/2 rounded-lg border border-sky-300 bg-white p-1 text-center font-mono font-bold"
                      />
                      <input
                        type="number"
                        min={0}
                        step="1"
                        inputMode="numeric"
                        placeholder="Places"
                        aria-label="Standard : nombre de places"
                        value={stdCap}
                        onChange={(e) => setStdCap(e.target.value)}
                        className="w-1/2 rounded-lg border border-sky-300 bg-white p-1 text-center font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">VIP (prix $ / places)</label>
                    <div className="flex gap-1">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        inputMode="decimal"
                        placeholder="Prix $"
                        aria-label="VIP : prix en dollars"
                        value={vipPrice}
                        disabled={evtAdmission === 'free'}
                        onChange={(e) => setVipPrice(e.target.value)}
                        className="w-1/2 rounded-lg border border-sky-300 bg-white p-1 text-center font-mono font-bold text-rose-800"
                      />
                      <input
                        type="number"
                        min={0}
                        step="1"
                        inputMode="numeric"
                        placeholder="Places"
                        aria-label="VIP : nombre de places"
                        value={vipCap}
                        onChange={(e) => setVipCap(e.target.value)}
                        className="w-1/2 rounded-lg border border-sky-300 bg-white p-1 text-center font-mono"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-0.5">VVIP (prix $ / places)</label>
                    <div className="flex gap-1">
                      <input
                        type="number"
                        min={0}
                        step="0.01"
                        inputMode="decimal"
                        placeholder="Prix $"
                        aria-label="VVIP : prix en dollars"
                        value={vvipPrice}
                        disabled={evtAdmission === 'free'}
                        onChange={(e) => setVvipPrice(e.target.value)}
                        className="w-1/2 rounded-lg border border-sky-300 bg-white p-1 text-center font-mono font-bold text-amber-800"
                      />
                      <input
                        type="number"
                        min={0}
                        step="1"
                        inputMode="numeric"
                        placeholder="Places"
                        aria-label="VVIP : nombre de places"
                        value={vvipCap}
                        onChange={(e) => setVvipCap(e.target.value)}
                        className="w-1/2 rounded-lg border border-sky-300 bg-white p-1 text-center font-mono"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* 2.10.0 : portiques prévus — chaque billet est rattaché à sa catégorie de portique. */}
              <fieldset className="rounded-xl border-2 border-amber-200 bg-amber-50/50 p-3.5 space-y-2">
                <legend className="px-1 text-[11px] font-bold uppercase text-slate-900">Portiques d'entrée prévus</legend>
                <p className="text-[11px] text-slate-600">Un billet Standard entre par n'importe quel portique Standard, jamais par VIP ni VVIP. Les portiques <strong>VIP</strong> et <strong>VVIP</strong> sont créés d'office si l'événement a ces catégories.</p>
                {(parseInt(stdCap, 10) || 0) > 0 ? (
                  <>
                    <label className="flex items-center gap-2 text-xs font-bold text-slate-800">Nombre de portiques Standard
                      <input type="number" min={1} max={20} required value={evtGates.length} aria-label="Nombre de portiques Standard"
                        onChange={(e) => { const k = Math.max(1, Math.min(20, Math.floor(Number(e.target.value)) || 1)); setEvtGates(Array.from({ length: k }, (_, i) => evtGates[i] ?? `Porte ${i + 1}`)); }}
                        className="w-20 rounded-lg border-2 border-slate-300 bg-white px-2 py-1 text-xs" />
                    </label>
                    <div className="grid gap-2 sm:grid-cols-3">
                      {evtGates.map((g, i) => (
                        <input key={i} aria-label={`Nom du portique Standard ${i + 1}`} value={g} maxLength={60} required
                          onChange={(e) => { const next = [...evtGates]; next[i] = e.target.value; setEvtGates(next); }}
                          className="rounded-lg border-2 border-slate-300 bg-white px-2 py-1.5 text-xs" />
                      ))}
                    </div>
                  </>
                ) : <p className="text-[11px] font-semibold text-slate-700">Pas de places Standard : aucun portique Standard.</p>}
                <p className="text-[11px] font-semibold text-slate-800">Portiques créés : {[...((parseInt(stdCap, 10) || 0) > 0 ? evtGates.filter((g) => g.trim()) : []), ...((parseInt(vipCap, 10) || 0) > 0 ? ['VIP'] : []), ...((parseInt(vvipCap, 10) || 0) > 0 ? ['VVIP'] : [])].join(' · ') || '—'}</p>
              </fieldset>

              {/* Formule tarifaire (onglet Tarifs) : elle fixe la commission de l'événement. */}
              {plans.length > 0 && isAdminUser && (
                <fieldset className="rounded-xl border-2 border-slate-200 bg-white p-3.5 space-y-2">
                  <legend className="px-1 text-[11px] font-bold uppercase text-slate-900">4. Formule tarifaire</legend>
                  <div className="grid gap-2 sm:grid-cols-3">
                    {plans.map((p) => (
                      <label key={p.id} className={`cursor-pointer rounded-xl border-2 p-2.5 text-xs transition-all ${evtPlan === p.id ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white text-slate-700 hover:border-slate-400'}`}>
                        <input type="radio" name="evt-plan" value={p.id} checked={evtPlan === p.id} onChange={() => setEvtPlan(p.id)} className="sr-only" />
                        <span className="block font-extrabold">{p.name}</span>
                        <span className="block font-mono text-base font-black">{p.percent.toLocaleString('fr-FR')} %</span>
                      </label>
                    ))}
                  </div>
                  <p className="text-[11px] text-slate-500">{plans.find(p => p.id === evtPlan)?.description}</p>
                  <p className="text-[11px] text-slate-500">La photo peut aussi être ajoutée ou changée plus tard avec le bouton « Modifier ».</p>
                </fieldset>
              )}
              {!isAdminUser && (() => {
                const assigned = plans.find(p => p.id === organizerAccount?.plan);
                const approved = !organizerAccount?.status || organizerAccount.status === 'approved';
                return (
                  <div className="rounded-xl border-2 border-slate-200 bg-white p-3.5 space-y-1 text-xs">
                    <p className="text-[11px] font-bold uppercase text-slate-900">Votre formule</p>
                    {assigned
                      ? <p className="text-slate-800"><strong>{assigned.name}</strong> — commission <span className="font-mono font-black text-rose-800">{assigned.percent.toLocaleString('fr-FR')} %</span>, fixée par l'administrateur.</p>
                      : approved
                        ? <p className="text-slate-800">Commission par défaut de la plateforme : <span className="font-mono font-black text-rose-800">{defaultCommissionPercent.toLocaleString('fr-FR')} %</span> (fixée par l'administrateur).</p>
                        : <p className="text-slate-800">Votre formule (commission) sera fixée par l'administrateur à la validation de votre compte, selon votre type d'événements.</p>}
                    <p className={`text-[11px] font-semibold ${approved ? 'text-emerald-800' : 'text-amber-800'}`}>
                      {approved ? 'Votre compte est validé : l\'événement est publié dès sa création.' : 'Votre compte est en attente de validation : l\'événement sera publié automatiquement dès la validation.'}
                    </p>
                    <p className="text-[11px] text-slate-500">La photo peut aussi être ajoutée ou changée plus tard avec le bouton « Modifier ».</p>
                  </div>
                );
              })()}

              {/* Configuration du Taux de Commission plateforme : administrateur seulement (taux négocié). */}
              {isAdminUser && (
              <div className="rounded-xl border-2 border-rose-200 bg-rose-50/60 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-slate-900 uppercase text-[11px] flex items-center gap-1.5">
                    <Coins className="h-4 w-4 text-rose-700" />
                    <span>Commission de la plateforme</span>
                  </span>
                  <span className="text-[10px] font-mono font-bold text-rose-800 bg-rose-100 border border-rose-300 px-2 py-0.5 rounded-md">
                    Formule : {planPercent.toLocaleString('fr-FR')} %
                  </span>
                </div>

                <div className="space-y-2.5">
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setEvtCommissionType('default');
                        setEvtCustomCommission('10.0');
                      }}
                      className={`rounded-xl border-2 p-2.5 text-left transition-all ${
                        evtCommissionType === 'default'
                          ? 'border-rose-600 bg-rose-100/70 text-rose-950 font-bold ring-1 ring-rose-500 shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="font-extrabold text-xs">Taux de la formule ({planPercent}%)</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Commission prévue par la formule choisie
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setEvtCommissionType('custom')}
                      className={`rounded-xl border-2 p-2.5 text-left transition-all ${
                        evtCommissionType === 'custom'
                          ? 'border-rose-600 bg-rose-100/70 text-rose-950 font-bold ring-1 ring-rose-500 shadow-2xs'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <div className="font-extrabold text-xs">Taux Négocié (%)</div>
                      <div className="text-[11px] text-slate-500 mt-0.5">
                        Commission personnalisée pour ce concert
                      </div>
                    </button>
                  </div>

                  {evtCommissionType === 'custom' && (
                    <div className="rounded-xl border border-rose-200 bg-white p-3 space-y-2 animate-in fade-in">
                      <div className="flex items-center justify-between gap-3">
                        <label className="text-[11px] font-bold text-slate-800">
                          Pourcentage prélevé par la plateforme :
                        </label>
                        <div className="flex items-center">
                          <input
                            type="number"
                            min="0"
                            max="50"
                            step="0.5"
                            value={evtCustomCommission}
                            onChange={(e) => setEvtCustomCommission(e.target.value)}
                            className="w-20 rounded-lg border-2 border-rose-300 bg-white p-1 text-center font-mono font-bold text-slate-900 focus:outline-none"
                          />
                          <span className="ml-1.5 font-bold text-slate-700">%</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 pt-1 text-[10px]">
                        <span className="text-slate-500 font-medium">Préréglages :</span>
                        {['5.0', '8.0', '10.0', '12.0', '15.0'].map((rate) => (
                          <button
                            key={rate}
                            type="button"
                            onClick={() => setEvtCustomCommission(rate)}
                            className={`rounded px-1.5 py-0.5 border font-mono font-bold transition-colors ${
                              evtCustomCommission === rate
                                ? 'bg-rose-700 text-white border-rose-700'
                                : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200'
                            }`}
                          >
                            {rate}%
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Real-time split preview */}
                  <div className="flex items-center justify-between rounded-lg bg-white/80 p-2 text-[11px] font-mono border border-rose-200/80">
                    <span className="text-rose-900 font-bold">
                      Part plateforme : {evtCommissionType === 'default' ? planPercent : evtCustomCommission}%
                    </span>
                    <span className="text-emerald-800 font-bold">
                      Part Promoteur : {(100 - (evtCommissionType === 'default' ? planPercent : (parseFloat(evtCustomCommission) || planPercent))).toFixed(1)}%
                    </span>
                  </div>
                </div>
              </div>
              )}

              </div>
              <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 border-t-2 border-sky-100 bg-white px-4 py-3 sm:px-6">
                <button
                  type="button"
                  onClick={() => setIsCreateEventOpen(false)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-bold text-slate-700 hover:bg-slate-50"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="rounded-xl border-2 border-rose-600 bg-rose-700 px-4 py-2 font-bold text-white hover:bg-rose-800 shadow-xs"
                >
                  Publier l&apos;Événement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 4: MULTI-TICKET PURCHASE WITH MANDATORY MOBILE MONEY PAYMENT */}
      {buyingEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-xs p-4 overflow-y-auto">
          <div className="relative my-8 w-full max-w-lg rounded-2xl border-2 border-sky-300 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-sky-100 pb-4">
              <div>
                <span className="rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-800 uppercase">
                  {buyerRail === 'Espèces' ? 'Vente au guichet · espèces' : `Paiement ${buyerRail}`}
                </span>
                <h3 className="mt-1 text-base font-extrabold text-slate-900">
                  {buyingEvent.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setBuyingEvent(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* STEP 1: FORM */}
            {checkoutStep === 'form' && (
              <form onSubmit={handleProceedToPayment} className="mt-5 space-y-4 text-xs">
                {/* Category Selection */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    1. Catégorie de billet
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {buyingEvent.tiers.map((t) => (
                      <button
                        key={t.id}
                        type="button"
                        onClick={() => setSelectedTier(t.name)}
                        className={`rounded-xl border-2 p-2.5 text-left transition-all ${
                          selectedTier === t.name
                            ? 'border-rose-600 bg-rose-50 text-rose-950 font-bold shadow-2xs'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-sky-200'
                        }`}
                      >
                        <div className="text-xs font-bold">{t.name}</div>
                        <div className="text-xs font-mono font-bold text-rose-800 mt-0.5">
                          {formatMoney(t.priceUSD, displayCurrency, settings.rates)}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Quantity & Promo Code */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      2. Nombre de places
                    </label>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const n = Math.max(1, ticketQuantity - 1);
                          setTicketQuantity(n);
                          setGuestNames((prev) => prev.slice(0, n));
                        }}
                        className="rounded-lg border-2 border-slate-300 px-3 py-1.5 font-bold hover:bg-slate-100"
                      >
                        -
                      </button>
                      <span className="font-mono font-bold text-sm text-slate-900 min-w-8 text-center">
                        {ticketQuantity}
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const n = Math.min(10, ticketQuantity + 1);
                          setTicketQuantity(n);
                          setGuestNames((prev) => {
                            const copy = [...prev];
                            while (copy.length < n) copy.push('');
                            return copy;
                          });
                        }}
                        className="rounded-lg border-2 border-slate-300 px-3 py-1.5 font-bold hover:bg-slate-100"
                      >
                        +
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block font-bold text-slate-700 mb-1">
                      Code Réduction (Optionnel)
                    </label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={promoCodeInput}
                        onChange={(e) => setPromoCodeInput(e.target.value)}
                        placeholder="Ex: EARLYBIRD"
                        className="w-full rounded-xl border-2 border-sky-200 px-2.5 py-1.5 text-xs font-mono uppercase"
                      />
                      <button
                        type="button"
                        onClick={handleApplyPromo}
                        className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-bold text-slate-800 hover:bg-slate-50"
                      >
                        Appliquer
                      </button>
                    </div>
                    {promoMessage && (
                      <div className="mt-1 text-[11px] font-semibold text-rose-700">
                        {promoMessage}
                      </div>
                    )}
                  </div>
                </div>

                {/* Buyer info */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    3. Nom et Prénom de l&apos;Acheteur
                  </label>
                  <input
                    type="text"
                    required
                    value={buyerName}
                    onChange={(e) => setBuyerName(e.target.value)}
                    placeholder="Ex: Grâce Lukunku"
                    className="w-full rounded-xl border-2 border-sky-200 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                  />
                </div>

                <div>
                  <label className="block font-bold text-slate-700 mb-1">
                    Téléphone de l'acheteur
                  </label>
                  <input
                    type="tel"
                    required
                    value={buyerPhone}
                    onChange={(e) => setBuyerPhone(e.target.value)}
                    className="w-full rounded-xl border-2 border-sky-200 bg-white px-3 py-2 text-xs font-mono font-bold text-slate-900"
                  />
                </div>

                {/* Mobile Money Operator Selection */}
                <div>
                  <label className="block font-bold text-slate-700 mb-1.5">
                    4. Moyen de paiement encaissé
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {RAILS.map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setBuyerRail(r)}
                        className={`rounded-xl border-2 p-2 text-xs font-bold transition-all text-center ${
                          buyerRail === r
                            ? 'border-rose-600 bg-rose-700 text-white shadow-2xs'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-sky-200 hover:bg-sky-50'
                        }`}
                      >
                        {r}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Total Summary */}
                {(() => {
                  const tierObj = buyingEvent.tiers.find((t) => t.name === selectedTier);
                  const unitPrice = tierObj ? tierObj.priceUSD : 25;
                  const subtotal = unitPrice * ticketQuantity;
                  const discount = subtotal * (appliedPromoPercent / 100);
                  const finalTotal = subtotal - discount;

                  return (
                    <div className="rounded-xl border-2 border-sky-300 bg-sky-50/70 p-3 space-y-1 text-xs font-mono">
                      <div className="flex justify-between text-slate-600">
                        <span>Sous-total ({ticketQuantity} place(s)) :</span>
                        <span>{formatMoney(subtotal, displayCurrency, settings.rates)}</span>
                      </div>
                      {appliedPromoPercent > 0 && (
                        <div className="flex justify-between text-rose-700 font-bold">
                          <span>Remise ({appliedPromoPercent}%) :</span>
                          <span>- {formatMoney(discount, displayCurrency, settings.rates)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-sm font-black text-slate-900 border-t border-sky-200 pt-1">
                        <span>Total net à débiter :</span>
                        <span className="text-rose-800">
                          {formatMoney(finalTotal, displayCurrency, settings.rates)}
                        </span>
                      </div>
                    </div>
                  );
                })()}

                <button
                  type="submit"
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border-2 border-rose-600 bg-rose-700 py-3 text-xs font-black text-white hover:bg-rose-800 transition-colors shadow-xs"
                >
                  <Lock className="h-4 w-4" />
                  <span>Paiement reçu ({buyerRail}) : émettre les billets</span>
                </button>
              </form>
            )}

            {/* STEP 2: PROCESSING MOBILE MONEY USSD PUSH */}
            {checkoutStep === 'processing_payment' && (
              <div className="mt-8 flex flex-col items-center justify-center p-6 text-center space-y-4">
                <div className="relative">
                  <div className="h-16 w-16 rounded-full border-4 border-rose-200 border-t-rose-600 animate-spin" />
                  <Smartphone className="absolute inset-0 m-auto h-7 w-7 text-rose-700" />
                </div>
                <div>
                  <h4 className="text-base font-extrabold text-slate-900">
                    Émission des billets par le serveur…
                  </h4>
                  <p className="mt-1 text-xs text-slate-500 max-w-xs mx-auto">
                    Vente enregistrée pour{' '}
                    <strong className="font-mono text-slate-800">{buyerPhone}</strong> ({' '}
                    <strong className="text-rose-800">{buyerRail}</strong>).
                  </p>
                </div>
                <div className="rounded-xl border border-sky-300 bg-sky-50 p-3 text-[11px] text-sky-900 font-mono">
                  * Émettez les billets seulement après avoir reçu le paiement.
                </div>
              </div>
            )}

            {/* STEP 3: CONFIRMED & ISSUED */}
            {checkoutStep === 'confirmed' && (
              <div className="mt-6 text-center space-y-4">
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border-2 border-emerald-400 bg-emerald-50 text-emerald-600">
                  <CheckCircle2 className="h-8 w-8" />
                </div>
                <div>
                  <h4 className="text-base font-black text-slate-900">
                    Billets émis !
                  </h4>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Réf. Transaction :{' '}
                    <strong className="font-mono text-slate-800">{paymentTransactionRef}</strong>
                  </p>
                  <p className="mt-1 text-xs text-emerald-800 font-bold">
                    {generatedPurchasedPasses.length} Pass QR cryptographique(s) généré(s) avec signature HMAC !
                  </p>
                </div>

                <div className="pt-2 flex flex-col gap-2">
                  {generatedPurchasedPasses.map((gp) => (
                    <button
                      key={gp.id}
                      type="button"
                      onClick={() => {
                        setBuyingEvent(null);
                        setInspectedPass(gp);
                      }}
                      className="flex items-center justify-between rounded-xl border-2 border-sky-300 bg-sky-50/70 p-3 text-left hover:bg-sky-100 transition-colors"
                    >
                      <div>
                        <span className="font-mono font-bold text-rose-800 text-xs">{gp.passCode}</span>
                        <div className="text-[11px] font-bold text-slate-800">{gp.holderName}</div>
                      </div>
                      <span className="rounded-lg border border-sky-300 bg-white px-2.5 py-1 text-xs font-bold text-sky-950">
                        Ouvrir Pass QR →
                      </span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={() => setBuyingEvent(null)}
                  className="w-full rounded-xl border border-slate-300 bg-white py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
                >
                  Fermer
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* MODAL 5: ORGANIZER PAYOUT */}
      {payoutEvent && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-xs">
          <div className="w-full max-w-md rounded-2xl border-2 border-sky-300 bg-white p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-sky-100 pb-3">
              <div>
                <span className="rounded-md border border-rose-300 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-800 uppercase">
                  Reversement Promoteur 93%
                </span>
                <h3 className="mt-1 text-sm font-black text-slate-900 truncate max-w-[280px]">
                  {payoutEvent.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setPayoutEvent(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleRequestPayoutSubmit} className="mt-4 space-y-4 text-xs">
              <div>
                <label className="block font-bold text-slate-700 mb-1">Montant net à virer (USD)</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={payoutAmountUSD}
                  onChange={(e) => setPayoutAmountUSD(e.target.value)}
                  className="w-full rounded-xl border-2 border-sky-200 bg-white px-3 py-2 font-mono font-bold text-slate-900"
                />
              </div>

              {organizerPayoutLabel ? (
                <p className="rounded-xl border-2 border-sky-200 bg-sky-50 p-3 text-slate-800">
                  Versement sur vos coordonnées de transfert enregistrées : <strong className="font-mono">{organizerPayoutLabel}</strong>.
                  Pour les changer : tableau de bord → Coordonnées de transfert (nouvelle vérification par l'administrateur).
                </p>
              ) : (<>
              <div>
                <label className="block font-bold text-slate-700 mb-1">Opérateur de versement</label>
                <select
                  value={payoutRail}
                  onChange={(e) => setPayoutRail(e.target.value as FintechRail)}
                  className="w-full rounded-xl border-2 border-sky-200 bg-white px-3 py-2 font-bold text-slate-800"
                >
                  {RAILS.map((r) => (
                    <option key={r} value={r}>{r}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-bold text-slate-700 mb-1">N° Mobile Money ou Compte Bénéficiaire</label>
                <input
                  type="text"
                  required
                  value={payoutDestination}
                  onChange={(e) => setPayoutDestination(e.target.value)}
                  placeholder="Ex: +243 81 600 9900 (M-Pesa Marchand)"
                  className="w-full rounded-xl border-2 border-sky-200 bg-white px-3 py-2 font-mono font-semibold text-slate-900"
                />
              </div>
              </>)}

              <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 font-semibold text-amber-900">
                Une fois envoyée, la demande n&apos;est plus modifiable par vous. Elle est validée par le Chef d&apos;entreprise, le Responsable commercial puis l&apos;Admin financier (qui effectue le transfert). Pour toute correction, écrivez au service financier{financeEmail ? ` (${financeEmail})` : ''}.
              </p>
              <div className="flex justify-end gap-2 pt-2 border-t border-sky-100">
                <button
                  type="button"
                  onClick={() => setPayoutEvent(null)}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 font-bold text-slate-700"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="rounded-xl border-2 border-rose-600 bg-rose-700 px-4 py-2 font-bold text-white hover:bg-rose-800 shadow-xs"
                >
                  Demander le reversement
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TICKET BATCH MODAL (CREATE / VIEW) */}
      <TicketBatchModal
        isOpen={isBatchModalOpen}
        onClose={() => {
          setIsBatchModalOpen(false);
          setInspectingBatch(null);
        }}
        mode={batchModalMode}
        events={events}
        selectedEventId={batchModalEventId}
        inspectingBatch={inspectingBatch}
        batchPasses={inspectingBatch ? passes.filter((p) => p.batchId === inspectingBatch.id) : []}
        displayCurrency={displayCurrency}
        settings={settings}
        currentUserSession={currentUserSession}
        onGenerateBatch={(payload) => {
          if (onGenerateBatch) {
            return onGenerateBatch(payload);
          }
          throw new Error('Action de génération non disponible.');
        }}
        onPrintBatch={(b) => {
          setPrintingBatch(b);
          setIsPrintBatchModalOpen(true);
        }}
        onTestScanPass={(passCode) => {
          setScanInput(passCode);
          setSubTab('scanner');
          triggerScanVerification(passCode);
        }}
      />

      {/* TICKET BATCH PRINT MODAL */}
      <TicketBatchPrintModal
        isOpen={isPrintBatchModalOpen}
        onClose={() => {
          setIsPrintBatchModalOpen(false);
          setPrintingBatch(null);
        }}
        batch={printingBatch}
        passes={printingBatch ? passes.filter((p) => p.batchId === printingBatch.id) : []}
        displayCurrency={displayCurrency}
        settings={settings}
      />
    </div>
  );
};
