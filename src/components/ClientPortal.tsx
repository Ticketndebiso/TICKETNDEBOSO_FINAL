// Billetterie en ligne : vitrine publique (visiteurs) et espace du client connecté.
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Calendar, KeyRound, Loader2, Lock, MapPin, Search, Share2, Ticket, User, UserPlus } from 'lucide-react';
import { api, ApiError, DEFAULT_BRAND, withQrPayload, type OnlineOrder, type PublicCatalog, type PublicEvent, type PublicTier, type ServerUser } from '../lib/api';
import type { EventTicketPass } from '../types';
import { SvgQrCode } from './SvgQrCode';
import { formatDateTime } from '../utils/format';
import { CheckoutModal, Modal, cdf, localPhone, ticketLink, usd } from './CheckoutModal';
import { ORDER_STATUS, formatAmount } from './OnlineOrdersView';

type View = 'events' | 'tickets' | 'orders';

interface Props {
  /** Client connecté, ou null pour un visiteur. */
  user: ServerUser | null;
  notice?: string | null;
  onAuthenticated: (user: ServerUser) => void;
  onLogout: () => void;
}

const input = 'w-full rounded-xl border-2 border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-slate-800 focus:outline-none';

const dayOf = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit' });
const monthOf = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '');
const timeOf = (iso: string) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
const longDate = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

export const ClientPortal: React.FC<Props> = ({ user, notice, onAuthenticated, onLogout }) => {
  const [catalog, setCatalog] = useState<PublicCatalog | null>(null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [view, setView] = useState<View>('events');
  const [mine, setMine] = useState<{ passes: EventTicketPass[]; orders: OnlineOrder[] }>({ passes: [], orders: [] });
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [detail, setDetail] = useState<PublicEvent | null>(null);
  const [auth, setAuth] = useState<null | { mode: 'login' | 'register'; reason?: string }>(null);
  const [wanted, setWanted] = useState<{ event: PublicEvent; tier: PublicTier } | null>(null);
  const [checkout, setCheckout] = useState<null | { event?: PublicEvent; tier?: PublicTier; resumeOrderId?: string }>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bigQr, setBigQr] = useState<EventTicketPass | null>(null);

  const loadCatalog = useCallback(async () => {
    try { setCatalog(await api<PublicCatalog>('GET', '/api/public/events')); setCatalogError(null); }
    catch (e) { setCatalogError(e instanceof ApiError ? e.message : 'Serveur injoignable.'); }
  }, []);
  const loadMine = useCallback(async () => {
    if (!user) return;
    try {
      const r = await api<{ passes: EventTicketPass[]; orders?: OnlineOrder[] }>('GET', '/api/state');
      setMine({ passes: (r.passes || []).map(withQrPayload), orders: r.orders || [] });
    } catch { /* hors ligne : on garde l'affichage */ }
  }, [user]);
  const refreshAll = useCallback(() => { loadCatalog(); loadMine(); }, [loadCatalog, loadMine]);

  useEffect(() => {
    loadCatalog();
    const t = setInterval(loadCatalog, 30000);
    return () => clearInterval(t);
  }, [loadCatalog]);
  useEffect(() => {
    if (!user) { setMine({ passes: [], orders: [] }); return; }
    loadMine();
    const t = setInterval(loadMine, 15000);
    return () => clearInterval(t);
  }, [user, loadMine]);

  // Retour de la page de paiement par carte : /?commande=ID
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('commande');
    if (!id || !user) return;
    window.history.replaceState(null, '', window.location.pathname);
    setCheckout({ resumeOrderId: id });
  }, [user]);

  // Après connexion : reprendre l'achat demandé.
  useEffect(() => {
    if (user && wanted) { setCheckout({ event: wanted.event, tier: wanted.tier }); setWanted(null); }
  }, [user, wanted]);

  const buy = (event: PublicEvent, tier: PublicTier) => {
    setDetail(null);
    if (!user) { setWanted({ event, tier }); setAuth({ mode: 'register', reason: 'Créez votre compte (ou connectez-vous) pour acheter vos billets. Vous les retrouverez dans « Mes billets ».' }); return; }
    setCheckout({ event, tier });
  };

  const categories = useMemo(() => Array.from(new Set((catalog?.events || []).map(e => e.category))), [catalog]);
  const q = query.trim().toLowerCase();
  const events = (catalog?.events || [])
    .filter(e => category === 'all' || e.category === category)
    .filter(e => !q || `${e.title} ${e.venue} ${e.city} ${e.organizerName} ${e.category}`.toLowerCase().includes(q));
  const rate = catalog?.rates.CDF || 0;
  const pendingOrders = mine.orders.filter(o => o.status === 'pending');
  const brand = { ...DEFAULT_BRAND, ...(catalog?.brand || {}) };
  const orgName = brand.brandName;
  useEffect(() => { document.title = `${brand.brandName} — Billetterie en ligne`; }, [brand.brandName]);

  return (
    <div className="min-h-screen flex flex-col bg-linear-to-b from-sky-50 via-white to-blue-50/60 text-slate-900">
      <header className="sticky top-0 z-30 border-b-2 border-sky-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3">
          <button type="button" onClick={() => setView('events')} className="flex items-center gap-2.5 text-left">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-600 bg-rose-700 font-mono text-xs font-bold text-white">{brand.logoText}</span>
            <span>
              <span className="block text-base font-black leading-tight text-slate-950">{orgName}</span>
              <span className="block text-[11px] font-semibold text-slate-500">Billetterie en ligne</span>
            </span>
          </button>
          {user ? (
            <div className="relative">
              <button type="button" onClick={() => setMenuOpen(o => !o)} className="flex items-center gap-1.5 rounded-xl border-2 border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:border-slate-800">
                <User className="h-3.5 w-3.5" /> {user.name.split(' ')[0]}
              </button>
              {menuOpen && <AccountMenu user={user} onClose={() => setMenuOpen(false)} onLogout={() => { setMenuOpen(false); onLogout(); }} />}
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setAuth({ mode: 'login' })} className="rounded-xl border-2 border-slate-300 bg-white px-3 py-1.5 text-xs font-bold text-slate-800 hover:border-slate-800">Se connecter</button>
              <button type="button" onClick={() => setAuth({ mode: 'register' })} className="rounded-xl border-2 border-rose-700 bg-rose-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-800">Créer un compte</button>
            </div>
          )}
        </div>
        {user && (
          <nav aria-label="Mon espace" className="mx-auto flex max-w-6xl gap-1.5 overflow-x-auto px-4 pb-2">
            {([['events', 'Événements'], ['tickets', `Mes billets (${mine.passes.length})`], ['orders', `Mes commandes${pendingOrders.length ? ` · ${pendingOrders.length} en attente` : ''}`]] as Array<[View, string]>).map(([id, label]) => (
              <button key={id} type="button" onClick={() => setView(id)} className={`whitespace-nowrap rounded-xl border px-3 py-1.5 text-xs font-bold ${view === id ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'}`}>{label}</button>
            ))}
          </nav>
        )}
        {catalog?.payment.testMode && (
          <p className="border-t border-amber-300 bg-amber-100 px-4 py-1 text-center text-[11px] font-bold text-amber-950">
            MODE TEST — {catalog.payment.provider === 'simulation' ? 'paiements simulés' : 'paiements FlexPay de test (sandbox)'} : aucun argent réel n'est débité.
          </p>
        )}
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6">
        {notice && <p className="mb-4 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">{notice}</p>}

        {view === 'events' && (
          <section aria-label="Événements à venir" className="space-y-5">
            <div className="rounded-3xl border-2 border-sky-200 bg-white p-5 shadow-sm">
              <h1 className="text-2xl font-black text-slate-950">{brand.homeTitle}</h1>
              {brand.homeSubtitle && <p className="mt-1 text-sm text-slate-600">{brand.homeSubtitle}</p>}
              <div className="mt-4 flex flex-wrap gap-2">
                <label className="relative min-w-56 flex-1">
                  <span className="sr-only">Rechercher un événement</span>
                  <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                  <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Rechercher un artiste, un lieu, une ville…" className={`${input} pl-9`} />
                </label>
                {categories.length > 1 && (
                  <select aria-label="Catégorie" value={category} onChange={e => setCategory(e.target.value)} className="rounded-xl border-2 border-slate-300 bg-white px-3 py-2 text-sm font-semibold">
                    <option value="all">Toutes les catégories</option>
                    {categories.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                )}
              </div>
            </div>

            {catalogError && <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-sm font-semibold text-rose-800">{catalogError}</p>}
            {!catalog && !catalogError && <p className="flex items-center gap-2 text-sm text-slate-500"><Loader2 className="h-4 w-4 animate-spin" /> Chargement des événements…</p>}
            {catalog && !catalog.payment.available && <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900">La vente en ligne est momentanément fermée. Les billets restent disponibles aux guichets.</p>}
            {catalog && events.length === 0 && (
              <p className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                {catalog.events.length ? 'Aucun événement ne correspond à votre recherche.' : 'Aucun événement en vente en ligne pour le moment. Revenez bientôt !'}
              </p>
            )}

            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {events.map(ev => {
                const minPrice = Math.min(...ev.tiers.map(t => t.priceUSD));
                const left = ev.tiers.reduce((n, t) => n + t.available, 0);
                return (
                  <article key={ev.id} className="flex flex-col overflow-hidden rounded-3xl border-2 border-sky-200 bg-white shadow-sm transition hover:border-slate-800">
                    <button type="button" onClick={() => setDetail(ev)} className="flex flex-1 gap-3 p-4 text-left" aria-label={`Voir ${ev.title}`}>
                      <div className="flex h-16 w-14 shrink-0 flex-col items-center justify-center rounded-2xl border-2 border-rose-200 bg-rose-50 text-rose-800">
                        <span className="text-xl font-black leading-none">{dayOf(ev.eventDate)}</span>
                        <span className="text-[11px] font-bold uppercase">{monthOf(ev.eventDate)}</span>
                      </div>
                      <div className="min-w-0 space-y-1">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-sky-700">{ev.category}</p>
                        <h2 className="text-base font-black leading-snug text-slate-950">{ev.title}</h2>
                        <p className="flex items-center gap-1 text-xs text-slate-600"><MapPin className="h-3.5 w-3.5 shrink-0" /> {ev.venue}{ev.city ? `, ${ev.city}` : ''}</p>
                        <p className="flex items-center gap-1 text-xs text-slate-600"><Calendar className="h-3.5 w-3.5 shrink-0" /> {timeOf(ev.eventDate)} · {ev.organizerName}</p>
                      </div>
                    </button>
                    <div className="flex items-center justify-between border-t-2 border-sky-100 bg-slate-50/70 px-4 py-3">
                      <div>
                        <p className="text-[11px] text-slate-500">{minPrice === 0 ? 'Entrée' : 'À partir de'}</p>
                        <p className="font-mono text-base font-black text-rose-800">{minPrice === 0 ? 'Gratuit' : usd(minPrice)}</p>
                      </div>
                      {left === 0
                        ? <span className="rounded-lg border-2 border-slate-300 px-3 py-1.5 text-xs font-black text-slate-500">COMPLET</span>
                        : <button type="button" onClick={() => setDetail(ev)} className="rounded-xl border-2 border-rose-700 bg-rose-700 px-4 py-2 text-xs font-bold text-white hover:bg-rose-800">Acheter</button>}
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        )}

        {view === 'tickets' && user && (
          <section aria-label="Mes billets" className="space-y-4">
            <h1 className="text-xl font-black text-slate-950">Mes billets</h1>
            {mine.passes.length === 0 ? (
              <p className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
                Vous n'avez pas encore de billet. <button type="button" className="font-bold text-rose-800 underline" onClick={() => setView('events')}>Voir les événements</button>
              </p>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {mine.passes.map(p => {
                  const st = p.status === 'valid' ? ['Valide', 'border-emerald-300 bg-emerald-50 text-emerald-900']
                    : p.status === 'used' ? [`Utilisé${p.checkedInAt ? ` le ${formatDateTime(p.checkedInAt)}` : ''}`, 'border-slate-300 bg-slate-100 text-slate-700']
                    : ['Bloqué / annulé', 'border-rose-300 bg-rose-50 text-rose-900'];
                  const link = ticketLink(p.passCode, p.qrSignature);
                  return (
                    <article key={p.id} className="rounded-3xl border-2 border-sky-200 bg-white p-4 shadow-sm">
                      <p className="text-[11px] font-bold uppercase tracking-wide text-sky-700">{formatDateTime(p.eventDate)}</p>
                      <h2 className="text-base font-black text-slate-950">{p.eventTitle}</h2>
                      <p className="text-xs text-slate-600">{p.venue}</p>
                      <button type="button" onClick={() => setBigQr(p)} className="mx-auto my-3 block" aria-label={`Agrandir le QR code du billet ${p.passCode}`}>
                        <SvgQrCode value={p.qrPayload || p.passCode} size={160} />
                      </button>
                      <p className="text-center text-sm"><strong>{p.holderName}</strong> · {p.tierName}</p>
                      <p className="text-center font-mono text-xs font-bold tracking-wider">{p.passCode}</p>
                      <p className={`mt-2 rounded-xl border-2 px-2 py-1 text-center text-xs font-bold ${st[1]}`}>{st[0]}{p.testPayment ? ' · TEST' : ''}</p>
                      <div className="mt-3 grid grid-cols-2 gap-2">
                        <a href={link} target="_blank" rel="noreferrer" className="rounded-xl border-2 border-slate-300 py-2 text-center text-xs font-bold text-slate-800 hover:border-slate-800">Ouvrir</a>
                        <a href={`https://wa.me/?text=${encodeURIComponent(`Billet ${p.eventTitle} — ${p.holderName} (${p.tierName}) : ${link}`)}`} target="_blank" rel="noreferrer" className="flex items-center justify-center gap-1 rounded-xl border-2 border-emerald-600 py-2 text-xs font-bold text-emerald-800 hover:bg-emerald-50"><Share2 className="h-3.5 w-3.5" /> WhatsApp</a>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
            <p className="text-xs text-slate-500">Chaque QR code n'est valable que pour une seule entrée : ne le publiez pas. Envoyez à chaque invité son propre billet (bouton WhatsApp).</p>
          </section>
        )}

        {view === 'orders' && user && (
          <section aria-label="Mes commandes" className="space-y-4">
            <h1 className="text-xl font-black text-slate-950">Mes commandes</h1>
            {mine.orders.length === 0 ? <p className="rounded-2xl border-2 border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">Aucune commande pour le moment.</p> : (
              <ul className="space-y-3">
                {mine.orders.map(o => (
                  <li key={o.id} className="rounded-2xl border-2 border-sky-200 bg-white p-4 text-sm shadow-sm">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="font-black text-slate-950">{o.eventTitle}</p>
                        <p className="text-xs text-slate-600">{o.quantity} × {o.tierName} · {formatDateTime(o.createdAt)} · <span className="font-mono">{o.reference}</span></p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono font-black text-rose-800">{o.totalUSD === 0 ? 'Gratuit' : formatAmount(o.amount, o.currency)}</p>
                        <span className={`inline-block rounded-md border px-1.5 py-0.5 text-[11px] font-bold ${ORDER_STATUS[o.status][1]}`}>{o.status === 'paid' && o.totalUSD === 0 ? 'Confirmée' : ORDER_STATUS[o.status][0]}</span>
                      </div>
                    </div>
                    {o.status === 'pending' && (
                      <button type="button" onClick={() => setCheckout({ resumeOrderId: o.id })} className="mt-2 rounded-xl border-2 border-rose-700 px-3 py-1.5 text-xs font-bold text-rose-800">Suivre / terminer le paiement</button>
                    )}
                    {o.status === 'paid' && <button type="button" onClick={() => setView('tickets')} className="mt-2 rounded-xl border-2 border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700">Voir les billets</button>}
                    {(o.status === 'failed' || o.status === 'refund_required') && o.failureReason && <p className="mt-1 text-xs text-slate-500">{o.failureReason}</p>}
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </main>

      <footer className="border-t-2 border-sky-100 bg-white px-4 py-4 text-center text-[11px] text-slate-500">
        {brand.footerText && <span className="block pb-1 font-semibold text-slate-600">{brand.footerText}</span>}
        {orgName}{brand.organizationName ? ` · ${brand.organizationName}` : ''}{catalog?.phone ? ` · Assistance : ${catalog.phone}` : ''} · Paiement sécurisé{catalog?.payment.provider === 'flexpay' ? ' par FlexPay' : ''} · Billets à QR code signé
         · <a className="font-bold underline" href="/confidentialite">Confidentialité</a>
        {!user && <> · <a className="font-bold underline" href="/pro">Espace professionnel</a></>}
      </footer>

      {detail && (
        <Modal title={detail.title} onClose={() => setDetail(null)} wide>
          <div className="space-y-4">
            <div className="space-y-1 text-sm text-slate-700">
              <p className="flex items-center gap-2"><Calendar className="h-4 w-4 text-rose-700" /> <span className="capitalize">{longDate(detail.eventDate)}</span> à {timeOf(detail.eventDate)}</p>
              <p className="flex items-center gap-2"><MapPin className="h-4 w-4 text-rose-700" /> {detail.venue}{detail.city ? `, ${detail.city}` : ''}</p>
              <p className="flex items-center gap-2"><User className="h-4 w-4 text-rose-700" /> Organisé par {detail.organizerName}</p>
            </div>
            {detail.description && <p className="whitespace-pre-line rounded-2xl bg-slate-50 p-3 text-sm text-slate-700">{detail.description}</p>}
            <div className="space-y-2">
              <p className="text-sm font-bold text-slate-900">Choisissez votre catégorie</p>
              {detail.tiers.map(t => (
                <div key={t.name} className="flex items-center justify-between gap-3 rounded-2xl border-2 border-slate-200 p-3">
                  <div>
                    <p className="font-black text-slate-950">{t.name}</p>
                    <p className="font-mono text-sm font-bold text-rose-800">{t.priceUSD === 0 ? 'Gratuit' : usd(t.priceUSD)}{t.priceUSD > 0 && rate > 0 && <span className="ml-1 font-sans text-xs font-normal text-slate-500">≈ {cdf(t.priceUSD, rate)}</span>}</p>
                    <p className={`text-[11px] font-semibold ${t.available === 0 ? 'text-slate-500' : t.available <= 20 ? 'text-amber-700' : 'text-emerald-700'}`}>
                      {t.available === 0 ? 'Complet' : t.available <= 20 ? `Plus que ${t.available} place(s)` : 'Places disponibles'}
                    </p>
                  </div>
                  <button type="button" disabled={t.available === 0 || !catalog?.payment.available} onClick={() => buy(detail, t)} className="rounded-xl border-2 border-rose-700 bg-rose-700 px-4 py-2 text-sm font-bold text-white hover:bg-rose-800 disabled:border-slate-300 disabled:bg-slate-200 disabled:text-slate-500">
                    {t.available === 0 ? 'Complet' : 'Choisir'}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </Modal>
      )}

      {auth && (
        <AuthModal
          mode={auth.mode}
          reason={auth.reason}
          onClose={() => { setAuth(null); setWanted(null); }}
          onAuthenticated={u => { setAuth(null); onAuthenticated(u); }}
        />
      )}

      {checkout && catalog && user && (
        <CheckoutModal
          catalog={catalog}
          user={user}
          event={checkout.event}
          tier={checkout.tier}
          resumeOrderId={checkout.resumeOrderId}
          onClose={() => { setCheckout(null); refreshAll(); }}
          onChanged={refreshAll}
          onShowTickets={() => { setCheckout(null); setView('tickets'); refreshAll(); }}
        />
      )}

      {bigQr && (
        <Modal title={bigQr.eventTitle} onClose={() => setBigQr(null)}>
          <div className="space-y-2 text-center">
            <div className="flex justify-center"><SvgQrCode value={bigQr.qrPayload || bigQr.passCode} size={280} /></div>
            <p className="font-mono text-sm font-bold tracking-wider">{bigQr.passCode}</p>
            <p className="text-sm"><strong>{bigQr.holderName}</strong> · {bigQr.tierName}</p>
            <p className="text-[11px] text-slate-500">Augmentez la luminosité de l'écran pour faciliter le scan.</p>
          </div>
        </Modal>
      )}
    </div>
  );
};

/** Connexion / inscription. */
const AuthModal: React.FC<{ mode: 'login' | 'register'; reason?: string; onClose: () => void; onAuthenticated: (u: ServerUser) => void }> = ({ mode: initial, reason, onClose, onAuthenticated }) => {
  const [mode, setMode] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [confirm, setConfirm] = useState('');
  const [acceptPrivacy, setAcceptPrivacy] = useState(false);
  const [otp, setOtp] = useState('');
  const [needOtp, setNeedOtp] = useState(false);

  const run = async (fn: () => Promise<ServerUser>) => {
    setBusy(true); setError(null);
    try { onAuthenticated(await fn()); } catch (e) {
      if (e instanceof ApiError && e.needOtp) setNeedOtp(true);
      setError(e instanceof ApiError ? e.message : 'Erreur inattendue.');
    } finally { setBusy(false); }
  };

  return (
    <Modal title={mode === 'login' ? 'Connexion' : 'Créer mon compte'} onClose={onClose}>
      <div className="mb-4 grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 text-sm font-bold" role="tablist">
        <button type="button" role="tab" aria-selected={mode === 'login'} onClick={() => { setMode('login'); setError(null); }} className={`rounded-lg py-1.5 ${mode === 'login' ? 'bg-white shadow-sm text-slate-950' : 'text-slate-500'}`}>Se connecter</button>
        <button type="button" role="tab" aria-selected={mode === 'register'} onClick={() => { setMode('register'); setError(null); }} className={`rounded-lg py-1.5 ${mode === 'register' ? 'bg-white shadow-sm text-slate-950' : 'text-slate-500'}`}>Créer un compte</button>
      </div>
      {reason && <p className="mb-3 rounded-xl border border-sky-300 bg-sky-50 px-3 py-2 text-xs font-semibold text-sky-900">{reason}</p>}
      {error && <p role="alert" className="mb-3 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">{error}</p>}

      {mode === 'login' ? (
        <form className="space-y-3" onSubmit={e => { e.preventDefault(); run(async () => (await api<{ user: ServerUser }>('POST', '/api/auth/login', { login, password, otp: needOtp ? otp : undefined })).user); }}>
          <label className="block text-xs font-bold text-slate-700"><span className="flex items-center gap-1.5"><User className="h-3.5 w-3.5" /> Téléphone ou identifiant</span>
            <input id="auth-login" required autoComplete="username" value={login} onChange={e => setLogin(e.target.value)} className={input} placeholder="0812345678" />
          </label>
          <label className="block text-xs font-bold text-slate-700"><span className="flex items-center gap-1.5"><Lock className="h-3.5 w-3.5" /> Mot de passe</span>
            <input id="auth-password" type="password" required autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} className={input} />
          </label>
          {needOtp && (
            <label className="block text-xs font-bold text-slate-700">Code de double authentification (6 chiffres)
              <input id="auth-otp" inputMode="numeric" autoComplete="one-time-code" autoFocus required maxLength={6} value={otp} onChange={e => setOtp(e.target.value.replace(/\D/g, ''))} className={`${input} font-mono tracking-[0.4em]`} placeholder="000000" />
            </label>
          )}
          <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-slate-800 bg-slate-800 py-3 text-sm font-bold text-white disabled:opacity-60"><KeyRound className="h-4 w-4" /> {busy ? 'Connexion…' : 'Se connecter'}</button>
          <p className="text-[11px] text-slate-500">Mot de passe oublié : contactez l'assistance de la billetterie, qui vous donnera un mot de passe provisoire.</p>
        </form>
      ) : (
        <form className="space-y-3" onSubmit={e => {
          e.preventDefault();
          if (password !== confirm) { setError('Les deux mots de passe ne correspondent pas.'); return; }
          if (!acceptPrivacy) { setError('Lisez et acceptez la politique de confidentialité pour créer votre compte.'); return; }
          run(async () => (await api<{ user: ServerUser }>('POST', '/api/public/register', { name, phone, email, password, acceptPrivacy })).user);
        }}>
          <label className="block text-xs font-bold text-slate-700">Nom complet
            <input id="reg-name" required autoComplete="name" value={name} onChange={e => setName(e.target.value)} className={input} placeholder="Prénom et nom" />
          </label>
          <label className="block text-xs font-bold text-slate-700">Téléphone (sert d'identifiant)
            <input id="reg-phone" required inputMode="tel" autoComplete="tel" value={phone} onChange={e => setPhone(e.target.value)} className={`${input} font-mono`} placeholder="0812345678" />
          </label>
          <label className="block text-xs font-bold text-slate-700">E-mail (facultatif)
            <input id="reg-email" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} className={input} />
          </label>
          <label className="block text-xs font-bold text-slate-700">Mot de passe
            <input id="reg-password" type="password" required autoComplete="new-password" value={password} onChange={e => setPassword(e.target.value)} className={input} />
          </label>
          <label className="block text-xs font-bold text-slate-700">Confirmer le mot de passe
            <input id="reg-confirm" type="password" required autoComplete="new-password" value={confirm} onChange={e => setConfirm(e.target.value)} className={input} />
          </label>
          <p className="text-[11px] text-slate-500">Au moins 10 caractères, avec des lettres et des chiffres.</p>
          <label className="flex items-start gap-2 text-xs text-slate-700">
            <input id="reg-privacy" type="checkbox" required className="mt-0.5" checked={acceptPrivacy} onChange={e => setAcceptPrivacy(e.target.checked)} />
            <span>J'ai lu et j'accepte la <a href="/confidentialite" target="_blank" rel="noreferrer" className="font-bold text-rose-800 underline">politique de confidentialité</a> (mes données servent uniquement à mes billets ; aucune revente).</span>
          </label>
          <button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-rose-700 bg-rose-700 py-3 text-sm font-bold text-white disabled:opacity-60"><UserPlus className="h-4 w-4" /> {busy ? 'Création…' : 'Créer mon compte'}</button>
        </form>
      )}
    </Modal>
  );
};

/** Menu du client : informations, mot de passe, déconnexion. */
const AccountMenu: React.FC<{ user: ServerUser; onClose: () => void; onLogout: () => void }> = ({ user, onClose, onLogout }) => {
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [delPwd, setDelPwd] = useState('');
  return (
    <div className="absolute right-0 z-40 mt-2 w-72 max-h-[85vh] overflow-y-auto space-y-3 rounded-2xl border-2 border-slate-300 bg-white p-4 text-xs shadow-xl">
      <div>
        <p className="font-black text-slate-950">{user.name}</p>
        <p className="font-mono text-slate-500">{localPhone(user.phone)}{user.email ? ` · ${user.email}` : ''}</p>
      </div>
      <form className="space-y-2 border-t border-slate-100 pt-3" onSubmit={async e => {
        e.preventDefault(); setBusy(true); setMsg(null);
        try { await api('POST', '/api/auth/password', { currentPassword: current, newPassword: next }); setMsg({ ok: true, text: 'Mot de passe changé.' }); setCurrent(''); setNext(''); }
        catch (err) { setMsg({ ok: false, text: err instanceof ApiError ? err.message : 'Erreur.' }); } finally { setBusy(false); }
      }}>
        <p className="font-bold text-slate-800">Changer mon mot de passe</p>
        <input type="password" aria-label="Mot de passe actuel" placeholder="Mot de passe actuel" required value={current} onChange={e => setCurrent(e.target.value)} className="w-full rounded-lg border-2 border-slate-300 px-2 py-1.5" />
        <input type="password" aria-label="Nouveau mot de passe" placeholder="Nouveau (10 caractères min.)" required value={next} onChange={e => setNext(e.target.value)} className="w-full rounded-lg border-2 border-slate-300 px-2 py-1.5" />
        {msg && <p className={msg.ok ? 'font-bold text-emerald-700' : 'font-bold text-rose-700'}>{msg.text}</p>}
        <button disabled={busy} className="w-full rounded-lg border-2 border-slate-800 bg-slate-800 py-1.5 font-bold text-white disabled:opacity-50">Enregistrer</button>
      </form>
      <div className="space-y-2 border-t border-slate-100 pt-3">
        <p className="font-bold text-slate-800">Mes données personnelles</p>
        <a href="/api/me/donnees" download className="block w-full rounded-lg border-2 border-slate-300 py-1.5 text-center font-bold text-slate-700 hover:border-slate-800">Télécharger mes données</a>
        {!deleting ? (
          <button type="button" onClick={() => { setDeleting(true); setMsg(null); }} className="w-full rounded-lg border-2 border-rose-300 py-1.5 font-bold text-rose-800 hover:bg-rose-50">Supprimer mon compte…</button>
        ) : (
          <form className="space-y-2 rounded-lg border-2 border-rose-300 bg-rose-50 p-2" onSubmit={async e => {
            e.preventDefault(); setBusy(true); setMsg(null);
            try { await api('POST', '/api/me/supprimer', { password: delPwd }); window.location.assign('/'); }
            catch (err) { setMsg({ ok: false, text: err instanceof ApiError ? err.message : 'Erreur.' }); } finally { setBusy(false); }
          }}>
            <p className="text-rose-900">Votre nom, téléphone et e-mail seront effacés définitivement et vous ne pourrez plus vous connecter. Vos billets déjà achetés restent valables (sans votre nom) : enregistrez-les avant.</p>
            <input type="password" aria-label="Mot de passe pour confirmer" placeholder="Mot de passe pour confirmer" required value={delPwd} onChange={e => setDelPwd(e.target.value)} className="w-full rounded-lg border-2 border-slate-300 px-2 py-1.5" />
            <div className="flex gap-2">
              <button type="button" onClick={() => { setDeleting(false); setDelPwd(''); }} className="flex-1 rounded-lg border-2 border-slate-300 bg-white py-1.5 font-bold text-slate-700">Annuler</button>
              <button disabled={busy} className="flex-1 rounded-lg border-2 border-rose-700 bg-rose-700 py-1.5 font-bold text-white disabled:opacity-50">Supprimer</button>
            </div>
          </form>
        )}
        <a href="/confidentialite" target="_blank" rel="noreferrer" className="block text-center text-slate-500 underline">Politique de confidentialité</a>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={onClose} className="flex-1 rounded-lg border-2 border-slate-300 py-1.5 font-bold text-slate-700">Fermer</button>
        <button type="button" onClick={onLogout} className="flex-1 rounded-lg border-2 border-rose-400 py-1.5 font-bold text-rose-800 hover:bg-rose-50">Déconnexion</button>
      </div>
    </div>
  );
};
