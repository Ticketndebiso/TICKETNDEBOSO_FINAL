// src/components/EventPhaseTabs.tsx — sélecteur des trois rubriques d'événements : En cours · À venir (+ de 14 jours) · Passés (3.10.93).
import React from 'react';
import { Lock } from 'lucide-react';
import { PHASES, type EventPhase } from '../utils/eventPhase';

interface Props {
  value: EventPhase;
  counts: Record<EventPhase, number>;
  onChange: (p: EventPhase) => void;
  /** Rôle sans accès au détail des événements passés (organisateur) : rappel sous les boutons. */
  pastLocked?: boolean;
}

export const EventPhaseTabs: React.FC<Props> = ({ value, counts, onChange, pastLocked }) => (
  <div className="space-y-2">
    <div role="tablist" aria-label="Rubriques d'événements" className="flex flex-wrap items-center gap-2">
      {PHASES.map(p => (
        <button key={p.key} type="button" role="tab" aria-selected={value === p.key} title={p.hint} data-phase={p.key} onClick={() => onChange(p.key)}
          className={`rounded-xl border-2 px-3 py-1.5 text-xs font-bold transition-colors ${value === p.key ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'}`}>
          {p.label} <span className={`ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-black ${value === p.key ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-700'}`}>{counts[p.key]}</span>
        </button>
      ))}
    </div>
    {value === 'past' && pastLocked && (
      <p className="flex items-start gap-2 rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-[11px] text-slate-700"><Lock className="mt-0.5 h-3.5 w-3.5 shrink-0" />
        Les événements passés restent dans l'historique, mais leur détail (billets, scans, ventes, rapports) est réservé à l'équipe de validation. Vos reversements et sommes dues restent visibles dans « Reversements ».</p>
    )}
  </div>
);
