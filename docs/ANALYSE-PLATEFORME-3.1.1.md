# Fond de la plateforme — dernière analyse et conseils (3.1.1)

Périmètre : serveur Node (`server/`), stockage, authentification, sauvegardes, déploiement (Docker, MySQL), tests.

## Ce qui est solide (vérifié dans le code et par les tests)

- **Mots de passe** : PBKDF2-SHA256, 600 000 itérations, sel aléatoire, calcul limité en parallèle.
- **Sessions** : cookie `HttpOnly`, `SameSite=Strict`, `Secure` derrière HTTPS ; expiration par inactivité ; protection contre les requêtes venues d'un autre site (en-tête de protection + origine).
- **Blocages** : limite de tentatives par compte et par adresse IP, limites par type d'action, double authentification (2FA) disponible, confirmation d'identité pour les actions sensibles.
- **Billets et liens** : signatures HMAC, comparaison à temps constant, aucune différence de réponse entre code inconnu et signature fausse.
- **En-têtes** : CSP stricte (aucun script en ligne, aucun `eval`), `nosniff`, `DENY`, `no-referrer`, HSTS derrière HTTPS, cache interdit pour l'API.
- **Robustesse réseau** : délais contre les connexions lentes, taille des corps limitée (413), 1 024 connexions en file d'attente.
- **Données** : sauvegardes chiffrées (clé `TNB_DATA_KEY`), journal d'audit, durée de conservation des données personnelles, MySQL possible.
- **Déploiement** : image Docker minimale (une seule dépendance d'exécution), utilisateur sans droits, contrôle de santé, `restart: unless-stopped`.
- **Tâche de fond** : paiements perdus revérifiés, réservations expirées, file de rappels FlexPay (3.0.1), SMS d'invitations.
- **Tests** : 50 suites exécutées par la CI à chaque modification, dont la sécurité, la capacité et les attaques.

## Corrigé en 3.1.1

| Constat | Correction |
|---|---|
| Aucune réaction à une erreur imprévue hors requête : le processus pouvait s'arrêter brutalement en perdant les écritures en attente, ou rester dans un état inconnu | Sur exception ou promesse rejetée non rattrapée : journalisation, enregistrement des données en mémoire, arrêt (code 1) ; Docker relance le service |
| Nombre de connexions simultanées non borné | Plafond à 20 000 connexions : refus propre au-delà, au lieu de saturer la mémoire |
| Comportement du vrai serveur jamais testé de bout en bout | Nouveau test `plateforme.test.mjs` (16 contrôles) : démarrage, en-têtes, CSP, 404 et JSON invalide sans trace de pile, corps de 3 Mo refusé, traversée de dossiers, code serveur non servi, arrêt propre (SIGTERM), arrêt sur erreur et redémarrage |

## Derniers conseils, par ordre de priorité

**Avant d'encaisser de l'argent réel**
1. **Verrouiller les versions des dépendances.** Le dépôt n'a pas de fichier `package-lock.json` (la mise à jour automatique Dependabot échoue d'ailleurs pour cette raison probable). Sur votre ordinateur : `npm install`, puis committez `package-lock.json`. Cela garantit que le site compilé demain est identique à celui testé aujourd'hui.
2. **Définir `TNB_DATA_KEY`** (clé longue et aléatoire) avant les premières ventes et la conserver à part des sauvegardes : sans elle, les billets sont signés avec une clé non chiffrée et les sauvegardes ne le sont pas. Perdre la clé rend les sauvegardes illisibles : gardez-en deux copies hors du serveur.
3. **HTTPS obligatoire** derrière un reverse proxy, avec `COOKIE_SECURE=true` et `TRUST_PROXY=true`. Lancez `npm run preflight` : il signale ce qui manque.
4. **Exiger la double authentification** pour tous les comptes administrateur et financiers (Administration → Paramètres).
5. **Passer à MySQL** en production, avec une sauvegarde quotidienne copiée hors du serveur, et **tester une restauration complète** au moins une fois avant le lancement.
6. **Changer ou supprimer le `SETUP_CODE`** après la création du premier administrateur.

**Exploitation**
7. **Supervision** : surveiller `/api/health` toutes les minutes depuis l'extérieur (un service gratuit suffit) avec alerte par SMS ou e-mail sur 503 ou absence de réponse ; surveiller l'espace disque et le solde SMS.
8. **Un seul exemplaire du serveur** doit tourner à la fois (écriture de fichier unique) : ne le dupliquez pas derrière un répartiteur de charge sans passer d'abord par MySQL et un test de charge dédié.
9. **Journaux** : conserver les journaux du serveur au moins 90 jours et les relire après chaque grand événement.
10. **Secrets** : jamais dans le dépôt ni dans des captures d'écran ; clés FlexPay et SMS dans l'environnement du serveur uniquement ; les renouveler si un ordinateur est perdu.

**Avant un grand lancement public**
11. **Test d'intrusion par un tiers** (quelques jours de travail) : c'est la seule vérification qu'aucun test écrit par nous ne remplace.
12. **Page de contact sécurité** : une adresse e-mail publique pour que des chercheurs vous signalent une faille, et une personne désignée pour répondre sous 48 h.
13. **Conformité** : faire relire la politique de confidentialité et les conditions par un juriste local (données personnelles, paiements mobiles, durée de conservation).
14. **Plan d'incident** : qui prévenir, comment couper les ventes (`PAYMENT_PROVIDER`, mode maintenance), comment informer les clients, comment révoquer les sessions et renouveler les clés.

## Limites de cette analyse

Je n'ai pas pu vérifier ici : le rendu visuel des écrans, le comportement derrière votre vrai reverse proxy, MySQL en charge réelle, FlexPay et l'opérateur SMS en conditions réelles, ni l'installation des paquets depuis internet (registre inaccessible depuis mon environnement).
