import React, { useEffect, useState } from 'react';
import { SvgQrCode } from './SvgQrCode';
import { formatDateTime } from '../utils/format';

interface TicketView {
  organizationName: string;
  brand?: { brandName: string };
  passCode: string;
  eventTitle: string;
  eventDate: string;
  venue: string;
  tierName: string;
  holderName: string;
  status: 'valid' | 'used' | 'blacklisted' | 'cancelled';
  qrPayload: string;
  checkedInAt: string | null;
  /** 2.9.5 : portique d'entrée imposé (contrôle hors ligne autorisé pour l'événement). */
  entryGate?: string | null;
  /** 2.13.0 : invitation (habillage du modèle, mot de l'organisateur). */
  invitation?: { template: { id: string; name: string; icon: string; title: string; colors: { from: string; to: string; accent: string; text: string } }; guestName: string; seat: number; seats: number; note?: string; hostName?: string };
}

/** Page publique d'un billet (lien envoyé à l'acheteur par WhatsApp, SMS ou e-mail). */
export const PublicTicket: React.FC = () => {
  const [ticket, setTicket] = useState<TicketView | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    fetch(`/api/public/ticket?c=${encodeURIComponent(q.get('c') || '')}&s=${encodeURIComponent(q.get('s') || '')}`)
      .then(async r => {
        if (!r.ok) throw new Error((await r.json().catch(() => null))?.error || 'Billet introuvable.');
        return r.json();
      })
      .then(t => { setTicket(t); document.title = `Billet — ${t.eventTitle}`; })
      .catch(e => setError(e.message || 'Billet introuvable.'));
  }, []);

  const statusLabel: Record<TicketView['status'], [string, string]> = {
    valid: ['Billet valide', 'border-emerald-400 bg-emerald-50 text-emerald-900'],
    used: ['Déjà utilisé', 'border-slate-400 bg-slate-100 text-slate-800'],
    blacklisted: ['Billet bloqué', 'border-rose-400 bg-rose-50 text-rose-900'],
    cancelled: ['Billet annulé', 'border-rose-400 bg-rose-50 text-rose-900'],
  };

  const inv = ticket?.invitation;
  if (inv && ticket) {
    const c = inv.template.colors;
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-100 p-4">
        <article className="w-full max-w-sm overflow-hidden rounded-3xl shadow-xl" aria-label={`Invitation — ${ticket.eventTitle}`}>
          <div className="space-y-2 p-6 text-center" style={{ background: `linear-gradient(135deg, ${c.from}, ${c.to})`, color: c.text }}>
            <p className="text-3xl" aria-hidden="true">{inv.template.icon}</p>
            <p className="text-xs font-bold uppercase tracking-widest" style={{ color: c.accent }}>{inv.template.title}</p>
            <h1 className="text-2xl font-black leading-tight">{ticket.eventTitle}</h1>
            <p className="text-sm opacity-90">{formatDateTime(ticket.eventDate)}</p>
            <p className="text-sm opacity-90">{ticket.venue}</p>
            <p className="pt-2 text-lg font-black" style={{ color: c.accent }}>{inv.guestName}{inv.seats > 1 ? ` — place ${inv.seat} sur ${inv.seats}` : ''}</p>
            {inv.note && <p className="text-sm italic opacity-90">« {inv.note} »</p>}
            {inv.hostName && <p className="text-xs opacity-80">Organisé par {inv.hostName}</p>}
          </div>
          <div className="space-y-3 bg-white p-6 text-center">
            {error && <p role="alert" className="text-sm font-bold text-rose-800">{error}</p>}
            <div className="flex justify-center"><SvgQrCode value={ticket.qrPayload} size={220} /></div>
            <p className="font-mono text-sm font-bold tracking-wider">{ticket.passCode}</p>
            {ticket.entryGate && <p className="rounded-xl border-2 border-sky-400 bg-sky-50 px-3 py-2 text-sm font-black text-sky-900">Entrée obligatoire par : {ticket.entryGate}</p>}
            <p className={`rounded-xl border-2 px-3 py-2 text-sm font-bold ${statusLabel[ticket.status][1]}`}>
              {ticket.status === 'valid' ? 'Invitation valide' : statusLabel[ticket.status][0]}
              {ticket.status === 'used' && ticket.checkedInAt ? ` le ${formatDateTime(ticket.checkedInAt)}` : ''}
            </p>
            <p className="text-[11px] text-slate-500">Invitation personnelle et gratuite. Présentez ce QR code à l'entrée : il n'est valable qu'une seule fois, ne le partagez pas.</p>
            <p className="text-[11px] text-slate-400">Entrée contrôlée par {ticket.brand?.brandName || 'Ticket Nde Biso'}</p>
            <button type="button" onClick={() => window.print()} className="print:hidden rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-bold text-slate-700">Imprimer ou enregistrer en PDF</button>
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-linear-to-b from-sky-50 to-blue-50 p-4">
      <div className="w-full max-w-sm rounded-3xl border-2 border-sky-300 bg-white p-6 shadow-xl text-center space-y-4">
        {error && <p role="alert" className="text-sm font-bold text-rose-800">{error}</p>}
        {!error && !ticket && <p className="text-sm text-slate-500">Chargement du billet…</p>}
        {ticket && (
          <>
            <p className="text-xs font-bold uppercase tracking-wider text-rose-800">{ticket.brand?.brandName || 'Ticket Nde Biso'}</p>
            <h1 className="text-lg font-black text-slate-950">{ticket.eventTitle}</h1>
            <p className="text-xs text-slate-600">{ticket.venue} — {formatDateTime(ticket.eventDate)}</p>
            <div className="flex justify-center">
              <SvgQrCode value={ticket.qrPayload} size={240} />
            </div>
            <p className="font-mono text-sm font-bold tracking-wider">{ticket.passCode}</p>
            <p className="text-sm"><strong>{ticket.holderName}</strong> · {ticket.tierName}</p>
            {ticket.entryGate && <p className="rounded-xl border-2 border-sky-400 bg-sky-50 px-3 py-2 text-sm font-black text-sky-900">Entrée obligatoire par : {ticket.entryGate}</p>}
            <p className={`rounded-xl border-2 px-3 py-2 text-sm font-bold ${statusLabel[ticket.status][1]}`}>
              {statusLabel[ticket.status][0]}
              {ticket.status === 'used' && ticket.checkedInAt ? ` le ${formatDateTime(ticket.checkedInAt)}` : ''}
            </p>
            <p className="text-[11px] text-slate-500">Présentez ce QR code à l'entrée. Il n'est valable qu'une seule fois : ne le partagez pas.</p>
          </>
        )}
      </div>
    </div>
  );
};
