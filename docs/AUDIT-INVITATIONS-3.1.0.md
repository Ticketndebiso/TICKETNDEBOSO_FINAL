# Module Invitations — analyse de sécurité et de performance (3.1.0)

Périmètre : `server/hotes.mjs`, routes `/api/host/*` et `/api/public/(rsvp|invitations)*` de `server/app.mjs`, `server/invitation-*.mjs`, interface hôte et page invité.

## Performance (mesurée)

Outil : `node server/tests/bench-invitations.mjs [nombre de billets]` (base en mémoire, sans le contrôle de suivi des tests).

| Opération | 200 000 billets en base | 1 000 000 billets en base |
|---|---|---|
| Paiement de 300 invitations (émission des QR) | 46 ms | 96 ms |
| Ouverture du lien invité (RSVP) | 1 ms | 1 ms |
| Réponse de l'invité | 2 ms | 2 ms |
| Tableau de bord hôte (300 invités) | 7 ms | 20 ms |
| Export CSV | 4 ms | 18 ms |
| Commande de 50 invitations | 2 ms | 2 ms |
| Lien invalide (404) | 4 ms | 15 ms |

Conclusion : aucun goulot dans le module. Les recherches linéaires sur les billets restent négligeables jusqu'à un million de billets ; un index n'apporterait rien aujourd'hui. Le coût est proportionnel à la taille de la base, d'où l'intérêt de l'archivage des événements terminés (Administration → Contrôle → Archives).
Point d'attention : le contrôle de suivi `TNB_VERIFY_TRACKING=1` (tests) ralentit fortement les écritures sur une grosse base ; il ne doit jamais être activé en production.

## Failles et défauts trouvés, corrigés en 3.1.0

| Gravité | Constat | Correction |
|---|---|---|
| Élevée | **Hameçonnage par SMS** : intitulé, lieu, organisateur, noms, motif d'annulation partent par SMS depuis l'expéditeur de la plateforme ; un hôte pouvait y glisser un lien vers n'importe quel numéro pour 0,62 $ | Tous les textes saisis par un hôte refusent les liens et adresses web (`http://`, `www.`, `wa.me`, `bit.ly`, noms de domaine courants…) |
| Moyenne | **Lien personnel** des organisateurs sans compte permanent et non révocable (lien divulgué, téléphone prêté) | Bouton « Renouveler mon lien » : l'ancien lien cesse aussitôt, le nouveau est envoyé par SMS au propriétaire ; 5 renouvellements par jour au plus |
| Faible | Calendrier (.ics) : le point-virgule n'était pas échappé (`'\;'` valait `;`) | Échappement corrigé (`\;`) |
| Faible | Écriture de plus d'environ 100 000 éléments en un lot : dépassement de la pile d'appels (`unshift(...x)`) dans le journal de stockage | `concat` à la place de l'étalement |

## Points vérifiés, sans changement

Signature HMAC distincte pour le QR et pour le lien SMS, comparaison à temps constant ; même réponse 404 pour code inconnu et signature fausse ; aucune fuite de numéro de téléphone sur la page invité ; propriété vérifiée sur chaque route (invitation, commande, événement) ; export CSV protégé contre les formules ; limites de renvoi SMS (3 par invité, 10 minutes d'écart), de commandes en attente (3), de comptes sans paiement (3 par numéro, 3 000 au total, purge à 24 h) ; photos contrôlées par signature de fichier ; en-têtes `Referrer-Policy: no-referrer` ; adresse des SMS fixée par la configuration, jamais par l'en-tête de la requête ; fenêtre d'entrée du QR (12 h avant à 48 h après) ; 3 régénérations de QR au plus.

## Risques restants (non corrigés)

1. **Harcèlement par SMS** : un hôte peut faire envoyer des invitations à des numéros qui n'en veulent pas (bornée par le coût : 0,62 $ chacune). Piste : liste « STOP » par numéro et plafond d'invitations reçues par numéro et par jour.
2. **Invités sans smartphone** : pas de faire-part imprimable ni d'envoi WhatsApp.
3. **SMS** : pas de repli automatique si l'opérateur échoue.
4. Rendu visuel des écrans non contrôlé hors compilation (à valider sur de vrais téléphones).
