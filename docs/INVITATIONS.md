# Invitations (version 2.13.0)

Une invitation est un **billet gratuit et nominatif**. Elle suit les règles de la plateforme : un QR code = une personne = une seule entrée, signature vérifiée au portique, contrôle hors ligne possible. TNB vend les billets et contrôle les entrées ; l'événement reste celui de l'organisateur (la carte indique « Organisé par … » et « Entrée contrôlée par Ticket Nde Biso »).

> Le site de référence demandé (bisoticket.com/invitations) n'a pas pu être consulté : c'est une application dynamique que l'outil de lecture ne rend pas. Ce module est donc construit à partir de la notion d'invitation et des règles de TNB, pas recopié d'un autre site. Si des fonctions précises de ce site sont attendues (liste d'invités importée, réponse « je viens », envoi SMS automatique…), il faut les décrire ou fournir des captures.

## Parcours (onglet « Invitations », administrateur et organisateur)

1. Choisir l'événement et la catégorie dont l'invitation prend une place.
2. Choisir un modèle (six modèles pré-établis).
3. Adapter le message (variables `{invite} {evenement} {date} {heure} {lieu} {organisateur} {lien}`) et, si on veut, un mot de l'organisateur imprimé sur la carte.
4. Saisir les invités, une personne par ligne : `Nom ; téléphone ; nombre de places`. Chaque place reçoit son propre QR code (« Famille Mbuyi (place 2/3) »).
5. Envoyer : bouton WhatsApp (message prérempli avec le lien), copie du lien, ou ouverture de la carte (impression ou PDF depuis le navigateur). Aucun envoi automatique de SMS : l'envoi reste une action de la personne.

## Modèles pré-établis

| Modèle | Usage | Habillage |
| --- | --- | --- |
| Concert et spectacle | concerts, spectacles | violet et rose |
| Soirée et gala | soirées, dîners | noir et or |
| Conférence, séminaire, formation | rencontres professionnelles | bleu |
| Match et compétition | sport | vert |
| Mariage et cérémonie | cérémonies | rose pâle |
| Invité d'honneur, VIP et presse | invités de marque | noir et or |

Les modèles sont définis dans `server/invitation-templates.mjs` (version 1). Le serveur envoie l'habillage à la carte : ajouter un modèle ne demande qu'une entrée dans ce fichier.

## Règles

- **Quota** : un organisateur peut inviter jusqu'à **10 %** de la capacité de l'événement (réglage `maxInvitationPercent`, modifiable dans les paramètres par l'administrateur). L'administrateur n'a pas de plafond, tout est tracé.
- **Limites** : 100 places au plus par envoi, 5 places par invité, pas de doublon dans un envoi.
- **Places** : l'invitation consomme une place de la catégorie choisie (pas de survente). Annuler une invitation non utilisée rend la place.
- **Argent** : prix 0, aucune commission, aucun reversement, aucun remboursement dû en cas d'annulation de l'événement (les invitations sont exclues des ventes, comme les billets de plages).
- **Conditions** : événement validé, non annulé, non terminé ; compte organisateur validé ; l'organisateur n'invite que sur ses événements.
- **Journal d'audit** : « Invitations émises » (nombre, catégorie, modèle, référence `INV-…`) et « Invitation annulée ». Les noms des invités n'y sont pas recopiés.
- **Vie privée** : nom et téléphone des invités sont chiffrés au repos comme ceux des acheteurs et anonymisés à la fin de la durée de conservation.
- **Page de l'invité** : `/billet?c=…&s=…` (le même lien que les billets, avec signature) affiche la carte du modèle, le QR code, l'état (valide, utilisée, annulée) et jamais de prix.

## Ce qui n'est pas fait

- Réponse de l'invité (« je viens » / « je ne viens pas »), rappel automatique et envoi SMS ou e-mail en masse.
- Import d'une liste depuis un fichier (le collage de lignes suffit jusqu'à 100 places par envoi).
- Modèles personnalisés par organisateur (image ou couleurs libres).

Tests : `TNB_VERIFY_TRACKING=1 node server/tests/invitations.test.mjs` (49 vérifications).
