// src/components/ExportCenter.tsx — export des données (CSV ou Excel), 3.10.93.
// Les jeux proposés dépendent du rôle ; le contenu est celui que l'écran montre déjà à cette personne. Chaque export
// est tracé dans le journal d'audit. La période et l'événement choisis plus haut sur la page sont appliqués.
import React, { useEffect, useState } from 'react';
import { Database, Download, FileSpreadsheet, Loader2 } from 'lucide-react';
import { api, ApiError } from '../lib/api';

interface Dataset { id: string; label: string; hint: string }
const btn = 'inline-flex items-center gap-1.5 rounded-lg border-2 px-3 py-1.5 text-xs font-bold';
/** Jeux de données dont la période (date d'achat, de scan, de demande…) a un sens. */
const PERIOD_SETS = new Set(['billets', 'commandes', 'scans', 'reversements', 'messages']);

export const ExportCenter: React.FC<{ from: string; to: string; eventId: string; periodLabel: string; eventLabel?: string }> = ({ from, to, eventId, periodLabel, eventLabel }) => {
  const [sets, setSets] = useState<Dataset[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [apply, setApply] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => { api<{ datasets: Dataset[] }>('GET', '/api/export').then(r => setSets(r.datasets)).catch(e => { setError(e instanceof ApiError ? e.message : 'Exports indisponibles.'); setSets([]); }); }, []);

  const download = async (d: Dataset, format: 'csv' | 'xlsx') => {
    setBusy(`${d.id}-${format}`); setError(null);
    try {
      const q = new URLSearchParams({ format });
      if (apply) { if (PERIOD_SETS.has(d.id)) { q.set('from', from); q.set('to', to); } if (eventId) q.set('eventId', eventId); }
      const res = await fetch(`/api/export/${d.id}?${q}`, { headers: { 'X-Requested-With': 'kolapass' }, credentials: 'same-origin' });
      if (!res.ok) { let m = `Export impossible (${res.status}).`; try { m = (await res.json()).error || m; } catch { /* corps non JSON */ } throw new Error(m); }
      const blob = await res.blob();
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') || '')?.[1] || `tnb-${d.id}.${format}`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      if (res.headers.get('X-Export-Truncated') === '1') setError('Export tronqué à 100 000 lignes : réduisez la période ou choisissez un événement.');
    } catch (e) { setError(e instanceof Error ? e.message : 'Export impossible.'); }
    finally { setBusy(null); }
  };

  return (
    <section className="space-y-3 rounded-2xl border-2 border-sky-200 bg-white p-4 shadow-xs" aria-labelledby="export-title">
      <div>
        <h2 id="export-title" className="flex items-center gap-2 text-sm font-black text-slate-950"><Database className="h-4 w-4 text-emerald-700" /> Exporter les données</h2>
        <p className="text-xs text-slate-600">Fichiers CSV (s'ouvre dans Excel) ou Excel (.xlsx). Vous n'obtenez que les données auxquelles votre rôle donne accès ; chaque export est enregistré dans le journal d'audit.</p>
      </div>
      <label className="flex items-center gap-2 text-xs font-bold text-slate-800">
        <input type="checkbox" checked={apply} onChange={e => setApply(e.target.checked)} /> Appliquer la période ({periodLabel}){eventLabel ? ` et l'événement « ${eventLabel} »` : ' (tous les événements)'}
      </label>
      {error && <p role="alert" className="rounded-lg border border-rose-300 bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-800">{error}</p>}
      {sets === null && <p className="text-xs text-slate-500"><Loader2 className="mr-1 inline h-3.5 w-3.5 animate-spin" /> Chargement…</p>}
      <ul className="grid gap-2 sm:grid-cols-2">
        {(sets || []).map(d => (
          <li key={d.id} className="flex flex-col justify-between gap-2 rounded-xl border-2 border-slate-200 p-3">
            <div className="text-xs"><p className="text-sm font-black text-slate-950">{d.label}</p><p className="text-slate-600">{d.hint}</p></div>
            <div className="flex flex-wrap gap-2">
              <button type="button" disabled={!!busy} onClick={() => void download(d, 'csv')} className={`${btn} border-slate-800 bg-slate-800 text-white disabled:opacity-50`}>
                {busy === `${d.id}-csv` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />} CSV
              </button>
              <button type="button" disabled={!!busy} onClick={() => void download(d, 'xlsx')} className={`${btn} border-emerald-700 bg-white text-emerald-800 disabled:opacity-50`}>
                {busy === `${d.id}-xlsx` ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <FileSpreadsheet className="h-3.5 w-3.5" />} Excel
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};
