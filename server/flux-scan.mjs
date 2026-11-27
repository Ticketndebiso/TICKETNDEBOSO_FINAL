// 3.10.93 : diffusion temps réel des entrées entre les portiques (Server-Sent Events).
//
// Chaque téléphone de contrôle garde une connexion ouverte (GET /api/scan/stream). Dès qu'un billet est accepté
// à un portique, le serveur pousse son empreinte aux autres : ils le savent « déjà entré » en quelques millisecondes,
// sans attendre la synchronisation périodique. Le serveur reste l'autorité (un doublon est toujours refusé par
// lui) : ce flux ne sert qu'à réduire à presque rien la fenêtre pendant laquelle deux portiques pourraient
// accepter le même billet.
//
// Données diffusées : strictement ce que les agents ont déjà dans leur liste (code abrégé / empreinte de la
// signature, événement, portique, heure). Jamais de téléphone, de montant ni de signature.
import { offlineKeyOf, codeHint } from './kolapass.mjs';

const enc = o => `data: ${JSON.stringify(o)}\n\n`;

/**
 * @param opts.maxPerUser   connexions simultanées par compte (la plus ancienne est fermée au-delà)
 * @param opts.maxTotal     connexions simultanées sur le serveur (au-delà : 503, le téléphone retombe sur la synchronisation)
 * @param opts.heartbeatMs  battement : garde la connexion ouverte à travers les proxys et détecte une session fermée
 */
export function createScanHub({ maxPerUser = 6, maxTotal = 1500, heartbeatMs = 15_000 } = {}) {
  const clients = new Set();
  let seq = 0;
  const boot = Date.now().toString(36);

  function drop(c) {
    if (!clients.delete(c)) return;
    clearInterval(c.timer);
    try { c.res.end(); } catch { /* déjà fermée */ }
  }

  function write(c, chunk) {
    // Téléphone qui ne lit plus : on le déconnecte plutôt que d'accumuler de la mémoire (il se reconnecte seul).
    if (c.res.destroyed || c.res.writableLength > 256 * 1024) return drop(c);
    try { c.res.write(chunk); } catch { drop(c); }
  }

  return {
    get size() { return clients.size; },

    /**
     * Ouvre le flux d'un compte. `valid()` : la session est-elle toujours valide (vérifié à chaque battement).
     * `canSee(eventId)` : le compte a-t-il le droit de voir les entrées de cet événement.
     * `full` : administrateur / organisateur (reçoivent le code complet, comme dans leur liste) ; un agent reçoit seulement
     * le code abrégé et l'empreinte de la signature, comme dans la sienne.
     * Renvoie false (503 à envoyer par l'appelant) si le serveur est plein.
     */
    attach(req, res, user, { valid = () => true, canSee = () => true, full = false } = {}) {
      if (clients.size >= maxTotal) return false;
      const mine = [...clients].filter(c => c.userId === user.id);
      while (mine.length >= maxPerUser) drop(mine.shift());
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store, no-transform',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no', // pas de mise en mémoire tampon par le proxy
        'X-Content-Type-Options': 'nosniff',
      });
      req.socket.setNoDelay(true);
      req.socket.setKeepAlive(true, 20_000);
      req.socket.setTimeout(0);
      const c = { res, userId: user.id, canSee, full, timer: null };
      c.timer = setInterval(() => {
        if (!valid()) return drop(c);
        write(c, `: ${Date.now()}\n\n`);
      }, heartbeatMs);
      c.timer.unref?.();
      clients.add(c);
      req.on('close', () => drop(c));
      res.on('error', () => drop(c));
      // 2048 octets de remplissage évités : le premier événement force déjà l'envoi des en-têtes.
      write(c, `retry: 2000\n${enc({ t: 'ready', boot, at: Date.now() })}`);
      return true;
    },

    /**
     * Diffuse des entrées acceptées. `entries` : [{ pass, gate, at, by }] (objets billet complets du serveur).
     * `exceptUserId` : le compte qui vient de scanner n'a pas besoin de l'écho (il a déjà le résultat).
     */
    publish(entries, exceptUserId = '') {
      if (!clients.size || !entries.length) return 0;
      const items = entries.map(e => ({
        t: 'in', id: ++seq, c: codeHint(e.pass.passCode), k: e.pass.qrSignature ? offlineKeyOf(e.pass.qrSignature) : '',
        e: e.pass.eventId, g: e.gate || '', at: e.at, by: e.by || '', _full: e.pass.passCode,
      }));
      const out = (i, full) => { const { _full, ...o } = i; return enc(full ? { ...o, c: _full } : o); };
      let sent = 0;
      for (const c of [...clients]) {
        if (c.userId === exceptUserId) continue;
        const mine = items.filter(i => c.canSee(i.e));
        if (!mine.length) continue;
        write(c, mine.map(i => out(i, c.full)).join(''));
        sent += mine.length;
      }
      return sent;
    },

    /** Ferme tous les flux (arrêt du serveur). */
    closeAll() { for (const c of [...clients]) drop(c); },
  };
}
