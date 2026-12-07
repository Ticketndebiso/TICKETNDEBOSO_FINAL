// Espace « Invitations numériques » (2.13.0) : mariage, fêtes, soirée de gala, conférence, réunion d'affaires.
// SANS compte obligatoire : coordonnées + événement → modèle (6 ou personnalisé) → invités → paiement (0,62 $ par QR code,
// avant émission) → suivi des réponses et de la présence avec un lien personnel. Compte et KYC facultatifs.
import React, { useCallback, useEffect, useState } from 'react';
import { useSheet } from '../utils/cssSheet';
import { createPortal } from 'react-dom';
import { api, getHostToken, setGuestMode, setHostToken, type ServerUser } from '../lib/api';
import { InvitationCard, fontOf, patternStyle, type CardTemplate } from './InvitationCard';
import { unitPriceFor, type PriceTier } from '../lib/invitationPrice';
import { FairePart } from './FairePart';
import { hasFaire } from '../lib/faire';
import { FaireEditor } from './FaireEditor';
import { emptyFaire, type Faire } from '../lib/faire';

/** Faire-part à envoyer : étapes incomplètes retirées ; rien si l'hôte n'a rien changé aux valeurs par défaut. */
const faireBody = (f: Faire, force = false): Faire | undefined => {
  const out: Faire = { ...f, program: (f.program || []).filter(s => s.time && s.label) };
  if (!out.program!.length) delete out.program;
  return force || JSON.stringify(out) !== JSON.stringify(emptyFaire()) ? out : undefined;
};

type Kyc = { status: 'none' | 'pending' | 'approved' | 'rejected' | 'expired'; reason?: string; submittedAt?: string; decidedAt?: string; idExpiry?: string; attemptsLeft?: number; minAge?: number };
interface Verif { enabled: boolean; mailReady: boolean; google: boolean; phone: { value: string; verified: boolean; pending: boolean }; email: { value: string; verified: boolean; pending: boolean }; kyc: string }
/** Millisecondes → valeur d'un champ datetime-local (heure locale). */
const localInputOf = (ms: number) => { const x = new Date(ms); const p = (n: number) => String(n).padStart(2, '0'); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}`; };
interface HostEvent { endsAt?: string; published?: boolean; faire?: Faire | null; id: string; cancelled?: boolean; closed?: boolean; eventOver?: boolean; code: string; title: string; category: string; eventDate: string; venue: string; city: string; honorees: string[]; imageId?: string; organizerName: string; invitations: number; rsvpDeadline: string; admission?: 'free' | 'paid'; entryPriceUSD?: number; invitationsAllowed?: boolean }
type Template = CardTemplate;
interface Design { colors: { from: string; to: string; accent: string; text: string }; pattern: string; font: string; icon: string; heading: string; note: string }
interface Me { priceTiers?: PriceTier[]; publishFeeUSD?: number; guest?: boolean; designOptions: { patterns: string[]; fonts: string[]; icons: string[] }; verification: Verif; kyc: Kyc; categories: string[]; idTypes: string[]; templates: Template[]; priceUSD: number; maxPerOrder: number; rsvpDays: number; events: HostEvent[]; payment: { label: string; testMode: boolean; available: boolean } }
interface Row { qrPayload: string; template?: string; passId: string; passCode: string; name: string; phone: string; group: string | null; rsvp: 'pending' | 'confirmed' | 'declined'; rsvpAt: string | null; rsvpLate: boolean; present: boolean; enteredAt: string | null; sms: string; overdue: boolean; link: string }
interface Dashboard {
  event: HostEvent; rsvpDeadline: string; priceUSD: number; publishFeeUSD?: number; design: Design | null;
  totals: { invitations: number; confirmed: number; declined: number; pending: number; overdue: number; present: number; absent: number; smsSent: number; smsFailed: number; smsWaiting: number; confirmedAndAbsent: number; presentWithoutRsvp: number };
  groups: Array<{ name: string; total: number; confirmed: number; declined: number; pending: number; present: number; members: Row[] }>;
  individuals: Row[];
  orders: Array<{ id: string; reference: string; status: string; quantity: number; totalUSD: number; mode: string; createdAt: string }>;
}
interface MyOrder { id: string; reference: string; eventId: string; eventTitle: string; status: string; quantity: number; totalUSD: number; createdAt: string; failureReason?: string; paymentAction?: { message?: string } }

const field = 'w-full rounded-xl border-2 border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-slate-800 focus:outline-none';
const btn = 'rounded-xl border-2 border-slate-800 bg-slate-800 px-4 py-2.5 text-sm font-bold text-white disabled:opacity-50';
const btn2 = 'rounded-xl border-2 border-slate-300 bg-white px-3 py-2 text-xs font-bold text-slate-700 disabled:opacity-50';
const usd = (n: number) => `${n.toFixed(2).replace('.', ',')} $`;
const date = (iso: string) => new Date(iso).toLocaleString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Kinshasa' });
const RSVP_LABEL = { pending: ['Sans réponse', 'bg-amber-100 text-amber-900'], confirmed: ['Confirmée', 'bg-emerald-100 text-emerald-900'], declined: ['Déclinée', 'bg-slate-200 text-slate-700'] } as const;

/** Photo choisie : réduite et recompressée (1000 px, JPEG) avant l'envoi ; les métadonnées (GPS…) disparaissent. */
export function readImage(file: File, max = 1000): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const k = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
      c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(url);
      resolve(c.toDataURL('image/jpeg', 0.82));
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Image illisible.')); };
    img.src = url;
  });
}

const Err: React.FC<{ msg: string | null }> = ({ msg }) => (msg ? <p role="alert" className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">{msg}</p> : null);

/** Visiteur ou client : présentation et accès. */
export const HostSpace: React.FC<{ user: ServerUser | null; onNeedAuth?: () => void; onUserChange?: (u: ServerUser) => void }> = ({ user, onUserChange }) => {
  // Aucun compte n'est obligatoire : sans session, l'organisateur crée son événement et se gère avec son lien personnel.
  setGuestMode(!user);
  return user ? <HostDashboardRoot onUserChange={onUserChange} /> : <GuestHost />;
};

type PublicConfig = { categories: string[]; priceUSD: number; priceTiers?: PriceTier[]; publishFeeUSD?: number; maxPerOrder: number; rsvpDays: number; paymentAvailable: boolean };
const GuestHost: React.FC = () => {
  const [token, setTok] = useState(() => {
    try { const q = new URLSearchParams(window.location.search).get('t'); if (q) { setHostToken(q); window.history.replaceState(null, '', window.location.pathname); } } catch { /* URL illisible */ }
    return getHostToken();
  });
  const leave = () => { setHostToken(''); setTok(''); };
  if (token) return <HostDashboardRoot guest onLeave={leave} />;
  return <GuestStart onStarted={t => { setHostToken(t); setTok(t); }} />;
};

/** Page d'accueil des invitations, sans compte : coordonnées + événement, puis choix du modèle, des invités et paiement. */
const GuestStart: React.FC<{ onStarted: (token: string) => void }> = ({ onStarted }) => {
  const [cfg, setCfg] = useState<PublicConfig | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [lost, setLost] = useState(false);
  useEffect(() => { api<PublicConfig>('GET', '/api/public/invitations/config').then(setCfg).catch(e => setErr(e.message)); }, []);
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <section className="rounded-3xl border-2 border-slate-200 bg-white p-6 text-center">
        <h2 className="text-2xl font-black text-slate-950">Vos invitations numériques</h2>
        <p className="mt-2 text-sm text-slate-700">Mariage, fêtes, soirée de gala, conférence, réunion d'affaires : chaque invité reçoit sa propre invitation avec un QR code unique, et un SMS pour confirmer sa présence. <strong>Aucun compte à créer.</strong></p>
        <p className="mt-2 text-sm font-black text-slate-950">{cfg ? `${usd(cfg.priceUSD)} par invitation (par QR code), payés en Mobile Money avant l'émission.` : ''}{cfg && (cfg.publishFeeUSD ?? 0) > 0 ? ` La publication de l'événement coûte ${usd(cfg.publishFeeUSD as number)}, une seule fois, avec la première commande.` : ''}</p>
        <ol className="mx-auto mt-3 max-w-xl space-y-1 text-left text-xs text-slate-700">
          <li>1. Décrivez votre événement (gratuit ou payant à l'entrée).</li>
          <li>2. Choisissez un des 10 modèles de la plateforme, ou créez le vôtre.</li>
          <li>3. Ajoutez vos invités, par groupe (table) ou un par un.</li>
          <li>4. Payez : les invitations sont émises et envoyées par SMS. Vous suivez les réponses et la présence avec votre lien personnel.</li>
        </ol>
      </section>
      <Err msg={err} />
      {cfg && <EventForm categories={cfg.categories} priceUSD={cfg.priceUSD} hasEvents={false} guest onStarted={onStarted} />}
      <div className="text-center">
        <button type="button" className="text-xs font-bold text-slate-600 underline" onClick={() => setLost(v => !v)}>J'ai déjà payé des invitations : retrouver mon lien</button>
        {lost && <LostLink />}
      </div>
    </div>
  );
};

const LostLink: React.FC = () => {
  const [phone, setPhone] = useState('');
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  return (
    <form className="mx-auto mt-3 flex max-w-md flex-wrap items-end gap-2 text-left" onSubmit={async e => { e.preventDefault(); setErr(null); setMsg(null); try { setMsg((await api<{ message: string }>('POST', '/api/public/invitations/lien', { phone })).message); } catch (x: any) { setErr(x.message); } }}>
      <label className="min-w-[12rem] flex-1 text-xs font-bold text-slate-700">Votre numéro de téléphone<input required inputMode="tel" className={field} value={phone} onChange={e => setPhone(e.target.value)} placeholder="0812345678" /></label>
      <button className={btn}>Recevoir mon lien par SMS</button>
      <Err msg={err} />{msg && <p role="status" className="w-full text-xs font-bold text-emerald-800">{msg}</p>}
    </form>
  );
};

const HostDashboardRoot: React.FC<{ guest?: boolean; onLeave?: () => void; onUserChange?: (u: ServerUser) => void }> = ({ guest, onLeave, onUserChange }) => {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const [auto, setAuto] = useState(false);
  const load = useCallback(() => api<Me>('GET', '/api/host/me').then(setMe).catch(e => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  // Sans compte, on arrive directement sur l'événement qui vient d'être créé.
  useEffect(() => { if (guest && me && !auto) { setAuto(true); if (me.events.length === 1) setOpen(me.events[0].id); } }, [guest, me, auto]);
  if (error && !me) return <div className="mx-auto max-w-xl space-y-3"><Err msg={error} />{guest && <button type="button" className={btn2} onClick={onLeave}>Repartir de zéro</button>}</div>;
  if (!me) return <p className="p-6 text-center text-sm text-slate-600">Chargement…</p>;
  const link = typeof window !== 'undefined' ? `${window.location.origin}/invitations?t=${getHostToken()}` : '';
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      {guest ? (
        <section className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
          <p className="font-black">Votre espace personnel (sans compte)</p>
          <p className="mt-1">Gardez ce lien : il vous permet de suivre vos invitations depuis n'importe quel appareil. Il vous est aussi envoyé par SMS après votre premier paiement. Ne le partagez pas.</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <input readOnly aria-label="Lien personnel" className="min-w-[14rem] flex-1 rounded-lg border border-amber-300 bg-white px-2 py-1.5 font-mono text-[11px]" value={link} onFocus={e => e.currentTarget.select()} />
            <button type="button" className={btn2} onClick={() => { try { navigator.clipboard?.writeText(link); } catch { /* copie impossible */ } }}>Copier</button>
            <button type="button" className={btn2} onClick={async () => { if (!confirm('Renouveler votre lien personnel ? L\'ancien lien (et tout appareil qui l\'utilise) cessera de fonctionner. Le nouveau vous est envoyé par SMS.')) return; try { const r = await api<{ token: string }>('POST', '/api/host/link/rotate', {}); setHostToken(r.token); window.location.reload(); } catch (x: any) { setError(x.message); } }}>Renouveler mon lien</button>
            <button type="button" className={btn2} onClick={() => { if (confirm('Quitter cet espace sur cet appareil ? Gardez votre lien pour y revenir.')) onLeave?.(); }}>Quitter</button>
          </div>
        </section>
      ) : (
        <>
          <AccountBox me={me} reload={load} onUserChange={onUserChange} />
          {me.kyc.status !== 'approved' && <details className="rounded-2xl border border-slate-200 bg-white p-3"><summary className="cursor-pointer text-xs font-bold text-slate-700">Vérification d'identité (facultative)</summary><div className="mt-3"><KycBox me={me} reload={load} /></div></details>}
          {me.kyc.status === 'approved' && <KycBox me={me} reload={load} />}
        </>
      )}
      {(open
        ? <EventDashboard me={me} id={open} onBack={() => { setOpen(null); load(); }} />
        : <>
          <EventForm categories={me.categories} priceUSD={me.priceUSD} hasEvents={me.events.length > 0} onCreated={id => { load(); setOpen(id); }} />
          <section className="rounded-2xl border-2 border-slate-200 bg-white p-4">
            <h3 className="text-sm font-black text-slate-950">Mes événements ({me.events.length})</h3>
            {!me.events.length && <p className="mt-2 text-xs text-slate-600">Aucun événement pour l'instant.</p>}
            <ul className="mt-2 divide-y divide-slate-100">
              {me.events.map(e => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0"><p className="truncate text-sm font-bold text-slate-900">{e.title}{e.cancelled && <span className="ml-2 rounded-full bg-rose-100 px-2 py-0.5 text-[11px] font-bold text-rose-800">annulé</span>}{e.closed && <span className="ml-2 rounded-full bg-slate-200 px-2 py-0.5 text-[11px] font-bold text-slate-700">terminé</span>}</p><p className="text-xs text-slate-600">{e.category} · {date(e.eventDate)} · {e.invitations} invitation(s)</p></div>
                  <button type="button" className={btn2} onClick={() => setOpen(e.id)}>Ouvrir</button>
                </li>
              ))}
            </ul>
          </section>
          <OrdersBox />
        </>)}
    </div>
  );
};


/** Mon compte : téléphone, e-mail, identité. Les codes sont saisis dans la fenêtre « Vérifiez votre compte » qui s'ouvre d'elle-même. */
const AccountBox: React.FC<{ me: Me; reload: () => void; onUserChange?: (u: ServerUser) => void }> = ({ me, reload, onUserChange }) => {
  const v = me.verification;
  const [edit, setEdit] = useState<null | 'phone' | 'email'>(null);
  const [val, setVal] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const badge = (ok: boolean, pending: boolean) => ok ? <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-900">Vérifié</span> : <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-900">{pending ? 'À vérifier' : 'Non vérifié'}</span>;
  const kycLabel: Record<string, string> = { none: 'À faire', pending: 'En cours de vérification', approved: 'Validée', rejected: 'Refusée : à renvoyer' };
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { const r = await api<{ user: ServerUser }>('POST', `/api/host/${edit}`, edit === 'phone' ? { phone: val } : { email: val }); setEdit(null); setVal(''); onUserChange?.(r.user); reload(); }
    catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  };
  const row = (label: string, value: string, ok: boolean, pending: boolean, kind: 'phone' | 'email', canEdit: boolean) => (
    <li className="flex flex-wrap items-center justify-between gap-2 py-2">
      <div><p className="text-[11px] font-bold uppercase text-slate-500">{label}</p><p className="text-sm font-semibold text-slate-900">{value || 'Non renseigné'}</p></div>
      <div className="flex items-center gap-2">{value ? badge(ok, pending) : null}{canEdit && <button type="button" className={btn2} onClick={() => { setEdit(kind); setVal(''); setErr(null); }}>{value ? 'Changer' : 'Ajouter'}</button>}</div>
    </li>
  );
  return (
    <section className="rounded-2xl border-2 border-slate-200 bg-white p-4">
      <h3 className="text-sm font-black text-slate-950">Mon compte et ma vérification</h3>
      <ul className="mt-1 divide-y divide-slate-100">
        {row('Téléphone (SMS, paiements)', v.phone.value, v.phone.verified, v.phone.pending, 'phone', true)}
        {row(v.google ? 'E-mail (compte Google)' : 'E-mail', v.email.value, v.email.verified, v.email.pending, 'email', !v.google && (!v.enabled || v.mailReady))}
        <li className="flex items-center justify-between gap-2 py-2"><div><p className="text-[11px] font-bold uppercase text-slate-500">Identité (KYC)</p><p className="text-sm font-semibold text-slate-900">{kycLabel[v.kyc] || v.kyc}</p></div></li>
      </ul>
      {edit && (
        <form className="mt-2 flex flex-wrap items-end gap-2" onSubmit={submit}>
          <label className="flex-1 min-w-[12rem] text-xs font-bold text-slate-700">{edit === 'phone' ? 'Nouveau numéro de téléphone' : 'Nouvelle adresse e-mail'}
            <input required autoFocus className={field} inputMode={edit === 'phone' ? 'tel' : 'email'} value={val} onChange={e => setVal(e.target.value)} placeholder={edit === 'phone' ? '0812345678' : 'nom@exemple.cd'} /></label>
          <button disabled={busy} className={btn}>{busy ? 'Envoi…' : v.enabled ? 'Envoyer le code' : 'Enregistrer'}</button>
          <button type="button" className={btn2} onClick={() => setEdit(null)}>Annuler</button>
        </form>
      )}
      <Err msg={err} />
      <p className="mt-2 text-[11px] text-slate-500">{v.enabled ? 'Un code à 6 chiffres est envoyé pour confirmer chaque nouveau numéro ou adresse ; tant qu\'il n\'est pas saisi, le compte reste bloqué. Changer de téléphone ne change pas votre identifiant de connexion.' : 'La vérification par code n\'est pas activée sur cette plateforme.'}</p>
    </section>
  );
};

/** Mes commandes d'invitations : reçus, paiements en attente (suivre ou abandonner). */
const OrdersBox: React.FC = () => {
  const [orders, setOrders] = useState<MyOrder[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const load = useCallback(() => api<{ orders: MyOrder[] }>('GET', '/api/host/orders').then(r => setOrders(r.orders)).catch(e => setErr(e.message)), []);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);
  if (!orders?.length) return <Err msg={err} />;
  const label: Record<string, string> = { pending: 'En attente de paiement', paid: 'Payée', failed: 'Abandonnée / refusée', expired: 'Expirée', refund_required: 'À rembourser', refunded: 'Remboursée' };
  return (
    <section className="rounded-2xl border-2 border-slate-200 bg-white p-4">
      <h3 className="text-sm font-black text-slate-950">Mes commandes d'invitations</h3>
      <Err msg={err} />
      <ul className="mt-2 divide-y divide-slate-100 text-xs">
        {orders.map(o => (
          <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <div><p className="font-bold text-slate-900">{o.reference} — {o.quantity} invitation(s) — {usd(o.totalUSD)}</p><p className="text-slate-600">{o.eventTitle} · {date(o.createdAt)} · {label[o.status] || o.status}{o.failureReason ? ` (${o.failureReason})` : ''}</p>{o.status === 'pending' && o.paymentAction?.message && <p className="text-slate-500">{o.paymentAction.message}</p>}</div>
            {o.status === 'pending' && <button className={btn2} onClick={async () => { if (!confirm('Abandonner cette commande ? Rien ne sera émis. Ne le faites pas si vous avez déjà validé le paiement sur votre téléphone.')) return; try { await api('POST', `/api/host/orders/${o.id}/cancel`, {}); load(); } catch (x: any) { setErr(x.message); } }}>Abandonner</button>}
          </li>
        ))}
      </ul>
    </section>
  );
};

/** Modifier l'événement (les invités peuvent être prévenus par SMS si la date, le lieu ou l'intitulé changent). */
type Access = { admission: 'free' | 'paid'; entryPriceUSD: string; invitationsAllowed: boolean };
const accessBody = (a: Access) => ({ invitationsAllowed: a.invitationsAllowed, admission: a.admission, ...(a.admission === 'paid' ? { entryPriceUSD: Number(a.entryPriceUSD) } : {}) });
/** Droit aux invitations et accès (gratuit ou payant) : choisis à la création, modifiables ensuite. */
const AccessFields: React.FC<{ value: Access; onChange: (a: Access) => void; priceUSD: number }> = ({ value, onChange, priceUSD }) => (
  <fieldset className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
    <legend className="px-1 text-xs font-bold text-slate-700">Invitations et accès</legend>
    <label className="flex items-start gap-2 text-xs font-semibold text-slate-800"><input type="checkbox" className="mt-0.5" checked={value.invitationsAllowed} onChange={e => onChange({ ...value, invitationsAllowed: e.target.checked })} /> Cet événement a droit aux invitations numériques ({usd(priceUSD)} l'invitation, payée avant l'émission)</label>
    <div className="flex flex-wrap gap-4" role="radiogroup" aria-label="Accès à l'événement">
      <label className="flex items-center gap-2 text-xs font-semibold text-slate-800"><input type="radio" name="host-admission" checked={value.admission === 'free'} onChange={() => onChange({ ...value, admission: 'free' })} /> Free : entrée gratuite</label>
      <label className="flex items-center gap-2 text-xs font-semibold text-slate-800"><input type="radio" name="host-admission" checked={value.admission === 'paid'} onChange={() => onChange({ ...value, admission: 'paid' })} /> Payant : entrée à régler sur place</label>
    </div>
    {value.admission === 'paid' && <label className="block text-xs font-bold text-slate-700">Prix d'entrée par personne (USD)<input required type="number" min="0.01" max="10000" step="0.01" className={`${field} max-w-[10rem]`} value={value.entryPriceUSD} onChange={e => onChange({ ...value, entryPriceUSD: e.target.value })} /></label>}
    <p className="text-[11px] text-slate-500">Free ne dispense pas du prix de l'invitation numérique : l'entrée est gratuite pour l'invité, l'invitation reste payée par vous. Le prix d'entrée est affiché sur la carte, il n'est pas encaissé par TNB.</p>
  </fieldset>
);

const EditEvent: React.FC<{ priceUSD: number; d: Dashboard; onDone: () => void; onCancel: () => void }> = ({ priceUSD, d, onDone, onCancel }) => {
  const e = d.event;
  const [acc, setAcc] = useState<Access>({ admission: e.admission || 'free', entryPriceUSD: e.entryPriceUSD ? String(e.entryPriceUSD) : '', invitationsAllowed: e.invitationsAllowed !== false });
  const local = (iso: string) => { const x = new Date(iso); const p = (n: number) => String(n).padStart(2, '0'); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}T${p(x.getHours())}:${p(x.getMinutes())}`; };
  const [f, setF] = useState({ title: e.title, organizerName: e.organizerName, venue: e.venue, city: e.city, eventDate: local(e.eventDate), endsAt: local(e.endsAt || new Date(Date.parse(e.eventDate) + 6 * 3600_000).toISOString()), h1: e.honorees[0] || '', h2: e.honorees[1] || '', notify: true });
  const [faire, setFaire] = useState<Faire>({ ...emptyFaire(), ...(e.faire || {}) });
  const [img, setImg] = useState('');
  const [rm, setRm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<string | null>(null);
  const initialDate = local(e.eventDate);
  const initialEnd = local(e.endsAt || new Date(Date.parse(e.eventDate) + 6 * 3600_000).toISOString());
  const shiftEnd = (nextStart: string) => { const keep = new Date(f.endsAt).getTime() - new Date(f.eventDate).getTime(); const t = new Date(nextStart).getTime(); return Number.isFinite(t) && Number.isFinite(keep) && keep > 0 ? local(new Date(t + keep).toISOString()) : f.endsAt; };
  return (
    <form className="space-y-3 rounded-2xl border-2 border-slate-200 bg-white p-4" onSubmit={async ev => {
      ev.preventDefault(); setBusy(true); setErr(null);
      try {
        const body: any = { title: f.title, organizerName: f.organizerName, venue: f.venue, city: f.city, honorees: [f.h1, f.h2].filter(Boolean), notifyGuests: f.notify && d.totals.invitations > 0, ...accessBody(acc) };
        if (new Date(f.endsAt).getTime() <= new Date(f.eventDate).getTime()) throw new Error('La fin doit être après le début.');
        if (f.eventDate !== initialDate) body.eventDate = new Date(f.eventDate).toISOString();
        if (f.endsAt !== initialEnd || f.eventDate !== initialDate) body.endsAt = new Date(f.endsAt).toISOString();
        if (img) body.imageDataUrl = img;
        if (rm) body.removeImage = true;
        const fb = faireBody(faire, !!e.faire);
        if (fb && JSON.stringify(fb) !== JSON.stringify(e.faire || undefined)) body.faire = fb;
        const r = await api<{ changes: string[]; notified: number }>('PATCH', `/api/host/events/${e.id}`, body);
        setRes(`Modifié (${r.changes.join(', ')}).${r.notified ? ` ${r.notified} invité(s) prévenu(s) par SMS.` : ''}`); setTimeout(onDone, 1200);
      } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
    }}>
      <h4 className="text-sm font-black text-slate-950">Modifier l'événement</h4>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-bold text-slate-700">Intitulé<input required className={field} value={f.title} onChange={x => setF({ ...f, title: x.target.value })} /></label>
        <label className="text-xs font-bold text-slate-700">Organisateur<input required className={field} value={f.organizerName} onChange={x => setF({ ...f, organizerName: x.target.value })} /></label>
        <label className="text-xs font-bold text-slate-700">Fin (date et heure)<input required type="datetime-local" className={field} value={f.endsAt} min={f.eventDate} onChange={x => setF({ ...f, endsAt: x.target.value })} /></label>
        <label className="text-xs font-bold text-slate-700">Début (date et heure)<input required type="datetime-local" className={field} value={f.eventDate} onChange={x => setF({ ...f, eventDate: x.target.value, endsAt: shiftEnd(x.target.value) })} /></label>
        <label className="text-xs font-bold text-slate-700">Lieu<input required className={field} value={f.venue} onChange={x => setF({ ...f, venue: x.target.value })} /></label>
        <label className="text-xs font-bold text-slate-700">Ville<input className={field} value={f.city} onChange={x => setF({ ...f, city: x.target.value })} /></label>
        <label className="text-xs font-bold text-slate-700">À l'honneur (1)<input className={field} value={f.h1} onChange={x => setF({ ...f, h1: x.target.value })} /></label>
        <label className="text-xs font-bold text-slate-700">À l'honneur (2)<input className={field} value={f.h2} onChange={x => setF({ ...f, h2: x.target.value })} /></label>
      </div>
      <AccessFields value={acc} onChange={setAcc} priceUSD={priceUSD} />
      <FaireEditor value={faire} onChange={setFaire} event={{ ...e, honorees: [f.h1, f.h2].filter(Boolean), title: f.title, eventDate: new Date(f.eventDate || e.eventDate).toISOString(), venue: f.venue, city: f.city, organizerName: f.organizerName }} imageSrc={img || (rm ? undefined : (e.imageId ? `/api/public/media/${e.imageId}` : undefined))} note={d.design?.note} />
      <label className="block text-xs font-bold text-slate-700">Nouvelle photo (facultatif)<input type="file" accept="image/*" className="mt-1 block text-xs" onChange={async x => { const file = x.target.files?.[0]; if (file) { try { setImg(await readImage(file)); setRm(false); } catch (z: any) { setErr(z.message); } } }} /></label>
      {e.imageId && <label className="flex items-center gap-2 text-xs text-slate-700"><input type="checkbox" checked={rm} onChange={x => setRm(x.target.checked)} /> Retirer la photo actuelle</label>}
      {d.totals.invitations > 0 && <label className="flex items-start gap-2 text-xs text-slate-700"><input type="checkbox" className="mt-0.5" checked={f.notify} onChange={x => setF({ ...f, notify: x.target.checked })} /> Prévenir les {d.totals.invitations} invité(s) par SMS si la date, le lieu ou l'intitulé change. Les QR codes restent valables.</label>}
      <Err msg={err} />{res && <p role="status" className="text-xs font-bold text-emerald-700">{res}</p>}
      <div className="flex gap-2"><button disabled={busy} className={btn}>{busy ? 'Enregistrement…' : 'Enregistrer'}</button><button type="button" className={btn2} onClick={onCancel}>Fermer</button></div>
    </form>
  );
};

// Mise en page de l'impression des cartes (feuille construite : pas de balise <style>, voir src/utils/cssSheet.ts).
const PRINT_CSS = '@page { size: A4 landscape; margin: 10mm; } @media print { body > *:not(.print-root) { display: none !important; } .print-root { position: static !important; overflow: visible !important; } .print-card { break-inside: avoid; page-break-inside: avoid; } }';

/** Impression de toutes les cartes (une par invité) : le navigateur propose l'impression ou « Enregistrer en PDF ». */
const PrintCards: React.FC<{ d: Dashboard; me: Me; rows: Row[]; onClose: () => void }> = ({ d, me, rows, onClose }) => {
  useSheet(PRINT_CSS);
  return createPortal(
  <div className="print-root fixed inset-0 z-[60] overflow-auto bg-white p-4">
    <div className="mb-4 flex gap-2 print:hidden"><button className={btn} onClick={() => window.print()}>Imprimer / PDF ({rows.length} cartes)</button><button className={btn2} onClick={onClose}>Fermer</button></div>
    <div className="grid gap-6 print:grid-cols-1 print:gap-4">
      {rows.map(r => {
        const custom = r.template === 'custom' && d.design;
        const tpl = custom ? designToTemplate(d.design!) : (me.templates.find(x => x.id === r.template) || me.templates[0]);
        return <div key={r.passId} className="print-card"><InvitationCard inv={{ guestName: r.name, group: r.group, passCode: r.passCode, qrPayload: r.qrPayload, event: { ...d.event, imageId: d.event.imageId || null }, card: { template: tpl, note: custom ? d.design!.note : '', confirmation: '' } }} /></div>;
      })}
    </div>
  </div>, document.body);
};

const KycBox: React.FC<{ me: Me; reload: () => void }> = ({ me, reload }) => {
  const [f, setF] = useState({ fullName: '', birthDate: '', idType: me.idTypes[0], idNumber: '', idExpiry: '', address: '' });
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [selfie, setSelfie] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const k = me.kyc;
  const isPassport = f.idType === 'Passeport';
  const needsExpiry = f.idType !== 'Carte d\'électeur';
  const pick = (set: (v: string) => void) => async (e: React.ChangeEvent<HTMLInputElement>) => { const file = e.target.files?.[0]; if (file) { try { set(await readImage(file, 1400)); setErr(null); } catch (x: any) { setErr(x.message); } } };
  if (k.status === 'approved') return <p className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-900">✔ Identité vérifiée (KYC){k.idExpiry ? `, pièce valable jusqu'au ${new Date(k.idExpiry).toLocaleDateString('fr-FR')}` : ''}. Vous pouvez créer vos événements et vos invitations.</p>;
  if (k.status === 'pending') return (
    <div className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3">
      <p className="text-sm font-semibold text-amber-900">Votre dossier d'identité est en cours de vérification par notre équipe{k.submittedAt ? ` (envoyé le ${date(k.submittedAt)})` : ''}. Vous recevrez un SMS dès la décision.</p>
      <button type="button" className={btn2} onClick={async () => { if (!confirm('Retirer votre dossier ? Les images seront effacées et vous pourrez en envoyer un autre.')) return; try { await api('DELETE', '/api/host/kyc'); reload(); } catch (x: any) { setErr(x.message); } }}>Retirer mon dossier (erreur de saisie)</button>
      <Err msg={err} />
    </div>
  );
  const left = k.attemptsLeft ?? 5;
  return (
    <form className="space-y-3 rounded-2xl border-2 border-slate-200 bg-white p-4" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setErr(null);
      try { await api('POST', '/api/host/kyc', { ...f, idExpiry: f.idExpiry || undefined, docDataUrl: front, docBackDataUrl: back || undefined, selfieDataUrl: selfie }); reload(); } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
    }}>
      <h3 className="text-sm font-black text-slate-950">Vérification d'identité (obligatoire)</h3>
      {k.status === 'rejected' && <p className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">Dossier refusé : {k.reason || 'pièce non conforme'}. Corrigez et renvoyez-le ({left} envoi{left > 1 ? 's' : ''} restant{left > 1 ? 's' : ''}).</p>}
      {k.status === 'expired' && <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-900">Votre pièce est arrivée à échéance : envoyez un nouveau dossier avec une pièce valide.</p>}
      <p className="text-[11px] text-slate-500">Vous devez avoir au moins {k.minAge || 18} ans, une pièce en cours de validité qui n'est utilisée par aucun autre compte, et le téléphone de votre compte vérifié.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-bold text-slate-700">Nom complet (comme sur la pièce)<input required autoComplete="name" className={field} value={f.fullName} onChange={e => setF({ ...f, fullName: e.target.value })} /></label>
        <label className="text-xs font-bold text-slate-700">Date de naissance<input required type="date" autoComplete="bday" className={field} value={f.birthDate} onChange={e => setF({ ...f, birthDate: e.target.value })} max={new Date().toISOString().slice(0, 10)} /></label>
        <label className="text-xs font-bold text-slate-700">Type de pièce<select className={field} value={f.idType} onChange={e => setF({ ...f, idType: e.target.value })}>{me.idTypes.map(t => <option key={t}>{t}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Numéro de la pièce<input required className={field} value={f.idNumber} onChange={e => setF({ ...f, idNumber: e.target.value })} /></label>
        <label className="text-xs font-bold text-slate-700">Fin de validité de la pièce{needsExpiry ? '' : ' (facultatif)'}<input required={needsExpiry} type="date" className={field} value={f.idExpiry} onChange={e => setF({ ...f, idExpiry: e.target.value })} min={new Date().toISOString().slice(0, 10)} /></label>
        <label className="text-xs font-bold text-slate-700">Adresse<input required autoComplete="street-address" className={field} value={f.address} onChange={e => setF({ ...f, address: e.target.value })} /></label>
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <label className="text-xs font-bold text-slate-700">Pièce : recto (lisible, en entier)<input required type="file" accept="image/*" className="mt-1 block text-xs" onChange={pick(setFront)} />{front && <img src={front} alt="Recto" className="mt-2 h-20 rounded-lg border object-cover" />}</label>
        <label className="text-xs font-bold text-slate-700">Pièce : verso{isPassport ? ' (inutile pour un passeport)' : ''}<input required={!isPassport} type="file" accept="image/*" className="mt-1 block text-xs" onChange={pick(setBack)} />{back && <img src={back} alt="Verso" className="mt-2 h-20 rounded-lg border object-cover" />}</label>
        <label className="text-xs font-bold text-slate-700">Selfie (votre visage, pièce à côté si possible)<input required type="file" accept="image/*" capture="user" className="mt-1 block text-xs" onChange={pick(setSelfie)} />{selfie && <img src={selfie} alt="Selfie" className="mt-2 h-20 rounded-lg border object-cover" />}</label>
      </div>
      <p className="text-[11px] text-slate-500">Vos images ne sont vues que par l'administrateur de la plateforme, jamais affichées publiquement, et effacées si vous supprimez votre compte.</p>
      <Err msg={err} />
      <button disabled={busy || !front || !selfie || (!isPassport && !back)} className={btn}>{busy ? 'Envoi…' : 'Envoyer mon dossier'}</button>
    </form>
  );
};

const EventForm: React.FC<{ categories: string[]; priceUSD: number; hasEvents: boolean; guest?: boolean; onCreated?: (id: string) => void; onStarted?: (token: string) => void }> = ({ categories, priceUSD, hasEvents, guest, onCreated, onStarted }) => {
  const [show, setShow] = useState(!hasEvents);
  const [who, setWho] = useState({ name: '', phone: '', accept: false });
  const [f, setF] = useState({ category: categories[0], title: '', organizerName: '', venue: '', city: 'Kinshasa', eventDate: '', endsAt: '', h1: '', h2: '' });
  const [acc, setAcc] = useState<Access>({ admission: 'free', entryPriceUSD: '', invitationsAllowed: true });
  const [faire, setFaire] = useState<Faire>(emptyFaire());
  const [img, setImg] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!show) return <button type="button" className={btn} onClick={() => setShow(true)}>+ Nouvel événement</button>;
  const two = f.category === 'Mariage';
  return (
    <form className="space-y-3 rounded-2xl border-2 border-slate-200 bg-white p-4" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setErr(null);
      try {
        if (new Date(f.endsAt).getTime() <= new Date(f.eventDate).getTime()) throw new Error('La fin doit être après le début.');
        const ev = { category: f.category, title: f.title, organizerName: f.organizerName || undefined, venue: f.venue, city: f.city, eventDate: new Date(f.eventDate).toISOString(), endsAt: new Date(f.endsAt).toISOString(), honorees: [f.h1, two ? f.h2 : ''].filter(Boolean), imageDataUrl: img || undefined, faire: faireBody(faire), ...accessBody(acc) };
        if (guest) { const r = await api<{ token: string }>('POST', '/api/public/invitations/start', { name: who.name, phone: who.phone, acceptPrivacy: who.accept, event: ev }); onStarted?.(r.token); return; }
        const r = await api<{ event: HostEvent }>('POST', '/api/host/events', ev);
        onCreated?.(r.event.id);
      } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
    }}>
      <h3 className="text-sm font-black text-slate-950">Créer mon événement</h3>
      {guest && (
        <div className="grid gap-3 rounded-xl bg-slate-50 p-3 sm:grid-cols-2">
          <label className="text-xs font-bold text-slate-700">Votre nom<input required autoComplete="name" className={field} value={who.name} onChange={e => setWho({ ...who, name: e.target.value })} /></label>
          <label className="text-xs font-bold text-slate-700">Votre téléphone (Mobile Money et SMS)<input required inputMode="tel" autoComplete="tel" className={field} value={who.phone} onChange={e => setWho({ ...who, phone: e.target.value })} placeholder="0812345678" /></label>
          <label className="flex items-start gap-2 text-xs font-semibold text-slate-800 sm:col-span-2"><input type="checkbox" className="mt-0.5" checked={who.accept} onChange={e => setWho({ ...who, accept: e.target.checked })} /> J'ai lu et j'accepte la politique de confidentialité de Ticket Nde Biso.</label>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-bold text-slate-700">Catégorie<select className={field} value={f.category} onChange={e => setF({ ...f, category: e.target.value })}>{categories.map(c => <option key={c}>{c}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Intitulé de l'invitation<input required className={field} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} placeholder="Mariage de Jean et Marie" /></label>
        <label className="text-xs font-bold text-slate-700">Organisateur (affiché sur l'invitation)<input className={field} value={f.organizerName} onChange={e => setF({ ...f, organizerName: e.target.value })} placeholder="Votre nom, par défaut" /></label>
        <label className="text-xs font-bold text-slate-700">Début (date et heure)<input required type="datetime-local" className={field} value={f.eventDate} onChange={e => { const t = new Date(e.target.value).getTime(); const keep = new Date(f.endsAt).getTime() - new Date(f.eventDate).getTime(); setF({ ...f, eventDate: e.target.value, endsAt: Number.isFinite(t) ? localInputOf(t + (Number.isFinite(keep) && keep > 0 ? keep : 5 * 3600_000)) : f.endsAt }); }} /></label>
        <label className="text-xs font-bold text-slate-700">Fin (date et heure)<input required type="datetime-local" className={field} value={f.endsAt} min={f.eventDate} onChange={e => setF({ ...f, endsAt: e.target.value })} /></label>
        <label className="text-xs font-bold text-slate-700">Lieu<input required className={field} value={f.venue} onChange={e => setF({ ...f, venue: e.target.value })} /></label>
        <label className="text-xs font-bold text-slate-700">Ville<input className={field} value={f.city} onChange={e => setF({ ...f, city: e.target.value })} /></label>
        <label className="text-xs font-bold text-slate-700">{two ? 'Premier marié (ou mariée)' : 'Personne à l\'honneur (facultatif)'}<input required={two} className={field} value={f.h1} onChange={e => setF({ ...f, h1: e.target.value })} /></label>
        {two && <label className="text-xs font-bold text-slate-700">Second marié (ou mariée)<input className={field} value={f.h2} onChange={e => setF({ ...f, h2: e.target.value })} /></label>}
      </div>
      <AccessFields value={acc} onChange={setAcc} priceUSD={priceUSD} />
      <label className="block text-xs font-bold text-slate-700">Photo de la ou des personnes à l'honneur
        <input type="file" accept="image/*" className="mt-1 block text-xs" onChange={async e => { const file = e.target.files?.[0]; if (file) { try { setImg(await readImage(file)); } catch (x: any) { setErr(x.message); } } }} />
      </label>
      {img && <img src={img} alt="Aperçu de la photo" className="h-28 rounded-xl object-cover" />}
      <FaireEditor open={two} value={faire} onChange={setFaire} event={{ title: f.title || 'Mon événement', category: f.category, eventDate: f.eventDate ? new Date(f.eventDate).toISOString() : new Date(Date.now() + 30 * 86400_000).toISOString(), venue: f.venue, city: f.city, honorees: [f.h1, two ? f.h2 : ''].filter(Boolean), organizerName: f.organizerName || 'Organisateur' }} imageSrc={img || undefined} />
      <Err msg={err} />
      <div className="flex gap-2"><button disabled={busy || (!!guest && !who.accept)} className={btn}>{busy ? 'Création…' : guest ? 'Continuer' : 'Créer l\'événement'}</button>{hasEvents && <button type="button" className={btn2} onClick={() => setShow(false)}>Annuler</button>}</div>
    </form>
  );
};

type Person = { name: string; phone: string };
type GroupDraft = { table: string; members: Person[] };

const EventDashboard: React.FC<{ me: Me; id: string; onBack: () => void }> = ({ me, id, onBack }) => {
  const [d, setD] = useState<Dashboard | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<'suivi' | 'creer' | 'modele' | 'modifier'>('suivi');
  const [printing, setPrinting] = useState(false);
  const [info, setInfo] = useState<string | null>(null);
  const load = useCallback(() => api<Dashboard>('GET', `/api/host/events/${id}/dashboard`).then(setD).catch(e => setErr(e.message)), [id]);
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, [load]);
  if (!d) return <div><Err msg={err} /><p className="p-6 text-center text-sm text-slate-600">Chargement…</p></div>;
  const t = d.totals;
  const tile = (label: string, v: number, tone = 'text-slate-950') => <div className="rounded-xl border border-slate-200 bg-white p-3 text-center"><p className={`text-2xl font-black ${tone}`}>{v}</p><p className="text-[11px] font-bold text-slate-600">{label}</p></div>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><button type="button" className="text-xs font-bold text-slate-500 underline" onClick={onBack}>← Mes événements</button>
          <h3 className="text-lg font-black text-slate-950">{d.event.title}</h3><p className="text-xs text-slate-600">{d.event.category} · {date(d.event.eventDate)} · {d.event.venue}</p><p className="mt-1 text-[11px] font-bold text-slate-700">{d.event.admission === 'paid' ? `Entrée payante : ${usd(d.event.entryPriceUSD || 0)}` : 'Free : entrée gratuite'} · {d.event.invitationsAllowed === false ? 'invitations non autorisées' : 'invitations autorisées'}</p></div>
        <div className="flex gap-2"><button className={tab === 'suivi' ? btn : btn2} onClick={() => setTab('suivi')}>Suivi</button>{!d.event.cancelled && !d.event.closed && <button className={tab === 'creer' ? btn : btn2} onClick={() => setTab('creer')}>Créer des invitations</button>}{!d.event.cancelled && <button className={tab === 'modele' ? btn : btn2} onClick={() => setTab('modele')}>Mon modèle personnalisé</button>}{!d.event.cancelled && <button className={tab === 'modifier' ? btn : btn2} onClick={() => setTab('modifier')}>Modifier</button>}</div>
      </div>
      <Err msg={err} />{info && <p role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">{info}</p>}
      {d.event.closed && <p className="rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700">Événement terminé : le suivi reste consultable, mais plus aucune invitation ne peut être créée.</p>}
      {d.event.cancelled && <p className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-800">Événement annulé : toutes les invitations sont invalides.</p>}
      {tab === 'modifier' ? <EditEvent priceUSD={me.priceUSD} d={d} onDone={() => { load(); setTab('suivi'); }} onCancel={() => setTab('suivi')} /> : tab === 'modele' ? <DesignTab me={me} d={d} onSaved={() => { load(); }} onUse={() => setTab('creer')} /> : tab === 'creer' ? (d.event.invitationsAllowed === false ? <p className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-3 text-sm font-semibold text-amber-900">Cet événement n'a pas droit aux invitations. Ouvrez « Modifier » et cochez « a droit aux invitations numériques » pour en créer.</p> : <OrderForm me={me} d={d} onPaid={() => { load(); setTab('suivi'); }} />) : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {tile('Invitations', t.invitations)}{tile('Confirmées', t.confirmed, 'text-emerald-700')}{tile('Sans réponse', t.pending, 'text-amber-700')}{tile('Déclinées', t.declined)}
            {tile('Présents à l\'entrée', t.present, 'text-emerald-700')}{tile('Confirmés absents', t.confirmedAndAbsent)}{tile('SMS envoyés', t.smsSent)}{tile('SMS en échec', t.smsFailed, t.smsFailed ? 'text-rose-700' : 'text-slate-950')}
          </div>
          <p className="text-xs text-slate-600">Date limite de confirmation : <strong>{date(d.rsvpDeadline)}</strong> ({me.rsvpDays} jours avant l'événement). {t.overdue > 0 && <strong className="text-rose-700">{t.overdue} invité(s) n'ont pas répondu à temps.</strong>}</p>
          <div className="flex flex-wrap gap-2"><a className={btn2} href={`/api/host/events/${id}/dashboard.csv`} download>Exporter en CSV</a><button className={btn2} onClick={load}>Actualiser</button>
            {t.invitations > 0 && <button className={btn2} onClick={() => setPrinting(true)}>Imprimer les cartes</button>}
            {!d.event.cancelled && t.pending > 0 && <button className={btn2} onClick={async () => { try { const r = await api<{ queued: number; skipped: number }>('POST', `/api/host/events/${id}/remind`, {}); setInfo(`Relance envoyée à ${r.queued} invité(s) sans réponse.`); load(); } catch (x: any) { setErr(x.message); } }}>Relancer les {t.pending} sans réponse</button>}
            {!d.event.cancelled && !d.event.closed && d.event.eventOver && <button className="rounded-xl border-2 border-slate-400 px-3 py-2 text-xs font-bold text-slate-800" onClick={async () => { if (!confirm('Clôturer cet événement ? Il passera à « terminé » : le suivi et les paiements sont conservés, mais plus aucune invitation ne pourra être créée.')) return; try { await api('POST', `/api/host/events/${id}/close`, {}); setInfo('Événement clôturé.'); load(); } catch (x: any) { setErr(x.message); } }}>Clôturer l'événement</button>}
            {!d.event.cancelled && !d.event.closed && <button className="rounded-xl border-2 border-rose-300 px-3 py-2 text-xs font-bold text-rose-700" onClick={async () => { const reason = prompt('Motif de l\'annulation (envoyé aux invités par SMS). Aucun remboursement : les invitations déjà payées ne sont pas remboursées.'); if (!reason) return; try { const r = await api<{ cancelledInvitations: number }>('POST', `/api/host/events/${id}/cancel`, { reason }); setInfo(`Événement annulé : ${r.cancelledInvitations} invitation(s) annulée(s), invités prévenus.`); load(); } catch (x: any) { setErr(x.message); } }}>Annuler l'événement</button>}
            {t.invitations === 0 && !d.orders.some(o => o.status !== 'failed') && <button className="rounded-xl border-2 border-rose-300 px-3 py-2 text-xs font-bold text-rose-700" onClick={async () => { if (!confirm('Supprimer cet événement vide ?')) return; try { await api('DELETE', `/api/host/events/${id}`); onBack(); } catch (x: any) { setErr(x.message); } }}>Supprimer l'événement</button>}</div>
          {d.groups.map(g => (
            <section key={g.name} className="rounded-2xl border-2 border-slate-200 bg-white p-3">
              <h4 className="text-sm font-black text-slate-950">Table « {g.name} » — {g.total} invité(s) · {g.confirmed} confirmé(s) · {g.present} présent(s)</h4>
              <RowsTable rows={g.members} reload={load} setErr={setErr} setInfo={setInfo} title={d.event.title} />
            </section>
          ))}
          {d.individuals.length > 0 && (
            <section className="rounded-2xl border-2 border-slate-200 bg-white p-3"><h4 className="text-sm font-black text-slate-950">Invités individuels ({d.individuals.length})</h4><RowsTable rows={d.individuals} reload={load} setErr={setErr} setInfo={setInfo} title={d.event.title} /></section>
          )}
          {printing && <PrintCards d={d} me={me} rows={[...d.groups.flatMap(g => g.members), ...d.individuals]} onClose={() => setPrinting(false)} />}
          {d.orders.length > 0 && <p className="text-[11px] text-slate-500">Commandes : {d.orders.map(o => `${o.reference} (${o.quantity} × ${usd(d.priceUSD)} — ${o.status === 'paid' ? 'payée' : o.status === 'pending' ? 'en attente' : o.status})`).join(' · ')}</p>}
        </>
      )}
    </div>
  );
};

const RowsTable: React.FC<{ rows: Row[]; reload: () => void; setErr: (m: string | null) => void; setInfo: (m: string | null) => void; title: string }> = ({ rows, reload, setErr, setInfo, title }) => (
  <div className="mt-2 overflow-x-auto">
    <table className="w-full min-w-[34rem] text-left text-xs">
      <thead><tr className="text-[11px] uppercase text-slate-500"><th className="py-1 pr-2">Invité</th><th className="pr-2">Téléphone</th><th className="pr-2">SMS</th><th className="pr-2">Réponse</th><th className="pr-2">Présence</th><th /></tr></thead>
      <tbody>
        {rows.map(r => {
          const [lab, tone] = RSVP_LABEL[r.rsvp];
          return (
            <tr key={r.passId} className="border-t border-slate-100">
              <td className="py-1.5 pr-2 font-bold text-slate-900">{r.name}</td>
              <td className="pr-2 text-slate-600">{r.phone}</td>
              <td className="pr-2">{r.sms === 'sent' ? '✔ envoyé' : r.sms === 'failed' ? <span className="font-bold text-rose-700">échec</span> : 'en attente'}</td>
              <td className="pr-2"><span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${tone}`}>{lab}{r.rsvpLate ? ' (tardive)' : ''}</span>{r.overdue && <span className="ml-1 text-[11px] font-bold text-rose-700">en retard</span>}</td>
              <td className="pr-2">{r.present ? <span className="font-bold text-emerald-700">Présent</span> : <span className="text-slate-500">Absent</span>}</td>
              <td className="whitespace-nowrap text-right">
                {!r.present && <>
                  <button className="mr-2 text-[11px] font-bold text-slate-700 underline" onClick={async () => { const name = prompt('Nom complet', r.name); if (name === null) return; const phone = prompt('Téléphone (un nouveau numéro renvoie le SMS)', r.phone); if (phone === null) return; try { await api('PATCH', `/api/host/invitations/${r.passId}`, { name, phone }); setInfo('Invitation corrigée.'); reload(); } catch (x: any) { setErr(x.message); } }}>Corriger</button>
                  <button className="mr-2 text-[11px] font-bold text-slate-700 underline" onClick={async () => { try { await api('POST', `/api/host/invitations/${r.passId}/resend`, {}); setInfo(`SMS renvoyé à ${r.name}.`); reload(); } catch (x: any) { setErr(x.message); } }}>Renvoyer le SMS</button>
                  <a className="mr-2 text-[11px] font-bold text-emerald-700 underline" target="_blank" rel="noreferrer" href={`https://wa.me/${r.phone.replace(/\D/g, '')}?text=${encodeURIComponent(`Bonjour ${r.name}, voici votre invitation pour « ${title} » : ${window.location.origin}${r.link}`)}`}>WhatsApp</a>
                  <button className="mr-2 text-[11px] font-bold text-slate-700 underline" title="À utiliser si le QR a été transféré ou publié : l'ancien QR et l'ancien lien cessent de fonctionner" onClick={async () => { if (!confirm(`Régénérer le QR de ${r.name} ? L'ancien QR et l'ancien lien ne fonctionneront plus ; un nouveau lien lui est envoyé par SMS.`)) return; try { await api('POST', `/api/host/invitations/${r.passId}/regenerate`, {}); setInfo(`QR de ${r.name} régénéré, nouveau lien envoyé.`); reload(); } catch (x: any) { setErr(x.message); } }}>Régénérer le QR</button>
                  <button className="mr-2 text-[11px] font-bold text-slate-700 underline" onClick={() => { navigator.clipboard?.writeText(`${window.location.origin}${r.link}`); setInfo('Lien copié.'); }}>Copier le lien</button>
                  <button className="text-[11px] font-bold text-rose-700 underline" onClick={async () => { if (!confirm(`Annuler l'invitation de ${r.name} ?`)) return; try { await api('POST', `/api/host/invitations/${r.passId}/cancel`, {}); reload(); } catch (x: any) { setErr(x.message); } }}>Retirer</button>
                </>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

/** Choix du modèle : six cartes prêtes à l'emploi, celle de la catégorie de l'événement en premier. */
const TemplatePicker: React.FC<{ templates: Template[]; value: string; onChange: (id: string) => void; category: string; custom: Design }> = ({ templates, value, onChange, category, custom }) => {
  const list = [...templates].sort((a, b) => Number(b.occasion === category) - Number(a.occasion === category));
  return (
    <fieldset>
      <legend className="mb-2 text-xs font-bold text-slate-700">Modèle de carte (prêt à l'emploi)</legend>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Modèle de carte">
        {(() => {
          const x = designToTemplate(custom); const on = value === 'custom';
          return (
            <button type="button" role="radio" aria-checked={on} onClick={() => onChange('custom')} className={`relative col-span-2 overflow-hidden rounded-2xl border-2 border-dashed p-3 sm:col-span-3 text-center shadow-sm transition ${on ? 'border-slate-950 ring-2 ring-slate-950' : 'border-slate-400 hover:border-slate-700'}`} style={{ background: `linear-gradient(160deg, ${x.colors.from}, ${x.colors.to})`, color: x.colors.text, fontFamily: fontOf(x.font) }}>
              <span aria-hidden className="pointer-events-none absolute inset-0" style={patternStyle(x.pattern, x.colors.accent)} />
              <span className="relative block text-2xl" aria-hidden>{x.icon}</span>
              <span className="relative mt-1 block text-[13px] font-black leading-tight">✨ Créer ma propre invitation</span>
              <span className="relative mt-1 block text-[10px] leading-tight opacity-90">Vos couleurs, votre titre, votre mot</span>
              <span className="relative mx-auto mt-2 block h-1 w-10 rounded-full" style={{ background: x.colors.accent }} />
              {on && <span className="absolute right-2 top-2 rounded-full bg-slate-950 px-1.5 py-0.5 text-[10px] font-bold text-white">✓</span>}
            </button>
          );
        })()}
        {list.map(x => {
          const on = x.id === value;
          return (
            <button key={x.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(x.id)} className={`relative overflow-hidden rounded-2xl border-2 p-3 text-center shadow-sm transition ${on ? 'border-slate-950 ring-2 ring-slate-950' : 'border-slate-200 hover:border-slate-500'}`} style={{ background: `linear-gradient(160deg, ${x.colors.from}, ${x.colors.to})`, color: x.colors.text, fontFamily: fontOf(x.font) }}>
              <span aria-hidden className="pointer-events-none absolute inset-0" style={patternStyle(x.pattern, x.colors.accent)} />
              <span className="relative block text-2xl" aria-hidden>{x.icon}</span>
              <span className="relative mt-1 block text-[13px] font-black leading-tight">{x.name}</span>
              <span className="relative mt-1 block text-[10px] leading-tight opacity-90">{x.title}</span>
              <span className="relative mx-auto mt-2 block h-1 w-10 rounded-full" style={{ background: x.colors.accent }} />
              {x.occasion === category && <span className="relative mt-2 inline-block rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-slate-900">Recommandé</span>}
              {on && <span className="absolute right-2 top-2 rounded-full bg-slate-950 px-1.5 py-0.5 text-[10px] font-bold text-white">✓</span>}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
};

const flatDesign = (d: Design) => ({ ...d.colors, pattern: d.pattern, font: d.font, icon: d.icon, heading: d.heading, note: d.note });
export const designToTemplate = (d: Design): Template => ({ id: 'custom', name: 'Personnalisé', icon: d.icon, title: d.heading, colors: d.colors, pattern: d.pattern, font: d.font });
const lumOf = (hex: string) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255].map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0); };
const ratio = (a: string, b: string) => { const x = lumOf(a), y = lumOf(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const isHex = (v: string) => /^#[0-9a-fA-F]{6}$/.test(v);
/** Message si le modèle ne sera pas accepté par le serveur (couleurs ou lisibilité), sinon null. */
const designProblem = (d: Design): string | null => {
  const c = d.colors;
  if (![c.from, c.to, c.accent, c.text].every(isHex)) return 'Couleurs au format #RRGGBB.';
  if (d.heading.trim().length < 3) return 'Le titre de la carte doit avoir au moins 3 caractères.';
  if (Math.min(ratio(c.text, c.from), ratio(c.text, c.to)) < 4.5) return 'Le texte est difficile à lire sur ce fond : changez les couleurs.';
  if (Math.min(ratio(c.accent, c.from), ratio(c.accent, c.to)) < 3) return 'L\'accent est peu visible sur ce fond : changez les couleurs.';
  return null;
};
/** Palettes de départ : l'hôte part d'une base harmonieuse et ajuste. */
const DESIGN_PRESETS: Array<{ name: string; design: (icon: string) => Design }> = [
  { name: 'Émeraude et or', design: icon => ({ colors: { from: '#14532d', to: '#166534', accent: '#fde68a', text: '#ffffff' }, pattern: 'frame', font: 'serif', icon, heading: 'Vous êtes invité(e) à notre événement', note: '' }) },
  { name: 'Bordeaux et rose', design: icon => ({ colors: { from: '#7f1d1d', to: '#9f1239', accent: '#fecdd3', text: '#ffffff' }, pattern: 'floral', font: 'script', icon, heading: 'Vous êtes invité(e) à notre événement', note: '' }) },
  { name: 'Nuit et argent', design: icon => ({ colors: { from: '#0f172a', to: '#1e293b', accent: '#cbd5e1', text: '#f8fafc' }, pattern: 'lines', font: 'serif', icon, heading: 'Vous êtes invité(e) à notre événement', note: '' }) },
  { name: 'Océan', design: icon => ({ colors: { from: '#0c4a6e', to: '#0e7490', accent: '#a5f3fc', text: '#ffffff' }, pattern: 'grid', font: 'sans', icon, heading: 'Vous êtes invité(e) à notre événement', note: '' }) },
  { name: 'Ivoire et cuivre', design: icon => ({ colors: { from: '#fffbeb', to: '#fde68a', accent: '#9a3412', text: '#431407' }, pattern: 'frame', font: 'serif', icon, heading: 'Vous êtes invité(e) à notre événement', note: '' }) },
  { name: 'Fête violette', design: icon => ({ colors: { from: '#581c87', to: '#be185d', accent: '#fde047', text: '#ffffff' }, pattern: 'confetti', font: 'sans', icon, heading: 'Vous êtes invité(e) à notre événement', note: '' }) },
];
const PATTERN_LABEL: Record<string, string> = { plain: 'Uni', frame: 'Cadre doré', floral: 'Fleurs', confetti: 'Confettis', lines: 'Lignes', grid: 'Quadrillage', minimal: 'Bandeau sobre' };
const FONT_LABEL: Record<string, string> = { sans: 'Moderne', serif: 'Élégante', script: 'Manuscrite' };

/** Éditeur du modèle personnalisé : aperçu en direct, contrôle de lisibilité avant l'envoi. */
const DesignEditor: React.FC<{ design: Design; setDesign: (d: Design) => void; options: Me['designOptions']; event: HostEvent; guestGroup: string | null }> = ({ design, setDesign, options, event, guestGroup }) => {
  const c = design.colors;
  const set = (patch: Partial<Design>) => setDesign({ ...design, ...patch });
  const setColor = (k: keyof Design['colors'], v: string) => setDesign({ ...design, colors: { ...c, [k]: v } });
  const allHex = [c.from, c.to, c.accent, c.text].every(isHex);
  const textRatio = allHex ? Math.min(ratio(c.text, c.from), ratio(c.text, c.to)) : 0;
  const accentRatio = allHex ? Math.min(ratio(c.accent, c.from), ratio(c.accent, c.to)) : 0;
  const okText = textRatio >= 4.5, okAccent = accentRatio >= 3;
  const colorField = (k: keyof Design['colors'], label: string) => (
    <label className="text-xs font-bold text-slate-700">{label}
      <span className="mt-1 flex items-center gap-2"><input type="color" aria-label={label} value={isHex(c[k]) ? c[k] : '#000000'} onChange={e => setColor(k, e.target.value)} className="h-10 w-12 cursor-pointer rounded border border-slate-300 bg-white p-0.5" /><input aria-label={`${label} (code)`} className={`${field} font-mono`} value={c[k]} maxLength={7} onChange={e => setColor(k, e.target.value)} /></span>
    </label>
  );
  return (
    <section className="space-y-4 rounded-2xl border-2 border-dashed border-slate-400 bg-slate-50 p-4" aria-label="Créer mon modèle d'invitation">
      <h4 className="text-sm font-black text-slate-950">Mon modèle d'invitation</h4>
      <div className="flex flex-wrap gap-2" aria-label="Palettes de départ">
        {DESIGN_PRESETS.map(pr => <button key={pr.name} type="button" className={btn2} onClick={() => { const x = pr.design(design.icon); setDesign({ ...x, heading: design.heading, note: design.note }); }}>{pr.name}</button>)}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-bold text-slate-700 sm:col-span-2">Titre de la carte (3 à 90 caractères)<input className={field} maxLength={90} value={design.heading} onChange={e => set({ heading: e.target.value })} placeholder="Nous avons la joie de vous inviter" /></label>
        <label className="text-xs font-bold text-slate-700 sm:col-span-2">Mot de l'organisateur (facultatif, 240 caractères)<textarea className={field} rows={2} maxLength={240} value={design.note} onChange={e => set({ note: e.target.value })} placeholder="Tenue élégante souhaitée. Venez nombreux !" /></label>
        {colorField('from', 'Fond (début)')}{colorField('to', 'Fond (fin)')}{colorField('text', 'Texte')}{colorField('accent', 'Accent (titres, bordures)')}
      </div>
      <p role="status" className={`rounded-xl border px-3 py-2 text-xs font-bold ${okText && okAccent ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-rose-300 bg-rose-50 text-rose-800'}`}>
        {!allHex ? 'Couleurs au format #RRGGBB.' : okText && okAccent ? `Lisibilité correcte (texte ${textRatio.toFixed(1)} : 1, accent ${accentRatio.toFixed(1)} : 1).` : `${okText ? '' : `Texte difficile à lire sur ce fond (${textRatio.toFixed(1)} : 4,5 au moins). `}${okAccent ? '' : `Accent peu visible (${accentRatio.toFixed(1)} : 3 au moins).`}`}
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-bold text-slate-700">Décor<select className={field} value={design.pattern} onChange={e => set({ pattern: e.target.value })}>{options.patterns.map(x => <option key={x} value={x}>{PATTERN_LABEL[x] || x}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Police<select className={field} value={design.font} onChange={e => set({ font: e.target.value })}>{options.fonts.map(x => <option key={x} value={x}>{FONT_LABEL[x] || x}</option>)}</select></label>
      </div>
      <fieldset><legend className="mb-1 text-xs font-bold text-slate-700">Icône</legend>
        <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Icône">{options.icons.map(i => <button key={i} type="button" role="radio" aria-checked={design.icon === i} onClick={() => set({ icon: i })} className={`h-10 w-10 rounded-xl border-2 text-xl ${design.icon === i ? 'border-slate-950 bg-white' : 'border-slate-200 bg-white/60'}`}>{i}</button>)}</div>
      </fieldset>
      <div>
        <p className="mb-2 text-xs font-bold text-slate-700">Aperçu en direct</p>
        <InvitationCard preview inv={{ guestName: 'Nom de l\'invité', group: guestGroup, passCode: 'APERCU', qrPayload: 'APERCU', event: { ...event, imageId: event.imageId || null }, card: { template: designToTemplate(design), note: design.note, confirmation: '' } }} />
      </div>
      <p className="text-[11px] text-slate-500">Ce modèle est enregistré avec votre événement au moment du paiement ; si vous le modifiez plus tard, toutes les cartes déjà envoyées prennent le nouveau style.</p>
    </section>
  );
};

/** Création du modèle personnalisé, indépendante de la commande : on le compose, on l'enregistre, puis on l'utilise. */
const DesignTab: React.FC<{ me: Me; d: Dashboard; onSaved: () => void; onUse: () => void }> = ({ me, d, onSaved, onUse }) => {
  const [design, setDesign] = useState<Design>(d.design || DESIGN_PRESETS[0].design(me.designOptions.icons[0]));
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [ok, setOk] = useState<string | null>(null);
  const problem = designProblem(design);
  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-700">Composez la carte à votre goût (couleurs, décor, police, icône, titre, mot personnel), enregistrez-la, puis utilisez-la dans « Créer des invitations ». L'enregistrement est gratuit : seul le paiement des invitations est facturé.</p>
      <DesignEditor design={design} setDesign={x => { setDesign(x); setOk(null); }} options={me.designOptions} event={d.event} guestGroup={null} />
      <Err msg={err} />{ok && <p role="status" className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-bold text-emerald-900">{ok}</p>}
      {problem && <p className="text-xs font-bold text-rose-700">{problem}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn} disabled={busy || !!problem} onClick={async () => { setBusy(true); setErr(null); try { await api('PUT', `/api/host/events/${d.event.id}/design`, flatDesign(design)); setOk('Modèle enregistré.'); onSaved(); } catch (x: any) { setErr(x.message); } finally { setBusy(false); } }}>{busy ? 'Enregistrement…' : 'Enregistrer mon modèle'}</button>
        {d.design && d.event.invitationsAllowed !== false && <button type="button" className={btn2} onClick={onUse}>Utiliser pour mes invitations →</button>}
        {d.design && <button type="button" className="rounded-xl border-2 border-rose-300 px-3 py-2 text-xs font-bold text-rose-700" onClick={async () => { if (!confirm('Supprimer le modèle personnalisé ? Les cartes déjà envoyées reprennent le modèle de leur catégorie.')) return; try { await api('DELETE', `/api/host/events/${d.event.id}/design`); onSaved(); setOk('Modèle supprimé.'); } catch (x: any) { setErr(x.message); } }}>Supprimer</button>}
      </div>
    </div>
  );
};

type PreviewPerson = { name: string; phone: string; group: string };
const phoneOk = (v: string) => { const x = v.replace(/\D/g, ''); return /^0\d{9}$/.test(x) || /^243\d{9}$/.test(x) || /^\d{9}$/.test(x); };
/**
 * 3.10.92 — Aperçu avant génération : la carte avec le vrai nom du premier invité, le faire-part, et un contrôle de fiabilité
 * (noms, numéros, doublons, date, lieu, montant). Les erreurs bloquent le paiement ; il faut aussi cocher la confirmation.
 */
const PreviewPanel: React.FC<{
  d: Dashboard; tpl: Template; custom: boolean; design: Design; mode: 'group' | 'individual'; people: PreviewPerson[];
  count: number; unit: number; fee: number; total: number; reviewed: boolean; setReviewed: (v: boolean) => void; onProblems: (blocked: boolean) => void;
}> = ({ d, tpl, custom, design, mode, people, count, unit, fee, total, reviewed, setReviewed, onProblems }) => {
  const filled = people.filter(p => p.name.trim());
  const first = filled[0];
  const missingName = people.filter(p => p.name.trim().length < 2).length;
  const badPhone = people.filter(p => !phoneOk(p.phone)).length;
  const phones = people.map(p => p.phone.replace(/\D/g, '').slice(-9)).filter(Boolean);
  const dupPhones = phones.length - new Set(phones).size;
  const names = people.map(p => p.name.trim().toLowerCase()).filter(Boolean);
  const dupNames = names.length - new Set(names).size;
  const future = Date.parse(d.event.eventDate) > Date.now();
  const blocked = missingName > 0 || badPhone > 0 || !future || count < 1;
  const sig = JSON.stringify([people, tpl.id, mode]);
  useEffect(() => { onProblems(blocked); }, [blocked, onProblems]);
  useEffect(() => { setReviewed(false); }, [sig, setReviewed]);
  const row = (ok: boolean | 'warn', label: string, detail?: string) => (
    <li className="flex gap-2 text-xs"><span aria-hidden className={`font-black ${ok === true ? 'text-emerald-700' : ok === 'warn' ? 'text-amber-700' : 'text-rose-700'}`}>{ok === true ? '✓' : ok === 'warn' ? '!' : '✕'}</span><span className="text-slate-800"><strong>{label}</strong>{detail ? ` — ${detail}` : ''}</span></li>
  );
  return (
    <section className="space-y-3 rounded-2xl border-2 border-emerald-300 bg-emerald-50/40 p-3" aria-label="Aperçu avant génération">
      <h5 className="text-sm font-black text-slate-950">Aperçu avant génération</h5>
      <p className="text-[11px] text-slate-600">Voici la carte telle que votre invité la recevra{first ? `, ici pour ${first.name.trim()}` : ''}. Le QR code définitif est créé après le paiement.</p>
      <div className="mx-auto max-w-sm"><InvitationCard preview inv={{ guestName: first?.name.trim() || 'Nom de l\'invité', group: mode === 'group' ? (first?.group || 'Table') : null, passCode: 'APERCU', qrPayload: 'APERCU', event: { ...d.event, imageId: d.event.imageId || null }, card: { template: tpl, note: custom ? design.note : '', confirmation: '' } }} /></div>
      {hasFaire(d.event.faire) && <details className="rounded-xl border border-slate-200 bg-white p-2"><summary className="cursor-pointer text-xs font-bold text-slate-700">Voir aussi le faire-part détaillé</summary><div className="mt-2"><FairePart event={d.event} guestName={first?.name.trim() || 'Nom de l\'invité'} /></div></details>}
      <ul className="space-y-1" aria-label="Contrôle de fiabilité">
        {row(count >= 1, 'Invités', `${count} invitation(s) à générer`)}
        {row(missingName === 0, 'Noms complets', missingName ? `${missingName} nom(s) manquant(s) ou trop court(s)` : 'tous renseignés')}
        {row(badPhone === 0, 'Numéros de téléphone', badPhone ? `${badPhone} numéro(s) invalide(s) (ex. 0812345678)` : 'tous valides')}
        {dupPhones > 0 && row('warn', 'Numéros en double', `${dupPhones} numéro(s) utilisé(s) plusieurs fois : ils recevront plusieurs SMS`)}
        {dupNames > 0 && row('warn', 'Noms en double', `${dupNames} nom(s) répété(s) : vérifiez qu'il ne s'agit pas d'une erreur`)}
        {row(future, 'Date de l\'événement', future ? new Date(d.event.eventDate).toLocaleDateString('fr-FR', { dateStyle: 'full' }) : 'la date est passée')}
        {row(!!d.event.venue, 'Lieu', `${d.event.venue || 'non renseigné'}${d.event.city ? `, ${d.event.city}` : ''}`)}
        {row(true, 'Modèle', tpl.name || 'personnalisé')}
        {row(hasFaire(d.event.faire) ? true : 'warn', 'Faire-part détaillé', hasFaire(d.event.faire) ? 'renseigné' : 'non renseigné (facultatif)')}
        {row(true, 'Montant', `${fee > 0 ? `publication ${usd(fee)} + ` : ''}${count} × ${usd(unit)} = ${usd(total)} — aucun remboursement`)}
      </ul>
      <label className={`flex items-start gap-2 text-xs font-bold ${blocked ? 'text-slate-400' : 'text-slate-900'}`}>
        <input type="checkbox" className="mt-0.5" disabled={blocked} checked={reviewed && !blocked} onChange={e => setReviewed(e.target.checked)} />
        J'ai vérifié l'aperçu, les noms et les numéros : je comprends qu'une invitation payée n'est pas remboursée.
      </label>
      {blocked && <p role="alert" className="text-xs font-bold text-rose-700">Corrigez les points marqués ✕ pour pouvoir payer.</p>}
    </section>
  );
};

const OrderForm: React.FC<{ me: Me; d: Dashboard; onPaid: () => void }> = ({ me, d, onPaid }) => {
  const [mode, setMode] = useState<'group' | 'individual'>('group');
  const [template, setTemplate] = useState(d.design ? 'custom' : (me.templates.find(x => x.occasion === d.event.category)?.id || me.templates[0].id));
  const [groups, setGroups] = useState<GroupDraft[]>([{ table: '', members: [{ name: '', phone: '' }] }]);
  const [guests, setGuests] = useState<Person[]>([{ name: '', phone: '' }]);
  const [payPhone, setPayPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [order, setOrder] = useState<any>(null);
  const count = mode === 'group' ? groups.reduce((n, g) => n + g.members.length, 0) : guests.length;
  const unit = unitPriceFor(me.priceUSD, me.priceTiers, count);
  // 3.10.92 : un événement non publié se publie en payant les frais de publication, ajoutés à sa première commande.
  const fee = d.event.published ? 0 : (d.publishFeeUSD ?? me.publishFeeUSD ?? 0);
  const total = Math.round((fee + count * unit) * 100) / 100;
  const [reviewed, setReviewed] = useState(false);
  const [blocked, setBlocked] = useState(true);
  const [design, setDesign] = useState<Design>(d.design || DESIGN_PRESETS[0].design(me.designOptions.icons[0]));
  const custom = template === 'custom';
  const tpl: Template = custom ? designToTemplate(design) : (me.templates.find(x => x.id === template) || me.templates[0]);

  // Après le lancement du paiement : on interroge la commande jusqu'à confirmation.
  useEffect(() => {
    if (!order || order.status !== 'pending') return;
    const t = setInterval(async () => {
      try { const r = await api<{ order: any }>('GET', `/api/orders/${order.id}`); setOrder(r.order); if (r.order.status === 'paid') onPaid(); } catch { /* nouvelle tentative */ }
    }, 4000);
    return () => clearInterval(t);
  }, [order, onPaid]);

  if (order) {
    return (
      <section className="space-y-3 rounded-2xl border-2 border-slate-200 bg-white p-4">
        <h4 className="text-sm font-black text-slate-950">Commande {order.reference} — {order.quantity} invitation(s) — {usd(order.totalUSD)}</h4>
        {order.status === 'pending' && <>
          <p className="text-sm text-slate-800">{order.paymentAction?.message || 'Validez la demande de paiement Mobile Money sur votre téléphone. Les invitations sont émises et les SMS partent dès la confirmation.'}</p>
          {order.provider === 'simulation' && <div className="flex gap-2"><button className={btn} onClick={async () => { const r = await api<{ order: any }>('POST', `/api/orders/${order.id}/simulate`, { outcome: 'paid' }); setOrder(r.order); if (r.order.status === 'paid') onPaid(); }}>Simuler : payer (MODE TEST)</button><button className={btn2} onClick={async () => setOrder((await api<{ order: any }>('POST', `/api/orders/${order.id}/simulate`, { outcome: 'failed' })).order)}>Simuler : refus</button></div>}
        </>}
        {order.status === 'paid' && <p className="text-sm font-bold text-emerald-700">Paiement confirmé : les invitations sont émises, les SMS partent.</p>}
        {['failed', 'expired'].includes(order.status) && <><p className="text-sm font-bold text-rose-700">{order.failureReason || 'Paiement non abouti. Rien n\'a été débité ni émis.'}</p><button className={btn2} onClick={() => setOrder(null)}>Recommencer</button></>}
      </section>
    );
  }

  const submit = async () => {
    setBusy(true); setErr(null);
    try {
      if (custom) await api('PUT', `/api/host/events/${d.event.id}/design`, flatDesign(design));
      const body = mode === 'group' ? { mode, template, payPhone: payPhone || undefined, groups: groups.map(g => ({ table: g.table, members: g.members })) } : { mode, template, payPhone: payPhone || undefined, guests };
      setOrder((await api<{ order: any }>('POST', `/api/host/events/${d.event.id}/orders`, body)).order);
    } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  };
  const personRow = (p: Person, set: (p: Person) => void, del: (() => void) | null, key: number) => (
    <div key={key} className="flex flex-wrap gap-2">
      <input aria-label="Nom complet" className={`${field} flex-1 min-w-[10rem]`} placeholder="Nom complet" value={p.name} onChange={e => set({ ...p, name: e.target.value })} />
      <input aria-label="Téléphone" inputMode="tel" className={`${field} w-40`} placeholder="0812345678" value={p.phone} onChange={e => set({ ...p, phone: e.target.value })} />
      {del && <button type="button" className={btn2} onClick={del} aria-label="Retirer cette personne">✕</button>}
    </div>
  );
  return (
    <section className="space-y-4 rounded-2xl border-2 border-slate-200 bg-white p-4">
      <div className="flex gap-2" role="tablist" aria-label="Type d'invitation">
        <button role="tab" aria-selected={mode === 'group'} className={mode === 'group' ? btn : btn2} onClick={() => setMode('group')}>Par groupe (table)</button>
        <button role="tab" aria-selected={mode === 'individual'} className={mode === 'individual' ? btn : btn2} onClick={() => setMode('individual')}>Par individu</button>
      </div>
      <p className="text-xs text-slate-600">{mode === 'group' ? 'Un groupe porte le nom de la table. Chaque personne du groupe reçoit SA propre invitation, avec un QR code distinct et unique.' : 'Une invitation pour une seule personne.'} {usd(me.priceUSD)} par invitation, payés avant l'émission.</p>
      {fee > 0 && <p className="rounded-lg bg-sky-50 px-3 py-2 text-[11px] font-bold text-sky-900">Publication de l'événement : {usd(fee)}, une seule fois (ajoutés à votre première commande). Ensuite, seules les invitations sont facturées.</p>}
      {d.event.published && <p className="text-[11px] font-bold text-emerald-700">✓ Événement publié.</p>}
      <TemplatePicker templates={me.templates} value={template} onChange={setTemplate} category={d.event.category} custom={design} />
      {custom && <DesignEditor design={design} setDesign={setDesign} options={me.designOptions} event={d.event} guestGroup={mode === 'group' ? (groups[0]?.table || 'Table') : null} />}
      {mode === 'group' ? (
        <div className="space-y-3">
          {groups.map((g, gi) => (
            <div key={gi} className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-3">
              <div className="flex gap-2"><input aria-label="Nom du groupe (table)" className={field} placeholder="Nom du groupe — ex. Table Famille" value={g.table} onChange={e => setGroups(groups.map((x, i) => i === gi ? { ...x, table: e.target.value } : x))} />{groups.length > 1 && <button type="button" className={btn2} onClick={() => setGroups(groups.filter((_, i) => i !== gi))}>Retirer</button>}</div>
              {g.members.map((m, mi) => personRow(m, p => setGroups(groups.map((x, i) => i === gi ? { ...x, members: x.members.map((y, j) => j === mi ? p : y) } : x)), g.members.length > 1 ? () => setGroups(groups.map((x, i) => i === gi ? { ...x, members: x.members.filter((_, j) => j !== mi) } : x)) : null, mi))}
              <button type="button" className={btn2} onClick={() => setGroups(groups.map((x, i) => i === gi ? { ...x, members: [...x.members, { name: '', phone: '' }] } : x))}>+ Ajouter une personne à ce groupe</button>
            </div>
          ))}
          <button type="button" className={btn2} onClick={() => setGroups([...groups, { table: '', members: [{ name: '', phone: '' }] }])}>+ Ajouter un groupe</button>
        </div>
      ) : (
        <div className="space-y-2">
          {guests.map((g, i) => personRow(g, p => setGuests(guests.map((x, j) => j === i ? p : x)), guests.length > 1 ? () => setGuests(guests.filter((_, j) => j !== i)) : null, i))}
          <button type="button" className={btn2} onClick={() => setGuests([...guests, { name: '', phone: '' }])}>+ Ajouter un invité</button>
        </div>
      )}
      <PreviewPanel
        d={d} tpl={tpl} custom={custom} design={design} mode={mode} people={mode === 'group' ? groups.flatMap(g => g.members.map(m => ({ ...m, group: g.table }))) : guests.map(g => ({ ...g, group: '' }))}
        count={count} unit={unit} fee={fee} total={total} reviewed={reviewed} setReviewed={setReviewed} onProblems={setBlocked}
      />
      <label className="block text-xs font-bold text-slate-700">Numéro Mobile Money qui paie (si différent du vôtre)<input inputMode="tel" className={field} value={payPhone} onChange={e => setPayPhone(e.target.value)} placeholder="0812345678" /></label>
      <Err msg={err} />
      {custom && designProblem(design) && <p role="alert" className="text-xs font-bold text-rose-700">Modèle personnalisé : {designProblem(design)}</p>}
      {!me.payment.available && <p className="text-xs font-bold text-amber-800">Le paiement Mobile Money n'est pas disponible pour le moment : vous pouvez préparer votre modèle, mais pas commander.</p>}
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm font-black text-slate-950">{fee > 0 && <>Publication de l'événement {usd(fee)} + </>}{count} invitation(s) × {usd(unit)} = {usd(total)}{unit < me.priceUSD && <span className="ml-2 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-bold text-emerald-800">tarif dégressif</span>}</p><button disabled={busy || !me.payment.available || (custom && !!designProblem(design)) || blocked || !reviewed} title={!reviewed ? 'Vérifiez l\'aperçu et cochez la confirmation avant de payer' : undefined} className={btn} onClick={submit}>{busy ? 'Envoi…' : `Payer ${usd(total)}`}</button></div>
      <p className="rounded-lg bg-amber-50 px-3 py-2 text-[11px] font-bold text-amber-900">Aucun remboursement : une invitation payée ne peut pas être remboursée (même si l'événement est annulé ou reporté). Vérifiez les noms et les numéros avant de payer.</p>
      <p className="text-[11px] text-slate-500">Après paiement, chaque invité reçoit un SMS avec le lien pour confirmer sa présence, au plus tard {me.rsvpDays} jours avant l'événement ; un rappel part la veille de cette date limite.</p>
    </section>
  );
};
