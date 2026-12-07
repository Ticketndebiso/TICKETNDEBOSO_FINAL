// src/utils/print.ts — fenêtre d'impression commune aux bons et rapports (2.9.3).
// Mise en page A4, en-tête à la marque, pied de page (date d'édition, auteur). Tout texte venant des données est
// échappé ; la fenêtre ne contient aucun script (politique de sécurité) : l'impression est lancée d'ici.
import { addSheet } from './cssSheet';

export const esc = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c] as string));
export const when = (iso?: string) => (iso ? new Date(iso).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short', timeZone: 'Africa/Kinshasa' }) : '—');
export const dayOf = (iso?: string) => (iso ? new Date(iso).toLocaleDateString('fr-FR', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'Africa/Kinshasa' }) : '—');

/** Contexte d'impression : marque, taux du franc congolais, devise des rapports, personne qui imprime. */
export interface PrintCtx {
  brand: string;
  logoText?: string;
  /** 2.10.2 : logo de la marque (chemin sur le serveur) ; à défaut, le sigle. */
  logoUrl?: string;
  organizationName?: string;
  /** Francs congolais pour 1 $ (paramètres). 0 : pas d'équivalent affiché. */
  cdfRate: number;
  /** Devise des montants : dollars, francs congolais, ou les deux (dollars puis équivalent en francs). */
  currency: 'USD' | 'CDF' | 'BOTH';
  printedBy: string;
  printedRole: string;
}

const usdTxt = (n: number) => `${(Math.round((n || 0) * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} $`;
const cdfTxt = (n: number, rate: number) => `${Math.round((n || 0) * rate).toLocaleString('fr-FR')} FC`;

/** Montant selon la devise choisie pour le rapport. */
export function amount(ctx: PrintCtx, usd: number): string {
  if (ctx.currency === 'CDF' && ctx.cdfRate > 0) return cdfTxt(usd, ctx.cdfRate);
  if (ctx.currency === 'BOTH' && ctx.cdfRate > 0) return `${usdTxt(usd)}<br><span class="sub">≈ ${cdfTxt(usd, ctx.cdfRate)}</span>`;
  return usdTxt(usd);
}
export const usdOnly = usdTxt;
export const cdfOnly = (ctx: PrintCtx, usd: number) => (ctx.cdfRate > 0 ? cdfTxt(usd, ctx.cdfRate) : '');

/** Ligne qui rappelle le taux utilisé (les francs sont un équivalent au jour d'impression). */
export const rateNote = (ctx: PrintCtx) => (ctx.cdfRate > 0 && ctx.currency !== 'USD'
  ? `Équivalent en francs congolais au taux des paramètres : 1 $ = ${ctx.cdfRate.toLocaleString('fr-FR')} FC (au jour d'impression). Les comptes de la plateforme sont tenus en dollars.`
  : '');

const CSS = `
@page{size:A4;margin:14mm 12mm 16mm}
*{box-sizing:border-box}
body{font:12.5px/1.45 "Segoe UI",system-ui,Arial,sans-serif;color:#0f172a;margin:0}
.wrap{max-width:186mm;margin:0 auto;padding:8px}
header.doc{display:flex;justify-content:space-between;align-items:flex-start;gap:16px;border-bottom:3px solid #be123c;padding-bottom:8px;margin-bottom:14px}
.logo{display:inline-flex;align-items:center;justify-content:center;min-width:38px;height:38px;padding:0 6px;border-radius:8px;background:#be123c;color:#fff;font:700 13px ui-monospace,monospace;margin-right:10px;-webkit-print-color-adjust:exact;print-color-adjust:exact}
.brand{display:flex;align-items:center}
.logoimg{height:40px;max-width:120px;object-fit:contain;margin-right:10px}
.brand b{font-size:16px}
.brand small{display:block;color:#64748b;font-size:11px}
.meta{text-align:right;font-size:11px;color:#475569}
h1{font-size:19px;margin:0 0 2px}
h2{font-size:13.5px;margin:18px 0 6px;padding-bottom:3px;border-bottom:1px solid #e2e8f0}
table{border-collapse:collapse;width:100%;margin-top:4px;page-break-inside:auto}
tr{page-break-inside:avoid}
th,td{border:1px solid #cbd5e1;padding:5px 7px;text-align:left;vertical-align:top;font-size:11.5px}
th{background:#f1f5f9;font-weight:700;-webkit-print-color-adjust:exact;print-color-adjust:exact}
td.n,th.n{text-align:right;white-space:nowrap;font-variant-numeric:tabular-nums}
tfoot td{font-weight:800;background:#f8fafc}
.k{color:#475569;width:36%}
.big{font-size:20px;font-weight:800}
.sub{color:#64748b;font-size:10.5px;font-weight:400}
.muted{color:#64748b;font-size:11px}
.kpis{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;margin:6px 0}
.kpi{border:1px solid #cbd5e1;border-radius:6px;padding:6px 8px}
.kpi span{display:block;color:#64748b;font-size:10.5px;text-transform:uppercase;letter-spacing:.03em}
.kpi b{font-size:14px}
.tag{display:inline-block;border:1px solid #94a3b8;border-radius:10px;padding:0 6px;font-size:10.5px;font-weight:700}
.ok{color:#047857;border-color:#6ee7b7}.warn{color:#b45309;border-color:#fcd34d}.ko{color:#be123c;border-color:#fda4af}
.stamp{border:3px solid;border-radius:8px;padding:6px 10px;font-weight:900;font-size:15px;text-align:center;letter-spacing:.04em;margin:10px 0}
.stamp.ok{color:#047857}.stamp.warn{color:#b45309}.stamp.ko{color:#be123c}
.sign{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;margin-top:10px}
.sign div{border:1px solid #94a3b8;border-radius:6px;height:78px;padding:5px 8px;font-size:11px;color:#475569}
footer.doc{margin-top:18px;border-top:1px solid #cbd5e1;padding-top:6px;font-size:10.5px;color:#64748b;display:flex;justify-content:space-between;gap:12px}
.pb{page-break-before:always}
@media screen{body{background:#e2e8f0}.wrap{background:#fff;margin:16px auto;padding:14mm 12mm;box-shadow:0 2px 10px rgba(0,0,0,.15)}}
`;

/** Ouvre la fenêtre d'impression. `body` est du HTML déjà échappé. */
export function openPrint(ctx: PrintCtx, opts: { title: string; subtitle?: string; reference?: string; body: string }) {
  const w = window.open('', '_blank', 'width=900,height=960');
  if (!w) { window.alert('Fenêtre d\'impression bloquée par le navigateur : autorisez les fenêtres pour ce site, puis recommencez.'); return; }
  const now = new Date().toISOString();
  w.document.write(`<!doctype html><html lang="fr"><head><meta charset="utf-8"><title>${esc(opts.title)}${opts.reference ? ` ${esc(opts.reference)}` : ''} — ${esc(ctx.brand)}</title></head><body><div class="wrap">
<header class="doc"><div class="brand">${ctx.logoUrl ? `<img class="logoimg" alt="" src="${esc(new URL(ctx.logoUrl, window.location.origin).href)}">` : `<span class="logo">${esc(ctx.logoText || 'TNB')}</span>`}<div><b>${esc(ctx.brand)}</b><small>${esc(ctx.organizationName || 'Billetterie et contrôle d\'accès')}</small></div></div>
<div class="meta"><strong style="font-size:13px;color:#0f172a">${esc(opts.title)}</strong>${opts.reference ? `<br>Réf. ${esc(opts.reference)}` : ''}${opts.subtitle ? `<br>${esc(opts.subtitle)}` : ''}</div></header>
${opts.body}
<footer class="doc"><span>Édité le ${esc(when(now))} par ${esc(ctx.printedBy)} (${esc(ctx.printedRole)})</span><span>${esc(ctx.brand)} — document interne. Pour un PDF : Imprimer → « Enregistrer au format PDF ».</span></footer>
</div></body></html>`);
  w.document.close();
  addSheet(CSS, w.document); // feuille construite : la politique de sécurité (héritée par la fenêtre) refuse les balises <style>
  setTimeout(() => { try { w.focus(); w.print(); } catch { /* fenêtre fermée */ } }, 350);
}

// ---------------------------------------------------------------------------
// Montant en toutes lettres (bons de reversement)
// ---------------------------------------------------------------------------
const UNITS = ['zéro', 'un', 'deux', 'trois', 'quatre', 'cinq', 'six', 'sept', 'huit', 'neuf', 'dix', 'onze', 'douze', 'treize', 'quatorze', 'quinze', 'seize', 'dix-sept', 'dix-huit', 'dix-neuf'];
const TENS = ['', '', 'vingt', 'trente', 'quarante', 'cinquante', 'soixante', 'soixante', 'quatre-vingt', 'quatre-vingt'];

function below100(n: number): string {
  if (n < 20) return UNITS[n];
  const t = Math.floor(n / 10), u = n % 10;
  if (t === 7 || t === 9) return `${TENS[t]}-${u === 1 && t === 7 ? 'et-' : ''}${UNITS[10 + u]}`;
  if (u === 0) return t === 8 ? 'quatre-vingts' : TENS[t];
  if (u === 1 && t !== 8) return `${TENS[t]}-et-un`;
  return `${TENS[t]}-${UNITS[u]}`;
}
function below1000(n: number): string {
  const h = Math.floor(n / 100), r = n % 100;
  const head = h === 0 ? '' : h === 1 ? 'cent' : `${UNITS[h]}-cent${r === 0 ? 's' : ''}`;
  if (!r) return head || 'zéro';
  return head ? `${head}-${below100(r)}` : below100(r);
}
/** Nombre entier en toutes lettres (orthographe rectifiée : traits d'union partout). */
export function inWords(n: number): string {
  n = Math.floor(Math.abs(n));
  if (n === 0) return 'zéro';
  const parts: string[] = [];
  const scales: Array<[number, string, string]> = [[1e9, 'milliard', 'milliards'], [1e6, 'million', 'millions']];
  for (const [v, one, many] of scales) {
    const q = Math.floor(n / v);
    if (q) { parts.push(`${below1000(q)}-${q > 1 ? many : one}`); n %= v; }
  }
  const th = Math.floor(n / 1000);
  if (th) { parts.push(th === 1 ? 'mille' : `${below1000(th).replace(/(cent|vingt)s$/, '$1')}-mille`); n %= 1000; }
  if (n) parts.push(below1000(n));
  return parts.join('-');
}
/** « mille-deux-cent-cinquante dollars américains et cinquante cents ». */
export function usdInWords(usd: number): string {
  const cents = Math.round((usd || 0) * 100);
  const d = Math.floor(cents / 100), c = cents % 100;
  // « un million de dollars » : « de » après un million ou un milliard rond.
  return `${inWords(d)}${d >= 1e6 && d % 1e6 === 0 ? ' de' : ''} dollar${d > 1 ? 's' : ''} américain${d > 1 ? 's' : ''}${c ? ` et ${inWords(c)} cent${c > 1 ? 's' : ''}` : ''}`;
}
