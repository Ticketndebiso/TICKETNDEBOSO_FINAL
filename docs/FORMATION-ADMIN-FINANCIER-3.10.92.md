# Ticket Nde Biso — Guide de formation : Admin financier

Chris Kamanda · 16 novembre 2026 · application en version 3.10.92

> Ce guide forme l'**Admin financier** : il tient la trésorerie, vérifie les coordonnées de transfert, enregistre les dépôts d'espèces, **transfère l'argent par Mobile Money (étape 4)**, rembourse les clients, vire les commissions et rapproche les paiements. Il donne la liste des **options** (menus, boutons) et surtout les **tâches à exécuter** (FIN-01 à FIN-14) : quoi faire, quand, dans quel ordre, avec quel résultat attendu et quel piège éviter. Il contient aussi des travaux pratiques, un contrôle des connaissances (QCM corrigé), la simulation à quatre, une liste de contrôle et une attestation de fin de formation. Les captures viennent d'une instance de démonstration de la version 3.10.92 (données fictives, paiements simulés). Il se lit avec le **Guide d'utilisation du personnel 3.10.92** pour le détail de chaque écran, et fait partie d'une série de quatre guides : Administrateur, Chef d'entreprise, Responsable commercial, Admin financier.

## 1. Comment utiliser ce guide

### 1.1 Le principe : lire, faire, vérifier

| Temps | Ce que vous faites | Comment vous savez que c'est acquis |
| ------------- | ------------------------------------- | -------------------------------------------------- |
| **Lire** | Parcourir la séquence : les options, puis les tâches | Vous pouvez dire à voix haute à quoi sert chaque bouton |
| **Faire** | Exécuter les tâches sur l'**instance d'entraînement** | Le « résultat attendu » de la tâche apparaît à l'écran |
| **Vérifier** | Faire les travaux pratiques puis le QCM | Au moins 80 % de bonnes réponses et tous les travaux pratiques réussis |

### 1.2 L'instance d'entraînement : jamais d'argent réel

> **Règle d'or.** On apprend sur une **instance d'entraînement** (ou en mode test), avec des paiements **simulés** et des noms inventés. Aucun numéro Mobile Money réel, aucune vraie pièce d'identité, aucun vrai mot de passe ne doit servir à l'entraînement. Les paiements simulés ne comptent ni dans les recettes ni dans les sommes dues : un tableau à zéro après un essai est normal.

Pour que la simulation (chapitre 4) fonctionne, l'instance doit contenir au moins : un compte de chaque rôle du personnel, un organisateur validé avec ses coordonnées de transfert, un événement avec des billets vendus (en ligne simulé et au guichet de l'administration) et les trois comptes Mobile Money configurés.

### 1.3 Votre parcours

| Rubrique | Contenu |
| ------------------------ | ---------------------------------------------------------------------------- |
| **Parcours** | Admin financier |
| **Durée conseillée** | 1 jour pour les séquences F1 à F9 (chapitre 3), plus 2 heures de socle commun (chapitre 2) et 3 heures de simulation (chapitre 4) |
| **Tâches** | FIN-01 à FIN-14 : 14 tâches, plus les 4 tâches communes TOUS-01 à TOUS-04 |
| **Prérequis** | Aucun : commencez par le socle commun |
| **Matériel** | Un accès à l'instance d'entraînement avec votre compte de Admin financier |

> **À savoir.** Les quatre personnes de la simulation doivent être **quatre personnes différentes**. La plateforme interdit qu'une même personne valide deux étapes : l'entraînement doit respecter cette règle comme le travail réel.

### 1.4 Comment est écrite une tâche

Chaque tâche porte un **code** (par exemple FIN-01) pour pouvoir la citer dans la liste de contrôle et l'attestation.

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Le déclencheur ou le rythme : chaque jour, chaque semaine, à chaque nouvel organisateur… |
| **Où** | Le menu et le texte exact du bouton, entre guillemets français |
| **Étapes** | Les gestes, dans l'ordre |
| **Résultat attendu** | Ce que vous devez voir à l'écran quand c'est bien fait |
| **Piège** | L'erreur la plus fréquente et ses conséquences |

Les noms de boutons sont écrits entre guillemets français, par exemple « Validation finale ». Les montants sont en dollars américains ($) ; l'affichage peut passer en francs congolais (FC) avec le sélecteur en haut de l'écran.


## 2. Le socle commun : ce que les quatre personnels doivent savoir

Les quatre guides de la série partagent ce chapitre : connaître les postes voisins est indispensable, car le reversement est un travail à quatre.

### 2.1 Qui fait quoi

| Rôle | Mission en une phrase | Ce qu'il est seul à faire |
| ------------------ | ----------------------------------------- | ------------------------------------------ |
| **Administrateur** | Garder la plateforme : comptes, organisateurs, événements, tarifs, sécurité | Ouvrir les comptes ; valider les organisateurs ; **déclarer un événement clos** ; **validation finale** (étape 3) |
| **Chef d'entreprise** | Piloter l'activité et lancer les validations | Fixer les objectifs ; **confirmer (étape 1)** ; configurer, avec l'Admin financier, les trois comptes Mobile Money |
| **Responsable commercial** | Accompagner les organisateurs et contrôler leurs demandes | **Confirmer (étape 2)** |
| **Admin financier** | Tenir la trésorerie et payer | **Transférer par Mobile Money et saisir la référence (étape 4)** ; enregistrer les dépôts d'espèces ; virer les commissions |

Ticket Nde Biso n'organise pas les événements : elle fournit la billetterie, les points de vente, le contrôle d'accès et les encaissements. L'argent des ventes en ligne arrive sur le compte d'encaissement de l'entreprise et n'est reversé aux organisateurs **qu'après** leur événement.

### 2.2 Les menus de chaque rôle

| Menu | Administrateur | Chef d'entreprise | Resp. commercial | Admin financier |
| ----------------------------- | :--------------------: | :-----------------: | :--------------: | :-------------: |
| Tableau de bord | ● | | | |
| Événements & Vente · Plages · Invitations offertes | ● | | | |
| Ventes en ligne | ● | | | |
| Portique · Billets · Journal des scans | ● | | | |
| Reversements | ● | | | |
| Finance (reversements) / Tableau de bord financier | ● | ● | ● | ● |
| Événements en cours et passés | | ● | ● | ● |
| Analyse et objectifs | lecture | modifie | | |
| Rapports et impressions | ● | ● | ● | ● |
| Rentabilité | ● | | | |
| Revenus invitations | ● | ● | | |
| KYC des hôtes | ● | | | |
| Journal d'audit | ● | ● | | |
| Administration | ● | | | |

L'Administrateur a **17 menus**, le Chef d'entreprise **6**, le Responsable commercial **3** et l'Admin financier **3**.

### 2.3 Le circuit de reversement : la tâche commune

Le reversement est le **fil rouge** de la formation : chaque rôle en tient une étape.

![Le circuit des reversements : demande, trois validations, transfert](entreprise/images/cartographie/flux-reversement.png)

*Du portique au transfert : vente et entrées validées, clôture, demande, puis quatre étapes*

| Étape | Qui | Ce qu'il fait | Statut affiché |
| --------- | ------------------------ | -------------------------- | ----------------------------------------- |
| 0 | Organisateur (ou Admin financier pour lui) | Demande un montant sur un événement **clos** | — |
| 1 | **Chef d'entreprise** | Confirme ou refuse (motif) | « Étape 1/4 — confirmation du Chef d'entreprise » |
| 2 | **Responsable commercial** | Confirme ou refuse | « Étape 2/4 — confirmation du Responsable commercial » |
| 3 | **Administrateur** | Validation finale | « Étape 3/4 — validation finale de l'administrateur » |
| 4 | **Admin financier** | Transfère, saisit la référence | « Étape 4/4 — transfert par l'Admin financier », puis « Payé » |

**Quatre conditions** doivent être réunies avant qu'un reversement soit possible :

1. L'événement est **clos** (fin signalée par l'organisateur, puis déclarée close par l'Administrateur).
2. Les **coordonnées de transfert** de l'organisateur sont **vérifiées** par l'Admin financier.
3. Les **espèces du guichet** de l'administration sont **déposées** sur le compte d'encaissement et le dépôt est enregistré (sinon « Payable maintenant : 0 $ »).
4. Les **trois comptes Mobile Money** (M-Pesa, Orange Money, Airtel Money) sont configurés.

**Depuis la 3.10.92**, l'application **revérifie au moment du transfert** : événement toujours clos et non annulé, bénéficiaire toujours validé, coordonnées de transfert inchangées et vérifiées, et — tant que l'événement n'a pas eu lieu — plafond de 50 % sur le total payé. Si l'un de ces points ne tient plus, le transfert est **refusé** : l'Admin financier rejette la demande (motif) et une nouvelle demande est lancée vers les coordonnées vérifiées.

### 2.4 Les quatre principes de la séparation des rôles

1. **Personne ne s'auto-valide** : on ne confirme pas sa propre demande, on ne se confirme pas soi-même comme membre, on ne paie pas la demande qu'on a lancée.
2. **Quatre personnes, quatre étapes** : Chef d'entreprise, Responsable commercial, Administrateur, Admin financier.
3. **Tout est tracé** : chaque action sensible va au journal d'audit, chaîné et non modifiable.
4. **L'argent ne passe que par Mobile Money**, sur trois comptes connus, avec une référence pour chaque mouvement.

### 2.5 Tâches communes à tous les rôles

**Tâche TOUS-01 — Première connexion et mot de passe**

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | À la remise du compte |
| **Où** | Écran de connexion, puis menu du compte (votre nom en haut à droite) |
| **Étapes** | 1. Recevoir le mot de passe provisoire **en main propre** (il n'est affiché qu'une fois). 2. Vous connecter et choisir un nouveau mot de passe (10 caractères au minimum). 3. Activer la double authentification si elle est demandée. |
| **Résultat attendu** | Vous arrivez sur le premier écran de votre rôle |
| **Piège** | Noter le mot de passe provisoire dans un message : le compte est alors exposé |

**Tâche TOUS-02 — Activer la double authentification**

![Le menu du compte](entreprise/images/guide-personnel/ceo-menu-compte.jpg)

*Le menu du compte : mot de passe, double authentification, téléchargement des données, déconnexion*

1. Ouvrez le menu du compte, puis **« Activer »** sous « Double authentification ».
2. Scannez le QR code avec Google Authenticator ou Microsoft Authenticator.
3. Saisissez le code à 6 chiffres affiché par l'application.

*Résultat attendu :* chaque connexion demande désormais un code à 6 chiffres. *Piège :* changer de téléphone sans prévenir : un **autre membre de l'équipe** réinitialisera la double authentification (jamais vous-même).

**Tâche TOUS-03 — Réagir à un mot de passe oublié ou un téléphone perdu**

Un membre du personnel **ne peut pas se réinitialiser lui-même**. Un **autre membre de l'équipe** (ou l'Administrateur, pour les comptes qu'il a ouverts, sauf l'équipe de validation) génère un mot de passe provisoire ou réinitialise la double authentification. Le mot de passe provisoire se remet **en main propre**.

**Tâche TOUS-04 — Se déconnecter et surveiller la connexion**

Se déconnecter sur tout ordinateur partagé. Surveiller le bandeau « Connecté au serveur » : s'il passe à « Serveur injoignable », ne saisissez rien d'important avant son retour au vert.

### 2.6 Contrôle des connaissances du socle commun

| N° | Question | Réponse |
| -------- | ---------------------------------------------------- | ---------------------------------------- |
| 1 | Qui donne la validation finale d'un reversement ? | L'Administrateur (étape 3) |
| 2 | Qui transfère l'argent par Mobile Money ? | L'Admin financier (étape 4) |
| 3 | Une même personne peut-elle confirmer et payer la même demande ? | Non : personne ne valide deux étapes d'une même demande |
| 4 | Un reversement est-il possible avant la clôture de l'événement ? | Non |
| 5 | Combien de comptes Mobile Money l'entreprise doit-elle configurer ? | Trois : M-Pesa, Orange Money, Airtel Money |
| 6 | Comment remet-on un mot de passe provisoire ? | En main propre, une seule fois |
| 7 | Que faire si un membre perd son téléphone (double authentification) ? | Un autre membre de l'équipe réinitialise la double authentification |
| 8 | Les paiements simulés comptent-ils dans les recettes ? | Jamais |


## 3. Parcours Admin financier

### 3.1 Fiche du parcours

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Poste** | Tenir la trésorerie : vérifier les coordonnées, enregistrer les dépôts d'espèces, **transférer l'argent par Mobile Money**, rembourser les clients, virer les commissions, rapprocher les paiements |
| **Menus** | 3 : Tableau de bord financier · Événements en cours et passés · Rapports et impressions |
| **Durée** | 1 jour (9 séquences, travaux pratiques, QCM) |
| **Vous saurez** | Vérifier des coordonnées de transfert · enregistrer un dépôt d'espèces · exécuter l'étape 4 · lancer et corriger une demande · virer les commissions · rembourser · rapprocher |
| **Vous ne ferez pas** | Valider les étapes 1 à 3 · transférer avant la validation finale · payer une demande que vous avez lancée · modifier tarifs, contrats ou objectifs |

Son tableau de bord est le plus riche des quatre. De haut en bas : **Sommes dues** (avec « Lancer un reversement » et « Espèces versées »), **Coordonnées de transfert à vérifier**, **Membres à confirmer**, **À traiter par vous**, **Comptes Mobile Money**, **Rapprochement**, **Trésorerie** (avec le virement des commissions), **Remboursements aux clients**, **Demandes de reversement**, **Équipe de validation**.

![En-tête financier](entreprise/images/guide-personnel/fin-entete.jpg)

*Vous êtes à l'étape 4 : « Admin financier (transfert) »*

### Séquence F1 — Prendre ses repères

**Tâche FIN-01 — Ouvrir la journée**

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Chaque matin |
| **Où** | Tableau de bord financier |
| **Étapes** | 1. Lire « Coordonnées de transfert à vérifier » (zone n). 2. Lire « À traiter par vous » : demandes à l'étape 4. 3. Lire « Remboursements aux clients (n à faire) ». 4. Lire les bandeaux jaunes de la zone « Sommes dues » : espèces non déposées. |
| **Résultat attendu** | Une liste de la journée : vérifier, déposer, transférer, rembourser |
| **Piège** | Commencer par le transfert alors que les coordonnées ou les espèces ne sont pas en règle |

### Séquence F2 — Vérifier les coordonnées de transfert

**Options à connaître** : zone « Coordonnées de transfert à vérifier (n) », bouton **« Vérifiées »**. La zone n'apparaît que si au moins un organisateur a saisi ou modifié ses coordonnées.

**Tâche FIN-02 — Vérifier les coordonnées d'un organisateur**

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Chaque jour, et avant toute demande de l'organisateur concerné |
| **Où** | Tableau de bord financier → « Coordonnées de transfert à vérifier » |
| **Étapes** | 1. **Appeler le titulaire au numéro que vous connaissez** (celui du contrat ou de la rencontre), **pas** celui du message reçu. 2. Comparer le nom du titulaire avec sa **pièce d'identité**. 3. Cliquer sur **« Vérifiées »**. |
| **Résultat attendu** | Message « Coordonnées vérifiées » |
| **Piège** | Sans cette vérification, **aucun reversement** n'est possible pour cet organisateur. Toute modification des coordonnées par l'organisateur **efface la vérification** : refaites-la. Une alerte jaune « coordonnées vérifiées récemment » apparaît sur la demande |

### Séquence F3 — Enregistrer le dépôt des espèces du guichet

![Sommes dues, vue de l'Admin financier](entreprise/images/guide-personnel/fin-dues.jpg)

*Chaque carte d'événement porte deux boutons : « Lancer un reversement » et « Espèces versées (Mobile Money) »*

Quand l'administration vend des billets **au guichet contre des espèces**, cet argent n'est pas sur le compte d'encaissement. Le bandeau jaune de la carte le dit : « n $ d'espèces du guichet administration pas encore versés sur le compte d'encaissement Mobile Money ».

**Tâche FIN-03 — Déposer et enregistrer les espèces**

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Après l'événement, **avant** tout transfert à l'organisateur |
| **Où** | Sommes dues → carte de l'événement → **« Espèces versées (Mobile Money) »** |
| **Étapes** | 1. Déposer les espèces sur le **compte d'encaissement** par un dépôt Mobile Money. 2. Cliquer sur « Espèces versées (Mobile Money) ». 3. Saisir le **« Montant déposé »** et la **« Référence du bordereau »** (la référence Mobile Money du dépôt). 4. Cliquer sur **« Enregistrer »**. |
| **Résultat attendu** | « Dépôt des espèces enregistré » ; le dépôt apparaît dans le tableau des virements |
| **Piège** | Tant que les espèces ne sont pas déposées et enregistrées, le transfert est refusé : « Espèces du guichet pas encore versées … Payable maintenant : 0 $ » |

### Séquence F4 — Exécuter le transfert (étape 4)

![À traiter par vous : le transfert](entreprise/images/guide-personnel/fin-traiter.jpg)

*Une demande qui a reçu les trois validations : à vous de transférer*

La carte apparaît quand la demande a reçu les **trois validations**. Elle affiche le montant, le **compte de destination** (opérateur, numéro, titulaire) et les alertes à contrôler.

**Tâche FIN-04 — Transférer l'argent à l'organisateur**

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Dès qu'une carte à l'étape 4 apparaît |
| **Où** | Tableau de bord financier → « À traiter par vous » |
| **Étapes** | 1. **Contrôler le numéro et le titulaire** de la carte : comparer avec les coordonnées validées (FIN-02). 2. Vérifier que les **espèces de l'événement sont déposées** (FIN-03) et que le compte d'encaissement a le solde nécessaire. 3. Faire le **transfert Mobile Money** depuis le compte d'encaissement vers le compte de l'organisateur. 4. Saisir la **« Référence du transfert »** (celle du SMS de l'opérateur). 5. Cliquer sur **« Transfert effectué »**. 6. Imprimer le **« Bon »** si besoin. |
| **Résultat attendu** | La demande passe à « Payé » et la référence est enregistrée |
| **Piège** | Une erreur de numéro est **irréversible**. Ne transférez **jamais** avant la validation finale. Si l'application refuse le transfert (coordonnées modifiées depuis la demande, événement plus clos, plafond), **ne cherchez pas à contourner** : rejetez la demande avec un motif. Si vous oubliez la référence, la demande reste « à traiter » et le paiement n'est pas tracé |

**Tâche FIN-05 — Refuser au moment du transfert**

En cas de problème (numéro douteux, titulaire différent, solde insuffisant) : cliquer sur **« Refuser »** avec un motif précis. *Résultat attendu :* la demande est refusée et le demandeur voit le motif. *Piège :* transférer « pour arranger » une demande douteuse.

### Séquence F5 — Lancer, suivre et corriger une demande

**Tâche FIN-06 — Lancer un reversement pour un organisateur**

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Quand un organisateur vous le demande **par écrit** parce qu'il n'a pas pu le faire |
| **Où** | Sommes dues → carte de l'événement clos → **« Lancer un reversement »** |
| **Étapes** | 1. Vérifier l'événement clos et les coordonnées vérifiées. 2. Saisir le **montant** (il ne peut pas dépasser le reste dû). 3. Valider : le circuit démarre à l'étape 1. |
| **Résultat attendu** | La demande apparaît dans « Demandes de reversement », à l'étape 1 |
| **Piège** | Une demande que **vous** avez lancée **ne peut pas être payée par vous** : un **autre Admin financier** doit faire le transfert. Prévoyez un second Admin financier |

![Demandes de reversement](entreprise/images/guide-personnel/fin-demandes.jpg)

*Toutes les demandes, avec « Modifier (demande écrite de l'organisateur) » pour celles qui sont ouvertes*

**Tâche FIN-07 — Modifier une demande ouverte**

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Quand l'organisateur demande par écrit de corriger une demande **encore ouverte** |
| **Où** | Demandes de reversement → **« Modifier (demande écrite de l'organisateur) »** |
| **Étapes** | 1. Saisir le nouveau **montant** et/ou le **compte de destination**. 2. Saisir le **« Motif de la modification »** (obligatoire, ex. « e-mail de l'organisateur du 14/10 »). 3. Cliquer sur **« Enregistrer la modification »**. |
| **Résultat attendu** | La demande est modifiée, le motif est journalisé |
| **Piège** | N'acceptez une modification **que sur demande écrite** et conservez cette preuve |

### Séquence F6 — Commissions et trésorerie

![Trésorerie et virement des commissions](entreprise/images/guide-personnel/fin-tresorerie.jpg)

*Trésorerie, formulaire de virement et tableau des virements*

**Tâche FIN-08 — Virer les commissions**

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Chaque semaine |
| **Où** | Tableau de bord financier → Trésorerie → formulaire de virement (vous seul) |
| **Étapes** | 1. Virer, par Mobile Money, la commission de TNB du **compte d'encaissement** vers le **compte des commissions**. 2. Saisir le **« Montant viré »** (au plus le « Commissions à virer »). 3. Saisir la **« Référence du transfert Mobile Money »** et une note facultative. 4. Cliquer sur **« Enregistrer »**. |
| **Résultat attendu** | La ligne s'ajoute au tableau des virements (date, montant, référence, de → vers, par qui) |
| **Piège** | Si des commissions ont été virées sur des billets **annulés depuis**, la carte devient « Commissions à ramener au compte 1 » : le formulaire sert alors à **ramener** cet argent, nécessaire aux remboursements |

**Tâche FIN-09 — Contrôler le solde attendu**

Comparer le **« solde réel »** (3.10.92 : espèces réellement déposées) au relevé du compte d'encaissement ; le « Solde attendu compte 1 » (encaissé − reversé − commissions virées + remboursements dus) suppose **toutes** les espèces déjà déposées, l'écart entre les deux est le montant « à déposer ». *Résultat attendu :* aucun écart entre le solde réel et le relevé. *Piège :* comparer le relevé au « solde attendu » tant que des espèces restent à déposer, ou ignorer un écart qui se transforme en manque lors du prochain reversement.

### Séquence F7 — Rembourser les clients

**Options à connaître** : zone « Remboursements aux clients (n à faire) » ; champ « Référence du remboursement » ; bouton **« Remboursé »** (inactif tant que la référence est vide). La zone apparaît dès qu'il y a de l'argent reçu **sans billet valable** : catégorie complète, montant ou devise différents du prix, ou **événement annulé**.

**Tâche FIN-10 — Rembourser un client**

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Chaque jour, dès qu'une ligne apparaît |
| **Où** | Tableau de bord financier → « Remboursements aux clients » |
| **Étapes** | 1. Lire la ligne : commande, client, événement, montant. 2. **Rembourser** le client par Mobile Money depuis le compte d'encaissement (l'argent y est resté). 3. Saisir la **« Référence du remboursement »**. 4. Cliquer sur **« Remboursé »**. |
| **Résultat attendu** | La ligne passe à « Remboursé — référence (par qui) » |
| **Piège** | Rembourser sans saisir la référence : le remboursement n'est pas tracé. La zone n'est pas photographiée dans cette formation (aucun paiement réel dans l'instance de démonstration) |

### Séquence F8 — Rapprochement et comptes Mobile Money

![Rapprochement](entreprise/images/guide-personnel/fin-rapprochement.jpg)

*Le rapprochement : période et téléchargement du fichier*

**Tâche FIN-11 — Rapprocher les paiements en ligne**

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Chaque semaine, et chaque jour les semaines de gros événements |
| **Où** | Tableau de bord financier → « Rapprochement des paiements en ligne » |
| **Étapes** | 1. Choisir **Du / Au** et **« Télécharger le rapprochement (CSV) »**. 2. Ouvrir le fichier avec un tableur. 3. Comparer chaque ligne au relevé FlexPay et à l'historique de chaque opérateur. 4. Noter les écarts : « payé sans n° FlexPay », « à rembourser », paiement absent du relevé. |
| **Résultat attendu** | Écarts expliqués ou transmis à l'Administrateur (« Vérifier le paiement ») |
| **Piège** | Les paiements simulés ne figurent jamais dans le fichier |

**Tâche FIN-12 — Proposer une modification des comptes Mobile Money**

![Formulaire des comptes](entreprise/images/guide-personnel/fin-momo-form.jpg)

*Le formulaire des comptes, vu de l'Admin financier*

Mêmes règles que la tâche CEO-05 : **« Modifier les comptes »**, trois numéros et titulaires différents, encaissement et commissions sur **deux opérateurs différents**, **« Enregistrer les trois comptes »**. Un changement est **confirmé par l'autre responsable** (le Chef d'entreprise). *Piège :* attendre la confirmation sans la demander : la modification reste « en attente ».

### Séquence F9 — Équipe de validation et rapports

![Équipe de validation](entreprise/images/guide-personnel/fin-equipe.jpg)

*L'équipe de validation, avec un second Admin financier « à confirmer »*

**Tâche FIN-13 — Confirmer un membre et réinitialiser un autre membre**

Zone « Membres de l'équipe à confirmer » : vérifier la personne, puis **« Confirmer »** (jamais vous-même). Zone « Équipe de validation » : **« Réinitialiser »** le mot de passe d'un **autre** membre et le remettre en main propre.

**Tâche FIN-14 — Produire les pièces comptables**

![Rapports et impressions](entreprise/images/guide-personnel/fin-rapports.jpg)

*Rapports de l'Admin financier*

Chaque mois : **Bon de reversement** et **État des reversements** (pièces comptables), **Trésorerie et virements** (justificatif de la période). Enregistrer en PDF et classer. *Résultat attendu :* un dossier mensuel par période. *Piège :* ne pas archiver les justificatifs de dépôts d'espèces et de virements.

> **Nouveauté de la version suivante.** Dans la 3.10.92 en préparation, un clic sur une fiche de « Événements en cours et passés » ouvre l'**aperçu de l'événement**. Dans la 3.10.92, la fiche n'est pas cliquable.

### 3.2 Calendrier des tâches de l'Admin financier

| Quand | Tâches |
| ---------------------------- | ------------------------------------------------------------------------ |
| **Chaque jour** | FIN-01 ouverture · FIN-02 coordonnées · FIN-03 dépôts d'espèces · FIN-04 transferts · FIN-10 remboursements |
| **Les semaines de gros événements** | FIN-11 rapprochement chaque jour |
| **Chaque semaine** | FIN-11 rapprochement · FIN-08 virement des commissions · FIN-09 solde attendu |
| **Chaque mois** | FIN-14 pièces comptables · revue des comptes Mobile Money · revue des écarts |
| **Sur demande écrite** | FIN-06 lancer une demande · FIN-07 modifier une demande |
| **Lors d'un changement de numéro** | FIN-12 proposition de modification |

### 3.3 Travaux pratiques de l'Admin financier

| N° | Exercice | Résultat attendu |
| ------------- | -------------------------------------------------- | ------------------------------------- |
| TP-FIN-1 | Vérifier les coordonnées d'un organisateur de test (jeu de rôle : appel au numéro connu, comparaison de la pièce) | Message « Coordonnées vérifiées » |
| TP-FIN-2 | Tenter un transfert avec des espèces non déposées, lire le refus, puis enregistrer le dépôt et recommencer | Refus « Payable maintenant : 0 $ », puis succès |
| TP-FIN-3 | Exécuter l'étape 4 d'une demande préparée avec une référence de test | « Payé » et référence enregistrée |
| TP-FIN-4 | Lancer une demande pour un organisateur et constater que vous ne pouvez pas la payer | Message « le transfert est fait par un autre Admin financier » |
| TP-FIN-5 | Virer une commission de test et vérifier la ligne du tableau des virements | Ligne ajoutée |
| TP-FIN-6 | Rembourser un client (commande préparée) avec une référence | « Remboursé — référence (par qui) » |
| TP-FIN-7 | Télécharger le rapprochement de la semaine et identifier un écart préparé | Écart identifié |
| TP-FIN-8 | Modifier une demande ouverte avec un motif et lire le journal d'audit | Motif visible dans le journal |

### 3.4 QCM de l'Admin financier

| N° | Question | Réponse et explication |
| ------- | ----------------------------------------------- | ---------------------------------------------- |
| 1 | Quelle étape tenez-vous ? | L'étape 4 : le transfert par Mobile Money |
| 2 | Quand avez-vous le droit de transférer ? | Seulement après la validation finale de l'Administrateur |
| 3 | Que se passe-t-il si les espèces du guichet ne sont pas déposées ? | Le transfert est refusé : « Payable maintenant : 0 $ » |
| 4 | Quel numéro appelez-vous pour vérifier des coordonnées ? | Celui que vous connaissez (contrat ou rencontre), pas celui du message |
| 5 | Un organisateur modifie ses coordonnées : que devez-vous faire ? | Refaire la vérification : la modification efface la précédente |
| 6 | Pouvez-vous payer une demande que vous avez lancée ? | Non : un autre Admin financier doit payer |
| 7 | Quand acceptez-vous de modifier une demande ouverte ? | Sur demande écrite de l'organisateur, avec motif obligatoire |
| 8 | Que saisissez-vous pour un remboursement ? | La référence du remboursement, puis « Remboursé » |
| 9 | Que devient « Commissions à virer » si des billets sont annulés après un virement ? | Elle devient « Commissions à ramener au compte 1 » |
| 10 | Que se passe-t-il si vous oubliez la référence du transfert ? | La demande reste « à traiter » et le paiement n'est pas tracé |

### 3.5 Critères de réussite

- [ ] J'ai exécuté les tâches FIN-01 à FIN-14 sur l'instance d'entraînement.
- [ ] J'ai réussi les huit travaux pratiques.
- [ ] J'ai obtenu au moins 8 bonnes réponses sur 10 au QCM.
- [ ] Je sais dire ce que l'Admin financier **ne fait pas** : valider les étapes 1 à 3, transférer avant la validation finale, payer sa propre demande, modifier tarifs, contrats ou objectifs.


## 4. Simulation à quatre : un reversement de bout en bout

### 4.1 Objectif et préparation

Les quatre personnels jouent **ensemble** le circuit complet d'un reversement, chacun à son poste, sur l'instance d'entraînement. C'est l'épreuve qui prouve que la séparation des rôles est comprise.

| Rôle | Joué par | Identifiant d'entraînement |
| ------------------------------------- | ------------------------- | ------------------------------------- |
| Administrateur | Stagiaire 1 | à compléter |
| Chef d'entreprise | Stagiaire 2 | à compléter |
| Responsable commercial | Stagiaire 3 | à compléter |
| Admin financier | Stagiaire 4 | à compléter |
| Organisateur | Le formateur | à compléter |

**Avant de commencer**, le formateur prépare : un organisateur validé ayant saisi ses coordonnées de transfert (fictives), un événement avec des billets vendus en ligne (simulé) et au guichet de l'administration, et les trois comptes Mobile Money configurés (numéros fictifs).

### 4.2 Le déroulé

> **Vos étapes : 6, 11, 12 et 14.** Dans les autres étapes, observez le poste voisin : comprendre ce que fait chacun vous aide à contrôler ce qu'il vous transmet. Les codes des autres rôles (ADM, CEO, COM, FIN) renvoient aux guides correspondants de la série.

| Étape | Qui | Action | Écran | Preuve attendue |
| ------- | ----------------- | ---------------------------------------- | ----------------- | ------------------- |
| 1 | Administrateur | Créer l'événement pour l'organisateur (ADM-11) | Événements & Vente | Carte de l'événement |
| 2 | Administrateur | Vendre des billets au guichet contre « espèces » (ADM-12) | Événements & Vente | Ventes « Guichet admin » |
| 3 | Administrateur | Contrôler 3 billets au portique : valide, doublon, inconnu (ADM-17) | Portique | Trois résultats distincts |
| 4 | Formateur (organisateur) | Signaler la fin de l'événement | Espace organisateur | « Fin signalée, clôture à faire » |
| 5 | Administrateur | Déclarer l'événement clos (ADM-20) | Finance (reversements) | « Clos le … : reversement possible » |
| 6 | Admin financier | Vérifier les coordonnées de l'organisateur (FIN-02) | Coordonnées à vérifier | « Coordonnées vérifiées » |
| 7 | Formateur (organisateur) | Demander un reversement | Espace organisateur | Demande à l'étape 1 |
| 8 | Chef d'entreprise | Confirmer (CEO-02) | À traiter par vous | « Étape 2/4 » |
| 9 | Responsable commercial | Confirmer (COM-06) | À traiter par vous | « Étape 3/4 » |
| 10 | Administrateur | Lire le journal des scans puis donner la validation finale (ADM-21) | Finance (reversements) | « Étape 4/4 — transfert » |
| 11 | Admin financier | Tenter le transfert **sans** déposer les espèces : refus attendu | À traiter par vous | « Payable maintenant : 0 $ » |
| 12 | Admin financier | Enregistrer le dépôt d'espèces (FIN-03), puis exécuter le transfert avec la référence (FIN-04) | Sommes dues, À traiter par vous | « Payé » |
| 13 | Chef d'entreprise | Rapprocher et contrôler le solde attendu (CEO-07, CEO-08) | Rapprochement, Trésorerie | Aucun écart |
| 14 | Admin financier | Virer la commission (FIN-08) | Trésorerie | Ligne au tableau des virements |
| 15 | Administrateur | Vérifier l'intégrité du journal d'audit (ADM-24) | Journal d'audit | Intégrité confirmée |

### 4.3 Les incidents à jouer

Le formateur introduit, un par un, ces incidents. Les stagiaires doivent réagir **sans sortir de leur rôle** :

| Incident | Réaction attendue |
| ------------------------------------------------- | --------------------------------------------------- |
| L'organisateur change son numéro Mobile Money avant l'étape 4 | L'Admin financier refait la vérification ; sans elle, pas de transfert |
| Le Chef d'entreprise tente de confirmer sa propre demande | Impossible : un autre membre doit le faire |
| L'Administrateur veut réinitialiser le mot de passe de l'Admin financier | Impossible : c'est le rôle d'un autre membre de l'équipe |
| Une commande reste « en attente » | L'Administrateur clique sur « Vérifier le paiement » |
| Un client a payé alors que la catégorie est complète | La commande apparaît dans « Remboursements aux clients » ; l'Admin financier rembourse (FIN-10) |
| L'événement est annulé après la vente | Annulation par l'Administrateur (ADM-15), remboursements par l'Admin financier |

### 4.4 Grille d'évaluation de la simulation

| Critère | Points |
| ----------------------------------------------------------------------------------- | ----------------- |
| Chaque étape réalisée par la bonne personne, dans l'ordre | 5 |
| Aucune étape « sautée » ou validée à la place d'un autre | 5 |
| Les contrôles (clôture, montant, compte, journal des scans) sont faits à voix haute | 4 |
| Le refus « Payable maintenant : 0 $ » est compris et corrigé par le dépôt | 2 |
| Les références (dépôt, transfert, commission) sont saisies | 2 |
| Les incidents sont gérés sans sortir du rôle | 2 |
| **Total** | **20** |

Réussite : **16 points sur 20** ou plus, et aucune erreur de séparation des rôles.


## 5. Évaluation finale et attestation

### 5.1 QCM croisé (les quatre rôles)

| N° | Question | Réponse et explication |
| ------- | ----------------------------------------------- | ----------------------------------------------- |
| 1 | Citez dans l'ordre les quatre personnes du circuit de reversement. | Chef d'entreprise, Responsable commercial, Administrateur, Admin financier |
| 2 | Pourquoi une demande lancée par l'Admin financier doit-elle être payée par un autre ? | Personne ne valide ni ne paie sa propre action |
| 3 | Que faut-il pour qu'un reversement soit possible ? | Événement clos ; coordonnées vérifiées ; espèces déposées ; trois comptes Mobile Money configurés |
| 4 | Qui déclare un événement clos ? Qui signale sa fin ? | L'Administrateur clôt ; l'organisateur signale la fin |
| 5 | Qui peut fixer les objectifs ? | Le Chef d'entreprise seul |
| 6 | Qui vérifie les coordonnées de transfert ? | L'Admin financier |
| 7 | Qui peut réinitialiser le mot de passe de l'Admin financier ? | Un autre membre de l'équipe de validation, jamais l'Administrateur |
| 8 | Quelle est la commission de la formule « Concerts Pro » ? | 22 % |
| 9 | Que fait « Vérifier l'intégrité » du journal d'audit ? | Détecte toute ligne modifiée, supprimée ou ajoutée hors du logiciel |
| 10 | Un paiement simulé figure-t-il dans les sommes dues ? | Jamais |
| 11 | Quel est le prix par défaut d'une invitation numérique ? | 0,60 $ |
| 12 | Qui donne la validation finale ? | L'Administrateur (étape 3) |

### 5.2 Évaluation pratique

| Élément | Barème | Seuil |
| ----------------------------------------------------- | --------------------------- | -------------------- |
| QCM du rôle | 10 | 8 |
| Travaux pratiques du rôle (tous réussis) | oui/non | oui |
| Simulation à quatre | 20 | 16 |
| QCM croisé | 12 | 10 |

### 5.3 Attestation de fin de formation (modèle)

> **ATTESTATION DE FORMATION — Ticket Nde Biso (version 3.10.92)**
>
> Je soussigné(e) ____________________, formateur, atteste que
> ____________________, stagiaire, a suivi le parcours **☐ Administrateur ☐ Chef d'entreprise ☐ Responsable commercial ☐ Admin financier**, a exécuté les tâches du parcours sur l'instance d'entraînement, a réussi les travaux pratiques, le QCM (___ / 10), la simulation à quatre (___ / 20) et le QCM croisé (___ / 12).
>
> Le stagiaire s'engage à respecter les quatre principes de la séparation des rôles : ne jamais s'auto-valider, tenir son étape, laisser ses actions tracées, ne faire circuler l'argent que par Mobile Money avec référence.
>
> Fait à ____________________, le ____ / ____ / ________
>
> Le formateur : ____________________  Le stagiaire : ____________________


## Annexe A — Fiche-mémo par rôle

| | Administrateur | Chef d'entreprise | Responsable commercial | Admin financier |
| -------------------- | -------------------- | --------------------- | ------------------- | --------------------- |
| **Mon étape** | 3 : validation finale | 1 : confirmer | 2 : confirmer | 4 : transférer |
| **Mon bouton clé** | « Validation finale » | « Confirmer » | « Confirmer » | « Transfert effectué » |
| **Ma clôture** | « Déclarer l'événement clos » | — | — | — |
| **Mon contrôle avant** | Journal des scans | Clôture, reste dû, alertes | Clôture, compte, étape 1 | Numéro, titulaire, espèces déposées |
| **Ma trace** | Journal d'audit | Journal d'audit | Bon imprimé | Référence du transfert |
| **Je ne fais pas** | Transfert, objectifs | Validation finale, comptes du personnel | Valider les organisateurs | Étapes 1 à 3, payer ma demande |
| **Mon contre-pouvoir** | Journal d'audit (Chef) | Journal d'audit | Équipe de validation | Équipe de validation |


## Annexe B — Ma liste de contrôle

| Quand | À faire |
| ------------------- | --------------------------------------------------------------------------------- |
| **Chaque jour** | ☐ Coordonnées à vérifier ☐ Dépôts d'espèces ☐ Transferts de l'étape 4 ☐ Remboursements |
| **Chaque semaine** | ☐ Rapprochement ☐ Virement des commissions ☐ Solde attendu |
| **Chaque mois** | ☐ Pièces comptables classées ☐ Comptes Mobile Money ☐ Écarts expliqués |


## Annexe C — Que faire quand… (dépannage)

| Situation | Cause probable | Que faire |
| -------------------------------- | ----------------------------- | --------------------------------------- |
| Je ne vois pas la carte « À traiter par vous » | La demande n'est pas à votre étape, ou vous en êtes l'auteur | Lire le statut dans « Demandes de reversement » ; demander à l'autre membre |
| « Équipe incomplète : aucun reversement n'est possible » | Il manque un membre | L'Administrateur crée le compte manquant ; un autre membre le confirme |
| Transfert refusé : « Espèces du guichet pas encore versées » | Dépôt non enregistré | Admin financier : « Espèces versées (Mobile Money) » |
| « Coordonnées de transfert en cours de vérification » | Coordonnées saisies ou modifiées, non vérifiées | Admin financier : appeler le titulaire, puis « Vérifiées » |
| Impossible de demander un reversement | Événement non clos | L'organisateur signale la fin ; l'Administrateur déclare l'événement clos |
| Aucun versement possible | Trois comptes Mobile Money non configurés | Chef d'entreprise ou Admin financier : « Modifier les comptes » |
| Une commande reste « en attente » | Réponse de la passerelle non arrivée | Administrateur : « Vérifier le paiement » |
| Un membre a perdu son téléphone | — | Un autre membre réinitialise la double authentification |
| « Serveur injoignable » | Réseau coupé | Attendre ; ne rien saisir d'important |
| Alerte « par undefined » sur une vérification de coordonnées | Le nom du vérificateur n'est transmis qu'à l'Admin financier | Sans conséquence ; l'Admin financier peut dire qui a vérifié |


## Annexe D — Les valeurs à retenir

| Sujet | Valeur par défaut en 3.10.92 |
| ------------------------------------ | ---------------------------------------------------------------- |
| Invitation numérique (QR code) | 0,60 $ (entre 0,05 et 50 $) ; pas de remboursement des invitations payées |
| Publication d'un événement par un hôte | 3 $ une seule fois, avec la première commande (0 = gratuit) ; **désactivé par défaut**, activé ou désactivé par l'Administrateur ou le Chef d'entreprise en début ou fin de trimestre |
| Formules | Billetterie en ligne 8 % · Concerts 12 % · Concerts Pro 22 % |
| Partenaires Bronze / Argent / Or | 8 / 7 / 5 % |
| Part reversable avant l'événement (tous les organisateurs, 3.10.92) | 50 % |
| Invitations offertes | jusqu'à 10 % de la capacité |
| Mot de passe | 10 caractères minimum |
| Comptes Mobile Money de l'entreprise | 3 : M-Pesa, Orange Money, Airtel Money |
| Archivage d'un événement | terminé depuis plus de 30 jours, solde reversé |
| Risque de remplissage | élevé sous 30 %, moyen sous 60 % |


## Annexe E — Index de mes tâches

| Codes | Nombre | Où les trouver |
| ---------------------------------- | ----------------------------- | ------------------------------------- |
| TOUS-01 à TOUS-04 | 4 | Chapitre 2.5 |
| FIN-01 à FIN-14 | 14 | Chapitre 3 |

**Total : 18 tâches.**


## Annexe F — Limites connues et corrections apportées aux anciennes formations

1. **Instance d'entraînement.** Les captures viennent d'une instance de démonstration (données fictives, paiements simulés). Les zones « Remboursements aux clients » et « Coordonnées de transfert à vérifier » ne sont pas photographiées. Aucune validation avec de l'argent réel n'a été faite : FlexPay, SMS, e-mail, MySQL et l'hébergeur n'ont pas été essayés en conditions réelles.
2. **Corrections par rapport aux fascicules de formation précédents.** Pour le Chef d'entreprise : pas de tableau de bord de supervision général, pas de création de comptes du personnel (l'Administrateur crée, le Chef confirme). Pour le Responsable commercial : pas de liste d'organisateurs, pas de menu « Finance (reversements) » (c'est celui de l'Administrateur ; le sien se nomme « Tableau de bord financier »), région = étiquette seulement. Ce document remplace ces passages.
3. **Textes de l'interface à corriger** (sans conséquence sur le fonctionnement) : le panneau « Reversements en cours de validation » de l'Administration dit que l'administrateur ne valide pas les reversements, ce qui est inexact (il donne la validation finale, étape 3) ; les libellés « validation 1, 2, 3 » de la création de comptes sont mal numérotés ; l'alerte « par undefined » ; la phrase « 10,0 % de marge brute » de la page Rentabilité.
4. **Aperçu d'un événement.** Le clic sur une fiche d'événement qui ouvre l'aperçu est prévu pour la version 3.10.92 et n'est pas encore compilé ni essayé à l'écran.
5. **Nouvelles versions.** Un bouton ou un libellé peut changer d'une version à l'autre : en cas de doute, le texte à l'écran fait foi.
