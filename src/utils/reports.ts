// src/utils/reports.ts — bons et rapports imprimables (2.9.3) : bon de reversement, état des reversements,
// sommes dues par événement, trésorerie et virements, bilan d'un événement, journal des accès, analyse et objectifs.
// Chaque rapport n'utilise que les données que la personne voit déjà à l'écran (mêmes droits, mêmes masquages).
import { PAYOUT_STATUS_LABEL, PAYOUT_STEPS, type Analytics, type Dues, type DuesRow, type Transfer, type Treasury } from '../lib/api';
import type { AccessLogEntry, EventTicketPass, OrganizerPayout, TicketBatchRange, TicketingEvent } from '../types';
import { amount, cdfOnly, dayOf, esc, openPrint, rateNote, usdInWords, usdOnly, when, type PrintCtx } from './print';

const sum = <T,>(list: T[], f: (x: T) => number) => list.reduce((n, x) => n + (f(x) || 0), 0);
const int = (n: number) => Math.round(n || 0).toLocaleString('fr-FR');
const note = (ctx: PrintCtx) => (rateNote(ctx) ? `<p class="muted">${esc(rateNote(ctx))}</p>` : '');
const kpi = (label: string, value: string) => `<div class="kpi"><span>${esc(label)}</span><b>${value}</b></div>`;
const STEP_ROLE_LABEL: Record<string, string> = { ceo: 'Chef d\'entreprise', commercial: 'Responsable commercial', admin: 'Administrateur (validation finale)', finance: 'Admin financier (transfert)' };

// ---------------------------------------------------------------------------
// Bon de reversement
// ---------------------------------------------------------------------------
function stampOf(p: OrganizerPayout): string {
  if (p.status === 'completed') return `<div class="stamp ok">PAYÉ — transfert ${esc(p.transferReference || '')} du ${esc(dayOf(p.completedAt))}</div>`;
  if (p.status === 'rejected') return '<div class="stamp ko">REFUSÉ — BON NON VALABLE</div>';
  if (p.status === 'admin_approved') return '<div class="stamp warn">VALIDÉ — À PAYER PAR L\'ADMIN FINANCIER</div>';
  return '<div class="stamp warn">EN COURS DE VALIDATION — NE PAS PAYER</div>';
}

function voucherBody(p: OrganizerPayout, ctx: PrintCtx, eventCode = ''): string {
  const byRole = new Map((p.approvals || []).map(a => [a.role, a]));
  const steps = PAYOUT_STEPS.map((s, i) => {
    const a = byRole.get(s.role);
    const decision = !a ? '<span class="tag">En attente</span>'
      : a.decision === 'rejected' ? `<span class="tag ko">Refusé</span> ${esc(a.reason || '')}`
      : a.decision === 'completed' ? '<span class="tag ok">Transfert effectué</span>' : '<span class="tag ok">Confirmé</span>';
    return `<tr><td>${i + 1}. ${esc(STEP_ROLE_LABEL[s.role])}</td><td>${esc(a?.by || '')}</td><td>${esc(a ? when(a.at) : '')}</td><td>${decision}</td></tr>`;
  }).join('');
  const amend = (p.amendments || []).map(a => `<tr><td>${esc(when(a.at))}</td><td class="n">${usdOnly(a.before.amountUSD)}</td><td class="n">${usdOnly(a.after.amountUSD)}</td><td>${a.after.destinationAccount !== a.before.destinationAccount ? '<b>Destination changée</b> — ' : ''}${esc(a.reason)}</td><td>${esc(a.by)}</td></tr>`).join('');
  return `
<h1>Bon de reversement ${esc(p.reference || p.id)}</h1>
<p class="muted">Paiement de la part de l'organisateur (ventes moins la commission de ${esc(ctx.brand)}), après clôture de l'événement et validation par quatre personnes distinctes.</p>
${stampOf(p)}
<table>
<tr><td class="k">Bénéficiaire</td><td><b>${esc(p.organizerName)}</b>${p.organizerPhone ? ` — ${esc(p.organizerPhone)}` : ''}</td></tr>
<tr><td class="k">Événement</td><td>${esc(eventCode)} ${esc(p.eventTitle)}</td></tr>
<tr><td class="k">Montant</td><td><span class="big">${usdOnly(p.amountUSD)}</span>${ctx.cdfRate > 0 ? `<br><span class="sub">Équivalent : ${cdfOnly(ctx, p.amountUSD)} (1 $ = ${ctx.cdfRate.toLocaleString('fr-FR')} FC au jour d'impression)</span>` : ''}</td></tr>
<tr><td class="k">Montant en toutes lettres</td><td>${esc(usdInWords(p.amountUSD))}</td></tr>
<tr><td class="k">Canal et compte de destination</td><td>${String(p.destinationAccount || '').toLowerCase().startsWith(String(p.paymentRail || '').toLowerCase()) ? '' : `${esc(p.paymentRail)} — `}<b>${esc(p.destinationAccount)}</b></td></tr>
<tr><td class="k">Demande</td><td>${esc(when(p.requestedAt))}${p.requestedBy ? ` par ${esc(p.requestedBy)}` : ''}${p.initiatedBy === 'finance' ? ' (service financier, pour le compte du bénéficiaire)' : ''}</td></tr>
<tr><td class="k">Statut</td><td><b>${esc(PAYOUT_STATUS_LABEL[p.status] || p.status)}</b>${p.rejectReason ? ` — ${esc(p.rejectReason)}` : ''}</td></tr>
${p.transferReference ? `<tr><td class="k">Référence du transfert</td><td><b>${esc(p.transferReference)}</b> — ${esc(when(p.completedAt))}</td></tr>` : ''}
${p.paidFrom ? `<tr><td class="k">Payé depuis</td><td>${esc(p.paidFrom)}</td></tr>` : ''}
</table>
<h2>Circuit de validation</h2>
<table><tr><th>Étape</th><th>Par</th><th>Date</th><th>Décision</th></tr>${steps}</table>
${amend ? `<h2>Modifications par le service financier (sur demande écrite)</h2><table><tr><th>Date</th><th class="n">Avant</th><th class="n">Après</th><th>Motif</th><th>Par</th></tr>${amend}</table>` : ''}
<h2>Signatures</h2>
<div class="sign"><div>Payé par (Admin financier) — nom, date, signature</div><div>Reçu par (bénéficiaire) — nom, date, signature</div></div>
<p class="muted" style="margin-top:8px">Ce bon ne vaut ordre de paiement qu'au statut « Validé — à payer ». Toute rature le rend nul. La trace complète (validations, modifications) est conservée dans le journal de la plateforme.</p>`;
}

export function printPayoutVoucher(p: OrganizerPayout, ctx: PrintCtx, eventCode = '') {
  openPrint(ctx, { title: 'Bon de reversement', reference: p.reference || p.id, body: voucherBody(p, ctx, eventCode) });
}
/** Plusieurs bons dans un seul document (un par page). */
export function printPayoutVouchers(list: OrganizerPayout[], ctx: PrintCtx, codeOf: (eventId: string) => string = () => '') {
  if (!list.length) return;
  openPrint(ctx, { title: 'Bons de reversement', subtitle: `${list.length} bon(s)`, body: list.map((p, i) => `<section${i ? ' class="pb"' : ''}>${voucherBody(p, ctx, codeOf(p.eventId))}</section>`).join('') });
}

// ---------------------------------------------------------------------------
// État des reversements
// ---------------------------------------------------------------------------
export function printPayoutsReport(list: OrganizerPayout[], ctx: PrintCtx, period: string, codeOf: (eventId: string) => string = () => '') {
  const rows = [...list].sort((a, b) => Date.parse(b.requestedAt) - Date.parse(a.requestedAt));
  const paid = rows.filter(p => p.status === 'completed');
  const open = rows.filter(p => !['completed', 'rejected'].includes(p.status));
  const rej = rows.filter(p => p.status === 'rejected');
  const body = `
<h1>État des reversements</h1>
<p class="muted">${esc(period)} — ${rows.length} demande(s).</p>
<div class="kpis">${kpi('Payés', `${amount(ctx, sum(paid, p => p.amountUSD))}<br><span class="sub">${paid.length} demande(s)</span>`)}${kpi('En validation', `${amount(ctx, sum(open, p => p.amountUSD))}<br><span class="sub">${open.length} demande(s)</span>`)}${kpi('Refusés', `${amount(ctx, sum(rej, p => p.amountUSD))}<br><span class="sub">${rej.length} demande(s)</span>`)}${kpi('Total demandé', amount(ctx, sum(rows, p => p.amountUSD)))}</div>
<table><thead><tr><th>Réf.</th><th>Demandé le</th><th>Bénéficiaire</th><th>Événement</th><th class="n">Montant</th><th>Statut</th><th>Transfert</th></tr></thead><tbody>
${rows.map(p => `<tr><td>${esc(p.reference || p.id)}</td><td>${esc(dayOf(p.requestedAt))}</td><td>${esc(p.organizerName)}</td><td>${esc(codeOf(p.eventId))} ${esc(p.eventTitle)}</td><td class="n">${amount(ctx, p.amountUSD)}</td><td>${esc(PAYOUT_STATUS_LABEL[p.status] || p.status)}${p.rejectReason ? `<br><span class="sub">${esc(p.rejectReason)}</span>` : ''}</td><td>${p.transferReference ? `${esc(p.transferReference)}<br><span class="sub">${esc(dayOf(p.completedAt))}</span>` : ''}</td></tr>`).join('') || '<tr><td colspan="7">Aucune demande sur la période.</td></tr>'}
</tbody><tfoot><tr><td colspan="4">Total</td><td class="n">${amount(ctx, sum(rows, p => p.amountUSD))}</td><td colspan="2"></td></tr></tfoot></table>
${note(ctx)}`;
  openPrint(ctx, { title: 'État des reversements', subtitle: period, body });
}

// ---------------------------------------------------------------------------
// Sommes dues par événement
// ---------------------------------------------------------------------------
export function printDuesReport(dues: Dues, ctx: PrintCtx, rows: DuesRow[] = dues.events) {
  const t = {
    net: sum(rows, r => r.netUSD), paid: sum(rows, r => r.paidOutUSD), prog: sum(rows, r => r.inProgressUSD),
    rem: sum(rows, r => Math.max(0, r.remainingUSD)), cash: sum(rows, r => r.cashNotDepositedUSD),
  };
  const body = `
<h1>Sommes dues aux organisateurs</h1>
<p class="muted">Par événement : part de l'organisateur sur les ventes en ligne et au guichet de l'administration (commission déduite), reversements payés et en cours, reste dû.</p>
<div class="kpis">${kpi('Part des organisateurs', amount(ctx, t.net))}${kpi('Déjà reversé', amount(ctx, t.paid))}${kpi('En validation', amount(ctx, t.prog))}${kpi('Reste dû', amount(ctx, t.rem))}</div>
${t.cash > 0 ? `<p class="muted"><b>Espèces du guichet pas encore versées sur le compte d'encaissement : ${amount(ctx, t.cash)}</b> (à verser par Mobile Money avant tout reversement correspondant).</p>` : ''}
<table><thead><tr><th>Événement</th><th>Date</th><th>Organisateur</th><th class="n">Billets</th><th class="n">Part organisateur</th><th class="n">Reversé</th><th class="n">En cours</th><th class="n">Reste dû</th><th>Clôture</th></tr></thead><tbody>
${rows.map(r => `<tr><td>${esc(r.code)} ${esc(r.title)}</td><td>${esc(dayOf(r.eventDate))}</td><td>${esc(r.organizerName)}</td><td class="n">${int(r.online.tickets + r.adminCash.tickets)}</td><td class="n">${amount(ctx, r.netUSD)}</td><td class="n">${amount(ctx, r.paidOutUSD)}</td><td class="n">${amount(ctx, r.inProgressUSD)}</td><td class="n"><b>${amount(ctx, Math.max(0, r.remainingUSD))}</b></td><td>${r.closedAt ? `Clos le ${esc(dayOf(r.closedAt))}` : r.endSignaledAt ? 'Fin signalée' : 'Ouvert'}</td></tr>`).join('') || '<tr><td colspan="9">Aucun événement.</td></tr>'}
</tbody><tfoot><tr><td colspan="4">Total</td><td class="n">${amount(ctx, t.net)}</td><td class="n">${amount(ctx, t.paid)}</td><td class="n">${amount(ctx, t.prog)}</td><td class="n">${amount(ctx, t.rem)}</td><td></td></tr></tfoot></table>
${note(ctx)}`;
  openPrint(ctx, { title: 'Sommes dues', subtitle: `${rows.length} événement(s)`, body });
}

// ---------------------------------------------------------------------------
// Trésorerie et virements
// ---------------------------------------------------------------------------
export function printTreasuryReport(t: Treasury, transfers: Transfer[], ctx: PrintCtx, period: string) {
  const com = transfers.filter(v => v.kind !== 'deposit');
  const dep = transfers.filter(v => v.kind === 'deposit');
  const table = (list: Transfer[]) => `<table><thead><tr><th>Date</th><th class="n">Montant</th><th>Référence</th><th>De → vers</th><th>Par</th><th>Note</th></tr></thead><tbody>${list.map(v => `<tr><td>${esc(when(v.at))}</td><td class="n">${amount(ctx, v.amountUSD)}</td><td>${esc(v.reference)}</td><td>${esc(v.fromAccount)} → ${esc(v.toAccount)}</td><td>${esc(v.by)}</td><td>${esc(v.note || '')}</td></tr>`).join('') || '<tr><td colspan="6">Aucun mouvement sur la période.</td></tr>'}</tbody><tfoot><tr><td>Total</td><td class="n">${amount(ctx, sum(list, v => v.amountUSD))}</td><td colspan="4"></td></tr></tfoot></table>`;
  const body = `
<h1>Trésorerie et virements</h1>
<p class="muted">Situation à la date d'impression ; mouvements : ${esc(period)}.</p>
<table>
<tr><td class="k">Compte 1 — encaissement (achats en ligne)</td><td>${esc(t.accounts.collection || 'non renseigné')}</td></tr>
<tr><td class="k">Compte 2 — commissions</td><td>${esc(t.accounts.commission || 'non renseigné')}</td></tr>
</table>
<div class="kpis">${kpi('Encaissé', amount(ctx, t.collectedUSD))}${(t.commissionToReturnUSD || 0) > 0 ? kpi('Commissions à ramener au compte 1', amount(ctx, t.commissionToReturnUSD || 0)) : kpi('Commissions à virer', amount(ctx, t.commissionToTransferUSD))}${kpi('Dû aux organisateurs', amount(ctx, t.owedToOrganizersUSD))}${kpi('Solde attendu compte 1', amount(ctx, t.expectedCollectionBalanceUSD))}</div>
<table><thead><tr><th>Poste</th><th class="n">Billets</th><th class="n">Encaissé</th><th class="n">Commission</th><th class="n">Part organisateurs</th></tr></thead><tbody>
<tr><td>Ventes en ligne</td><td class="n">${int(t.online.tickets)}</td><td class="n">${amount(ctx, t.online.collectedUSD)}</td><td class="n">${amount(ctx, t.online.commissionUSD)}</td><td class="n">${amount(ctx, t.online.organizersShareUSD)}</td></tr>
<tr><td>Guichet de l'administration (espèces)</td><td class="n">${int(t.cash.tickets)}</td><td class="n">${amount(ctx, t.cash.collectedUSD)}</td><td class="n">${amount(ctx, t.cash.commissionUSD)}</td><td class="n">${amount(ctx, t.cash.organizersShareUSD)}</td></tr>
</tbody><tfoot><tr><td>Total</td><td class="n">${int(t.online.tickets + t.cash.tickets)}</td><td class="n">${amount(ctx, t.collectedUSD)}</td><td class="n">${amount(ctx, t.commissionUSD)}</td><td class="n">${amount(ctx, t.organizersShareUSD)}</td></tr></tfoot></table>
<table style="margin-top:8px">
<tr><td class="k">Reversé aux organisateurs</td><td class="n">${amount(ctx, t.paidOutUSD)}</td></tr>
<tr><td class="k">En validation</td><td class="n">${amount(ctx, t.inProgressUSD)} (${int(t.inProgress)} demande(s))</td></tr>
<tr><td class="k">Commissions déjà virées sur le compte 2</td><td class="n">${amount(ctx, t.commissionTransferredUSD)}</td></tr>
${t.cashNotDepositedUSD !== undefined ? `<tr><td class="k">Espèces du guichet déposées / à déposer</td><td class="n">${amount(ctx, t.cashDepositedUSD || 0)} / <b>${amount(ctx, t.cashNotDepositedUSD)}</b></td></tr>` : ''}
${(t.refundDueUSD || t.refundedUSD) ? `<tr><td class="k">Dû aux clients (commandes sans billet) / déjà remboursé</td><td class="n"><b>${amount(ctx, t.refundDueUSD || 0)}</b> (${int(t.refundDue || 0)}) / ${amount(ctx, t.refundedUSD || 0)}</td></tr>` : ''}
${t.test.collectedUSD > 0 ? `<tr><td class="k">Paiements simulés (mode test, non comptés)</td><td class="n">${amount(ctx, t.test.collectedUSD)}</td></tr>` : ''}
</table>
<h2>Virements des commissions (compte 1 → compte 2)</h2>${table(com)}
<h2>Versements Mobile Money des espèces du guichet</h2>${table(dep)}
${note(ctx)}`;
  openPrint(ctx, { title: 'Trésorerie', subtitle: period, body });
}

// ---------------------------------------------------------------------------
// Bilan d'un événement
// ---------------------------------------------------------------------------
const RESULT_LABEL: Record<string, string> = { granted: 'Entrée autorisée', duplicate_denied: 'Déjà entré (refusé)', invalid_unknown: 'Invalide / inconnu', blacklisted_denied: 'Billet bloqué' };

export function printEventReport(ev: TicketingEvent, data: { passes?: EventTicketPass[]; logs?: AccessLogEntry[]; due?: DuesRow; payouts: OrganizerPayout[] }, ctx: PrintCtx) {
  const passes = (data.passes || []).filter(p => p.eventId === ev.id && !p.testPayment && p.status !== 'cancelled');
  const logs = (data.logs || []).filter(l => l.eventId === ev.id);
  const pays = data.payouts.filter(p => p.eventId === ev.id);
  const tiers = ev.tiers.filter(t => t.capacity > 0 || t.sold > 0).map(t => {
    const ps = passes.filter(p => p.tierName === t.name);
    return { name: t.name, cap: t.capacity, sold: t.sold, price: t.priceUSD, gross: passes.length ? sum(ps, p => p.pricePaidUSD) : t.sold * t.priceUSD, used: ps.filter(p => p.status === 'used').length };
  });
  const channels = new Map<string, { n: number; gross: number }>();
  for (const p of passes) {
    const k = p.isBatchTicket ? 'Plages (revendeurs)' : p.onlineSale ? `En ligne — ${p.paymentRail}` : `Guichet — ${p.paymentRail}`;
    const c = channels.get(k) || { n: 0, gross: 0 }; c.n++; c.gross += p.pricePaidUSD || 0; channels.set(k, c);
  }
  const byResult = new Map<string, number>();
  for (const l of logs) byResult.set(l.result, (byResult.get(l.result) || 0) + 1);
  const byGate = new Map<string, number>();
  for (const l of logs) if (l.result === 'granted') byGate.set(l.gate, (byGate.get(l.gate) || 0) + 1);
  const offline = logs.filter(l => l.offlineSynced);
  const offlineBad = logs.filter(l => l.offlineUnauthorized);
  const offlineDup = offline.filter(l => l.result === 'duplicate_denied');
  const sold = sum(tiers, t => t.sold), cap = sum(tiers, t => t.cap), gross = sum(tiers, t => t.gross);
  const commission = gross * (ev.commissionRatePercent || 0) / 100;
  const d = data.due;
  const body = `
<h1>Bilan — ${esc(ev.code)} ${esc(ev.title)}</h1>
<p class="muted">${esc(dayOf(ev.eventDate))} · ${esc(ev.venue)}${ev.city ? `, ${esc(ev.city)}` : ''} · organisateur : ${esc(ev.organizerName)} · commission ${esc(ev.commissionRatePercent)} %
${ev.closed ? ` · clos le ${esc(dayOf(ev.closed.at))} par ${esc(ev.closed.by)}` : ev.endSignaled ? ' · fin signalée, clôture à faire' : ''}${ev.offlineScan ? ' · contrôle hors ligne autorisé' : ''}</p>
<div class="kpis">${kpi('Billets vendus', `${int(sold)} / ${int(cap)}<br><span class="sub">${cap ? Math.round((sold / cap) * 100) : 0} % de remplissage</span>`)}${kpi('Ventes', amount(ctx, gross))}${kpi('Commission', amount(ctx, commission))}${kpi('Part organisateur', amount(ctx, gross - commission))}</div>
<h2>Ventes par catégorie</h2>
<table><thead><tr><th>Catégorie</th><th class="n">Prix</th><th class="n">Capacité</th><th class="n">Vendus</th><th class="n">Ventes</th>${passes.length ? '<th class="n">Entrés</th>' : ''}</tr></thead><tbody>
${tiers.map(t => `<tr><td>${esc(t.name)}</td><td class="n">${amount(ctx, t.price)}</td><td class="n">${int(t.cap)}</td><td class="n">${int(t.sold)}</td><td class="n">${amount(ctx, t.gross)}</td>${passes.length ? `<td class="n">${int(t.used)}</td>` : ''}</tr>`).join('')}
</tbody><tfoot><tr><td>Total</td><td></td><td class="n">${int(cap)}</td><td class="n">${int(sold)}</td><td class="n">${amount(ctx, gross)}</td>${passes.length ? `<td class="n">${int(sum(tiers, t => t.used))}</td>` : ''}</tr></tfoot></table>
${channels.size ? `<h2>Ventes par canal</h2><table><thead><tr><th>Canal</th><th class="n">Billets</th><th class="n">Montant</th></tr></thead><tbody>${[...channels].map(([k, c]) => `<tr><td>${esc(k)}</td><td class="n">${int(c.n)}</td><td class="n">${amount(ctx, c.gross)}</td></tr>`).join('')}</tbody></table>` : ''}
${logs.length ? `<h2>Contrôle d'accès</h2>
<table><thead><tr><th>Résultat des scans</th><th class="n">Nombre</th></tr></thead><tbody>${[...byResult].map(([k, n]) => `<tr><td>${esc(RESULT_LABEL[k] || k)}</td><td class="n">${int(n)}</td></tr>`).join('')}</tbody></table>
${byGate.size ? `<table style="margin-top:6px"><thead><tr><th>Entrées par portique</th><th class="n">Entrées</th></tr></thead><tbody>${[...byGate].map(([g, n]) => `<tr><td>${esc(g)}</td><td class="n">${int(n)}</td></tr>`).join('')}</tbody></table>` : ''}
<p class="muted">Scans faits hors ligne puis synchronisés : ${int(offline.length)}${offlineDup.length ? ` — <b>${int(offlineDup.length)} doublon(s) découvert(s) à la synchronisation</b>` : ''}${offlineBad.length ? ` — <b>${int(offlineBad.length)} scan(s) hors ligne non autorisé(s)</b>` : ''}.</p>` : ''}
${d ? `<h2>Sommes dues à l'organisateur</h2><table>
<tr><td class="k">Part organisateur (en ligne + guichet administration)</td><td class="n">${amount(ctx, d.netUSD)}</td></tr>
<tr><td class="k">Validée au portique</td><td class="n">${amount(ctx, d.validated.netUSD)} (${int(d.validated.tickets)} billet(s))</td></tr>
<tr><td class="k">Déjà reversé</td><td class="n">${amount(ctx, d.paidOutUSD)}</td></tr>
<tr><td class="k">En validation</td><td class="n">${amount(ctx, d.inProgressUSD)}</td></tr>
<tr><td class="k"><b>Reste dû</b></td><td class="n"><b>${amount(ctx, Math.max(0, d.remainingUSD))}</b></td></tr>
${d.cashNotDepositedUSD > 0 ? `<tr><td class="k">Espèces pas encore déposées</td><td class="n">${amount(ctx, d.cashNotDepositedUSD)}</td></tr>` : ''}
</table>` : ''}
${pays.length ? `<h2>Reversements</h2><table><thead><tr><th>Réf.</th><th>Demandé le</th><th class="n">Montant</th><th>Statut</th><th>Transfert</th></tr></thead><tbody>${pays.map(p => `<tr><td>${esc(p.reference || p.id)}</td><td>${esc(dayOf(p.requestedAt))}</td><td class="n">${amount(ctx, p.amountUSD)}</td><td>${esc(PAYOUT_STATUS_LABEL[p.status] || p.status)}</td><td>${esc(p.transferReference || '')}</td></tr>`).join('')}</tbody></table>` : ''}
${!passes.length && !logs.length ? '<p class="muted">Détail des billets et des scans non inclus : réservé à l\'administrateur et à l\'organisateur de l\'événement.</p>' : ''}
${note(ctx)}`;
  openPrint(ctx, { title: 'Bilan d\'événement', reference: ev.code, body });
}

// ---------------------------------------------------------------------------
// Journal des accès
// ---------------------------------------------------------------------------
export function printAccessLogReport(logs: AccessLogEntry[], ctx: PrintCtx, label: string, onlyAnomalies = false) {
  const rows = (onlyAnomalies ? logs.filter(l => l.result !== 'granted' || l.offlineUnauthorized) : logs)
    .slice().sort((a, b) => Date.parse(a.timestamp) - Date.parse(b.timestamp));
  const count = (r: string) => rows.filter(l => l.result === r).length;
  const body = `
<h1>Journal des accès${onlyAnomalies ? ' — refus et anomalies' : ''}</h1>
<p class="muted">${esc(label)} — ${rows.length} scan(s). Les codes de billet sont ceux visibles par la personne qui imprime.</p>
<div class="kpis">${kpi('Entrées', int(count('granted')))}${kpi('Déjà entrés', int(count('duplicate_denied')))}${kpi('Invalides', int(count('invalid_unknown')))}${kpi('Bloqués', int(count('blacklisted_denied')))}</div>
<table><thead><tr><th>Heure</th><th>Événement</th><th>Billet</th><th>Titulaire</th><th>Portique</th><th>Agent</th><th>Résultat</th></tr></thead><tbody>
${rows.map(l => `<tr><td>${esc(when(l.timestamp))}${l.offlineSynced ? '<br><span class="sub">hors ligne</span>' : ''}</td><td>${esc(l.eventTitle)}</td><td>${esc(l.passCode)}<br><span class="sub">${esc(l.tierName)}</span></td><td>${esc(l.holderName)}</td><td>${esc(l.gate)}</td><td>${esc(l.scannedBy)}</td><td><span class="tag ${l.result === 'granted' ? 'ok' : l.result === 'duplicate_denied' ? 'warn' : 'ko'}">${esc(RESULT_LABEL[l.result] || l.result)}</span>${l.notes ? `<br><span class="sub">${esc(l.notes)}</span>` : ''}</td></tr>`).join('') || '<tr><td colspan="7">Aucun scan.</td></tr>'}
</tbody></table>`;
  openPrint(ctx, { title: 'Journal des accès', subtitle: label, body });
}

// ---------------------------------------------------------------------------
// Analyse et objectifs (direction)
// ---------------------------------------------------------------------------
const MONTHS = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const monthLabel = (key: string) => { const [y, m] = key.split('-').map(Number); return `${MONTHS[m - 1]} ${y}`; };
const METRICS: Array<[keyof Analytics['last30'], string, boolean]> = [['grossUSD', 'Ventes de billets', true], ['commissionUSD', 'Commissions', true], ['tickets', 'Billets vendus', false], ['events', 'Nouveaux événements', false], ['organizers', 'Organisateurs actifs', false]];

export function printAnalyticsReport(a: Analytics, ctx: PrintCtx) {
  const fmt = (m: boolean, n: number) => (m ? amount(ctx, n) : int(n));
  const periods = (['month', 'quarter', 'year'] as const).map(k => {
    const p = a.periods[k];
    const title = { month: 'Mois en cours', quarter: 'Trimestre en cours', year: 'Année en cours' }[k];
    return `<h2>${title} <span class="sub">(${esc(dayOf(p.start))} → ${esc(dayOf(p.end))}, ${Math.ceil(p.remainingDays).toLocaleString('fr-FR')} j restants)</span></h2>
<table><thead><tr><th>Indicateur</th><th class="n">Objectif</th><th class="n">Réalisé</th><th class="n">Prévision fin de période</th><th class="n">Atteinte prévue</th></tr></thead><tbody>
${METRICS.map(([m, label, money]) => {
      const target = p.target[m] as number | undefined;
      const pct = target ? Math.round((p.projected[m] / target) * 100) : null;
      return `<tr><td>${esc(label)}</td><td class="n">${target ? fmt(money, target) : '—'}</td><td class="n">${fmt(money, p.actual[m])}</td><td class="n">${fmt(money, p.projected[m])}</td><td class="n">${pct === null ? '—' : `<span class="tag ${pct >= 100 ? 'ok' : pct >= 85 ? 'warn' : 'ko'}">${pct} %</span>`}</td></tr>`;
    }).join('')}
</tbody></table>${p.target.updatedBy ? `<p class="muted">Objectifs fixés par ${esc(p.target.updatedBy)} le ${esc(dayOf(p.target.updatedAt))}.</p>` : ''}`;
  }).join('');
  const body = `
<h1>Analyse et objectifs</h1>
<p class="muted">Données au ${esc(when(a.generatedAt))}. Les prévisions prolongent la tendance des mois passés et le rythme des 30 derniers jours : ce sont des estimations${a.reliable ? '' : ` (historique court : ${a.historyMonths} mois, prévisions peu fiables)`}.</p>
<div class="kpis">${kpi('Ventes 30 derniers jours', amount(ctx, a.last30.grossUSD))}${kpi('Commissions 30 j', amount(ctx, a.last30.commissionUSD))}${kpi('Billets 30 j', int(a.last30.tickets))}${kpi('Organisateurs actifs 30 j', int(a.last30.organizers))}</div>
${periods}
<h2>Ventes mensuelles et prévision</h2>
<table><thead><tr><th>Mois</th><th class="n">Ventes</th><th class="n">Commissions</th><th class="n">Billets</th><th>Nature</th></tr></thead><tbody>
${a.months.map((m, i) => `<tr><td>${esc(monthLabel(m.key))}</td><td class="n">${amount(ctx, m.grossUSD)}</td><td class="n">${amount(ctx, m.commissionUSD)}</td><td class="n">${int(m.tickets)}</td><td>${i === a.months.length - 1 ? 'Mois en cours' : 'Réel'}</td></tr>`).join('')}
${a.forecast.map(f => `<tr><td>${esc(monthLabel(f.key))}</td><td class="n">${amount(ctx, f.grossUSD)}<br><span class="sub">${usdOnly(f.grossUSDLow)} à ${usdOnly(f.grossUSDHigh)}</span></td><td class="n">${amount(ctx, f.commissionUSD)}</td><td class="n">${int(f.tickets)}</td><td><i>Prévision</i></td></tr>`).join('')}
</tbody></table>
${a.events.length ? `<h2>Événements à venir : remplissage prévu</h2><table><thead><tr><th>Événement</th><th>Date</th><th class="n">Vendus / capacité</th><th class="n">Rythme / jour</th><th class="n">Remplissage prévu</th><th>Risque</th></tr></thead><tbody>
${a.events.map(e => `<tr><td>${esc(e.code)} ${esc(e.title)}<br><span class="sub">${esc(e.organizerName)}</span></td><td>${esc(dayOf(e.eventDate))}</td><td class="n">${int(e.sold)} / ${int(e.capacity)}</td><td class="n">${e.velocityPerDay.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}</td><td class="n">${int(e.projectedFillPercent)} %</td><td><span class="tag ${e.risk === 'low' ? 'ok' : e.risk === 'medium' ? 'warn' : 'ko'}">${e.risk === 'low' ? 'Faible' : e.risk === 'medium' ? 'Moyen' : 'Élevé'}</span></td></tr>`).join('')}
</tbody></table>` : ''}
${note(ctx)}`;
  openPrint(ctx, { title: 'Analyse et objectifs', body });
}

// ---------------------------------------------------------------------------
// Répartition des portiques (contrôle hors ligne, 2.9.5)
// ---------------------------------------------------------------------------
export function printGateAssignment(ev: TicketingEvent, passes: EventTicketPass[], batches: TicketBatchRange[], ctx: PrintCtx) {
  const gates = ev.offlineScan?.gates || [];
  const mine = passes.filter(p => p.eventId === ev.id && p.status !== 'cancelled' && !p.testPayment);
  const rows = gates.map(g => {
    const ps = mine.filter(p => p.offlineGate === g);
    const plages = batches.filter(b => b.eventId === ev.id && ps.some(p => p.batchId === b.id));
    const orders = new Set(ps.filter(p => p.orderId).map(p => p.orderId)).size;
    const sales = new Set(ps.filter(p => !p.batchId && !p.orderId).map(p => p.transactionReference || p.id)).size;
    return { g, n: ps.length, plages, orders, sales, used: ps.filter(p => p.status === 'used').length };
  });
  const none = mine.filter(p => !p.offlineGate).length;
  const body = `
<h1>Répartition des portiques — ${esc(ev.code)} ${esc(ev.title)}</h1>
<p class="muted">${esc(dayOf(ev.eventDate))} · ${esc(ev.venue)} · contrôle hors ligne autorisé par ${esc(ev.offlineScan?.by || '—')} le ${esc(dayOf(ev.offlineScan?.at))}. Chaque lot de billets (plage, commande en ligne, vente au guichet) passe par un seul portique ; un billet présenté ailleurs est refusé (« Mauvais portique »). Un seul téléphone par portique.</p>
<table><thead><tr><th>Portique</th><th class="n">Billets</th><th class="n">Déjà entrés</th><th class="n">Commandes en ligne</th><th class="n">Ventes au guichet</th><th>Plages (revendeurs)</th></tr></thead><tbody>
${rows.map(r => `<tr><td><b>${esc(r.g)}</b></td><td class="n">${int(r.n)}</td><td class="n">${int(r.used)}</td><td class="n">${int(r.orders)}</td><td class="n">${int(r.sales)}</td><td>${r.plages.map(b => `${esc(b.batchNumber)} — ${esc(b.name)}${b.distributorName ? ` (${esc(b.distributorName)})` : ''}, N° ${b.startNumber} à ${b.endNumber}`).join('<br>') || '—'}</td></tr>`).join('')}
</tbody><tfoot><tr><td>Total</td><td class="n">${int(sum(rows, r => r.n))}</td><td class="n">${int(sum(rows, r => r.used))}</td><td class="n">${int(sum(rows, r => r.orders))}</td><td class="n">${int(sum(rows, r => r.sales))}</td><td></td></tr></tfoot></table>
${none ? `<p class="muted"><b>${int(none)} billet(s) sans portique</b> : rechargez la page ; s'il en reste, retirez puis autorisez de nouveau le contrôle hors ligne (c'est aussi ainsi que l'on change les portiques).</p>` : ''}
<h2>À communiquer</h2>
<p>Aux revendeurs : le portique de chacune de leurs plages. Aux agents : leur portique, à choisir sur le téléphone. Aux acheteurs en ligne : le portique figure sur leur billet (« Entrée par : … »).</p>`;
  openPrint(ctx, { title: 'Répartition des portiques', reference: ev.code, body });
}
