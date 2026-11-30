// src/utils/image.ts — photo d'événement : redimensionnée et compressée dans le navigateur avant l'envoi
// (le serveur accepte 700 Ko au maximum). Une photo de téléphone de 5 Mo devient ~150 Ko.
const MAX_SIDE = 1280;
const MAX_BYTES = 650 * 1024;

/** `opts.maxSide` / `opts.maxBytes` : réglages plus serrés (ex. photo d'invitation : 1000 px, 380 Ko ; le serveur en accepte 400 Ko). */
export async function compressImage(file: File, opts: { maxSide?: number; maxBytes?: number } = {}): Promise<string> {
  const maxSide = opts.maxSide ?? MAX_SIDE;
  const maxBytes = opts.maxBytes ?? MAX_BYTES;
  if (!/^image\/(jpeg|png|webp|heic|heif)$/i.test(file.type) && !/\.(jpe?g|png|webp)$/i.test(file.name)) {
    throw new Error('Choisissez une image (JPEG, PNG ou WebP).');
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image illisible : essayez une photo JPEG ou PNG.'));
      el.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Votre navigateur ne peut pas préparer l\'image.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const q of [0.85, 0.75, 0.65, 0.5, 0.4]) {
      const data = canvas.toDataURL('image/jpeg', q);
      if (Math.floor((data.length - data.indexOf(',') - 1) * 0.75) <= maxBytes) return data;
    }
    throw new Error('Image trop détaillée : choisissez une photo plus légère.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * 2.13.0 : logo de toute taille. L'image choisie (PNG, JPEG, WebP, GIF, SVG… tout ce que le navigateur sait lire,
 * même de plusieurs mégaoctets) est ramenée ici à la taille voulue : au plus `side` pixels sur le grand côté, proportions
 * gardées, jamais agrandie, transparence conservée (PNG). Si le fichier reste trop lourd pour le serveur (300 Ko),
 * le logo est d'abord recodé en WebP, puis réduit par paliers. L'administrateur n'a donc rien à préparer.
 * → { dataUrl, width, height, bytes }
 */
export const LOGO_SIDE = 512;
export const LOGO_MAX_BYTES = 280 * 1024; // sous la limite du serveur (300 Ko), avec une marge
const LOGO_SOURCE_MAX = 40 * 1024 * 1024; // on lit jusqu'à 40 Mo avant de renoncer (mémoire du navigateur)

export interface FittedLogo { dataUrl: string; width: number; height: number; bytes: number; originalBytes: number }
const bytesOf = (dataUrl: string) => Math.floor((dataUrl.length - dataUrl.indexOf(',') - 1) * 0.75);

export async function fitLogo(file: File, side = LOGO_SIDE, maxBytes = LOGO_MAX_BYTES): Promise<FittedLogo> {
  if (file.size > LOGO_SOURCE_MAX) throw new Error('Fichier trop volumineux (40 Mo au plus).');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Image illisible : choisissez un fichier image (PNG, JPEG, WebP, GIF ou SVG).'));
      el.src = url;
    });
    // Un SVG sans dimensions explicites donne 0 : on prend alors une base carrée.
    const w0 = img.naturalWidth || img.width || side, h0 = img.naturalHeight || img.height || side;
    for (const s of [side, 384, 256, 192, 128, 96]) {
      const scale = Math.min(1, s / Math.max(w0, h0));
      const width = Math.max(1, Math.round(w0 * scale)), height = Math.max(1, Math.round(h0 * scale));
      const canvas = document.createElement('canvas');
      canvas.width = width; canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Votre navigateur ne peut pas préparer l\'image.');
      ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, width, height);
      for (const type of ['image/png', 'image/webp'] as const) {
        const dataUrl = type === 'image/webp' ? canvas.toDataURL(type, 0.9) : canvas.toDataURL(type);
        if (!dataUrl.startsWith(`data:${type}`)) continue; // le navigateur ne sait pas coder ce format
        const bytes = bytesOf(dataUrl);
        if (bytes <= maxBytes) return { dataUrl, width, height, bytes, originalBytes: file.size };
      }
    }
    throw new Error('Image trop détaillée pour un logo : choisissez un visuel plus simple.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
