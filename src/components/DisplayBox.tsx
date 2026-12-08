import React, { useState } from 'react';
import { DEFAULT_DISPLAY, loadDisplay, saveDisplay, type Density, type DisplayPrefs, type TextSize } from '../lib/display';

const SIZES: { id: TextSize; label: string; aria: string; cls: string }[] = [
  { id: 'sm', label: 'A', aria: 'Texte plus petit', cls: 'text-xs' },
  { id: 'md', label: 'A', aria: 'Texte normal', cls: 'text-sm' },
  { id: 'lg', label: 'A', aria: 'Texte plus grand', cls: 'text-lg' },
];
const DENSITIES: { id: Density; label: string }[] = [{ id: 'comfort', label: 'Aéré' }, { id: 'compact', label: 'Compact' }];

/** Réglages d'affichage personnels : taille du texte et densité. Gardés dans ce navigateur, appliqués immédiatement. */
export const DisplayBox: React.FC<{ className?: string }> = ({ className = '' }) => {
  const [prefs, setPrefs] = useState<DisplayPrefs>(() => loadDisplay());
  const set = (next: Partial<DisplayPrefs>) => { const p = { ...prefs, ...next }; setPrefs(p); saveDisplay(p); };
  const seg = (on: boolean) => `flex-1 rounded-md px-2 py-1 font-bold transition-colors ${on ? 'bg-slate-800 text-white shadow-xs' : 'text-slate-600 hover:bg-white hover:text-slate-900'}`;
  const isDefault = prefs.size === DEFAULT_DISPLAY.size && prefs.density === DEFAULT_DISPLAY.density;
  return (
    <div className={`space-y-2 text-xs ${className}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="font-bold text-slate-800">Affichage</p>
        {!isDefault && <button type="button" onClick={() => { setPrefs({ ...DEFAULT_DISPLAY }); saveDisplay({ ...DEFAULT_DISPLAY }); }} className="text-[11px] font-semibold text-slate-500 underline hover:text-slate-800">Rétablir</button>}
      </div>
      <div role="radiogroup" aria-label="Taille du texte" className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
        {SIZES.map(s => (
          <button key={s.id} type="button" role="radio" aria-checked={prefs.size === s.id} aria-label={s.aria} title={s.aria} onClick={() => set({ size: s.id })} className={`${seg(prefs.size === s.id)} ${s.cls} leading-none`}>{s.label}</button>
        ))}
      </div>
      <div role="radiogroup" aria-label="Densité de l'affichage" className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
        {DENSITIES.map(d => (
          <button key={d.id} type="button" role="radio" aria-checked={prefs.density === d.id} onClick={() => set({ density: d.id })} className={seg(prefs.density === d.id)}>{d.label}</button>
        ))}
      </div>
    </div>
  );
};
