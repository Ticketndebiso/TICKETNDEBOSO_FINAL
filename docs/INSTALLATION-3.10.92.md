# Ticket Nde Biso — Document d'installation du site

Chris Kamanda · 13 novembre 2026 · application en version 3.10.92

> Ce document explique, pas à pas, comment **installer Ticket Nde Biso (TNB)** : les prérequis, les cinq manières d'installer le serveur pour un essai (paquet « prêt à lancer » sous Windows et Linux, code source, Docker, XAMPP), le **premier démarrage** (création de l'administrateur et de l'équipe de validation), la configuration, l'installation de l'application Android des agents, les sauvegardes, les mises à jour, la vérification et le dépannage. Pour **ouvrir le site au public** (hébergement, HTTPS, MySQL, FlexPay), il renvoie au document « Mise en production : 6 méthodes ».

## 1. À quoi sert ce document

Ce document est le **point d'entrée de l'installation**. Il remplace, pour la version 3.10.92, quatre guides plus anciens qui restent dans le dépôt : `EXECUTION-LOCALE.md` (écrit pour la 2.3.1), `DEPLOIEMENT.md`, `DEPLOIEMENT-XAMPP.md` (écrit pour la 2.4.4) et `PRODUCTION.md`. Ces guides existaient en Markdown seulement : **il n'existait pas de version Word, PDF ou PowerPoint**. Celle-ci est la première.

| Vous voulez… | Lisez |
| --- | --- |
| Installer pour essayer, former, démontrer | **ce document**, sections 3 à 9 |
| Installer l'application des agents (portiques) | **ce document**, section 10 |
| Sauvegarder, mettre à jour, dépanner | **ce document**, sections 11 à 14 |
| Ouvrir au public (nom de domaine, HTTPS, MySQL, FlexPay, SMS, e-mail) | `MISE-EN-PRODUCTION-3.10.92` (six méthodes : localhost, Synology, PostgreSQL, MySQL, Railway, VPS) |
| Savoir comment la plateforme est construite et ce qu'elle fait | `DOCUMENTATION-PLATEFORME-3.10.92` |
| Tester avant d'ouvrir | `TEST-LIMITE-3.10.92` |

**Ce que montrent les captures.** Les captures de terminal viennent d'un **vrai serveur lancé** (Node 22, version 3.10.92) sur la machine de rédaction : démarrage, création de l'administrateur, contenu du dossier de données, tests. Les écrans de l'application viennent des captures déjà prises sur les instances de démonstration ; l'écran d'installation date de la version 2.4.1 et **ne montre pas** les trois blocs de l'équipe de validation ajoutés ensuite (ils sont décrits dans le tableau de la section 6). Les écrans d'Android et de Windows (invite de commandes, pare-feu) ne sont pas reproduits : aucun téléphone ni aucune machine Windows n'était disponible pour la rédaction.

## 2. Choisir le mode d'installation

![Choisir le mode d'installation selon l'objectif](entreprise/images/installation/choix-installation.png)

*Trois objectifs, trois chemins : essayer, modifier le code, ouvrir au public*

| Mode | Pour qui | Base de données | Compilation | Difficulté | Section |
| --- | --- | --- | --- | --- | --- |
| **A. Paquet « prêt à lancer » (Windows)** | essai, formation, démonstration | fichier JSON dans `data/` | aucune | très facile | 5.1 |
| **B. Paquet « prêt à lancer » (Linux, macOS)** | idem | fichier JSON | aucune | très facile | 5.2 |
| **C. Code source** | équipe technique qui modifie le code | fichier JSON | au premier lancement | facile | 5.3 |
| **D. Docker d'essai** | essai sur un serveur ou un NAS, sans installer Node | fichier JSON dans un volume | dans l'image | facile | 5.4 |
| **E. XAMPP (Windows)** | essai avec une vraie base MariaDB, comme en production | MariaDB de XAMPP | aucune | moyenne | 5.5 |
| **Mise en production** | vraies ventes | **MySQL 8 / MariaDB obligatoire** | — | moyenne | document dédié |

Les modes A à D utilisent le **fichier de données** : adapté aux essais, **pas à la production**. En exploitation (`APP_ENV=production`), le serveur exige MySQL, HTTPS, un service SMS, un serveur e-mail et une clé de chiffrement, et **refuse de démarrer** sinon. PostgreSQL n'est **pas pris en charge** par la version 3.10.92.

## 3. Ce qu'il faut avant de commencer

### 3.1 Matériel et logiciels

| Élément | Minimum pour un essai | Conseillé |
| --- | --- | --- |
| Ordinateur | Windows 10/11, Linux ou macOS ; 4 Go de mémoire ; 1 Go de disque libre | 8 Go ; disque SSD |
| **Node.js** | **20 ou plus récent** (version « LTS ») | **22 LTS** |
| Navigateur | Chrome, Edge ou Firefox récents | Chrome |
| Réseau | aucun pour un essai sur la machine seule | Wi-Fi commun avec les téléphones des agents |
| Téléphone des agents | Android 7.0 ou plus (l'application n'a pas besoin de Google Play) | caméra correcte, batterie chargée |
| Compte GitHub | pas nécessaire pour utiliser le paquet | utile pour suivre les versions |

Pour un essai, l'ordinateur n'est jamais le facteur limitant : le guide Synology compte environ **1 Go de mémoire pour un million de billets**.

### 3.2 Vérifier Node.js

Ouvrez un terminal (Windows : touche Windows, taper `cmd`, Entrée) et tapez `node --version`. Il doit afficher `v20…` ou plus.

![Vérification de Node.js et génération d'une clé de chiffrement](entreprise/images/installation/capture-prerequis.png)

*Terminal réel : Node.js v22 installé, puis génération d'une clé de chiffrement (la clé affichée est un exemple : générez la vôtre)*

La **clé de chiffrement** (`TNB_DATA_KEY`, 64 caractères hexadécimaux) protège les champs sensibles et signe les billets. Elle est **facultative pour un essai** (le serveur affiche un avertissement), **obligatoire en production**. Une fois des données créées avec une clé, le serveur refuse de démarrer sans **la même** clé : notez-la dans un coffre de mots de passe et copiez-la hors de la machine.

## 4. Obtenir la version 3.10.92

1. Ouvrez la page des **Releases** du dépôt : <https://github.com/kams77/KolaPos/releases>.
2. Téléchargez, dans la version voulue :
   - **`TicketNdeBiso-serveur-vX.Y.Z.zip`** : le serveur, application web **déjà compilée**, pilote MySQL inclus. C'est le fichier à prendre pour installer ;
   - **`TicketNdeBiso-Scan-….apk`** : l'application Android des agents (facultative).
3. **Ne prenez pas** « Source code (zip) » pour une installation simple : il ne contient pas l'application compilée (il faut alors le mode C).

![Contenu du paquet serveur](entreprise/images/installation/capture-paquet.png)

*Contenu du paquet « serveur prêt à lancer » (d'après la recette de fabrication `.github/workflows/release.yml`)*

Le paquet contient l'application compilée (`dist/`), le serveur (`server/`), les scripts d'installation en production (`deploy/`), les guides (`docs/`), les fichiers `Dockerfile` et `docker-compose.yml`, et les lanceurs `demarrer-windows.bat`, `demarrer-xampp.bat` et `demarrer.sh`. Les fichiers de test (`server/tests`) n'y sont pas : ils sont dans le code source.

> **Version.** Ce document décrit la **version 3.10.92**. Les corrections préparées sur la branche `version-3.10.93` attendent le contrôle automatique (GitHub Actions, bloqué pour un problème de facturation GitHub) : tant qu'il n'est pas relancé, prenez la dernière release publiée.

## 5. Installer le serveur pour un essai

### 5.1 Mode A — Paquet « prêt à lancer » sous Windows (le plus simple)

1. Installez **Node.js 20+** (<https://nodejs.org>, bouton « LTS »), avec les options par défaut.
2. **Décompressez** `TicketNdeBiso-serveur-vX.Y.Z.zip` dans un dossier sans espace ni accent si possible, par exemple `C:\TicketNdeBiso`.
3. Double-cliquez sur **`demarrer-windows.bat`**.
4. Une fenêtre noire demande un **code d'installation** : tapez un code de votre choix (par exemple `essai-ticket-2026`) et notez-le. Il ne sert qu'**une fois**, à créer le compte administrateur. Si vous appuyez sur Entrée sans rien taper, le serveur choisit un code au hasard et l'affiche.
5. Laissez la fenêtre **ouverte** : c'est le serveur. Pour l'arrêter : `Ctrl + C`.
6. Si Windows demande d'autoriser Node.js dans le pare-feu, acceptez pour les réseaux **privés** seulement.

![Démarrage réel du serveur](entreprise/images/mise-en-production/capture-local-demarrage.png)

*Terminal réel : le serveur indique son adresse, le dossier des données, l'avertissement de clé absente (acceptable en essai), le mode test des paiements, puis `{"ok":true}` sur l'adresse de santé*

Les deux adresses à connaître :

| Adresse | Pour qui |
| --- | --- |
| <http://localhost:3000> | **site public** : accueil, événements, tarifs, contact, inscription, connexion |
| <http://localhost:3000/pro> | **personnel** : administrateur, organisateurs, agents, équipe de validation |

### 5.2 Mode B — Paquet sous Linux ou macOS

```bash
unzip TicketNdeBiso-serveur-vX.Y.Z.zip
cd TicketNdeBiso-serveur-vX.Y.Z
chmod +x demarrer.sh
SETUP_CODE=essai-ticket-2026 ./demarrer.sh
```

Sans `SETUP_CODE`, le script le demande. Il vérifie que `node` est installé, sinon il le dit. Adresses identiques à celles du mode A.

### 5.3 Mode C — Depuis le code source (équipe technique)

```bash
git clone https://github.com/kams77/KolaPos.git
cd KolaPos
npm install        # une seule fois (quelques minutes, connexion Internet)
npm run build      # compile l'application web ; à refaire après chaque mise à jour du code
```

Puis démarrez :

| Système | Commande |
| --- | --- |
| Linux, macOS | `SETUP_CODE=essai-ticket-2026 npm start` |
| Windows (PowerShell) | `$env:SETUP_CODE="essai-ticket-2026"; npm start` |
| Windows (double-clic) | `demarrer-windows.bat` : compile au **premier** lancement s'il n'y a pas de `dist/` |

`npm start` lance `node server/index.mjs --production` : le serveur sert l'application compilée du dossier `dist/`. Les scripts utiles du `package.json` :

| Commande | Rôle |
| --- | --- |
| `npm run build` | compile l'application web (Vite) dans `dist/` |
| `npm start` | démarre le serveur (application compilée) |
| `npm run preflight` | contrôle de la configuration avant la production |
| `npm run lint` | vérification des types TypeScript |
| `npm run test:api`, `test:plateforme`, … | suites de tests autonomes (section 13) |

### 5.4 Mode D — Docker d'essai

Le fichier `docker-compose.yml` à la racine sert aux **essais rapides** (données dans un fichier, paiement simulé). Il n'est **pas** destiné à la production.

1. Ouvrez `docker-compose.yml` et remplacez `SETUP_CODE: "CHANGEZ_MOI"` par votre code.
2. Lancez : `docker compose up -d --build`.
3. Ouvrez `http://ADRESSE-DE-LA-MACHINE:3000`. Les données sont dans le dossier `./data` à côté du fichier.

Le conteneur démarre sans droits administrateur et contrôle sa propre santé (`/api/health` toutes les 30 secondes). Pour la production avec Docker, utilisez `deploy/install.sh` (VPS) ou `deploy/synology/docker-compose.yml` : voir le document de mise en production.

### 5.5 Mode E — XAMPP sous Windows (essai avec MariaDB)

Ce mode fait tourner le serveur avec la **vraie base** utilisée en production (MariaDB de XAMPP). Il demande XAMPP 8.2+ et Node.js 22 LTS.

1. Installez XAMPP dans `C:\xampp` (Apache, MySQL, phpMyAdmin suffisent).
2. Panneau XAMPP : **Start** sur MySQL. Dans **Config → my.ini**, réglez `max_allowed_packet=64M`, puis arrêtez et redémarrez MySQL (avec 1 Mo, une restauration ou une grosse photo peut échouer).
3. **Admin** (phpMyAdmin) → **Importer** → `deploy\xampp\creer-base.sql` : crée la base `ticketndebiso` et l'utilisateur `tnb`, droits limités à cette base.
4. Double-cliquez sur **`demarrer-xampp.bat`** : il crée `deploy\xampp\local.env`, choisit un **code d'installation** et une **clé de chiffrement**, vérifie Node.js, MariaDB, la base et `max_allowed_packet`, et dit quoi corriger.
5. Ouvrez <http://localhost:3000/pro> avec le code affiché.

Le mot de passe de la base de test (`Tnb-Local-2026`) est **connu de tous** : ne l'utilisez jamais en ligne. Pour une mise en ligne avec XAMPP, voir `DEPLOIEMENT-XAMPP.md`, partie B.

## 6. Premier démarrage : créer l'administrateur et l'équipe

![Les étapes du premier démarrage](entreprise/images/installation/premier-demarrage.png)

*Sept étapes, de la commande de démarrage à l'essai complet*

### 6.1 L'écran d'installation

Tant qu'aucun compte n'existe, le serveur affiche « Premier démarrage : créez le compte administrateur avec votre SETUP_CODE ». Ouvrez **<http://localhost:3000/pro>**.

![Écran d'installation de Ticket Nde Biso](images/guide/installation.jpg)

*Écran d'installation (capture de la version 2.4.1 : depuis la 2.6.0, trois blocs d'équipe s'ajoutent sous « Confirmer le mot de passe »)*

| Champ | Obligatoire | Règle |
| --- | --- | --- |
| Code d'installation | oui | le `SETUP_CODE` du serveur ; comparé de façon sûre ; un mauvais code est refusé (403) |
| Nom de l'organisation | non | affiché dans l'application Android et les documents |
| Nom de l'administrateur | oui | 120 caractères au plus |
| Identifiant | oui | 3 à 60 caractères : lettres, chiffres, `. _ @ + -` |
| Téléphone | non | format RDC, par exemple `+243…` |
| Mot de passe et confirmation | oui | **10 caractères au moins**, au moins **une lettre et un chiffre**, sans mot courant (`password`, `motdepasse`, `1234567890`, `azerty`, `kolapass`), sans l'identifiant |
| **Chef d'entreprise** | oui | nom, identifiant ; e-mail et téléphone facultatifs |
| **Responsable commercial** | oui | nom, identifiant, **région** (par exemple Kinshasa) ; e-mail facultatif |
| **Admin financier** | oui | nom, identifiant, **e-mail** du service financier ; téléphone facultatif |

Les **quatre identifiants doivent être différents** : quatre personnes, pas une seule qui cumule les rôles. Chaque reversement à un organisateur ou partenaire est confirmé dans cet ordre : Chef d'entreprise, Responsable commercial, administrateur, Admin financier.

### 6.2 Ce que le serveur fait et ce qu'il renvoie

À la validation, le serveur crée l'administrateur et les trois membres de l'équipe **en une seule opération**, ouvre la session de l'administrateur et affiche **une seule fois** le **mot de passe provisoire** de chaque membre (qui devra le changer à sa première connexion). Il inscrit l'installation dans le **journal d'audit**. L'installation ne peut se faire **qu'une fois** : ensuite, `/api/setup` répond « Le serveur est déjà initialisé ».

![Création de l'administrateur par l'API](entreprise/images/installation/capture-setup-api.png)

*Terminal réel : mauvais code refusé ; mot de passe trop courant refusé ; installation réussie avec les trois mots de passe provisoires ; seconde tentative refusée (les mots de passe affichés sont ceux d'une instance d'essai jetée)*

Notez les trois mots de passe provisoires et remettez-les en main propre à chaque membre.

### 6.3 Les premiers réglages (administrateur, 15 minutes)

1. **Double authentification** : menu du compte → **Activer la double authentification** (Google Authenticator ou Microsoft Authenticator). En production elle est **obligatoire** pour l'administrateur, les organisateurs et l'équipe (`REQUIRE_2FA=true`). Créez un **second administrateur** : sans lui, la perte du téléphone vous enferme dehors (voir la section 14).
2. **Administration → Personnalisation du site** : nom, textes de l'accueil, téléphone d'assistance.
3. **Administration → Contrôle des organisateurs et du site public → Tarifs et contact** : e-mail, WhatsApp, adresse, horaires. Vérifiez les formules de commission : **Concerts 12 %**, **Concerts Pro 22 %**, **Billetterie en ligne 8 %**.
4. **Administration → Paramètres** : taux de change, **portiques** (par exemple `Porte A`, `Porte B`), codes promotionnels de test.
5. **Administration → Comptes du personnel** : créez **un compte par agent de contrôle** (rôle *Agent*) et les guichetiers. Notez le mot de passe provisoire : il ne s'affiche qu'une fois ; l'agent choisit le sien à sa première connexion.
6. Contrôle rapide : ouvrez l'accueil <http://localhost:3000>, créez un compte client (en essai, le code de vérification **s'affiche dans la fenêtre du serveur**, ligne « VÉRIFICATION — MODE TEST »), achetez un billet avec le **paiement simulé** : le billet QR apparaît dans « Mes billets ».

> En essai, la vente en ligne est en **MODE TEST** : aucun argent n'est débité, les billets portent la mention « TEST » et seront **refusés au portique** dès que le paiement réel est activé.

## 7. Où sont les données

Le serveur écrit tout dans le dossier **`data/`** (variable `DATA_DIR`), créé au premier démarrage :

![Le dossier data après le premier démarrage](entreprise/images/installation/capture-dossier-data.png)

*Terminal réel : le dossier `data/` d'une installation fraîche, droits `600` (lecture et écriture pour le propriétaire seulement)*

| Élément | Rôle |
| --- | --- |
| `kolapass.json` | **état complet** (comptes, événements, billets, commandes…) ; réécrit de façon atomique |
| `kolapass.journal` | **journal des modifications** : après une coupure brutale, le serveur rejoue le journal et ne perd aucune vente confirmée |
| `sauvegardes/` | copies automatiques : `kolapass-AAAA-MM-JJ.json` (une par jour, 14 jours conservés) et sauvegardes compressées `tnb-….json.gz` avec leur fichier `.meta` (empreinte SHA-256) |
| `partenaires/` | logos des partenaires |

**Règles.** Ne modifiez jamais ces fichiers à la main. Copiez `data/` **hors de la machine** régulièrement. Avec MySQL (production), l'état est dans la base ; `data/` ne garde que les sauvegardes et les logos.

## 8. La configuration par variables d'environnement

Le serveur se règle **uniquement par variables d'environnement** (pas de fichier de configuration à éditer dans le code). En essai, quelques-unes suffisent ; en production, elles se placent dans `.env.production`, `ticketndebiso.env` ou le panneau de l'hébergeur (voir le document de mise en production).

| Groupe | Variable | Rôle et valeur par défaut |
| --- | --- | --- |
| **Réseau** | `PORT` | port d'écoute, **3000** par défaut |
| | `HOST` | adresse d'écoute, `0.0.0.0` par défaut ; `127.0.0.1` si un proxy tourne sur la même machine |
| | `PUBLIC_URL` | adresse publique **https** sans « / » final ; sert aux liens des SMS, aux rappels FlexPay |
| | `TRUST_PROXY` | `true` derrière un proxy (Caddy, Synology, Nginx) |
| | `COOKIE_SECURE` | `true` si le site est servi en HTTPS |
| **Démarrage** | `SETUP_CODE` | code d'installation (12 caractères ou plus en production) |
| | `APP_ENV` | `production` active les **garde-fous** (le serveur refuse de démarrer si un réglage est dangereux) |
| | `NODE_ENV` | `production` sert l'application compilée (équivalent de `--production`) |
| | `DIST_DIR` | dossier de l'application compilée (`dist` par défaut) |
| **Données** | `DATA_DIR` | dossier des données (`./data` par défaut) |
| | `MYSQL_URL` | `mysql://utilisateur:motdepasse@hôte:3306/base` ; sinon `MYSQL_HOST`, `MYSQL_USER`, `MYSQL_PASSWORD`, `MYSQL_DATABASE`, `MYSQL_PORT` |
| | `MYSQL_SSL`, `MYSQL_SSL_CA` | chiffrement de la liaison avec une base distante |
| | `MYSQL_LOCK_WAIT_S` | attente du verrou « un seul serveur par base » (75 s par défaut) |
| | `BACKUP_DIR`, `BACKUP_MIRROR_DIR` | dossier des sauvegardes (`data/sauvegardes`) et **copie miroir** vers un autre disque |
| | `PARTNERS_DIR` | dossier des logos partenaires |
| **Sécurité** | `TNB_DATA_KEY` | clé de chiffrement des champs sensibles et des sauvegardes (`openssl rand -hex 32`) ; **ne jamais changer** |
| | `REQUIRE_2FA` | `true` : double authentification obligatoire pour le personnel |
| **Paiement** | `PAYMENT_PROVIDER` | `simulation` (essai, par défaut) · `flexpay` · `off` |
| | `FLEXPAY_ENV` | `sandbox` (argent fictif) ou `live` (réel) |
| | `FLEXPAY_MERCHANT`, `FLEXPAY_TOKEN` | code marchand et jeton d'API FlexPay |
| | `FLEXPAY_API_URL`, `FLEXPAY_CHECK_URL` | adresses FlexPay si elles diffèrent des valeurs par défaut |
| **SMS** | `SMS_PROVIDER` | `africastalking` ou `webhook` |
| | `AT_USERNAME`, `AT_API_KEY`, `AT_SENDER_ID`, `AT_ENV`, `AT_API_URL` | réglages Africa's Talking (`AT_ENV=sandbox` pour les essais) |
| | `SMS_WEBHOOK_URL`, `SMS_WEBHOOK_TOKEN` | passerelle SMS maison (https en production) |
| **E-mail** | `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | serveur d'envoi ; port 587 + `starttls` par défaut, 465 avec `ssl` |
| **Vérification** | `VERIFICATION` | `on` (SMS et e-mail réels) · `console` (codes affichés dans le journal, essai) · `off` |
| **Connexion Google** | `GOOGLE_CLIENT_ID` | facultatif, forme `xxxx.apps.googleusercontent.com` |
| **Diagnostic** | `TNB_DEBUG`, `TNB_VERIFY_TRACKING` | aide à la mise au point et aux tests ; ne pas activer en exploitation |

Pour un essai, **aucune** variable n'est nécessaire sauf `SETUP_CODE`. Dès que vous dépassez l'essai, lancez `npm run preflight` : il liste chaque point bloquant (✗) et chaque avertissement (!) **avant** le démarrage, sans rien afficher de secret.

![Contrôle de configuration : PRÊT](entreprise/images/mise-en-production/capture-preflight-pret.png)

*Terminal réel : contrôle de configuration d'une installation complète (valeurs d'exemple)*

### Les garde-fous de l'exploitation

Avec `APP_ENV=production`, le serveur **refuse de démarrer** si l'une de ces conditions manque : `SETUP_CODE` de 12 caractères ou plus ; `COOKIE_SECURE=true` ; `PUBLIC_URL` en https ; `TRUST_PROXY=true` ; `REQUIRE_2FA=true` ; `PAYMENT_PROVIDER` égal à `flexpay` (avec `FLEXPAY_ENV=live`) ou `off` ; `MYSQL_URL` ; `TNB_DATA_KEY` de 32 caractères ou plus ; un fournisseur SMS ; un serveur SMTP avec `MAIL_FROM`.

![Suite de tests du contrôle avant production](entreprise/images/installation/capture-test-preflight.png)

*Terminal réel : la suite de tests du contrôle de configuration (26 vérifications : chaque erreur dangereuse est refusée, aucun secret n'apparaît dans le rapport)*

## 9. Utiliser l'application depuis d'autres appareils

### 9.1 Téléphones et PC sur le même Wi-Fi

1. Trouvez l'adresse IP de l'ordinateur : Windows `ipconfig` (« Adresse IPv4 »), macOS Réglages → Réseau, Linux `ip -4 addr`.
2. Réservez-lui une **adresse fixe** dans la box (réservation DHCP), sinon elle change au redémarrage.
3. Windows : autorisez le port 3000 pour les réseaux privés seulement :
   ```powershell
   New-NetFirewallRule -DisplayName "Ticket Nde Biso" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
   ```
4. Sur le téléphone, ouvrez `http://192.168.1.20:3000` (site) ou `http://192.168.1.20:3000/pro` (personnel), en remplaçant l'adresse par la vôtre.

### 9.2 Ce qui change sans HTTPS

| Fonction | En HTTP (essai local) | En HTTPS (production) |
| --- | --- | --- |
| Site, achats, guichet, administration | fonctionnent | fonctionnent |
| **Caméra dans le navigateur** (scan sur une page web) | **refusée** par le navigateur hors `localhost` | autorisée |
| Application Android des agents | fonctionne (avertissement) | fonctionne ; **exige** `https://` hors réseau local |
| Cookies de session | non sécurisés | `Secure`, `HttpOnly`, `SameSite=Strict` |

## 10. Installer l'application Android des agents

![Installer l'application des agents](entreprise/images/installation/installation-android.png)

*De l'APK au premier scan*

1. **Récupérer l'APK** : sur la page des Releases, téléchargez `TicketNdeBiso-Scan-….apk`. L'application fonctionne sur **Android 7.0 ou plus** (`minSdk 24`), n'a pas besoin de Google Play : le lecteur de QR est intégré (CameraX et ML Kit).
2. **Installer** : ouvrez le lien de l'APK **sur le téléphone** (ou copiez-le par câble USB ou WhatsApp), autorisez l'installation depuis cette source, ouvrez **Ticket Nde Biso (agents)** et autorisez la **caméra**.
3. **Configurer une fois par téléphone** :

   | Champ | Exemple |
   | --- | --- |
   | Adresse du serveur | `https://billets.mondomaine.cd`, ou `http://192.168.1.20:3000` sur le réseau local |
   | Identifiant | `agentq1` |
   | Mot de passe | le provisoire, puis celui que l'agent choisit (10 caractères, lettres et chiffres) |

4. Choisissez l'**événement** (ou « Tous les événements ») et la **porte** : le choix reste mémorisé.

| Écran au portique | Signification | Geste |
| --- | --- | --- |
| **Vert « ENTRÉE OK »** + bip court | billet valide, entrée enregistrée | laisser passer |
| **Orange « DÉJÀ ENTRÉ »** + double vibration | billet déjà scanné (heure et porte du 1er passage) | refuser, appeler le superviseur |
| **Rouge « BILLET INVALIDE / BLOQUÉ / AUTRE ÉVÉNEMENT »** | faux billet, annulé ou mauvais événement | refuser |
| **« INVITATION OK », « TROP TÔT », « INVITATION EXPIRÉE »** | invitation d'hôte : fenêtre de 12 h avant à 48 h après l'événement | selon l'écran |

Fonctions : **Saisir un code** (QR abîmé), **Lampe**, **Synchro**. **Hors ligne** : toutes les 15 secondes l'application télécharge la liste des billets (sans téléphone ni montant) ; si le réseau tombe, elle continue avec cette liste et met les entrées en file d'attente, envoyées au retour du réseau. Si deux téléphones hors ligne ont laissé entrer le même billet, le serveur garde le premier passage et signale l'autre dans le **journal des scans**. Avant l'ouverture des portes, chaque téléphone doit afficher « ● En ligne ».

![Le portique dans l'espace des agents](images/guide/agent-portique.jpg)

*Le contrôle d'entrée dans le navigateur (onglet Portique) : mêmes résultats que l'application*

**Mise à jour et signature.** Installez le nouvel APK par-dessus l'ancien. Les réglages sont conservés **seulement si la même clé de signature** a servi (clé stockée dans les secrets GitHub `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS`) ; sans clé, il faut désinstaller l'ancienne version. Gardez la clé `kolapass-release.jks` en lieu sûr : la perdre oblige à réinstaller l'application sur tous les téléphones. `VERSION_CODE` doit augmenter à chaque version.

**Compiler soi-même** (facultatif) : Android Studio (JDK 17, SDK 35), dossier `android/`, puis `./gradlew assembleRelease` ; l'APK est dans `app/build/outputs/apk/release/app-release.apk`.

## 11. Sauvegarder et restaurer

| Quoi | Où | Fréquence |
| --- | --- | --- |
| Copie automatique | `data/sauvegardes/` (14 jours) | chaque jour |
| Copie manuelle | **Administration → Sauvegardes → Sauvegarder maintenant** (téléchargement : confirmation d'identité demandée) | avant chaque événement important |
| Copie hors machine | `deploy/sauvegarde.sh /mnt/disque-externe/kolapass` dans `cron`, ou `BACKUP_MIRROR_DIR` | toutes les heures par exemple |

**Restaurer** : **Administration → Restaurer…**, choisissez le fichier. **Toutes** les données actuelles sont remplacées et tout le monde est déconnecté.

**Si le serveur ne démarre plus** : arrêtez-le, lisez son message (fichier illisible, journal endommagé, fichier absent alors que des sauvegardes existent), remplacez `data/kolapass.json` par la copie voulue en y joignant le `kolapass.journal` de la **même copie** (ou supprimez le journal si vous restaurez la copie du jour de `sauvegardes/`), puis redémarrez. **Exercez-vous à restaurer avant d'en avoir besoin.**

## 12. Mettre à jour et déplacer

| Installation | Procédure |
| --- | --- |
| **Paquet** | sauvegarde manuelle ; arrêter le serveur ; décompresser la nouvelle version **dans un autre dossier** ; copier l'ancien dossier `data/` (et `deploy/xampp/local.env` pour XAMPP) dans le nouveau ; démarrer ; vérifier |
| **Code source** | sauvegarde ; `git pull` ; `npm install` ; `npm run build` ; redémarrer |
| **Docker de production** | `bash deploy/mettre-a-jour.sh` : contrôle de configuration, sauvegarde de la base (arrêt si vide), mise de côté de l'image actuelle, construction, attente de la santé (2 min), contrôle, **retour automatique** en cas d'échec |

**Déplacer sur une autre machine** : installez la même version, arrêtez l'ancien serveur, copiez `data/` **et** la clé `TNB_DATA_KEY`, démarrez, contrôlez.

**Désinstaller** : sauvegarde hors machine ; arrêt du serveur ; suppression du dossier. Aucune autre trace n'est laissée (pas de service ni de registre) sauf le service systemd ou la tâche planifiée si vous en avez créé.

## 13. Vérifier l'installation

| Contrôle | Commande ou geste | Résultat attendu |
| --- | --- | --- |
| Santé | ouvrir `/api/health` | `{"ok":true}` |
| Configuration | `npm run preflight` | « PRÊT », aucun point bloquant |
| Site déployé | `bash deploy/verifier-deploiement.sh http://127.0.0.1:3000 --local` | **19 points sur 19**, code de sortie 0 |
| Compte | connexion `/pro` | administrateur et équipe reconnus |
| Parcours | vente simulée, scan vert, 2ᵉ scan orange, faux code rouge | conformes |
| Sauvegarde | sauvegarder puis restaurer | données identiques |
| **Tests automatiques** (code source) | `npm run test:plateforme`, `test:api`, … | 0 échec |

![Contrôle de déploiement : 19 points sur 19](entreprise/images/mise-en-production/capture-verifier-local.png)

*Terminal réel : le contrôle de déploiement sur le serveur d'essai (`--local` accepte le HTTP)*

Le dépôt contient **47 suites autonomes** (2 141 vérifications, 0 échec le 13 novembre 2026). Chaque suite se lance seule avec Node, sans service externe ; certaines (`api`, `android`) demandent un serveur démarré (`BASE_URL`, `SETUP_CODE`).

> **Mise à jour du 16 novembre 2026 (3.10.92)** : le dépôt compte désormais **53 suites** ; 50 d'entre elles (hors API et Android, qui demandent un serveur actif, et MySQL, qui demande une base) ont été rejouées une à une : **0 échec, environ 2 180 vérifications**. Les chiffres datés du 13 novembre ci-dessus restent ceux de la 3.10.92.


## 14. Dépannage

| Symptôme | Cause probable | Solution |
| --- | --- | --- |
| `node` introuvable | Node.js absent ou terminal ouvert avant l'installation | installer Node.js LTS, rouvrir le terminal |
| Le serveur affiche « Fichiers du serveur introuvables » | lancement depuis le mauvais dossier ou « Source code (zip) » | utiliser le paquet `TicketNdeBiso-serveur-…zip` |
| Page blanche ou 404 en mode source | l'application n'est pas compilée | `npm run build` (ou paquet prêt à lancer) |
| `EADDRINUSE` (port 3000 occupé) | un autre programme, ou un second serveur | arrêter l'autre, ou `PORT=3001` |
| « Code d'installation incorrect » | mauvais `SETUP_CODE` | reprendre le code **saisi au démarrage** (ou affiché par le serveur) |
| « Le serveur est déjà initialisé » | l'administrateur existe déjà | se connecter sur `/pro` ; pour repartir de zéro en essai : arrêter, supprimer `data/` |
| « Mot de passe trop courant » ou « Identifiant invalide » | règles de la section 6.1 | corriger la saisie |
| Refus de démarrer en production | un garde-fou manque | lire chaque ligne affichée ; `npm run preflight` |
| Refus de démarrer : clé de chiffrement | `TNB_DATA_KEY` différente de celle des données | remettre **la même** clé (jamais en générer une autre) |
| `403 Requête refusée` avec `curl` | en-tête anti-CSRF absent | ajouter `X-Requested-With: kolapass` (les pages, elles, refusent les outils d'aspiration) |
| « Compte bloqué » ou « Trop d'essais » | 5 mots de passe erronés : blocage de **15 minutes** | attendre, ou débloquer dans **Administration → Comptes** |
| Le téléphone n'atteint pas le site | autre réseau, pare-feu, IP changée | même Wi-Fi ; règle de pare-feu de la section 9 ; IP fixe |
| Android : « Serveur injoignable » | mauvaise adresse | ouvrir l'adresse dans Chrome sur le téléphone : la page de connexion doit s'afficher |
| Android : « Redirection : vérifiez l'adresse » | `http://` saisi alors que le site est en HTTPS | saisir `https://…` |
| La caméra ne marche pas dans le **navigateur** | site en HTTP hors `localhost` | utiliser l'application Android, ou passer le site en HTTPS |
| Code de double authentification perdu | téléphone perdu | **arrêter le serveur**, `node server/index.mjs --reset-2fa IDENTIFIANT` (même dossier, même configuration), redémarrer. Avec MySQL : dans le conteneur en marche, appliqué au redémarrage |
| Mot de passe oublié du seul administrateur | — | même commande avec `--reset-password IDENTIFIANT` : un mot de passe provisoire s'affiche |

Les journaux : la fenêtre du terminal (essai), `docker logs` (Docker), `journalctl -u ticketndebiso` (service Linux).

## 15. Liste de contrôle avant de rendre l'installation à l'équipe

- [ ] Node.js 20 ou plus installé ; la version 3.10.92 du paquet (ou la dernière release) est en place.
- [ ] Le serveur démarre ; `/api/health` répond `{"ok":true}`.
- [ ] L'administrateur et les trois membres de l'équipe sont créés, leurs mots de passe provisoires remis et changés.
- [ ] La double authentification est active sur le compte administrateur ; un **second administrateur** existe.
- [ ] Les formules de commission (12 %, 22 %, 8 %), le taux de change et les portiques sont réglés.
- [ ] Un compte par agent ; l'application Android installée, connectée et « ● En ligne » sur chaque téléphone.
- [ ] Un essai complet est fait : vente simulée, scan vert, 2ᵉ scan orange, scan hors ligne puis synchronisation.
- [ ] Une sauvegarde est faite, copiée **hors de la machine**, et une **restauration a été essayée**.
- [ ] La clé `TNB_DATA_KEY` (si utilisée) est dans un coffre de mots de passe, hors du serveur.
- [ ] Pour le public : passer au document de mise en production, puis au test limité.

## 16. Limites de ce document

- **Essais réels non faits** : l'installation sous Windows (paquet, XAMPP), sous Linux et macOS n'a pas été rejouée sur ces systèmes pour la rédaction ; les commandes et les messages viennent du code et des guides du dépôt, et du vrai démarrage sous Linux avec Node 22. L'**application Android** n'a pas été installée sur un téléphone pour cette rédaction.
- **Services externes** : FlexPay, les SMS (Africa's Talking), l'envoi d'e-mails, MySQL, Docker et l'hébergement n'ont **pas** été essayés en réel ici ; ils relèvent du document de mise en production et du test limité.
- **Interface compilée** : l'application web n'a pas pu être recompilée pour la rédaction (installation de paquets impossible sur la machine de rédaction) ; les écrans proviennent des captures déjà prises.
- **Contrôle automatique** : les corrections de la branche `version-3.10.93` et les demandes d'intégration restent à valider quand la facturation GitHub sera rétablie.
