// server/outils/cle.mjs — génère une clé de chiffrement TNB_DATA_KEY (64 caractères hexadécimaux), à utiliser pour une ROTATION.
// Usage : node server/outils/cle.mjs        puis voir docs/ROTATION-CLE.md
import crypto from 'node:crypto';
const key = crypto.randomBytes(32).toString('hex');
console.log(`Nouvelle clé : ${key}

Rotation (voir docs/ROTATION-CLE.md) :
  1. Gardez la clé ACTUELLE : elle devient TNB_DATA_KEY_PREVIOUS.
  2. TNB_DATA_KEY = la nouvelle clé ci-dessus ; TNB_DATA_KEY_PREVIOUS = l'ancienne. Redémarrez.
  3. Le journal doit afficher « Rotation terminée » : retirez alors TNB_DATA_KEY_PREVIOUS.
  4. Rangez la nouvelle clé dans un coffre de mots de passe, À PART du serveur et de ses sauvegardes.`);
