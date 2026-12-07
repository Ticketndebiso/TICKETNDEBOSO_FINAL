// server/rotation.mjs — ROTATION de la clé de chiffrement TNB_DATA_KEY (3.10.93).
//
// Procédure (docs/ROTATION-CLE.md) :
//   1. générer une nouvelle clé :  node server/outils/cle.mjs
//   2. dans la configuration du serveur : TNB_DATA_KEY = nouvelle clé, TNB_DATA_KEY_PREVIOUS = ancienne clé ; redémarrer.
//   3. au démarrage, le serveur lit tout avec l'ancienne clé et RÉ-ÉCRIT tout avec la nouvelle :
//        - secrets chiffrés (clé de signature des billets, 2FA, comptes Mobile Money, clés des pièces) ;
//        - champs sensibles de toutes les collections (réécriture complète de la base) ;
//        - sceaux d'intégrité des commandes et des reversements, chaîne des validations, chaîne du journal d'audit ;
//        - sauvegardes et copies du jour chiffrées (fichiers .enc).
//      Les pièces justificatives ne sont PAS ré-écrites : seule leur clé (chiffrée par TNB_DATA_KEY) l'est.
//   4. le journal affiche « Rotation terminée » : retirer TNB_DATA_KEY_PREVIOUS (et détruire l'ancienne clé).
// Rien n'est jamais « réparé » en silence : un sceau ou un journal déjà falsifié reste invalide (voir `problems`).
import fs from 'node:fs';
import path from 'node:path';
import { bufferNeedsRekey, decryptBuffer, encryptBuffer, hasDataKey, isEncryptedBuffer, needsRekey, openSecret, previousKeyCount, sealSecret } from './auth.mjs';
import { rekeySeals } from './fieldcrypto.mjs';
import { rekeyApprovals } from './kolapass.mjs';
import { rekeyAudit } from './audit.mjs';

/** Valeurs « enc1:… » (n'importe où dans la base) lisibles seulement avec une ancienne clé : ré-écrites avec la clé courante. */
export function rekeyValues(root) {
  let n = 0;
  const stack = [root];
  while (stack.length) {
    const node = stack.pop();
    if (Array.isArray(node)) {
      for (let i = 0; i < node.length; i++) {
        const v = node[i];
        if (typeof v === 'string') { if (v.startsWith('enc1:') && needsRekey(v)) { node[i] = sealSecret(openSecret(v)); n++; } }
        else if (v && typeof v === 'object') stack.push(v);
      }
    } else if (node && typeof node === 'object') {
      for (const k of Object.keys(node)) {
        const v = node[k];
        if (typeof v === 'string') { if (v.startsWith('enc1:') && needsRekey(v)) { node[k] = sealSecret(openSecret(v)); n++; } }
        else if (v && typeof v === 'object') stack.push(v);
      }
    }
  }
  return n;
}

/** Ré-écrit la base en mémoire avec la clé courante. À appeler dans `store.write`. */
export function rekeyDatabase(d) {
  const secrets = rekeyValues(d);
  const seals = rekeySeals(d);
  const approvals = rekeyApprovals(d);
  const audit = rekeyAudit(d);
  const problems = [];
  if (seals.invalid) problems.push(`${seals.invalid} sceau(x) de commande ou de reversement invalide(s) AVANT la rotation (enregistrement modifié dans la base) : laissés tels quels`);
  if (!audit.done) problems.push(audit.reason);
  return { secrets, seals: seals.resealed, approvals, audit: audit.lines, problems, changed: secrets + seals.resealed + approvals + audit.lines };
}

/** Fichiers chiffrés (.enc) des dossiers donnés (et de leurs sous-dossiers directs : archives, pièces) ré-écrits avec la clé courante. */
export function rekeyFiles(dirs) {
  let files = 0, errors = 0;
  const seen = new Set();
  const visit = (dir, depth) => {
    const real = path.resolve(dir);
    if (seen.has(real) || !fs.existsSync(real)) return;
    seen.add(real);
    for (const e of fs.readdirSync(real, { withFileTypes: true })) {
      const f = path.join(real, e.name);
      if (e.isDirectory()) { if (depth < 2) visit(f, depth + 1); continue; }
      if (!e.isFile() || !e.name.endsWith('.enc')) continue;
      try {
        const buf = fs.readFileSync(f);
        if (!bufferNeedsRekey(buf)) continue;
        const next = encryptBuffer(decryptBuffer(buf));
        if (!isEncryptedBuffer(next) || bufferNeedsRekey(next)) throw new Error('contrôle après écriture');
        const tmp = `${f}.rekey-${process.pid}`;
        fs.writeFileSync(tmp, next, { mode: 0o600 });
        fs.renameSync(tmp, f);
        files++;
      } catch (err) { errors++; console.error(`Rotation : fichier ${f} non ré-écrit (${err.message}).`); }
    }
  };
  for (const d of dirs.filter(Boolean)) visit(d, 0);
  return { files, errors };
}

/**
 * Exécute la rotation au démarrage (clé précédente déclarée). Renvoie null s'il n'y a rien à faire.
 * `store` : stockage (fichier ou MySQL) ; `dirs` : dossiers de sauvegardes à ré-écrire.
 */
export async function runRotation(store, dirs, log = console) {
  if (!hasDataKey() || previousKeyCount() === 0) return null;
  const r = await store.write(d => rekeyDatabase(d));
  // Tout est réécrit : même les lignes que la rotation n'a pas modifiées en mémoire (champs sensibles chiffrés à l'enregistrement).
  store.markAll?.();
  await store.flush?.();
  const f = rekeyFiles(dirs);
  const clean = r.problems.length === 0 && f.errors === 0;
  log.log(`Rotation de TNB_DATA_KEY : ${r.secrets} secret(s), ${r.seals} sceau(x), ${r.approvals} validation(s), ${r.audit} ligne(s) du journal, ${f.files} fichier(s) chiffré(s) ré-écrits avec la nouvelle clé.`);
  for (const p of r.problems) log.warn(`⚠ Rotation : ${p}.`);
  if (clean) log.log('Rotation terminée : vous pouvez RETIRER TNB_DATA_KEY_PREVIOUS de la configuration (et détruire l\'ancienne clé).');
  else log.warn('⚠ Rotation incomplète : GARDEZ TNB_DATA_KEY_PREVIOUS jusqu\'à correction des points ci-dessus.');
  return { ...r, files: f.files, fileErrors: f.errors, clean };
}
