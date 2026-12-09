// src/KolaPassApp.tsx — application Ticket Nde Biso reliée au serveur (données partagées entre postes).
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CurrencyCode, EventTicketPass, OfflineScanItem, StoreSettings, TicketBatchRange, TicketingEvent, UserSession } from './types';
import { api, ApiError, NEED_2FA_EVENT, op, payoutLabel, SESSION_EXPIRED_EVENT, setConfirmIdentityHandler, withQrPayload, type ServerState, type ServerUser } from './lib/api';
import { ConfirmIdentityModal } from './components/ConfirmIdentityModal';
import { OrganizerAccountPanel, OrganizerOnboarding } from './components/OrganizerSpace';
import { VerifyAccount } from './components/VerifyAccount';
import { AdminControl, pendingCounts } from './components/AdminControl';
import { LoginScreen } from './components/LoginScreen';
import { AdminPanel } from './components/AdminPanel';
import { BrandMark } from './components/BrandMark';
import { SubTab, TicketingProjectView } from './components/TicketingProjectView';
import { ClientPortal } from './components/ClientPortal';
import { SvgQrCode } from './components/SvgQrCode';
import { OnlineOrdersView } from './components/OnlineOrdersView';
import { DashboardView } from './components/DashboardView';
import { ReportsView } from './components/ReportsView';
import { DossiersView } from './components/Pieces';
import { TeamEventsView } from './components/TeamEventsView';
import { EventDossierModal } from './components/EventDossierModal';
import { CeoAnalyticsView } from './components/CeoAnalyticsView';
import { FinanceView } from './components/FinanceView';
import { AuditView } from './components/AuditView';
import { InvitationRevenueView } from './components/InvitationRevenueView';
import { applyWatermark } from './lib/watermark';
import { KycReviewView } from './components/KycReviewView';
import { InvitationsView } from './components/InvitationsView';
import { DuesSection } from './components/DuesSection';
import { formatMoney } from './utils/format';
import { GroupedNav } from './components/GroupedNav';
import { BackToTop } from './components/BackToTop';
import { DisplayBox } from './components/DisplayBox';
import { SupportDesk } from './components/SupportDesk';
import { CeoDashboard } from './components/CeoDashboard';
import { AtRiskPanel, ObjectivesPanel, TreasuryPanel } from './components/DirectionPanels';
import { tabBadges } from './utils/todo';

type Tab = SubTab | 'admin' | 'audit' | 'kyc' | 'invitations' | 'inv-revenue' | 'orders' | 'dashboard' | 'finance' | 'team-events' | 'analytics' | 'reports' | 'ceo-home' | 'dossiers' | 'support-chat';
type StaffRole = Exclude<ServerUser['role'], 'client'>;

const ROLE_LABEL = { admin: 'Administrateur', organizer: 'Organisateur', agent: 'Agent de contrôle', ceo: 'Chef d\'entreprise', commercial: 'Responsable commercial', finance: 'Admin financier', support: 'Support Client TNB' } as const;

/** Onglets visibles selon le rôle. */
function tabsFor(role: StaffRole, counts: { batches: number; passes: number; logs: number; orders?: number }) {
  const all: Array<{ id: Tab; label: string; roles: StaffRole[] }> = [
    { id: 'ceo-home', label: 'Tableau de bord', roles: ['ceo'] },
    { id: 'dashboard', label: 'Tableau de bord', roles: ['admin', 'organizer'] },
    { id: 'events', label: 'Événements & Vente', roles: ['admin', 'organizer'] },
    { id: 'orders', label: `Ventes en ligne${counts.orders ? ` (${counts.orders})` : ''}`, roles: ['admin', 'organizer'] },
    { id: 'batches', label: `Plages (${counts.batches})`, roles: ['admin', 'organizer'] },
    { id: 'invitations', label: 'Invitations offertes', roles: ['admin', 'organizer'] },
    { id: 'scanner', label: 'Portique (scan)', roles: ['admin', 'organizer', 'agent'] },
    { id: 'passes', label: `Billets (${counts.passes})`, roles: ['admin', 'organizer', 'agent'] },
    { id: 'logs', label: `Journal des scans (${counts.logs})`, roles: ['admin', 'organizer', 'agent'] },
    { id: 'organizers', label: 'Reversements', roles: ['admin', 'organizer'] },
    { id: 'finance', label: role === 'admin' ? 'Finance (reversements)' : 'Tableau de bord financier', roles: ['ceo', 'commercial', 'finance', 'admin'] },
    { id: 'team-events', label: role === 'admin' || role === 'organizer' ? 'Dossiers des événements' : 'Événements : en cours, à venir, passés', roles: ['ceo', 'commercial', 'finance', 'admin', 'organizer'] },
    { id: 'analytics', label: 'Analyse et objectifs', roles: ['ceo', 'admin'] },
    { id: 'reports', label: 'Rapports et exports', roles: ['admin', 'organizer', 'ceo', 'commercial', 'finance'] },
    { id: 'monetization', label: 'Rentabilité', roles: ['admin'] },
    { id: 'inv-revenue', label: 'Revenus invitations', roles: ['admin', 'ceo'] },
    { id: 'dossiers', label: 'Dossiers établissements', roles: ['admin', 'ceo', 'commercial', 'finance'] },
    { id: 'kyc', label: 'KYC des hôtes', roles: ['admin'] },
    { id: 'audit', label: 'Journal d\'audit', roles: ['admin', 'ceo'] },
    { id: 'support-chat', label: 'Discussions', roles: ['support'] },
    { id: 'admin', label: 'Administration', roles: ['admin'] },
  ];
  return all.filter(t => t.roles.includes(role));
}

interface Toast { id: number; type: 'success' | 'error'; message: string }

export const KolaPassApp: React.FC = () => {
  const [user, setUser] = useState<ServerUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [notice, setNotice] = useState<string | null>(null);
  const [state, setState] = useState<ServerState | null>(null);
  // 3.0.0 : le filigrane du fond suit le logo téléversé par l'administrateur.
  useEffect(() => { if (state?.settings) applyWatermark(state.settings.logoUrl || ''); }, [state?.settings, state?.settings?.logoUrl]);
  const [online, setOnline] = useState(true);
  const [tab, setTab] = useState<Tab>('dashboard');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [accountOpen, setAccountOpen] = useState(false);
  // 3.10.92 : dossier d'événement ouvert (administration complète d'un événement, selon le rôle).
  const [dossierId, setDossierId] = useState<string | null>(null);
  const [initialized, setInitialized] = useState<boolean | null>(null);
  const versionRef = useRef(0);

  const notify = useCallback((type: Toast['type'], message: string) => {
    const id = Date.now() + Math.random();
    setToasts(t => [...t.slice(-3), { id, type, message }]);
    setTimeout(() => setToasts(t => t.filter(x => x.id !== id)), 6000);
  }, []);

  // Session existante ? Serveur déjà installé ?
  useEffect(() => {
    api<{ initialized: boolean }>('GET', '/api/public/status').then(r => setInitialized(r.initialized)).catch(() => setInitialized(true));
    api<{ user: ServerUser }>('GET', '/api/auth/me')
      .then(r => setUser(r.user))
      .catch(() => setUser(null))
      .finally(() => setChecking(false));
  }, []);

  useEffect(() => {
    const onExpired = () => { setUser(null); setState(null); setNotice('Votre session a expiré : reconnectez-vous.'); };
    // Le serveur demande une étape (2FA, écran d'accueil, vérification) : on relit le compte, sans recréer l'objet
    // s'il n'a pas changé (sinon les écrans qui en dépendent rechargeraient en boucle).
    const onNeed2fa = () => { api<{ user: ServerUser }>('GET', '/api/auth/me').then(r => setUser(prev => (prev && JSON.stringify(prev) === JSON.stringify(r.user) ? prev : r.user))).catch(() => {}); };
    window.addEventListener(SESSION_EXPIRED_EVENT, onExpired);
    window.addEventListener(NEED_2FA_EVENT, onNeed2fa);
    return () => { window.removeEventListener(SESSION_EXPIRED_EVENT, onExpired); window.removeEventListener(NEED_2FA_EVENT, onNeed2fa); };
  }, []);

  const ready = !!user && !user.mustChangePassword && !user.mustVerify?.length && !user.mustSetup2fa && !user.mustOnboard && user.role !== 'client';

  // Confirmation d'identité demandée par le serveur avant une action sensible : fenêtre, puis la requête repart.
  const [confirming, setConfirming] = useState(false);
  const confirmResolve = useRef<((ok: boolean) => void) | null>(null);
  useEffect(() => {
    if (!ready) return;
    setConfirmIdentityHandler(() => new Promise<boolean>(resolve => {
      confirmResolve.current?.(false);
      confirmResolve.current = resolve;
      setConfirming(true);
    }));
    return () => { setConfirmIdentityHandler(null); confirmResolve.current?.(false); confirmResolve.current = null; setConfirming(false); };
  }, [ready]);
  const endConfirm = (ok: boolean) => { setConfirming(false); confirmResolve.current?.(ok); confirmResolve.current = null; };
  useEffect(() => { if (state?.settings.brandName) document.title = `${state.settings.brandName} — Espace professionnel`; }, [state?.settings.brandName]);

  // Chargement + actualisation automatique (toutes les 5 s, ou au retour sur l'onglet).
  const refresh = useCallback(async (force = false) => {
    try {
      const r = await api<ServerState & { unchanged?: boolean }>('GET', `/api/state${force ? '' : `?since=${versionRef.current}`}`);
      setOnline(true);
      if (r.unchanged) return;
      versionRef.current = r.version;
      setState({ ...r, passes: r.passes.map(withQrPayload) });
    } catch (e) {
      if (e instanceof ApiError && e.status === 0) setOnline(false);
    }
  }, []);

  useEffect(() => {
    if (!ready) return;
    refresh(true);
    // Rafraîchissement toutes les 5 s ; plus espacé pour les très gros volumes (moins de charge réseau et serveur).
    const t = setInterval(() => refresh(), (state?.passes.length || 0) > 30000 ? 30000 : (state?.passes.length || 0) > 5000 ? 15000 : 5000); // 3.10.93 : 5 s, 15 s au-delà de 5 000 billets, 30 s au-delà de 30 000
    const onVisible = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVisible); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, refresh, (state?.passes.length || 0) > 5000]);

  useEffect(() => {
    if (user && state && user.role !== 'client') {
      const allowed = tabsFor(user.role, { batches: 0, passes: 0, logs: 0 }).map(t => t.id);
      if (!allowed.includes(tab)) setTab(allowed[0]);
    }
  }, [user, state, tab]);

  // Exécute une opération serveur, puis recharge les données.
  const mutate = useCallback(async <T,>(fn: () => Promise<T>, success?: string): Promise<T> => {
    try {
      const result = await fn();
      if (success) notify('success', success);
      await refresh(true);
      return result;
    } catch (e) {
      const msg = e instanceof ApiError ? e.message : 'Erreur inattendue.';
      notify('error', msg);
      throw e;
    }
  }, [notify, refresh]);

  const logout = async () => {
    try { await api('POST', '/api/auth/logout'); } catch { /* déjà déconnecté */ }
    setUser(null); setState(null); setAccountOpen(false); versionRef.current = 0;
  };

  // --- Adaptateurs vers l'écran billetterie existant ---------------------------
  const session: UserSession | undefined = useMemo(() => user && user.role !== 'client' ? {
    id: user.id, name: user.name, phone: user.phone || '', role: user.role,
    token: '', twoFactorVerified: true, avatarUrl: '',
  } : undefined, [user]);

  const storeSettings: StoreSettings | null = useMemo(() => state ? ({
    storeName: state.settings.brandName || 'Ticket Nde Biso',
    address: '', phone: state.settings.phone || '', taxId: '', cashierName: user?.name || '',
    receiptFooter: '', defaultCurrency: 'USD', taxRatePercent: 0, adminPassword: '',
    rates: state.settings.rates, sector: 'pharmacy', availableStylists: [],
  } as StoreSettings) : null, [state, user]);

  if (checking || initialized === null) return <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">Chargement…</div>;
  // Premier démarrage (création de l'administrateur) ou mot de passe provisoire à remplacer.
  // /pro : connexion du personnel (organisateurs, agents, administrateurs).
  const staffLogin = !user && window.location.pathname.startsWith('/pro');
  if (!initialized || user?.mustChangePassword || staffLogin) {
    return <LoginScreen pendingUser={user?.mustChangePassword ? user : null} notice={notice} onAuthenticated={u => { setNotice(null); setInitialized(true); setUser(u); }} />;
  }
  // Compte inscrit en ligne (organisateur) : téléphone et e-mail à vérifier avant tout le reste.
  if (user && user.role !== 'client' && user.mustVerify?.length) {
    return <div className="min-h-screen flex items-center justify-center bg-sky-50 p-4"><VerifyAccount user={user} onUserChange={u => setUser(u)} onLogout={logout} /></div>;
  }
  // Double authentification rendue obligatoire par l'administrateur : à activer avant d'accéder à l'espace.
  if (user?.mustSetup2fa) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-sky-50 p-4">
        <div className="w-full max-w-sm space-y-3 rounded-2xl border-2 border-slate-300 bg-white p-5 text-xs shadow-xl">
          <h1 className="text-base font-black text-slate-950">Double authentification obligatoire</h1>
          <p className="text-slate-600">Pour protéger les données des clients et l'argent des ventes, l'administrateur exige un code à 6 chiffres en plus du mot de passe pour les comptes administrateur, organisateur et de l'équipe financière. Installez Google Authenticator ou Microsoft Authenticator sur votre téléphone, puis activez-la ci-dessous.</p>
          <TwoFactorBox user={user} onUserChange={u => setUser(u)} notify={notify} />
          <button type="button" onClick={logout} className="w-full rounded-lg border-2 border-rose-400 py-1.5 font-bold text-rose-800 hover:bg-rose-50">Se déconnecter</button>
        </div>
      </div>
    );
  }
  // Organisateur : contrat + partenariat à accepter, puis coordonnées de transfert, avant d'accéder à son espace.
  if (user?.role === 'organizer' && user.mustOnboard) {
    return <OrganizerOnboarding user={user} onUserChange={u => setUser(u)} onLogout={logout} />;
  }
  // Visiteurs et clients : billetterie en ligne.
  if (!user || user.role === 'client') {
    return <ClientPortal user={user} notice={notice} onAuthenticated={u => { setNotice(null); setUser(u); }} onLogout={logout} />;
  }
  if (!state || !storeSettings || !session) return (
    <div className="min-h-screen" role="status" aria-live="polite">
      <div className="flex items-center gap-3 border-b-2 border-sky-300 bg-white px-4 py-3 sm:px-6" aria-hidden="true">
        <span className="tnb-skel h-8 w-8" /><span className="tnb-skel h-5 w-40" />
      </div>
      <div className="mx-auto w-full max-w-[1400px] space-y-3 px-3 py-6 sm:px-6" aria-hidden="true">
        <div className="tnb-skel h-28 w-full" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map(i => <div key={i} className="tnb-skel h-24" />)}</div>
        <div className="tnb-skel h-48 w-full" />
      </div>
      <p className="py-2 text-center text-sm text-slate-500">Chargement des données…</p>
    </div>
  );

  const pending = user.role === 'admin' ? pendingCounts(state) : null;
  // 3.10.93 : onglets regroupés par thème ; une pastille indique ce qui attend une action.
  const badges = tabBadges(state, user, pending?.total || 0);
  const tabs = tabsFor(user.role, { batches: state.batches.length, passes: state.passes.length, logs: state.logs.length, orders: state.orderStats?.paid })
    .map(t => ({ ...t, badge: badges[t.id] || 0 }));
  const moneyFmt = (n: number) => formatMoney(n, currency, state.settings.rates);
  const organizers = state.users.filter(u => u.role === 'organizer' && u.active).map(u => ({ id: u.id, name: u.name, phone: u.phone }));

  return (
    <div className="app-bg min-h-screen flex flex-col text-slate-900">
      {confirming && <ConfirmIdentityModal needOtp={!!user.totpEnabled} onDone={endConfirm} />}
      {dossierId && user.role !== 'client' && user.role !== 'agent' && user.role !== 'support' && <EventDossierModal eventId={dossierId} money={n => formatMoney(n, currency, state.settings.rates)} onClose={() => setDossierId(null)} />}
      <header className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-3 border-b-2 border-sky-300 bg-white/95 backdrop-blur-xs px-4 sm:px-6 py-3 shadow-2xs">
        <div className="flex items-center gap-2.5">
          <BrandMark logoUrl={state.settings.logoUrl} logoText={state.settings.logoText} brandName={state.settings.brandName} size={32} />
          <span className="max-w-[9.5rem] truncate text-base font-black text-slate-950 sm:max-w-none sm:text-lg">{state.settings.brandName || 'Ticket Nde Biso'}</span>
          {state.settings.organizationName && <span className="hidden md:inline text-xs font-semibold text-slate-500">· {state.settings.organizationName}</span>}
          <span className={`hidden sm:inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-bold ${online ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : 'border-amber-400 bg-amber-50 text-amber-900'}`}>
            <span className={`h-2 w-2 rounded-full ${online ? 'bg-emerald-500' : 'bg-amber-500 animate-pulse'}`} />
            {online ? 'Connecté au serveur' : 'Serveur injoignable'}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <select aria-label="Devise d'affichage" value={currency} onChange={e => setCurrency(e.target.value as CurrencyCode)} className="rounded-lg border-2 border-slate-300 bg-slate-100 px-2 py-1.5 text-xs font-mono font-bold">
            <option value="USD">USD ($)</option><option value="CDF">CDF (FC)</option>
          </select>
          <div className="relative">
            <button type="button" onClick={() => setAccountOpen(o => !o)} className="max-w-[11rem] truncate rounded-lg border-2 border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:border-slate-800 sm:max-w-none">
              {user.name} · <span className="text-rose-800">{ROLE_LABEL[user.role]}</span>
            </button>
            {accountOpen && <AccountMenu user={user} onUserChange={setUser} onLogout={logout} onClose={() => setAccountOpen(false)} notify={notify} />}
          </div>
        </div>
      </header>

      {!online && <div role="alert" className="sm:hidden border-b border-amber-400 bg-amber-50 px-4 py-1.5 text-center text-[11px] font-bold text-amber-900">Serveur injoignable — vos données seront rafraîchies dès le retour du réseau.</div>}
      <GroupedNav tabs={tabs} active={tab} onSelect={id => setTab(id as Tab)} />

      <main className="tnb-main flex-1 mx-auto w-full max-w-[1400px] px-3 sm:px-6 py-4 sm:py-6">
        {tab === 'dashboard' && user.role === 'organizer' && <div className="mb-5"><OrganizerAccountPanel user={user} onUserChange={setUser} plans={state.settings.plans || []} /></div>}
        {tab === 'dashboard' && user.role === 'organizer' && state.dues && (
          <div className="mb-5">
            <DuesSection dues={state.dues} mode="organizer" onOpenEvent={setDossierId} financeEmail={state.settings.financeEmail} money={n => formatMoney(n, currency, state.settings.rates)}
              onRequest={(eventId, amountUSD) => mutate(() => op('POST', '/api/payouts', { eventId, amountUSD }), 'Demande de reversement envoyée : Chef d\'entreprise, Responsable commercial, administrateur, puis transfert par l\'Admin financier.').catch(() => {})}
              onSignalEnd={eventId => mutate(() => op('POST', `/api/events/${eventId}/end`), 'Fin de l\'événement signalée : l\'administrateur va le déclarer clos.').catch(() => {})} />
          </div>
        )}
        {(user.role === 'admin' || user.role === 'ceo') && state.settings.publishFee?.dueNow && tab !== 'inv-revenue' && tab !== 'ceo-home' && (
          <div role="status" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
            <span>{state.settings.publishFee.windowKind === 'début' ? 'Début' : 'Fin'} de trimestre ({state.settings.publishFee.quarter}) : décidez d'activer ou non le paiement de publication des événements d'hôtes.</span>
            <button type="button" onClick={() => setTab('inv-revenue')} className="rounded bg-amber-700 px-2 py-1 text-white">Décider maintenant</button>
          </div>
        )}
        {user.role === 'ceo' && state.settings.invitationsTab?.canApprove && tab !== 'inv-revenue' && tab !== 'ceo-home' && (
          <div role="status" className="mb-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-400 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">
            <span>L'administrateur demande la réactivation de l'onglet Invitations du site{state.settings.invitationsTab.pending?.by ? ` (${state.settings.invitationsTab.pending.by})` : ''} : votre validation est nécessaire.</span>
            <button type="button" onClick={() => setTab('inv-revenue')} className="rounded bg-amber-700 px-2 py-1 text-white">Traiter la demande</button>
          </div>
        )}
        {tab === 'support-chat' && user.role === 'support' ? (
          <SupportDesk isAdmin={false} />
        ) : tab === 'ceo-home' && user.role === 'ceo' ? (
          <CeoDashboard state={state} user={user} money={moneyFmt} onOpen={t => setTab(t)} />
        ) : tab === 'dashboard' ? (
          <DashboardView
            events={state.events} passes={state.passes} logs={state.logs} orders={state.orders || []}
            orderStats={state.orderStats} payouts={state.payouts} balances={state.balances}
            isAdmin={user.role === 'admin'} displayCurrency={currency} settings={storeSettings}
            onOpen={t => setTab(t)}
            userName={user.name} todo={pending}
            publishFeeDue={user.role === 'admin' && !!state.settings.publishFee?.dueNow}
            extra={user.role === 'admin' && state.analytics ? (
              <div className="space-y-3">
                <ObjectivesPanel analytics={state.analytics} money={moneyFmt} onOpen={t => setTab(t)} />
                <div className="grid gap-3 [&>*]:min-w-0 lg:grid-cols-2">
                  <TreasuryPanel state={state} money={moneyFmt} onOpen={t => setTab(t)} />
                  <AtRiskPanel analytics={state.analytics} money={moneyFmt} onOpen={t => setTab(t)} />
                </div>
              </div>
            ) : undefined}
            organizersCount={user.role === 'admin' ? { approved: state.users.filter(u => u.role === 'organizer' && u.active && (u.organizerStatus || 'approved') === 'approved').length, total: state.users.filter(u => u.role === 'organizer').length } : undefined}
          />
        ) : tab === 'finance' ? (
          <FinanceView state={state} user={user} onChanged={() => refresh(true)} onNotify={notify} money={n => formatMoney(n, currency, state.settings.rates)} onOpenDossier={setDossierId} />
        ) : tab === 'team-events' ? (
          <TeamEventsView state={state} money={n => formatMoney(n, currency, state.settings.rates)} onOpenDossier={setDossierId} />
        ) : tab === 'analytics' && state.analytics ? (
          <CeoAnalyticsView analytics={state.analytics} canEdit={user.role === 'ceo'} money={n => formatMoney(n, currency, state.settings.rates)} onChanged={() => refresh(true)} onNotify={notify} />
        ) : tab === 'reports' ? (
          <ReportsView state={state} user={user} roleLabel={ROLE_LABEL[user.role]} currency={currency === 'CDF' ? 'CDF' : 'USD'} />
        ) : tab === 'invitations' ? (
          <InvitationsView state={state} onChanged={() => refresh(true)} onNotify={notify} />
        ) : tab === 'inv-revenue' ? (
          <InvitationRevenueView onNotify={notify} publishFee={state.settings.publishFee} invitationsTab={state.settings.invitationsTab} role={user.role === 'ceo' ? 'ceo' : 'admin'} onChanged={() => refresh(true)} />
        ) : tab === 'dossiers' ? (
          <DossiersView state={state} user={user} onChanged={() => refresh(true)} onNotify={notify} />
        ) : tab === 'kyc' ? (
          <KycReviewView onNotify={notify} />
        ) : tab === 'audit' ? (
          <AuditView onNotify={notify} />
        ) : tab === 'admin' ? (
          <div className="space-y-6">
            <AdminControl state={state} onChanged={() => refresh(true)} onNotify={notify} />
            <AdminPanel state={state} currentUser={user} onChanged={() => refresh(true)} onNotify={notify} />
          </div>
        ) : tab === 'orders' ? (
          <OnlineOrdersView orders={state.orders || []} stats={state.orderStats} events={state.events} onCheck={id => {
            mutate(async () => {
              const r = await api<{ order: { status: string } }>('POST', `/api/orders/${id}/check`);
              notify(r.order.status === 'paid' ? 'success' : 'error', r.order.status === 'paid' ? 'Paiement confirmé : billets émis.' : 'Paiement toujours non confirmé par la passerelle.');
            }).catch(() => {});
          }} />
        ) : (
          <TicketingProjectView
            events={state.events.filter(e => !e.sealed)}
            sealedEvents={state.events.filter(e => e.sealed)}
            passes={state.passes}
            batches={state.batches}
            accessLogs={state.logs}
            organizerPayouts={state.payouts}
            displayCurrency={currency}
            settings={storeSettings}
            activeSubTab={tab as SubTab}
            onSubTabChange={t => setTab(t)}
            currentUserSession={session}
            onOpenAccount={() => setAccountOpen(true)}
            promoCodes={state.settings.promoCodes || []}
            maxDiscountPercent={user.role === 'admin' ? 100 : state.settings.maxDiscountPercent ?? 0}
            gates={state.settings.gates?.length ? state.settings.gates : ['Entrée principale']}
            organizers={user.role === 'admin' ? organizers : undefined}
            balances={state.balances}
            defaultCommissionPercent={state.settings.defaultCommissionPercent ?? 10}
            plans={state.settings.plans || []}
            organizerAccount={user.role === 'organizer' ? { plan: user.plan, status: user.organizerStatus } : undefined}
            organizerPayoutLabel={user.role === 'organizer' ? payoutLabel(user.payoutInfo) || undefined : undefined}
            financeEmail={state.settings.financeEmail}
            onCreateEvent={data => mutate(() => op<TicketingEvent>('POST', '/api/events', data), 'Événement créé.')}
            onPurchaseTicketPasses={payload => mutate(async () => (await op<{ passes: EventTicketPass[] }>('POST', '/api/passes/sell', payload)).passes, 'Billets émis.')}
            onGenerateBatch={payload => mutate(() => op<{ batch: TicketBatchRange; passes: EventTicketPass[] }>('POST', '/api/batches', payload), 'Plage générée.')}
            onScanTicketPass={async (code, gate, eventId) => {
              const r = await op<any>('POST', '/api/scan', { code, gate, eventId });
              refresh();
              return r;
            }}
            onUpdateEvent={(id, data) => mutate(() => op('PATCH', `/api/events/${id}`, data), 'Événement modifié.')}
            onSetOnlineSale={(id, open) => { mutate(() => op('PATCH', `/api/events/${id}`, { onlineSale: open }), open ? 'Vente en ligne ouverte.' : 'Vente en ligne fermée.').catch(() => {}); }}
            onOpenDossier={user.role === 'admin' || user.role === 'organizer' ? setDossierId : undefined}
            onCancelEvent={(id, reason, confirmCode) => { mutate(() => op('POST', `/api/events/${id}/cancel`, { reason, confirmCode }), 'Événement annulé : billets annulés, remboursements à faire dans l\'onglet Finance, acheteurs prévenus par SMS.').catch(() => {}); }}
            onSetOfflineScan={(id, allowed, gates) => { mutate(() => op('PATCH', `/api/events/${id}`, { offlineScan: allowed, offlineGates: gates }), allowed ? 'Contrôle hors ligne autorisé : chaque lot de billets est rattaché à un portique.' : 'Contrôle hors ligne retiré : scan uniquement en ligne.').catch(() => {}); }}
            onSetEventStatus={(id, status) => { mutate(() => op('PATCH', `/api/events/${id}`, { status }), status === 'completed' ? 'Événement clôturé.' : 'Événement rouvert.').catch(() => {}); }}
            onRequestOrganizerPayout={payload => { mutate(() => op('POST', '/api/payouts', payload), 'Demande de reversement envoyée (Chef d\'entreprise, Responsable commercial, administrateur, puis transfert). Elle n\'est plus modifiable : écrivez au service financier pour toute correction.').catch(() => {}); }}
            onBlacklistPass={(id, reason) => { mutate(() => op('POST', `/api/passes/${id}/blacklist`, { reason }), 'Billet bloqué.').catch(() => {}); }}
            onReactivatePass={id => { mutate(() => op('POST', `/api/passes/${id}/reactivate`, {}), 'Billet réactivé.').catch(() => {}); }}
            onSyncOfflineScans={async (scans: OfflineScanItem[]) => {
              const r = await mutate(() => op<{ results: Array<{ code: string; outcome: string }> }>('POST', '/api/scan/sync', { scans }));
              const dup = r.results.filter(x => x.outcome !== 'valid_entry' && x.outcome !== 'already_synced').length;
              notify(dup ? 'error' : 'success', `${r.results.length} scan(s) synchronisé(s)${dup ? ` — ${dup} refusé(s) par le serveur (doublon, bloqué ou inconnu) : voir le journal` : ''}.`);
            }}
          />
        )}
      </main>

      <BackToTop />
      <div aria-live="polite" className="fixed bottom-4 left-4 right-4 z-50 space-y-2 sm:left-auto sm:max-w-sm">
        {toasts.map(t => (
          <div key={t.id} className={`rounded-xl border-2 px-4 py-2.5 text-sm font-semibold shadow-lg ${t.type === 'success' ? 'border-emerald-400 bg-emerald-50 text-emerald-900' : 'border-rose-400 bg-rose-50 text-rose-900'}`}>
            {t.message}
          </div>
        ))}
      </div>
    </div>
  );
};

/** Menu du compte : changement de mot de passe, déconnexion. */
const AccountMenu: React.FC<{ user: ServerUser; onUserChange: (u: ServerUser) => void; onLogout: () => void; onClose: () => void; notify: (t: 'success' | 'error', m: string) => void }> = ({ user, onUserChange, onLogout, onClose, notify }) => {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <div className="absolute right-0 mt-2 w-72 max-h-[80vh] overflow-y-auto rounded-xl border-2 border-slate-300 bg-white p-4 shadow-xl z-40 space-y-3 text-xs">
      <form className="space-y-2" onSubmit={async e => {
        e.preventDefault();
        setBusy(true);
        try {
          await api('POST', '/api/auth/password', { currentPassword: current, newPassword: next });
          notify('success', 'Mot de passe changé. Les autres postes connectés avec ce compte ont été déconnectés.');
          setCurrent(''); setNext(''); onClose();
        } catch (err) { notify('error', err instanceof ApiError ? err.message : 'Erreur.'); } finally { setBusy(false); }
      }}>
        <p className="font-bold text-slate-800">Changer mon mot de passe</p>
        <input type="password" aria-label="Mot de passe actuel" placeholder="Mot de passe actuel" required value={current} onChange={e => setCurrent(e.target.value)} className="w-full rounded-lg border-2 border-slate-300 px-2 py-1.5" />
        <input type="password" aria-label="Nouveau mot de passe" placeholder="Nouveau (10 caractères min.)" required value={next} onChange={e => setNext(e.target.value)} className="w-full rounded-lg border-2 border-slate-300 px-2 py-1.5" />
        <button disabled={busy} className="w-full rounded-lg border-2 border-slate-800 bg-slate-800 py-1.5 font-bold text-white disabled:opacity-50">Enregistrer</button>
      </form>
      <DisplayBox className="border-t border-slate-200 pt-3" />
      {['admin', 'organizer', 'ceo', 'commercial', 'finance', 'support'].includes(user.role) && <TwoFactorBox user={user} onUserChange={onUserChange} notify={notify} />}
      <a href="/api/me/donnees" download className="block w-full rounded-lg border-2 border-slate-300 py-1.5 text-center font-bold text-slate-700 hover:border-slate-800">Télécharger mes données</a>
      <button type="button" onClick={onLogout} className="w-full rounded-lg border-2 border-rose-400 py-1.5 font-bold text-rose-800 hover:bg-rose-50">Se déconnecter</button>
    </div>
  );
};

/** Double authentification : activation (QR à scanner) ou désactivation (mot de passe + code). */
const TwoFactorBox: React.FC<{ user: ServerUser; onUserChange: (u: ServerUser) => void; notify: (t: 'success' | 'error', m: string) => void }> = ({ user, onUserChange, notify }) => {
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [code, setCode] = useState('');
  const [pwd, setPwd] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e) { notify('error', e instanceof ApiError ? e.message : 'Erreur.'); } finally { setBusy(false); }
  };
  const box = 'space-y-2 border-t border-slate-200 pt-3';
  if (user.totpEnabled) {
    return (
      <form className={box} onSubmit={e => { e.preventDefault(); run(async () => {
        const r = await api<{ user: ServerUser }>('POST', '/api/auth/2fa/disable', { password: pwd, code });
        onUserChange(r.user); setPwd(''); setCode(''); notify('success', 'Double authentification désactivée.');
      }); }}>
        <p className="font-bold text-emerald-800">Double authentification : activée ✓</p>
        <input type="password" aria-label="Mot de passe" placeholder="Mot de passe" required value={pwd} onChange={e => setPwd(e.target.value)} className="w-full rounded-lg border-2 border-slate-300 px-2 py-1.5" />
        <input inputMode="numeric" aria-label="Code à 6 chiffres" placeholder="Code à 6 chiffres" required maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} className="w-full rounded-lg border-2 border-slate-300 px-2 py-1.5 font-mono" />
        <button disabled={busy} className="w-full rounded-lg border-2 border-slate-300 py-1.5 font-bold text-slate-700 disabled:opacity-50">Désactiver</button>
      </form>
    );
  }
  if (!setup) {
    return (
      <div className={box}>
        <p className="font-bold text-slate-800">Double authentification</p>
        <p className="text-slate-500">Recommandé : en plus du mot de passe, un code à 6 chiffres de votre téléphone (Google Authenticator, Microsoft Authenticator…).</p>
        <button type="button" disabled={busy} onClick={() => run(async () => setSetup(await api('POST', '/api/auth/2fa/setup')))} className="w-full rounded-lg border-2 border-emerald-700 bg-emerald-700 py-1.5 font-bold text-white disabled:opacity-50">Activer</button>
      </div>
    );
  }
  return (
    <form className={box} onSubmit={e => { e.preventDefault(); run(async () => {
      const r = await api<{ user: ServerUser }>('POST', '/api/auth/2fa/enable', { code });
      onUserChange(r.user); setSetup(null); setCode(''); notify('success', 'Double authentification activée : le code sera demandé à chaque connexion.');
    }); }}>
      <p className="font-bold text-slate-800">1. Scannez ce QR avec l'application</p>
      <div className="flex justify-center"><SvgQrCode value={setup.uri} size={180} /></div>
      <p className="break-all text-center font-mono text-[10px] text-slate-500">{setup.secret}</p>
      <p className="font-bold text-slate-800">2. Saisissez le code affiché</p>
      <input inputMode="numeric" aria-label="Code à 6 chiffres" placeholder="000000" required maxLength={6} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} className="w-full rounded-lg border-2 border-slate-300 px-2 py-1.5 font-mono tracking-[0.3em]" />
      <button disabled={busy} className="w-full rounded-lg border-2 border-emerald-700 bg-emerald-700 py-1.5 font-bold text-white disabled:opacity-50">Confirmer l'activation</button>
    </form>
  );
};
