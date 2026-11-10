// Page ouverte depuis le lien du SMS (/rsvp?c=…&s=…) : l'invité voit son invitation et confirme sa présence
// (au plus tard 3 jours avant l'événement).
import React, { useEffect, useState } from 'react';
import { api } from '../lib/api';
import { InvitationCard, type InvitationData } from './InvitationCard';
import { FairePart } from './FairePart';
import { hasFaire } from '../lib/faire';

const day = (iso: string) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Africa/Kinshasa' });

export const RsvpPage: React.FC = () => {
  const q = new URLSearchParams(window.location.search);
  const qs = `c=${encodeURIComponent(q.get('c') || '')}&s=${encodeURIComponent(q.get('s') || '')}`;
  const [inv, setInv] = useState<InvitationData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<{ invitation: InvitationData }>('GET', `/api/public/rsvp?${qs}`)
      .then(r => { setInv(r.invitation); document.title = `Invitation — ${r.invitation.event.title}`; })
      .catch(e => setError(e.message || 'Invitation introuvable.'));
  }, [qs]);

  const answer = async (a: 'confirmed' | 'declined') => {
    setBusy(true); setError(null);
    try { setInv((await api<{ invitation: InvitationData }>('POST', `/api/public/rsvp?${qs}`, { answer: a })).invitation); }
    catch (e: any) { setError(e.message || 'Réponse impossible.'); }
    finally { setBusy(false); }
  };

  if (error && !inv) return <main className="mx-auto max-w-md p-6 text-center"><p role="alert" className="rounded-2xl border border-rose-300 bg-rose-50 p-4 text-sm font-semibold text-rose-800">{error}</p></main>;
  if (!inv) return <main className="p-10 text-center text-sm text-slate-600">Chargement de votre invitation…</main>;
  const st = inv.rsvp.status;
  const locked = inv.cancelled || inv.status === 'used';
  return (
    <main className="min-h-screen bg-slate-100 px-4 py-6">
      <InvitationCard inv={inv} />
      {hasFaire(inv.event.faire) && <div className="mt-6"><FairePart event={inv.event} guestName={inv.guestName} note={inv.card.note} /></div>}
      {!inv.cancelled && inv.entryWindow && <p className="mx-auto mt-3 max-w-md text-center text-[11px] text-slate-600">Ce QR code est personnel et valable une seule fois, de {new Date(inv.entryWindow.from).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Kinshasa' })} à {new Date(inv.entryWindow.to).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'Africa/Kinshasa' })}. Ne le publiez pas et ne le transférez pas.</p>}
      {!inv.cancelled && <p className="mt-2 text-center"><a className="text-xs font-bold text-emerald-800 underline" href={`/api/public/rsvp/ics?c=${encodeURIComponent(inv.passCode)}&s=${encodeURIComponent(q.get('s') || '')}`}>Ajouter à mon calendrier</a></p>}
      <section className="mx-auto mt-5 w-full max-w-md rounded-2xl bg-white p-4 text-center shadow" aria-live="polite">
        {inv.cancelled ? <p className="text-sm font-bold text-rose-700">Cette invitation a été annulée par l'organisateur.</p>
          : inv.status === 'used' ? <p className="text-sm font-bold text-emerald-700">Entrée déjà enregistrée. Bonne soirée !</p>
          : st === 'confirmed' ? <p className="text-sm font-bold text-emerald-700">✔ Présence confirmée{inv.rsvp.late ? ' (après la date limite)' : ''}. Conservez cette page : le QR code vous sera demandé à l'entrée.</p>
          : st === 'declined' ? <p className="text-sm font-bold text-slate-700">Vous avez indiqué que vous ne viendrez pas. Vous pouvez encore changer d'avis.</p>
          : <p className="text-sm font-semibold text-slate-800">{inv.late ? 'Merci de confirmer votre présence dès que possible.' : `Merci de confirmer votre présence avant le ${day(inv.deadline)}.`}</p>}
        {error && <p role="alert" className="mt-2 text-xs font-semibold text-rose-700">{error}</p>}
        {!locked && (
          <div className="mt-3 flex gap-2">
            <button disabled={busy || st === 'confirmed'} onClick={() => answer('confirmed')} className="flex-1 rounded-xl bg-emerald-600 py-3 text-sm font-black text-white disabled:opacity-50">Je confirme ma présence</button>
            <button disabled={busy || st === 'declined'} onClick={() => answer('declined')} className="flex-1 rounded-xl border-2 border-slate-300 py-3 text-sm font-bold text-slate-700 disabled:opacity-50">Je ne viendrai pas</button>
          </div>
        )}
      </section>
    </main>
  );
};
