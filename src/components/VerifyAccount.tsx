// Vérification du compte (3.0.0) : lien reçu par e-mail, ou « Vérifier avec Google » (même adresse). Plus de code SMS.
import React, { useEffect, useState } from 'react';
import { Mail, ShieldCheck } from 'lucide-react';
import { api, ApiError, type ServerUser } from '../lib/api';
import { GoogleSignIn } from './GoogleSignIn';

export const VerifyAccount: React.FC<{ user: ServerUser; onUserChange: (u: ServerUser) => void; onLogout: () => void; googleClientId?: string }> = ({ user, onUserChange, onLogout, googleClientId: given }) => {
  const [fetched, setFetched] = useState('');
  useEffect(() => { if (given === undefined) api<{ googleClientId?: string }>('GET', '/api/public/events').then(c => setFetched(c.googleClientId || '')).catch(() => {}); }, [given]);
  const googleClientId = given || fetched;
  const to = user.verifyTo?.email || '';
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const [changing, setChanging] = useState(false);
  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(w => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);
  const needAddress = !to || changing;
  const act = async (fn: () => Promise<{ sentTo: string; retryInS: number }>) => {
    setBusy(true); setError(null); setInfo(null);
    try {
      const r = await fn();
      setInfo(`Lien envoyé à ${r.sentTo}. Ouvrez votre messagerie (pensez aux courriers indésirables).`);
      setWait(r.retryInS || 60); setChanging(false);
      const me = await api<{ user: ServerUser }>('GET', '/api/auth/me');
      onUserChange(me.user);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Envoi impossible.');
      if (e instanceof ApiError && e.data?.retryInS) setWait(e.data.retryInS);
    } finally { setBusy(false); }
  };
  const resend = () => act(() => api('POST', '/api/verify/send', {}));
  const saveEmail = (e: React.FormEvent) => { e.preventDefault(); void act(() => api('POST', '/api/verify/email', { email })); };
  const check = async () => {
    setBusy(true); setError(null);
    try {
      const me = await api<{ user: ServerUser }>('GET', '/api/auth/me');
      if (me.user.mustVerify?.length) setError('Pas encore confirmé : ouvrez le lien reçu par e-mail.');
      onUserChange(me.user);
    } catch (e) { setError(e instanceof ApiError ? e.message : 'Vérification impossible.'); } finally { setBusy(false); }
  };
  return (
    <div className="w-full max-w-md space-y-3 rounded-2xl border-2 border-slate-300 bg-white p-5 shadow-xl">
      <h1 className="flex items-center gap-2 text-base font-black text-slate-950"><ShieldCheck className="h-5 w-5 text-emerald-700" /> Vérifiez votre compte</h1>
      <p className="text-xs text-slate-600">Pour protéger votre compte, confirmez votre adresse e-mail : cliquez sur le lien que nous vous envoyons, ou vérifiez-vous directement avec Google.</p>
      <div className="space-y-2 rounded-xl border-2 border-slate-200 p-3">
        <p className="flex items-center gap-1.5 text-sm font-black text-slate-950"><Mail className="h-4 w-4" /> Votre adresse e-mail</p>
        {needAddress ? (
          <form onSubmit={saveEmail} className="space-y-2">
            <label htmlFor="verify-email" className="sr-only">Adresse e-mail</label>
            <input id="verify-email" type="email" required autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="vous@gmail.com" className="w-full rounded-xl border-2 border-slate-300 px-3 py-2 text-sm focus:border-slate-800 focus:outline-none" />
            <button type="submit" disabled={busy || !email} className="rounded-xl border-2 border-slate-900 bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">Envoyer le lien</button>
          </form>
        ) : (
          <>
            <p className="text-xs text-slate-600">Un lien de confirmation (valable 24 h) a été envoyé à <strong className="font-mono">{to}</strong>.</p>
            <div className="flex flex-wrap items-center gap-2">
              <button type="button" disabled={busy} onClick={check} className="rounded-xl border-2 border-slate-900 bg-slate-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-50">J'ai cliqué sur le lien</button>
              <button type="button" disabled={busy || wait > 0} onClick={resend} className="rounded-xl border-2 border-slate-300 px-3 py-2 text-xs font-bold text-slate-800 disabled:opacity-50">{wait > 0 ? `Renvoyer le lien (${wait} s)` : 'Renvoyer le lien'}</button>
              <button type="button" disabled={busy} onClick={() => setChanging(true)} className="text-xs font-bold text-slate-600 underline">Mauvaise adresse ?</button>
            </div>
          </>
        )}
        {error && <p role="alert" className="text-xs font-bold text-rose-800">{error}</p>}
        {info && <p className="text-xs font-bold text-emerald-800">{info}</p>}
      </div>
      {googleClientId && (
        <div className="space-y-1 text-center">
          <p className="text-[11px] text-slate-500">ou, plus rapide, avec le compte Google qui porte la même adresse :</p>
          <GoogleSignIn verify clientId={googleClientId} needConsent={false} onDone={onUserChange} />
        </div>
      )}
      <button type="button" onClick={onLogout} className="w-full rounded-lg border-2 border-rose-400 py-1.5 text-xs font-bold text-rose-800 hover:bg-rose-50">Se déconnecter</button>
    </div>
  );
};
