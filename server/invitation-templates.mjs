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
export const INVITATION_TEMPLATE_VERSION = 1;

export const INVITATION_TEMPLATES = [
  {
    id: 'concert', name: 'Concert et spectacle', category: 'concert', icon: '🎤',
    title: 'Vous êtes invité(e) au concert',
    colors: { from: '#4c1d95', to: '#be185d', accent: '#fde68a', text: '#ffffff' },
    message: 'Bonjour {invite}, {organisateur} a le plaisir de vous inviter à « {evenement} », le {date} à {heure}, à {lieu}. Présentez votre QR code personnel à l\'entrée : {lien}',
  },
  {
    id: 'soiree', name: 'Soirée et gala', category: 'soiree', icon: '🥂',
    title: 'Soirée sur invitation',
    colors: { from: '#0f172a', to: '#334155', accent: '#fbbf24', text: '#f8fafc' },
    message: 'Bonjour {invite}, nous serions heureux de vous accueillir à « {evenement} », le {date} à {heure}, à {lieu}. Votre invitation personnelle : {lien} (tenue de soirée souhaitée).',
  },
  {
    id: 'conference', name: 'Conférence, séminaire, formation', category: 'conference', icon: '🎓',
    title: 'Invitation à la rencontre',
    colors: { from: '#075985', to: '#0e7490', accent: '#bae6fd', text: '#ffffff' },
    message: 'Bonjour {invite}, {organisateur} vous invite à « {evenement} », le {date} à {heure}, à {lieu}. Votre accès personnel : {lien}. Merci d\'arriver 30 minutes avant le début.',
  },
  {
    id: 'sport', name: 'Match et compétition', category: 'sport', icon: '⚽',
    title: 'Vous avez une place pour le match',
    colors: { from: '#14532d', to: '#15803d', accent: '#fef08a', text: '#ffffff' },
    message: 'Bonjour {invite}, une place vous attend pour « {evenement} », le {date} à {heure}, à {lieu}. Votre QR code d\'entrée : {lien}. Une seule entrée par QR code.',
  },
  {
    id: 'ceremonie', name: 'Mariage et cérémonie', category: 'ceremonie', icon: '💐',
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
];

export const templateById = id => INVITATION_TEMPLATES.find(t => t.id === id) || null;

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
