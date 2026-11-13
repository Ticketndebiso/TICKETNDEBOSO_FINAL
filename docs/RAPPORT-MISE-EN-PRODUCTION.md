# Ticket Nde Biso 3.0.1 — rapport de mise en production

> **Remplacé (3.10.92).** Les procédures de mise en production (six méthodes : localhost, Synology, PostgreSQL, MySQL, Railway, VPS) sont dans **[MISE-EN-PRODUCTION-3.10.92.md](MISE-EN-PRODUCTION-3.10.92.md)** (Word, PDF, PowerPoint dans `docs/word`, `docs/pdf`, `docs/presentation`). Ce rapport 3.0.1 est conservé pour ses verdicts et ses risques historiques ; le rapport de performance et de sécurité 3.10.92 donne les mesures à jour.

Version 3.0.1 (3.0.0 FINAL corrigée après le test global) · mise à jour du 9 novembre 2026 · à lire avec [PRODUCTION.md](PRODUCTION.md), [SECURITE-ET-VIE-PRIVEE.md](SECURITE-ET-VIE-PRIVEE.md), [TEST-LIMITE-3.10.92.md](TEST-LIMITE-3.10.92.md) et [ENCAISSEMENTS-MOBILE-MONEY.md](ENCAISSEMENTS-MOBILE-MONEY.md).

## 1. Conclusion

**Le logiciel est prêt pour une ouverture contrôlée** (un premier événement réel, peu de billets, présence de l'équipe). **Il n'est pas encore prêt pour une ouverture au grand public (stade de 50 000 places)** : les points qui restent ne sont pas dans le code mais dans les contrats, les essais sur le terrain et le matériel (section 5).

Verdict par domaine :

| Domaine | Verdict | Raison |
| --- | --- | --- |
| Billets, scan, anti-fraude | Prêt | 3 000 billets scannés par 12 portiques : 0 double entrée, 0 erreur ; 100 places pour 150 acheteurs simultanés : 0 survente |
| Capacité et performance | Prêt pour l'ouverture contrôlée ; **à mesurer sur la vraie machine** | environ 1 500 lectures/s, 23 connexions/s sur 2 cœurs, 50 000 billets en moins de 30 Mo ; voir section 2 ter |
| Argent (encaissement, reversements) | Prêt sous condition | Code vérifié ; **contrat et clés FlexPay réels non encore essayés** |
| Sécurité de l'application | Prêt | Revue défensive sans faille nouvelle ; garde-fous de démarrage ; pas d'audit externe |
| Données et sauvegardes | Prêt sous condition | MySQL chiffré au niveau des champs ; **copie hors serveur à mettre en place** |
| Compilation et base MySQL | **Non vérifié ici** | voir section 4 |

## 2. Ce qui a été évalué pour la 2.13.0

- **Série complète** : 43 suites autonomes, **1 933 vérifications réussies, 0 échec** (l'API, Android et MySQL exigent un serveur ou une base : rejoués par la CI) (API, Android, argent, billets, coupures brutales, disque plein, restauration, sécurité, vie privée, FlexPay simulé, comptes Mobile Money, notifications falsifiées, taux de change).
- **Évolution (charge)** : nouveau test `charge.test.mjs`. 3 000 billets émis en moins d'une seconde ; 3 000 scans par 12 portiques, 60 en parallèle : **environ 600 scans par seconde**, tous valides ; rejeu des 3 000 billets : aucune seconde entrée. Mesuré sur un serveur de test avec stockage en mémoire : **avec MySQL les chiffres seront plus bas**, à mesurer sur la vraie machine (section 5).
- **Limite constatée** : 3 000 connexions ouvertes exactement au même instant ont fait réinitialiser des connexions (file d'attente par défaut de 511). Corrigé en partie : file portée à **1 024**. Derrière le proxy HTTPS, ce cas ne se présente pas, mais le proxy doit lui aussi être réglé pour le pic d'entrée.
- **Sécurité** : relecture défensive de la 2.12.0 (secrets dans le dépôt, en-têtes, cookies, comptes Mobile Money, export CSV, jeton des rappels FlexPay, garde-fous de démarrage). **Aucune nouvelle faille trouvée.** Aucun script d'attaque offensif n'est fourni ni utilisé : les essais sont défensifs.

## 2 bis. Invitations numériques : analyse et test de sécurité (9 novembre 2026)

- **Sans compte obligatoire** : tout le monde crée ses invitations (10 modèles ou modèle personnalisé), **0,62 $ par QR code payé avant l'émission** ; lien personnel secret par SMS ; KYC facultatif.
- **Test de sécurité de bout en bout** `securite-invitations.test.mjs` : 96 vérifications sur 11 étapes (création, lien personnel, commande, paiement, émission, SMS, confirmation, portique, tableau de bord, transport, données), 0 échec. Détail : docs/SECURITE-ET-VIE-PRIVEE.md section 3 quater.
- **Durcissement du QR** : lien SMS à signature distincte, fenêtre d'entrée 12 h avant à 48 h après, régénération d'un QR compromis, export calendrier signé, limitation de la page publique.
- **Déploiement** : `verifier-deploiement.sh` (19 contrôles), `mettre-a-jour.sh` (retour arrière automatique), `preflight` étendu, `GOOGLE_CLIENT_ID` dans tous les modèles.
- **Non vérifié ici** : compilation de l'interface (registre npm inaccessible depuis l'environnement de test : seule la syntaxe et les noms non définis ont été contrôlés), Google, SMS, FlexPay et MySQL réels, installation Docker réelle. À faire sur la machine de déploiement avec `deploy/verifier-deploiement.sh`.
- **Risque assumé** : sans compte ni KYC, un abus est limité par le paiement préalable, les plafonds et la suppression des événements non payés après 24 h ; piste : code SMS avant paiement.

## 2 ter. Test global final, sécurité des données et capacité (9 novembre 2026, version 3.0.1)

**Test global** : 43 suites autonomes (1 933 vérifications) rejouées (les suites API, Android et MySQL exigent un serveur ou une base : rejouées par la CI), **0 échec**. Nouveaux contrôles : vérification des comptes par code SMS + lien e-mail ou Google (73 vérifications), revenus des invitations, rendu, **capacité et performance** (`capacite.test.mjs`, 8 vérifications).

**Capacité et performance** (machine de test : 2 cœurs, 8 Go, Node 22, stockage fichier, FlexPay simulé, **sans réseau ni HTTPS ni MySQL réels**) :

| Mesure | Résultat |
| --- | --- |
| Lectures publiques (50 en parallèle) | environ 1 500 requêtes/s, médiane 14 ms, p95 190 ms, 0 erreur |
| Connexions (hachage PBKDF2 600 000 tours) | environ 23/s, p95 415 ms : **c'est le premier goulot** (voulu : il protège les mots de passe) |
| Inscriptions | environ 23/s, p95 425 ms |
| Création de commandes Mobile Money (30 en parallèle) | environ 600 à 870/s, p95 190 ms |
| 150 acheteurs pour 100 places, simultanés | 100 commandes acceptées, 100 payées, 100 billets, **0 survente, 0 doublon** |
| Scan à l'entrée (12 portiques, 60 en parallèle) | environ 600 scans/s, 0 double entrée |
| 50 000 billets en base | 15 à 28 Mo sur disque, rechargement 0,3 s, lecture publique 3 ms, mémoire du processus environ 550 Mo |

Lecture de ces chiffres : à l'entrée d'un stade de 50 000 places, 12 portiques ne demandent que quelques scans par seconde en moyenne (la machine en tient 600). Le moment délicat est **l'ouverture de la vente** : les connexions et inscriptions sont limitées à environ 23 par seconde et par machine à 2 cœurs, soit près de 1 400 par minute ; au-delà, les personnes patientent quelques secondes de plus. Prévoir 4 cœurs (environ le double) pour une grosse vente, et une file d'attente côté proxy si la vente est annoncée à heure fixe.

**Défaut de capacité trouvé et corrigé (3.0.1)** : lors d'un pic de paiements, les rappels de FlexPay arrivant alors que les 3 créneaux de vérification étaient occupés étaient abandonnés ; les billets n'étaient émis qu'au balayage de fond suivant (30 s, 20 commandes à la fois). Dans le test : **26 billets émis sur 100** dans les 10 s. Correction : **file d'attente des rappels** traitée 3 par 3, et balayage de fond porté à 60 commandes par passage (deux à la fois) ; résultat : **100 sur 100**. Aucun risque de perte d'argent n'existait (les commandes restaient en attente et étaient rattrapées), mais des clients auraient attendu leur billet.

**Sécurité des données** : voir [SECURITE-ET-VIE-PRIVEE.md](SECURITE-ET-VIE-PRIVEE.md), section « Audit final 3.0.1 ». Aucune faille critique ; trois risques résiduels acceptés (énumération des numéros et adresses à l'inscription, SMS et e-mails à un tiers lors d'une inscription malveillante, dépendances sans fichier de verrouillage). Surveillance automatique des dépendances ajoutée (`.github/dependabot.yml`).

**Ce que ce test ne prouve pas** : performances avec **MySQL réel**, derrière le proxy HTTPS, avec la vraie latence de FlexPay et de la passerelle SMS, sur de vrais téléphones ; compilation de l'interface (faite par la CI) ; test d'intrusion par un tiers. Voir la liste de passage (section 5).

## 3. Ce qui a changé de la 2.12.0 à la 2.13.0

1. **`npm run preflight`** : contrôle de la configuration avant de lancer le serveur, avec les mêmes règles que le démarrage (HTTPS, double authentification, FlexPay réel, MySQL, clé `TNB_DATA_KEY`, messagerie) plus des avertissements (utilisateur MySQL « root », mot de passe court, pas de copie des sauvegardes). Il n'affiche jamais un secret. Test : `preflight.test.mjs`.
2. **Test de charge** `charge.test.mjs`, ajouté à la CI et à la publication.
3. **File d'attente réseau** du serveur portée de 511 à 1 024 connexions.
4. **Documents** : ce rapport, README, sécurité, production, plan d'affaires et fiches techniques mis à jour.

## 4. Ce qui n'a pas pu être vérifié ici

- **Compilation de l'application web (TypeScript, Vite)** : pas d'accès au registre des paquets dans l'environnement de travail. Les contrôles de syntaxe passent ; la compilation complète doit être lancée par la CI GitHub (ou sur votre machine : `npm ci && npm run lint && npm run build`).
- **Test MySQL réel** (`mysql.test.mjs`) et images Docker / Synology : même raison.
- **CI GitHub** : le problème de facturation est réglé ; la CI tourne et la version 3.0.1 y est passée.

## 5. Avant l'ouverture au grand public : liste de passage

À faire par vous, dans cet ordre :

1. **Vérifier que la CI GitHub est verte** sur la version publiée (compilation, MySQL, Docker) : c'est le cas pour la 3.0.1.
2. **Contrat FlexPay signé** ; obtenir les clés réelles, les frais exacts et le délai de reversement ; faire **un vrai paiement de test** sur chaque opérateur (M-Pesa, Orange Money, Airtel Money, Afrimoney) puis rapprocher avec le relevé.
3. **Avis d'un juriste** (agrément de la BCC pour la collecte, convention avec les organisateurs).
4. Lancer `npm run preflight -- --docker --env-file deploy/.env.production` : « PRÊT » exigé.
5. **Configurer les trois comptes Mobile Money** (Chef d'entreprise ou Admin financier, confirmation par l'autre pour tout changement).
6. **Clé `TNB_DATA_KEY`** : générée une fois, **copie hors du serveur** (coffre ou gestionnaire de mots de passe). Une clé perdue rend les données chiffrées illisibles.
7. **Sauvegardes** : copie quotidienne **hors du serveur** et **exercice de restauration** réussi avant l'ouverture.
8. **Essai de charge sur la vraie machine** (MySQL, proxy, réseau) puis essai sur place avec le matériel du stade (téléphones, batteries, réseau, éclairage).
9. **Audit de sécurité externe** (test d'intrusion par un prestataire) avant tout grand événement.
10. **Premier événement réel de taille modeste**, avec l'équipe présente, puis montée en charge.

## 6. Risques restants

| Risque | Gravité | Action |
| --- | --- | --- |
| Contrat et frais FlexPay non encore connus | Élevée | point 2 |
| Perte de la clé de chiffrement ou des sauvegardes | Élevée | points 6 et 7 |
| Performances réelles avec MySQL, proxy HTTPS et FlexPay réels non mesurées (mesure locale : voir 2 ter) | Moyenne | point 8 |
| Pic de connexions à l'ouverture de la vente (environ 23/s sur 2 cœurs) | Moyenne | 4 cœurs, file d'attente côté proxy |
| SMS et e-mail indispensables à l'inscription (crédit épuisé = inscriptions bloquées) | Moyenne | surveiller le crédit, vérification manuelle par l'administrateur |
| Pas d'audit externe | Moyenne | point 9 |
| PostgreSQL non pris en charge | Faible aujourd'hui | voir [POSTGRESQL-PRODUCTION.md](POSTGRESQL-PRODUCTION.md) |
| Dépendance à un seul serveur (pas de bascule automatique) | Moyenne | sauvegardes + procédure de reprise testée |
