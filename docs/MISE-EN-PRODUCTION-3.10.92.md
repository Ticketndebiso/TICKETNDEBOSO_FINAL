# Ticket Nde Biso — Mise en production : 6 méthodes

Chris Kamanda · 13 novembre 2026 · application en version 3.10.92

> Ce document explique comment mettre Ticket Nde Biso en ligne selon **six méthodes** : (1) seul, sur un ordinateur (localhost), (2) sur un NAS Synology, (3) avec PostgreSQL, (4) avec MySQL sur un serveur Linux, (5) sur Railway, (6) sur un serveur loué à bas prix (VPS) avec Docker. Pour chacune : ce qu'il faut, les étapes pas à pas, les captures, les coûts, les sauvegardes, les mises à jour et le dépannage. Il remplace le « Rapport de mise en production » de la version 3.0.1 et réunit les guides de déploiement existants. **Lisez d'abord le paragraphe « Ce qu'il faut savoir avant de commencer » : une des six méthodes (PostgreSQL) n'est pas utilisable aujourd'hui, et une autre (Railway) a une contrainte de prix.**

## 1. Ce qu'il faut savoir avant de commencer

Quatre faits, vérifiés dans le code et dans la documentation des hébergeurs le 13 novembre 2026, changent le choix.

| # | Fait | Conséquence |
| --- | --- | --- |
| 1 | **PostgreSQL n'est pas pris en charge** par la version 3.10.92. Le stockage de production est **MySQL 8 ou MariaDB** (et un fichier pour les essais). | La méthode 3 décrit ce qu'il faut développer et l'architecture cible, **pas une installation possible aujourd'hui**. Pour une base « sérieuse » maintenant, utilisez MySQL (méthodes 2, 4, 5, 6). |
| 2 | En exploitation (`APP_ENV=production`), le serveur **refuse de démarrer** si le HTTPS, MySQL, le SMS, l'e-mail ou la clé `TNB_DATA_KEY` manquent. | Chaque méthode « en ligne » exige un nom de domaine, un compte SMS, un serveur SMTP et un contrat FlexPay (le paiement peut rester à `off` au tout début). |
| 3 | **Railway bloque l'envoi d'e-mails (SMTP) sur ses forfaits Gratuit, Essai et Hobby** ; seul le forfait **Pro (20 $/mois)** l'autorise (documentation Railway, « Outbound Networking »). Ticket Nde Biso n'envoie ses e-mails que par SMTP. | La méthode 5 coûte au minimum **20 $/mois**, pas 5 $. |
| 4 | **Un seul serveur par base de données** : l'application garde l'état en mémoire et prend un verrou MySQL. | Jamais deux copies de l'application sur la même base (pas de « mise à l'échelle » horizontale). |

Deux limites du document lui-même. Les captures d'**écrans de configuration et de terminal** viennent d'un vrai démarrage du serveur et des vrais fichiers du dépôt (contrôle de configuration, contrôle de déploiement). Les **écrans des hébergeurs** (DSM, Railway, panneaux des VPS) ne sont pas reproduits : je n'avais pas de compte ni de NAS pour les capturer, et un faux écran serait trompeur. Leurs menus sont nommés comme dans la documentation officielle ; les intitulés peuvent changer. Enfin, **FlexPay, SMS, MySQL en réel, HTTPS et le scan avec la caméra restent à valider par le test limité** (voir la procédure de test limité 3.10.92).

![Les six méthodes et quand les choisir](entreprise/images/mise-en-production/six-methodes.png)

*Les six méthodes : laquelle choisir selon l'objectif*

## 2. Les six méthodes en un coup d'œil

| Méthode | Pour qui | Base de données | HTTPS | Coût mensuel (indicatif) | Difficulté | Verdict |
| --- | --- | --- | --- | --- | --- | --- |
| **1. Localhost** | essais, formation, démonstration, guichet interne | fichier (ou MariaDB via XAMPP) | non | 0 $ (électricité) | très facile | **utilisable**, mais pas pour le public |
| **2. Synology NAS** | entreprise qui a déjà un NAS et une IP publique | MySQL 8.4 (conteneur) | oui (DSM) | 0 $ de plus que l'abonnement Internet | moyenne | **utilisable**, conseillé pour un pilote |
| **3. PostgreSQL** | exigence de sécurité de la base | PostgreSQL 18 | oui | (voir section 6) | — | **non disponible : à développer** |
| **4. MySQL, serveur Linux sans Docker** | vous voulez maîtriser la base et la machine | MySQL 8 sur la machine | oui (Caddy) | prix du serveur (≈ 5 à 15 $) | moyenne | **utilisable** |
| **5. Railway** | zéro administration de serveur | MySQL géré par Railway | oui (Railway) | **≈ 20 à 30 $** (forfait Pro) | facile | **utilisable** avec le forfait Pro |
| **6. VPS bas prix + Docker** | meilleur rapport prix / simplicité | MySQL 8.4 (conteneur) | oui (Caddy) | ≈ 5 à 15 $ | moyenne | **utilisable**, conseillé pour la production |

**Recommandation.** Pour essayer : méthode 1. Pour un pilote ou une première exploitation : méthode 6 (VPS + Docker), ou méthode 2 si vous avez déjà un NAS Synology et une adresse IP publique. Méthode 5 si personne ne sait administrer un serveur Linux et que 20 à 30 $ par mois sont acceptables. Méthode 4 si vous voulez gérer MySQL vous-même, sans Docker. Méthode 3 seulement après le développement décrit plus bas.

## 3. Préparer, quelle que soit la méthode

### 3.1 Ce qu'il faut rassembler

| Élément | Pour quoi | Où l'obtenir |
| --- | --- | --- |
| Version 3.10.92 | le programme | onglet **Releases** du dépôt GitHub : `TicketNdeBiso-serveur-v3.10.92.zip` (prêt à lancer) ou « Source code (zip) » ; l'APK `TicketNdeBiso-Scan-v3.10.92.apk` pour les agents |
| Nom de domaine | l'adresse du site (ex. `billets.mondomaine.cd`) | un registraire ; enregistrement DNS `A` vers le serveur (méthodes 2, 4, 6) ou `CNAME` (méthode 5) |
| Compte SMS | codes de vérification, invitations | Africa's Talking (couvre la RDC) ou votre agrégateur (alors `SMS_PROVIDER=webhook`) |
| Serveur SMTP | e-mails de vérification des comptes | votre messagerie (Zoho, Google Workspace, OVH…) ou un relais (Brevo…), **port 587** |
| Contrat FlexPay | paiement Mobile Money et cartes | FlexPay ; au début, `PAYMENT_PROVIDER=off` (vente au guichet seulement) |
| Gestionnaire de mots de passe | ranger `TNB_DATA_KEY` et les mots de passe **hors du serveur** | au choix (coffre-fort, copie papier sous clé) |

### 3.2 Les variables essentielles

Toute la configuration tient dans un seul fichier (`.env.production`, `ticketndebiso.env`, ou les variables de Railway). Les installateurs le remplissent à votre place ; voici ce que chaque réglage veut dire.

| Variable | Rôle | Règle |
| --- | --- | --- |
| `APP_ENV=production` | active les garde-fous d'exploitation | le serveur refuse de démarrer si un réglage est dangereux |
| `PUBLIC_URL` | adresse publique du site | en `https://`, sans `/` final |
| `SETUP_CODE` | code demandé **une seule fois** pour créer le premier administrateur | 12 caractères ou plus |
| `TNB_DATA_KEY` | clé qui chiffre les secrets et les sauvegardes | 32 caractères ou plus ; `openssl rand -hex 32` ; **ne jamais la changer, en garder une copie hors du serveur** : sans elle, les sauvegardes sont illisibles |
| `REQUIRE_2FA=true` | double authentification obligatoire pour le personnel | obligatoire en exploitation |
| `COOKIE_SECURE=true`, `TRUST_PROXY=true` | cookies sécurisés, serveur derrière un proxy HTTPS | obligatoires en exploitation |
| `MYSQL_URL` (ou `MYSQL_HOST`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`) | la base | `mysql://utilisateur:motdepasse@hôte:3306/base` ; `MYSQL_SSL=true` si la base est distante |
| `PAYMENT_PROVIDER`, `FLEXPAY_ENV=live`, `FLEXPAY_MERCHANT`, `FLEXPAY_TOKEN` | paiement en ligne | `flexpay` + `live` pour encaisser ; adresse de retour à déclarer chez FlexPay : `https://VOTRE-DOMAINE/api/payments/flexpay/callback` |
| `SMS_PROVIDER`, `AT_USERNAME`, `AT_API_KEY` | SMS | `africastalking` ou `webhook` |
| `SMTP_HOST`, `SMTP_PORT=587`, `SMTP_SECURE=starttls`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | e-mail | obligatoires avec `VERIFICATION=on` |
| `BACKUP_DIR`, `BACKUP_MIRROR_DIR` | dossier des sauvegardes, copie sur un second disque | la copie est fortement conseillée |

Fabriquer les secrets (sur Linux, macOS ou Windows avec Node) :

```bash
openssl rand -hex 32      # TNB_DATA_KEY (64 caractères)
openssl rand -hex 24      # mots de passe MySQL (48 caractères)
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"   # si openssl est absent
```

Dans les mots de passe MySQL, évitez `@ : / # %` (ils cassent l'adresse `mysql://…`) : les secrets hexadécimaux ci-dessus sont sans risque.

![Le fichier de configuration de production : les lignes à remplir](entreprise/images/mise-en-production/capture-env-production.png)

*Fichier `deploy/.env.production.example` : à copier en `.env.production` puis à remplir (`chmod 600`)*

### 3.3 Contrôler la configuration avant de démarrer

Le serveur fournit son propre contrôle, `npm run preflight` (ou `node server/preflight.mjs`). Il liste chaque point bloquant (✗) et chaque avertissement (!). Sur une machine non configurée, il en signale **11** :

![Contrôle de configuration sur une machine non configurée : 11 points bloquants](entreprise/images/rapport/capture-preflight.png)

*Avant : 11 points bloquants (capture du rapport d'analyse, même version)*

Une fois le fichier rempli, il doit afficher **PRÊT** ; l'avertissement restant (identifiant Google) est facultatif :

![Contrôle de configuration : PRÊT](entreprise/images/mise-en-production/capture-preflight-pret.png)

*Après : configuration complète (valeurs d'exemple). Pendant la préparation de ce document, il a aussi exigé `FLEXPAY_ENV=live` (le mode `sandbox` manipule de l’argent fictif) et signalé un mot de passe de base trop court*

### 3.4 Contrôler le site après le déploiement

Le script `deploy/verifier-deploiement.sh` vérifie **19 points** sans créer de compte ni utiliser de secret : santé du site, certificat et HTTPS, en-têtes de sécurité, zones protégées, fichiers sensibles non exposés. Il retourne 0 si tout est conforme.

```bash
bash deploy/verifier-deploiement.sh https://billets.mondomaine.cd
bash deploy/verifier-deploiement.sh http://127.0.0.1:3000 --local   # essai sur la machine, sans HTTPS
```

![Contrôle de déploiement : 19 points sur 19](entreprise/images/mise-en-production/capture-verifier-local.png)

*Résultat réel sur un serveur lancé pour ce document (essai local) : 19 contrôles réussis*

## 4. Méthode 1 — Seul, en localhost

### 4.1 À quoi ça sert, et ses limites

Le serveur tourne sur **un seul ordinateur** (Windows, Linux ou macOS). Idéal pour essayer, former le personnel, faire une démonstration ou tenir un guichet interne sur un réseau local. C'est la méthode la plus simple : aucune base à installer, aucun nom de domaine.

![Architecture en localhost](entreprise/images/mise-en-production/archi-local.png)

*Un seul ordinateur : le serveur, les données et la copie de sécurité*

| Ce qui marche | Ce qui ne marche pas (volontairement) |
| --- | --- |
| tout le logiciel : événements, billets, guichet, portiques, invitations, reversements | **pas de HTTPS** : le navigateur du téléphone refuse la caméra et les cookies sécurisés hors `localhost` ; l'**application Android** des agents scanne, elle, normalement |
| données dans un fichier (`data/kolapass.json`) avec journal et sauvegardes | **paiements simulés** (« MODE TEST ») : aucun argent n'est encaissé |
| démarrage en deux minutes avec le paquet « prêt à lancer » | codes SMS et liens e-mail **affichés dans la fenêtre du serveur**, rien n'est envoyé |
| accès depuis les téléphones du même Wi-Fi | pas accessible depuis Internet ; si l'ordinateur s'éteint, le site s'éteint |

> Le mode exploitation (`APP_ENV=production`) refuse de démarrer sans MySQL, HTTPS, SMS et e-mail. **Ne l'activez pas sur un ordinateur d'essai** : il est fait pour les méthodes 2 à 6.

### 4.2 Ce qu'il faut

Un ordinateur avec 2 Go de mémoire libre, **Node.js 20 ou plus récent** (version « LTS » sur nodejs.org), le paquet `TicketNdeBiso-serveur-v3.10.92.zip`, et le port 3000 libre.

### 4.3 Étapes (Windows)

1. Installez Node.js (LTS) depuis nodejs.org, en gardant les options par défaut. Vérifiez dans l'invite de commandes : `node -v` doit afficher `v20` ou plus.
2. Décompressez le paquet dans un dossier simple, par exemple `C:\Ticket Nde Biso`.
3. Double-cliquez sur **`demarrer-windows.bat`**. Au premier démarrage, saisissez un code d'installation (12 caractères ou plus) ou laissez vide pour un code automatique.
4. Ouvrez `http://localhost:3000` (billetterie publique) et `http://localhost:3000/pro` (personnel). Créez le compte administrateur avec le code d'installation.

![Ce que fait le serveur au démarrage, et la réponse de /api/health](entreprise/images/mise-en-production/capture-local-demarrage.png)

*Démarrage réel du serveur en mode production (essai) : message « prêt », mode test des paiements et de la vérification, puis `{"ok":true}`. L'avertissement sur `TNB_DATA_KEY` est normal en essai*

### 4.4 Étapes (Linux ou macOS)

```bash
# Node.js 20+ installé (nodejs.org). Dans le dossier décompressé :
chmod +x demarrer.sh
SETUP_CODE=ChoisissezUnCodeLong ./demarrer.sh
```

Depuis le code source (au lieu du paquet) : `npm install && npm run build && SETUP_CODE=… npm start`. La compilation prend quelques minutes et n'est faite qu'une fois.

### 4.5 Créer l'administrateur et vérifier

1. Sur `/pro`, saisissez le `SETUP_CODE`, puis créez le compte administrateur et activez tout de suite la double authentification (menu de votre nom).
2. Lancez le contrôle : `bash deploy/verifier-deploiement.sh http://127.0.0.1:3000 --local` (voir la capture de la section 3.4 : 19 contrôles).

![Écran d'installation : code d'installation et compte administrateur](images/guide/installation.jpg)

*Écran d'installation (la capture date d'une version antérieure ; la version actuelle demande en plus l'équipe de validation des reversements)*

![Billetterie publique, vue par un client](entreprise/images/formation/accueil.jpg)

*Billetterie publique (`http://localhost:3000`), données de démonstration*

### 4.6 Ouvrir aux téléphones du même réseau

1. Donnez une **adresse IP fixe** à l'ordinateur (réservation DHCP dans la box ou réglage manuel) : sinon l'adresse change au redémarrage.
2. Notez l'adresse (`ipconfig` sous Windows, `ip a` sous Linux), par exemple `192.168.1.50`.
3. Autorisez le port 3000 dans le pare-feu, **réseaux privés seulement**. Sous Windows, dans PowerShell en administrateur :

```powershell
New-NetFirewallRule -DisplayName "Ticket Nde Biso" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
```

4. Sur les téléphones (même Wi-Fi) : `http://192.168.1.50:3000`. Dans l'application Android des agents, saisissez cette adresse comme serveur.

### 4.7 Sauvegardes

- **Dans l'application** : **Administration → Sauvegardes** (automatiques, manuelles, restauration en un clic). Les fichiers sont dans `data/sauvegardes`.
- **Copie du fichier de données** : `sh deploy/sauvegarde.sh /chemin/du/disque-externe` copie `kolapass.json` et son journal (30 jours gardés) ; à planifier toutes les heures.
- **Restauration** : serveur arrêté, remettez les **deux** fichiers d'une même copie dans `data/`, puis redémarrez.

### 4.8 Passer plus tard en production

Les données de test se récupèrent : arrêtez proprement le serveur, copiez `kolapass.json` (et le journal s'il n'est pas vide) dans le dossier `data` du futur serveur **avant son premier démarrage** ; si MySQL est encore vide, l'application les importe automatiquement. Variante pour Windows avec une vraie base : XAMPP (MariaDB), décrit dans `docs/DEPLOIEMENT-XAMPP.md`.

## 5. Méthode 2 — Avec un NAS Synology

### 5.1 Principe

L'application, MySQL 8.4 et une sauvegarde SQL nocturne tournent dans **Container Manager** (trois conteneurs). Internet n'atteint le NAS que par le **proxy inversé de DSM**, en HTTPS ; le port 3000 de l'application n'est visible que depuis le NAS, et MySQL n'a aucun port ouvert. Comptez environ **une heure**, sans ligne de commande.

![Architecture sur Synology](entreprise/images/mise-en-production/archi-synology.png)

*Seuls les ports 80 et 443 de la box sont ouverts*

### 5.2 Ce qu'il faut

| Élément | Détail |
| --- | --- |
| NAS | Synology DS923+ sous DSM 7.4.1 ou plus, volume Btrfs (`volume1`), 4 Go de mémoire suffisent |
| Connexion Internet | avec une **adresse IP publique** (sinon, variante Cloudflare Tunnel, section 5.4) et une box qui redirige les ports |
| Adresse du site | votre domaine (`billets.mondomaine.cd`) ou un nom gratuit Synology (`monnom.synology.me`) |
| Programme | « Source code (zip) » de la release v3.10.92 (le NAS compile l'application, il lui faut donc Internet) |
| Compte SMS, SMTP, FlexPay | comme au paragraphe 3.1 |

### 5.3 Étapes

**Étape 1 : préparer le NAS.** Panneau de configuration → **Mise à jour et restauration** : DSM 7.4.1 ou plus. **Réseau → Interface réseau** : adresse IPv4 fixe (ex. `192.168.1.50`). **Centre de paquets** : installez *Container Manager*, *Text Editor* et *Hyper Backup*. **Sécurité** : double authentification pour les administrateurs, blocage automatique, et n'ouvrez **jamais** les ports 5000 et 5001 de DSM sur la box.

**Étape 2 : rendre le NAS joignable.** Choisissez le nom du site : nom gratuit (**Accès externe → DDNS → Ajouter**, fournisseur Synology) ou votre domaine (enregistrement `A` vers l'IP publique, ou `CNAME` vers le nom Synology si l'IP change). Dans la box, redirigez **443/TCP** et **80/TCP** vers l'adresse du NAS (le port 80 sert au certificat Let's Encrypt). Si le pare-feu de DSM est actif, autorisez 80 et 443.

**Étape 3 : certificat HTTPS.** **Panneau de configuration → Sécurité → Certificat → Ajouter → Obtenir un certificat auprès de Let's Encrypt**, avec votre nom de domaine et votre e-mail. DSM le renouvelle seul tant que le port 80 reste redirigé.

**Étape 4 : copier le projet.** **File Station → docker → Charger** le zip de la release, **Extraire ici**, puis renommez le dossier en **`ticketndebiso`** : le chemin est `/volume1/docker/ticketndebiso`, et le dossier utile est `deploy/synology`.

**Étape 5 : écrire la configuration.** Dans `deploy/synology`, ouvrez `ticketndebiso.env.exemple` avec Text Editor, remplacez chaque `A_REMPLACER`, puis **Enregistrer sous** `ticketndebiso.env`. Sans espace autour du `=`, sans guillemets, mots de passe en lettres et chiffres.

| Ligne | À mettre |
| --- | --- |
| `PUBLIC_URL` | `https://billets.mondomaine.cd` |
| `SETUP_CODE` | 12 caractères ou plus |
| `TNB_DATA_KEY` | 64 caractères aléatoires, **recopiés dans le coffre-fort, à part du NAS** |
| `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD` | deux mots de passe différents, 24 caractères ou plus ; ils ne doivent plus changer après le premier démarrage |
| `PAYMENT_PROVIDER` | `off` au début, `flexpay` avec le contrat |
| `AT_USERNAME`, `AT_API_KEY`, `SMTP_*`, `MAIL_FROM` | SMS et e-mail (obligatoires avec `VERIFICATION=on`) |

![Le fichier docker-compose du NAS : trois conteneurs, port 3000 local, MySQL sans port ouvert](entreprise/images/mise-en-production/capture-compose-synology.png)

*Extrait réel de `deploy/synology/docker-compose.yml` (service de l'application) : elle n'écoute que sur `127.0.0.1:3000`, les journaux sont limités à 5 fichiers de 10 Mo ; le fichier complet ajoute MySQL (aucun port publié) et le conteneur de sauvegarde*

**Étape 6 : créer le projet.** **Container Manager → Projet → Créer** : nom `ticketndebiso`, chemin `docker/ticketndebiso/deploy/synology`, **Utiliser le docker-compose.yml existant**. À l'écran « Paramètres du portail Web », ne cochez rien. Cochez **Démarrer le projet**, puis **Terminé**. La première construction prend 5 à 15 minutes (elle se termine par `Exit Code: 0`). Contrôle : les trois conteneurs sont **En cours d'exécution** et le journal de `ticketndebiso-app` affiche `Ticket Nde Biso prêt sur http://0.0.0.0:3000 (données : MySQL) — mode EXPLOITATION`.

**Étape 7 : proxy inversé.** **Panneau de configuration → Portail de connexion → Avancé → Proxy inversé → Créer**.

| Champ | Valeur |
| --- | --- |
| Source : protocole, nom d'hôte, port | `HTTPS`, `billets.mondomaine.cd`, `443` ; **Activer HSTS** coché |
| Destination : protocole, nom d'hôte, port | `HTTP`, `localhost`, `3000` |

Puis **Sécurité → Certificat → Paramètres** : associez le certificat Let's Encrypt à la règle « Ticket Nde Biso ».

**Étape 8 : tester depuis l'extérieur.** Sur un téléphone en **4G** (Wi-Fi coupé : beaucoup de box ne savent pas renvoyer le trafic vers l'intérieur), ouvrez `https://billets.mondomaine.cd` (cadenas) puis `/api/health` (`{"ok":true}`). Lancez ensuite `bash deploy/verifier-deploiement.sh https://billets.mondomaine.cd` depuis un ordinateur.

**Étape 9 : administrateur, FlexPay, sauvegardes.** Voir la section 10 de ce document (valable pour toutes les méthodes en ligne), puis **Hyper Backup** (section 11).

### 5.4 Variante sans IP publique : Cloudflare Tunnel

Si votre fournisseur partage son adresse (CG-NAT), un tunnel publie le site sans ouvrir aucun port. Il faut un domaine géré par Cloudflare (offre gratuite). Dans Cloudflare : **Zero Trust → Networks → Tunnels → Create a tunnel → Cloudflared** (environnement Docker), copiez le jeton ; dans l'onglet *Public Hostname* : sous-domaine `billets`, service `HTTP`, `ticketndebiso-app:3000`. Dans `ticketndebiso.env`, ajoutez `TUNNEL_TOKEN=` suivi du jeton, et retirez les `#` devant le bloc `cloudflared` du `docker-compose.yml`. Cloudflare gère alors le HTTPS : sautez les étapes 2 (ports), 3 et 7.

### 5.5 Points d'attention propres au NAS

- **Onduleur** : une coupure pendant une écriture peut abîmer la base.
- **Hyper Backup est indispensable** : les trois premières protections (module Sauvegardes, sauvegarde SQL nocturne, instantanés) restent sur le NAS ; seule la quatrième l'en fait sortir.
- **Mémoire** : un million de billets occupe environ 1 Go ; archivez les événements soldés (**Administration → Contrôle → Archives**).
- **Mises à jour de DSM** : activez les mises à jour importantes automatiques, et lancez le Conseiller de sécurité chaque mois.

## 6. Méthode 3 — Avec PostgreSQL

### 6.1 État réel : non disponible aujourd'hui

**La version 3.10.92 ne sait pas parler à PostgreSQL.** Son stockage de production est MySQL 8 ou MariaDB (module `server/store-mysql.mjs`), et un fichier pour les essais. Aucune variable `POSTGRES_URL`, aucun pilote `pg`, aucun fichier de déploiement PostgreSQL n'existe dans le dépôt. Ce document ne peut donc pas vous donner de « procédure d'installation » : elle serait inventée, et une base non testée sous coupure ne doit pas porter de l'argent.

Ce que cette section fournit, c'est ce qu'il faut pour **décider** et **préparer** : le travail à faire, l'architecture cible, la sécurité à exiger, et la liste de contrôle du jour où le support existera.

> **Pourquoi ce n'est pas un blocage.** Les champs les plus sensibles (noms, téléphones, coordonnées de paiement, détails du journal) sont **déjà chiffrés par l'application** (AES-256-GCM, clé `TNB_DATA_KEY`) avant d'arriver à la base : la base, quelle que soit sa marque, ne les voit jamais en clair. PostgreSQL apporte une défense supplémentaire (droits fins par rôle, sauvegarde continue avec retour à l'instant voulu, outils de sauvegarde mûrs), pas une condition de sécurité de base. Les mêmes exigences (rôles, TLS, sauvegarde continue des journaux binaires, disque chiffré) s'appliquent à MySQL 8.4 : voir les méthodes 4 et 6.

### 6.2 Ce qu'il faut développer (non fait)

| # | Travail | Détail |
| --- | --- | --- |
| 1 | Module de stockage `server/store-postgres.mjs` | sur le modèle de `store-mysql.mjs` (288 lignes) et du noyau commun `store-core.mjs` : une table par collection, colonne `data JSONB`, colonnes de recherche, transactions, `INSERT … ON CONFLICT DO UPDATE` |
| 2 | Pilote et configuration | dépendance `pg` (comme `mysql2` aujourd'hui), variable `POSTGRES_URL`, TLS vérifié (`sslmode=verify-full`) |
| 3 | Import | depuis le fichier ou MySQL, avec comptage et contrôle des sceaux (commandes, reversements) |
| 4 | Tests | un service PostgreSQL dans l'intégration continue, et les 47 suites rejouées sur cette base, y compris coupure brutale et disque plein |
| 5 | Déploiement | fichiers Docker, Synology et sans Docker avec PostgreSQL à la place de MySQL ; contrôle `preflight` adapté |

Ordre de grandeur donné par l'équipe technique : **quelques jours** de développement et d'essais. C'est une estimation, pas un engagement. **Tant que ce travail n'est pas fait et testé, ne mettez pas PostgreSQL en production.**

### 6.3 Architecture cible

![Architecture cible avec PostgreSQL](entreprise/images/mise-en-production/archi-postgres.png)

*Cible : PostgreSQL 18 sur réseau privé, jamais exposé à Internet (le module surligné en jaune reste à écrire)*

| Élément | Réglage |
| --- | --- |
| Serveurs | l'application et PostgreSQL sur des machines ou conteneurs séparés, réseau privé ; **aucun port PostgreSQL ouvert sur Internet** |
| Version | PostgreSQL 18 (supportée jusqu'au 14 novembre 2030) ; la 14 n'est plus corrigée après le 12 novembre 2026 |
| Transport | `ssl = on` ; côté application `verify-full` |
| Authentification | `password_encryption = scram-sha-256` ; `pg_hba.conf` : seulement `hostssl … scram-sha-256` depuis l'adresse de l'application |
| Rôles | `tnb_migrateur` (crée les tables, seulement aux mises à jour), `tnb_app` (lecture et écriture, sans création ni suppression de tables), `tnb_sauvegarde` ; jamais de super-utilisateur dans l'application |
| Journaux | `log_connections`, `log_disconnections`, `log_statement = 'ddl'` ; journaux envoyés hors du serveur |
| Disque | chiffré (LUKS ou chiffrement du fournisseur) : PostgreSQL n'a pas de chiffrement transparent intégré |
| Sauvegarde | pgBackRest : complète chaque semaine, différentielle chaque jour, journaux WAL archivés en continu, dépôt chiffré, copie dans un autre site |
| Secours | une base de réplique dans un autre lieu dès que le budget le permet |

Exemple de droits (sans valeur secrète) :

```sql
REVOKE ALL ON SCHEMA public FROM PUBLIC;
CREATE ROLE tnb_app LOGIN PASSWORD '…';          -- mot de passe long, hors du dépôt
GRANT CONNECT ON DATABASE tnb TO tnb_app;
GRANT USAGE ON SCHEMA public TO tnb_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO tnb_app;
```

### 6.4 Les trois clés à ne pas confondre

| Clé | Protège | Perdue ou changée |
| --- | --- | --- |
| `TNB_DATA_KEY` (application) | champs sensibles chiffrés, sceaux de l'argent, sauvegardes chiffrées | **toutes les données chiffrées deviennent illisibles** : elle ne change jamais ; copie hors serveur |
| Clé du dépôt pgBackRest | sauvegardes de la base | sauvegardes inutilisables : copie séparée |
| Clé du disque (LUKS) | le disque du serveur de base | disque illisible au démarrage : copie séparée |

### 6.5 Objectifs de reprise (à confirmer par un exercice réel)

| Incident | Perte maximale visée | Remise en service visée | Moyen |
| --- | --- | --- | --- |
| Erreur humaine | quelques minutes | 1 à 2 h | retour à l'instant voulu (PITR) |
| Panne du serveur de base | quelques minutes (réplique) ou dernière archive | 30 min à 2 h | réplique promue ou restauration |
| Disque corrompu | quelques minutes | 1 à 3 h | sommes de contrôle, restauration |
| Perte du site | selon la copie hors site | 4 à 24 h | dépôt de sauvegarde distant |
| Rançongiciel | selon la dernière sauvegarde saine | 4 à 24 h | copie hors site en écriture seule |

Ces valeurs sont des **objectifs**, pas des garanties.

### 6.6 Le jour du passage (quand le support existera)

1. Sauvegarde complète et copie hors serveur ; fenêtre de maintenance annoncée ; vente en ligne en pause (`PAYMENT_PROVIDER=off`).
2. Export de l'état, import dans PostgreSQL avec `TNB_VERIFY_TRACKING=1`.
3. Comparaison : nombre d'événements, de billets, de commandes, de reversements ; solde attendu du compte d'encaissement ; sceaux.
4. Démarrage sur PostgreSQL, **paiement réel de 1 $ et un scan**.
5. Ancienne base gardée en lecture seule **30 jours** : c'est le retour arrière.

### 6.7 Liste avant ouverture avec PostgreSQL

- [ ] Support PostgreSQL développé, relu et testé sous coupure et disque plein
- [ ] PostgreSQL 18 à jour, non exposé à Internet
- [ ] TLS vérifié, SCRAM, rôles séparés, aucun super-utilisateur dans l'application
- [ ] Disque chiffré ; les trois clés rangées hors du serveur
- [ ] Sauvegarde complète + WAL, dépôt chiffré, copie hors site
- [ ] Un exercice de restauration réussi, durée notée (c'est votre vrai délai de reprise)
- [ ] Surveillance : espace disque, retard de réplication, échecs de connexion, âge de la dernière sauvegarde

**Décision demandée.** Si PostgreSQL est une exigence (financeur, partenaire, audit), il faut planifier le développement ci-dessus **avant** la mise en production, ou accepter MySQL 8.4 durci pour le lancement. Je recommande la seconde voie : lancer sur MySQL, mesurer, puis migrer si l'exigence persiste.

## 7. Méthode 4 — Avec MySQL, sur un serveur Linux sans Docker

### 7.1 Principe

Une machine **Ubuntu 22.04 ou 24.04** (louée chez un hébergeur ou chez vous) porte tout : Node.js 22, **votre** base MySQL 8, **Caddy** (HTTPS automatique), un service **systemd** et la sauvegarde SQL nocturne. Un seul script fait l'installation. C'est la méthode à choisir si vous voulez voir et gérer votre base avec les outils habituels (`mysql`, phpMyAdmin, DBeaver).

![Architecture sans Docker avec MySQL sur la machine](entreprise/images/mise-en-production/archi-mysql.png)

*MySQL n'écoute que sur 127.0.0.1 ; l'application n'écoute que sur 127.0.0.1:3000 ; seul Caddy reçoit Internet*

### 7.2 Ce qu'il faut

- une machine Ubuntu avec **2 vCPU et 4 Go** de mémoire, 40 Go de disque, une adresse IP publique ;
- un nom de domaine dont l'enregistrement `A` pointe déjà vers cette adresse ;
- un accès SSH avec `sudo` ; le paquet `TicketNdeBiso-serveur-v3.10.92.zip` posé à côté du script (sinon le script télécharge la dernière release publiée sur GitHub) ;
- compte SMS, SMTP, FlexPay (paragraphe 3.1).

### 7.3 Étapes

**1. Préparer.** Connectez-vous en SSH, mettez le système à jour, et envoyez le paquet et le script :

```bash
sudo apt update && sudo apt -y upgrade
scp TicketNdeBiso-serveur-v3.10.92.zip utilisateur@IP-DU-SERVEUR:~/
# le script se trouve dans le zip : deploy/sans-docker/installer-sans-docker.sh
```

**2. Lancer l'installateur.**

```bash
unzip TicketNdeBiso-serveur-v3.10.92.zip && cd TicketNdeBiso-serveur-v3.10.92/deploy/sans-docker
sudo bash installer-sans-docker.sh
```

Il pose des questions et fait le reste :

| Question | Réponse conseillée |
| --- | --- |
| Nom de domaine | `billets.mondomaine.cd` (le script refuse un nom invalide) |
| E-mail | le vôtre (certificat HTTPS) |
| Base de données | **1** : installer MySQL sur ce serveur (**2** si vous avez déjà une base, voir 7.5) |
| FlexPay | code marchand et jeton, ou rien (alors `PAYMENT_PROVIDER=off`) |
| SMS et e-mail | `AT_USERNAME`/`AT_API_KEY` et `SMTP_*` ; si vous laissez vide, `VERIFICATION=off` (aucun SMS ni e-mail ne part : à corriger avant l'ouverture) |

**3. Ce que le script fait pour vous** : pare-feu `ufw` (SSH, 80, 443 seulement), mises à jour de sécurité automatiques, Node.js 22, MySQL (base `ticketndebiso`, utilisateur `tnb` avec un mot de passe de 48 caractères, MySQL n'écoute que sur la machine), l'application dans `/opt/ticketndebiso/app`, la configuration dans `/etc/ticketndebiso/ticketndebiso.env` (lisible par `root` et le service), la clé `TNB_DATA_KEY`, le service `ticketndebiso`, Caddy avec certificat Let's Encrypt, et la sauvegarde SQL chaque nuit à 3 h dans `/var/backups/ticketndebiso` (30 jours).

**4. Noter, tout de suite.** À la fin, il affiche le **code d'installation** et la **clé `TNB_DATA_KEY`**. Recopiez-la dans votre coffre-fort, **à part du serveur**. Le mot de passe MySQL est dans `/etc/ticketndebiso/ticketndebiso.env`.

**5. Vérifier.**

```bash
curl -fsS https://billets.mondomaine.cd/api/health        # {"ok":true}
sudo systemctl status ticketndebiso --no-pager
journalctl -u ticketndebiso -n 50 --no-pager              # « prêt … (données : MySQL) — mode EXPLOITATION »
bash deploy/verifier-deploiement.sh https://billets.mondomaine.cd
```

Puis créez l'administrateur : section 10.

### 7.4 Si vous préférez créer la base vous-même

```bash
sudo apt -y install mysql-server
sudo systemctl enable --now mysql
sudo mysql_secure_installation          # Oui partout
MDP=$(openssl rand -hex 24)
sed "s/MOT_DE_PASSE_A_CHANGER/$MDP/g" deploy/sans-docker/creer-base.sql | sudo mysql
```

Le script `creer-base.sql` crée la base en `utf8mb4` et l'utilisateur `tnb` avec seulement les droits `SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES` sur cette base. Les tables sont créées par l'application au premier démarrage. Ne modifiez pas les tables à la main pendant que le serveur tourne : il écrase vos changements.

### 7.5 Avec une base MySQL gérée par un hébergeur

Au choix **2** de l'installateur, indiquez l'hôte, le port, la base, l'utilisateur et le mot de passe, et répondez **oui** à « connexion chiffrée SSL » (le script teste la connexion). Cela fait porter la base par le fournisseur (sauvegardes, mises à jour) et libère de la mémoire sur le serveur ; en contrepartie, c'est un coût de plus et la latence entre l'application et la base compte : placez-les dans la même région.

### 7.6 Durcir MySQL (équivalent de ce qui est demandé à PostgreSQL)

- MySQL sur `127.0.0.1` (déjà fait) ; si la base est sur une autre machine : `REQUIRE SSL` sur l'utilisateur, `MYSQL_SSL=true`, pare-feu limité à l'IP de l'application ;
- un utilisateur d'application sans droit d'administration (déjà le cas) ;
- disque chiffré si le fournisseur le propose, et **copie hors du serveur** des sauvegardes SQL (`rsync` vers un autre serveur ou stockage objet) ;
- exercice de restauration avant l'ouverture et chaque mois (section 11.4).

## 8. Méthode 5 — Sur Railway (hébergeur cloud sans serveur à administrer)

### 8.1 Principe, et la contrainte de prix

Railway fabrique l'image avec le `Dockerfile` du dépôt, la lance, lui donne un nom en HTTPS et héberge MySQL à côté. Aucun serveur Linux à administrer, pas de pare-feu à régler, pas de certificat à gérer. Le dépôt contient déjà la configuration (`deploy/railway/railway.json` : constructeur Dockerfile, contrôle de santé `/api/health`, **une seule instance**).

> **Contrainte à connaître avant de s'inscrire.** Railway désactive l'envoi d'e-mails par SMTP sur les forfaits **Gratuit, Essai et Hobby** ; il n'est disponible que sur le forfait **Pro** (20 $/mois, qui inclut 20 $ de consommation). Or Ticket Nde Biso n'envoie ses e-mails (vérification des comptes, organisateurs, service financier) que par SMTP, et le serveur refuse de démarrer en exploitation sans SMTP. **Il faut donc le forfait Pro**, soit environ 20 à 30 $ par mois au total (estimation, voir 8.7). La méthode 6 (VPS) fait la même chose pour 5 à 15 $.

![Architecture sur Railway](entreprise/images/mise-en-production/archi-railway.png)

*Deux services dans un projet : l'application (avec un volume `/data`) et MySQL, reliés par le réseau privé*

### 8.2 Ce qu'il faut

Un compte Railway avec le forfait **Pro** et un moyen de paiement par carte ; le dépôt GitHub du projet (ou une copie) accessible à Railway ; un nom de domaine (facultatif au début : Railway fournit une adresse en `up.railway.app`) ; compte SMS, SMTP, FlexPay (paragraphe 3.1). Les intitulés ci-dessous suivent la documentation de Railway et peuvent changer.

### 8.3 Étapes

**1. Créer le projet.** Dans Railway : **New Project → Deploy from GitHub repo**, choisissez le dépôt (autorisez l'application GitHub de Railway). Le premier déploiement échouera tant que la configuration n'est pas posée : c'est normal.

**2. Indiquer le fichier de configuration.** Dans le service créé : **Settings → Config-as-code** (chemin du fichier de configuration) : `/deploy/railway/railway.json`. Il impose le `Dockerfile`, une seule instance, le contrôle de santé et les redémarrages automatiques.

**3. Choisir la région.** **Settings → Deploy → Region**. Railway propose quatre régions : Californie, Virginie, **Amsterdam (EU West)** et Singapour. Amsterdam est vraisemblablement la plus proche de la RDC parmi elles (non mesuré ici : testez le temps de réponse depuis Kinshasa).

**4. Ajouter MySQL.** **+ New → Database → Add MySQL**. Gardez le nom **`MySQL`** : la variable `${{MySQL.MYSQL_URL}}` s'appuie sur ce nom. La base est privée par défaut (aucun accès depuis Internet).

**5. Ajouter un volume à l'application.** Dans le service de l'application : **+ Volume**, point de montage **`/data`** (sauvegardes de l'application, archives, logos des partenaires). Sur Hobby un volume est limité à 5 Go ; sur Pro, jusqu'à 1 To.

**6. Saisir les variables.** Service de l'application → **Variables → Raw Editor** : collez le contenu de `deploy/railway/variables.exemple` puis remplissez les valeurs vides.

![Variables du service « app » sur Railway](entreprise/images/mise-en-production/capture-railway-variables.png)

*Extrait réel de `deploy/railway/variables.exemple` : `MYSQL_URL` est repris automatiquement du service MySQL*

| Variable | À mettre |
| --- | --- |
| `SETUP_CODE` | 12 caractères ou plus |
| `TNB_DATA_KEY` | `openssl rand -hex 32`, **recopiée hors de Railway** (coffre-fort) ; ne jamais la changer |
| `PUBLIC_URL` | l'adresse finale en `https://…` (étape 7), puis redéployer |
| `PAYMENT_PROVIDER`, `FLEXPAY_*` | `off` au début ; `flexpay` + `FLEXPAY_ENV=live` + code marchand et jeton avec le contrat |
| `AT_USERNAME`, `AT_API_KEY`, `SMTP_*`, `MAIL_FROM` | SMS et e-mail : **port 587** (`SMTP_SECURE=starttls`) |

**7. Donner une adresse.** Service de l'application → **Settings → Networking** : **Generate Domain** donne une adresse `xxx.up.railway.app` en HTTPS tout de suite. Pour votre domaine : **Custom Domain**, puis créez chez votre registraire l'enregistrement `CNAME` que Railway indique ; le certificat est automatique. Mettez cette adresse dans `PUBLIC_URL` (en `https://`, sans `/` final).

**8. Déployer et contrôler.** Lancez le déploiement (**Deploy**). Le journal doit se terminer par `Ticket Nde Biso prêt … (données : MySQL) — mode EXPLOITATION`. Si le serveur affiche `Démarrage refusé` suivi d'une liste, corrigez chaque ligne citée. Puis depuis votre ordinateur : `bash deploy/verifier-deploiement.sh https://VOTRE-ADRESSE`. Créez l'administrateur : section 10.

### 8.4 Sauvegardes sur Railway

- **Module de l'application** (**Administration → Sauvegardes**) : écrit dans le volume `/data`. Ce n'est **pas** une copie hors de Railway : téléchargez-en régulièrement une depuis l'application et gardez-la ailleurs.
- **MySQL** : la documentation de Railway décrit une fonction **Backups** (retour à un instant des 7 derniers jours, par archivage continu des journaux binaires) à activer dans l'onglet *Backups* du service MySQL. Vérifiez qu'elle est active et testez une restauration avant l'ouverture.
- **Copie SQL sur votre ordinateur** : activez provisoirement **Settings → Networking → Public Access** du service MySQL (variable `MYSQL_PUBLIC_URL`), lancez `mysqldump` depuis votre ordinateur, **puis désactivez l'accès public** (le trafic sortant est facturé).
- **`TNB_DATA_KEY`** : copie hors de Railway, sans exception.

### 8.5 Mises à jour et retour arrière

Un nouveau commit sur la branche connectée déclenche un nouveau déploiement ; l'onglet **Deployments** permet de **redéployer** une version précédente. Faites d'abord une sauvegarde manuelle dans l'application. Avec une seule instance et un volume, prévoyez une **courte interruption** à chaque déploiement : annoncez-la, et évitez les jours d'événement. Le script `mettre-a-jour.sh` du dépôt ne s'applique pas à Railway.

### 8.6 Points d'attention

- **Une seule instance** (`numReplicas = 1`) : deux copies sur la même base se gêneraient (verrou MySQL). Ne montez jamais à plusieurs instances.
- **MySQL géré en un seul nœud, sans bascule automatique** (documentation Railway) : une panne de ce nœud coupe les ventes jusqu'à son retour ; les portiques continuent hors ligne.
- **Trafic sortant facturé** (0,05 $ par Go) ; l'accès public à la base et les gros téléchargements pèsent sur la facture.
- **Dépendance** : vos données sont chez un tiers ; gardez toujours une sauvegarde et la clé hors de Railway.

### 8.7 Combien ça coûte (estimation)

Tarifs Railway au 13 novembre 2026 : forfait Pro 20 $/mois avec 20 $ de consommation incluse ; au-delà : mémoire 10 $ par Go et par mois, processeur 20 $ par vCPU et par mois, volume 0,15 $ par Go et par mois, trafic sortant 0,05 $ par Go. Pour une petite exploitation (application ≈ 0,5 Go de mémoire, MySQL ≈ 0,5 Go, quelques Go de volume, un processeur peu sollicité), l'ensemble devrait rester **autour de 20 à 30 $ par mois**. C'est une **estimation de ma part**, non mesurée : relevez la consommation réelle sur le tableau de bord de Railway après une semaine, avant de vous engager.

## 9. Méthode 6 — Sur un serveur loué à bas prix (VPS) avec Docker

### 9.1 Principe

Vous louez une petite machine Linux (VPS) chez un hébergeur cloud et un seul assistant, `deploy/install.sh`, installe Docker, génère les mots de passe, démarre l'application, **MySQL 8.4 dans un conteneur** et **Caddy** (HTTPS automatique), puis vérifie le site. C'est le meilleur rapport prix / simplicité : environ 5 à 15 $ par mois, moins d'une heure de travail.

![Architecture sur un VPS avec Docker](entreprise/images/mise-en-production/archi-vps.png)

*Trois conteneurs : Caddy (HTTPS), l'application et MySQL ; sauvegarde nocturne et copie hors serveur*

### 9.2 Choisir l'hébergeur

La procédure est **identique chez tous les hébergeurs** : une machine Ubuntu 22.04 ou 24.04 avec **2 vCPU, 4 Go de mémoire, 40 Go de disque** et une adresse IPv4 (la méthode a été dimensionnée ainsi par les mesures du rapport de performance). Les prix ci-dessous ont été relevés entre août et octobre 2026 ; **ils changent souvent, relisez-les sur le site de l'hébergeur avant de commander** (détail et sources : section 14).

| Hébergeur et offre | Ressources | Prix mensuel relevé | À savoir |
| --- | --- | --- | --- |
| **OVHcloud VPS-1** | 2 vCPU, 4 Go, 40 Go NVMe | ≈ 4,54 $ | engagement de 12 mois payé d'avance ; sauvegarde quotidienne comprise ; le moins cher qui convient |
| **Hostinger KVM 2** | 2 vCPU, 8 Go | ≈ 15 $ (prix de renouvellement) | offre d'appel plus basse la première période ; KVM 1 (1 vCPU, 4 Go, 6,49 $ puis 11,99 $) est **en dessous** du minimum recommandé |
| **Hetzner Cloud CX23** | 2 vCPU, 4 Go, 40 Go NVMe | 5,49 € (+ 0,50 € l'IPv4), hors TVA | **non commandable** lors des relevés d'octobre 2026 ; les offres CPX restent disponibles (CPX22 : 19,49 €) |
| **DigitalOcean Basic** | 1 vCPU, 2 Gio, 50 Gio | ≈ 14,40 $ avec sauvegardes | convient pour un test, juste pour la production |

Avant de choisir : vérifiez le **mode de paiement** (la plupart exigent une carte bancaire internationale, rarement le Mobile Money), la **région** (Europe : Allemagne, France ; mesurez le temps de réponse depuis Kinshasa) et la présence de **sauvegardes ou d'instantanés** du fournisseur. Vérifiez aussi auprès d'un juriste les règles applicables à l'hébergement de données personnelles hors du pays.

### 9.3 Étapes

**1. Commander la machine.** Image **Ubuntu 24.04 LTS**, clé SSH (ou mot de passe temporaire), région la plus proche. Notez l'adresse IP.

**2. Faire pointer le domaine.** Chez votre registraire, créez l'enregistrement **A** `billets` → IP du serveur. Vérifiez : `dig +short billets.mondomaine.cd` doit afficher l'IP. (L'installateur fait lui-même ce contrôle et vous prévient si le DNS ne correspond pas.)

**3. Sécuriser l'accès.**

```bash
ssh root@IP-DU-SERVEUR
adduser tnb && usermod -aG sudo tnb            # un utilisateur d'administration
# copiez votre clé SSH pour cet utilisateur, puis interdisez le mot de passe SSH :
sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config && systemctl restart ssh
apt update && apt -y upgrade
```

**4. Tester l'envoi d'e-mails depuis le serveur.** Certains hébergeurs bloquent des ports de messagerie. Ticket Nde Biso utilise le **587** ; vérifiez avant d'installer :

```bash
nc -zv smtp.votre-messagerie.com 587          # « succeeded » attendu
```

**5. Envoyer le programme et lancer l'assistant.**

```bash
scp TicketNdeBiso-serveur-v3.10.92.zip tnb@IP-DU-SERVEUR:~/
ssh tnb@IP-DU-SERVEUR
sudo apt -y install unzip && unzip TicketNdeBiso-serveur-v3.10.92.zip
cd TicketNdeBiso-serveur-v3.10.92/deploy
sudo bash install.sh
```

L'assistant installe Docker (script officiel, avec votre accord), pose les questions, écrit `deploy/.env.production` (`chmod 600`), ouvre le pare-feu (SSH, 80, 443), construit et démarre.

| Question | Réponse conseillée |
| --- | --- |
| Nom de domaine, e-mail | `billets.mondomaine.cd`, votre e-mail |
| Base de données | **A** : MySQL fourni dans Docker (**B** : votre propre base ou une base managée, section 9.6) |
| FlexPay | code marchand et jeton, ou vide (alors `PAYMENT_PROVIDER=off`) |
| SMS, e-mail | `AT_*` et `SMTP_*` ; incomplets : `VERIFICATION=off`, à corriger avant l'ouverture |

La construction prend quelques minutes. À la fin, l'assistant affiche l'adresse du site, le **code d'installation** et la **clé `TNB_DATA_KEY`** : **recopiez-la tout de suite dans votre coffre-fort, à part du serveur**.

**6. Vérifier.**

```bash
cd ~/TicketNdeBiso-serveur-v3.10.92/deploy
docker compose --env-file .env.production -f docker-compose.production.yml ps
docker compose --env-file .env.production -f docker-compose.production.yml logs --tail 50 app
bash verifier-deploiement.sh https://billets.mondomaine.cd
```

Le journal doit afficher `Ticket Nde Biso prêt … (données : MySQL) — mode EXPLOITATION`. Créez l'administrateur : section 10.

### 9.4 Sauvegardes

| Protection | Où | Fréquence |
| --- | --- | --- |
| Sauvegarde SQL (service `backup`) | `deploy/sauvegardes/ticketndebiso-AAAAMMJJ-HHMM.sql.gz` | chaque nuit, 30 jours gardés |
| Module Sauvegardes de l'application | `deploy/data/sauvegardes` | réglable (24 h par défaut) |
| Copie hors du serveur (**indispensable**) | autre serveur ou stockage objet | chaque nuit : `rsync -az deploy/sauvegardes/ utilisateur@autre-serveur:/sauvegardes/tnb/` dans `cron` |
| Instantané du fournisseur | selon l'offre (par ex. sauvegarde quotidienne chez OVHcloud, hebdomadaire chez Hostinger d'après leurs pages) | selon l'offre |

Les **archives des événements** (`deploy/data/sauvegardes/archives`) ne sont pas dans les sauvegardes MySQL : copiez ce dossier aussi.

### 9.5 Mettre à jour avec retour arrière automatique

Avec un dossier obtenu par `git clone` : `bash mettre-a-jour.sh v3.10.92` (l'étiquette ou la branche à installer ; `v3.10.92` est un exemple : indiquez la version réellement publiée). Avec le zip, il n'y a pas de dépôt `git` : **déposez d'abord les fichiers de la nouvelle version par-dessus le dossier** (votre `deploy/.env.production`, `deploy/data` et `deploy/sauvegardes` ne sont pas dans le zip et sont conservés), puis lancez le script sans argument.

```bash
cd ~/TicketNdeBiso-serveur-v3.10.92/deploy
bash mettre-a-jour.sh
```

Le script (prévu pour la base MySQL fournie dans Docker, choix **A**) contrôle la configuration, sauvegarde la base, met de côté l'image actuelle (`ticketndebiso:avant-maj`), construit, redémarre, attend la santé, contrôle le site, et **revient à l'ancienne version si quelque chose échoue**. Rien n'est supprimé.

### 9.6 Variante : base MySQL gérée par un fournisseur

À la question « Base de données », répondez **B** et fournissez l'hôte, le port, la base, l'utilisateur et le mot de passe ; répondez **oui** au chiffrement SSL (et indiquez le fichier `ca.pem` du fournisseur s'il en donne un). L'assistant teste la connexion depuis un conteneur, puis utilise `docker-compose.externe.yml`. Avantage : sauvegardes et correctifs de la base pris en charge ; coût en plus et latence à surveiller (même région que le serveur).

### 9.7 Surveillance

Branchez `https://billets.mondomaine.cd/api/health` sur un service de surveillance **externe** (UptimeRobot, Better Stack…), toutes les 5 minutes, avec alerte par SMS et e-mail à deux personnes : si le serveur tombe, l'alerte doit venir d'ailleurs. `/api/health` répond 503 si MySQL n'accepte plus les écritures.

## 10. Après le déploiement : premier démarrage (méthodes 2 à 6)

### 10.1 Créer l'administrateur

1. Ouvrez `https://billets.mondomaine.cd/pro` et saisissez le `SETUP_CODE`.
2. Créez le compte administrateur et l'**équipe de validation des reversements** (Chef d'entreprise, Responsable commercial, Admin financier) : l'écran le demande.
3. Menu de votre nom → **Double authentification → Activer** (Google Authenticator ou Microsoft Authenticator). Créez ensuite un **deuxième administrateur** et activez aussi sa double authentification : si un téléphone est perdu, l'autre pourra réinitialiser.
4. **Administration → Personnalisation** (nom, sigle, titres), **Administration → Paramètres** (taux du jour, commission, portiques, codes promo), **Administration → Comptes** (organisateurs et agents).

![Administration : paramètres à régler au premier démarrage](images/guide/admin-parametres.jpg)

*Administration → Paramètres (capture du guide d'utilisation)*

### 10.2 Activer le paiement FlexPay

1. Chez FlexPay, déclarez l'adresse de retour : `https://billets.mondomaine.cd/api/payments/flexpay/callback`.
2. Dans la configuration : `PAYMENT_PROVIDER=flexpay`, `FLEXPAY_ENV=live`, `FLEXPAY_MERCHANT`, `FLEXPAY_TOKEN` (laissez les trois adresses `FLEXPAY_…_URL` vides sauf indication de FlexPay). `PUBLIC_URL` doit être **identique** à l'adresse du site.
3. Redémarrez (méthode 2 : **Action → Construire** ; 4 : `sudo systemctl restart ticketndebiso` ; 5 : redéployer ; 6 : `docker compose … up -d`).
4. Faites un **achat réel de 1 $** avec votre propre numéro Mobile Money, puis scannez le billet reçu.

### 10.3 SMS, e-mail et vérification des comptes

Les clients confirment leur **téléphone** (code reçu par SMS) et leur **e-mail** (lien reçu, ou « Vérifier avec Google » si `GOOGLE_CLIENT_ID` est renseigné). Testez avec un client fictif : il doit recevoir le code **et** le lien, et son compte se débloque après les deux. Si le journal affiche `Vérification : envoi SMS impossible`, vérifiez le crédit Africa's Talking, la clé et le format du numéro.

### 10.4 Application Android des agents

Installez `TicketNdeBiso-Scan-v3.10.92.apk` (Releases) sur chaque téléphone (Android 7 ou plus), saisissez l'adresse du serveur (`https://billets.mondomaine.cd`, ou `http://IP:3000` pour la méthode 1) et connectez l'agent. Sans réseau, le portique fonctionne hors ligne et se synchronise ensuite.

### 10.5 Liste de contrôle avant d'ouvrir au public

- [ ] `npm run preflight` (ou le journal de démarrage) : aucun point bloquant
- [ ] Le site s'ouvre en HTTPS depuis un téléphone en 4G, avec le cadenas
- [ ] `deploy/verifier-deploiement.sh https://…` : 19 contrôles sur 19
- [ ] Le journal affiche `données : MySQL` et `mode EXPLOITATION`
- [ ] Double authentification active pour **deux** administrateurs (et pour DSM, méthode 2)
- [ ] Seuls les ports 22 (ou SSH), 80 et 443 sont ouverts ; aucun port 3000 ni 3306 exposé
- [ ] **`TNB_DATA_KEY` recopiée hors du serveur** (coffre-fort + copie papier sous clé)
- [ ] Une sauvegarde faite, **copiée hors du serveur**, et **une restauration réussie** sur une machine vierge (durée notée)
- [ ] Achat réel de 1 $ confirmé et billet scanné avec l'application Android
- [ ] Un client test reçoit son code SMS **et** son lien e-mail
- [ ] Sonde de surveillance externe sur `/api/health` avec alerte à deux personnes
- [ ] Version déployée notée : 3.10.92 (les corrections d'affichage de la branche `version-3.10.93`, publication à 3 $ et badge « 3 comptes », attendent la CI GitHub : voir la procédure de test limité)
- [ ] Un **test limité** (un événement, quelques dizaines de personnes, petits montants) avant le grand public

## 11. Sauvegardes et restauration

### 11.1 Ce qui est sauvegardé, par méthode

| | Module de l'application | Sauvegarde SQL | Copie hors machine | Reprise du matériel perdu |
| --- | --- | --- | --- | --- |
| **1. Localhost** | `data/sauvegardes` | (fichier `kolapass.json`) `deploy/sauvegarde.sh` | disque USB ou autre PC | remettre les 2 fichiers dans `data/` |
| **2. Synology** | `data/sauvegardes` | nuit à 3 h, 30 jours (`sauvegardes-mysql`) | **Hyper Backup** (USB, autre NAS, C2, cloud) à 4 h | réinstaller, remettre `ticketndebiso.env`, importer la dernière sauvegarde |
| **3. PostgreSQL** | (à développer) | pgBackRest (cible) | dépôt chiffré distant (cible) | sans objet aujourd'hui |
| **4. MySQL sans Docker** | `/var/lib/ticketndebiso/sauvegardes` | nuit à 3 h, `/var/backups/ticketndebiso`, 30 jours | **à mettre en place** (`rsync`) | réinstaller, restaurer le `.sql.gz` |
| **5. Railway** | volume `/data` (même plateforme) | fonction *Backups* de Railway (à activer) ; `mysqldump` ponctuel | **téléchargement manuel** régulier | recréer le projet, importer |
| **6. VPS + Docker** | `deploy/data/sauvegardes` | nuit, `deploy/sauvegardes`, 30 jours | **à mettre en place** (`rsync`) + instantané du fournisseur | réinstaller, restaurer le `.sql.gz` |

Dans tous les cas, **trois choses se conservent hors de la machine** : la dernière sauvegarde, le fichier de configuration, et la clé **`TNB_DATA_KEY`**. Une sauvegarde sans la clé est illisible.

![Administration → Sauvegardes : état, planification, emplacement](images/guide/admin-sauvegardes.jpg)

*Administration → Sauvegardes : sauvegarde automatique planifiée, manuelle, téléchargement, restauration en un clic*

### 11.2 Restaurer depuis l'application (le cas courant)

**Administration → Sauvegardes → Restaurer** sur la sauvegarde voulue (une sauvegarde de sécurité est faite avant). Aucune commande n'est nécessaire.

### 11.3 Restaurer la base MySQL depuis un fichier `.sql.gz`

Arrêtez d'abord l'application, restaurez, puis redémarrez.

```bash
# Méthode 4 (sans Docker)
sudo systemctl stop ticketndebiso
gunzip -c /var/backups/ticketndebiso/ticketndebiso-AAAAMMJJ-HHMM.sql.gz | sudo mysql --defaults-extra-file=/etc/ticketndebiso/mysql-sauvegarde.cnf ticketndebiso
sudo systemctl start ticketndebiso

# Méthode 6 (VPS + Docker, depuis deploy/)
docker compose --env-file .env.production -f docker-compose.production.yml stop app
gunzip -c sauvegardes/ticketndebiso-AAAAMMJJ-HHMM.sql.gz | docker compose --env-file .env.production -f docker-compose.production.yml exec -T mysql \
  sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" ticketndebiso'
docker compose --env-file .env.production -f docker-compose.production.yml start app
```

Méthode 2 (Synology) : arrêtez `ticketndebiso-app`, ouvrez un terminal `sh` dans `ticketndebiso-backup` et tapez `gunzip -c /sauvegardes/ticketndebiso-AAAAMMJJ-HHMM.sql.gz | MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -h mysql -uroot "$MYSQL_DATABASE"`, puis redémarrez `ticketndebiso-app`. Méthode 5 (Railway) : onglet *Backups* du service MySQL, ou import d'une sauvegarde de l'application.

### 11.4 Exercice de restauration (avant l'ouverture, puis chaque mois)

1. Restaurez la dernière sauvegarde sur une **machine vide** (même une machine locale).
2. Démarrez l'application avec la clé `TNB_DATA_KEY` de production, **sans paiement actif** (`PAYMENT_PROVIDER=off`).
3. Vérifiez qu'un billet récent se contrôle et que les totaux de l'onglet Finance sont ceux de la veille.
4. Notez la durée : c'est votre **vrai délai de reprise**, le seul chiffre qui compte.

## 12. Mises à jour et retour arrière

| Méthode | Mise à jour | Retour arrière |
| --- | --- | --- |
| 1. Localhost | arrêter, remplacer le dossier (garder `data/`), relancer | remettre l'ancien dossier |
| 2. Synology | sauvegarde dans l'application, copier le nouveau zip **par-dessus** `ticketndebiso`, **Projet → Action → Construire** | ré-extraire l'ancien zip, **Construire** |
| 3. PostgreSQL | — | — |
| 4. MySQL sans Docker | `sudo bash installer-sans-docker.sh --mise-a-jour` (sauvegarde SQL préalable) | automatique si la nouvelle version ne répond pas ; manuel : `sudo mv /opt/ticketndebiso/app.precedent /opt/ticketndebiso/app` |
| 5. Railway | nouveau commit sur la branche connectée, ou **Deploy** | **Deployments → Redeploy** d'une version précédente |
| 6. VPS + Docker | `bash mettre-a-jour.sh` (section 9.5) | automatique (image `ticketndebiso:avant-maj`) |

Avant toute mise à jour : une **sauvegarde manuelle** (Administration → Sauvegardes) et, en période d'événement, **pas de mise à jour**. Les données (MySQL) sont conservées ; les mots de passe MySQL et `TNB_DATA_KEY` ne changent jamais.

## 13. Dépannage

| Message ou symptôme | Cause et correction |
| --- | --- |
| `Démarrage refusé (APP_ENV=production)` suivi d'une liste | corrigez chaque ligne citée (souvent `PUBLIC_URL` sans `https://`, `SETUP_CODE` trop court, `TNB_DATA_KEY` laissée vide ou à `A_REMPLACER`) ; `npm run preflight` donne la même liste |
| `Donnée chiffrée illisible : TNB_DATA_KEY ne correspond pas…` | la clé a été modifiée : remettez celle du coffre-fort |
| `MySQL injoignable` | MySQL démarre encore (30 s) ; sinon son journal. Sur Railway : le service MySQL est-il démarré, et `MYSQL_URL` référence-t-il bien `${{MySQL.MYSQL_URL}}` ? |
| `Access denied for user` | les mots de passe MySQL ont changé après le premier démarrage : remettez les anciens |
| `SMS : choisissez SMS_PROVIDER…` ou `E-mail : SMTP_HOST et MAIL_FROM obligatoires` | renseignez SMS et SMTP ; ou, au premier essai seulement, `VERIFICATION=off` |
| L'e-mail ne part pas | VPS : `nc -zv votre-smtp 587` ; **Railway : le forfait Hobby bloque le SMTP** (forfait Pro nécessaire) |
| `Un autre serveur Ticket Nde Biso utilise déjà la base` | une seconde copie tourne sur la même base : arrêtez-la |
| `Base MySQL … verrouillée par un autre serveur : attente` | normal jusqu'à 75 s après une coupure brutale |
| Le certificat HTTPS n'est pas obtenu | le DNS ne pointe pas vers le serveur, ou les ports 80/443 ne sont pas ouverts (pare-feu, box, groupe de sécurité de l'hébergeur) : `journalctl -u caddy -n 50` ou `docker compose … logs caddy` |
| Page de connexion DSM au lieu du site (Synology) | le nom d'hôte du proxy inversé ne correspond pas exactement à l'adresse tapée |
| Marche en 4G mais pas depuis le Wi-Fi du bureau (NAS) | la box ne gère pas le « NAT loopback » : ajoutez le nom du site dans le DNS local vers l'IP du NAS |
| Paiements « en attente » | adresse de retour FlexPay erronée ou `PUBLIC_URL` différente de l'adresse du site |
| Ventes refusées « base de données indisponible » | MySQL arrêté : redémarrez-le, tout reprend seul ; les portiques continuent hors ligne |
| Mémoire qui monte | **Administration → Contrôle → Archives** : archivez les événements soldés (un million de billets ≈ 1 Go) |
| Mot de passe ou téléphone 2FA perdu, sans autre administrateur | `node server/index.mjs --reset-password IDENTIFIANT` ou `--reset-2fa IDENTIFIANT` (dans le conteneur ou sur le serveur), puis **redémarrez** le service |

## 14. Coûts, et d'où viennent les chiffres

### 14.1 Coût mensuel par méthode (indicatif, hors TVA, au 13 novembre 2026)

| Méthode | Coût mensuel | Ce qu'il comprend, et ce qu'il laisse de côté |
| --- | --- | --- |
| 1. Localhost | 0 $ | électricité ; pas d'Internet public |
| 2. Synology | 0 $ de plus | matériel déjà acheté, abonnement Internet avec IP publique, nom de domaine (≈ 1 $/mois), onduleur, disque de sauvegarde |
| 3. PostgreSQL | — | non disponible ; coût de développement à chiffrer |
| 4. MySQL sans Docker | ≈ 5 à 15 $ | le serveur (OVHcloud VPS-1 ≈ 4,54 $ avec engagement de 12 mois) ; nom de domaine ; base managée en option |
| 5. Railway | ≈ 20 à 30 $ | forfait Pro 20 $ (consommation de 20 $ incluse) ; **estimation** pour une petite exploitation |
| 6. VPS + Docker | ≈ 5 à 15 $ | le serveur ; stockage de copie hors serveur (quelques dollars) ; nom de domaine |

À ajouter dans **toutes** les méthodes en ligne : le **nom de domaine**, les **SMS** (Africa's Talking, à la consommation), le **serveur SMTP** (souvent inclus avec la messagerie), et les **frais FlexPay** sur chaque paiement.

### 14.2 Sources des prix et des contraintes (consultées le 13 novembre 2026)

- Railway, [forfaits et tarifs](https://docs.railway.com/pricing/plans) : Hobby 5 $, Pro 20 $, mémoire 10 $/Go/mois, processeur 20 $/vCPU/mois, volume 0,15 $/Go/mois, trafic sortant 0,05 $/Go.
- Railway, [réseau sortant](https://docs.railway.com/networking/outbound-networking) : « SMTP is only available on the Pro plan and above ».
- Railway, [régions](https://docs.railway.com/reference/regions) et [MySQL](https://docs.railway.com/databases/mysql) : quatre régions ; MySQL en un seul nœud, sans bascule automatique ; sauvegarde à l'instant voulu sur 7 jours.
- Hetzner, [ajustement des prix](https://docs.hetzner.com/general/infrastructure-and-availability/price-adjustment/) (nouveaux prix du 15 juin 2026) et [relevé des offres et de leur disponibilité](https://www.bitdoze.com/hetzner-cloud-cost-optimized-plans/) : CX23 non commandable en octobre 2026.
- [Comparatif des VPS les moins chers](https://www.techplained.com/cheapest-vps-providers) (relevé du 19 octobre 2026) : OVHcloud VPS-1, Hostinger KVM 1, DigitalOcean, Vultr.
- [Prix du Go de mémoire des VPS](https://findstack.com/resources/cheapest-vps-hosting) (relevé d'août 2026) : Hostinger KVM 2, Contabo.

Les prix des hébergeurs sont relevés sur des **sites tiers** pour OVHcloud, Hostinger et DigitalOcean (leurs pages officielles n'étaient pas consultables depuis l'environnement de travail) : **vérifiez-les sur le site de l'hébergeur avant de payer**. Les tarifs Railway et Hetzner viennent de leur documentation officielle.

## 15. Annexes

### 15.1 Fichiers du dépôt utilisés, par méthode

| Méthode | Fichiers |
| --- | --- |
| 1 | `demarrer-windows.bat`, `demarrer.sh`, `release/LISEZMOI.txt`, `deploy/sauvegarde.sh`, `docs/EXECUTION-LOCALE.md`, `deploy/xampp/` (variante MariaDB) |
| 2 | `deploy/synology/docker-compose.yml`, `deploy/synology/ticketndebiso.env.exemple`, `deploy/cloudflare-tunnel/`, `docs/DEPLOIEMENT-SYNOLOGY.md` |
| 3 | `docs/POSTGRESQL-PRODUCTION.md` (aucun fichier d'installation : non disponible) |
| 4 | `deploy/sans-docker/installer-sans-docker.sh`, `creer-base.sql`, `sauvegarde-mysql.sh`, `Caddyfile`, `ticketndebiso.service`, `ticketndebiso.env.example` |
| 5 | `Dockerfile`, `deploy/railway/railway.json`, `deploy/railway/variables.exemple` |
| 6 | `deploy/install.sh`, `docker-compose.production.yml`, `docker-compose.externe.yml`, `Caddyfile.production`, `mettre-a-jour.sh`, `sauvegarde.sh`, `verifier-deploiement.sh` |
| Toutes | `deploy/.env.production.example`, `server/preflight.mjs` (`npm run preflight`), `deploy/verifier-deploiement.sh` |

### 15.2 Commandes utiles

```bash
npm run preflight                                    # contrôle de la configuration (avant de démarrer)
bash deploy/verifier-deploiement.sh https://SITE     # contrôle du site (19 points)
curl -fsS https://SITE/api/health                    # {"ok":true}
journalctl -u ticketndebiso -f                       # journal (méthode 4)
docker compose --env-file .env.production -f docker-compose.production.yml logs -f app   # journal (méthode 6)
```

### 15.3 Ce que ce document remplace

| Document | Sort |
| --- | --- |
| `docs/RAPPORT-MISE-EN-PRODUCTION.md` (3.0.1) | procédures remplacées par ce document (note de renvoi ajoutée en tête) ; verdicts et risques historiques conservés |
| `docs/DEPLOIEMENT.md`, `PRODUCTION.md`, `DEPLOIEMENT-SYNOLOGY.md`, `DEPLOYER-SOI-MEME.md`, `DEPLOIEMENT-XAMPP.md`, `POSTGRESQL-PRODUCTION.md` | conservés : ce sont les guides détaillés de chaque route ; ce document les résume et les relie |
| Procédure de test limité 3.10.92 | à suivre **après** la mise en ligne |

