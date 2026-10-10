// src/components/ConfirmIdentityModal.tsx — confirmation d'identité avant une action sensible
// (réinitialiser un compte, changer un rôle, restaurer ou télécharger toutes les données, reversement…).
import React, { useEffect, useRef, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { api, ApiError, SESSION_EXPIRED_EVENT } from '../lib/api';

interface Props {
  /** Le compte a-t-il la double authentification ? (sinon seul le mot de passe est demandé) */
  needOtp: boolean;
  onDone: (confirmed: boolean) => void;
}

export const ConfirmIdentityModal: React.FC<Props> = ({ needOtp, onDone }) => {
  const [password, setPassword] = useState('');
  const [otp, setOtp] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const first = useRef<HTMLInputElement>(null);
  useEffect(() => { first.current?.focus(); }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setError(null);
    try {
      await api('POST', '/api/auth/confirm', { password, otp: otp.replace(/\s/g, '') });
      onDone(true);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Erreur inattendue.');
      setOtp('');
      if (err instanceof ApiError && err.status === 401) { onDone(false); window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT)); } // déconnecté après trop d'erreurs
    } finally {
      setBusy(false);
    }
  };

  const input = 'w-full rounded-lg border-2 border-slate-300 px-3 py-2 text-sm focus:border-slate-800 focus:outline-none';
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4" role="dialog" aria-modal="true" aria-labelledby="confirm-title">
      <form onSubmit={submit} className="w-full max-w-sm space-y-3 rounded-2xl border-2 border-slate-300 bg-white p-5 text-xs shadow-xl">
        <div className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-slate-800" />
          <h2 id="confirm-title" className="text-base font-black text-slate-950">Confirmez votre identité</h2>
        </div>
        <p className="text-slate-600">
          Action sensible : saisissez votre mot de passe{needOtp ? ' et le code à 6 chiffres de votre application d\'authentification' : ''}.
          La confirmation reste valable 5 minutes.
        </p>
        <label className="block space-y-1">
          <span className="font-bold text-slate-800">Mot de passe</span>
          <input ref={first} type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} className={input} required />
        </label>
        {needOtp && (
          <label className="block space-y-1">
            <span className="font-bold text-slate-800">Code de double authentification</span>
            <input inputMode="numeric" autoComplete="one-time-code" pattern="[0-9 ]{6,7}" maxLength={7} value={otp} onChange={e => setOtp(e.target.value)} className={`${input} font-mono tracking-widest`} required />
          </label>
        )}
        {error && <p role="alert" className="rounded-lg border-2 border-rose-300 bg-rose-50 px-3 py-2 font-bold text-rose-800">{error}</p>}
        <div className="flex gap-2">
          <button type="button" onClick={() => onDone(false)} className="flex-1 rounded-lg border-2 border-slate-300 py-2 font-bold text-slate-800 hover:bg-slate-50">Annuler</button>
          <button type="submit" disabled={busy} className="flex-1 rounded-lg border-2 border-slate-800 bg-slate-800 py-2 font-bold text-white hover:bg-slate-900 disabled:opacity-60">{busy ? 'Vérification…' : 'Confirmer'}</button>
        </div>
      </form>
    </div>
  );
};
