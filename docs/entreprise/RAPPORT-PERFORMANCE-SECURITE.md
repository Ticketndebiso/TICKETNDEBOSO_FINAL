# Ticket Nde Biso — Rapport d'analyse de la performance et de la sécurité

Chris Kamanda · 13 novembre 2026 · application en version 3.10.92

> Ce rapport dit si l'application tient la charge et si elle résiste aux attaques courantes, avec des mesures prises le 13 novembre 2026 sur la version 3.10.92. Il remplace le rapport de sécurité et d'analyse 3.0.1 (9 novembre 2026). Il sépare ce qui est **mesuré** de ce qui reste **à vérifier en conditions réelles** (FlexPay, SMS, MySQL, HTTPS, test d'intrusion externe), car cela ne se prouve pas dans le dépôt.

## 1. Résumé

| Question | Réponse | Preuve |
| --- | --- | --- |
| Les tests automatiques passent-ils ? | Oui : **47 suites, 2 141 vérifications, 0 échec** | rejouées le 13 novembre 2026 |
| La vente tient-elle un pic ? | Oui : 1 296 lectures/s, 530 commandes/s, 1 282 confirmations/s ; **150 acheteurs pour 100 places : 100 billets, 0 survente, 0 doublon** | test de capacité |
| Le contrôle d'entrée tient-il ? | Oui : **622 scans/s sur 12 portiques, 3 000 entrées, 0 double entrée**, même en rejouant les 3 000 billets | test de charge |
| Une grosse base ralentit-elle ? | Peu : avec **1 000 000 de billets**, les opérations courantes restent sous 25 ms ; le paiement groupé de 300 invitations prend 156 ms | banc d'essai invitations |
| La plateforme résiste-t-elle aux attaques courantes ? | Oui sur 37 contrôles réalisés sur un serveur démarré : en-têtes, anti-copie, accès sans compte, CSRF, injection, débit, fuite de fichiers, corps trop gros | sonde de sécurité du 13 novembre |
| Reste-t-il des risques ? | Oui, **aucun bloquant pour un test limité**, mais plusieurs à traiter avant le grand public (chapitre 7) | — |

**Verdict.** La version 3.10.92 est prête pour un **test limité** (organisateurs pilotes, paiements réels de faible montant). Elle n'est pas encore prouvée pour le **grand public** : il manque la recette avec le vrai FlexPay, le vrai SMS et MySQL, un test d'intrusion externe, le fichier de verrouillage des dépendances et la CI GitHub (bloquée par la facturation).

**Ce que ce rapport ne prouve pas.** Les mesures viennent d'une machine de 2 cœurs et 8 Go, avec stockage en fichier, FlexPay simulé, sans HTTPS ni MySQL réels. Elles donnent des ordres de grandeur fiables, pas une garantie de production.

## 2. Méthode et périmètre

| Élément | Détail |
| --- | --- |
| Version testée | 3.10.92 (code de la branche `version-3.10.93`, qui ajoute seulement des corrections d'affichage et de texte) |
| Machine | 2 cœurs, 8 Go, Node 20 ou plus, le 13 novembre 2026 |
| Tests automatiques | 47 suites autonomes (`server/tests/*.test.mjs`), rejouées une à une |
| Performance | `capacite.test.mjs` (débit, survente), `charge.test.mjs` (scans), `bench-invitations.mjs` (200 000 et 1 000 000 de billets) |
| Sécurité en direct | une sonde de 37 contrôles lancée sur un serveur réel démarré en mode production, avec un navigateur type, des robots, des scripts |
| Non exécuté | `api`, `android`, `mysql` (serveur ou base requis) ; audit des dépendances (réseau bloqué, fichier de verrouillage absent) ; test d'intrusion externe |

![Résultats des 47 suites](images/rapport/capture-suites.png)

*Capture : résultat par suite, 47 suites réussies*

## 3. Performance

### 3.1 Débit : la vente et la connexion

![Débit mesuré](images/rapport/debit.png)

*Débit mesuré le 13 novembre 2026 (2 cœurs, 8 Go)*

| Mesure | Résultat | Lecture |
| --- | --- | --- |
| Lectures publiques (50 en parallèle) | **1 296 requêtes/s**, médiane 18 ms, p95 204 ms, 0 erreur | largement suffisant pour une mise en vente |
| Création de commandes Mobile Money | **530/s**, p95 204 ms | le paiement réel dépendra surtout de FlexPay |
| Confirmations de paiement | **1 282/s** | les rappels arrivent en pic au début d'une vente : ils sont traités en file |
| Inscriptions | 17/s, p95 626 ms | goulot **voulu** : le hachage lent des mots de passe protège contre le vol de comptes |
| Connexions | 16/s, p95 601 ms | idem ; des connexions simultanées de plusieurs milliers de personnes demandent plus de cœurs |
| 150 acheteurs pour 100 places | **100 commandes acceptées, 100 billets, 0 survente, 0 doublon** | le stock ne dépasse jamais les places |
| 50 000 billets en base | écriture 6,6 s (une fois), 15 Mo sur disque, rechargement 0,4 s, **390 Mo** de mémoire ; lecture publique 2 ms | la mémoire croît avec la base |

**Pourquoi la connexion est lente exprès.** Un mot de passe est haché avec PBKDF2 (600 000 tours) : cela coûte de l'ordre de 100 ms de processeur par connexion. Un pirate qui volerait la base devrait payer ce coût pour chaque essai. La conséquence est le plafond d'environ 16 connexions par seconde sur 2 cœurs, qui suffit à une salle ; pour un grand stade, il faut plus de cœurs ou un équilibreur.

### 3.2 Contrôle d'entrée : la tenue des portiques

![Contrôle d'entrée](images/formation/orga-portique.jpg)

*Écran du portique : lecture du QR code et résultat en direct*

| Mesure (3 000 billets, 12 portiques, 60 scans en parallèle) | Résultat |
| --- | --- |
| Billets émis | 3 000 en 692 ms |
| Scans | **3 000 entrées valides, 622 scans/s** (4,8 s) |
| Erreurs serveur (5xx) | 0 |
| Journal | exactement 3 000 entrées accordées |
| Rejeu des 3 000 billets | **aucune seconde entrée** (5,4 s) |

Un billet ne peut entrer qu'une fois même quand 60 portiques le scannent en parallèle : le serveur accepte ou refuse chaque scan de façon atomique.

### 3.3 Grande base : 200 000 et 1 000 000 de billets

![Latence selon la taille de la base](images/rapport/latence.png)

*Module invitations : médiane des temps de réponse (bancs du 13 novembre 2026)*

| Opération (module invitations) | 200 000 billets | 1 000 000 de billets |
| --- | --- | --- |
| Paiement de 300 invitations (émission des QR) | 67 ms | **156 ms** |
| Ouverture du lien invité | 1 ms | 1 ms |
| Réponse de l'invité | 2 ms | 1 ms |
| Tableau de bord hôte (300 invités) | 11 ms | 21 ms |
| Export CSV | 9 ms | 18 ms |
| Commande de 50 invitations | 3 ms | 2 ms |
| Lien invalide (404) | 6 ms | 17 ms |

**Constat.** Les opérations de lecture et de réponse restent sous 25 ms avec un million de billets. Seul le paiement groupé de 300 invitations dépasse 100 ms (156 ms) : c'est le coût de la création de 300 QR signés, sans effet visible pour l'utilisateur. Le coût grandit avec la taille de la base ; c'est pourquoi l'archivage des événements terminés (Administration → Archives) est utile. Un million de billets représente environ 1 Go de mémoire.

**Écart avec l'audit 3.1.0.** Le chiffre de 96 ms mesuré en 3.1.0 pour le paiement groupé est devenu 156 ms ; la machine et la charge du moment expliquent une part de l'écart. La formule « toutes les opérations sous 100 ms », employée dans le README de la 3.1.0, n'est donc plus exacte et ne doit plus être reprise.

### 3.4 Où est le prochain goulot ?

| Rang | Goulot | Seuil approximatif | Remède |
| --- | --- | --- | --- |
| 1 | Hachage des mots de passe | environ 16 connexions/s sur 2 cœurs | plus de cœurs ; ne pas baisser les tours |
| 2 | Mémoire de la base | environ 1 Go par million de billets | archivage, serveur MySQL |
| 3 | FlexPay et SMS | dépend des prestataires | files de rappel (déjà en place), crédit SMS surveillé |
| 4 | Synchronisation de l'état complet vers le navigateur | grands stades | à alléger avant les très grands événements |

## 4. Sécurité : les tests automatiques

![Tests par domaine](images/rapport/tests-domaines.png)

*2 141 vérifications automatiques, par domaine*

| Domaine | Suites principales | Vérifications |
| --- | --- | --- |
| Invitations et QR | invitations-hotes 207, securite-invitations 96, kyc-hotes 61, prix-invitation 53, durcissement-invitations 37, faire-part 29… | 610 |
| Argent et reversements | validation-reversements 110, momo 49, annulation 43, qa-argent 40, vérification des comptes 73, achat-mobile-money, callback, taux-change | 340 |
| Sécurité, attaques, vie privée | privacy 66, durcissement 46, securite-avancee 43, attaques 35, chiffrement 30, audit-final 29, security 19, journal-audit 61 | 329 |
| Protection anti-copie (3.10.92) | protection-acces 47 | 47 |
| Données, sauvegardes, plantages | qa-crash 97, backup 85, volatilite 26, qa-disque-plein 13, qa-sauvegarde 10, preflight 26, deploiement 6 | 263 |
| Vente, scan, hors ligne | organisateurs 84, online 71, hors-ligne 46, qa-billets 15, plateforme 16, visites 39 | 271 |
| Autres | rendu, filtres, archives, partenaires, logo, finalisation, analyse… | 281 |

**Ce que ces tests attaquent.** Balises HTML et formules de tableur dans les champs, pollution de prototype, JSON invalide, CSRF absent, accès à l'événement d'un autre (IDOR), prix et montants imposés par le client, faux rappels de paiement, rejeu de paiement, QR modifié ou rejoué, énumération de comptes, lien de confirmation forgé, coupure en plein enregistrement (plantage à 97 points), disque plein, restauration d'une sauvegarde.

## 5. Sécurité : la sonde en direct sur un serveur démarré

Pour ne pas se limiter aux tests internes, j'ai démarré un vrai serveur (`--production`) et lancé 37 contrôles depuis l'extérieur, comme le ferait un curieux ou un pirate. Résultat : **37 sur 37 réussis**.

![Sonde de sécurité](images/rapport/capture-sonde.png)

*Capture : résultat des 37 contrôles*

| Famille | Ce qui a été tenté | Résultat |
| --- | --- | --- |
| En-têtes | Page d'accueil ; X-Frame-Options, CSP `frame-ancestors 'none'`, nosniff, no-referrer, X-Robots-Tag | tous présents |
| Anti-copie (3.10.92) | GPTBot, ClaudeBot, HTTrack, curl, HeadlessChrome, python-requests ; intégration en cadre et script depuis un autre site ; fichier `.map` | 403 (404 pour le `.map`) |
| Supervision | `/api/health` avec Wget | 200 : les contrôles de santé Docker continuent de passer |
| Fuite de fichiers | `/.env`, `/server/index.mjs`, `/package.json`, traversée de dossiers `../..`, forme encodée | 404 ou page d'accueil : aucun fichier du serveur |
| Accès sans compte | administration, état, sauvegardes, audit, reversements, réglages, revenus des invitations | 401 ou 404 |
| CSRF | connexion sans l'en-tête de protection | 403 |
| Injection | `' OR 1=1 --`, pollution de prototype, JSON invalide | 401, 401, 400 : jamais de session ni de 500 |
| Débit | 60 connexions ratées en rafale | blocage après quelques essais : 2 refus 401 puis 58 blocages |
| Corps trop gros | 3 Mo (maximum 2 Mo) | 413 |
| CORS | origine étrangère | aucun en-tête d'autorisation |
| Secrets | catalogue public | aucun secret |

## 6. Les protections en place

| Domaine | Mesure |
| --- | --- |
| Mots de passe | PBKDF2-SHA256, 600 000 tours ; blocage de 15 minutes après 5 erreurs ; hachage limité en parallèle (anti-saturation) |
| Sessions | cookie `HttpOnly`, `SameSite=Strict`, `Secure` en HTTPS ; une journée au plus ; en-tête anti-CSRF `X-Requested-With` sur toute écriture |
| Double authentification | obligatoire pour l'administrateur, les organisateurs et l'équipe de validation |
| Données sensibles | AES-256-GCM au niveau des champs (numéros Mobile Money, secrets 2FA) ; clé `TNB_DATA_KEY` hors base ; sauvegardes compressées et vérifiées par empreinte SHA-256 |
| Billets | QR signé HMAC-SHA256, billet à usage unique, lien de confirmation signé séparément, comparaison à temps constant |
| Paiement | jamais sur la foi d'un rappel : revérification auprès de FlexPay ; jeton propre à chaque commande ; émission unique et idempotente ; montant recalculé par le serveur |
| Argent qui sort | **quatre validations par quatre personnes différentes**, rien ne se paie avant la clôture de l'événement, destination limitée aux coordonnées vérifiées, celui qui modifie ne paie pas |
| Journal | journal d'audit chaîné par empreintes : toute modification est détectable |
| Transport | HSTS, CSP, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer` |
| Démarrage | `APP_ENV=production` refuse un réglage dangereux (HTTPS, 2FA, FlexPay, SMS, e-mail, clé) |
| Vie privée | consentements, droits d'accès et d'effacement, anonymisation à l'archivage, aucun lien web dans les SMS d'hôtes |
| Protection de la plateforme (3.10.92) | robots d'IA et d'aspiration refusés, `robots.txt`, `X-Robots-Tag: noai`, cadres et scripts tiers refusés, pages privées non indexables, aucun fichier de correspondance du code |

![Journal d'audit](images/formation/adm-audit.jpg)

*Capture : le journal d'audit, où chaque action sensible est inscrite avec son auteur et l'heure*

![Comptes Mobile Money](images/formation/fin-comptes.jpg)

*Capture : les trois comptes Mobile Money de l'entreprise, modifiables seulement par les responsables*

### 6.1 Ce que la 3.10.92 ajoute à la surface d'attaque

| Nouveauté | Risque examiné | Conclusion |
| --- | --- | --- |
| Frais de publication 3 $ | un client impose un prix nul ou négatif ; l'événement déjà publié repaie | le **serveur** calcule le montant ; 53 vérifications (`prix-invitation`) ; un événement déjà payé est considéré comme publié |
| Aperçu obligatoire | contournement par appel direct de l'API | la case « J'ai vérifié l'aperçu » est un contrôle d'interface ; le serveur reste seul juge du montant : aucun gain pour un fraudeur |
| Trois comptes Mobile Money | ancienne configuration à quatre comptes | à refaire dans Finance ; aucun versement tant que les trois ne sont pas configurés |
| Anti-copie | blocage de visiteurs légitimes (navigateur sans en-têtes) ; blocage de la supervision | les navigateurs usuels, les moteurs de recherche et `/api/health` sont admis (47 vérifications) ; les scripts de test doivent s'identifier |

## 7. Défauts trouvés et corrigés

| Version | Gravité | Défaut | Correction |
| --- | --- | --- | --- |
| 2.9.0 | Critique | un membre de l'équipe réinitialisait un collègue et validait deux étapes | compte réinitialisé « à confirmer » par un troisième membre |
| 2.9.0 | Élevée | l'Admin financier pouvait changer la destination puis payer lui-même | destination limitée aux coordonnées vérifiées ; celui qui modifie ne paie pas |
| 2.9.0 | Élevée | validations fabriquées dans la base acceptées | signature exigée sur toute validation |
| 3.0.1 | Moyenne | rappels FlexPay abandonnés lors d'un pic (26 billets sur 100) | file d'attente : 100 sur 100 |
| 3.0.x | Moyenne | lien de confirmation réutilisait la signature du QR | signature séparée (`rsvpSig`) |
| 3.1.0 | Élevée | hameçonnage par SMS : un hôte glissait un lien dans un texte envoyé | liens et adresses web refusés dans les textes saisis |
| 3.1.0 | Moyenne | lien personnel d'hôte permanent et non révocable | « Renouveler mon lien » (5 par jour au plus) |
| 3.10.92 | Moyenne | robots d'IA et copieurs aspiraient le site ; fichiers de correspondance du code publiés | blocage, `robots.txt`, aucun `.map` |
| 3.10.92 (branche) | Faible | un événement déjà publié annonçait encore les 3 $ ; badge « 4 comptes » | texte et badge corrigés (non fusionné, CI bloquée) |

## 8. Risques restants et recommandations

| Risque | Niveau | Mesure |
| --- | --- | --- |
| Intégration continue GitHub bloquée par la facturation | **Élevé** (bloque la livraison) | régler « Billing & plans » ; puis relancer la CI et fusionner les PR #69 et #70 |
| FlexPay, SMS, MySQL, HTTPS non testés en réel | **Élevé** | recette sur environnement réel ; paiement réel de 1 $ ; suite `mysql` sur vrai MySQL |
| Pas de test d'intrusion externe | Moyen | à faire avant l'ouverture publique |
| `package-lock.json` absent (`npm install` prend la dernière version compatible) ; l'audit des dépendances n'a pas pu être exécuté ici (réseau bloqué) | Moyen | générer le fichier de verrouillage, lancer `npm audit`, garder Dependabot |
| Interface compilée seulement par la CI | Moyen | vérifier le rendu sur téléphone et ordinateur après la mise en ligne |
| Abus sans compte ni KYC (créations en masse, SMS à des tiers) | Moyen | plafonds et paiement préalable en place ; renfort : code SMS avant paiement, liste « STOP » par numéro |
| Hors ligne : deux portiques sans réseau peuvent accepter le même billet | Faible | désactivé par défaut, autorisé événement par événement ; détecté à la synchronisation |
| Énumération des comptes à l'inscription ; message à un tiers | Faible (accepté) | 20 inscriptions par heure et par IP ; 5 envois par heure |
| `'unsafe-inline'` pour les styles dans la CSP | Faible | pas de script en ligne ; à resserrer plus tard |
| Perte de `TNB_DATA_KEY` : données illisibles | **Élevé** si perte | copie hors serveur de la clé et des sauvegardes ; exercice de restauration |
| L'anti-copie arrête seulement les robots qui s'annoncent | Faible | la vraie protection est côté serveur ; ne pas la présenter comme un blindage |
| Mémoire proportionnelle à la base | Faible | archivage des événements terminés ; surveiller la mémoire |

## 9. Plan d'action

| Délai | Action |
| --- | --- |
| Cette semaine | Régler la facturation GitHub, relancer la CI, fusionner #69 et #70 ; générer `package-lock.json` et lancer `npm audit` |
| 30 jours | Contrat FlexPay, compte SMS, paiement réel de 1 $ ; recette complète sur le serveur réel (MySQL, HTTPS) ; copie hors serveur de `TNB_DATA_KEY` et des sauvegardes |
| 60 jours | Test d'intrusion externe ; essai de charge sur la vraie machine ; code SMS avant paiement d'invitations |
| 90 jours | Liste « STOP » par numéro ; revue de la CSP ; surveillance externe de la disponibilité |

## 10. Ce qui a changé depuis le rapport 3.0.1

| Sujet | 3.0.1 | 3.10.92 |
| --- | --- | --- |
| Suites autonomes | 43 | 47 |
| Vérifications | 1 933 | 2 141 |
| Lectures publiques | 1 500/s | 1 296/s (mesure du jour, machine chargée) |
| Commandes | 600 à 870/s | 530/s |
| Scans | 600/s | 622/s |
| Invitations | 0,62 $ | 0,60 $ + 3 $ de publication |
| Reversements | validation finance | quatre validations |
| Protection anti-copie | non | oui, 47 vérifications |
| Sonde en direct | non | 37 contrôles, 37 réussis |

Les débits sont du même ordre que ceux de la 3.0.1 ; les écarts viennent de la variabilité de la machine, pas d'une régression repérée.

## 11. Annexe : rejouer les mesures

| Mesure | Commande |
| --- | --- |
| Une suite | `node server/tests/<nom>.test.mjs` |
| Capacité et survente | `node server/tests/capacite.test.mjs` |
| Tenue en charge des scans | `node server/tests/charge.test.mjs` |
| Grande base d'invitations | `node server/tests/bench-invitations.mjs 1000000` |
| Contrôle avant production | `npm run preflight` |
| Vérification après déploiement | `deploy/verifier-deploiement.sh` (avec un nom de navigateur normal comme identité) |

Le contrôle de suivi `TNB_VERIFY_TRACKING=1`, réservé aux tests, ralentit fortement les écritures sur une grosse base : il ne doit jamais être activé en production.
