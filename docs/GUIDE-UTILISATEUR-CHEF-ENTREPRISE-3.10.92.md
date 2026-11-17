# Ticket Nde Biso — Guide d'utilisation : Chef d'entreprise

Chris Kamanda · 17 novembre 2026 · application en version 3.10.92

> Ce guide décrit **toutes les tâches du Chef d'entreprise** sur la plateforme, écran par écran, avec la capture de chaque écran, le pas à pas et les pièges à éviter. Le Chef d'entreprise **pilote l'activité**, assume la **première étape** du circuit de reversement, fixe les objectifs et sert de **contre-pouvoir** à l'Administrateur grâce au journal d'audit.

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

Le Chef d'entreprise dispose de **6 menus** : Tableau de bord financier, Événements en cours et passés, Analyse et objectifs, Rapports et impressions, Revenus invitations, Journal d'audit. Il n'a pas de menu « Tableau de bord » général : son tableau de bord est **financier**.

| Vous êtes seul à… | Tâche |
| --- | --- |
| **Confirmer les reversements (étape 1)** | 4 |
| **Fixer les objectifs** du mois, du trimestre et de l'année | 11 |
| Configurer, avec l'Admin financier, les **trois comptes Mobile Money** (chacun confirme la proposition de l'autre) | 5 |

Vous partagez avec l'Administrateur le **journal d'audit**, les **revenus des invitations** et la **décision du paiement de publication** (3 $), à prendre en début ou en fin de trimestre.

## 2. Votre première connexion et la sécurité de votre compte

**Première connexion.** Votre compte est créé par l'Administrateur, qui vous remet un **mot de passe provisoire une seule fois, en main propre**. Ouvrez l'espace du personnel (l'adresse du site suivie de `/pro`), saisissez votre identifiant et ce mot de passe : la plateforme vous demande de choisir **votre** mot de passe (10 caractères au minimum, avec des lettres et des chiffres) puis, si la double authentification est exigée, de l'activer. Vous n'avez pas de menu d'administration : un autre responsable (l'Administrateur) a créé votre compte ; **vous confirmez** à votre tour les nouveaux membres qu'il ajoute.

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
| Tableau de bord financier | Sommes dues, membres à confirmer, demandes à traiter, comptes Mobile Money, rapprochement, trésorerie, équipe | 1 à 9 |
| Événements en cours et passés | Suivre ventes, remplissage, clôture, reste dû | 10 |
| Analyse et objectifs | Fixer les objectifs ; lire les prévisions | 11 |
| Rapports et impressions | Bons, états, bilans | 12 |
| Revenus invitations | Revenus ; décision du paiement de publication | 13 et 14 |
| Journal d'audit | Contrôler l'Administrateur et l'équipe | 15 |

> **À savoir.** Les rôles du personnel ne voient **aucune donnée d'acheteur** (nom, téléphone d'un client) dans les écrans financiers et les rapports : vous voyez des montants, des événements et des organisateurs.

## Le circuit de reversement en quatre étapes

Vous êtes à l'**étape 1**. Vous ne pouvez pas valider une autre étape de la même demande.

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
| 4 | Confirmer ou refuser un reversement (étape 1 sur 4) | Tableau de bord financier, zone 3 |
| 5 | Configurer les trois comptes Mobile Money | Tableau de bord financier, zone 4 |
| 6 | Rapprocher les paiements en ligne | Tableau de bord financier, zone 5 |
| 7 | Suivre la trésorerie | Tableau de bord financier, zone 6 |
| 8 | Suivre les demandes de reversement | Tableau de bord financier, zone 7 |
| 9 | Gérer l'équipe de validation | Tableau de bord financier, zone 8 |
| 10 | Suivre les événements en cours et passés | Événements en cours et passés |
| 11 | Fixer les objectifs et lire les prévisions | Analyse et objectifs |
| 12 | Produire des rapports et des impressions | Rapports et impressions |
| 13 | Suivre les revenus des invitations | Revenus invitations |
| 14 | Décider du paiement de publication (3 $) | Revenus invitations → carte « Paiement de publication » |
| 15 | Contrôler le journal d'audit | Journal d'audit |

### Tâche 1 — Lire votre tableau de bord financier

**Où.** Menu « Tableau de bord financier » (premier écran).

**À quoi ça sert.** Voir l'argent dû aux organisateurs, **confirmer ou refuser** les demandes de reversement de l'étape 1, et suivre la trésorerie.

![En-tête du tableau de bord financier](entreprise/images/guide-personnel/ceo-entete.jpg)

*L'en-tête rappelle les quatre étapes ; votre étape (1) est en foncé*

L'écran est une suite de **zones**, de haut en bas. Certaines n'apparaissent que si elles ont quelque chose à afficher.

**Les huit zones de l'écran, de haut en bas** (certaines n'apparaissent que si elles ont quelque chose à afficher) :

| Zone | Contenu | Tâche |
| --- | --- | --- |
| 1 | Sommes dues aux organisateurs et partenaires | 2 |
| 2 | Membres de l'équipe à confirmer | 3 |
| 3 | À traiter par vous (étape 1) | 4 |
| 4 | Comptes Mobile Money de l'entreprise | 5 |
| 5 | Rapprochement des paiements en ligne | 6 |
| 6 | Trésorerie et comptes Mobile Money | 7 |
| 7 | Demandes de reversement | 8 |
| 8 | Équipe de validation | 9 |

### Tâche 2 — Lire les sommes dues aux organisateurs

« Sommes dues aux organisateurs et partenaires ».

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

### Tâche 3 — Confirmer un nouveau membre de l'équipe

![Membres à confirmer](entreprise/images/guide-personnel/ceo-membres.jpg)

*Un nouveau membre ajouté par l'Administrateur attend votre confirmation*

**Où.** Tableau de bord financier, zone « Membres de l'équipe à confirmer ».

Quand l'Administrateur ajoute un membre (par exemple un second Admin financier), il apparaît ici avec « ajouté par … ». **Vérifiez auprès de la personne** qu'elle est bien celle attendue, puis cliquez sur **« Confirmer »**. Vous ne pouvez pas vous confirmer vous-même.

### Tâche 4 — Confirmer ou refuser un reversement (étape 1 sur 4)

![À traiter par vous : étape 1](entreprise/images/guide-personnel/ceo-traiter.jpg)

*La demande de reversement qui attend votre confirmation*

La carte montre la référence (REV-2026-…), le montant, l'événement, l'organisateur, le **compte de destination** (« Vers : M-Pesa — … »), les quatre étapes avec leur état et les **points à contrôler** en jaune.

1. Vérifiez que l'**événement est clos** (message vert sur la carte « Sommes dues »).
2. Vérifiez que le **montant demandé** est inférieur ou égal au « Reste dû » de l'événement.
3. Lisez les alertes jaunes : espèces non déposées, coordonnées de transfert modifiées récemment.
4. Cliquez sur **« Confirmer »** : la demande passe à l'étape 2. Ou sur **« Refuser »** : saisissez un **motif** clair, il est communiqué au demandeur. **« Bon »** imprime le bon de reversement.

> **À savoir.** Une demande ne peut plus être modifiée par l'organisateur : toute correction passe par l'e-mail du service financier et par l'Admin financier.

### Tâche 5 — Configurer les trois comptes Mobile Money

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

### Tâche 6 — Rapprocher les paiements en ligne

Choisissez **Du / Au** puis **« Télécharger le rapprochement (CSV) »**. Chaque semaine (et chaque jour les semaines de gros événements), comparez ce fichier au relevé FlexPay et à l'historique de chaque opérateur : toute ligne « payé sans n° FlexPay », « à rembourser » ou absente du relevé est à examiner. Les paiements simulés ne figurent jamais dans le fichier.

### Tâche 7 — Suivre la trésorerie

![Trésorerie](entreprise/images/guide-personnel/ceo-tresorerie.jpg)

*Trésorerie : encaissé, commissions à virer, dû aux organisateurs, solde attendu du compte d'encaissement*

| Carte | Signification |
| ----------------------- | ----------------------------------------------------------------------------- |
| **Encaissé** | Total des encaissements, avec le détail « en ligne » et « guichet admin ». |
| **Commissions à virer** | Part de Ticket Nde Biso encore sur le compte d'encaissement, à virer vers le compte des commissions ; devient « Commissions à ramener au compte 1 » si des commissions ont été virées sur des billets annulés depuis. |
| **Dû aux organisateurs** | Somme restant due, avec « reversés » et « en validation ». |
| **Solde attendu compte 1** | Encaissé − reversé − commissions virées (+ remboursements dus) : ce que le compte d'encaissement doit contenir une fois toutes les espèces déposées ; le « solde réel » (3.10.92) ne compte que les espèces déposées. |

La ligne orange « Paiements simulés (MODE TEST) … jamais comptés » rappelle que les essais ne comptent pas. En dessous, le **tableau des virements** (date, montant, référence, de → vers, par qui) enregistre les dépôts d'espèces et les virements de commissions.

### Tâche 8 — Suivre les demandes de reversement

![Demandes de reversement](entreprise/images/guide-personnel/ceo-demandes.jpg)

*Toutes les demandes, avec leur suivi à quatre étapes*

Filtres **« En validation »**, **« Payées »**, **« Refusées »**, **« Toutes »**. Chaque ligne montre la référence, l'événement, l'organisateur, le montant, l'étape en cours et le détail de qui a validé quoi (au survol : l'heure et le motif). Le bouton **« Bon »** imprime le bon.

### Tâche 9 — Gérer l'équipe de validation

![Équipe de validation](entreprise/images/guide-personnel/ceo-equipe.jpg)

*Un membre par rôle ; « Réinitialiser » pour un mot de passe oublié*

Les trois rôles de l'équipe avec leur identifiant, leur région (pour le Responsable commercial) et le badge « à confirmer » si besoin. **« Réinitialiser »** (sur un **autre** membre) génère un nouveau mot de passe provisoire, à remettre **en main propre**. Une phrase rappelle que mots de passe et double authentification des membres sont réinitialisés par un autre membre de l'équipe, **jamais par l'Administrateur**. Le lien « Service financier » donne l'adresse e-mail à laquelle les organisateurs écrivent.

### Tâche 10 — Suivre les événements en cours et passés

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

### Tâche 11 — Fixer les objectifs et lire les prévisions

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

### Tâche 12 — Produire des rapports et des impressions

**Où.** Menu « Rapports et impressions ». Des documents **imprimables ou enregistrables en PDF**, chacun s'ouvre dans une nouvelle fenêtre.

![Rapports et impressions](entreprise/images/guide-personnel/ceo-rapports.jpg)

*Rapports du Chef d'entreprise*

Vous disposez de : **Bon de reversement**, **État des reversements**, **Sommes dues par événement**, **Trésorerie et virements**, **Bilan d'un événement** (sans les entrées par portique) et **Analyse et objectifs**. Réglez d'abord la période, l'événement et la devise.

Le détail des rapports :

| Rapport | Contenu |
| --- | --- |
| **Bon de reversement** | Bon officiel d'une demande : montant en chiffres et en lettres, compte de destination, les quatre validations, cachet du statut (« ne pas payer » tant que la validation finale manque), cases de signature. « Tous les bons de la période » les imprime ensemble. |
| **État des reversements** | Liste des demandes de la période, avec totaux payés, en validation et refusés (filtre de statut). |
| **Sommes dues par événement** | Part de l'organisateur, déjà reversé, en validation, reste dû, état de clôture. |
| **Trésorerie et virements** | Encaissements en ligne et au guichet, commissions, sommes dues, virements des commissions, dépôts des espèces. |
| **Bilan d'un événement** | Ventes par catégorie et canal, remplissage, commission, entrées par portique, refus, anomalies hors ligne, sommes dues. Choisissez d'abord un événement. |
| **Analyse et objectifs** | Objectifs, réalisé, prévision. |

**Réglages du haut** : période (Du / Au), événement (« Tous les événements » ou un seul), montants en **Dollars ($)**, **Francs congolais (FC)** ou **Dollars et équivalent en FC** (le taux du franc congolais doit être renseigné). Chaque rapport s'ouvre dans une nouvelle fenêtre ; pour un PDF, choisissez « Imprimer » puis « Enregistrer au format PDF ».

### Tâche 13 — Suivre les revenus des invitations

**Où.** Menu « Revenus invitations ». total, revenu par jour, **par événement** et **par créateur**, export CSV. La consultation des créateurs est tracée dans le journal d'audit.

![Revenus des invitations](entreprise/images/guide-personnel/ceo-revinv.jpg)

*Revenus des invitations par événement et par créateur*

Combien rapportent les **invitations payantes** des hôtes (0,60 $ par QR code par défaut) : total, nombre de commandes payées, événements, créateurs avec ou sans compte, **revenu par jour**, et deux vues (**Par événement** / **Par créateur**). Le bouton d'export (CSV) produit le détail ; « À rembourser » signale les échecs.

> **À savoir.** Les paiements simulés (mode test) sont comptés à part. Les noms et téléphones des créateurs sont des données personnelles : **chaque consultation est enregistrée au journal d'audit**.

### Tâche 14 — Décider du paiement de publication (3 $)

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

> **À savoir.** Le **montant** (3 $ par défaut) se règle par l'Administrateur (Administration → Tarifs et contact) ; la carte ne change que l'**activation**. Désactiver le paiement **conserve** le montant pour une réactivation. Les commandes déjà payées gardent les frais qui leur ont été appliqués. Vous pouvez décider **hors des périodes** de début et de fin : la décision est alors marquée « hors période » dans l'historique. Les commerciaux, les financiers et les organisateurs ne voient pas cette carte, et le serveur leur refuse l'action. Chaque décision est inscrite au journal d'audit (« Paiement de publication activé », « désactivé » ou « maintenu »).

> **Attention.** L'administrateur a le même droit que vous : **coordonnez-vous** pour ne pas inverser mutuellement vos décisions. Prévenez l'équipe commerciale avant d'activer ou de désactiver, car cela change ce que voient les hôtes.

> **Capture.** Cette carte est nouvelle dans cette version de la plateforme : sa capture d'écran sera ajoutée à la prochaine édition de ce guide. Le texte ci-dessus décrit l'écran tel que le code le produit.

### Tâche 15 — Contrôler le journal d'audit

**Où.** Menu « Journal d'audit ». Filtres, **« Vérifier l'intégrité »**, **« Exporter (CSV) »**. Consultez-le chaque semaine ; c'est votre **contre-pouvoir** sur l'Administrateur.

L'**historique complet des actions sensibles** : connexions, changements de tarif, réinitialisations de mots de passe, validations, consultations de données personnelles. Il est **en lecture seule** : aucun bouton ne modifie ni n'efface une ligne.

![Journal d'audit](entreprise/images/guide-personnel/ceo-audit.jpg)

*Le journal d'audit vu par le Chef d'entreprise*

| Option | Effet |
| ----------------------- | ----------------------------------------------------------------------------- |
| **Filtres** | Rôle (« Tous les rôles », Responsable commercial, Admin financier, agent de portique…), texte libre (action, détail, compte), type d'action, tri « Plus récentes / Plus anciennes ». |
| **« Vérifier l'intégrité »** | Chaque ligne est chaînée à la précédente par une empreinte signée. La vérification dit si une ligne a été modifiée, supprimée ou ajoutée **en dehors du logiciel**. |
| **« Exporter (CSV) »** | Copie du journal à conserver. **À faire avant toute restauration** de sauvegarde. |

> **À savoir.** Lisez-le **chaque semaine** : connexions inhabituelles, changements de tarif, réinitialisations. Sans la clé `TNB_DATA_KEY` sur le serveur, les empreintes ne protègent pas contre quelqu'un qui aurait accès aux fichiers.

## 5. Ce que le Chef d'entreprise ne fait pas

- Il **ne crée pas** de compte du personnel : l'Administrateur le fait ; vous **confirmez** le nouveau membre (Tâche 3).
- Il ne donne pas la validation finale ni ne transfère l'argent.
- Il ne voit ni les billets, ni les scans, ni les clients.

## 6. Vos routines

| Quand | Ce que vous faites |
| --- | --- |
| **Chaque jour** | « À traiter par vous » : confirmer ou refuser les demandes de l'étape 1 ; confirmer un nouveau membre |
| **Les jours d'événement** | Événements en cours : remplissage |
| **Chaque semaine** | **Journal d'audit** ; rapprochement avec l'Admin financier ; analyse et objectifs |
| **Chaque mois** | Fixer ou ajuster les objectifs du mois et du trimestre ; revoir la trésorerie |

## 7. Les erreurs fréquentes et comment les éviter

| Erreur | Conséquence | Bon réflexe |
| --- | --- | --- |
| Utiliser le même opérateur pour l'encaissement et les commissions | Mélange de l'argent des organisateurs et de la commission | Deux opérateurs différents |
| Piloter avec les recettes brutes | Mauvaise vision du revenu | Regarder la **commission** et la **part nette** |
| Confirmer par habitude | Fraude non vue | Lire montant, événement, compte, clôture, alertes jaunes |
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
| ☐ | Tâche 4 | Confirmer ou refuser un reversement (étape 1 sur 4) |
| ☐ | Tâche 5 | Configurer les trois comptes Mobile Money |
| ☐ | Tâche 6 | Rapprocher les paiements en ligne |
| ☐ | Tâche 7 | Suivre la trésorerie |
| ☐ | Tâche 8 | Suivre les demandes de reversement |
| ☐ | Tâche 9 | Gérer l'équipe de validation |
| ☐ | Tâche 10 | Suivre les événements en cours et passés |
| ☐ | Tâche 11 | Fixer les objectifs et lire les prévisions |
| ☐ | Tâche 12 | Produire des rapports et des impressions |
| ☐ | Tâche 13 | Suivre les revenus des invitations |
| ☐ | Tâche 14 | Décider du paiement de publication (3 $) |
| ☐ | Tâche 15 | Contrôler le journal d'audit |
