// src/components/PublicSite.tsx — pages du site public : Accueil, carte d'événement (avec photo), Tarifs,
// Nous contacter, pied de page, lecture du contrat et de l'accord de partenariat.
import { DisplayBox } from './DisplayBox';
import { unitPriceFor, type PriceTier } from '../lib/invitationPrice';
import React, { useEffect, useState } from 'react';
import { BrandMark } from './BrandMark';
import {
  ArrowRight, BadgeCheck, BarChart3, Calendar, CheckCircle2, Clock, FileText, Handshake, Loader2, Mail, MapPin,
  MessageCircle, Phone, QrCode, ScanLine, Send, ShieldCheck, Smartphone, Store, Ticket, Users, Wallet,
} from 'lucide-react';
import { api, ApiError, waNumber, type Brand, type PartnerLevel, type Plan, type PublicCatalog, type PublicEvent } from '../lib/api';
import { cdf, usd } from './CheckoutModal';
import { SupportChat } from './SupportChat';
import { getCaptchaProof } from '../lib/captcha';

export type PublicView = 'home' | 'events' | 'tarifs' | 'contact';

const dayOf = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit' });
const monthOf = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '');
const dateLine = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'long' })
  + ' · ' + new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const card = 'rounded-3xl border-2 border-sky-200 bg-white shadow-sm';
const btnPrimary = 'inline-flex items-center justify-center gap-2 rounded-xl border-2 border-rose-700 bg-rose-700 px-4 py-2.5 text-sm font-bold text-white hover:bg-rose-800';
const btnOutline = 'inline-flex items-center justify-center gap-2 rounded-xl border-2 border-slate-800 bg-white px-4 py-2.5 text-sm font-bold text-slate-900 hover:bg-slate-50';

export const DEFAULT_PLANS: Plan[] = [
  { id: 'concert', name: 'Concerts', percent: 12, description: 'Partenariat billetterie concerts : vous indiquez le nombre de places, nous gérons la vente (en ligne, guichet et revendeurs) et le contrôle des entrées.' },
  { id: 'concert-pro', name: 'Concerts Pro', percent: 22, description: 'Formule complète : billetterie en salle et en ligne, gestion des comptes, émission des billets, contrôle d\'accès aux portes, suivi des paiements et des reversements.' },
  { id: 'online', name: 'Billetterie en ligne', percent: 8, description: 'Événement standard : page dédiée sur la billetterie, paiement Mobile Money, billets électroniques nominatifs à QR code signé.' },
];

/** Carte d'un événement : photo, catégorie, titre, date, lieu, prix, bouton d'achat. */
export const EventCard: React.FC<{ ev: PublicEvent; onOpen: () => void; cdfRate?: number }> = ({ ev, onOpen, cdfRate = 0 }) => {
  const minPrice = Math.min(...ev.tiers.map(t => t.priceUSD));
  const left = ev.tiers.reduce((n, t) => n + t.available, 0);
  return (
    <article className={`group flex flex-col overflow-hidden ${card} transition hover:border-slate-800`}>
      <button type="button" onClick={onOpen} className="relative block aspect-[16/9] w-full overflow-hidden bg-linear-to-br from-rose-700 via-rose-600 to-sky-700 text-left" aria-label={`Voir ${ev.title}`}>
        {ev.imageUrl
          ? <img src={ev.imageUrl} alt="" loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.03]" />
          : <span className="flex h-full items-center justify-center p-4 text-center text-lg font-black leading-tight text-white/90">{ev.title}</span>}
        <span className="absolute left-3 top-3 flex h-14 w-12 flex-col items-center justify-center rounded-xl border-2 border-white bg-white/95 text-rose-800 shadow">
          <span className="text-lg font-black leading-none">{dayOf(ev.eventDate)}</span>
          <span className="text-[10px] font-bold uppercase">{monthOf(ev.eventDate)}</span>
        </span>
        <span className="absolute right-3 top-3 rounded-lg bg-slate-950/75 px-2 py-1 text-[10px] font-bold uppercase tracking-wide text-white">{ev.category}</span>
      </button>
      <div className="flex flex-1 flex-col gap-1 p-4">
        <h3 className="text-base font-black leading-snug text-slate-950">{ev.title}</h3>
        <p className="flex items-center gap-1 text-xs text-slate-600"><Calendar className="h-3.5 w-3.5 shrink-0" /> <span className="capitalize">{dateLine(ev.eventDate)}</span></p>
        <p className="flex items-center gap-1 text-xs text-slate-600"><MapPin className="h-3.5 w-3.5 shrink-0" /> {ev.venue}{ev.city ? `, ${ev.city}` : ''}</p>
      </div>
      <div className="flex items-center justify-between border-t-2 border-sky-100 bg-slate-50/70 px-4 py-3">
        <div>
          <p className="text-[11px] text-slate-500">{minPrice === 0 ? 'Entrée' : 'À partir de'}</p>
          <p className="font-mono text-base font-black text-rose-800">{minPrice === 0 ? 'Gratuit' : usd(minPrice)}</p>
          {minPrice > 0 && cdfRate > 0 && <p className="font-mono text-[11px] font-semibold text-slate-500">≈ {cdf(minPrice, cdfRate)}</p>}
        </div>
        {left === 0
          ? <span className="rounded-lg border-2 border-slate-300 px-3 py-1.5 text-xs font-black text-slate-500">COMPLET</span>
          : <button type="button" onClick={onOpen} className="rounded-xl border-2 border-rose-700 bg-rose-700 px-4 py-2 text-xs font-bold text-white hover:bg-rose-800">Acheter un billet</button>}
      </div>
    </article>
  );
};

// ---------------------------------------------------------------------------
// Compteur de visiteurs (jour, semaine, mois). Le navigateur garde seulement les périodes où il a déjà été
// compté ; aucun cookie ni identifiant. Une seule déclaration par chargement de page.
// ---------------------------------------------------------------------------
type VisitKeys = { day: string; week: string; month: string };
export type VisitStats = { today: number; week: number; month: number };
const VISIT_KEY = 'tnb-visite';
let visitRequest: Promise<{ stats?: VisitStats } | null> | null = null;
function declareVisit() {
  if (!visitRequest) {
    let seen: VisitKeys | null = null;
    try { seen = JSON.parse(localStorage.getItem(VISIT_KEY) || 'null'); } catch { seen = null; }
    visitRequest = api<{ keys: VisitKeys; stats?: VisitStats }>('POST', '/api/public/visit', { seen })
      .then(r => { try { localStorage.setItem(VISIT_KEY, JSON.stringify(r.keys)); } catch { /* navigation privée */ } return r; })
      .catch(() => null);
  }
  return visitRequest;
}
const nf = (n: number) => n.toLocaleString('fr-FR');

export const VisitorCounter: React.FC = () => {
  const [stats, setStats] = useState<VisitStats | null>(null);
  useEffect(() => { let on = true; declareVisit().then(r => { if (on && r?.stats) setStats(r.stats); }); return () => { on = false; }; }, []);
  if (!stats) return null;
  const items: Array<[string, number]> = [['Aujourd\'hui', stats.today], ['Cette semaine', stats.week], ['Ce mois-ci', stats.month]];
  // Téléphone : titre au-dessus, trois cases sur toute la largeur ; ordinateur : tout sur une ligne.
  return (
    <section aria-label="Visiteurs du site" className={`${card} flex flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:gap-6 sm:px-5`}>
      <p className="flex items-center gap-2 text-sm font-black text-slate-950">
        <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-sky-50 text-sky-700"><Users className="h-5 w-5" /></span>
        Visiteurs
      </p>
      <dl className="grid w-full grid-cols-3 gap-2 sm:flex-1 sm:gap-3">
        {items.map(([label, n]) => (
          <div key={label} className="min-w-0 rounded-2xl bg-slate-50 px-2 py-2 text-center sm:px-3">
            <dt className="text-[11px] font-bold leading-tight text-slate-500 sm:uppercase sm:tracking-wide">{label}</dt>
            <dd className="font-mono text-lg font-black text-slate-950 sm:text-xl">{nf(n)}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
};

// ---------------------------------------------------------------------------
// Partenaires de confiance : logos lus dans le dossier « partenaires » du serveur (modifié à la main,
// voir docs/PARTENAIRES-LOGOS.md). Section masquée tant qu'aucun logo n'est publié.
// ---------------------------------------------------------------------------
type Partner = { name: string; url?: string; logo: string };
export const PartnersStrip: React.FC<{ onBecomePartner?: () => void }> = ({ onBecomePartner }) => {
  const [data, setData] = useState<{ title: string; partners: Partner[] } | null>(null);
  useEffect(() => {
    let on = true;
    api<{ title: string; partners: Partner[] }>('GET', '/api/public/partners').then(r => { if (on) setData(r); }).catch(() => {});
    return () => { on = false; };
  }, []);
  if (!data) return null;
  // Aucun logo publié : la section reste visible et invite à devenir partenaire.
  if (!data.partners.length) {
    return (
      <section aria-labelledby="partenaires" className={`${card} flex flex-col items-start gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6`}>
        <div className="flex items-center gap-3">
          <span className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-700"><Handshake className="h-6 w-6" /></span>
          <div>
            <h2 id="partenaires" className="text-xl font-black text-slate-950">Ils nous font confiance</h2>
            <p className="text-sm text-slate-600">Salles, médias, sponsors, revendeurs : rejoignez les premiers partenaires de la billetterie et affichez votre logo ici.</p>
          </div>
        </div>
        {onBecomePartner && <button type="button" onClick={onBecomePartner} className={btnPrimary}>Devenir partenaire</button>}
      </section>
    );
  }
  return (
    <section aria-labelledby="partenaires" className={`${card} space-y-4 p-5 sm:p-6`}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <h2 id="partenaires" className="flex items-center gap-2 text-xl font-black text-slate-950">
          <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700"><Handshake className="h-5 w-5" /></span>
          {data.title || 'Ils nous font confiance'}
        </h2>
        <p className="text-xs text-slate-500">{data.partners.length} partenaire{data.partners.length > 1 ? 's' : ''}</p>
      </div>
      <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {data.partners.map(pt => {
          const inner = (
            <>
              <span className="flex h-16 w-full items-center justify-center sm:h-20">
                <img src={pt.logo} alt={pt.name} loading="lazy" className="max-h-full max-w-full object-contain grayscale transition duration-200 group-hover:grayscale-0" />
              </span>
              <span className="mt-2 block truncate text-center text-[11px] font-bold text-slate-600">{pt.name}</span>
            </>
          );
          return (
            <li key={pt.logo}>
              {pt.url
                ? <a href={pt.url} target="_blank" rel="noopener noreferrer nofollow" title={pt.name} className="group block rounded-2xl border-2 border-slate-100 bg-white p-3 transition hover:border-sky-300 hover:shadow-sm">{inner}</a>
                : <div className="group rounded-2xl border-2 border-slate-100 bg-white p-3" title={pt.name}>{inner}</div>}
            </li>
          );
        })}
      </ul>
    </section>
  );
};

// ---------------------------------------------------------------------------
// Accueil
// ---------------------------------------------------------------------------
export const HomeSection: React.FC<{
  brand: Brand; catalog: PublicCatalog | null; onGo: (v: PublicView) => void; onOpenEvent: (e: PublicEvent) => void;
  onRegisterOrganizer: () => void;
}> = ({ brand, catalog, onGo, onOpenEvent, onRegisterOrganizer }) => {
  const next = (catalog?.events || []).slice(0, 3);
  const features: Array<[React.ReactNode, string, string]> = [
    [<Smartphone className="h-5 w-5" />, 'Achat en quelques minutes', 'Mobile Money (M-Pesa, Orange Money, Airtel Money), en dollars ou en francs congolais.'],
    [<QrCode className="h-5 w-5" />, 'Billets à QR code signé', 'Chaque billet est nominatif et infalsifiable : il arrive aussitôt dans « Mes billets » et se partage par WhatsApp.'],
    [<ScanLine className="h-5 w-5" />, 'Contrôle des entrées', 'Application Android pour les agents : un billet n\'entre qu\'une seule fois, même avec plusieurs portes, et même sans réseau.'],
    [<Store className="h-5 w-5" />, 'Guichet et revendeurs', 'Vente au guichet et plages de billets imprimés pour vos points de vente, en plus de la vente en ligne.'],
    [<BarChart3 className="h-5 w-5" />, 'Tableau de bord en direct', 'Recettes par jour, remplissage par catégorie, entrées par heure : l\'organisateur suit tout en temps réel.'],
    [<Wallet className="h-5 w-5" />, 'Reversements suivis', 'L\'argent des ventes en ligne est reversé à l\'organisateur sur ses coordonnées vérifiées, avec relevé détaillé.'],
  ];
  return (
    <div className="space-y-10">
      <section className="overflow-hidden rounded-3xl border-2 border-slate-900 bg-slate-950 text-white shadow-lg">
        <div className="grid gap-6 p-6 sm:p-10 lg:grid-cols-[1.4fr_1fr] lg:items-center">
          <div className="space-y-4">
            <p className="inline-flex items-center gap-1.5 rounded-full border border-rose-400/60 bg-rose-500/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wide text-rose-200">
              <Ticket className="h-3.5 w-3.5" /> Billetterie et contrôle d'accès · RDC
            </p>
            <h1 className="text-3xl font-black leading-tight sm:text-4xl">{brand.homeTitle}</h1>
            <p className="max-w-xl text-sm text-slate-300 sm:text-base">
              {brand.homeSubtitle || `${brand.brandName} vend vos billets en ligne, au guichet et chez vos revendeurs, et contrôle les entrées de vos événements avec des QR codes signés.`}
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <button type="button" onClick={() => onGo('events')} className={btnPrimary}>Voir les événements <ArrowRight className="h-4 w-4" /></button>
              <button type="button" onClick={onRegisterOrganizer} className="inline-flex items-center justify-center gap-2 rounded-xl border-2 border-white/70 px-4 py-2.5 text-sm font-bold text-white hover:bg-white/10">Organiser un événement</button>
            </div>
          </div>
          <ul className="space-y-2 text-sm">
            {[
              'Paiement par Mobile Money',
              'Billet QR envoyé immédiatement',
              'Une seule entrée par billet, contrôlée aux portes',
              'Données protégées et jamais revendues',
            ].map(t => (
              <li key={t} className="flex items-start gap-2 rounded-2xl border border-white/15 bg-white/5 px-3 py-2.5"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" /> {t}</li>
            ))}
          </ul>
        </div>
      </section>

      <VisitorCounter />

      <section aria-labelledby="facilite" className="space-y-4">
        <div>
          <h2 id="facilite" className="text-xl font-black text-slate-950">Ce que {brand.brandName} vous facilite</h2>
          <p className="text-sm text-slate-600">Une seule plateforme pour vendre, encaisser, contrôler et suivre vos événements.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {features.map(([icon, title, text]) => (
            <div key={title} className={`${card} space-y-2 p-4`}>
              <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-700">{icon}</span>
              <h3 className="font-black text-slate-950">{title}</h3>
              <p className="text-sm text-slate-600">{text}</p>
            </div>
          ))}
        </div>
      </section>

      <section aria-labelledby="comment" className="grid gap-4 lg:grid-cols-2">
        <div className={`${card} space-y-3 p-5`}>
          <h2 id="comment" className="text-lg font-black text-slate-950">Vous achetez un billet</h2>
          <Steps items={['Choisissez un événement dans l\'onglet Événements.', 'Créez votre compte client (ou connectez-vous), puis payez par Mobile Money.', 'Présentez le QR code de « Mes billets » à l\'entrée : c\'est tout.']} />
          <button type="button" onClick={() => onGo('events')} className={btnOutline}>Voir les événements</button>
        </div>
        <div className={`${card} space-y-3 p-5`}>
          <h2 className="text-lg font-black text-slate-950">Vous organisez un événement</h2>
          <Steps items={['Contactez-nous pour prendre rendez-vous dans nos bureaux.', 'Présentez vos documents (pièce d\'identité, RCCM…) : notre équipe ouvre votre compte organisateur ou partenaire.', 'Acceptez le contrat de billetterie et l\'accord de partenariat, puis renseignez vos coordonnées de transfert.', 'Publiez vos événements, suivez vos ventes en direct et demandez vos reversements après la clôture de chaque événement (validés par notre équipe et notre administration).']} />
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={onRegisterOrganizer} className={btnPrimary}>Prendre rendez-vous</button>
            <button type="button" onClick={() => onGo('tarifs')} className={btnOutline}>Voir les tarifs</button>
          </div>
        </div>
      </section>

      <section aria-labelledby="prochains" className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="prochains" className="text-xl font-black text-slate-950">Prochains événements</h2>
          <button type="button" onClick={() => onGo('events')} className="inline-flex items-center gap-1 text-sm font-bold text-rose-800 hover:underline">Tous les événements <ArrowRight className="h-4 w-4" /></button>
        </div>
        {!catalog && <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Chargement…</p>}
        {catalog && next.length === 0 && <p className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-500">Aucun événement en vente pour le moment. Revenez bientôt !</p>}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {next.map(ev => <EventCard key={ev.id} ev={ev} cdfRate={catalog?.rates.CDF} onOpen={() => onOpenEvent(ev)} />)}
        </div>
      </section>

      <PartnersStrip onBecomePartner={onRegisterOrganizer} />
    </div>
  );
};

const Steps: React.FC<{ items: string[] }> = ({ items }) => (
  <ol className="space-y-2">
    {items.map((t, i) => (
      <li key={t} className="flex gap-3 text-sm text-slate-700">
        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-xs font-black text-white">{i + 1}</span>
        <span className="pt-0.5">{t}</span>
      </li>
    ))}
  </ol>
);

// ---------------------------------------------------------------------------
// Tarifs
// ---------------------------------------------------------------------------
export const PricingSection: React.FC<{ brand: Brand; onRegisterOrganizer: () => void; invitation?: { priceUSD: number; cdfRate: number; tiers?: PriceTier[]; publishFeeUSD?: number }; onInvitations?: () => void }> = ({ brand, onRegisterOrganizer, invitation, onInvitations }) => {
  const plans = brand.plans?.length ? brand.plans : DEFAULT_PLANS;
  const levels: PartnerLevel[] = brand.partnerLevels || [];
  const included = [
    'Frais Mobile Money inclus dans la commission (contrat, article 6.2)',
    'Billets électroniques nominatifs à QR code signé',
    'Contrôle des entrées avec l\'application Android, même sans réseau',
    'Tableau de bord des ventes et des entrées en temps réel',
    'Reversements sur demande, vers vos coordonnées de transfert vérifiées',
    'Aucun abonnement : vous ne payez que sur les billets vendus',
  ];
  return (
    <div className="space-y-8">
      <div className="space-y-1">
        <h1 className="text-2xl font-black text-slate-950">Nos tarifs</h1>
        <p className="max-w-3xl text-sm text-slate-600">
          {brand.brandName} se rémunère par une commission sur la recette des billets vendus, quel que soit le canal (en ligne, guichet ou revendeurs). Son taux dépend de la formule choisie pour votre événement, conformément au contrat de billetterie (article 6.1).
        </p>
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        {plans.map((p, i) => (
          <article key={p.id} className={`relative flex flex-col ${card} p-5 ${i === 1 ? 'border-slate-900 ring-2 ring-slate-900' : ''}`}>
            {i === 1 && <span className="absolute -top-3 left-5 rounded-full bg-slate-900 px-3 py-0.5 text-[11px] font-bold text-white">La plus complète</span>}
            <h2 className="text-lg font-black text-slate-950">{p.name}</h2>
            <p className="mt-2 flex items-baseline gap-1"><span className="text-4xl font-black text-rose-800">{p.percent.toLocaleString('fr-FR')} %</span><span className="text-xs font-semibold text-slate-500">des ventes</span></p>
            <p className="mt-3 flex-1 text-sm text-slate-600">{p.description}</p>
            <button type="button" onClick={onRegisterOrganizer} className={`${btnPrimary} mt-4`}>Nous contacter pour cette formule</button>
          </article>
        ))}
      </div>

      {invitation && invitation.priceUSD > 0 && (
        <section className={`${card} space-y-4 p-5`} aria-labelledby="tarif-invitations">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="max-w-2xl">
              <h2 id="tarif-invitations" className="text-lg font-black text-slate-950">Invitations numériques</h2>
              <p className="mt-1 text-sm text-slate-600">Pour un mariage, une fête, une soirée de gala, une conférence ou une réunion d'affaires : chaque invité reçoit sa propre invitation avec un QR code unique, sans abonnement et sans commission.</p>
            </div>
            <p className="flex items-baseline gap-1"><span className="text-4xl font-black text-rose-800">{invitation.priceUSD.toFixed(2).replace('.', ',')} $</span><span className="text-xs font-semibold text-slate-500">par invitation{invitation.cdfRate > 0 ? ` (≈ ${Math.round(invitation.priceUSD * invitation.cdfRate).toLocaleString('fr-FR')} FC)` : ''}</span></p>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <h3 className="mb-2 text-sm font-black text-slate-950">Ce que comprend ce prix</h3>
              <ul className="space-y-1.5">
                {[
                  'Une invitation nominative par personne, avec un QR code distinct et unique, signé par le serveur',
                  'Invitation par groupe (nom de la table, autant de personnes que vous voulez) ou par individu',
                  'Treize modèles prêts à l\'emploi (cinq pour le mariage, Bleu Prestige, Éclat du Soir, Essentiel Moderne…) ou votre propre modèle : titre, couleurs, décor, police, icône, mot de l\'organisateur',
                  'Photo de la ou des personnes à l\'honneur, organisateur, date et QR code sur chaque carte',
                  'SMS à chaque invité avec son lien pour confirmer sa présence, et un rappel avant la date limite (3 jours avant l\'événement)',
                  'Tableau de bord : réponses, présence à l\'entrée, suivi par table, export CSV, impression des cartes',
                  'Événement « Free » (entrée gratuite) ou « Payant » (prix d\'entrée réglé sur place) : dans les deux cas, seules les invitations numériques sont facturées par TNB',
                ].map(t => <li key={t} className="flex items-start gap-2 text-sm text-slate-700"><BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {t}</li>)}
              </ul>
            </div>
            <div>
              <h3 className="mb-2 text-sm font-black text-slate-950">Exemples de coût</h3>
              <table className="w-full border-collapse text-left text-sm">
                <thead><tr className="border-b-2 border-slate-200 text-xs uppercase text-slate-500"><th className="py-2 pr-3">Invitations</th><th className="py-2 pr-3">Total</th><th className="py-2">Exemple</th></tr></thead>
                <tbody>
                  {[[20, 'petite réunion'], [50, 'cérémonie familiale'], [100, 'mariage'], [200, 'grand mariage, gala'], [300, 'maximum par commande']].map(([n, ex]) => (
                    <tr key={n as number} className="border-b border-slate-100"><td className="py-2 pr-3 font-black text-slate-950">{n}</td><td className="py-2 pr-3 font-mono font-black text-rose-800">{(Math.round((n as number) * unitPriceFor(invitation.priceUSD, invitation.tiers, n as number) * 100) / 100).toFixed(2).replace('.', ',')} $</td><td className="py-2 text-slate-600">{ex}</td></tr>
                  ))}
                </tbody>
              </table>
              <h3 className="mb-1 mt-4 text-sm font-black text-slate-950">À savoir</h3>
              <ul className="list-disc space-y-1 pl-5 text-xs text-slate-600">
                <li>Paiement en Mobile Money <strong>avant</strong> l'émission : rien n'est envoyé tant que le paiement n'est pas confirmé.</li>
                <li>Aucun compte à créer : tout le monde peut créer ses invitations (13 modèles de la plateforme, ou votre propre modèle).</li>
                {invitation.publishFeeUSD ? <li><strong>Publication de l'événement : {invitation.publishFeeUSD.toFixed(2).replace('.', ',')} $</strong>, une seule fois, ajoutés à votre première commande d'invitations.</li> : null}
                <li><strong>Aucun remboursement</strong> : une invitation payée n'est jamais remboursée, même si l'événement est annulé ou reporté. Seul un paiement reçu sans que les invitations puissent être émises (erreur technique) est remboursé.</li>
                <li>Vous pouvez ajouter des invités à tout moment : chaque nouvelle commande est facturée au tarif en vigueur{invitation.tiers && invitation.tiers.length > 0 ? ` (tarif dégressif : ${invitation.tiers.map(t => `dès ${t.min} invitations, ${t.priceUSD.toFixed(2).replace('.', ',')} $ chacune`).join(' ; ')})` : ''}.</li>
              </ul>
            </div>
          </div>
          {onInvitations && <button type="button" onClick={onInvitations} className={btnPrimary}>Créer mes invitations</button>}
        </section>
      )}

      <section className={`${card} p-5`}>
        <h2 className="mb-3 text-base font-black text-slate-950">Inclus dans toutes les formules</h2>
        <ul className="grid gap-2 sm:grid-cols-2">
          {included.map(t => <li key={t} className="flex items-start gap-2 text-sm text-slate-700"><BadgeCheck className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" /> {t}</li>)}
        </ul>
      </section>

      {levels.length > 0 && (
        <section className={`${card} space-y-3 p-5`}>
          <h2 className="flex items-center gap-2 text-base font-black text-slate-950"><Handshake className="h-5 w-5 text-rose-700" /> Partenaires : commission réduite</h2>
          <p className="text-sm text-slate-600">Lieux, médias, points de vente et organisateurs réguliers : l'accord de partenariat réduit la commission sur vos propres événements selon votre niveau.</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[28rem] border-collapse text-left text-sm">
              <thead><tr className="border-b-2 border-slate-200 text-xs uppercase text-slate-500"><th className="py-2 pr-3">Niveau</th><th className="py-2 pr-3">Commission</th><th className="py-2">Condition d'accès</th></tr></thead>
              <tbody>
                {levels.map(l => (
                  <tr key={l.name} className="border-b border-slate-100">
                    <td className="py-2 pr-3 font-black text-slate-950">{l.name}</td>
                    <td className="py-2 pr-3 font-mono font-black text-rose-800">{l.percent.toLocaleString('fr-FR')} %</td>
                    <td className="py-2 text-slate-600">{l.condition}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border-2 border-slate-900 bg-slate-950 p-5 text-white">
        <div className="flex items-start gap-3">
          <FileText className="mt-0.5 h-5 w-5 shrink-0 text-rose-300" />
          <div>
            <h2 className="text-base font-black">Les conditions complètes</h2>
            <p className="text-sm text-slate-300">Reversements, remboursements, minimum par événement, services complémentaires : le contrat de billetterie et l'accord de partenariat sont remis à chaque organisateur dans son espace, dès l'ouverture de son compte, et doivent être lus et acceptés avant toute vente.</p>
          </div>
        </div>
        <button type="button" onClick={onRegisterOrganizer} className="inline-flex items-center gap-2 rounded-xl border-2 border-white/70 px-3 py-2 text-sm font-bold hover:bg-white/10"><Handshake className="h-4 w-4" /> Devenir organisateur ou partenaire</button>
      </section>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Nous contacter
// ---------------------------------------------------------------------------
const TOPICS = ['Acheter un billet', 'Organiser un événement', 'Partenariat', 'Paiement ou remboursement', 'Autre'];
export const ContactSection: React.FC<{ brand: Brand; organizerIntro?: boolean }> = ({ brand, organizerIntro }) => {
  const [form, setForm] = useState({ name: '', email: '', phone: '', topic: organizerIntro ? TOPICS[1] : TOPICS[0], message: '', website: '' });
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [mode, setMode] = useState<'chat' | 'form'>('chat');
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm(f => ({ ...f, [k]: e.target.value }));
  const input = 'w-full rounded-xl border-2 border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-slate-800 focus:outline-none';
  const wa = brand.whatsapp ? waNumber(brand.whatsapp) : '';
  const lines: Array<[React.ReactNode, string, string | null]> = [
    [<Phone className="h-4 w-4" />, brand.phone || '', brand.phone ? `tel:${brand.phone.replace(/\s/g, '')}` : null],
    [<MessageCircle className="h-4 w-4" />, brand.whatsapp ? `WhatsApp ${brand.whatsapp}` : '', wa ? `https://wa.me/${wa}` : null],
    [<Mail className="h-4 w-4" />, brand.contactEmail || '', brand.contactEmail ? `mailto:${brand.contactEmail}` : null],
    [<MapPin className="h-4 w-4" />, brand.contactAddress || '', null],
    [<Clock className="h-4 w-4" />, brand.contactHours || '', null],
  ];
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try { await api('POST', '/api/public/contact', { ...form, captcha: await getCaptchaProof() }); setSent(true); }
    catch (err) { setError(err instanceof ApiError ? err.message : 'Serveur injoignable.'); }
    finally { setBusy(false); }
  };
  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
      <div className="space-y-4">
        <div>
          <h1 className="text-2xl font-black text-slate-950">Nous contacter</h1>
          <p className="text-sm text-slate-600">Une question sur un billet, un paiement, ou un projet d'événement ? Écrivez-nous : notre équipe vous répond.</p>
        </div>
        <div className={`${card} space-y-2 border-amber-300 bg-amber-50/60 p-5 text-sm`}>
          <p className="flex items-center gap-2 font-black text-slate-950"><Handshake className="h-4 w-4 text-amber-700" /> Organisateurs et partenaires</p>
          <p className="text-slate-700">Les comptes organisateur et partenaire ne s'ouvrent pas en ligne : pour protéger l'argent des acheteurs, notre équipe vérifie d'abord vos documents en rendez-vous, puis ouvre votre compte et vous remet vos accès.</p>
          <p className="text-slate-700">À apporter : pièce d'identité du responsable, RCCM, identification nationale et NIF de votre structure (ou les documents équivalents), justificatif d'adresse.</p>
          <p className="text-slate-600">Écrivez-nous ci-contre (sujet « Organiser un événement » ou « Partenariat ») ou appelez-nous pour fixer le rendez-vous.</p>
        </div>
        <ul className={`${card} space-y-3 p-5 text-sm`}>
          {lines.filter(l => l[1]).map(([icon, text, href]) => (
            <li key={text} className="flex items-start gap-3 text-slate-700">
              <span className="mt-0.5 text-rose-700">{icon}</span>
              {href ? <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className="font-semibold hover:underline">{text}</a> : <span>{text}</span>}
            </li>
          ))}
          {!lines.some(l => l[1]) && <li className="text-slate-500">Utilisez le formulaire : nous vous recontactons par e-mail ou par téléphone.</li>}
        </ul>
        <p className="flex items-start gap-2 text-xs text-slate-500"><ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" /> Vos coordonnées servent uniquement à vous répondre ; elles sont supprimées après la durée de conservation prévue par notre <a href="/confidentialite" className="underline">politique de confidentialité</a>.</p>
      </div>
      <div className={`${card} p-5`}>
        <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-sm font-bold" role="tablist" aria-label="Moyen de nous écrire">
          <button type="button" role="tab" aria-selected={mode === 'chat'} onClick={() => setMode('chat')} className={`rounded-lg py-1.5 ${mode === 'chat' ? 'bg-white text-emerald-800 shadow-xs' : 'text-slate-600'}`}>Chat en direct</button>
          <button type="button" role="tab" aria-selected={mode === 'form'} onClick={() => setMode('form')} className={`rounded-lg py-1.5 ${mode === 'form' ? 'bg-white text-slate-950 shadow-xs' : 'text-slate-600'}`}>Écrire un message</button>
        </div>
        {mode === 'chat' ? <SupportChat hours={brand.contactHours} /> : sent ? (
          <div className="space-y-3 py-8 text-center">
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-600" />
            <p className="text-lg font-black text-slate-950">Message envoyé</p>
            <p className="text-sm text-slate-600">Merci {form.name.split(' ')[0]} ! Nous vous répondons dès que possible.</p>
            <button type="button" onClick={() => { setSent(false); setForm(f => ({ ...f, message: '' })); }} className={btnOutline}>Envoyer un autre message</button>
          </div>
        ) : (
          <form onSubmit={submit} className="space-y-3">
            {error && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">{error}</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block text-xs font-bold text-slate-700">Nom complet<input required autoComplete="name" value={form.name} onChange={set('name')} className={input} /></label>
              <label className="block text-xs font-bold text-slate-700">Sujet
                <select value={form.topic} onChange={set('topic')} className={input}>{TOPICS.map(t => <option key={t}>{t}</option>)}</select>
              </label>
              <label className="block text-xs font-bold text-slate-700">E-mail<input type="email" autoComplete="email" value={form.email} onChange={set('email')} className={input} /></label>
              <label className="block text-xs font-bold text-slate-700">Téléphone / WhatsApp<input inputMode="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} className={`${input} font-mono`} placeholder="0812345678" /></label>
            </div>
            <label className="block text-xs font-bold text-slate-700">Votre message<textarea required rows={6} value={form.message} onChange={set('message')} className={input} /></label>
            {/* Champ piège invisible : les robots le remplissent, les humains non. */}
            <input type="text" tabIndex={-1} autoComplete="off" aria-hidden="true" value={form.website} onChange={set('website')} className="hidden" />
            <p className="text-[11px] text-slate-500">Indiquez au moins un e-mail ou un numéro de téléphone pour que nous puissions vous répondre.</p>
            <button disabled={busy} className={`${btnPrimary} w-full disabled:opacity-60`}><Send className="h-4 w-4" /> {busy ? 'Envoi…' : 'Envoyer le message'}</button>
          </form>
        )}
      </div>
    </div>
  );
};

// ---------------------------------------------------------------------------
// Pied de page
// ---------------------------------------------------------------------------
export const SiteFooter: React.FC<{
  brand: Brand; catalog: PublicCatalog | null; onGo: (v: PublicView) => void; onRegisterOrganizer: () => void;
  showPro: boolean;
}> = ({ brand, catalog, onGo, onRegisterOrganizer, showPro }) => {
  const link = 'text-left text-slate-300 hover:text-white hover:underline';
  return (
    <footer className="mt-10 bg-slate-950 text-sm text-slate-300">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-3">
          <div className="flex items-center gap-2.5">
            <BrandMark logoUrl={brand.logoUrl} logoText={brand.logoText} brandName={brand.brandName} />
            <span className="text-base font-black text-white">{brand.brandName}</span>
          </div>
          <p>Billetterie en ligne, vente au guichet et contrôle des entrées par QR code signé, pour les événements en RDC.</p>
          {brand.footerText && <p className="font-semibold text-slate-200">{brand.footerText}</p>}
        </div>
        <nav aria-label="Pied de page — navigation" className="space-y-2">
          <p className="font-black uppercase tracking-wide text-white">Navigation</p>
          <ul className="space-y-1.5">
            <li><button type="button" className={link} onClick={() => onGo('home')}>Accueil</button></li>
            <li><button type="button" className={link} onClick={() => onGo('events')}>Événements</button></li>
            <li><button type="button" className={link} onClick={() => onGo('tarifs')}>Tarifs</button></li>
            <li><button type="button" className={link} onClick={() => onGo('contact')}>Nous contacter</button></li>
          </ul>
        </nav>
        <nav aria-label="Pied de page — organisateurs" className="space-y-2">
          <p className="font-black uppercase tracking-wide text-white">Organisateurs</p>
          <ul className="space-y-1.5">
            <li><button type="button" className={link} onClick={onRegisterOrganizer}>Devenir organisateur</button></li>
            <li><button type="button" className={link} onClick={() => onGo('tarifs')}>Tarifs et formules</button></li>
            {showPro && <li><a className={link} href="/pro">Espace professionnel</a></li>}
          </ul>
        </nav>
        <div className="space-y-2">
          <p className="font-black uppercase tracking-wide text-white">Contact</p>
          <ul className="space-y-1.5">
            {brand.phone && <li className="flex items-center gap-2"><Phone className="h-4 w-4 text-rose-400" /> <a href={`tel:${brand.phone.replace(/\s/g, '')}`} className="hover:underline">{brand.phone}</a></li>}
            {brand.contactEmail && <li className="flex items-center gap-2"><Mail className="h-4 w-4 text-rose-400" /> <a href={`mailto:${brand.contactEmail}`} className="hover:underline">{brand.contactEmail}</a></li>}
            {brand.contactAddress && <li className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" /> {brand.contactAddress}</li>}
            <li><button type="button" className={link} onClick={() => onGo('contact')}>Formulaire de contact</button></li>
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-4 text-xs text-slate-400">
          <p>© {new Date().getFullYear()} {brand.brandName}{brand.organizationName ? ` · ${brand.organizationName}` : ''}</p>
          <p>Paiement sécurisé{catalog?.payment.provider === 'flexpay' ? ' par FlexPay' : ''} · Billets à QR code signé · <a href="/confidentialite" className="underline hover:text-white">Confidentialité</a></p>
          <div className="w-full rounded-lg bg-white p-2.5 text-slate-800 sm:w-48"><DisplayBox /></div>
        </div>
      </div>
    </footer>
  );
};
