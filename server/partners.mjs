// server/partners.mjs — logos des partenaires de confiance affichés sur la page d'accueil.
//
// Géré À LA MAIN, sans passer par l'application : un dossier (par défaut DATA_DIR/partenaires, ou
// PARTNERS_DIR) contenant les images des logos et un fichier partenaires.json, modifiables avec Visual
// Studio Code (voir docs/PARTENAIRES-LOGOS.md). Les changements apparaissent sur le site en 30 secondes au
// plus, sans redémarrage. Sans fichier ni image, la section n'est pas affichée.
//
// partenaires.json :
//   {
//     "titre": "Ils nous font confiance",
//     "partenaires": [
//       { "nom": "Salle Lumière", "logo": "salle-lumiere.png", "lien": "https://exemple.cd" }
//     ]
//   }
// Sans partenaires.json, toutes les images du dossier sont affichées (nom tiré du nom de fichier).
//
// Sécurité : seuls des noms de fichiers simples (pas de « .. », pas de sous-dossier, pas de lien vers
// ailleurs) ; formats PNG, JPEG, WebP, SVG vérifiés par leur contenu ; 1 Mo au plus par logo ; 40 logos au
// plus ; liens http(s) seulement ; SVG servis sans aucun script possible.
import fs from 'node:fs';
import path from 'node:path';

export const PARTNER_FILE_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,80}\.(png|jpe?g|webp|svg)$/i;
const MAX_BYTES = 1024 * 1024;
const MAX_PARTNERS = 40;
const REFRESH_MS = 30_000;
const TYPES = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', svg: 'image/svg+xml' };

const clean = (v, max) => {
  const s = String(v ?? '').normalize('NFC').replace(/[\u0000-\u001f\u007f<>]/g, '').trim();
  return s.slice(0, max);
};
const nameFromFile = f => f.replace(/\.[^.]+$/, '').replace(/[-_.]+/g, ' ').replace(/\b\w/g, c => c.toUpperCase()).trim();

/** Contenu réellement conforme à l'extension (une page HTML renommée en .png est refusée). */
function contentMatches(buf, ext) {
  switch (ext) {
    case 'png': return buf.length > 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    case 'jpg': case 'jpeg': return buf.length > 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
    case 'webp': return buf.length > 12 && buf.toString('latin1', 0, 4) === 'RIFF' && buf.toString('latin1', 8, 12) === 'WEBP';
    case 'svg': {
      const t = buf.toString('utf8');
      return /^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/i.test(t) && !/<script|on[a-z]+\s*=|javascript:|<foreignObject/i.test(t);
    }
    default: return false;
  }
}

export function createPartners(dir) {
  const root = path.resolve(dir);
  let cache = { at: 0, data: { title: '', partners: [] }, problems: [] };

  /** Chemin sûr d'un logo du dossier, ou null. */
  function logoPath(file) {
    if (!PARTNER_FILE_RE.test(String(file))) return null;
    const full = path.join(root, file);
    try {
      const real = fs.realpathSync(full);
      if (path.dirname(real) !== fs.realpathSync(root)) return null; // lien symbolique vers ailleurs
      const st = fs.statSync(real);
      if (!st.isFile() || st.size === 0 || st.size > MAX_BYTES) return null;
      return real;
    } catch { return null; }
  }

  function scan() {
    const problems = [];
    if (!fs.existsSync(root)) return { data: { title: '', partners: [] }, problems };
    let title = 'Ils nous font confiance';
    let entries = null;
    const json = path.join(root, 'partenaires.json');
    if (fs.existsSync(json)) {
      try {
        const raw = JSON.parse(fs.readFileSync(json, 'utf8').replace(/^﻿/, '')); // BOM du Bloc-notes toléré
        if (raw.titre !== undefined) title = clean(raw.titre, 80);
        entries = Array.isArray(raw) ? raw : raw.partenaires;
        if (!Array.isArray(entries)) { problems.push('partenaires.json : la liste « partenaires » est absente.'); entries = []; }
      } catch (e) {
        problems.push(`partenaires.json illisible (${e.message}) : vérifiez les virgules et les guillemets.`);
        entries = [];
      }
    } else {
      entries = fs.readdirSync(root).filter(f => PARTNER_FILE_RE.test(f)).sort((a, b) => a.localeCompare(b, 'fr')).map(f => ({ logo: f }));
    }
    const partners = [];
    for (const [i, e] of entries.entries()) {
      if (partners.length >= MAX_PARTNERS) { problems.push(`Plus de ${MAX_PARTNERS} partenaires : les suivants sont ignorés.`); break; }
      const file = String(e?.logo ?? '');
      const p = logoPath(file);
      if (!p) { problems.push(`Partenaire ${i + 1} : logo « ${clean(file, 90)} » introuvable, trop lourd (1 Mo max.) ou nom de fichier non autorisé.`); continue; }
      const ext = file.split('.').pop().toLowerCase();
      if (!contentMatches(fs.readFileSync(p), ext)) { problems.push(`Partenaire ${i + 1} : « ${file} » n'est pas une vraie image ${ext.toUpperCase()} (ou SVG avec script).`); continue; }
      let url = clean(e?.lien, 300);
      if (url && !/^https?:\/\/[^\s"'`]+$/i.test(url)) { problems.push(`Partenaire ${i + 1} : lien ignoré (il doit commencer par https://).`); url = ''; }
      const st = fs.statSync(p);
      partners.push({ name: clean(e?.nom, 60) || nameFromFile(file), url: url || undefined, logo: `/api/public/partners/logo/${encodeURIComponent(file)}?v=${Math.floor(st.mtimeMs).toString(36)}` });
    }
    return { data: { title: partners.length ? title : '', partners }, problems };
  }

  function refresh(force = false) {
    if (!force && Date.now() - cache.at < REFRESH_MS) return cache;
    try { cache = { at: Date.now(), ...scan() }; } catch (e) { cache = { at: Date.now(), data: { title: '', partners: [] }, problems: [e.message] }; }
    return cache;
  }

  return {
    dir: root,
    /** Liste publique (titre + partenaires). */
    list: () => refresh().data,
    /** Problèmes relevés dans le dossier (affichés à l'administrateur et au démarrage). */
    problems: () => refresh().problems,
    /** Logo à servir : { body, type } ou null. Seuls les logos de la liste affichée sont servis. */
    logo(file) {
      const listed = refresh().data.partners.some(x => x.logo.startsWith(`/api/public/partners/logo/${encodeURIComponent(file)}?`));
      const p = listed && logoPath(file);
      if (!p) return null;
      const ext = file.split('.').pop().toLowerCase();
      const body = fs.readFileSync(p);
      if (!contentMatches(body, ext)) return null;
      return { body, type: TYPES[ext] };
    },
    refresh: () => refresh(true),
  };
}
