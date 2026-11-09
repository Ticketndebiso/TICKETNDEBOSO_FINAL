// Connexion / inscription avec un compte Google (facultatif : visible seulement si GOOGLE_CLIENT_ID est défini sur le serveur).
// Le serveur vérifie lui-même le jeton auprès de Google : le navigateur n'est jamais cru sur parole.
import React, { useEffect, useRef, useState } from 'react';
import { api, ApiError, type ServerUser } from '../lib/api';

declare global { interface Window { google?: any } }

export const GoogleSignIn: React.FC<{ clientId?: string; needConsent: boolean; onDone: (u: ServerUser) => void; verify?: boolean }> = ({ clientId, needConsent, onDone, verify }) => {
  const box = useRef<HTMLDivElement>(null);
  const consent = useRef(false);
  const [accepted, setAccepted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  consent.current = accepted || !needConsent;

  useEffect(() => {
    if (!clientId) return;
    const init = () => {
      if (!window.google?.accounts?.id || !box.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (r: { credential: string }) => {
          setError(null);
          try { onDone((await api<{ user: ServerUser }>('POST', verify ? '/api/verify/google' : '/api/public/google', verify ? { credential: r.credential } : { credential: r.credential, acceptPrivacy: consent.current })).user); }
          catch (e) { setError(e instanceof ApiError ? e.message : 'Connexion Google impossible.'); }
        },
      });
      window.google.accounts.id.renderButton(box.current, { theme: 'outline', size: 'large', text: verify ? 'signin_with' : 'continue_with', locale: 'fr', width: 280 });
    };
    if (window.google?.accounts?.id) { init(); return; }
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = init;
    document.head.appendChild(s);
  }, [clientId, onDone, verify]);

  if (!clientId) return null;
  return (
    <div className={verify ? 'space-y-2 text-center' : 'mb-4 space-y-2 text-center'}>
      {needConsent && !verify && <label className="flex items-start gap-2 text-left text-[11px] text-slate-600"><input type="checkbox" checked={accepted} onChange={e => setAccepted(e.target.checked)} className="mt-0.5" /> J'ai lu et j'accepte la <a href="/confidentialite" target="_blank" rel="noreferrer" className="underline">politique de confidentialité</a> (pour créer un compte avec Google).</label>}
      <div ref={box} className="flex justify-center" />
      {error && <p role="alert" className="text-xs font-semibold text-rose-700">{error}</p>}
      {!verify && <p className="text-[11px] text-slate-500">ou avec votre e-mail et votre téléphone :</p>}
    </div>
  );
};
