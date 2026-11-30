// Carte d'invitation numérique (2.13.0, rectangulaire en 3.0.2) : les cinq éléments de l'invitation d'un hôte.
//   1. intitulé  2. organisateur  3. texte « vous êtes invité(e) » suivi du nom de l'invité
//   4. photo de la ou des personnes à l'honneur  5. QR code et date de l'événement
import React from 'react';
import { SvgQrCode } from './SvgQrCode';
import { imageFilter, type Faire } from '../lib/faire';

export interface CardTemplate { id: string; name: string; icon: string; title: string; colors: { from: string; to: string; accent: string; text: string }; pattern?: string; font?: string; occasion?: string | null }

const FONT: Record<string, string> = { serif: 'Georgia, "Times New Roman", serif', script: '"Brush Script MT", "Segoe Script", "Lucida Handwriting", cursive', sans: 'system-ui, -apple-system, "Segoe UI", sans-serif' };
/** Décor de la carte selon le modèle (dessiné en CSS : aucune image à charger, impression nette). */
export function patternStyle(pattern: string | undefined, accent: string): React.CSSProperties {
  switch (pattern) {
    case 'grid': return { backgroundImage: `linear-gradient(${accent}22 1px, transparent 1px), linear-gradient(90deg, ${accent}22 1px, transparent 1px)`, backgroundSize: '22px 22px' };
    case 'lines': return { backgroundImage: `repeating-linear-gradient(135deg, ${accent}18 0 2px, transparent 2px 14px)` };
    case 'confetti': return { backgroundImage: `radial-gradient(${accent} 3px, transparent 3.5px), radial-gradient(#ffffffaa 2px, transparent 2.5px), radial-gradient(#34d399 2.5px, transparent 3px)`, backgroundSize: '58px 58px, 41px 41px, 73px 73px', backgroundPosition: '0 0, 20px 30px, 40px 10px' };
    case 'floral': return { backgroundImage: `radial-gradient(circle at 12% 8%, ${accent}33 0 38px, transparent 39px), radial-gradient(circle at 92% 14%, ${accent}2a 0 30px, transparent 31px), radial-gradient(circle at 88% 92%, ${accent}33 0 44px, transparent 45px), radial-gradient(circle at 6% 88%, ${accent}2a 0 28px, transparent 29px)` };
    case 'sparkles': return { backgroundImage: `radial-gradient(${accent} 1.6px, transparent 2px), radial-gradient(#ffffffcc 1.2px, transparent 1.6px), radial-gradient(${accent}99 2.4px, transparent 3px)`, backgroundSize: '64px 64px, 47px 47px, 91px 91px', backgroundPosition: '0 0, 22px 31px, 40px 12px', opacity: 0.55 };
    case 'deco': return { backgroundImage: `repeating-linear-gradient(45deg, ${accent}1f 0 1px, transparent 1px 22px), repeating-linear-gradient(-45deg, ${accent}1f 0 1px, transparent 1px 22px), radial-gradient(ellipse at 50% 0%, ${accent}30, transparent 55%)` };
    case 'damask': return { backgroundImage: `radial-gradient(ellipse 9px 15px at 50% 50%, ${accent}2e 0 70%, transparent 74%), radial-gradient(circle at 50% 50%, ${accent}22 0 3px, transparent 4px), radial-gradient(ellipse 9px 15px at 50% 50%, ${accent}2e 0 70%, transparent 74%)`, backgroundSize: '44px 64px, 44px 64px, 44px 64px', backgroundPosition: '0 0, 22px 32px, 22px 32px' };
    case 'foil': return { backgroundImage: `linear-gradient(115deg, transparent 28%, ${accent}22 42%, #ffffff1c 50%, ${accent}22 58%, transparent 72%), radial-gradient(${accent}55 1px, transparent 1.6px)`, backgroundSize: '100% 100%, 26px 26px' };
    default: return {};
  }
}
/** Décors encadrés d'un double filet et de coins ornés. */
const FRAMED = ['frame', 'deco', 'damask', 'foil'];
const GOLD_TITLE = ['deco', 'damask', 'foil'];
export const fontOf = (f?: string) => FONT[f || 'sans'] || FONT.sans;

export interface InvitationData {
  guestName: string;
  group: string | null;
  status: string;
  rsvp: { status: 'pending' | 'confirmed' | 'declined'; at?: string; late?: boolean };
  deadline: string;
  late: boolean;
  cancelled: boolean;
  event: { title: string; category: string; eventDate: string; venue: string; city: string; organizerName: string; honorees: string[]; imageId: string | null; admission?: 'free' | 'paid'; entryPriceUSD?: number; faire?: Faire | null };
  card: { template: CardTemplate; note?: string; confirmation: string };
  qrPayload: string | null;
  passCode: string;
  entryWindow?: { from: string; to: string } | null;
}

const when = (iso: string) => new Date(iso).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Kinshasa' });

/** Séparateur orné : filet, losange, filet (couleur d'accent du modèle). */
const Ornament: React.FC<{ color: string; className?: string }> = ({ color, className = '' }) => (
  <div aria-hidden className={`mx-auto flex w-40 items-center gap-2 ${className}`}>
    <span className="h-px flex-1" style={{ background: `linear-gradient(90deg, transparent, ${color})` }} />
    <span className="h-1.5 w-1.5 rotate-45" style={{ background: color }} />
    <span className="h-px flex-1" style={{ background: `linear-gradient(270deg, transparent, ${color})` }} />
  </div>
);

/** Coins décoratifs du cadre (modèles « frame ») et fleurs d'angle (modèles « floral »), dessinés en SVG. */
const Corner: React.FC<{ color: string; pos: 'tl' | 'tr' | 'bl' | 'br'; floral?: boolean }> = ({ color, pos, floral }) => {
  const rot = { tl: 0, tr: 90, br: 180, bl: 270 }[pos];
  const place = { tl: 'left-2 top-2', tr: 'right-2 top-2', br: 'right-2 bottom-2', bl: 'left-2 bottom-2' }[pos];
  return (
    <svg aria-hidden viewBox="0 0 48 48" className={`pointer-events-none absolute h-12 w-12 ${place}`} style={{ transform: `rotate(${rot}deg)` }} fill="none" stroke={color} strokeWidth="1.5" strokeLinecap="round">
      {floral ? (
        <>
          <circle cx="12" cy="12" r="3.2" fill={color} stroke="none" />
          {[0, 72, 144, 216, 288].map(r => <ellipse key={r} cx="12" cy="5.2" rx="2.6" ry="4.4" transform={`rotate(${r} 12 12)`} fill={color} fillOpacity=".28" />)}
          <path d="M18 16c8 0 14 6 14 14M16 18c0 8 6 14 14 14" opacity=".7" />
        </>
      ) : (
        <>
          <path d="M3 30V6a3 3 0 0 1 3-3h24" />
          <path d="M9 24V12a3 3 0 0 1 3-3h12" opacity=".6" />
          <circle cx="6" cy="6" r="1.8" fill={color} stroke="none" />
        </>
      )}
    </svg>
  );
};

/**
 * Carte d'invitation RECTANGULAIRE (3.0.2).
 * - Large (au moins 36 rem de large : écran, tablette, impression paysage) : format paysage environ 7:4, comme un
 *   faire-part ; texte et photo à gauche, souche détachable avec le QR code à droite, séparée par une perforation.
 * - Étroite (téléphone) : même rectangle, mais empilé (texte en haut, souche en bas) pour que le QR code reste grand
 *   et lisible par le lecteur du portique.
 * La mise en page suit la largeur de la CARTE (requête de conteneur), pas celle de l'écran.
 */
export const InvitationCard: React.FC<{ inv: Pick<InvitationData, 'guestName' | 'group' | 'event' | 'card' | 'qrPayload' | 'passCode'>; preview?: boolean; photoUrl?: string | null }> = ({ inv, preview, photoUrl }) => {
  const tpl = inv.card.template;
  const c = tpl.colors;
  const { event } = inv;
  const pattern = tpl.pattern || 'plain';
  const display = tpl.font === 'script' ? { fontSize: '2.2rem', lineHeight: 1.1, fontWeight: 700 } : { fontSize: '1.6rem', lineHeight: 1.15, fontWeight: 900 };
  const place = [event.venue, event.city].filter(Boolean).join(', ');
  return (
    <div className="@container mx-auto w-full max-w-3xl">
      <article className="relative grid overflow-hidden rounded-xl shadow-2xl ring-1 ring-black/10 @xl:min-h-[26rem] @xl:grid-cols-[minmax(0,1fr)_17rem]"
        style={{ background: `linear-gradient(135deg, ${c.from}, ${c.to})`, color: c.text, fontFamily: fontOf(tpl.font) }} aria-label={`Invitation : ${event.title}`}>
        {/* Décor du modèle */}
        {!['frame', 'minimal', 'plain'].includes(pattern) && <div aria-hidden className="pointer-events-none absolute inset-0" style={patternStyle(pattern, c.accent)} />}
        {/* Filigrane discret du logo Ticket Nde Biso dans la carte */}
        <img aria-hidden alt="" src="/logo-tnb.svg" className="pointer-events-none absolute left-1/3 top-1/2 h-64 w-64 -translate-x-1/2 -translate-y-1/2 opacity-[0.035]" />
        {pattern === 'minimal' && <div aria-hidden className="absolute inset-x-0 top-0 h-2" style={{ background: c.accent }} />}
        {FRAMED.includes(pattern) && (
          <>
            <div aria-hidden className="pointer-events-none absolute inset-2.5 rounded-lg" style={{ border: `1.5px solid ${c.accent}` }} />
            <div aria-hidden className="pointer-events-none absolute inset-4 rounded-md" style={{ border: `1px solid ${c.accent}66` }} />
            {(['tl', 'tr', 'bl', 'br'] as const).map(k => <Corner key={k} pos={k} color={c.accent} />)}
          </>
        )}
        {pattern === 'floral' && (['tl', 'tr', 'bl', 'br'] as const).map(k => <Corner key={k} pos={k} color={c.accent} floral />)}
        {pattern === 'lines' && <div aria-hidden className="pointer-events-none absolute inset-3 rounded-lg" style={{ border: `1px solid ${c.accent}88` }} />}

        {/* Partie principale : intitulé, organisateur, photo, invité */}
        <div className="relative flex flex-col justify-between gap-4 px-7 pb-5 pt-8 text-center @xl:px-9 @xl:py-9 @xl:text-left">
          <div>
            <p className="flex items-center justify-center gap-2 @xl:justify-start"><span className="text-2xl drop-shadow-sm" aria-hidden>{tpl.icon}</span>
              <span className="text-[11px] font-bold uppercase tracking-[0.28em]" style={{ color: c.accent }}>{event.category}</span></p>
            <Ornament color={c.accent} className="mt-2 @xl:mx-0" />
            {/* 1. Intitulé de l'invitation */}
            <h2 className="mt-3 break-words" style={GOLD_TITLE.includes(pattern) ? { ...display, color: 'transparent', backgroundImage: `linear-gradient(100deg, ${c.accent} 0%, #ffffff 45%, ${c.accent} 100%)`, WebkitBackgroundClip: 'text', backgroundClip: 'text', textShadow: 'none' } : display}>{event.title}</h2>
            {/* 2. Organisateur */}
            <p className="mt-1.5 text-sm opacity-90">Organisé par <strong>{event.organizerName}</strong></p>
          </div>

          <div className="flex flex-col items-center gap-4 @xl:flex-row @xl:items-center">
            {/* 4. Photo de la ou des personnes à l'honneur */}
            {(photoUrl || event.imageId) && (
              <img src={photoUrl || `/api/public/media/${event.imageId}`} alt={event.honorees.length ? `À l'honneur : ${event.honorees.join(' et ')}` : 'Photo de l\'événement'}
                className="h-44 w-full rounded-md border-4 object-cover shadow-lg @xl:h-36 @xl:w-40 @xl:shrink-0" style={{ borderColor: c.accent, filter: imageFilter(event.faire) }} />
            )}
            <div className="min-w-0 flex-1">
              {event.honorees.length > 0 && <p className="mb-2 text-lg font-black" style={{ color: c.accent, ...(tpl.font === 'script' ? { fontSize: '1.8rem', fontWeight: 700 } : {}) }}>{event.honorees.join(' & ')}</p>}
              {/* 3. Texte de confirmation + nom de l'invité */}
              <p className="text-xs font-semibold uppercase tracking-[0.18em] opacity-90">Vous êtes invité(e)</p>
              <p className="mt-1 break-words text-2xl font-black">{inv.guestName}</p>
              {inv.group && <p className="mt-1 text-xs font-bold uppercase tracking-wide" style={{ color: c.accent }}>Table : {inv.group}</p>}
              {inv.card.note && <p className="mt-2 whitespace-pre-line text-sm italic opacity-95">{inv.card.note}</p>}
            </div>
          </div>

          <p className="flex items-center justify-center gap-1.5 text-[10px] opacity-80 @xl:justify-start">
            <img src="/logo-tnb.svg" alt="" aria-hidden className="h-4 w-4 rounded" /> Entrée contrôlée par Ticket Nde Biso
          </p>
        </div>

        {/* 5. Souche détachable : QR code et date, séparée par une perforation */}
        <div className="relative mx-5 mb-5 @xl:m-0 @xl:flex @xl:items-center @xl:py-6 @xl:pl-0 @xl:pr-6">
          <div aria-hidden className="absolute -top-2.5 left-0 right-0 flex items-center justify-between @xl:inset-y-0 @xl:-left-2.5 @xl:right-auto @xl:top-0 @xl:w-5 @xl:flex-col">
            <span className="-ml-7 h-4 w-4 rounded-full @xl:ml-0 @xl:-mt-3" style={{ background: c.from, boxShadow: 'inset 0 1px 3px rgba(0,0,0,.25)' }} />
            <span className="flex-1 border-t-2 border-dashed @xl:my-1 @xl:border-l-2 @xl:border-t-0" style={{ borderColor: `${c.accent}99` }} />
            <span className="-mr-7 h-4 w-4 rounded-full @xl:mr-0 @xl:-mb-3" style={{ background: c.to, boxShadow: 'inset 0 1px 3px rgba(0,0,0,.25)' }} />
          </div>
          <div className="relative mt-2 w-full rounded-lg bg-white p-4 text-center text-slate-900 shadow-md @xl:mt-0 @xl:ml-4">
            {inv.qrPayload ? <SvgQrCode value={inv.qrPayload} size={176} label={inv.passCode} /> : <p className="py-10 text-sm font-bold text-rose-700">Invitation annulée</p>}
            <p className="mt-2 font-mono text-xs text-slate-600">{inv.passCode}</p>
            <p className="mt-2 text-sm font-black capitalize">{when(event.eventDate)}</p>
            <p className="text-xs text-slate-700">{place}</p>
            {event.admission === 'paid' && event.entryPriceUSD ? <p className="text-xs font-bold text-slate-700">Entrée : {event.entryPriceUSD.toFixed(2).replace('.', ',')} $ par personne, à régler sur place</p> : event.admission === 'free' ? <p className="text-xs font-bold text-emerald-700">Entrée gratuite</p> : null}
            <p className="mt-2 text-[11px] text-slate-600">{preview ? 'Aperçu : le QR code réel est propre à chaque invité.' : 'Présentez ce QR code à l\'entrée : une seule entrée par invitation.'}</p>
          </div>
        </div>
      </article>
    </div>
  );
};
