# Ticket Nde Biso avec XAMPP (Windows) : test en local, puis en ligne

Version 2.4.4 · 13 octobre 2026

> **Note (3.0.0)** : ce guide a été écrit pour la version 2.4.4. Les étapes d'installation restent valables ; pour les nouveautés (contrôle de configuration, `mettre-a-jour.sh`, `verifier-deploiement.sh`, invitations) et le test limité, voir [DEPLOIEMENT.md](DEPLOIEMENT.md) et [TEST-LIMITE-3.10.92.md](TEST-LIMITE-3.10.92.md).


XAMPP fournit la base de données (MariaDB) et, pour la mise en ligne, le serveur web Apache. L'application elle-même tourne avec **Node.js**, que XAMPP ne contient pas. Le même dossier sert aux deux usages : `demarrer-xampp.bat` pour le test en local, `demarrer-xampp.bat en-ligne` et la tâche planifiée pour la mise en ligne.

| | Test en local | En ligne |
| --- | --- | --- |
| Qui peut ouvrir le site | ce PC et les téléphones du même Wi-Fi | tout le monde, en `https://` |
| Fichier de réglages | `deploy\xampp\local.env` (créé tout seul) | `deploy\xampp\en-ligne.env` (à remplir) |
| Paiements, SMS, e-mails | simulés (codes affichés dans la fenêtre) | réels (FlexPay, SMS, messagerie) |
| Partie de XAMPP utilisée | MySQL (MariaDB) | MySQL (MariaDB) + Apache |

> XAMPP est conçu pour le développement. Pour une mise en ligne publique, appliquez **toute** l'étape 10 (sécurité). Pour un public large, un NAS Synology (guide `DEPLOIEMENT-SYNOLOGY.md`) ou un serveur VPS (`DEPLOYER-SOI-MEME.md`) restent préférables.

## Ce qu'il vous faut

- Windows 10 ou 11, 8 Go de mémoire, un compte administrateur.
- **XAMPP 8.2** (ou plus récent) : https://www.apachefriends.org
- **Node.js 22 LTS** : https://nodejs.org (bouton « LTS »).
- Le paquet **`TicketNdeBiso-serveur-v2.4.4.zip`** de la dernière release GitHub (`kams77/KolaPos`). Il contient l'application déjà compilée et le module MySQL : rien d'autre à installer. Pour les portiques : `TicketNdeBiso-Scan-v2.4.4.apk`.

---

## Partie A — Test en local

### 1. Installer XAMPP et Node.js

1. Installez XAMPP dans `C:\xampp` (composants : Apache, MySQL, phpMyAdmin suffisent).
2. Installez Node.js 22 LTS avec les options par défaut. Vérifiez dans une invite de commandes : `node -v` doit afficher `v22…`.

### 2. Démarrer MariaDB et régler sa taille de paquet

1. Ouvrez le **panneau de contrôle XAMPP** → ligne **MySQL** → **Start** (le voyant passe au vert).
2. Ligne MySQL → **Config** → **my.ini**. Dans la section `[mysqld]`, remplacez la ligne `max_allowed_packet` (souvent `1M`) par :
   ```
   max_allowed_packet=64M
   ```
   Enregistrez, puis **Stop** et **Start** sur MySQL. (Avec 1 Mo, le serveur fonctionne mais une restauration ou une grosse photo d'événement peut échouer ; `preparer.mjs` vous le signale.)

### 3. Créer la base

1. Panneau XAMPP → ligne MySQL → **Admin** : phpMyAdmin s'ouvre (`http://localhost/phpmyadmin`).
2. Onglet **Importer** → **Choisir un fichier** → `deploy\xampp\creer-base.sql` (dans le dossier décompressé) → **Importer**.
   Cela crée la base `ticketndebiso` et l'utilisateur `tnb` (mot de passe de test `Tnb-Local-2026`), avec des droits limités à cette base.

### 4. Lancer

1. Décompressez `TicketNdeBiso-serveur-v2.4.4.zip`, par exemple dans `C:\TicketNdeBiso`.
2. Double-cliquez sur **`demarrer-xampp.bat`**. Au premier lancement, il :
   - crée `deploy\xampp\local.env` ;
   - choisit un **code d'installation** et une **clé de chiffrement** (`TNB_DATA_KEY`) et les écrit dans ce fichier ;
   - vérifie Node.js, MariaDB, la base, l'utilisateur et `max_allowed_packet`, et dit quoi corriger si besoin.
3. Notez le **code d'installation** affiché, puis ouvrez **http://localhost:3000/pro** : saisissez ce code et créez le compte administrateur.
   Depuis la 2.6.0, créez aussi l'équipe de validation des reversements sur le même écran ([VALIDATION-REVERSEMENTS.md](VALIDATION-REVERSEMENTS.md)).
4. Suivez le **Guide utilisateur** : paramètres, personnalisation, organisateurs, événements, ventes, portique.

Adresses pendant le test :

| Pour | Adresse |
| --- | --- |
| Billetterie (clients) | http://localhost:3000 |
| Personnel (admin, organisateurs, agents) | http://localhost:3000/pro |
| Téléphone sur le même Wi-Fi | http://ADRESSE-IP-DU-PC:3000 (commande `ipconfig`) ; autorisez Node.js dans le pare-feu Windows si Windows le demande (réseau **privé** seulement) |
| Données dans phpMyAdmin | base `ticketndebiso`, tables `tnb_…` (ne les modifiez pas à la main) |

En mode test, les **codes SMS et liens e-mail** de vérification s'affichent dans la fenêtre noire du serveur, et les paiements sont **simulés** (signalé à l’étape du paiement).

### 5. Ce qu'il faut tester

- [ ] Inscription d'un client : code « SMS » lu dans la fenêtre du serveur, puis achat simulé, billet dans « Mes billets ».
- [ ] Inscription d'un organisateur : codes téléphone et e-mail, contrat épinglé, coordonnées, validation par l'administrateur.
- [ ] Vente au guichet, scan au portique (Android ou navigateur) : « Entrée autorisée », puis « Déjà entré » au second scan.
- [ ] Compteur de visiteurs sur l'accueil.
- [ ] **Coupure** : fermez brutalement la fenêtre du serveur pendant une vente, relancez `demarrer-xampp.bat` : les ventes confirmées sont toutes là.
- [ ] **Sauvegarde** : Administration → Sauvegardes → « Sauvegarder maintenant » ; fichier dans `data\sauvegardes`.

---

## Partie B — En ligne

Schéma : Internet → box (ports 80 et 443) → **Apache de XAMPP** (HTTPS) → **Node.js sur 127.0.0.1:3000** → **MariaDB sur 127.0.0.1:3306**. Seul Apache est joignable depuis l'extérieur.

### 6. Remplir la configuration en ligne

1. Dans `deploy\xampp\`, copiez `en-ligne.env.exemple` en **`en-ligne.env`** et ouvrez-le avec le Bloc-notes.
2. Remplacez chaque `A_REMPLACER` :

| Réglage | Que mettre |
| --- | --- |
| `PUBLIC_URL` | `https://billets.mondomaine.cd` (votre domaine) |
| `SETUP_CODE` | un code d'au moins 12 caractères (ou laissez `A_REMPLACER` : un code est choisi et affiché) |
| `TNB_DATA_KEY` | laissez `A_REMPLACER` : une clé est créée. **Copiez-la hors du PC** et ne la changez jamais |
| `MYSQL_PASSWORD` | un mot de passe long (lettres et chiffres, **sans #**) |
| `PAYMENT_PROVIDER` | `off` sans contrat FlexPay ; `flexpay` avec `FLEXPAY_MERCHANT` et `FLEXPAY_TOKEN` |
| `AT_USERNAME`, `AT_API_KEY` | compte Africa's Talking (ou `SMS_PROVIDER=webhook` et votre agrégateur) |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | messagerie d'envoi des e-mails |

Déjà réglés, ne pas changer : `APP_ENV=production`, `HOST=127.0.0.1`, `COOKIE_SECURE=true`, `TRUST_PROXY=true`, `REQUIRE_2FA=true`.

3. Mettez le **même mot de passe** dans MariaDB : ouvrez `creer-base.sql`, remplacez `Tnb-Local-2026` (4 fois) par ce mot de passe, puis réimportez-le dans phpMyAdmin (ou utilisez une base neuve pour la mise en ligne, en changeant aussi `MYSQL_DATABASE`).

### 7. Nom de domaine et box

1. Chez votre registraire, créez un enregistrement **A** `billets.mondomaine.cd` → l'adresse IP publique de votre connexion (fixe de préférence).
2. Sur la box : redirigez les ports **80** et **443** (TCP) vers l'adresse locale du PC (fixez-la dans la box). **Ne redirigez jamais 3000 ni 3306.**
3. Pas d'IP publique (cas fréquent en 4G) : utilisez **Cloudflare Tunnel** (`cloudflared` pour Windows) vers `http://127.0.0.1:3000`, sans ouvrir de port ; sautez alors les étapes 8 et 9.

### 8. Certificat HTTPS (Let's Encrypt avec win-acme)

1. Téléchargez **win-acme** (https://www.win-acme.com), décompressez-le dans `C:\win-acme`.
2. Lancez `wacs.exe` en administrateur → **M** (création complète) → **2** (saisie manuelle) → `billets.mondomaine.cd`.
3. Validation : **« Save verification files on (network) path »** → `C:\xampp\htdocs`.
4. Stockage : **« PEM encoded files »** → `C:\win-acme\certs`.
5. Installation : **« Start external script »** → `C:\TicketNdeBiso\deploy\xampp\redemarrer-apache.cmd` (Apache doit être en service, étape 10). win-acme crée sa propre tâche de renouvellement (tous les 60 jours environ).

### 9. Apache en proxy HTTPS

1. Copiez `deploy\xampp\apache-ticketndebiso.conf` dans `C:\xampp\apache\conf\extra\ticketndebiso.conf`.
2. Ouvrez-le et remplacez `billets.mondomaine.cd` (4 fois) par votre domaine.
3. À la fin de `C:\xampp\apache\conf\httpd.conf`, ajoutez : `Include conf/extra/ticketndebiso.conf`.
4. Panneau XAMPP → Apache → **Stop** puis **Start**. Erreur ? Bouton **Logs** → `error.log`.

### 10. Sécurité de XAMPP (obligatoire en ligne)

- [ ] **Mot de passe root de MariaDB** : phpMyAdmin → Comptes utilisateurs → `root` → Modifier le mot de passe (puis mettez-le dans `C:\xampp\phpMyAdmin\config.inc.php`).
- [ ] **MariaDB fermée au réseau** : dans `my.ini`, section `[mysqld]`, ajoutez `bind-address=127.0.0.1`, puis Stop / Start.
- [ ] **phpMyAdmin local seulement** : dans `C:\xampp\apache\conf\extra\httpd-xampp.conf`, le bloc `<Directory "C:/xampp/phpMyAdmin">` doit contenir `Require local`. Vérifiez depuis un téléphone en 4G que `http://VOTRE-IP/phpmyadmin` est refusé.
- [ ] **Pare-feu Windows** : seuls Apache (80, 443) est autorisé depuis Internet ; refusez Node.js et MySQL sur les réseaux publics.
- [ ] Supprimez les pages d'exemple publiques : videz `C:\xampp\htdocs` (gardez le dossier `.well-known` de win-acme).
- [ ] Windows Update et l'antivirus à jour ; session Windows protégée par mot de passe.
- [ ] Mettez Apache et MySQL **en service** : panneau XAMPP lancé en administrateur → cases **Svc** d'Apache et de MySQL (ils démarrent avec Windows).

### 11. Démarrer le serveur en ligne

1. Premier essai à la main : `demarrer-xampp.bat en-ligne`. Le serveur refuse de démarrer si un réglage manque et dit lequel.
2. Ouvrez `https://billets.mondomaine.cd/pro`, créez l'administrateur avec le `SETUP_CODE`, activez la **double authentification**.
3. Fermez la fenêtre, puis installez le démarrage automatique : PowerShell **en administrateur** dans le dossier, puis
   ```
   powershell -ExecutionPolicy Bypass -File deploy\xampp\installer-tache-windows.ps1
   ```
   La tâche « TicketNdeBiso » démarre le serveur avec Windows et le relance s'il s'arrête. Journal : `data\serveur.log`.

### 12. Sauvegardes

| Quoi | Où | Comment |
| --- | --- | --- |
| Sauvegardes chiffrées de l'application | `data\sauvegardes` | Administration → Sauvegardes : automatique tous les jours |
| Copie sur un autre disque | `BACKUP_MIRROR_DIR` dans `en-ligne.env` | clé USB ou disque externe, copie quotidienne |
| Base MariaDB complète | `C:\xampp\mysql\bin\mysqldump.exe -u root -p --single-transaction ticketndebiso > sauvegarde.sql` | à planifier, ou phpMyAdmin → Exporter |
| Réglages | `deploy\xampp\en-ligne.env` (contient `TNB_DATA_KEY`) | copie dans un coffre-fort de mots de passe |

### 13. Liste de contrôle avant l'ouverture

- [ ] `https://` s'ouvre depuis un téléphone en 4G, sans alerte de certificat.
- [ ] `data\serveur.log` affiche `données : MySQL` et `mode EXPLOITATION`, sans avertissement `max_allowed_packet`.
- [ ] `http://VOTRE-IP:3000` et le port 3306 sont **injoignables** depuis l'extérieur.
- [ ] Un client test reçoit son SMS ; un organisateur test reçoit SMS **et** e-mail.
- [ ] Un vrai paiement de 1 $ (si FlexPay) et le scan du billet.
- [ ] « Sauvegarder maintenant » réussit ; le bandeau « Fichiers NON chiffrés » n'apparaît pas.
- [ ] Redémarrez le PC : le site revient seul (services Apache et MySQL, tâche TicketNdeBiso).

### 14. Mettre à jour

1. PowerShell en administrateur : `Stop-ScheduledTask TicketNdeBiso` puis `taskkill /f /im node.exe`.
2. Décompressez la nouvelle version **par-dessus** l'ancienne (gardez `data\` et `deploy\xampp\en-ligne.env`).
3. `Start-ScheduledTask TicketNdeBiso`, puis vérifiez `data\serveur.log`.

## Dépannage

| Message | Que faire |
| --- | --- |
| « MariaDB ne répond pas sur 127.0.0.1:3306 » | panneau XAMPP → MySQL → Start ; si le port est pris (autre MySQL installé), changez `MYSQL_PORT` |
| « La base … n'existe pas » / « Connexion refusée » | réimportez `creer-base.sql` ; même mot de passe dans le `.env` et dans le fichier SQL |
| « Démarrage refusé (APP_ENV=production) » | la liste dit quels réglages manquent dans `en-ligne.env` |
| « Donnée chiffrée : la variable TNB_DATA_KEY est absente » | remettez la clé d'origine dans le `.env` (votre copie de sécurité) |
| « Un autre serveur Ticket Nde Biso utilise déjà la base » | un serveur tourne déjà (tâche planifiée ou autre fenêtre) : arrêtez-le |
| Apache ne démarre pas après l'ajout du proxy | Logs → `error.log` : chemin du certificat ou nom de domaine à corriger |
| Erreur 502/503 en `https://` | le serveur Node.js est arrêté : lisez `data\serveur.log` |
| Port 80 déjà utilisé (Skype, IIS) | fermez l'application ou désactivez IIS (« Fonctionnalités Windows ») |
