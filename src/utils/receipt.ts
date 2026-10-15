// src/utils/receipt.ts — relevé imprimable d'un reversement (organisateur, partenaire, équipe financière).
// Tout texte venant des données est échappé : aucun contenu ne peut s'exécuter dans la fenêtre d'impression.
import type { OrganizerPayout } from '../types';

const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' }) : '—');
const STATUS: Record<string, string> = {
  pending: 'En validation — étape 1/4 (Chef d\'entreprise)',
  ceo_approved: 'En validation — étape 2/4 (Responsable commercial)',
  commercial_approved: 'En validation — étape 3/4 (administrateur, validation finale)',
  admin_approved: 'Validé — étape 4/4 (transfert par l\'Admin financier)',
  completed: 'Payé',
  rejected: 'Refusé',
};
const ROLE: Record<string, string> = { ceo: 'Chef d\'entreprise', commercial: 'Responsable commercial', admin: 'Administrateur (validation finale)', finance: 'Admin financier' };

export function printPayoutReceipt(p: OrganizerPayout, brand = 'Ticket Nde Biso') {
  const w = window.open('', '_blank', 'width=820,height=900');
  if (!w) return;
  const rows = (p.approvals || []).map((a, i) => `<tr><td>${i + 1}. ${esc(ROLE[a.role] || a.role)}</td><td>${esc(a.by)}</td><td>${esc(when(a.at))}</td><td>${esc(a.decision === 'approved' ? 'Confirmé' : a.decision === 'completed' ? 'Transfert effectué' : `Refusé — ${a.reason || ''}`)}</td></tr>`).join('');
  const amend = (p.amendments || []).map(a => `<li>${esc(when(a.at))} — ${esc(a.before.amountUSD)} $ → ${esc(a.after.amountUSD)} $ (${esc(a.reason)}), par ${esc(a.by)}</li>`).join('');
  w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>Relevé ${esc(p.reference || p.id)}</title>
<style>body{font:14px/1.5 system-ui,Segoe UI,Arial,sans-serif;color:#0f172a;margin:32px}h1{font-size:20px;margin:0}table{border-collapse:collapse;width:100%;margin-top:8px}td,th{border:1px solid #cbd5e1;padding:6px 8px;text-align:left;font-size:13px}th{background:#f1f5f9}.k{color:#475569;width:38%}.big{font-size:22px;font-weight:800}.muted{color:#64748b;font-size:12px}</style></head><body>
<p class="muted">${esc(brand)} — relevé de reversement</p>
<h1>${esc(p.reference || p.id)}</h1>
<table>
<tr><td class="k">Événement</td><td>${esc(p.eventTitle)}</td></tr>
<tr><td class="k">Organisateur / partenaire</td><td>${esc(p.organizerName)}</td></tr>
<tr><td class="k">Montant</td><td class="big">${esc(p.amountUSD.toFixed(2))} $</td></tr>
<tr><td class="k">Canal et compte de destination</td><td>${esc(p.paymentRail)} — ${esc(p.destinationAccount)}</td></tr>
<tr><td class="k">Demandé le</td><td>${esc(when(p.requestedAt))}${p.requestedBy ? ` par ${esc(p.requestedBy)}` : ''}${p.initiatedBy === 'finance' ? ' (service financier, pour le compte du bénéficiaire)' : ''}</td></tr>
<tr><td class="k">Statut</td><td><strong>${esc(STATUS[p.status] || p.status)}</strong>${p.rejectReason ? ` — ${esc(p.rejectReason)}` : ''}</td></tr>
${p.transferReference ? `<tr><td class="k">Référence du transfert</td><td><strong>${esc(p.transferReference)}</strong> (${esc(when(p.completedAt))})</td></tr>` : ''}
${p.paidFrom ? `<tr><td class="k">Payé depuis</td><td>${esc(p.paidFrom)}</td></tr>` : ''}
</table>
<h2 style="font-size:15px;margin-top:20px">Validations (personnes distinctes)</h2>
<table><tr><th>Étape</th><th>Par</th><th>Date</th><th>Décision</th></tr>${rows || '<tr><td colspan="4">Aucune validation pour le moment.</td></tr>'}</table>
${amend ? `<h2 style="font-size:15px;margin-top:20px">Modifications par le service financier</h2><ul>${amend}</ul>` : ''}
<p class="muted" style="margin-top:24px">Document généré le ${esc(when(new Date().toISOString()))}. En cas d'anomalie, contactez le service financier.</p>
<p class="muted">Pour l'enregistrer en PDF : Imprimer → « Enregistrer au format PDF ».</p>
</body></html>`);
  w.document.close();
  // Pas de script dans la fenêtre (politique de sécurité) : l'impression est lancée d'ici.
  setTimeout(() => { try { w.focus(); w.print(); } catch { /* fenêtre fermée */ } }, 300);
}
