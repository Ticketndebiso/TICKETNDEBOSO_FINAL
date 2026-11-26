// Modification d'un événement déjà créé : photo, titre, catégorie, lieu, ville, date, présentation.
import React, { useRef, useState } from 'react';
import { ImagePlus, Trash2 } from 'lucide-react';
import type { TicketingEvent } from '../types';
import { api, ApiError } from '../lib/api';
import { compressImage } from '../utils/image';

export const EVENT_CATEGORIES = ['Concert & Festival', 'Conférence & Business', 'Formation & Masterclass', 'Sport & Match', 'Soirée & Gala'];

export interface EventEdit { title: string; category: string; venue: string; city: string; eventDate: string; endsAt: string; description: string; invitationsAllowed?: boolean; standardGates?: string[]; autoClose?: boolean }

/** Date ISO → valeur d'un champ datetime-local (heure locale). */
const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const EventEditModal: React.FC<{ event: TicketingEvent; isAdmin?: boolean; onClose: () => void; onSave: (data: EventEdit) => Promise<unknown> | void }> = ({ event, isAdmin, onClose, onSave }) => {
  const [f, setF] = useState({
    title: event.title, category: event.category as string, venue: event.venue, city: event.city || '',
    eventDate: toLocalInput(event.eventDate), endsAt: toLocalInput(event.endsAt || new Date(Date.parse(event.eventDate) + 6 * 3600_000).toISOString()), autoClose: !event.autoCloseOff, description: event.description || '', invitationsAllowed: event.invitationsAllowed !== false,
  });
  // 2.10.0 : portiques Standard (VIP et VVIP gérés d'office). Événement ancien sans portiques : à définir ici.
  const hasStd = event.tiers.some(t => t.name === 'Standard' && t.capacity > 0);
  const initialGates = (event.gates || []).filter(g => g.kind === 'Standard').map(g => g.name).join(', ');
  const [gatesText, setGatesText] = useState(initialGates);
  const [busy, setBusy] = useState(false);
  const [endError, setEndError] = useState('');
  const input = 'w-full rounded-xl border-2 border-sky-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800';
  // Photo : envoyée tout de suite (indépendamment du bouton Enregistrer).
  const [image, setImage] = useState<string | null>(event.imageId ? `/api/public/media/${event.imageId}` : null);
  const [imgBusy, setImgBusy] = useState(false);
  const [imgError, setImgError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const uploadImage = async (file: File) => {
    setImgBusy(true); setImgError(null);
    try {
      const dataUrl = await compressImage(file);
      const r = await api<{ result: TicketingEvent }>('PUT', `/api/events/${event.id}/image`, { dataUrl });
      setImage(r.result.imageId ? `/api/public/media/${r.result.imageId}` : null);
    } catch (e) { setImgError(e instanceof ApiError || e instanceof Error ? e.message : 'Envoi impossible.'); }
    finally { setImgBusy(false); if (fileRef.current) fileRef.current.value = ''; }
  };
  const removeImage = async () => {
    setImgBusy(true); setImgError(null);
    try { await api('PUT', `/api/events/${event.id}/image`, { remove: true }); setImage(null); }
    catch (e) { setImgError(e instanceof ApiError ? e.message : 'Suppression impossible.'); }
    finally { setImgBusy(false); }
  };
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <form
        role="dialog" aria-modal="true" aria-label="Modifier l'événement"
        className="max-h-[calc(100dvh-2rem)] w-full max-w-lg space-y-3 overflow-y-auto rounded-2xl border-2 border-sky-300 bg-white p-5 shadow-2xl text-xs"
        onSubmit={async e => {
          e.preventDefault();
          setBusy(true);
          const span = new Date(f.endsAt).getTime() - new Date(f.eventDate).getTime();
          if (!Number.isFinite(span) || span <= 0) { setBusy(false); setEndError('La fin doit être après le début.'); return; }
          if (span > 14 * 86400_000) { setBusy(false); setEndError('Un événement dure 14 jours au plus.'); return; }
          setEndError('');
          const names = gatesText.split(',').map(x => x.trim()).filter(Boolean);
          const { autoClose, ...rest } = f;
          try { await onSave({ ...rest, eventDate: new Date(f.eventDate).toISOString(), endsAt: new Date(f.endsAt).toISOString(), ...(isAdmin && autoClose !== !event.autoCloseOff ? { autoClose } : {}), ...(hasStd && gatesText !== initialGates && names.length ? { standardGates: names } : {}) }); onClose(); } catch { /* message affiché par l'application */ } finally { setBusy(false); }
        }}
      >
        <h2 className="text-base font-black text-slate-950">Modifier l'événement {event.code}</h2>
        <p className="text-slate-500">Les billets déjà vendus prennent automatiquement le nouveau titre, le lieu et la date (leurs QR codes restent valables).</p>
        <div className="space-y-1.5">
          <p className="font-bold text-slate-700">Photo (billetterie en ligne)</p>
          <div className="flex items-center gap-3">
            <div className="flex aspect-[16/9] w-40 shrink-0 items-center justify-center overflow-hidden rounded-xl border-2 border-sky-200 bg-slate-50 text-[11px] text-slate-400">
              {image ? <img src={image} alt="" className="h-full w-full object-cover" /> : 'Aucune photo'}
            </div>
            <div className="space-y-1.5">
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={e => { const f = e.target.files?.[0]; if (f) uploadImage(f); }} />
              <button type="button" disabled={imgBusy} onClick={() => fileRef.current?.click()} className="flex items-center gap-1.5 rounded-xl border-2 border-slate-800 px-3 py-1.5 font-bold text-slate-900 disabled:opacity-60"><ImagePlus className="h-4 w-4" /> {imgBusy ? 'Envoi…' : image ? 'Changer la photo' : 'Ajouter une photo'}</button>
              {image && <button type="button" disabled={imgBusy} onClick={removeImage} className="flex items-center gap-1.5 rounded-xl border-2 border-rose-300 px-3 py-1.5 font-bold text-rose-800 disabled:opacity-60"><Trash2 className="h-4 w-4" /> Retirer</button>}
              <p className="text-[11px] text-slate-500">Format paysage conseillé (16/9). L'image est compressée automatiquement.</p>
            </div>
          </div>
          {imgError && <p role="alert" className="font-bold text-rose-800">{imgError}</p>}
        </div>
        <label className="block font-bold text-slate-700">Titre
          <input required maxLength={120} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} className={input} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block font-bold text-slate-700">Catégorie
            <select value={f.category} onChange={e => setF({ ...f, category: e.target.value })} className={input}>
              {EVENT_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="block font-bold text-slate-700">Début (date et heure)
            <input type="datetime-local" required value={f.eventDate} onChange={e => {
              // Reporter le début décale la fin (même durée) ; elle reste modifiable ensuite.
              const keep = new Date(f.endsAt).getTime() - new Date(f.eventDate).getTime();
              const t = new Date(e.target.value).getTime();
              setF({ ...f, eventDate: e.target.value, ...(Number.isFinite(t) && Number.isFinite(keep) && keep > 0 ? { endsAt: toLocalInput(new Date(t + keep).toISOString()) } : {}) });
            }} className={input} />
          </label>
          <label className="block font-bold text-slate-700">Fin (date et heure)
            <input type="datetime-local" required value={f.endsAt} min={f.eventDate} onChange={e => setF({ ...f, endsAt: e.target.value })} aria-invalid={!!endError} className={input} />
            <span className={`mt-1 block text-[11px] font-normal ${endError ? 'font-bold text-rose-700' : 'text-slate-500'}`}>{endError || (event.endsAt ? 'La vente se ferme à cette heure ; l\'événement se clôture automatiquement quelques heures après.' : 'Événement créé avant l\'heure de fin obligatoire : proposée à début + 6 h, à vérifier.')}</span>
          </label>
          {isAdmin && (
            <label className="flex items-center gap-2 font-bold text-slate-700">
              <input type="checkbox" checked={f.autoClose} onChange={e => setF({ ...f, autoClose: e.target.checked })} />
              Clôture automatique après la fin <span className="font-normal text-slate-500">(à décocher pour un litige ou une enquête)</span>
            </label>
          )}
          <label className="block font-bold text-slate-700">Lieu
            <input required maxLength={120} value={f.venue} onChange={e => setF({ ...f, venue: e.target.value })} className={input} />
          </label>
          <label className="block font-bold text-slate-700">Ville
            <input maxLength={80} value={f.city} onChange={e => setF({ ...f, city: e.target.value })} className={input} />
          </label>
        </div>
        {hasStd && (
          <label className="block font-bold text-slate-700">Portiques Standard (séparés par des virgules)
            <input maxLength={600} value={gatesText} onChange={e => setGatesText(e.target.value)} placeholder="Porte 1, Porte 2, Porte 3" className={input} />
            <span className="mt-0.5 block text-[11px] font-normal text-slate-500">Les portiques VIP et VVIP sont créés d'office pour ces catégories. En contrôle hors ligne, les billets d'un portique retiré sont répartis à nouveau.</span>
          </label>
        )}
        <label className="block font-bold text-slate-700">Présentation (billetterie en ligne)
          <textarea rows={4} maxLength={1500} value={f.description} onChange={e => setF({ ...f, description: e.target.value })} className={input} />
        </label>
          <label className="flex items-start gap-2 text-sm font-semibold text-slate-800"><input type="checkbox" className="mt-0.5 h-4 w-4" checked={f.invitationsAllowed} onChange={e => setF({ ...f, invitationsAllowed: e.target.checked })} /> Cet événement a droit aux invitations{event.admission === 'free' ? ' (entrée gratuite : les invitations numériques personnalisées restent payantes)' : ''}</label>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-xl border-2 border-slate-300 px-4 py-2 font-bold text-slate-700">Annuler</button>
          <button disabled={busy} className="rounded-xl border-2 border-rose-700 bg-rose-700 px-4 py-2 font-bold text-white disabled:opacity-60">{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
        </div>
      </form>
    </div>
  );
};
