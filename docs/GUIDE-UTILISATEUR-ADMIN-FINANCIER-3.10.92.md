# Ticket Nde Biso — Guide d'utilisation : Admin financier

Chris Kamanda · 17 novembre 2026 · application en version 3.10.92

> Ce guide décrit **toutes les tâches de l'Admin financier** sur la plateforme, écran par écran, avec la capture de chaque écran, le pas à pas et les pièges à éviter. L'Admin financier **tient la trésorerie** : il vérifie les coordonnées de transfert, enregistre les dépôts d'espèces, **transfère l'argent par Mobile Money** (étape 4), rembourse les clients et rapproche les paiements.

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

L'Admin financier **tient la trésorerie** : il vérifie les coordonnées de transfert, enregistre les dépôts d'espèces, lance les demandes pour les organisateurs qui le lui demandent, **transfère l'argent par Mobile Money**, rembourse les clients et rapproche les paiements. Il dispose de **3 menus** : Tableau de bord financier, Événements en cours et passés, Rapports et impressions. Son tableau de bord est le plus riche des quatre.

| Vous êtes seul à… | Tâche |
| --- | --- |
| **Transférer l'argent** par Mobile Money et enregistrer la référence (étape 4) | 6 |
| **Enregistrer les dépôts d'espèces** du guichet de l'administration | 3 |
| **Lancer une demande** de reversement pour un organisateur, qui vous l'a demandé par écrit | 2 |
| **Vérifier les coordonnées** de transfert des organisateurs | 4 |
| **Virer les commissions** vers le compte des commissions | 9 |
| **Modifier une demande** ouverte (sur demande écrite de l'organisateur) | 10 |
| **Rembourser** les clients | 11 |

## 2. Votre première connexion et la sécurité de votre compte

**Première connexion.** Votre compte est créé par l'Administrateur, qui vous remet un **mot de passe provisoire une seule fois, en main propre**. Ouvrez l'espace du personnel (l'adresse du site suivie de `/pro`), saisissez votre identifiant et ce mot de passe : la plateforme vous demande de choisir **votre** mot de passe (10 caractères au minimum, avec des lettres et des chiffres) puis, si la double authentification est exigée, de l'activer. Il est conseillé d'avoir **deux Admins financiers** : une demande que vous avez lancée ne peut pas être payée par vous.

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

| Menu | Ce que vous y faites | Tâche |
| --- | --- | --- |
| Tableau de bord financier | Toutes les zones financières, de haut en bas | 1 à 12 |
| Événements en cours et passés | Suivre ventes, remplissage, clôture, reste dû | 13 |
| Rapports et impressions | Bons, états, bilans | 14 |

> **À savoir.** Les rôles du personnel ne voient **aucune donnée d'acheteur** dans les écrans financiers et les rapports ; les remboursements affichent les références de commande.

## Le circuit de reversement en quatre étapes

Vous êtes à l'**étape 4** : le transfert. Vous ne payez jamais avant la validation finale.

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
| 1 | Lire votre tableau de bord financier | Tableau de bord financier |
| 2 | Lire les sommes dues et lancer un reversement | Tableau de bord financier, zone « Sommes dues » |
| 3 | Enregistrer le dépôt des espèces du guichet | Zone « Sommes dues », bouton « Espèces versées » |
| 4 | Vérifier les coordonnées de transfert | Zone « Coordonnées de transfert à vérifier » |
| 5 | Confirmer un nouveau membre de l'équipe | Zone « Membres de l'équipe à confirmer » |
| 6 | Effectuer le transfert d'un reversement (étape 4 sur 4) | Zone « À traiter par vous » |
| 7 | Configurer les trois comptes Mobile Money | Zone « Comptes Mobile Money » |
| 8 | Rapprocher les paiements en ligne | Zone « Rapprochement » |
| 9 | Suivre la trésorerie et virer les commissions | Zone « Trésorerie » |
| 10 | Suivre et corriger les demandes de reversement | Zone « Demandes de reversement » |
| 11 | Rembourser les clients | Zone « Remboursements aux clients » |
| 12 | Gérer l'équipe de validation | Zone « Équipe de validation » |
| 13 | Suivre les événements en cours et passés | Événements en cours et passés |
| 14 | Produire des rapports et des impressions | Rapports et impressions |

### Tâche 1 — Lire votre tableau de bord financier

**Où.** Menu « Tableau de bord financier ». De haut en bas : **Sommes dues** (avec « Lancer un reversement » et « Espèces versées »), **Coordonnées de transfert à vérifier**, **Membres à confirmer**, **À traiter par vous**, **Comptes Mobile Money**, **Rapprochement**, **Trésorerie** (avec le **virement des commissions**), **Remboursements aux clients**, **Demandes de reversement**, **Équipe de validation**.

![En-tête financier](entreprise/images/guide-personnel/fin-entete.jpg)

*Vous êtes à l'étape 4 : « Admin financier (transfert) »*

### Tâche 2 — Lire les sommes dues et lancer un reversement

![Sommes dues, vue de l'Admin financier](entreprise/images/guide-personnel/fin-dues.jpg)

*Chaque carte d'événement porte deux boutons : « Lancer un reversement » et « Espèces versées (Mobile Money) »*

| Élément | Signification |
| ------------------------ | ---------------------------------------------------------------------------- |
| **Part nette** | Ce qui revient aux organisateurs : ventes en ligne et au guichet de l'administration, **commission déduite**. |
| **Validée au portique** | La part des billets effectivement entrés (scannés au portique). |
| **Reversé** | Déjà payé. |
| **Reste dû** | Part nette moins reversé, moins en validation. La ligne du dessous donne les **espèces à déposer**. |
| **Carte d'un événement** | Barre (vert reversé · jaune en validation · bleu reste dû · trait validé au portique), « En ligne », « Guichet admin », « Au portique », et l'état : « Clos le … : reversement possible » ou « Événement à venir : reversement possible après sa clôture ». |
| **Bandeau jaune sur une carte** | « n $ d'espèces du guichet administration pas encore versés sur le compte d'encaissement Mobile Money : contrôlez-le avant de payer. » |

Sur chaque événement clos, vous avez **en plus deux boutons**, que n'ont pas les autres rôles.

**« Lancer un reversement ».** L'organisateur demande normalement son reversement lui-même. Si **l'organisateur vous le demande par écrit** (il n'a pas pu le faire), vous pouvez **lancer la demande pour lui** : saisissez le **montant** (il ne peut pas dépasser le reste dû) puis validez : le circuit démarre à l'étape 1.

> **Attention.** Une demande que **vous** avez lancée **ne peut pas être payée par vous** : un **autre Admin financier** doit faire le transfert (« Demande lancée par vous : le transfert est fait par un autre Admin financier »). Prévoyez donc un second Admin financier, créé par l'Administrateur et confirmé par un autre membre.

### Tâche 3 — Enregistrer le dépôt des espèces du guichet

Quand l'administration vend des billets **au guichet contre des espèces**, cet argent n'est pas sur le compte d'encaissement. Le bandeau jaune de chaque carte le dit : « n $ d'espèces du guichet administration pas encore versés sur le compte d'encaissement Mobile Money ».

**Pas à pas : « Espèces versées (Mobile Money) ».**

1. Déposez les espèces sur le **compte d'encaissement** (M-Pesa dans l'exemple) par un dépôt Mobile Money.
2. Cliquez sur **« Espèces versées (Mobile Money) »** sur la carte de l'événement.
3. Saisissez le **« Montant déposé »** et la **« Référence du bordereau »** (la référence Mobile Money du dépôt).
4. Cliquez sur **« Enregistrer »** : le message « Dépôt des espèces enregistré » s'affiche et le dépôt apparaît dans le tableau des virements (Tâche 9).

> **Attention.** **Tant que les espèces d'un événement ne sont pas déposées et enregistrées, le transfert à l'organisateur est refusé** (message : « Espèces du guichet pas encore versées … Payable maintenant : 0 $ »). Déposez et enregistrez **avant** de payer.

### Tâche 4 — Vérifier les coordonnées de transfert

**Où.** Zone « Coordonnées de transfert à vérifier (n) » : elle n'apparaît que si au moins un organisateur a saisi ou modifié ses coordonnées.

**Pas à pas.**

1. **Appelez le titulaire au numéro que vous connaissez** (celui du contrat ou de la rencontre), **pas** celui du message reçu.
2. Comparez le nom du titulaire avec sa **pièce d'identité**.
3. Cliquez sur **« Vérifiées »** : le message « Coordonnées vérifiées » s'affiche.

> **Attention.** Sans cette vérification, **aucun reversement n'est possible** pour cet organisateur. Toute modification des coordonnées par l'organisateur **efface la vérification** : refaites-la. Une demande dont les coordonnées ont été vérifiées « récemment » affiche une alerte jaune à contrôler.

### Tâche 5 — Confirmer un nouveau membre de l'équipe

![Membres à confirmer](entreprise/images/guide-personnel/fin-membres.jpg)

*Un nouveau membre attend une confirmation*

**Où.** Tableau de bord financier, zone « Membres de l'équipe à confirmer ».

Quand l'Administrateur ajoute un membre (par exemple un second Admin financier), il apparaît ici avec « ajouté par … ». **Vérifiez auprès de la personne** qu'elle est bien celle attendue, puis cliquez sur **« Confirmer »**. Vous ne pouvez pas vous confirmer vous-même.

### Tâche 6 — Effectuer le transfert d'un reversement (étape 4 sur 4)

![À traiter par vous : le transfert](entreprise/images/guide-personnel/fin-traiter.jpg)

*Une demande qui a reçu les trois validations : à vous de transférer*

La carte apparaît quand la demande a reçu les **trois validations**. Elle affiche le montant, le **compte de destination** (opérateur, numéro, titulaire) et les alertes à contrôler.

**Pas à pas.**

1. **Contrôlez le numéro et le titulaire** de la carte : comparez avec les coordonnées validées (Tâche 4). Une erreur de numéro est **irréversible**.
2. Vérifiez que les **espèces de l'événement sont déposées** (Tâche 3) et que le compte d'encaissement a le solde nécessaire.
3. Faites le **transfert Mobile Money** depuis le compte d'encaissement vers le compte de l'organisateur.
4. Saisissez la **« Référence du transfert »** (celle du SMS de l'opérateur).
5. Cliquez sur **« Transfert effectué »** : la demande passe à « Payé » et la référence est enregistrée.
6. En cas de problème, **« Refuser »** avec un motif. **« Bon »** imprime le bon.

> **Attention.** Ne transférez **jamais** avant la validation finale. Si vous oubliez d'enregistrer la référence, la demande reste « à traiter » et le paiement n'est pas tracé.

### Tâche 7 — Configurer les trois comptes Mobile Money

**Où.** Tableau de bord financier, zone « Comptes Mobile Money de l'entreprise ».

L'entreprise encaisse et verse **uniquement par Mobile Money**. Trois opérateurs sont obligatoires : **M-Pesa, Orange Money, Airtel Money**.

- Un compte reçoit **les achats en ligne** (celui déclaré chez FlexPay) : c'est le **compte d'encaissement**.
- Un autre reçoit **les commissions** de Ticket Nde Biso : le **compte des commissions**.
- Le troisième sert de **relais**.

**Pas à pas : « Modifier les comptes ».**

1. Pour chaque opérateur, saisissez le **numéro** (ex. 0812345678) et le **titulaire** (ex. « Ticket Nde Biso SARL »). Les trois numéros doivent être **différents**.
2. Choisissez le **« Compte d'encaissement des achats en ligne »** et le **« Compte des commissions »** : ils doivent être sur **deux opérateurs différents**.
3. Cliquez sur **« Enregistrer les trois comptes »**.
4. Un **changement** de comptes déjà configurés n'est pas immédiat : une bannière « Modification en attente de la seconde validation » apparaît. **L'autre responsable** (le Chef d'entreprise ou l'Admin financier, celui qui n'a pas fait la proposition) clique sur **« Confirmer »** ou **« Refuser »** ; l'auteur peut **« Annuler ma proposition »**.

> **Attention.** Afrimoney n'est plus un compte de l'entreprise depuis la 3.10.92. Tant que les trois comptes ne sont pas configurés, **aucun versement n'est possible**.

![Formulaire des comptes](entreprise/images/guide-personnel/fin-momo-form.jpg)

*Le formulaire des comptes, vu de l'Admin financier*

### Tâche 8 — Rapprocher les paiements en ligne

**Où.** Tableau de bord financier, zone « Rapprochement des paiements en ligne ».

Choisissez **Du / Au** puis **« Télécharger le rapprochement (CSV) »**. Chaque semaine (et chaque jour les semaines de gros événements), comparez ce fichier au relevé FlexPay et à l'historique de chaque opérateur : toute ligne « payé sans n° FlexPay », « à rembourser » ou absente du relevé est à examiner. Les paiements simulés ne figurent jamais dans le fichier.

![Rapprochement](entreprise/images/guide-personnel/fin-rapprochement.jpg)

*Le rapprochement : période et téléchargement du fichier*

**Méthode.** Chaque semaine, ouvrez le fichier avec un tableur, comparez chaque ligne avec le relevé FlexPay et l'historique de chaque opérateur, et notez les écarts : « payé sans n° FlexPay », « à rembourser », ou paiement absent du relevé.

### Tâche 9 — Suivre la trésorerie et virer les commissions

![Trésorerie et virement des commissions](entreprise/images/guide-personnel/fin-tresorerie.jpg)

*Trésorerie, formulaire de virement et tableau des virements*

| Carte | Signification |
| ----------------------- | ----------------------------------------------------------------------------- |
| **Encaissé** | Total des encaissements, avec le détail « en ligne » et « guichet admin ». |
| **Commissions à virer** | Part de Ticket Nde Biso encore sur le compte d'encaissement, à virer vers le compte des commissions ; devient « Commissions à ramener au compte 1 » si des commissions ont été virées sur des billets annulés depuis. |
| **Dû aux organisateurs** | Somme restant due, avec « reversés » et « en validation ». |
| **Solde attendu compte 1** | Encaissé − reversé − commissions virées (+ remboursements dus) : ce que le compte d'encaissement doit contenir une fois toutes les espèces déposées ; le « solde réel » (3.10.92) ne compte que les espèces déposées. |

La ligne orange « Paiements simulés (MODE TEST) … jamais comptés » rappelle que les essais ne comptent pas. En dessous, le **tableau des virements** (date, montant, référence, de → vers, par qui) enregistre les dépôts d'espèces et les virements de commissions.

**Vous seul** disposez du formulaire de **virement des commissions** :

1. Virez, par Mobile Money, la commission de Ticket Nde Biso du **compte d'encaissement** vers le **compte des commissions**.
2. Dans le formulaire, saisissez le **« Montant viré »** (au plus le « Commissions à virer »), la **« Référence du transfert Mobile Money »** et une **note** facultative, puis **« Enregistrer »**.
3. La ligne s'ajoute au **tableau des virements** (date, montant, référence, de → vers, par qui).

> **À savoir.** Si des commissions ont été virées sur des billets **annulés depuis**, la carte devient « Commissions à ramener au compte 1 » : le formulaire sert alors à **ramener** cet argent, nécessaire aux remboursements.

### Tâche 10 — Suivre et corriger les demandes de reversement

![Demandes de reversement](entreprise/images/guide-personnel/fin-demandes.jpg)

*Toutes les demandes, avec « Modifier (demande écrite de l'organisateur) » pour celles qui sont ouvertes*

Filtres **« En validation »**, **« Payées »**, **« Refusées »**, **« Toutes »**. Chaque ligne montre la référence, l'événement, l'organisateur, le montant, l'étape en cours et le détail de qui a validé quoi (au survol : l'heure et le motif). Le bouton **« Bon »** imprime le bon.

**Vous seul** pouvez cliquer sur **« Modifier (demande écrite de l'organisateur) »** pour corriger une demande **encore ouverte** : nouveau **montant**, **compte de destination**, et surtout **« Motif de la modification »** (obligatoire, ex. « e-mail de l'organisateur du 14/10 »). Cliquez sur **« Enregistrer la modification »**.

> **Attention.** N'acceptez une modification **que sur demande écrite de l'organisateur**, et conservez cette preuve.

### Tâche 11 — Rembourser les clients

**Où.** Zone « Remboursements aux clients (n à faire) » : elle apparaît dès qu'il y a de l'argent reçu **sans billet valable**.

**Quand ?** Catégorie complète, montant ou devise différents du prix, ou **événement annulé** (commandes en ligne et ventes au guichet de l'administration).

**Pas à pas.**

1. Lisez la ligne : commande, client, événement, montant.
2. **Remboursez** le client par Mobile Money depuis le compte d'encaissement (l'argent y est resté).
3. Saisissez la **« Référence du remboursement »** puis cliquez sur **« Remboursé »** : la ligne passe à « Remboursé — référence (par qui) » (le bouton reste inactif tant que la référence est vide).

> **À savoir.** Faute de paiement réel dans l'instance de démonstration, cette zone n'a pas pu être photographiée : elle s'affiche sous forme de tableau (Commande, Client, Événement, Montant, statut).

### Tâche 12 — Gérer l'équipe de validation

**Où.** Tableau de bord financier, zone « Équipe de validation ».

Les trois rôles de l'équipe avec leur identifiant, leur région (pour le Responsable commercial) et le badge « à confirmer » si besoin. **« Réinitialiser »** (sur un **autre** membre) génère un nouveau mot de passe provisoire, à remettre **en main propre**. Une phrase rappelle que mots de passe et double authentification des membres sont réinitialisés par un autre membre de l'équipe, **jamais par l'Administrateur**. Le lien « Service financier » donne l'adresse e-mail à laquelle les organisateurs écrivent.

![Équipe de validation](entreprise/images/guide-personnel/fin-equipe.jpg)

*L'équipe de validation, avec un second Admin financier « à confirmer »*

### Tâche 13 — Suivre les événements en cours et passés

**Où.** Menu « Événements en cours et passés ».

**À quoi ça sert.** Suivre **les ventes, le remplissage, la clôture et les sommes dues** de chaque événement, sans aucune donnée d'acheteur.

![Événements en cours et passés](entreprise/images/guide-personnel/fin-events.jpg)

*Deux onglets : « En cours et à venir » et « Passés »*

| Option | Détail |
| -------------------------- | -------------------------------------------------------------------------- |
| **Recherche** | Par événement, organisateur ou lieu. |
| **« En cours et à venir (n) »** | Événements à venir ou du jour. |
| **« Passés (n) »** | Événements terminés. |
| **Fiche d'événement** | Billets vendus sur la capacité, **remplissage en %**, état (« Dans n j », « Passé, fin à signaler », « Fin signalée, clôture à faire », « Clos le … », « Annulé le … »), et **« Reste dû »**. |

> **À savoir.** Un reversement n'est possible qu'une fois l'événement **clos**. Un événement « passé, fin à signaler » signifie que l'organisateur n'a pas encore déclaré la fin : relancez-le.

### Tâche 14 — Produire des rapports et des impressions

**Où.** Menu « Rapports et impressions ».

![Rapports et impressions](entreprise/images/guide-personnel/fin-rapports.jpg)

*Rapports de l'Admin financier*

Vous disposez de : **Bon de reversement**, **État des reversements**, **Sommes dues par événement**, **Trésorerie et virements** et **Bilan d'un événement**.

| Rapport | Contenu |
| --- | --- |
| **Bon de reversement** | Bon officiel d'une demande : montant en chiffres et en lettres, compte de destination, les quatre validations, cachet du statut (« ne pas payer » tant que la validation finale manque), cases de signature. « Tous les bons de la période » les imprime ensemble. |
| **État des reversements** | Liste des demandes de la période, avec totaux payés, en validation et refusés (filtre de statut). |
| **Sommes dues par événement** | Part de l'organisateur, déjà reversé, en validation, reste dû, état de clôture. |
| **Trésorerie et virements** | Encaissements en ligne et au guichet, commissions, sommes dues, virements des commissions, dépôts des espèces. |
| **Bilan d'un événement** | Ventes par catégorie et canal, remplissage, commission, entrées par portique, refus, anomalies hors ligne, sommes dues. Choisissez d'abord un événement. |

Le **Bon de reversement** et l'**État des reversements** servent de pièces comptables, la **Trésorerie et virements** de justificatif de la période. Réglez d'abord la période, l'événement et la devise ; pour un PDF, choisissez « Imprimer » puis « Enregistrer au format PDF ».

## 5. Ce que l'Admin financier ne fait pas

- Il ne valide pas les étapes 1 à 3 d'une demande.
- Il ne **transfère jamais** avant la validation finale.
- Il ne peut pas payer une demande qu'il a lui-même lancée.
- Il ne modifie pas les tarifs, les contrats ni les objectifs.

## 6. Vos routines

| Quand | Ce que vous faites |
| --- | --- |
| **Chaque jour** | Vérifier les coordonnées à contrôler ; enregistrer les dépôts d'espèces ; transférer les demandes de l'étape 4 avec la référence ; rembourser les clients |
| **Les jours d'événement** | Rapprochement chaque jour les semaines de gros événements |
| **Chaque semaine** | **Rapprochement** des paiements en ligne ; virement des commissions |
| **Chaque mois** | Rapport « Trésorerie et virements » du mois, à classer |

## 7. Les erreurs fréquentes et comment les éviter

| Erreur | Conséquence | Bon réflexe |
| --- | --- | --- |
| Transférer avant la validation finale | Argent parti sans contrôle complet | Attendre la carte « À traiter par vous » (étape 4) |
| Se tromper de numéro Mobile Money | Perte irréversible | Comparer numéro et titulaire avec les coordonnées validées avant chaque transfert |
| Oublier d'enregistrer la référence du transfert | Demande « à traiter » à jamais, paiement non tracé | Saisir la référence au moment du clic sur « Transfert effectué » |
| Ne pas déposer les espèces du guichet | Transfert refusé (« Payable maintenant : 0 $ ») | « Espèces versées (Mobile Money) » **avant** le transfert |
| Utiliser le même opérateur pour l'encaissement et les commissions | Mélange de l'argent des organisateurs et de la commission | Deux opérateurs différents |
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
| Le transfert est refusé : « Espèces du guichet pas encore versées » | Dépôt non enregistré | Admin financier : « Espèces versées (Mobile Money) » |
| « Coordonnées de transfert en cours de vérification » | Coordonnées saisies ou modifiées, non vérifiées | Admin financier : appeler le titulaire, puis « Vérifiées » |
| Aucun versement possible | Les trois comptes Mobile Money ne sont pas configurés | Chef d'entreprise ou Admin financier : « Modifier les comptes » |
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
| ☐ | Tâche 1 | Lire votre tableau de bord financier |
| ☐ | Tâche 2 | Lire les sommes dues et lancer un reversement |
| ☐ | Tâche 3 | Enregistrer le dépôt des espèces du guichet |
| ☐ | Tâche 4 | Vérifier les coordonnées de transfert |
| ☐ | Tâche 5 | Confirmer un nouveau membre de l'équipe |
| ☐ | Tâche 6 | Effectuer le transfert d'un reversement (étape 4 sur 4) |
| ☐ | Tâche 7 | Configurer les trois comptes Mobile Money |
| ☐ | Tâche 8 | Rapprocher les paiements en ligne |
| ☐ | Tâche 9 | Suivre la trésorerie et virer les commissions |
| ☐ | Tâche 10 | Suivre et corriger les demandes de reversement |
| ☐ | Tâche 11 | Rembourser les clients |
| ☐ | Tâche 12 | Gérer l'équipe de validation |
| ☐ | Tâche 13 | Suivre les événements en cours et passés |
| ☐ | Tâche 14 | Produire des rapports et des impressions |
