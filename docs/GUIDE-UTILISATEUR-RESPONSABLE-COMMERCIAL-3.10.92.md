# Ticket Nde Biso — Guide d'utilisation : Responsable commercial

Chris Kamanda · 17 novembre 2026 · application en version 3.10.92

> Ce guide décrit **toutes les tâches du Responsable commercial** sur la plateforme, écran par écran, avec la capture de chaque écran, le pas à pas et les pièges à éviter. Le Responsable commercial est le **contact de terrain** des organisateurs et **confirme leurs demandes de reversement** (étape 2).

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

Le Responsable commercial est le **contact de terrain** : il aide les organisateurs de sa région à prendre en main Ticket Nde Biso, vérifie que leurs événements se vendent bien et **confirme leurs demandes de reversement** (étape 2). Il dispose de **3 menus** : Tableau de bord financier, Événements en cours et passés, Rapports et impressions.

| Vous êtes seul à… | Tâche |
| --- | --- |
| **Confirmer les reversements (étape 2)** | 4 |

Vous **expliquez** les formules (Billetterie en ligne, Concerts, Concerts Pro, partenaires) : c'est l'Administrateur qui les attribue.

## 2. Votre première connexion et la sécurité de votre compte

**Première connexion.** Votre compte est créé par l'Administrateur, qui vous remet un **mot de passe provisoire une seule fois, en main propre**. Ouvrez l'espace du personnel (l'adresse du site suivie de `/pro`), saisissez votre identifiant et ce mot de passe : la plateforme vous demande de choisir **votre** mot de passe (10 caractères au minimum, avec des lettres et des chiffres) puis, si la double authentification est exigée, de l'activer. Votre compte porte une **région** (par exemple Kinshasa) : c'est une simple étiquette.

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
| Tableau de bord financier | Sommes dues, membres à confirmer, demandes à traiter (étape 2), comptes (lecture), trésorerie (lecture), demandes, équipe | 1 à 8 |
| Événements en cours et passés | Suivre les événements sur le terrain | 9 |
| Rapports et impressions | Bons, états, bilans | 10 |

> **À savoir.** Les rôles du personnel ne voient **aucune donnée d'acheteur** dans les écrans financiers et les rapports.

## Le circuit de reversement en quatre étapes

Vous êtes à l'**étape 2**. Vous ne pouvez pas valider une autre étape de la même demande.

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
| 2 | Lire les sommes dues aux organisateurs | Tableau de bord financier, zone 1 |
| 3 | Confirmer un nouveau membre de l'équipe | Tableau de bord financier, zone 2 |
| 4 | Confirmer ou refuser un reversement (étape 2 sur 4) | Tableau de bord financier, zone 3 |
| 5 | Consulter les comptes Mobile Money (lecture seule) | Tableau de bord financier, zone 4 |
| 6 | Lire la trésorerie | Tableau de bord financier, zone 6 |
| 7 | Suivre les demandes de reversement | Tableau de bord financier, zone 7 |
| 8 | Gérer l'équipe de validation | Tableau de bord financier, zone 8 |
| 9 | Suivre les événements sur le terrain | Événements en cours et passés |
| 10 | Produire des rapports et des impressions | Rapports et impressions |
| 11 | Expliquer les formules aux organisateurs | (connaissance à avoir) |

### Tâche 1 — Lire votre tableau de bord financier

**Où.** Menu « Tableau de bord financier » (premier écran).

**À quoi ça sert.** Voir l'argent dû aux organisateurs, **confirmer ou refuser** les demandes de reversement de l'étape 2, et suivre la trésorerie.

![En-tête du tableau de bord financier](entreprise/images/guide-personnel/com-entete.jpg)

*L'en-tête rappelle les quatre étapes ; votre étape (2) est en foncé*

L'écran est une suite de **zones**, de haut en bas. Certaines n'apparaissent que si elles ont quelque chose à afficher.

**Ce que vous pouvez faire dans chaque zone.**

| Zone | Ce que vous pouvez faire |
| ------------------------------------ | ---------------------------------------------------------------- |
| **Sommes dues aux organisateurs et partenaires** | Lecture, avec le détail de chaque événement. |
| **Membres de l'équipe à confirmer** | Vous pouvez **confirmer** un nouveau membre ajouté par l'Administrateur (jamais vous-même). |
| **À traiter par vous** | Les demandes qui attendent l'**étape 2** : « Confirmer » ou « Refuser » (avec motif), « Bon ». |
| **Comptes Mobile Money de l'entreprise** | **Lecture seule** : vous voyez les trois comptes et le badge « 3 comptes configurés » ; vous ne pouvez pas les modifier. |
| **Trésorerie et comptes Mobile Money** | Lecture. |
| **Demandes de reversement** | Lecture, filtres « En validation / Payées / Refusées / Toutes ». |
| **Équipe de validation** | « Réinitialiser » le mot de passe d'un autre membre. |

Vous **n'avez pas** la zone « Rapprochement des paiements en ligne » : elle est réservée au Chef d'entreprise et à l'Admin financier.

> **À savoir.** La **région** (par exemple Kinshasa) est une étiquette saisie à la création du compte ; dans la version 3.10.92, **les écrans ne sont pas filtrés par région** : vous voyez les événements de tous les organisateurs.

### Tâche 2 — Lire les sommes dues aux organisateurs

![Sommes dues](entreprise/images/guide-personnel/com-dues.jpg)

*Sommes dues : quatre cartes, puis une carte par événement*

| Élément | Signification |
| ------------------------ | ---------------------------------------------------------------------------- |
| **Part nette** | Ce qui revient aux organisateurs : ventes en ligne et au guichet de l'administration, **commission déduite**. |
| **Validée au portique** | La part des billets effectivement entrés (scannés au portique). |
| **Reversé** | Déjà payé. |
| **Reste dû** | Part nette moins reversé, moins en validation. La ligne du dessous donne les **espèces à déposer**. |
| **Carte d'un événement** | Barre (vert reversé · jaune en validation · bleu reste dû · trait validé au portique), « En ligne », « Guichet admin », « Au portique », et l'état : « Clos le … : reversement possible » ou « Événement à venir : reversement possible après sa clôture ». |
| **Bandeau jaune sur une carte** | « n $ d'espèces du guichet administration pas encore versés sur le compte d'encaissement Mobile Money : contrôlez-le avant de payer. » |

### Tâche 3 — Confirmer un nouveau membre de l'équipe

![Membres à confirmer](entreprise/images/guide-personnel/com-membres.jpg)

*Un nouveau membre ajouté par l'Administrateur attend une confirmation*

**Où.** Tableau de bord financier, zone « Membres de l'équipe à confirmer ».

Quand l'Administrateur ajoute un membre (par exemple un second Admin financier), il apparaît ici avec « ajouté par … ». **Vérifiez auprès de la personne** qu'elle est bien celle attendue, puis cliquez sur **« Confirmer »**. Vous ne pouvez pas vous confirmer vous-même.

### Tâche 4 — Confirmer ou refuser un reversement (étape 2 sur 4)

**Où.** Tableau de bord financier, zone « À traiter par vous ».

![Le tableau de bord du Responsable commercial : demande à l'étape 2](entreprise/images/guide-personnel/com-traiter.jpg)

*« À traiter par vous » : la demande est arrivée à l'étape 2*

La carte montre la référence (REV-2026-…), le montant, l'événement, l'organisateur, le **compte de destination**, les quatre étapes avec leur état et les **points à contrôler** en jaune. Elle n'apparaît que lorsque la demande a reçu la confirmation du Chef d'entreprise (étape 1).

**Confirmer un reversement (étape 2 sur 4), pas à pas.**

1. Ouvrez « Tableau de bord financier » puis la zone **« À traiter par vous »**.
2. Contrôlez : **événement clos**, montant demandé inférieur ou égal au solde reversable, **compte de transfert connu**, confirmation de l'étape 1 présente (badge vert « 1. Chef d'entreprise · nom »).
3. Si l'organisateur est l'un de vos contacts, **rappelez-le** pour confirmer que la demande vient bien de lui.
4. Cliquez sur **« Confirmer »**, ou **« Refuser »** avec un motif clair.

> **Attention.** Ne promettez jamais à un organisateur une commission ou un délai qui ne figure pas dans son contrat. Ne confirmez pas un reversement sans avoir vérifié la **clôture** de l'événement.

### Tâche 5 — Consulter les comptes Mobile Money (lecture seule)

**Où.** Tableau de bord financier, zone « Comptes Mobile Money de l'entreprise ».

![Comptes Mobile Money](entreprise/images/guide-personnel/com-comptes.jpg)

*Les trois comptes Mobile Money de l'entreprise, avec leur rôle*

L'entreprise encaisse et verse **uniquement par Mobile Money**. Trois opérateurs sont obligatoires : **M-Pesa, Orange Money, Airtel Money**.

- Un compte reçoit **les achats en ligne** (celui déclaré chez FlexPay) : c'est le **compte d'encaissement**.
- Un autre reçoit **les commissions** de Ticket Nde Biso : le **compte des commissions**.
- Le troisième sert de **relais**.

Vous êtes en **lecture seule** : vous voyez les trois comptes et le badge « 3 comptes configurés » ; vous ne pouvez pas les modifier (c'est le rôle du Chef d'entreprise et de l'Admin financier).

### Tâche 6 — Lire la trésorerie

![Trésorerie](entreprise/images/guide-personnel/com-tresorerie.jpg)

*Trésorerie : encaissé, commissions à virer, dû aux organisateurs, solde attendu du compte d'encaissement*

| Carte | Signification |
| ----------------------- | ----------------------------------------------------------------------------- |
| **Encaissé** | Total des encaissements, avec le détail « en ligne » et « guichet admin ». |
| **Commissions à virer** | Part de Ticket Nde Biso encore sur le compte d'encaissement, à virer vers le compte des commissions ; devient « Commissions à ramener au compte 1 » si des commissions ont été virées sur des billets annulés depuis. |
| **Dû aux organisateurs** | Somme restant due, avec « reversés » et « en validation ». |
| **Solde attendu compte 1** | Encaissé − reversé − commissions virées (+ remboursements dus) : ce que le compte d'encaissement doit contenir une fois toutes les espèces déposées ; le « solde réel » (3.10.92) ne compte que les espèces déposées. |

La ligne orange « Paiements simulés (MODE TEST) … jamais comptés » rappelle que les essais ne comptent pas. En dessous, le **tableau des virements** (date, montant, référence, de → vers, par qui) enregistre les dépôts d'espèces et les virements de commissions.

### Tâche 7 — Suivre les demandes de reversement

![Demandes de reversement](entreprise/images/guide-personnel/com-demandes.jpg)

*Toutes les demandes, avec leur suivi à quatre étapes*

Filtres **« En validation »**, **« Payées »**, **« Refusées »**, **« Toutes »**. Chaque ligne montre la référence, l'événement, l'organisateur, le montant, l'étape en cours et le détail de qui a validé quoi (au survol : l'heure et le motif). Le bouton **« Bon »** imprime le bon.

### Tâche 8 — Gérer l'équipe de validation

![Équipe de validation](entreprise/images/guide-personnel/com-equipe.jpg)

*Un membre par rôle ; « Réinitialiser » pour un mot de passe oublié*

Les trois rôles de l'équipe avec leur identifiant, leur région (pour le Responsable commercial) et le badge « à confirmer » si besoin. **« Réinitialiser »** (sur un **autre** membre) génère un nouveau mot de passe provisoire, à remettre **en main propre**. Une phrase rappelle que mots de passe et double authentification des membres sont réinitialisés par un autre membre de l'équipe, **jamais par l'Administrateur**. Le lien « Service financier » donne l'adresse e-mail à laquelle les organisateurs écrivent.

### Tâche 9 — Suivre les événements sur le terrain

**Où.** Menu « Événements en cours et passés ».

**À quoi ça sert.** Suivre **les ventes, le remplissage, la clôture et les sommes dues** de chaque événement, sans aucune donnée d'acheteur.

![Événements en cours et passés](entreprise/images/guide-personnel/com-events.jpg)

*Deux onglets : « En cours et à venir » et « Passés »*

| Option | Détail |
| -------------------------- | -------------------------------------------------------------------------- |
| **Recherche** | Par événement, organisateur ou lieu. |
| **« En cours et à venir (n) »** | Événements à venir ou du jour. |
| **« Passés (n) »** | Événements terminés. |
| **Fiche d'événement** | Billets vendus sur la capacité, **remplissage en %**, état (« Dans n j », « Passé, fin à signaler », « Fin signalée, clôture à faire », « Clos le … », « Annulé le … »), et **« Reste dû »**. |

> **À savoir.** Un reversement n'est possible qu'une fois l'événement **clos**. Un événement « passé, fin à signaler » signifie que l'organisateur n'a pas encore déclaré la fin : relancez-le.

C'est votre **outil de terrain** : repérez un événement peu rempli à moins de trois semaines du jour J et appelez l'organisateur ; repérez un événement « passé, fin à signaler » et rappelez-lui de déclarer la fin pour pouvoir demander son reversement.

### Tâche 10 — Produire des rapports et des impressions

**Où.** Menu « Rapports et impressions ».

![Rapports et impressions](entreprise/images/guide-personnel/com-rapports.jpg)

*Rapports du Responsable commercial*

Vous disposez de : **Bon de reversement**, **État des reversements**, **Sommes dues par événement**, **Trésorerie et virements**, **Bilan d'un événement**. Utilisez le **Bilan d'un événement** pour préparer un rendez-vous avec un organisateur et le **Bon de reversement** pour archiver une confirmation.

Le détail des rapports :

| Rapport | Contenu |
| --- | --- |
| **Bon de reversement** | Bon officiel d'une demande : montant en chiffres et en lettres, compte de destination, les quatre validations, cachet du statut (« ne pas payer » tant que la validation finale manque), cases de signature. « Tous les bons de la période » les imprime ensemble. |
| **État des reversements** | Liste des demandes de la période, avec totaux payés, en validation et refusés (filtre de statut). |
| **Sommes dues par événement** | Part de l'organisateur, déjà reversé, en validation, reste dû, état de clôture. |
| **Trésorerie et virements** | Encaissements en ligne et au guichet, commissions, sommes dues, virements des commissions, dépôts des espèces. |
| **Bilan d'un événement** | Ventes par catégorie et canal, remplissage, commission, entrées par portique, refus, anomalies hors ligne, sommes dues. Choisissez d'abord un événement. |

**Réglages du haut** : période (Du / Au), événement, devise. Chaque rapport s'ouvre dans une nouvelle fenêtre ; pour un PDF, choisissez « Imprimer » puis « Enregistrer au format PDF ».

### Tâche 11 — Expliquer les formules aux organisateurs

| Formule | Commission TNB | Pour qui |
| --------------------------------- | -------------- | ----------------------------------------------------- |
| Billetterie en ligne | 8 % | Événements vendus surtout en ligne |
| Concerts | 12 % | Concerts, avec kit portique |
| Concerts Pro | 22 % | Grands concerts, accompagnement renforcé |
| Partenaires (Bronze / Argent / Or) | 8 / 7 / 5 % | Organisateurs liés par un accord de partenariat |

Services par événement : kit portique 100 $, mise en avant 50 $ (montants réglables). L'**Administrateur** attribue la formule ; vous l'**expliquez**.

## 5. Ce que le Responsable commercial ne fait pas

- Il ne **valide** pas les organisateurs et ne change pas leur formule (Administrateur).
- Il ne **voit pas** de liste d'organisateurs : son écran porte sur les **événements** et les **demandes**.
- Il ne modifie ni les comptes Mobile Money, ni les tarifs, ni les objectifs.
- Il ne peut pas confirmer et valider la même demande : quatre personnes différentes interviennent.

## 6. Vos routines

| Quand | Ce que vous faites |
| --- | --- |
| **Chaque jour** | « À traiter par vous » : étape 2 ; relancer les organisateurs d'événements « passés, fin à signaler » |
| **Les jours d'événement** | Appeler l'organisateur avant l'ouverture des portes |
| **Chaque semaine** | Bilan d'un événement pour chaque organisateur suivi |
| **Chaque mois** | Rapport « Sommes dues par événement » |

## 7. Les erreurs fréquentes et comment les éviter

| Erreur | Conséquence | Bon réflexe |
| --- | --- | --- |
| Piloter avec les recettes brutes | Mauvaise vision du revenu | Regarder la **commission** et la **part nette** |
| Confirmer par habitude | Fraude non vue | Lire montant, événement, compte, clôture, alertes jaunes |
| Modifier un tarif en pleine vente sans prévenir | Incompréhension commerciale (les commandes déjà passées gardent l'ancien prix) | Prévenir l'équipe, changer en dehors des pics |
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
| ☐ | Tâche 2 | Lire les sommes dues aux organisateurs |
| ☐ | Tâche 3 | Confirmer un nouveau membre de l'équipe |
| ☐ | Tâche 4 | Confirmer ou refuser un reversement (étape 2 sur 4) |
| ☐ | Tâche 5 | Consulter les comptes Mobile Money (lecture seule) |
| ☐ | Tâche 6 | Lire la trésorerie |
| ☐ | Tâche 7 | Suivre les demandes de reversement |
| ☐ | Tâche 8 | Gérer l'équipe de validation |
| ☐ | Tâche 9 | Suivre les événements sur le terrain |
| ☐ | Tâche 10 | Produire des rapports et des impressions |
| ☐ | Tâche 11 | Expliquer les formules aux organisateurs |
