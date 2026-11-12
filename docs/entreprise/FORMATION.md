# Ticket Nde Biso — Document de formation global et par type de personnel

Chris Kamanda · 12 novembre 2026 · application en version 3.10.92

> Ce document forme toutes les personnes qui travaillent avec Ticket Nde Biso (TNB) : agents de contrôle, équipe de l'organisateur, responsable commercial, admin financier, chef d'entreprise, administrateur et service client. La première partie est commune à tous. La deuxième partie contient un module par métier, avec captures d'écran, pas à pas, erreurs fréquentes, exercices et évaluation. Les captures viennent d'une instance de démonstration (données d'essai).

# Partie A — Socle commun

## 1. Comment utiliser ce document

| Rubrique | Contenu |
| --- | --- |
| Public | tout le personnel de TNB et des organisateurs partenaires |
| Version | application 3.10.92 (publication d'un événement à 3 $, invitation à 0,60 $, trois comptes Mobile Money, protection anti-copie) |
| Parcours | 1) socle commun (1 h 30) ; 2) module du métier ; 3) exercices sur l'instance d'essai ; 4) évaluation ; 5) attestation |
| Ancienne version | aucun ancien document de formation n'existait dans le dépôt : ce document est la première version complète, directement en 3.10.92 |

**Règle d'or de la formation** : on apprend sur l'instance d'essai (paiements simulés, données fictives), jamais sur de vrais billets ni de vrais comptes.

## 2. Ce qu'est Ticket Nde Biso

TNB vend des billets au guichet, chez des revendeurs et en ligne. Chaque billet porte un QR code signé. Aux portes, un téléphone lit le QR code, vérifie qu'il est valide et refuse tout billet déjà utilisé, bloqué, d'un autre événement ou inconnu, même sans réseau. TNB vend aussi des invitations numériques personnelles pour les mariages, fêtes, galas et conférences. Les paiements passent uniquement par Mobile Money.

TNB **n'organise pas** les événements : elle fournit la billetterie, les points de vente, le contrôle d'accès et les encaissements.

![Accueil de la billetterie](images/formation/accueil.jpg)

*Accueil de la billetterie publique*

## 3. Qui fait quoi

| Rôle | Ce qu'il fait | Module |
| --- | --- | --- |
| Agent de contrôle | Scanne les QR codes aux portes | 1 |
| Organisateur et son équipe | Crée et vend ses événements, vend au guichet, demande ses reversements | 2 |
| Responsable commercial (région) | Prospecte, suit ses organisateurs, confirme les reversements | 3 |
| Admin financier | Gère les trois comptes Mobile Money, effectue les transferts | 4 |
| Chef d'entreprise | Pilote, confirme les reversements, fixe les objectifs | 5 |
| Administrateur | Supervise comptes, événements, tarifs, KYC, audit ; validation finale | 6 |
| Service client et community manager | Aide les clients et les hôtes, anime la communication | 7 |

**Matrice de formation** (X = module obligatoire, o = recommandé)

| Métier | Socle | M1 | M2 | M3 | M4 | M5 | M6 | M7 |
| ---------------------------- | ---- | --- | --- | --- | --- | --- | --- | --- |
| Agent de contrôle | X | X | o | | | | | |
| Équipe de l'organisateur | X | o | X | | | | | o |
| Responsable commercial | X | o | X | X | | | | o |
| Admin financier | X | | o | | X | | o | |
| Chef d'entreprise | X | | o | o | o | X | o | |
| Administrateur | X | o | o | o | o | | X | o |
| Service client | X | o | o | | | | | X |

## 4. Règles communes à tous

### 4.1 Comptes et sécurité

- Un mot de passe long, unique, jamais partagé ni écrit sur un papier visible.
- La **double authentification** est obligatoire pour l'administrateur, les organisateurs et l'équipe de validation (chef d'entreprise, responsable commercial, admin financier).
- Le mot de passe temporaire n'est remis qu'une seule fois ; on le change à la première connexion.
- On se déconnecte d'un téléphone ou d'un ordinateur partagé.
- Chaque action sensible est inscrite au **journal d'audit** avec son auteur et l'heure : on agit toujours sous son propre compte.

![Connexion](images/formation/connexion.jpg)

*Écran de connexion : chaque personne a son propre compte*

### 4.2 Billets, invitations et vie privée

- Un QR code est une clé : on ne le publie pas. En cas de fuite, « Régénérer le QR » invalide l'ancien.
- Les liens personnels des hôtes restent secrets.
- On ne partage jamais la liste des acheteurs ou des invités en dehors de la plateforme (données personnelles).
- Aucune demande de mot de passe, de code de vérification ou de code PIN Mobile Money ne doit être faite par téléphone ou par message : TNB ne les demande jamais.

### 4.3 Argent

- Mobile Money uniquement : M-Pesa, Orange Money, Airtel Money. Pas d'argent liquide transmis de la main à la main sans enregistrement.
- Trois comptes de l'entreprise : un pour les achats en ligne, un pour les commissions, un de relais.
- Un reversement passe par **quatre personnes différentes**, dans l'ordre : chef d'entreprise, responsable commercial, administrateur, admin financier.

### 4.4 Protection de la plateforme (3.10.92)

Les robots d'IA et d'aspiration, l'intégration dans un site tiers et le chargement des scripts depuis un autre site sont refusés. Conséquence pratique : un outil de test automatisé (curl, navigateur sans interface) peut recevoir l'erreur 403 ; il faut l'identifier avec un nom de navigateur normal. Les pages privées ne sont pas indexées.

## 5. Les tarifs à connaître par cœur

| Sujet | Règle |
| --- | --- |
| Commission sur les billets | selon la formule : Concerts 12 %, Concerts Pro 22 %, Billetterie en ligne 8 % ; partenaires 8 / 7 / 5 % |
| Publication d'un événement (invitations) | **3 $**, une seule fois, ajoutés à la première commande ; réglable de 0 à 50 $ |
| Invitation numérique | **0,60 $** par QR code ; paliers dégressifs possibles ; réglable de 0,05 à 50 $ |
| Paiement | Mobile Money uniquement |
| Remboursement | aucun pour une invitation payée ; billets remboursés si l'événement est annulé, selon le contrat |
| Reversement | après la clôture de l'événement ; quatre validations ; 50 % maximum avant l'événement |
| Aperçu | obligatoire avant tout paiement d'invitations |

![Tarifs](images/formation/tarifs.jpg)

*Page publique des tarifs*

# Partie B — Modules par type de personnel

# Module 1 — Agent de contrôle (portique)

**Objectif** : à la fin du module, l'agent contrôle 100 billets en moins de 10 minutes, sans erreur, avec ou sans réseau, et sait réagir à chaque refus.
**Durée** : 1 h 30 (30 minutes de théorie, 1 heure de pratique). **Prérequis** : le socle commun. **Matériel** : un téléphone Android chargé (ou le navigateur), un lot de billets d'essai.

## 1.1 Le rôle de l'agent

L'agent est la dernière barrière contre la fraude. Il ne décide pas d'une exception : il applique le résultat affiché par l'écran. Un client mécontent est orienté vers le responsable de la porte.

## 1.2 L'écran du portique

Le visage « Portique » transforme un téléphone en contrôleur : il lit le QR code, vérifie la signature et refuse tout billet déjà utilisé, bloqué, d'un autre événement ou inconnu.

![Portique](images/formation/orga-portique.jpg)

*Portique : contrôle des entrées*

### Pas à pas

1. Ouvrez « Portique (scan) » ou l'application Android de contrôle, et connectez-vous avec **votre** compte.
2. Choisissez la porte d'accès et l'événement contrôlé.
3. Hors connexion : **avant l'ouverture**, chargez la liste des billets ; les entrées se synchronisent au retour du réseau.
4. Activez la caméra et présentez le QR code du client : le résultat s'affiche en direct.
5. Valide : laissez entrer. Refusé : lisez le motif et appliquez la conduite du tableau ci-dessous.

## 1.3 Les résultats et la conduite à tenir

| Résultat | Signification | Conduite |
| --- | --- | --- |
| Valide | billet authentique, première entrée | laisser entrer |
| Déjà utilisé | le billet a déjà été scanné (heure et porte affichées) | ne pas laisser entrer ; montrer l'heure au client ; appeler le responsable si litige |
| Bloqué | billet annulé ou signalé | refuser ; appeler le responsable |
| Autre événement | billet d'un autre événement | refuser et orienter |
| Inconnu | billet non enregistré (ex. vente au guichet non saisie) | ne pas laisser entrer ; appeler le responsable qui vérifie la vente |

## 1.4 Erreurs fréquentes

- Scanner sans avoir chargé la liste hors connexion : en cas de coupure, le contrôle est limité.
- Laisser entrer « en attendant » un billet refusé : le billet est alors perdu pour le contrôle.
- Prêter son téléphone ou son compte à un collègue : l'heure, la porte et l'agent sont enregistrés dans le **journal des scans**.
- Photographier ou transmettre un QR code de client : interdit.

## 1.5 Exercices

1. Charger la liste et scanner 10 billets valides, puis scanner le premier une seconde fois : décrire le message.
2. Couper le réseau du téléphone, scanner 5 billets, rétablir le réseau et vérifier la synchronisation.
3. Présenter un billet d'un autre événement et un billet inventé : dire quel résultat apparaît et quoi faire.

## 1.6 Évaluation du module

| Critère | Seuil |
| --- | --- |
| Contrôler 100 billets d'essai | moins de 10 minutes, 0 erreur |
| Expliquer les 5 résultats et la conduite | 5 sur 5 |
| Mode hors connexion | chargement avant ouverture réussi |
| Sécurité | compte personnel, aucun partage |

# Module 2 — Organisateur et son équipe

**Objectif** : publier un événement, vendre en ligne et au guichet, suivre les ventes, contrôler les entrées et demander son reversement.
**Durée** : 3 heures. **Prérequis** : le socle commun.

## 2.1 Tableau de bord et dossier

L'écran d'accueil rassemble les documents acceptés, la formule (type d'événements et commission), les coordonnées de transfert et les sommes dues.

![Tableau de bord de l'organisateur](images/formation/orga-tableau.jpg)

*Tableau de bord de l'organisateur*

### Pas à pas

1. Ouvrez le contrat de billetterie et l'accord de partenariat épinglés : relisez-les et acceptez-les à la première connexion.
2. Contrôlez « Votre formule » : elle fixe la commission de TNB sur vos événements.
3. Renseignez vos « Coordonnées de transfert » : un compte Mobile Money. L'Admin financier les vérifie.
4. Lisez « Ce que Ticket Nde Biso vous doit » : part nette, validée au portique, reversée, reste dû.

**À savoir** : tant que le compte n'est pas validé, vos événements sont préparés mais pas publiés.

## 2.2 Créer et gérer ses événements

![Événements et vente](images/formation/orga-evts.jpg)

*Événements et vente*

1. Cliquez sur « Créer Événement » (ou « Nouveau Concert / Conférence »).
2. Renseignez titre, lieu, ville, date, portes, catégories (Standard, VIP, VVIP) avec prix et nombre de places.
3. Enregistrez : l'événement est publié sur la billetterie.
4. Sur la carte de l'événement, suivez le remplissage par catégorie et modifiez-le si besoin.

**À savoir** : ne fixez jamais une jauge supérieure à la capacité autorisée du lieu.

## 2.3 Suivre les ventes en ligne

![Ventes en ligne](images/formation/orga-ventes.jpg)

*Ventes en ligne : toutes les commandes*

1. Ouvrez « Ventes en ligne ».
2. Filtrez par statut ou par événement, ou cherchez par référence ou téléphone.
3. Contrôlez les cartes du haut : commandes payées, encaissé, en attente, échouées ou expirées.

**À savoir** : les paiements en mode test ne sont pas comptés dans l'argent encaissé.

## 2.4 Vendre au guichet : les plages de billets

Une plage est un lot de billets numérotés confié à un revendeur ou à un guichet.

![Plages de billets](images/formation/orga-plages.jpg)

*Plages de billets*

1. Cliquez sur « + Nouvelle Plage de Billets ».
2. Choisissez l'événement, la catégorie, le nombre de billets et le distributeur.
3. Imprimez les billets et remettez-les au revendeur.
4. Suivez dans la liste les billets scannés et la valeur de chaque lot.

**À savoir** : tout billet vendu doit être enregistré dans la plateforme ; sinon il est refusé au portique.

## 2.5 Répertoire des billets

![Répertoire des billets](images/formation/orga-billets.jpg)

*Répertoire des billets*

Cherchez un billet par numéro, nom ou téléphone ; vérifiez son état (valide, utilisé, bloqué) ; bloquez un billet perdu ou régénérez son QR code.

## 2.6 Contrôler les entrées

Le contrôle se fait avec le module 1 (portique). Le responsable de l'événement désigne les agents, la porte de chaque agent et vérifie la liste chargée avant l'ouverture.

## 2.7 Demander un reversement

![Reversements de l'organisateur](images/formation/orga-rev.jpg)

*Reversements de l'organisateur*

1. Attendez que l'événement soit clôturé par l'administrateur.
2. Ouvrez « Reversements » et lancez la demande, dans la limite du solde reversable.
3. Suivez l'état : chef d'entreprise, responsable commercial, administrateur, puis admin financier pour le transfert.
4. À la réception, la référence du transfert est enregistrée dans la plateforme.

**À savoir** : avant l'événement, le reversement est limité à une part du solde (50 % par défaut).

## 2.8 Rapports et impressions

![Rapports](images/formation/orga-rapports.jpg)

*Rapports et impressions*

Choisissez la période, l'événement et la monnaie (dollars ou francs), cliquez sur « Imprimer », puis « Enregistrer au format PDF » pour obtenir un fichier.

## 2.9 Erreurs fréquentes

- Vendre au guichet sans enregistrer la vente.
- Oublier de renseigner le compte de transfert : le reversement est bloqué.
- Demander un reversement avant la clôture de l'événement.
- Confondre « encaissé » (argent reçu) et « dû » (part nette après commission).

## 2.10 Exercices

1. Créer un événement d'essai avec trois catégories et vérifier qu'il apparaît sur le site public.
2. Créer une plage de 20 billets, en imprimer un et le scanner.
3. Lire « Ce que TNB vous doit » et expliquer chaque ligne.
4. Imprimer le bilan d'un événement en PDF.

## 2.11 Évaluation du module

| Critère | Seuil |
| --- | --- |
| Créer et publier un événement complet | sans aide |
| Créer une plage et retrouver le billet au répertoire | réussi |
| Expliquer le circuit de reversement (4 étapes) | complet |
| Produire un rapport PDF | réussi |

# Module 3 — Responsable commercial (région)

**Objectif** : recruter et accompagner des organisateurs, suivre leurs ventes et confirmer les reversements de sa région.
**Durée** : 2 heures. **Prérequis** : socle commun et module 2.

## 3.1 Le rôle

Le responsable commercial est le contact de terrain : il identifie les organisateurs de sa région, les aide à prendre en main TNB, vérifie que leurs événements se vendent bien et confirme leurs demandes de reversement (deuxième étape du circuit).

## 3.2 Suivre ses organisateurs

![Organisateurs](images/formation/adm-orgas.jpg)

*Liste des organisateurs et leur formule*

1. Ouvrez la liste des organisateurs de votre région : statut (validé ou en attente), formule, événements.
2. Pour chaque organisateur, vérifiez le dossier : documents, compte de transfert, contrat accepté.
3. Suivez les ventes de ses événements : remplissage, recettes, entrées.

## 3.3 Expliquer les formules

| Formule | Commission TNB | Pour qui |
| --- | --- | --- |
| Billetterie en ligne | 8 % | événements vendus surtout en ligne |
| Concerts | 12 % | concerts, avec kit portique |
| Concerts Pro | 22 % | grands concerts, accompagnement renforcé |
| Partenaires | 8 / 7 / 5 % | organisateurs liés par un accord de partenariat |

Services par événement : kit portique 100 $, mise en avant 50 $ (réglables).

## 3.4 Confirmer un reversement (étape 2 sur 4)

1. Ouvrez « Finance (reversements) » puis « À traiter par vous ».
2. Contrôlez : événement clôturé, montant demandé inférieur ou égal au solde reversable, compte de transfert connu.
3. Confirmez ou refusez avec un motif.

**À savoir** : le responsable commercial ne peut pas confirmer et valider la même demande : quatre personnes différentes interviennent.

## 3.5 Objectifs et rentabilité

![Rentabilité](images/formation/adm-renta.jpg)

*Rentabilité par formule et par événement*

Lisez la marge par formule, comparez les événements, et suivez les objectifs fixés par le chef d'entreprise.

## 3.6 Erreurs fréquentes

- Promettre une commission ou un délai qui n'est pas dans le contrat.
- Confirmer un reversement sans vérifier la clôture de l'événement.
- Garder un organisateur sans l'avoir formé : former un agent de contrôle une heure avant l'événement.

## 3.7 Exercices

1. Présenter TNB en 3 minutes à un organisateur fictif, avec la capture de l'accueil.
2. Choisir la bonne formule pour trois profils d'organisateurs.
3. Confirmer une demande de reversement d'essai.

## 3.8 Évaluation du module

| Critère | Seuil |
| --- | --- |
| Pitch de 3 minutes avec les trois arguments (faux billets, cash, files) | réussi |
| Choix de formule | 3 sur 3 |
| Contrôle d'un reversement | tous les points vérifiés |

# Module 4 — Admin financier

**Objectif** : configurer les trois comptes Mobile Money, traiter les transferts et rapprocher les paiements en ligne.
**Durée** : 2 heures. **Prérequis** : socle commun.

## 4.1 Les trois comptes Mobile Money de l'entreprise

Le chef d'entreprise ou l'admin financier renseigne un numéro et un titulaire par opérateur. Un compte reçoit les achats en ligne (celui déclaré chez FlexPay), un autre reçoit les commissions, le troisième sert de relais.

![Comptes Mobile Money](images/formation/fin-comptes.jpg)

*Les trois comptes Mobile Money de l'entreprise*

1. Ouvrez le tableau de bord financier puis « Modifier les comptes ».
2. Renseignez le numéro et le titulaire de M-Pesa, Orange Money et Airtel Money (trois numéros différents).
3. Choisissez le « Compte d'encaissement des achats en ligne » et le « Compte des commissions » : ils doivent être sur deux opérateurs différents.
4. Cliquez sur « Enregistrer les trois comptes » : un changement est confirmé par l'autre responsable.

**À savoir** : Afrimoney n'est plus un compte de l'entreprise depuis la 3.10.92. Aucun versement n'est possible tant que les trois comptes ne sont pas configurés.

## 4.2 Tableau de bord financier

![Tableau de bord financier](images/formation/fin-accueil.jpg)

*Tableau de bord financier*

1. Lisez « Sommes dues aux organisateurs et partenaires » : part nette, validée au portique, reversée, reste dû.
2. Traitez « À traiter par vous » : les demandes validées en attente de transfert.
3. Après le transfert Mobile Money, enregistrez la référence et marquez la demande « payée ».
4. Téléchargez « le rapprochement » pour contrôler les paiements en ligne.

## 4.3 Le circuit de reversement

| Étape | Personne | Action |
| --- | --- | --- |
| 1 | Chef d'entreprise | confirme |
| 2 | Responsable commercial | confirme |
| 3 | Administrateur | validation finale |
| 4 | **Admin financier** | **transfère par Mobile Money et enregistre la référence** |

## 4.4 Erreurs fréquentes

- Transférer avant la validation finale : jamais.
- Se tromper de numéro : vérifier le numéro et le titulaire avant chaque transfert, comparer avec les coordonnées validées.
- Oublier d'enregistrer la référence : le reversement reste « à traiter ».
- Utiliser un seul opérateur pour l'encaissement et les commissions.

## 4.5 Exercices

1. Configurer les trois comptes d'essai et faire confirmer le changement par un autre responsable.
2. Traiter une demande d'essai de A à Z, référence comprise.
3. Télécharger le rapprochement et retrouver trois paiements.

## 4.6 Évaluation du module

| Critère | Seuil |
| --- | --- |
| Configuration des trois comptes sans erreur | réussie |
| Transfert d'essai avec référence | réussi |
| Rapprochement | trois paiements retrouvés |

# Module 5 — Chef d'entreprise

**Objectif** : piloter l'activité avec les bons indicateurs, fixer les objectifs et assumer la première étape du circuit de reversement.
**Durée** : 1 h 30. **Prérequis** : socle commun.

## 5.1 Lire le tableau de bord

![Tableau de bord administrateur](images/formation/adm-tableau.jpg)

*Tableau de bord de supervision*

Choisissez la période (7 jours, 30 jours, 90 jours, 12 mois) et l'événement. Lisez le bandeau « Rien n'attend de décision » ou la liste des points à traiter, puis les cartes : événements à venir, billets émis, organisateurs validés, recettes, commission, remplissage, entrées au portique.

## 5.2 Les huit indicateurs de pilotage

| Indicateur | Pourquoi |
| --- | --- |
| Événements par trimestre | volume d'activité |
| Billets vendus par événement | rentabilité |
| Part des ventes en ligne | adoption du paiement Mobile Money |
| Commission encaissée | revenu |
| Coûts fixes mensuels | seuil de rentabilité |
| Trésorerie | survie de l'entreprise |
| Faux billets et doublons bloqués | valeur du produit |
| Organisateurs actifs | croissance |

## 5.3 Analyse et objectifs

![Analyse et objectifs](images/formation/adm-analyse.jpg)

*Analyse, prévisions et objectifs*

Fixez des objectifs, lisez les prévisions de ventes sur trois mois avec leur fourchette. Les prévisions sont des estimations : elles s'affinent avec le nombre d'événements.

## 5.4 Confirmer un reversement (étape 1 sur 4)

Dans « Finance (reversements) », ouvrez les demandes « En attente », vérifiez la clôture de l'événement, le montant et le compte, puis confirmez ou refusez avec un motif.

## 5.5 Gérer les comptes du personnel

Le chef d'entreprise et l'administrateur créent les comptes du personnel avec un rôle. Un mot de passe temporaire est remis une seule fois ; « Réinitialiser » en génère un nouveau ; « Désactiver » bloque l'accès. Un départ = compte désactivé le jour même.

## 5.6 Erreurs fréquentes

- Piloter avec les recettes brutes : regardez la commission et la part nette.
- Confirmer un reversement par habitude sans vérifier.
- Laisser un compte actif après un départ.

## 5.7 Exercices

1. Lire le tableau de bord d'essai et dire quel événement est en retard de remplissage.
2. Fixer un objectif trimestriel et le retrouver dans l'analyse.
3. Créer puis désactiver un compte du personnel d'essai.

## 5.8 Évaluation du module

| Critère | Seuil |
| --- | --- |
| Citer et expliquer les huit indicateurs | 8 sur 8 |
| Confirmer correctement un reversement d'essai | réussi |
| Gestion d'un compte du personnel | création et désactivation |

# Module 6 — Administrateur

**Objectif** : superviser la plateforme : comptes, événements, tarifs, vérification des hôtes, audit et validation finale des reversements.
**Durée** : 3 heures. **Prérequis** : socle commun, modules 2 et 4 recommandés.

## 6.1 Organisateurs, personnel et clients

![Organisateurs et personnel](images/formation/adm-orgas.jpg)

*Administration : organisateurs et comptes du personnel*

1. Ouvrez « Administration » puis « Organisateurs ».
2. Validez un organisateur après contrôle de ses pièces, et attribuez-lui sa formule (Concerts, Concerts Pro, Billetterie en ligne).
3. Créez un compte du personnel avec un rôle ; le mot de passe temporaire est remis une seule fois.
4. « Réinitialiser » génère un nouveau mot de passe ; « Désactiver » bloque l'accès ; « Suspendre » retire un organisateur de la vente.

## 6.2 Tarifs : publication 3 $ et invitation 0,60 $

![Tarifs des invitations](images/formation/adm-tarifs.jpg)

*Contrôle des tarifs*

1. Ouvrez « Administration » puis « Tarifs et contact ».
2. Dans « Invitations des hôtes », réglez le **prix d'une invitation** (0,05 à 50 $, défaut 0,60 $).
3. Réglez les **frais de publication** d'un événement (0 à 50 $, défaut 3 $ ; 0 = publication gratuite) et, au besoin, jusqu'à 5 paliers dégressifs.
4. Cliquez sur « Enregistrer » : le changement est journalisé.

**À savoir** : les nouveaux tarifs ne s'appliquent qu'aux commandes futures ; chaque commande garde son prix du jour. Les événements déjà publiés ne repaient pas les frais de publication.

## 6.3 Contrat et partenariat

![Contrat](images/formation/adm-contrat.jpg)

*Contrat de billetterie et accord de partenariat*

Quand une nouvelle version est publiée, chaque organisateur doit la relire et l'accepter à sa prochaine connexion.

1. Ouvrez « Administration » puis « Contrat et partenariat ».
2. Complétez les passages entre crochets (dénomination, RCCM, adresse…).
3. Faites relire le texte par un avocat inscrit au barreau en RDC.
4. Cliquez sur « Publier la nouvelle version ».

## 6.4 Vérifier l'identité des hôtes (KYC)

![KYC](images/formation/adm-kyc.jpg)

*Vérification de l'identité des hôtes*

Examinez la pièce d'identité d'un hôte qui crée des invitations, puis approuvez ou refusez avec un motif clair. Ne conservez et ne partagez aucune pièce en dehors de la plateforme.

## 6.5 Revenus des invitations

![Revenus des invitations](images/formation/adm-revinv.jpg)

*Revenus des invitations par événement et par créateur*

Les paiements simulés (mode test) ne comptent pas dans les revenus.

## 6.6 Journal d'audit

![Journal d'audit](images/formation/adm-audit.jpg)

*Journal d'audit*

Toutes les actions sensibles y figurent avec l'auteur, l'heure et le détail. Lisez-le chaque semaine ; cherchez les connexions inhabituelles, les changements de tarif, les réinitialisations de mots de passe.

## 6.7 Clôturer un événement et valider les reversements (étape 3 sur 4)

1. Clôturez l'événement une fois terminé : la clôture rend possible la demande de reversement.
2. Ouvrez « Finance (reversements) » et filtrez « En validation ».
3. Donnez la validation finale lorsque les deux premières confirmations sont faites et que les chiffres concordent.

## 6.8 Erreurs fréquentes

- Valider un reversement sans avoir contrôlé le journal des scans de l'événement.
- Modifier un tarif en pleine vente sans prévenir l'équipe commerciale.
- Approuver un hôte sans lire la pièce.
- Donner un rôle plus large que nécessaire à un nouveau membre du personnel.

## 6.9 Exercices

1. Valider un organisateur d'essai et lui attribuer une formule.
2. Changer les frais de publication à 5 $, puis revenir à 3 $, et retrouver les deux lignes dans le journal d'audit.
3. Clôturer un événement d'essai et valider un reversement.

## 6.10 Évaluation du module

| Critère | Seuil |
| --- | --- |
| Validation d'un organisateur et de sa formule | réussie |
| Réglage et retour d'un tarif, retrouvé dans l'audit | réussi |
| Clôture et validation d'un reversement | réussies |
| Rôle minimal pour un nouveau compte | justifié |

# Module 7 — Service client et community manager

**Objectif** : répondre aux clients et aux hôtes, résoudre les cas courants et animer la communication.
**Durée** : 2 heures. **Prérequis** : socle commun.

## 7.1 Connaître le parcours du client

![Détail d'un événement](images/formation/detail.jpg)

*Page d'un événement*

1. Le client choisit un événement et une catégorie (Standard, VIP, VVIP).
2. Il paie par Mobile Money (M-Pesa, Orange Money, Airtel Money) et confirme sur son téléphone.
3. Il retrouve ses billets dans « Mes billets » et le suivi dans « Mes commandes ».

![Mes commandes](images/formation/commandes.jpg)

*Mes commandes*

## 7.2 Les parcours de l'hôte (invitations)

![Page publique des invitations](images/formation/inv-public.jpg)

*Page publique des invitations*

1. L'hôte crée son événement et sa liste d'invités.
2. Il vérifie l'**aperçu** de la carte et le contrôle de fiabilité : obligatoires avant le paiement.
3. Il paie 3 $ de publication (une seule fois) plus 0,60 $ par invitation, puis envoie.
4. Il suit les réponses et la présence.

![Aperçu de la carte](images/formation/apercu-carte.jpg)

*Aperçu de la carte de l'invité avant paiement*

![Suivi de l'hôte](images/formation/hote-suivi.jpg)

*Suivi des invitations : réponses, présence, renvoi du SMS*

## 7.3 Les cas courants et la réponse

| Cas | Réponse |
| --- | --- |
| Je n'ai pas reçu mon billet | ouvrir « Mes commandes » ; si « En attente », confirmer le paiement sur le téléphone ; au-delà de 20 minutes, la commande expire |
| L'invité n'a pas reçu le SMS | « Renvoyer le SMS » ou « WhatsApp » depuis le suivi, après avoir vérifié le numéro (« Corriger ») |
| Erreur de numéro avant paiement | corriger la liste ; l'aperçu se vérifie à nouveau |
| Combien coûtent les invitations ? | 0,60 $ par invitation plus 3 $ de publication une fois par événement |
| Quels opérateurs ? | M-Pesa, Orange Money, Airtel Money |
| Billet refusé au portique | déjà utilisé, bloqué, d'un autre événement ou non enregistré (vente au guichet) |
| Remboursement d'une invitation | aucun, sauf paiement reçu pour un événement clos ou complet : voir l'administrateur |
| Fuite d'un QR code | « Régénérer le QR » |

## 7.4 Ton et règles de réponse

- Répondre dans la langue du client (français, lingala, swahili), avec politesse et sans jargon.
- Ne jamais demander un mot de passe, un code de vérification ou un PIN Mobile Money.
- Ne jamais promettre un remboursement : transmettre à l'administrateur.
- Pour tout litige d'argent, noter la référence de la commande et transmettre.

## 7.5 Communication et réseaux sociaux

- Annoncer les événements publiés avec le lien de la page publique, jamais avec un QR code de billet.
- Valoriser l'argument « faux billets bloqués » avec des chiffres réels du tableau de bord.
- Respecter la vie privée : aucune photo de billet ni liste d'invités.

## 7.6 Exercices

1. Répondre à cinq messages types de client avec la bonne réponse.
2. Refaire le parcours d'un hôte d'essai de la création au suivi.
3. Rédiger une annonce d'événement de 3 lignes avec le lien public.

## 7.7 Évaluation du module

| Critère | Seuil |
| --- | --- |
| Cinq cas traités correctement | 5 sur 5 |
| Parcours hôte complet | réussi |
| Aucune demande de mot de passe ou de PIN | respecté |

# Partie C — Organisation de la formation

## 8. Calendrier type

| Jour | Contenu | Public |
| --- | --- | --- |
| Jour 1 matin | Socle commun (1 h 30) + démonstration | tous |
| Jour 1 après-midi | Modules 1, 2 et 7 en ateliers parallèles | agents, équipes d'organisateurs, service client |
| Jour 2 matin | Modules 3 et 4 | responsables commerciaux, admin financier |
| Jour 2 après-midi | Modules 5 et 6 | chef d'entreprise, administrateur |
| Jour 3 | Évaluations et simulation d'un événement complet | tous |

## 9. Simulation finale : l'événement d'essai

1. L'organisateur publie un événement avec trois catégories et crée une plage de 20 billets.
2. Un client d'essai achète deux billets en ligne.
3. Les agents contrôlent les billets, dont un doublon et un billet inconnu.
4. L'administrateur clôture l'événement.
5. L'organisateur demande son reversement ; le chef d'entreprise, le responsable commercial, l'administrateur puis l'admin financier traitent les quatre étapes.
6. Le service client répond à trois messages de test.

Réussite : tous les rôles ont tenu leur étape sans aide, et le journal d'audit raconte l'histoire complète.

## 10. Évaluation et attestation

| Niveau | Seuil | Suite |
| --- | --- | --- |
| Acquis | tous les critères du module remplis | attestation signée |
| À renforcer | un critère manquant | une séance de pratique, nouvel essai |
| Non acquis | deux critères ou plus manquants | module repris en entier |

**Attestation de formation (modèle)**

| Rubrique | À compléter |
| --- | --- |
| Nom et prénom | \[ \] |
| Fonction | \[ \] |
| Modules suivis | \[ \] |
| Date et lieu | \[ \] |
| Version de l'application | 3.10.92 |
| Résultat | acquis / à renforcer |
| Formateur (nom, signature) | \[ \] |
| Stagiaire (signature) | \[ \] |

## 11. Remise à niveau

Une nouvelle version de l'application peut changer des écrans ou des tarifs. À chaque version majeure : lire la note de version, refaire l'exercice concerné et mettre à jour l'attestation. Nouveautés de la 3.10.92 à retenir : publication à 3 $, invitation à 0,60 $, aperçu et contrôle de fiabilité obligatoires, trois comptes Mobile Money, protection anti-copie.

## 12. Glossaire

| Terme | Sens |
| --- | --- |
| Portique | écran de contrôle d'entrée par QR code |
| Plage | lot de billets numérotés confié à un guichet ou revendeur |
| Hôte | personne qui crée un événement et des invitations numériques |
| Reversement | transfert à l'organisateur de sa part nette, après clôture |
| KYC | vérification de l'identité d'un hôte |
| Formule | type d'événements et commission associée |
| Journal d'audit | liste datée des actions sensibles avec leur auteur |
| FlexPay | prestataire de paiement Mobile Money utilisé par TNB |

## 13. Limites

- Les captures viennent de l'instance de démonstration ; les écrans réels peuvent légèrement varier.
- Les durées sont indicatives et s'ajustent selon le groupe.
- Les rôles « service client » et « community manager » n'ont pas de compte dédié dans l'application : ils utilisent les pages publiques et les consignes de l'administrateur.
