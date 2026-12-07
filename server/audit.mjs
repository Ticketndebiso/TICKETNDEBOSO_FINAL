// server/audit.mjs — journal d'audit CHAÎNÉ (inviolable en pratique) et consultable.
//
// Chaque action importante du logiciel laisse une ligne : qui (compte, rôle), quand, quoi, depuis quelle
// adresse. Depuis 2.13.0 le journal est :
//   - COMPLET : plus de coupure à 5 000 lignes (seul un plafond de mémoire très haut subsiste ; ce qui est
//     retiré est rappelé par « auditBase » pour que la vérification reste possible) ;
//   - CHAÎNÉ : chaque ligne porte le numéro d'ordre (seq), l'empreinte de la ligne précédente (prev) et sa
//     propre empreinte (hash, HMAC-SHA256 avec la clé TNB_DATA_KEY). Effacer, ajouter, réordonner ou
//     modifier une ligne casse la chaîne : GET /api/audit/verify le dit et indique la première rupture ;
//   - CONSERVÉ à la restauration d'une sauvegarde (une ancienne sauvegarde ne ramène pas un vieux journal) ;
//   - VIE PRIVÉE : l'adresse et le détail peuvent être masqués après la durée de conservation sans casser la
//     chaîne (elle couvre l'empreinte du détail écrit à l'origine, pas le détail lui-même).
//
// Limite à connaître : sans TNB_DATA_KEY (essais), l'empreinte est un simple SHA-256 que quelqu'un qui
// modifie la base peut recalculer. En production la clé est obligatoire, donc l'empreinte est un HMAC.
import { randomHex } from './random.mjs';
import crypto from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { hasDataKey, integrityTag, integrityTagsAll } from './auth.mjs';

export const GENESIS = 'GENESIS';
/** Plafond en mémoire. Au-delà, les plus anciennes lignes sont retirées ET leur empreinte conservée (auditBase). */
export const AUDIT_KEEP = 200_000;

const requestContext = new AsyncLocalStorage();
/** Exécute fn avec le contexte de la requête (adresse, identifiant de requête) : repris par audit(). */
export const withAuditContext = (ctx, fn) => requestContext.run(ctx, fn);

const sha = s => crypto.createHash('sha256').update(s).digest('base64url');
const detailsDigest = d => sha(String(d ?? ''));
const canonical = e => JSON.stringify([e.seq, e.at, e.userId || '', e.role || '', e.action, e.dh, e.prev]);
const seal = (text, mac) => (mac ? integrityTag(text) : sha(text));

/** Ajoute une ligne chaînée en tête du journal (le plus récent d'abord). */
export function appendAudit(db, user, action, details, now = new Date().toISOString()) {
  db.audit ||= [];
  const head = db.auditHead || null;
  const ctx = requestContext.getStore() || {};
  const mac = hasDataKey();
  const e = {
    id: `aud-${Date.now().toString(36)}-${randomHex(4)}`,
    at: now,
    seq: (head?.seq || 0) + 1,
    userId: user?.id,
    userName: user?.name || 'Système',
    role: user?.role || (user ? undefined : 'system'),
    action,
    details,
    ip: ctx.ip || undefined,
    req: ctx.req || undefined,
    dh: detailsDigest(details),
    prev: head?.hash || GENESIS,
    m: mac ? 1 : 0,
  };
  e.hash = seal(canonical(e), mac);
  db.audit.unshift(e);
  db.auditHead = { seq: e.seq, hash: e.hash };
  if (db.audit.length > AUDIT_KEEP) {
    const cut = db.audit[AUDIT_KEEP]; // la plus récente des lignes retirées
    if (cut?.hash) db.auditBase = { seq: cut.seq, hash: cut.hash };
    db.audit.length = AUDIT_KEEP;
  }
  return e;
}

/**
 * Vérifie la chaîne. Renvoie { ok, total, chained, legacy, masked, firstSeq, lastSeq, sealed, issues[] }.
 * issues : { seq, id, problem } (les 50 premiers).
 */
export function verifyAudit(db) {
  const list = [...(db.audit || [])].reverse(); // du plus ancien au plus récent
  const issues = [];
  const add = (e, problem) => { if (issues.length < 50) issues.push({ seq: e?.seq, id: e?.id, at: e?.at, problem }); };
  let legacy = 0, chained = 0, masked = 0;
  let prevHash = db.auditBase?.hash ?? null;
  let prevSeq = db.auditBase?.seq ?? null;
  let started = false;
  let firstSeq = null, lastSeq = null;
  for (const e of list) {
    if (!e.hash) {
      legacy++;
      if (started) add(e, 'ligne sans empreinte au milieu du journal chaîné (ajoutée ou « dé-chaînée »)');
      continue;
    }
    chained++;
    if (firstSeq === null) firstSeq = e.seq;
    lastSeq = e.seq;
    if (!started) {
      started = true;
      if (prevHash !== null) {
        if (e.prev !== prevHash || e.seq !== prevSeq + 1) add(e, 'le début du journal ne correspond pas à l\'empreinte de la dernière ligne retirée');
      } else if (e.prev !== GENESIS) add(e, 'lignes manquantes avant la première ligne chaînée');
    } else if (e.prev !== prevHash || e.seq !== prevSeq + 1) {
      add(e, e.seq !== prevSeq + 1 ? `numéro d'ordre attendu ${prevSeq + 1}, trouvé ${e.seq} (ligne supprimée, ajoutée ou déplacée)` : 'lien avec la ligne précédente rompu');
    }
    if (e.m && !hasDataKey()) add(e, 'empreinte HMAC impossible à vérifier : TNB_DATA_KEY absente');
    else if (seal(canonical(e), !!e.m) !== e.hash) add(e, 'ligne modifiée (empreinte incorrecte)');
    if (detailsDigest(e.details) !== e.dh) {
      if (e.ipMasked || e.anonymized) masked++;
      else add(e, 'détail modifié après écriture');
    }
    prevHash = e.hash; prevSeq = e.seq;
  }
  // Fin de chaîne : la dernière ligne doit être celle que le « point de tête » annonce (suppression en queue).
  const head = db.auditHead;
  if (head) {
    if (!chained) add(null, 'le journal chaîné est vide alors que des actions ont été enregistrées');
    else if (head.hash !== prevHash || head.seq !== prevSeq) add(list[list.length - 1], 'les lignes les plus récentes ont été supprimées ou remplacées (le point de tête ne correspond pas)');
  } else if (chained) add(null, 'point de tête du journal absent');
  return { ok: issues.length === 0, total: list.length, chained, legacy, masked, firstSeq, lastSeq, sealed: hasDataKey(), base: db.auditBase || null, issues };
}

/**
 * Rotation de TNB_DATA_KEY : ré-écrit les empreintes de la chaîne avec la clé courante. La chaîne est d'abord vérifiée
 * en entier (clé courante ou anciennes) ; si elle est déjà rompue, RIEN n'est modifié (on ne « répare » jamais un
 * journal falsifié) et le résultat le dit. Renvoie { done, lines, reason }.
 */
export function rekeyAudit(db) {
  if (!hasDataKey()) return { done: false, lines: 0, reason: 'TNB_DATA_KEY absente' };
  const list = [...(db.audit || [])].reverse(); // du plus ancien au plus récent
  const chain = list.filter(e => e.hash);
  if (!chain.length) return { done: true, lines: 0 };
  const okWith = e => (e.m ? integrityTagsAll(canonical(e)).includes(e.hash) : seal(canonical(e), false) === e.hash);
  let prev = db.auditBase?.hash ?? GENESIS, prevSeq = db.auditBase?.seq ?? null;
  for (const e of chain) {
    if (e.prev !== prev || (prevSeq !== null && e.seq !== prevSeq + 1) || !okWith(e)) return { done: false, lines: 0, reason: `journal d'audit déjà rompu à la ligne ${e.seq} : rotation du journal non faite` };
    prev = e.hash; prevSeq = e.seq;
  }
  if (db.auditHead && (db.auditHead.hash !== prev || db.auditHead.seq !== prevSeq)) return { done: false, lines: 0, reason: 'point de tête du journal d\'audit incohérent : rotation du journal non faite' };
  let n = 0, last = chain[0].prev;
  for (const e of chain) {
    e.prev = last;
    const h = seal(canonical(e), !!e.m);
    if (h !== e.hash) { e.hash = h; n++; }
    last = e.hash;
  }
  if (n && db.auditHead) db.auditHead = { seq: chain[chain.length - 1].seq, hash: last };
  return { done: true, lines: n };
}

/** Recherche filtrée (du plus récent au plus ancien). Filtres : q, user, role, action, from, to (YYYY-MM-DD), ip. */
export function searchAudit(db, f = {}) {
  const q = String(f.q || '').trim().toLowerCase();
  const user = String(f.user || '').trim().toLowerCase();
  const action = String(f.action || '').trim().toLowerCase();
  const role = String(f.role || '').trim();
  const ip = String(f.ip || '').trim();
  const from = f.from ? Date.parse(`${f.from}T00:00:00Z`) : null;
  const to = f.to ? Date.parse(`${f.to}T23:59:59.999Z`) : null;
  if ((f.from && Number.isNaN(from)) || (f.to && Number.isNaN(to))) throw Object.assign(new Error('Date invalide (format AAAA-MM-JJ).'), { status: 400 });
  const hit = [];
  for (const a of db.audit || []) {
    const t = Date.parse(a.at);
    if (from !== null && t < from) continue;
    if (to !== null && t > to) continue;
    if (role && a.role !== role) continue;
    if (user && !String(a.userName || '').toLowerCase().includes(user) && a.userId !== f.user) continue;
    if (action && !String(a.action || '').toLowerCase().includes(action)) continue;
    if (ip && a.ip !== ip) continue;
    if (q && !`${a.action} ${a.details ?? ''} ${a.userName ?? ''}`.toLowerCase().includes(q)) continue;
    hit.push(a);
  }
  const limit = Math.min(Math.max(parseInt(f.limit, 10) || 200, 1), 1000);
  const offset = Math.max(parseInt(f.offset, 10) || 0, 0);
  return { total: hit.length, offset, limit, items: hit.slice(offset, offset + limit), all: hit };
}

/** Actions distinctes du journal (liste de choix de la vue). */
export function auditActions(db) {
  return [...new Set((db.audit || []).map(a => a.action))].sort((a, b) => a.localeCompare(b, 'fr'));
}

const cell = v => {
  let s = v === undefined || v === null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // pas de formule exécutée à l'ouverture dans un tableur
  return /[";\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
/** Export CSV (séparateur « ; », UTF-8 avec BOM pour Excel). */
export function auditCsv(rows) {
  const head = ['Ordre', 'Date (UTC)', 'Compte', 'Rôle', 'Action', 'Détail', 'Adresse', 'Requête', 'Empreinte'];
  const lines = rows.map(a => [a.seq, a.at, a.userName, a.role, a.action, a.details, a.ip, a.req, a.hash].map(cell).join(';'));
  return `﻿${[head.join(';'), ...lines].join('\r\n')}\r\n`;
}
