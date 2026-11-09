// Page ouverte depuis le lien reçu par e-mail (/verifier?t=…). Un bouton confirme : l'ouverture seule ne valide rien
// (les messageries et antivirus « visitent » les liens).
import React, { useState } from 'react';
import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { api, ApiError } from '../lib/api';

export const VerifyLink: React.FC = () => {
  const t = new URLSearchParams(window.location.search).get('t') || '';
  const [state, setState] = useState<'idle' | 'busy' | 'ok'>('idle');
  const [error, setError] = useState<string | null>(null);
  const go = async () => {
    setState('busy'); setError(null);
    try { await api('POST', '/api/public/verify-link', { t }); setState('ok'); }
    catch (e) { setError(e instanceof ApiError ? e.message : 'Vérification impossible.'); setState('idle'); }
  };
  return (
    <main className="flex min-h-screen items-center justify-center p-4">
      <div className="w-full max-w-md space-y-3 rounded-2xl border-2 border-slate-300 bg-white p-6 text-center shadow-xl">
        {state === 'ok' ? (
          <>
            <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-700" />
            <h1 className="text-lg font-black text-slate-950">Adresse e-mail confirmée</h1>
            <p className="text-sm text-slate-600">Votre compte est vérifié. Vous pouvez continuer sur Ticket Nde Biso.</p>
            <a href="/" className="inline-block rounded-xl border-2 border-slate-900 bg-slate-900 px-5 py-2 text-sm font-bold text-white">Continuer</a>
          </>
        ) : (
          <>
            <ShieldCheck className="mx-auto h-10 w-10 text-emerald-700" />
            <h1 className="text-lg font-black text-slate-950">Confirmer mon adresse e-mail</h1>
            <p className="text-sm text-slate-600">Appuyez sur le bouton pour valider la création de votre compte.</p>
            {error && <p role="alert" className="text-sm font-bold text-rose-800">{error}</p>}
            <button type="button" disabled={state === 'busy' || !t} onClick={go} className="rounded-xl border-2 border-slate-900 bg-slate-900 px-5 py-2 text-sm font-bold text-white disabled:opacity-50">Confirmer</button>
          </>
        )}
      </div>
    </main>
  );
};
