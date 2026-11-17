# Invitations numériques des hôtes (version 3.0.0)

Un **hôte** (mariage, fêtes, soirée de gala, conférence, réunion d'affaires) crée son compte en ligne, fait vérifier son identité, crée son événement, puis commande des **invitations numériques à 0,60 $ pièce**, payées en Mobile Money **avant** l'émission. TNB vend l'invitation et contrôle l'entrée au portique ; l'organisateur de la fête reste l'hôte.

## Parcours de l'hôte (menu « Invitations » du site)

1. **Sans compte** : tout le monde peut créer ses invitations (page « Invitations » du site). On saisit son nom, son téléphone (Mobile Money et SMS) et on accepte la confidentialité ; le serveur crée un espace invité (sans mot de passe, connexion impossible) et un **lien personnel secret** (`/invitations?t=…`, jeton signé, jamais stocké en clair). Le lien est conservé dans le navigateur et envoyé par SMS au numéro de l'organisateur après le premier paiement ; « lien perdu » le renvoie (un envoi par 10 minutes, réponse identique si le numéro est inconnu). Un événement jamais payé est supprimé au bout de 24 h ; 3 événements non payés au plus par numéro. Les comptes inscrits (téléphone ou Google) restent possibles.
2. **KYC facultatif** (badge « identité vérifiée », plus exigé pour créer un événement ni commander ; le paiement avant émission est le garde-fou) : nom complet, date de naissance (18 ans minimum), type et numéro de la pièce, fin de validité (facultative pour la carte d'électeur), adresse, téléphone vérifié, photo recto, verso (sauf passeport) et selfie. Une même pièce ne peut servir qu'à un seul compte (comparaison par empreinte HMAC). 5 envois au maximum ; l'hôte peut retirer un dossier en attente (images effacées). L'administrateur voit les signaux (doublon, nom différent, âge, pièce périmée, attente), consulte chaque image (tracé), atteste trois contrôles pour valider, ou refuse avec un motif. Il peut retirer une validation. Le titulaire reçoit un SMS à chaque décision. Une pièce arrivée à échéance fait expirer la validation. Les images sont effacées à la suppression du compte.
3. **Événement** : catégorie (Mariage, Fêtes, Soirée de gala, Conférence, Réunion d'affaires), intitulé, organisateur affiché, date, lieu, personne(s) à l'honneur (une ou deux, obligatoire pour un mariage) et leur photo. Ces événements ne sont jamais au catalogue public des billets.
4. **Commande d'invitations**, deux modes :
   - **par groupe** : le groupe porte le nom de la **table** ; on y ajoute autant de personnes que voulu (nom complet + téléphone). Un groupe de 10 personnes = **10 invitations**, 10 QR codes distincts et uniques, signés par le serveur ;
   - **par individu** : une invitation, une personne.
   Prix : 0,60 $ × nombre d'invitations, plus, **si le paiement de publication est activé** (désactivé par défaut), 3 $ de publication de l'événement sur la première commande (une seule fois, réglable). Avant le paiement, un aperçu et un contrôle de fiabilité doivent être validés. Au plus 300 invitations par commande, 100 personnes par groupe.
5. **Paiement Mobile Money** (même circuit que les billets : le retour de la passerelle n'est jamais cru sur parole, le serveur re-vérifie). Rien n'est émis ni envoyé avant le paiement confirmé ; un paiement refusé n'émet rien.
6. **SMS** : une fois payé, chaque invité reçoit un SMS avec **son** lien `/rsvp?c=…&s=…`. Le lien ouvre sa carte et un bouton pour confirmer (ou décliner) sa présence.
7. **Tableau de bord** : réponses (confirmée, déclinée, sans réponse, en retard), état des SMS, **présence réelle** (mise à jour par les agents de portique à chaque scan), suivi par table et par individu, export CSV, retrait d'une invitation non utilisée.

## Toutes les actions de l'hôte

| Domaine | Actions |
| --- | --- |
| Compte et vérification | ajouter ou changer son **téléphone** (code OTP par SMS) et son **e-mail** (lien de confirmation par e-mail ou « Vérifier avec Google », si la messagerie est configurée) ; état de chaque vérification et du KYC ; compte Google : e-mail vérifié d'office, téléphone à ajouter et vérifier avant le KYC. Tant qu'un code n'est pas saisi, le compte est bloqué. Le KYC reprend le téléphone vérifié du compte. |
| Événement | créer, **modifier** (intitulé, organisateur, date, lieu, ville, personnes à l'honneur, photo) avec option « prévenir les invités par SMS » ; **annuler** (motif obligatoire, invités prévenus, paiements en attente abandonnés, pas de remboursement des invitations déjà payées) ; **supprimer** un événement vide créé par erreur |
| Commandes | commander par groupe ou par individu (ajouter des personnes à une table existante = nouvelle commande avec le même nom de table) ; liste de ses commandes ; **abandonner** un paiement en attente |
| Invités | **corriger** nom ou téléphone d'une invitation non utilisée (le QR code ne change pas ; un nouveau numéro renvoie le SMS) ; **renvoyer** le SMS (5 fois au plus, un renvoi toutes les 10 minutes) ; **relancer** tous les sans-réponse ; retirer une invitation ; copier le lien ou l'envoyer par **WhatsApp** |
| Suivi | tableau de bord en direct, export CSV, **impression** de toutes les cartes (ou PDF) |

Toute action est réservée au propriétaire de l'événement : un autre compte, même validé, reçoit « introuvable ».

## La carte d'invitation

**Format rectangulaire (3.0.2)** : la carte est un **rectangle paysage** (environ 7 par 4) quand l'écran ou la feuille le permet : intitulé, organisateur, photo et nom de l'invité à gauche, **souche détachable** avec le QR code, la date et le lieu à droite, séparée par une perforation. Sur un téléphone, le même rectangle s'empile (texte en haut, souche en bas) pour garder un QR code grand et lisible. L'impression se fait en **A4 paysage**, une carte par ligne.

Les cinq éléments : 1) intitulé, 2) organisateur, 3) texte « Vous êtes invité(e) » suivi du nom de l'invité (et de sa table), 4) photo de la ou des personnes à l'honneur, 5) QR code et date de l'événement. Six habillages pré-établis (`server/invitation-templates.mjs`), choisis par défaut selon la catégorie.

### Votre propre modèle (« Créer le mien »)

Septième choix du sélecteur : l'hôte compose sa carte avec un **aperçu en direct** : titre (3 à 90 caractères), mot de l'organisateur (240), quatre couleurs (fond début et fin, texte, accent), décor (uni, cadre, fleurs, confettis, lignes, quadrillage, bandeau), police (moderne, élégante, manuscrite) et icône (24 au choix), à partir de six palettes de départ. Le serveur **refuse** une carte illisible : contraste texte/fond d'au moins 4,5 et accent/fond d'au moins 3, listes fermées pour décor, police et icône, aucun HTML. Le modèle est rattaché à l'événement (un par événement, `PUT /api/host/events/:id/design`) ; le modifier met à jour toutes les cartes déjà émises ; il ne peut être supprimé tant que des invitations l'utilisent.

### Les dix modèles prêts à l'emploi (3.0.3)

| Modèle | Pour | Décor |
| --- | --- | --- |
| Élégance Classique (ex-Mariage royal, par défaut du Mariage) | mariage | ivoire et or, cadre, police à empattements |
| Mariage floral | mariage | rose et fleurs, police manuscrite |
| Célébration Joyeuse (ex-Fête et anniversaire) | fêtes | violet, rose et confettis |
| Bleu Prestige | mariage | bleu royal et or, double cadre, faire-part |
| Anniversaire Prestige | fêtes | bleu profond, filets dorés |
| Éclat du Soir | soirée de gala | nuit étoilée, étincelles dorées |
| Essentiel Moderne | réunion d'affaires | blanc et bleu, simple et polyvalent |
| Gala prestige | soirée de gala | bleu nuit et champagne, motif en lignes |
| Conférence professionnelle | conférence | bleu et quadrillage |
| Réunion d'affaires | réunion d'affaires | gris clair, bandeau turquoise, sobre |

L'hôte les voit sous forme de petites cartes, celle de la catégorie de son événement en premier (« Recommandé »), avec un aperçu complet avant de payer. Sans choix, le modèle par défaut de la catégorie est utilisé. Chaque modèle garde un texte lisible sur son fond (contraste contrôlé par le test). Ils sont définis dans `server/invitation-templates.mjs` (marqués `host: true`) ; l'outil « Invitations offertes » du personnel garde ses propres modèles.

## Confirmation de présence « 3 jours avant »

Interprétation retenue : la **date limite de confirmation** est fixée à **3 jours avant l'événement** (`RSVP_DEADLINE_DAYS`). Le SMS l'indique ; un **rappel unique** part la veille de cette date limite aux invités sans réponse ; une réponse après la date limite reste possible mais est marquée « tardive » ; une invitation émise après la date limite dit « dès que possible ». Si l'on voulait au contraire un SMS envoyé *3 jours avant*, seul `pendingInviteSms` (server/hotes.mjs) est à changer.

## Tarif affiché sur le site

Le menu **Tarifs** du site public comporte une section « Invitations numériques » : prix par invitation (équivalent en francs congolais si un taux est défini), ce que comprend le prix, exemples de coût (20, 50, 100, 200 et 300 invitations) et conditions (paiement avant émission, KYC, pas de remboursement d'une invitation émise). Le prix vient du serveur (`INVITATION_PRICE_USD` dans `server/hotes.mjs`), donc une seule valeur pour la facturation et l'affichage.

## Règles et sécurité

- Le QR code ne vaut que s'il porte la signature du serveur (`verifyPassSignature`) ; le lien de l'invité ne fonctionne qu'avec **sa** signature (le lien d'un invité n'ouvre pas l'invitation d'un autre).
- L'argent d'une invitation est une **recette de la plateforme** (0,60 $) : aucune part d'organisateur, aucun reversement. Les invitations sont exclues des circuits de ventes, remboursements et reversements de billets (`isNoSale`). Un paiement reçu pour un événement clos ou complet passe en « à rembourser ».
- Pièce d'identité : stockée à part (`kyc-…`), jamais servie publiquement, consultable par l'administrateur seulement ; chaque consultation est dans le journal d'audit. Nom, numéro et adresse du KYC, noms et téléphones des invités sont **chiffrés au repos** quand `TNB_DATA_KEY` est défini.
- Journal d'audit : KYC soumis/validé/refusé, pièce consultée, événement créé, commande, paiement, confirmations, compte Google. Jamais les noms des invités ni le numéro de pièce.
- Connexion Google : le serveur vérifie lui-même le jeton auprès de Google (audience = `GOOGLE_CLIENT_ID`, e-mail vérifié). Pas de fusion automatique avec un compte existant de même e-mail.

## Configuration

| Variable | Rôle |
| --- | --- |
| `PUBLIC_URL` | adresse du site, base du lien envoyé par SMS |
| `GOOGLE_CLIENT_ID` | active « Continuer avec Google » (et ouvre la CSP aux seules adresses de Google Identity) |
| `SMS_PROVIDER`, `AT_USERNAME`, `AT_API_KEY` ou `SMS_WEBHOOK_URL` | envoi des SMS (voir le README) |

## À savoir

- Les SMS partent en tâche de fond (toutes les 30 s au plus, ou tout de suite après un paiement confirmé), 3 essais ; en cas d'échec, l'hôte voit « échec » et peut copier le lien pour l'envoyer lui-même.
- La présence est enregistrée par les **agents de portique TNB** (même scan que les billets, une seule entrée par QR code) ; l'hôte ne scanne pas lui-même.
- L'onglet staff « Invitations offertes » (billets gratuits d'un organisateur sur un événement à billets, plafond de 10 % de la capacité) est un autre outil : il reste inchangé.
- Non testé ici : connexion Google réelle, SMS réels, paiement FlexPay réel, MySQL pour ces nouvelles données, compilation complète de l'interface.

## Entrée gratuite ou payante, droit aux invitations

À la création d'un événement (hôte ou organisateur), on déclare : **Free** (entrée gratuite, billets à 0 $, aucune commission) ou **Payant**, et si l'événement **a droit aux invitations** ou non. Un événement Free peut avoir des invitations : l'entrée ne coûte rien, mais les invitations numériques personnalisées sont payantes (0,60 $). Si le droit est retiré, aucune invitation ne peut être émise (réponse 409) ; il se réactive en modifiant l'événement. Les invitations déjà émises restent valables.

## Payer avant l'émission (sans compte comme avec compte)

Générer des invitations par groupe ou par individu exige de payer **0,60 $ par QR code** : la commande reste « en attente » tant que le paiement Mobile Money n'est pas confirmé par le serveur ; ni invitation ni SMS n'est émis avant. Le choix entre les 6 modèles de la plateforme ou un modèle personnalisé ne change pas le prix.

## Sécurité du QR code de l'invité (2.13.0)

| Mesure | Effet |
| --- | --- |
| QR signé par le serveur (HMAC-SHA256, 128 bits), sans donnée personnelle | impossible à fabriquer ou à modifier ; ne contient que le code et la signature |
| Lien de confirmation à **signature distincte** (`rsvpSig`) | un lien SMS ne permet pas de fabriquer un QR ; la signature du QR n'ouvre pas la page de confirmation |
| **Fenêtre d'entrée** : de 12 h avant à 48 h après l'événement | un QR n'est pas valable des mois à l'avance ; trop tôt ou trop tard : refus, invitation intacte |
| Une seule entrée par invitation | un QR rejoué (capture, transfert) est détecté comme fraude et tracé |
| **Régénérer le QR** (bouton de l'hôte, 3 fois au plus) | l'ancien QR et l'ancien lien cessent de fonctionner ; le nouveau lien part par SMS |
| Invité qui avait décliné | l'entrée est possible mais la mention « avait DÉCLINÉ » est tracée au journal |
| Export calendrier `.ics` signé | l'invité ajoute l'événement à son agenda sans exposer son QR |
| Limitation de débit sur la page publique et l'export | une rafale de devinettes est bloquée (429) ; code inconnu et signature fausse donnent la même réponse |

Test : `node server/tests/securite-invitations.test.mjs` (96 vérifications, 11 étapes : création, lien personnel, commande, paiement, émission, SMS, confirmation, portique, tableau de bord, transport, données).

## Contrôle à l'entrée avec l'application Android (3.0.0)

| Ce que l'agent voit | Signification |
|---|---|
| **INVITATION OK** | QR valide, dans la fenêtre d'entrée : l'invité peut entrer |
| **TROP TÔT** | Plus de 12 h avant l'événement : l'heure d'ouverture est affichée ; ne pas laisser entrer |
| **INVITATION EXPIRÉE** | Plus de 48 h après l'événement : refusée |
| **Mention « avait DÉCLINÉ »** | L'invité avait répondu qu'il ne viendrait pas : entrée autorisée mais vérifiez son identité |
| **DÉJÀ ENTRÉ** | QR déjà utilisé (ou ancien QR après régénération) |

La fenêtre d'entrée est aussi contrôlée quand le téléphone n'a pas de réseau (si l'événement autorise le contrôle hors ligne). Le serveur la revérifie à la synchronisation.

## Revenus des invitations pour le Chef d'entreprise et l'administrateur (3.0.0)

L'onglet **Revenus invitations** (visible du Chef d'entreprise et de l'administrateur seulement) montre :

- le **revenu total** des invitations payées, le nombre d'invitations vendues, les paiements en attente et les montants à rembourser ;
- le détail **par événement associé** (titre, date, état, invitations, revenu, confirmées / déclinées / présentes) ;
- le détail **par créateur** (nom, téléphone, avec ou sans compte, statut KYC, nombre d'événements, revenu, dernier achat) ;
- le revenu **par jour**, un filtre de dates et un **export CSV**.

Règles : seules les commandes **payées** comptent ; les paiements simulés (mode test) sont comptés à part ; le Responsable commercial et l'Admin financier n'ont pas accès ; chaque consultation est inscrite au journal d'audit (les noms et téléphones sont des données personnelles). Routes : `GET /api/invitations/revenue` et `/api/invitations/revenue.csv`. Test : `npm run test:revenus-invitations` (28 vérifications).

## Politique de remboursement (3.0.9)

**Aucun remboursement** des invitations payées : ni en cas d'annulation ou de report de l'événement, ni après modification de la liste. L'hôte en est averti avant de payer, à l'annulation et sur la page Tarifs. Exception technique unique : un paiement confirmé alors que les invitations ne peuvent plus être émises (événement clos ou complet) passe en « à rembourser » et est traité par l'administrateur financier. La clôture d'un événement (3.0.7) n'a aucun effet sur l'argent.

## Prix des invitations (3.0.8)

Réglages `invitationPriceUSD` (0,05 à 50 $, défaut 0,60) et `invitationTiers` (5 paliers au plus : `{ min ≥ 2, priceUSD }`, chaque palier strictement moins cher que le précédent et que le prix de base) dans `PUT /api/settings` (administrateur, journalisé, tout ou rien). Le prix unitaire d'une commande est celui du palier le plus élevé atteint par la quantité de CETTE commande ; il est écrit dans la commande (`unitPriceUSD`). Les commandes déjà passées ne changent pas. Le prix est publié par `/api/public/invitations/config` et l'espace hôte (`priceUSD`, `priceTiers`).

## Clôturer un événement (3.0.7)

`POST /api/host/events/:id/close` : réservé au propriétaire, refusé avant la date de l'événement (on peut alors l'annuler), refusé pour un événement annulé ou déjà clôturé. L'événement passe à « terminé » (libère le quota d'événements actifs), plus aucune commande d'invitations n'est acceptée ; invitations, paiements et suivi restent consultables. L'action est écrite au journal d'audit. Pour les événements de billetterie, la clôture reste en deux temps (fin signalée par l'organisateur, déclarée par l'administrateur).

## Faire-part détaillé (3.0.4)

Champ optionnel `faire` de l'événement (création et modification, `PATCH /api/host/events/:id`, `faire: null` pour effacer). Validation serveur (`cleanFaire`) : ambiance et filtre dans une liste fermée (défaut sinon), contraste 50–150, textes bornés (80 à 160 caractères) sans caractères de contrôle ni début `=`, `@`, `+`, heures `HH:MM`, programme trié, 12 étapes au plus. Le champ est renvoyé dans l'espace hôte et dans la page publique `/rsvp`. Le lien « Ouvrir dans Maps » est construit côté navigateur à partir du texte (encodé), jamais d'une URL fournie. Seul l'organisateur propriétaire peut modifier.

## Modèles et rendu (3.0.0)

Les dix modèles des hôtes ont un décor propre : cadre à double filet et coins ornés (mariage royal), fleurs d'angle (mariage floral), confettis (fête), lignes et filet doré (gala), quadrillage (conférence), bandeau sobre (affaires). Chaque carte comporte des séparateurs ornés, le QR code sur un « billet détachable » en pointillés, un logo Ticket Nde Biso très discret et la mention « Entrée contrôlée par Ticket Nde Biso ». Les couleurs des 12 modèles respectent un contraste de 4,5:1 au moins (contrôlé par `npm run test:rendu`).

**Filigrane de l'application** : le logo de la plateforme (celui que l'administrateur téléverse dans « Personnalisation du site », sinon le logo intégré `public/logo-tnb.svg`) s'affiche en arrière-plan à 6 % d'opacité. Pour le régler, modifiez `--tnb-wm-opacity` dans `src/index.css` (0,03 plus discret, 0,10 maximum conseillé).


## Version 3.10.92 : publication, aperçu, comptes

Frais de publication `eventPublishFeeUSD` (0 à 50 $, montant par défaut 3, appliqués seulement si le paiement est activé) : ajoutés à la première commande d'un événement (`publishFeeUSD` dans la commande), une seule commande en attente à la fois tant que les frais ne sont pas payés ; abandonnée, la commande suivante les porte à nouveau. L'événement devient publié (`published`) au paiement ; un événement ayant déjà une commande payée est publié d'office. Un paiement reçu pour un événement clos est « à rembourser ».

**Activation du paiement de publication.** Il est **désactivé par défaut** (`eventPublishFeeEnabled` absent ou différent de `true` : 0 $ partout). L'Administrateur ou le Chef d'entreprise l'active ou le désactive (`PUT /api/settings/publish-fee`, corps `{ enabled: true|false, amountUSD?, reason? }`), au début ou à la fin de chaque trimestre (15 premiers et 15 derniers jours, heure de Kinshasa). Désactivé, `publishFeeUSD` vaut 0 dans le catalogue public, la commande et le tableau de bord de l'hôte ; le montant configuré (`eventPublishFeeUSD`) est conservé pour la réactivation. Les commandes déjà passées gardent leurs frais. Chaque décision (qui, quand, trimestre, fenêtre, motif) est dans `settings.publishFeeHistory` (20 dernières) et dans le journal d'audit ; `settings.publishFee.dueNow` déclenche le rappel dans l'application. Les comptes Mobile Money de l'entreprise sont au nombre de trois (M-Pesa, Orange Money, Airtel Money).
