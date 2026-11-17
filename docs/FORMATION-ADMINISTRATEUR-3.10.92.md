# Ticket Nde Biso — Guide de formation : Administrateur

Chris Kamanda · 16 novembre 2026 · application en version 3.10.92

> Ce guide forme l'**Administrateur** de la plateforme : le gardien des comptes, des organisateurs, des événements, des tarifs, de la sécurité et des sauvegardes, qui déclare un événement clos et donne la **validation finale** des reversements (étape 3). Il donne la liste des **options** (menus, boutons) et surtout les **tâches à exécuter** (ADM-01 à ADM-28) : quoi faire, quand, dans quel ordre, avec quel résultat attendu et quel piège éviter. Il contient aussi des travaux pratiques, un contrôle des connaissances (QCM corrigé), la simulation à quatre, une liste de contrôle et une attestation de fin de formation. Les captures viennent d'une instance de démonstration de la version 3.10.92 (données fictives, paiements simulés). Il se lit avec le **Guide d'utilisation du personnel 3.10.92** pour le détail de chaque écran, et fait partie d'une série de quatre guides : Administrateur, Chef d'entreprise, Responsable commercial, Admin financier.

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
| **Parcours** | Administrateur |
| **Durée conseillée** | 2 jours pour les séquences A1 à A8 (chapitre 3), plus 2 heures de socle commun (chapitre 2) et 3 heures de simulation (chapitre 4) |
| **Tâches** | ADM-01 à ADM-28 : 28 tâches, plus les 4 tâches communes TOUS-01 à TOUS-04 |
| **Prérequis** | Aucun : commencez par le socle commun |
| **Matériel** | Un accès à l'instance d'entraînement avec votre compte de Administrateur |

> **À savoir.** Les quatre personnes de la simulation doivent être **quatre personnes différentes**. La plateforme interdit qu'une même personne valide deux étapes : l'entraînement doit respecter cette règle comme le travail réel.

### 1.4 Comment est écrite une tâche

Chaque tâche porte un **code** (par exemple ADM-01) pour pouvoir la citer dans la liste de contrôle et l'attestation.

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


## 3. Parcours Administrateur

### 3.1 Fiche du parcours

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Poste** | Gardien de la plateforme : comptes, organisateurs, événements, tarifs, sécurité, sauvegardes |
| **Menus** | 17 |
| **Durée** | 2 jours (8 séquences, travaux pratiques, QCM) |
| **Vous saurez** | Ouvrir et gérer les comptes · valider les organisateurs · créer et clôturer les événements · contrôler les entrées · donner la validation finale · vérifier les identités · régler les tarifs et le contrat · sauvegarder et restaurer |
| **Vous ne ferez pas** | Transférer de l'argent · fixer les objectifs · réinitialiser un membre de l'équipe de validation · modifier le journal d'audit |

### Séquence A1 — Prendre ses repères : tableau de bord, analyse, rentabilité

**Options à connaître**

| Option | À quoi elle sert |
| ---------------------------- | ------------------------------------------------------------------------ |
| Sélecteur d'événement | Limiter les chiffres à un seul événement |
| 7 j · 30 j · 90 j · 12 mois | Choisir la période |
| Bandeau « À traiter » | La liste de vos décisions en attente |
| Alertes importantes | Lignes rouges ou jaunes avec un bouton d'action (« Valider », « Suivre ») |
| Cartes de chiffres | Recettes, commission, billets, remplissage, entrées au portique, ventes en ligne, somme reversable |
| Graphiques | Recettes par jour, meilleurs événements, entrées par heure, ventes par canal |
| Analyse et objectifs (lecture) | Réalisé, prévu et objectif ; vous ne pouvez pas modifier les objectifs |
| Rentabilité | Rappel du modèle économique : commission, part reversée, fraude |

![Le tableau de bord de l'Administrateur](entreprise/images/guide-personnel/adm-tableau.jpg)

*Tableau de bord : bandeau « À traiter », alertes, indicateurs, graphiques*

**Tâche ADM-01 — Ouvrir la journée par le bandeau « À traiter »**

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Chaque matin, et en fin de journée |
| **Où** | Tableau de bord → bandeau « À traiter » et « Alertes importantes » |
| **Étapes** | 1. Lire le bandeau : organisateurs à valider, coordonnées à vérifier, reversements en validation, messages, paiements à rembourser. 2. Pour chaque ligne, cliquer sur le lien « Administration » ou sur le bouton de l'alerte. 3. Traiter dans cet ordre : validation finale en attente, événements à clôturer, organisateurs, messages. |
| **Résultat attendu** | Le bandeau affiche « Rien n'attend de décision » |
| **Piège** | Laisser traîner une validation finale : l'organisateur attend son argent et la demande reste bloquée à l'étape 3 |

**Tâche ADM-02 — Lire les indicateurs sans se tromper**

Choisir la période, puis l'événement. Lire **la commission** et la **part reversable**, pas seulement les recettes brutes. Un tableau à zéro après un essai est normal : les paiements simulés ne comptent jamais.

*Résultat attendu :* vous savez dire, pour la période, les recettes, la commission, les billets vendus et le remplissage. *Piège :* piloter avec les recettes brutes : la part de l'organisateur n'est pas un revenu de l'entreprise.

### Séquence A2 — Ouvrir et gérer les comptes

**Options à connaître** (menu « Administration » → Comptes du personnel, Clients)

| Option | Effet |
| ------------------------------------------ | ---------------------------------------------------------- |
| Créer un compte du personnel | Nom, identifiant, téléphone, rôle, e-mail, région (Responsable commercial) ; mot de passe provisoire affiché une seule fois |
| Ouvrir un compte organisateur ou partenaire | Seul l'Administrateur le peut, en rendez-vous, documents vérifiés cochés |
| Rôle (liste) | Changer le rôle : toujours le **rôle minimal** |
| « Réinitialiser » | Nouveau mot de passe provisoire |
| « Désactiver » / « Réactiver » | Bloquer ou rendre l'accès |
| « Débloquer » | Lever le verrouillage après trop d'échecs |
| Double authentification : réinitialiser | Téléphone perdu |
| Clients : désactiver, mot de passe oublié, droit à l'effacement | Assistance aux clients inscrits |

![Comptes du personnel](entreprise/images/guide-personnel/adm-panel-personnel.jpg)

*Création et gestion des comptes du personnel et des organisateurs*

**Tâche ADM-03 — Créer un compte du personnel**

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | À chaque arrivée d'un collègue |
| **Où** | Administration → « Créer un compte du personnel » |
| **Étapes** | 1. Saisir nom complet, identifiant (ex. agent.porteA), téléphone, e-mail. 2. Choisir le **rôle** : Agent de contrôle, Responsable commercial, Chef d'entreprise ou Admin financier. 3. Renseigner la région pour un Responsable commercial. 4. Cliquer sur **« Créer le compte »**. 5. Noter le mot de passe provisoire affiché, le remettre **en main propre**, puis cliquer sur « J'ai noté ». |
| **Résultat attendu** | Le compte apparaît dans la liste ; pour un Chef d'entreprise, un Responsable commercial ou un Admin financier, il est **« à confirmer »** |
| **Piège** | Croire que le nouveau membre peut valider : il ne le peut pas tant qu'**un autre membre de l'équipe** ne l'a pas confirmé |

**Tâche ADM-04 — Compléter l'équipe de validation**

L'équipe doit compter **un membre de chaque rôle** (Chef d'entreprise, Responsable commercial, Admin financier). Sinon un message « Configuration incomplète » s'affiche et aucun reversement n'est possible. Si l'Admin financier veut lancer une demande pour un organisateur, il faut **un second Admin financier** pour payer.

*Résultat attendu :* le message « Équipe incomplète » disparaît. *Piège :* vouloir réinitialiser le mot de passe d'un membre de l'équipe de validation : c'est le rôle d'un **autre membre**, jamais le vôtre.

**Tâche ADM-05 — Ouvrir un compte organisateur**

1. Recevoir l'organisateur **en rendez-vous** et voir les **originaux** : identification nationale, statuts ou attestation de la structure, justificatif.
2. Saisir la structure ou le nom d'artiste, le type de compte, cocher les **documents vérifiés** (la création est refusée si aucun n'est coché) et ajouter une note (ex. numéro de RCCM).
3. Cocher « À la 1re connexion : accepter le contrat et l'accord de partenariat, puis saisir ses coordonnées de transfert ».
4. Créer le compte et remettre le mot de passe provisoire en main propre.

*Résultat attendu :* l'organisateur figure dans la section « Organisateurs ». *Piège :* ouvrir un compte sans avoir vu les originaux.

**Tâche ADM-06 — Gérer un départ ou un incident de compte**

| Situation | Geste |
| --------------------------------- | ------------------------------------------------------------------- |
| Un collègue quitte l'entreprise | « Désactiver » le compte **le jour même** |
| Compte verrouillé après des échecs | « Débloquer » |
| Mot de passe oublié | « Réinitialiser », puis remise en main propre |
| Téléphone perdu | Réinitialiser la double authentification |
| Client qui a oublié son mot de passe | **D'abord vérifier l'identité** : rappeler vous-même le numéro connu et faire confirmer une commande récente ; puis générer le mot de passe provisoire |
| Demande d'effacement d'un client | « Droit à l'effacement » : irréversible, les montants restent pour la comptabilité |

### Séquence A3 — Organisateurs, formules, contrat

**Options à connaître** (Administration → Organisateurs, Événements des organisateurs, Tarifs et contact, Contrat et partenariat)

| Option | Effet |
| ------------------------------------ | ---------------------------------------------------------------- |
| « Valider » | Valide le compte ; ses événements préparés sont publiés |
| « Suspendre » | Retire l'organisateur de la vente ; motif obligatoire |
| « Remettre en attente » | Remet le compte en attente |
| « Marquer vérifié » | Après avoir vous-même contrôlé un numéro ou une adresse |
| Formule | Billetterie en ligne 8 % · Concerts 12 % · Concerts Pro 22 % |
| « Retirer de la vente » / « Remettre en vente » | Retirer un événement (motif obligatoire) ou le remettre (compte validé) |
| Niveaux de partenariat | Bronze 8 % · Argent 7 % · Or 5 % |
| « Publier la nouvelle version » (contrat) | Chaque organisateur devra relire et accepter à sa prochaine connexion |

![Organisateurs](entreprise/images/guide-personnel/adm-ctrl-orga.jpg)

*Les organisateurs : statut, formule, contrat, coordonnées de transfert*

**Tâche ADM-07 — Valider un organisateur et lui attribuer sa formule**

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | À chaque nouvel organisateur « en attente » |
| **Où** | Administration → Organisateurs |
| **Étapes** | 1. Relire le type d'événements demandé et les documents vérifiés. 2. Choisir la **formule** dans la liste déroulante selon le type d'événements. 3. Cliquer sur **« Valider »**. |
| **Résultat attendu** | Statut « Validé » ; ses événements préparés sont publiés automatiquement |
| **Piège** | Changer la formule en croyant modifier un événement déjà publié : elle ne s'applique qu'aux **prochains** événements ; pour un événement existant, passez par « Événements des organisateurs » |

**Tâche ADM-08 — Suspendre un organisateur ou retirer un événement de la vente**

1. Cliquer sur **« Suspendre »** (compte) ou **« Retirer de la vente »** (événement).
2. Saisir un **motif** clair : il est affiché à l'organisateur.
3. Prévenir le Responsable commercial s'il suit cet organisateur.

*Résultat attendu :* l'événement disparaît de la billetterie publique. *Piège :* « Remettre en vente » est impossible tant que le compte n'est pas validé.

**Tâche ADM-09 — Régler les tarifs**

![Tarifs et contact](entreprise/images/guide-personnel/adm-ctrl-tarifs.jpg)

*Coordonnées publiques, formules, reversements avant l'événement, invitations et publication*

| Valeur par défaut en 3.10.92 | Où la modifier |
| -------------------------------------------------------------------- | -------------------------------- |
| Invitation numérique : 0,60 $ (entre 0,05 et 50 $) | Administration → Tarifs et contact |
| Publication d'un événement : 3 $, une seule fois (0 = gratuit) | idem |
| Formules : 8 % · 12 % · 22 % ; partenaires 8 / 7 / 5 % | idem |
| Part reversable avant l'événement : 50 % (tous les organisateurs, 3.10.92) | idem |

Cliquer sur **« Enregistrer »** : les tarifs sont visibles tout de suite sur le site.

*Résultat attendu :* le nouveau tarif s'affiche sur le site public. *Piège :* changer un tarif en pleine vente sans prévenir : il ne s'applique qu'aux **commandes futures**, les commandes déjà passées gardent leur prix. Chaque changement est journalisé.

**Tâche ADM-10 — Publier une nouvelle version du contrat**

Modifier le texte du contrat ou de l'accord (Markdown), compléter les passages entre crochets (dénomination, RCCM, adresse), **faire relire par un avocat inscrit au barreau en RDC**, puis cliquer sur **« Publier la nouvelle version »**. *Résultat attendu :* chaque organisateur voit la nouvelle version à sa prochaine connexion et doit l'accepter. *Piège :* publier sans relecture juridique, ou oublier de mettre l'article 6.1 en cohérence avec les formules.

### Séquence A4 — Créer des événements, vendre, produire des plages, offrir des invitations

**Options à connaître**

| Option | Effet |
| ------------------------------ | ---------------------------------------------------------------------- |
| « Créer Événement » | Pour vous ou **au nom d'un organisateur** |
| « Modifier » | Titre, lieu, date, photos, présentation |
| « ● En vente en ligne — fermer » | Ferme l'achat en ligne sans toucher au reste |
| « Vendre des billets » | Vente au guichet de l'administration (l'argent encaissé en espèces est à déposer) |
| « Générer une Plage de Billets » | Lot numéroté pour un revendeur ou un guichet |
| Contrôle hors ligne | Un portique par lot ; désactivé par défaut |
| « Clôturer » / « Rouvrir » | Ferme la vente et retire l'événement des portiques |
| « Annuler l'événement » | Irréversible ; saisie du code de l'événement |
| « Créer les invitations » | Billets gratuits et nominatifs ; une place consommée |

![Événements & Vente](entreprise/images/guide-personnel/adm-evenements.jpg)

*La liste des événements : statut, capacité, catégories et actions*

> **Nouveauté de la version suivante.** Dans la 3.10.92, les fiches de la liste « Événements en cours et passés » (Chef d'entreprise, Responsable commercial, Admin financier) ne sont pas cliquables. Dans la version 3.10.92 en préparation, un clic sur une fiche ouvre l'**aperçu de l'événement** : photo, date, lieu, organisateur, présentation, tarifs, remplissage, ventes, reversé et reste dû. Cette formation décrit la 3.10.92 ; l'aperçu sera ajouté au guide à la prochaine mise à jour.

**Tâche ADM-11 — Créer et publier un événement pour un organisateur**

![Créer un nouvel événement](entreprise/images/guide-personnel/adm-modal-creer.jpg)

*La fenêtre « Créer un Nouvel Événement »*

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Quand un organisateur vous demande de créer son événement |
| **Où** | Événements & Vente → « Créer Événement » |
| **Étapes** | 1. Titre. 2. **Organisateur responsable** (créer d'abord son compte s'il n'existe pas). 3. Catégorie, date et heure, lieu, ville. 4. Présentation et photo (paysage 16/9). 5. Cocher « Mettre en vente en ligne ». 6. Choisir « Payant » ou « Free » et le droit aux invitations. 7. Prix et places pour Standard, VIP, VVIP. 8. **« Publier l'événement »**. |
| **Résultat attendu** | La carte de l'événement apparaît avec son code (ex. EVT-2026-06) |
| **Piège** | Changer une date en pleine vente sans prévenir les acheteurs. **Depuis la 3.10.92**, avec des billets vendus, l'organisateur reporte de 365 jours au plus et 3 fois au plus (vous pouvez déroger, motif et acheteurs prévenus) ; il ne peut ni avancer la date ni la modifier une fois l'événement clos ou annulé |

**Tâche ADM-12 — Vendre des billets au guichet de l'administration**

1. Cliquer sur **« Vendre des billets »** sur la carte de l'événement.
2. Choisir la catégorie et la quantité, encaisser, remettre les billets.
3. **Noter les espèces encaissées** : elles devront être déposées sur le compte d'encaissement (tâche FIN-03).

*Résultat attendu :* les billets sont émis et comptés dans les ventes « Guichet admin ». *Piège :* oublier que l'argent liquide bloque ensuite le reversement tant qu'il n'est pas déposé.

**Tâche ADM-13 — Générer une plage de billets pour un revendeur**

![Générer une plage de billets](entreprise/images/guide-personnel/adm-modal-plage.jpg)

*La fenêtre « Générer une Plage de Billets (Lot de Places Vendues) »*

1. Menu « Plages » → **« + Nouvelle Plage de Billets »**.
2. Choisir l'événement et la catégorie ; vérifier la capacité restante.
3. Donner une désignation au lot, choisir « Par quantité » ou « De N° à N° », saisir le prix unitaire, le point de vente et le téléphone du guichet.
4. Valider, puis **« Imprimer Planche »**.

*Résultat attendu :* chaque billet a un code d'entrée aléatoire ; la plage compte comme **places vendues** dès sa génération. *Piège :* générer plus de billets que la capacité restante.

**Tâche ADM-14 — Offrir des invitations**

Menu « Invitations offertes » : choisir un modèle de carte, saisir le message, ajouter les invités (une ligne « Nom ; téléphone ; places »), puis **« Créer les invitations »**. Copier le lien ou l'envoyer par WhatsApp ; « Annuler l'invitation » rend la place.

*Résultat attendu :* chaque invité reçoit un lien. *Piège :* dépasser le plafond d'invitations (10 % de la capacité par défaut) ; une invitation vaut une personne, une entrée.

**Tâche ADM-15 — Annuler un événement (cas grave)**

1. Cliquer sur **« Annuler l'événement »**.
2. Saisir le **motif** (communiqué aux acheteurs).
3. Saisir le **code de l'événement** pour confirmer.

*Résultat attendu :* tous les billets sont annulés, la vente est fermée, les commandes passent « à rembourser » et les acheteurs reçoivent un SMS. *Piège :* l'action est **irréversible** ; prévenir ensuite l'Admin financier, qui rembourse (tâche FIN-10).

### Séquence A5 — Le jour de l'événement : ventes en ligne, portique, billets, journal des scans

**Options à connaître**

| Menu | Option | Effet |
| ------------- | ---------------------------------------------------- | ----------------------------------- |
| Ventes en ligne | Filtres, « Vérifier le paiement » | Interroger FlexPay pour une commande « en attente » |
| Portique (scan) | Porte d'accès, événement contrôlé, caméra ou code, « Valider » | Contrôler une entrée |
| Billets | « Gérer · QR & WhatsApp », Bloquer / Réactiver, « Exporter CSV Participants » | Retrouver, bloquer ou renvoyer un billet |
| Journal des scans | Filtres Autorisés · Doublon · Liste noire · Inconnus | Savoir qui est entré, quand, par quelle porte |

![Ventes en ligne](entreprise/images/guide-personnel/adm-ventes.jpg)

*Les commandes en ligne : référence, client, événement, billets, montant, statut*

**Tâche ADM-16 — Régler une commande « en attente »**

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Une commande reste « en attente » (la réponse de la passerelle n'est pas arrivée) |
| **Où** | Ventes en ligne |
| **Étapes** | 1. Filtrer sur « en attente de paiement ». 2. Cliquer sur **« Vérifier le paiement »**. |
| **Résultat attendu** | Paiement confirmé : les billets sont émis. Sinon : « Paiement toujours non confirmé par la passerelle » |
| **Piège** | Émettre un billet à la main pour une commande non confirmée. Si l'argent est reçu sans place disponible, la commande va dans « Remboursements aux clients » |

**Tâche ADM-17 — Contrôler une entrée au portique**

![Le portique de contrôle](entreprise/images/guide-personnel/adm-portique.jpg)

*Le visuel de contrôle : porte d'accès, événement contrôlé, caméra, champ de code, résultat*

1. Choisir la **Porte d'accès** et l'**Événement contrôlé**.
2. Présenter le QR code devant la caméra, ou saisir le code puis **« Valider »**.
3. Lire le résultat : **ACCÈS VALIDE & AUTORISÉ** (vert), **REFUS : DOUBLON DÉTECTÉ**, **REFUS : BILLET SUR LISTE NOIRE**, ou billet inconnu.

*Résultat attendu :* une entrée par billet. *Piège :* le scan hors ligne n'est possible que si l'événement l'autorise ; après synchronisation, le serveur peut refuser des scans.

**Tâche ADM-18 — Bloquer un billet frauduleux**

![Répertoire des billets](entreprise/images/guide-personnel/adm-billets.jpg)

*Le répertoire des billets émis*

Retrouver le billet par son code ou le nom, cliquer sur **Bloquer** en saisissant le motif : le billet est refusé à toutes les portes. **Réactiver** le rend valide. *Piège :* l'export CSV des participants contient des données personnelles : ne le partagez pas.

**Tâche ADM-19 — Lire le journal des scans**

![Journal des scans](entreprise/images/guide-personnel/adm-journal.jpg)

*Heure, code, titulaire, porte, agent, résultat et motif*

Filtrer par résultat (**Refusés**, **Inconnus**), repérer les doublons répétés, les billets inconnus (contrefaçons) et les scans hors ligne refusés. **À faire avant chaque validation finale d'un reversement** : les entrées doivent correspondre aux ventes.

### Séquence A6 — L'argent : clôture, validation finale, reversements, rapports

**Options à connaître**

| Option | Effet |
| --------------------------- | ------------------------------------------------------------------------- |
| « Déclarer l'événement clos » | Ferme la vente et le portique ; ouvre les reversements |
| « Validation finale » | Étape 3 ; fait passer la demande à l'Admin financier |
| « Refuser » | Rejette avec motif, communiqué au demandeur |
| « Bon » | Imprime le bon de reversement |
| Menu « Reversements » | Suivi en lecture ; « Demander une modification » = demande écrite à l'Admin financier |
| Rapports et impressions | Bon, État des reversements, Sommes dues, Trésorerie, Bilan d'un événement, Répartition des portiques, Journal des accès |

![Sommes dues aux organisateurs et partenaires](entreprise/images/guide-personnel/adm-fin-dues.jpg)

*« Sommes dues » : part nette, validée au portique, reversée, reste dû, par événement*

**Tâche ADM-20 — Déclarer un événement clos**

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Après l'événement, dès que l'organisateur a signalé sa fin |
| **Où** | Finance (reversements) → carte de l'événement |
| **Étapes** | 1. Vérifier que l'événement est terminé et que le message indique « Fin signalée, clôture à faire ». 2. Cliquer sur **« Déclarer l'événement clos »**. 3. Confirmer. |
| **Résultat attendu** | « Clos le … : reversement possible » ; la vente et le portique sont fermés |
| **Piège** | Clôturer trop tôt : l'événement n'apparaît plus aux portiques. **Depuis la 3.10.92**, la date d'un événement clos, annulé ou dont la fin est signalée ne peut plus être modifiée (même par l'Administrateur) |

**Tâche ADM-21 — Donner la validation finale d'un reversement (étape 3)**

![À traiter par vous : validation finale](entreprise/images/guide-personnel/adm-fin-traiter.jpg)

*« À traiter par vous » : la demande est arrivée à l'étape 3*

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Chaque jour, dès qu'une carte « À traiter par vous » apparaît |
| **Où** | Finance (reversements) → « À traiter par vous » |
| **Étapes** | 1. Ouvrir la demande et lire montant, événement, compte de destination et **les deux confirmations** déjà données. 2. Ouvrir le **journal des scans** de l'événement (tâche ADM-19) : les entrées doivent correspondre aux ventes. 3. Cliquer sur **« Validation finale »**, ou sur **« Refuser »** avec un motif. 4. Au besoin, cliquer sur **« Bon »** pour imprimer. |
| **Résultat attendu** | La demande passe à « Étape 4/4 — transfert par l'Admin financier » |
| **Piège** | Valider « par habitude » sans lire : c'est votre dernier contrôle avant que l'argent parte |

**Tâche ADM-22 — Produire un rapport**

![Rapports et impressions](entreprise/images/guide-personnel/adm-rapports.jpg)

*Le menu Rapports et impressions*

1. Choisir la période (Du / Au), l'événement et la devise ($, FC, ou les deux ; le taux CDF doit être renseigné).
2. Cliquer sur le rapport voulu : il s'ouvre dans une nouvelle fenêtre.
3. Choisir « Imprimer » puis « Enregistrer au format PDF ».

| Besoin | Rapport |
| --------------------------------------------- | ------------------------------------------------------- |
| Préparer le paiement d'un organisateur | Bon de reversement |
| Justifier la période | Trésorerie et virements |
| Faire le bilan avec un organisateur | Bilan d'un événement |
| Remettre les portiques aux agents | Répartition des portiques |
| Enquêter sur des refus | Journal des accès (« Seulement les refus et anomalies ») |

### Séquence A7 — Confiance et conformité : KYC, audit, revenus, messages, archives

**Options à connaître**

| Menu | Option | Effet |
| ------------------ | --------------------------------------------------- | ------------------------------- |
| KYC des hôtes | « Voir (tracé) », valider (3 attestations), refuser (motif), « Retirer la validation » | Contrôle d'identité d'un hôte d'invitations |
| Journal d'audit | Filtres, « Vérifier l'intégrité », « Exporter (CSV) » | Historique chaîné et non modifiable |
| Revenus invitations | Par événement / par créateur, export CSV ; carte « Paiement de publication » (activer ou désactiver les 3 $, début et fin de trimestre) | Ce que rapportent les invitations payantes ; décision partagée avec le Chef d'entreprise |
| Messages | « Marquer comme traité » | Répondre au formulaire « Nous contacter » |
| Archives | « Archiver… », « Restaurer » | Alléger la base |

**Tâche ADM-23 — Traiter un dossier KYC**

![Vérification d'identité (KYC)](entreprise/images/guide-personnel/adm-kyc.jpg)

*Le dossier d'un hôte : informations, images de la pièce, signaux de revue, décision*

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Chaque jour (un dossier en attente depuis 2 jours ou plus est signalé) |
| **Où** | KYC des hôtes |
| **Étapes** | 1. Lire les **signaux de revue** : nom différent, pièce déjà utilisée par un autre compte, attente prolongée. 2. Cliquer sur **« Voir (tracé) »** : recto, verso et selfie. 3. **Valider** en attestant les trois contrôles (infos conformes à la pièce ; pièce lisible, valide, non falsifiée ; selfie conforme). 4. Ou **refuser** avec un **motif type** ou un motif écrit (obligatoire). |
| **Résultat attendu** | L'hôte reçoit un SMS ; s'il est validé, il peut créer ses événements et commander des invitations |
| **Piège** | Approuver sans lire la pièce : fraude à l'identité. Ne conservez et ne partagez aucune pièce en dehors de la plateforme |

**Tâche ADM-24 — Lire le journal d'audit chaque semaine**

![Journal d'audit](entreprise/images/guide-personnel/adm-audit.jpg)

*Le journal d'audit : historique chaîné et non modifiable*

1. Filtrer par rôle et par action : connexions inhabituelles, changements de tarif, réinitialisations.
2. Cliquer sur **« Vérifier l'intégrité »** : le résultat indique si une ligne a été modifiée, supprimée ou ajoutée hors du logiciel.
3. Cliquer sur **« Exporter (CSV) »** et ranger la copie.

*Résultat attendu :* intégrité confirmée. *Piège :* restaurer une sauvegarde sans exporter le journal d'abord : traçabilité perdue.

**Tâche ADM-25 — Répondre aux messages et archiver**

Administration → **Messages** : lire, répondre par téléphone, WhatsApp ou e-mail, puis **« Marquer comme traité »**. Administration → **Archives** : archiver les événements terminés depuis plus de **30 jours**, sans paiement en cours et au solde reversé ; « Restaurer » les remet dans la base. Le menu Archives n'apparaît que si le module de sauvegarde est configuré.

### Séquence A8 — La plateforme : personnalisation, paramètres, sauvegardes

**Options à connaître**

| Zone | Option | Effet |
| ---------------------- | ---------------------------------------------- | -------------------------------- |
| Personnalisation | Logo, nom, sigle, titres, compteur de visiteurs, « Ils nous font confiance » | Image du site, des rapports et des bons |
| Paramètres | Commission par défaut, remise maximale, invitations gratuites (10 %), taux CDF, noms des portiques, double authentification obligatoire, conservation des données (0 ou 6 à 120 mois), codes promotionnels | Règles générales |
| Service financier | Adresse e-mail du service financier | Indiquée aux organisateurs pour leurs demandes de correction |
| Sauvegardes | « Sauvegarder maintenant », planification, « Télécharger une copie complète », « Restaurer », « Importer un fichier de sauvegarde… » | Protéger les données |

![Paramètres](entreprise/images/guide-personnel/adm-panel-parametres.jpg)

*Paramètres généraux, sécurité et codes promotionnels*

**Tâche ADM-26 — Régler les paramètres et imposer la double authentification**

Renseigner le **taux de change** (« à confirmer » tant qu'il n'est pas saisi), les noms des portiques (un par ligne : Porte A, Porte B…), cocher **« Double authentification obligatoire »**, régler la durée de conservation des données, puis **« Enregistrer les paramètres »**. *Résultat attendu :* les réglages sont appliqués et journalisés. *Piège :* oublier le taux CDF : les rapports en francs congolais sont alors impossibles.

**Tâche ADM-27 — Sauvegarder et garder une copie hors du serveur**

![Sauvegardes](entreprise/images/guide-personnel/adm-sauvegardes.jpg)

*Sauvegardes automatiques et manuelles*

| Rubrique | Contenu |
| --------------------- | ------------------------------------------------------------------------------- |
| **Quand** | Planification : **toutes les 6 heures pendant les ventes** ; copie complète chaque semaine |
| **Où** | Administration → Sauvegardes |
| **Étapes** | 1. Régler la planification et le nombre de sauvegardes gardées. 2. Cliquer sur **« Sauvegarder maintenant »** avant toute opération sensible. 3. Cliquer sur **« Télécharger une copie complète »** (mot de passe et code de double authentification demandés). 4. Ranger la copie **hors du serveur** (ordinateur, clé USB, cloud). 5. Garder une copie à part de la clé `TNB_DATA_KEY`. |
| **Résultat attendu** | État « Dernière sauvegarde » récente ; fichiers chiffrés |
| **Piège** | Les fichiers chiffrés sont illisibles sans la clé : sans copie de la clé, la sauvegarde est inutilisable |

**Tâche ADM-28 — Restaurer une sauvegarde (en dernier recours)**

1. **Exporter le journal d'audit** et **prévenir le Chef d'entreprise**.
2. Cliquer sur **« Restaurer »** sur la sauvegarde choisie : une sauvegarde de sécurité de l'état actuel est faite juste avant.
3. Contrôler les données restaurées.

*Piège :* la restauration **remplace toutes les données** ; les billets vendus et les scans faits depuis la sauvegarde sont perdus.

### 3.2 Calendrier des tâches de l'Administrateur

| Quand | Tâches |
| -------------------------- | -------------------------------------------------------------------------- |
| **Chaque jour** | ADM-01 bandeau « À traiter » · ADM-07 organisateurs en attente · ADM-23 dossiers KYC · ADM-25 messages · ADM-20 événements à clôturer · ADM-21 validations finales |
| **Les jours d'événement** | ADM-17 portique · ADM-19 journal des scans en direct · ADM-16 commandes « en attente » |
| **Chaque semaine** | ADM-24 journal d'audit et intégrité · ADM-27 copie complète hors du serveur |
| **Chaque mois** | Revoir les comptes du personnel (ADM-06) · revoir les tarifs (ADM-09) · archiver les anciens événements (ADM-25) · revoir les rôles |
| **À chaque arrivée ou départ** | ADM-03 créer · ADM-04 compléter l'équipe · ADM-06 désactiver le jour même |
| **En cas d'incident** | ADM-15 annulation · ADM-18 blocage d'un billet · ADM-28 restauration |

### 3.3 Travaux pratiques de l'Administrateur

| N° | Exercice | Résultat attendu |
| ------------ | ---------------------------------------------- | ------------------------------------------ |
| TP-ADM-1 | Créer un compte « Admin financier » de test, le remettre « en main propre » (jeu de rôle), constater le statut « à confirmer » | Le compte est visible en « à confirmer » |
| TP-ADM-2 | Ouvrir un organisateur de test avec un document coché, le valider avec la formule « Concerts » | Statut « Validé », taux 12 % |
| TP-ADM-3 | Créer un événement pour cet organisateur (Standard, VIP, VVIP), puis générer une plage de 20 billets VIP | Plage créée, planche imprimable |
| TP-ADM-4 | Scanner un billet valide, puis le même billet une seconde fois, puis un code inventé | Valide, Doublon, Inconnu ; retrouver les trois lignes dans le journal des scans |
| TP-ADM-5 | Déclarer l'événement clos, puis donner la validation finale d'une demande préparée par le formateur | Statut « Étape 4/4 » |
| TP-ADM-6 | Vérifier l'intégrité du journal d'audit et exporter le CSV | Intégrité confirmée, fichier téléchargé |
| TP-ADM-7 | Faire une sauvegarde manuelle et télécharger la copie complète | « Dernière sauvegarde » à l'heure actuelle |

### 3.4 QCM de l'Administrateur

| N° | Question | Réponse et explication |
| ------- | ----------------------------------------------- | ----------------------------------------------- |
| 1 | Qui déclare un événement clos ? | L'Administrateur ; l'organisateur n'a fait que signaler la fin |
| 2 | Que faire avant de donner la validation finale ? | Lire montant, compte, deux confirmations et consulter le journal des scans de l'événement |
| 3 | Un organisateur change de formule : à quels événements s'applique-t-elle ? | Aux prochains seulement ; pour un événement publié, changer dans « Événements des organisateurs » |
| 4 | Pouvez-vous réinitialiser le mot de passe de l'Admin financier ? | Non : c'est le rôle d'un autre membre de l'équipe de validation |
| 5 | Une commande est « en attente » : que faites-vous ? | « Vérifier le paiement » ; jamais d'émission manuelle |
| 6 | Que faut-il faire avant « Restaurer » une sauvegarde ? | Exporter le journal d'audit et prévenir le Chef d'entreprise |
| 7 | Un collègue quitte l'entreprise : que faites-vous ? | Désactiver son compte le jour même |
| 8 | Que perd-on en annulant un événement ? | Tous les billets sont annulés (irréversible) ; les acheteurs sont à rembourser par l'Admin financier |
| 9 | Les nouveaux tarifs s'appliquent-ils aux commandes déjà passées ? | Non, seulement aux commandes futures |
| 10 | Pourquoi consulter un dossier KYC avec « Voir (tracé) » ? | Chaque consultation est enregistrée dans le journal d'audit |

### 3.5 Critères de réussite

- [ ] J'ai exécuté les tâches ADM-01 à ADM-28 sur l'instance d'entraînement.
- [ ] J'ai réussi les sept travaux pratiques.
- [ ] J'ai obtenu au moins 8 bonnes réponses sur 10 au QCM.
- [ ] Je sais dire ce que l'Administrateur **ne fait pas** : transférer l'argent, fixer les objectifs, réinitialiser un membre de l'équipe de validation, modifier le journal d'audit.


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

> **Vos étapes : 1, 2, 3, 5, 10 et 15.** Dans les autres étapes, observez le poste voisin : comprendre ce que fait chacun vous aide à contrôler ce qu'il vous transmet. Les codes des autres rôles (ADM, CEO, COM, FIN) renvoient aux guides correspondants de la série.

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
| -------------------------- | -------------------------------------------------------------------------- |
| **Chaque jour** | ☐ Bandeau « À traiter » ☐ Organisateurs en attente ☐ Dossiers KYC ☐ Messages ☐ Événements à clôturer ☐ Validations finales |
| **Jours d'événement** | ☐ Portique et journal des scans ☐ « Vérifier le paiement » des commandes en attente |
| **Chaque semaine** | ☐ Journal d'audit et intégrité ☐ Copie complète hors du serveur |
| **Chaque mois** | ☐ Comptes du personnel (départs désactivés) ☐ Tarifs ☐ Archives ☐ Rôles |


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
| ADM-01 à ADM-28 | 28 | Chapitre 3 |

**Total : 32 tâches.**


## Annexe F — Limites connues et corrections apportées aux anciennes formations

1. **Instance d'entraînement.** Les captures viennent d'une instance de démonstration (données fictives, paiements simulés). Les zones « Remboursements aux clients » et « Coordonnées de transfert à vérifier » ne sont pas photographiées. Aucune validation avec de l'argent réel n'a été faite : FlexPay, SMS, e-mail, MySQL et l'hébergeur n'ont pas été essayés en conditions réelles.
2. **Corrections par rapport aux fascicules de formation précédents.** Pour le Chef d'entreprise : pas de tableau de bord de supervision général, pas de création de comptes du personnel (l'Administrateur crée, le Chef confirme). Pour le Responsable commercial : pas de liste d'organisateurs, pas de menu « Finance (reversements) » (c'est celui de l'Administrateur ; le sien se nomme « Tableau de bord financier »), région = étiquette seulement. Ce document remplace ces passages.
3. **Textes de l'interface à corriger** (sans conséquence sur le fonctionnement) : le panneau « Reversements en cours de validation » de l'Administration dit que l'administrateur ne valide pas les reversements, ce qui est inexact (il donne la validation finale, étape 3) ; les libellés « validation 1, 2, 3 » de la création de comptes sont mal numérotés ; l'alerte « par undefined » ; la phrase « 10,0 % de marge brute » de la page Rentabilité.
4. **Aperçu d'un événement.** Le clic sur une fiche d'événement qui ouvre l'aperçu est prévu pour la version 3.10.92 et n'est pas encore compilé ni essayé à l'écran.
5. **Nouvelles versions.** Un bouton ou un libellé peut changer d'une version à l'autre : en cas de doute, le texte à l'écran fait foi.
