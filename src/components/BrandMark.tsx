// 2.10.2 : logo de la marque. Image ajoutée par l'administrateur (Administration → Personnalisation) ; à défaut,
// ou si l'image ne se charge pas, le sigle (« TNB ») sur fond rouge comme avant.
import React, { useState } from 'react';

interface Props {
  logoUrl?: string;
  logoText?: string;
  brandName?: string;
  /** Taille du carré en pixels (36 par défaut). */
  size?: number;
}

export const BrandMark: React.FC<Props> = ({ logoUrl, logoText, brandName, size = 36 }) => {
  const [broken, setBroken] = useState<string>('');
  const style = { height: size, minWidth: size };
  if (logoUrl && broken !== logoUrl) {
    return (
      <img
        src={logoUrl}
        alt={`Logo ${brandName || 'Ticket Nde Biso'}`}
        style={{ height: size, maxWidth: size * 3 }}
        className="shrink-0 rounded-lg object-contain"
        onError={() => setBroken(logoUrl)}
      />
    );
  }
  return (
    <span style={style} className="flex shrink-0 items-center justify-center rounded-xl border border-rose-600 bg-rose-700 px-1 font-mono text-xs font-bold text-white">
      {logoText || 'TNB'}
    </span>
  );
};
