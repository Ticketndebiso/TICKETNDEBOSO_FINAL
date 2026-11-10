// Éditeur du faire-part détaillé (3.0.4) : photo (filtre, contraste), ambiance, lieux, programme, contact ; aperçu en direct.
import React from 'react';
import { AMBIANCES, PHOTO_FILTERS, imageFilter, type Faire, type FairePlace, type FaireStep } from '../lib/faire';
import { FairePart, type FaireEvent } from './FairePart';

const field = 'mt-1 w-full rounded-xl border-2 border-slate-300 px-3 py-2 text-sm text-slate-950 focus:border-slate-800 focus:outline-none';
const lbl = 'block text-xs font-bold text-slate-700';

const PlaceFields: React.FC<{ title: string; value: FairePlace | undefined; onChange: (p: FairePlace | undefined) => void; labelHint: string }> = ({ title, value, onChange, labelHint }) => {
  const v = value || {};
  const set = (k: keyof FairePlace, x: string) => { const n = { ...v, [k]: x }; onChange(Object.values(n).some(Boolean) ? n : undefined); };
  return (
    <fieldset className="grid gap-2 rounded-xl border border-slate-200 p-3 sm:grid-cols-2">
      <legend className="px-1 text-xs font-black text-slate-900">{title}</legend>
      <label className={lbl}>Intitulé<input className={field} maxLength={60} value={v.label || ''} onChange={e => set('label', e.target.value)} placeholder={labelHint} /></label>
      <label className={lbl}>Heure<input type="time" className={field} value={v.time || ''} onChange={e => set('time', e.target.value)} /></label>
      <label className={lbl}>Lieu<input className={field} maxLength={120} value={v.place || ''} onChange={e => set('place', e.target.value)} placeholder="Nom de la salle ou de l'église" /></label>
      <label className={lbl}>Adresse et indications<input className={field} maxLength={200} value={v.address || ''} onChange={e => set('address', e.target.value)} placeholder="Avenue, quartier, repère" /></label>
    </fieldset>
  );
};

export const FaireEditor: React.FC<{ value: Faire; onChange: (f: Faire) => void; event: FaireEvent; imageSrc?: string; note?: string; open?: boolean }> = ({ value, onChange, event, imageSrc, note, open }) => {
  const f = value;
  const set = (patch: Partial<Faire>) => onChange({ ...f, ...patch });
  const steps = f.program || [];
  const setStep = (i: number, p: Partial<FaireStep>) => set({ program: steps.map((s, k) => k === i ? { ...s, ...p } : s) });
  return (
    <details className="rounded-2xl border-2 border-violet-200 bg-violet-50/40 p-3" open={open}>
      <summary className="cursor-pointer text-sm font-black text-slate-950">Faire-part détaillé (facultatif) : ambiance, lieux, programme</summary>
      <div className="mt-3 grid gap-4 lg:grid-cols-[1fr_22rem]">
        <div className="space-y-4">
          <section className="space-y-2 rounded-xl bg-white p-3">
            <h4 className="text-xs font-black text-slate-900">Filtres photo</h4>
            <p className="text-[11px] text-slate-600">Choisissez le rendu des photos dans l'invitation.</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4" role="radiogroup" aria-label="Filtre photo">
              {PHOTO_FILTERS.map(p => (
                <button key={p.id} type="button" role="radio" aria-checked={(f.photoFilter || 'natural') === p.id} onClick={() => set({ photoFilter: p.id })}
                  className={`rounded-xl border-2 p-2 text-left ${(f.photoFilter || 'natural') === p.id ? 'border-violet-700 bg-violet-50' : 'border-slate-200 bg-white'}`}>
                  <span className="block h-12 rounded-lg" style={{ background: 'linear-gradient(135deg,#fecaca,#fef08a 55%,#93c5fd)', filter: imageFilter({ photoFilter: p.id, contrast: 100 }) }} />
                  <span className="mt-1 block text-xs font-bold text-slate-950">{p.label}</span><span className="block text-[10px] text-slate-600">{p.hint}</span>
                </button>
              ))}
            </div>
            <label className={lbl}>Contraste : {f.contrast ?? 100} %
              <input type="range" min={50} max={150} step={5} value={f.contrast ?? 100} onChange={e => set({ contrast: Number(e.target.value) })} className="mt-1 w-full" />
              <span className="flex justify-between text-[10px] font-normal text-slate-600"><span>Doux</span><span>Naturel</span><span>Renforcé</span></span>
            </label>
          </section>

          <section className="space-y-2 rounded-xl bg-white p-3">
            <h4 className="text-xs font-black text-slate-900">Ambiance</h4>
            <div className="flex flex-wrap gap-3" role="radiogroup" aria-label="Ambiance">
              {AMBIANCES.map(a => (
                <button key={a.id} type="button" role="radio" aria-checked={(f.ambiance || 'royal') === a.id} onClick={() => set({ ambiance: a.id })} className="flex flex-col items-center gap-1 text-[10px] font-bold text-slate-800">
                  <span className={`h-9 w-9 rounded-full border-2 ${(f.ambiance || 'royal') === a.id ? 'border-violet-700 ring-2 ring-violet-300' : 'border-slate-300'}`} style={{ background: `linear-gradient(90deg, ${a.deep} 50%, ${a.paper} 50%)` }} />
                  {a.label}
                </button>
              ))}
            </div>
          </section>

          <section className="grid gap-2 rounded-xl bg-white p-3 sm:grid-cols-2">
            <label className={lbl}>Familles (ligne au-dessus du texte)<input className={field} maxLength={100} value={f.families || ''} onChange={e => set({ families: e.target.value })} placeholder="En compagnie de leurs familles" /></label>
            <label className={lbl}>Texte d'invitation<input className={field} maxLength={160} value={f.intro || ''} onChange={e => set({ intro: e.target.value })} placeholder="Ont le réel plaisir de vous inviter à leur mariage" /></label>
            <label className={lbl}>Thème<input className={field} maxLength={80} value={f.theme || ''} onChange={e => set({ theme: e.target.value })} placeholder="Chic royal" /></label>
            <label className={lbl}>Contact (téléphone ou e-mail)<input className={field} maxLength={80} value={f.contact || ''} onChange={e => set({ contact: e.target.value })} /></label>
            <label className={`${lbl} sm:col-span-2`}>Mot de confirmation<input className={field} maxLength={160} value={f.rsvpNote || ''} onChange={e => set({ rsvpNote: e.target.value })} placeholder="Merci de confirmer votre présence avant le jour J." /></label>
          </section>

          <PlaceFields title="Lieu de la cérémonie" labelHint="Bénédiction nuptiale" value={f.ceremony} onChange={ceremony => set({ ceremony })} />
          <PlaceFields title="Deuxième lieu (réception)" labelHint="Soirée dansante" value={f.reception} onChange={reception => set({ reception })} />

          <section className="space-y-2 rounded-xl bg-white p-3">
            <h4 className="text-xs font-black text-slate-900">Programme ({steps.length}/12)</h4>
            {steps.map((s, i) => (
              <div key={i} className="flex gap-2">
                <input type="time" aria-label={`Heure de l'étape ${i + 1}`} required className={`${field} !mt-0 w-28`} value={s.time} onChange={e => setStep(i, { time: e.target.value })} />
                <input aria-label={`Étape ${i + 1}`} required maxLength={80} className={`${field} !mt-0`} value={s.label} onChange={e => setStep(i, { label: e.target.value })} placeholder="Arrivée et installation" />
                <button type="button" aria-label={`Retirer l'étape ${i + 1}`} className="rounded-lg border-2 border-slate-300 px-2 text-xs font-bold text-slate-800" onClick={() => set({ program: steps.filter((_, k) => k !== i) })}>×</button>
              </div>
            ))}
            {steps.length < 12 && <button type="button" className="rounded-xl border-2 border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-800" onClick={() => set({ program: [...steps, { time: '', label: '' }] })}>+ Ajouter une étape</button>}
          </section>
        </div>
        <aside aria-label="Aperçu du faire-part" className="max-h-[40rem] overflow-auto rounded-xl border border-slate-200 bg-slate-100 p-2 lg:sticky lg:top-2">
          <FairePart event={{ ...event, faire: f }} imageSrc={imageSrc} note={note} />
        </aside>
      </div>
    </details>
  );
};
