// server/limits.mjs — les compteurs anti-abus (échecs de connexion, inscriptions, messages publics, exports) survivent à un redémarrage, 3.10.93.
//
// Avant : ces compteurs n'existaient qu'en mémoire du processus ; un redémarrage (déploiement, plantage) remettait tout à zéro et
// donnait un nouvel essai à celui qui tentait des mots de passe. Maintenant : copie sur disque toutes les 30 s et à l'arrêt, relue
// au démarrage. Le fichier contient des adresses IP : il est CHIFFRÉ (TNB_DATA_KEY) dès qu'une clé existe, droits 0600.
// Limite connue : un seul serveur par base (verrou MySQL) ; deux serveurs ne partageraient pas ces compteurs.
import fs from 'node:fs';
import path from 'node:path';
import { decryptBuffer, encryptBuffer, hasDataKey, isEncryptedBuffer } from './auth.mjs';

const MAX_AGE_MS = 3600_000; // au-delà, une ligne ne limite plus personne
const MAX_ENTRIES = 100_000;

/** @param {string} file  @param {Record<string, Map<any, any>>} maps */
export function createLimitStore(file, maps) {
  let timer = null;
  const stamp = v => (typeof v === 'number' ? v : Math.max(v?.t || 0, v?.until || 0, v?.last || 0));
  return {
    file,
    /** Relit les compteurs enregistrés (ceux de moins d'une heure). Renvoie le nombre de lignes reprises. */
    load(now = Date.now()) {
      let n = 0;
      try {
        let buf = fs.readFileSync(file);
        if (isEncryptedBuffer(buf)) buf = decryptBuffer(buf);
        const data = JSON.parse(buf.toString('utf8'));
        if (!data || typeof data !== 'object' || now - Number(data.savedAt) > MAX_AGE_MS) return 0;
        for (const [name, map] of Object.entries(maps)) {
          for (const [k, v] of Array.isArray(data.maps?.[name]) ? data.maps[name] : []) {
            if (typeof k !== 'string' && typeof k !== 'number') continue;
            if (!(typeof v === 'number' || (v && typeof v === 'object'))) continue;
            if (now - stamp(v) > MAX_AGE_MS && !(v?.until > now)) continue;
            map.set(k, v); n++;
          }
        }
      } catch { /* pas de fichier, illisible ou chiffré avec une autre clé : on repart de zéro */ }
      return n;
    },
    /** Enregistre les compteurs encore utiles (écriture atomique). */
    save(now = Date.now()) {
      const out = {};
      for (const [name, map] of Object.entries(maps)) {
        const rows = [];
        for (const [k, v] of map) { if (now - stamp(v) <= MAX_AGE_MS || v?.until > now) rows.push([k, v]); if (rows.length >= MAX_ENTRIES) break; }
        out[name] = rows;
      }
      const text = JSON.stringify({ savedAt: now, maps: out });
      try {
        fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
        const tmp = `${file}.tmp-${process.pid}`;
        fs.writeFileSync(tmp, hasDataKey() ? encryptBuffer(Buffer.from(text)) : text, { mode: 0o600 });
        fs.renameSync(tmp, file);
        return true;
      } catch (e) { console.warn(`Compteurs anti-abus non enregistrés (${e.code || e.message}).`); return false; }
    },
    start(everyMs = 30_000) {
      if (timer) return;
      timer = setInterval(() => this.save(), everyMs);
      timer.unref?.();
    },
    stop() { if (timer) clearInterval(timer); timer = null; },
  };
}
