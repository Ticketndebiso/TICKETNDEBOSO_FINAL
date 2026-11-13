# Phase de test Ticket Nde Biso — données saisies par l'administrateur

Le but est de vérifier, avec de vraies personnes et de vrais téléphones, que Ticket Nde Biso fait trois choses :

- il vend et imprime des billets justes ;
- il refuse toute deuxième entrée ;
- il garde une trace de chaque action.

Il n'y a **aucune donnée de démonstration** : l'administrateur crée tout à la main.

> Version **2.3.1**. Pour installer et lancer Ticket Nde Biso sur un ordinateur, suivez d'abord [EXECUTION-LOCALE.md](EXECUTION-LOCALE.md). Les nouveautés de la 2.3 (site public, organisateurs inscrits en ligne, contrôle par l'administrateur) se testent aux sections G et H.

## 0. Préparation (administrateur, 15 min)

1. Démarrez le serveur (voir le README) et notez son adresse, par exemple `http://192.168.1.20:3000`.
2. Ouvrez cette adresse et créez le compte **administrateur** avec le code d'installation.
   Depuis la 2.6.0, le même écran crée aussi l'**équipe de validation des reversements** (Chef d'entreprise, Responsable commercial, Admin financier) : voir [VALIDATION-REVERSEMENTS.md](VALIDATION-REVERSEMENTS.md).
3. Dans **Administration → Paramètres** :
   - nom de l'organisation ;
   - taux du jour (CDF, XOF, EUR) ;
   - portiques (`Porte A`, `Porte B`…) ;
   - commission par défaut ;
   - remise maximale des organisateurs ;
   - un code promo de test, par exemple `TEST10` à 10 %.
4. Dans **Administration → Comptes**, créez au moins :
   - 1 organisateur ;
   - 2 agents de contrôle (un par porte).

   Notez le mot de passe provisoire affiché : il ne s'affiche qu'une fois.
5. Remettez à chacun son identifiant et son mot de passe provisoire. À la première connexion, chacun choisit son propre mot de passe.

## 1. Scénarios à dérouler

Cochez chaque ligne et notez tout écart dans le tableau de la section 3.

### A. Comptes et droits
- [ ] L'organisateur ne voit ni « Administration » ni « Rentabilité ».
- [ ] L'agent ne voit que **Portique**, **Billets** et **Journal**. Il ne voit ni les montants ni les numéros de téléphone.
- [ ] Après 5 mauvais mots de passe, le compte est bloqué 15 minutes. L'administrateur peut le **débloquer**.
- [ ] « Réinitialiser » donne un nouveau mot de passe provisoire. L'ancien ne fonctionne plus.
- [ ] Un compte **désactivé** ne peut plus se connecter, et ses sessions ouvertes sont fermées.

### B. Événement et vente (organisateur)
- [ ] Créer un événement : titre, lieu, date, et prix et jauge pour au moins une catégorie. Les catégories sans jauge restent fermées.
- [ ] Vendre 1 billet en **Espèces**. Le prix affiché est celui de la catégorie.
- [ ] Vendre 2 billets avec le code promo `TEST10`. Le prix enregistré est bien réduit de 10 %.
- [ ] Un code promo inventé est refusé.
- [ ] Vendre plus de billets qu'il ne reste de places : refusé.
- [ ] Ouvrir un billet : le **QR code s'affiche** et un téléphone le lit (appareil photo ou application de lecture QR).

### C. Plage de billets imprimés (organisateur)
- [ ] Générer une plage de 10 billets, numérotés de 1 à 10, pour un revendeur.
- [ ] Imprimer la planche. Les QR sont lisibles sur papier.
- [ ] Les codes d'entrée sont **aléatoires** : on ne peut pas deviner le billet n° 11.

### D. Portique (agents, sur 2 téléphones en même temps)
- [ ] Agent 1, Porte A : scanner un billet vendu → **ACCÈS VALIDE**.
- [ ] Agent 2, Porte B : scanner **le même billet** → **refusé (doublon)**, avec l'heure et la porte de la première entrée.
- [ ] Scanner un billet bloqué par l'organisateur → **refusé**.
- [ ] Taper un code inventé → **refusé**.
- [ ] Choisir « Événement contrôlé = X » et scanner un billet d'un autre événement → **refusé**.
- [ ] Le **journal des scans** montre chaque passage, avec l'agent et la porte.

### E. Coupure réseau (agent)
- [ ] Synchroniser avant de couper : ouvrir le portique quand le réseau fonctionne encore, pour que le téléphone reçoive la liste des billets.
- [ ] Passer en **Mode Stade (hors-ligne)** puis couper le Wi-Fi ou les données.
- [ ] Scanner un billet valide → accepté. Le scanner une deuxième fois → **refusé sur le même téléphone**.
- [ ] Compte agent, hors ligne : taper un code à la main → **« Saisie manuelle impossible hors ligne »** (l'agent n'a plus les codes ; seul le QR se vérifie sans réseau).
- [ ] Ne rechargez pas la page tant que le réseau est coupé : l'application a besoin du serveur pour s'ouvrir. Si cela arrive, rien n'est perdu : la file des scans hors-ligne réapparaît dès que le serveur répond.
- [ ] Rétablir le réseau → **Synchroniser maintenant**. Le serveur rejoue les scans, et un billet déjà entré à une autre porte apparaît comme doublon dans le journal.

### E bis. Application Android « Ticket Nde Biso (agents) » (agents)
Installation : voir [DEPLOIEMENT.md, section 7](DEPLOIEMENT.md#7-application-android-kolapass-scan-agents).
- [ ] Première connexion avec le mot de passe provisoire → l'appli demande d'en choisir un nouveau.
- [ ] Le nom de l'organisation, les événements et les portes s'affichent.
- [ ] Scanner un billet vendu → écran **vert « ENTRÉE OK »**, avec un bip.
- [ ] Le rescanner (même téléphone, ou sur le site web) → écran **orange « DÉJÀ ENTRÉ »**, avec l'heure.
- [ ] Taper un code inventé avec « Saisir un code » → écran **rouge**. Taper le code d'un vrai billet → **vert**, et le journal indique « Saisie manuelle ».
- [ ] La liste des billets de l'appli n'affiche que des codes abrégés (`E01-•••••••567`).
- [ ] Mode avion : « Saisir un code » → écran orange **« VÉRIFICATION IMPOSSIBLE »** ; scanner un QR → vert « hors ligne ».
- [ ] Ouvrir un lien de billet envoyé par WhatsApp sur un autre téléphone, puis scanner le QR affiché → **vert**.
- [ ] Mode avion après une synchronisation : scanner un billet valide → vert « hors ligne », et la ligne d'état affiche « 1 en attente d'envoi ».
- [ ] Remettre le réseau → la file se vide toute seule, et le journal des scans sur le site montre l'entrée.
- [ ] L'organisateur **clôture** l'événement → ses billets sont refusés et l'événement disparaît de la liste de l'appli.

### E ter. Billetterie en ligne (clients, mode TEST)
- [ ] La page d'accueil affiche les événements en vente (plus de bandeau « MODE TEST » depuis la 2.4.5 : l'avertissement apparaît à l'étape du paiement).
- [ ] Un visiteur crée son compte avec son téléphone, puis se connecte avec le même numéro, écrit autrement (`+243 81…` ou `081…`).
- [ ] Achat de 2 billets avec des noms différents, paiement en francs : le montant correspond au taux du jour.
- [ ] « Simuler : paiement réussi » → 2 billets avec QR, visibles dans « Mes billets ». Le scan au portique donne **vert**.
- [ ] « Simuler : refus » → commande « Échouée », aucun billet, places libérées.
- [ ] Commande abandonnée 15 minutes → « Expirée », places libérées.
- [ ] Code promo coché « en ligne » accepté ; code non coché refusé en ligne.
- [ ] L'organisateur ferme la vente en ligne d'un événement → il disparaît de la vitrine.
- [ ] Onglet **Ventes en ligne** : la commande, le client, le montant et le statut apparaissent.
- [ ] Administration → Clients : désactiver un client l'empêche de se connecter.
- [ ] (Avec FlexPay sandbox, si disponible) un paiement Mobile Money réel de test, puis un par carte.

### F. Reversement et sauvegarde
- [ ] Le bouton « Reversement » d'un événement affiche le **solde reversable**. Il ne compte que l'argent encaissé par la plateforme : ventes en ligne et ventes faites par l'administrateur. Les ventes en espèces de l'organisateur n'y entrent pas.
- [ ] L'organisateur demande un reversement **supérieur** à son solde → refusé.
- [ ] Il demande un reversement possible → statut « En attente de l'administrateur ».
- [ ] L'administrateur effectue le transfert, puis clique sur **Marquer payé** avec la référence. Le statut devient « Payé ».
- [ ] L'administrateur **télécharge une sauvegarde** (fichier `.json.gz`, ou `.json.gz.enc` avec la clé de chiffrement) et la range en lieu sûr. Une fenêtre redemande son mot de passe (et son code 2FA) : c'est voulu.
- [ ] Redémarrer le serveur ou le NAS : toutes les données sont toujours là.

### G. Site public et organisateurs inscrits en ligne (v2.3)
- [ ] Le site public affiche la barre **Accueil · Événements · Tarifs · Nous contacter** et les boutons **S'inscrire** / **Se connecter**, sur ordinateur et sur téléphone.
- [ ] **Tarifs** : Concerts 12 %, Concerts Pro 22 %, Billetterie en ligne 8 %, niveaux de partenariat. Le contrat et l'accord de partenariat n'apparaissent **nulle part** sur le site public (ni lien, ni texte).
- [ ] Organisateur : après l'acceptation, les deux documents sont **épinglés** en tête de son tableau de bord (« Documents épinglés ») et s'ouvrent dans la page. Un client ou un visiteur n'y a pas accès.
- [ ] **Événements** : chaque carte montre la photo, le prix et la date ; « Acheter un billet » sans compte demande de créer un compte client.
- [ ] **Nous contacter** : le message envoyé arrive dans Administration → Contrôle → **Messages** ; « Marquer comme traité ».
- [ ] **S'inscrire → Organisateur** : e-mail obligatoire et **type d'événements** obligatoire (Concerts, Concerts Pro ou Billetterie en ligne) ; connexion ensuite avec l'e-mail.
- [ ] À la première connexion, impossible d'accéder à l'espace sans **lire jusqu'au bout et accepter** les deux documents, puis renseigner les **coordonnées de transfert**.
- [ ] L'organisateur ne voit **aucun choix de formule** ni de commission ; « Votre formule » indique qu'elle sera fixée à la validation du compte.
- [ ] Compte non validé : l'événement créé est « En attente de validation de votre compte », absent du site public, vente au guichet refusée ; au plus 3 événements préparés.
- [ ] L'administrateur tente de valider le compte sans formule → refusé. Il choisit la formule (proposée d'après le type d'événements déclaré) puis valide → les événements préparés sont **publiés aussitôt** avec la commission de cette formule.
- [ ] Compte validé : un nouvel événement est **publié dès sa création**, sans validation, avec la commission attribuée par l'administrateur.
- [ ] L'administrateur change la formule d'un organisateur validé → ses prochains événements prennent le nouveau taux ; il peut aussi changer la formule d'un événement, ou le **retirer de la vente** (motif obligatoire) puis le remettre en vente.
- [ ] L'administrateur « Marque comme vérifiées » les coordonnées de transfert ; le reversement part vers elles, quelle que soit la destination tapée.
- [ ] Avant l'événement, un reversement de plus de 50 % du solde est refusé.
- [ ] L'organisateur modifie ses coordonnées → confirmation d'identité demandée ; elles redeviennent « à vérifier ».
- [ ] L'organisateur modifie le titre d'un événement publié → il reste en vente (plus de nouvelle validation).
- [ ] L'administrateur suspend l'organisateur (motif obligatoire) → ses événements disparaissent du site ; il est déconnecté.
- [ ] L'administrateur publie une nouvelle version du contrat → l'organisateur doit l'accepter de nouveau à sa connexion.
- [ ] Un organisateur créé par l'administrateur (Comptes du personnel) fonctionne comme avant : pas d'écran d'accueil, événements publiés d'office, à la formule fixée par l'administrateur (commission par défaut s'il n'en a pas fixé).

### G bis. Pannes (v2.3.4)
- [ ] Pendant des ventes au guichet, **coupez le serveur brutalement** (fermez la fenêtre, débranchez le NAS ou `docker kill`), puis redémarrez : toutes les ventes et entrées confirmées sont là.
- [ ] MySQL arrêté pendant l'exploitation (`docker stop` du conteneur MySQL) : les ventes sont refusées avec « base de données indisponible », `/api/health` répond 503, le portique Android passe **hors ligne** et continue à contrôler. MySQL redémarré : tout reprend seul, les scans hors ligne se synchronisent.
- [ ] Un organisateur essaie d'**avancer** la date d'un événement déjà vendu → refusé ; le **reporter** → accepté.
- [ ] **Archives** (v2.3.5) : un événement de plus de 30 jours, dont le solde n'est pas reversé, apparaît dans « Pas encore archivables » avec le motif. Une fois le solde reversé : « Archiver… » → ses billets disparaissent de la base, le résumé reste, et le fichier apparaît dans `sauvegardes/archives/`. « Restaurer » → les billets reviennent, avec des noms anonymisés.
- [ ] MySQL : lancez un **second serveur** sur la même base → il refuse de démarrer (« Un autre serveur Ticket Nde Biso utilise déjà la base »).

### G ter. Vérification des comptes (v2.4.0)
- [ ] Inscription client : SMS reçu, code saisi → achat possible ; sans le code, l'achat est refusé.
- [ ] Code faux 5 fois → « demandez un nouveau code » ; « Renvoyer le code » grisé pendant 60 s.
- [ ] Inscription organisateur : SMS **et** e-mail reçus ; contrat inaccessible tant que les deux codes ne sont pas saisis.
- [ ] Administration → Contrôle → Organisateurs : « Téléphone vérifié », « E-mail vérifié » ; « Marquer vérifié » demande la confirmation d'identité.
- [ ] Coupez l'accès au fournisseur SMS : l'inscription réussit, « Renvoyer le code » affiche une erreur claire, puis fonctionne au retour.

### H. Sécurité et données personnelles
- [ ] Administrateur resté connecté plus de 5 minutes : « Réinitialiser » un compte, changer un rôle, télécharger ou restaurer une sauvegarde → **fenêtre de confirmation** (mot de passe + code 2FA). 5 erreurs → déconnexion.
- [ ] Agent : ni montant, ni téléphone, ni code complet de billet, nulle part.
- [ ] Organisateur : dans « Ventes en ligne », le numéro Mobile Money qui a payé n'apparaît pas.
- [ ] Client : « Télécharger mes données », puis « Supprimer mon compte » → nom effacé des billets, commandes et journal des scans ; les billets restent valables.
- [ ] Personnel : menu du compte → « Télécharger mes données ».
- [ ] La page `/confidentialite` mentionne le formulaire de contact et les données des organisateurs.

## 2. Pendant l'événement test

- Un agent par porte, chacun connecté avec **son** compte : le journal indique qui a scanné.
- Gardez un téléphone de secours chargé, avec un compte agent connecté.
- En cas de doute sur un billet : **Billets** → rechercher le code → voir l'historique.

## 3. Fiche d'anomalie

| N° | Date / heure | Rôle | Écran | Ce qui a été fait | Résultat attendu | Résultat obtenu | Capture |
|---|---|---|---|---|---|---|---|
| 1 | | | | | | | |
| 2 | | | | | | | |

## 4. Fin de test

1. L'administrateur télécharge une sauvegarde finale.
2. Si vous voulez repartir de zéro pour la production, arrêtez le serveur, renommez le dossier `data/` (sans le supprimer, il sert d'archive), puis redémarrez : le serveur revient à l'installation.

## Invitations numériques (2.13.0) : parcours à essayer à la main

1. Menu **Invitations**, sans vous connecter : nom, téléphone, confidentialité, événement (catégorie, date, lieu, personnes à l'honneur, photo).
2. Onglet **Modèle** : un des 10 modèles ou « Créer le mien » (aperçu en direct, contrôle de lisibilité).
3. **Commander** : par groupe (nom de table + invités) puis par individu ; le total affiché est de **0,62 $ par invité**. En mode test, « Simuler le paiement ».
4. Après paiement : invitations émises, SMS visibles dans la console du serveur (mode essai), **lien personnel** affiché en haut et envoyé par SMS.
5. Ouvrez le lien d'un invité : carte, confirmer ou décliner, « Ajouter à mon calendrier ».
6. Tableau de bord : réponses, relance, correction, **Régénérer le QR** (l'ancien lien ne marche plus), export CSV.
7. Portique : un QR hors de la fenêtre (plus de 12 h avant) est refusé ; dans la fenêtre il entre une seule fois ; rejoué : fraude.
8. Automatique : `npm run test:invitations-hotes`, `test:invites-sans-compte`, `test:securite-invitations`, `test:kyc-hotes`, `test:deploiement`.
9. Après déploiement : `bash deploy/verifier-deploiement.sh https://votre-domaine`.

## Test limité en conditions réelles (3.0.0)

Pour le test avec de vrais paiements, de vrais SMS et les téléphones des agents, suivez [TEST-LIMITE-3.10.92.md](TEST-LIMITE-3.10.92.md).
