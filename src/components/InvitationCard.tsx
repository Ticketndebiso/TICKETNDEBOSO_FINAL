// Carte d'invitation numérique (2.13.0) : les cinq éléments de l'invitation d'un hôte.
//   1. intitulé  2. organisateur  3. texte « vous êtes invité(e) » suivi du nom de l'invité
//   4. photo de la ou des personnes à l'honneur  5. QR code et date de l'événement
import React from 'react';
import { SvgQrCode } from './SvgQrCode';

export interface CardTemplate { id: string; name: string; icon: string; title: string; colors: { from: string; to: string; accent: string; text: string }; pattern?: string; font?: string; occasion?: string | null }

const FONT: Record<string, string> = { serif: 'Georgia, "Times New Roman", serif', script: '"Brush Script MT", "Segoe Script", "Lucida Handwriting", cursive', sans: 'system-ui, -apple-system, "Segoe UI", sans-serif' };
/** Décor de la carte selon le modèle (dessiné en CSS : aucune image à charger, impression nette). */
export function patternStyle(pattern: string | undefined, accent: string): React.CSSProperties {
  switch (pattern) {
    case 'grid': return { backgroundImage: `linear-gradient(${accent}22 1px, transparent 1px), linear-gradient(90deg, ${accent}22 1px, transparent 1px)`, backgroundSize: '22px 22px' };
    case 'lines': return { backgroundImage: `repeating-linear-gradient(135deg, ${accent}18 0 2px, transparent 2px 14px)` };
    case 'confetti': return { backgroundImage: `radial-gradient(${accent} 3px, transparent 3.5px), radial-gradient(#ffffffaa 2px, transparent 2.5px), radial-gradient(#34d399 2.5px, transparent 3px)`, backgroundSize: '58px 58px, 41px 41px, 73px 73px', backgroundPosition: '0 0, 20px 30px, 40px 10px' };
    case 'floral': return { backgroundImage: `radial-gradient(circle at 12% 8%, ${accent}33 0 38px, transparent 39px), radial-gradient(circle at 92% 14%, ${accent}2a 0 30px, transparent 31px), radial-gradient(circle at 88% 92%, ${accent}33 0 44px, transparent 45px), radial-gradient(circle at 6% 88%, ${accent}2a 0 28px, transparent 29px)` };
    default: return {};
  }
}
export const fontOf = (f?: string) => FONT[f || 'sans'] || FONT.sans;

export interface InvitationData {
  guestName: string;
  group: string | null;
  status: string;
  rsvp: { status: 'pending' | 'confirmed' | 'declined'; at?: string; late?: boolean };
  deadline: string;
  late: boolean;
  cancelled: boolean;
  event: { title: string; category: string; eventDate: string; venue: string; city: string; organizerName: string; honorees: string[]; imageId: string | null; admission?: 'free' | 'paid'; entryPriceUSD?: number };
  card: { template: CardTemplate; note?: string; confirmation: string };
  qrPayload: string | null;
  passCode: string;
  entryWindow?: { from: string; to: string } | null;
}

const when = (iso: string) => new Date(iso).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Kinshasa' });

export const InvitationCard: React.FC<{ inv: Pick<InvitationData, 'guestName' | 'group' | 'event' | 'card' | 'qrPayload' | 'passCode'>; preview?: boolean }> = ({ inv, preview }) => {
  const c = inv.card.template.colors;
  const { event } = inv;
  return (
    <article className="relative mx-auto w-full max-w-md overflow-hidden rounded-3xl shadow-xl" style={{ background: `linear-gradient(160deg, ${c.from}, ${c.to})`, color: c.text, fontFamily: fontOf(inv.card.template.font), ...(inv.card.template.pattern === 'frame' ? { outline: `2px solid ${c.accent}`, outlineOffset: '-10px' } : {}) }} aria-label={`Invitation : ${event.title}`}>
      {inv.card.template.pattern && !['frame', 'minimal', 'plain'].includes(inv.card.template.pattern) && <div aria-hidden className="pointer-events-none absolute inset-0" style={patternStyle(inv.card.template.pattern, c.accent)} />}
      {inv.card.template.pattern === 'minimal' && <div aria-hidden className="absolute inset-x-0 top-0 h-2" style={{ background: c.accent }} />}
      <div className="px-6 pb-2 pt-6 text-center">
        <p className="text-3xl" aria-hidden>{inv.card.template.icon}</p>
        <p className="mt-1 text-[11px] font-bold uppercase tracking-[0.2em]" style={{ color: c.accent }}>{event.category}</p>
        {/* 1. Intitulé de l'invitation */}
        <h2 className="mt-2 text-2xl font-black leading-tight">{event.title}</h2>
        {/* 2. Organisateur */}
        <p className="mt-2 text-sm opacity-90">Organisé par <strong>{event.organizerName}</strong></p>
      </div>
      {/* 4. Photo de la ou des personnes à l'honneur */}
      {event.imageId && (
        <div className="px-6 pt-3">
          <img src={`/api/public/media/${event.imageId}`} alt={event.honorees.length ? `À l'honneur : ${event.honorees.join(' et ')}` : 'Photo de l\'événement'} className="mx-auto h-56 w-full rounded-2xl border-4 object-cover" style={{ borderColor: c.accent }} />
        </div>
      )}
      {event.honorees.length > 0 && <p className="px-6 pt-3 text-center text-lg font-black" style={{ color: c.accent }}>{event.honorees.join(' & ')}</p>}
      {/* 3. Texte de confirmation + nom de l'invité */}
      <div className="px-6 py-4 text-center">
        <p className="text-base font-semibold">Vous êtes invité(e)</p>
        <p className="text-xl font-black">{inv.guestName}</p>
        {inv.group && <p className="mt-1 text-xs font-bold uppercase tracking-wide opacity-90" style={{ color: c.accent }}>Table : {inv.group}</p>}
        {inv.card.note && <p className="mt-3 whitespace-pre-line text-sm italic opacity-95">{inv.card.note}</p>}
      </div>
      {/* 5. QR code et date */}
      <div className="mx-4 mb-4 rounded-2xl bg-white p-4 text-center text-slate-900">
        {inv.qrPayload ? <SvgQrCode value={inv.qrPayload} size={176} label={inv.passCode} /> : <p className="py-10 text-sm font-bold text-rose-700">Invitation annulée</p>}
        <p className="mt-2 font-mono text-xs text-slate-500">{inv.passCode}</p>
        <p className="mt-2 text-sm font-black capitalize">{when(event.eventDate)}</p>
        <p className="text-xs text-slate-600">{[event.venue, event.city].filter(Boolean).join(', ')}</p>
        {event.admission === 'paid' && event.entryPriceUSD ? <p className="text-xs font-bold text-slate-700">Entrée : {event.entryPriceUSD.toFixed(2).replace('.', ',')} $ par personne, à régler sur place</p> : event.admission === 'free' ? <p className="text-xs font-bold text-slate-700">Entrée gratuite</p> : null}
        <p className="mt-2 text-[11px] text-slate-500">{preview ? 'Aperçu : le QR code réel est propre à chaque invité.' : 'Présentez ce QR code à l\'entrée : une seule entrée par invitation.'}</p>
      </div>
      <p className="pb-3 text-center text-[10px] opacity-70">Entrée contrôlée par Ticket Nde Biso</p>
    </article>
  );
};
