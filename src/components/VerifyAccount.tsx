// Vérification du compte : code à 6 chiffres reçu par SMS (téléphone) et, pour les organisateurs, par e-mail.
import React, { useEffect, useState } from 'react';
import { Mail, ShieldCheck, Smartphone } from 'lucide-react';
import { api, ApiError, type ServerUser } from '../lib/api';

type Channel = 'phone' | 'email';
const LABEL: Record<Channel, { title: string; how: string; icon: React.ReactNode }> = {
  phone: { title: 'Votre numéro de téléphone', how: 'par SMS', icon: <Smartphone className="h-4 w-4" /> },
  email: { title: 'Votre adresse e-mail', how: 'par e-mail', icon: <Mail className="h-4 w-4" /> },
};

const ChannelBox: React.FC<{ user: ServerUser; channel: Channel; onUserChange: (u: ServerUser) => void }> = ({ user, channel, onUserChange }) => {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(w => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  const to = user.verifyTo?.[channel] || '';
  const resend = async () => {
    setBusy(true); setError(null); setInfo(null);
    try {
      const r = await api<{ sentTo: string; retryInS: number }>('POST', '/api/verify/send', { channel });
      setInfo(`Nouveau code envoyé à ${r.sentTo}.`);
      setWait(r.retryInS || 60);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Envoi impossible.');
      if (e instanceof ApiError && e.data?.retryInS) setWait(e.data.retryInS);
    } finally { setBusy(false); }
  };
  const confirm = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      const r = await api<{ user: ServerUser }>('POST', '/api/verify/confirm', { channel, code });
      onUserChange(r.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Vérification impossible.');
    } finally { setBusy(false); }
  };
  const id = `verify-${channel}`;
  return (
    <form onSubmit={confirm} className="space-y-2 rounded-xl border-2 border-slate-200 p-3">
      <p className="flex items-center gap-1.5 text-sm font-black text-slate-950">{LABEL[channel].icon} {LABEL[channel].title}</p>
      <p className="text-xs text-slate-600">Saisissez le code à 6 chiffres envoyé {LABEL[channel].how}{to ? <> à <strong className="font-mono">{to}</strong></> : null}. Il est valable 10 minutes.</p>
      <label htmlFor={id} className="sr-only">Code reçu {LABEL[channel].how}</label>
      <input id={id} inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code}
        onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
        className="w-full rounded-xl border-2 border-slate-300 px-3 py-2 text-center font-mono text-xl tracking-[0.4em] focus:border-slate-800 focus:outline-none" placeholder="••••••" />
      {error && <p role="alert" className="text-xs font-bold text-rose-800">{error}</p>}
      {info && <p className="text-xs font-bold text-emerald-800">{info}</p>}
      <div className="flex flex-wrap items-center gap-2">
        <button type="submit" disabled={busy || code.length !== 6} className="rounded-xl border-2 border-slate-900 bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">Valider</button>
        <button type="button" disabled={busy || wait > 0} onClick={resend} className="rounded-xl border-2 border-slate-300 px-3 py-2 text-xs font-bold text-slate-800 disabled:opacity-50">
          {wait > 0 ? `Renvoyer le code (${wait} s)` : 'Renvoyer le code'}
        </button>
      </div>
    </form>
  );
};

/** Carte de vérification : une case par vérification restante (téléphone, puis e-mail). */
export const VerifyAccount: React.FC<{ user: ServerUser; onUserChange: (u: ServerUser) => void; onLogout: () => void }> = ({ user, onUserChange, onLogout }) => {
  const channels = (user.mustVerify || []) as Channel[];
  return (
    <div className="w-full max-w-md space-y-3 rounded-2xl border-2 border-slate-300 bg-white p-5 shadow-xl">
      <h1 className="flex items-center gap-2 text-base font-black text-slate-950"><ShieldCheck className="h-5 w-5 text-emerald-700" /> Vérifiez votre compte</h1>
      <p className="text-xs text-slate-600">
        {user.role === 'organizer'
          ? 'Pour protéger les acheteurs et vos reversements, confirmez votre numéro de téléphone et votre adresse e-mail avant de continuer.'
          : 'Pour sécuriser vos achats et vos billets, confirmez votre numéro de téléphone avant de continuer.'}
      </p>
      {channels.map(c => <ChannelBox key={c} user={user} channel={c} onUserChange={onUserChange} />)}
      <p className="text-[11px] text-slate-500">Rien reçu après quelques minutes ? Vérifiez le numéro ou l'adresse, puis « Renvoyer le code ». Toujours rien : contactez-nous (« Nous contacter »).</p>
      <button type="button" onClick={onLogout} className="w-full rounded-lg border-2 border-rose-400 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-50">Se déconnecter</button>
    </div>
  );
};
