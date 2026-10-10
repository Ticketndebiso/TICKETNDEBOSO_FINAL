// src/utils/image.ts — photo d'événement : redimensionnée et compressée dans le navigateur avant l'envoi
// (le serveur accepte 700 Ko au maximum). Une photo de téléphone de 5 Mo devient ~150 Ko.
const MAX_SIDE = 1280;
const MAX_BYTES = 650 * 1024;

export async function compressImage(file: File): Promise<string> {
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
    const scale = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Votre navigateur ne peut pas préparer l\'image.');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    for (const q of [0.85, 0.75, 0.65, 0.5]) {
      const data = canvas.toDataURL('image/jpeg', q);
      if (Math.floor((data.length - data.indexOf(',') - 1) * 0.75) <= MAX_BYTES) return data;
    }
    throw new Error('Image trop détaillée : choisissez une photo plus légère.');
  } finally {
    URL.revokeObjectURL(url);
  }
}
