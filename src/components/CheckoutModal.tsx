// Tunnel d'achat en ligne du client : billets → paiement → confirmation (QR codes).
import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, CreditCard, Loader2, Minus, Plus, Smartphone, Ticket, X } from 'lucide-react';
import { api, ApiError, type OnlineOrder, type PublicCatalog, type PublicEvent, type PublicTier, type ServerUser } from '../lib/api';
import { SvgQrCode } from './SvgQrCode';
import { formatDateTime } from '../utils/format';
import { formatAmount } from './OnlineOrdersView';

export const usd = (n: number) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;
export const cdf = (n: number, rate: number) => (rate > 0 ? `${Math.ceil(n * rate).toLocaleString('fr-FR')} FC` : '');
/** +243812345678 → 0812345678 */
export const localPhone = (p?: string) => {
  const d = String(p || '').replace(/\D/g, '');
  return d.startsWith('243') && d.length === 12 ? `0${d.slice(3)}` : (p || '');
};
export const ticketLink = (passCode: string, qrSignature: string) =>
  `${window.location.origin}/billet?c=${encodeURIComponent(passCode)}&s=${encodeURIComponent(qrSignature.replace(/^HMAC-SHA256:/, ''))}`;

export const Modal: React.FC<{ title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }> = ({ title, onClose, children, wide }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`w-full ${wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'} max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl border-2 border-sky-300 bg-white shadow-2xl`}>
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 border-b-2 border-sky-100 bg-white px-5 py-3">
          <h2 className="text-base font-black text-slate-950">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Fermer" className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"><X className="h-5 w-5" /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
};

const input = 'w-full rounded-xl border-2 border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-slate-800 focus:outline-none';

interface Props {
  catalog: PublicCatalog;
  user: ServerUser;
  /** Nouvel achat… */
  event?: PublicEvent;
  tier?: PublicTier;
  /** …ou reprise d'une commande existante (retour de la page carte, « Reprendre le paiement »). */
  resumeOrderId?: string;
  onClose: () => void;
  onChanged: () => void;
  onShowTickets: () => void;
}

type Step = 'details' | 'payment' | 'processing' | 'result';

export const CheckoutModal: React.FC<Props> = ({ catalog, user, event, tier, resumeOrderId, onClose, onChanged, onShowTickets }) => {
  const rate = catalog.rates.CDF;
  const methods = catalog.payment.methods;
  const [step, setStep] = useState<Step>(resumeOrderId ? 'processing' : 'details');
  const [qty, setQty] = useState(1);
  const [names, setNames] = useState<string[]>([user.name]);
  const [promo, setPromo] = useState('');
  const [currency, setCurrency] = useState<'USD' | 'CDF'>('USD');
  const [method, setMethod] = useState<'mobile' | 'card'>(methods.includes('mobile') ? 'mobile' : 'card');
  const [payPhone, setPayPhone] = useState(localPhone(user.phone));
  const [order, setOrder] = useState<OnlineOrder | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [now, setNow] = useState(Date.now());
  const changedRef = useRef(onChanged);
  changedRef.current = onChanged;

  const maxQty = Math.max(1, Math.min(10, tier?.available ?? 1));
  const estimateUSD = (tier?.priceUSD || 0) * qty;

  useEffect(() => {
    setNames(n => Array.from({ length: qty }, (_, i) => n[i] ?? ''));
  }, [qty]);

  // Reprise d'une commande
  useEffect(() => {
    if (!resumeOrderId) return;
    api<{ order: OnlineOrder }>('GET', `/api/orders/${resumeOrderId}`)
      .then(r => { setOrder(r.order); setStep(r.order.status === 'pending' ? 'processing' : 'result'); })
      .catch(e => { setError(e instanceof ApiError ? e.message : 'Commande introuvable.'); setStep('result'); });
  }, [resumeOrderId]);

  // Suivi du paiement : interrogation du serveur toutes les 3 s tant que la commande est en attente.
  useEffect(() => {
    if (step !== 'processing' || !order || order.status !== 'pending') return;
    const tick = setInterval(() => setNow(Date.now()), 1000);
    const poll = setInterval(async () => {
      try {
        const r = await api<{ order: OnlineOrder }>('GET', `/api/orders/${order.id}`);
        // L'état vient du serveur (l'horloge du téléphone peut être fausse) ; on arrête d'attendre
        // 2 minutes après l'échéance.
        if (r.order.status !== 'pending' || Date.now() > Date.parse(r.order.expiresAt) + 120_000) {
          setOrder(r.order.status === 'pending' ? { ...r.order, status: 'expired' } : r.order);
          setStep('result');
          changedRef.current();
        }
      } catch { /* réseau : on réessaie */ }
    }, 3000);
    return () => { clearInterval(tick); clearInterval(poll); };
  }, [step, order]);

  const submit = async () => {
    if (!event || !tier) return;
    setBusy(true); setError(null);
    try {
      const r = await api<{ order: OnlineOrder }>('POST', '/api/orders', {
        eventId: event.id, tierName: tier.name, quantity: qty,
        holderNames: names.map((n, i) => n.trim() || (i === 0 ? user.name : '')),
        promoCode: promo.trim() || undefined, currency, method, payPhone: method === 'mobile' ? payPhone : undefined,
      });
      setOrder(r.order);
      changedRef.current();
      if (r.order.status !== 'pending') { setStep('result'); return; }
      if (r.order.paymentAction?.type === 'redirect' && r.order.paymentAction.url) {
        window.location.assign(r.order.paymentAction.url);
        return;
      }
      setStep('processing');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Erreur inattendue.');
    } finally { setBusy(false); }
  };

  const simulate = async (outcome: 'paid' | 'failed') => {
    if (!order) return;
    setBusy(true); setError(null);
    try {
      const r = await api<{ order: OnlineOrder }>('POST', `/api/orders/${order.id}/simulate`, { outcome });
      setOrder(r.order); setStep('result'); changedRef.current();
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Erreur.'); } finally { setBusy(false); }
  };

  const title = step === 'result' && order?.status === 'paid' ? 'Paiement confirmé' : (event?.title || order?.eventTitle || 'Achat de billets');

  const summary = (o: OnlineOrder) => (
    <div className="rounded-2xl border-2 border-sky-200 bg-sky-50/60 p-3 text-sm">
      <p className="font-bold text-slate-900">{o.eventTitle}</p>
      <p className="text-xs text-slate-600">{o.venue} — {formatDateTime(o.eventDate)}</p>
      <div className="mt-2 flex items-center justify-between">
        <span>{o.quantity} × {o.tierName}{o.discountLabel ? ` (${o.discountLabel})` : ''}</span>
        <span className="font-mono font-black text-rose-800">{formatAmount(o.amount, o.currency)}</span>
      </div>
      <p className="mt-1 font-mono text-[11px] text-slate-500">Commande {o.reference}</p>
    </div>
  );

  return (
    <Modal title={title} onClose={onClose}>
      {/* Étapes */}
      {(step === 'details' || step === 'payment') && (
        <ol className="mb-4 flex items-center gap-2 text-[11px] font-bold" aria-label="Étapes de l'achat">
          {[['details', '1. Billets'], ['payment', '2. Paiement'], ['processing', '3. Confirmation']].map(([id, label]) => (
            <li key={id} className={`flex-1 rounded-lg border px-2 py-1 text-center ${step === id ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-200 text-slate-500'}`}>{label}</li>
          ))}
        </ol>
      )}

      {error && <p role="alert" className="mb-3 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">{error}</p>}

      {step === 'details' && event && tier && (
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); setStep('payment'); }}>
          <div className="rounded-2xl border-2 border-sky-200 bg-sky-50/60 p-3 text-sm">
            <p className="font-bold text-slate-900">{tier.name}</p>
            <p className="text-xs text-slate-600">{event.venue}{event.city ? `, ${event.city}` : ''} — {formatDateTime(event.eventDate)}</p>
            <p className="mt-1 font-mono font-bold text-rose-800">{tier.priceUSD === 0 ? 'Gratuit' : `${usd(tier.priceUSD)} ${rate ? `· ≈ ${cdf(tier.priceUSD, rate)}` : ''}`} <span className="font-sans font-normal text-slate-500">par billet</span></p>
          </div>

          <div className="flex items-center justify-between">
            <span className="text-sm font-bold text-slate-800">Nombre de billets</span>
            <div className="flex items-center gap-2">
              <button type="button" aria-label="Un billet de moins" disabled={qty <= 1} onClick={() => setQty(q => q - 1)} className="rounded-lg border-2 border-slate-300 p-1.5 disabled:opacity-40"><Minus className="h-4 w-4" /></button>
              <span aria-live="polite" className="w-8 text-center text-lg font-black" data-testid="qty">{qty}</span>
              <button type="button" aria-label="Un billet de plus" disabled={qty >= maxQty} onClick={() => setQty(q => q + 1)} className="rounded-lg border-2 border-slate-300 p-1.5 disabled:opacity-40"><Plus className="h-4 w-4" /></button>
            </div>
          </div>
          {tier.available <= 10 && <p className="text-xs font-semibold text-amber-800">Plus que {tier.available} place(s) dans cette catégorie.</p>}

          <fieldset className="space-y-2">
            <legend className="text-sm font-bold text-slate-800">Nom sur chaque billet</legend>
            <p className="text-[11px] text-slate-500">Chaque billet porte un nom et un QR code unique, valable pour une seule entrée.</p>
            {names.map((n, i) => (
              <label key={i} className="block text-xs font-semibold text-slate-600">Billet {i + 1}
                <input className={input} value={n} required={i === 0} placeholder={i === 0 ? user.name : `Nom de l'invité ${i}`} onChange={e => setNames(arr => arr.map((x, j) => (j === i ? e.target.value : x)))} />
              </label>
            ))}
          </fieldset>

          <label className="block text-xs font-semibold text-slate-600">Code promotionnel (facultatif)
            <input className={`${input} uppercase`} value={promo} onChange={e => setPromo(e.target.value)} placeholder="Ex. FLEUVE10" />
          </label>

          <div className="flex items-center justify-between border-t-2 border-slate-100 pt-3">
            <div>
              <p className="text-xs text-slate-500">Total{promo.trim() ? ' avant réduction' : ''}</p>
              <p className="text-xl font-black text-slate-950">{estimateUSD === 0 ? 'Gratuit' : usd(estimateUSD)}</p>
              {estimateUSD > 0 && rate > 0 && <p className="text-xs text-slate-500">≈ {cdf(estimateUSD, rate)}</p>}
            </div>
            <button className="rounded-xl border-2 border-rose-700 bg-rose-700 px-5 py-3 text-sm font-bold text-white hover:bg-rose-800">Continuer</button>
          </div>
        </form>
      )}

      {step === 'payment' && event && tier && (
        <form className="space-y-4" onSubmit={e => { e.preventDefault(); submit(); }}>
          {estimateUSD > 0 ? (
            <>
              <fieldset>
                <legend className="mb-1.5 text-sm font-bold text-slate-800">Payer en</legend>
                <div className="grid grid-cols-2 gap-2">
                  {(['USD', 'CDF'] as const).filter(c => c === 'USD' || rate > 0).map(c => (
                    <label key={c} className={`cursor-pointer rounded-xl border-2 px-3 py-2 text-center text-sm font-bold ${currency === c ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 text-slate-700'}`}>
                      <input type="radio" name="currency" value={c} checked={currency === c} onChange={() => setCurrency(c)} className="sr-only" />
                      {c === 'USD' ? `Dollars — ${usd(estimateUSD)}` : `Francs — ${cdf(estimateUSD, rate)}`}
                    </label>
                  ))}
                </div>
              </fieldset>

              <fieldset>
                <legend className="mb-1.5 text-sm font-bold text-slate-800">Moyen de paiement</legend>
                <div className="grid gap-2">
                  {methods.includes('mobile') && (
                    <label className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3 ${method === 'mobile' ? 'border-slate-800 bg-slate-50' : 'border-slate-200'}`}>
                      <input type="radio" name="method" checked={method === 'mobile'} onChange={() => setMethod('mobile')} className="mt-1 accent-rose-700" />
                      <Smartphone className="mt-0.5 h-5 w-5 text-rose-700" />
                      <span className="text-sm"><strong>Mobile Money</strong><br /><span className="text-xs text-slate-500">M-Pesa, Orange Money, Airtel Money</span></span>
                    </label>
                  )}
                  {methods.includes('card') && (
                    <label className={`flex cursor-pointer items-start gap-3 rounded-xl border-2 p-3 ${method === 'card' ? 'border-slate-800 bg-slate-50' : 'border-slate-200'}`}>
                      <input type="radio" name="method" checked={method === 'card'} onChange={() => setMethod('card')} className="mt-1 accent-rose-700" />
                      <CreditCard className="mt-0.5 h-5 w-5 text-rose-700" />
                      <span className="text-sm"><strong>Carte bancaire</strong><br /><span className="text-xs text-slate-500">Visa, Mastercard — page de paiement sécurisée</span></span>
                    </label>
                  )}
                </div>
              </fieldset>

              {method === 'mobile' && (
                <label className="block text-xs font-semibold text-slate-600">Numéro Mobile Money qui va payer
                  <input className={`${input} font-mono`} inputMode="tel" required value={payPhone} onChange={e => setPayPhone(e.target.value)} placeholder="0812345678" />
                  <span className="mt-1 block text-[11px] font-normal text-slate-500">Vous recevrez une demande de paiement sur ce téléphone, à valider avec votre code secret.</span>
                </label>
              )}
            </>
          ) : <p className="rounded-xl border-2 border-emerald-300 bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">Billets gratuits : aucun paiement n'est demandé.</p>}

          {catalog.payment.testMode && estimateUSD > 0 && (
            <p className="rounded-xl border-2 border-amber-400 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900">MODE TEST : aucun argent réel n'est débité.</p>
          )}

          <div className="flex items-center justify-between gap-3 border-t-2 border-slate-100 pt-3">
            <button type="button" onClick={() => setStep('details')} className="rounded-xl border-2 border-slate-300 px-4 py-3 text-sm font-bold text-slate-700">Retour</button>
            <button disabled={busy} className="flex-1 rounded-xl border-2 border-rose-700 bg-rose-700 px-5 py-3 text-sm font-bold text-white hover:bg-rose-800 disabled:opacity-60 flex items-center justify-center gap-2">
              {busy && <Loader2 className="h-4 w-4 animate-spin" />}
              {estimateUSD === 0 ? 'Obtenir mes billets' : `Payer ${currency === 'USD' ? usd(estimateUSD) : cdf(estimateUSD, rate)}`}
            </button>
          </div>
          {promo.trim() && estimateUSD > 0 && <p className="text-center text-[11px] text-slate-500">La réduction du code promo sera déduite du montant demandé.</p>}
        </form>
      )}

      {step === 'processing' && !order && <p className="flex items-center gap-2 text-sm text-slate-600"><Loader2 className="h-4 w-4 animate-spin" /> Chargement de la commande…</p>}

      {step === 'processing' && order && (
        <div className="space-y-4">
          {summary(order)}
          {order.paymentAction?.type === 'simulate' ? (
            <div className="space-y-3 rounded-2xl border-2 border-amber-400 bg-amber-50 p-4">
              <p className="text-sm font-bold text-amber-950">{order.paymentAction.message}</p>
              <div className="grid grid-cols-2 gap-2">
                <button type="button" disabled={busy} onClick={() => simulate('paid')} className="rounded-xl border-2 border-emerald-700 bg-emerald-700 py-2.5 text-sm font-bold text-white disabled:opacity-60">Simuler : paiement réussi</button>
                <button type="button" disabled={busy} onClick={() => simulate('failed')} className="rounded-xl border-2 border-rose-400 bg-white py-2.5 text-sm font-bold text-rose-800 disabled:opacity-60">Simuler : refus</button>
              </div>
            </div>
          ) : order.paymentAction?.type === 'redirect' ? (
            <div className="space-y-2 rounded-2xl border-2 border-sky-300 bg-sky-50 p-4 text-sm">
              <p className="flex items-center gap-2 font-bold text-slate-900"><Loader2 className="h-4 w-4 animate-spin" /> Paiement par carte en cours de vérification…</p>
              {order.paymentAction.url && <a href={order.paymentAction.url} className="inline-block rounded-xl border-2 border-slate-800 px-3 py-1.5 text-xs font-bold">Retourner sur la page de paiement</a>}
            </div>
          ) : (
            <div className="space-y-2 rounded-2xl border-2 border-sky-300 bg-sky-50 p-4 text-sm">
              <p className="flex items-center gap-2 font-bold text-slate-900"><Smartphone className="h-5 w-5 text-rose-700" /> Validez le paiement sur votre téléphone</p>
              <p className="text-slate-700">{order.paymentAction?.message}</p>
              <p className="flex items-center gap-2 text-xs text-slate-500"><Loader2 className="h-3.5 w-3.5 animate-spin" /> En attente de la confirmation… Cette page se met à jour toute seule.</p>
            </div>
          )}
          <p className="text-center text-xs text-slate-500">
            Places réservées encore {Math.max(0, Math.ceil((Date.parse(order.expiresAt) - now) / 60000))} min. Sans paiement, la commande expire et les places sont libérées.
          </p>
        </div>
      )}

      {step === 'result' && order && order.status === 'paid' && (
        <div className="space-y-4">
          <p className="flex items-center gap-2 rounded-2xl border-2 border-emerald-400 bg-emerald-50 p-3 text-sm font-bold text-emerald-900">
            <CheckCircle2 className="h-5 w-5" /> {order.totalUSD === 0 ? 'Vos billets sont prêts.' : 'Paiement reçu : vos billets sont prêts.'}
          </p>
          {summary(order)}
          <div className="space-y-3">
            {(order.passes || []).map(p => (
              <div key={p.id} className="flex items-center gap-3 rounded-2xl border-2 border-slate-200 p-3">
                <SvgQrCode value={p.qrPayload || p.passCode} size={110} />
                <div className="min-w-0 text-sm">
                  <p className="font-bold text-slate-900">{p.holderName}</p>
                  <p className="text-xs text-slate-600">{p.tierName}</p>
                  <p className="font-mono text-xs font-bold tracking-wider">{p.passCode}</p>
                  <a className="mt-1 inline-block text-xs font-bold text-rose-800 underline" href={ticketLink(p.passCode, p.qrSignature)} target="_blank" rel="noreferrer">Ouvrir le billet</a>
                </div>
              </div>
            ))}
          </div>
          <p className="text-[11px] text-slate-500">Retrouvez vos billets à tout moment dans « Mes billets ». Présentez le QR code à l'entrée : il n'est valable qu'une fois.</p>
          <button type="button" onClick={onShowTickets} className="w-full rounded-xl border-2 border-slate-800 bg-slate-800 py-3 text-sm font-bold text-white flex items-center justify-center gap-2"><Ticket className="h-4 w-4" /> Voir mes billets</button>
        </div>
      )}

      {step === 'result' && order && order.status !== 'paid' && (
        <div className="space-y-4">
          {summary(order)}
          <p role="alert" className="rounded-2xl border-2 border-rose-300 bg-rose-50 p-3 text-sm font-semibold text-rose-900">
            {order.status === 'expired' ? 'Le délai de paiement est dépassé et les places ont été libérées. Si vous avez tout de même validé le paiement sur votre téléphone, il sera reconnu automatiquement : vos billets apparaîtront dans « Mes billets » (sinon, aucun montant n\'est débité).'
              : order.status === 'refund_required' ? 'Votre paiement a été reçu mais la catégorie est désormais complète. L\'organisateur va vous rembourser : gardez la référence de commande.'
              : order.failureReason || 'Le paiement n\'a pas abouti. Aucun billet n\'a été émis.'}
          </p>
          <div className="flex gap-2">
            {event && tier && <button type="button" onClick={() => { setOrder(null); setError(null); setStep('payment'); }} className="flex-1 rounded-xl border-2 border-rose-700 bg-rose-700 py-3 text-sm font-bold text-white">Réessayer</button>}
            <button type="button" onClick={onClose} className="flex-1 rounded-xl border-2 border-slate-300 py-3 text-sm font-bold text-slate-700">Fermer</button>
          </div>
        </div>
      )}
      {step === 'result' && !order && error && <button type="button" onClick={onClose} className="w-full rounded-xl border-2 border-slate-300 py-3 text-sm font-bold text-slate-700">Fermer</button>}
    </Modal>
  );
};
