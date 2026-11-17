# Ticket Nde Biso — Guide d'utilisation : Administrateur

Chris Kamanda · 17 novembre 2026 · application en version 3.10.92

> Ce guide décrit **toutes les tâches de l'Administrateur** sur la plateforme, écran par écran, avec la capture de chaque écran, le pas à pas et les pièges à éviter. L'Administrateur supervise toute la plateforme : comptes, organisateurs, événements, tarifs, contrat, vérification d'identité, sauvegardes, et donne la **validation finale** des reversements (étape 3).

## Comment utiliser ce guide

Ce guide est **le vôtre** : il décrit toutes les tâches que vous faites sur votre compte, **une par une**, avec pour chacune la capture de l'écran concerné et les gestes à faire, dans l'ordre. Lisez d'abord les chapitres 1 à 3 (votre rôle, votre connexion, vos menus), puis suivez la liste de vos tâches au chapitre 4.

Chaque tâche suit le même plan :

| Rubrique | Ce qu'elle contient |
| --- | --- |
| **Où** | le menu à ouvrir (le texte exact du bouton, tel qu'il apparaît à l'écran) |
| **À quoi ça sert** | la raison d'être de l'écran |
| **Pas à pas** | les gestes à faire, dans l'ordre |
| **À savoir / Attention** | une règle, une limite ou un piège |

Les noms de boutons sont écrits entre guillemets français, par exemple « Validation finale ». Un montant est toujours en dollars américains ($) ; l'affichage peut passer en francs congolais (FC) avec le sélecteur de devise en haut de l'écran. Les captures viennent d'une instance de démonstration de la version 3.10.92 (données fictives, paiements simulés) ; en cas de doute, le texte à l'écran fait foi.

## 1. Votre rôle en bref

L'Administrateur est le **responsable technique et fonctionnel** de Ticket Nde Biso. Il dispose de **17 menus** : c'est le seul rôle qui voit toute l'activité (événements, billets, scans, ventes en ligne, clients inscrits pour l'assistance).

| Vous êtes seul à… | Détail |
| --- | --- |
| **Ouvrir les comptes** du personnel et des organisateurs | Tâche 18 (Administration) |
| **Valider les organisateurs** et leur attribuer une formule | Tâche 18 |
| **Déclarer un événement clos** | Tâche 10 (sans clôture, aucun reversement) |
| Donner la **validation finale** des reversements (étape 3) | Tâche 10 |
| **Vérifier l'identité des hôtes** (KYC) | Tâche 16 |
| Régler les **tarifs**, le **contrat**, les **sauvegardes** | Tâche 18 |

Vous partagez avec le Chef d'entreprise le **journal d'audit**, les **revenus des invitations** et la **décision du paiement de publication** (3 $).

## 2. Votre première connexion et la sécurité de votre compte

**Première connexion.** Votre compte est créé par l'Administrateur, qui vous remet un **mot de passe provisoire une seule fois, en main propre**. Ouvrez l'espace du personnel (l'adresse du site suivie de `/pro`), saisissez votre identifiant et ce mot de passe : la plateforme vous demande de choisir **votre** mot de passe (10 caractères au minimum, avec des lettres et des chiffres) puis, si la double authentification est exigée, de l'activer. En tant qu'Administrateur, vous créez ensuite les comptes des autres membres : notez chaque mot de passe provisoire et remettez-le en main propre. **Créez un second Administrateur** : si vous perdez votre téléphone, un autre administrateur pourra réinitialiser votre double authentification.

**Le menu du compte.** Cliquez sur votre nom en haut à droite (« Prénom · Rôle »).

![Le menu du compte](entreprise/images/guide-personnel/ceo-menu-compte.jpg)

*Le menu du compte : changer le mot de passe, activer la double authentification, télécharger ses données, se déconnecter*

| Option | À quoi elle sert |
| --- | --- |
| **Changer mon mot de passe** | Saisissez le mot de passe actuel puis le nouveau, puis « Enregistrer ». Tous les autres postes connectés avec ce compte sont déconnectés. |
| **Double authentification — « Activer »** | Un QR code à scanner avec Google Authenticator ou Microsoft Authenticator ; ensuite, chaque connexion demande un code à 6 chiffres. Fortement recommandée ; obligatoire en exploitation. |
| **Double authentification — « Désactiver »** | Demande le mot de passe et un code à 6 chiffres. |
| **Télécharger mes données** | Fichier de vos propres données personnelles (droit d'accès). |
| **Se déconnecter** | Ferme la session. À faire sur tout ordinateur partagé. |

**Autres règles.**

- Après plusieurs tentatives échouées, la plateforme ralentit les essais : attendez quelques minutes.
- **Mot de passe oublié ou téléphone perdu** : vous ne pouvez pas vous réinitialiser vous-même. Un autre responsable le fait pour vous (voir la tâche « Équipe de validation » ou, pour les comptes ouverts par l'Administrateur, l'Administrateur).
- Le bandeau « Connecté au serveur » en haut de l'écran passe à « Serveur injoignable » si le réseau est coupé : ne saisissez rien d'important tant qu'il n'est pas redevenu vert.
- Le sélecteur **USD / CDF** change l'affichage des montants ; les calculs se font toujours en dollars.

> **Attention.** Ne notez jamais un mot de passe provisoire dans un message : remettez-le **en main propre**. Il n'est affiché qu'une seule fois. Ne prêtez jamais votre compte : tout ce que vous faites est enregistré à votre nom dans le journal d'audit.

## 3. Vos menus

Le menu horizontal en haut de l'écran change selon le rôle. Vous avez **17 menus**.

| Menu | Ce que vous y faites | Tâche |
| --- | --- | --- |
| Tableau de bord | Chiffres du jour, bandeau « À traiter », alertes | 1 |
| Événements & Vente | Créer, modifier, clôturer, reporter, annuler | 2 |
| Ventes en ligne | Suivre les commandes, « Vérifier le paiement » | 3 |
| Plages | Lots de billets numérotés pour guichets et revendeurs | 4 |
| Invitations offertes | Billets gratuits nominatifs | 5 |
| Portique (scan) | Contrôler les entrées | 6 |
| Billets | Retrouver, bloquer, renvoyer | 7 |
| Journal des scans | Qui est entré, quand, où | 8 |
| Reversements | Demandes des organisateurs | 9 |
| Finance (reversements) | Clôture et validation finale (étape 3) | 10 |
| Analyse et objectifs | Lecture des objectifs et prévisions | 11 |
| Rapports et impressions | Bons, états, bilans | 12 |
| Rentabilité | Modèle économique en trois chiffres | 13 |
| Revenus invitations | Revenus des invitations ; paiement de publication | 14 et 15 |
| KYC des hôtes | Vérification d'identité | 16 |
| Journal d'audit | Historique chaîné des actions sensibles | 17 |
| Administration | Comptes, tarifs, contrat, sauvegardes, paramètres | 18 |

> **À savoir.** Les quatre rôles du personnel financier ne voient **aucune donnée d'acheteur** dans leurs écrans. Vous êtes le seul à consulter les clients inscrits, pour l'assistance.

## Le circuit de reversement en quatre étapes

Vous intervenez à l'**étape 3** (validation finale) et c'est vous qui rendez le reversement possible en **clôturant** l'événement.

![Le circuit des reversements : demande, trois validations, transfert](entreprise/images/cartographie/flux-reversement.png)

*Du portique au transfert : vente et entrées validées, clôture de l'événement, demande de l'organisateur, puis les quatre étapes de validation*

Un organisateur ne reçoit sa part qu'une fois son événement terminé et **clos**. Quatre personnes différentes interviennent, **dans cet ordre**, et personne ne peut valider deux étapes de la même demande.

| Étape | Qui | Ce qu'il fait | Statut affiché |
| --- | --- | --- | --- |
| 0 | Organisateur (ou Admin financier pour lui) | Demande un montant sur un événement clos | — |
| 1 | **Chef d'entreprise** | Confirme ou refuse (avec motif) | « Étape 1/4 — confirmation du Chef d'entreprise » |
| 2 | **Responsable commercial** | Confirme ou refuse | « Étape 2/4 — confirmation du Responsable commercial » |
| 3 | **Administrateur** | Validation finale | « Étape 3/4 — validation finale de l'administrateur » |
| 4 | **Admin financier** | Transfère par Mobile Money, saisit la référence | « Étape 4/4 — transfert par l'Admin financier » puis « Payé » |

Quatre règles protègent l'argent :

- **Pas de reversement avant la clôture** : l'événement doit être terminé, sa fin signalée par l'organisateur, puis déclaré clos par l'Administrateur.
- **Pas de reversement sans coordonnées vérifiées** : l'Admin financier appelle l'organisateur au numéro qu'il connaît et compare avec sa pièce d'identité.
- **Les espèces du guichet de l'administration d'abord** : l'argent encaissé en espèces au guichet doit être déposé sur le compte d'encaissement Mobile Money, et le dépôt enregistré, avant tout transfert.
- **Les trois comptes Mobile Money doivent être configurés** : sans eux, aucun transfert n'est possible.

## 4. Vos tâches

| N° | Tâche | Où |
| --- | --- | --- |
| 1 | Suivre le tableau de bord | Tableau de bord |
| 2 | Créer et gérer les événements | Événements & Vente |
| 3 | Suivre les ventes en ligne | Ventes en ligne |
| 4 | Générer et suivre des plages de billets | Plages |
| 5 | Offrir des invitations | Invitations offertes |
| 6 | Contrôler les entrées au portique | Portique (scan) |
| 7 | Retrouver, bloquer ou renvoyer un billet | Billets |
| 8 | Consulter le journal des scans | Journal des scans |
| 9 | Suivre les reversements des organisateurs | Reversements |
| 10 | Clôturer un événement et donner la validation finale | Finance (reversements) |
| 11 | Analyser les objectifs | Analyse et objectifs (lecture) |
| 12 | Produire des rapports et des impressions | Rapports et impressions |
| 13 | Lire la rentabilité | Rentabilité |
| 14 | Suivre les revenus des invitations | Revenus invitations |
| 15 | Décider du paiement de publication (3 $) | Revenus invitations → carte « Paiement de publication » |
| 16 | Vérifier l'identité des hôtes (KYC) | KYC des hôtes |
| 17 | Lire le journal d'audit | Journal d'audit |
| 18 | Administrer la plateforme | Administration |

### Tâche 1 — Suivre le tableau de bord

**Où.** Menu « Tableau de bord » (premier écran après la connexion).

**À quoi ça sert.** Voir en un coup d'œil ce qui se passe et ce qui attend une décision.

![Le tableau de bord de l'Administrateur](entreprise/images/guide-personnel/adm-tableau.jpg)

*Tableau de bord : bandeau « À traiter », alertes, indicateurs, recettes par jour, meilleurs événements*

**Les options de l'écran.**

| Élément | Ce qu'il fait |
| --------------------------------- | ------------------------------------------------------------------- |
| **Sélecteur d'événement** (« Tous les événements ») | Limite tous les chiffres à un seul événement. |
| **7 j · 30 j · 90 j · 12 mois** | Choisit la période des chiffres et des courbes. |
| **Bandeau noir** | Quatre repères : événements à venir, billets émis (total), organisateurs validés (ex. 3/3), visiteurs du site aujourd'hui. |
| **« À traiter »** | La liste de vos décisions en attente : organisateurs à valider, coordonnées de transfert à vérifier, reversements en validation, messages de contact, paiements à rembourser. Le lien « Administration » ouvre l'écran concerné. Si rien n'attend, le bandeau affiche « Rien n'attend de décision ». |
| **Alertes importantes** | Lignes rouges ou jaunes avec un bouton d'action : « Valider » (reversement qui attend **votre** validation finale), « Suivre » (demandes en cours dans le circuit), événement passé à clôturer, événement proche (moins de 3 jours) peu rempli, paiements reçus sans place disponible (à rembourser). |
| **Cartes de chiffres** | Recettes de la période, commission de la plateforme, billets vendus, remplissage, entrées au portique (entrées et refus), ventes en ligne (payées, en attente, échouées), somme reversable aux organisateurs, visiteurs du site. |
| **Graphiques** | Recettes par jour, meilleurs événements (classés par recettes), remplissage par catégorie, entrées par heure (24 dernières heures), ventes par canal (en ligne, guichet, plages des revendeurs). |
| **Dernières lignes** | Derniers passages au portique et dernières commandes en ligne, avec un lien vers le journal complet. |

> **À savoir.** Les paiements simulés (mode test) ne comptent jamais dans les recettes. Un tableau à zéro après un test est normal.

### Tâche 2 — Créer et gérer les événements

**Où.** Menu « Événements & Vente ».

**À quoi ça sert.** Créer et gérer les événements, pour vous-même ou **au nom d'un organisateur**, et vendre des billets au guichet de l'administration.

![Événements & Vente](entreprise/images/guide-personnel/adm-evenements.jpg)

*La liste des événements : chaque carte montre le statut, la capacité, les catégories et les actions*

**Créer un événement.** Bouton « Créer Événement » (ou « Nouveau Concert / Conférence »).

![Créer un nouvel événement](entreprise/images/guide-personnel/adm-modal-creer.jpg)

*La fenêtre « Créer un Nouvel Événement »*

1. **Titre de l'événement** (ex. « Concert de fin d'année »).
2. **Organisateur responsable** : choisissez le compte de l'organisateur, ou rattachez l'événement à vous-même. S'il n'existe aucun organisateur, créez-le d'abord dans Administration (Tâche 18).
3. **Catégorie**, **Date et heure**, **Lieu / Salle**, **Ville**.
4. **Présentation** (programme, artistes, horaires d'ouverture des portes, accès) et **Photo** : JPEG, PNG ou WebP, format paysage 16/9 conseillé ; elle est compressée automatiquement. Sans photo, la carte affiche le titre.
5. Case **« Mettre en vente en ligne »** : les clients peuvent acheter et payer sur le site.
6. **Entrée et invitations** : « Payant (billets avec prix) » ou « Free (entrée gratuite, billets à 0 $) » ; case « Cet événement a droit aux invitations » (un événement gratuit peut avoir des invitations numériques personnalisées, qui sont payantes selon le tarif).
7. **Tarifs et jauges** : prix en $ et nombre de places pour **Standard, VIP et VVIP**.
8. Cliquez sur **« Publier l'événement »**. « Annuler » ferme la fenêtre sans rien enregistrer.

**Les actions d'une carte d'événement.**

| Action | Effet |
| ------------------------------------------- | --------------------------------------------------------- |
| **Modifier** (titre, lieu, date, photos) | Met à jour l'événement. Ne changez pas une date en pleine vente sans prévenir les acheteurs. |
| **Vente en ligne : « ● En vente en ligne — fermer » / « Vente en ligne fermée — ouvrir »** | Ouvre ou ferme l'achat en ligne sans toucher au reste. |
| **« Vendre des billets »** | Vente au guichet de l'administration : choisissez la catégorie et la quantité, encaissez, remettez les billets. **L'argent encaissé en espèces est à déposer** sur le compte d'encaissement (l'Admin financier enregistre ce dépôt). |
| **« 🏷️ Générer une Plage de Billets (Guichet / Lot) »** | Ouvre la fenêtre des plages (Tâche 4). |
| **Contrôle au portique sans connexion Internet** | Autorise le scan hors ligne ; chaque lot de billets est alors rattaché à **un seul portique**. Désactivé par défaut. |
| **« Clôturer » / « Rouvrir »** | Clôturer ferme la vente et retire l'événement des portiques ; c'est une étape **obligatoire** avant tout reversement (voir Tâche 10). |
| **« Annuler l'événement »** | Irréversible : tous les billets sont annulés (refusés au portique), la vente est fermée, les commandes en ligne et les ventes du guichet de l'administration passent « à rembourser » et les acheteurs sont prévenus par SMS. Pour confirmer, **saisissez le code de l'événement** (ex. EVT-2026-06). |

> **À savoir.** Les organisateurs validés publient eux-mêmes leurs événements. Les frais de publication (3 $ par défaut, **désactivés tant que l'Administrateur ou le Chef d'entreprise ne les active pas**) sont, une fois activés, payés **une seule fois**, avec la première commande. Les événements d'un organisateur dont le compte est encore « en attente » sont publiés automatiquement quand vous validez le compte.

### Tâche 3 — Suivre les ventes en ligne

**Où.** Menu « Ventes en ligne (n) » ; le nombre indique les commandes.

**À quoi ça sert.** Suivre les commandes des clients et leur paiement.

![Ventes en ligne](entreprise/images/guide-personnel/adm-ventes.jpg)

*Les commandes en ligne : référence, client, événement, billets, montant, mode de paiement, statut*

| Option | Détail |
| ----------------------- | ----------------------------------------------------------------------------- |
| **Cartes du haut** | Commandes payées, encaissé en ligne, en attente. |
| **Filtres** | Par statut (payée, en attente de paiement, échouée…), par événement, et recherche par référence, nom ou téléphone. |
| **« Vérifier le paiement »** | Pour une commande « en attente » dont la réponse de la passerelle n'est pas arrivée : interroge FlexPay. Si le paiement est confirmé, les billets sont émis ; sinon le message « Paiement toujours non confirmé par la passerelle » s'affiche. |
| **Mode de paiement** | Mobile Money (avec le numéro du payeur) ou carte bancaire. |

> **Attention.** N'émettez jamais de billet à la main pour une commande non confirmée : utilisez « Vérifier le paiement ». Si de l'argent est reçu sans place disponible (catégorie complète, montant ou devise différents), la commande apparaît dans « Remboursements aux clients » du menu Finance (traité par l'Admin financier).

### Tâche 4 — Générer et suivre des plages de billets

**Où.** Menu « Plages (n) ».

**À quoi ça sert.** Produire des **lots de billets numérotés** pour les revendeurs et les guichets (une planche imprimable de QR codes). Chaque billet d'une plage compte comme **place vendue** dès sa génération et reste vérifiable au scan.

![Plages de billets](entreprise/images/guide-personnel/adm-plages.jpg)

*Le menu Plages : chiffres du lot et liste des plages*

**Pas à pas : « + Nouvelle Plage de Billets ».**

![Générer une plage de billets](entreprise/images/guide-personnel/adm-modal-plage.jpg)

*La fenêtre « Générer une Plage de Billets (Lot de Places Vendues) »*

1. **Événement concerné** et **Catégorie de place** (la capacité restante s'affiche, ex. « 50 places sur 50 »).
2. **Désignation du lot** (ex. « Plage VIP (50 places) — Spectacle Annulé »).
3. **Définition de la plage** : « Par quantité » (ex. 50 billets, à partir du n° 1) ou « De N° à N° ».
4. **Prix unitaire**, **Point de vente / guichetier** et **téléphone du guichet**.
5. Validez : les billets sont créés, chacun avec un **code d'entrée aléatoire** (impossible à deviner). Le bouton **« Imprimer Planche »** produit la planche.

| Option de la liste | Effet |
| ------------------------------------------------------ | ---------------------------------------------- |
| **Recherche** (nom du lot, code, distributeur) et sélecteur d'événement | Retrouver un lot. |
| **« Vérifiés au portique »** | Combien de billets du lot ont déjà été scannés. |
| **« Valeur totale »** | Prix unitaire × nombre de billets. |
| **« Gérer Lots »** | Ouvre la liste des lots existants. |

### Tâche 5 — Offrir des invitations

**Où.** Menu « Invitations offertes ».

**À quoi ça sert.** Émettre des **billets gratuits et nominatifs** (invités d'honneur, artistes, presse). Ce n'est pas une vente : aucune commission ni reversement.

![Invitations offertes](entreprise/images/guide-personnel/adm-invitations.jpg)

*Le menu Invitations offertes (ici sans événement en cours : « créez d'abord un événement »)*

1. **Choisissez un modèle** de carte d'invitation.
2. Ajoutez le message (variables possibles : {invite}, {evenement}, {date}, {heure}, {lieu}, {organisateur}, {lien}).
3. **Ajoutez les invités**, un par ligne : « Nom ; téléphone » et, au besoin, le nombre de places (ex. « Famille Mbuyi ; 0899000002 ; 3 »).
4. Cliquez sur **« Créer les invitations »**. Chaque invité reçoit un lien ; vous pouvez le copier ou l'envoyer par WhatsApp. « Annuler l'invitation » rend la place.

> **À savoir.** Une invitation **consomme une place** de la catégorie choisie, vaut **une personne = une entrée**, et un organisateur ne peut inviter que jusqu'à un pourcentage de la capacité (10 % par défaut, réglable dans Administration → Paramètres). Chaque émission est inscrite au journal d'audit, sans le nom des invités.

### Tâche 6 — Contrôler les entrées au portique

**Où.** Menu « Portique (scan) ».

**À quoi ça sert.** Contrôler les entrées depuis l'ordinateur ou le téléphone : par caméra ou par saisie du code (douchette).

![Le portique de contrôle](entreprise/images/guide-personnel/adm-portique.jpg)

*Le visuel de contrôle : porte d'accès, événement contrôlé, caméra, champ de code, résultat du scan*

1. Choisissez la **Porte d'accès** (ex. « Porte A ») et l'**Événement contrôlé** (ou « Tous les événements »).
2. Présentez le QR code devant la caméra, ou saisissez / scannez le code (ex. E01-7KQ9MZ3XPA) puis **« Valider »**.
3. Lisez le résultat : **ACCÈS VALIDE & AUTORISÉ** (vert), **REFUS : DOUBLON DÉTECTÉ** (billet déjà utilisé), **REFUS : BILLET SUR LISTE NOIRE**, ou billet inconnu / contrefait.

> **À savoir.** Une entrée par billet, même avec plusieurs portiques. L'agent est enregistré automatiquement. Le scan hors ligne n'est possible que si l'événement l'autorise (voir Tâche 2).

### Tâche 7 — Retrouver, bloquer ou renvoyer un billet

**Où.** Menu « Billets (n) ».

**À quoi ça sert.** Retrouver un billet, le bloquer en cas de fraude, ou le renvoyer.

![Répertoire des billets](entreprise/images/guide-personnel/adm-billets.jpg)

*Le répertoire des billets émis*

| Option | Détail |
| --------------------------------------- | ------------------------------------------------------------- |
| **Recherche** (code, nom, concert) et filtres événement / statut | Statuts : « Valides (non émargés) », « Déjà utilisés (émargés) », « Blacklistés (fraude) ». |
| **Colonnes** | Code billet, participant, événement et catégorie, montant et canal, statut d'entrée, actions. |
| **« Gérer · QR & WhatsApp »** | Ouvre le billet : QR signé, envoi par WhatsApp. |
| **Bloquer / Réactiver** | Met un billet sur liste noire (avec motif) ou le réactive : un billet bloqué est refusé à toutes les portes. |
| **« Exporter CSV Participants »** | Liste des participants d'un événement. Elle contient des données personnelles : ne la partagez pas. |
| **« Afficher 500 de plus »** | Charge la suite de la liste. |

### Tâche 8 — Consulter le journal des scans

**Où.** Menu « Journal des scans (n) ».

**À quoi ça sert.** Contrôler **qui est entré, quand, par quelle porte, avec quel agent**, et repérer les fraudes.

![Journal des scans](entreprise/images/guide-personnel/adm-journal.jpg)

*Le journal des scans : heure, code, titulaire, porte et agent, résultat et motif*

- Filtre texte (code, nom, porte ou agent) et filtre de résultat : **Autorisés**, **Refusés (fraude doublon)**, **Refusés (billet blacklisté)**, **Inconnus / contrefaits**.
- Les scans **hors ligne** sont signalés ; après synchronisation, le serveur peut en refuser (doublon, bloqué, inconnu).
- **À faire avant chaque validation finale d'un reversement** : consulter ce journal pour l'événement concerné.

### Tâche 9 — Suivre les reversements des organisateurs

**Où.** Menu « Reversements ».

**À quoi ça sert.** Suivre en lecture les demandes des organisateurs et partenaires.

![Reversements](entreprise/images/guide-personnel/adm-reversements.jpg)

*Reversements financiers des promoteurs et organisateurs*

Le tableau montre l'identifiant (REV-2026-…), l'événement et l'organisateur, le montant, le canal de règlement, le compte de réception, le statut du virement et le **suivi des validations** (les quatre étapes). « Demander une modification » est une demande écrite adressée à l'Admin financier ; « Imprimer le bon de reversement » produit le bon officiel.

> **À savoir.** **La validation se fait dans le menu « Finance (reversements) »** (Tâche 10), pas ici.

### Tâche 10 — Clôturer un événement et donner la validation finale

**Où.** Menu « Finance (reversements) ».

**À quoi ça sert.** C'est ici que vous remplissez les **deux** responsabilités financières propres à votre rôle : **déclarer un événement clos** et donner la **validation finale**.

![Sommes dues aux organisateurs et partenaires](entreprise/images/guide-personnel/adm-fin-dues.jpg)

*« Sommes dues aux organisateurs et partenaires » : part nette, validée au portique, reversée, reste dû, par événement*

**Sommes dues.** Quatre cartes (« Part nette », « Validée au portique », « Reversé », « Reste dû ») puis une carte par événement : barre de progression (vert = reversé, jaune = en validation, bleu = reste dû, trait = validé au portique), détail « En ligne », « Guichet admin », « Au portique », et le message d'état de l'événement. Filtre « Filtrer (événement, organisateur) ».

**Clôturer un événement.**

1. Vérifiez que l'événement est terminé et que l'organisateur a **signalé sa fin** (message « Fin signalée, clôture à faire »).
2. Cliquez sur **« Déclarer l'événement clos »** et confirmez : la vente et le portique sont fermés, **les reversements deviennent possibles**.

**Donner la validation finale.**

![À traiter par vous : validation finale](entreprise/images/guide-personnel/adm-fin-traiter.jpg)

*« À traiter par vous » : la demande est arrivée à l'étape 3, sur laquelle vous donnez la validation finale*

1. Dans « À traiter par vous », ouvrez la demande. Contrôlez le montant, l'événement, le compte de destination, et les deux confirmations déjà données.
2. Contrôlez le **journal des scans** de l'événement (Tâche 8) : les entrées doivent correspondre aux ventes.
3. Cliquez sur **« Validation finale »**, ou sur **« Refuser »** en saisissant un **motif** (il est communiqué au demandeur). **« Bon »** imprime le bon de reversement.

![Trésorerie et comptes Mobile Money](entreprise/images/guide-personnel/adm-fin-tresorerie.jpg)

*« Trésorerie et comptes Mobile Money » (lecture)*

Plus bas, vous lisez (sans modifier) les **comptes Mobile Money** de l'entreprise, la **trésorerie** (encaissé, commissions à virer, dû aux organisateurs, solde attendu du compte d'encaissement), la liste de toutes les **demandes de reversement** (filtres « En validation », « Payées », « Refusées », « Toutes ») et l'**équipe de validation**. Ces zones sont décrites en détail au chapitre 6.

> **Attention.** Vous ne pouvez pas confirmer une demande que vous avez vous-même lancée, ni donner la validation finale sur la même demande qu'une autre étape que vous auriez franchie : quatre personnes différentes interviennent. Ne validez jamais « par habitude ».

### Tâche 11 — Analyser les objectifs

**Où.** Menu « Analyse et objectifs » (lecture seule pour vous : le Chef d'entreprise fixe les objectifs).

![Analyse prédictive et objectifs](entreprise/images/guide-personnel/adm-analyse.jpg)

*Analyse prédictive : réalisé, prévision de fin de période, objectifs, ventes sur 12 mois et prévision à 3 mois*

Cinq cartes (ventes de billets, commissions, billets vendus, nouveaux événements, organisateurs actifs) comparent **le réalisé**, **le prévu en fin de période** et **l'objectif**, avec un état : « Objectif atteint », « En bonne voie », « Juste en dessous », « En retard ». Les boutons **Mois / Trimestre / Année** changent la période. Le graphique montre les 12 derniers mois et une **prévision à 3 mois** avec fourchette ; le tableau du bas donne, pour chaque événement à venir, le remplissage prévu et le niveau de risque.

### Tâche 12 — Produire des rapports et des impressions

**Où.** Menu « Rapports et impressions ».

**À quoi ça sert.** Produire des documents **imprimables ou enregistrables en PDF** : chacun s'ouvre dans une nouvelle fenêtre ; pour un PDF, choisissez « Imprimer » puis « Enregistrer au format PDF ».

![Rapports et impressions](entreprise/images/guide-personnel/adm-rapports.jpg)

*Le menu Rapports et impressions*

**Réglages du haut** : période (Du / Au), événement (« Tous les événements » ou un seul), montants en **Dollars ($)**, **Francs congolais (FC)** ou **Dollars et équivalent en FC** (il faut que le taux du franc congolais soit renseigné).

| Rapport | Contenu |
| --------------------------- | ------------------------------------------------------------------------- |
| **Bon de reversement** | Bon officiel d'une demande : montant en chiffres et en lettres, compte de destination, les quatre validations, cachet du statut (« ne pas payer » tant que la validation finale manque), cases de signature. « Tous les bons de la période » les imprime ensemble. |
| **État des reversements** | Liste des demandes de la période, avec totaux payés, en validation et refusés (filtre de statut). |
| **Sommes dues par événement** | Part de l'organisateur, déjà reversé, en validation, reste dû, état de clôture. |
| **Trésorerie et virements** | Encaissements en ligne et au guichet, commissions, sommes dues, virements des commissions, dépôts des espèces. |
| **Bilan d'un événement** | Ventes par catégorie et canal, remplissage, commission, entrées par portique, refus, anomalies hors ligne, sommes dues. Choisissez d'abord un événement. |
| **Répartition des portiques** | Si le contrôle hors ligne est autorisé : portique de chaque lot, à remettre aux agents et aux revendeurs. |
| **Journal des accès** | Scans de la période : heure, portique, agent, résultat ; case « Seulement les refus et anomalies ». Les 3 000 scans les plus récents sont disponibles. |
| **Analyse et objectifs** | Objectifs, réalisé, prévision. |

### Tâche 13 — Lire la rentabilité

**Où.** Menu « Rentabilité ».

![Rentabilité](entreprise/images/guide-personnel/adm-renta.jpg)

*Rentabilité : le modèle économique en trois chiffres*

Rappel du **modèle économique** : commission de la plateforme par défaut sur chaque billet (8 % pour la formule « Billetterie en ligne »), part reversée au promoteur (92 % dans cet exemple) et règle de sécurité « une entrée par billet ». Les cartes du haut donnent les recettes brutes, la commission, les entrées émargées et les tentatives de fraude.

> **À savoir.** Le texte « marge brute de 10 % configurable » de cette page est un rappel historique : la commission réelle dépend de la **formule** attribuée à chaque organisateur (Billetterie en ligne 8 %, Concerts 12 %, Concerts Pro 22 %, partenaires 8 / 7 / 5 %).

### Tâche 14 — Suivre les revenus des invitations

**Où.** Menu « Revenus invitations » (aussi visible du Chef d'entreprise).

![Revenus des invitations](entreprise/images/guide-personnel/adm-revinv.jpg)

*Revenus des invitations par événement et par créateur*

Combien rapportent les **invitations payantes** des hôtes (0,60 $ par QR code par défaut) : total, nombre de commandes payées, événements, créateurs avec ou sans compte, **revenu par jour**, et deux vues (**Par événement** / **Par créateur**). Le bouton d'export (CSV) produit le détail ; « À rembourser » signale les échecs.

> **À savoir.** Les paiements simulés (mode test) sont comptés à part. Les noms et téléphones des créateurs sont des données personnelles : **chaque consultation est enregistrée au journal d'audit**.

### Tâche 15 — Décider du paiement de publication (3 $)

**Où.** Menu « Revenus invitations », carte « **Paiement de publication d'un événement** » (en haut de l'écran).

**À quoi ça sert.** Un hôte d'invitations numériques peut devoir payer, avec la **première commande** d'un événement, des **frais de publication** (3 $, une seule fois par événement). Ces frais sont **désactivés par défaut** : tant que personne ne les a activés, la publication est gratuite et l'hôte ne paie que ses invitations (0,60 $ chacune par défaut). **L'Administrateur ou le Chef d'entreprise** décide de les activer ou de les désactiver, **au début ou à la fin de chaque trimestre**.

**Les deux périodes de décision.** Le trimestre suit l'heure de Kinshasa. La période de **début** couvre les **15 premiers jours** du trimestre, celle de **fin** les **15 derniers jours**. Pendant ces périodes, tant que rien n'a été décidé depuis leur ouverture, la carte s'affiche en **orange** et un **bandeau orange** vous suit sur les autres écrans avec le bouton « Décider maintenant ».

**Pas à pas.**

1. Ouvrez « **Revenus invitations** » et lisez la carte : l'état (**ACTIVÉ** ou **DÉSACTIVÉ**), le montant, le trimestre en cours (par exemple « T4 2026 »).
2. Si vous le souhaitez, saisissez un **motif** (par exemple « promotion de fin d'année ») : il est conservé dans le journal d'audit.
3. Cliquez sur **« Activer le paiement »** (si l'état actuel est désactivé) ou sur **« Désactiver le paiement »** (s'il est activé). Si la décision est due et que l'état actuel vous convient, cliquez sur **« Maintenir l'état actuel »** : le rappel disparaît.
4. **Confirmez votre identité** : la plateforme demande votre mot de passe et le code à 6 chiffres de votre application d'authentification.
5. Lisez le message de confirmation (« Paiement de publication activé… » ou « …désactivé : la publication est gratuite »).
6. Vérifiez : le site public des invitations affiche (ou n'affiche plus) la ligne « Publication de l'événement », et votre décision apparaît dans « **Décisions précédentes** » (date, nom, rôle, trimestre, période, motif).

| État | Ce que voit l'hôte | Montant facturé à la première commande |
| --- | --- | --- |
| **Désactivé** (état d'origine) | Aucune ligne de publication | Invitations seulement (par exemple 3 × 0,60 = 1,80 $) |
| **Activé** | « Publication de l'événement : 3 $ » | 3 $ + invitations (par exemple 3 + 1,80 = 4,80 $) ; ensuite les invitations seulement |

> **À savoir.** Le montant (3 $ par défaut) se règle dans **Administration → Tarifs et contact**. Désactiver le paiement **conserve** le montant pour une réactivation. Les commandes déjà payées gardent les frais qui leur ont été appliqués. Vous pouvez décider **hors des périodes** de début et de fin : la décision est alors marquée « hors période » dans l'historique. Les commerciaux, les financiers et les organisateurs ne voient pas cette carte, et le serveur leur refuse l'action. Chaque décision est inscrite au journal d'audit (« Paiement de publication activé », « désactivé » ou « maintenu »).

> **Attention.** Le chef d'entreprise a le même droit que vous : **coordonnez-vous** pour ne pas inverser mutuellement vos décisions. Prévenez l'équipe commerciale avant d'activer ou de désactiver, car cela change ce que voient les hôtes.

> **Capture.** Cette carte est nouvelle dans cette version de la plateforme : sa capture d'écran sera ajoutée à la prochaine édition de ce guide. Le texte ci-dessus décrit l'écran tel que le code le produit.

### Tâche 16 — Vérifier l'identité des hôtes (KYC)

**Où.** Menu « KYC des hôtes ».

**À quoi ça sert.** Vérifier l'identité d'un hôte qui crée des invitations numériques. Tant que le dossier n'est pas validé, l'hôte **ne peut ni créer d'événement ni commander d'invitations**. L'hôte reçoit un SMS à chaque décision.

![Vérification d'identité (KYC)](entreprise/images/guide-personnel/adm-kyc.jpg)

*Le dossier d'un hôte : informations saisies, images de la pièce, signaux de revue, décision*

1. Filtrez les dossiers (en attente, validés, refusés) ou cherchez un nom, un téléphone, un numéro de pièce.
2. Lisez les **signaux de revue** : nom du dossier différent du nom du compte, pièce déjà utilisée par un autre compte, dossier en attente depuis 2 jours ou plus.
3. Cliquez sur **« Voir (tracé) »** pour afficher le recto, le verso et le selfie. **Chaque consultation est tracée** dans le journal d'audit.
4. Pour **valider**, attestez trois contrôles : les informations (nom, date de naissance, numéro) correspondent à la pièce ; la pièce est lisible, en cours de validité et ne semble pas falsifiée ; le selfie correspond à la photo de la pièce.
5. Pour **refuser**, choisissez un **motif type** (photo illisible, selfie flou, nom différent, pièce périmée ou non officielle, informations incohérentes) ou écrivez un motif : il est **obligatoire**.
6. Une identité validée peut être retirée avec « Retirer la validation » (motif obligatoire).

> **Attention.** Ne conservez et ne partagez aucune pièce d'identité en dehors de la plateforme.

### Tâche 17 — Lire le journal d'audit

**Où.** Menu « Journal d'audit » (aussi visible du Chef d'entreprise).

![Journal d'audit](entreprise/images/guide-personnel/adm-audit.jpg)

*Le journal d'audit : historique chaîné et non modifiable*

L'**historique complet des actions sensibles** : connexions, changements de tarif, réinitialisations de mots de passe, validations, consultations de données personnelles. Il est **en lecture seule** : aucun bouton ne modifie ni n'efface une ligne.

| Option | Effet |
| ----------------------- | ----------------------------------------------------------------------------- |
| **Filtres** | Rôle (« Tous les rôles », Responsable commercial, Admin financier, agent de portique…), texte libre (action, détail, compte), type d'action, tri « Plus récentes / Plus anciennes ». |
| **« Vérifier l'intégrité »** | Chaque ligne est chaînée à la précédente par une empreinte signée. La vérification dit si une ligne a été modifiée, supprimée ou ajoutée **en dehors du logiciel**. |
| **« Exporter (CSV) »** | Copie du journal à conserver. **À faire avant toute restauration** de sauvegarde. |

> **À savoir.** Lisez-le **chaque semaine** : connexions inhabituelles, changements de tarif, réinitialisations. Sans la clé `TNB_DATA_KEY` sur le serveur, les empreintes ne protègent pas contre quelqu'un qui aurait accès aux fichiers.

### Tâche 18 — Administrer la plateforme

**Où.** Menu « Administration » (un compteur « n à traiter » s'affiche à côté du nom quand des décisions attendent). L'écran est formé de deux blocs : le **Contrôle des organisateurs et du site public** (six sections) puis des **panneaux de gestion**.

#### Les six sections du contrôle

**a) Organisateurs.**

![Organisateurs](entreprise/images/guide-personnel/adm-ctrl-orga.jpg)

*Les organisateurs : statut, formule, contrat, coordonnées de transfert*

Vous **validez chaque compte organisateur** et lui attribuez sa **formule** (commission) selon son type d'événements. Pour chaque organisateur : statut (Validé / En attente), type d'événements demandé, contrat et accord de partenariat (acceptés ou non, avec la version), **coordonnées de transfert** (à vérifier par l'Admin financier).

| Option | Effet |
| ------------------------- | --------------------------------------------------------------------------- |
| **Formule** (liste déroulante) | Billetterie en ligne (8 %), Concerts (12 %), Concerts Pro (22 %). S'applique à ses **prochains** événements ; la formule d'un événement déjà publié se change dans « Événements des organisateurs ». |
| **« Valider »** | Valide le compte ; ses événements préparés sont publiés. |
| **« Suspendre »** | Retire l'organisateur de la vente ; ses événements sont retirés. Motif obligatoire, affiché à l'organisateur. |
| **« Remettre en attente »** | Remet le compte en attente. |
| **« Marquer vérifié »** | Après avoir vous-même contrôlé un numéro ou une adresse (appel, échange). |

**b) Événements des organisateurs.**

![Événements des organisateurs](entreprise/images/guide-personnel/adm-ctrl-evenements.jpg)

*Tous les événements, avec leur formule et la commission applicable*

Filtres **Tous / Publiés / Compte en attente / Retirés**. Pour chaque événement : photo, titre, code, lieu, organisateur, tarifs, **formule** (changeable) et commission. **« Retirer de la vente »** (motif obligatoire, affiché à l'organisateur) ; **« Remettre en vente »** n'est possible que si le compte de l'organisateur est validé.

**c) Messages.**

![Messages](entreprise/images/guide-personnel/adm-ctrl-messages.jpg)

*Les messages reçus par le formulaire « Nous contacter »*

Chaque message affiche le nom, le sujet, la date, le texte et les moyens de répondre (téléphone, **WhatsApp**, e-mail). **« Marquer comme traité »** le range ; la case « Afficher aussi les messages traités » le fait réapparaître.

**d) Tarifs et contact.**

![Tarifs et contact](entreprise/images/guide-personnel/adm-ctrl-tarifs.jpg)

*Coordonnées publiques, formules, reversements avant l'événement, invitations et publication*

| Zone | Ce qu'elle règle |
| ---------------------------------- | ------------------------------------------------------------------ |
| **Coordonnées** | E-mail, WhatsApp, adresse, horaires (onglet « Nous contacter » et pied de page). Le téléphone principal se règle dans la personnalisation. |
| **Formules** | Pourcentage et description de « Concerts », « Concerts Pro », « Billetterie en ligne ». S'applique aux **nouveaux** événements ; ceux déjà créés gardent leur taux. Mettez le contrat (article 6.1) en cohérence. |
| **Niveaux de partenariat** | Commission sur les événements du partenaire : Bronze, Argent, Or (8 / 7 / 5 % par défaut). |
| **Reversements avant l'événement** (contrat, art. 7.3) | Part du solde reversable avant la date de l'événement pour tous les organisateurs et partenaires (50 % par défaut ; depuis la 3.10.92, y compris les comptes ouverts par l'administration) ; le reste couvre d'éventuels remboursements et devient reversable après l'événement. Le plafond est revérifié par l'Admin financier au moment du transfert. |
| **Invitations des hôtes** | **Prix d'une invitation (QR code)** : 0,60 $ par défaut, entre 0,05 et 50 $ ; **frais de publication d'un événement** : montant de 3 $ par défaut (0 = gratuit), **désactivé par défaut** (le montant se règle ici ; l'**activation** se décide dans *Revenus invitations*, voir ci-dessous) ; **tarif dégressif** facultatif (5 paliers au plus, par commande). |
| **« Enregistrer »** | Les tarifs sont visibles tout de suite sur le site. |

> **À savoir.** Un nouveau tarif ne s'applique qu'aux **commandes futures** ; les commandes déjà passées gardent leur prix du jour. Les événements déjà publiés ne repaient pas les frais de publication. Chaque changement est journalisé.

> **Activer ou désactiver le paiement de publication (3 $) — Administrateur ou Chef d'entreprise, chaque début et chaque fin de trimestre.** Ouvrez **Revenus invitations** : la carte « Paiement de publication d'un événement » indique l'état (**désactivé tant que vous ne l'avez pas activé**), le trimestre en cours et les décisions précédentes. Cliquez sur **Activer le paiement** ou **Désactiver le paiement** (motif facultatif), puis confirmez votre identité (mot de passe et code à 6 chiffres). Pendant les 15 premiers et les 15 derniers jours du trimestre, un bandeau orange vous rappelle de décider tant que rien n'a été décidé : si l'état convient, cliquez sur **Maintenir l'état actuel**. Désactivé, la publication est gratuite sur le site, dans la commande et chez l'hôte ; le montant est conservé. Les commerciaux, les financiers et les organisateurs n'ont pas accès à ce réglage.

**e) Contrat et partenariat.**

![Contrat et partenariat](entreprise/images/guide-personnel/adm-ctrl-contrat.jpg)

*Le contrat de prestation de billetterie et l'accord de partenariat*

Deux textes au format Markdown (titres #, listes -, tableaux |, **gras**). Un avertissement indique le nombre de passages entre crochets **à compléter** (dénomination, RCCM, adresse…). Faites relire le texte par un avocat inscrit au barreau en RDC. **« Publier la nouvelle version »** crée une version : **chaque organisateur devra la relire et l'accepter à sa prochaine connexion**. « Revenir aux modèles » rétablit les textes livrés.

**f) Archives.**

![Archives](entreprise/images/guide-personnel/adm-ctrl-archives.jpg)

*Archives (affichées dès que le module de sauvegarde est configuré)*

Un événement **terminé depuis plus de 30 jours**, sans paiement ni reversement en cours et dont le solde est reversé, peut être **archivé** : ses billets, scans, commandes et reversements quittent la base courante pour alléger le serveur, mais restent restaurables. L'écran affiche l'état de la base (événements, billets, scans, commandes, mémoire du serveur). « Archiver… » demande une confirmation ; une ligne archivée propose « Restaurer ».

#### Les panneaux de gestion

**g) Comptes du personnel.**

![Comptes du personnel](entreprise/images/guide-personnel/adm-panel-personnel.jpg)

*Création et gestion des comptes du personnel et des organisateurs*

*Créer un compte du personnel* : nom complet, identifiant (ex. agent.porteA), téléphone, **rôle** (Agent de contrôle, Responsable commercial, Chef d'entreprise, Admin financier), e-mail (recommandé ; obligatoire pour certains rôles), région (pour le Responsable commercial). Cliquez sur **« Créer le compte »** : un **mot de passe provisoire** s'affiche **une seule fois** (bouton « J'ai noté »). La personne choisira son mot de passe à la première connexion.

*Ouvrir un compte organisateur ou partenaire* : seul l'Administrateur le peut (**plus d'inscription en ligne** pour eux). Faites-le **en rendez-vous**, après avoir vu les originaux : structure ou nom d'artiste, type de compte, **documents vérifiés** à cocher (identification nationale, statuts ou attestation de la structure, justificatif…) — la création est refusée si aucun document n'est coché —, note (ex. numéro de RCCM). La case « À la 1re connexion : accepter le contrat et l'accord de partenariat, puis saisir ses coordonnées de transfert » est recommandée.

| Action sur un compte | Effet |
| ---------------------------------- | ------------------------------------------------------------------ |
| **Rôle** (liste) | Changer le rôle. Donnez toujours le rôle **minimal**. |
| **« Réinitialiser »** | Génère un nouveau mot de passe provisoire (mot de passe oublié). |
| **« Désactiver » / « Réactiver »** | Bloque ou rend l'accès. Un départ = compte désactivé **le jour même**. |
| **« Débloquer »** | Lève le verrouillage après trop d'échecs de connexion. |
| **Double authentification : réinitialiser** | Pour un téléphone perdu : la personne réactivera la double authentification. |

> **Attention.** Les membres du **Chef d'entreprise, Responsable commercial et Admin financier** que vous créez restent **« à confirmer »** : ils ne peuvent rien valider tant qu'un autre membre de l'équipe ne les a pas confirmés. L'équipe de validation doit être **complète** (un membre de chaque rôle) : sinon un message « Configuration incomplète » s'affiche et aucun reversement n'est possible. Vous ne pouvez pas réinitialiser le mot de passe ni la double authentification d'un membre de l'équipe de validation : c'est le rôle d'un autre membre.

**h) Clients inscrits en ligne.**

![Clients](entreprise/images/guide-personnel/adm-panel-clients.jpg)

*Clients inscrits : recherche, désactivation, mot de passe, effacement*

Recherche (nom, téléphone, e-mail). **Désactiver / Réactiver** un client. **Mot de passe oublié** : **vérifiez l'identité d'abord** — rappelez **vous-même** le numéro (ne faites pas confiance au numéro qui vous appelle) et faites confirmer une commande récente — puis générez le mot de passe provisoire. **« Droit à l'effacement »** : nom, téléphone et e-mail sont **anonymisés partout** (compte, commandes, billets) ; les montants restent pour la comptabilité. **Irréversible.**

**i) Reversements en cours de validation.** Liste en lecture seule des demandes ouvertes avec leur étape. La validation se fait dans « Finance (reversements) » (Tâche 10).

**j) Service financier et comptes Mobile Money.**

![Service financier](entreprise/images/guide-personnel/adm-panel-financier.jpg)

*L'adresse du service financier et l'état des comptes Mobile Money*

L'entreprise encaisse et verse **uniquement par Mobile Money** (plus de compte bancaire). Les trois comptes sont configurés par le Chef d'entreprise ou l'Admin financier, dans le menu Finance. Vous y renseignez l'**adresse e-mail du service financier**, indiquée aux organisateurs pour leurs demandes de correction.

**k) Personnalisation du site.**

![Personnalisation](entreprise/images/guide-personnel/adm-panel-perso.jpg)

*Logo, nom, titres, compteur de visiteurs, logos des partenaires*

| Option | Effet |
| -------------------------------------------- | -------------------------------------------------------- |
| **Logo** (« Choisir une image », « Enregistrer le logo », « Retirer le logo ») | N'importe quelle image (PNG, JPEG, WebP, GIF, SVG), de n'importe quelle taille : adaptée automatiquement (512 px au plus, transparence conservée). Il apparaît dans les en-têtes, le site public, la connexion, les rapports et les bons imprimés. Sans logo, le **sigle** (4 caractères) est affiché. |
| **Nom de la plateforme**, **Sigle** | En-tête, onglet du navigateur, billets. |
| **Titre de la page d'accueil**, **Texte sous le titre**, **Texte du bas de page** | Les textes de la billetterie. |
| **Compteur de visiteurs** (case) | Affiche aujourd'hui / cette semaine / ce mois-ci (heure de Kinshasa ; robots exclus ; aucune donnée personnelle conservée). |
| **« Ils nous font confiance »** | Logos des partenaires de l'accueil : nom, site (facultatif), « Choisir le logo », « Ajouter » ; « Retirer » pour en enlever ; « Revérifier le dossier ». |

**l) Paramètres.**

![Paramètres](entreprise/images/guide-personnel/adm-panel-parametres.jpg)

*Paramètres généraux, sécurité et codes promotionnels*

| Paramètre | Effet |
| ---------------------------------------- | ------------------------------------------------------------ |
| **Nom de l'organisation**, **Téléphone** | Identité de l'entreprise (documents imprimés). |
| **Commission plateforme par défaut (%)** | Taux appliqué aux nouveaux événements sans formule. |
| **Remise manuelle maximale pour les organisateurs (%)** | Plafond des remises accordées au guichet. |
| **Invitations gratuites autorisées (% de la capacité)** | Plafond des invitations offertes par événement (10 % par défaut). |
| **Taux de change (pour 1 USD)** | Taux du franc congolais, avec la date de mise à jour (« à confirmer » tant qu'il n'est pas saisi). |
| **Portiques / entrées** (un par ligne) | Les noms que les agents choisiront sur leur téléphone (ex. Porte A, Porte B). |
| **Double authentification obligatoire** | Administrateurs et organisateurs devront l'activer à leur prochaine connexion. |
| **Conservation des données personnelles (mois)** | Passé ce délai après l'événement, noms, téléphones et e-mails des acheteurs sont anonymisés (montants conservés). 0 = jamais ; sinon de 6 à 120. |
| **Codes promotionnels** | Code (en majuscules), pourcentage de remise, case « actif » ; « Ajouter un code ». Utilisables par les clients sur la billetterie en ligne. |
| **« Enregistrer les paramètres »** | Applique et journalise. |

**m) Sauvegardes.**

![Sauvegardes](entreprise/images/guide-personnel/adm-sauvegardes.jpg)

*Sauvegardes automatiques et manuelles*

| Option | Effet |
| ---------------------------------- | ------------------------------------------------------------------ |
| **« Sauvegarder maintenant »** (+ commentaire) | Sauvegarde manuelle immédiate. |
| **Planification** | « Toutes les n heures / n jours » et nombre de sauvegardes gardées. **Conseil : toutes les 6 heures pendant les ventes.** |
| **État** | « Dernière sauvegarde », « Sauvegarde en retard », « Échec de la dernière sauvegarde » ; emplacement, espace libre, copie secondaire. |
| **Chiffrement** | « Fichiers chiffrés (TNB_DATA_KEY) » : illisibles sans la clé — **gardez-en une copie à part**. Un avertissement apparaît si les fichiers ne sont pas chiffrés. |
| **« Télécharger une copie complète »** | Demande votre **mot de passe et un code de double authentification**, puis télécharge toutes les données. À faire régulièrement et à garder **hors du serveur** (ordinateur, clé USB, cloud). |
| **« Télécharger (.json.gz) »**, **« Supprimer »** | Sur une sauvegarde de la liste. |
| **« Restaurer »** | **Remplace toutes les données actuelles.** Une sauvegarde de sécurité de l'état actuel est faite juste avant (vous pourrez revenir en arrière). Les billets vendus et les scans faits depuis la sauvegarde sont perdus : ne restaurez rien avant d'avoir **exporté le journal d'audit** et prévenu le Chef d'entreprise. |
| **« Importer un fichier de sauvegarde… »** | Un fichier .json.gz téléchargé ici, ou un .json d'une version précédente (migration). Remplace aussi toutes les données. |

**n) Journal d'audit.** Rappel du menu Tâche 17 en bas de l'écran Administration.

## 5. Ce que l'Administrateur ne fait pas

- Il ne transfère pas d'argent : le transfert est fait par l'Admin financier.
- Il ne peut pas réinitialiser le mot de passe d'un membre de l'équipe de validation.
- Il ne fixe pas les objectifs (Chef d'entreprise).
- Il ne modifie pas le journal d'audit : personne ne le peut.

## 6. Vos routines

| Quand | Ce que vous faites |
| --- | --- |
| **Chaque jour** | Tableau de bord : bandeau « À traiter », alertes ; valider les organisateurs en attente ; répondre aux messages ; vérifier les dossiers KYC ; déclarer clos les événements dont la fin est signalée ; validation finale des demandes |
| **Les jours d'événement** | Portique et journal des scans en direct ; ventes en ligne (« Vérifier le paiement ») |
| **Chaque semaine** | **Journal d'audit** (connexions, tarifs, réinitialisations) ; « Vérifier l'intégrité » ; copie complète de sauvegarde hors du serveur |
| **Chaque mois** | Revoir les comptes du personnel (désactiver les départs) ; revoir les tarifs ; archiver les événements anciens ; revoir les rôles |

## 7. Les erreurs fréquentes et comment les éviter

| Erreur | Conséquence | Bon réflexe |
| --- | --- | --- |
| Valider un reversement sans consulter le journal des scans | Reversement d'une somme que les entrées ne justifient pas | Ouvrir le journal de l'événement avant la validation finale |
| Confirmer par habitude | Fraude non vue | Lire montant, événement, compte, clôture, alertes jaunes |
| Modifier un tarif en pleine vente sans prévenir | Incompréhension commerciale (les commandes déjà passées gardent l'ancien prix) | Prévenir l'équipe, changer en dehors des pics |
| Approuver un hôte sans lire la pièce | Fraude à l'identité | Les trois attestations, une par une |
| Donner un rôle plus large que nécessaire | Risque d'abus | Rôle minimal ; un départ = compte désactivé le jour même |
| Restaurer une sauvegarde sans exporter le journal d'audit | Perte de traçabilité | Exporter le journal et prévenir le Chef d'entreprise d'abord |
| Remettre un mot de passe provisoire par message | Compte exposé | Remise en main propre, une seule fois |

**Les quatre principes de la séparation des rôles.**

1. **Personne ne s'auto-valide** : on ne confirme pas sa propre demande, on ne se confirme pas soi-même comme membre, on ne paie pas la demande qu'on a lancée.
2. **Quatre personnes, quatre étapes** : Chef d'entreprise, Responsable commercial, Administrateur, Admin financier.
3. **Tout est tracé** : chaque action sensible va au journal d'audit, chaîné et non modifiable.
4. **L'argent ne passe que par Mobile Money**, sur trois comptes connus, avec une référence pour chaque mouvement.

## 8. Que faire quand… (dépannage)

| Situation | Cause probable | Que faire |
| --- | --- | --- |
| Je ne vois pas la carte « À traiter par vous » | La demande n'est pas à votre étape, ou vous en êtes l'auteur | Lire le statut dans « Demandes de reversement » ; demander à l'autre membre |
| « Équipe incomplète : aucun reversement n'est possible » | Il manque un membre (Chef d'entreprise, Responsable commercial ou Admin financier) | L'Administrateur crée le compte manquant ; un autre membre le confirme |
| Impossible de demander un reversement | Événement non clos | L'organisateur signale la fin ; l'Administrateur déclare l'événement clos |
| Une commande reste « en attente » | La réponse de la passerelle n'est pas arrivée | Administrateur : « Vérifier le paiement » |
| Un membre a perdu son téléphone (double authentification) | — | Un autre membre réinitialise ; pour les autres comptes, l'Administrateur |
| « Mot de passe oublié » d'un membre de l'équipe de validation | — | Un **autre** membre de l'équipe clique sur « Réinitialiser » (jamais l'Administrateur) |
| « Serveur injoignable » | Réseau coupé | Attendre le retour du réseau ; ne rien saisir d'important |

## 9. Tarifs et règles à retenir

| Sujet | Valeur par défaut en 3.10.92 | Où la modifier |
| --- | --- | --- |
| Invitation numérique (par QR code) | **0,60 $** (entre 0,05 et 50 $) ; pas de remboursement des invitations payées | Administration → Tarifs et contact |
| Publication d'un événement par un hôte | **3 $, une seule fois**, avec la première commande (0 = gratuit) | Administration → Tarifs et contact |
| Formule « Billetterie en ligne » | **8 %** | Administration → Tarifs et contact |
| Formule « Concerts » | **12 %** | idem |
| Formule « Concerts Pro » | **22 %** | idem |
| Partenaires Bronze / Argent / Or | **8 / 7 / 5 %** | idem |
| Part reversable avant l'événement (tous les organisateurs, 3.10.92) | **50 %** | idem |
| Invitations offertes par un organisateur | jusqu'à **10 %** de la capacité | Administration → Paramètres |
| Conservation des données personnelles | à définir (0 = jamais ; de 6 à 120 mois) | Administration → Paramètres |
| Mot de passe | 10 caractères minimum | Menu du compte |
| Comptes Mobile Money de l'entreprise | **3** : M-Pesa, Orange Money, Airtel Money | Tableau de bord financier |
| Archivage d'un événement | terminé depuis plus de **30 jours**, solde reversé | Administration → Archives |

## 10. Glossaire

| Terme | Sens |
| --- | --- |
| **Plage** | Lot de billets numérotés, générés pour un revendeur ou un guichet, comptés comme places vendues. |
| **Reversement** | Paiement à l'organisateur de sa part nette, après son événement. |
| **Part nette** | Ventes moins la commission de Ticket Nde Biso. |
| **Validée au portique** | Part des billets effectivement scannés à l'entrée. |
| **Clôture** | Déclaration, par l'Administrateur, qu'un événement est terminé ; ferme la vente et le portique, ouvre les reversements. |
| **Compte d'encaissement** | Compte Mobile Money qui reçoit les achats en ligne (déclaré chez FlexPay). |
| **Compte des commissions** | Compte Mobile Money qui reçoit les commissions de Ticket Nde Biso. |
| **Rapprochement** | Comparaison du fichier de la plateforme avec le relevé FlexPay et ceux des opérateurs. |
| **KYC** | Vérification d'identité (« Know Your Customer ») d'un hôte d'invitations. |
| **Hors ligne** | Contrôle au portique sans connexion Internet ; chaque lot de billets est rattaché à un portique. |
| **Double authentification** | Code à 6 chiffres généré par une application sur le téléphone, en plus du mot de passe. |
| **Journal d'audit** | Historique chaîné et non modifiable des actions sensibles. |
| **Mode test** | Paiements simulés : aucun argent n'est débité, les billets sont refusés au portique. |

## 11. Votre fiche de contrôle

Cochez chaque tâche une fois que vous l'avez réalisée au moins une fois en essai.

| Fait | N° | Tâche |
| --- | --- | --- |
| ☐ | Tâche 1 | Suivre le tableau de bord |
| ☐ | Tâche 2 | Créer et gérer les événements |
| ☐ | Tâche 3 | Suivre les ventes en ligne |
| ☐ | Tâche 4 | Générer et suivre des plages de billets |
| ☐ | Tâche 5 | Offrir des invitations |
| ☐ | Tâche 6 | Contrôler les entrées au portique |
| ☐ | Tâche 7 | Retrouver, bloquer ou renvoyer un billet |
| ☐ | Tâche 8 | Consulter le journal des scans |
| ☐ | Tâche 9 | Suivre les reversements des organisateurs |
| ☐ | Tâche 10 | Clôturer un événement et donner la validation finale |
| ☐ | Tâche 11 | Analyser les objectifs |
| ☐ | Tâche 12 | Produire des rapports et des impressions |
| ☐ | Tâche 13 | Lire la rentabilité |
| ☐ | Tâche 14 | Suivre les revenus des invitations |
| ☐ | Tâche 15 | Décider du paiement de publication (3 $) |
| ☐ | Tâche 16 | Vérifier l'identité des hôtes (KYC) |
| ☐ | Tâche 17 | Lire le journal d'audit |
| ☐ | Tâche 18 | Administrer la plateforme |
