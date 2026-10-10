// server/store.mjs — fichier de données JSON partagé par tous les postes.
//
// Toutes les écritures passent par une file : une seule modification à la fois, appliquée directement
// en mémoire (les règles métier valident AVANT de modifier : une erreur métier ne laisse rien à moitié
// fait), puis enregistrée au plus une fois par seconde dans un fichier temporaire renommé (pas de
// fichier à moitié écrit en cas de coupure de courant).
// Une copie de sécurité horodatée est conservée chaque jour (les 14 dernières).
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { encryptBuffer, hasDataKey } from './auth.mjs';

export const EMPTY_DB = () => ({
  schema: 1,
  version: 0,
  secret: crypto.randomBytes(32).toString('hex'), // clé de signature des billets (ne quitte jamais le serveur)
  users: [],
  sessions: [],
  settings: {
    // Personnalisation (Administration → Personnalisation) : nom affiché partout et textes d'accueil.
    brandName: 'Ticket Nde Biso',
    logoText: 'TNB',
    homeTitle: 'Vos billets en quelques minutes',
    homeSubtitle: 'Choisissez un événement, payez par Mobile Money ou par carte, et recevez aussitôt votre billet avec QR code, à présenter à l\'entrée depuis votre téléphone.',
    footerText: '',
    organizationName: '',
    phone: '',
    defaultCommissionPercent: 10,
    maxDiscountPercent: 20,
    promoCodes: [],
    gates: ['Porte A', 'Porte B'],
    rates: { USD: 1, CDF: 2850, XOF: 610, EUR: 0.92 },
    ratesUpdatedAt: null,
  },
  events: [],
  batches: [],
  passes: [],
  logs: [],
  payouts: [],
  orders: [],   // commandes en ligne des clients
  audit: [],
  media: [],    // photos des événements (servies par /api/public/media/:id)
  messages: [], // messages du formulaire « Nous contacter »
});

export function createFileStore(dataDir) {
  const file = path.join(dataDir, 'kolapass.json');
  const backupDir = path.join(dataDir, 'sauvegardes');
  fs.mkdirSync(backupDir, { recursive: true });

  let db;
  if (fs.existsSync(file)) {
    db = { ...EMPTY_DB(), ...JSON.parse(fs.readFileSync(file, 'utf8')) };
  } else {
    db = EMPTY_DB();
    fs.writeFileSync(file, JSON.stringify(db), { mode: 0o600 });
  }
  try { fs.chmodSync(file, 0o600); fs.chmodSync(backupDir, 0o700); } catch { /* Windows : sans effet */ }

  let queue = Promise.resolve();
  let lastBackupDay = '';
  let timer = null;
  // Regroupe les écritures rapprochées (plusieurs scans par seconde aux portiques).
  function schedulePersist() {
    if (timer) return;
    timer = setTimeout(() => { timer = null; try { persist(); } catch (e) { console.error('Écriture du fichier de données impossible :', e); } }, 1000);
  }

  function persist() {
    const tmp = `${file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(db), { mode: 0o600 }); // lisible par le seul compte du serveur
    fs.renameSync(tmp, file);
    const day = new Date().toISOString().slice(0, 10);
    if (day !== lastBackupDay) {
      lastBackupDay = day;
      // Copie du jour sans les sessions de connexion (jetons), lisible par le seul compte du serveur.
      // Avec TNB_DATA_KEY : copie chiffrée (AES-256-GCM), comme les sauvegardes de l'administration.
      const { sessions, ...copy } = db;
      if (hasDataKey()) fs.writeFileSync(path.join(backupDir, `kolapass-${day}.json.gz.enc`), encryptBuffer(zlib.gzipSync(JSON.stringify(copy))), { mode: 0o600 });
      else fs.writeFileSync(path.join(backupDir, `kolapass-${day}.json`), JSON.stringify(copy), { mode: 0o600 });
      const old = fs.readdirSync(backupDir).filter(f => f.startsWith('kolapass-')).sort();
      for (const f of old.slice(0, Math.max(0, old.length - 14))) fs.unlinkSync(path.join(backupDir, f));
    }
  }

  return {
    file,
    /** Lecture (pas de copie : ne pas modifier l'objet renvoyé hors de `write`). */
    read: () => db,
    /** Modification : `fn(db)` modifie la base (une à la fois) ; si fn échoue, la version n'avance pas. */
    write(fn) {
      const run = queue.then(() => {
        const result = fn(db);
        db.version = (db.version || 0) + 1;
        schedulePersist();
        return result;
      });
      queue = run.catch(() => {});
      return run;
    },
    /** Mise à jour technique (activité des sessions) : enregistrée, sans changer la version des données. */
    quiet(fn) { const run = queue.then(() => { fn(db); schedulePersist(); }); queue = run.catch(() => {}); return run; },
    /** Écrit immédiatement les modifications en attente (arrêt du serveur). */
    flush() { if (timer) { clearTimeout(timer); timer = null; persist(); } },
    /** Remplacement complet (restauration d'une sauvegarde). */
    replace(next) {
      return this.write(d => { Object.keys(d).forEach(k => delete d[k]); Object.assign(d, EMPTY_DB(), next); });
    },
  };
}

/** Base en mémoire (tests). */
export function createMemoryStore() {
  let db = EMPTY_DB();
  let queue = Promise.resolve();
  return {
    file: ':memory:',
    read: () => db,
    quiet(fn) { const run = queue.then(() => { fn(db); }); queue = run.catch(() => {}); return run; },
    write(fn) {
      const run = queue.then(() => {
        const result = fn(db);
        db.version = (db.version || 0) + 1;
        return result;
      });
      queue = run.catch(() => {});
      return run;
    },
    replace(next) {
      return this.write(d => { Object.keys(d).forEach(k => delete d[k]); Object.assign(d, EMPTY_DB(), next); });
    },
  };
}
