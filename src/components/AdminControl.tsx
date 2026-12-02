// src/components/AdminControl.tsx — contrôle par l'administrateur de tout ce que font les organisateurs :
// comptes (validation, suspension), coordonnées de transfert (vérification), événements (validation avant mise
// en vente), messages du site, grille tarifaire et coordonnées publiques, contrat et accord de partenariat.
import React, { useEffect, useMemo, useState } from 'react';
import { Archive, BadgeCheck, CalendarCheck, FileText, Headphones, Inbox, Mail, MessageCircle, Phone, Send, Settings2, Users } from 'lucide-react';
import { api, ApiError, op, payoutLabel, waNumber, type ServerState, type ServerUser } from '../lib/api';
import type { EventArchiveSummary, TicketingEvent } from '../types';
import { loadDocuments } from '../content/documents';
import { DEFAULT_PLANS } from './PublicSite';

type Section = 'organizers' | 'events' | 'messages' | 'chat' | 'pricing' | 'documents' | 'archives';
const box = 'rounded-2xl border-2 border-sky-200 bg-white p-5 shadow-xs';
const btn = 'rounded-lg border-2 px-2.5 py-1 text-xs font-bold disabled:opacity-50';
const input = 'w-full rounded-lg border-2 border-slate-300 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-slate-800 focus:outline-none';
const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

/** Éléments en attente d'une décision de l'administrateur. */
export function pendingCounts(state: ServerState) {
  const orgs = state.users.filter(u => u.role === 'organizer');
  const organizers = orgs.filter(u => u.organizerStatus === 'pending' && u.active).length;
  const payouts = orgs.filter(u => u.payoutInfo && !u.payoutInfo.verifiedAt).length;
  const messages = (state.messages || []).filter(m => !m.handled).length + (state.chatUnread || 0);
  // Les événements ne sont plus validés un par un : ceux d'un compte en attente sont publiés à la validation du compte.
  return { organizers, payouts, messages, total: organizers + payouts + messages };
}

export const AdminControl: React.FC<{ state: ServerState; onChanged: () => void; onNotify: (t: 'success' | 'error', m: string) => void }> = ({ state, onChanged, onNotify }) => {
  const counts = pendingCounts(state);
  const [section, setSection] = useState<Section>('organizers');
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, fn: () => Promise<unknown>, success: string) => {
    setBusy(key);
    try { await fn(); onNotify('success', success); onChanged(); }
    catch (e) { onNotify('error', e instanceof ApiError ? e.message : 'Erreur inattendue.'); }
    finally { setBusy(null); }
  };
  const sections: Array<[Section, string, React.ReactNode, number]> = [
    ['organizers', 'Organisateurs', <Users className="h-4 w-4" />, counts.organizers + counts.payouts],
    ['events', 'Événements des organisateurs', <CalendarCheck className="h-4 w-4" />, 0],
    ['messages', 'Messages', <Inbox className="h-4 w-4" />, (state.messages || []).filter(m => !m.handled).length],
    ['chat', 'Chat en direct', <Headphones className="h-4 w-4" />, state.chatUnread || 0],
    ['pricing', 'Tarifs et contact', <Settings2 className="h-4 w-4" />, 0],
    ['documents', 'Contrat et partenariat', <FileText className="h-4 w-4" />, 0],
    ['archives', 'Archives', <Archive className="h-4 w-4" />, 0],
  ];
  return (
    <section className={`${box} space-y-4`} aria-labelledby="ctrl-title">
      <div>
        <h2 id="ctrl-title" className="text-base font-black text-slate-950">Contrôle des organisateurs et du site public</h2>
        <p className="text-xs text-slate-500">Vous validez chaque compte organisateur et lui attribuez sa formule (commission) selon son type d'événements ; il publie ensuite ses événements lui-même. Vous pouvez retirer un événement à tout moment.</p>
      </div>
      <nav className="flex flex-wrap gap-1.5" aria-label="Sections du contrôle">
        {sections.map(([id, label, icon, n]) => (
          <button key={id} type="button" onClick={() => setSection(id)} aria-current={section === id ? 'page' : undefined} className={`flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold ${section === id ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'}`}>
            {icon} {label}{n > 0 && <span className="rounded-full bg-amber-400 px-1.5 text-[10px] font-black text-slate-950">{n}</span>}
          </button>
        ))}
      </nav>
      {section === 'organizers' && <OrganizersSection state={state} busy={busy} run={run} />}
      {section === 'events' && <EventsSection state={state} busy={busy} run={run} />}
      {section === 'messages' && <MessagesSection state={state} busy={busy} run={run} />}
      {section === 'chat' && <AdminChat busy={busy} run={run} />}
      {section === 'pricing' && <PricingSettings state={state} busy={busy} run={run} />}
      {section === 'documents' && <DocumentsSettings state={state} busy={busy} run={run} />}
      {section === 'archives' && <ArchivesSection state={state} busy={busy} run={run} />}
    </section>
  );
};

type RunFn = (key: string, fn: () => Promise<unknown>, success: string) => Promise<void>;
interface SectionProps { state: ServerState; busy: string | null; run: RunFn }

const STATUS: Record<string, [string, string]> = {
  pending: ['En attente', 'border-amber-300 bg-amber-50 text-amber-900'],
  approved: ['Validé', 'border-emerald-300 bg-emerald-50 text-emerald-900'],
  suspended: ['Suspendu', 'border-rose-300 bg-rose-50 text-rose-900'],
};

const OrganizersSection: React.FC<SectionProps> = ({ state, busy, run }) => {
  const docsVersion = state.documents?.version;
  const orgs = useMemo(() => state.users.filter(u => u.role === 'organizer')
    .sort((a, b) => Number(b.organizerStatus === 'pending') - Number(a.organizerStatus === 'pending') || Number(!!b.payoutInfo && !b.payoutInfo.verifiedAt) - Number(!!a.payoutInfo && !a.payoutInfo.verifiedAt)), [state.users]);
  const plans = state.settings.plans?.length ? state.settings.plans : DEFAULT_PLANS;
  const [chosen, setChosen] = useState<Record<string, string>>({});
  const planOf = (u: ServerUser) => chosen[u.id] ?? u.plan ?? u.requestedPlan ?? '';
  const planLabel = (id?: string) => { const p = plans.find(x => x.id === id); return p ? `${p.name} (${p.percent} %)` : '—'; };
  const decide = (u: ServerUser, status: 'approved' | 'suspended' | 'pending') => {
    if (status === 'approved') {
      const plan = planOf(u);
      if (!plan) { window.alert('Choisissez d\'abord la formule (commission) de cet organisateur.'); return; }
      run(`${u.id}-approved`, () => api('PATCH', `/api/organizers/${u.id}`, { status, plan }), `Organisateur validé (formule ${planLabel(plan)}) : ses événements préparés sont publiés.`);
      return;
    }
    let reason = '';
    if (status === 'suspended') { reason = window.prompt(`Motif de la suspension de ${u.name} (affiché à l'organisateur) :`) || ''; if (!reason.trim()) return; }
    run(`${u.id}-${status}`, () => api('PATCH', `/api/organizers/${u.id}`, { status, reason }), status === 'suspended' ? 'Organisateur suspendu : ses événements sont retirés de la vente.' : 'Organisateur remis en attente.');
  };
  if (!orgs.length) return <p className="text-sm text-slate-500">Aucun organisateur pour le moment.</p>;
  return (
    <ul className="space-y-3">
      {orgs.map(u => {
        const st = STATUS[u.organizerStatus || 'approved'];
        const evCount = state.events.filter(e => e.ownerId === u.id).length;
        return (
          <li key={u.id} className="space-y-2 rounded-xl border-2 border-slate-200 p-3 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-sm font-black text-slate-950">{u.organizationName || u.name} <span className={`ml-1 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${st[1]}`}>{st[0]}</span>{!u.active && <span className="ml-1 rounded-md border border-slate-300 px-1.5 py-0.5 text-[10px] font-bold text-slate-500">Désactivé</span>}</p>
                <p className="text-slate-600">{u.name} · {u.login} · {u.phone} · {evCount} événement(s) · {u.selfRegistered ? `inscrit en ligne le ${fmt(u.createdAt)}` : 'créé par l\'administration'}</p>
                {u.organizerReason && <p className="text-rose-800">Motif : {u.organizerReason}</p>}
                {u.verifyRequired?.length ? (
                  <p className="mt-1 flex flex-wrap items-center gap-1.5">
                    {(['phone', 'email'] as const).filter(c => u.verifyRequired?.includes(c)).map(c => {
                      const done = c === 'phone' ? u.phoneVerifiedAt : u.emailVerifiedAt;
                      const label = c === 'phone' ? 'Téléphone' : 'E-mail';
                      return done
                        ? <span key={c} className="rounded-md border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900">{label} vérifié</span>
                        : (
                          <span key={c} className="flex items-center gap-1">
                            <span className="rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">{label} non vérifié</span>
                            <button type="button" disabled={!!busy} title="Après avoir contrôlé vous-même ce numéro ou cette adresse (appel, échange)" onClick={() => run(`${u.id}-v-${c}`, () => api('POST', `/api/users/${u.id}/verify`, { channel: c }), `${label} marqué comme vérifié.`)} className={`${btn} border-slate-300 text-slate-700`}>Marquer vérifié</button>
                          </span>
                        );
                    })}
                  </p>
                ) : null}
                <p className="mt-1 text-slate-700">Type d'événements demandé : <strong>{u.requestedPlan ? plans.find(p => p.id === u.requestedPlan)?.name || u.requestedPlan : 'non précisé'}</strong>
                  {' · '}Formule attribuée : <strong className="text-rose-800">{u.plan ? planLabel(u.plan) : 'aucune (à choisir)'}</strong></p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <label className="flex items-center gap-1 font-bold text-slate-700">Formule
                  <select value={planOf(u)} disabled={!!busy} aria-label={`Formule de ${u.organizationName || u.name}`}
                    onChange={ev => {
                      const plan = ev.target.value;
                      if (u.organizerStatus === 'approved' && plan && plan !== u.plan) {
                        if (!window.confirm(`Passer ${u.organizationName || u.name} en formule ${planLabel(plan)} ? Ses prochains événements seront créés à ce taux (la formule d\'un événement déjà publié se change dans « Événements des organisateurs »).`)) return;
                        run(`${u.id}-plan`, () => api('PATCH', `/api/organizers/${u.id}`, { plan }), 'Formule de l\'organisateur modifiée.');
                      } else setChosen({ ...chosen, [u.id]: plan });
                    }}
                    className="rounded-lg border-2 border-slate-300 px-1.5 py-0.5">
                    <option value="">— Choisir —</option>
                    {plans.map(p => <option key={p.id} value={p.id}>{p.name} ({p.percent} %)</option>)}
                  </select>
                </label>
                {u.organizerStatus !== 'approved' && <button type="button" disabled={!!busy} onClick={() => decide(u, 'approved')} className={`${btn} border-emerald-600 bg-emerald-600 text-white`}>Valider</button>}
                {u.organizerStatus !== 'suspended' && <button type="button" disabled={!!busy} onClick={() => decide(u, 'suspended')} className={`${btn} border-rose-400 text-rose-800`}>Suspendre</button>}
                {u.organizerStatus === 'suspended' && <button type="button" disabled={!!busy} onClick={() => decide(u, 'pending')} className={`${btn} border-slate-300 text-slate-700`}>Remettre en attente</button>}
              </div>
            </div>
            <div className="grid gap-2 md:grid-cols-2">
              <div className="rounded-lg bg-slate-50 p-2">
                <p className="font-bold text-slate-800">Contrat et partenariat</p>
                {u.contractVersion
                  ? <p className={u.contractVersion === docsVersion ? 'text-emerald-800' : 'text-amber-800'}>Acceptés le {fmt(u.contractAcceptedAt)} (version {u.contractVersion}{u.contractVersion === docsVersion ? '' : ' — ancienne version : sera redemandée'})</p>
                  : <p className="text-amber-800">Pas encore acceptés.</p>}
              </div>
              <div className="rounded-lg bg-slate-50 p-2">
                <p className="font-bold text-slate-800">Coordonnées de transfert</p>
                {u.payoutInfo ? (
                  <>
                    <p className="font-mono text-slate-800">{payoutLabel(u.payoutInfo)}</p>
                    {u.payoutInfo.verifiedAt
                      ? <p className="flex items-center gap-1 text-emerald-800"><BadgeCheck className="h-3.5 w-3.5" /> Vérifiées le {fmt(u.payoutInfo.verifiedAt)} par {u.payoutInfo.verifiedBy}</p>
                      : (
                        <p className="mt-1 text-amber-800">À vérifier par l'<strong>Admin financier</strong> (onglet Finance) — saisies le {fmt(u.payoutInfo.updatedAt)}. Séparation des tâches : celui qui paie vérifie où part l'argent.</p>
                      )}
                  </>
                ) : <p className="text-amber-800">Pas encore renseignées.</p>}
              </div>
            </div>
          </li>
        );
      })}
    </ul>
  );
};

const EventsSection: React.FC<SectionProps> = ({ state, busy, run }) => {
  const plans = state.settings.plans?.length ? state.settings.plans : DEFAULT_PLANS;
  const [filter, setFilter] = useState<'all' | 'published' | 'waiting' | 'withdrawn'>('all');
  const owner = (e: TicketingEvent) => state.users.find(u => u.id === e.ownerId);
  const orgaEvents = state.events.filter(e => owner(e)?.role === 'organizer')
    .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  const list = orgaEvents.filter(e => filter === 'all' || (filter === 'published' ? e.approval === 'approved' || !e.approval : filter === 'waiting' ? e.approval === 'pending' : e.approval === 'rejected'));
  const withdraw = (e: TicketingEvent) => {
    const reason = window.prompt(`Motif du retrait de « ${e.title} » (affiché à l'organisateur) :`) || '';
    if (!reason.trim()) return;
    run(`${e.id}-rejected`, () => op('POST', `/api/events/${e.id}/approval`, { decision: 'rejected', reason }), 'Événement retiré de la vente.');
  };
  const republish = (e: TicketingEvent) => run(`${e.id}-approved`, () => op('POST', `/api/events/${e.id}/approval`, { decision: 'approved' }), 'Événement remis en vente.');
  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-600">Les organisateurs validés publient leurs événements eux-mêmes, à la commission de la formule que vous leur avez attribuée. Ceux d'un compte en attente sont publiés automatiquement à la validation du compte. Vous pouvez retirer un événement de la vente (avec motif) ou le remettre en vente.</p>
      <div className="flex flex-wrap gap-1.5">
        {([['all', 'Tous'], ['published', 'Publiés'], ['waiting', 'Compte en attente'], ['withdrawn', 'Retirés']] as const).map(([id, label]) => (
          <button key={id} type="button" onClick={() => setFilter(id)} aria-pressed={filter === id} className={`${btn} ${filter === id ? 'border-slate-800 bg-slate-800 text-white' : 'border-slate-300 text-slate-700'}`}>{label}</button>
        ))}
      </div>
      {!list.length && <p className="text-sm text-slate-500">Aucun événement dans cette liste.</p>}
      <ul className="space-y-3">
        {list.map(e => {
          const o = owner(e);
          const ownerOk = !o || !o.organizerStatus || o.organizerStatus === 'approved';
          return (
            <li key={e.id} className="flex flex-col gap-3 rounded-xl border-2 border-slate-200 p-3 text-xs sm:flex-row">
              <div className="flex aspect-[16/9] w-full shrink-0 items-center justify-center overflow-hidden rounded-lg bg-slate-100 text-[11px] text-slate-400 sm:w-44">
                {e.imageId ? <img src={`/api/public/media/${e.imageId}`} alt="" className="h-full w-full object-cover" /> : 'Pas de photo'}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm font-black text-slate-950">{e.title} <span className="font-mono text-[11px] text-slate-500">{e.code}</span>
                  {e.approval === 'pending' && <span className="ml-1 rounded-md border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold text-amber-900">Compte en attente</span>}
                  {e.approval === 'rejected' && <span className="ml-1 rounded-md border border-rose-300 bg-rose-50 px-1.5 py-0.5 text-[10px] font-bold text-rose-900">Retiré</span>}
                  {(e.approval === 'approved' || !e.approval) && <span className="ml-1 rounded-md border border-emerald-300 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-900">Publié</span>}
                </p>
                <p className="text-slate-600">{fmt(e.eventDate)} · {e.venue}{e.city ? `, ${e.city}` : ''} · {e.category}</p>
                <p className="text-slate-600">Organisateur : <strong>{o?.organizationName || e.organizerName}</strong>{o && !ownerOk && <span className="ml-1 font-bold text-amber-800">(compte non validé)</span>}</p>
                <p className="text-slate-600">{e.tiers.filter(t => t.capacity > 0).map(t => `${t.name} ${t.priceUSD} $ × ${t.capacity}`).join(' · ')}</p>
                {e.description && <p className="line-clamp-3 text-slate-500">{e.description}</p>}
                {e.approval === 'rejected' && <p className="font-bold text-rose-800">Motif du retrait : {e.approvalReason}</p>}
                {e.approval === 'pending' && !e.plan
                  ? <p className="font-mono font-bold text-rose-800">Commission : fixée à la validation du compte</p>
                  : (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <label className="flex items-center gap-1 font-bold text-slate-700">Formule
                        <select value={e.plan || ''} disabled={!!busy} onChange={ev => run(`${e.id}-plan`, () => op('PATCH', `/api/events/${e.id}`, { plan: ev.target.value }), 'Formule de l\'événement modifiée.')} className="rounded-lg border-2 border-slate-300 px-1.5 py-0.5">
                          {!e.plan && <option value="">— ({e.commissionRatePercent} %)</option>}
                          {plans.map(p => <option key={p.id} value={p.id}>{p.name} ({p.percent} %)</option>)}
                        </select>
                      </label>
                      <span className="font-mono font-bold text-rose-800">Commission : {e.commissionRatePercent} %</span>
                    </div>
                  )}
              </div>
              <div className="flex shrink-0 flex-row gap-1.5 sm:flex-col">
                {e.approval === 'rejected' && <button type="button" disabled={!!busy || !ownerOk} title={ownerOk ? '' : 'Validez d\'abord le compte de l\'organisateur'} onClick={() => republish(e)} className={`${btn} border-emerald-600 bg-emerald-600 text-white`}>Remettre en vente</button>}
                {e.approval !== 'rejected' && <button type="button" disabled={!!busy} onClick={() => withdraw(e)} className={`${btn} border-rose-400 text-rose-800`}>Retirer de la vente</button>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};

interface ArchiveRow { id: string; code: string; title: string; eventDate: string; organizerName?: string; records: number; passes: number; blocker: string | null; archived: EventArchiveSummary | null }
interface ArchiveOverview { totals: { events: number; passes: number; logs: number; orders: number }; memoryMB: number; archivable: ArchiveRow[]; blocked: ArchiveRow[]; archived: ArchiveRow[]; dir: string }
const usd = (n: number) => `${n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })} $`;

/** Archivage des événements terminés et soldés : la base en mémoire reste légère. */
const ArchivesSection: React.FC<SectionProps> = ({ state, busy, run }) => {
  const [data, setData] = useState<ArchiveOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const load = () => api<ArchiveOverview>('GET', '/api/archives').then(d => { setData(d); setError(null); }).catch(e => setError(e instanceof ApiError ? e.message : 'Chargement impossible.'));
  useEffect(() => { load(); }, [state.version]);
  if (error) return <p className="text-sm text-rose-800">{error}</p>;
  if (!data) return <p className="text-sm text-slate-500">Chargement…</p>;
  const act = (id: string, restore: boolean) => run(`arch-${id}`, async () => { await api('POST', `/api/archives/${id}${restore ? '/restore' : ''}`, {}); setConfirmId(null); await load(); }, restore ? 'Archive restaurée : billets et scans revenus (noms anonymisés).' : 'Événement archivé : ses données ont quitté la base.');
  return (
    <div className="space-y-4 text-xs">
      <div className="rounded-xl bg-slate-50 p-3 text-slate-700">
        <p><strong>Base actuelle</strong> : {data.totals.events.toLocaleString('fr-FR')} événements, {data.totals.passes.toLocaleString('fr-FR')} billets, {data.totals.logs.toLocaleString('fr-FR')} scans, {data.totals.orders.toLocaleString('fr-FR')} commandes · mémoire du serveur : {data.memoryMB.toLocaleString('fr-FR')} Mo.</p>
        <p className="mt-1">Un événement terminé depuis plus de 30 jours, sans paiement ni reversement en cours et dont le solde est reversé, peut être archivé. Ses billets, scans, commandes et reversements quittent la base et sont rangés, chiffrés et <strong>anonymisés</strong>, dans un fichier ({data.dir}). Le résumé reste sur l'événement ; la restauration est possible à tout moment, sans les noms. Les tableaux de bord ne comptent plus les événements archivés.</p>
      </div>
      <section className="space-y-2">
        <h3 className="text-sm font-black text-slate-950">Archivables ({data.archivable.length})</h3>
        {!data.archivable.length && <p className="text-slate-500">Aucun événement à archiver pour le moment.</p>}
        <ul className="space-y-2">
          {data.archivable.map(e => (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-slate-200 p-3">
              <span><strong className="text-slate-950">{e.title}</strong> <span className="font-mono text-slate-500">{e.code}</span> · {fmt(e.eventDate)} · {e.organizerName} · {e.passes.toLocaleString('fr-FR')} billets, {e.records.toLocaleString('fr-FR')} lignes</span>
              {confirmId === e.id ? (
                <span className="flex items-center gap-1.5">
                  <span className="font-bold text-amber-800">Retirer ces données de la base ?</span>
                  <button type="button" disabled={!!busy} onClick={() => act(e.id, false)} className={`${btn} border-slate-800 bg-slate-800 text-white`}>Archiver</button>
                  <button type="button" onClick={() => setConfirmId(null)} className={`${btn} border-slate-300 text-slate-700`}>Annuler</button>
                </span>
              ) : <button type="button" disabled={!!busy} onClick={() => setConfirmId(e.id)} className={`${btn} border-slate-800 text-slate-800`}>Archiver…</button>}
            </li>
          ))}
        </ul>
      </section>
      {data.blocked.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-black text-slate-950">Pas encore archivables ({data.blocked.length})</h3>
          <ul className="space-y-1">
            {data.blocked.map(e => <li key={e.id} className="text-slate-700"><strong>{e.title}</strong> <span className="font-mono text-slate-500">{e.code}</span> · <span className="text-amber-800">{e.blocker}</span></li>)}
          </ul>
        </section>
      )}
      <section className="space-y-2">
        <h3 className="text-sm font-black text-slate-950">Archivés ({data.archived.length})</h3>
        {!data.archived.length && <p className="text-slate-500">Aucun événement archivé.</p>}
        <ul className="space-y-2">
          {data.archived.map(e => e.archived && (
            <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border-2 border-slate-200 bg-slate-50 p-3">
              <span><strong className="text-slate-950">{e.title}</strong> <span className="font-mono text-slate-500">{e.code}</span> · archivé le {fmt(e.archived.at)} par {e.archived.by} · {e.archived.counts.passes.toLocaleString('fr-FR')} billets ({e.archived.counts.used.toLocaleString('fr-FR')} entrées) · recette {usd(e.archived.totals.grossUSD)} · reversé {usd(e.archived.totals.payoutsUSD)} · <span className="font-mono">{e.archived.file}</span></span>
              <button type="button" disabled={!!busy} onClick={() => act(e.id, true)} className={`${btn} border-slate-300 text-slate-700`}>Restaurer</button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
};

const MessagesSection: React.FC<SectionProps> = ({ state, busy, run }) => {
  const [showAll, setShowAll] = useState(false);
  const all = state.messages || [];
  const list = showAll ? all : all.filter(m => !m.handled);
  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-xs font-bold text-slate-700"><input type="checkbox" checked={showAll} onChange={e => setShowAll(e.target.checked)} /> Afficher aussi les messages traités ({all.filter(m => m.handled).length})</label>
      {!list.length && <p className="text-sm text-slate-500">Aucun message {showAll ? '' : 'à traiter'}.</p>}
      <ul className="space-y-2">
        {list.map(m => (
          <li key={m.id} className={`space-y-1 rounded-xl border-2 p-3 text-xs ${m.handled ? 'border-slate-200 bg-slate-50' : 'border-amber-300 bg-white'}`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p><strong className="text-sm text-slate-950">{m.name}</strong> · <span className="font-bold text-sky-800">{m.topic}</span> · {fmt(m.at)}</p>
              <button type="button" disabled={!!busy} onClick={() => run(m.id, () => op('PATCH', `/api/messages/${m.id}`, { handled: !m.handled }), m.handled ? 'Message remis à traiter.' : 'Message marqué comme traité.')} className={`${btn} ${m.handled ? 'border-slate-300 text-slate-700' : 'border-emerald-600 bg-emerald-600 text-white'}`}>{m.handled ? 'Remettre à traiter' : 'Marquer comme traité'}</button>
            </div>
            <p className="whitespace-pre-line text-slate-700">{m.message}</p>
            <div className="flex flex-wrap gap-3 pt-1 font-bold">
              {m.email && <a href={`mailto:${m.email}?subject=${encodeURIComponent(`Re : ${m.topic}`)}`} className="flex items-center gap-1 text-slate-800 underline"><Mail className="h-3.5 w-3.5" /> {m.email}</a>}
              {m.phone && <a href={`tel:${m.phone.replace(/\s/g, '')}`} className="flex items-center gap-1 text-slate-800 underline"><Phone className="h-3.5 w-3.5" /> {m.phone}</a>}
              {m.phone && <a href={`https://wa.me/${waNumber(m.phone)}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-emerald-800 underline"><MessageCircle className="h-3.5 w-3.5" /> WhatsApp</a>}
              {m.handled && m.handledBy && <span className="font-normal text-slate-500">Traité par {m.handledBy}</span>}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};

interface ChatMessage { n: number; from: 'visitor' | 'admin'; at: string; text: string; by?: string }
interface ChatSummary { id: string; at: string; name: string; email?: string; phone?: string; status: 'open' | 'closed'; unreadAdmin: number; lastAt: string; lastFrom: 'visitor' | 'admin'; total: number; messages: ChatMessage[] }

/** Chat en direct : conversations des visiteurs de « Nous contacter », relevées toutes les 4 secondes tant que l'écran est ouvert. */
const AdminChat: React.FC<{ busy: string | null; run: RunFn }> = ({ busy, run }) => {
  const [chats, setChats] = useState<ChatSummary[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const logRef = React.useRef<HTMLDivElement>(null);
  const refresh = React.useCallback(async () => {
    if (document.hidden) return;
    try { const r = await api<{ chats: ChatSummary[] }>('GET', '/api/chats'); setChats(r.chats); setError(null); }
    catch (e) { setError(e instanceof ApiError ? e.message : 'Serveur injoignable.'); }
    finally { setLoaded(true); }
  }, []);
  useEffect(() => {
    void refresh();
    const t = setInterval(refresh, 4000);
    const onVisible = () => { if (!document.hidden) void refresh(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { clearInterval(t); document.removeEventListener('visibilitychange', onVisible); };
  }, [refresh]);
  const current = chats.find(c => c.id === openId) || null;
  // Ouvrir une conversation la marque comme lue ; un message reçu pendant qu'elle est ouverte aussi.
  useEffect(() => {
    if (current && current.unreadAdmin > 0) { op('PATCH', `/api/chats/${current.id}`, { read: true }).then(refresh).catch(() => { /* réessayé au prochain relevé */ }); }
  }, [current?.id, current?.unreadAdmin, refresh]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const el = logRef.current; if (el) el.scrollTop = el.scrollHeight; }, [current?.id, current?.total]);
  const reply = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!current || !text.trim()) return;
    const t = text;
    await run(`chat-${current.id}`, async () => { await op('POST', `/api/chats/${current.id}/reply`, { text: t }); setText(''); await refresh(); }, 'Réponse envoyée.');
  };
  const unread = chats.filter(c => c.unreadAdmin > 0).length;
  return (
    <div className="grid gap-3 lg:grid-cols-[18rem_1fr]">
      <div className="space-y-2">
        <p className="text-xs text-slate-600">{unread ? `${unread} conversation(s) avec un message non lu.` : 'Aucun message non lu.'} Mise à jour automatique toutes les 4 secondes.</p>
        {error && <p role="alert" className="rounded-lg border border-rose-300 bg-rose-50 px-2 py-1 text-xs font-semibold text-rose-800">{error}</p>}
        {loaded && !chats.length && <p className="text-sm text-slate-500">Aucune conversation pour le moment. Elles arrivent depuis la page « Nous contacter » du site.</p>}
        <ul className="max-h-[28rem] space-y-1.5 overflow-y-auto">
          {chats.map(c => (
            <li key={c.id}>
              <button type="button" onClick={() => setOpenId(c.id)} aria-current={openId === c.id ? 'true' : undefined}
                className={`w-full rounded-xl border-2 p-2.5 text-left text-xs ${openId === c.id ? 'border-slate-900 bg-slate-50' : c.unreadAdmin ? 'border-amber-300 bg-amber-50/60' : 'border-slate-200 bg-white'}`}>
                <span className="flex items-center justify-between gap-2">
                  <strong className="truncate text-sm text-slate-950">{c.name}</strong>
                  {c.unreadAdmin > 0 && <span className="rounded-full bg-amber-400 px-1.5 text-[10px] font-black text-slate-950">{c.unreadAdmin}</span>}
                </span>
                <span className="block truncate text-slate-600">{c.messages[c.messages.length - 1]?.text}</span>
                <span className="block text-[10px] text-slate-500">{fmt(c.lastAt)}{c.status === 'closed' ? ' · close' : ''}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div className="min-w-0 rounded-2xl border-2 border-slate-200 p-3">
        {!current ? <p className="py-10 text-center text-sm text-slate-500">Choisissez une conversation.</p> : (
          <div className="space-y-2">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="text-xs">
                <p className="text-sm font-black text-slate-950">{current.name} <span className="font-normal text-slate-500">· commencée {fmt(current.at)}</span></p>
                <div className="flex flex-wrap gap-3 font-bold">
                  {current.email && <a href={`mailto:${current.email}`} className="flex items-center gap-1 underline"><Mail className="h-3.5 w-3.5" /> {current.email}</a>}
                  {current.phone && <a href={`tel:${current.phone.replace(/\s/g, '')}`} className="flex items-center gap-1 underline"><Phone className="h-3.5 w-3.5" /> {current.phone}</a>}
                  {current.phone && <a href={`https://wa.me/${waNumber(current.phone)}`} target="_blank" rel="noreferrer" className="flex items-center gap-1 text-emerald-800 underline"><MessageCircle className="h-3.5 w-3.5" /> WhatsApp</a>}
                </div>
              </div>
              <button type="button" disabled={!!busy} onClick={() => run(`chat-${current.id}`, async () => { await op('PATCH', `/api/chats/${current.id}`, { closed: current.status !== 'closed' }); await refresh(); }, current.status === 'closed' ? 'Conversation rouverte.' : 'Conversation close.')}
                className={`${btn} ${current.status === 'closed' ? 'border-slate-300 text-slate-700' : 'border-emerald-600 bg-emerald-600 text-white'}`}>{current.status === 'closed' ? 'Rouvrir' : 'Clore la conversation'}</button>
            </div>
            <div ref={logRef} role="log" aria-live="polite" className="h-72 space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-3">
              {current.total > current.messages.length && <p className="text-center text-[11px] text-slate-500">… {current.total - current.messages.length} message(s) plus anciens non affichés</p>}
              {current.messages.map(m => (
                <div key={m.n} className={`flex ${m.from === 'admin' ? 'justify-end' : 'justify-start'}`}>
                  <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm ${m.from === 'admin' ? 'bg-emerald-700 text-white' : 'border-2 border-slate-200 bg-white text-slate-900'}`}>
                    <p className={`text-[11px] font-black ${m.from === 'admin' ? 'text-emerald-100' : 'text-slate-500'}`}>{m.from === 'admin' ? (m.by || 'Support') : current.name} · {new Date(m.at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</p>
                    <p className="whitespace-pre-wrap break-words">{m.text}</p>
                  </div>
                </div>
              ))}
            </div>
            <form onSubmit={reply} className="flex items-end gap-2">
              <label className="sr-only" htmlFor="admin-chat-input">Votre réponse</label>
              <textarea id="admin-chat-input" rows={2} maxLength={1000} value={text} onChange={e => setText(e.target.value)}
                onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); void reply(); } }}
                className={`${input} resize-none`} placeholder="Votre réponse (Entrée pour envoyer). Le visiteur la voit signée « Support TNB »." />
              <button disabled={!!busy || !text.trim()} aria-label="Envoyer la réponse" className="inline-flex h-10 shrink-0 items-center gap-1 rounded-lg border-2 border-emerald-700 bg-emerald-700 px-3 text-xs font-bold text-white disabled:opacity-50"><Send className="h-4 w-4" /></button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};

const PricingSettings: React.FC<SectionProps> = ({ state, busy, run }) => {
  const s = state.settings;
  const [contact, setContact] = useState({ contactEmail: s.contactEmail || '', contactAddress: s.contactAddress || '', whatsapp: s.whatsapp || '', contactHours: s.contactHours || '' });
  const [plans, setPlans] = useState((s.plans?.length ? s.plans : DEFAULT_PLANS).map(p => ({ id: p.id, name: p.name, percent: String(p.percent), description: p.description })));
  const [levels, setLevels] = useState((s.partnerLevels || []).map(l => ({ name: l.name, percent: String(l.percent) })));
  const [invPrice, setInvPrice] = useState(String(s.invitationPriceUSD ?? 0.6));
  const [pubFee, setPubFee] = useState(String(s.eventPublishFeeUSD ?? 3));
  const [invTiers, setInvTiers] = useState((s.invitationTiers || []).map(t => ({ min: String(t.min), price: String(t.priceUSD) })));
  const [beforeEvent, setBeforeEvent] = useState(String(s.payoutBeforeEventPercent ?? 50));
  const [autoClose, setAutoClose] = useState(String(s.autoCloseGraceHours ?? 6));
  const [cutoff, setCutoff] = useState(String(s.salesCutoffMinutes ?? 150));
  return (
    <form className="space-y-5" onSubmit={e => {
      e.preventDefault();
      run('pricing', () => op('PUT', '/api/settings', {
        ...contact,
        plans: plans.map(p => ({ id: p.id, percent: Number(p.percent.replace(',', '.')), description: p.description })),
        partnerLevels: levels.map(l => ({ name: l.name, percent: Number(l.percent.replace(',', '.')) })),
        payoutBeforeEventPercent: Number(beforeEvent.replace(',', '.')),
        autoCloseGraceHours: Number(autoClose.replace(',', '.')),
        salesCutoffMinutes: Number(cutoff.replace(',', '.')),
        invitationPriceUSD: Number(invPrice.replace(',', '.')),
        eventPublishFeeUSD: Number(pubFee.replace(',', '.')),
        invitationTiers: invTiers.map(t => ({ min: Number(t.min), priceUSD: Number(t.price.replace(',', '.')) })),
      }), 'Tarifs et coordonnées enregistrés : visibles tout de suite sur le site.');
    }}>
      <fieldset className="space-y-2">
        <legend className="text-sm font-black text-slate-950">Coordonnées (onglet « Nous contacter » et pied de page)</legend>
        <p className="text-[11px] text-slate-500">Le téléphone principal se règle dans Personnalisation.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <label className="block text-xs font-bold text-slate-700">E-mail<input type="email" value={contact.contactEmail} onChange={e => setContact({ ...contact, contactEmail: e.target.value })} className={input} /></label>
          <label className="block text-xs font-bold text-slate-700">WhatsApp<input value={contact.whatsapp} onChange={e => setContact({ ...contact, whatsapp: e.target.value })} className={input} placeholder="0812345678" /></label>
          <label className="block text-xs font-bold text-slate-700">Adresse<input value={contact.contactAddress} onChange={e => setContact({ ...contact, contactAddress: e.target.value })} className={input} placeholder="Avenue…, Gombe, Kinshasa" /></label>
          <label className="block text-xs font-bold text-slate-700">Horaires<input value={contact.contactHours} onChange={e => setContact({ ...contact, contactHours: e.target.value })} className={input} placeholder="Lundi–samedi, 8 h – 19 h" /></label>
        </div>
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="text-sm font-black text-slate-950">Formules (onglet « Tarifs » et création d'événement)</legend>
        <p className="text-[11px] text-slate-500">Le pourcentage s'applique aux nouveaux événements ; ceux déjà créés gardent leur taux. Pensez à mettre le contrat (article 6.1) en cohérence.</p>
        {plans.map((p, i) => (
          <div key={p.id} className="grid gap-2 rounded-lg bg-slate-50 p-2 sm:grid-cols-[10rem_6rem_1fr]">
            <p className="self-center text-xs font-black text-slate-900">{p.name}</p>
            <label className="text-xs font-bold text-slate-700">%<input inputMode="decimal" value={p.percent} onChange={e => setPlans(plans.map((x, j) => (j === i ? { ...x, percent: e.target.value } : x)))} className={`${input} font-mono`} /></label>
            <label className="text-xs font-bold text-slate-700">Description<input value={p.description} maxLength={500} onChange={e => setPlans(plans.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} className={input} /></label>
          </div>
        ))}
      </fieldset>
      {levels.length > 0 && (
        <fieldset className="space-y-2">
          <legend className="text-sm font-black text-slate-950">Niveaux de partenariat (commission sur les événements du partenaire)</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {levels.map((l, i) => (
              <label key={l.name} className="text-xs font-bold text-slate-700">{l.name} (%)<input inputMode="decimal" value={l.percent} onChange={e => setLevels(levels.map((x, j) => (j === i ? { ...x, percent: e.target.value } : x)))} className={`${input} font-mono`} /></label>
            ))}
          </div>
        </fieldset>
      )}
      <fieldset className="space-y-1">
        <legend className="text-sm font-black text-slate-950">Reversements avant l'événement (contrat, article 7.3)</legend>
        <label className="flex items-center gap-2 text-xs font-bold text-slate-700">Part du solde reversable avant la date de l'événement
          <input inputMode="decimal" value={beforeEvent} onChange={e => setBeforeEvent(e.target.value)} className={`${input} w-20 font-mono`} /> %
        </label>
        <p className="text-[11px] text-slate-500">S'applique aux organisateurs inscrits en ligne ; le reste couvre d'éventuels remboursements et devient reversable après l'événement.</p>
      </fieldset>
      <fieldset className="space-y-1">
        <legend className="text-sm font-black text-slate-950">Fermeture de la vente en ligne et des plages</legend>
        <label className="flex items-center gap-2 text-xs font-bold text-slate-700">Délai après l'heure de début de l'événement
          <input inputMode="numeric" value={cutoff} onChange={e => setCutoff(e.target.value)} className={`${input} w-20 font-mono`} /> minutes (0 à 720 ; 150 = 2 h 30)
        </label>
        <p className="text-[11px] text-slate-500">Passé ce délai, plus de vente en ligne ni de génération de plages de billets. Le guichet reste ouvert jusqu'à l'heure de fin.</p>
      </fieldset>
      <fieldset className="space-y-1">
        <legend className="text-sm font-black text-slate-950">Clôture automatique des événements</legend>
        <label className="flex items-center gap-2 text-xs font-bold text-slate-700">Délai après l'heure de fin de l'événement
          <input inputMode="decimal" value={autoClose} onChange={e => setAutoClose(e.target.value)} className={`${input} w-20 font-mono`} /> heures (0 à 72)
        </label>
        <p className="text-[11px] text-slate-500">Une fois l'heure de fin passée, la vente se ferme. Après ce délai, le système signale la fin et déclare l'événement clos : le portique se ferme et les reversements deviennent possibles (avec leurs quatre validations). Vous pouvez suspendre la clôture automatique d'un événement (litige) depuis sa fiche « Modifier ».</p>
      </fieldset>
      <fieldset className="space-y-2">
        <legend className="text-sm font-black text-slate-950">Invitations des hôtes (mariages, fêtes, galas)</legend>
        <label className="flex items-center gap-2 text-xs font-bold text-slate-700">Prix d'une invitation (QR code)
          <input inputMode="decimal" value={invPrice} onChange={e => setInvPrice(e.target.value)} className={`${input} w-24 font-mono`} /> $
        </label>
        <p className="text-[11px] text-slate-500">Valeur par défaut : 0,60 $ (entre 0,05 et 50 $). S'applique aux NOUVELLES commandes ; les commandes déjà passées gardent leur prix.</p>
        <label className="flex items-center gap-2 text-xs font-bold text-slate-700">Frais de publication d'un événement (une seule fois, ajoutés à la 1re commande)
          <input inputMode="decimal" value={pubFee} onChange={e => setPubFee(e.target.value)} className={`${input} w-24 font-mono`} /> $
        </label>
        <p className="text-[11px] text-slate-500">Valeur par défaut : 3 $ (0 = publication gratuite). Les événements déjà payés restent publiés.</p>
        <p className="text-xs font-bold text-slate-700">Tarif dégressif (facultatif, 5 paliers au plus, par commande)</p>
        {invTiers.map((t, i) => (
          <div key={i} className="flex flex-wrap items-center gap-2 rounded-lg bg-slate-50 p-2 text-xs font-bold text-slate-700">
            À partir de <input inputMode="numeric" aria-label="Nombre d'invitations" value={t.min} onChange={e => setInvTiers(invTiers.map((x, j) => (j === i ? { ...x, min: e.target.value } : x)))} className={`${input} w-20 font-mono`} /> invitations :
            <input inputMode="decimal" aria-label="Prix unitaire" value={t.price} onChange={e => setInvTiers(invTiers.map((x, j) => (j === i ? { ...x, price: e.target.value } : x)))} className={`${input} w-24 font-mono`} /> $ chacune
            <button type="button" className="ml-auto text-rose-700 underline" onClick={() => setInvTiers(invTiers.filter((_, j) => j !== i))}>Retirer</button>
          </div>
        ))}
        {invTiers.length < 5 && <button type="button" className={`${btn} border-slate-300 bg-white px-3 py-1 text-slate-800`} onClick={() => setInvTiers([...invTiers, { min: '', price: '' }])}>Ajouter un palier</button>}
      </fieldset>
      <button disabled={!!busy} className={`${btn} border-slate-800 bg-slate-800 px-4 py-2 text-white`}>{busy === 'pricing' ? 'Enregistrement…' : 'Enregistrer'}</button>
    </form>
  );
};

const DocumentsSettings: React.FC<SectionProps> = ({ state, busy, run }) => {
  const docs = state.documents;
  // Textes en vigueur demandés au serveur (ils ne sont pas dans le code du site).
  const [contract, setContract] = useState('');
  const [partnership, setPartnership] = useState('');
  const [loaded, setLoaded] = useState(false);
  const reload = () => loadDocuments().then(d => { setContract(d.contract); setPartnership(d.partnership); setLoaded(true); }).catch(() => setLoaded(true));
  useEffect(() => { reload(); }, [docs?.version]);
  const placeholders = (contract.match(/\\\[[^\]]*\\\]/g) || []).length + (partnership.match(/\\\[[^\]]*\\\]/g) || []).length;
  const accepted = state.users.filter(u => u.role === 'organizer' && u.contractVersion === docs?.version).length;
  return (
    <div className="space-y-3 text-xs">
      <p className="text-slate-700">Version en vigueur : <strong className="font-mono">{docs?.version}</strong>{docs?.updatedAt ? ` (modifiée le ${fmt(docs.updatedAt)})` : ' — modèles livrés avec l\'application'} · acceptée par {accepted} organisateur(s).</p>
      {placeholders > 0 && <p className="rounded-lg border border-amber-300 bg-amber-50 p-2 font-semibold text-amber-950">{placeholders} passage(s) entre crochets restent à compléter (dénomination, RCCM, adresse…). Complétez-les, faites relire par un avocat, puis enregistrez : c'est cette version que les organisateurs liront et accepteront.</p>}
      <p className="text-slate-500">Enregistrer crée une nouvelle version : chaque organisateur devra la relire et l'accepter à sa prochaine connexion. Format : Markdown (titres #, listes -, tableaux |, **gras**).</p>
      <label className="block font-bold text-slate-700">Contrat de prestation de billetterie
        <textarea rows={12} value={contract} onChange={e => setContract(e.target.value)} className={`${input} font-mono`} />
      </label>
      <label className="block font-bold text-slate-700">Accord de partenariat
        <textarea rows={12} value={partnership} onChange={e => setPartnership(e.target.value)} className={`${input} font-mono`} />
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!!busy || !loaded || !contract.trim() || !partnership.trim()} onClick={() => { if (window.confirm('Publier cette nouvelle version ? Tous les organisateurs devront l\'accepter de nouveau.')) run('docs', () => api('PUT', '/api/documents', { contract, partnership }), 'Nouvelle version publiée.'); }} className={`${btn} border-slate-800 bg-slate-800 px-4 py-2 text-white`}>Publier la nouvelle version</button>
        {(docs?.contract || docs?.partnership) && <button type="button" disabled={!!busy} onClick={() => { if (window.confirm('Revenir aux modèles livrés avec l\'application ? Une nouvelle version sera à accepter.')) { run('docs', () => api('PUT', '/api/documents', { contract: null, partnership: null }), 'Modèles rétablis.'); } }} className={`${btn} border-slate-300 px-4 py-2 text-slate-700`}>Revenir aux modèles</button>}
      </div>
    </div>
  );
};
