// src/components/InvitationsView.tsx — Invitations (2.13.0) : billets GRATUITS et nominatifs, avec modèles pré-établis.
//
// Règles de la plateforme (les mêmes qu'un billet) : un QR code = une personne = une seule entrée ; l'invitation
// consomme une place de la catégorie choisie ; un organisateur peut inviter jusqu'à 10 % de la capacité (plafond
// réglable par l'administrateur) ; chaque émission est inscrite au journal d'audit (sans les noms des invités) ;
// une invitation ne produit ni vente, ni commission, ni reversement.
import React, { useEffect, useMemo, useState } from 'react';
import { Copy, ExternalLink, MessageCircle, Send, XCircle } from 'lucide-react';
import { api, ApiError, waNumber, type ServerState } from '../lib/api';
import type { EventTicketPass } from '../types';

interface Template { id: string; name: string; icon: string; title: string; message: string; colors: { from: string; to: string; accent: string; text: string } }
interface Props { state: ServerState; onChanged: () => void; onNotify: (type: 'success' | 'error', message: string) => void }

const box = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3';
const field = 'w-full rounded border border-slate-300 px-2 py-1.5 text-sm';

/** Variables du message (même règle que le serveur : date et heure de Kinshasa). */
function vars(ev: any, guest: string, link: string): Record<string, string> {
  const d = new Date(ev.eventDate);
  const ok = !Number.isNaN(d.getTime());
  const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Kinshasa', ...o }).format(d);
  return {
    invite: guest, evenement: ev.title,
    date: ok ? fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }) : '',
    heure: ok ? fmt({ hour: '2-digit', minute: '2-digit' }).replace(':', ' h ') : '',
    lieu: [ev.venue, ev.city].filter(Boolean).join(', '), organisateur: ev.organizerName || 'L\'organisateur', lien: link,
  };
}
const render = (text: string, v: Record<string, string>) => String(text || '').replace(/\{(\w+)\}/g, (m, k) => (v[k] !== undefined ? v[k] : m));
const linkOf = (p: EventTicketPass) => `${window.location.origin}/billet?c=${encodeURIComponent(p.passCode)}&s=${encodeURIComponent(String(p.qrSignature || '').replace(/^HMAC-SHA256:/, ''))}`;

/** « Nom ; téléphone ; places » — une personne par ligne (téléphone et places facultatifs). */
function parseGuests(text: string) {
  return text.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const [name, phone, seats] = l.split(/[;\t]/).map(x => x.trim());
    return { name, phone: phone || '', seats: seats ? Number(seats) : 1 };
  });
}

export const InvitationsView: React.FC<Props> = ({ state, onChanged, onNotify }) => {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [maxPercent, setMaxPercent] = useState(10);
  const events = useMemo(() => state.events.filter(e => !(e as any).cancelled && !(e as any).closed && e.status !== 'completed'), [state.events]);
  const [eventId, setEventId] = useState('');
  const [tierName, setTierName] = useState('');
  const [tplId, setTplId] = useState('concert');
  const [message, setMessage] = useState('');
  const [note, setNote] = useState('');
  const [guestsText, setGuestsText] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ templates: Template[]; maxPercent: number }>('GET', '/api/invitation-templates')
      .then(r => { setTemplates(r.templates); setMaxPercent(r.maxPercent); })
      .catch(e => onNotify('error', e instanceof ApiError ? e.message : 'Modèles indisponibles.'));
  }, [onNotify]);
  useEffect(() => { if (!eventId && events[0]) setEventId(events[0].id); }, [events, eventId]);
  const ev: any = events.find(e => e.id === eventId);
  const tiers: any[] = ev?.tiers || [];
  useEffect(() => { if (ev && !tiers.some(t => t.name === tierName)) setTierName(tiers.find(t => t.capacity - t.sold > 0)?.name || tiers[0]?.name || ''); }, [ev, tiers, tierName]);
  const tpl = templates.find(t => t.id === tplId) || templates[0];
  useEffect(() => { if (tpl) setMessage(tpl.message); }, [tplId, tpl?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const guests = parseGuests(guestsText);
  const places = guests.reduce((n, g) => n + (Number.isFinite(g.seats) && g.seats > 0 ? g.seats : 1), 0);
  const tier = tiers.find(t => t.name === tierName);
  const left = tier ? Math.max(0, tier.capacity - tier.sold) : 0;
  const capacity = tiers.reduce((n, t) => n + (t.capacity || 0), 0);
  const mine = useMemo(() => state.passes.filter(p => p.isInvitation && p.eventId === eventId), [state.passes, eventId]);
  const active = mine.filter(p => p.status !== 'cancelled').length;
  const cap = Math.max(1, Math.floor(capacity * maxPercent / 100));

  const create = async () => {
    if (!ev || !tpl) return;
    setBusy(true);
    try {
      const r = await api<{ result: { passes: EventTicketPass[] } }>('POST', `/api/events/${ev.id}/invitations`, { tierName, template: tpl.id, message, note, guests });
      onNotify('success', `${r.result.passes.length} invitation(s) créée(s).`);
      setGuestsText('');
      onChanged();
    } catch (e) { onNotify('error', e instanceof ApiError ? e.message : 'Création impossible.'); }
    finally { setBusy(false); }
  };
  const cancel = async (p: EventTicketPass) => {
    if (!window.confirm(`Annuler l'invitation de ${p.holderName} ? Sa place sera rendue.`)) return;
    try { await api('POST', `/api/invitations/${p.id}/cancel`, {}); onNotify('success', 'Invitation annulée.'); onChanged(); }
    catch (e) { onNotify('error', e instanceof ApiError ? e.message : 'Annulation impossible.'); }
  };
  const copy = async (p: EventTicketPass) => {
    try { await navigator.clipboard.writeText(linkOf(p)); onNotify('success', 'Lien copié.'); } catch { onNotify('error', 'Copie impossible : ouvrez le lien et copiez-le.'); }
  };
  const whatsapp = (p: EventTicketPass) => {
    const text = render(p.invitation?.message || tpl?.message || '', vars(ev, p.invitation?.guestName || p.holderName, linkOf(p)));
    const n = waNumber(p.holderPhone || '');
    window.open(`https://wa.me/${n}?text=${encodeURIComponent(text)}`, '_blank', 'noopener');
  };

  if (!events.length) return <section className={box}><h2 className="text-base font-black text-slate-900">Invitations</h2><p className="text-sm text-slate-600">Aucun événement en cours : créez d'abord un événement.</p></section>;

  return (
    <div className="space-y-4">
      <section className={box}>
        <h2 className="text-base font-black text-slate-900">Invitations</h2>
        <p className="max-w-3xl text-xs text-slate-600">
          Une invitation est un billet gratuit et nominatif : un QR code personnel, contrôlé au portique comme tout billet (une seule entrée). Elle prend une place de la catégorie choisie et n'apporte ni vente, ni commission.
          TNB vend les billets et contrôle les entrées : l'événement reste celui de l'organisateur.
        </p>
        <div className="grid gap-3 md:grid-cols-2">
          <label className="text-xs font-bold text-slate-700">Événement
            <select className={field} value={eventId} onChange={e => setEventId(e.target.value)}>{events.map(e => <option key={e.id} value={e.id}>{e.title} — {new Date(e.eventDate).toLocaleDateString('fr-FR')}</option>)}</select>
          </label>
          <label className="text-xs font-bold text-slate-700">Catégorie (une place est retirée de celle-ci)
            <select className={field} value={tierName} onChange={e => setTierName(e.target.value)}>{tiers.map(t => <option key={t.name} value={t.name}>{t.name} — {Math.max(0, t.capacity - t.sold)} place(s) libre(s)</option>)}</select>
          </label>
        </div>
        <p className="text-[11px] text-slate-500">Invitations actives : {active} sur {cap} autorisées aux organisateurs ({maxPercent} % de la capacité). Jusqu'à 100 places par envoi, 5 places par invité.</p>
      </section>

      <section className={box}>
        <h3 className="text-sm font-black text-slate-900">1. Choisissez un modèle</h3>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {templates.map(t => (
            <button key={t.id} type="button" onClick={() => setTplId(t.id)} aria-pressed={t.id === tplId}
              className={`rounded-2xl p-3 text-left shadow-sm ring-2 ${t.id === tplId ? 'ring-slate-900' : 'ring-transparent'}`}
              style={{ background: `linear-gradient(135deg, ${t.colors.from}, ${t.colors.to})`, color: t.colors.text }}>
              <span className="text-2xl" aria-hidden="true">{t.icon}</span>
              <span className="mt-1 block text-xs font-black" style={{ color: t.colors.accent }}>{t.name}</span>
              <span className="block text-[11px] opacity-90">{t.title}</span>
            </button>
          ))}
        </div>
        <label className="block text-xs font-bold text-slate-700">Message à envoyer (WhatsApp, SMS) — variables : {'{invite} {evenement} {date} {heure} {lieu} {organisateur} {lien}'}
          <textarea className={`${field} h-24`} value={message} onChange={e => setMessage(e.target.value)} maxLength={600} />
        </label>
        <label className="block text-xs font-bold text-slate-700">Mot de l'organisateur sur la carte (facultatif)
          <input className={field} value={note} onChange={e => setNote(e.target.value)} maxLength={300} placeholder="Ex. : Merci de venir nombreux." />
        </label>
      </section>

      <section className={box}>
        <h3 className="text-sm font-black text-slate-900">2. Ajoutez les invités</h3>
        <label className="block text-xs font-bold text-slate-700">Une personne par ligne : Nom ; téléphone ; nombre de places (facultatifs)
          <textarea className={`${field} h-36 font-mono`} value={guestsText} onChange={e => setGuestsText(e.target.value)} placeholder={'Grace Ilunga ; 0821000001\nFamille Mbuyi ; 0899000002 ; 3'} />
        </label>
        <p className="text-xs text-slate-600">{guests.length} invité(s), {places} place(s){tier ? ` — ${left} libre(s) en ${tier.name}` : ''}. Chaque place a son propre QR code.</p>
        <button type="button" disabled={busy || !guests.length || !tpl} onClick={create} className="inline-flex items-center gap-1 rounded-lg border border-slate-800 bg-slate-800 px-4 py-2 text-xs font-bold text-white disabled:opacity-40"><Send className="h-3.5 w-3.5" /> Créer les invitations</button>
      </section>

      <section className={box}>
        <h3 className="text-sm font-black text-slate-900">Invitations de cet événement ({mine.length})</h3>
        <ul className="divide-y divide-slate-100 text-xs">
          {mine.map(p => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span><strong>{p.holderName}</strong> <span className="text-slate-500">· {p.tierName} · {p.passCode} · {p.status === 'valid' ? 'valide' : p.status === 'used' ? 'entrée faite' : p.status === 'cancelled' ? 'annulée' : 'bloquée'}</span></span>
              {p.status !== 'cancelled' && (
                <span className="flex gap-1">
                  <a className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 font-bold text-slate-700" href={linkOf(p)} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-3 w-3" /> Carte</a>
                  <button type="button" onClick={() => copy(p)} className="inline-flex items-center gap-1 rounded border border-slate-300 px-2 py-1 font-bold text-slate-700"><Copy className="h-3 w-3" /> Lien</button>
                  <button type="button" onClick={() => whatsapp(p)} className="inline-flex items-center gap-1 rounded border border-emerald-600 px-2 py-1 font-bold text-emerald-800"><MessageCircle className="h-3 w-3" /> WhatsApp</button>
                  {p.status === 'valid' && <button type="button" onClick={() => cancel(p)} className="inline-flex items-center gap-1 rounded border border-rose-400 px-2 py-1 font-bold text-rose-800"><XCircle className="h-3 w-3" /> Annuler</button>}
                </span>
              )}
            </li>
          ))}
          {!mine.length && <li className="py-3 text-slate-500">Aucune invitation pour cet événement.</li>}
        </ul>
      </section>
    </div>
  );
};
