# Mise en ligne pour un test limité (version 3.0.0)

Ce guide décrit comment ouvrir Ticket Nde Biso au public **à petite échelle** avant un lancement général : un seul événement réel, quelques dizaines de personnes, de petits montants. Le but est de vérifier, avec de vrais téléphones, de vrais SMS et de vrais paiements Mobile Money, ce que les tests automatiques ne peuvent pas prouver.

Les contrôles automatiques de la version 3.0.0 sont passés (43 suites, 1 933 vérifications, voir README ; version 3.0.1). Restent à valider en réel : FlexPay, SMS, MySQL, Docker, l'interface sur écran et le scan avec la caméra de l'application Android.

## 1. Cadre du test (à fixer avant de commencer)

| Élément | Recommandation |
|---|---|
| Durée | 2 semaines (1 semaine de préparation, l'événement, 3 jours d'analyse) |
| Événements | 1 seul, organisé par une personne de confiance |
| Participants | 30 à 200 billets ou invitations |
| Agents de contrôle | 2 ou 3, avec leur téléphone Android |
| Argent | montants faibles ; premier paiement de 1 $ ou moins, fait par vous-même |
| Invitations | 1 hôte pilote, 20 à 50 invitations (0,62 $ chacune) |
| Équipe d'astreinte | 1 personne technique joignable pendant l'événement |

Informez les participants qu'il s'agit d'une phase pilote (message SMS ou affiche) et donnez-leur un numéro d'assistance.

## 2. Avant de commencer : les 10 prérequis

1. **Serveur** : une machine avec Docker (2 vCPU et 4 Go de mémoire suffisent), ou le NAS Synology décrit dans [DEPLOIEMENT-SYNOLOGY.md](DEPLOIEMENT-SYNOLOGY.md).
2. **Nom de domaine** avec un enregistrement DNS `A` vers le serveur. HTTPS est obligatoire (la caméra du téléphone et les cookies sécurisés l'exigent).
3. **MySQL 8** ou MariaDB (fourni dans Docker, route A).
4. **Clé `TNB_DATA_KEY`** générée avec `openssl rand -hex 32`, **recopiée hors du serveur** (coffre-fort de mots de passe). Sans elle, les sauvegardes sont irrécupérables.
5. **Compte marchand FlexPay** en mode `live`, avec l'adresse de retour `https://<votre domaine>/api/payments/flexpay/callback` déclarée chez FlexPay.
6. **Fournisseur de SMS** (Africa's Talking ou votre agrégateur) avec un nom d'expéditeur validé, et du crédit : il envoie le code OTP de vérification des téléphones, les invitations et les rappels.
7. **Messagerie e-mail (SMTP)** : obligatoire, elle envoie le lien de vérification de chaque nouveau compte. Facultatif : `GOOGLE_CLIENT_ID` pour « Vérifier avec Google ».
8. **Téléphones Android** des agents (Android 7 ou plus) avec appareil photo qui fonctionne.
9. **Carte bancaire ou Mobile Money** pour vos propres paiements de test.
10. **Sauvegarde** : un endroit hors du serveur où copier les sauvegardes (`BACKUP_MIRROR_DIR` ou copie manuelle).

## 3. Procédure pas à pas

### Étape 1 : installer (J-14)

1. Récupérez la version 3.0.0 (onglet **Releases** du dépôt) ou le code de la branche `main`.
2. Copiez `deploy/.env.production.example` en `deploy/.env.production`, remplissez-le (domaine, `SETUP_CODE`, `TNB_DATA_KEY`, mots de passe MySQL, FlexPay, SMS, SMTP), puis `chmod 600 deploy/.env.production`.
3. Lancez `npm run preflight` : il doit ne signaler **aucune erreur**. Lisez chaque avertissement (SMS absent, adresse publique privée, identifiant Google mal formé).
4. Installez : `sudo bash deploy/install.sh` (route A).
5. Contrôlez : `bash deploy/verifier-deploiement.sh https://<votre domaine>`. Les 19 contrôles doivent passer.

### Étape 2 : configurer (J-12)

1. Ouvrez le site, créez le premier administrateur avec le `SETUP_CODE`, activez sa double authentification.
2. Créez le Chef d'entreprise et l'Admin financier (comptes Mobile Money de l'entreprise : numéros chiffrés).
3. Vérifiez les taux de commission (8, 12 et 22 %) et le tarif d'invitation (0,62 $).
4. Créez l'organisateur pilote et validez son compte (KYC).
5. Créez les comptes des agents et leur mot de passe provisoire.
6. Faites une **sauvegarde** manuelle, copiez-la hors du serveur, puis testez sa restauration sur une autre machine.

### Étape 3 : tests réels avec vous-même (J-10 à J-7)

Faites chaque scénario avec de vrais téléphones et notez le résultat.

| N° | Scénario | Résultat attendu |
|---|---|---|
| 1 | Acheter 1 billet avec Mobile Money (petit montant) | Paiement demandé sur le téléphone, billet reçu après confirmation, SMS reçu |
| 2 | Fermer la page pendant le paiement puis payer | Le billet est quand même émis une seule fois |
| 3 | Créer une invitation sans compte (1 invité) et payer 0,62 $ | Rien n'existe avant le paiement ; après : carte, QR, SMS avec lien |
| 4 | Perdre le lien personnel, demander le renvoi | SMS reçu avec le lien |
| 5 | L'invité ouvre le lien de confirmation, répond « Je viens » | Réponse visible dans le tableau de bord de l'hôte |
| 6 | Scanner le billet à l'entrée (application Android) | « ENTRÉE OK » |
| 7 | Scanner le même billet une 2e fois | « DÉJÀ ENTRÉ » |
| 8 | Scanner une invitation 1 jour avant l'événement | « TROP TÔT » |
| 9 | Scanner une invitation le jour J | « INVITATION OK » |
| 10 | Régénérer le QR d'une invitation, scanner l'ancien | L'ancien QR est refusé |
| 11 | Couper le Wi-Fi du téléphone de l'agent | « Connexion requise » (sauf si le hors ligne est autorisé pour l'événement) |
| 12 | Se connecter avec 6 mauvais mots de passe | Limitation de débit, pas de blocage définitif du compte légitime |
| 13 | Ouvrir « Revenus invitations » (Chef d'entreprise ou administrateur) après le paiement du scénario 3 | Revenu = 0,62 $ × invitations payées ; l'événement et son créateur (nom, téléphone) apparaissent ; l'export CSV s'ouvre |
| 14 | Créer un compte client avec une adresse Gmail | Compte bloqué ; SMS reçu avec un code à 6 chiffres et e-mail reçu avec un lien ; code saisi puis « Confirmer » sur la page : l'achat devient possible |
| 15 | Idem, puis « Vérifier avec Google » avec le compte Google de la même adresse | E-mail validé tout de suite (une autre adresse Google est refusée) ; le code SMS reste à saisir |

Si un paiement réel n'est pas confirmé ou n'émet pas le billet, **arrêtez** et analysez le journal d'audit avant de continuer.

### Étape 4 : application Android des agents (J-7)

1. Sur le téléphone de l'agent, téléchargez l'APK « Ticket Nde Biso (agents) 3.0.0 » depuis l'onglet **Releases** (autorisez l'installation depuis cette source si Android le demande).
2. Ouvrez l'application, saisissez l'adresse `https://<votre domaine>`, connectez-vous, changez le mot de passe provisoire.
3. Choisissez l'événement et le portique. Autorisez l'appareil photo.
4. Testez le scan, la lampe, la saisie manuelle d'un code, et le retour du réseau (les scans en attente partent seuls).
5. **Conservez la même clé de signature** pour toutes les versions de l'APK : sinon les téléphones ne pourront plus mettre l'application à jour.

### Étape 5 : répétition générale (J-2)

1. Tous les agents, chacun à son portique, scannent 10 billets de test de leur propre poche.
2. Vérifiez les compteurs « entrés » sur le tableau de bord.
3. Faites une sauvegarde et notez l'espace disque libre.

### Étape 6 : le jour de l'événement

1. Arrivez 2 h avant. Contrôlez la santé du site et la connexion de chaque agent.
2. Gardez le tableau de bord de l'administrateur ouvert (entrées, refus, tentatives).
3. En cas de panne de réseau : suivez la règle de l'événement (blocage ou hors ligne autorisé) et ne laissez jamais entrer sans vérification.
4. Notez chaque incident (heure, personne, message affiché).

### Étape 7 : après l'événement (J+1 à J+3)

1. Faites un export de rapprochement (Finance) et comparez-le au relevé FlexPay : **chaque paiement réel doit correspondre à un billet**.
2. Comparez les SMS envoyés au crédit consommé.
3. Relisez le journal d'audit et les refus au portique.
4. Faites une sauvegarde finale.
5. Remplissez la fiche de décision ci-dessous.

## 4. Conseils pour limiter les risques

- **Commencez fermé** : n'annoncez pas le site publiquement avant la répétition générale. Donnez le lien seulement aux participants du pilote.
- **Un seul événement et un seul organisateur** : un problème reste isolé.
- **Petits montants** : tant que le rapprochement n'a pas été fait, ne dépassez pas quelques centaines de dollars encaissés.
- **Gardez la double authentification** (`REQUIRE_2FA=true`) pour l'administration et les organisateurs.
- **Surveillez le crédit SMS** : sans SMS, ni vérification de compte ni envoi des invitations. Prévoyez 3 à 4 SMS par invitation (lien, rappel, éventuelle régénération).
- **Invitations sans compte** : le risque d'abus (créations en masse) est limité par des plafonds, le paiement préalable et la purge à 24 h. Pendant le pilote, surveillez le nombre d'hôtes non payés dans le tableau de bord ; si un abus apparaît, ajoutez un code SMS avant paiement.
- **Remboursements** : décidez avant le pilote de la règle (les invitations émises ne sont pas remboursées ; l'annulation d'un événement rembourse les billets). Affichez-la sur la page Tarifs.
- **Mises à jour** : n'installez aucune mise à jour dans les 48 h avant l'événement. Pour le reste, utilisez `deploy/mettre-a-jour.sh` (sauvegarde et retour arrière automatiques).
- **Sauvegardes** : une avant l'événement, une juste après, une copie hors serveur à chaque fois.

## 5. Plan de retour arrière

| Problème | Action |
|---|---|
| Paiements non confirmés ou billets non émis | Suspendre la vente en ligne de l'événement, contacter FlexPay, conserver les références |
| SMS non reçus | Vérifier le crédit et le nom d'expéditeur ; les invitations restent consultables par le lien de l'hôte |
| Site indisponible | `bash deploy/verifier-deploiement.sh`, journaux Docker ; au besoin `deploy/mettre-a-jour.sh` pour revenir à l'image précédente |
| Mauvaise mise à jour | Le script revient seul en arrière si la vérification échoue ; sinon restaurez la dernière sauvegarde (Administration → Sauvegardes) |
| Soupçon de fraude | Bloquer le billet ou l'invitation, annuler la commande, lire le journal d'audit |
| Panne de réseau à l'entrée | Appliquer la règle de l'événement ; sans autorisation de hors ligne, ne pas laisser entrer sans vérification |

## 6. Critères de décision (go / no-go pour le lancement général)

| Critère | Seuil |
|---|---|
| Paiements réels ayant émis le bon billet | 100 % |
| Doubles entrées constatées au portique | 0 |
| Écart entre relevé FlexPay et rapprochement | 0 |
| Revenu affiché dans « Revenus invitations » = paiements FlexPay d'invitations | écart 0 |
| SMS d'invitation reçus dans les 2 minutes | 95 % ou plus |
| Incidents bloquants non résolus | 0 |
| Agents capables de scanner sans aide après la répétition | tous |
| Ouverture de la vente : temps de connexion et d'achat constaté par le test (essai à plusieurs téléphones en même temps) | moins de 5 s |

Si un seuil n'est pas atteint : corrigez, répétez un 2e pilote plus court, puis seulement lancez.

## 7. Ce que cette version ne couvre pas

- Le paiement des invitations en francs congolais (CDF) n'existe pas encore (dollars seulement).
- Le code SMS de vérification avant le paiement d'une invitation n'est pas activé.
- L'application Android ne gère que le scan (pas la vente).
- Un test d'intrusion par un tiers indépendant reste recommandé avant le lancement général.
