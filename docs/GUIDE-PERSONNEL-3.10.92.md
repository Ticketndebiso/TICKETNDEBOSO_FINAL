# Ticket Nde Biso — Guide d'utilisation du personnel

Chris Kamanda · 13 novembre 2026 · application en version 3.10.92

> Ce guide décrit, **écran par écran et option par option**, ce que font les quatre personnels de la plateforme : l'**Administrateur**, le **Chef d'entreprise**, le **Responsable commercial** et l'**Admin financier**. Chaque option est expliquée avec son utilité, la marche à suivre et les pièges à éviter. Les captures viennent d'une instance de démonstration de la version 3.10.92 (données fictives, paiements simulés) : les noms, numéros et montants sont inventés. Il remplace, pour ces quatre rôles, les chapitres « Espace de l'administrateur » et « Finance et reversements » de l'ancien Guide d'utilisation et corrige les passages des fascicules de formation 3 et 5 signalés en annexe C.

## 1. Comment utiliser ce guide

Lisez d'abord le chapitre 2 (vue d'ensemble, menus de chaque rôle, circuit des reversements, règles de sécurité), puis **le chapitre de votre rôle** : chapitre 3 pour l'Administrateur, 4 pour le Chef d'entreprise, 5 pour le Responsable commercial, 6 pour l'Admin financier. Le chapitre 7 donne les routines (jour, semaine, mois) et les erreurs à éviter ; les annexes contiennent les tarifs, les limites connues et le glossaire.

Chaque option suit le même plan :

| Rubrique | Ce qu'elle contient |
| ------------------- | --------------------------------------------------------------------------------- |
| **Où** | le menu à ouvrir (le texte exact du bouton, tel qu'il apparaît à l'écran) |
| **À quoi ça sert** | la raison d'être de l'écran |
| **Pas à pas** | les gestes à faire, dans l'ordre |
| **À savoir** | une règle, une limite ou un piège |

Les noms de boutons sont écrits entre guillemets français, par exemple « Validation finale ». Un montant est toujours en dollars américains ($) ; l'affichage peut passer en francs congolais (FC) avec le sélecteur de devise en haut de l'écran.

## 2. Vue d'ensemble

### 2.1 Les quatre rôles en un coup d'œil

| Rôle | Mission | Ce qu'il est seul à faire |
| ------------- | -------------------------------------------- | -------------------------------------------- |
| **Administrateur** | Superviser toute la plateforme : comptes, organisateurs, événements, tarifs, contrat, vérification d'identité, sauvegardes | Ouvrir les comptes du personnel et des organisateurs ; valider les organisateurs ; déclarer un événement clos ; **validation finale** des reversements (étape 3) |
| **Chef d'entreprise** | Piloter l'activité et assumer la première validation des reversements | Fixer les objectifs ; **confirmer les reversements (étape 1)** ; configurer, avec l'Admin financier, les trois comptes Mobile Money |
| **Responsable commercial** | Accompagner les organisateurs sur le terrain et contrôler leurs demandes | **Confirmer les reversements (étape 2)** |
| **Admin financier** | Tenir la trésorerie et exécuter les paiements | **Transférer l'argent par Mobile Money et enregistrer la référence (étape 4)** ; enregistrer les dépôts d'espèces ; lancer une demande pour un organisateur ; rapprocher les paiements en ligne |

Ticket Nde Biso n'organise pas les événements : elle fournit la billetterie, les points de vente, le contrôle d'accès et les encaissements. L'argent des ventes en ligne arrive sur le compte d'encaissement de l'entreprise ; il est reversé aux organisateurs **après** leur événement, selon le circuit en quatre étapes décrit au 2.3.

### 2.2 Qui voit quoi : les menus de chaque rôle

Le menu horizontal en haut de l'écran change selon le rôle. Un « ● » signifie que le menu existe pour ce rôle ; « lecture » veut dire qu'il peut regarder sans modifier.

| Menu | Administrateur | Chef d'entreprise | Resp. commercial | Admin financier |
| ------------------------ | :------------------: | :------------------: | :------------------: | :------------------: |
| Tableau de bord | ● | | | |
| Événements & Vente | ● | | | |
| Ventes en ligne | ● | | | |
| Plages | ● | | | |
| Invitations offertes | ● | | | |
| Portique (scan) | ● | | | |
| Billets | ● | | | |
| Journal des scans | ● | | | |
| Reversements | ● | | | |
| Finance (reversements) / **Tableau de bord financier** | ● (« Finance (reversements) ») | ● | ● | ● |
| Événements en cours et passés | | ● | ● | ● |
| Analyse et objectifs | lecture | ● (modifie) | | |
| Rapports et impressions | ● | ● | ● | ● |
| Rentabilité | ● | | | |
| Revenus invitations | ● | ● | | |
| KYC des hôtes | ● | | | |
| Journal d'audit | ● | ● | | |
| Administration | ● | | | |

L'Administrateur a **17 menus**, le Chef d'entreprise **6**, le Responsable commercial **3** et l'Admin financier **3**.

> **À savoir.** Les quatre rôles du personnel ne voient **aucune donnée d'acheteur** (nom, téléphone d'un client) dans les écrans financiers et les rapports : ils voient des montants, des événements et des organisateurs. L'Administrateur est le seul à consulter les clients inscrits, pour l'assistance.

### 2.3 Le circuit de reversement en quatre étapes

Un organisateur ne reçoit sa part qu'une fois son événement terminé et **clos**. Quatre personnes différentes interviennent, **dans cet ordre**, et personne ne peut valider deux étapes de la même demande.

![Le circuit des reversements : demande, trois validations, transfert](entreprise/images/cartographie/flux-reversement.png)

*Du portique au transfert : vente et entrées validées, clôture de l'événement, demande de l'organisateur, puis les quatre étapes de validation*

| Étape | Qui | Ce qu'il fait | Statut affiché |
| ----- | ------------------------ | ------------------------------ | ---------------------------------------- |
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

### 2.4 Règles communes de connexion et de sécurité

**Première connexion.** Le compte est créé par l'Administrateur, qui remet un **mot de passe provisoire une seule fois**. À la première connexion, la plateforme demande de choisir un nouveau mot de passe (10 caractères au minimum) puis, si la double authentification est exigée, de l'activer.

**Le menu du compte.** Cliquez sur votre nom en haut à droite (« Prénom · Rôle »).

![Le menu du compte](entreprise/images/guide-personnel/ceo-menu-compte.jpg)

*Le menu du compte : changer le mot de passe, activer la double authentification, télécharger ses données, se déconnecter*

| Option | À quoi elle sert |
| ---------------------------------- | ------------------------------------------------------------------ |
| **Changer mon mot de passe** | Saisissez le mot de passe actuel puis le nouveau, puis « Enregistrer ». Tous les autres postes connectés avec ce compte sont déconnectés. |
| **Double authentification — « Activer »** | Un QR code à scanner avec Google Authenticator ou Microsoft Authenticator ; ensuite, chaque connexion demande un code à 6 chiffres. Fortement recommandée pour les quatre rôles. |
| **Double authentification — « Désactiver »** | Demande le mot de passe et un code à 6 chiffres. |
| **Télécharger mes données** | Fichier de vos propres données personnelles (droit d'accès). |
| **Se déconnecter** | Ferme la session. À faire sur tout ordinateur partagé. |

**Autres règles.**

- Après plusieurs tentatives échouées, la plateforme ralentit les essais : attendez quelques minutes.
- **Mot de passe oublié ou téléphone perdu** : un membre du personnel ne peut pas se réinitialiser lui-même. Un **autre membre de l'équipe** (ou l'Administrateur, pour les comptes qu'il a ouverts) génère un mot de passe provisoire, ou réinitialise la double authentification.
- Le bandeau « Connecté au serveur » en haut de l'écran passe à « Serveur injoignable » si le réseau est coupé : ne saisissez rien d'important tant qu'il n'est pas redevenu vert.
- Le sélecteur **USD / CDF** change l'affichage des montants ; les calculs se font toujours en dollars. Le taux du franc congolais se règle dans Administration → Paramètres.

> **Attention.** Ne notez jamais un mot de passe provisoire dans un message : remettez-le **en main propre**. Il n'est affiché qu'une seule fois.

## 3. L'Administrateur

L'Administrateur est le **gardien de la plateforme**. Il ouvre les comptes (personnel, organisateurs), valide les organisateurs et leur formule, règle les tarifs et le contrat, vérifie l'identité des hôtes, surveille les ventes et les portiques, **clôture les événements**, donne la **validation finale** des reversements et garantit les sauvegardes. Il dispose de **17 menus**, présentés ci-dessous dans l'ordre où ils apparaissent à l'écran.

### 3.1 Tableau de bord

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

### 3.2 Événements & Vente

**Où.** Menu « Événements & Vente ».

**À quoi ça sert.** Créer et gérer les événements, pour vous-même ou **au nom d'un organisateur**, et vendre des billets au guichet de l'administration.

![Événements & Vente](entreprise/images/guide-personnel/adm-evenements.jpg)

*La liste des événements : chaque carte montre le statut, la capacité, les catégories et les actions*

**Créer un événement.** Bouton « Créer Événement » (ou « Nouveau Concert / Conférence »).

![Créer un nouvel événement](entreprise/images/guide-personnel/adm-modal-creer.jpg)

*La fenêtre « Créer un Nouvel Événement »*

1. **Titre de l'événement** (ex. « Concert de fin d'année »).
2. **Organisateur responsable** : choisissez le compte de l'organisateur, ou rattachez l'événement à vous-même. S'il n'existe aucun organisateur, créez-le d'abord dans Administration (3.17).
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
| **« Vendre des billets »** | Vente au guichet de l'administration : choisissez la catégorie et la quantité, encaissez, remettez les billets. **L'argent encaissé en espèces est à déposer** sur le compte d'encaissement (voir 6.3). |
| **« 🏷️ Générer une Plage de Billets (Guichet / Lot) »** | Ouvre la fenêtre des plages (3.4). |
| **Contrôle au portique sans connexion Internet** | Autorise le scan hors ligne ; chaque lot de billets est alors rattaché à **un seul portique**. Désactivé par défaut. |
| **« Clôturer » / « Rouvrir »** | Clôturer ferme la vente et retire l'événement des portiques ; c'est une étape **obligatoire** avant tout reversement (voir 3.10). |
| **« Annuler l'événement »** | Irréversible : tous les billets sont annulés (refusés au portique), la vente est fermée, les commandes en ligne et les ventes du guichet de l'administration passent « à rembourser » et les acheteurs sont prévenus par SMS. Pour confirmer, **saisissez le code de l'événement** (ex. EVT-2026-06). |

> **À savoir.** Les organisateurs validés publient eux-mêmes leurs événements. Les frais de publication (3 $ par défaut, **désactivés tant que l'Administrateur ou le Chef d'entreprise ne les active pas**) sont, une fois activés, payés **une seule fois**, avec la première commande. Les événements d'un organisateur dont le compte est encore « en attente » sont publiés automatiquement quand vous validez le compte.

### 3.3 Ventes en ligne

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

> **Attention.** N'émettez jamais de billet à la main pour une commande non confirmée : utilisez « Vérifier le paiement ». Si de l'argent est reçu sans place disponible (catégorie complète, montant ou devise différents), la commande apparaît dans « Remboursements aux clients » du menu Finance (voir 6.7).

### 3.4 Plages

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

### 3.5 Invitations offertes

**Où.** Menu « Invitations offertes ».

**À quoi ça sert.** Émettre des **billets gratuits et nominatifs** (invités d'honneur, artistes, presse). Ce n'est pas une vente : aucune commission ni reversement.

![Invitations offertes](entreprise/images/guide-personnel/adm-invitations.jpg)

*Le menu Invitations offertes (ici sans événement en cours : « créez d'abord un événement »)*

1. **Choisissez un modèle** de carte d'invitation.
2. Ajoutez le message (variables possibles : {invite}, {evenement}, {date}, {heure}, {lieu}, {organisateur}, {lien}).
3. **Ajoutez les invités**, un par ligne : « Nom ; téléphone » et, au besoin, le nombre de places (ex. « Famille Mbuyi ; 0899000002 ; 3 »).
4. Cliquez sur **« Créer les invitations »**. Chaque invité reçoit un lien ; vous pouvez le copier ou l'envoyer par WhatsApp. « Annuler l'invitation » rend la place.

> **À savoir.** Une invitation **consomme une place** de la catégorie choisie, vaut **une personne = une entrée**, et un organisateur ne peut inviter que jusqu'à un pourcentage de la capacité (10 % par défaut, réglable dans Administration → Paramètres). Chaque émission est inscrite au journal d'audit, sans le nom des invités.

### 3.6 Portique (scan)

**Où.** Menu « Portique (scan) ».

**À quoi ça sert.** Contrôler les entrées depuis l'ordinateur ou le téléphone : par caméra ou par saisie du code (douchette).

![Le portique de contrôle](entreprise/images/guide-personnel/adm-portique.jpg)

*Le visuel de contrôle : porte d'accès, événement contrôlé, caméra, champ de code, résultat du scan*

1. Choisissez la **Porte d'accès** (ex. « Porte A ») et l'**Événement contrôlé** (ou « Tous les événements »).
2. Présentez le QR code devant la caméra, ou saisissez / scannez le code (ex. E01-7KQ9MZ3XPA) puis **« Valider »**.
3. Lisez le résultat : **ACCÈS VALIDE & AUTORISÉ** (vert), **REFUS : DOUBLON DÉTECTÉ** (billet déjà utilisé), **REFUS : BILLET SUR LISTE NOIRE**, ou billet inconnu / contrefait.

> **À savoir.** Une entrée par billet, même avec plusieurs portiques. L'agent est enregistré automatiquement. Le scan hors ligne n'est possible que si l'événement l'autorise (voir 3.2).

### 3.7 Billets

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

### 3.8 Journal des scans

**Où.** Menu « Journal des scans (n) ».

**À quoi ça sert.** Contrôler **qui est entré, quand, par quelle porte, avec quel agent**, et repérer les fraudes.

![Journal des scans](entreprise/images/guide-personnel/adm-journal.jpg)

*Le journal des scans : heure, code, titulaire, porte et agent, résultat et motif*

- Filtre texte (code, nom, porte ou agent) et filtre de résultat : **Autorisés**, **Refusés (fraude doublon)**, **Refusés (billet blacklisté)**, **Inconnus / contrefaits**.
- Les scans **hors ligne** sont signalés ; après synchronisation, le serveur peut en refuser (doublon, bloqué, inconnu).
- **À faire avant chaque validation finale d'un reversement** : consulter ce journal pour l'événement concerné.

### 3.9 Reversements

**Où.** Menu « Reversements ».

**À quoi ça sert.** Suivre en lecture les demandes des organisateurs et partenaires.

![Reversements](entreprise/images/guide-personnel/adm-reversements.jpg)

*Reversements financiers des promoteurs et organisateurs*

Le tableau montre l'identifiant (REV-2026-…), l'événement et l'organisateur, le montant, le canal de règlement, le compte de réception, le statut du virement et le **suivi des validations** (les quatre étapes). « Demander une modification » est une demande écrite adressée à l'Admin financier ; « Imprimer le bon de reversement » produit le bon officiel.

> **À savoir.** **La validation se fait dans le menu « Finance (reversements) »** (3.10), pas ici.

### 3.10 Finance (reversements) : clôture et validation finale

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
2. Contrôlez le **journal des scans** de l'événement (3.8) : les entrées doivent correspondre aux ventes.
3. Cliquez sur **« Validation finale »**, ou sur **« Refuser »** en saisissant un **motif** (il est communiqué au demandeur). **« Bon »** imprime le bon de reversement.

![Trésorerie et comptes Mobile Money](entreprise/images/guide-personnel/adm-fin-tresorerie.jpg)

*« Trésorerie et comptes Mobile Money » (lecture)*

Plus bas, vous lisez (sans modifier) les **comptes Mobile Money** de l'entreprise, la **trésorerie** (encaissé, commissions à virer, dû aux organisateurs, solde attendu du compte d'encaissement), la liste de toutes les **demandes de reversement** (filtres « En validation », « Payées », « Refusées », « Toutes ») et l'**équipe de validation**. Ces zones sont décrites en détail au chapitre 6.

> **Attention.** Vous ne pouvez pas confirmer une demande que vous avez vous-même lancée, ni donner la validation finale sur la même demande qu'une autre étape que vous auriez franchie : quatre personnes différentes interviennent. Ne validez jamais « par habitude ».

### 3.11 Analyse et objectifs

**Où.** Menu « Analyse et objectifs » (lecture seule pour vous : le Chef d'entreprise fixe les objectifs, voir 4.4).

![Analyse prédictive et objectifs](entreprise/images/guide-personnel/adm-analyse.jpg)

*Analyse prédictive : réalisé, prévision de fin de période, objectifs, ventes sur 12 mois et prévision à 3 mois*

Cinq cartes (ventes de billets, commissions, billets vendus, nouveaux événements, organisateurs actifs) comparent **le réalisé**, **le prévu en fin de période** et **l'objectif**, avec un état : « Objectif atteint », « En bonne voie », « Juste en dessous », « En retard ». Les boutons **Mois / Trimestre / Année** changent la période. Le graphique montre les 12 derniers mois et une **prévision à 3 mois** avec fourchette ; le tableau du bas donne, pour chaque événement à venir, le remplissage prévu et le niveau de risque.

### 3.12 Rapports et impressions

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

### 3.13 Rentabilité

**Où.** Menu « Rentabilité ».

![Rentabilité](entreprise/images/guide-personnel/adm-renta.jpg)

*Rentabilité : le modèle économique en trois chiffres*

Rappel du **modèle économique** : commission de la plateforme par défaut sur chaque billet (8 % pour la formule « Billetterie en ligne »), part reversée au promoteur (92 % dans cet exemple) et règle de sécurité « une entrée par billet ». Les cartes du haut donnent les recettes brutes, la commission, les entrées émargées et les tentatives de fraude.

> **À savoir.** Le texte « marge brute de 10 % configurable » de cette page est un rappel historique : la commission réelle dépend de la **formule** attribuée à chaque organisateur (Billetterie en ligne 8 %, Concerts 12 %, Concerts Pro 22 %, partenaires 8 / 7 / 5 %).

### 3.14 Revenus invitations

**Où.** Menu « Revenus invitations » (aussi visible du Chef d'entreprise).

![Revenus des invitations](entreprise/images/guide-personnel/adm-revinv.jpg)

*Revenus des invitations par événement et par créateur*

Combien rapportent les **invitations payantes** des hôtes (0,60 $ par QR code par défaut) : total, nombre de commandes payées, événements, créateurs avec ou sans compte, **revenu par jour**, et deux vues (**Par événement** / **Par créateur**). Le bouton d'export (CSV) produit le détail ; « À rembourser » signale les échecs.

> **À savoir.** Les paiements simulés (mode test) sont comptés à part. Les noms et téléphones des créateurs sont des données personnelles : **chaque consultation est enregistrée au journal d'audit**.

### 3.15 KYC des hôtes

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

### 3.16 Journal d'audit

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

### 3.17 Administration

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

**i) Reversements en cours de validation.** Liste en lecture seule des demandes ouvertes avec leur étape. La validation se fait dans « Finance (reversements) » (3.10).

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

**n) Journal d'audit.** Rappel du menu 3.16 en bas de l'écran Administration.

### 3.18 Ce que l'Administrateur ne fait pas

- Il ne transfère pas d'argent : le transfert est fait par l'Admin financier.
- Il ne peut pas réinitialiser le mot de passe d'un membre de l'équipe de validation.
- Il ne fixe pas les objectifs (Chef d'entreprise).
- Il ne modifie pas le journal d'audit : personne ne le peut.

## 4. Le Chef d'entreprise

Le Chef d'entreprise **pilote l'activité** et assume la **première étape** du circuit de reversement. Il dispose de **6 menus** : Tableau de bord financier, Événements en cours et passés, Analyse et objectifs, Rapports et impressions, Revenus invitations, Journal d'audit. Il n'a pas de menu « Tableau de bord » général : son tableau de bord est **financier**.

### 4.1 Tableau de bord financier

**Où.** Menu « Tableau de bord financier » (premier écran).

**À quoi ça sert.** Voir l'argent dû aux organisateurs, **confirmer ou refuser** les demandes de reversement de l'étape 1, et suivre la trésorerie.

![En-tête du tableau de bord financier](entreprise/images/guide-personnel/ceo-entete.jpg)

*L'en-tête rappelle les quatre étapes ; votre étape (1) est en foncé*

L'écran est une suite de **zones**, de haut en bas. Certaines n'apparaissent que si elles ont quelque chose à afficher.

**Zone 1 — « Sommes dues aux organisateurs et partenaires ».**

![Sommes dues](entreprise/images/guide-personnel/ceo-dues.jpg)

*Sommes dues : quatre cartes, puis une carte par événement*

| Élément | Signification |
| ------------------------ | ---------------------------------------------------------------------------- |
| **Part nette** | Ce qui revient aux organisateurs : ventes en ligne et au guichet de l'administration, **commission déduite**. |
| **Validée au portique** | La part des billets effectivement entrés (scannés au portique). |
| **Reversé** | Déjà payé. |
| **Reste dû** | Part nette moins reversé, moins en validation. La ligne du dessous donne les **espèces à déposer**. |
| **Carte d'un événement** | Barre (vert reversé · jaune en validation · bleu reste dû · trait validé au portique), « En ligne », « Guichet admin », « Au portique », et l'état : « Clos le … : reversement possible » ou « Événement à venir : reversement possible après sa clôture ». |
| **Bandeau jaune sur une carte** | « n $ d'espèces du guichet administration pas encore versés sur le compte d'encaissement Mobile Money : contrôlez-le avant de payer. » |

**Zone 2 — « Membres de l'équipe à confirmer ».** Quand l'Administrateur ajoute un membre (par exemple un second Admin financier), il apparaît ici avec « ajouté par … ». **Vérifiez auprès de la personne** qu'elle est bien celle attendue, puis cliquez sur **« Confirmer »**. Vous ne pouvez pas vous confirmer vous-même.

**Zone 3 — « À traiter par vous ».**

![À traiter par vous : étape 1](entreprise/images/guide-personnel/ceo-traiter.jpg)

*La demande de reversement qui attend votre confirmation*

La carte montre la référence (REV-2026-…), le montant, l'événement, l'organisateur, le **compte de destination** (« Vers : M-Pesa — … »), les quatre étapes avec leur état et les **points à contrôler** en jaune.

1. Vérifiez que l'**événement est clos** (message vert sur la carte « Sommes dues »).
2. Vérifiez que le **montant demandé** est inférieur ou égal au « Reste dû » de l'événement.
3. Lisez les alertes jaunes : espèces non déposées, coordonnées de transfert modifiées récemment.
4. Cliquez sur **« Confirmer »** : la demande passe à l'étape 2. Ou sur **« Refuser »** : saisissez un **motif** clair, il est communiqué au demandeur. **« Bon »** imprime le bon de reversement.

> **À savoir.** Une demande ne peut plus être modifiée par l'organisateur : toute correction passe par l'e-mail du service financier et par l'Admin financier (6.10).

**Zone 4 — « Comptes Mobile Money de l'entreprise ».**

![Comptes Mobile Money](entreprise/images/guide-personnel/ceo-comptes.jpg)

*Les trois comptes Mobile Money de l'entreprise, avec leur rôle*

L'entreprise encaisse et verse **uniquement par Mobile Money**. Trois opérateurs sont obligatoires : **M-Pesa, Orange Money, Airtel Money**.

- Un compte reçoit **les achats en ligne** (celui déclaré chez FlexPay) : c'est le **compte d'encaissement**.
- Un autre reçoit **les commissions** de Ticket Nde Biso : le **compte des commissions**.
- Le troisième sert de **relais**.

**Pas à pas : « Modifier les comptes ».**

![Formulaire des comptes](entreprise/images/guide-personnel/ceo-momo-form.jpg)

*Le formulaire : trois numéros, trois titulaires, deux choix d'opérateur*

1. Pour chaque opérateur, saisissez le **numéro** (ex. 0812345678) et le **titulaire** (ex. « Ticket Nde Biso SARL »). Les trois numéros doivent être **différents**.
2. Choisissez le **« Compte d'encaissement des achats en ligne »** et le **« Compte des commissions »** : ils doivent être sur **deux opérateurs différents**.
3. Cliquez sur **« Enregistrer les trois comptes »**.
4. Un **changement** de comptes déjà configurés n'est pas immédiat : une bannière « Modification en attente de la seconde validation » apparaît. **L'autre responsable** (le Chef d'entreprise ou l'Admin financier, celui qui n'a pas fait la proposition) clique sur **« Confirmer »** ou **« Refuser »** ; l'auteur peut **« Annuler ma proposition »**.

> **Attention.** Afrimoney n'est plus un compte de l'entreprise depuis la 3.10.92. Tant que les trois comptes ne sont pas configurés, **aucun versement n'est possible**.

**Zone 5 — « Rapprochement des paiements en ligne ».** Choisissez **Du / Au** puis **« Télécharger le rapprochement (CSV) »**. Chaque semaine (et chaque jour les semaines de gros événements), comparez ce fichier au relevé FlexPay et à l'historique de chaque opérateur : toute ligne « payé sans n° FlexPay », « à rembourser » ou absente du relevé est à examiner. Les paiements simulés ne figurent jamais dans le fichier.

**Zone 6 — « Trésorerie et comptes Mobile Money ».**

![Trésorerie](entreprise/images/guide-personnel/ceo-tresorerie.jpg)

*Trésorerie : encaissé, commissions à virer, dû aux organisateurs, solde attendu du compte d'encaissement*

| Carte | Signification |
| ----------------------- | ----------------------------------------------------------------------------- |
| **Encaissé** | Total des encaissements, avec le détail « en ligne » et « guichet admin ». |
| **Commissions à virer** | Part de Ticket Nde Biso encore sur le compte d'encaissement, à virer vers le compte des commissions ; devient « Commissions à ramener au compte 1 » si des commissions ont été virées sur des billets annulés depuis. |
| **Dû aux organisateurs** | Somme restant due, avec « reversés » et « en validation ». |
| **Solde attendu compte 1** | Encaissé − reversé − commissions virées (+ remboursements dus) : ce que le compte d'encaissement doit contenir une fois toutes les espèces déposées ; le « solde réel » (3.10.92) ne compte que les espèces déposées. |

La ligne orange « Paiements simulés (MODE TEST) … jamais comptés » rappelle que les essais ne comptent pas. En dessous, le **tableau des virements** (date, montant, référence, de → vers, par qui) enregistre les dépôts d'espèces et les virements de commissions.

**Zone 7 — « Demandes de reversement ».**

![Demandes de reversement](entreprise/images/guide-personnel/ceo-demandes.jpg)

*Toutes les demandes, avec leur suivi à quatre étapes*

Filtres **« En validation »**, **« Payées »**, **« Refusées »**, **« Toutes »**. Chaque ligne montre la référence, l'événement, l'organisateur, le montant, l'étape en cours et le détail de qui a validé quoi (au survol : l'heure et le motif). Le bouton **« Bon »** imprime le bon.

**Zone 8 — « Équipe de validation ».**

![Équipe de validation](entreprise/images/guide-personnel/ceo-equipe.jpg)

*Un membre par rôle ; « Réinitialiser » pour un mot de passe oublié*

Les trois rôles de l'équipe avec leur identifiant, leur région (pour le Responsable commercial) et le badge « à confirmer » si besoin. **« Réinitialiser »** (sur un **autre** membre) génère un nouveau mot de passe provisoire, à remettre **en main propre**. Une phrase rappelle que mots de passe et double authentification des membres sont réinitialisés par un autre membre de l'équipe, **jamais par l'Administrateur**. Le lien « Service financier » donne l'adresse e-mail à laquelle les organisateurs écrivent.

### 4.2 Événements en cours et passés

**Où.** Menu « Événements en cours et passés ».

**À quoi ça sert.** Suivre **les ventes, le remplissage, la clôture et les sommes dues** de chaque événement, sans aucune donnée d'acheteur.

![Événements en cours et passés](entreprise/images/guide-personnel/ceo-events.jpg)

*Deux onglets : « En cours et à venir » et « Passés »*

| Option | Détail |
| -------------------------- | -------------------------------------------------------------------------- |
| **Recherche** | Par événement, organisateur ou lieu. |
| **« En cours et à venir (n) »** | Événements à venir ou du jour. |
| **« Passés (n) »** | Événements terminés. |
| **Fiche d'événement** | Billets vendus sur la capacité, **remplissage en %**, état (« Dans n j », « Passé, fin à signaler », « Fin signalée, clôture à faire », « Clos le … », « Annulé le … »), et **« Reste dû »**. |

> **À savoir.** Un reversement n'est possible qu'une fois l'événement **clos**. Un événement « passé, fin à signaler » signifie que l'organisateur n'a pas encore déclaré la fin : relancez-le.

### 4.3 Analyse et objectifs

**Où.** Menu « Analyse et objectifs ». **Vous seul pouvez modifier les objectifs.**

![Analyse et objectifs](entreprise/images/guide-personnel/ceo-analyse.jpg)

*Objectifs, réalisé et prévision de fin de période*

1. Choisissez la période : **Mois**, **Trimestre** ou **Année**. La ligne du haut indique le pourcentage écoulé et le nombre de jours restants.
2. Lisez les **cinq cartes** : **Ventes de billets**, **Commissions**, **Billets vendus**, **Nouveaux événements**, **Organisateurs actifs**. Chaque carte donne le **réalisé** (barre foncée), le **prévu en fin de période** (barre claire), l'**objectif** (trait rouge) et le **rythme nécessaire** par jour pour l'atteindre.
3. Lisez l'**état** : « Objectif atteint », « En bonne voie » (la prévision atteint l'objectif), « Juste en dessous » (au moins 85 %), « En retard ».
4. Fixez les objectifs dans le bloc **« Objectifs : mois en cours »** (montants en dollars), puis **« Enregistrer les objectifs »**. Le bloc indique qui les a fixés et quand.
5. Le graphique **« 12 derniers mois et prévision à 3 mois »** se règle sur **Ventes / Commissions / Billets** ; la prévision est une tendance linéaire des 6 derniers mois complets, avec une **fourchette**.
6. Le tableau **« Remplissage prévu des événements à venir »** donne, pour chaque événement, les billets vendus, la vitesse de vente par jour, le nombre prévu le jour J, le remplissage prévu et le niveau de risque. Le **risque** est **élevé** sous 30 % de remplissage prévu et **moyen** sous 60 % ; un badge signale le nombre d'événements à risque. Le « prévu le jour J » vaut les billets vendus plus la vitesse des 7 derniers jours multipliée par les jours restants, sans dépasser la jauge.

> **À savoir.** Une prévision n'est **pas une garantie** : elle se recalcule à chaque vente et reste fragile tant que l'historique est court (le message « Historique encore court » l'indique).

### 4.4 Rapports et impressions

**Où.** Menu « Rapports et impressions ». Même écran que chez l'Administrateur (3.12), **sans** les rapports liés aux scans.

![Rapports et impressions](entreprise/images/guide-personnel/ceo-rapports.jpg)

*Rapports du Chef d'entreprise*

Vous disposez de : **Bon de reversement**, **État des reversements**, **Sommes dues par événement**, **Trésorerie et virements**, **Bilan d'un événement** (sans les entrées par portique) et **Analyse et objectifs**. Réglez d'abord la période, l'événement et la devise.

### 4.5 Revenus invitations

**Où.** Menu « Revenus invitations ». Écran identique à celui de l'Administrateur (3.14) : total, revenu par jour, **par événement** et **par créateur**, export CSV. La consultation des créateurs est tracée dans le journal d'audit.

### 4.6 Journal d'audit

**Où.** Menu « Journal d'audit ». Écran identique à celui de l'Administrateur (3.16) : filtres, **« Vérifier l'intégrité »**, **« Exporter (CSV) »**. Consultez-le chaque semaine ; c'est votre **contre-pouvoir** sur l'Administrateur.

![Journal d'audit](entreprise/images/guide-personnel/ceo-audit.jpg)

*Le journal d'audit vu par le Chef d'entreprise*

### 4.7 Ce que le Chef d'entreprise ne fait pas

- Il **ne crée pas** de compte du personnel : l'Administrateur le fait ; vous **confirmez** le nouveau membre (zone 2).
- Il ne donne pas la validation finale ni ne transfère l'argent.
- Il ne voit ni les billets, ni les scans, ni les clients.

## 5. Le Responsable commercial

Le Responsable commercial est le **contact de terrain** : il aide les organisateurs de sa région à prendre en main Ticket Nde Biso, vérifie que leurs événements se vendent bien et **confirme leurs demandes de reversement** (étape 2). Il dispose de **3 menus** : Tableau de bord financier, Événements en cours et passés, Rapports et impressions.

> **À savoir.** La **région** (ex. Kinshasa) est une étiquette saisie à la création du compte ; dans la version 3.10.92, **les écrans ne sont pas filtrés par région** : vous voyez les événements de tous les organisateurs. Ne partez pas de l'idée que seuls « vos » organisateurs apparaissent.

### 5.1 Tableau de bord financier

**Où.** Menu « Tableau de bord financier ». Même écran que celui du Chef d'entreprise (4.1), avec ces différences :

| Zone | Ce que vous pouvez faire |
| ------------------------------------ | ---------------------------------------------------------------- |
| **Sommes dues aux organisateurs et partenaires** | Lecture, avec le détail de chaque événement (4.1, zone 1). |
| **Membres de l'équipe à confirmer** | Vous pouvez **confirmer** un nouveau membre ajouté par l'Administrateur (jamais vous-même). |
| **À traiter par vous** | Les demandes qui attendent l'**étape 2** : « Confirmer » ou « Refuser » (avec motif), « Bon ». |
| **Comptes Mobile Money de l'entreprise** | **Lecture seule** : vous voyez les trois comptes et le badge « 3 comptes configurés » ; vous ne pouvez pas les modifier. |
| **Trésorerie et comptes Mobile Money** | Lecture. |
| **Demandes de reversement** | Lecture, filtres « En validation / Payées / Refusées / Toutes ». |
| **Équipe de validation** | « Réinitialiser » le mot de passe d'un autre membre. |

Vous **n'avez pas** la zone « Rapprochement des paiements en ligne » : elle est réservée au Chef d'entreprise et à l'Admin financier.

![Le tableau de bord du Responsable commercial : demande à l'étape 2](entreprise/images/guide-personnel/com-traiter.jpg)

*« À traiter par vous » : la demande est arrivée à l'étape 2*

**Confirmer un reversement (étape 2 sur 4), pas à pas.**

1. Ouvrez « Tableau de bord financier » puis la zone **« À traiter par vous »**.
2. Contrôlez : **événement clos**, montant demandé inférieur ou égal au solde reversable, **compte de transfert connu**, confirmation de l'étape 1 présente (badge vert « 1. Chef d'entreprise · nom »).
3. Si l'organisateur est l'un de vos contacts, **rappelez-le** pour confirmer que la demande vient bien de lui.
4. Cliquez sur **« Confirmer »**, ou **« Refuser »** avec un motif clair.

> **Attention.** Ne promettez jamais à un organisateur une commission ou un délai qui ne figure pas dans son contrat. Ne confirmez pas un reversement sans avoir vérifié la **clôture** de l'événement.

### 5.2 Événements en cours et passés

**Où.** Menu « Événements en cours et passés ». Écran identique à celui du Chef d'entreprise (4.2).

![Événements en cours et passés](entreprise/images/guide-personnel/com-events.jpg)

*Suivi des événements : ventes, remplissage, clôture, reste dû*

C'est votre **outil de terrain** : repérez un événement peu rempli à moins de trois semaines du jour J et appelez l'organisateur ; repérez un événement « passé, fin à signaler » et rappelez-lui de déclarer la fin pour pouvoir demander son reversement.

### 5.3 Rapports et impressions

**Où.** Menu « Rapports et impressions ».

![Rapports et impressions](entreprise/images/guide-personnel/com-rapports.jpg)

*Rapports du Responsable commercial*

Mêmes rapports que le Chef d'entreprise, **sauf « Analyse et objectifs »** : **Bon de reversement**, **État des reversements**, **Sommes dues par événement**, **Trésorerie et virements**, **Bilan d'un événement**. Utilisez le **Bilan d'un événement** pour préparer un rendez-vous avec un organisateur et le **Bon de reversement** pour archiver une confirmation.

### 5.4 Les formules à savoir expliquer

| Formule | Commission TNB | Pour qui |
| --------------------------------- | -------------- | ----------------------------------------------------- |
| Billetterie en ligne | 8 % | Événements vendus surtout en ligne |
| Concerts | 12 % | Concerts, avec kit portique |
| Concerts Pro | 22 % | Grands concerts, accompagnement renforcé |
| Partenaires (Bronze / Argent / Or) | 8 / 7 / 5 % | Organisateurs liés par un accord de partenariat |

Services par événement : kit portique 100 $, mise en avant 50 $ (montants réglables). L'**Administrateur** attribue la formule ; vous l'**expliquez**.

### 5.5 Ce que le Responsable commercial ne fait pas

- Il ne **valide** pas les organisateurs et ne change pas leur formule (Administrateur).
- Il ne **voit pas** de liste d'organisateurs : son écran porte sur les **événements** et les **demandes**.
- Il ne modifie ni les comptes Mobile Money, ni les tarifs, ni les objectifs.
- Il ne peut pas confirmer et valider la même demande : quatre personnes différentes interviennent.

## 6. L'Admin financier

L'Admin financier **tient la trésorerie** : il vérifie les coordonnées de transfert, enregistre les dépôts d'espèces, lance les demandes pour les organisateurs qui le lui demandent, **transfère l'argent par Mobile Money**, rembourse les clients et rapproche les paiements. Il dispose de **3 menus** : Tableau de bord financier, Événements en cours et passés, Rapports et impressions. Son tableau de bord est le plus riche des quatre.

### 6.1 Vue d'ensemble de l'écran

**Où.** Menu « Tableau de bord financier ». De haut en bas : **Sommes dues** (avec « Lancer un reversement » et « Espèces versées »), **Coordonnées de transfert à vérifier**, **Membres à confirmer**, **À traiter par vous**, **Comptes Mobile Money**, **Rapprochement**, **Trésorerie** (avec le **virement des commissions**), **Remboursements aux clients**, **Demandes de reversement**, **Équipe de validation**.

![En-tête financier](entreprise/images/guide-personnel/fin-entete.jpg)

*Vous êtes à l'étape 4 : « Admin financier (transfert) »*

### 6.2 Sommes dues : « Lancer un reversement » et « Espèces versées »

![Sommes dues, vue de l'Admin financier](entreprise/images/guide-personnel/fin-dues.jpg)

*Chaque carte d'événement porte deux boutons : « Lancer un reversement » et « Espèces versées (Mobile Money) »*

La zone se lit comme au 4.1 (zone 1) ; vous avez en plus **deux boutons** sur chaque événement clos.

**« Lancer un reversement ».** L'organisateur demande normalement son reversement lui-même. Si **l'organisateur vous le demande par écrit** (il n'a pas pu le faire), vous pouvez **lancer la demande pour lui** : saisissez le **montant** (il ne peut pas dépasser le reste dû) puis validez : le circuit démarre à l'étape 1.

> **Attention.** Une demande que **vous** avez lancée **ne peut pas être payée par vous** : un **autre Admin financier** doit faire le transfert (« Demande lancée par vous : le transfert est fait par un autre Admin financier »). Prévoyez donc un second Admin financier, créé par l'Administrateur et confirmé par un autre membre.

### 6.3 Dépôt des espèces du guichet de l'administration

Quand l'administration vend des billets **au guichet contre des espèces**, cet argent n'est pas sur le compte d'encaissement. Le bandeau jaune de chaque carte le dit : « n $ d'espèces du guichet administration pas encore versés sur le compte d'encaissement Mobile Money ».

**Pas à pas : « Espèces versées (Mobile Money) ».**

1. Déposez les espèces sur le **compte d'encaissement** (M-Pesa dans l'exemple) par un dépôt Mobile Money.
2. Cliquez sur **« Espèces versées (Mobile Money) »** sur la carte de l'événement.
3. Saisissez le **« Montant déposé »** et la **« Référence du bordereau »** (la référence Mobile Money du dépôt).
4. Cliquez sur **« Enregistrer »** : le message « Dépôt des espèces enregistré » s'affiche et le dépôt apparaît dans le tableau des virements (6.9).

> **Attention.** **Tant que les espèces d'un événement ne sont pas déposées et enregistrées, le transfert à l'organisateur est refusé** (message : « Espèces du guichet pas encore versées … Payable maintenant : 0 $ »). Déposez et enregistrez **avant** de payer.

### 6.4 Coordonnées de transfert à vérifier

**Où.** Zone « Coordonnées de transfert à vérifier (n) » : elle n'apparaît que si au moins un organisateur a saisi ou modifié ses coordonnées.

**Pas à pas.**

1. **Appelez le titulaire au numéro que vous connaissez** (celui du contrat ou de la rencontre), **pas** celui du message reçu.
2. Comparez le nom du titulaire avec sa **pièce d'identité**.
3. Cliquez sur **« Vérifiées »** : le message « Coordonnées vérifiées » s'affiche.

> **Attention.** Sans cette vérification, **aucun reversement n'est possible** pour cet organisateur. Toute modification des coordonnées par l'organisateur **efface la vérification** : refaites-la. Une demande dont les coordonnées ont été vérifiées « récemment » affiche une alerte jaune à contrôler.

### 6.5 Membres de l'équipe à confirmer

Même zone que pour le Chef d'entreprise (4.1, zone 2) : confirmez un nouveau membre **après vérification auprès de la personne**. Vous ne pouvez pas vous confirmer vous-même.

### 6.6 À traiter par vous : le transfert (étape 4)

![À traiter par vous : le transfert](entreprise/images/guide-personnel/fin-traiter.jpg)

*Une demande qui a reçu les trois validations : à vous de transférer*

La carte apparaît quand la demande a reçu les **trois validations**. Elle affiche le montant, le **compte de destination** (opérateur, numéro, titulaire) et les alertes à contrôler.

**Pas à pas.**

1. **Contrôlez le numéro et le titulaire** de la carte : comparez avec les coordonnées validées (6.4). Une erreur de numéro est **irréversible**.
2. Vérifiez que les **espèces de l'événement sont déposées** (6.3) et que le compte d'encaissement a le solde nécessaire.
3. Faites le **transfert Mobile Money** depuis le compte d'encaissement vers le compte de l'organisateur.
4. Saisissez la **« Référence du transfert »** (celle du SMS de l'opérateur).
5. Cliquez sur **« Transfert effectué »** : la demande passe à « Payé » et la référence est enregistrée.
6. En cas de problème, **« Refuser »** avec un motif. **« Bon »** imprime le bon.

> **Attention.** Ne transférez **jamais** avant la validation finale. Si vous oubliez d'enregistrer la référence, la demande reste « à traiter » et le paiement n'est pas tracé.

### 6.7 Comptes Mobile Money

Même zone que pour le Chef d'entreprise (4.1, zone 4) : **« Modifier les comptes »**, trois numéros et titulaires, compte d'encaissement et compte des commissions sur deux opérateurs **différents**, **« Enregistrer les trois comptes »**. Un changement est confirmé par l'**autre responsable** (le Chef d'entreprise).

![Formulaire des comptes](entreprise/images/guide-personnel/fin-momo-form.jpg)

*Le formulaire des comptes, vu de l'Admin financier*

### 6.8 Rapprochement des paiements en ligne

Même zone que pour le Chef d'entreprise (4.1, zone 5) : **Du / Au** puis **« Télécharger le rapprochement (CSV) »**.

![Rapprochement](entreprise/images/guide-personnel/fin-rapprochement.jpg)

*Le rapprochement : période et téléchargement du fichier*

**Méthode.** Chaque semaine, ouvrez le fichier avec un tableur, comparez chaque ligne avec le relevé FlexPay et l'historique de chaque opérateur, et notez les écarts : « payé sans n° FlexPay », « à rembourser », ou paiement absent du relevé.

### 6.9 Trésorerie et virement des commissions

![Trésorerie et virement des commissions](entreprise/images/guide-personnel/fin-tresorerie.jpg)

*Trésorerie, formulaire de virement et tableau des virements*

Les quatre cartes sont décrites au 4.1 (zone 6). **Vous seul** disposez du formulaire de **virement des commissions** :

1. Virez, par Mobile Money, la commission de Ticket Nde Biso du **compte d'encaissement** vers le **compte des commissions**.
2. Dans le formulaire, saisissez le **« Montant viré »** (au plus le « Commissions à virer »), la **« Référence du transfert Mobile Money »** et une **note** facultative, puis **« Enregistrer »**.
3. La ligne s'ajoute au **tableau des virements** (date, montant, référence, de → vers, par qui).

> **À savoir.** Si des commissions ont été virées sur des billets **annulés depuis**, la carte devient « Commissions à ramener au compte 1 » : le formulaire sert alors à **ramener** cet argent, nécessaire aux remboursements.

### 6.10 Demandes de reversement : suivre et corriger

![Demandes de reversement](entreprise/images/guide-personnel/fin-demandes.jpg)

*Toutes les demandes, avec « Modifier (demande écrite de l'organisateur) » pour celles qui sont ouvertes*

Les filtres et le suivi sont les mêmes qu'au 4.1 (zone 7). **Vous seul** pouvez cliquer sur **« Modifier (demande écrite de l'organisateur) »** pour corriger une demande **encore ouverte** : nouveau **montant**, **compte de destination**, et surtout **« Motif de la modification »** (obligatoire, ex. « e-mail de l'organisateur du 14/10 »). Cliquez sur **« Enregistrer la modification »**.

> **Attention.** N'acceptez une modification **que sur demande écrite de l'organisateur**, et conservez cette preuve.

### 6.11 Remboursements aux clients

**Où.** Zone « Remboursements aux clients (n à faire) » : elle apparaît dès qu'il y a de l'argent reçu **sans billet valable**.

**Quand ?** Catégorie complète, montant ou devise différents du prix, ou **événement annulé** (commandes en ligne et ventes au guichet de l'administration).

**Pas à pas.**

1. Lisez la ligne : commande, client, événement, montant.
2. **Remboursez** le client par Mobile Money depuis le compte d'encaissement (l'argent y est resté).
3. Saisissez la **« Référence du remboursement »** puis cliquez sur **« Remboursé »** : la ligne passe à « Remboursé — référence (par qui) » (le bouton reste inactif tant que la référence est vide).

> **À savoir.** Faute de paiement réel dans l'instance de démonstration, cette zone n'a pas pu être photographiée : elle s'affiche sous forme de tableau (Commande, Client, Événement, Montant, statut).

### 6.12 Équipe de validation

Même zone que pour le Chef d'entreprise (4.1, zone 8) : un membre par rôle, **« Réinitialiser »** pour un autre membre, adresse du service financier.

![Équipe de validation](entreprise/images/guide-personnel/fin-equipe.jpg)

*L'équipe de validation, avec un second Admin financier « à confirmer »*

### 6.13 Événements en cours et passés et Rapports

**Événements en cours et passés** : écran identique au 4.2. **Rapports et impressions** : mêmes rapports que le Responsable commercial (5.3) ; le **Bon de reversement** et l'**État des reversements** servent de pièces comptables, la **Trésorerie et virements** de justificatif de la période.

![Rapports et impressions](entreprise/images/guide-personnel/fin-rapports.jpg)

*Rapports de l'Admin financier*

### 6.14 Ce que l'Admin financier ne fait pas

- Il ne valide pas les étapes 1 à 3 d'une demande.
- Il ne **transfère jamais** avant la validation finale.
- Il ne peut pas payer une demande qu'il a lui-même lancée.
- Il ne modifie pas les tarifs, les contrats ni les objectifs.

## 7. Routines, erreurs fréquentes et bons réflexes

### 7.1 Les routines de chaque rôle

| Quand | Administrateur | Chef d'entreprise | Responsable commercial | Admin financier |
| ------ | ------------------------ | ------------------------ | ---------------------- | ------------------------ |
| **Chaque jour** | Tableau de bord : bandeau « À traiter », alertes ; valider les organisateurs en attente ; répondre aux messages ; vérifier les dossiers KYC ; déclarer clos les événements dont la fin est signalée ; validation finale des demandes | « À traiter par vous » : confirmer ou refuser les demandes de l'étape 1 ; confirmer un nouveau membre | « À traiter par vous » : étape 2 ; relancer les organisateurs d'événements « passés, fin à signaler » | Vérifier les coordonnées à contrôler ; enregistrer les dépôts d'espèces ; transférer les demandes de l'étape 4 avec la référence ; rembourser les clients |
| **Les jours d'événement** | Portique et journal des scans en direct ; ventes en ligne (« Vérifier le paiement ») | Événements en cours : remplissage | Appeler l'organisateur avant l'ouverture des portes | Rapprochement chaque jour les semaines de gros événements |
| **Chaque semaine** | **Journal d'audit** (connexions, tarifs, réinitialisations) ; « Vérifier l'intégrité » ; copie complète de sauvegarde hors du serveur | **Journal d'audit** ; rapprochement avec l'Admin financier ; analyse et objectifs | Bilan d'un événement pour chaque organisateur suivi | **Rapprochement** des paiements en ligne ; virement des commissions |
| **Chaque mois** | Revoir les comptes du personnel (désactiver les départs) ; revoir les tarifs ; archiver les événements anciens ; revoir les rôles | Fixer ou ajuster les objectifs du mois et du trimestre ; revoir la trésorerie | Rapport « Sommes dues par événement » | Rapport « Trésorerie et virements » du mois, à classer |

### 7.2 Les erreurs fréquentes et comment les éviter

| Erreur | Conséquence | Bon réflexe |
| --------------------------------- | ------------------------------ | ------------------------------------- |
| Valider un reversement sans consulter le journal des scans | Reversement d'une somme que les entrées ne justifient pas | Ouvrir le journal de l'événement avant la validation finale |
| Transférer avant la validation finale | Argent parti sans contrôle complet | Attendre la carte « À traiter par vous » (étape 4) |
| Se tromper de numéro Mobile Money | Perte irréversible | Comparer numéro et titulaire avec les coordonnées validées avant chaque transfert |
| Oublier d'enregistrer la référence du transfert | Demande « à traiter » à jamais, paiement non tracé | Saisir la référence au moment du clic sur « Transfert effectué » |
| Ne pas déposer les espèces du guichet | Transfert refusé (« Payable maintenant : 0 $ ») | « Espèces versées (Mobile Money) » **avant** le transfert |
| Utiliser le même opérateur pour l'encaissement et les commissions | Mélange de l'argent des organisateurs et de la commission | Deux opérateurs différents |
| Piloter avec les recettes brutes | Mauvaise vision du revenu | Regarder la **commission** et la **part nette** |
| Confirmer par habitude | Fraude non vue | Lire montant, événement, compte, clôture, alertes jaunes |
| Modifier un tarif en pleine vente sans prévenir | Incompréhension commerciale (les commandes déjà passées gardent l'ancien prix) | Prévenir l'équipe, changer en dehors des pics |
| Approuver un hôte sans lire la pièce | Fraude à l'identité | Les trois attestations, une par une |
| Donner un rôle plus large que nécessaire | Risque d'abus | Rôle minimal ; un départ = compte désactivé le jour même |
| Restaurer une sauvegarde sans exporter le journal d'audit | Perte de traçabilité | Exporter le journal et prévenir le Chef d'entreprise d'abord |
| Remettre un mot de passe provisoire par message | Compte exposé | Remise en main propre, une seule fois |

### 7.3 Les quatre principes de la séparation des rôles

1. **Personne ne s'auto-valide** : on ne confirme pas sa propre demande, on ne se confirme pas soi-même comme membre, on ne paie pas la demande qu'on a lancée.
2. **Quatre personnes, quatre étapes** : Chef d'entreprise, Responsable commercial, Administrateur, Admin financier.
3. **Tout est tracé** : chaque action sensible va au journal d'audit, chaîné et non modifiable.
4. **L'argent ne passe que par Mobile Money**, sur trois comptes connus, avec une référence pour chaque mouvement.

## Annexe A — Tarifs et règles à retenir

| Sujet | Valeur par défaut en 3.10.92 | Où la modifier |
| ------------------------------------- | --------------------------------------- | ------------------------ |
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

## Annexe B — Que faire quand… (dépannage)

| Situation | Cause probable | Que faire |
| -------------------------------- | ---------------------------- | --------------------------------------- |
| Je ne vois pas la carte « À traiter par vous » | La demande n'est pas à votre étape, ou vous en êtes l'auteur | Lire le statut dans « Demandes de reversement » ; demander à l'autre membre |
| « Équipe incomplète : aucun reversement n'est possible » | Il manque un membre (Chef d'entreprise, Responsable commercial ou Admin financier) | L'Administrateur crée le compte manquant ; un autre membre le confirme |
| Le transfert est refusé : « Espèces du guichet pas encore versées » | Dépôt non enregistré | Admin financier : « Espèces versées (Mobile Money) » |
| « Coordonnées de transfert en cours de vérification » | Coordonnées saisies ou modifiées, non vérifiées | Admin financier : appeler le titulaire, puis « Vérifiées » |
| Impossible de demander un reversement | Événement non clos | L'organisateur signale la fin ; l'Administrateur déclare l'événement clos |
| Aucun versement possible | Les trois comptes Mobile Money ne sont pas configurés | Chef d'entreprise ou Admin financier : « Modifier les comptes » |
| Une commande reste « en attente » | La réponse de la passerelle n'est pas arrivée | Administrateur : « Vérifier le paiement » |
| Un membre a perdu son téléphone (double authentification) | — | Un autre membre réinitialise ; pour les autres comptes, l'Administrateur |
| « Mot de passe oublié » d'un membre de l'équipe de validation | — | Un **autre** membre de l'équipe clique sur « Réinitialiser » (jamais l'Administrateur) |
| « Serveur injoignable » | Réseau coupé | Attendre le retour du réseau ; ne rien saisir d'important |

## Annexe C — Limites connues et points à vérifier

Ce guide décrit la version 3.10.92 telle qu'elle a été **lue dans le code et photographiée sur une instance de démonstration**. Voici ce qu'il faut savoir avant de vous y fier.

1. **Captures.** Elles viennent d'une instance de démonstration (données fictives, paiements simulés). Les zones « Remboursements aux clients » et « Coordonnées de transfert à vérifier » ne sont pas photographiées (aucun paiement réel, coordonnées déjà vérifiées). Le menu « Archives » s'affiche « module de sauvegarde non configuré » dans la démonstration ; la capture de l'écran complet est celle du Guide d'utilisation précédent.
2. **Aucune validation avec de l'argent réel.** Le paiement réel FlexPay, les SMS, l'e-mail, la base MySQL et l'hébergeur n'ont pas encore été essayés en conditions réelles : tant que ce n'est pas fait, les circuits décrits ici sont vérifiés par les tests automatiques (47 suites, 2 141 vérifications), pas par l'expérience du terrain.
3. **Textes de l'interface à corriger** (sans conséquence sur le fonctionnement, repérés en préparant ce guide) :
   - Dans Administration, le panneau « Reversements en cours de validation » dit que « l'administrateur de la plateforme ne valide pas les reversements » : c'est **inexact**, il donne la validation finale (étape 3).
   - Dans « Créer un compte du personnel », les libellés « Chef d'entreprise (validation 1) », « Responsable commercial (validation 2) », « Admin financier (validation 3) » sont **mal numérotés** : l'Admin financier est à l'étape 4.
   - Dans la zone « À traiter par vous » du Chef d'entreprise, du Responsable commercial et de l'Administrateur, l'alerte « coordonnées de transfert vérifiées récemment » affiche « par undefined » : le nom du vérificateur n'est transmis qu'à l'Admin financier.
   - Dans Rentabilité, la phrase « 10,0 % de marge brute » est un rappel ancien : la commission réelle dépend de la formule.
4. **Région du Responsable commercial.** Étiquette seulement : aucun écran n'est filtré par région.
5. **Nouvelles versions.** Un bouton ou un libellé peut changer d'une version à l'autre : en cas de doute, le texte à l'écran fait foi.

## Annexe D — Glossaire

| Terme | Sens |
| ---------------------- | ------------------------------------------------------------------------------ |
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
