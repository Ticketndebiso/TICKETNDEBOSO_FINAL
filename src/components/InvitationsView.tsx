// src/components/InvitationsView.tsx — Invitations offertes (2.13.0), refonte « facile pour tout le monde » en 3.10.93.
//
// Règles de la plateforme (les mêmes qu'un billet) : un QR code = une personne = une seule entrée ; l'invitation
// consomme une place de la catégorie choisie ; un organisateur peut inviter jusqu'à 10 % de la capacité (plafond
// réglable par l'administrateur) ; chaque émission est inscrite au journal d'audit (sans les noms des invités) ;
// une invitation ne produit ni vente, ni commission, ni reversement.
//
// 3.10.93 : cinq étapes numérotées en langage simple, aperçu en direct de la vraie carte, modèles classés par occasion,
// photo facultative (une seule copie partagée par toutes les invitations de l'envoi, ou photo d'un envoi précédent),
// invités ajoutés un par un (ou collés en liste), message WhatsApp modifiable mais jamais obligatoire.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Camera, CheckCircle2, Copy, ExternalLink, ImagePlus, MessageCircle, Plus, Send, Trash2, XCircle } from 'lucide-react';
import { api, ApiError, waNumber, type ServerState } from '../lib/api';
import type { EventTicketPass } from '../types';
import { InvitationCard, fontOf, patternStyle } from './InvitationCard';
import { compressImage } from '../utils/image';

interface Template { id: string; name: string; icon: string; title: string; message: string; occasion?: string | null; pattern?: string; font?: string; colors: { from: string; to: string; accent: string; text: string } }
interface Guest { name: string; phone: string; seats: number }
interface Props { state: ServerState; onChanged: () => void; onNotify: (type: 'success' | 'error', message: string) => void }

const box = 'rounded-2xl border border-slate-200 bg-white p-4 shadow-sm space-y-3';
const field = 'w-full rounded-lg border border-slate-300 px-3 py-2 text-sm';
const bigBtn = 'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-black disabled:opacity-40';
const VARIABLES: Array<[string, string]> = [['{invite}', 'Nom de l\'invité'], ['{evenement}', 'Événement'], ['{date}', 'Date'], ['{heure}', 'Heure'], ['{lieu}', 'Lieu'], ['{organisateur}', 'Organisateur'], ['{lien}', 'Lien de l\'invitation']];
const PHOTO_MAX_BYTES = 380 * 1024; // le serveur accepte 400 Ko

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

/** « Nom ; téléphone ; places » — une personne par ligne (téléphone et places facultatifs), pour coller une liste. */
function parseGuests(text: string): Guest[] {
  return text.split('\n').map(l => l.trim()).filter(Boolean).map(l => {
    const [name, phone, seats] = l.split(/[;\t]/).map(x => x.trim());
    const n = seats ? Math.floor(Number(seats)) : 1;
    return { name, phone: phone || '', seats: Number.isFinite(n) && n >= 1 && n <= 5 ? n : 1 };
  }).filter(g => g.name);
}
const sameGuest = (a: Guest, b: Guest) => a.name.trim().toLowerCase() === b.name.trim().toLowerCase() && a.phone.trim() === b.phone.trim();

/** Numéro d'étape : rond coloré + titre + aide en une phrase. */
const Step: React.FC<{ n: number; title: string; help?: string; optional?: boolean; children: React.ReactNode }> = ({ n, title, help, optional, children }) => (
  <section className={box} aria-labelledby={`etape-${n}`}>
    <div className="flex items-start gap-3">
      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-900 text-sm font-black text-white" aria-hidden="true">{n}</span>
      <div>
        <h3 id={`etape-${n}`} className="text-base font-black text-slate-900">{title}{optional && <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">facultatif</span>}</h3>
        {help && <p className="text-xs text-slate-600">{help}</p>}
      </div>
    </div>
    {children}
  </section>
);

export const InvitationsView: React.FC<Props> = ({ state, onChanged, onNotify }) => {
  const [templates, setTemplates] = useState<Template[]>([]);
  const [maxPercent, setMaxPercent] = useState(10);
  const events = useMemo(() => state.events.filter(e => !(e as any).cancelled && !(e as any).closed && e.status !== 'completed'), [state.events]);
  const [eventId, setEventId] = useState('');
  const [tierName, setTierName] = useState('');
  const [tplId, setTplId] = useState('');
  const [occasion, setOccasion] = useState('');
  const [message, setMessage] = useState('');
  const [note, setNote] = useState('');
  const [photo, setPhoto] = useState<string | null>(null); // image prête à envoyer (data URL)
  const [photoId, setPhotoId] = useState<string | null>(null); // photo d'un envoi précédent
  const [photoBusy, setPhotoBusy] = useState(false);
  const [guests, setGuests] = useState<Guest[]>([]);
  const [draft, setDraft] = useState<Guest>({ name: '', phone: '', seats: 1 });
  const [pasteText, setPasteText] = useState('');
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<EventTicketPass[]>([]);
  const fileRef = useRef<HTMLInputElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api<{ templates: Template[]; maxPercent: number }>('GET', '/api/invitation-templates')
      .then(r => { setTemplates(r.templates); setMaxPercent(r.maxPercent); setTplId(id => id || r.templates[0]?.id || ''); })
      .catch(e => onNotify('error', e instanceof ApiError ? e.message : 'Modèles indisponibles.'));
  }, [onNotify]);
  useEffect(() => { if (!eventId && events[0]) setEventId(events[0].id); }, [events, eventId]);
  const ev: any = events.find(e => e.id === eventId);
  const tiers: any[] = ev?.tiers || [];
  useEffect(() => { if (ev && !tiers.some(t => t.name === tierName)) setTierName(tiers.find(t => t.capacity - t.sold > 0)?.name || tiers[0]?.name || ''); }, [ev, tiers, tierName]);
  // Changer d'événement : la photo d'un autre événement ne suit pas.
  useEffect(() => { setPhotoId(null); setCreated([]); }, [eventId]);
  const tpl = templates.find(t => t.id === tplId) || templates[0];
  useEffect(() => { if (tpl) setMessage(tpl.message); }, [tpl?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const occasions = useMemo(() => Array.from(new Set(templates.map(t => t.occasion).filter(Boolean))) as string[], [templates]);
  const shown = occasion ? templates.filter(t => t.occasion === occasion) : templates;

  const places = guests.reduce((n, g) => n + g.seats, 0);
  const tier = tiers.find(t => t.name === tierName);
  const left = tier ? Math.max(0, tier.capacity - tier.sold) : 0;
  const capacity = tiers.reduce((n, t) => n + (t.capacity || 0), 0);
  const mine = useMemo(() => state.passes.filter(p => p.isInvitation && p.eventId === eventId), [state.passes, eventId]);
  const active = mine.filter(p => p.status !== 'cancelled').length;
  const cap = Math.max(1, Math.floor(capacity * maxPercent / 100));
  // Photos déjà envoyées pour cet événement (réutilisables sans nouvel envoi).
  const pastPhotos = useMemo(() => Array.from(new Set(mine.filter(p => p.status !== 'cancelled').map(p => (p.invitation as any)?.photoId as string | undefined).filter(Boolean))) as string[], [mine]);
  const photoSrc = photo || (photoId ? `/api/public/media/${photoId}` : null);

  const addGuest = () => {
    const name = draft.name.trim();
    if (!name) { onNotify('error', 'Écrivez le nom de l\'invité.'); nameRef.current?.focus(); return; }
    const g = { name, phone: draft.phone.trim(), seats: draft.seats };
    if (guests.some(x => sameGuest(x, g))) { onNotify('error', `${name} est déjà dans la liste.`); return; }
    setGuests([...guests, g]);
    setDraft({ name: '', phone: '', seats: 1 });
    nameRef.current?.focus();
  };
  const addPasted = () => {
    const list = parseGuests(pasteText);
    if (!list.length) { onNotify('error', 'Rien à ajouter : écrivez un invité par ligne.'); return; }
    const next = [...guests];
    let skipped = 0;
    for (const g of list) { if (next.some(x => sameGuest(x, g))) skipped++; else next.push(g); }
    setGuests(next);
    setPasteText('');
    onNotify('success', `${list.length - skipped} invité(s) ajouté(s)${skipped ? `, ${skipped} déjà présent(s)` : ''}.`);
  };

  const pickPhoto = async (file?: File | null) => {
    if (!file) return;
    setPhotoBusy(true);
    try { setPhoto(await compressImage(file, { maxSide: 1000, maxBytes: PHOTO_MAX_BYTES })); setPhotoId(null); }
    catch (e) { onNotify('error', e instanceof Error ? e.message : 'Photo illisible.'); }
    finally { setPhotoBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  };

  const create = async () => {
    if (!ev || !tpl) return;
    setBusy(true);
    try {
      const r = await api<{ result: { passes: EventTicketPass[] } }>('POST', `/api/events/${ev.id}/invitations`, {
        tierName, template: tpl.id, message, note, guests,
        ...(photo ? { photo } : photoId ? { photoId } : {}),
      });
      setCreated(r.result.passes);
      onNotify('success', `${r.result.passes.length} invitation(s) créée(s).`);
      setGuests([]); setPhoto(null);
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

  if (state.settings.invitationsTab?.enabled === false) return <section className={box}><h2 className="text-base font-black text-slate-900">Invitations</h2><p className="text-sm text-slate-600">Ce service est désactivé par la direction. Les invitations déjà envoyées restent valables.</p></section>;
  if (!events.length) return <section className={box}><h2 className="text-base font-black text-slate-900">Invitations</h2><p className="text-sm text-slate-600">Aucun événement en cours : créez d'abord un événement.</p></section>;

  const previewName = guests[0]?.name || 'Nom de l\'invité';
  const tooMany = places > left;
  const canSend = !busy && !!tpl && guests.length > 0 && !tooMany;
  const actionButton = 'inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold';

  return (
    <div className="space-y-4">
      <header className="space-y-1">
        <h2 className="text-lg font-black text-slate-900">Invitations</h2>
        <p className="max-w-3xl text-xs text-slate-600">
          Une invitation est un billet gratuit au nom de la personne invitée : elle reçoit un lien avec son QR code personnel, qu'elle présente à l'entrée (une seule entrée par QR code).
          Elle prend une place de la catégorie choisie et n'apporte ni vente, ni commission. Suivez les 5 étapes ci-dessous ; l'aperçu de la carte se met à jour tout seul.
        </p>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-4">
          <Step n={1} title="Pour quel événement ?" help="Choisissez l'événement, puis la catégorie de places à utiliser pour vos invités.">
            <div className="grid gap-3 md:grid-cols-2">
              <label className="text-xs font-bold text-slate-700">Événement
                <select className={field} value={eventId} onChange={e => setEventId(e.target.value)}>{events.map(e => <option key={e.id} value={e.id}>{e.title} — {new Date(e.eventDate).toLocaleDateString('fr-FR')}</option>)}</select>
              </label>
              <label className="text-xs font-bold text-slate-700">Catégorie de places
                <select className={field} value={tierName} onChange={e => setTierName(e.target.value)}>{tiers.map(t => <option key={t.name} value={t.name}>{t.name} — {Math.max(0, t.capacity - t.sold)} place(s) libre(s)</option>)}</select>
              </label>
            </div>
            <p className="text-[11px] text-slate-500">Invitations actives pour cet événement : {active} sur {cap} autorisées ({maxPercent} % de la capacité). Jusqu'à 100 places par envoi, 5 places par invité.</p>
          </Step>

          <Step n={2} title="Choisissez un modèle" help="Touchez le modèle qui ressemble à votre occasion. Vous verrez le résultat à droite.">
            {occasions.length > 1 && (
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filtrer les modèles par occasion">
                {['', ...occasions].map(o => (
                  <button key={o || 'tous'} type="button" onClick={() => setOccasion(o)} aria-pressed={occasion === o}
                    className={`rounded-full border px-3 py-1.5 text-xs font-bold ${occasion === o ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>{o || 'Tous les modèles'}</button>
                ))}
              </div>
            )}
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              {shown.map(t => {
                const on = t.id === tpl?.id;
                return (
                  <button key={t.id} type="button" onClick={() => setTplId(t.id)} aria-pressed={on} aria-label={`Modèle ${t.name}`}
                    className={`relative overflow-hidden rounded-2xl p-3 text-left shadow-sm ring-2 ring-offset-2 ${on ? 'ring-slate-900' : 'ring-transparent'}`}
                    style={{ background: `linear-gradient(135deg, ${t.colors.from}, ${t.colors.to})`, color: t.colors.text, fontFamily: fontOf(t.font), minHeight: '7rem' }}>
                    <span aria-hidden className="pointer-events-none absolute inset-0" style={patternStyle(t.pattern, t.colors.accent)} />
                    <span className="relative block text-2xl" aria-hidden="true">{t.icon}</span>
                    <span className="relative mt-1 block text-xs font-black" style={{ color: t.colors.accent }}>{t.name}</span>
                    <span className="relative block text-[11px] opacity-90">{t.title}</span>
                    {on && <CheckCircle2 className="absolute right-2 top-2 h-5 w-5" style={{ color: t.colors.accent }} aria-label="Modèle choisi" />}
                  </button>
                );
              })}
            </div>
          </Step>

          <Step n={3} title="Ajoutez une photo" optional help="Une photo (couple, famille, affiche, lieu…) s'affichera sur la carte de chaque invité. Elle est réduite automatiquement.">
            <input ref={fileRef} type="file" accept="image/*" className="sr-only" id="photo-invitation" onChange={e => pickPhoto(e.target.files?.[0])} />
            {photoSrc ? (
              <div className="flex flex-wrap items-center gap-3">
                <img src={photoSrc} alt="Photo choisie pour les invitations" className="h-24 w-24 rounded-xl border border-slate-300 object-cover" />
                <div className="flex flex-wrap gap-2">
                  <label htmlFor="photo-invitation" className={`${actionButton} cursor-pointer border-slate-300 text-slate-800`}><Camera className="h-4 w-4" /> Changer de photo</label>
                  <button type="button" onClick={() => { setPhoto(null); setPhotoId(null); }} className={`${actionButton} border-rose-400 text-rose-800`}><Trash2 className="h-4 w-4" /> Retirer la photo</button>
                </div>
              </div>
            ) : (
              <label htmlFor="photo-invitation" className={`flex cursor-pointer flex-col items-center justify-center gap-1 rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 px-4 py-6 text-center text-sm font-bold text-slate-700 hover:bg-slate-100 ${photoBusy ? 'opacity-60' : ''}`}>
                <ImagePlus className="h-7 w-7" aria-hidden="true" />
                {photoBusy ? 'Préparation de la photo…' : 'Touchez ici pour choisir une photo'}
                <span className="text-[11px] font-normal text-slate-500">Depuis votre galerie ou l'appareil photo (JPEG, PNG ou WebP)</span>
              </label>
            )}
            {pastPhotos.length > 0 && (
              <div>
                <p className="text-[11px] font-bold text-slate-600">Ou réutilisez une photo déjà envoyée pour cet événement :</p>
                <div className="mt-1 flex flex-wrap gap-2">
                  {pastPhotos.map(id => (
                    <button key={id} type="button" onClick={() => { setPhotoId(id); setPhoto(null); }} aria-pressed={photoId === id} aria-label="Réutiliser cette photo"
                      className={`overflow-hidden rounded-lg ring-2 ${photoId === id ? 'ring-slate-900' : 'ring-transparent'}`}><img src={`/api/public/media/${id}`} alt="" className="h-14 w-14 object-cover" /></button>
                  ))}
                </div>
              </div>
            )}
          </Step>

          <Step n={4} title="Ajoutez vos invités" help="Écrivez le nom, puis touchez « Ajouter ». Le téléphone sert à envoyer l'invitation par WhatsApp. Une personne avec des accompagnants : indiquez le nombre de places.">
            <form className="grid gap-2 sm:grid-cols-[minmax(0,2fr)_minmax(0,1.4fr)_6rem_auto] sm:items-end" onSubmit={e => { e.preventDefault(); addGuest(); }}>
              <label className="text-xs font-bold text-slate-700">Nom
                <input ref={nameRef} className={field} value={draft.name} maxLength={120} autoComplete="off" placeholder="Ex. : Grace Ilunga" onChange={e => setDraft({ ...draft, name: e.target.value })} />
              </label>
              <label className="text-xs font-bold text-slate-700">Téléphone (WhatsApp)
                <input className={field} value={draft.phone} maxLength={40} inputMode="tel" autoComplete="off" placeholder="Ex. : 0821000001" onChange={e => setDraft({ ...draft, phone: e.target.value })} />
              </label>
              <label className="text-xs font-bold text-slate-700">Places
                <select className={field} value={draft.seats} onChange={e => setDraft({ ...draft, seats: Number(e.target.value) })}>{[1, 2, 3, 4, 5].map(n => <option key={n} value={n}>{n}</option>)}</select>
              </label>
              <button type="submit" className={`${bigBtn} border border-slate-900 bg-white text-slate-900`}><Plus className="h-4 w-4" /> Ajouter</button>
            </form>
            {guests.length > 0 && (
              <ul className="divide-y divide-slate-100 rounded-xl border border-slate-200 text-sm" aria-label="Invités à inviter">
                {guests.map((g, i) => (
                  <li key={`${g.name}|${g.phone}`} className="flex items-center justify-between gap-2 px-3 py-2">
                    <span className="min-w-0 truncate"><strong>{g.name}</strong>{g.phone && <span className="text-slate-500"> · {g.phone}</span>}{g.seats > 1 && <span className="ml-1 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold">{g.seats} places</span>}</span>
                    <button type="button" onClick={() => setGuests(guests.filter((_, j) => j !== i))} aria-label={`Retirer ${g.name}`} className="rounded-lg p-1.5 text-rose-700 hover:bg-rose-50"><Trash2 className="h-4 w-4" /></button>
                  </li>
                ))}
              </ul>
            )}
            <p className={`text-xs ${tooMany ? 'font-bold text-rose-700' : 'text-slate-600'}`}>
              {guests.length} invité(s), {places} place(s){tier ? ` — ${left} libre(s) en ${tier.name}` : ''}. {tooMany ? 'Il n\'y a pas assez de places libres : retirez des invités ou changez de catégorie.' : 'Chaque place a son propre QR code.'}
            </p>
            <details className="text-xs text-slate-700">
              <summary className="cursor-pointer font-bold">Vous avez déjà une liste ? Collez-la ici</summary>
              <label className="mt-2 block font-bold">Un invité par ligne : Nom ; téléphone ; nombre de places (téléphone et places facultatifs)
                <textarea className={`${field} mt-1 h-28 font-mono`} value={pasteText} onChange={e => setPasteText(e.target.value)} placeholder={'Grace Ilunga ; 0821000001\nFamille Mbuyi ; 0899000002 ; 3'} />
              </label>
              <button type="button" onClick={addPasted} className={`${actionButton} mt-2 border-slate-400 text-slate-800`}><Plus className="h-4 w-4" /> Ajouter ces invités</button>
            </details>
          </Step>

          <Step n={5} title="Vérifiez et envoyez" help="Si l'aperçu vous plaît, créez les invitations. Vous pourrez ensuite envoyer chaque carte par WhatsApp.">
            <label className="block text-xs font-bold text-slate-700">Un petit mot sur la carte
              <input className={field} value={note} onChange={e => setNote(e.target.value)} maxLength={300} placeholder="Ex. : Merci de venir nombreux." />
            </label>
            <details className="text-xs text-slate-700">
              <summary className="cursor-pointer font-bold">Modifier le message WhatsApp (déjà prêt, vous n'avez rien à changer)</summary>
              <textarea className={`${field} mt-2 h-24`} value={message} onChange={e => setMessage(e.target.value)} maxLength={600} aria-label="Message WhatsApp" />
              <p className="mt-1 text-[11px] text-slate-500">Touchez un mot pour l'ajouter à la fin du message ; il sera remplacé pour chaque invité :</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {VARIABLES.map(([v, label]) => <button key={v} type="button" onClick={() => setMessage(m => `${m}${m && !/\s$/.test(m) ? ' ' : ''}${v}`)} className="rounded-full border border-slate-300 px-2 py-1 text-[11px] font-bold text-slate-700">{label}</button>)}
              </div>
              {tpl && <button type="button" onClick={() => setMessage(tpl.message)} className="mt-2 text-[11px] font-bold text-slate-700 underline">Revenir au message du modèle</button>}
            </details>
            <button type="button" disabled={!canSend} onClick={create} className={`${bigBtn} w-full bg-slate-900 text-white sm:w-auto`}>
              <Send className="h-4 w-4" /> {busy ? 'Création…' : guests.length ? `Créer ${places} invitation${places > 1 ? 's' : ''}` : 'Ajoutez d\'abord un invité'}
            </button>
          </Step>

          {created.length > 0 && (
            <section className="rounded-2xl border-2 border-emerald-500 bg-emerald-50 p-4 space-y-3" role="status" aria-live="polite">
              <h3 className="flex items-center gap-2 text-base font-black text-emerald-900"><CheckCircle2 className="h-5 w-5" /> {created.length} invitation(s) prête(s) : envoyez-les maintenant</h3>
              <p className="text-xs text-emerald-900">Touchez « WhatsApp » à côté de chaque nom : le message est déjà écrit, avec le lien personnel de l'invité. Pas de numéro ? Utilisez « Copier le lien ».</p>
              <ul className="divide-y divide-emerald-200 text-sm">
                {created.map(p => (
                  <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span className="font-bold">{p.holderName}</span>
                    <span className="flex gap-1.5">
                      <button type="button" onClick={() => whatsapp(p)} className={`${actionButton} border-emerald-700 bg-white text-emerald-900`}><MessageCircle className="h-4 w-4" /> WhatsApp</button>
                      <button type="button" onClick={() => copy(p)} className={`${actionButton} border-slate-300 bg-white text-slate-800`}><Copy className="h-4 w-4" /> Copier le lien</button>
                    </span>
                  </li>
                ))}
              </ul>
              <button type="button" onClick={() => setCreated([])} className="text-xs font-bold text-emerald-900 underline">Fermer ce résumé</button>
            </section>
          )}
        </div>

        {/* Aperçu : la vraie carte, à côté du formulaire sur grand écran */}
        <aside className="lg:sticky lg:top-3 lg:self-start" aria-label="Aperçu de l'invitation">
          <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50 p-3">
            <p className="text-xs font-black text-slate-800">Aperçu de l'invitation{guests[0] ? '' : ' (nom d\'exemple)'}</p>
            {tpl && ev ? (
              <InvitationCard preview photoUrl={photoSrc}
                inv={{
                  guestName: previewName, group: null, passCode: 'APERCU', qrPayload: 'APERCU',
                  event: { title: ev.title, category: tpl.occasion || tpl.name, eventDate: ev.eventDate, venue: ev.venue || '', city: ev.city || '', organizerName: ev.organizerName || 'L\'organisateur', honorees: [], imageId: null },
                  card: { template: { id: tpl.id, name: tpl.name, icon: tpl.icon, title: tpl.title, colors: tpl.colors, pattern: tpl.pattern, font: tpl.font, occasion: tpl.occasion }, note: note.trim() || undefined, confirmation: '' },
                }} />
            ) : <p className="py-10 text-center text-xs text-slate-500">Chargement des modèles…</p>}
          </div>
        </aside>
      </div>

      <section className={box}>
        <h3 className="text-sm font-black text-slate-900">Invitations déjà créées pour cet événement ({mine.length})</h3>
        <ul className="divide-y divide-slate-100 text-xs">
          {mine.map(p => (
            <li key={p.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span><strong>{p.holderName}</strong> <span className="text-slate-500">· {p.tierName} · {p.passCode} · {p.status === 'valid' ? 'valide' : p.status === 'used' ? 'entrée faite' : p.status === 'cancelled' ? 'annulée' : 'bloquée'}{(p.invitation as any)?.photoId ? ' · avec photo' : ''}</span></span>
              {p.status !== 'cancelled' && (
                <span className="flex gap-1">
                  <a className={`${actionButton} border-slate-300 text-slate-700`} href={linkOf(p)} target="_blank" rel="noopener noreferrer"><ExternalLink className="h-3 w-3" /> Carte</a>
                  <button type="button" onClick={() => copy(p)} className={`${actionButton} border-slate-300 text-slate-700`}><Copy className="h-3 w-3" /> Lien</button>
                  <button type="button" onClick={() => whatsapp(p)} className={`${actionButton} border-emerald-600 text-emerald-800`}><MessageCircle className="h-3 w-3" /> WhatsApp</button>
                  {p.status === 'valid' && <button type="button" onClick={() => cancel(p)} className={`${actionButton} border-rose-400 text-rose-800`}><XCircle className="h-3 w-3" /> Annuler</button>}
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
