# Ticket Nde Biso — Procédure de test limité

Chris Kamanda · 13 novembre 2026 · application en version 3.10.92

> Ce guide décrit comment ouvrir Ticket Nde Biso au public **à petite échelle** avant un lancement général : un seul événement réel, quelques dizaines de personnes, de petits montants. Le but est de vérifier, avec de vrais téléphones, de vrais SMS et de vrais paiements Mobile Money, ce que les tests automatiques ne peuvent pas prouver. Il remplace la procédure 3.0.0 et intègre les nouveautés de la 3.10.92 : publication à 3 $, invitation à 0,60 $, aperçu obligatoire, trois comptes Mobile Money, reversement en quatre validations, protection anti-copie. Les captures viennent d'une instance de démonstration (données d'essai).

## 1. Où en est-on ?

Contrôles automatiques de la 3.10.92, rejoués le 13 novembre 2026 : **47 suites, 2 141 vérifications, 0 échec**. Sonde de sécurité sur un serveur réel : 37 contrôles sur 37. Capacité : voir le rapport d'analyse performance et sécurité.

Restent à valider **en réel**, ce que ce test limité sert à faire : FlexPay (vrai paiement), SMS, MySQL, Docker, HTTPS, l'interface sur écran (téléphone et ordinateur) et le scan avec la caméra de l'application Android.

| Prérequis | État au 13 novembre 2026 |
| --- | --- |
| Version 3.10.92 publiée (serveur prêt à lancer + APK) | oui (release v3.10.92) |
| Corrections de la branche `version-3.10.93` (affichage des 3 $ et du badge « 3 comptes ») | non fusionnées : la CI GitHub est bloquée par la facturation du compte |
| Contrat FlexPay, compte SMS, serveur et nom de domaine | à faire |

**Décision à prendre avant de commencer** : régler la facturation GitHub, fusionner les corrections de la branche `version-3.10.93` et publier une version qui les contient (sinon l'espace hôte annonce encore 3 $ de publication pour un événement déjà publié, et le badge des comptes Mobile Money peut afficher « 4 comptes »). Ce sont des défauts d'affichage, sans effet sur les montants facturés.

## 2. Cadre du test (à fixer avant de commencer)

| Élément | Recommandation |
| --- | --- |
| Durée | 2 semaines (1 semaine de préparation, l'événement, 3 jours d'analyse) |
| Événements | 1 seul, organisé par une personne de confiance |
| Participants | 30 à 200 billets ou invitations |
| Agents de contrôle | 2 ou 3, avec leur téléphone Android |
| Argent | montants faibles ; premier paiement de 1 $ ou moins, fait par vous-même |
| Invitations | 1 hôte pilote, 20 à 50 invitations : **0,60 $ par invitation** (30 invitations : 18 $) ; si l'Administrateur ou le Chef d'entreprise a **activé le paiement de publication** (désactivé par défaut), **+ 3 $ une seule fois** (21 $) |
| Reversement | un reversement d'essai de petit montant à la fin, pour tester les quatre validations |
| Équipe d'astreinte | 1 personne technique joignable pendant l'événement |

Informez les participants qu'il s'agit d'une phase pilote (message SMS ou affiche) et donnez-leur un numéro d'assistance.

![Page publique des invitations](entreprise/images/formation/inv-public.jpg)

*Ce que voit l'hôte pilote : tarifs de la page publique (3 $ de publication, 0,60 $ par invitation)*

## 3. Avant de commencer : les 10 prérequis

1. **Serveur** : une machine avec Docker (2 vCPU et 4 Go de mémoire suffisent), ou le NAS Synology décrit dans [DEPLOIEMENT-SYNOLOGY.md](DEPLOIEMENT-SYNOLOGY.md).
2. **Nom de domaine** avec un enregistrement DNS `A` vers le serveur. HTTPS est obligatoire (la caméra du téléphone et les cookies sécurisés l'exigent).
3. **MySQL 8** ou MariaDB (fourni dans Docker, route A).
4. **Clé `TNB_DATA_KEY`** générée avec `openssl rand -hex 32`, **recopiée hors du serveur** (coffre-fort de mots de passe). Sans elle, les sauvegardes sont irrécupérables.
5. **Compte marchand FlexPay** en mode `live`, avec l'adresse de retour `https://<votre domaine>/api/payments/flexpay/callback` déclarée chez FlexPay. Le numéro Mobile Money déclaré chez FlexPay est le **compte d'encaissement des achats en ligne** de l'entreprise.
6. **Fournisseur de SMS** (Africa's Talking ou votre agrégateur) avec un nom d'expéditeur validé, et du crédit : il envoie le code de vérification des téléphones, les invitations et les rappels.
7. **Messagerie e-mail (SMTP)** : obligatoire, elle envoie le lien de vérification de chaque nouveau compte. Facultatif : `GOOGLE_CLIENT_ID` pour « Vérifier avec Google ».
8. **Téléphones Android** des agents (Android 7 ou plus) avec appareil photo qui fonctionne.
9. **Trois numéros Mobile Money de l'entreprise** (M-Pesa, Orange Money, Airtel Money) et un téléphone avec du crédit pour vos propres paiements de test.
10. **Sauvegarde** : un endroit hors du serveur où copier les sauvegardes (`BACKUP_MIRROR_DIR` ou copie manuelle).

## 4. Procédure pas à pas

### Étape 1 : installer (J-14)

1. Récupérez la version 3.10.92 (onglet **Releases** du dépôt) ou le code de la branche `main`.
2. Copiez `deploy/.env.production.example` en `deploy/.env.production`, remplissez-le (domaine, `SETUP_CODE`, `TNB_DATA_KEY`, mots de passe MySQL, FlexPay, SMS, SMTP), puis `chmod 600 deploy/.env.production`.
3. Lancez `npm run preflight` : il doit ne signaler **aucune erreur**. Lisez chaque avertissement (SMS absent, adresse publique privée, identifiant Google mal formé).
4. Installez : `sudo bash deploy/install.sh` (route A).
5. Contrôlez : `bash deploy/verifier-deploiement.sh https://<votre domaine>`. Les 19 contrôles doivent passer.

![Contrôle avant production](entreprise/images/rapport/capture-preflight.png)

*Le contrôle avant production sur une machine non configurée : 11 points bloquants à corriger avant l'installation*

![Contrôle après déploiement](entreprise/images/rapport/capture-verifier.png)

*Le contrôle après déploiement : 19 contrôles réussis*

**À savoir (3.10.92).** Depuis la protection anti-copie, un outil qui interroge les **pages** avec `curl`, `wget` ou un navigateur sans interface reçoit l'erreur 403. `verifier-deploiement.sh` et la supervision `/api/health` restent admis. Si vous écrivez votre propre contrôle, donnez-lui un nom de navigateur normal.

### Étape 2 : configurer (J-12)

1. Ouvrez le site, créez le premier administrateur avec le `SETUP_CODE`, activez sa double authentification.
2. Créez le Chef d'entreprise et l'Admin financier.
3. Dans Finance, ouvrez « Modifier les comptes » et renseignez les **trois comptes Mobile Money** (numéro et titulaire pour M-Pesa, Orange Money, Airtel Money). Choisissez le compte d'encaissement des achats en ligne et le compte des commissions : ils doivent être sur deux opérateurs différents. Aucun versement n'est possible tant que les trois comptes ne sont pas configurés.
4. Dans Administration → Tarifs et contact, vérifiez les commissions (8, 12 et 22 %), le **prix d'une invitation (0,60 $)** et les **frais de publication (3 $, désactivés par défaut : décidez de les activer ou non dans Revenus invitations)**.
5. Créez l'organisateur pilote et validez son compte (KYC).
6. Créez les comptes des agents et leur mot de passe provisoire.
7. Faites une **sauvegarde** manuelle, copiez-la hors du serveur, puis testez sa restauration sur une autre machine.

![Comptes Mobile Money](entreprise/images/formation/fin-comptes.jpg)

*Finance : les trois comptes Mobile Money de l'entreprise*

![Tarifs](entreprise/images/formation/adm-tarifs.jpg)

*Administration : prix d'une invitation, frais de publication, paliers*

### Étape 3 : tests réels avec vous-même (J-10 à J-7)

Faites chaque scénario avec de vrais téléphones et notez le résultat.

![Paiement](entreprise/images/formation/payer.jpg)

*Scénarios 1 et 2 : le paiement Mobile Money (confirmation sur le téléphone)*

![Aperçu avant paiement](entreprise/images/formation/apercu-carte.jpg)

*Scénarios 3 et 16 : l'aperçu de la carte de l'invité avant paiement*

![Suivi de l'hôte](entreprise/images/formation/hote-suivi.jpg)

*Scénarios 4 et 5 : le suivi des invitations par l'hôte (réponses, présence, renvoi du SMS)*

| N° | Scénario | Résultat attendu |
| --- | --- | --- |
| 1 | Acheter 1 billet avec Mobile Money (petit montant) | Paiement demandé sur le téléphone, billet reçu après confirmation, SMS reçu |
| 2 | Fermer la page pendant le paiement puis payer | Le billet est quand même émis une seule fois |
| 3 | Créer une invitation sans compte (1 invité), regarder l'aperçu, cocher « J'ai vérifié l'aperçu », payer **3 $ + 0,60 $** | Rien n'existe avant le paiement ; après : carte, QR, SMS avec lien |
| 4 | Perdre le lien personnel, demander le renvoi | SMS reçu avec le lien |
| 5 | L'invité ouvre le lien de confirmation, répond « Je viens » | Réponse visible dans le tableau de bord de l'hôte |
| 6 | Scanner le billet à l'entrée (application Android) | « ENTRÉE OK » |
| 7 | Scanner le même billet une 2e fois | « DÉJÀ ENTRÉ » |
| 8 | Scanner une invitation 1 jour avant l'événement | « TROP TÔT » |
| 9 | Scanner une invitation le jour J | « INVITATION OK » |
| 10 | Régénérer le QR d'une invitation, scanner l'ancien | L'ancien QR est refusé |
| 11 | Couper le Wi-Fi du téléphone de l'agent | « CONNEXION REQUISE » (sauf si le hors ligne est autorisé pour l'événement) |
| 12 | Se connecter avec 6 mauvais mots de passe | Limitation de débit, pas de blocage définitif du compte légitime |
| 13 | Ouvrir « Revenus invitations » (Chef d'entreprise ou administrateur) après le paiement du scénario 3 | Revenu = 3 $ de publication (si le paiement est activé) + 0,60 $ × invitations payées ; l'événement et son créateur (nom, téléphone) apparaissent ; l'export CSV s'ouvre |
| 14 | Créer un compte client avec une adresse Gmail | Compte bloqué ; SMS reçu avec un code à 6 chiffres et e-mail reçu avec un lien ; code saisi puis « Confirmer » sur la page : l'achat devient possible |
| 15 | Idem, puis « Vérifier avec Google » avec le compte Google de la même adresse | E-mail validé tout de suite (une autre adresse Google est refusée) ; le code SMS reste à saisir |
| 16 | Dans l'espace hôte, essayer de payer sans avoir coché « J'ai vérifié l'aperçu » | Paiement impossible tant que la case n'est pas cochée |
| 17 | Faire une **deuxième** commande d'invitations pour le même événement | Seuls 0,60 $ par invitation sont facturés ; les 3 $ ne sont plus demandés |
| 18 | Ouvrir le site avec un navigateur normal, puis lancer `curl https://<domaine>/` | Navigateur : page servie ; `curl` : « Accès refusé » (403) ; `/api/health` répond 200 |
| 19 | Dans Finance, ouvrir les trois comptes Mobile Money | Trois comptes configurés ; encaissement et commissions sur deux opérateurs différents |
| 20 | En fin de pilote, demander un reversement d'essai de petit montant et le faire passer par les quatre étapes | Chef d'entreprise, responsable commercial, administrateur, puis Admin financier ; référence du transfert enregistrée |

Si un paiement réel n'est pas confirmé ou n'émet pas le billet, **arrêtez** et analysez le journal d'audit avant de continuer.

![Journal d'audit](entreprise/images/formation/adm-audit.jpg)

*Le journal d'audit : on y retrouve chaque commande, chaque changement de tarif, chaque validation*

![Revenus des invitations](entreprise/images/formation/adm-revinv.jpg)

*Scénario 13 : les revenus des invitations par événement et par créateur (les paiements simulés ne comptent pas)*

### Étape 4 : application Android des agents (J-7)

1. Sur le téléphone de l'agent, téléchargez l'APK « Ticket Nde Biso (agents) » de la version 3.10.92 depuis l'onglet **Releases** (autorisez l'installation depuis cette source si Android le demande).
2. Ouvrez l'application, saisissez l'adresse `https://<votre domaine>`, connectez-vous, changez le mot de passe provisoire.
3. Choisissez l'événement et le portique. Autorisez l'appareil photo.
4. Testez le scan, la lampe, la saisie manuelle d'un code, et le retour du réseau (les scans en attente partent seuls).
5. **Conservez la même clé de signature** pour toutes les versions de l'APK : sinon les téléphones ne pourront plus mettre l'application à jour.

![Portique](entreprise/images/formation/orga-portique.jpg)

*Le portique de la version web : même logique que l'application Android*

### Étape 5 : répétition générale (J-2)

1. Tous les agents, chacun à son portique, scannent 10 billets de test de leur propre poche.
2. Vérifiez les compteurs « entrés » sur le tableau de bord.
3. Faites une sauvegarde et notez l'espace disque libre.

### Étape 6 : le jour de l'événement

1. Arrivez 2 h avant. Contrôlez la santé du site et la connexion de chaque agent.
2. Gardez le tableau de bord de l'administrateur ouvert (entrées, refus, tentatives).
3. En cas de panne de réseau : suivez la règle de l'événement (blocage ou hors ligne autorisé) et ne laissez jamais entrer sans vérification.
4. Notez chaque incident (heure, personne, message affiché).

![Tableau de bord de supervision](entreprise/images/formation/adm-tableau.jpg)

*Le tableau de bord à garder ouvert le jour J*

### Étape 7 : après l'événement (J+1 à J+3)

1. Faites un export de rapprochement (Finance) et comparez-le au relevé FlexPay : **chaque paiement réel doit correspondre à un billet**.
2. Comparez les SMS envoyés au crédit consommé.
3. Relisez le journal d'audit et les refus au portique.
4. Faites passer le **reversement d'essai** par les quatre étapes (scénario 20).
5. Faites une sauvegarde finale.
6. Remplissez la fiche de décision du chapitre 7.

![Reversements](entreprise/images/formation/orga-rev.jpg)

*Le circuit de reversement vu par l'organisateur*

## 5. Conseils pour limiter les risques

- **Commencez fermé** : n'annoncez pas le site publiquement avant la répétition générale. Donnez le lien seulement aux participants du pilote.
- **Un seul événement et un seul organisateur** : un problème reste isolé.
- **Petits montants** : tant que le rapprochement n'a pas été fait, ne dépassez pas quelques centaines de dollars encaissés.
- **Gardez la double authentification** (`REQUIRE_2FA=true`) pour l'administration et les organisateurs.
- **Surveillez le crédit SMS** : sans SMS, ni vérification de compte ni envoi des invitations. Prévoyez 3 à 4 SMS par invitation (lien, rappel, éventuelle régénération).
- **Invitations sans compte** : le risque d'abus (créations en masse) est limité par des plafonds, le paiement préalable et la purge à 24 h. Pendant le pilote, surveillez le nombre d'hôtes non payés dans le tableau de bord ; si un abus apparaît, ajoutez un code SMS avant paiement.
- **Remboursements** : décidez avant le pilote de la règle (les invitations émises ne sont pas remboursées ; l'annulation d'un événement rembourse les billets). Affichez-la sur la page Tarifs.
- **Frais de publication** : si le paiement de publication est activé, expliquez à l'hôte pilote que les 3 $ sont dus une seule fois par événement, avec la première commande, et qu'ils ne sont pas remboursés.
- **Mises à jour** : n'installez aucune mise à jour dans les 48 h avant l'événement. Pour le reste, utilisez `deploy/mettre-a-jour.sh` (sauvegarde et retour arrière automatiques).
- **Sauvegardes** : une avant l'événement, une juste après, une copie hors serveur à chaque fois.
- **Vos propres outils de contrôle** : donnez-leur un nom de navigateur normal pour qu'ils ne soient pas bloqués par la protection anti-copie.

## 6. Plan de retour arrière

| Problème | Action |
| --- | --- |
| Paiements non confirmés ou billets non émis | Suspendre la vente en ligne de l'événement, contacter FlexPay, conserver les références |
| SMS non reçus | Vérifier le crédit et le nom d'expéditeur ; les invitations restent consultables par le lien de l'hôte |
| Site indisponible | `bash deploy/verifier-deploiement.sh`, journaux Docker ; au besoin `deploy/mettre-a-jour.sh` pour revenir à l'image précédente |
| Mauvaise mise à jour | Le script revient seul en arrière si la vérification échoue ; sinon restaurez la dernière sauvegarde (Administration → Sauvegardes) |
| Soupçon de fraude | Bloquer le billet ou l'invitation, annuler la commande, lire le journal d'audit |
| Panne de réseau à l'entrée | Appliquer la règle de l'événement ; sans autorisation de hors ligne, ne pas laisser entrer sans vérification |
| Un visiteur légitime reçoit « Accès refusé » (403) | Vérifier son navigateur ou son réseau d'entreprise ; la protection anti-copie ne bloque que les robots et les scripts ; au besoin le renseigner à l'équipe technique |
| Ancienne configuration à quatre comptes Mobile Money | La refaire dans Finance avec les trois comptes ; aucun versement tant que ce n'est pas fait |

## 7. Critères de décision (go / no-go pour le lancement général)

| Critère | Seuil |
| --- | --- |
| Paiements réels ayant émis le bon billet | 100 % |
| Doubles entrées constatées au portique | 0 |
| Écart entre relevé FlexPay et rapprochement | 0 |
| Revenu affiché dans « Revenus invitations » = paiements FlexPay d'invitations (publication comprise) | écart 0 |
| Frais de publication demandés une seule fois par événement (s'ils sont activés) | oui |
| SMS d'invitation reçus dans les 2 minutes | 95 % ou plus |
| Reversement d'essai passé par les 4 étapes, avec référence du transfert | oui |
| Incidents bloquants non résolus | 0 |
| Agents capables de scanner sans aide après la répétition | tous |
| Visiteurs légitimes bloqués par la protection anti-copie | 0 |
| Ouverture de la vente : temps de connexion et d'achat constaté par le test (essai à plusieurs téléphones en même temps) | moins de 5 s |

Si un seuil n'est pas atteint : corrigez, répétez un 2e pilote plus court, puis seulement lancez.

**Fiche de décision (à remplir)**

| Rubrique | À compléter |
| --- | --- |
| Date de l'événement pilote | \[ \] |
| Billets vendus / invitations payées | \[ \] / \[ \] |
| Montant encaissé | \[ \] $ |
| Incidents (heure, cause, solution) | \[ \] |
| Critères atteints | \[ \] sur 11 |
| Décision | go / pilote 2 / no-go |
| Signature du Chef d'entreprise | \[ \] |

## 8. Ce que cette version ne couvre pas

- Le paiement des invitations en francs congolais (CDF) n'existe pas encore (dollars seulement).
- Le code SMS de vérification avant le paiement d'une invitation n'est pas activé.
- L'application Android ne gère que le scan (pas la vente).
- Un test d'intrusion par un tiers indépendant reste recommandé avant le lancement général.
- L'aperçu obligatoire est un contrôle de l'interface ; le serveur reste seul juge du montant.
- La protection anti-copie n'arrête que les robots qui s'annoncent ; elle n'est pas un blindage.
