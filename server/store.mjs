// server/store.mjs — stockage des données (fichier JSON en phase de test, base en mémoire pour les tests).
//
// Principes communs (fichier et MySQL, voir store-core.mjs) :
//   - une seule modification à la fois, appliquée en mémoire dans une TRANSACTION : si elle échoue à
//     mi-chemin, tout est annulé (rien n'est laissé à moitié fait) ;
//   - ÉCRITURE DURABLE : une opération n'est confirmée (réponse au poste, au client, au portique) qu'une fois
//     enregistrée sur le disque (fsync) ou dans MySQL. Une coupure de courant ou un plantage juste après la
//     confirmation ne fait plus rien perdre ;
//   - seules les lignes modifiées sont écrites (pas toute la base à chaque fois).
//
// Stockage fichier (DATA_DIR) :
//   kolapass.json      photographie complète de la base (écrite dans un fichier temporaire puis renommée)
//   kolapass.journal   journal des modifications depuis la dernière photographie (une ligne JSON par lot,
//                      ajoutée puis forcée sur le disque) ; rejoué au démarrage, puis replié dans la photographie
//   sauvegardes/       copie du jour (les 14 dernières), chiffrée avec TNB_DATA_KEY
import fs from 'node:fs';
import { promisify } from 'node:util';
import path from 'node:path';
import crypto from 'node:crypto';
import zlib from 'node:zlib';
import { encryptBuffer, hasDataKey } from './auth.mjs';
import { applyDelta, createStoreCore, StoreUnavailableError } from './store-core.mjs';
import { decodeDb, encodeDb } from './fieldcrypto.mjs';

export { StoreUnavailableError };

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
    homeSubtitle: 'Choisissez un événement, payez par Mobile Money, et recevez aussitôt votre billet avec QR code, à présenter à l\'entrée depuis votre téléphone.',
    footerText: '',
    organizationName: '',
    phone: '',
    defaultCommissionPercent: 8,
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
  auditHead: null, // 2.13.0 : dernière ligne du journal chaîné { seq, hash }
  auditBase: null, // empreinte de la dernière ligne retirée du journal (plafond de mémoire)
  media: [],    // photos des événements (servies par /api/public/media/:id)
  messages: [], // messages du formulaire « Nous contacter »
  pieces: [],   // 3.10.93 : fiches des pièces justificatives des établissements
  chats: [],    // 3.10.93 : conversations du chat en direct avec le support
  transfers: [], // virements des commissions (compte d'encaissement → compte des commissions)
});

/** Taille du journal au-delà de laquelle il est replié dans la photographie. */
const fdatasync = promisify(fs.fdatasync);
const JOURNAL_MAX_BYTES = 16 * 1024 * 1024;

/**
 * Écrit TOUS les octets (2.10.0). Sur un disque presque plein, fs.writeSync peut n'écrire qu'une partie des
 * données sans lever d'erreur : on boucle, et une écriture de 0 octet est une erreur (disque plein).
 */
export function writeAll(fd, buf) {
  let off = 0;
  while (off < buf.length) {
    const n = fs.writeSync(fd, buf, off, buf.length - off);
    if (!(n > 0)) { const e = new Error('Disque plein : écriture incomplète.'); e.code = 'ENOSPC'; throw e; }
    off += n;
  }
}

/**
 * Écriture atomique, durable ET vérifiée : fichier temporaire écrit en entier, fsync, relu et comparé octet par
 * octet, puis seulement renommé (2.10.0 : un fichier tronqué ne remplace jamais le bon).
 */
export function writeFileDurable(file, data, mode = 0o600) {
  const tmp = `${file}.tmp`;
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(String(data), 'utf8');
  try {
    const fd = fs.openSync(tmp, 'w', mode);
    try { writeAll(fd, buf); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    const back = fs.readFileSync(tmp);
    if (back.length !== buf.length || !back.equals(buf)) { const e = new Error(`Vérification de ${path.basename(file)} échouée (${back.length} octets relus sur ${buf.length}) : fichier non remplacé.`); e.code = 'EIO'; throw e; }
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch { /* déjà absent */ }
    throw e;
  }
  fs.renameSync(tmp, file);
  syncDir(path.dirname(file));
}
function syncDir(dir) {
  try { const fd = fs.openSync(dir, 'r'); try { fs.fsyncSync(fd); } finally { fs.closeSync(fd); } } catch { /* Windows : sans effet */ }
}

export class DataFileError extends Error {}

/**
 * Lit la base d'un dossier de données : photographie + journal rejoué.
 * Refuse (DataFileError) plutôt que de repartir d'une base vide quand quelque chose cloche.
 * @returns {{ db: object|null, replayed: number, truncatedTail: boolean }}
 */
export function loadFileDb(dataDir, { collections } = {}) {
  const file = path.join(dataDir, 'kolapass.json');
  const journal = path.join(dataDir, 'kolapass.journal');
  if (!fs.existsSync(file)) {
    if (fs.existsSync(journal) && fs.statSync(journal).size > 0) {
      throw new DataFileError(`Le fichier de données ${file} est introuvable alors que son journal existe : démarrage refusé pour ne rien perdre. Restaurez kolapass.json (copie du jour dans ${path.join(dataDir, 'sauvegardes')}) ou contactez le support.`);
    }
    return { db: null, replayed: 0, truncatedTail: false };
  }
  let db;
  let snapshotSeq = 0;
  try {
    const parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    snapshotSeq = Number(parsed.journalSeq) || 0; // dernière ligne du journal déjà contenue dans la photographie
    delete parsed.journalSeq;
    db = { ...EMPTY_DB(), ...parsed };
  } catch (e) {
    throw new DataFileError(`Le fichier de données ${file} est illisible (${e.message}) : démarrage refusé pour ne rien écraser. Remplacez-le par la copie du jour la plus récente (${path.join(dataDir, 'sauvegardes')}) ou restaurez une sauvegarde.`);
  }
  let replayed = 0;
  let truncatedTail = false;
  let lastSeq = snapshotSeq;
  if (fs.existsSync(journal)) {
    const buf = fs.readFileSync(journal);
    let start = 0;
    while (start < buf.length) {
      const nl = buf.indexOf(10, start);
      const end = nl < 0 ? buf.length : nl;
      const line = buf.subarray(start, end).toString('utf8').trim();
      if (line) {
        let delta;
        try { delta = JSON.parse(line); } catch {
          if (nl < 0 || buf.subarray(end + 1).toString('utf8').trim() === '') {
            // Dernière ligne coupée (coupure pendant l'écriture) : ce lot n'avait pas été confirmé.
            truncatedTail = true;
            break;
          }
          throw new DataFileError(`Le journal ${journal} est endommagé (ligne illisible au milieu du fichier) : démarrage refusé. Mettez ce fichier de côté et contactez le support.`);
        }
        // Lignes numérotées : celles déjà contenues dans la photographie ne sont pas rejouées (sinon une
        // ancienne version d'un enregistrement pourrait recouvrir une plus récente).
        const seq = Number(delta.seq) || 0;
        if (seq > snapshotSeq) {
          delete delta.seq;
          applyDelta(db, delta, collections);
          replayed++;
        }
        if (seq > lastSeq) lastSeq = seq;
      }
      if (nl < 0) break;
      start = nl + 1;
    }
  }
  // Champs chiffrés au repos : déchiffrés en mémoire. Ceux trouvés en clair seront chiffrés (migration).
  let plainFields = 0;
  try { plainFields = decodeDb(db); } catch (e) {
    throw new DataFileError(`Données chiffrées illisibles (${e.message}) : TNB_DATA_KEY absente ou différente de celle utilisée jusqu'ici. Remettez la bonne clé ; ne repartez pas d'une base vide.`);
  }
  return { db, replayed, truncatedTail, lastSeq, plainFields };
}

/**
 * @param dataDir dossier des données
 * @param opts    { verify: contrôle du suivi des modifications (tests) }
 */
export function createFileStore(dataDir, opts = {}) {
  const file = path.join(dataDir, 'kolapass.json');
  const journalFile = path.join(dataDir, 'kolapass.journal');
  const backupDir = path.join(dataDir, 'sauvegardes');
  fs.mkdirSync(dataDir, { recursive: true });

  const { COLLECTIONS } = opts;
  const loaded = loadFileDb(dataDir, { collections: COLLECTIONS });
  if (!loaded.db) {
    // Premier démarrage. Des sauvegardes déjà présentes indiquent plutôt un mauvais dossier (volume non monté).
    const existing = fs.existsSync(backupDir) ? fs.readdirSync(backupDir).filter(f => /^(kolapass-|tnb-)/.test(f)) : [];
    if (existing.length && !opts.allowNew) {
      throw new DataFileError(`Aucun fichier de données dans ${dataDir}, mais ${existing.length} sauvegarde(s) s'y trouvent : démarrage refusé pour ne pas repartir d'une base vide (mauvais DATA_DIR ou volume non monté ?). Corrigez DATA_DIR, ou restaurez kolapass.json depuis ${backupDir}.`);
    }
  }
  fs.mkdirSync(backupDir, { recursive: true });
  const db = loaded.db || EMPTY_DB();
  if (loaded.truncatedTail) console.warn('Journal : dernière ligne incomplète ignorée (coupure pendant une écriture non confirmée).');

  let journalFd = null;
  let journalBytes = 0;
  let seq = loaded.lastSeq || 0; // numéro de la dernière ligne écrite dans le journal
  let lastDailyCopy = '';
  let inflight = false; // un lot attend le disque : pas de repli du journal pendant ce temps
  function openJournal() {
    journalFd = fs.openSync(journalFile, 'a', 0o600);
    journalBytes = fs.fstatSync(journalFd).size;
  }

  /** Photographie complète + journal vidé (+ copie du jour). Synchrone : rien ne peut s'intercaler. */
  function compact() {
    // La photographie est vérifiée (relue) AVANT que le journal soit vidé : en cas d'échec, le journal reste.
    writeFileDurable(file, JSON.stringify({ ...encodeDb(db), journalSeq: seq }));
    if (journalFd !== null) { fs.ftruncateSync(journalFd, 0); fs.fsyncSync(journalFd); }
    journalBytes = 0;
    safeDailyCopy();
  }
  /** La copie du jour ne doit jamais faire échouer une écriture déjà enregistrée dans le journal. */
  function safeDailyCopy() {
    try { dailyCopy(); } catch (e) { lastDailyCopy = ''; console.error(`Copie du jour impossible (${e.code || ''} ${e.message}) : nouvel essai à la prochaine écriture.`); }
  }
  function dailyCopy() {
    const day = new Date().toISOString().slice(0, 10);
    if (day === lastDailyCopy) return;
    lastDailyCopy = day;
    // Copie du jour sans les sessions de connexion (jetons), lisible par le seul compte du serveur.
    // Avec TNB_DATA_KEY : copie chiffrée (AES-256-GCM), comme les sauvegardes de l'administration.
    const { sessions, ...copy } = db;
    if (hasDataKey()) writeFileDurable(path.join(backupDir, `kolapass-${day}.json.gz.enc`), encryptBuffer(zlib.gzipSync(JSON.stringify(copy))));
    else writeFileDurable(path.join(backupDir, `kolapass-${day}.json`), JSON.stringify(copy));
    const old = fs.readdirSync(backupDir).filter(f => /^kolapass-\d{4}-\d{2}-\d{2}\.json/.test(f)).sort();
    for (const f of old.slice(0, Math.max(0, old.length - 14))) fs.unlinkSync(path.join(backupDir, f));
  }

  // Démarrage : le journal rejoué est replié dans la photographie (état propre).
  const migrate = hasDataKey() && loaded.plainFields > 0;
  if (!loaded.db || loaded.replayed || loaded.truncatedTail || migrate) compact();
  else safeDailyCopy();
  try { fs.chmodSync(file, 0o600); fs.chmodSync(backupDir, 0o700); } catch { /* Windows : sans effet */ }
  openJournal();
  if (loaded.truncatedTail) { fs.ftruncateSync(journalFd, 0); journalBytes = 0; }
  if (migrate) console.log(`Chiffrement au repos : ${loaded.plainFields} donnée(s) personnelle(s) ou de paiement chiffrée(s) dans ${file}.`);

  const core = createStoreCore(db, {
    collections: COLLECTIONS,
    verify: opts.verify ?? process.env.TNB_VERIFY_TRACKING === '1',
    label: 'fichier',
    empty: EMPTY_DB,
    async persist(delta) {
      const line = Buffer.from(JSON.stringify({ seq: seq + 1, ...delta }) + '\n', 'utf8');
      const before = journalBytes;
      // 3.10.93 : la ligne est écrite tout de suite, puis fdatasync part sur un fil du système : la boucle principale reste libre
      // pendant l'attente du disque (avant : elle était bloquée ≈ 0,2 ms par lot, retardant la requête suivante). Un seul lot à la
      // fois (store-core) ; le repli du journal attend la fin du lot en cours (`inflight`).
      inflight = true;
      try {
        writeAll(journalFd, line);
        await fdatasync(journalFd);
      } catch (e) {
        // 2.10.0 : ligne écrite en partie (disque plein) → le journal est ramené à sa dernière longueur saine,
        // sinon la ligne suivante se collerait à la ligne coupée et le journal serait endommagé au milieu.
        try { fs.ftruncateSync(journalFd, before); fs.fsyncSync(journalFd); } catch (e2) { console.error('Journal : remise à la longueur saine impossible :', e2.message); }
        throw e;
      } finally {
        inflight = false;
      }
      seq++;
      journalBytes += line.length;
      // Le lot est enregistré : un échec de repli ou de copie du jour ne doit pas le faire passer pour perdu.
      if (journalBytes > JOURNAL_MAX_BYTES) { try { compact(); } catch (e) { console.error(`Repli du journal impossible (${e.message}) : le journal est conservé.`); } }
      else safeDailyCopy();
    },
  });
  // Repli périodique du journal (et copie du jour), même quand l'activité est faible.
  const timer = setInterval(() => { try { if (inflight) return; if (journalBytes > 0 || lastDailyCopy !== new Date().toISOString().slice(0, 10)) compact(); } catch (e) { console.error('Photographie des données impossible :', e.message); } }, 10 * 60_000);
  timer.unref?.();

  return {
    ...core,
    file,
    journal: journalFile,
    /** Tout ce qui est en mémoire est photographié sur le disque (arrêt du serveur, tests). */
    flush() {
      compact();
      return core.drain();
    },
    async close() { clearInterval(timer); await this.flush(); try { fs.closeSync(journalFd); } catch { /* déjà fermé */ } },
  };
}

/** Base en mémoire (tests) : mêmes transactions, et contrôle que chaque modification est bien suivie. */
export function createMemoryStore(opts = {}) {
  const db = EMPTY_DB();
  const core = createStoreCore(db, { collections: opts.COLLECTIONS, verify: opts.verify ?? true, label: 'mémoire', empty: EMPTY_DB, persist() {} });
  return { ...core, file: ':memory:', flush: () => core.drain() };
}
