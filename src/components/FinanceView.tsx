// src/components/FinanceView.tsx — espace « Finance » : circuit de validation des reversements (2.8.0 : Chef
// d'entreprise → Responsable commercial → administrateur, validation finale → Admin financier, transfert),
// clôture des événements, trésorerie des comptes Mobile Money, virements des commissions.
import React, { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Printer, BadgeCheck, Banknote, CheckCircle2, CircleDot, KeyRound, Landmark, Mail, PencilLine, ShieldCheck, UserCheck, Users, Wallet, XCircle } from 'lucide-react';
import { DuesSection } from './DuesSection';
import { ApiError, MOMO_OPERATORS, PAYOUT_STATUS_LABEL, PAYOUT_STEPS, TEAM_LABEL, api, isPayoutOpen, op, payoutLabel, type ServerState, type ServerUser, type StatementReconciliation, type Treasury } from '../lib/api';
import type { OrganizerPayout } from '../types';
import { printPayoutVoucher } from '../utils/reports';

interface Props {
  state: ServerState;
  user: ServerUser;
  onChanged: () => void;
  onNotify: (type: 'success' | 'error', message: string) => void;
  /** Montants dans la devise d'affichage choisie (USD ou CDF). */
  money?: (usd: number) => string;
  /** 3.10.92 : ouvre le dossier complet d'un événement. */
  onOpenDossier?: (eventId: string) => void;
}

const box = 'rounded-2xl border-2 border-sky-200 bg-white p-5 shadow-xs space-y-4';
const btn = 'inline-flex items-center gap-1.5 rounded-lg border-2 px-3 py-1.5 text-xs font-bold transition-colors disabled:opacity-50';
const input = 'rounded-lg border-2 border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-800 focus:outline-none';
const usdUSD = (n: number) => `${(Math.round(n * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');

/** Les étapes d'une demande (circuit 2.8.0), avec qui a validé quoi. */
export const Steps: React.FC<{ p: OrganizerPayout }> = ({ p }) => {
  const done = new Map((p.approvals || []).map(a => [a.role, a]));
  const currentIdx = PAYOUT_STEPS.findIndex(s => s.status === p.status);
  return (
    <ol className="flex flex-wrap items-center gap-1.5 text-[11px]" aria-label="Circuit de validation">
      {PAYOUT_STEPS.map((s, i) => {
        const a = done.get(s.role);
        const rejectedHere = a?.decision === 'rejected';
        const ok = a && !rejectedHere;
        const current = i === currentIdx;
        const cls = rejectedHere ? 'border-rose-300 bg-rose-50 text-rose-800' : ok ? 'border-emerald-300 bg-emerald-50 text-emerald-800' : current ? 'border-amber-400 bg-amber-50 text-amber-900' : 'border-slate-200 bg-slate-50 text-slate-500';
        return (
          <li key={s.status} className="flex items-center gap-1.5">
            <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-bold ${cls}`} title={a ? `${a.by} — ${when(a.at)}${a.reason ? ` — ${a.reason}` : ''}` : undefined}>
              {rejectedHere ? <XCircle className="h-3 w-3" /> : ok ? <CheckCircle2 className="h-3 w-3" /> : <CircleDot className="h-3 w-3" />}
              {i + 1}. {s.label}{a ? ` · ${a.by}` : ''}
            </span>
            {i < PAYOUT_STEPS.length - 1 && <ArrowRight className="h-3 w-3 text-slate-400" />}
          </li>
        );
      })}
    </ol>
  );
};

const Kpi: React.FC<{ icon: React.ReactNode; label: string; value: string; sub?: string; tone?: string }> = ({ icon, label, value, sub, tone = 'text-slate-950' }) => (
  <div className="rounded-2xl border-2 border-slate-100 bg-slate-50/60 p-4">
    <p className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-slate-500">{icon} {label}</p>
    <p className={`mt-1 font-mono text-xl font-black ${tone}`}>{value}</p>
    {sub && <p className="text-[11px] text-slate-500">{sub}</p>}
  </div>
);

/** 2.11.0 : les trois comptes Mobile Money de l'entreprise (Chef d'entreprise ou Admin financier). */
const MomoAccountsSection: React.FC<{ state: ServerState; canEdit: boolean; role: string; busy: boolean; run: (fn: () => Promise<unknown>, success: string) => Promise<void> }> = ({ state, canEdit, role, busy, run }) => {
  const st = state.treasury?.momo;
  const saved = state.settings.momoAccounts || [];
  const local = (n?: string) => (n && n.startsWith('243') ? `0${n.slice(3)}` : n || '');
  const [rows, setRows] = useState<Record<string, { accountNumber: string; accountName: string }>>(() => Object.fromEntries(MOMO_OPERATORS.map(o => { const a = saved.find(x => x.operator === o); return [o, { accountNumber: local(a?.accountNumber), accountName: a?.accountName || '' }]; })));
  const [collection, setCollection] = useState(state.settings.collectionOperator || '');
  const [commission, setCommission] = useState(state.settings.commissionOperator || '');
  const [open, setOpen] = useState(!st?.configured);
  const cfg = !!st?.configured;
  return (
    <section className={`${box} ${cfg ? '' : 'border-rose-300 bg-rose-50/40'}`}>
      <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Wallet className="h-4 w-4 text-rose-700" /> Comptes Mobile Money de l'entreprise {cfg ? <span className="rounded-full border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] text-emerald-800">3 comptes configurés</span> : <span className="rounded-full border border-rose-300 bg-rose-50 px-2 py-0.5 text-[11px] text-rose-800">à configurer</span>}</h2>
      <p className="text-xs text-slate-600">L'entreprise encaisse et verse uniquement par Mobile Money : aucun compte bancaire. Les trois opérateurs (M-Pesa, Orange Money, Airtel Money) sont obligatoires. Un compte reçoit les achats en ligne (à déclarer chez FlexPay), un autre reçoit les commissions ; le troisième sert de relais (plafond d'un opérateur atteint, opérateur indisponible).{!cfg && ' Tant que les quatre comptes ne sont pas configurés, aucun transfert, versement d\'espèces ni reversement ne peut être enregistré.'}</p>
      {st?.pending && (
        <div className="space-y-2 rounded-xl border-2 border-amber-300 bg-amber-50 p-3 text-xs text-amber-900" role="status">
          <p className="font-black">Modification en attente de la seconde validation</p>
          <p>Proposée par {st.pending.by} ({st.pending.byRole === 'ceo' ? 'Chef d\'entreprise' : 'Admin financier'}) le {when(st.pending.at)} : encaissement {st.pending.collectionOperator}, commissions {st.pending.commissionOperator}. L'ancienne configuration reste en vigueur jusqu'à la confirmation (72 h au plus).</p>
          <ul className="grid gap-1 sm:grid-cols-2">{st.pending.accounts.map(a => <li key={a} className="rounded-lg border border-amber-200 bg-white px-2 py-1">{a}</li>)}</ul>
          {canEdit && (st.pending.byRole !== role ? (
            <div className="flex gap-2">
              <button type="button" disabled={busy} onClick={() => run(() => op('POST', '/api/settings/momo/confirm', { at: st.pending!.at }), 'Modification confirmée : nouveaux comptes en vigueur.')} className={`${btn} border-emerald-700 bg-emerald-700 text-white`}>Confirmer la modification</button>
              <button type="button" disabled={busy} onClick={() => run(() => op('POST', '/api/settings/momo/reject', {}), 'Modification refusée.')} className={`${btn} border-rose-300 bg-white text-rose-800`}>Refuser</button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="font-bold">Vous en êtes l'auteur : l'autre responsable doit la confirmer.</span>
              <button type="button" disabled={busy} onClick={() => run(() => op('POST', '/api/settings/momo/reject', {}), 'Proposition annulée.')} className={`${btn} border-slate-300 bg-white text-slate-700`}>Annuler ma proposition</button>
            </div>
          ))}
        </div>
      )}
      {cfg && !open && (
        <>
          <ul className="grid gap-1 text-xs sm:grid-cols-2">{st!.accounts.map(a => <li key={a.operator} className="rounded-lg border border-slate-200 px-2 py-1.5"><strong>{a.operator}</strong>{a.operator === st!.collectionOperator ? ' — encaissement' : a.operator === st!.commissionOperator ? ' — commissions' : ' — relais'}<br /><span className="font-mono text-slate-600">{a.label}</span></li>)}</ul>
          {st!.updatedAt && <p className="text-[11px] text-slate-500">Dernière modification : {when(st!.updatedAt)} par {st!.updatedBy}.</p>}
          {canEdit && <button type="button" onClick={() => setOpen(true)} className={`${btn} border-slate-300 bg-white text-slate-700`}>Modifier les comptes</button>}
        </>
      )}
      {(open || !cfg) && (canEdit ? (
        <form className="grid gap-3 text-xs md:grid-cols-2" onSubmit={e => {
          e.preventDefault();
          run(() => op('PUT', '/api/settings/momo', { accounts: MOMO_OPERATORS.map(o => ({ operator: o, ...rows[o] })), collectionOperator: collection, commissionOperator: commission }), cfg ? 'Modification proposée : l\'autre responsable (Chef d\'entreprise ou Admin financier) doit la confirmer.' : 'Comptes Mobile Money enregistrés.').then(() => setOpen(false));
        }}>
          {MOMO_OPERATORS.map((o, i) => (
            <fieldset key={o} className="space-y-2 rounded-xl border-2 border-slate-200 bg-white p-3">
              <legend className="px-1 font-black text-slate-900">{i + 1}. {o}</legend>
              <input aria-label={`Numéro ${o}`} required inputMode="tel" placeholder="Numéro (ex. 0812345678)" value={rows[o].accountNumber} onChange={e => setRows({ ...rows, [o]: { ...rows[o], accountNumber: e.target.value } })} className={`${input} w-full font-mono`} />
              <input aria-label={`Titulaire ${o}`} required placeholder="Titulaire (ex. Ticket Nde Biso SARL)" value={rows[o].accountName} onChange={e => setRows({ ...rows, [o]: { ...rows[o], accountName: e.target.value } })} className={`${input} w-full`} />
            </fieldset>
          ))}
          <label className="font-bold text-slate-700">Compte d'encaissement des achats en ligne
            <select aria-label="Opérateur d'encaissement" required value={collection} onChange={e => setCollection(e.target.value)} className={`${input} w-full`}><option value="">Choisir…</option>{MOMO_OPERATORS.map(o => <option key={o}>{o}</option>)}</select>
          </label>
          <label className="font-bold text-slate-700">Compte des commissions Ticket Nde Biso
            <select aria-label="Opérateur des commissions" required value={commission} onChange={e => setCommission(e.target.value)} className={`${input} w-full`}><option value="">Choisir…</option>{MOMO_OPERATORS.map(o => <option key={o}>{o}</option>)}</select>
          </label>
          <div className="flex gap-2 md:col-span-2">
            <button disabled={busy} className={`${btn} border-slate-800 bg-slate-800 text-white`}>Enregistrer les trois comptes</button>
            {cfg && <button type="button" onClick={() => setOpen(false)} className={`${btn} border-slate-300 bg-white text-slate-700`}>Annuler</button>}
          </div>
        </form>
      ) : <p className="text-xs font-bold text-rose-800">À configurer par le Chef d'entreprise ou l'Admin financier.</p>)}
    </section>
  );
};

/** 2.12.0 : fichier de rapprochement des paiements en ligne ; 3.10.92 : import du relevé de l'agrégateur et comparaison automatique. */
const ReconciliationSection: React.FC = () => {
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fileName, setFileName] = useState('');
  const [res, setRes] = useState<StatementReconciliation | null>(null);
  const href = `/api/reconciliation?${new URLSearchParams({ ...(from ? { from } : {}), ...(to ? { to } : {}) }).toString()}`;
  const money = (bag: Record<string, number>) => Object.entries(bag).map(([c, n]) => `${n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ${c}`).join(' · ') || '—';
  const SEV_CLS = { critical: 'border-rose-300 bg-rose-50 text-rose-900', warn: 'border-amber-300 bg-amber-50 text-amber-900', info: 'border-slate-200 bg-slate-50 text-slate-700' } as const;
  const SEV_LABEL = { critical: 'Grave', warn: 'À vérifier', info: 'Info' } as const;

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setError(''); setRes(null); setFileName(file.name);
    if (file.size > 1_500_000) { setError('Fichier trop volumineux (1,5 Mo au plus) : exportez le relevé par période plus courte.'); return; }
    setBusy(true);
    try {
      const csv = await file.text();
      const r = await api<{ result: StatementReconciliation }>('POST', '/api/reconciliation/import', { csv, ...(from ? { from } : {}), ...(to ? { to } : {}) });
      setRes(r.result);
    } catch (e) { setError(e instanceof Error ? e.message : 'Relevé illisible.'); }
    finally { setBusy(false); }
  };

  const download = () => {
    if (!res) return;
    const cell = (v: unknown) => { let x = String(v ?? '').replace(/[\r\n]+/g, ' '); if (/^[=+\-@\t]/.test(x)) x = `'${x}`; return /[;"]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x; };
    const rows = [['Gravité', 'Écart', 'Ligne du relevé', 'Référence', 'N° transaction', 'Montant relevé', 'Devise relevé', 'Statut relevé', 'Commande', 'Statut commande', 'Montant commande', 'Que faire'],
      ...res.items.map(i => [SEV_LABEL[i.severity], i.label, i.line ?? '', i.reference ?? '', i.providerNumber ?? '', i.statementAmount ?? '', i.statementCurrency ?? '', i.statementStatus ?? '', i.orderReference ?? '', i.orderStatus ?? '', i.orderAmount ?? '', i.hint])];
    const blob = new Blob(['\ufeff' + rows.map(r => r.map(cell).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'ecarts-releve-agregateur.csv'; a.click(); URL.revokeObjectURL(a.href);
  };

  return (
    <section className={box}>
      <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Banknote className="h-4 w-4 text-rose-700" /> Rapprochement des paiements en ligne</h2>
      <p className="text-xs text-slate-600">Chaque semaine (et chaque jour les semaines de gros événements), comparez vos paiements en ligne au relevé de l'agrégateur de paiement et à l'historique de chaque opérateur.</p>
      <div className="flex flex-wrap items-end gap-2 text-xs">
        <label className="font-bold text-slate-700">Du<input type="date" value={from} onChange={e => setFrom(e.target.value)} className={`${input} block`} /></label>
        <label className="font-bold text-slate-700">Au<input type="date" value={to} onChange={e => setTo(e.target.value)} className={`${input} block`} /></label>
        <a href={href} className={`${btn} border-slate-800 bg-slate-800 text-white`}>Télécharger nos paiements (CSV)</a>
      </div>

      <div className="space-y-2 rounded-xl border-2 border-dashed border-sky-300 bg-sky-50/50 p-3">
        <p className="text-xs font-black text-slate-900">Comparer avec le relevé de l'agrégateur</p>
        <p className="text-[11px] text-slate-600">Exportez le relevé (CSV) depuis le portail marchand de l'agrégateur, puis choisissez-le ici. Il faut au moins une colonne « référence » (ou « n° transaction ») et une colonne « montant ». Le relevé est comparé puis oublié : il n'est pas conservé.</p>
        <label className={`${btn} cursor-pointer border-sky-700 bg-sky-700 text-white ${busy ? 'opacity-50' : ''}`}>
          {busy ? 'Comparaison en cours…' : 'Choisir le relevé (CSV)'}
          <input type="file" accept=".csv,.txt,text/csv" className="sr-only" disabled={busy} onChange={e => { void onFile(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        {fileName && <span className="ml-2 text-[11px] text-slate-600">{fileName}</span>}
        {error && <p role="alert" className="rounded-lg border-2 border-rose-300 bg-rose-50 p-2 text-xs font-semibold text-rose-900">{error}</p>}
      </div>

      {res && (
        <div className="space-y-3" aria-live="polite">
          <p className={`rounded-xl border-2 p-3 text-xs font-bold ${res.summary.critical ? SEV_CLS.critical : res.summary.warn ? SEV_CLS.warn : 'border-emerald-300 bg-emerald-50 text-emerald-900'}`}>{res.conclusion}</p>
          <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
            <div className="rounded-xl border border-slate-200 p-2"><p className="text-[10px] font-bold uppercase text-slate-500">Lignes lues</p><p className="font-mono font-black">{res.summary.lines}</p></div>
            <div className="rounded-xl border border-slate-200 p-2"><p className="text-[10px] font-bold uppercase text-slate-500">Concordantes</p><p className="font-mono font-black text-emerald-800">{res.summary.ok}</p></div>
            <div className="rounded-xl border border-slate-200 p-2"><p className="text-[10px] font-bold uppercase text-slate-500">Écarts graves</p><p className="font-mono font-black text-rose-800">{res.summary.critical}</p></div>
            <div className="rounded-xl border border-slate-200 p-2"><p className="text-[10px] font-bold uppercase text-slate-500">À vérifier</p><p className="font-mono font-black text-amber-800">{res.summary.warn}</p></div>
          </div>
          <ul className="space-y-1 text-[11px] text-slate-700">
            <li>Encaissé selon le relevé : <span className="font-mono font-bold">{money(res.totals.statement)}</span> · frais de l'agrégateur : <span className="font-mono font-bold">{money(res.totals.fees)}</span></li>
            <li>Payé selon l'application{res.range ? ` (du ${res.range.from} au ${res.range.to})` : ''} : <span className="font-mono font-bold">{money(res.totals.app)}</span> · différence (relevé − application) : <span className="font-mono font-bold">{money(res.totals.differenceStatementMinusApp)}</span></li>
            {res.range?.edgeDaysExcluded && <li className="text-slate-500">Le premier et le dernier jour du relevé ne servent pas à chercher les commandes absentes du relevé (heures de coupure différentes).</li>}
          </ul>
          {res.items.length > 0 && (
            <>
              <ul className="space-y-1.5">
                {res.items.slice(0, 100).map((i, k) => (
                  <li key={k} className={`rounded-xl border p-2 text-xs ${SEV_CLS[i.severity]}`}>
                    <p className="font-bold">{SEV_LABEL[i.severity]} · {i.label}{i.line ? ` (ligne ${i.line})` : ''}</p>
                    <p className="font-mono text-[11px]">{[i.reference && `réf. ${i.reference}`, i.providerNumber && `n° ${i.providerNumber}`, i.statementAmount !== undefined && `relevé ${i.statementAmount} ${i.statementCurrency || ''}`, i.orderReference && `commande ${i.orderReference} (${i.orderStatus}, ${i.orderAmount} ${i.orderCurrency})`].filter(Boolean).join(' · ')}</p>
                    <p className="text-[11px]">{i.hint}</p>
                  </li>
                ))}
              </ul>
              {(res.items.length > 100 || res.truncated) && <p className="text-[11px] text-slate-500">Seuls les 100 premiers écarts sont affichés ici : téléchargez la liste complète.</p>}
              <button type="button" onClick={download} className={`${btn} border-slate-800 bg-slate-800 text-white`}>Télécharger la liste des écarts (CSV)</button>
            </>
          )}
        </div>
      )}
    </section>
  );
};

export const FinanceView: React.FC<Props> = ({ state, user, onChanged, onNotify, money, onOpenDossier }) => {
  const usd = money || usdUSD;
  const [busy, setBusy] = useState(false);
  const [refs, setRefs] = useState<Record<string, string>>({});
  const [amend, setAmend] = useState<{ id: string; amountUSD: string; destinationAccount: string; reason: string } | null>(null);
  const [transfer, setTransfer] = useState({ amountUSD: '', reference: '', note: '' });
  const [filter, setFilter] = useState<'open' | 'all' | 'completed' | 'rejected'>('open');
  const [refundRefs, setRefundRefs] = useState<Record<string, string>>({});
  const [teamTemp, setTeamTemp] = useState<{ name: string; password?: string | null; sentTo?: string } | null>(null);
  const t: Treasury | undefined = state.treasury;
  const role = user.role;
  const isFinance = role === 'finance';
  const isAdminUser = role === 'admin';

  const run = async (fn: () => Promise<unknown>, success: string) => {
    setBusy(true);
    try { await fn(); onNotify('success', success); onChanged(); }
    catch (e) { onNotify('error', e instanceof ApiError ? e.message : 'Erreur inattendue.'); }
    finally { setBusy(false); }
  };

  const payouts = state.payouts as OrganizerPayout[];
  const mine = useMemo(() => payouts.filter(p => PAYOUT_STEPS.find(s => s.status === p.status)?.role === role), [payouts, role]);
  const selfInitiated = (p: OrganizerPayout) => p.requestedById === user.id;
  const toVerify = (state.users || []).filter(u => u.role === 'organizer' && u.payoutInfo && !u.payoutInfo.verifiedAt);
  const pendingMembers = state.team ? (['ceo', 'commercial', 'finance'] as const).flatMap(r => state.team![r].filter(m => m.pending).map(m => ({ ...m, role: r }))) : [];
  const dueOf = (eventId: string) => state.dues?.events.find(r => r.eventId === eventId);
  const ownerOf = (eventId: string) => (state.users || []).find(u => u.id === state.events.find(e => e.id === eventId)?.ownerId);
  const shown = payouts.filter(p => filter === 'all' || (filter === 'open' ? isPayoutOpen(p.status) : p.status === filter));
  const eventCode = (id: string) => state.events.find(e => e.id === id)?.code || '';

  // 2.9.3 : bon de reversement imprimable (montant en dollars, équivalent en francs congolais, en toutes lettres).
  const printVoucher = (p: OrganizerPayout) => printPayoutVoucher(p, {
    brand: state.settings.brandName || 'Ticket Nde Biso', logoText: state.settings.logoText, logoUrl: state.settings.logoUrl, organizationName: state.settings.organizationName,
    cdfRate: Number(state.settings.rates?.CDF) || 0, currency: 'BOTH', printedBy: user.name,
    printedRole: isAdminUser ? 'Administrateur' : TEAM_LABEL[role as 'ceo'],
  }, eventCode(p.eventId));
  const PrintBtn: React.FC<{ p: OrganizerPayout }> = ({ p }) => (
    <button type="button" onClick={() => printVoucher(p)} className={`${btn} border-slate-300 bg-white text-slate-700`} title="Bon de reversement imprimable ou PDF"><Printer className="h-3.5 w-3.5" /> Bon</button>
  );
  const approve = (p: OrganizerPayout) => run(() => op('PATCH', `/api/payouts/${p.id}`, { status: 'approved' }), `${p.reference} confirmé : transmis à l'étape suivante.`);
  const reject = (p: OrganizerPayout) => {
    const reason = window.prompt(`Motif du refus de ${p.reference} (communiqué au demandeur) :`);
    if (!reason) return;
    run(() => op('PATCH', `/api/payouts/${p.id}`, { status: 'rejected', reason }), `${p.reference} refusé.`);
  };
  const complete = (p: OrganizerPayout) => {
    const reference = (refs[p.id] || '').trim();
    if (!reference) return onNotify('error', 'Saisissez la référence du transfert Mobile Money.');
    run(() => op('PATCH', `/api/payouts/${p.id}`, { status: 'completed', reference }), `${p.reference} payé (référence ${reference}).`);
  };

  return (
    <div className="space-y-6">
      {/* En-tête : le circuit */}
      <section className={box}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="flex items-center gap-2 text-lg font-black text-slate-950"><ShieldCheck className="h-5 w-5 text-emerald-700" /> Finance — reversements et trésorerie</h1>
            <p className="text-xs text-slate-600">Demande lancée par l'organisateur ou le partenaire (ou par l'Admin financier pour lui), après la clôture de l'événement. Quatre personnes différentes, dans l'ordre : deux confirmations, la validation finale de l'administrateur, puis le transfert. {isAdminUser ? 'Vous êtes : Administrateur (validation finale, clôture des événements).' : `Vous êtes : ${TEAM_LABEL[role as 'ceo']}${user.region ? ` (${user.region})` : ''}.`}</p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
            {PAYOUT_STEPS.map((s, i) => (
              <React.Fragment key={s.status}>
                <span className={`rounded-full border px-2.5 py-1 ${s.role === role ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>{i + 1}. {s.label}</span>
                {i < PAYOUT_STEPS.length - 1 && <ArrowRight className="h-3.5 w-3.5 text-slate-400" />}
              </React.Fragment>
            ))}
          </div>
        </div>
        {state.team && (['ceo', 'commercial', 'finance'] as const).some(r => !state.team![r].length) && (
          <p role="alert" className="rounded-xl border-2 border-rose-300 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-900">Équipe incomplète : aucun reversement n'est possible tant qu'il manque {(['ceo', 'commercial', 'finance'] as const).filter(r => !state.team![r].length).map(r => TEAM_LABEL[r]).join(', ')}.</p>
        )}
      </section>

      {/* Sommes dues par événement */}
      {state.dues && (
        <DuesSection dues={state.dues} money={usd} mode={isFinance ? 'finance' : isAdminUser ? 'admin' : 'team'} busy={busy} onOpenEvent={onOpenDossier}
          onDeposit={isFinance ? (eventId, amountUSD, reference) => run(() => op('POST', '/api/deposits', { eventId, amountUSD, reference }), 'Dépôt des espèces enregistré.') : undefined}
          onRequest={isFinance ? (eventId, amountUSD) => run(() => op('POST', '/api/payouts', { eventId, amountUSD }), 'Demande lancée pour l\'organisateur : circuit de validation démarré.') : undefined}
          onClose={isAdminUser ? eventId => run(() => op('POST', `/api/events/${eventId}/close`), 'Événement déclaré clos : reversements possibles.') : undefined} />
      )}

      {/* Admin financier : coordonnées de transfert à vérifier (celui qui paie vérifie où part l'argent) */}
      {isFinance && toVerify.length > 0 && (
        <section className={box}>
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><BadgeCheck className="h-4 w-4 text-amber-600" /> Coordonnées de transfert à vérifier ({toVerify.length})</h2>
          <p className="text-xs text-slate-600">Appelez le titulaire au numéro connu (pas celui du message), comparez avec sa pièce d'identité, puis validez. Sans cette vérification, aucun reversement n'est possible.</p>
          <ul className="divide-y divide-slate-100 text-xs">
            {toVerify.map(o => (
              <li key={o.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><strong>{o.name}</strong>{o.organizationName ? ` (${o.organizationName})` : ''} — <span className="font-mono">{payoutLabel(o.payoutInfo)}</span> <span className="text-slate-500">saisies le {when(o.payoutInfo?.updatedAt)}</span></span>
                <button type="button" disabled={busy} onClick={() => run(() => api('POST', `/api/organizers/${o.id}/verify-payout`, {}), 'Coordonnées vérifiées.')} className={`${btn} border-slate-800 bg-slate-800 text-white`}><BadgeCheck className="h-3.5 w-3.5" /> Vérifiées</button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Équipe : membres à confirmer */}
      {!isAdminUser && pendingMembers.length > 0 && (
        <section className={box}>
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><UserCheck className="h-4 w-4 text-amber-600" /> Membres de l'équipe à confirmer ({pendingMembers.length})</h2>
          <p className="text-xs text-slate-600">Ajoutés par l'administrateur : ils ne peuvent rien valider tant qu'un autre membre ne les a pas confirmés. Vérifiez auprès de la personne avant de confirmer.</p>
          <ul className="divide-y divide-slate-100 text-xs">
            {pendingMembers.map(m => (
              <li key={m.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span><strong>{m.name}</strong> ({m.login}) — {TEAM_LABEL[m.role]} · ajouté par {m.createdBy}</span>
                {m.id !== user.id && <button type="button" disabled={busy} onClick={() => run(() => api('POST', `/api/team/${m.id}`, { action: 'approve' }), `${m.name} confirmé.`)} className={`${btn} border-emerald-700 bg-emerald-700 text-white`}><UserCheck className="h-3.5 w-3.5" /> Confirmer</button>}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* À traiter */}
      {(
        <section className={box}>
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Banknote className="h-4 w-4 text-rose-700" /> À traiter par vous ({mine.length})</h2>
          {mine.length === 0 && <p className="rounded-xl border-2 border-dashed border-slate-200 p-4 text-center text-xs text-slate-500">Aucune demande n'attend votre validation.</p>}
          <div className="grid gap-3 lg:grid-cols-2">
            {mine.map(p => (
              <article key={p.id} className="space-y-3 rounded-2xl border-2 border-amber-200 bg-amber-50/40 p-4 text-xs">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-mono text-[11px] font-bold text-slate-500">{p.reference}</p>
                    <p className="text-sm font-black text-slate-950">{p.organizerName} — {eventCode(p.eventId)} {p.eventTitle}</p>
                    <p className="text-slate-600">Demandé le {when(p.requestedAt)} par {p.requestedBy}{p.initiatedBy === 'finance' ? ' (Admin financier, pour l\'organisateur)' : ''}</p>
                  </div>
                  <p className="font-mono text-xl font-black text-rose-800">{usd(p.amountUSD)}</p>
                </div>
                <p className="rounded-lg bg-white px-2 py-1.5"><span className="font-bold text-slate-700">Vers :</span> {p.paymentRail} — <span className="font-mono">{p.destinationAccount}</span></p>
                <Steps p={p} />
                {(() => {
                  const due = dueOf(p.eventId); const owner = ownerOf(p.eventId); const info = owner?.payoutInfo;
                  const recent = info?.verifiedAt && Date.now() - Date.parse(info.verifiedAt) < 3 * 86400_000;
                  const warn: string[] = [];
                  if (due && due.cashNotDepositedUSD > 0) warn.push(`${usd(due.cashNotDepositedUSD)} d'espèces du guichet administration pas encore déposés pour cet événement`);
                  if (recent) warn.push(`coordonnées de transfert vérifiées récemment (${when(info!.verifiedAt)} par ${info!.verifiedBy})`);
                  if (due && p.amountUSD > due.validated.netUSD && new Date(due.eventDate).getTime() < Date.now()) warn.push(`montant supérieur à la part validée au portique (${usd(due.validated.netUSD)})`);
                  return warn.length ? <p className="flex items-start gap-1.5 rounded-lg bg-amber-100/70 px-2 py-1.5 text-[11px] font-semibold text-amber-950"><AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> À contrôler : {warn.join(' ; ')}.</p> : null;
                })()}
                {p.amendments?.length ? <p className="text-[11px] font-semibold text-amber-900">Modifiée par l'Admin financier : {p.amendments.map(a => `${usd(a.before.amountUSD)} → ${usd(a.after.amountUSD)}${a.after.destinationAccount !== a.before.destinationAccount ? ' · DESTINATION CHANGÉE (coordonnées vérifiées du bénéficiaire)' : ''} (${a.reason}, par ${a.by})`).join(' ; ')}</p> : null}
                {selfInitiated(p) ? (
                  <p className="rounded-lg bg-slate-100 px-2 py-1.5 text-[11px] font-semibold text-slate-700">Demande lancée par vous : le transfert est fait par un autre Admin financier.</p>
                ) : (
                <div className="flex flex-wrap items-center gap-2">
                  {isFinance ? (
                    <>
                      <input aria-label={`Référence du transfert ${p.reference}`} placeholder="Référence du transfert" value={refs[p.id] || ''} onChange={e => setRefs({ ...refs, [p.id]: e.target.value })} className={`${input} min-w-0 flex-1`} />
                      <button type="button" disabled={busy} onClick={() => complete(p)} className={`${btn} border-emerald-700 bg-emerald-700 text-white`}><CheckCircle2 className="h-3.5 w-3.5" /> Transfert effectué</button>
                    </>
                  ) : (
                    <button type="button" disabled={busy} onClick={() => approve(p)} className={`${btn} border-emerald-700 bg-emerald-700 text-white`}><CheckCircle2 className="h-3.5 w-3.5" /> {isAdminUser ? 'Validation finale' : 'Confirmer'}</button>
                  )}
                  <button type="button" disabled={busy} onClick={() => reject(p)} className={`${btn} border-rose-400 bg-white text-rose-800`}><XCircle className="h-3.5 w-3.5" /> Refuser</button>
                  <PrintBtn p={p} />
                </div>
                )}
              </article>
            ))}
          </div>
        </section>
      )}

      <MomoAccountsSection state={state} canEdit={role === 'ceo' || role === 'finance'} role={role} busy={busy} run={run} />
      {(role === 'ceo' || role === 'finance' || role === 'admin') && <ReconciliationSection />}

      {/* Trésorerie */}
      {t && (
        <section className={box}>
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Landmark className="h-4 w-4 text-sky-700" /> Trésorerie et comptes Mobile Money</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl border-2 border-sky-100 p-3 text-xs"><p className="font-bold text-slate-800">1. Compte d'encaissement (achats en ligne)</p><p className="text-slate-600">{t.accounts.collection || 'À configurer ci-dessus (comptes Mobile Money)'}</p></div>
            <div className="rounded-xl border-2 border-sky-100 p-3 text-xs"><p className="font-bold text-slate-800">2. Compte des commissions</p><p className="text-slate-600">{t.accounts.commission || 'À configurer ci-dessus (comptes Mobile Money)'}</p></div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi icon={<Wallet className="h-3.5 w-3.5" />} label="Encaissé" value={usd(t.collectedUSD)} sub={`en ligne ${usd(t.online.collectedUSD)} · guichet admin ${usd(t.cash.collectedUSD)}`} />
            {(t.commissionToReturnUSD || 0) > 0
              ? <Kpi icon={<Landmark className="h-3.5 w-3.5" />} label="Commissions à ramener au compte 1" value={usd(t.commissionToReturnUSD || 0)} sub="virées sur des billets annulés depuis : nécessaires aux remboursements" tone="text-rose-800" />
              : <Kpi icon={<Landmark className="h-3.5 w-3.5" />} label="Commissions à virer" value={usd(t.commissionToTransferUSD)} sub={`${usd(t.commissionTransferredUSD)} déjà virés sur le compte 2`} tone="text-sky-800" />}
            <Kpi icon={<Banknote className="h-3.5 w-3.5" />} label="Dû aux organisateurs" value={usd(t.owedToOrganizersUSD)} sub={`${usd(t.paidOutUSD)} reversés · ${usd(t.inProgressUSD)} en validation (${t.inProgress})`} tone="text-rose-800" />
            <Kpi icon={<CheckCircle2 className="h-3.5 w-3.5" />} label="Solde attendu compte 1" value={usd(t.expectedCollectionBalanceUSD)} sub={`encaissé − reversé − commissions virées${t.refundDueUSD ? ` + ${usd(t.refundDueUSD)} dus aux clients` : ''}${t.realCollectionBalanceUSD !== undefined && (t.cashNotDepositedUSD || 0) > 0 ? ` · à comparer au relevé : ${usd(t.realCollectionBalanceUSD)} (espèces non déposées : ${usd(t.cashNotDepositedUSD || 0)})` : ''}`} tone="text-emerald-800" />
          </div>
          {t.test.collectedUSD > 0 && <p className="text-[11px] text-amber-800">Paiements simulés (MODE TEST) : {usd(t.test.collectedUSD)} sur {t.test.tickets} billet(s), jamais comptés ci-dessus.</p>}
          {isFinance && (
            <form className="grid gap-2 rounded-xl border-2 border-emerald-100 bg-emerald-50/40 p-3 text-xs sm:grid-cols-[1fr_1fr_1.4fr_auto]" onSubmit={e => {
              e.preventDefault();
              const back = (t.commissionToReturnUSD || 0) > 0;
              run(() => op('POST', '/api/transfers', { ...transfer, direction: back ? 'return' : undefined }), back ? 'Retour des commissions enregistré.' : 'Virement des commissions enregistré.').then(() => setTransfer({ amountUSD: '', reference: '', note: '' }));
            }}>
              <p className="font-bold text-emerald-900 sm:col-span-4">{(t.commissionToReturnUSD || 0) > 0 ? 'Retour des commissions (annulation) : compte des commissions → compte d\'encaissement' : 'Virement des commissions : compte d\'encaissement → compte des commissions'}</p>
              <input aria-label="Montant viré" required inputMode="decimal" placeholder={`Montant (max ${usd((t.commissionToReturnUSD || 0) > 0 ? t.commissionToReturnUSD || 0 : t.commissionToTransferUSD)})`} value={transfer.amountUSD} onChange={e => setTransfer({ ...transfer, amountUSD: e.target.value })} className={input} />
              <input aria-label="Référence du transfert Mobile Money" required placeholder="Référence du transfert Mobile Money" value={transfer.reference} onChange={e => setTransfer({ ...transfer, reference: e.target.value })} className={input} />
              <input aria-label="Note" placeholder="Note (facultatif)" value={transfer.note} onChange={e => setTransfer({ ...transfer, note: e.target.value })} className={input} />
              <button disabled={busy} className={`${btn} border-emerald-700 bg-emerald-700 text-white`}>Enregistrer</button>
            </form>
          )}
          {(state.transfers || []).length > 0 && (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead><tr className="border-b-2 border-slate-200 text-left text-slate-500"><th className="py-1.5 pr-2">Date</th><th className="pr-2">Montant</th><th className="pr-2">Référence</th><th className="pr-2">De → vers</th><th>Par</th></tr></thead>
                <tbody>{state.transfers!.map(v => (
                  <tr key={v.id} className="border-b border-slate-100"><td className="py-1.5 pr-2">{when(v.at)}</td><td className="pr-2 font-mono font-bold">{usd(v.amountUSD)}</td><td className="pr-2 font-mono">{v.reference}</td><td className="pr-2 text-slate-600">{v.fromAccount} → {v.toAccount}</td><td>{v.by}</td></tr>
                ))}</tbody>
              </table>
            </div>
          )}
        </section>
      )}

      {/* 2.10.0 : commandes payées sans billet (complet, montant différent) : à rembourser aux clients */}
      {(state.refunds || []).length > 0 && (
        <section className={box}>
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Wallet className="h-4 w-4 text-rose-700" /> Remboursements aux clients ({(state.refunds || []).filter(r => r.status === 'refund_required').length} à faire)</h2>
          <p className="text-xs text-slate-600">Argent reçu sans billet valable : catégorie complète, montant ou devise différents, ou événement annulé (commandes en ligne et ventes au guichet de l'administration). Il reste sur le compte d'encaissement jusqu'au remboursement, enregistré par l'Admin financier avec sa référence.</p>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead><tr className="border-b-2 border-slate-200 text-left text-slate-500"><th className="py-1.5 pr-2">Commande</th><th className="pr-2">Client</th><th className="pr-2">Événement</th><th className="pr-2">Montant</th><th className="pr-2">Motif</th><th>État</th></tr></thead>
              <tbody>{(state.refunds || []).map(r => (
                <tr key={r.id} className="border-b border-slate-100 align-top">
                  <td className="py-1.5 pr-2 font-mono">{r.reference}<span className="block font-sans text-[10px] text-slate-500">{r.kind === 'guichet' ? `Guichet · ${r.tickets} billet(s)` : 'En ligne'}</span></td>
                  <td className="pr-2">{r.userName}{(r.payPhone || r.userPhone) ? <span className="block font-mono text-slate-500">{r.payPhone || r.userPhone}</span> : null}</td>
                  <td className="pr-2">{r.eventTitle}</td>
                  <td className="pr-2 font-mono font-bold">{usd(r.totalUSD)}<span className="block font-normal text-slate-500">{r.amount} {r.currency}</span></td>
                  <td className="pr-2 text-slate-600">{r.failureReason}</td>
                  <td>{r.status === 'refunded' ? <span className="font-semibold text-emerald-800">Remboursé — {r.refundReference} ({r.refundedBy})</span> : isFinance ? (
                    <span className="flex flex-wrap items-center gap-1">
                      <input aria-label={`Référence du remboursement ${r.reference}`} placeholder="Référence" value={refundRefs[r.id] || ''} onChange={e => setRefundRefs({ ...refundRefs, [r.id]: e.target.value })} className={`${input} w-32`} />
                      <button type="button" disabled={busy || !(refundRefs[r.id] || '').trim()} onClick={() => run(() => op('POST', r.kind === 'guichet' ? `/api/sales/${encodeURIComponent(r.id)}/refunded` : `/api/orders/${r.id}/refunded`, { reference: refundRefs[r.id].trim() }), `${r.reference} : remboursement enregistré.`)} className={`${btn} border-emerald-700 bg-emerald-700 text-white`}>Remboursé</button>
                    </span>
                  ) : <span className="font-semibold text-rose-800">À rembourser</span>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </section>
      )}

      {/* Toutes les demandes */}
      <section className={box}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Banknote className="h-4 w-4 text-slate-700" /> Demandes de reversement</h2>
          <div className="flex flex-wrap gap-1">
            {([['open', 'En validation'], ['completed', 'Payées'], ['rejected', 'Refusées'], ['all', 'Toutes']] as const).map(([k, l]) => (
              <button key={k} type="button" onClick={() => setFilter(k)} className={`${btn} ${filter === k ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>{l}</button>
            ))}
          </div>
        </div>
        <div className="space-y-2">
          {shown.length === 0 && <p className="text-center text-xs text-slate-500">Aucune demande.</p>}
          {shown.map(p => (
            <div key={p.id} className="space-y-2 rounded-xl border-2 border-slate-100 p-3 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p><span className="font-mono font-bold text-slate-500">{p.reference || p.id}</span> · <strong>{p.organizerName}</strong> · {eventCode(p.eventId)} {p.eventTitle}</p>
                <p className="flex items-center gap-2 font-mono font-black">{usd(p.amountUSD)} <PrintBtn p={p} /></p>
              </div>
              <p className="text-slate-600">{PAYOUT_STATUS_LABEL[p.status] || p.status}{p.transferReference ? ` — réf. ${p.transferReference}` : ''}{p.rejectReason ? ` — ${p.rejectReason}` : ''}{p.financeNotified ? ` · e-mail au service financier : ${p.financeNotified.status}` : ''}</p>
              <Steps p={p} />
              {isFinance && isPayoutOpen(p.status) && (
                amend?.id === p.id ? (
                  <form className="grid gap-2 rounded-lg bg-slate-50 p-2 sm:grid-cols-2" onSubmit={e => {
                    e.preventDefault();
                    run(() => op('POST', `/api/payouts/${p.id}/amend`, { amountUSD: amend.amountUSD, destinationAccount: amend.destinationAccount, reason: amend.reason }), `${p.reference} modifié : le circuit repart de l'étape 1.`).then(() => setAmend(null));
                  }}>
                    <input aria-label="Nouveau montant" inputMode="decimal" value={amend.amountUSD} onChange={e => setAmend({ ...amend, amountUSD: e.target.value })} className={input} />
                    <input aria-label="Compte de destination" value={amend.destinationAccount} onChange={e => setAmend({ ...amend, destinationAccount: e.target.value })} className={input} />
                    <input aria-label="Motif de la modification" required placeholder="Motif (ex. e-mail de l'organisateur du 14/10)" value={amend.reason} onChange={e => setAmend({ ...amend, reason: e.target.value })} className={`${input} sm:col-span-2`} />
                    <div className="flex gap-2 sm:col-span-2"><button disabled={busy} className={`${btn} border-slate-800 bg-slate-800 text-white`}>Enregistrer la modification</button><button type="button" onClick={() => setAmend(null)} className={`${btn} border-slate-300 text-slate-700`}>Annuler</button></div>
                  </form>
                ) : (
                  <button type="button" onClick={() => setAmend({ id: p.id, amountUSD: String(p.amountUSD), destinationAccount: p.destinationAccount, reason: '' })} className={`${btn} border-slate-300 text-slate-700`}><PencilLine className="h-3.5 w-3.5" /> Modifier (demande écrite de l'organisateur)</button>
                )
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Équipe */}
      {state.team && (
        <section className={box}>
          <h2 className="flex items-center gap-2 text-sm font-black text-slate-900"><Users className="h-4 w-4 text-sky-700" /> Équipe de validation</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {(['ceo', 'commercial', 'finance'] as const).map(r => (
              <div key={r} className="rounded-xl border-2 border-slate-100 p-3 text-xs">
                <p className="font-bold text-slate-800">{TEAM_LABEL[r]}</p>
                {state.team![r].length ? state.team![r].map(m => (
                  <div key={m.id} className="flex flex-wrap items-center justify-between gap-1 py-0.5">
                    <p className="text-slate-600">{m.name} <span className="font-mono text-slate-400">({m.login}{m.region ? ` — ${m.region}` : ''})</span>{m.pending && <span className="ml-1 rounded bg-amber-100 px-1 text-[10px] font-bold text-amber-900">à confirmer</span>}</p>
                    {!isAdminUser && m.id !== user.id && (
                      <button type="button" disabled={busy} title="Mot de passe oublié : nouveau mot de passe provisoire" onClick={() => { if (window.confirm(`Réinitialiser le mot de passe de ${m.name} ?`)) run(async () => { const r2 = await api<{ temporaryPassword?: string | null; sentTo?: string }>('POST', `/api/team/${m.id}`, { action: 'resetPassword' }); setTeamTemp({ name: m.name, password: r2.temporaryPassword, sentTo: r2.sentTo }); }, 'Mot de passe réinitialisé.'); }} className="inline-flex items-center gap-1 text-[10px] font-bold text-slate-600 underline"><KeyRound className="h-3 w-3" /> Réinitialiser</button>
                    )}
                  </div>
                )) : <p className="font-bold text-rose-700">Manquant</p>}
              </div>
            ))}
          </div>
          {teamTemp && <p role="alert" className="rounded-xl border-2 border-emerald-400 bg-emerald-50 px-3 py-2 text-xs text-emerald-950">{teamTemp.sentTo
            ? <>Réinitialisation faite : le mot de passe provisoire de {teamTemp.name} lui a été envoyé par e-mail ({teamTemp.sentTo}).</>
            : teamTemp.password ? <>Mot de passe provisoire de {teamTemp.name} (à remettre en main propre, affiché une seule fois) : <strong className="font-mono">{teamTemp.password}</strong></> : <>Réinitialisation faite pour {teamTemp.name}.</>}{' '}Son compte doit maintenant être reconfirmé par un autre membre que vous. <button type="button" className="ml-2 underline" onClick={() => setTeamTemp(null)}>Noté</button></p>}
          <p className="text-[11px] text-slate-500">Mots de passe et double authentification des membres : réinitialisés par un autre membre de l'équipe, jamais par l'administrateur.</p>
          {state.settings.financeEmail && <p className="flex items-center gap-1.5 text-xs text-slate-600"><Mail className="h-3.5 w-3.5" /> Service financier : {state.settings.financeEmail}</p>}
        </section>
      )}
    </div>
  );
};
