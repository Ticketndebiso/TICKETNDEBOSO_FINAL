// server/outils/pieces-importer.mjs — remet dans le volume les pièces justificatives d'un export (Administration → Sauvegardes → Pièces).
// Usage : node server/outils/pieces-importer.mjs <fichier.pieces.tnbp> [dossier-des-pieces]   (défaut : DATA_DIR/pieces)
// À lancer APRÈS avoir restauré la sauvegarde de la base (les clés des pièces sont dans la base, chiffrées par TNB_DATA_KEY).
import fs from 'node:fs';
import path from 'node:path';
import { importPiecesBundle } from '../backups.mjs';
const [file, dir] = process.argv.slice(2);
if (!file) { console.error('Usage : node server/outils/pieces-importer.mjs <fichier.pieces.tnbp> [dossier-des-pieces]'); process.exit(1); }
const target = path.resolve(dir || path.join(process.env.DATA_DIR || './data', 'pieces'));
try { console.log(`${importPiecesBundle(fs.readFileSync(file), target)} pièce(s) remise(s) dans ${target}.`); }
catch (e) { console.error(e.message); process.exit(1); }
