// Carte d'invitation numérique (2.13.0) : les cinq éléments de l'invitation d'un hôte.
//   1. intitulé  2. organisateur  3. texte « vous êtes invité(e) » suivi du nom de l'invité
//   4. photo de la ou des personnes à l'honneur  5. QR code et date de l'événement
import React from 'react';
import { SvgQrCode } from './SvgQrCode';

export interface InvitationData {
  guestName: string;
  group: string | null;
  status: string;
  rsvp: { status: 'pending' | 'confirmed' | 'declined'; at?: string; late?: boolean };
  deadline: string;
  late: boolean;
  cancelled: boolean;
  event: { title: string; category: string; eventDate: string; venue: string; city: string; organizerName: string; honorees: string[]; imageId: string | null };
  card: { template: { id: string; name: string; icon: string; title: string; colors: { from: string; to: string; accent: string; text: string } }; confirmation: string };
  qrPayload: string | null;
  passCode: string;
}

const when = (iso: string) => new Date(iso).toLocaleString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Kinshasa' });

export const InvitationCard: React.FC<{ inv: Pick<InvitationData, 'guestName' | 'group' | 'event' | 'card' | 'qrPayload' | 'passCode'>; preview?: boolean }> = ({ inv, preview }) => {
  const c = inv.card.template.colors;
  const { event } = inv;
  return (
    <article className="mx-auto w-full max-w-md overflow-hidden rounded-3xl shadow-xl" style={{ background: `linear-gradient(160deg, ${c.from}, ${c.to})`, color: c.text }} aria-label={`Invitation : ${event.title}`}>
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
      </div>
      {/* 5. QR code et date */}
      <div className="mx-4 mb-4 rounded-2xl bg-white p-4 text-center text-slate-900">
        {inv.qrPayload ? <SvgQrCode value={inv.qrPayload} size={176} label={inv.passCode} /> : <p className="py-10 text-sm font-bold text-rose-700">Invitation annulée</p>}
        <p className="mt-2 font-mono text-xs text-slate-500">{inv.passCode}</p>
        <p className="mt-2 text-sm font-black capitalize">{when(event.eventDate)}</p>
        <p className="text-xs text-slate-600">{[event.venue, event.city].filter(Boolean).join(', ')}</p>
        <p className="mt-2 text-[11px] text-slate-500">{preview ? 'Aperçu : le QR code réel est propre à chaque invité.' : 'Présentez ce QR code à l\'entrée : une seule entrée par invitation.'}</p>
      </div>
      <p className="pb-3 text-center text-[10px] opacity-70">Entrée contrôlée par Ticket Nde Biso</p>
    </article>
  );
};
