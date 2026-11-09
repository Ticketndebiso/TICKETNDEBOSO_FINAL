# Ticket Nde Biso 3.0.0 — rapport de mise en production

Version 3.0.0 FINAL · mise à jour du 9 novembre 2026 · à lire avec [PRODUCTION.md](PRODUCTION.md), [SECURITE-ET-VIE-PRIVEE.md](SECURITE-ET-VIE-PRIVEE.md), [TEST-LIMITE-3.0.0.md](TEST-LIMITE-3.0.0.md) et [ENCAISSEMENTS-MOBILE-MONEY.md](ENCAISSEMENTS-MOBILE-MONEY.md).

## 1. Conclusion

**Le logiciel est prêt pour une ouverture contrôlée** (un premier événement réel, peu de billets, présence de l'équipe). **Il n'est pas encore prêt pour une ouverture au grand public (stade de 50 000 places)** : les points qui restent ne sont pas dans le code mais dans les contrats, les essais sur le terrain et le matériel (section 5).

Verdict par domaine :

| Domaine | Verdict | Raison |
| --- | --- | --- |
| Billets, scan, anti-fraude | Prêt | 3 000 billets scannés par 12 portiques : 0 double entrée, 0 erreur |
| Argent (encaissement, reversements) | Prêt sous condition | Code vérifié ; **contrat et clés FlexPay réels non encore essayés** |
| Sécurité de l'application | Prêt | Revue défensive sans faille nouvelle ; garde-fous de démarrage ; pas d'audit externe |
| Données et sauvegardes | Prêt sous condition | MySQL chiffré au niveau des champs ; **copie hors serveur à mettre en place** |
| Compilation et base MySQL | **Non vérifié ici** | voir section 4 |

## 2. Ce qui a été évalué pour la 2.13.0

- **Série complète** : 42 suites autonomes, **1 895 vérifications réussies, 0 échec** (l'API, Android et MySQL exigent un serveur ou une base : rejoués par la CI) (API, Android, argent, billets, coupures brutales, disque plein, restauration, sécurité, vie privée, FlexPay simulé, comptes Mobile Money, notifications falsifiées, taux de change).
- **Évolution (charge)** : nouveau test `charge.test.mjs`. 3 000 billets émis en moins d'une seconde ; 3 000 scans par 12 portiques, 60 en parallèle : **environ 600 scans par seconde**, tous valides ; rejeu des 3 000 billets : aucune seconde entrée. Mesuré sur un serveur de test avec stockage en mémoire : **avec MySQL les chiffres seront plus bas**, à mesurer sur la vraie machine (section 5).
- **Limite constatée** : 3 000 connexions ouvertes exactement au même instant ont fait réinitialiser des connexions (file d'attente par défaut de 511). Corrigé en partie : file portée à **1 024**. Derrière le proxy HTTPS, ce cas ne se présente pas, mais le proxy doit lui aussi être réglé pour le pic d'entrée.
- **Sécurité** : relecture défensive de la 2.12.0 (secrets dans le dépôt, en-têtes, cookies, comptes Mobile Money, export CSV, jeton des rappels FlexPay, garde-fous de démarrage). **Aucune nouvelle faille trouvée.** Aucun script d'attaque offensif n'est fourni ni utilisé : les essais sont défensifs.

## 2 bis. Invitations numériques : analyse et test de sécurité (9 novembre 2026)

- **Sans compte obligatoire** : tout le monde crée ses invitations (6 modèles ou modèle personnalisé), **0,62 $ par QR code payé avant l'émission** ; lien personnel secret par SMS ; KYC facultatif.
- **Test de sécurité de bout en bout** `securite-invitations.test.mjs` : 96 vérifications sur 11 étapes (création, lien personnel, commande, paiement, émission, SMS, confirmation, portique, tableau de bord, transport, données), 0 échec. Détail : docs/SECURITE-ET-VIE-PRIVEE.md section 3 quater.
- **Durcissement du QR** : lien SMS à signature distincte, fenêtre d'entrée 12 h avant à 48 h après, régénération d'un QR compromis, export calendrier signé, limitation de la page publique.
- **Déploiement** : `verifier-deploiement.sh` (19 contrôles), `mettre-a-jour.sh` (retour arrière automatique), `preflight` étendu, `GOOGLE_CLIENT_ID` dans tous les modèles.
- **Non vérifié ici** : compilation de l'interface (registre npm inaccessible depuis l'environnement de test : seule la syntaxe et les noms non définis ont été contrôlés), Google, SMS, FlexPay et MySQL réels, installation Docker réelle. À faire sur la machine de déploiement avec `deploy/verifier-deploiement.sh`.
- **Risque assumé** : sans compte ni KYC, un abus est limité par le paiement préalable, les plafonds et la suppression des événements non payés après 24 h ; piste : code SMS avant paiement.

## 3. Ce qui a changé de la 2.12.0 à la 2.13.0

1. **`npm run preflight`** : contrôle de la configuration avant de lancer le serveur, avec les mêmes règles que le démarrage (HTTPS, double authentification, FlexPay réel, MySQL, clé `TNB_DATA_KEY`, messagerie) plus des avertissements (utilisateur MySQL « root », mot de passe court, pas de copie des sauvegardes). Il n'affiche jamais un secret. Test : `preflight.test.mjs`.
2. **Test de charge** `charge.test.mjs`, ajouté à la CI et à la publication.
3. **File d'attente réseau** du serveur portée de 511 à 1 024 connexions.
4. **Documents** : ce rapport, README, sécurité, production, plan d'affaires et fiches techniques mis à jour.

## 4. Ce qui n'a pas pu être vérifié ici

- **Compilation de l'application web (TypeScript, Vite)** : pas d'accès au registre des paquets dans l'environnement de travail. Les contrôles de syntaxe passent ; la compilation complète doit être lancée par la CI GitHub (ou sur votre machine : `npm ci && npm run lint && npm run build`).
- **Test MySQL réel** (`mysql.test.mjs`) et images Docker / Synology : même raison.
- **CI GitHub** : bloquée par un problème de facturation du compte (« paiements récents échoués »). Tant qu'il n'est pas réglé, aucune vérification automatique ne tourne et la publication ne se fait pas.

## 5. Avant l'ouverture au grand public : liste de passage

À faire par vous, dans cet ordre :

1. **Régler la facturation GitHub**, relancer la CI sur la PR de la 2.13.0 : tout doit être vert (compilation, MySQL, Docker).
2. **Contrat FlexPay signé** ; obtenir les clés réelles, les frais exacts et le délai de reversement ; faire **un vrai paiement de test** sur chaque opérateur (M-Pesa, Orange Money, Airtel Money, Afrimoney) puis rapprocher avec le relevé.
3. **Avis d'un juriste** (agrément de la BCC pour la collecte, convention avec les organisateurs).
4. Lancer `npm run preflight -- --docker --env-file deploy/.env.production` : « PRÊT » exigé.
5. **Configurer les quatre comptes Mobile Money** (Chef d'entreprise ou Admin financier, confirmation par l'autre pour tout changement).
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
| Performances réelles avec MySQL à 50 000 billets non mesurées | Moyenne | point 8 |
| Pas d'audit externe | Moyenne | point 9 |
| PostgreSQL non pris en charge | Faible aujourd'hui | voir [POSTGRESQL-PRODUCTION.md](POSTGRESQL-PRODUCTION.md) |
| Dépendance à un seul serveur (pas de bascule automatique) | Moyenne | sauvegardes + procédure de reprise testée |
