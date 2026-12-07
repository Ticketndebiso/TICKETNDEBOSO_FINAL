// server/antivirus.mjs — analyse antivirus FACULTATIVE des pièces justificatives, par ClamAV (clamd), 3.10.93.
//
// Activation : CLAMAV_HOST (ex. « clamav » dans Docker, ou l'adresse d'un service ClamAV sur Railway), CLAMAV_PORT (défaut 3310).
//   CLAMAV_REQUIRED=true : si l'analyse est impossible (clamd arrêté), le dépôt est REFUSÉ (sinon : accepté, avec un avertissement
//   dans le journal du serveur). Un fichier reconnu comme infecté est toujours refusé.
// Protocole clamd « INSTREAM » : on envoie le fichier par morceaux (longueur sur 4 octets + données), puis un morceau vide ;
// la réponse est « stream: OK », « stream: <signature> FOUND » ou « … ERROR ».
import net from 'node:net';

const CHUNK = 64 * 1024;

export function antivirusFromEnv(env = process.env) {
  if (!env.CLAMAV_HOST) return null;
  return createClamdScanner({ host: env.CLAMAV_HOST, port: Number(env.CLAMAV_PORT) || 3310, required: env.CLAMAV_REQUIRED === 'true' });
}

/** @returns {{ required: boolean, label: string, scan: (buf: Buffer) => Promise<{ status: 'clean'|'infected'|'error', signature?: string, error?: string }> }} */
export function createClamdScanner({ host, port = 3310, required = false, timeoutMs = 20_000 }) {
  return {
    required,
    label: `ClamAV ${host}:${port}`,
    scan(buf) {
      return new Promise(resolve => {
        let out = '';
        let done = false;
        const finish = r => { if (!done) { done = true; sock.destroy(); resolve(r); } };
        const sock = net.connect({ host, port });
        sock.setTimeout(timeoutMs, () => finish({ status: 'error', error: 'délai dépassé' }));
        sock.on('error', e => finish({ status: 'error', error: e.code || e.message }));
        sock.on('data', d => { out += d.toString('utf8'); if (out.includes('\0') || out.includes('\n')) end(); });
        sock.on('close', () => end());
        function end() {
          const msg = out.replace(/\0/g, '').trim();
          if (/\bOK$/.test(msg)) return finish({ status: 'clean' });
          const found = /^stream:\s*(.+?)\s+FOUND$/.exec(msg);
          if (found) return finish({ status: 'infected', signature: found[1] });
          finish({ status: 'error', error: msg || 'réponse vide' });
        }
        sock.on('connect', () => {
          try {
            sock.write('zINSTREAM\0');
            for (let i = 0; i < buf.length; i += CHUNK) {
              const part = buf.subarray(i, i + CHUNK);
              const len = Buffer.alloc(4);
              len.writeUInt32BE(part.length);
              sock.write(len);
              sock.write(part);
            }
            sock.write(Buffer.alloc(4)); // fin du flux
          } catch (e) { finish({ status: 'error', error: e.message }); }
        });
      });
    },
  };
}
