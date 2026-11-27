// 3.10.93 : identifiants aléatoires sans appel système à chaque fois. Même source (CSPRNG du système, crypto.randomFillSync) :
// un seul appel remplit un tampon de 4 096 octets, distribué par tranches (≈ 20 µs gagnées par requête sur le chemin du scan).
// Réservé aux identifiants d'enregistrements et de requêtes ; les jetons de session, mots de passe et codes gardent crypto.randomBytes.
import crypto from 'node:crypto';

const POOL = 4096;
let pool = Buffer.allocUnsafe(POOL);
let pos = POOL;

/** n octets aléatoires en hexadécimal (n ≤ 64). */
export function randomHex(n) {
  if (pos + n > POOL) { crypto.randomFillSync(pool); pos = 0; }
  const out = pool.toString('hex', pos, pos + n);
  pos += n;
  return out;
}
