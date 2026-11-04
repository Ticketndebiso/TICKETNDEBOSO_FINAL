import { createRoot } from 'react-dom/client';
import { KolaPassApp } from './KolaPassApp.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { PublicTicket } from './components/PublicTicket.tsx';
import { RsvpPage } from './components/RsvpPage.tsx';
import { PrivacyPolicy } from './components/PrivacyPolicy.tsx';
import './index.css';

// Application Ticket Nde Biso (billetterie & contrôle d'accès) reliée au serveur.
// Les écrans caisse / stock / KolaPay restent dans src/App.tsx, non utilisés pour la phase de test.
createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    {window.location.pathname === '/billet' ? <PublicTicket /> : window.location.pathname === '/rsvp' ? <RsvpPage /> : window.location.pathname === '/confidentialite' ? <PrivacyPolicy /> : <KolaPassApp />}
  </ErrorBoundary>
);
