// server/invitation-templates.mjs — modèles d'invitation pré-établis (2.13.0).
//
// Une invitation Ticket Nde Biso est un billet GRATUIT et nominatif : un QR code personnel, contrôlé au portique
// comme n'importe quel billet (une seule entrée, signature vérifiée). Le modèle ne change que l'habillage et le
// message proposé ; les règles (une personne = un QR, quota, traçabilité) sont celles de la plateforme.
//
// TNB vend des billets et contrôle les entrées : il n'organise pas l'événement. Chaque modèle affiche donc
// « Organisé par … » (l'organisateur) et le pied de page TNB « Entrée contrôlée par Ticket Nde Biso ».
//
// Variables du message : {invite} {evenement} {date} {heure} {lieu} {organisateur} {lien}
export const INVITATION_TEMPLATE_VERSION = 5; // 5 (3.10.93) : décor, police et occasion pour tous les modèles ; trois nouveaux modèles pour le personnel (les modèles d'hôtes restent réservés aux hôtes)
//   4 (3.0.6) // 2 (3.0.0) : couleurs au contraste conforme (4,5:1 au moins), décor et filigrane TNB

export const INVITATION_TEMPLATES = [
  {
    id: 'concert', name: 'Concert et spectacle', category: 'concert', occasion: 'Concert et spectacle', pattern: 'sparkles', font: 'sans', icon: '🎤',
    title: 'Vous êtes invité(e) au concert',
    colors: { from: '#4c1d95', to: '#be185d', accent: '#fde68a', text: '#ffffff' },
    message: 'Bonjour {invite}, {organisateur} a le plaisir de vous inviter à « {evenement} », le {date} à {heure}, à {lieu}. Présentez votre QR code personnel à l\'entrée : {lien}',
  },
  {
    id: 'soiree', name: 'Soirée et gala', category: 'soiree', occasion: 'Soirée', pattern: 'lines', font: 'serif', icon: '🥂',
    title: 'Soirée sur invitation',
    colors: { from: '#0f172a', to: '#334155', accent: '#fbbf24', text: '#f8fafc' },
    message: 'Bonjour {invite}, nous serions heureux de vous accueillir à « {evenement} », le {date} à {heure}, à {lieu}. Votre invitation personnelle : {lien} (tenue de soirée souhaitée).',
  },
  {
    id: 'conference', name: 'Conférence, séminaire, formation', category: 'conference', occasion: 'Conférence', pattern: 'grid', font: 'sans', icon: '🎓',
    title: 'Invitation à la rencontre',
    colors: { from: '#075985', to: '#0e7490', accent: '#e0f2fe', text: '#ffffff' },
    message: 'Bonjour {invite}, {organisateur} vous invite à « {evenement} », le {date} à {heure}, à {lieu}. Votre accès personnel : {lien}. Merci d\'arriver 30 minutes avant le début.',
  },
  {
    id: 'sport', name: 'Match et compétition', category: 'sport', occasion: 'Sport', pattern: 'lines', font: 'sans', icon: '⚽',
    title: 'Vous avez une place pour le match',
    colors: { from: '#14532d', to: '#15803d', accent: '#fef9c3', text: '#ffffff' },
    message: 'Bonjour {invite}, une place vous attend pour « {evenement} », le {date} à {heure}, à {lieu}. Votre QR code d\'entrée : {lien}. Une seule entrée par QR code.',
  },
  {
    id: 'ceremonie', name: 'Mariage et cérémonie', category: 'ceremonie', occasion: 'Mariage', pattern: 'floral', font: 'script', icon: '💐',
    title: 'Nous avons la joie de vous inviter',
    colors: { from: '#fdf2f8', to: '#fce7f3', accent: '#9d174d', text: '#500724' },
    message: 'Bonjour {invite}, {organisateur} a la joie de vous convier à « {evenement} », le {date} à {heure}, à {lieu}. Votre invitation personnelle : {lien}',
  },
  {
    id: 'vip', name: 'Invité d\'honneur, VIP et presse', category: 'vip', icon: '⭐',
    title: 'Invitation d\'honneur',
    colors: { from: '#1c1917', to: '#44403c', accent: '#facc15', text: '#fafaf9' },
    message: 'Bonjour {invite}, c\'est un honneur de vous compter parmi nos invités à « {evenement} », le {date} à {heure}, à {lieu}. Votre accès personnel : {lien}',
  },
  // ----- 3.10.93 : modèles ajoutés pour tout public (cérémonies religieuses, inaugurations, retrouvailles de famille) -----
  {
    id: 'bapteme', name: 'Baptême, communion, dédicace', category: 'ceremonie', occasion: 'Cérémonie religieuse', icon: '🕊️', pattern: 'frame', font: 'serif',
    title: 'Vous êtes invité(e) à notre célébration',
    colors: { from: '#f0f9ff', to: '#e0f2fe', accent: '#075985', text: '#0c4a6e' },
    message: 'Bonjour {invite}, {organisateur} a la joie de vous inviter à « {evenement} », le {date} à {heure}, à {lieu}. Votre invitation personnelle : {lien}',
  },
  {
    id: 'inauguration', name: 'Inauguration et lancement', category: 'conference', occasion: 'Inauguration', icon: '🎀', pattern: 'lines', font: 'sans',
    title: 'Vous êtes invité(e) à l\'inauguration',
    colors: { from: '#0f766e', to: '#115e59', accent: '#fef3c7', text: '#ffffff' },
    message: 'Bonjour {invite}, {organisateur} vous invite à « {evenement} », le {date} à {heure}, à {lieu}. Merci de présenter votre QR code à l\'entrée : {lien}',
  },
  {
    id: 'famille', name: 'Réunion de famille et retrouvailles', category: 'standard', occasion: 'Famille et amis', icon: '👨‍👩‍👧‍👦', pattern: 'floral', font: 'sans',
    title: 'Nous serons heureux de vous retrouver',
    colors: { from: '#fff7ed', to: '#ffedd5', accent: '#9a3412', text: '#431407' },
    message: 'Bonjour {invite}, {organisateur} vous invite à « {evenement} », le {date} à {heure}, à {lieu}. Venez nombreux ! Votre invitation : {lien}',
  },
  // ----- Modèles pour les hôtes (invitations numériques payantes) : utilisables tels quels, un par grande occasion. -----
  // pattern : décor de la carte (frame, floral, confetti, lines, minimal, grid, sparkles, deco, damask, foil) ; font : serif, script ou sans ; host : proposé aux hôtes.
  {
    id: 'mariage-royal', host: true, name: 'Élégance Classique', category: 'mariage', occasion: 'Mariage', icon: '💍', pattern: 'frame', font: 'serif',
    title: 'Nous avons la joie de vous convier à notre mariage',
    colors: { from: '#fffbeb', to: '#fef3c7', accent: '#92400e', text: '#451a03' },
    message: 'Bonjour {invite}, {organisateur} a la joie de vous convier à « {evenement} », le {date} à {heure}, à {lieu}. Votre invitation personnelle : {lien}',
  },
  {
    id: 'mariage-floral', host: true, name: 'Mariage floral', category: 'mariage', occasion: 'Mariage', icon: '🌸', pattern: 'floral', font: 'script',
    title: 'Partagez avec nous le plus beau jour',
    colors: { from: '#fdf2f8', to: '#fbcfe8', accent: '#9d174d', text: '#500724' },
    message: 'Bonjour {invite}, {organisateur} vous invite à célébrer « {evenement} », le {date} à {heure}, à {lieu}. Votre invitation personnelle : {lien}',
  },
  {
    id: 'fete-confetti', host: true, name: 'Célébration Joyeuse', category: 'fete', occasion: 'Fêtes', icon: '🎉', pattern: 'confetti', font: 'sans',
    title: 'C\'est la fête, et vous êtes invité(e) !',
    colors: { from: '#6d28d9', to: '#be185d', accent: '#fde047', text: '#ffffff' },
    message: 'Bonjour {invite}, {organisateur} vous invite à « {evenement} », le {date} à {heure}, à {lieu}. Venez faire la fête avec nous : {lien}',
  },
  {
    id: 'gala-prestige', host: true, name: 'Gala prestige', category: 'gala', occasion: 'Soirée de gala', icon: '🥂', pattern: 'lines', font: 'serif',
    title: 'Soirée de gala sur invitation',
    colors: { from: '#0b1220', to: '#1e293b', accent: '#e7c873', text: '#f8fafc' },
    message: 'Bonjour {invite}, nous serions honorés de vous accueillir à « {evenement} », le {date} à {heure}, à {lieu}. Tenue de soirée exigée. Votre invitation : {lien}',
  },
  {
    id: 'conference-pro', host: true, name: 'Conférence professionnelle', category: 'conference', occasion: 'Conférence', icon: '🎤', pattern: 'grid', font: 'sans',
    title: 'Vous êtes invité(e) à la conférence',
    colors: { from: '#0c4a6e', to: '#0369a1', accent: '#e0f2fe', text: '#f0f9ff' },
    message: 'Bonjour {invite}, {organisateur} vous invite à « {evenement} », le {date} à {heure}, à {lieu}. Merci d\'arriver 30 minutes avant le début. Votre accès personnel : {lien}',
  },
  {
    id: 'affaires-executif', host: true, name: 'Réunion d\'affaires', category: 'affaires', occasion: 'Réunion d\'affaires', icon: '💼', pattern: 'minimal', font: 'sans',
    title: 'Invitation à une réunion d\'affaires',
    colors: { from: '#f8fafc', to: '#e2e8f0', accent: '#0b6b63', text: '#0f172a' },
    message: 'Bonjour {invite}, {organisateur} vous convie à « {evenement} », le {date} à {heure}, à {lieu}. Ponctualité appréciée. Votre accès personnel : {lien}',
  },
  // ----- 3.0.3 : modèles inspirés de la galerie Biso Ticket (Élégance Classique, Bleu Prestige, Célébration Joyeuse, Anniversaire Prestige, Éclat du Soir, Essentiel Moderne) -----
  {
    id: 'mariage-bleu-prestige', host: true, name: 'Bleu Prestige', category: 'mariage', occasion: 'Mariage', icon: '💙', pattern: 'frame', font: 'serif',
    title: 'Faire-part de mariage',
    colors: { from: '#1e3a8a', to: '#1e40af', accent: '#fde68a', text: '#ffffff' },
    message: 'Bonjour {invite}, {organisateur} vous convie à son mariage « {evenement} », le {date} à {heure}, à {lieu}. Votre invitation personnelle : {lien}',
  },
  {
    id: 'anniversaire-prestige', host: true, name: 'Anniversaire Prestige', category: 'fete', occasion: 'Fêtes', icon: '🎂', pattern: 'lines', font: 'sans',
    title: 'Une nouvelle année à célébrer ensemble',
    colors: { from: '#1d4ed8', to: '#312e81', accent: '#fcd34d', text: '#ffffff' },
    message: 'Bonjour {invite}, {organisateur} vous invite à fêter « {evenement} », le {date} à {heure}, à {lieu}. Votre invitation personnelle : {lien}',
  },
  {
    id: 'soiree-eclat', host: true, name: 'Éclat du Soir', category: 'soiree', occasion: 'Soirée de gala', icon: '✨', pattern: 'sparkles', font: 'serif',
    title: 'Une soirée inoubliable vous attend',
    colors: { from: '#0a0f2c', to: '#1e1b4b', accent: '#fde68a', text: '#f8fafc' },
    message: 'Bonjour {invite}, {organisateur} vous attend pour « {evenement} », le {date} à {heure}, à {lieu}. Votre invitation personnelle : {lien}',
  },
  {
    id: 'standard-essentiel', host: true, name: 'Essentiel Moderne', category: 'standard', occasion: 'Réunion d\'affaires', icon: '📩', pattern: 'plain', font: 'sans',
    title: 'Vous êtes invité(e)',
    colors: { from: '#ffffff', to: '#f1f5f9', accent: '#1d4ed8', text: '#0f172a' },
    message: 'Bonjour {invite}, {organisateur} vous invite à « {evenement} », le {date} à {heure}, à {lieu}. Votre invitation personnelle : {lien}',
  },
  // ----- 3.0.6 : modèles sophistiqués (décors Art déco, damas et feuille d'or ; doubles cadres, titre doré) -----
  {
    id: 'mariage-art-deco', host: true, name: 'Art Déco Or', category: 'mariage', occasion: 'Mariage', icon: '🪞', pattern: 'deco', font: 'serif',
    title: 'Le plaisir de vous convier à notre mariage',
    colors: { from: '#0b1d1a', to: '#133530', accent: '#e8c872', text: '#fdf8ea' },
    message: 'Bonjour {invite}, {organisateur} a l\'honneur de vous convier à son mariage « {evenement} », le {date} à {heure}, à {lieu}. Tenue de cérémonie souhaitée. Votre invitation personnelle : {lien}',
  },
  {
    id: 'mariage-damas-bordeaux', host: true, name: 'Damas Bordeaux', category: 'mariage', occasion: 'Mariage', icon: '🌹', pattern: 'damask', font: 'serif',
    title: 'Deux familles, une seule fête',
    colors: { from: '#4a0e1e', to: '#7a1b34', accent: '#f3d9a4', text: '#fff7ee' },
    message: 'Bonjour {invite}, {organisateur} vous convie à son mariage « {evenement} », le {date} à {heure}, à {lieu}. Votre présence nous honorera. Votre invitation personnelle : {lien}',
  },
  {
    id: 'gala-or-noir', host: true, name: 'Or et Noir', category: 'soiree', occasion: 'Soirée de gala', icon: '🥇', pattern: 'foil', font: 'serif',
    title: 'Soirée de gala sur invitation',
    colors: { from: '#0a0a0a', to: '#1c1917', accent: '#f5d77a', text: '#fafaf9' },
    message: 'Bonjour {invite}, {organisateur} vous convie à la soirée « {evenement} », le {date} à {heure}, à {lieu}. Tenue de gala exigée. Votre invitation personnelle : {lien}',
  },
];

export const templateById = id => INVITATION_TEMPLATES.find(t => t.id === id) || null;
/** Modèles proposés aux hôtes (treize : cinq pour le mariage, deux pour les fêtes, trois pour le gala et la soirée, conférence, affaires, standard). */
export const HOST_TEMPLATES = INVITATION_TEMPLATES.filter(t => t.host);
/** Habillage envoyé à la carte (jamais le message interne). */
export const templateView = t => ({ id: t.id, name: t.name, icon: t.icon, title: t.title, colors: t.colors, pattern: t.pattern || 'plain', font: t.font || 'sans', occasion: t.occasion || null });

/** Remplace les variables {…} ; une variable inconnue est laissée telle quelle. */
export function renderMessage(text, vars) {
  return String(text || '').replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : m));
}

/** Variables d'un message d'invitation (date et heure en français, fuseau de Kinshasa). */
export function messageVars(ev, guestName, link, hostName) {
  const d = new Date(ev.eventDate);
  const fmt = (o) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Africa/Kinshasa', ...o }).format(d);
  return {
    invite: guestName,
    evenement: ev.title,
    date: Number.isNaN(d.getTime()) ? '' : fmt({ weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }),
    heure: Number.isNaN(d.getTime()) ? '' : fmt({ hour: '2-digit', minute: '2-digit' }).replace(':', ' h '),
    lieu: [ev.venue, ev.city].filter(Boolean).join(', '),
    organisateur: hostName || ev.organizerName || 'L\'organisateur',
    lien: link || '{lien}',
  };
}
