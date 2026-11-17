# Ticket Nde Biso — Guide de formation : Chef d'entreprise

Chris Kamanda · 16 novembre 2026 · application en version 3.10.92

> Ce guide forme le **Chef d'entreprise** : il pilote l'activité, **confirme les demandes de reversement (étape 1)**, configure avec l'Admin financier les trois comptes Mobile Money, fixe les objectifs et exerce, par le journal d'audit, un contre-pouvoir sur l'Administrateur. Il donne la liste des **options** (menus, boutons) et surtout les **tâches à exécuter** (CEO-01 à CEO-16) : quoi faire, quand, dans quel ordre, avec quel résultat attendu et quel piège éviter. Il contient aussi des travaux pratiques, un contrôle des connaissances (QCM corrigé), la simulation à quatre, une liste de contrôle et une attestation de fin de formation. Les captures viennent d'une instance de démonstration de la version 3.10.92 (données fictives, paiements simulés). Il se lit avec le **Guide d'utilisation du personnel 3.10.92** pour le détail de chaque écran, et fait partie d'une série de quatre guides : Administrateur, Chef d'entreprise, Responsable commercial, Admin financier.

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
| **Parcours** | Chef d'entreprise |
| **Durée conseillée** | 1 jour pour les séquences C1 à C7 (chapitre 3), plus 2 heures de socle commun (chapitre 2) et 3 heures de simulation (chapitre 4) |
| **Tâches** | CEO-01 à CEO-16 : 16 tâches, plus les 4 tâches communes TOUS-01 à TOUS-04 |
| **Prérequis** | Aucun : commencez par le socle commun |
| **Matériel** | Un accès à l'instance d'entraînement avec votre compte de Chef d'entreprise |

> **À savoir.** Les quatre personnes de la simulation doivent être **quatre personnes différentes**. La plateforme interdit qu'une même personne valide deux étapes : l'entraînement doit respecter cette règle comme le travail réel.

### 1.4 Comment est écrite une tâche

Chaque tâche porte un **code** (par exemple CEO-01) pour pouvoir la citer dans la liste de contrôle et l'attestation.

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


## 3. Parcours Chef d'entreprise

### 3.1 Fiche du parcours

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Poste** | Piloter l'activité, lancer les validations de reversement, tenir les objectifs, contrôler l'Administrateur |
| **Menus** | 6 : Tableau de bord financier · Événements en cours et passés · Analyse et objectifs · Rapports et impressions · Revenus invitations · Journal d'audit |
| **Durée** | 1 jour (7 séquences, travaux pratiques, QCM) |
| **Vous saurez** | Lire le tableau de bord financier · confirmer ou refuser une demande (étape 1) · configurer les trois comptes Mobile Money · confirmer un nouveau membre · fixer les objectifs · rapprocher les paiements en ligne · lire le journal d'audit |
| **Vous ne ferez pas** | Créer un compte du personnel (c'est l'Administrateur ; vous **confirmez** le nouveau membre) · donner la validation finale · transférer l'argent · voir les billets, les scans ou les clients |

> **Attention.** Le Chef d'entreprise n'a **pas** de menu « Tableau de bord » général : son tableau de bord est **financier**. Il ne crée pas de comptes du personnel. Les formations antérieures qui disaient le contraire sont corrigées par ce document.

### Séquence C1 — Lire le tableau de bord financier

**Options à connaître** : l'écran est une suite de **huit zones**, de haut en bas ; certaines n'apparaissent que si elles ont quelque chose à afficher.

| Zone | Contenu | Ce que vous pouvez faire |
| ----------- | -------------------------------------------- | -------------------------------------------- |
| 1 | Sommes dues aux organisateurs et partenaires | Lecture |
| 2 | Membres de l'équipe à confirmer | « Confirmer » un nouveau membre |
| 3 | À traiter par vous | « Confirmer », « Refuser », « Bon » (étape 1) |
| 4 | Comptes Mobile Money de l'entreprise | « Modifier les comptes » |
| 5 | Rapprochement des paiements en ligne | Télécharger le CSV |
| 6 | Trésorerie et comptes Mobile Money | Lecture, tableau des virements |
| 7 | Demandes de reversement | Lecture, filtres, « Bon » |
| 8 | Équipe de validation | « Réinitialiser » un autre membre |

![En-tête du tableau de bord financier](entreprise/images/guide-personnel/ceo-entete.jpg)

*L'en-tête rappelle les quatre étapes ; votre étape (1) est en foncé*

![Sommes dues](entreprise/images/guide-personnel/ceo-dues.jpg)

*Sommes dues : quatre cartes, puis une carte par événement*

| Élément | Signification |
| ---------------------- | ------------------------------------------------------------------------------ |
| **Part nette** | Ce qui revient aux organisateurs : ventes en ligne et guichet de l'administration, **commission déduite** |
| **Validée au portique** | La part des billets effectivement entrés |
| **Reversé** | Déjà payé |
| **Reste dû** | Part nette − reversé − en validation ; la ligne du dessous donne les **espèces à déposer** |
| **Barre d'un événement** | Vert reversé · jaune en validation · bleu reste dû · trait = validé au portique |
| **Bandeau jaune** | Espèces du guichet pas encore versées : à contrôler avant de confirmer |

**Tâche CEO-01 — Ouvrir la journée sur le tableau de bord financier**

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Chaque jour |
| **Où** | Tableau de bord financier |
| **Étapes** | 1. Lire l'en-tête et les cartes de la zone 1. 2. Regarder la zone 2 (membre à confirmer), puis la zone 3 (« À traiter par vous »). 3. Lire les bandeaux jaunes. |
| **Résultat attendu** | Vous connaissez les montants dus et les décisions qui vous attendent |
| **Piège** | Confondre « Part nette » (due aux organisateurs) et revenu de l'entreprise (la commission) |

### Séquence C2 — Confirmer ou refuser un reversement (étape 1)

![À traiter par vous : étape 1](entreprise/images/guide-personnel/ceo-traiter.jpg)

*La demande de reversement qui attend votre confirmation*

La carte affiche la référence (REV-2026-…), le montant, l'événement, l'organisateur, le **compte de destination** (« Vers : M-Pesa — … »), les quatre étapes avec leur état et les **points à contrôler** en jaune.

**Tâche CEO-02 — Confirmer un reversement**

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Dès qu'une carte apparaît dans « À traiter par vous » |
| **Où** | Tableau de bord financier → « À traiter par vous » |
| **Étapes** | 1. Vérifier que l'**événement est clos** (message vert sur la carte « Sommes dues »). 2. Vérifier que le **montant demandé** est inférieur ou égal au « Reste dû ». 3. Lire les alertes jaunes : espèces non déposées, coordonnées de transfert modifiées récemment. 4. Cliquer sur **« Confirmer »**. |
| **Résultat attendu** | La demande passe à « Étape 2/4 — confirmation du Responsable commercial » |
| **Piège** | Confirmer par habitude : lisez montant, événement, compte, clôture et alertes jaunes |

**Tâche CEO-03 — Refuser une demande**

Cliquer sur **« Refuser »** et saisir un **motif clair** (ex. « événement non clos », « montant supérieur au reste dû ») : il est communiqué au demandeur. *Résultat attendu :* la demande passe à « Refusée » avec son motif. *Piège :* un motif vague : l'organisateur ne saura pas quoi corriger. Une demande ne peut plus être modifiée par l'organisateur : toute correction passe par l'e-mail du service financier et par l'Admin financier.

**Tâche CEO-04 — Imprimer le bon de reversement**

Cliquer sur **« Bon »** : le bon officiel s'ouvre (montant en lettres, compte, quatre validations, cachet de statut). Le classer avec la décision.

### Séquence C3 — Les trois comptes Mobile Money

![Comptes Mobile Money](entreprise/images/guide-personnel/ceo-comptes.jpg)

*Les trois comptes Mobile Money de l'entreprise, avec leur rôle*

**Options à connaître**

| Option | Effet |
| --------------------------------------- | ------------------------------------------------------------- |
| Compte d'encaissement | Reçoit les achats en ligne (celui déclaré chez FlexPay) |
| Compte des commissions | Reçoit les commissions de Ticket Nde Biso |
| Troisième compte | Relais |
| « Modifier les comptes » | Ouvre le formulaire |
| « Enregistrer les trois comptes » | Enregistre ; un **changement** attend la seconde validation |
| « Annuler ma proposition » | L'auteur retire sa proposition |

**Tâche CEO-05 — Configurer ou modifier les comptes Mobile Money**

![Formulaire des comptes](entreprise/images/guide-personnel/ceo-momo-form.jpg)

*Le formulaire : trois numéros, trois titulaires, deux choix d'opérateur*

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | À l'installation, puis à chaque changement de numéro |
| **Où** | Tableau de bord financier → « Modifier les comptes » |
| **Étapes** | 1. Saisir pour M-Pesa, Orange Money et Airtel Money le **numéro** et le **titulaire** (ex. « Ticket Nde Biso SARL ») : trois numéros **différents**. 2. Choisir le **« Compte d'encaissement des achats en ligne »** et le **« Compte des commissions »** sur **deux opérateurs différents**. 3. Cliquer sur **« Enregistrer les trois comptes »**. 4. Pour un **changement** de comptes déjà configurés, la bannière « Modification en attente de la seconde validation » apparaît : **l'autre responsable** (Chef d'entreprise ou Admin financier, celui qui n'a pas fait la proposition) clique sur « Confirmer » ou « Refuser ». |
| **Résultat attendu** | Badge « 3 comptes configurés » |
| **Piège** | Utiliser le même opérateur pour l'encaissement et les commissions : l'argent des organisateurs et la commission se mélangent. Tant que les trois comptes ne sont pas configurés, **aucun versement n'est possible**. Afrimoney n'est plus un compte de l'entreprise depuis la 3.10.92 |

**Tâche CEO-06 — Confirmer la modification proposée par l'Admin financier**

Quand la bannière « Modification en attente de la seconde validation » concerne une proposition de l'Admin financier : relire chaque numéro et chaque titulaire avec la personne, puis **« Confirmer »** ou **« Refuser »**. Vous ne confirmez jamais votre propre proposition.

### Séquence C4 — Trésorerie, rapprochement, suivi des demandes

![Trésorerie](entreprise/images/guide-personnel/ceo-tresorerie.jpg)

*Trésorerie : encaissé, commissions à virer, dû aux organisateurs, solde attendu du compte d'encaissement*

| Carte | Signification |
| ----------------------------- | ----------------------------------------------------------------------- |
| **Encaissé** | Total des encaissements, « en ligne » et « guichet admin » |
| **Commissions à virer** | Part de TNB encore sur le compte d'encaissement ; devient « Commissions à ramener au compte 1 » si des commissions ont été virées sur des billets annulés depuis |
| **Dû aux organisateurs** | Somme restant due, « reversés » et « en validation » |
| **Solde attendu compte 1** | Encaissé − reversé − commissions virées (+ remboursements dus) : ce que le compte d'encaissement doit contenir **une fois toutes les espèces déposées** ; le « solde réel » (3.10.92) ne compte que les espèces déposées |

**Tâche CEO-07 — Rapprocher les paiements en ligne**

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Chaque semaine, et chaque jour les semaines de gros événements |
| **Où** | Tableau de bord financier → « Rapprochement des paiements en ligne » |
| **Étapes** | 1. Choisir **Du / Au**. 2. Cliquer sur **« Télécharger le rapprochement (CSV) »**. 3. Ouvrir le fichier avec un tableur. 4. Comparer chaque ligne au relevé FlexPay et à l'historique de chaque opérateur. 5. Noter les écarts : « payé sans n° FlexPay », « à rembourser », ou paiement absent du relevé. |
| **Résultat attendu** | Aucun écart non expliqué |
| **Piège** | Chercher des paiements simulés dans le fichier : ils n'y figurent jamais |

**Tâche CEO-08 — Contrôler la cohérence de la trésorerie**

Comparer le **solde réel** (espèces réellement déposées, affiché à côté du « Solde attendu compte 1 » quand des espèces restent à déposer) au relevé du compte d'encaissement. Un écart non expliqué est à signaler à l'Admin financier **le jour même**.

**Tâche CEO-09 — Suivre les demandes de reversement**

![Demandes de reversement](entreprise/images/guide-personnel/ceo-demandes.jpg)

*Toutes les demandes, avec leur suivi à quatre étapes*

Utiliser les filtres **« En validation »**, **« Payées »**, **« Refusées »**, **« Toutes »**. Au survol d'une étape : qui a validé, à quelle heure, avec quel motif. *Résultat attendu :* vous repérez une demande bloquée à une étape depuis plusieurs jours. *Piège :* laisser une demande dormir à l'étape 2 ou 3 sans relancer le responsable concerné.

### Séquence C5 — L'équipe de validation

![Équipe de validation](entreprise/images/guide-personnel/ceo-equipe.jpg)

*Un membre par rôle ; « Réinitialiser » pour un mot de passe oublié*

**Tâche CEO-10 — Confirmer un nouveau membre de l'équipe**

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Quand l'Administrateur ajoute un Chef d'entreprise, un Responsable commercial ou un Admin financier |
| **Où** | Tableau de bord financier → zone 2 « Membres de l'équipe à confirmer » |
| **Étapes** | 1. Lire « ajouté par … ». 2. **Vérifier auprès de la personne** qu'elle est bien celle attendue. 3. Cliquer sur **« Confirmer »**. |
| **Résultat attendu** | Le membre disparaît de la liste « à confirmer » et peut valider |
| **Piège** | Vous ne pouvez pas vous confirmer vous-même ; ne confirmez pas un inconnu |

**Tâche CEO-11 — Réinitialiser le mot de passe d'un autre membre**

Zone « Équipe de validation » → **« Réinitialiser »** sur le membre concerné → remettre le mot de passe provisoire **en main propre**. L'Administrateur ne peut **jamais** le faire pour un membre de l'équipe : c'est le rôle d'un autre membre. L'adresse du service financier (lien « Service financier ») est celle à laquelle les organisateurs écrivent.

### Séquence C6 — Événements, analyse et objectifs

![Événements en cours et passés](entreprise/images/guide-personnel/ceo-events.jpg)

*Deux onglets : « En cours et à venir » et « Passés »*

| Option | Détail |
| -------------------------------- | -------------------------------------------------------------------- |
| Recherche | Par événement, organisateur ou lieu |
| « En cours et à venir (n) » / « Passés (n) » | Les deux onglets |
| Fiche d'événement | Billets vendus sur la capacité, remplissage en %, état, « Reste dû » |
| États | « Dans n j » · « Passé, fin à signaler » · « Fin signalée, clôture à faire » · « Clos le … » · « Annulé le … » |

> **Nouveauté de la version suivante.** Dans la 3.10.92 en préparation, un clic sur une fiche ouvre l'**aperçu de l'événement**. Dans la 3.10.92, la fiche n'est pas cliquable.

**Tâche CEO-12 — Suivre les événements et relancer**

Chaque jour, ouvrir l'onglet **« Passés »** : un événement « Passé, fin à signaler » signifie que l'organisateur n'a pas déclaré la fin ; **relancez-le** (directement ou par le Responsable commercial) pour que l'Administrateur puisse le clore. *Piège :* sans clôture, aucun reversement n'est possible.

![Analyse et objectifs](entreprise/images/guide-personnel/ceo-analyse.jpg)

*Objectifs, réalisé et prévision de fin de période*

**Tâche CEO-13 — Fixer les objectifs du mois**

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Au début de chaque mois et de chaque trimestre |
| **Où** | Analyse et objectifs → bloc « Objectifs : mois en cours » |
| **Étapes** | 1. Choisir **Mois**, **Trimestre** ou **Année**. 2. Lire les cinq cartes : Ventes de billets, Commissions, Billets vendus, Nouveaux événements, Organisateurs actifs. 3. Saisir les objectifs (montants en dollars). 4. Cliquer sur **« Enregistrer les objectifs »**. |
| **Résultat attendu** | Chaque carte affiche un trait rouge (objectif) et un état : « Objectif atteint », « En bonne voie », « Juste en dessous » (au moins 85 %) ou « En retard » |
| **Piège** | Prendre une prévision pour une garantie : elle se recalcule à chaque vente et reste fragile tant que l'historique est court (« Historique encore court ») |

**Tâche CEO-14 — Repérer les événements à risque**

Dans le tableau « Remplissage prévu des événements à venir », le risque est **élevé** sous 30 % de remplissage prévu et **moyen** sous 60 %. Pour chaque événement à risque : demander au Responsable commercial d'appeler l'organisateur. Le « prévu le jour J » vaut les billets vendus plus la vitesse des 7 derniers jours multipliée par les jours restants, sans dépasser la jauge.

### Séquence C7 — Rapports, revenus des invitations, journal d'audit

![Rapports et impressions](entreprise/images/guide-personnel/ceo-rapports.jpg)

*Rapports du Chef d'entreprise*

**Options à connaître**

| Menu | Contenu | Particularité |
| ------------------ | ---------------------------------------------------- | ------------------------------- |
| Rapports et impressions | Bon de reversement · État des reversements · Sommes dues par événement · Trésorerie et virements · Bilan d'un événement · Analyse et objectifs | Sans les rapports liés aux scans |
| Revenus invitations | Total, revenu par jour, par événement, par créateur, export CSV ; carte « Paiement de publication » | La consultation des créateurs est tracée ; vous décidez, avec l'Administrateur, d'activer le paiement de 3 $ |
| Journal d'audit | Filtres, « Vérifier l'intégrité », « Exporter (CSV) » | Votre **contre-pouvoir** sur l'Administrateur |

**À faire à chaque début et à chaque fin de trimestre — décider du paiement de publication (3 $)**

Ouvrir **Revenus invitations** (un bandeau orange vous y envoie pendant les 15 premiers et 15 derniers jours du trimestre), lire la carte « Paiement de publication d'un événement » (désactivé tant que personne ne l'a activé), puis cliquer sur **Activer le paiement**, **Désactiver le paiement** ou **Maintenir l'état actuel**, ajouter si besoin un motif, et confirmer l'identité (mot de passe et code 2FA). *Résultat attendu :* l'état voulu est en vigueur sur le site, le bandeau disparaît et la décision apparaît dans « Décisions précédentes » et dans le journal d'audit. *Piège :* décider hors fenêtre est possible mais est signalé « hors période » dans l'historique ; l'Administrateur a le même droit : coordonnez-vous pour ne pas inverser mutuellement vos décisions.

**Tâche CEO-15 — Produire le rapport mensuel**

Réglages du haut (période, événement, devise), puis **Trésorerie et virements**, **Sommes dues par événement** et **État des reversements** du mois ; « Imprimer » puis « Enregistrer au format PDF » ; classer les trois documents. *Résultat attendu :* un dossier mensuel complet. *Piège :* le taux du franc congolais doit être renseigné pour une édition en FC.

**Tâche CEO-16 — Lire le journal d'audit chaque semaine**

![Journal d'audit](entreprise/images/guide-personnel/ceo-audit.jpg)

*Le journal d'audit vu par le Chef d'entreprise*

Filtrer les connexions inhabituelles, les changements de tarif et les réinitialisations de mots de passe ; cliquer sur **« Vérifier l'intégrité »** ; **« Exporter (CSV) »**. *Résultat attendu :* intégrité confirmée. *Piège :* ne pas le lire : c'est le seul contrôle indépendant de l'Administrateur.

### 3.2 Calendrier des tâches du Chef d'entreprise

| Quand | Tâches |
| --------------------------------- | ------------------------------------------------------------------- |
| **Chaque jour** | CEO-01 tableau de bord · CEO-02 / CEO-03 demandes de l'étape 1 · CEO-10 nouveau membre · CEO-12 événements « fin à signaler » |
| **Les jours d'événement** | Onglet « En cours » : remplissage |
| **Chaque semaine** | CEO-07 rapprochement · CEO-08 trésorerie · CEO-09 demandes bloquées · CEO-16 journal d'audit |
| **Chaque mois** | CEO-13 objectifs · CEO-14 événements à risque · CEO-15 rapport mensuel · revue de la trésorerie |
| **À l'installation ou au changement de numéro** | CEO-05 / CEO-06 comptes Mobile Money |

### 3.3 Travaux pratiques du Chef d'entreprise

| N° | Exercice | Résultat attendu |
| ------------- | ------------------------------------------------- | -------------------------------------- |
| TP-CEO-1 | Lire la carte « Sommes dues » d'un événement clos et dire : part nette, reversé, reste dû | Les trois montants sont exacts |
| TP-CEO-2 | Confirmer une demande préparée par le formateur, puis en refuser une autre avec un motif | La première passe à l'étape 2, la seconde à « Refusée » |
| TP-CEO-3 | Proposer un changement du numéro d'Airtel Money et le faire confirmer par l'Admin financier | Bannière de seconde validation, puis « 3 comptes configurés » |
| TP-CEO-4 | Confirmer un membre ajouté par l'Administrateur | Le membre disparaît de la zone 2 |
| TP-CEO-5 | Fixer les objectifs du mois et lire l'état de chaque carte | Les cinq cartes affichent un objectif |
| TP-CEO-6 | Télécharger le rapprochement de la semaine et repérer une ligne « à rembourser » | Fichier ouvert, ligne identifiée |
| TP-CEO-7 | Vérifier l'intégrité du journal d'audit | Intégrité confirmée |

### 3.4 QCM du Chef d'entreprise

| N° | Question | Réponse et explication |
| ------- | ----------------------------------------------- | ----------------------------------------------- |
| 1 | Quelle étape du circuit tenez-vous ? | L'étape 1 : confirmer ou refuser la demande |
| 2 | Que contrôlez-vous avant de confirmer ? | Événement clos, montant ≤ reste dû, alertes jaunes (espèces, coordonnées modifiées) |
| 3 | Pouvez-vous créer un compte du personnel ? | Non : seul l'Administrateur ; vous confirmez le nouveau membre |
| 4 | Pouvez-vous confirmer votre propre ajout comme membre ? | Non |
| 5 | Pourquoi l'encaissement et les commissions doivent-ils être sur deux opérateurs différents ? | Pour ne pas mélanger l'argent des organisateurs et la commission |
| 6 | Qui confirme un changement de comptes Mobile Money que vous proposez ? | L'autre responsable : l'Admin financier |
| 7 | Quel est le seuil de risque « élevé » du remplissage prévu ? | Sous 30 % (moyen sous 60 %) |
| 8 | Qui peut fixer les objectifs ? | Vous seul (l'Administrateur est en lecture) |
| 9 | Un événement est « Passé, fin à signaler » : que faites-vous ? | Relancer l'organisateur pour qu'il déclare la fin ; sans clôture, pas de reversement |
| 10 | Pourquoi lire le journal d'audit chaque semaine ? | C'est votre contre-pouvoir sur l'Administrateur |

### 3.5 Critères de réussite

- [ ] J'ai exécuté les tâches CEO-01 à CEO-16 sur l'instance d'entraînement.
- [ ] J'ai réussi les sept travaux pratiques.
- [ ] J'ai obtenu au moins 8 bonnes réponses sur 10 au QCM.
- [ ] Je sais dire ce que le Chef d'entreprise **ne fait pas** : créer un compte du personnel, donner la validation finale, transférer l'argent, voir les billets, les scans et les clients.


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

> **Vos étapes : 8 et 13.** Dans les autres étapes, observez le poste voisin : comprendre ce que fait chacun vous aide à contrôler ce qu'il vous transmet. Les codes des autres rôles (ADM, CEO, COM, FIN) renvoient aux guides correspondants de la série.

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
| **Chaque jour** | ☐ Tableau de bord ☐ Demandes de l'étape 1 ☐ Nouveau membre ☐ Événements « fin à signaler » |
| **Chaque semaine** | ☐ Rapprochement ☐ Trésorerie et solde attendu ☐ Demandes bloquées ☐ Journal d'audit |
| **Chaque mois** | ☐ Objectifs ☐ Événements à risque ☐ Rapport mensuel |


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
| CEO-01 à CEO-16 | 16 | Chapitre 3 |

**Total : 20 tâches.**


## Annexe F — Limites connues et corrections apportées aux anciennes formations

1. **Instance d'entraînement.** Les captures viennent d'une instance de démonstration (données fictives, paiements simulés). Les zones « Remboursements aux clients » et « Coordonnées de transfert à vérifier » ne sont pas photographiées. Aucune validation avec de l'argent réel n'a été faite : FlexPay, SMS, e-mail, MySQL et l'hébergeur n'ont pas été essayés en conditions réelles.
2. **Corrections par rapport aux fascicules de formation précédents.** Pour le Chef d'entreprise : pas de tableau de bord de supervision général, pas de création de comptes du personnel (l'Administrateur crée, le Chef confirme). Pour le Responsable commercial : pas de liste d'organisateurs, pas de menu « Finance (reversements) » (c'est celui de l'Administrateur ; le sien se nomme « Tableau de bord financier »), région = étiquette seulement. Ce document remplace ces passages.
3. **Textes de l'interface à corriger** (sans conséquence sur le fonctionnement) : le panneau « Reversements en cours de validation » de l'Administration dit que l'administrateur ne valide pas les reversements, ce qui est inexact (il donne la validation finale, étape 3) ; les libellés « validation 1, 2, 3 » de la création de comptes sont mal numérotés ; l'alerte « par undefined » ; la phrase « 10,0 % de marge brute » de la page Rentabilité.
4. **Aperçu d'un événement.** Le clic sur une fiche d'événement qui ouvre l'aperçu est prévu pour la version 3.10.92 et n'est pas encore compilé ni essayé à l'écran.
5. **Nouvelles versions.** Un bouton ou un libellé peut changer d'une version à l'autre : en cas de doute, le texte à l'écran fait foi.
