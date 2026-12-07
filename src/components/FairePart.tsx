// Faire-part détaillé (3.0.4) : calendrier, lieux, programme, thème et confirmation, dans l'ambiance choisie.
import React, { useEffect, useRef, useState } from 'react';
import { ambianceOf, imageFilter, mapsUrl, type Faire } from '../lib/faire';
import { useSheet } from '../utils/cssSheet';

export interface FaireEvent { title: string; category: string; eventDate: string; venue: string; city: string; honorees: string[]; imageId?: string | null; organizerName: string; faire?: Faire | null }

const SERIF = 'Georgia, "Times New Roman", serif';
const SCRIPT = '"Brush Script MT", "Segoe Script", "Lucida Handwriting", cursive';
const MONTHS = ['JANVIER', 'FÉVRIER', 'MARS', 'AVRIL', 'MAI', 'JUIN', 'JUILLET', 'AOÛT', 'SEPTEMBRE', 'OCTOBRE', 'NOVEMBRE', 'DÉCEMBRE'];

/** Jour, mois, année et heure d'un instant, à l'heure de Kinshasa. */
function partsKin(iso: string) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  const p = Object.fromEntries(new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Kinshasa', year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).map(x => [x.type, x.value]));
  return { y: Number(p.year), m: Number(p.month) - 1, d: Number(p.day), hh: p.hour, mm: p.minute };
}

const DAYS = ['DIMANCHE', 'LUNDI', 'MARDI', 'MERCREDI', 'JEUDI', 'VENDREDI', 'SAMEDI'];

/** Animations d'apparition (désactivées si l'appareil demande moins de mouvement). */
const CSS = `
@keyframes fpUp{from{opacity:0;transform:translateY(18px)}to{opacity:1;transform:none}}
@keyframes fpBeat{0%,100%{transform:scale(1)}50%{transform:scale(1.22)}}
@keyframes fpDraw{from{stroke-dashoffset:320}to{stroke-dashoffset:0}}
@keyframes fpShine{0%{background-position:-200% 0}100%{background-position:200% 0}}
@keyframes fpTwinkle{0%,100%{opacity:.25;transform:scale(.8)}50%{opacity:1;transform:scale(1.15)}}
.fp-reveal{opacity:0}
.fp-reveal.fp-in{animation:fpUp .8s cubic-bezier(.2,.7,.2,1) both}
.fp-beat{animation:fpBeat 1.4s ease-in-out infinite}
.fp-draw{stroke-dasharray:320;animation:fpDraw 2.2s ease-out .3s both}
.fp-shine{background-size:200% 100%;animation:fpShine 5s linear infinite}
.fp-twinkle{animation:fpTwinkle 2.6s ease-in-out infinite}
@media (prefers-reduced-motion:reduce){.fp-reveal{opacity:1}.fp-reveal.fp-in,.fp-beat,.fp-draw,.fp-shine,.fp-twinkle{animation:none}}
`;

/** Fait apparaître son contenu en douceur quand il entre à l'écran. */
const Reveal: React.FC<{ children: React.ReactNode; delay?: number; className?: string; style?: React.CSSProperties }> = ({ children, delay = 0, className = '', style }) => {
  const ref = useRef<HTMLDivElement>(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') { setOn(true); return; }
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { setOn(true); io.disconnect(); } }, { threshold: 0.12 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`fp-reveal ${on ? 'fp-in' : ''} ${className}`} style={{ animationDelay: `${delay}ms`, ...style }}>{children}</div>;
};

/** Nombre de jours entre aujourd'hui et le jour J (calendrier de Kinshasa). */
function daysUntil(w: { y: number; m: number; d: number }) {
  const now = partsKin(new Date().toISOString());
  if (!now) return null;
  return Math.round((Date.UTC(w.y, w.m, w.d) - Date.UTC(now.y, now.m, now.d)) / 86400000);
}

const icsEsc = (t: string) => t.replace(/\\/g, '\\\\').replace(/[,;]/g, m => `\\${m}`).replace(/\r?\n/g, '\\n');
/** Fichier agenda (.ics) construit uniquement à partir du texte de l'événement. */
function icsHref(title: string, where: string, w: { y: number; m: number; d: number }, hhmm: string) {
  const [hh, mm] = (hhmm || '00:00').split(':');
  const p2 = (n: number | string) => String(n).padStart(2, '0');
  const start = `${w.y}${p2(w.m + 1)}${p2(w.d)}T${p2(hh)}${p2(mm)}00`;
  const end = `${w.y}${p2(w.m + 1)}${p2(w.d)}T${p2(Math.min(23, Number(hh) + 4))}${p2(mm)}00`;
  const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Ticket Nde Biso//FR', 'BEGIN:VEVENT', `UID:${start}-${icsEsc(title).length}@ticketndebiso`, `DTSTAMP:${start}`, `DTSTART;TZID=Africa/Kinshasa:${start}`, `DTEND;TZID=Africa/Kinshasa:${end}`, `SUMMARY:${icsEsc(title)}`, `LOCATION:${icsEsc(where)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  return `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
}

const Corner: React.FC<{ color: string; flip?: string }> = ({ color, flip = '' }) => (
  <svg aria-hidden viewBox="0 0 60 60" className={`absolute h-14 w-14 ${flip}`} fill="none" stroke={color} strokeWidth="1.2" strokeLinecap="round"><path d="M4 56V20C4 11 11 4 20 4h36" /><path d="M12 56V24c0-7 5-12 12-12h32" opacity=".55" /><circle cx="20" cy="20" r="2.2" fill={color} stroke="none" /></svg>
);

const Rule: React.FC<{ color: string }> = ({ color }) => (
  <div aria-hidden className="mx-auto flex w-48 items-center gap-2"><span className="h-px flex-1" style={{ background: color }} /><span className="h-1.5 w-1.5 rotate-45" style={{ background: color }} /><span className="h-px flex-1" style={{ background: color }} /></div>
);

const PlaceBlock: React.FC<{ kicker: string; heading: string; place: NonNullable<Faire['ceremony']>; city: string; fallbackName: string; col: ReturnType<typeof ambianceOf> }> = ({ kicker, heading, place, city, fallbackName, col }) => {
  const maps = mapsUrl(place.place || fallbackName, place.address, city);
  return (
    <section className="px-6 py-8 text-center" style={{ background: col.paper2 }}>
      <Rule color={col.accent} />
      <p className="mt-3 text-[10px] font-bold uppercase tracking-[0.3em]" style={{ color: col.deep }}>{kicker}</p>
      <h3 className="mt-1 break-words text-2xl font-black uppercase" style={{ color: col.deep, fontFamily: SERIF }}>{heading}</h3>
      {(place.label || place.time) && <p className="mt-1 text-xs font-bold uppercase tracking-[0.2em]" style={{ color: col.deep }}>{[place.label, place.time?.replace(':', 'H')].filter(Boolean).join(' · ')}</p>}
      {place.place && <p className="mt-2 break-words text-base font-semibold" style={{ color: col.deep, fontFamily: SERIF }}>{place.place}</p>}
      {(place.address || city) && <p className="mt-1 break-words text-sm" style={{ color: col.deep }}>{[place.address, city].filter(Boolean).join(', ')}</p>}
      {maps && <a href={maps} target="_blank" rel="noopener noreferrer" className="mt-4 inline-block rounded-full px-5 py-2 text-xs font-bold text-white" style={{ background: col.deep }}>Ouvrir dans Maps</a>}
    </section>
  );
};

export const FairePart: React.FC<{ event: FaireEvent; guestName?: string; imageSrc?: string; note?: string }> = ({ event, guestName, imageSrc, note }) => {
  useSheet(CSS); // pas de balise <style> : voir src/utils/cssSheet.ts
  const f = event.faire || {};
  const col = ambianceOf(f.ambiance);
  const when = partsKin(event.eventDate);
  const names = event.honorees.filter(Boolean);
  const initials = names.map(n => n.trim()[0]?.toUpperCase()).filter(Boolean).join('');
  const photo = imageSrc || (event.imageId ? `/api/public/media/${event.imageId}` : '');
  const mariage = event.category === 'Mariage';
  const intro = f.intro || (mariage ? 'Ont le réel plaisir de vous inviter à leur mariage' : `Vous invitent à ${event.title}`);
  // Grille du mois : les jours commencent le dimanche.
  const grid: (number | null)[] = [];
  if (when) {
    const first = new Date(Date.UTC(when.y, when.m, 1)).getUTCDay();
    const count = new Date(Date.UTC(when.y, when.m + 1, 0)).getUTCDate();
    for (let i = 0; i < first; i++) grid.push(null);
    for (let i = 1; i <= count; i++) grid.push(i);
  }
  const days = when ? daysUntil(when) : null;
  const time = f.ceremony?.time ? f.ceremony.time.replace(':', 'H') : when ? `${when.hh}H${when.mm}` : '';
  return (
    <div className="mx-auto w-full max-w-md overflow-hidden rounded-xl shadow-xl ring-1 ring-black/10" style={{ background: `radial-gradient(circle at 20% 0%, ${col.paper2}88, transparent 45%), radial-gradient(circle at 90% 100%, ${col.paper2}88, transparent 40%), ${col.paper}`, color: col.deep, fontFamily: SERIF }} aria-label={`Faire-part : ${event.title}`}>
      {/* En-tête : invité, noms, « Invitation » */}
      <header className="relative px-6 pb-4 pt-10 text-center">
        <Corner color={col.accent} flip="left-3 top-3" /><Corner color={col.accent} flip="right-3 top-3 scale-x-[-1]" />
        <p className="text-lg font-bold">{guestName || (mariage ? 'Mr, Mme, Couple :' : 'Chers invités :')}</p>
        <h2 className="mt-2 break-words text-3xl font-normal uppercase leading-tight tracking-[0.18em]" style={{ textShadow: `0 1px 0 ${col.paper2}` }}>{names.length ? names.join(' & ') : event.title}</h2>
        <div className="mt-2 flex items-center justify-center gap-3"><span className="h-px w-12" style={{ background: col.accent }} /><span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: col.accent }} /><span className="fp-shine bg-clip-text text-4xl" style={{ fontFamily: SCRIPT, color: 'transparent', backgroundImage: `linear-gradient(100deg, ${col.accent} 30%, #fff8 50%, ${col.accent} 70%)`, WebkitBackgroundClip: 'text' }}>Invitation</span><span aria-hidden className="h-1.5 w-1.5 rounded-full" style={{ background: col.accent }} /><span className="h-px w-12" style={{ background: col.accent }} /></div>
      </header>

      {/* Photo en arche + monogramme */}
      <Reveal className="px-8">
        {photo && <img src={photo} alt={names.length ? `À l'honneur : ${names.join(' et ')}` : 'Photo de l\'événement'} className="mx-auto h-72 w-full rounded-t-[999px] border-2 object-cover shadow-lg" style={{ borderColor: col.accent, filter: imageFilter(f) }} />}
        <div className={`mx-auto flex flex-col items-center justify-center rounded-t-[999px] border-2 px-6 pb-6 text-center text-white ${photo ? 'h-40 rounded-t-none border-t-0' : 'h-72 pt-10'}`} style={{ background: `linear-gradient(180deg, ${col.deep}, ${col.deep}dd)`, borderColor: col.accent }}>
          <p className="text-6xl font-bold tracking-wide" aria-hidden>{initials || '♥'}</p>
          {names.length > 0 && <p className="mt-1 text-sm">{names.join(' & ')}</p>}
          <span aria-hidden className="fp-twinkle mt-2 text-sm" style={{ color: col.accent }}>✦ ✧ ✦</span>
        </div>
      </Reveal>

      {/* Calendrier */}
      {when && (
        <Reveal className="mx-8 mt-6">
        <div className="rounded-3xl border p-5 text-white shadow-xl" style={{ background: `linear-gradient(180deg, ${col.deep}, ${col.deep}ee)`, borderColor: col.accent }}>
          <p className="flex items-baseline justify-between"><span className="text-3xl font-black">{MONTHS[when.m]}</span><span className="text-xl font-bold">{when.y}</span></p>
          <div className="mt-3 grid grid-cols-7 gap-y-2 text-center text-xs" role="table" aria-label={`Calendrier de ${MONTHS[when.m].toLowerCase()} ${when.y}`}>
            {['D', 'L', 'M', 'M', 'J', 'V', 'S'].map((x, i) => <span key={i} className="font-bold" style={{ color: col.accent }}>{x}</span>)}
            {grid.map((n, i) => n === null ? <span key={i} /> : n === when.d
              ? <span key={i} className="fp-beat mx-auto flex h-7 w-7 items-center justify-center rounded-full bg-white/25 font-black" aria-label={`Jour de l'événement : ${n}`}>♥</span>
              : <span key={i}>{n}</span>)}
          </div>
          <svg aria-hidden viewBox="0 0 300 30" className="mt-4 h-6 w-full" fill="none" stroke={col.accent} strokeWidth="1.5"><path className="fp-draw" d="M0 18h110l8-14 8 22 8-16 8 8h150" /></svg>
          {time && <p className="mt-2 text-center text-5xl font-black" style={{ color: col.accent }}>{time}</p>}
          <p className="mt-1 text-center text-[11px] font-bold tracking-[0.35em] text-white/80">{DAYS[new Date(Date.UTC(when.y, when.m, when.d)).getUTCDay()]}</p>
          {days !== null && <p className="mx-auto mt-3 w-fit rounded-full border px-4 py-1 text-xs font-bold" style={{ borderColor: col.accent, color: col.accent }}>{days > 1 ? `Dans ${days} jours` : days === 1 ? 'Demain !' : days === 0 ? 'C\'est aujourd\'hui !' : 'Événement passé'}</p>}
          {days !== null && days >= 0 && <a href={icsHref(event.title, [event.venue, event.city].filter(Boolean).join(', '), when, f.ceremony?.time || `${when.hh}:${when.mm}`)} download="invitation.ics" className="mx-auto mt-3 block w-fit rounded-full bg-white px-4 py-2 text-xs font-bold" style={{ color: col.deep }}>Ajouter à mon agenda</a>}
        </div>
        </Reveal>
      )}

      {/* Texte d'invitation */}
      <Reveal className="mx-8 mt-6"><section className="rounded-t-[999px] border px-5 pb-6 pt-14 text-center shadow-md" style={{ background: '#fffdf8', borderColor: col.accent }}>
        {f.families && <p className="text-[10px] font-bold uppercase tracking-[0.3em]">{f.families}</p>}
        <p className="mt-2 break-words text-xl font-black uppercase">{intro}</p>
        {note && <p className="mx-auto mt-3 max-w-xs whitespace-pre-line rounded-lg px-3 py-2 text-base font-bold italic" style={{ background: col.paper2 }}>{note}</p>}
      </section></Reveal>

      {/* Lieux */}
      <Reveal className="mt-6">
        <PlaceBlock col={col} kicker="Le lieu" heading={f.ceremony?.label ? 'Cérémonie' : 'Le lieu de la célébration'} place={{ ...f.ceremony, place: f.ceremony?.place || event.venue }} city={event.city} fallbackName={event.venue} />
        {f.reception && <PlaceBlock col={col} kicker="Deuxième lieu" heading={f.reception.place || 'Lieu de la réception'} place={f.reception} city={event.city} fallbackName={event.venue} />}
        {f.theme && <p className="mx-auto mb-6 w-4/5 rounded-full border px-4 py-2 text-center text-sm" style={{ borderColor: col.deep, background: col.paper2 }}>Thème : {f.theme}</p>}
      </Reveal>

      {/* Programme */}
      {f.program && f.program.length > 0 && (
        <Reveal><section className="px-6 py-8 text-center">
          <h3 className="text-2xl font-black uppercase">Programme</h3>
          <div className="mt-2"><Rule color={col.accent} /></div>
          <ol className="relative mx-auto mt-5 max-w-xs space-y-5 border-l-2 pl-6 text-left" style={{ borderColor: col.accent }}>
            {f.program.map((st, i) => (
              <li key={i} className="relative">
                <span aria-hidden className="absolute -left-[31px] top-1.5 h-3 w-3 rounded-full border-2" style={{ background: col.paper, borderColor: col.accent }} />
                <p className="text-xs font-black tracking-[0.2em]" style={{ color: col.deep}}>{st.time.replace(':', 'H')}</p>
                <p className="break-words text-base">{st.label}</p>
              </li>
            ))}
          </ol>
        </section></Reveal>
      )}

      {/* Confirmation et contact */}
      <footer className="px-6 pb-8 pt-2 text-center">
        <p className="text-lg font-black" style={{ fontFamily: SCRIPT, color: col.deep }}>Cordialement bienvenue !</p>
        <p className="mt-1 text-sm">{f.rsvpNote || 'Merci de confirmer votre présence avant la date limite.'}</p>
        {f.contact && (/^[+\d][\d\s().-]{6,}$/.test(f.contact) ? <a href={`tel:${f.contact.replace(/[^\d+]/g, '')}`} className="mt-3 inline-block rounded-full border px-4 py-2 text-xs font-bold" style={{ borderColor: col.deep }}>Appeler : {f.contact}</a> : <p className="mt-2 break-words text-xs font-bold">Contact : {f.contact}</p>)}
        <p className="mt-3 text-[10px] opacity-70">Organisé par {event.organizerName} · Entrée contrôlée par Ticket Nde Biso</p>
      </footer>
    </div>
  );
};
