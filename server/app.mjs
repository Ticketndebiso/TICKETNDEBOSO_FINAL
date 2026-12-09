// server/app.mjs — API HTTP Ticket Nde Biso (sans dépendance externe : module http de Node).
import { randomHex } from './random.mjs';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { buildExport, exportsFor, toCsv, toXlsx, DATASETS } from './exports.mjs';
import { antivirusFromEnv } from './antivirus.mjs';
import { createLimitStore } from './limits.mjs';
import { createPiecesVault, addPieceRecord, listPieces, pieceForReading, reviewPiece, removePieceRecord, purgePieces, detectPieceType, safePieceName, sealBuffer, openBuffer, PIECE_KINDS, MAX_PIECE_BYTES, MAX_PIECES_PER_ACCOUNT } from './pieces.mjs';
import zlib from 'node:zlib';
import {
  verifyPassSignature, newTotpSecret, otpauthUri, verifyTotp,
  LOCK_MINUTES, MAX_FAILED_ATTEMPTS, SESSION_IDLE_MS, SESSION_MAX_MS,
  burnTime, encryptBuffer, hasDataKey, hashPassword, hashToken, needsRehash, newToken, passwordProblem, safeEqual, sealSecret, temporaryPassword, verifyPassword, ServerBusyError,
} from './auth.mjs';
import {
  CLIENT, HttpError, PRIVACY_VERSION, ROLES, agentPassView, anonymizeClient, applyRetention, autoCloseAtOf, autoCloseEvents, retentionDue, exportPersonalData, audit, brandOf, canManageEvent, canViewEventDetails, createEvent, createOrder, decidePayout, expireOrders, failOrder,
  generateBatch, scanSummary, issueOrder, newId, orderView, publicCatalog, publicUser, requestPayout,
  cancelEvent, cancelInvitation, createInvitations, setInvitationsTab, INVITATION_TEMPLATES, invitationCardOf, entryGateOf, markRefunded, markSaleRefunded, refundOrder, scan, sellPasses, setPassBlacklist, setPublishFee, stateFor, syncOfflineScans, updateEvent, updateSettings,
  CONTACT_TOPICS, plansOf, acceptDocuments, createContactMessage, decideEvent, decideOrganizer, documentTextsOf, onboardingOf, organizerStatusOf,
  setBrandLogo, eventDossier, setMomoAccounts, decideMomoChange, reconciliationCsv, reconcileStatement, setEventImage, setMessageHandled, chatStart, chatVisitorPost, chatVisitorPoll, chatAdminList, chatAdminReply, chatAdminSet, chatTake, chatRelease, chatReleaseAllOf, chatExportBundle, chatExportRows, chatImport, CHAT_CSV_HEADERS, SUPPORT_ROLE, SUPPORT_LABEL, setPayoutInfo, updateDocuments, verifyPayoutInfo,
  TEAM_ROLES, TEAM_LABEL, amendPayout, closeEvent, setObjectives, signalEventEnd, isTeam, isTeamMemberActive, maskAccount, recordCashDeposit, recordCommissionTransfer, requireTeam, teamMemberInput,
} from './kolapass.mjs';
import { PaymentError, callbackTokenValid, createPaymentProvider, normalizePhone } from './payments.mjs';
import { BackupError, validBackupData } from './backups.mjs';
import { StoreUnavailableError } from './store-core.mjs';
import { canTakeOver, checkCode, issueCode, markVerified, maskedDestination, messageFor, pendingChannels, sendFailed, verifyWithGoogle } from './verification.mjs';
import { createScanHub } from './flux-scan.mjs';
import { createVisitCounter } from './visits.mjs';
import { HOST_TEMPLATES, templateView, hostByToken, rotateHostLink, startGuestHost, regenerateQr, rsvpIcs, pendingManageSms, markManageSms, requestManageLink, purgeAbandonedGuests, invitationRevenue, invitationRevenueCsv } from './hotes.mjs';
import { invitationPricing } from './invitation-pricing.mjs';
import { blockReason, robotsTxt, robotsHeader } from './anti-copie.mjs';
import { withdrawKyc, revokeKyc, kycOwnView, kycDecisionSms, KYC_CHECKS, saveHostDesign, removeHostDesign, DESIGN_PATTERNS, DESIGN_FONTS, DESIGN_ICONS, updateHostEvent, cancelHostEvent, closeHostEvent, deleteHostEvent, resendInvitation, remindPending, editInvitation, cancelInviteOrder, hostOrdersView, submitKyc, kycQueue, decideKyc, kycDocument, kycStatusOf, createHostEvent, hostEventsView, createInviteOrder, hostDashboard, hostDashboardCsv, cancelHostInvitation, rsvpView, rsvpAnswer, pendingInviteSms, markInviteSms, HOST_CATEGORIES, INVITATION_PRICE_USD, KYC_ID_TYPES, MAX_INVITES_PER_ORDER, RSVP_DEADLINE_DAYS } from './hotes.mjs';
import { auditActions, auditCsv, searchAudit, verifyAudit, withAuditContext } from './audit.mjs';
import { FilterError } from './filters.mjs';
import { archiveOverview, buildArchive, commitArchive, readArchiveFile, restoreArchive, writeArchiveFile } from './archives.mjs';

const COOKIE = 'kp_session';
// Version de l'application : source unique = package.json (affichée par /api/health pour la supervision).
const APP_VERSION = (() => { try { return JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version || ''; } catch { return ''; } })();
// Au-delà de ce nombre d'échecs sur un même compte (toutes adresses confondues), les essais sur ce compte
// sont RALENTIS (un essai toutes les ACCOUNT_SLOW_MS) au lieu d'être bloqués : une attaque répartie sur
// plusieurs adresses ne peut plus empêcher le vrai titulaire de se connecter, et reste très lente.
const ACCOUNT_LOCK_THRESHOLD = 25;
const ACCOUNT_SLOW_MS = 10_000;
// Échecs de connexion par adresse IP avant blocage de 15 minutes (une connexion réussie ne les efface pas).
const IP_FAIL_LIMIT = 30;
// Confirmation d'identité (mot de passe + code 2FA) valable pour les actions sensibles pendant ce délai.
const CONFIRM_TTL_MS = 5 * 60_000;
const MAX_BODY = 2 * 1024 * 1024;

const SERVER_TIMING = process.env.TNB_SERVER_TIMING === '1';
const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=(self), payment=(), usb=(), serial=(), bluetooth=(), browsing-topics=()',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'X-Permitted-Cross-Domain-Policies': 'none',
  'Origin-Agent-Cluster': '?1',
};
const GOOGLE_ON = !!process.env.GOOGLE_CLIENT_ID;
// Connexion Google (facultative) : n'ouvre la CSP qu'aux adresses de Google Identity Services, et seulement si GOOGLE_CLIENT_ID est défini.
// 3.10.93 : plus de « style-src \'unsafe-inline\' » en exploitation. Les balises <style> écrites dans la page sont refusées
// (style-src-elem) ; les styles posés par le code de l'application (CSSOM, adoptedStyleSheets) et les attributs style="…" de React
// restent permis (style-src-attr). Seul le mode développement (Vite, qui injecte des balises <style>) garde l'ancienne règle.
const cspFor = dev => {
  const sheets = `'self'${dev ? " 'unsafe-inline'" : ''} https://fonts.googleapis.com${GOOGLE_ON ? ' https://accounts.google.com/gsi/style' : ''}`;
  return `default-src 'self'; object-src 'none'; script-src 'self'${GOOGLE_ON ? ' https://accounts.google.com/gsi/client' : ''}; style-src ${sheets}; style-src-elem ${sheets}; style-src-attr 'unsafe-inline'; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' blob:; connect-src 'self'${GOOGLE_ON ? ' https://accounts.google.com/gsi/' : ''}; ${GOOGLE_ON ? "frame-src https://accounts.google.com/gsi/; " : ''}frame-ancestors 'none'; base-uri 'self'; form-action 'self'`;
};

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json',
};

export function createApp({ store, setupCode, distDir, secureCookies = false, trustProxy = false, trustProxyHops = 1, devMiddleware = null, payment = createPaymentProvider(), backups = null, require2fa = false, notifier = null, partners = null, googleVerify = null, baseUrl = process.env.PUBLIC_URL || '', stateThrottle = {}, piecesDir = null, antivirus = antivirusFromEnv(), captcha = null, limitsFile = null }) {
  // Pièces justificatives chiffrées (3.10.93) : dossier du volume de données ; en essai (tests), dossier temporaire.
  const vault = createPiecesVault(piecesDir || path.join(os.tmpdir(), `tnb-pieces-${process.pid}`));
  // Vérification des comptes inscrits en ligne (téléphone des clients ; téléphone et e-mail des organisateurs).
  const verificationOn = !!notifier && notifier.mode !== 'off';
  const mustVerify = u => (verificationOn ? pendingChannels(u) : []);
  // Double authentification obligatoire (réglage d'administration, ou REQUIRE_2FA=true au démarrage)
  // pour les comptes qui voient des données personnelles et de l'argent : administrateurs et organisateurs.
  const needs2fa = u => !!u && ['admin', 'organizer', SUPPORT_ROLE, ...TEAM_ROLES].includes(u.role) && !u.totpEnabled
    && (require2fa || store.read().settings.require2fa === true);
  // Organisateur : contrat + partenariat acceptés et coordonnées de transfert renseignées avant toute opération.
  const needsOnboarding = u => !!onboardingOf(store.read(), u) && !onboardingOf(store.read(), u).done;
  const selfView = u => ({
    ...publicUser(u), mustSetup2fa: needs2fa(u),
    mustVerify: mustVerify(u),
    ...(mustVerify(u).length ? { verifyTo: Object.fromEntries(mustVerify(u).map(c => [c, maskedDestination(u, c)])) } : {}),
    ...(u.role === 'organizer' ? { organizerStatus: organizerStatusOf(u), onboarding: onboardingOf(store.read(), u), mustOnboard: needsOnboarding(u) } : {}),
  });
  // Tentatives de connexion par adresse IP (limite anti-force brute).
  const ipAttempts = new Map();
  // Échecs de connexion par (identifiant, adresse IP) : verrou local qui ne bloque pas le titulaire ailleurs.
  const loginFails = new Map();
  // Échecs par identifiant, toutes adresses confondues (comptes existants ou non : pas d'énumération).
  const accountFails = new Map();
  // Inscriptions de clients par adresse IP (anti-création de comptes en masse).
  const ipSignups = new Map();
  const chatRate = new Map();
  const exportRate = new Map(); // exports par utilisateur (10 par minute au plus)
  // Conseillers « en ligne » : dernier relevé de leur écran Discussions (en mémoire, jamais écrit dans la base). Affiché au visiteur.
  const supportSeen = new Map();
  const supportOnline = () => { const now = Date.now(); let n = 0; for (const [id, t] of supportSeen) { if (now - t > 30_000) supportSeen.delete(id); else n++; } return n; };
  // Limitation de débit par adresse IP (anti-saturation) : fenêtres d'une minute.
  const ipRate = new Map();
  const RATE = { api: 1200, sensitive: 40, callback: 6000 }; // 2.12.0 : les retours de l'agrégateur ont leur propre plafond (un pic de ventes ne les bloque plus, ni ne bloque les autres requêtes) // un portique entier derrière une même box reste sous 1 200/min
  function rateLimited(req, kind) {
    const ip = clientIp(req);
    // Le serveur lui-même (supervision, tests) : seulement une vraie connexion locale SANS en-tête de proxy.
    // Une adresse « 127.0.0.1 » annoncée dans X-Forwarded-For / X-Real-IP n'exempte jamais de la limite.
    const loopback = a => a === '127.0.0.1' || a === '::1' || a === '::ffff:127.0.0.1';
    if (loopback(ip) && loopback(String(req.socket.remoteAddress || '')) && !req.headers['x-forwarded-for'] && !req.headers['x-real-ip']) return false;
    const key = `${kind}|${ip}`;
    const now = Date.now();
    let e = ipRate.get(key);
    if (!e || now - e.t > 60_000) { e = { n: 0, t: now }; ipRate.set(key, e); }
    e.n++;
    return e.n > RATE[kind];
  }
  // Compteur de visiteurs du site public (jour, semaine, mois) : aucune donnée personnelle conservée.
  const visits = createVisitCounter(store);
  const lastCheck = new Map();
  const stateCache = new Map();
  // 3.10.93 : très gros états (plus de 6 Mo de JSON, soit environ 12 000 billets) — la reconstruction bloque le serveur
  // (155 ms à 20 000 billets, 0,9 s à 100 000). Les rafraîchissements AUTOMATIQUES (?since=) réutilisent alors la vue
  // calculée il y a moins de 4 s ; une demande explicite (sans ?since=, après une action de l'utilisateur) reste toujours à jour.
  const BIG_STATE_BYTES = stateThrottle.bytes ?? 6 * 1048576, BIG_STATE_MS = stateThrottle.ms ?? 4000;
  const summaryCache = new Map();
  // 3.10.93 : flux temps réel des entrées entre portiques.
  const scanHub = createScanHub();
  // TNB_SCAN_DURABILITY=fast : le scan est confirmé dès qu'il est en mémoire (voir store.write { early }) ; par défaut : après l'enregistrement sur disque / MySQL.
  const SCAN_EARLY_ACK = process.env.TNB_SCAN_DURABILITY === 'fast';
  let checksInFlight = 0;

  /**
   * Interroge la passerelle et applique le résultat (billets émis si payé). Jamais sur la foi d'un callback.
   * `force` : retour de FlexPay (délai réduit à 1 s) ; `manual` : vérification demandée par le personnel (sans limite d'âge).
   */
  // 3.0.1 : file d'attente des rappels FlexPay. Avant, un rappel arrivé alors que les 3 créneaux étaient occupés était
  // abandonné (rattrapé seulement par le balayage de fond, 30 s plus tard) : lors d'un pic de paiements, des clients
  // attendaient leur billet. Désormais chaque rappel valide est mis en file et traité 3 par 3.
  const callbackQueue = new Set();
  let callbackDraining = false;
  async function drainCallbacks() {
    if (callbackDraining) return;
    callbackDraining = true;
    try {
      while (callbackQueue.size) {
        const batch = [...callbackQueue].slice(0, 3);
        for (const id of batch) callbackQueue.delete(id);
        await Promise.all(batch.map(id => refreshOrder(id, { force: true }).catch(() => {})));
        await new Promise(r => setTimeout(r, 0));
      }
    } finally { callbackDraining = false; }
  }
  async function refreshOrder(id, { force = false, manual = false } = {}) {
    const o = store.read().orders?.find(x => x.id === id);
    // 2.10.0 : une commande d'abord déclarée « échouée » peut être payée ensuite (opérateur en retard) : revérifiée
    // sur demande du personnel ou au retour de la passerelle, pendant 7 jours.
    const recheckFailed = (manual || force) && o?.status === 'failed' && Date.now() - Date.parse(o.createdAt) < 7 * 86400_000;
    if (!o || o.provider !== payment.name || !(['pending', 'expired'].includes(o.status) || recheckFailed)) return o;
    if (!manual && o.status === 'expired' && Date.now() - Date.parse(o.expiresAt) > 24 * 3600_000) return o;
    const last = lastCheck.get(id) || 0;
    if (Date.now() - last < (force || manual ? 1000 : 4000)) return o;
    // 2.12.0 : les vérifications déclenchées par un rappel n'occupent que 3 des 5 créneaux ; les 2 autres restent au balayage de fond et aux clients.
    if (checksInFlight >= (force && !manual ? 3 : 5)) return o;
    lastCheck.set(id, Date.now());
    let outcome = 'pending';
    let adopted = null;
    checksInFlight++;
    try {
      // Numéro connu ; sinon, numéros candidats reçus par le retour de FlexPay (vérifiés un par un).
      const probes = o.providerOrderNumber ? [null] : (o.providerCandidates || []).slice(-3);
      if (!probes.length) probes.push(null);
      for (const c of probes) {
        outcome = await payment.check(c ? { ...o, providerOrderNumber: c } : o);
        if (outcome !== 'pending') { adopted = c; break; }
      }
    } catch (e) { console.error(`Vérification du paiement ${o.reference} impossible :`, e.message); return o; } finally { checksInFlight--; }
    if (outcome === 'pending' || (outcome === 'failed' && o.status === 'failed')) return o;
    return store.write(d => {
      const x = d.orders.find(y => y.id === id);
      if (!x || !(['pending', 'expired'].includes(x.status) || (recheckFailed && x.status === 'failed'))) return x;
      if (adopted && !x.providerOrderNumber) { x.providerOrderNumber = adopted; x.providerCandidates = undefined; }
      if (outcome === 'mismatch') return refundOrder(d, x, 'Paiement reçu avec un montant ou une devise différents de la commande : à rembourser au client.');
      if (outcome === 'paid' && x.status === 'failed') x.status = 'expired'; // billets émis si des places restent, sinon « à rembourser »
      return outcome === 'paid' ? issueOrder(d, x, `Confirmé par ${payment.label}${recheckFailed ? ' (après un premier refus)' : ''}`) : failOrder(d, x, 'Paiement refusé ou annulé.');
    });
  }

  // ----- Invitations des hôtes : SMS (invitation payée, rappel) et connexion Google -----
  const smsBase = String(baseUrl || '').replace(/\/$/, '');
  let smsBusy = false;
  async function dispatchInviteSms() {
    if (smsBusy || !notifier?.sms || notifier.mode === 'off') return;
    smsBusy = true;
    try {
      for (const j of pendingInviteSms(store.read(), smsBase)) {
        let ok = true;
        try { await notifier.sms(j.phone, j.text); } catch (e) { ok = false; console.error('SMS invitation non envoyé :', String(e.message || e).slice(0, 100)); }
        await store.write(d => markInviteSms(d, j.passId, j.kind, ok));
      }
      for (const j of pendingManageSms(store.read(), smsBase)) {
        let ok = true;
        try { await notifier.sms(j.phone, j.text); } catch (e) { ok = false; console.error('SMS lien de gestion non envoyé :', String(e.message || e).slice(0, 100)); }
        await store.write(d => markManageSms(d, j.userId, ok));
      }
    } finally { smsBusy = false; }
  }
  const verifyGoogle = googleVerify || (async credential => {
    const cid = process.env.GOOGLE_CLIENT_ID;
    if (!cid) throw new HttpError(503, 'Connexion Google non configurée (GOOGLE_CLIENT_ID absent).');
    const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, { signal: AbortSignal.timeout(8000) }).catch(() => null);
    if (!r?.ok) throw new HttpError(401, 'Jeton Google refusé.');
    const j = await r.json();
    if (j.aud !== cid || !['accounts.google.com', 'https://accounts.google.com'].includes(j.iss) || String(j.email_verified) !== 'true' || Number(j.exp) * 1000 < Date.now() || !j.sub || !j.email) throw new HttpError(401, 'Jeton Google invalide.');
    return { sub: String(j.sub), email: String(j.email).toLowerCase(), name: String(j.name || j.email) };
  });

  // Démarre le paiement Mobile Money d'une commande en attente (billets ou invitations).
  async function startPayment(order) {
    let started;
    try {
      started = await payment.initiate(order);
    } catch (e) {
      if (e instanceof PaymentError) {
        await store.write(d => { failOrder(d, d.orders.find(x => x.id === order.id), e.message); });
        throw new HttpError(502, e.message);
      }
      console.error(`Paiement ${order.reference} : réponse de la passerelle non reçue :`, e.message);
      started = { providerOrderNumber: null, action: { type: 'wait', message: 'La passerelle de paiement ne répond pas clairement. Si vous recevez une demande de paiement sur votre téléphone, validez-la : vos billets apparaîtront dès sa confirmation. Sinon, la commande expirera sans aucun débit.' } };
      await store.write(d => { const x = d.orders.find(y => y.id === order.id); if (x) x.gatewayUncertain = true; });
    }
    return store.write(d => {
      const x = d.orders.find(y => y.id === order.id);
      Object.assign(x, { providerOrderNumber: started.providerOrderNumber, paymentAction: started.action });
      return x;
    });
  }

  // Tâche de fond : expiration des réservations + vérification des paiements dont le retour s'est perdu.
  let sweeping = false;
  const lastChecked = new Map(); // commande → dernière vérification auprès du prestataire de paiement
  let lastRetention = 0;
  const sweeper = setInterval(async () => {
    if (sweeping) return;
    sweeping = true;
    try {
      const db = store.read();
      const now = Date.now();
      if (visits.hasPending()) await visits.flush().catch(() => {});
      for (const m of [lastCheck, ipSignups, ipAttempts, ipRate, chatRate, exportRate]) for (const [k, v] of m) if (now - (typeof v === 'number' ? v : v.t) > 3600_000) m.delete(k);
      // Toutes les 5 min environ : l'activité des sessions est recopiée dans la base (survit à un redémarrage).
      if (seen.size && Math.floor(now / 30_000) % 10 === 0) {
        await store.quiet(d => { for (const s of d.sessions) { const t = seen.get(s.tokenHash); if (t && t > (s.lastSeen || 0)) s.lastSeen = t; } });
        for (const [k, t] of seen) if (now - t > SESSION_IDLE_MS) seen.delete(k);
      }
      for (const [k, v] of loginFails) if (v.until < now && now - (v.t || 0) > 3600_000) loginFails.delete(k);
      for (const [k, v] of accountFails) if (now - v.t > 3600_000) accountFails.delete(k);
      if (confirmFails.size > 10_000) confirmFails.clear();
      if ((db.orders || []).some(o => o.status === 'pending' && Date.parse(o.expiresAt) <= now)) await store.write(d => { expireOrders(d, now); });
      // Une fois par heure : durée de conservation des données personnelles (Administration → Paramètres).
      if (now - lastRetention > 3600_000) {
        lastRetention = now;
        await store.write(d => { purgeAbandonedGuests(d, now); }).catch(() => {});
        if (db.users.length && retentionDue(db, now)) await store.write(d => applyRetention(d, now));
      }
      // 3.10.92 : clôture automatique des événements dont l'heure de fin + le délai de grâce est passée.
      // TNB_AUTO_CLOSE=off la désactive (tests qui manipulent eux-mêmes la clôture).
      if (process.env.TNB_AUTO_CLOSE !== 'off' && db.events.some(e => { const t = autoCloseAtOf(db, e); return t !== null && t <= now; })) {
        await store.write(d => { autoCloseEvents(d, now); }).catch(e => console.error('Clôture automatique :', e));
      }
      const toCheck = (store.read().orders || [])
        .filter(o => o.provider === payment.name && payment.name !== 'simulation' && ['pending', 'expired'].includes(o.status)
          && now - Date.parse(o.createdAt) > 20_000 && now - Date.parse(o.expiresAt) < 24 * 3600_000)
        // 2.9.0 : par roulement, les commandes vérifiées il y a le plus longtemps d'abord (avant, seules les 20 plus
        // récentes l'étaient : au-delà de 20 paniers en attente, un client qui avait payé pouvait rester sans billet).
        .sort((a, b) => (lastChecked.get(a.id) || 0) - (lastChecked.get(b.id) || 0))
        .slice(0, 60); // 3.0.1 : 60 commandes par passage (avant : 20), vérifiées deux par deux
      for (let i = 0; i < toCheck.length; i += 2) await Promise.all(toCheck.slice(i, i + 2).map(o => { lastChecked.set(o.id, now); return refreshOrder(o.id); }));
      await dispatchInviteSms();
      if (lastChecked.size > 50_000) lastChecked.clear();
    } catch (e) { console.error('Tâche des paiements :', e); } finally { sweeping = false; }
  }, 30_000);
  sweeper.unref?.();

  function send(res, status, body, extra = {}) {
    const json = JSON.stringify(body);
    const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Accept-Encoding', ...SECURITY_HEADERS, ...extra };
    if (SERVER_TIMING && res._t0) headers['Server-Timing'] = `app;dur=${(performance.now() - res._t0).toFixed(3)}`; // mesure (TNB_SERVER_TIMING=1) : durée de traitement dans le serveur
    // Grosses réponses (état complet) compressées : ~10 fois moins de données sur le réseau.
    if (json.length > 32 * 1024 && /\bgzip\b/.test(String(res.req?.headers['accept-encoding'] || ''))) {
      res.writeHead(status, { ...headers, 'Content-Encoding': 'gzip' });
      return res.end(zlib.gzipSync(json, { level: 1 }));
    }
    res.writeHead(status, headers);
    res.end(json);
  }

  // Clés dangereuses retirées des corps JSON (pollution de prototype : « __proto__ », « constructor »).
  const safeJsonKeys = (k, v) => (k === '__proto__' || k === 'constructor' || k === 'prototype' ? undefined : v);
  function readBody(req, max = MAX_BODY, raw = false) {
    return new Promise((resolve, reject) => {
      let size = 0;
      let tooBig = false;
      const chunks = [];
      req.on('data', c => {
        if (tooBig) return; // on laisse la requête se terminer pour pouvoir répondre 413
        size += c.length;
        if (size > max) { tooBig = true; chunks.length = 0; return; }
        chunks.push(c);
      });
      req.on('end', () => {
        if (tooBig) return reject(new HttpError(413, `Requête trop volumineuse (maximum ${Math.round(max / 1e6)} Mo).`));
        if (raw) return resolve(Buffer.concat(chunks));
        if (!chunks.length) return resolve({});
        try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'), safeJsonKeys)); } catch { reject(new HttpError(400, 'JSON invalide.')); }
      });
      req.on('error', reject);
    });
  }

  function readRaw(req, max) {
    return new Promise((resolve, reject) => {
      let size = 0; const chunks = [];
      req.on('data', c => { size += c.length; if (size > max) { reject(new Error('trop gros')); req.destroy(); return; } chunks.push(c); });
      req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
      req.on('error', reject);
    });
  }

  const cookieOf = req => {
    const m = /(?:^|;\s*)kp_session=([^;]+)/.exec(req.headers.cookie || '');
    return m ? decodeURIComponent(m[1]) : null;
  };
  // 3.10.93 : « Secure » dès que la requête arrive en HTTPS, même si COOKIE_SECURE n'a pas été posé (connexion TLS directe,
  // ou en-tête X-Forwarded-Proto d'un proxy de confiance : dernier saut, comme pour l'adresse).
  const isHttps = req => !!req?.socket?.encrypted || (trustProxy && String(req?.headers?.['x-forwarded-proto'] || '').split(',').map(x => x.trim()).filter(Boolean).at(-1) === 'https');
  const secureFor = req => secureCookies || isHttps(req);
  const setCookie = (token, req) => `${COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_MAX_MS / 1000}${secureFor(req) ? '; Secure' : ''}`;
  const clearCookie = req => `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secureFor(req) ? '; Secure' : ''}`;
  // Derrière un reverse proxy (TRUST_PROXY=true), l'adresse réelle est celle que le DERNIER proxy de confiance a ajoutée à
  // X-Forwarded-For (le Nème avant la fin avec TRUST_PROXY_HOPS=N : Cloudflare devant Railway = 2) ; sinon l'en-tête est
  // ignoré (falsifiable par le client). Les entrées plus à gauche viennent du client : jamais crues.
  const clientIp = req => {
    const xff = trustProxy ? String(req.headers['x-forwarded-for'] || '').split(',').map(x => x.trim()).filter(Boolean) : [];
    if (xff.length) return xff[Math.max(0, xff.length - Math.max(1, trustProxyHops))];
    // Certains proxys (dont celui de DSM selon la configuration) n'envoient que X-Real-IP.
    const real = trustProxy ? String(req.headers['x-real-ip'] || '').trim() : '';
    return real || String(req.socket.remoteAddress || '');
  };

  // Dernière activité des sessions : gardée en mémoire (pas d'écriture de la base à chaque requête).
  const seen = new Map();
  const lastSeenOf = s => Math.max(s.lastSeen || 0, seen.get(s.tokenHash) || 0);

  /** Session valide → utilisateur ; sinon null. */
  async function sessionUser(req) {
    const token = cookieOf(req);
    if (!token) return null;
    const h = hashToken(token);
    const db = store.read();
    const s = db.sessions.find(x => x.tokenHash === h);
    if (!s) return null;
    const now = Date.now();
    if (now - lastSeenOf(s) > SESSION_IDLE_MS || now - s.createdAt > SESSION_MAX_MS) {
      seen.delete(h);
      await store.write(d => { d.sessions = d.sessions.filter(x => x.tokenHash !== h); });
      return null;
    }
    const u = db.users.find(x => x.id === s.userId);
    if (!u || !u.active) return null;
    seen.set(h, now);
    return { user: u, tokenHash: h, confirmedAt: s.confirmedAt || 0 };
  }

  /**
   * Actions critiques (réinitialiser un compte, changer un rôle, restaurer ou télécharger toutes les données,
   * décider d'un reversement…) : l'identité doit avoir été confirmée (mot de passe + code 2FA) il y a moins
   * de 5 minutes. Une session volée ou un poste resté ouvert ne suffit donc plus.
   */
  /**
   * Nouvelle demande de reversement : e-mail au service financier (adresse des paramètres, sinon celle des
   * Admins financiers). La demande n'est pas modifiable par l'organisateur : toute modification se demande par
   * écrit à cette adresse. Un échec d'envoi n'annule pas la demande ; il est noté sur la demande.
   */
  /** E-mail de service (sans bloquer l'opération si la messagerie est absente ou en panne). */
  async function mailTo(to, subject, text) {
    if (!to || !notifier?.mail || !(notifier.mailReady ?? notifier.mode !== 'off')) return 'messagerie non configurée';
    try { await notifier.mail(to, subject, text); return 'envoyé'; } catch (e) { return `échec d'envoi (${String(e.message || e).slice(0, 80)})`; }
  }
  /**
   * Le demandeur (organisateur, partenaire) est prévenu par e-mail quand sa demande est payée, refusée ou
   * modifiée par le service financier : un détournement ne peut pas passer inaperçu.
   */
  async function notifyRequester(p) {
    if (!p || !['completed', 'rejected', 'pending'].includes(p.status)) return;
    if (p.status === 'pending' && !p.amendments?.length) return;
    const db = store.read();
    // Le bénéficiaire (organisateur, partenaire) est toujours prévenu, même quand l'Admin financier a lancé la demande.
    const u = db.users.find(x => x.id === (p.beneficiaryId || p.requestedById));
    if (!u?.email) return;
    const brand = brandOf(db.settings).brandName;
    const what = p.status === 'completed' ? `payée (référence du transfert : ${p.transferReference})` : p.status === 'rejected' ? `refusée — motif : ${p.rejectReason}` : `modifiée par le service financier (${p.amendments.at(-1).before.amountUSD} $ → ${p.amountUSD} $ ; motif : ${p.amendments.at(-1).reason}) et soumise de nouveau au circuit de validation`;
    await mailTo(u.email, `[${brand}] Votre demande de reversement ${p.reference} : ${p.status === 'completed' ? 'payée' : p.status === 'rejected' ? 'refusée' : 'modifiée'}`,
      `Bonjour ${u.name},\n\nVotre demande ${p.reference} (${p.amountUSD} $, ${p.eventTitle}) a été ${what}.\nCompte de destination : ${maskAccount(p.destinationAccount)}.\n\nSi quelque chose vous semble anormal, écrivez au service financier : ${db.settings.financeEmail || ''}.`);
  }

  async function notifyFinance(p) {
    const db = store.read();
    const to = [db.settings.financeEmail, ...db.users.filter(u => u.role === 'finance' && u.active !== false).map(u => u.email)].filter(Boolean);
    const dest = [...new Set(to.map(x => x.toLowerCase()))];
    let status;
    if (!dest.length) status = 'aucune adresse du service financier';
    else if (!notifier?.mail || !(notifier.mailReady ?? notifier.mode !== 'off')) status = 'messagerie non configurée';
    else {
      const ev = db.events.find(e => e.id === p.eventId);
      const text = [
        `Nouvelle demande de reversement ${p.reference}`,
        `Événement : ${ev?.code || ''} ${p.eventTitle}`,
        `Demandeur : ${p.requestedBy} (${p.organizerName || ''})`,
        `Montant : ${p.amountUSD} $ — canal : ${p.paymentRail}`,
        `Compte de destination : ${maskAccount(p.destinationAccount)}`,
        '',
        ...(p.initiatedBy === 'finance' ? [`Demande lancée par l'Admin financier ${p.requestedBy} pour le compte de ${p.organizerName || 'l\'organisateur'} : un autre Admin financier effectuera le transfert.`] : []),
        'Circuit : 1. Chef d\'entreprise  2. Responsable commercial  3. Administrateur (validation finale)  4. Admin financier (transfert).',
        'La demande n\'est pas modifiable par le demandeur : toute modification demandée par écrit est faite par l\'Admin financier.',
      ].join('\n');
      try {
        for (const to1 of dest) await notifier.mail(to1, `[Ticket Nde Biso] Demande de reversement ${p.reference} — ${p.amountUSD} $`, text);
        status = 'envoyé';
      } catch (e) { status = `échec d'envoi (${String(e.message || e).slice(0, 80)})`; }
    }
    await store.quiet(d => { const x = d.payouts.find(y => y.id === p.id); if (x) { x.financeNotified = { at: new Date().toISOString(), status }; } });
    p.financeNotified = { status };
    // Demande lancée par l'Admin financier : l'organisateur / le partenaire en est informé aussitôt.
    if (p.initiatedBy === 'finance' && p.beneficiaryId) {
      const b = db.users.find(x => x.id === p.beneficiaryId);
      if (b?.email) await mailTo(b.email, `[${brandOf(db.settings).brandName}] Demande de reversement ${p.reference} lancée pour vous`,
        `Bonjour ${b.name},\n\nLe service financier (${p.requestedBy}) a lancé pour vous la demande de reversement ${p.reference} : ${p.amountUSD} $, ${p.eventTitle}.\nCompte de destination : ${maskAccount(p.destinationAccount)} (vos coordonnées vérifiées).\n\nElle sera payée après validation par le Chef d'entreprise, le Responsable commercial et l'administrateur. Si vous n'êtes pas au courant, écrivez au service financier : ${db.settings.financeEmail || ''}.`);
    }
  }

  /**
   * 2.9.3 : à la synchronisation des scans hors ligne, les administrateurs sont prévenus tout de suite des billets
   * déjà entrés ailleurs (une seconde personne est probablement entrée avec une copie) et des scans faits hors
   * ligne sans autorisation.
   */
  async function notifyOfflineAnomalies(r) {
    const dup = (r?.results || []).filter(x => x.outcome === 'fraud_duplicate');
    const unauth = (r?.results || []).filter(x => x.offlineUnauthorized);
    if (!dup.length && !unauth.length) return;
    const db = store.read();
    const brand = brandOf(db.settings).brandName;
    const lines = [
      dup.length ? `${dup.length} billet(s) DÉJÀ ENTRÉ(S) ailleurs, découverts à la synchronisation (copie probable : une seconde personne est entrée) :\n${dup.slice(0, 50).map(x => `  - ${x.code}`).join('\n')}` : '',
      unauth.length ? `${unauth.length} scan(s) faits HORS LIGNE alors que le contrôle hors ligne n'était pas autorisé pour l'événement.` : '',
    ].filter(Boolean).join('\n\n');
    for (const a of db.users.filter(u => u.role === 'admin' && u.active !== false && u.email)) await mailTo(a.email, `[${brand}] Alerte portique : anomalies à la synchronisation hors ligne`,
      `Synchronisation envoyée par ${r.by}.\n\n${lines}\n\nDétails (portique, heure, agent) : journal des accès.`);
  }

  /**
   * 2.10.1 : événement annulé → SMS aux acheteurs (remboursement à venir), e-mail à l'organisateur et au service
   * financier. Au mieux : un message qui échoue n'empêche pas l'annulation.
   */
  async function notifyCancellation(r) {
    const ev = r?.event; if (!ev) return;
    const db = store.read();
    const brand = brandOf(db.settings).brandName;
    const phones = new Map();
    for (const o of db.orders || []) if (o.eventId === ev.id && o.status === 'refund_required' && o.cancelledAt && o.userPhone) phones.set(o.userPhone, (phones.get(o.userPhone) || 0) + (Number(o.totalUSD) || 0));
    for (const p of db.passes) if (p.eventId === ev.id && p.refund?.status === 'due' && p.holderPhone) phones.set(p.holderPhone, (phones.get(p.holderPhone) || 0) + (p.pricePaidUSD || 0));
    let sent = 0;
    if (notifier?.sms && notifier.mode !== 'off') {
      for (const [phone, usd] of phones) {
        try { await notifier.sms(phone, `${brand} : l'événement « ${ev.title} » est ANNULÉ (${ev.cancelled.reason}). Vous serez remboursé de ${Math.round(usd * 100) / 100} $. Votre billet n'est plus valable.`); sent++; } catch { /* au mieux */ }
      }
    }
    const author = db.users.find(u => u.id === ev.ownerId && u.role === 'organizer');
    const text = `L'événement ${ev.code} ${ev.title} a été annulé par ${ev.cancelled.by} : ${ev.cancelled.reason}.\nBillets annulés : ${r.counts.tickets}. À rembourser par ${brand} : ${r.counts.ordersToRefund} commande(s) en ligne, ${r.counts.guichetToRefund} billet(s) vendus au guichet de l'administration. Billets vendus par l'organisateur ou par ses revendeurs : ${r.counts.organizerTickets} (à rembourser par l'organisateur).\nSMS envoyés aux acheteurs : ${sent}.`;
    if (author?.email) await mailTo(author.email, `[${brand}] Événement annulé : ${ev.code} ${ev.title}`, text);
    if (db.settings.financeEmail) await mailTo(db.settings.financeEmail, `[${brand}] Remboursements à faire : ${ev.code} ${ev.title}`, text);
  }

  /** Clôture : fin signalée → e-mail aux administrateurs ; événement clos → e-mail à l'auteur (reversement possible). */
  async function notifyClosure(ev, what) {
    const db = store.read();
    const brand = brandOf(db.settings).brandName;
    if (what === 'end') {
      for (const a of db.users.filter(u => u.role === 'admin' && u.active !== false && u.email)) await mailTo(a.email, `[${brand}] Fin signalée : ${ev.code} ${ev.title}`,
        `${ev.endSignaled?.by} a signalé la fin de l'événement ${ev.code} ${ev.title}.\nVérifiez puis déclarez-le clos (Administration ou onglet financier) : les reversements deviendront possibles.`);
    } else {
      const author = db.users.find(u => u.id === ev.ownerId && u.role === 'organizer');
      if (author?.email) await mailTo(author.email, `[${brand}] Événement clos : ${ev.code} ${ev.title}`,
        `Bonjour ${author.name},\n\nL'événement ${ev.code} ${ev.title} est déclaré clos. Vous pouvez demander le reversement de ce que ${brand} vous doit depuis votre tableau de bord.`);
    }
  }

  /** Étape suivante du circuit : e-mail à l'administrateur (validation finale) puis aux Admins financiers (transfert). */
  async function notifyNextStep(p) {
    if (!p || !['commercial_approved', 'admin_approved'].includes(p.status)) return;
    const db = store.read();
    const role = p.status === 'commercial_approved' ? 'admin' : 'finance';
    const to = [...new Set(db.users.filter(u => u.role === role && u.active !== false && u.id !== p.requestedById && u.email).map(u => u.email.toLowerCase()))];
    const brand = brandOf(db.settings).brandName;
    const what = role === 'admin' ? 'attend votre validation finale (étape 3/4)' : 'est validée par l\'administrateur : transfert à effectuer (étape 4/4)';
    for (const t of to) await mailTo(t, `[${brand}] Reversement ${p.reference} — ${p.amountUSD} $ : ${role === 'admin' ? 'validation finale' : 'à payer'}`,
      `La demande ${p.reference} (${p.amountUSD} $, ${p.eventTitle}, ${p.organizerName || ''}) ${what}.\nCompte de destination : ${maskAccount(p.destinationAccount)}.\n\nConnectez-vous à l'onglet financier pour la traiter.`);
  }

  function requireConfirmed(s) {
    if (Date.now() - (s.confirmedAt || 0) > CONFIRM_TTL_MS) {
      throw Object.assign(new HttpError(403, 'Action sensible : confirmez votre identité (mot de passe et code de double authentification).'), { extra: { needConfirm: true } });
    }
  }
  const confirmFails = new Map();
  // 3.10.93 : les compteurs anti-abus survivent à un redémarrage (voir server/limits.mjs).
  const limits = limitsFile ? createLimitStore(limitsFile, { ipAttempts, loginFails, accountFails, ipSignups, chatRate, exportRate, confirmFails }) : null;
  if (limits) { limits.load(); limits.start(); }

  const VERIFY_PATHS = new Set(['/api/auth/me', '/api/auth/logout', '/api/auth/password', '/api/verify/send', '/api/verify/confirm', '/api/verify/email', '/api/verify/google', '/api/me/donnees', '/api/me/supprimer']);
  const TWO_FA_SETUP_PATHS = new Set(['/api/auth/me', '/api/auth/logout', '/api/auth/password', '/api/auth/confirm', '/api/auth/2fa/setup', '/api/auth/2fa/enable']);
  async function requireUser(req, { allowPasswordChange = false } = {}) {
    const s = await sessionUser(req);
    if (!s) throw new HttpError(401, 'Session expirée : reconnectez-vous.');
    if (s.user.mustChangePassword && !allowPasswordChange) throw new HttpError(403, 'Changez d\'abord votre mot de passe provisoire.');
    // Compte inscrit en ligne pas encore vérifié : seules la vérification, la déconnexion et les droits sur ses
    // données restent possibles (chemin normalisé).
    if (mustVerify(s.user).length) {
      if (!VERIFY_PATHS.has(new URL(req.url || '/', 'http://x').pathname)) {
        throw Object.assign(new HttpError(403, 'Vérifiez d\'abord votre compte (code reçu par SMS, lien reçu par e-mail).'), { extra: { needVerification: true, channels: mustVerify(s.user) } });
      }
      // Vérification en cours : elle passe avant la double authentification et l'écran d'accueil.
      if (req.method !== 'GET' && req.headers['x-requested-with'] !== 'kolapass') throw new HttpError(403, 'Requête refusée.');
      return s;
    }
    // Exemption limitée aux routes d'activation (chemin normalisé : « /api/auth/../state » n'y échappe pas).
    if (needs2fa(s.user) && !TWO_FA_SETUP_PATHS.has(new URL(req.url || '/', 'http://x').pathname)) {
      throw Object.assign(new HttpError(403, 'Activez d\'abord la double authentification (obligatoire pour votre compte).'), { extra: { need2faSetup: true } });
    }
    if (needsOnboarding(s.user) && !ONBOARDING_PATHS.has(new URL(req.url || '/', 'http://x').pathname)) {
      throw Object.assign(new HttpError(403, 'Lisez et acceptez le contrat et l\'accord de partenariat, puis renseignez vos coordonnées de transfert.'), { extra: { needOnboarding: true } });
    }
    // Anti-CSRF : les écritures doivent venir de l'application (en-tête ajouté par fetch).
    if (req.method !== 'GET' && req.headers['x-requested-with'] !== 'kolapass') throw new HttpError(403, 'Requête refusée.');
    return s;
  }
  /** Organisateur : session d'un compte inscrit, OU lien personnel (en-tête X-Host-Token) d'un organisateur sans compte. */
  async function hostAuth(req) {
    const tok = req.headers['x-host-token'];
    if (!tok) return requireUser(req);
    if (req.method !== 'GET' && req.headers['x-requested-with'] !== 'kolapass') throw new HttpError(403, 'Requête refusée.');
    const user = hostByToken(store.read(), Array.isArray(tok) ? tok[0] : tok);
    if (!user) throw new HttpError(401, 'Lien personnel invalide ou expiré.');
    return { user };
  }
  const ONBOARDING_PATHS = new Set([...TWO_FA_SETUP_PATHS, '/api/auth/2fa/disable', '/api/auth/confirm', '/api/auth/confirmed', '/api/organizer/documents', '/api/organizer/payout', '/api/me/donnees']);

  function validateLogin(login) {
    const l = String(login ?? '').trim().toLowerCase();
    if (!/^[a-z0-9._@+-]{3,60}$/.test(l)) throw new HttpError(400, 'Identifiant invalide (3 à 60 caractères : lettres, chiffres, . _ @ + -).');
    // Les numéros de téléphone sont réservés aux comptes clients (connexion par téléphone).
    if (normalizePhone(l)) throw new HttpError(400, 'Un identifiant du personnel ne peut pas être un numéro de téléphone (ex. agent.porteA).');
    return l;
  }

  /** Adresse publique du site (PUBLIC_URL, sinon celle de la requête) : sert à construire les liens envoyés par e-mail. */
  const siteBase = req => {
    if (baseUrl) return String(baseUrl).replace(/\/$/, '');
    const h = req?.headers || {};
    const host = (trustProxy && h['x-forwarded-host']) || h.host || 'localhost';
    const proto = (trustProxy && h['x-forwarded-proto']) || (secureCookies ? 'https' : 'http');
    return `${String(proto).split(',')[0]}://${String(host).split(',')[0]}`;
  };

  /** Envoie la preuve demandée : code OTP par SMS (phone) ou lien par e-mail (email). Lève une HttpError (limites, envoi impossible). */
  async function sendCode(userId, channel, req) {
    const r = await store.write(d => issueCode(d, userId, channel));
    if (r.error) throw Object.assign(new HttpError(r.status, r.error), { extra: r.retryInS ? { retryInS: r.retryInS } : {} });
    const u = store.read().users.find(x => x.id === userId);
    const brand = store.read().settings.brandName || 'Ticket Nde Biso';
    try {
      if (channel === 'phone') await notifier.sms(u.phone, messageFor('phone', r.code, brand));
      else {
        const link = `${siteBase(req)}/verifier?t=${encodeURIComponent(`${u.id}.${r.code}`)}`;
        const m = messageFor('email', link, brand);
        await notifier.mail(u.email || u.login, m.subject, m.text);
      }
    } catch (e) {
      console.error(`Vérification : envoi (${channel}) impossible pour ${u.login} :`, e.message);
      await store.write(d => sendFailed(d, userId, channel));
      throw new HttpError(502, channel === 'phone' ? 'Le SMS n\'a pas pu être envoyé : vérifiez le numéro ou réessayez dans un instant.' : 'L\'e-mail n\'a pas pu être envoyé : vérifiez l\'adresse ou réessayez dans un instant.');
    }
    return { channel, sentTo: maskedDestination(u, channel), retryInS: 60 };
  }
  /** Envoie toutes les preuves en attente (SMS + e-mail), sans jamais faire échouer l'appelant. */
  async function sendAllQuietly(userId, req) {
    for (const c of mustVerify(store.read().users.find(x => x.id === userId))) await sendCodeQuietly(userId, c, req);
  }
  /** À l'inscription : premier envoi ; un échec n'empêche pas l'inscription (bouton « Renvoyer le lien »). */
  async function sendCodeQuietly(userId, channel, req) {
    try { await sendCode(userId, channel, req); } catch { /* déjà journalisé ; l'utilisateur peut redemander */ }
  }

  async function createSession(res, userId, req) {
    const token = newToken();
    const now = Date.now();
    await store.write(d => {
      d.sessions = d.sessions.filter(s => now - lastSeenOf(s) < SESSION_IDLE_MS && now - s.createdAt < SESSION_MAX_MS);
      for (const s of d.sessions) s.lastSeen = lastSeenOf(s); // enregistre l'activité au passage
      // Connexion = identité confirmée à l'instant (mot de passe + code 2FA).
      d.sessions.push({ tokenHash: hashToken(token), userId, createdAt: now, lastSeen: now, confirmedAt: now });
    });
    return setCookie(token, req);
  }

  // -------------------------------------------------------------------------
  async function handleApi(req, res, url) {
    const p = url.pathname;
    const m = req.method;

    if (p === '/api/health' && m === 'GET') {
      // 503 si la base (MySQL) n'accepte plus les enregistrements : visible par la supervision.
      const healthy = store.healthy ? store.healthy() : true;
      return send(res, healthy ? 200 : 503, { ok: healthy, version: APP_VERSION });
    }

    // 2.13.0 : modèles d'invitation (organisateurs et administrateur).
    if (p === '/api/invitation-templates' && m === 'GET') {
      const { user } = await requireUser(req);
      if (!['admin', 'organizer'].includes(user.role)) throw new HttpError(403, 'Action non autorisée pour votre rôle.');
      return send(res, 200, { templates: INVITATION_TEMPLATES.filter(t => !t.host), maxPercent: store.read().settings.maxInvitationPercent ?? 10 });
    }

    // Page publique d'un billet (lien envoyé à l'acheteur) : accessible seulement avec la signature.
    if (p === '/api/public/ticket' && m === 'GET') {
      const code = String(url.searchParams.get('c') || '').trim().toUpperCase();
      const sig = String(url.searchParams.get('s') || '').trim().toLowerCase();
      const db = store.read();
      const pass = db.passes.find(x => x.passCode === code);
      if (!pass || !verifyPassSignature(db.secret, pass, sig)) throw new HttpError(404, 'Billet introuvable.');
      return send(res, 200, {
        organizationName: db.settings.organizationName || '',
        brand: brandOf(db.settings),
        passCode: pass.passCode, eventTitle: pass.eventTitle, eventDate: pass.eventDate, venue: pass.venue,
        tierName: pass.tierName, holderName: pass.holderName, status: pass.status, qrPayload: pass.qrPayload,
        checkedInAt: pass.checkedInAt || null,
        // 2.9.5 : portique du lot quand le contrôle hors ligne est autorisé (l'acheteur doit s'y présenter).
        entryGate: entryGateOf(db, pass),
        // 2.13.0 : invitation (habillage du modèle, message de l'organisateur) ; aucun prix.
        invitation: pass.isInvitation ? invitationCardOf(pass) : undefined,
      });
    }

    // ----- Vente en ligne : catalogue public, inscription des clients, paiements -----
    if (p === '/api/public/events' && m === 'GET') {
      const db = store.read();
      return send(res, 200, {
        organizationName: db.settings.organizationName || '',
        phone: db.settings.phone || '',
        brand: brandOf(db.settings),
        googleClientId: process.env.GOOGLE_CLIENT_ID || '',
        invitationsEnabled: db.settings.invitationsTab?.enabled !== false,
        invitationPriceUSD: invitationPricing(db.settings).baseUSD, invitationPriceTiers: invitationPricing(db.settings).tiers, eventPublishFeeUSD: invitationPricing(db.settings).publishFeeUSD,
        rates: { CDF: db.settings.rates?.CDF || 0 },
        payment: { provider: payment.name, label: payment.label, testMode: payment.testMode, methods: payment.methods, available: !payment.configProblem },
        events: publicCatalog(db),
      });
    }

    if (p === '/api/public/register' && m === 'POST') {
      const ip = clientIp(req);
      const a = ipSignups.get(ip) || { n: 0, t: Date.now() };
      if (Date.now() - a.t > 3600_000) { a.n = 0; a.t = Date.now(); }
      if (a.n >= 20) throw new HttpError(429, 'Trop d\'inscriptions depuis cette connexion. Réessayez dans une heure.');
      const body = await readBody(req);
      const name = String(body.name ?? '').trim().replace(/\s+/g, ' ').slice(0, 120);
      if (name.length < 2) throw new HttpError(400, 'Indiquez votre nom complet.');
      const phone = normalizePhone(body.phone);
      if (!phone) throw new HttpError(400, 'Numéro de téléphone invalide (ex. 0812345678).');
      const email = String(body.email ?? '').trim().slice(0, 120);
      if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, 'Adresse e-mail invalide.');
      // 3.0.0 : le compte est validé par un lien envoyé à cette adresse (ou par Google) : elle est donc obligatoire.
      if (verificationOn && !email) throw new HttpError(400, 'Indiquez votre adresse e-mail (Gmail de préférence) : un lien de vérification vous y sera envoyé pour valider votre compte.');
      // Organisateurs et partenaires : plus d'inscription en ligne. L'administrateur ouvre le compte après
      // vérification des documents, en rendez-vous (contact public).
      if (body.accountType === 'organizer' || body.accountType === 'partner') throw new HttpError(403, 'Les comptes organisateur et partenaire sont ouverts par notre équipe, après vérification de vos documents dans nos bureaux. Contactez-nous (onglet « Nous contacter ») pour prendre rendez-vous.');
      if (body.acceptPrivacy !== true) throw new HttpError(400, 'Lisez et acceptez la politique de confidentialité pour créer votre compte.');
      const problem = passwordProblem(body.password, phone);
      if (problem) throw new HttpError(400, problem);
      a.n++; ipSignups.set(ip, a);
      const passwordHash = await hashPassword(body.password);
      const created = await store.write(d => {
        const same = d.users.find(x => x.login === phone || normalizePhone(x.login) === phone);
        if (same) {
          if (!(verificationOn && canTakeOver(d, same))) throw new HttpError(409, pendingChannels(same).length ? 'Un compte en attente de vérification existe avec ce numéro : connectez-vous pour saisir le code reçu par SMS et valider le lien reçu par e-mail, ou réessayez dans 30 minutes.' : 'Un compte existe déjà avec ce numéro : connectez-vous.');
          // Compte jamais vérifié (numéro saisi par quelqu'un d'autre ?) : remplacé par la nouvelle inscription.
          d.users = d.users.filter(x => x.id !== same.id);
          d.sessions = d.sessions.filter(x => x.userId !== same.id);
        }
        if (email && d.users.some(x => (String(x.email || '').toLowerCase() === email.toLowerCase() || String(x.login).toLowerCase() === email.toLowerCase()) && !(verificationOn && canTakeOver(d, x)))) throw new HttpError(409, 'Cette adresse e-mail est déjà utilisée par un autre compte : connectez-vous, ou utilisez une autre adresse.');
        const u = { id: newId('cli'), name, login: phone, phone: `+${phone}`, email: email || undefined, role: CLIENT, passwordHash, mustChangePassword: false, active: true, failedAttempts: 0, createdAt: new Date().toISOString(), consentAt: new Date().toISOString(), privacyVersion: PRIVACY_VERSION, ...(verificationOn ? { verifyRequired: ['phone', 'email'] } : {}) };
        d.users.push(u);
        return u;
      });
      const cookie = await createSession(res, created.id, req);
      if (verificationOn) await sendAllQuietly(created.id, req);
      return send(res, 201, { user: selfView(store.read().users.find(x => x.id === created.id)) }, { 'Set-Cookie': cookie });
    }

    // Retour de FlexPay : simple signal ; l'état réel est redemandé à FlexPay avant toute émission de billet.
    if (p === '/api/payments/flexpay/callback' && m === 'POST') {
      let body = {};
      try {
        const raw = await readRaw(req, 64 * 1024);
        try { body = JSON.parse(raw, safeJsonKeys); } catch { body = Object.fromEntries(new URLSearchParams(raw)); }
      } catch { /* corps illisible : ignoré */ }
      const pickAny = (...k) => { for (const key of Object.keys(body || {})) if (k.includes(key.toLowerCase())) return String(body[key]); return ''; };
      const ref = pickAny('reference');
      const num = pickAny('ordernumber', 'order_number');
      let o = (store.read().orders || []).find(x => (ref && x.reference === ref) || (num && x.providerOrderNumber === num));
      // 2.12.0 : rappel sans le jeton de CETTE commande : ignoré (aucune requête sortante).
      if (o && !callbackTokenValid(o.reference, url.searchParams.get('t'))) o = undefined;
      if (o && payment.name === 'flexpay' && o.provider === 'flexpay') {
        // Numéro FlexPay inconnu (réponse initiale perdue) : gardé comme CANDIDAT. Il n'est adopté que lorsque
        // FlexPay confirme qu'il correspond à cette commande (référence identique) — un faux numéro reste sans effet.
        if (!o.providerOrderNumber && num && ref === o.reference) {
          const candidate = num.slice(0, 80);
          o = await store.write(d => {
            const x = d.orders.find(y => y.id === o.id);
            if (x && !x.providerOrderNumber) x.providerCandidates = [...(x.providerCandidates || []).filter(c => c !== candidate), candidate].slice(-5);
            return x;
          });
        }
        if (callbackQueue.size < 5000) { callbackQueue.add(o.id); drainCallbacks(); }
      }
      return send(res, 200, { ok: true });
    }

    if (p === '/api/orders' && m === 'POST') {
      const { user } = await requireUser(req);
      if (user.role !== CLIENT) throw new HttpError(403, 'Les achats en ligne se font avec un compte client.');
      if (payment.configProblem) throw new HttpError(503, 'Paiement en ligne momentanément indisponible.');
      const body = await readBody(req);
      const order = await store.write(d => createOrder(d, d.users.find(x => x.id === user.id), body, { provider: payment }));
      if (order.status !== 'pending') return send(res, 201, { order: orderView(store.read(), store.read().orders.find(x => x.id === order.id)) });
      let started;
      try {
        started = await payment.initiate(order);
      } catch (e) {
        if (e instanceof PaymentError) {
          // Refus explicite de la passerelle : rien n'a été débité.
          await store.write(d => { failOrder(d, d.orders.find(x => x.id === order.id), e.message); });
          throw new HttpError(502, e.message);
        }
        // Pas de réponse lisible : la demande a peut-être été envoyée au téléphone. La commande reste en
        // attente (places réservées) ; le retour de FlexPay ou le personnel pourra la confirmer.
        console.error(`Paiement ${order.reference} : réponse de la passerelle non reçue :`, e.message);
        started = { providerOrderNumber: null, action: { type: 'wait', message: 'La passerelle de paiement ne répond pas clairement. Si vous recevez une demande de paiement sur votre téléphone, validez-la : vos billets apparaîtront dès sa confirmation. Sinon, la commande expirera sans aucun débit.' } };
        await store.write(d => { const x = d.orders.find(y => y.id === order.id); if (x) x.gatewayUncertain = true; });
      }
      const saved = await store.write(d => {
        const x = d.orders.find(y => y.id === order.id);
        Object.assign(x, { providerOrderNumber: started.providerOrderNumber, paymentAction: started.action });
        return x;
      });
      return send(res, 201, { order: orderView(store.read(), saved) });
    }

    const orderMatch = /^\/api\/orders\/([\w-]+)(\/simulate|\/check)?$/.exec(p);
    if (orderMatch) {
      const { user } = await hostAuth(req);
      const id = orderMatch[1];
      const found = store.read().orders?.find(x => x.id === id);
      const ev = found && store.read().events.find(e => e.id === found.eventId);
      const mayManage = !!ev && canManageEvent(user, ev) && canViewEventDetails(store.read(), user, ev); // 3.10.93 : plus d'accès organisateur aux commandes d'un événement passé
      if (!found || (found.userId !== user.id && !mayManage)) throw new HttpError(404, 'Commande introuvable.');
      if (orderMatch[2] === '/check' && m === 'POST') {
        // Vérification manuelle par le personnel (paiement reçu tardivement, retour FlexPay perdu…).
        if (!mayManage) throw new HttpError(403, 'Réservé à l\'organisateur ou à l\'administrateur.');
        const o = await refreshOrder(id, { manual: true });
        return send(res, 200, { order: orderView(store.read(), o) });
      }
      if (!orderMatch[2] && m === 'GET') {
        const o = await refreshOrder(id);
        if (o?.kind === 'invitations' && o.status === 'paid') dispatchInviteSms().catch(() => {});
        const view = orderView(store.read(), o);
        // Personnel qui n'est pas l'acheteur : ni le numéro Mobile Money du payeur, ni les détails de la passerelle.
        if (o.userId !== user.id && user.role !== 'admin') { delete view.payPhone; delete view.paymentAction; delete view.providerOrderNumber; delete view.providerCandidates; }
        return send(res, 200, { order: view });
      }
      if (orderMatch[2] === '/simulate' && m === 'POST') {
        // Paiement fictif (MODE TEST uniquement) : le client confirme ou refuse.
        if (payment.name !== 'simulation' || found.provider !== 'simulation') throw new HttpError(403, 'Simulation indisponible : paiement réel.');
        if (found.userId !== user.id) throw new HttpError(403, 'Seul l\'acheteur peut confirmer son paiement.');
        const body = await readBody(req);
        const o = await store.write(d => {
          expireOrders(d);
          const x = d.orders.find(y => y.id === id);
          if (x.status !== 'pending') throw new HttpError(409, x.status === 'expired' ? 'Délai de paiement dépassé : refaites la commande.' : 'Commande déjà traitée.');
          return body.outcome === 'paid' ? issueOrder(d, x, 'Paiement simulé (MODE TEST)') : failOrder(d, x, 'Paiement refusé (simulation).');
        });
        if (o.kind === 'invitations' && o.status === 'paid') dispatchInviteSms().catch(() => {});
        return send(res, 200, { order: orderView(store.read(), o) });
      }
    }

    // ----- Hôtes : invitations numériques payantes (mariage, fêtes, gala, conférence, réunion d'affaires) -----
    // Organisateur sans compte : premier pas (coordonnées + événement), puis gestion par lien personnel.
    // 3.10.93 : l'Administrateur ou le Chef d'entreprise peut fermer le service d'invitations (onglet public « Invitations » et onglet « Invitations offertes »).
    // Fermé : plus de nouvel hôte, de nouvel événement d'hôte ni de nouvelle commande ; les invitations déjà envoyées, les réponses des invités
    // et les paiements déjà lancés ne sont jamais coupés.
    const requireInvitationsOpen = () => { if (store.read().settings.invitationsTab?.enabled === false) throw new HttpError(403, 'Le service d\'invitations est momentanément fermé. Les invitations déjà envoyées restent valables.'); };
    if (p === '/api/public/invitations/config' && m === 'GET') {
      return send(res, 200, { enabled: store.read().settings.invitationsTab?.enabled !== false, categories: HOST_CATEGORIES, priceUSD: invitationPricing(store.read().settings).baseUSD, priceTiers: invitationPricing(store.read().settings).tiers, publishFeeUSD: invitationPricing(store.read().settings).publishFeeUSD, maxPerOrder: MAX_INVITES_PER_ORDER, rsvpDays: RSVP_DEADLINE_DAYS, paymentAvailable: !payment.configProblem });
    }
    if (p === '/api/public/invitations/start' && m === 'POST') {
      requireInvitationsOpen();
      const body = await readBody(req, 6 * 1024 * 1024);
      const passwordHash = await hashPassword(crypto.randomBytes(24).toString('base64url') + 'aA1!');
      const r = await store.write(d => startGuestHost(d, body, passwordHash, PRIVACY_VERSION));
      return send(res, 201, { token: r.token, eventId: r.event.id });
    }
    if (p === '/api/public/invitations/lien' && m === 'POST') {
      const body = await readBody(req);
      const n = await store.write(d => requestManageLink(d, body.phone));
      if (n) dispatchInviteSms().catch(() => {});
      // Réponse identique que le numéro existe ou non (aucune énumération).
      return send(res, 200, { ok: true, message: 'Si ce numéro a déjà payé des invitations, un SMS avec votre lien personnel vient d\'être envoyé.' });
    }
    if (p === '/api/public/google' && m === 'POST') {
      const ip = clientIp(req);
      const a = ipSignups.get(ip) || { n: 0, t: Date.now() };
      if (Date.now() - a.t > 3600_000) { a.n = 0; a.t = Date.now(); }
      if (a.n >= 40) throw new HttpError(429, 'Trop de tentatives depuis cette connexion. Réessayez dans une heure.');
      a.n++; ipSignups.set(ip, a);
      const body = await readBody(req);
      let g;
      try { g = await verifyGoogle(String(body.credential || '')); } catch (e) { throw e instanceof HttpError ? e : new HttpError(401, 'Jeton Google refusé.'); }
      const existing = store.read().users.find(x => x.googleSub === g.sub);
      let user = existing;
      if (!user) {
        if (body.acceptPrivacy !== true) throw new HttpError(400, 'Lisez et acceptez la politique de confidentialité pour créer votre compte.');
        if (store.read().users.some(x => String(x.email || '').toLowerCase() === g.email || String(x.login).toLowerCase() === g.email)) throw new HttpError(409, 'Un compte existe déjà avec cette adresse : connectez-vous avec votre mot de passe.');
        const passwordHash = await hashPassword(crypto.randomBytes(24).toString('base64url') + 'aA1!');
        user = await store.write(d => {
          const u = { id: newId('cli'), name: g.name.slice(0, 120), login: g.email, email: g.email, role: CLIENT, googleSub: g.sub, emailVerifiedAt: new Date().toISOString(), passwordHash, mustChangePassword: false, active: true, failedAttempts: 0, createdAt: new Date().toISOString(), consentAt: new Date().toISOString(), privacyVersion: PRIVACY_VERSION };
          d.users.push(u);
          audit(d, u, 'Compte créé avec Google', u.id);
          return u;
        });
      }
      if (user.role !== CLIENT || user.active === false) throw new HttpError(403, 'Ce compte ne peut pas se connecter avec Google.');
      const cookie = await createSession(res, user.id, req);
      return send(res, existing ? 200 : 201, { user: selfView(store.read().users.find(x => x.id === user.id)) }, { 'Set-Cookie': cookie });
    }

    if (p === '/api/public/rsvp/ics' && m === 'GET') {
      if (rateLimited(req, 'sensitive')) throw new HttpError(429, 'Trop de requêtes.');
      const ics = rsvpIcs(store.read(), String(url.searchParams.get('c') || '').trim().toUpperCase(), String(url.searchParams.get('s') || '').trim().toLowerCase());
      res.writeHead(200, { 'Content-Type': 'text/calendar; charset=utf-8', 'Content-Disposition': 'attachment; filename="invitation.ics"', 'Cache-Control': 'no-store' });
      return res.end(ics);
    }
    if (p === '/api/public/rsvp' && (m === 'GET' || m === 'POST')) {
      if (m === 'GET' && rateLimited(req, 'sensitive')) throw new HttpError(429, 'Trop de requêtes.');
      const code = String(url.searchParams.get('c') || '').trim().toUpperCase();
      const sig = String(url.searchParams.get('s') || '').trim().toLowerCase();
      if (m === 'GET') {
        const db = store.read();
        return send(res, 200, { brand: brandOf(db.settings), organizationName: db.settings.organizationName || '', rsvpDays: RSVP_DEADLINE_DAYS, invitation: rsvpView(db, code, sig) });
      }
      const body = await readBody(req);
      const rsvp = await store.write(d => rsvpAnswer(d, code, sig, body.answer));
      return send(res, 200, { rsvp, invitation: rsvpView(store.read(), code, sig) });
    }

    if (p === '/api/host/me' && m === 'GET') {
      const { user } = await hostAuth(req);
      if (user.role !== CLIENT) throw new HttpError(403, 'Réservé aux comptes clients.');
      const db = store.read();
      const verification = {
        enabled: verificationOn, mailReady: !!(notifier && (notifier.mailReady ?? notifier.mode !== 'off')),
        google: !!user.googleSub,
        phone: { value: user.phone ? maskedDestination(user, 'phone') : '', verified: !!user.phoneVerifiedAt, pending: mustVerify(user).includes('phone') },
        email: { value: user.email ? maskedDestination(user, 'email') : '', verified: !!user.emailVerifiedAt, pending: mustVerify(user).includes('email') },
        kyc: kycStatusOf(user),
      };
      return send(res, 200, { guest: !!user.guestHost, verification, kyc: kycOwnView(user), categories: HOST_CATEGORIES, idTypes: KYC_ID_TYPES, templates: HOST_TEMPLATES.map(templateView), designOptions: { patterns: DESIGN_PATTERNS, fonts: DESIGN_FONTS, icons: DESIGN_ICONS }, priceUSD: invitationPricing(store.read().settings).baseUSD, priceTiers: invitationPricing(store.read().settings).tiers, publishFeeUSD: invitationPricing(store.read().settings).publishFeeUSD, maxPerOrder: MAX_INVITES_PER_ORDER, rsvpDays: RSVP_DEADLINE_DAYS, events: hostEventsView(db, user), payment: { label: payment.label, testMode: payment.testMode, available: !payment.configProblem } });
    }
    if (p === '/api/host/kyc' && (m === 'POST' || m === 'DELETE')) {
      const { user } = await requireUser(req);
      if (m === 'DELETE') { await store.write(d => withdrawKyc(d, d.users.find(x => x.id === user.id))); return send(res, 200, { kyc: kycOwnView(store.read().users.find(x => x.id === user.id)) }); }
      const body = await readBody(req, 6 * 1024 * 1024);
      await store.write(d => submitKyc(d, d.users.find(x => x.id === user.id), body));
      return send(res, 201, { kyc: kycOwnView(store.read().users.find(x => x.id === user.id)) });
    }
    if (p === '/api/host/events' && m === 'POST') {
      requireInvitationsOpen();
      const { user } = await hostAuth(req);
      const body = await readBody(req);
      const ev = await store.write(d => createHostEvent(d, d.users.find(x => x.id === user.id), body));
      return send(res, 201, { event: hostEventsView(store.read(), user).find(e => e.id === ev.id) });
    }
    const hostEv = /^\/api\/host\/events\/([\w-]+)\/(dashboard|dashboard\.csv|orders)$/.exec(p);
    if (hostEv) {
      const { user } = await hostAuth(req);
      if (hostEv[2] === 'dashboard' && m === 'GET') return send(res, 200, hostDashboard(store.read(), user, hostEv[1]));
      if (hostEv[2] === 'dashboard.csv' && m === 'GET') {
        const csv = hostDashboardCsv(store.read(), user, hostEv[1]);
        res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="invitations.csv"', 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
        return res.end(csv);
      }
      if (hostEv[2] === 'orders' && m === 'POST') {
        requireInvitationsOpen();
        if (payment.configProblem) throw new HttpError(503, 'Paiement en ligne momentanément indisponible.');
        const body = await readBody(req);
        const order = await store.write(d => createInviteOrder(d, d.users.find(x => x.id === user.id), hostEv[1], body, { provider: payment }));
        const saved = await startPayment(order);
        return send(res, 201, { order: orderView(store.read(), saved) });
      }
    }

    // Coordonnées de l'hôte : ajouter ou changer son téléphone / son e-mail, puis les faire vérifier par code (routes /api/verify/*).
    if ((p === '/api/host/phone' || p === '/api/host/email') && m === 'POST') {
      const { user } = await requireUser(req);
      if (user.role !== CLIENT) throw new HttpError(403, 'Réservé aux comptes clients.');
      const body = await readBody(req);
      const isPhone = p === '/api/host/phone';
      let value;
      if (isPhone) {
        const digits = normalizePhone(body.phone);
        if (!digits) throw new HttpError(400, 'Numéro de téléphone invalide (ex. 0812345678).');
        value = `+${digits}`;
      } else {
        value = String(body.email ?? '').trim().toLowerCase().slice(0, 120);
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) throw new HttpError(400, 'Adresse e-mail invalide.');
        if (verificationOn && !(notifier.mailReady ?? notifier.mode !== 'off')) throw new HttpError(409, 'La vérification par e-mail n\'est pas disponible pour l\'instant.');
      }
      const same = u => (isPhone ? [u.phone, u.login].some(x => x && normalizePhone(x) === normalizePhone(value)) : [u.email, u.login].some(x => x && String(x).toLowerCase() === value));
      await store.write(d => {
        const me = d.users.find(x => x.id === user.id);
        if (d.users.some(x => x.id !== me.id && same(x))) throw new HttpError(409, isPhone ? 'Ce numéro est déjà utilisé par un autre compte.' : 'Cette adresse est déjà utilisée par un autre compte.');
        if (isPhone ? (me.phone === value && me.phoneVerifiedAt) : (me.email === value && me.emailVerifiedAt)) throw new HttpError(409, 'Déjà vérifié.');
        if (isPhone) { me.phone = value; me.phoneVerifiedAt = undefined; } else { me.email = value; me.emailVerifiedAt = undefined; }
        if (verificationOn) me.verifyRequired = [...new Set([...(me.verifyRequired || []), isPhone ? 'phone' : 'email'])];
        audit(d, me, isPhone ? 'Téléphone modifié' : 'E-mail modifié', me.id);
      });
      if (verificationOn) await sendCodeQuietly(user.id, isPhone ? 'phone' : 'email', req);
      return send(res, 200, { user: selfView(store.read().users.find(x => x.id === user.id)) });
    }
    if (p === '/api/host/orders' && m === 'GET') {
      const { user } = await hostAuth(req);
      return send(res, 200, { orders: hostOrdersView(store.read(), user) });
    }
    if (p === '/api/host/link/rotate' && m === 'POST') {
      const { user } = await hostAuth(req);
      if (rateLimited(req, 'sensitive')) throw new HttpError(429, 'Trop de requêtes.');
      const token = await store.write(d => rotateHostLink(d, d.users.find(x => x.id === user.id)));
      return send(res, 200, { token });
    }
    const hostOrderCancel = /^\/api\/host\/orders\/([\w-]+)\/cancel$/.exec(p);
    if (hostOrderCancel && m === 'POST') {
      const { user } = await hostAuth(req);
      await store.write(d => cancelInviteOrder(d, d.users.find(x => x.id === user.id), hostOrderCancel[1]));
      return send(res, 200, { ok: true });
    }
    const hostDesign = /^\/api\/host\/events\/([\w-]+)\/design$/.exec(p);
    if (hostDesign && (m === 'PUT' || m === 'DELETE')) {
      const { user } = await hostAuth(req);
      if (m === 'DELETE') { await store.write(d => removeHostDesign(d, d.users.find(x => x.id === user.id), hostDesign[1])); return send(res, 200, { ok: true }); }
      const body = await readBody(req);
      const design = await store.write(d => saveHostDesign(d, d.users.find(x => x.id === user.id), hostDesign[1], body));
      return send(res, 200, { design });
    }
    const hostEvOne = /^\/api\/host\/events\/([\w-]+)$/.exec(p);
    if (hostEvOne && (m === 'PATCH' || m === 'DELETE')) {
      const { user } = await hostAuth(req);
      if (m === 'DELETE') { await store.write(d => deleteHostEvent(d, d.users.find(x => x.id === user.id), hostEvOne[1])); return send(res, 200, { ok: true }); }
      const body = await readBody(req);
      const r = await store.write(d => { const x = updateHostEvent(d, d.users.find(y => y.id === user.id), hostEvOne[1], body); return { changes: x.changes, notified: x.notified }; });
      if (r.notified) dispatchInviteSms().catch(() => {});
      return send(res, 200, { ...r, event: hostEventsView(store.read(), user).find(e => e.id === hostEvOne[1]) });
    }
    const hostEvAct = /^\/api\/host\/events\/([\w-]+)\/(cancel|remind|close)$/.exec(p);
    if (hostEvAct && m === 'POST') {
      const { user } = await hostAuth(req);
      const body = await readBody(req);
      const r = await store.write(d => {
        const u = d.users.find(x => x.id === user.id);
        if (hostEvAct[2] === 'cancel') { const x = cancelHostEvent(d, u, hostEvAct[1], body); return { cancelledInvitations: x.cancelledInvitations, abandonedOrders: x.abandonedOrders }; }
        if (hostEvAct[2] === 'close') { const ev = closeHostEvent(d, u)(hostEvAct[1]); return { closed: true, status: ev.status }; }
        return remindPending(d, u, hostEvAct[1]);
      });
      dispatchInviteSms().catch(() => {});
      return send(res, 200, r);
    }
    const hostInvAct = /^\/api\/host\/invitations\/([\w-]+)(?:\/(resend|regenerate))?$/.exec(p);
    if (hostInvAct && ((hostInvAct[2] && m === 'POST') || (!hostInvAct[2] && m === 'PATCH'))) {
      const { user } = await hostAuth(req);
      const body = hostInvAct[2] ? {} : await readBody(req);
      await store.write(d => (hostInvAct[2] === 'regenerate' ? regenerateQr : hostInvAct[2] ? resendInvitation : editInvitation)(d, d.users.find(x => x.id === user.id), hostInvAct[1], body));
      dispatchInviteSms().catch(() => {});
      return send(res, 200, { ok: true });
    }
    const hostCancel = /^\/api\/host\/invitations\/([\w-]+)\/cancel$/.exec(p);
    if (hostCancel && m === 'POST') {
      const { user } = await hostAuth(req);
      await store.write(d => cancelHostInvitation(d, d.users.find(x => x.id === user.id), hostCancel[1]));
      return send(res, 200, { ok: true });
    }
    if (p === '/api/admin/kyc' && m === 'GET') {
      const { user } = await requireUser(req);
      return send(res, 200, { items: kycQueue(store.read(), user) });
    }
    const kycRoute = /^\/api\/admin\/kyc\/([\w-]+)\/(decision|document|revoke)$/.exec(p);
    if (kycRoute) {
      const { user } = await requireUser(req);
      if ((kycRoute[2] === 'decision' || kycRoute[2] === 'revoke') && m === 'POST') {
        const body = await readBody(req);
        const kyc = await store.write(d => (kycRoute[2] === 'decision' ? decideKyc : revokeKyc)(d, d.users.find(x => x.id === user.id), kycRoute[1], body));
        // Le titulaire est prévenu par SMS (au mieux : la décision est déjà enregistrée).
        if (notifier?.sms && notifier.mode !== 'off' && kyc.phone) notifier.sms(kyc.phone, kycDecisionSms(kyc)).catch(() => {});
        return send(res, 200, { kyc: { status: kyc.status, reason: kyc.reason, decidedAt: kyc.decidedAt } });
      }
      if (kycRoute[2] === 'document' && m === 'GET') {
        const media = await store.write(d => kycDocument(d, d.users.find(x => x.id === user.id), kycRoute[1], String(url.searchParams.get('which') || 'front')));
        const buf = Buffer.from(media.data, 'base64');
        res.writeHead(200, { 'Content-Type': media.mime, 'Content-Length': buf.length, 'Cache-Control': 'no-store', ...SECURITY_HEADERS, 'Content-Security-Policy': "default-src 'none'" });
        return res.end(buf);
      }
    }

    // ----- Export des données (3.10.93) : CSV ou Excel, mêmes droits que l'écran, tracé dans le journal d'audit -----
    if (p === '/api/export' && m === 'GET') {
      const { user } = await requireUser(req);
      return send(res, 200, { datasets: exportsFor(user) });
    }
    const exportMatch = /^\/api\/export\/([a-z-]{3,30})$/.exec(p);
    if (exportMatch && m === 'GET') {
      const { user } = await requireUser(req);
      const c = exportRate.get(user.id) || { n: 0, t: Date.now() };
      if (Date.now() - c.t > 60_000) { c.n = 0; c.t = Date.now(); }
      if (++c.n > 10) throw new HttpError(429, 'Trop d\'exports en une minute : patientez un instant.');
      exportRate.set(user.id, c);
      const format = url.searchParams.get('format') === 'xlsx' ? 'xlsx' : 'csv';
      let out;
      try { out = buildExport(store.read(), user, exportMatch[1], Object.fromEntries(url.searchParams)); }
      catch (e) { if (e.status && !(e instanceof HttpError)) throw new HttpError(e.status, e.message); throw e; }
      await store.write(d => { audit(d, user, 'Export de données', `${out.label} — ${out.rows.length} ligne(s) — ${format.toUpperCase()}${out.filters.from || out.filters.to ? ` — ${out.filters.from || '…'} → ${out.filters.to || '…'}` : ''}${out.filters.eventId ? ' — un événement' : ''}${out.truncated ? ' — tronqué' : ''}`); });
      const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Kinshasa' });
      const body = format === 'xlsx' ? toXlsx(out.label, out.headers, out.rows) : toCsv(out.headers, out.rows);
      res.writeHead(200, { 'Content-Type': format === 'xlsx' ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' : 'text/csv; charset=utf-8', 'Content-Length': body.length, 'Content-Disposition': `attachment; filename="tnb-${exportMatch[1]}-${day}.${format}"`, 'Cache-Control': 'no-store', 'X-Export-Rows': String(out.rows.length), 'X-Export-Truncated': out.truncated ? '1' : '0', ...SECURITY_HEADERS });
      return res.end(body);
    }

    // ----- Pièces justificatives des établissements (3.10.93) : chiffrées ; contenu lisible par l'équipe de validation seule -----
    if (p === '/api/pieces/kinds' && m === 'GET') {
      await requireUser(req);
      return send(res, 200, { kinds: PIECE_KINDS, maxBytes: MAX_PIECE_BYTES, maxPerAccount: MAX_PIECES_PER_ACCOUNT, formats: ['PDF', 'JPG', 'PNG', 'WebP', 'Word (docx, doc)', 'Excel (xlsx)'], encrypted: hasDataKey(), required: store.read().settings.orgDocsRequired === true });
    }
    const pieceFor = /^\/api\/pieces\/for\/([\w-]+)$/.exec(p);
    if (pieceFor && m === 'GET') {
      const { user } = await requireUser(req);
      return send(res, 200, { pieces: listPieces(store.read(), user, pieceFor[1]) });
    }
    if (pieceFor && m === 'POST') {
      const { user } = await requireUser(req);
      // Droits contrôlés AVANT de lire le fichier : un compte sans droit ne fait pas lire 7 Mo au serveur.
      listPieces(store.read(), user, pieceFor[1]);
      const body = await readBody(req, Math.ceil(MAX_PIECE_BYTES * 1.4) + 4096);
      const raw = String(body.data ?? '').replace(/^data:[^,]*,/, '').replace(/\s/g, '');
      if (!raw || raw.length > Math.ceil(MAX_PIECE_BYTES * 1.4) || !/^[A-Za-z0-9+/]+={0,2}$/.test(raw)) throw new HttpError(400, 'Fichier absent ou illisible.');
      const buf = Buffer.from(raw, 'base64');
      if (buf.length > MAX_PIECE_BYTES) throw new HttpError(413, `Fichier trop lourd (${Math.round(MAX_PIECE_BYTES / 1048576)} Mo au plus).`);
      const type = detectPieceType(buf);
      if (!type) throw new HttpError(400, 'Format non accepté : envoyez un PDF, une image (JPG, PNG, WebP), un document Word ou un classeur Excel.');
      if (type.error) throw new HttpError(400, type.error);
      // 3.10.93 : analyse antivirus (ClamAV) si elle est configurée : un fichier infecté n'est jamais conservé.
      if (antivirus) {
        const av = await antivirus.scan(buf);
        if (av.status === 'infected') {
          await store.write(d => { audit(d, user, 'Pièce justificative refusée (antivirus)', `compte ${pieceFor[1]} — ${String(av.signature).slice(0, 80)}`); });
          throw new HttpError(422, 'Fichier refusé : l\'analyse antivirus y a trouvé un programme malveillant.');
        }
        if (av.status === 'error') {
          console.warn(`Antivirus : analyse impossible (${av.error}).`);
          if (antivirus.required) throw new HttpError(503, 'Analyse antivirus momentanément indisponible : réessayez dans quelques minutes.');
        }
      }
      const kind = String(body.kind ?? 'autre');
      const sealed = sealBuffer(buf);
      const id = `pce-${crypto.randomBytes(12).toString('hex')}`;
      vault.put(id, sealed.blob);
      try {
        const piece = await store.write(d => addPieceRecord(d, user, pieceFor[1], { id, kind, name: safePieceName(body.name, type.ext), mime: type.mime, size: buf.length, sha256: crypto.createHash('sha256').update(buf).digest('hex'), key: sealed.key }));
        return send(res, 201, { piece });
      } catch (e) { vault.remove(id); throw e; }
    }
    const pieceOne = /^\/api\/pieces\/(pce-[a-f0-9]{24})(?:\/(file|review))?$/.exec(p);
    if (pieceOne) {
      const { user } = await requireUser(req);
      const [, pid, sub] = pieceOne;
      if (sub === 'file' && m === 'GET') {
        const rec = await store.write(d => pieceForReading(d, user, pid));
        const buf = openBuffer(vault.get(pid), rec.key);
        if (crypto.createHash('sha256').update(buf).digest('hex') !== rec.sha256) throw new HttpError(500, 'Pièce altérée : l\'empreinte ne correspond plus. Ne l\'utilisez pas.');
        const inline = rec.mime.startsWith('image/');
        res.writeHead(200, { 'Content-Type': rec.mime, 'Content-Length': buf.length, 'Content-Disposition': `${inline ? 'inline' : 'attachment'}; filename="${rec.name.replace(/[^\w. -]/g, '_')}"`, 'Cache-Control': 'no-store', ...SECURITY_HEADERS, 'Content-Security-Policy': "default-src 'none'; sandbox" });
        return res.end(buf);
      }
      if (sub === 'review' && m === 'POST') {
        const body = await readBody(req);
        return send(res, 200, { piece: await store.write(d => reviewPiece(d, user, pid, body)) });
      }
      if (!sub && m === 'DELETE') {
        const id = await store.write(d => removePieceRecord(d, user, pid));
        vault.remove(id);
        return send(res, 200, { ok: true });
      }
    }

    // ----- Vie privée : chaque utilisateur peut télécharger ses données ; un client peut supprimer son compte -----
    if (p === '/api/me/donnees' && m === 'GET') {
      const { user } = await requireUser(req);
      const data = exportPersonalData(store.read(), user);
      await store.write(d => { audit(d, user, 'Export de ses données personnelles', user.login); });
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': 'attachment; filename="mes-donnees-ticketndebiso.json"', 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
      return res.end(JSON.stringify(data, null, 2));
    }
    if (p === '/api/me/supprimer' && m === 'POST') {
      const { user } = await requireUser(req);
      if (user.role !== CLIENT) throw new HttpError(403, 'Seuls les comptes clients se suppriment eux-mêmes ; pour le personnel, voyez l\'administrateur.');
      const body = await readBody(req);
      if (!(await verifyPassword(body.password, user.passwordHash))) throw new HttpError(401, 'Mot de passe incorrect.');
      await store.write(d => { anonymizeClient(d, d.users.find(x => x.id === user.id)); });
      return send(res, 200, { ok: true }, { 'Set-Cookie': clearCookie(req) });
    }

    // Photo d'un événement (billetterie publique). Identifiant aléatoire : mise en cache illimitée.
    const mediaMatch = /^\/api\/public\/media\/(img-[a-f0-9]{24})$/.exec(p);
    if (mediaMatch && m === 'GET') {
      const media = (store.read().media || []).find(x => x.id === mediaMatch[1]);
      if (!media) throw new HttpError(404, 'Image introuvable.');
      const buf = Buffer.from(media.data, 'base64');
      res.writeHead(200, { 'Content-Type': media.mime, 'Content-Length': buf.length, 'Cache-Control': 'public, max-age=31536000, immutable', ...SECURITY_HEADERS, 'Content-Security-Policy': "default-src 'none'" });
      return res.end(buf);
    }
    // Anti-robots des formulaires publics : défi de « preuve de travail » (server/captcha.mjs). Désactivé : { required: false }.
    if (p === '/api/public/captcha' && m === 'GET') {
      if (!captcha) return send(res, 200, { required: false });
      const k = `captcha|${clientIp(req)}`;
      const c = chatRate.get(k) || { n: 0, t: Date.now() };
      if (Date.now() - c.t > 60_000) { c.n = 0; c.t = Date.now(); }
      if (++c.n > 30) throw new HttpError(429, 'Trop de demandes : patientez une minute.');
      chatRate.set(k, c);
      return send(res, 200, captcha.issue());
    }
    // Formulaire « Nous contacter » : 5 messages par heure et par adresse.
    if (p === '/api/public/contact' && m === 'POST') {
      const ip = clientIp(req);
      const k = `contact|${ip}`;
      const c = ipSignups.get(k) || { n: 0, t: Date.now() };
      if (Date.now() - c.t > 3600_000) { c.n = 0; c.t = Date.now(); }
      if (c.n >= 5) throw new HttpError(429, 'Trop de messages envoyés depuis cette connexion : réessayez dans une heure, ou appelez-nous.');
      const body = await readBody(req, 16 * 1024);
      if (body.website) return send(res, 201, { ok: true }); // champ piège invisible : robot
      if (captcha) { const bad = captcha.check(body.captcha); if (bad) throw new HttpError(400, bad); }
      const r = await store.write(d => createContactMessage(d, body));
      c.n++; ipSignups.set(k, c);
      return send(res, 201, { ok: true, id: r.id, topics: CONTACT_TOPICS });
    }

    // Chat en direct avec le support (3.10.93). Le visiteur n'a pas de compte : jeton secret renvoyé à l'ouverture.
    // Limites : 5 conversations par heure et par adresse ; 30 messages par 10 minutes et par conversation ; relevé des
    // réponses 40 fois par minute et par adresse au plus (le navigateur interroge toutes les 4 s).
    if (p === '/api/public/chat' && m === 'POST') {
      const ip = clientIp(req);
      const k = `chat|${ip}`;
      const c = ipSignups.get(k) || { n: 0, t: Date.now() };
      if (Date.now() - c.t > 3600_000) { c.n = 0; c.t = Date.now(); }
      if (c.n >= 5) throw new HttpError(429, 'Trop de conversations ouvertes depuis cette connexion : réessayez dans une heure, ou appelez-nous.');
      const body = await readBody(req, 8 * 1024);
      if (body.website) return send(res, 201, { ok: true });
      if (captcha) { const bad = captcha.check(body.captcha); if (bad) throw new HttpError(400, bad); }
      const r = await store.write(d => chatStart(d, body, supportOnline()));
      c.n++; ipSignups.set(k, c);
      // Prévenus par e-mail : le Support Client TNB (adresse renseignée) ; à défaut, les administrateurs.
      const staff = store.read().users.filter(u => u.active !== false && u.email);
      const notify = staff.filter(u => u.role === SUPPORT_ROLE);
      for (const a of (notify.length ? notify : staff.filter(u => u.role === 'admin'))) {
        mailTo(a.email, `[${brandOf(store.read().settings).brandName}] Nouveau chat en direct`, `Un visiteur vient d'ouvrir une conversation. Cliquez sur « Je prends la main » dans l'onglet Discussions pour lui répondre.`).catch(() => {});
      }
      return send(res, 201, { id: r.id, token: r.token, chat: r.chat });
    }
    const chatPub = /^\/api\/public\/chat\/([\w-]{1,60})\/(send|poll)$/.exec(p);
    if (chatPub && m === 'POST') {
      const ip = clientIp(req);
      const body = await readBody(req, 8 * 1024);
      if (chatPub[2] === 'poll') {
        const k = `chatpoll|${ip}`;
        const c = chatRate.get(k) || { n: 0, t: Date.now() };
        if (Date.now() - c.t > 60_000) { c.n = 0; c.t = Date.now(); }
        if (++c.n > 40) throw new HttpError(429, 'Trop de relevés : patientez quelques secondes.');
        chatRate.set(k, c);
        return send(res, 200, chatVisitorPoll(store.read(), chatPub[1], String(body.token || ''), body.since, supportOnline()));
      }
      const k = `chatmsg|${chatPub[1]}`;
      const c = chatRate.get(k) || { n: 0, t: Date.now() };
      if (Date.now() - c.t > 600_000) { c.n = 0; c.t = Date.now(); }
      if (c.n >= 30) throw new HttpError(429, 'Trop de messages en peu de temps : patientez quelques minutes.');
      const r = await store.write(d => chatVisitorPost(d, chatPub[1], String(body.token || ''), body.text));
      c.n++; chatRate.set(k, c);
      return send(res, 201, r);
    }
    // Administrateur : conversations du chat (relevées toutes les quelques secondes par l'écran « Chat »).
    if (p === '/api/chats' && m === 'GET') {
      const { user } = await requireUser(req);
      const list = chatAdminList(store.read(), user);
      if (user.role === SUPPORT_ROLE) supportSeen.set(user.id, Date.now()); // présent : le visiteur voit « un conseiller est en ligne »
      return send(res, 200, { ...list, online: supportOnline() });
    }
    // Historique : chaque conseiller exporte SES discussions (JSON pour réimporter, CSV ou Excel pour lire) ; tracé dans le journal d'audit.
    if (p === '/api/chats/export' && m === 'GET') {
      const s = await requireUser(req);
      const { user } = s;
      if (user.role !== 'admin' && user.role !== SUPPORT_ROLE) throw new HttpError(403, 'Réservé au Support Client TNB et à l\'administrateur.');
      requireConfirmed(s); // des données personnelles quittent la plateforme
      const c = exportRate.get(user.id) || { n: 0, t: Date.now() };
      if (Date.now() - c.t > 60_000) { c.n = 0; c.t = Date.now(); }
      if (++c.n > 10) throw new HttpError(429, 'Trop d\'exports en une minute : patientez un instant.');
      exportRate.set(user.id, c);
      const f = url.searchParams.get('format');
      const format = f === 'csv' || f === 'xlsx' ? f : 'json';
      const day = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Kinshasa' });
      let body, type;
      const out = await store.write(d => {
        const bundle = chatExportBundle(d, user);
        audit(d, user, 'Chat : historique exporté', `${bundle.count} discussion(s) — ${format.toUpperCase()}`);
        return { bundle, rows: format === 'json' ? null : chatExportRows(d, user) };
      });
      if (format === 'json') { body = Buffer.from(JSON.stringify(out.bundle, null, 1), 'utf8'); type = 'application/json; charset=utf-8'; }
      else if (format === 'csv') { body = toCsv(CHAT_CSV_HEADERS, out.rows); type = 'text/csv; charset=utf-8'; }
      else { body = toXlsx('Discussions', CHAT_CSV_HEADERS, out.rows); type = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'; }
      res.writeHead(200, { 'Content-Type': type, 'Content-Length': body.length, 'Content-Disposition': `attachment; filename="discussions-support-${day}.${format}"`, 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
      return res.end(body);
    }
    if (p === '/api/chats/import' && m === 'POST') {
      const s = await requireUser(req);
      const { user } = s;
      if (user.role !== 'admin' && user.role !== SUPPORT_ROLE) throw new HttpError(403, 'Réservé au Support Client TNB et à l\'administrateur.');
      requireConfirmed(s);
      const body = await readBody(req, 6 * 1024 * 1024);
      const r = await store.write(d => chatImport(d, user, body));
      return send(res, 200, r);
    }

    // Compteur de visiteurs (page d'accueil) : le navigateur renvoie les périodes où il a déjà été compté.
    // Les chiffres sont renvoyés si l'administrateur les affiche sur l'accueil, et toujours à l'administrateur.
    if (p === '/api/public/visit' && m === 'POST') {
      const body = await readBody(req, 1024);
      const seen = body && typeof body.seen === 'object' && body.seen ? {
        day: String(body.seen.day ?? '').slice(0, 10), week: String(body.seen.week ?? '').slice(0, 8), month: String(body.seen.month ?? '').slice(0, 7),
      } : null;
      const r = visits.record({ ip: clientIp(req), ua: req.headers['user-agent'], seen });
      const shown = store.read().settings.showVisitorCounter !== false;
      const s = shown ? null : await sessionUser(req);
      const isAdmin = s?.user?.role === 'admin';
      return send(res, 200, { keys: r.keys, ...(shown || isAdmin ? { stats: visits.stats(), shown } : { shown }) });
    }

    // Logos des partenaires de confiance (dossier « partenaires » modifié à la main, voir partners.mjs).
    if (p === '/api/public/partners' && m === 'GET') {
      return send(res, 200, partners ? partners.list() : { title: '', partners: [] }, { 'Cache-Control': 'public, max-age=60' });
    }
    const logoMatch = /^\/api\/public\/partners\/logo\/([^/]{1,100})$/.exec(p);
    if (logoMatch && m === 'GET') {
      let file = '';
      try { file = decodeURIComponent(logoMatch[1]); } catch { throw new HttpError(400, 'Nom de fichier invalide.'); }
      const logo = partners?.logo(file);
      if (!logo) throw new HttpError(404, 'Logo introuvable.');
      res.writeHead(200, { 'Content-Type': logo.type, 'Content-Length': logo.body.length, 'Cache-Control': 'public, max-age=86400', ...SECURITY_HEADERS, 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" });
      return res.end(logo.body);
    }
    // Administrateur : ajout / retrait d'un logo de partenaire depuis l'écran (2.7.0).
    if (p === '/api/partners/logo' && m === 'POST') {
      const s = await requireUser(req);
      if (s.user.role !== 'admin') throw new HttpError(403, 'Réservé à l\'administrateur.');
      if (!partners) throw new HttpError(503, 'Dossier des partenaires non configuré.');
      const body = await readBody(req, 1.5 * 1024 * 1024);
      try { partners.add(body); } catch (e) { throw new HttpError(e.status || 400, e.message); }
      await store.write(d => audit(d, d.users.find(x => x.id === s.user.id), 'Partenaire ajouté (logo)', String(body.name || '').slice(0, 60)));
      return send(res, 201, { ...partners.list(), problems: partners.problems() });
    }
    const delLogo = /^\/api\/partners\/logo\/([^/]{1,100})$/.exec(p);
    if (delLogo && m === 'DELETE') {
      const s = await requireUser(req);
      if (s.user.role !== 'admin') throw new HttpError(403, 'Réservé à l\'administrateur.');
      if (!partners) throw new HttpError(503, 'Dossier des partenaires non configuré.');
      let file = '';
      try { file = decodeURIComponent(delLogo[1]); } catch { throw new HttpError(400, 'Nom de fichier invalide.'); }
      try { partners.remove(file); } catch (e) { throw new HttpError(e.status || 400, e.message); }
      await store.write(d => audit(d, d.users.find(x => x.id === s.user.id), 'Partenaire retiré (logo)', file));
      return send(res, 200, { ...partners.list(), problems: partners.problems() });
    }
    // Administrateur : problèmes relevés dans le dossier des partenaires (fichier mal écrit, logo trop lourd…).
    if (p === '/api/partners/check' && m === 'GET') {
      const s = await sessionUser(req);
      if (s?.user?.role !== 'admin') throw new HttpError(403, 'Réservé à l\'administrateur.');
      partners?.refresh();
      return send(res, 200, { dir: partners?.dir || null, ...(partners ? partners.list() : { title: '', partners: [] }), problems: partners ? partners.problems() : [] });
    }

    if (p === '/api/public/status' && m === 'GET') {
      const db = store.read();
      return send(res, 200, { initialized: db.users.length > 0, organizationName: db.settings.organizationName || '', brand: brandOf(db.settings) });
    }

    // Premier démarrage : création du compte administrateur.
    if (p === '/api/setup' && m === 'POST') {
      const body = await readBody(req);
      if (store.read().users.length > 0) throw new HttpError(409, 'Le serveur est déjà initialisé.');
      if (!setupCode || !safeEqual(String(body.setupCode ?? ''), setupCode)) throw new HttpError(403, 'Code d\'installation incorrect.');
      const login = validateLogin(body.login);
      const name = String(body.name ?? '').trim().slice(0, 120);
      if (!name) throw new HttpError(400, 'Nom obligatoire.');
      const problem = passwordProblem(body.password, login);
      if (problem) throw new HttpError(400, problem);
      // Équipe de validation des reversements : créée EN PREMIER, avec l'administrateur (trois personnes distinctes).
      const teamIn = body.team && typeof body.team === 'object' ? body.team : {};
      const team = TEAM_ROLES.map(role => {
        const spec = teamMemberInput(role, teamIn[role]);
        let tl;
        try { tl = validateLogin(String(teamIn[role]?.login ?? '')); } catch (e) { throw new HttpError(400, `${TEAM_LABEL[role]} : ${e.message}`); }
        return { role, login: tl, ...spec };
      });
      const logins = [login, ...team.map(t => t.login)];
      if (new Set(logins).size !== logins.length) throw new HttpError(400, 'L\'administrateur et les trois membres de l\'équipe doivent avoir quatre identifiants différents (quatre personnes).');
      const passwordHash = await hashPassword(body.password);
      const temps = await Promise.all(team.map(async () => { const t = temporaryPassword(); return { t, h: await hashPassword(t) }; }));
      const admin = await store.write(d => {
        if (d.users.length > 0) throw new HttpError(409, 'Le serveur est déjà initialisé.');
        const now = new Date().toISOString();
        const u = { id: newId('usr'), name, login, phone: String(body.phone ?? '').slice(0, 40), role: 'admin', passwordHash, mustChangePassword: false, active: true, failedAttempts: 0, createdAt: now };
        d.users.push(u);
        team.forEach((t, i) => d.users.push({ id: newId('usr'), name: t.name, login: t.login, email: t.email, phone: t.phone || '', region: t.region, role: t.role, passwordHash: temps[i].h, mustChangePassword: true, active: true, failedAttempts: 0, createdAt: now, createdBy: name }));
        d.settings.organizationName = String(body.organizationName ?? '').trim().slice(0, 120);
        if (!d.settings.financeEmail) d.settings.financeEmail = team.find(t => t.role === 'finance').email;
        audit(d, u, 'Installation', `Compte administrateur créé : ${login} ; équipe de validation : ${team.map(t => `${TEAM_LABEL[t.role]} ${t.login}`).join(', ')}`);
        return u;
      });
      const cookie = await createSession(res, admin.id, req);
      return send(res, 201, { user: selfView(admin), team: team.map((t, i) => ({ role: t.role, label: TEAM_LABEL[t.role], name: t.name, login: t.login, temporaryPassword: temps[i].t })) }, { 'Set-Cookie': cookie });
    }

    if (p === '/api/auth/login' && m === 'POST') {
      const ip = clientIp(req);
      // Échecs par adresse : seuls les ÉCHECS comptent, et une connexion réussie ne les efface pas
      // (sinon il suffirait d'alterner avec son propre compte client pour remettre le compteur à zéro).
      const a = ipAttempts.get(ip);
      if (a && Date.now() - a.t <= 15 * 60_000 && a.n >= IP_FAIL_LIMIT) throw new HttpError(429, 'Trop de tentatives depuis ce poste. Réessayez dans 15 minutes.');

      const body = await readBody(req);
      const login = String(body.login ?? '').trim().toLowerCase();
      const users = store.read().users;
      const asPhone = normalizePhone(login);
      // Saisie au format téléphone : compte client correspondant d'abord.
      const u = (asPhone ? users.find(x => x.login === asPhone) : undefined) || users.find(x => x.login === login);
      const accountKey = (u ? u.login : (asPhone || login)).slice(0, 80);
      // Verrouillage par (compte, adresse) : un inconnu ne peut pas bloquer le vrai titulaire depuis une autre
      // connexion ; et les messages sont identiques que le compte existe ou non (pas d'énumération).
      const failKey = `${accountKey}|${ip}`;
      const f = loginFails.get(failKey);
      const lockedMsg = () => new HttpError(423, `Trop d'essais : réessayez dans ${LOCK_MINUTES} minutes ou demandez à l'administrateur.`);
      if ((f && f.until > Date.now()) || (u && u.lockedUntil && Date.now() < u.lockedUntil)) throw lockedMsg();
      // Compte visé depuis de nombreuses adresses : les adresses qui ont déjà échoué sur ce compte n'ont plus
      // droit qu'à un essai toutes les 10 s (toutes ensemble). Une adresse qui n'a jamais échoué (le vrai
      // titulaire, en général) passe directement : l'attaque ne peut pas l'empêcher de se connecter.
      const acc = accountFails.get(accountKey);
      if (acc && acc.n >= ACCOUNT_LOCK_THRESHOLD && f && Date.now() - acc.last < ACCOUNT_SLOW_MS) {
        throw new HttpError(429, 'Trop d\'essais sur ce compte : patientez quelques secondes puis réessayez.');
      }
      const fail = async () => {
        const now = Date.now();
        const ia = ipAttempts.get(ip);
        if (!ia || now - ia.t > 15 * 60_000) ipAttempts.set(ip, { n: 1, t: now }); else ia.n++;
        const g = loginFails.get(failKey) || { n: 0, until: 0, t: 0 };
        g.t = now;
        if (g.until && g.until <= now) g.until = 0; // blocage précédent terminé
        g.n++;
        if (g.n >= MAX_FAILED_ATTEMPTS) { g.until = now + LOCK_MINUTES * 60_000; g.n = 0; }
        loginFails.set(failKey, g);
        if (loginFails.size > 50_000) for (const [k, v] of loginFails) { if (v.until < now) loginFails.delete(k); if (loginFails.size <= 40_000) break; }
        // Garde-fou global : au-delà du seuil, le compte passe en mode ralenti (et l'administrateur est prévenu).
        const c = accountFails.get(accountKey) || { n: 0, t: now, last: now };
        c.n++; c.t = now; c.last = now;
        accountFails.set(accountKey, c);
        if (accountFails.size > 50_000) for (const k of accountFails.keys()) { accountFails.delete(k); if (accountFails.size <= 40_000) break; }
        if (u && c.n === ACCOUNT_LOCK_THRESHOLD) {
          await store.write(d => { audit(d, d.users.find(y => y.id === u.id), 'Connexion ralentie', `${ACCOUNT_LOCK_THRESHOLD} essais erronés depuis plusieurs adresses (dernière : ${ip})`); });
        }
        if (u && g.until > now && g.n === 0) await store.write(d => { audit(d, d.users.find(y => y.id === u.id), 'Connexion bloquée', `${MAX_FAILED_ATTEMPTS} essais erronés depuis ${ip}`); });
        return g.until > now ? lockedMsg() : new HttpError(401, 'Identifiant ou mot de passe incorrect.');
      };
      if (!u || !u.active) { await burnTime(body.password); throw await fail(); }
      if (!(await verifyPassword(body.password, u.passwordHash))) throw await fail();
      // Double authentification : mot de passe correct, il faut encore le code à 6 chiffres.
      if (u.totpEnabled) {
        if (!body.otp) throw Object.assign(new HttpError(401, 'Code de double authentification requis (application d\'authentification).'), { extra: { needOtp: true } });
        const counter = verifyTotp(u.totpSecret, body.otp);
        if (counter === null || counter <= (u.totpLastCounter || 0)) {
          const err = await fail();
          if (err.status === 423) throw err;
          throw Object.assign(new HttpError(401, 'Code de double authentification incorrect ou déjà utilisé.'), { extra: { needOtp: true } });
        }
        await store.write(d => { d.users.find(y => y.id === u.id).totpLastCounter = counter; });
      }
      loginFails.delete(failKey);
      accountFails.delete(accountKey);
      // Ancien hachage (moins d'itérations) : recalculé maintenant que le mot de passe est connu.
      const rehash = needsRehash(u.passwordHash) ? await hashPassword(body.password) : null;
      await store.write(d => {
        const x = d.users.find(y => y.id === u.id);
        Object.assign(x, { failedAttempts: 0, lockedUntil: undefined, lastLoginAt: new Date().toISOString() });
        if (rehash) x.passwordHash = rehash;
        if (x.role !== CLIENT) audit(d, x, 'Connexion', `${x.login}${x.totpEnabled ? ' (double authentification)' : ''}`);
      });
      const cookie = await createSession(res, u.id, req);
      return send(res, 200, { user: selfView(store.read().users.find(x => x.id === u.id)) }, { 'Set-Cookie': cookie });
    }

    if (p === '/api/auth/logout' && m === 'POST') {
      const token = cookieOf(req);
      if (token) {
        const h = hashToken(token);
        await store.write(d => {
          const ses = d.sessions.find(x => x.tokenHash === h);
          const who = ses && d.users.find(x => x.id === ses.userId);
          if (who && who.role !== CLIENT) audit(d, who, 'Déconnexion', who.login);
          d.sessions = d.sessions.filter(x => x.tokenHash !== h);
        });
      }
      return send(res, 200, { ok: true }, { 'Set-Cookie': clearCookie(req) });
    }

    // ----- Vérification du compte (3.0.0) : lien reçu par e-mail, ou Google ; plus de SMS -----
    // Ouverture du lien (sans session : l'utilisateur peut cliquer depuis son téléphone ou un autre navigateur).
    // L'ouverture seule ne valide rien (les antivirus et Gmail « visitent » les liens) : le bouton « Confirmer » envoie ce POST.
    if (p === '/api/public/verify-link' && m === 'POST') {
      const body = await readBody(req);
      const t = String(body.t ?? '');
      const dot = t.indexOf('.');
      if (dot < 1 || t.length > 200) throw new HttpError(400, 'Lien invalide.');
      const uid = t.slice(0, dot), token = t.slice(dot + 1);
      const r = await store.write(d => {
        const out = checkCode(d, uid, 'email', token);
        if (out.ok) audit(d, d.users.find(x => x.id === uid), 'E-mail vérifié (lien)', uid);
        return out;
      });
      if (r.error) throw new HttpError(r.status, r.error);
      return send(res, 200, { ok: true });
    }
    // Aucune adresse (ancien compte) ou adresse mal saisie : on la (re)définit tant qu'elle n'est pas vérifiée, puis on envoie le lien.
    if (p === '/api/verify/email' && m === 'POST') {
      const { user } = await requireUser(req);
      if (!mustVerify(user).includes('email')) throw new HttpError(400, 'Rien à vérifier : ce compte est déjà vérifié.');
      const body = await readBody(req);
      const email = String(body.email ?? '').trim().toLowerCase().slice(0, 120);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, 'Adresse e-mail invalide.');
      await store.write(d => {
        const me = d.users.find(x => x.id === user.id);
        if (d.users.some(x => x.id !== me.id && (String(x.email || '').toLowerCase() === email || String(x.login).toLowerCase() === email))) throw new HttpError(409, 'Cette adresse est déjà utilisée par un autre compte.');
        me.email = email; me.verifyCodes = undefined;
        audit(d, me, 'E-mail modifié', me.id);
      });
      return send(res, 200, await sendCode(user.id, 'email', req));
    }
    // « Vérifier avec Google » : le jeton est contrôlé par le serveur auprès de Google ; l'adresse doit être la même.
    if (p === '/api/verify/google' && m === 'POST') {
      const { user } = await requireUser(req);
      if (!mustVerify(user).includes('email')) throw new HttpError(400, 'Rien à vérifier : ce compte est déjà vérifié.');
      const body = await readBody(req);
      let g;
      try { g = await verifyGoogle(String(body.credential || '')); } catch (e) { throw e instanceof HttpError ? e : new HttpError(401, 'Jeton Google refusé.'); }
      const r = await store.write(d => {
        const out = verifyWithGoogle(d, user.id, g);
        if (out.ok) audit(d, d.users.find(x => x.id === user.id), 'E-mail vérifié (Google)', user.login);
        return out;
      });
      if (r.error) throw new HttpError(r.status, r.error);
      return send(res, 200, { user: selfView(store.read().users.find(x => x.id === user.id)) });
    }
    if (p === '/api/verify/send' && m === 'POST') {
      const { user } = await requireUser(req);
      const body = await readBody(req);
      const pending = mustVerify(user);
      const channel = ['phone', 'email'].includes(body.channel) ? body.channel : pending[0];
      if (!channel || !pending.includes(channel)) throw new HttpError(400, 'Rien à vérifier : ce compte est déjà vérifié.');
      if (channel === 'email' && !user.email && !String(user.login).includes('@')) throw new HttpError(400, 'Indiquez d\'abord votre adresse e-mail.');
      return send(res, 200, await sendCode(user.id, channel, req));
    }
    // Code SMS (OTP) saisi par l'utilisateur : prouve que le numéro lui appartient.
    if (p === '/api/verify/confirm' && m === 'POST') {
      const { user } = await requireUser(req);
      const body = await readBody(req);
      if (body.channel !== 'phone') throw new HttpError(400, 'Le e-mail se confirme avec le lien reçu.');
      const r = await store.write(d => {
        const out = checkCode(d, user.id, 'phone', String(body.code ?? '').trim());
        if (out.ok) audit(d, d.users.find(x => x.id === user.id), 'Téléphone vérifié', user.login);
        return out;
      });
      if (r.error) throw new HttpError(r.status, r.error);
      return send(res, 200, { user: selfView(store.read().users.find(x => x.id === user.id)) });
    }
    const vm = /^\/api\/users\/([\w-]+)\/verify$/.exec(p);
    if (vm && m === 'POST') {
      // Administrateur : vérification manuelle, après contrôle par téléphone (SMS ou e-mail qui n'arrive pas).
      const s = await requireUser(req);
      if (s.user.role !== 'admin') throw new HttpError(403, 'Réservé à l\'administrateur.');
      requireConfirmed(s);
      const body = await readBody(req);
      const channel = body.channel === 'email' ? 'email' : 'phone';
      const ok = await store.write(d => {
        const done = markVerified(d, vm[1], channel, s.user.login);
        if (done) audit(d, s.user, 'Vérification manuelle', `${d.users.find(x => x.id === vm[1]).login} — ${channel === 'phone' ? 'téléphone' : 'e-mail'}`);
        return done;
      });
      if (!ok) throw new HttpError(404, 'Compte introuvable.');
      return send(res, 200, { ok: true });
    }

    if (p === '/api/auth/me' && m === 'GET') {
      const s = await sessionUser(req);
      if (!s) throw new HttpError(401, 'Non connecté.');
      return send(res, 200, { user: selfView(s.user) });
    }

    if (p === '/api/auth/password' && m === 'POST') {
      const s = await requireUser(req, { allowPasswordChange: true });
      const body = await readBody(req);
      if (!(await verifyPassword(body.currentPassword, s.user.passwordHash))) throw new HttpError(401, 'Mot de passe actuel incorrect.');
      const problem = passwordProblem(body.newPassword, s.user.login);
      if (problem) throw new HttpError(400, problem);
      if (body.newPassword === body.currentPassword) throw new HttpError(400, 'Choisissez un mot de passe différent du mot de passe actuel.');
      const passwordHash = await hashPassword(body.newPassword);
      await store.write(d => {
        const x = d.users.find(y => y.id === s.user.id);
        Object.assign(x, { passwordHash, mustChangePassword: false });
        d.sessions = d.sessions.filter(t => t.userId !== x.id || t.tokenHash === s.tokenHash); // déconnecte les autres postes
        audit(d, x, 'Mot de passe changé', x.login);
      });
      return send(res, 200, { user: selfView(store.read().users.find(x => x.id === s.user.id)) });
    }

    // ----- Confirmation d'identité avant une action sensible -----
    if (p === '/api/auth/confirm' && m === 'POST') {
      const s = await requireUser(req);
      const body = await readBody(req);
      const bad = async msg => {
        const n = (confirmFails.get(s.tokenHash) || 0) + 1;
        confirmFails.set(s.tokenHash, n);
        if (n >= MAX_FAILED_ATTEMPTS) { // trop d'erreurs : la session est fermée (poste resté ouvert ?)
          confirmFails.delete(s.tokenHash);
          await store.write(d => {
            d.sessions = d.sessions.filter(x => x.tokenHash !== s.tokenHash);
            audit(d, d.users.find(y => y.id === s.user.id), 'Session fermée', `${MAX_FAILED_ATTEMPTS} confirmations d'identité erronées`);
          });
          throw new HttpError(401, 'Trop d\'erreurs : vous avez été déconnecté. Reconnectez-vous.');
        }
        throw new HttpError(400, msg);
      };
      if (!(await verifyPassword(body.password, s.user.passwordHash))) return bad('Mot de passe incorrect.');
      let counter = null;
      if (s.user.totpEnabled) {
        counter = verifyTotp(s.user.totpSecret, body.otp);
        if (counter === null || counter <= (s.user.totpLastCounter || 0)) return bad('Code de double authentification incorrect ou déjà utilisé.');
      }
      confirmFails.delete(s.tokenHash);
      await store.write(d => {
        const sess = d.sessions.find(x => x.tokenHash === s.tokenHash);
        if (sess) sess.confirmedAt = Date.now();
        if (counter !== null) d.users.find(y => y.id === s.user.id).totpLastCounter = counter;
      });
      return send(res, 200, { ok: true, validForSeconds: CONFIRM_TTL_MS / 1000 });
    }
    if (p === '/api/auth/confirmed' && m === 'GET') {
      requireConfirmed(await requireUser(req));
      return send(res, 200, { ok: true });
    }

    // ----- Double authentification (administrateurs et organisateurs) -----
    if (p === '/api/auth/2fa/setup' && m === 'POST') {
      const s2 = await requireUser(req);
      const { user } = s2;
      // Identité confirmée récemment (mot de passe) : une session volée ne peut pas lier SON téléphone au compte.
      requireConfirmed(s2);
      // Équipe de validation comprise (2.9.0) : la double authentification lui est exigée en exploitation.
      if (!['admin', 'organizer', SUPPORT_ROLE, ...TEAM_ROLES].includes(user.role)) throw new HttpError(403, 'Double authentification réservée aux administrateurs, aux organisateurs, au Support Client TNB et à l\'équipe de validation.');
      if (user.totpEnabled) throw new HttpError(409, 'Double authentification déjà activée : désactivez-la d\'abord (mot de passe + code) pour changer de téléphone.');
      const secret = newTotpSecret();
      await store.write(d => { d.users.find(x => x.id === user.id).totpPending = sealSecret(secret); });
      const issuer = store.read().settings.brandName || 'Ticket Nde Biso';
      return send(res, 200, { secret, uri: otpauthUri(secret, user.login, issuer) });
    }
    if (p === '/api/auth/2fa/enable' && m === 'POST') {
      const s2 = await requireUser(req);
      const { user } = s2;
      requireConfirmed(s2);
      const body = await readBody(req);
      const counter = verifyTotp(user.totpPending, body.code);
      if (counter === null) throw new HttpError(400, 'Code incorrect : vérifiez l\'heure du téléphone et réessayez.');
      const u = await store.write(d => {
        const x = d.users.find(y => y.id === user.id);
        Object.assign(x, { totpSecret: x.totpPending, totpPending: undefined, totpEnabled: true, totpLastCounter: counter });
        // Les autres sessions ouvertes (peut-être volées) sont fermées : elles devront passer par la 2FA.
        d.sessions = d.sessions.filter(t => t.userId !== x.id || t.tokenHash === s2.tokenHash);
        audit(d, x, 'Double authentification activée', x.login);
        return x;
      });
      return send(res, 200, { user: selfView(u) });
    }
    if (p === '/api/auth/2fa/disable' && m === 'POST') {
      const s2 = await requireUser(req);
      const { user } = s2;
      const body = await readBody(req);
      if (needs2fa({ ...user, totpEnabled: false })) throw new HttpError(409, 'La double authentification est obligatoire pour ce compte : elle ne peut pas être désactivée.');
      if (!(await verifyPassword(body.password, user.passwordHash))) throw new HttpError(401, 'Mot de passe incorrect.');
      const dc = verifyTotp(user.totpSecret, body.code);
      if (dc === null || dc <= (user.totpLastCounter || 0)) throw new HttpError(400, 'Code de double authentification incorrect ou déjà utilisé.');
      const u = await store.write(d => {
        const x = d.users.find(y => y.id === user.id);
        Object.assign(x, { totpSecret: undefined, totpPending: undefined, totpEnabled: false });
        d.sessions = d.sessions.filter(t => t.userId !== x.id || t.tokenHash === s2.tokenHash);
        audit(d, x, 'Double authentification désactivée', x.login);
        return x;
      });
      return send(res, 200, { user: selfView(u) });
    }

    // ----- Données (toutes protégées) -----
    if (p === '/api/state' && m === 'GET') {
      const { user } = await requireUser(req);
      const since = Number(url.searchParams.get('since'));
      const db = store.read();
      if (since && since === db.version) return send(res, 200, { unchanged: true, version: db.version });
      // Même vue pour tous les agents, tous les administrateurs, ou un même organisateur : calculée
      // une seule fois par version de la base, puis servie telle quelle (déjà compressée).
      // 2.10.0 : agent à un portique VIP ou VVIP → liste réduite aux billets VIP et VVIP (?liste=premium).
      const premium = user.role === 'agent' && url.searchParams.get('liste') === 'premium';
      const scope = user.role === 'agent' ? (premium ? 'agent:premium' : 'agent') : user.role === 'admin' ? 'admin' : user.role === 'organizer' ? `org:${user.id}` : isTeam(user) ? `team:${user.role}` : null;
      if (!scope) return send(res, 200, stateFor(db, user, { premium }));
      let c = stateCache.get(scope);
      const reuse = !!since && !!c && c.version !== db.version && c.json.length > BIG_STATE_BYTES && Date.now() - c.builtAt < BIG_STATE_MS;
      if (reuse && since === c.version) return send(res, 200, { unchanged: true, version: since });
      if (!reuse && (!c || c.version !== db.version)) {
        const json = JSON.stringify(stateFor(db, user, { premium }));
        c = { version: db.version, json, builtAt: Date.now(), gz: json.length > 32 * 1024 ? zlib.gzipSync(json, { level: 1 }) : null };
        stateCache.set(scope, c);
        if (stateCache.size > 50) stateCache.delete(stateCache.keys().next().value);
      }
      const headers = { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', Vary: 'Accept-Encoding', ...SECURITY_HEADERS };
      if (c.gz && /\bgzip\b/.test(String(req.headers['accept-encoding'] || ''))) { res.writeHead(200, { ...headers, 'Content-Encoding': 'gzip' }); return res.end(c.gz); }
      res.writeHead(200, headers);
      return res.end(c.json);
    }

    // 3.10.93 : flux temps réel des entrées (Server-Sent Events). Un portique qui accepte un billet le signale tout de suite aux autres.
    if (p === '/api/scan/stream' && m === 'GET') {
      const s = await requireUser(req);
      const { user } = s;
      if (!['admin', 'organizer', 'agent'].includes(user.role)) throw new HttpError(403, 'Action non autorisée pour votre rôle.');
      const evOf = id => store.read().events.find(e => e.id === id);
      const ok = scanHub.attach(req, res, user, {
        full: user.role !== 'agent',
        canSee: id => (user.role !== 'organizer' || canManageEvent(user, evOf(id))) && (user.role === 'admin' || canViewEventDetails(store.read(), user, evOf(id))),
        valid: () => { const x = store.read().sessions.find(z => z.tokenHash === s.tokenHash); const uu = x && store.read().users.find(z => z.id === x.userId); return !!(uu && uu.active); },
      });
      if (!ok) throw new HttpError(503, 'Trop de connexions temps réel : la synchronisation périodique prend le relais.');
      return; // la réponse reste ouverte
    }

    // 3.10.93 : résumé du contrôle d'accès (agents, organisateurs, administrateur) : totaux seulement, calculé une fois par version de la base.
    if (p === '/api/scan/summary' && m === 'GET') {
      const { user } = await requireUser(req);
      const db = store.read();
      const eventId = String(url.searchParams.get('eventId') || '').slice(0, 80);
      const key = `${user.role === 'agent' || user.role === 'admin' ? user.role : user.id}:${eventId}`;
      let c = summaryCache.get(key);
      if (!c || c.version !== db.version) {
        c = { version: db.version, body: { result: scanSummary(db, user, eventId), version: db.version } };
        summaryCache.set(key, c);
        if (summaryCache.size > 200) summaryCache.delete(summaryCache.keys().next().value);
      }
      return send(res, 200, c.body);
    }

    // Comptes (administrateur)
    if (p === '/api/users' && m === 'POST') {
      const s = await requireUser(req);
      const { user } = s;
      if (user.role !== 'admin') throw new HttpError(403, 'Réservé à l\'administrateur.');
      const body = await readBody(req);
      // Nouvel administrateur ou membre de l'équipe de validation (argent) : confirmation d'identité.
      if (body.role === 'admin' || TEAM_ROLES.includes(body.role)) requireConfirmed(s);
      const login = validateLogin(body.login);
      const name = String(body.name ?? '').trim().replace(/[<>]/g, '').slice(0, 120);
      if (!name) throw new HttpError(400, 'Nom obligatoire.');
      if (!ROLES.includes(body.role)) throw new HttpError(400, 'Rôle invalide.');
      const teamSpec = TEAM_ROLES.includes(body.role) ? teamMemberInput(body.role, body) : null;
      // Support Client TNB : e-mail facultatif (alerte à l'arrivée d'un nouveau message dans la file).
      let supportSpec = null;
      if (body.role === SUPPORT_ROLE) {
        const em = String(body.email ?? '').trim().toLowerCase().slice(0, 120);
        if (em && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) throw new HttpError(400, 'Adresse e-mail invalide.');
        supportSpec = { email: em || undefined };
      }
      // Organisateur ou partenaire : compte ouvert seulement après vérification des documents, l'équipe de
      // validation des reversements en place.
      let organizerSpec = null;
      if (body.role === 'organizer') {
        const docs = Array.isArray(body.documents) ? body.documents.map(x => String(x).slice(0, 60).replace(/[<>]/g, '')).filter(Boolean).slice(0, 10) : [];
        if (!docs.length) throw new HttpError(400, 'Cochez les documents vérifiés (pièce d\'identité, RCCM…) avant d\'ouvrir un compte organisateur ou partenaire.');
        const email = String(body.email ?? '').trim().slice(0, 120);
        if (email && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) throw new HttpError(400, 'Adresse e-mail invalide.');
        const plan = body.plan === undefined ? undefined : plansOf(store.read().settings).find(x => x.id === body.plan)?.id;
        if (body.plan !== undefined && !plan) throw new HttpError(400, 'Formule inconnue.');
        organizerSpec = {
          organizationName: String(body.organizationName ?? '').trim().replace(/[<>]/g, '').slice(0, 120) || undefined,
          email: email || undefined, accountKind: body.accountKind === 'partner' ? 'partner' : 'organizer', plan,
          documentsVerified: { list: docs, at: new Date().toISOString(), by: user.name, note: String(body.documentsNote ?? '').replace(/[<>]/g, '').slice(0, 200) || undefined },
          // En ligne : contrat et accord de partenariat acceptés, coordonnées de transfert saisies à la 1re connexion.
          ...(body.onboarding === true ? { controlled: true, organizerStatus: 'approved' } : {}),
        };
      }
      const temp = temporaryPassword();
      const passwordHash = await hashPassword(temp);
      const created = await store.write(d => {
        if (organizerSpec) requireTeam(d);
        if (d.users.some(x => x.login === login)) throw new HttpError(409, 'Cet identifiant existe déjà.');
        const u = { id: newId('usr'), name, login, phone: String(body.phone ?? '').slice(0, 40), role: body.role, passwordHash, mustChangePassword: true, active: true, failedAttempts: 0, createdAt: new Date().toISOString(), createdBy: user.name, ...(teamSpec || {}), ...(organizerSpec || {}), ...(supportSpec || {}) };
        // Organisateur : pièces vérifiées en personne ; l'adresse e-mail (échanges avec le service financier) est
        // confirmée par un code à la première connexion.
        if (organizerSpec?.email && verificationOn) u.verifyRequired = ['email'];
        if (teamSpec && !teamSpec.phone) u.phone = String(body.phone ?? '').slice(0, 40);
        // Nouveau membre de l'équipe : à confirmer par un autre membre avant de pouvoir valider (2.7.0).
        if (teamSpec) u.teamPending = { by: user.name, byId: user.id, at: new Date().toISOString() };
        d.users.push(u);
        audit(d, user, 'Compte créé', `${login} (${TEAM_LABEL[body.role] || (body.role === SUPPORT_ROLE ? SUPPORT_LABEL : body.role)})${organizerSpec ? ` — documents vérifiés : ${organizerSpec.documentsVerified.list.join(', ')}` : ''}`);
        return u;
      });
      return send(res, 201, { user: publicUser(created), temporaryPassword: temp });
    }

    const userMatch = /^\/api\/users\/([\w-]+)$/.exec(p);
    if (userMatch && m === 'PATCH') {
      const s = await requireUser(req);
      const { user } = s;
      if (user.role !== 'admin') throw new HttpError(403, 'Réservé à l\'administrateur.');
      const body = await readBody(req);
      const id = userMatch[1];
      // Réinitialisations, changement de rôle, désactivation, effacement : confirmation d'identité.
      const target = store.read().users.find(y => y.id === id);
      if (body.resetPassword || body.resetTotp || body.anonymize || body.active === false
        || (body.role !== undefined && body.role !== target?.role)) requireConfirmed(s);
      let temp = null;
      let resetNotice = null;
      const tempHash = body.resetPassword ? await hashPassword((temp = temporaryPassword())) : null;
      const updated = await store.write(d => {
        const x = d.users.find(y => y.id === id);
        if (!x) throw new HttpError(404, 'Compte introuvable.');
        const admins = d.users.filter(y => y.role === 'admin' && y.active);
        const wouldRemoveLastAdmin = x.role === 'admin' && admins.length === 1 && (body.active === false || (body.role && body.role !== 'admin'));
        if (wouldRemoveLastAdmin) throw new HttpError(409, 'Impossible : c\'est le dernier administrateur actif.');
        if (body.role !== undefined && !ROLES.includes(body.role)) throw new HttpError(400, 'Rôle invalide.');
        // Équipe de validation : l'administrateur ne peut ni réinitialiser le mot de passe ou la double
        // authentification d'un membre, ni changer son rôle (sinon il pourrait se connecter à sa place). Il peut
        // seulement le désactiver ou le débloquer. Ces actions passent par un autre membre de l'équipe.
        if (isTeam(x) && (body.resetPassword || body.resetTotp || (body.role !== undefined && body.role !== x.role))) throw new HttpError(403, 'Membre de l\'équipe de validation : mot de passe, double authentification et rôle se gèrent par un autre membre de l\'équipe (onglet Finance).');
        if (body.role !== undefined && TEAM_ROLES.includes(body.role) && body.role !== x.role) {
          requireConfirmed(s);
          x.teamPending = { by: user.name, byId: user.id, at: new Date().toISOString() };
          if (body.role === 'commercial' && !x.region) x.region = String(body.region ?? '').trim().slice(0, 60) || undefined;
        }
        if (body.name !== undefined) x.name = String(body.name).trim().slice(0, 120) || x.name;
        if (body.phone !== undefined) x.phone = String(body.phone).slice(0, 40);
        if (body.role !== undefined) { if (!ROLES.includes(body.role)) throw new HttpError(400, 'Rôle invalide.'); x.role = body.role; }
        if (body.active !== undefined) {
          x.active = !!body.active;
          if (!x.active) d.sessions = d.sessions.filter(s => s.userId !== x.id);
        }
        // Support Client TNB désactivé ou changé de rôle : ses discussions ouvertes retournent dans la file.
        if (x.active === false || (x.role !== SUPPORT_ROLE && x.role !== 'admin')) chatReleaseAllOf(d, x.id);
        if (body.unlock) {
          x.lockedUntil = undefined; x.failedAttempts = 0;
          for (const k of loginFails.keys()) if (k.startsWith(`${x.login}|`)) loginFails.delete(k);
          accountFails.delete(x.login);
        }
        if (body.anonymize) { // demande d'effacement reçue par l'assistance (client qui ne peut plus se connecter)
          anonymizeClient(d, x, `demande traitée par ${user.login}`);
          return x;
        }
        if (body.resetTotp) { Object.assign(x, { totpSecret: undefined, totpPending: undefined, totpEnabled: false }); d.sessions = d.sessions.filter(s => s.userId !== x.id); }
        if (tempHash) {
          x.passwordHash = tempHash; x.mustChangePassword = true; x.lockedUntil = undefined; x.failedAttempts = 0;
          d.sessions = d.sessions.filter(s => s.userId !== x.id);
          if (x.role === 'organizer') resetNotice = x; // l'organisateur est prévenu par e-mail (prise de contrôle ?)
        }
        audit(d, user, 'Compte modifié', `${x.login} : ${Object.keys(body).join(', ')}`);
        return x;
      });
      if (resetNotice) await mailTo(resetNotice.email, `[${brandOf(store.read().settings).brandName}] Mot de passe de votre compte réinitialisé`, `Bonjour ${resetNotice.name},\n\nL'administrateur a réinitialisé le mot de passe de votre compte (${resetNotice.login}). Si vous ne l'avez pas demandé, contactez immédiatement le service financier : ${store.read().settings.financeEmail || ''}.`);
      return send(res, 200, { user: publicUser(updated), temporaryPassword: temp });
    }

    // ----- Équipe de validation : confirmation d'un nouveau membre, réinitialisations (par un AUTRE membre) -----
    const teamMatch = /^\/api\/team\/([\w-]+)$/.exec(p);
    if (teamMatch && m === 'POST') {
      const s = await requireUser(req);
      if (!isTeamMemberActive(s.user)) throw new HttpError(403, 'Réservé aux membres confirmés de l\'équipe de validation.');
      requireConfirmed(s);
      const body = await readBody(req, 4096);
      if (teamMatch[1] === s.user.id) throw new HttpError(409, 'Un membre ne peut pas agir sur son propre compte.');
      let temp = null;
      const tempHash = body.action === 'resetPassword' ? await hashPassword((temp = temporaryPassword())) : null;
      const x = await store.write(d => {
        const t = d.users.find(y => y.id === teamMatch[1]);
        if (!t || !isTeam(t)) throw new HttpError(404, 'Membre de l\'équipe introuvable.');
        const me = d.users.find(y => y.id === s.user.id);
        if (body.action === 'approve') {
          if (!t.teamPending) throw new HttpError(409, 'Ce membre est déjà confirmé.');
          if (t.teamPending.byId && t.teamPending.byId === me.id) throw new HttpError(409, 'Celui qui a créé le compte ne peut pas le confirmer.');
          t.teamApproved = { by: me.name, byId: me.id, at: new Date().toISOString(), createdBy: t.teamPending.by };
          t.teamPending = undefined;
          audit(d, me, 'Équipe : membre confirmé', `${t.login} (${TEAM_LABEL[t.role]}) — ajouté par ${t.teamApproved.createdBy}`);
        } else if (body.action === 'resetPassword' || body.action === 'resetTotp') {
          if (body.action === 'resetPassword') Object.assign(t, { passwordHash: tempHash, mustChangePassword: true, lockedUntil: undefined, failedAttempts: 0 });
          else Object.assign(t, { totpSecret: undefined, totpPending: undefined, totpEnabled: false });
          d.sessions = d.sessions.filter(z => z.userId !== t.id);
          // 2.9.0 : le compte réinitialisé repasse « à confirmer » par un AUTRE membre que l'auteur de la
          // réinitialisation. Un membre ne peut donc pas prendre le compte d'un collègue pour valider deux étapes.
          t.teamPending = { by: me.name, byId: me.id, at: new Date().toISOString(), reason: body.action };
          audit(d, me, body.action === 'resetPassword' ? 'Équipe : mot de passe réinitialisé' : 'Équipe : double authentification réinitialisée', `${t.login} — compte à reconfirmer par un autre membre`);
        } else throw new HttpError(400, 'Action inconnue.');
        return t;
      });
      let delivered = null;
      if (body.action === 'resetPassword' || body.action === 'resetTotp') {
        const db = store.read();
        const brand = brandOf(db.settings).brandName;
        const what = body.action === 'resetPassword' ? 'votre mot de passe a été réinitialisé' : 'votre double authentification a été réinitialisée';
        // Le mot de passe provisoire part chez le titulaire quand la messagerie fonctionne : l'auteur ne le voit pas.
        if (x.email) {
          const st = await mailTo(x.email, `[${brand}] Compte d'équipe : ${what}`, `Bonjour ${x.name},\n\n${s.user.name} a demandé une réinitialisation : ${what}.${temp ? `\nMot de passe provisoire : ${temp} (à changer à la connexion).` : ''}\nVotre compte doit ensuite être reconfirmé par un autre membre de l'équipe avant toute validation.\n\nSi vous n'êtes pas à l'origine de cette demande, prévenez immédiatement le Chef d'entreprise et le service financier.`);
          if (st === 'envoyé') delivered = x.email.replace(/^(.).*(@.*)$/, '$1•••$2');
        }
        // Les autres membres et les administrateurs sont prévenus (une réinitialisation abusive ne passe pas inaperçue).
        for (const o of db.users.filter(u => (isTeam(u) || u.role === 'admin') && u.active !== false && u.email && u.id !== x.id && u.id !== s.user.id)) {
          await mailTo(o.email, `[${brand}] Réinitialisation d'un compte d'équipe`, `${s.user.name} a réinitialisé le compte de ${x.name} (${TEAM_LABEL[x.role]}) : ${body.action === 'resetPassword' ? 'mot de passe' : 'double authentification'}.\nCe compte ne peut plus rien valider tant qu'un autre membre ne l'a pas reconfirmé, après avoir vérifié auprès de la personne.`);
        }
      }
      return send(res, 200, { user: publicUser(x), temporaryPassword: delivered ? null : temp, sentTo: delivered || undefined });
    }

    // ----- Contrat de billetterie et accord de partenariat : PAS publics. Réservés aux organisateurs connectés
    // (épinglés sur leur écran d'accueil, lecture obligatoire) et à l'administrateur. -----
    if (p === '/api/organizer/documents' && m === 'GET') {
      const { user } = await requireUser(req);
      if (!['organizer', 'admin'].includes(user.role)) throw new HttpError(403, 'Documents réservés aux organisateurs.');
      return send(res, 200, documentTextsOf(store.read()));
    }

    // ----- Organisateur : écran d'accueil obligatoire (contrat, partenariat, coordonnées de transfert) -----
    if (p === '/api/organizer/documents' && m === 'POST') {
      const { user } = await requireUser(req);
      const body = await readBody(req);
      const u = await store.write(d => acceptDocuments(d, d.users.find(x => x.id === user.id), body, clientIp(req)));
      return send(res, 200, { user: selfView(u) });
    }
    if (p === '/api/organizer/payout' && m === 'PUT') {
      const s = await requireUser(req);
      if (s.user.role !== 'organizer') throw new HttpError(403, 'Réservé aux organisateurs.');
      // Changer des coordonnées déjà enregistrées (là où part l'argent) : identité confirmée.
      if (s.user.payoutInfo) requireConfirmed(s);
      const body = await readBody(req);
      const hadInfo = !!s.user.payoutInfo;
      const u = await store.write(d => setPayoutInfo(d, d.users.find(x => x.id === s.user.id), body));
      // Changement des coordonnées de transfert : le titulaire est prévenu (prise de contrôle du compte ?).
      if (hadInfo) await mailTo(u.email, `[${brandOf(store.read().settings).brandName}] Coordonnées de transfert modifiées`, `Bonjour ${u.name},\n\nLes coordonnées de transfert de votre compte ont été modifiées. Elles seront revérifiées par l'Admin financier avant tout reversement.\nSi vous n'êtes pas à l'origine de ce changement, contactez immédiatement le service financier : ${store.read().settings.financeEmail || ''}.`);
      return send(res, 200, { user: selfView(u) });
    }

    // ----- Contrôle par l'administrateur : organisateurs, coordonnées, événements, messages, documents -----
    const orgMatch = /^\/api\/organizers\/([\w-]+)(\/verify-payout)?$/.exec(p);
    if (orgMatch && (m === 'PATCH' || m === 'POST')) {
      const s = await requireUser(req);
      // Coordonnées de transfert : vérifiées par l'Admin financier (celui qui paie) ; compte : par l'administrateur.
      if (orgMatch[2] ? s.user.role !== 'finance' : s.user.role !== 'admin') throw new HttpError(403, orgMatch[2] ? 'Les coordonnées de transfert sont vérifiées par l\'Admin financier (onglet Finance).' : 'Réservé à l\'administrateur.');
      requireConfirmed(s); // valider un organisateur ou ses coordonnées de paiement : identité confirmée
      const body = await readBody(req);
      const u = await store.write(d => (orgMatch[2] ? verifyPayoutInfo(d, d.users.find(x => x.id === s.user.id), orgMatch[1]) : decideOrganizer(d, d.users.find(x => x.id === s.user.id), orgMatch[1], body)));
      return send(res, 200, { user: publicUser(u) });
    }
    if (p === '/api/documents' && m === 'PUT') {
      const s = await requireUser(req);
      if (s.user.role !== 'admin') throw new HttpError(403, 'Réservé à l\'administrateur.');
      requireConfirmed(s); // textes contractuels
      const body = await readBody(req, 1024 * 1024);
      const docs = await store.write(d => updateDocuments(d, d.users.find(x => x.id === s.user.id), body));
      return send(res, 200, { documents: docs });
    }
    // 2.11.0 (3.10.92 : trois) : comptes Mobile Money de l'entreprise (Chef d'entreprise ou Admin financier).
    if (p === '/api/settings/momo' && m === 'PUT') {
      const s = await requireUser(req);
      requireConfirmed(s);
      const body = await readBody(req, 16 * 1024);
      const momo = await store.write(d => setMomoAccounts(d, d.users.find(x => x.id === s.user.id), body));
      return send(res, 200, { momo, version: store.read().version });
    }
    // 2.12.0 : rapprochement (CSV des paiements en ligne) — Chef d'entreprise, Admin financier, administrateur.
    if (p === '/api/reconciliation' && m === 'GET') {
      const s = await requireUser(req);
      requireConfirmed(s);
      const csv = await store.write(d => reconciliationCsv(d, d.users.find(x => x.id === s.user.id), { from: url.searchParams.get('from'), to: url.searchParams.get('to') }));
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="rapprochement-paiements.csv"', 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
      return res.end(csv);
    }
    // 3.10.92 : rapprochement du relevé de l'agrégateur (CSV du portail marchand) avec les commandes — Chef d'entreprise,
    // Admin financier, administrateur. Le relevé n'est pas conservé ; la réponse ne contient ni nom ni téléphone.
    if (p === '/api/reconciliation/import' && m === 'POST') {
      const s = await requireUser(req);
      requireConfirmed(s);
      const body = await readBody(req);
      const result = await store.write(d => reconcileStatement(d, d.users.find(x => x.id === s.user.id), { csv: body.csv, from: body.from, to: body.to }));
      return send(res, 200, { result, version: store.read().version });
    }
    // 3.0.0 : revenu des invitations (par événement d'hôte et par créateur) — administrateur et Chef d'entreprise.
    if ((p === '/api/invitations/revenue' || p === '/api/invitations/revenue.csv') && m === 'GET') {
      const s = await requireUser(req);
      requireConfirmed(s);
      const range = { from: url.searchParams.get('from') || undefined, to: url.searchParams.get('to') || undefined };
      if (p.endsWith('.csv')) {
        const csv = await store.write(d => invitationRevenueCsv(d, d.users.find(x => x.id === s.user.id), range));
        res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="revenus-invitations.csv"', 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
        return res.end(csv);
      }
      const out = await store.write(d => invitationRevenue(d, d.users.find(x => x.id === s.user.id), range));
      return send(res, 200, out);
    }
    // 2.13.0 : journal d'audit — consultation filtrée, vérification de la chaîne, export CSV.
    // Administrateur et Chef d'entreprise (celui qui contrôle l'administrateur). Chaque consultation sensible est elle-même tracée.
    if ((p === '/api/audit' || p === '/api/audit/verify' || p === '/api/audit/export.csv') && m === 'GET') {
      const s = await requireUser(req);
      requireConfirmed(s);
      if (!['admin', 'ceo'].includes(s.user.role)) throw new HttpError(403, 'Le journal d\'audit est réservé à l\'administrateur et au chef d\'entreprise.');
      const filters = Object.fromEntries(url.searchParams);
      const find = f => { try { return searchAudit(store.read(), f); } catch (e) { throw new HttpError(e.status || 400, e.message); } };
      if (p === '/api/audit') {
        const r = find(filters);
        return send(res, 200, { total: r.total, offset: r.offset, limit: r.limit, items: r.items, actions: auditActions(store.read()), head: store.read().auditHead || null });
      }
      if (p === '/api/audit/verify') {
        const r = verifyAudit(store.read());
        await store.write(d => audit(d, d.users.find(x => x.id === s.user.id), 'Vérification du journal d\'audit', r.ok ? `chaîne intacte (${r.chained} lignes)` : `${r.issues.length} anomalie(s) : ${r.issues[0].problem}`));
        return send(res, 200, r);
      }
      const r = find({ ...filters, limit: 1000 });
      const rows = r.all.slice(0, 100_000);
      await store.write(d => audit(d, d.users.find(x => x.id === s.user.id), 'Export du journal d\'audit', `${rows.length} ligne(s)${r.all.length > rows.length ? ` sur ${r.all.length}` : ''}`));
      res.writeHead(200, { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="journal-audit.csv"', 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
      return res.end(auditCsv(rows));
    }
    // 2.12.0 : seconde validation d'une modification des comptes (l'autre de Chef d'entreprise / Admin financier).
    if ((p === '/api/settings/momo/confirm' || p === '/api/settings/momo/reject') && m === 'POST') {
      const s = await requireUser(req);
      requireConfirmed(s);
      const body = await readBody(req, 4 * 1024);
      const momo = await store.write(d => decideMomoChange(d, d.users.find(x => x.id === s.user.id), p.endsWith('/confirm') ? 'confirm' : 'reject', body.at));
      return send(res, 200, { momo, version: store.read().version });
    }
    // 2.10.2 : logo de la marque (administrateur).
    if (p === '/api/settings/logo' && m === 'PUT') {
      const { user } = await requireUser(req);
      const body = await readBody(req, 1024 * 1024);
      const brand = await store.write(d => setBrandLogo(d, d.users.find(x => x.id === user.id), body));
      return send(res, 200, { brand, version: store.read().version });
    }
    // 3.10.92 : dossier d'un événement (ventes, portiques, commissions, reversements, remboursements, clôture) —
    // administrateur, Chef d'entreprise, Admin financier, Responsable commercial ; organisateur : ses événements.
    const dossierMatch = /^\/api\/events\/([\w-]+)\/dossier$/.exec(p);
    if (dossierMatch && m === 'GET') {
      const s = await requireUser(req);
      requireConfirmed(s);
      const db = store.read();
      const dossier = eventDossier(db, db.users.find(x => x.id === s.user.id) || s.user, dossierMatch[1]);
      return send(res, 200, { result: dossier, version: db.version });
    }
    const imgMatch = /^\/api\/events\/([\w-]+)\/image$/.exec(p);
    if (imgMatch && m === 'PUT') {
      const { user } = await requireUser(req);
      const body = await readBody(req, 1024 * 1024);
      const ev = await store.write(d => setEventImage(d, d.users.find(x => x.id === user.id), imgMatch[1], body));
      return send(res, 200, { result: ev, version: store.read().version });
    }

    // Opérations métier
    const routes = [
      ['POST', /^\/api\/events\/([\w-]+)\/approval$/, (d, u, b, id) => decideEvent(d, u, id, b)],
      ['POST', /^\/api\/events\/([\w-]+)\/end$/, (d, u, b, id) => signalEventEnd(d, u, id), ev => notifyClosure(ev, 'end')],
      ['POST', /^\/api\/events\/([\w-]+)\/close$/, (d, u, b, id) => closeEvent(d, u, id), ev => notifyClosure(ev, 'closed')],
      ['PATCH', /^\/api\/messages\/([\w-]+)$/, (d, u, b, id) => setMessageHandled(d, u, id, b.handled)],
      ['POST', /^\/api\/chats\/([\w-]+)\/reply$/, (d, u, b, id) => chatAdminReply(d, u, id, b.text)],
      ['POST', /^\/api\/chats\/([\w-]+)\/take$/, (d, u, b, id) => chatTake(d, u, id)],
      ['POST', /^\/api\/chats\/([\w-]+)\/release$/, (d, u, b, id) => chatRelease(d, u, id)],
      ['PATCH', /^\/api\/chats\/([\w-]+)$/, (d, u, b, id) => chatAdminSet(d, u, id, b)],
      ['POST', /^\/api\/events$/, (d, u, b) => createEvent(d, u, b)],
      ['PATCH', /^\/api\/events\/([\w-]+)$/, (d, u, b, id) => updateEvent(d, u, id, b)],
      ['POST', /^\/api\/passes\/sell$/, (d, u, b) => ({ passes: sellPasses(d, u, b) })],
      ['POST', /^\/api\/batches$/, (d, u, b) => generateBatch(d, u, b)],
      // 2.13.0 : invitations (billets gratuits et nominatifs, modèles pré-établis).
      ['POST', /^\/api\/events\/([\w-]+)\/invitations$/, (d, u, b, id) => ({ passes: createInvitations(d, u, id, b) })],
      ['POST', /^\/api\/invitations\/([\w-]+)\/cancel$/, (d, u, b, id) => cancelInvitation(d, u, id, b)],
      // En exploitation (paiement réel), les billets « achetés » en mode test sont refusés au portique.
      // 3.10.93 : réponse du scan dès la décision ; avec TNB_SCAN_DURABILITY=fast, l'enregistrement part par lots juste derrière (0,5 ms) ; par défaut il précède la réponse.
      ['POST', /^\/api\/scan$/, (d, u, b) => scan(d, u, b, { rejectTestPasses: !payment.testMode, onGranted: (pass, gate, at, by) => scanHub.publish([{ pass, gate, at, by }], u.id) }), undefined, { early: SCAN_EARLY_ACK }],
      ['POST', /^\/api\/scan\/sync$/, (d, u, b) => ({ by: u.name, results: syncOfflineScans(d, u, b.scans, { rejectTestPasses: !payment.testMode, onGranted: (pass, gate, at, by) => scanHub.publish([{ pass, gate, at, by }], u.id) }) }), notifyOfflineAnomalies],
      ['POST', /^\/api\/passes\/([\w-]+)\/blacklist$/, (d, u, b, id) => setPassBlacklist(d, u, id, true, b.reason)],
      ['POST', /^\/api\/passes\/([\w-]+)\/reactivate$/, (d, u, b, id) => setPassBlacklist(d, u, id, false)],
      ['POST', /^\/api\/payouts$/, (d, u, b) => requestPayout(d, u, b), r => notifyFinance(r)],
      // Circuit de validation : Chef d'entreprise → Responsable commercial → Admin financier.
      ['PATCH', /^\/api\/payouts\/([\w-]+)$/, (d, u, b, id) => decidePayout(d, u, id, b), async r => { await notifyRequester(r); await notifyNextStep(r); }],
      // Modification d'une demande : Admin financier seulement (sur demande écrite de l'organisateur).
      ['POST', /^\/api\/payouts\/([\w-]+)\/amend$/, (d, u, b, id) => amendPayout(d, u, id, b), r => notifyRequester(r)],
      ['POST', /^\/api\/transfers$/, (d, u, b) => recordCommissionTransfer(d, u, b)],
      // 2.10.0 : remboursement d'une commande payée sans billet, enregistré par l'Admin financier.
      ['POST', /^\/api\/orders\/([\w-]+)\/refunded$/, (d, u, b, id) => markRefunded(d, u, id, b)],
      // 2.10.1 : annulation d'un événement (administrateur) et remboursement des ventes au guichet (Admin financier).
      ['POST', /^\/api\/events\/([\w-]+)\/cancel$/, (d, u, b, id) => cancelEvent(d, u, id, b), notifyCancellation],
      ['POST', /^\/api\/sales\/([\w-]+)\/refunded$/, (d, u, b, ref) => markSaleRefunded(d, u, ref, b)],
      ['POST', /^\/api\/deposits$/, (d, u, b) => recordCashDeposit(d, u, b)],
      ['PUT', /^\/api\/objectives$/, (d, u, b) => setObjectives(d, u, b)],
      ['PUT', /^\/api\/settings$/, (d, u, b) => updateSettings(d, u, b)],
      // 3.10.92 : paiement de publication des hôtes, activé ou désactivé par l'Administrateur ou le Chef d'entreprise (double authentification reconfirmée).
      ['PUT', /^\/api\/settings\/publish-fee$/, (d, u, b) => setPublishFee(d, u, b)],
      // 3.10.93 : onglet Invitations activé / désactivé par l'Administrateur ou le Chef d'entreprise (réactivation par l'administrateur validée par le Chef d'entreprise).
      ['PUT', /^\/api\/settings\/invitations-tab$/, (d, u, b) => setInvitationsTab(d, u, b)],
    ];
    for (const [method, re, fn, after, wopts] of routes) {
      const match = re.exec(p);
      if (match && m === method) {
        const s = await requireUser(req);
        const { user } = s;
        const body = await readBody(req);
        // Décision d'un reversement (argent), ou levée de la double authentification obligatoire.
        if ((/^\/api\/(payouts|transfers|deposits)(\/|$)/.test(p) || /^\/api\/(orders|sales)\/[\w-]+\/refunded$/.test(p) || /^\/api\/events\/[\w-]+\/cancel$/.test(p)) || (p === '/api/settings' && (body.require2fa === false || body.financeEmail !== undefined)) || p === '/api/settings/publish-fee' || p === '/api/settings/invitations-tab') requireConfirmed(s);
        let result = await store.write(d => fn(d, d.users.find(x => x.id === user.id), body, match[1]), wopts);
        if (after) await after(result);
        if (user.role === 'agent') result = redactForAgent(result);
        return send(res, 200, { result, version: store.read().version });
      }
    }

    // Sauvegarde / restauration (administrateur)
    const requireAdmin = async ({ confirmed = false } = {}) => {
      const s = await requireUser(req);
      if (s.user.role !== 'admin') throw new HttpError(403, 'Réservé à l\'administrateur.');
      if (confirmed) requireConfirmed(s);
      return s.user;
    };
    const asHttp = e => (e instanceof BackupError ? new HttpError(e.status, e.message) : e);
    if (p === '/api/backup' && m === 'GET') {
      await requireAdmin({ confirmed: true }); // copie complète de toutes les données
      const { sessions, ...data } = store.read();
      const day = new Date().toISOString().slice(0, 10);
      if (hasDataKey()) { // copie chiffrée : illisible sans TNB_DATA_KEY
        const enc = encryptBuffer(zlib.gzipSync(JSON.stringify(data)));
        res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': enc.length, 'Content-Disposition': `attachment; filename="ticketndebiso-sauvegarde-${day}.json.gz.enc"`, 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
        return res.end(enc);
      }
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Disposition': `attachment; filename="ticketndebiso-sauvegarde-${day}.json"`, 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
      return res.end(JSON.stringify(data));
    }
    if (p === '/api/restore/file' && m === 'POST') { // fichier brut : .json, .json.gz ou .json.gz.enc (chiffré)
      const user = await requireAdmin({ confirmed: true });
      if (!backups) throw new HttpError(503, 'Module de sauvegarde non configuré sur ce serveur.');
      const buf = await readBody(req, 300 * 1024 * 1024, true);
      try {
        const data = await backups.decodeUpload(buf);
        await backups.restoreData(data, user.login, 'import d\'un fichier');
      } catch (e) { throw asHttp(e); }
      return send(res, 200, { ok: true }, { 'Set-Cookie': clearCookie(req) });
    }
    if (p === '/api/restore' && m === 'POST') {
      const user = await requireAdmin({ confirmed: true });
      const body = await readBody(req, 300 * 1024 * 1024);
      if (!validBackupData(body)) throw new HttpError(400, 'Fichier de sauvegarde invalide.');
      if (backups) {
        try { await backups.restoreData(body, user.login, 'import d\'un fichier'); } catch (e) { throw asHttp(e); }
      } else {
        await store.replace({ ...body, version: Math.max(store.read().version || 0, body.version || 0) + 1, sessions: [] });
      }
      return send(res, 200, { ok: true }, { 'Set-Cookie': clearCookie(req) });
    }
    // Compteur de visiteurs (administrateur) : périodes en cours et 30 derniers jours.
    if (p === '/api/visits' && m === 'GET') {
      await requireAdmin({ confirmed: false });
      return send(res, 200, { stats: visits.stats(), last30: visits.lastDays(30), shown: store.read().settings.showVisitorCounter !== false });
    }
    // Archivage des événements terminés et soldés (administrateur) : fichiers dans BACKUP_DIR/archives.
    if (p === '/api/archives' || p.startsWith('/api/archives/')) {
      const user = await requireAdmin({ confirmed: m !== 'GET' });
      if (!backups) throw new HttpError(503, 'Module de sauvegarde non configuré : archivage indisponible.');
      const dir = path.join(backups.dir, 'archives');
      if (p === '/api/archives' && m === 'GET') return send(res, 200, { ...archiveOverview(store.read()), dir });
      const am = /^\/api\/archives\/([\w-]+)(\/restore)?$/.exec(p);
      if (am && m === 'POST' && !am[2]) {
        const ev = store.read().events.find(e => e.id === am[1]);
        if (!ev) throw new HttpError(404, 'Événement introuvable.');
        // 1. Fichier d'archive écrit (et forcé sur le disque) AVANT de retirer quoi que ce soit de la base.
        const { content, summary } = buildArchive(store.read(), ev, user.login);
        const file = writeArchiveFile(dir, content);
        if (backups.mirrorDir) {
          try { fs.mkdirSync(path.join(backups.mirrorDir, 'archives'), { recursive: true }); fs.copyFileSync(path.join(dir, file.name), path.join(backups.mirrorDir, 'archives', file.name)); } catch (e) { console.error(`Archive : copie vers ${backups.mirrorDir} impossible (${e.message})`); }
        }
        // 2. Retrait de la base, dans une transaction (refusé si quelque chose a changé entre-temps).
        let result;
        try {
          result = await store.write(d => commitArchive(d, d.users.find(x => x.id === user.id), am[1], file, summary));
        } catch (e) {
          try { fs.unlinkSync(path.join(dir, file.name)); } catch { /* déjà absent */ }
          throw e;
        }
        return send(res, 200, { result, version: store.read().version });
      }
      if (am && m === 'POST' && am[2]) {
        const ev = store.read().events.find(e => e.id === am[1]);
        if (!ev?.archived) throw new HttpError(404, 'Événement archivé introuvable.');
        const content = readArchiveFile(dir, ev.archived.file, ev.archived.sha256);
        const result = await store.write(d => restoreArchive(d, d.users.find(x => x.id === user.id), am[1], content));
        return send(res, 200, { result, version: store.read().version });
      }
      throw new HttpError(404, 'Route inconnue.');
    }

    if (p === '/api/backups' || p.startsWith('/api/backups/')) {
      // Liste et création : administrateur ; téléchargement, restauration, suppression : identité confirmée.
      const user = await requireAdmin({ confirmed: p !== '/api/backups' });
      if (!backups) throw new HttpError(503, 'Module de sauvegarde non configuré sur ce serveur.');
      try {
        if (p === '/api/backups' && m === 'GET') return send(res, 200, { backups: backups.list(), status: backups.status() });
        if (p === '/api/backups' && m === 'POST') {
          const body = await readBody(req);
          const b = await backups.create('manuel', user.login, body.note);
          await store.write(d => { audit(d, user, 'Sauvegarde créée', b.name); });
          return send(res, 201, { backup: b, status: backups.status() });
        }
        const piecesOf = /^\/api\/backups\/([^/]+)\/pieces$/.exec(p);
        if (piecesOf && m === 'GET') {
          // Copie hors du serveur des pièces justificatives (fichiers déjà chiffrés ; leurs clés sont dans la sauvegarde chiffrée de la base).
          const name = decodeURIComponent(piecesOf[1]);
          backups.fileOf(name);
          await store.write(d => { audit(d, user, 'Export des pièces d\'une sauvegarde', name); });
          res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="${name.replace(/\.json\.gz(\.enc)?$/, '')}.pieces.tnbp"`, 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
          for await (const part of backups.piecesBundle(name)) { if (!res.write(part)) await new Promise(r => res.once('drain', r)); }
          return res.end();
        }
        const match = /^\/api\/backups\/([^/]+)(\/restore)?$/.exec(p);
        if (match) {
          const name = decodeURIComponent(match[1]);
          if (match[2] && m === 'POST') {
            const r = await backups.restore(name, user.login);
            await store.write(d => { audit(d, user, 'Sauvegarde restaurée', `${name} (état précédent : ${r.safety})`); });
            return send(res, 200, { ok: true, ...r }, { 'Set-Cookie': clearCookie(req) });
          }
          if (!match[2] && m === 'GET') {
            const f = backups.fileOf(name);
            res.writeHead(200, { 'Content-Type': name.endsWith('.enc') ? 'application/octet-stream' : 'application/gzip', 'Content-Length': fs.statSync(f).size, 'Content-Disposition': `attachment; filename="${name}"`, 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
            return fs.createReadStream(f).on('error', () => res.destroy()).pipe(res);
          }
          if (!match[2] && m === 'DELETE') {
            backups.remove(name);
            await store.write(d => { audit(d, user, 'Sauvegarde supprimée', name); });
            return send(res, 200, { ok: true, status: backups.status() });
          }
        }
      } catch (e) { throw asHttp(e); }
    }

    throw new HttpError(404, 'Route inconnue.');
  }

  // -------------------------------------------------------------------------
  function serveStatic(req, res, url) {
    if (!distDir) { res.writeHead(404); return res.end(); }
    let rel;
    try { rel = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end(); }
    if (rel.includes('\0')) { res.writeHead(400); return res.end(); }
    const root = path.resolve(distDir);
    let file = path.join(root, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
    if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403); return res.end(); }
    // Fichiers cachés (.env, .git…) jamais servis, même s'ils se retrouvaient dans le dossier compilé.
    if (path.relative(root, file).split(path.sep).some(part => part.startsWith('.'))) { res.writeHead(404); return res.end(); }
    // Fichiers de correspondance du code (.map) jamais servis ; un fichier /assets/ absent est un 404, pas la page d'accueil.
    if (rel.endsWith('.map') || (rel.startsWith('/assets/') && !fs.existsSync(file))) { res.writeHead(404, { ...SECURITY_HEADERS }); return res.end(); }
    if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(distDir, 'index.html');
    if (!fs.existsSync(file)) { res.writeHead(404); return res.end('Application non compilée : lancez « npm run build ».'); }
    const ext = path.extname(file);
    const headers = { 'Content-Type': MIME[ext] || 'application/octet-stream', ...SECURITY_HEADERS, 'Content-Security-Policy': cspFor(!!devMiddleware) };
    headers['Cache-Control'] = ext === '.html' ? 'no-cache' : (url.pathname.startsWith('/assets/') ? 'public, max-age=31536000, immutable' : 'public, max-age=3600');
    res.writeHead(200, headers);
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  }

  let blockedCount = 0;
  async function handler(req, res) {
    if (SERVER_TIMING) res._t0 = performance.now();
    // Aucune requête, même malformée, ne doit pouvoir arrêter le serveur.
    let url;
    try { url = new URL(req.url, 'http://localhost'); } catch { res.writeHead(400); return res.end(); }
    if (secureFor(req)) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.setHeader('X-Robots-Tag', robotsHeader(url.pathname));
    // 3.10.92 : robots d'IA, aspirateurs, intégration par un site tiers : refusés avant tout traitement.
    const blocked = blockReason(req.headers, url.pathname, req.method);
    if (blocked) {
      blockedCount++;
      if (blockedCount <= 20 || blockedCount % 100 === 0) console.warn(`Accès refusé (${blocked}) : ${clientIp(req)} — ${String(req.headers['user-agent'] || '').slice(0, 80)} — ${url.pathname.slice(0, 80)} [${blockedCount}]`);
      res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-store', ...SECURITY_HEADERS });
      return res.end('Accès refusé.');
    }
    if (url.pathname === '/robots.txt' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'public, max-age=3600', ...SECURITY_HEADERS });
      return res.end(robotsTxt());
    }
    if (url.pathname.startsWith('/api/')) {
      try {
        if (rateLimited(req, url.pathname === '/api/payments/flexpay/callback' ? 'callback' : 'api')) throw new HttpError(429, 'Trop de requêtes depuis cette connexion : patientez une minute.');
        // Actions sensibles (connexion, inscription, commandes, paiement) : limite plus stricte.
        if (req.method === 'POST' && /^\/api\/(auth\/login|setup|public\/register|public\/google|public\/rsvp|public\/invitations\/(start|lien)$|public\/verify-link$|verify\/(send|email|google)$|host\/(phone|email)$|host\/events\/[\w-]+\/orders$|orders$|auth\/2fa|auth\/password|auth\/confirm$|me\/supprimer|verify\/)/.test(url.pathname) && rateLimited(req, 'sensitive')) {
          throw new HttpError(429, 'Trop de tentatives depuis cette connexion : patientez une minute.');
        }
        // Anti-CSRF : toute écriture (y compris connexion et inscription) vient de l'application.
        if (req.method !== 'GET' && !url.pathname.startsWith('/api/payments/') && req.headers['x-requested-with'] !== 'kolapass') {
          throw new HttpError(403, 'Requête refusée.');
        }
        // 2.13.0 : chaque action tracée dans le journal d'audit porte l'adresse et un numéro de requête (X-Request-Id).
        const reqId = randomHex(5);
        res.setHeader('X-Request-Id', reqId);
        await withAuditContext({ ip: clientIp(req), req: reqId }, () => handleApi(req, res, url));
      } catch (err) {
        if (res.headersSent) return;
        if (err instanceof HttpError) return send(res, err.status, { error: err.message, ...(err.extra || {}) });
        if (err instanceof FilterError) return send(res, 400, { error: err.message, field: err.field });
        if (err instanceof StoreUnavailableError) return send(res, 503, { error: err.message, storage: 'indisponible' });
        if (err instanceof ServerBusyError) return send(res, 503, { error: err.message }, { 'Retry-After': '5' });
        console.error(err);
        send(res, 500, { error: 'Erreur interne du serveur.' });
      }
      return;
    }
    try {
      if (devMiddleware) return devMiddleware(req, res, () => { res.writeHead(404); res.end(); });
      serveStatic(req, res, url);
    } catch {
      if (!res.headersSent) { res.writeHead(400); res.end(); }
    }
  }
  /** Enregistre les comptes en attente (arrêt du serveur). */
  handler.flushVisits = () => visits.flush();
  handler.flushLimits = () => { limits?.save(); limits?.stop(); };
  handler.closeStreams = () => scanHub.closeAll();
  return handler;
}

/** L'agent de contrôle ne reçoit ni téléphone ni montants, même dans la réponse d'un scan. */
function redactForAgent(result) {
  // Liste blanche : un agent ne reçoit jamais la signature d'un billet (sinon il pourrait en fabriquer le QR).
  const strip = p => (p && typeof p === 'object' && p.passCode ? agentPassView(p) : p);
  if (Array.isArray(result)) return result.map(r => redactForAgent(r));
  if (result && typeof result === 'object') {
    const out = { ...result };
    if (out.pass) out.pass = strip(out.pass);
    if (Array.isArray(out.results)) out.results = out.results.map(r => redactForAgent(r));
    return out;
  }
  return result;
}

export const randomSetupCode = () => crypto.randomBytes(9).toString('base64url');
