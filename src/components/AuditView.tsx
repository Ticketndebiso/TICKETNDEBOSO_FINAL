// src/components/AuditView.tsx — Journal d'audit (2.13.0) : historique COMPLET et NON MODIFIABLE des actions.
// Lecture seule : aucun bouton ne modifie ni n'efface une ligne (le serveur n'offre d'ailleurs aucune route pour cela).
// Chaque ligne est chaînée à la précédente par une empreinte : « Vérifier l'intégrité » dit si une ligne a été
// modifiée, supprimée ou ajoutée en dehors du logiciel. Réservé à l'administrateur et au chef d'entreprise.
import React, { useCallback, useEffect, useState } from 'react';
import { Download, Search, ShieldCheck, ShieldAlert } from 'lucide-react';
import { api, ApiError, type AuditEntry, type AuditVerification } from '../lib/api';

interface Props { onNotify: (type: 'success' | 'error', message: string) => void }
interface Page { total: number; offset: number; limit: number; items: AuditEntry[]; actions: string[]; head: { seq: number; hash: string } | null }

const ROLES: Array<[string, string]> = [['', 'Tous les rôles'], ['admin', 'Administrateur'], ['ceo', 'Chef d\'entreprise'], ['commercial', 'Responsable commercial'], ['finance', 'Admin financier'], ['organizer', 'Organisateur'], ['agent', 'Agent de portique'], ['system', 'Système']];
const PAGE = 100;
const field = 'rounded border border-slate-300 px-2 py-1 text-xs';

export const AuditView: React.FC<Props> = ({ onNotify }) => {
  const [f, setF] = useState({ q: '', user: '', role: '', action: '', from: '', to: '' });
  const [offset, setOffset] = useState(0);
  const [page, setPage] = useState<Page | null>(null);
  const [check, setCheck] = useState<AuditVerification | null>(null);
  const [busy, setBusy] = useState(false);

  const query = useCallback((extra: Record<string, string | number> = {}) => {
    const p = new URLSearchParams();
    for (const [k, v] of Object.entries(f)) if (v) p.set(k, v);
    for (const [k, v] of Object.entries(extra)) p.set(k, String(v));
    return p.toString();
  }, [f]);

  const load = useCallback(async (at = 0) => {
    setBusy(true);
    try { setPage(await api<Page>('GET', `/api/audit?${query({ limit: PAGE, offset: at })}`)); setOffset(at); }
    catch (e) { onNotify('error', e instanceof ApiError ? e.message : 'Journal indisponible.'); }
    finally { setBusy(false); }
  }, [query, onNotify]);
  useEffect(() => { load(0); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  const verify = async () => {
    setBusy(true);
    try { setCheck(await api<AuditVerification>('GET', '/api/audit/verify')); await load(offset); }
    catch (e) { onNotify('error', e instanceof ApiError ? e.message : 'Vérification impossible.'); }
    finally { setBusy(false); }
  };
  const exportCsv = () => { window.location.href = `/api/audit/export.csv?${query()}`; setTimeout(() => load(offset), 1500); };

  return (
    <section className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-black text-slate-900">Journal d'audit</h2>
          <p className="max-w-2xl text-xs text-slate-600">
            Historique complet des actions (qui, quand, quoi, depuis quelle adresse). Il ne peut être ni modifié ni effacé : chaque ligne est liée à la précédente par une empreinte.
            Vos consultations, exports et vérifications y sont aussi inscrits.
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" disabled={busy} onClick={verify} className="inline-flex items-center gap-1 rounded-lg border border-emerald-700 bg-emerald-700 px-3 py-1.5 text-xs font-bold text-white"><ShieldCheck className="h-3.5 w-3.5" /> Vérifier l'intégrité</button>
          <button type="button" disabled={busy} onClick={exportCsv} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700"><Download className="h-3.5 w-3.5" /> Exporter (CSV)</button>
        </div>
      </div>

      {check && (
        <div role="status" className={`rounded-lg border p-3 text-xs ${check.ok ? 'border-emerald-300 bg-emerald-50 text-emerald-900' : 'border-rose-400 bg-rose-50 text-rose-900'}`}>
          <p className="flex items-center gap-1 font-black">{check.ok ? <ShieldCheck className="h-4 w-4" /> : <ShieldAlert className="h-4 w-4" />}
            {check.ok ? 'Chaîne intacte' : `${check.issues.length} anomalie(s) : le journal a été touché en dehors du logiciel`}</p>
          <p>{check.chained} ligne(s) chaînée(s) (ordre {check.firstSeq ?? '—'} à {check.lastSeq ?? '—'}){check.legacy ? `, ${check.legacy} plus ancienne(s) sans empreinte` : ''}{check.masked ? `, ${check.masked} avec données masquées après la durée de conservation` : ''}.
            {check.sealed ? ' Empreintes signées avec la clé du serveur.' : ' Attention : sans clé TNB_DATA_KEY, les empreintes ne protègent pas contre quelqu\'un qui modifie la base.'}</p>
          {!check.ok && <ul className="mt-1 list-disc pl-5">{check.issues.slice(0, 10).map((i, k) => <li key={k}>ordre {i.seq ?? '?'} — {i.problem}</li>)}</ul>}
          {!check.ok && <p className="mt-1 font-bold">Ne restaurez rien avant d'avoir copié ce journal (export) et prévenu le chef d'entreprise.</p>}
        </div>
      )}

      <form className="grid gap-2 md:grid-cols-6" onSubmit={e => { e.preventDefault(); load(0); }}>
        <input className={`${field} md:col-span-2`} placeholder="Texte (action, détail, compte)" value={f.q} onChange={e => setF({ ...f, q: e.target.value })} aria-label="Texte" />
        <input className={field} placeholder="Compte" value={f.user} onChange={e => setF({ ...f, user: e.target.value })} aria-label="Compte" />
        <select className={field} value={f.role} onChange={e => setF({ ...f, role: e.target.value })} aria-label="Rôle">{ROLES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
        <select className={field} value={f.action} onChange={e => setF({ ...f, action: e.target.value })} aria-label="Action"><option value="">Toutes les actions</option>{(page?.actions || []).map(a => <option key={a} value={a}>{a}</option>)}</select>
        <button className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-800 bg-slate-800 px-3 py-1 text-xs font-bold text-white"><Search className="h-3.5 w-3.5" /> Filtrer</button>
        <label className="text-[11px] text-slate-500">Du <input type="date" className={field} value={f.from} onChange={e => setF({ ...f, from: e.target.value })} /></label>
        <label className="text-[11px] text-slate-500">Au <input type="date" className={field} value={f.to} onChange={e => setF({ ...f, to: e.target.value })} /></label>
      </form>

      <div className="overflow-x-auto">
        <table className="w-full text-left text-xs">
          <thead className="text-[11px] uppercase text-slate-500"><tr><th className="py-1 pr-2">N°</th><th className="pr-2">Date</th><th className="pr-2">Compte</th><th className="pr-2">Action</th><th className="pr-2">Détail</th><th>Adresse</th></tr></thead>
          <tbody className="divide-y divide-slate-100">
            {(page?.items || []).map(a => (
              <tr key={a.id} className="align-top">
                <td className="py-1 pr-2 font-mono text-slate-500">{a.seq ?? '—'}</td>
                <td className="pr-2 whitespace-nowrap font-mono text-slate-600">{new Date(a.at).toLocaleString('fr-FR')}</td>
                <td className="pr-2"><strong>{a.userName}</strong>{a.role ? <span className="text-slate-500"> ({a.role})</span> : null}</td>
                <td className="pr-2 font-semibold">{a.action}</td>
                <td className="pr-2 text-slate-600 break-words">{a.details}</td>
                <td className="font-mono text-slate-500">{a.ip || ''}</td>
              </tr>
            ))}
            {page && !page.items.length && <tr><td colSpan={6} className="py-4 text-center text-slate-500">Aucune ligne pour ces filtres.</td></tr>}
          </tbody>
        </table>
      </div>
      {page && (
        <div className="flex items-center justify-between text-xs text-slate-600">
          <span>{page.total} ligne(s){page.head ? ` — dernier numéro d'ordre : ${page.head.seq}` : ''}</span>
          <span className="flex gap-2">
            <button type="button" disabled={busy || offset === 0} onClick={() => load(Math.max(0, offset - PAGE))} className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40">Plus récentes</button>
            <button type="button" disabled={busy || offset + PAGE >= page.total} onClick={() => load(offset + PAGE)} className="rounded border border-slate-300 px-2 py-1 disabled:opacity-40">Plus anciennes</button>
          </span>
        </div>
      )}
    </section>
  );
};
