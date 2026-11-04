// Espace « Invitations numériques » (2.13.0) : mariage, fêtes, soirée de gala, conférence, réunion d'affaires.
// Étapes : compte (téléphone ou Google) → contrôle d'identité (KYC) → événement → invitations (0,62 $ pièce, payées
// avant émission) → suivi des réponses et de la présence.
import React, { useCallback, useEffect, useState } from 'react';
import { api, type ServerUser } from '../lib/api';
import { InvitationCard } from './InvitationCard';

type Kyc = { status: 'none' | 'pending' | 'approved' | 'rejected'; reason?: string; submittedAt?: string };
interface HostEvent { id: string; code: string; title: string; category: string; eventDate: string; venue: string; city: string; honorees: string[]; imageId?: string; organizerName: string; invitations: number; rsvpDeadline: string }
interface Template { id: string; name: string; icon: string; title: string; colors: { from: string; to: string; accent: string; text: string } }
interface Me { kyc: Kyc; categories: string[]; idTypes: string[]; templates: Template[]; priceUSD: number; maxPerOrder: number; rsvpDays: number; events: HostEvent[]; payment: { label: string; testMode: boolean; available: boolean } }
interface Row { passId: string; passCode: string; name: string; phone: string; group: string | null; rsvp: 'pending' | 'confirmed' | 'declined'; rsvpAt: string | null; rsvpLate: boolean; present: boolean; enteredAt: string | null; sms: string; overdue: boolean; link: string }
interface Dashboard {
  event: HostEvent; rsvpDeadline: string; priceUSD: number;
  totals: { invitations: number; confirmed: number; declined: number; pending: number; overdue: number; present: number; absent: number; smsSent: number; smsFailed: number; smsWaiting: number; confirmedAndAbsent: number; presentWithoutRsvp: number };
  groups: Array<{ name: string; total: number; confirmed: number; declined: number; pending: number; present: number; members: Row[] }>;
  individuals: Row[];
  orders: Array<{ id: string; reference: string; status: string; quantity: number; totalUSD: number; mode: string; createdAt: string }>;
}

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
export const HostSpace: React.FC<{ user: ServerUser | null; onNeedAuth: () => void }> = ({ user, onNeedAuth }) => {
  if (!user) {
    return (
      <section className="mx-auto max-w-2xl rounded-3xl border-2 border-slate-200 bg-white p-6 text-center">
        <h2 className="text-2xl font-black text-slate-950">Vos invitations numériques</h2>
        <p className="mt-2 text-sm text-slate-700">Mariage, fêtes, soirée de gala, conférence, réunion d'affaires : créez un compte, faites vérifier votre identité, puis envoyez à chaque invité son invitation personnelle avec QR code, pour 0,62 $ l'invitation. Vous suivez les réponses et la présence en direct.</p>
        <button type="button" onClick={onNeedAuth} className={`${btn} mt-4`}>Créer mon compte ou me connecter</button>
      </section>
    );
  }
  return <HostDashboardRoot />;
};

const HostDashboardRoot: React.FC = () => {
  const [me, setMe] = useState<Me | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => api<Me>('GET', '/api/host/me').then(setMe).catch(e => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);
  if (error && !me) return <Err msg={error} />;
  if (!me) return <p className="p-6 text-center text-sm text-slate-600">Chargement…</p>;
  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <KycBox me={me} reload={load} />
      {me.kyc.status === 'approved' && (open
        ? <EventDashboard me={me} id={open} onBack={() => { setOpen(null); load(); }} />
        : <>
          <EventForm me={me} onCreated={id => { load(); setOpen(id); }} />
          <section className="rounded-2xl border-2 border-slate-200 bg-white p-4">
            <h3 className="text-sm font-black text-slate-950">Mes événements ({me.events.length})</h3>
            {!me.events.length && <p className="mt-2 text-xs text-slate-600">Aucun événement pour l'instant.</p>}
            <ul className="mt-2 divide-y divide-slate-100">
              {me.events.map(e => (
                <li key={e.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0"><p className="truncate text-sm font-bold text-slate-900">{e.title}</p><p className="text-xs text-slate-600">{e.category} · {date(e.eventDate)} · {e.invitations} invitation(s)</p></div>
                  <button type="button" className={btn2} onClick={() => setOpen(e.id)}>Ouvrir</button>
                </li>
              ))}
            </ul>
          </section>
        </>)}
    </div>
  );
};

const KycBox: React.FC<{ me: Me; reload: () => void }> = ({ me, reload }) => {
  const [f, setF] = useState({ fullName: '', idType: me.idTypes[0], idNumber: '', address: '', phone: '' });
  const [doc, setDoc] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const k = me.kyc;
  if (k.status === 'approved') return <p className="rounded-2xl border border-emerald-300 bg-emerald-50 px-4 py-2 text-xs font-bold text-emerald-900">✔ Identité vérifiée (KYC). Vous pouvez créer vos événements et vos invitations.</p>;
  if (k.status === 'pending') return <p className="rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-semibold text-amber-900">Votre dossier d'identité est en cours de vérification par notre équipe. Vous pourrez créer votre événement dès sa validation.</p>;
  return (
    <form className="space-y-3 rounded-2xl border-2 border-slate-200 bg-white p-4" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setErr(null);
      try { await api('POST', '/api/host/kyc', { ...f, docDataUrl: doc }); reload(); } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
    }}>
      <h3 className="text-sm font-black text-slate-950">Vérification d'identité (obligatoire)</h3>
      {k.status === 'rejected' && <p className="rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-800">Dossier refusé : {k.reason || 'pièce non conforme'}. Vous pouvez le renvoyer.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-bold text-slate-700">Nom complet (comme sur la pièce)<input required className={field} value={f.fullName} onChange={e => setF({ ...f, fullName: e.target.value })} /></label>
        <label className="text-xs font-bold text-slate-700">Téléphone<input required inputMode="tel" className={field} value={f.phone} onChange={e => setF({ ...f, phone: e.target.value })} placeholder="0812345678" /></label>
        <label className="text-xs font-bold text-slate-700">Type de pièce<select className={field} value={f.idType} onChange={e => setF({ ...f, idType: e.target.value })}>{me.idTypes.map(t => <option key={t}>{t}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Numéro de la pièce<input required className={field} value={f.idNumber} onChange={e => setF({ ...f, idNumber: e.target.value })} /></label>
      </div>
      <label className="block text-xs font-bold text-slate-700">Adresse<input required className={field} value={f.address} onChange={e => setF({ ...f, address: e.target.value })} /></label>
      <label className="block text-xs font-bold text-slate-700">Photo de la pièce d'identité (lisible, en entier)
        <input required type="file" accept="image/*" className="mt-1 block text-xs" onChange={async e => { const file = e.target.files?.[0]; if (file) { try { setDoc(await readImage(file, 1400)); } catch (x: any) { setErr(x.message); } } }} />
      </label>
      <p className="text-[11px] text-slate-500">Votre pièce n'est vue que par l'administrateur de la plateforme, jamais affichée publiquement.</p>
      <Err msg={err} />
      <button disabled={busy || !doc} className={btn}>{busy ? 'Envoi…' : 'Envoyer mon dossier'}</button>
    </form>
  );
};

const EventForm: React.FC<{ me: Me; onCreated: (id: string) => void }> = ({ me, onCreated }) => {
  const [show, setShow] = useState(!me.events.length);
  const [f, setF] = useState({ category: me.categories[0], title: '', organizerName: '', venue: '', city: 'Kinshasa', eventDate: '', h1: '', h2: '' });
  const [img, setImg] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  if (!show) return <button type="button" className={btn} onClick={() => setShow(true)}>+ Nouvel événement</button>;
  const two = f.category === 'Mariage';
  return (
    <form className="space-y-3 rounded-2xl border-2 border-slate-200 bg-white p-4" onSubmit={async e => {
      e.preventDefault(); setBusy(true); setErr(null);
      try {
        const r = await api<{ event: HostEvent }>('POST', '/api/host/events', { category: f.category, title: f.title, organizerName: f.organizerName || undefined, venue: f.venue, city: f.city, eventDate: new Date(f.eventDate).toISOString(), honorees: [f.h1, two ? f.h2 : ''].filter(Boolean), imageDataUrl: img || undefined });
        onCreated(r.event.id);
      } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
    }}>
      <h3 className="text-sm font-black text-slate-950">Créer mon événement</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="text-xs font-bold text-slate-700">Catégorie<select className={field} value={f.category} onChange={e => setF({ ...f, category: e.target.value })}>{me.categories.map(c => <option key={c}>{c}</option>)}</select></label>
        <label className="text-xs font-bold text-slate-700">Intitulé de l'invitation<input required className={field} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} placeholder="Mariage de Jean et Marie" /></label>
        <label className="text-xs font-bold text-slate-700">Organisateur (affiché sur l'invitation)<input className={field} value={f.organizerName} onChange={e => setF({ ...f, organizerName: e.target.value })} placeholder="Votre nom, par défaut" /></label>
        <label className="text-xs font-bold text-slate-700">Date et heure<input required type="datetime-local" className={field} value={f.eventDate} onChange={e => setF({ ...f, eventDate: e.target.value })} /></label>
        <label className="text-xs font-bold text-slate-700">Lieu<input required className={field} value={f.venue} onChange={e => setF({ ...f, venue: e.target.value })} /></label>
        <label className="text-xs font-bold text-slate-700">Ville<input className={field} value={f.city} onChange={e => setF({ ...f, city: e.target.value })} /></label>
        <label className="text-xs font-bold text-slate-700">{two ? 'Premier marié (ou mariée)' : 'Personne à l\'honneur (facultatif)'}<input required={two} className={field} value={f.h1} onChange={e => setF({ ...f, h1: e.target.value })} /></label>
        {two && <label className="text-xs font-bold text-slate-700">Second marié (ou mariée)<input className={field} value={f.h2} onChange={e => setF({ ...f, h2: e.target.value })} /></label>}
      </div>
      <label className="block text-xs font-bold text-slate-700">Photo de la ou des personnes à l'honneur
        <input type="file" accept="image/*" className="mt-1 block text-xs" onChange={async e => { const file = e.target.files?.[0]; if (file) { try { setImg(await readImage(file)); } catch (x: any) { setErr(x.message); } } }} />
      </label>
      {img && <img src={img} alt="Aperçu de la photo" className="h-28 rounded-xl object-cover" />}
      <Err msg={err} />
      <div className="flex gap-2"><button disabled={busy} className={btn}>{busy ? 'Création…' : 'Créer l\'événement'}</button>{me.events.length > 0 && <button type="button" className={btn2} onClick={() => setShow(false)}>Annuler</button>}</div>
    </form>
  );
};

type Person = { name: string; phone: string };
type GroupDraft = { table: string; members: Person[] };

const EventDashboard: React.FC<{ me: Me; id: string; onBack: () => void }> = ({ me, id, onBack }) => {
  const [d, setD] = useState<Dashboard | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<'suivi' | 'creer'>('suivi');
  const load = useCallback(() => api<Dashboard>('GET', `/api/host/events/${id}/dashboard`).then(setD).catch(e => setErr(e.message)), [id]);
  useEffect(() => { load(); const t = setInterval(load, 20000); return () => clearInterval(t); }, [load]);
  if (!d) return <div><Err msg={err} /><p className="p-6 text-center text-sm text-slate-600">Chargement…</p></div>;
  const t = d.totals;
  const tile = (label: string, v: number, tone = 'text-slate-950') => <div className="rounded-xl border border-slate-200 bg-white p-3 text-center"><p className={`text-2xl font-black ${tone}`}>{v}</p><p className="text-[11px] font-bold text-slate-600">{label}</p></div>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><button type="button" className="text-xs font-bold text-slate-500 underline" onClick={onBack}>← Mes événements</button>
          <h3 className="text-lg font-black text-slate-950">{d.event.title}</h3><p className="text-xs text-slate-600">{d.event.category} · {date(d.event.eventDate)} · {d.event.venue}</p></div>
        <div className="flex gap-2"><button className={tab === 'suivi' ? btn : btn2} onClick={() => setTab('suivi')}>Suivi</button><button className={tab === 'creer' ? btn : btn2} onClick={() => setTab('creer')}>Créer des invitations</button></div>
      </div>
      <Err msg={err} />
      {tab === 'creer' ? <OrderForm me={me} d={d} onPaid={() => { load(); setTab('suivi'); }} /> : (
        <>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {tile('Invitations', t.invitations)}{tile('Confirmées', t.confirmed, 'text-emerald-700')}{tile('Sans réponse', t.pending, 'text-amber-700')}{tile('Déclinées', t.declined)}
            {tile('Présents à l\'entrée', t.present, 'text-emerald-700')}{tile('Confirmés absents', t.confirmedAndAbsent)}{tile('SMS envoyés', t.smsSent)}{tile('SMS en échec', t.smsFailed, t.smsFailed ? 'text-rose-700' : 'text-slate-950')}
          </div>
          <p className="text-xs text-slate-600">Date limite de confirmation : <strong>{date(d.rsvpDeadline)}</strong> ({me.rsvpDays} jours avant l'événement). {t.overdue > 0 && <strong className="text-rose-700">{t.overdue} invité(s) n'ont pas répondu à temps.</strong>}</p>
          <div className="flex gap-2"><a className={btn2} href={`/api/host/events/${id}/dashboard.csv`} download>Exporter en CSV</a><button className={btn2} onClick={load}>Actualiser</button></div>
          {d.groups.map(g => (
            <section key={g.name} className="rounded-2xl border-2 border-slate-200 bg-white p-3">
              <h4 className="text-sm font-black text-slate-950">Table « {g.name} » — {g.total} invité(s) · {g.confirmed} confirmé(s) · {g.present} présent(s)</h4>
              <RowsTable rows={g.members} reload={load} setErr={setErr} />
            </section>
          ))}
          {d.individuals.length > 0 && (
            <section className="rounded-2xl border-2 border-slate-200 bg-white p-3"><h4 className="text-sm font-black text-slate-950">Invités individuels ({d.individuals.length})</h4><RowsTable rows={d.individuals} reload={load} setErr={setErr} /></section>
          )}
          {d.orders.length > 0 && <p className="text-[11px] text-slate-500">Commandes : {d.orders.map(o => `${o.reference} (${o.quantity} × ${usd(d.priceUSD)} — ${o.status === 'paid' ? 'payée' : o.status === 'pending' ? 'en attente' : o.status})`).join(' · ')}</p>}
        </>
      )}
    </div>
  );
};

const RowsTable: React.FC<{ rows: Row[]; reload: () => void; setErr: (m: string | null) => void }> = ({ rows, reload, setErr }) => (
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
              <td className="text-right">
                {!r.present && <button className="text-[11px] font-bold text-rose-700 underline" onClick={async () => { if (!confirm(`Annuler l'invitation de ${r.name} ?`)) return; try { await api('POST', `/api/host/invitations/${r.passId}/cancel`, {}); reload(); } catch (x: any) { setErr(x.message); } }}>Retirer</button>}
                {r.sms === 'failed' && <button className="ml-2 text-[11px] font-bold text-slate-700 underline" onClick={() => navigator.clipboard?.writeText(`${window.location.origin}${r.link}`)}>Copier le lien</button>}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);

const OrderForm: React.FC<{ me: Me; d: Dashboard; onPaid: () => void }> = ({ me, d, onPaid }) => {
  const [mode, setMode] = useState<'group' | 'individual'>('group');
  const [template, setTemplate] = useState(me.templates.find(x => ({ 'Mariage': 'ceremonie', 'Fêtes': 'soiree', 'Soirée de gala': 'soiree' } as Record<string, string>)[d.event.category] === x.id)?.id || 'conference');
  const [groups, setGroups] = useState<GroupDraft[]>([{ table: '', members: [{ name: '', phone: '' }] }]);
  const [guests, setGuests] = useState<Person[]>([{ name: '', phone: '' }]);
  const [payPhone, setPayPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [order, setOrder] = useState<any>(null);
  const count = mode === 'group' ? groups.reduce((n, g) => n + g.members.length, 0) : guests.length;
  const total = Math.round(count * me.priceUSD * 100) / 100;
  const tpl = me.templates.find(x => x.id === template) || me.templates[0];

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
      <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Modèle de carte">
        {me.templates.map(x => <button key={x.id} type="button" role="radio" aria-checked={x.id === template} onClick={() => setTemplate(x.id)} className={`rounded-xl border-2 px-3 py-1.5 text-xs font-bold ${x.id === template ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 text-slate-700'}`}>{x.icon} {x.name}</button>)}
      </div>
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
      <details className="rounded-xl border border-slate-200 p-3"><summary className="cursor-pointer text-xs font-bold text-slate-700">Aperçu de la carte</summary>
        <div className="mt-3"><InvitationCard preview inv={{ guestName: 'Nom de l\'invité', group: mode === 'group' ? (groups[0]?.table || 'Table') : null, passCode: 'APERCU', qrPayload: 'APERCU', event: { ...d.event, imageId: d.event.imageId || null }, card: { template: tpl, confirmation: '' } }} /></div></details>
      <label className="block text-xs font-bold text-slate-700">Numéro Mobile Money qui paie (si différent du vôtre)<input inputMode="tel" className={field} value={payPhone} onChange={e => setPayPhone(e.target.value)} placeholder="0812345678" /></label>
      <Err msg={err} />
      <div className="flex flex-wrap items-center justify-between gap-3"><p className="text-sm font-black text-slate-950">{count} invitation(s) × {usd(me.priceUSD)} = {usd(total)}</p><button disabled={busy || !me.payment.available} className={btn} onClick={submit}>{busy ? 'Envoi…' : `Payer ${usd(total)}`}</button></div>
      <p className="text-[11px] text-slate-500">Après paiement, chaque invité reçoit un SMS avec le lien pour confirmer sa présence, au plus tard {me.rsvpDays} jours avant l'événement ; un rappel part la veille de cette date limite.</p>
    </section>
  );
};
