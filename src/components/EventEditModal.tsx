// Modification d'un événement déjà créé : titre, catégorie, lieu, ville, date, présentation.
import React, { useState } from 'react';
import type { TicketingEvent } from '../types';

export const EVENT_CATEGORIES = ['Concert & Festival', 'Conférence & Business', 'Formation & Masterclass', 'Sport & Match', 'Soirée & Gala'];

export interface EventEdit { title: string; category: string; venue: string; city: string; eventDate: string; description: string }

/** Date ISO → valeur d'un champ datetime-local (heure locale). */
const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const EventEditModal: React.FC<{ event: TicketingEvent; onClose: () => void; onSave: (data: EventEdit) => Promise<unknown> | void }> = ({ event, onClose, onSave }) => {
  const [f, setF] = useState({
    title: event.title, category: event.category as string, venue: event.venue, city: event.city || '',
    eventDate: toLocalInput(event.eventDate), description: event.description || '',
  });
  const [busy, setBusy] = useState(false);
  const input = 'w-full rounded-xl border-2 border-sky-200 bg-white px-3 py-2 text-sm font-semibold text-slate-800';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <form
        role="dialog" aria-modal="true" aria-label="Modifier l'événement"
        className="w-full max-w-lg space-y-3 rounded-2xl border-2 border-sky-300 bg-white p-5 shadow-2xl text-xs"
        onSubmit={async e => {
          e.preventDefault();
          setBusy(true);
          try { await onSave({ ...f, eventDate: new Date(f.eventDate).toISOString() }); onClose(); } catch { /* message affiché par l'application */ } finally { setBusy(false); }
        }}
      >
        <h2 className="text-base font-black text-slate-950">Modifier l'événement {event.code}</h2>
        <p className="text-slate-500">Les billets déjà vendus prennent automatiquement le nouveau titre, le lieu et la date (leurs QR codes restent valables).</p>
        <label className="block font-bold text-slate-700">Titre
          <input required maxLength={120} value={f.title} onChange={e => setF({ ...f, title: e.target.value })} className={input} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="block font-bold text-slate-700">Catégorie
            <select value={f.category} onChange={e => setF({ ...f, category: e.target.value })} className={input}>
              {EVENT_CATEGORIES.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </label>
          <label className="block font-bold text-slate-700">Date et heure
            <input type="datetime-local" required value={f.eventDate} onChange={e => setF({ ...f, eventDate: e.target.value })} className={input} />
          </label>
          <label className="block font-bold text-slate-700">Lieu
            <input required maxLength={120} value={f.venue} onChange={e => setF({ ...f, venue: e.target.value })} className={input} />
          </label>
          <label className="block font-bold text-slate-700">Ville
            <input maxLength={80} value={f.city} onChange={e => setF({ ...f, city: e.target.value })} className={input} />
          </label>
        </div>
        <label className="block font-bold text-slate-700">Présentation (billetterie en ligne)
          <textarea rows={4} maxLength={1500} value={f.description} onChange={e => setF({ ...f, description: e.target.value })} className={input} />
        </label>
        <div className="flex justify-end gap-2 pt-1">
          <button type="button" onClick={onClose} className="rounded-xl border-2 border-slate-300 px-4 py-2 font-bold text-slate-700">Annuler</button>
          <button disabled={busy} className="rounded-xl border-2 border-rose-700 bg-rose-700 px-4 py-2 font-bold text-white disabled:opacity-60">{busy ? 'Enregistrement…' : 'Enregistrer'}</button>
        </div>
      </form>
    </div>
  );
};
