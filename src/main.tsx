import { createRoot } from 'react-dom/client';
import { KolaPassApp } from './KolaPassApp.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { PublicTicket } from './components/PublicTicket.tsx';
import { RsvpPage } from './components/RsvpPage.tsx';
import { VerifyLink } from './components/VerifyLink.tsx';
import { PrivacyPolicy } from './components/PrivacyPolicy.tsx';
import { initWatermark } from './lib/watermark.ts';
import { initDisplay } from './lib/display.ts';
import './index.css';

initDisplay();
initWatermark();

// Application Ticket Nde Biso (billetterie & contrôle d'accès) reliée au serveur.
// Les écrans caisse / stock / KolaPay restent dans src/App.tsx, non utilisés pour la phase de test.
createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    {window.location.pathname === '/billet' ? <PublicTicket /> : window.location.pathname === '/rsvp' ? <RsvpPage /> : window.location.pathname === '/verifier' ? <VerifyLink /> : window.location.pathname === '/confidentialite' ? <PrivacyPolicy /> : <KolaPassApp />}
  </ErrorBoundary>
);
