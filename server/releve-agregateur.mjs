// server/releve-agregateur.mjs — lecture du relevé de l'agrégateur de paiement (CSV exporté de son portail marchand).
// Fonctions pures, sans accès à la base : le rapprochement avec les commandes est dans kolapass.mjs (reconcileStatement).
// Le relevé n'est jamais conservé : il est lu, comparé, puis oublié (seul un résumé est écrit dans le journal d'audit).

export const STATEMENT_MAX_BYTES = 1_500_000;
export const STATEMENT_MAX_LINES = 20_000;

const strip = s => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

/** Colonnes reconnues (premier nom trouvé, sans accents ni casse). */
const COLUMNS = {
  reference: ['reference', 'ref', 'merchant reference', 'reference marchand', 'order reference', 'reference commande', 'transaction reference'],
  providerNumber: ['order number', 'ordernumber', 'orderNumber', 'n flexpay', 'numero flexpay', 'numero commande', 'numero transaction', 'transaction id', 'id transaction', 'provider reference', 'reference flexpay', 'flexpay reference', 'transaction number'],
  amount: ['amount', 'montant', 'montant brut', 'gross amount', 'total', 'montant total'],
  currency: ['currency', 'devise', 'monnaie'],
  status: ['status', 'statut', 'etat', 'state', 'result', 'resultat', 'code'],
  date: ['date', 'created at', 'date creation', 'date transaction', 'transaction date', 'created', 'datetime', 'date heure'],
  fee: ['fee', 'fees', 'frais', 'commission', 'frais agregateur', 'transaction fee'],
  net: ['net', 'net amount', 'montant net', 'montant verse', 'settled amount'],
};

const SUCCESS = new Set(['success', 'succes', 'successful', 'paid', 'paye', 'completed', 'complete', 'approved', 'accepted', 'ok', 'done', 'reussi', 'reussie', 'valide', 'settled', '0000']);
const FAILURE = new Set(['failed', 'failure', 'echec', 'echoue', 'refused', 'refuse', 'rejected', 'rejete', 'cancelled', 'canceled', 'annule', 'declined', 'error', 'erreur', 'expired', 'expire', 'reversed', 'refunded', 'rembourse']);
const PENDING = new Set(['pending', 'en attente', 'attente', 'processing', 'en cours', 'waiting', 'initiated', 'initie']);

/** Texte du relevé → lignes de cellules. Détecte le séparateur (; , tabulation), gère les guillemets. */
export function splitCsv(text) {
  const src = String(text || '').replace(/^﻿/, '');
  const first = src.split(/\r?\n/, 1)[0] || '';
  const count = ch => (first.match(new RegExp(ch === '\t' ? '\\t' : `\\${ch}`, 'g')) || []).length;
  const sep = [';', '\t', ','].sort((a, b) => count(b) - count(a))[0];
  const rows = []; let row = [], cell = '', q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (q) {
      if (c === '"') { if (src[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
    } else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && src[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some(x => x.trim() !== '')) rows.push(row); row = []; if (rows.length > STATEMENT_MAX_LINES + 1) break; }
    else cell += c;
  }
  row.push(cell); if (row.some(x => x.trim() !== '')) rows.push(row);
  return rows;
}

/** « 1 234,50 », « 1,234.50 », « 1234.5 », « 12 USD » → nombre (ou null). */
export function parseAmount(v) {
  let s = String(v ?? '').replace(/[^\d.,\-]/g, '');
  if (!s || !/\d/.test(s)) return null;
  const lastC = s.lastIndexOf(','), lastD = s.lastIndexOf('.');
  if (lastC >= 0 && lastD >= 0) s = lastC > lastD ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '');
  else if (lastC >= 0) s = /,\d{1,2}$/.test(s) ? s.replace(',', '.') : s.replace(/,/g, '');
  const n = Number(s);
  return Number.isFinite(n) ? Math.round(n * 100) / 100 : null;
}

export function statusOf(v, headerIsCode = false) {
  const s = strip(v);
  if (!s) return 'unknown';
  if (SUCCESS.has(s) || (headerIsCode && s === '0')) return 'success';
  if (FAILURE.has(s) || (headerIsCode && s === '1')) return 'failure';
  if (PENDING.has(s)) return 'pending';
  if (/^(succ|paid|paye|compl|approv|reuss)/.test(s)) return 'success';
  if (/^(fail|echec|refus|rejet|annul|cancel|declin|expir|erreur|error)/.test(s)) return 'failure';
  if (/^(pend|attente|en cours|process)/.test(s)) return 'pending';
  return 'unknown';
}

function dayOf(v) {
  const s = String(v || '').trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})/.exec(s);
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  return '';
}

/**
 * Lit le relevé : { lines, columns, problems }. Chaque ligne : { n, reference, providerNumber, amount, currency, status,
 * date, fee, net }. Un relevé sans colonne « référence » ni « numéro » est refusé (rien à rapprocher).
 */
export function parseStatement(text) {
  const raw = String(text || '');
  if (!raw.trim()) return { lines: [], columns: {}, problems: ['Le fichier est vide.'] };
  if (Buffer.byteLength(raw) > STATEMENT_MAX_BYTES) return { lines: [], columns: {}, problems: ['Fichier trop volumineux (1,5 Mo au plus) : exportez le relevé par période plus courte.'] };
  const rows = splitCsv(raw);
  if (rows.length < 2) return { lines: [], columns: {}, problems: ['Le fichier ne contient pas de ligne de données (une ligne d\'en-têtes puis les transactions).'] };
  if (rows.length > STATEMENT_MAX_LINES + 1) return { lines: [], columns: {}, problems: [`Plus de ${STATEMENT_MAX_LINES} lignes : exportez le relevé par période plus courte.`] };
  const head = rows[0].map(strip);
  const columns = {};
  for (const [key, names] of Object.entries(COLUMNS)) {
    const wanted = names.map(strip);
    let idx = head.findIndex(h => wanted.includes(h));
    if (idx < 0) idx = head.findIndex(h => h && wanted.some(w => w.length > 3 && h.includes(w) && !(key === 'amount' && /frais|fee|net/.test(h)) && !(key === 'reference' && /flexpay|provider|order number/.test(h))));
    if (idx >= 0 && !Object.values(columns).includes(idx)) columns[key] = idx;
  }
  const problems = [];
  if (columns.reference === undefined && columns.providerNumber === undefined) problems.push('Aucune colonne « Référence » ou « N° transaction » reconnue : le relevé ne peut pas être rapproché des commandes.');
  if (columns.amount === undefined) problems.push('Aucune colonne « Montant » reconnue.');
  if (problems.length) return { lines: [], columns, problems };
  const headerIsCode = strip(rows[0][columns.status] ?? '') === 'code';
  const get = (r, k) => (columns[k] === undefined ? '' : String(r[columns[k]] ?? '').trim());
  const lines = rows.slice(1).map((r, i) => ({
    n: i + 2,
    reference: get(r, 'reference'),
    providerNumber: get(r, 'providerNumber'),
    amount: parseAmount(get(r, 'amount')),
    currency: get(r, 'currency').toUpperCase().slice(0, 3),
    status: columns.status === undefined ? 'unknown' : statusOf(get(r, 'status'), headerIsCode),
    date: dayOf(get(r, 'date')),
    fee: parseAmount(get(r, 'fee')),
    net: parseAmount(get(r, 'net')),
  }));
  return { lines, columns, problems: [] };
}
