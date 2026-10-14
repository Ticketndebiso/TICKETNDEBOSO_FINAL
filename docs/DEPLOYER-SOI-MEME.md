# Déployer Ticket Nde Biso soi-même, avec sa propre base de données

Ce guide part d'un serveur vide et va jusqu'à un site en ligne, en HTTPS, avec vos données dans **votre** base MySQL, des sauvegardes automatiques et le paiement FlexPay.

Comptez environ une heure la première fois. Chaque commande est à copier telle quelle. Ce qui est en `MAJUSCULES` est à remplacer par vos propres valeurs.

---

## Sommaire

0. [Ce qu'il vous faut](#0-ce-quil-vous-faut)
1. [Choisir votre route](#1-choisir-votre-route)
2. [Préparer le serveur](#2-préparer-le-serveur-toutes-les-routes)
3. [Nom de domaine](#3-nom-de-domaine-toutes-les-routes)
4. [Votre base de données MySQL](#4-votre-base-de-données-mysql)
5. [Routes A et B : installation avec Docker](#5-routes-a-et-b--installation-avec-docker)
6. [Route C : installation sans Docker](#6-route-c--installation-sans-docker)
7. [Premier démarrage](#7-premier-démarrage-navigateur)
8. [Vérifications avant l'ouverture au public](#8-vérifications-avant-louverture-au-public)
9. [Sauvegardes et restauration](#9-sauvegardes-et-restauration)
10. [Mises à jour](#10-mises-à-jour)
11. [Dépannage](#11-dépannage)
12. [Aide-mémoire](#12-aide-mémoire)

---

## 0. Ce qu'il vous faut

| Élément | Détail | Coût indicatif |
|---|---|---|
| **Un serveur (VPS)** | Ubuntu **24.04** LTS (ou 22.04), 2 vCPU, **4 Go** de RAM, 40 Go de disque SSD. Fournisseurs : Hetzner, OVHcloud, Contabo, DigitalOcean, ou un hébergeur africain (Afrihost, Raxio…). Un serveur en Europe ou en Afrique de l'Ouest offre une bonne latence pour Kinshasa. | 5 à 15 $/mois |
| **Un nom de domaine** | Par exemple `billets.mondomaine.cd`, chez votre registraire (.cd, .com…). | 10 à 40 $/an |
| **Votre base MySQL** | Elle peut être installée sur le serveur (gratuit), sur un autre serveur, ou être une base « managée » de votre hébergeur. Voir la section 4. | 0 à 15 $/mois |
| **Un contrat FlexPay** | Il fournit le code marchand et le token d'API pour Mobile Money (M-Pesa, Orange, Airtel) et les cartes. Sans contrat, le site fonctionne en vente au guichet ; vous ajouterez les clés plus tard. | selon contrat |
| **Un ordinateur** | Pour vous connecter au serveur en SSH : PowerShell ou Terminal Windows, Terminal macOS ou Linux. | — |

Le serveur ne garde rien d'irremplaçable en dehors de la base : avec la base et une sauvegarde, vous pouvez tout réinstaller ailleurs en 30 minutes.

---

## 1. Choisir votre route

| | **Route A** | **Route B** | **Route C** |
|---|---|---|---|
| Principe | Docker ; MySQL fourni dans Docker | Docker ; **votre propre MySQL** | **Sans Docker** : Node.js + systemd + **votre MySQL** |
| Votre base | créée automatiquement dans un conteneur | sur ce serveur hors Docker, sur un autre serveur, ou managée | sur ce serveur ou ailleurs |
| Installation | `sudo bash deploy/install.sh`, choix **A** | `sudo bash deploy/install.sh`, choix **B** | `sudo bash deploy/sans-docker/installer-sans-docker.sh` |
| Pour qui | démarrage rapide | vous gérez déjà vos bases MySQL, ou vous voulez une base managée | vous ne voulez pas de Docker, ou vous avez un serveur déjà configuré |
| Mise à jour | copie du nouveau code + 1 commande | copie du nouveau code + 1 commande | copie du nouveau paquet + 1 commande, avec retour arrière automatique |

> **Conseil.** Si vous voulez « ma propre base, que je contrôle », la **route C avec MySQL sur le serveur** est la plus simple à comprendre : MySQL s'installe comme n'importe quel logiciel, et vous y accédez avec les outils habituels (`mysql`, phpMyAdmin, DBeaver…).
> Pour une base sur un autre serveur ou managée, choisissez la **route B** ou **C**.

Les trois routes donnent exactement la même application, la même sécurité et le même module de sauvegarde.

---

## 2. Préparer le serveur (toutes les routes)

### 2.1 Première connexion

L'hébergeur vous donne une **adresse IP** et un mot de passe `root` (ou une clé SSH). Depuis votre ordinateur :

```bash
ssh root@IP_DU_SERVEUR
```

### 2.2 Créer votre compte d'administration et couper l'accès root

```bash
adduser VOTRE_NOM                 # choisissez un mot de passe solide
usermod -aG sudo VOTRE_NOM
```

Recommandé : utilisez une **clé SSH** plutôt qu'un mot de passe. Sur votre ordinateur, lancez `ssh-keygen -t ed25519`, puis `ssh-copy-id VOTRE_NOM@IP_DU_SERVEUR`.

Vérifiez dans un **second** terminal que `ssh VOTRE_NOM@IP_DU_SERVEUR` fonctionne. Ensuite seulement, désactivez la connexion root :

```bash
sudo sed -i 's/^#\?PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config
sudo systemctl restart ssh
```

### 2.3 Mises à jour, pare-feu, protection contre les attaques SSH

```bash
sudo apt update && sudo apt -y full-upgrade
sudo apt -y install unattended-upgrades fail2ban ufw curl git openssl
sudo dpkg-reconfigure -plow unattended-upgrades       # répondez « Oui » : correctifs de sécurité automatiques
sudo ufw allow OpenSSH && sudo ufw allow 80/tcp && sudo ufw allow 443/tcp && sudo ufw allow 443/udp
sudo ufw --force enable
sudo timedatectl set-timezone Africa/Kinshasa
```

### 2.4 Mémoire d'appoint (serveur à 2 Go ou moins)

```bash
sudo fallocate -l 2G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

### 2.5 Copier Ticket Nde Biso sur le serveur

Tout se trouve dans le **Projet Final** (`TicketNdeBiso-Projet-Final-vX.zip`) gardé sur votre ordinateur ; GitHub n'est pas nécessaire.

| Route | Fichier à copier sur le serveur | Où le trouver dans le Projet Final |
|---|---|---|
| A et B (Docker) | `TicketNdeBiso-source-vX.zip` | `2-Code-source/` |
| C (sans Docker) | `TicketNdeBiso-serveur-vX.zip` **et** `installer-sans-docker.sh` | `1-Serveur/` |

**Copier depuis Windows** : ouvrez PowerShell dans le dossier du fichier, puis :

```powershell
scp .\TicketNdeBiso-source-vX.zip VOTRE_NOM@IP_DU_SERVEUR:/tmp/
```

(ou glissez-déposez le fichier avec **WinSCP** ou **FileZilla**, en SFTP, avec les mêmes identifiants que SSH). Sous macOS ou Linux : même commande `scp` dans le Terminal.

**Routes A et B — décompresser sur le serveur :**

```bash
sudo apt -y install unzip
sudo mkdir -p /opt/ticketndebiso && sudo chown $USER /opt/ticketndebiso
unzip -o /tmp/TicketNdeBiso-source-vX.zip -d /opt
cd /opt/ticketndebiso
```

> Vous avez gardé le dépôt GitHub ? `git clone https://github.com/kams77/KolaPos.git /opt/ticketndebiso` fait la même chose.

---

## 3. Nom de domaine (toutes les routes)

Chez votre registraire, dans la **zone DNS** du domaine, créez :

| Type | Nom | Valeur | TTL |
|---|---|---|---|
| `A` | `billets` (ou `@` pour le domaine nu) | `IP_DU_SERVEUR` | 3600 |
| `A` (facultatif) | `www.billets` | `IP_DU_SERVEUR` | 3600 |

Vérifiez depuis le serveur. La commande doit afficher l'IP du serveur, ce qui peut prendre de quelques minutes à quelques heures :

```bash
getent ahostsv4 billets.mondomaine.cd
```

Le certificat HTTPS (Let's Encrypt) est obtenu et renouvelé **automatiquement** par Caddy, à condition que ce DNS soit correct et que les ports 80 et 443 soient ouverts.

---

## 4. Votre base de données MySQL

L'application crée elle-même ses tables (`tnb_*`) au premier démarrage. Vous devez seulement fournir **une base vide et un utilisateur** qui a les droits sur cette base.

Versions acceptées : MySQL **8.0** ou **8.4**. MariaDB 10.6 et plus fonctionne aussi pour l'essentiel ; MySQL 8 est recommandé.

### 4.1 Cas 1 — MySQL sur le même serveur (routes B et C)

> Avec la route C et le choix « 1 » de l'installateur, **tout ce paragraphe est fait automatiquement**. Lisez-le pour comprendre, ou pour le faire à la main.

**Installer MySQL :**

```bash
sudo apt -y install mysql-server
sudo systemctl enable --now mysql
sudo mysql_secure_installation      # répondez Oui partout ; pas besoin du plugin de validation de mot de passe
```

**Créer la base et l'utilisateur.** Le fichier `deploy/sans-docker/creer-base.sql` contient tout :

```bash
MDP=$(openssl rand -hex 24); echo "Mot de passe MySQL de l'application : $MDP"   # NOTEZ-LE
sed "s/MOT_DE_PASSE_A_CHANGER/$MDP/g" /opt/ticketndebiso/deploy/sans-docker/creer-base.sql | sudo mysql
```

Ce fichier crée la base `ticketndebiso` (en `utf8mb4`) et l'utilisateur `tnb`, avec les droits sur cette seule base :
- `'tnb'@'localhost'` et `'tnb'@'127.0.0.1'` pour la route C ;
- `'tnb'@'172.%'` pour la route B, car les conteneurs Docker arrivent depuis le réseau 172.16.0.0/12.

**Route B uniquement : laisser les conteneurs joindre MySQL.** Par défaut, MySQL n'écoute que sur 127.0.0.1, ce qui est inaccessible depuis Docker.

```bash
printf '[mysqld]\nbind-address = 0.0.0.0\n' | sudo tee /etc/mysql/mysql.conf.d/zz-ticketndebiso.cnf
sudo systemctl restart mysql
# Le pare-feu bloque Internet mais autorise les conteneurs locaux :
sudo ufw allow from 172.16.0.0/12 to any port 3306 proto tcp
sudo ufw deny 3306/tcp
```

> MySQL n'est **pas** exposé à Internet : `ufw` refuse le port 3306 de l'extérieur, et l'utilisateur `tnb` n'est autorisé que depuis `localhost` et le réseau Docker.

**Adresse de la base (`MYSQL_URL`) à retenir :**
- route C : `mysql://tnb:MOT_DE_PASSE@127.0.0.1:3306/ticketndebiso`
- route B : `mysql://tnb:MOT_DE_PASSE@host.docker.internal:3306/ticketndebiso`

### 4.2 Cas 2 — Base sur un autre serveur, ou base managée (routes B et C)

Exemples de bases managées : DigitalOcean Managed MySQL, OVHcloud Databases, Aiven, AWS RDS, Google Cloud SQL, Azure Database for MySQL.

1. **Créez une base** nommée `ticketndebiso`, avec le jeu de caractères `utf8mb4` et la collation `utf8mb4_unicode_ci`.
2. **Créez un utilisateur** `tnb` avec un mot de passe long, et donnez-lui les droits `SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES` sur cette base. Sur un MySQL que vous gérez vous-même, utilisez le bloc n° 3 de `creer-base.sql`. Remplacez l'IP par celle de votre serveur d'application, et gardez `REQUIRE SSL`.
3. **Autorisez l'IP de votre serveur d'application.** Les bases managées ont une liste de sources de confiance (« trusted sources », « allowed IPs »). N'ouvrez jamais la base à `0.0.0.0/0`.
4. **Activez le chiffrement.** Mettez `MYSQL_SSL=true`. Si l'hébergeur fournit un certificat d'autorité (`ca.pem` ou `ca-certificate.crt`), installez-le :
   - routes A et B : copiez-le dans `deploy/certs/ca.pem` et mettez `MYSQL_SSL_CA=/certs/ca.pem` ;
   - route C : copiez-le dans `/etc/ticketndebiso/ca.pem` et mettez `MYSQL_SSL_CA=/etc/ticketndebiso/ca.pem`.
5. **Notez l'adresse** que l'hébergeur vous donne (hôte et port). Le port est souvent 3306, parfois 25060 ou un autre :
   `MYSQL_URL=mysql://tnb:MOT_DE_PASSE@HÔTE:PORT/ticketndebiso`

**Tester la connexion depuis le serveur d'application :**

```bash
sudo apt -y install mysql-client
mysql -h HÔTE -P PORT -u tnb -p --ssl-mode=REQUIRED -e "SELECT VERSION()" ticketndebiso
```

### 4.3 Caractères spéciaux dans le mot de passe

Dans `MYSQL_URL`, certains caractères du mot de passe doivent être **encodés**. Les installateurs le font automatiquement.

| Caractère | `@` | `:` | `/` | `#` | `?` | `%` | espace |
|---|---|---|---|---|---|---|---|
| S'écrit | `%40` | `%3A` | `%2F` | `%23` | `%3F` | `%25` | `%20` |

Le plus simple est d'utiliser un mot de passe généré par `openssl rand -hex 24`. Il ne contient que des chiffres et les lettres a à f, donc rien à encoder.

### 4.4 Cas 3 — Base fournie dans Docker (route A)

Rien à faire : la base, l'utilisateur et des mots de passe aléatoires sont créés par `install.sh`. La base vit dans le volume Docker `ticketndebiso_mysql_data`.

---

## 5. Routes A et B : installation avec Docker

### 5.1 Avec l'assistant (recommandé)

```bash
cd /opt/ticketndebiso/deploy
sudo bash install.sh
```

L'assistant fait, dans l'ordre :

1. Il installe Docker s'il est absent.
2. Il demande le domaine et l'e-mail, et **vérifie le DNS**.
3. Il demande la base : **A** (fournie dans Docker) ou **B** (votre base : hôte, port, nom, utilisateur, mot de passe, SSL, certificat).
   - En **B**, il **teste la connexion** depuis un conteneur, par le même chemin réseau que l'application.
4. Il demande les clés FlexPay ; laissez vide pour plus tard.
5. Il **génère** le code d'installation et les mots de passe, et écrit `deploy/.env.production` en `chmod 600`.
6. Il configure le pare-feu, construit et démarre le site, puis vérifie la santé et le HTTPS.
7. Il affiche l'adresse du site et le **code d'installation**.

### 5.2 À la main (si vous préférez)

```bash
cd /opt/ticketndebiso/deploy
cp .env.production.example .env.production
chmod 600 .env.production
nano .env.production
```

Remplissez :
- **Toutes les routes** : `TNB_DATA_KEY` = résultat de `openssl rand -hex 32` (**recopiez-la dans votre coffre-fort, à part du serveur** : sans elle les sauvegardes chiffrées sont irrécupérables ; ne la changez jamais) et `REQUIRE_2FA=true`. L'installateur automatique la génère pour vous et l'affiche à la fin.
- **Route A** : `DOMAINE`, `EMAIL`, `SETUP_CODE` (12 caractères minimum), `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD`, et les champs FlexPay. **Laissez `MYSQL_URL` vide.**
- **Route B** : `DOMAINE`, `EMAIL`, `SETUP_CODE`, **`MYSQL_URL`** (et si besoin `MYSQL_SSL` et `MYSQL_SSL_CA`), et les champs FlexPay.

Démarrez :

```bash
# Route A
docker compose --env-file .env.production -f docker-compose.production.yml up -d --build
# Route B
docker compose --env-file .env.production -f docker-compose.externe.yml up -d --build
```

Suivez le démarrage :

```bash
docker compose --env-file .env.production -f docker-compose.externe.yml logs -f app
# Attendu : « Ticket Nde Biso prêt … (données : MySQL) — mode EXPLOITATION »
```

### 5.3 Ce qui tourne

| Service | Rôle | Route |
|---|---|---|
| `app` | l'application (utilisateur non administrateur, système de fichiers durci) | A, B |
| `mysql` | MySQL 8.4, jamais exposé à Internet | A |
| `backup` | `mysqldump` chaque nuit vers `deploy/sauvegardes/`, 30 jours gardés | A |
| `caddy` | HTTPS automatique, compression, en-têtes de sécurité | A, B |

En route B, la sauvegarde SQL de votre base est à mettre en place de votre côté : voir la section 9.3.

---

## 6. Route C : installation sans Docker

### 6.1 Avec le script (recommandé)

Copiez `installer-sans-docker.sh` et `TicketNdeBiso-serveur-vX.zip` (dossier `1-Serveur` du Projet Final) dans un même dossier du serveur (section 2.5), puis :

```bash
cd /tmp            # le dossier où vous avez copié les deux fichiers
sudo bash installer-sans-docker.sh
```

Le script utilise le paquet posé à côté de lui : aucun accès à GitHub n'est nécessaire.

Le script :

1. Il demande le domaine et l'e-mail.
2. Pour la base :
   - **choix 1** : il installe MySQL sur ce serveur et crée la base, l'utilisateur et un mot de passe aléatoire ;
   - **choix 2** : il utilise votre base existante et **teste la connexion**, SSL compris.
3. Il demande les clés FlexPay ; laissez vide pour plus tard.
4. Il installe Node.js 22, crée l'utilisateur système `tnb`, et installe le paquet serveur dans `/opt/ticketndebiso/app`.
5. Il écrit `/etc/ticketndebiso/ticketndebiso.env` (droits 640, root et service).
6. Il installe la sauvegarde SQL nocturne (`/etc/cron.d/ticketndebiso`).
7. Il installe et démarre le service **systemd** `ticketndebiso` (durci : il ne peut écrire que dans `/var/lib/ticketndebiso`).
8. Il installe **Caddy** (HTTPS automatique) et vérifie `https://VOTRE_DOMAINE/api/health`.
9. Il affiche le **code d'installation**.

> Le paquet est ailleurs ? `sudo TNB_ZIP=/chemin/TicketNdeBiso-serveur-vX.zip bash installer-sans-docker.sh`. Sans paquet local, le script tente de télécharger la dernière version publiée sur GitHub.

### 6.2 À la main, étape par étape

```bash
# 1. Node.js 22
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt -y install nodejs unzip
node -v                                   # v22.x

# 2. Votre base : section 4.1 ou 4.2

# 3. Utilisateur système et dossiers
sudo useradd --system --home /var/lib/ticketndebiso --shell /usr/sbin/nologin tnb
sudo install -d -m 750 -o tnb -g tnb /var/lib/ticketndebiso /var/lib/ticketndebiso/sauvegardes
sudo install -d -m 750 -o root -g tnb /etc/ticketndebiso

# 4. Application : paquet serveur du Projet Final, dossier 1-Serveur (pilote MySQL inclus)
cd /tmp && unzip TicketNdeBiso-serveur-vX.zip
sudo mkdir -p /opt/ticketndebiso && sudo mv TicketNdeBiso-serveur-vX /opt/ticketndebiso/app
sudo chown -R root:tnb /opt/ticketndebiso/app && sudo chmod -R o-rwx /opt/ticketndebiso/app

# 5. Configuration
sudo install -m 640 -o root -g tnb /opt/ticketndebiso/app/deploy/sans-docker/ticketndebiso.env.example /etc/ticketndebiso/ticketndebiso.env
sudo nano /etc/ticketndebiso/ticketndebiso.env   # SETUP_CODE, TNB_DATA_KEY (openssl rand -hex 32), PUBLIC_URL, MYSQL_URL, FlexPay

# 6. Service
sudo cp /opt/ticketndebiso/app/deploy/sans-docker/ticketndebiso.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now ticketndebiso
curl http://127.0.0.1:3000/api/health            # {"ok":true}

# 7. HTTPS avec Caddy
sudo apt -y install debian-keyring debian-archive-keyring apt-transport-https
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/gpg.key' | sudo gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf 'https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt' | sudo tee /etc/apt/sources.list.d/caddy-stable.list
sudo apt update && sudo apt -y install caddy
sudo cp /opt/ticketndebiso/app/deploy/sans-docker/Caddyfile /etc/caddy/Caddyfile
sudo nano /etc/caddy/Caddyfile                   # remplacez billets.mondomaine.cd et l'e-mail
sudo install -d -o caddy -g caddy /var/log/caddy
sudo systemctl reload caddy
```

### 6.3 Où se trouve quoi (route C)

| Chemin | Contenu |
|---|---|
| `/opt/ticketndebiso/app` | l'application (remplacée à chaque mise à jour) |
| `/etc/ticketndebiso/ticketndebiso.env` | **toute la configuration**, y compris les clés FlexPay |
| `/var/lib/ticketndebiso/sauvegardes` | sauvegardes de l'application (module Sauvegardes) |
| `/var/backups/ticketndebiso` | sauvegardes SQL nocturnes |
| `journalctl -u ticketndebiso` | journal de l'application |
| `/var/log/caddy/ticketndebiso.log` | journal des accès HTTPS |

---

## 7. Premier démarrage (navigateur)

1. Ouvrez `https://VOTRE_DOMAINE/pro`.
2. Saisissez le **code d'installation** affiché par l'installateur (`SETUP_CODE`), puis créez le **compte administrateur** : identifiant et mot de passe d'au moins 10 caractères.
   Depuis la 2.6.0, le même écran crée aussi l'**équipe de validation des reversements** (Chef d'entreprise, Responsable commercial, Admin financier) : voir [VALIDATION-REVERSEMENTS.md](VALIDATION-REVERSEMENTS.md).
3. Menu de votre nom → **Double authentification** : activez-la, avec Google Authenticator, Microsoft Authenticator ou Aegis. C'est indispensable pour l'administrateur.
4. **Administration** :
   - **Personnalisation** : nom du site, logo texte, titres de la page d'accueil, pied de page ;
   - **Paramètres** : taux de change, commission, portiques, codes promo ;
   - **Sauvegardes** : réglez la fréquence (toutes les 6 h pendant les ventes, par exemple) et cliquez sur **Sauvegarder maintenant** ;
   - **Comptes** : créez les organisateurs et les agents de contrôle.
5. **FlexPay** : dans votre espace marchand, déclarez l'adresse de retour
   `https://VOTRE_DOMAINE/api/payments/flexpay/callback`.
6. Faites un **achat réel de 1 $** sur la page publique, avec votre propre numéro Mobile Money. Contrôlez ensuite :
   - la commande dans **Ventes en ligne** ;
   - le billet reçu ;
   - le scan au portique, avec l'application Android ou l'onglet Portique.

Le **Tableau de bord** (premier onglet) montre en direct les recettes, le remplissage, les entrées au portique, les canaux de vente et les alertes.

---

## 8. Vérifications avant l'ouverture au public

Cochez chaque ligne :

- [ ] `curl -I https://VOTRE_DOMAINE` répond `HTTP/2 200` avec l'en-tête `strict-transport-security`.
- [ ] `curl https://VOTRE_DOMAINE/api/health` renvoie `{"ok":true}`.
- [ ] Le journal affiche `données : MySQL` et `mode EXPLOITATION`. Le mode exploitation refuse de démarrer si un réglage est dangereux : paiement simulé, HTTP sans S, code d'installation trop court ou absence de MySQL.
- [ ] Les tables existent dans **votre** base :
      `mysql -h HÔTE -u tnb -p ticketndebiso -e "SHOW TABLES"` affiche `tnb_passes`, `tnb_events`, `tnb_users`…
- [ ] La note SSL Labs (https://www.ssllabs.com/ssltest/) est **A** ou mieux.
- [ ] La double authentification est activée pour chaque administrateur.
- [ ] Dans **Administration → Sauvegardes**, l'état est « À jour » et au moins une sauvegarde est listée.
- [ ] **Test de restauration fait une fois.** Restaurez une sauvegarde, constatez le retour des données, puis restaurez la « sauvegarde de sécurité » créée juste avant pour revenir à l'état initial.
- [ ] Une **copie hors du serveur** est en place (section 9.4).
- [ ] L'achat réel de 1 $ est confirmé, et le billet est scanné.
- [ ] Le port MySQL est fermé vers Internet. Depuis votre ordinateur, `nc -vz IP_DU_SERVEUR 3306` doit échouer.

---

## 9. Sauvegardes et restauration

Ticket Nde Biso combine **trois niveaux de protection**. Gardez au moins les deux premiers.

### 9.1 Module Sauvegardes de l'application (toutes les routes)

Il se trouve dans **Administration → Sauvegardes** (administrateur uniquement) :

| Fonction | Détail |
|---|---|
| **Automatique** | Fréquence au choix (1 h à 1 semaine, 24 h par défaut) ; nombre conservé au choix (30 par défaut, les plus anciennes sont effacées). |
| **Manuelle** | Bouton **Sauvegarder maintenant**, avec un commentaire (« avant le concert du 20/12 »…). |
| **Contenu** | Toute la base : événements, billets, scans, comptes, commandes, reversements, réglages, clé de signature des QR codes. Les sessions de connexion sont exclues. |
| **Format** | `tnb-AAAAMMJJ-HHMMSS-<type>.json.gz.enc` : JSON compressé puis **chiffré (AES-256-GCM) avec `TNB_DATA_KEY`** — illisible sans la clé (sans clé configurée : `.json.gz` en clair). Chaque fichier a une **empreinte SHA-256** vérifiée avant toute restauration. |
| **Télécharger** | Pour garder une copie sur votre ordinateur, une clé USB ou un cloud. |
| **Restaurer** | Confirmation en tapant `RESTAURER`. Une **sauvegarde de sécurité** de l'état actuel est faite d'abord, ce qui permet de revenir en arrière. Tout le monde est déconnecté. |
| **Importer** | Un fichier `.json.gz.enc` (même `TNB_DATA_KEY` obligatoire), `.json.gz` ou `.json` venant d'un autre serveur, d'une ancienne version ou de la phase de test. |
| **Emplacement** | Route A/B : `deploy/data/sauvegardes/`. Route C : `/var/lib/ticketndebiso/sauvegardes/`. |
| **Copie miroir** | `BACKUP_MIRROR_DIR=/chemin` : chaque sauvegarde est aussi copiée sur un second disque ou un partage réseau. |

Il fonctionne de la même façon que la base soit MySQL ou un fichier. Une sauvegarde faite sur un serveur se restaure sur un autre.

### 9.2 Sauvegarde SQL de MySQL (route A : automatique)

En route A, le service `backup` écrit chaque nuit `deploy/sauvegardes/ticketndebiso-AAAAMMJJ-HHMM.sql.gz` et garde 30 jours.

### 9.3 Sauvegarde SQL de VOTRE base (routes B et C)

En route C, l'installateur l'a déjà mise en place. Sinon :

```bash
sudo install -m 750 /opt/ticketndebiso/deploy/sans-docker/sauvegarde-mysql.sh /usr/local/bin/tnb-sauvegarde-mysql
sudo tee /etc/ticketndebiso/mysql-sauvegarde.cnf >/dev/null <<'EOF'
[client]
user=tnb
password=MOT_DE_PASSE
host=127.0.0.1
EOF
sudo chmod 600 /etc/ticketndebiso/mysql-sauvegarde.cnf
echo '0 3 * * * root /usr/local/bin/tnb-sauvegarde-mysql >> /var/log/tnb-sauvegarde.log 2>&1' | sudo tee /etc/cron.d/ticketndebiso
sudo /usr/local/bin/tnb-sauvegarde-mysql          # test immédiat
```

Pour une base managée, activez **aussi** les sauvegardes automatiques de l'hébergeur (souvent incluses, avec retour à un instant précis).

### 9.4 Copie hors du serveur (indispensable)

Un serveur peut tomber en panne, être piraté ou être supprimé par erreur. Gardez une copie **ailleurs** :

```bash
# Depuis votre ordinateur ou un autre serveur, chaque jour (cron, ou Planificateur de tâches sous Windows) :
rsync -az VOTRE_NOM@IP_DU_SERVEUR:/var/lib/ticketndebiso/sauvegardes/ ./sauvegardes-tnb/          # route C
rsync -az VOTRE_NOM@IP_DU_SERVEUR:/opt/ticketndebiso/deploy/data/sauvegardes/ ./sauvegardes-tnb/   # routes A et B
```

Vous pouvez aussi utiliser le bouton **Télécharger** de l'interface, ou monter un stockage objet et l'indiquer dans `BACKUP_MIRROR_DIR`.

### 9.5 Restaurer

| Situation | Que faire |
|---|---|
| Erreur de manipulation, données à remettre comme hier | **Administration → Sauvegardes → Restaurer** sur la sauvegarde voulue. |
| La restauration n'était pas la bonne | Restaurez la ligne **« Sécurité (avant restauration) »** créée juste avant. |
| Nouveau serveur | Installez-le (routes A, B ou C), créez un administrateur temporaire, puis **Importer un fichier de sauvegarde**. Les comptes d'origine reviennent avec la sauvegarde. |
| Restauration depuis le SQL (route C ou B) | voir ci-dessous |

```bash
sudo systemctl stop ticketndebiso                         # route C (route B : docker compose … stop app)
gunzip -c /var/backups/ticketndebiso/ticketndebiso-AAAAMMJJ-HHMM.sql.gz | mysql -h HÔTE -u tnb -p ticketndebiso
sudo systemctl start ticketndebiso
```

---

## 10. Mises à jour

**Avant chaque mise à jour**, faites une sauvegarde manuelle dans **Administration → Sauvegardes**.

**Routes A et B :** copiez le nouveau `TicketNdeBiso-source-vX.zip` dans `/tmp` (section 2.5), puis :

```bash
unzip -o /tmp/TicketNdeBiso-source-vX.zip -d /opt          # vos fichiers .env.production et data/ sont conservés
cd /opt/ticketndebiso/deploy
docker compose --env-file .env.production -f docker-compose.externe.yml up -d --build    # route A : docker-compose.production.yml
```

(Avec un dépôt Git : `cd /opt/ticketndebiso && git pull`, puis la même commande `docker compose`.)

**Route C :** copiez le nouveau `TicketNdeBiso-serveur-vX.zip` à côté de `installer-sans-docker.sh` (en retirant l'ancien), puis lancez la commande ; elle installe cette version, garde l'ancienne et y revient automatiquement si la nouvelle ne démarre pas.

```bash
sudo bash installer-sans-docker.sh --mise-a-jour
```

Les données (base MySQL et sauvegardes) ne sont jamais touchées par une mise à jour. Les tables évoluent automatiquement si besoin.

---

## 11. Dépannage

| Symptôme | Cause probable | Solution |
|---|---|---|
| `Démarrage refusé (APP_ENV=production)` | un réglage dangereux, détaillé dans le message | Corrigez la ligne indiquée dans la configuration (`.env.production` ou `/etc/ticketndebiso/ticketndebiso.env`). |
| `MySQL injoignable (ECONNREFUSED)` | MySQL arrêté, mauvais hôte ou port, ou MySQL qui n'écoute que sur 127.0.0.1 (route B) | `sudo systemctl status mysql` ; en route B, `bind-address` et `ufw allow from 172.16.0.0/12` (section 4.1). |
| `ER_ACCESS_DENIED_ERROR` | mauvais mot de passe, ou utilisateur non autorisé pour cette IP | Vérifiez `MYSQL_URL` (caractères spéciaux encodés, section 4.3). `SELECT user, host FROM mysql.user;` doit montrer `tnb` pour `localhost`, `127.0.0.1` ou `172.%`. |
| `ER_BAD_DB_ERROR` | la base n'existe pas | `CREATE DATABASE ticketndebiso CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;` |
| `HANDSHAKE_SSL_ERROR`, `self-signed certificate` | base managée avec un certificat privé | Déposez le `ca.pem` de l'hébergeur et mettez `MYSQL_SSL_CA` (section 4.2). En dépannage seulement : `MYSQL_SSL=insecure`. |
| `ETIMEDOUT` vers une base distante | IP du serveur non autorisée chez l'hébergeur, ou pare-feu | Ajoutez l'IP publique du serveur d'application aux « trusted sources ». |
| Le site ne s'ouvre pas en HTTPS | DNS pas encore propagé, ou ports 80/443 fermés (pare-feu du serveur **ou** de l'hébergeur) | `getent ahostsv4 VOTRE_DOMAINE` ; `sudo ufw status` ; journal de Caddy (`journalctl -u caddy`, ou `docker compose … logs caddy`). |
| `status=203/EXEC` dans `journalctl -u ticketndebiso` | Node.js n'est pas dans `/usr/bin/node` (installé autrement que par NodeSource) | `command -v node`, puis corrigez `ExecStart=` dans `/etc/systemd/system/ticketndebiso.service` et `sudo systemctl daemon-reload`. |
| `502 Bad Gateway` | l'application est arrêtée | Route C : `journalctl -u ticketndebiso -n 100`. Routes A/B : `docker compose … logs app`. |
| Les paiements restent « en attente » | adresse de retour non déclarée chez FlexPay, ou clés invalides | Déclarez `https://VOTRE_DOMAINE/api/payments/flexpay/callback`. Le serveur revérifie de toute façon les paiements toutes les 30 s, et **Ventes en ligne → Vérifier** force la vérification. |
| « Sauvegarde en retard » ou « Échec » dans Sauvegardes | disque plein ou droits du dossier | `df -h` ; route C : `sudo chown -R tnb:tnb /var/lib/ticketndebiso`. |
| Téléphone perdu (2FA) | — | Un autre administrateur réinitialise la 2FA (**Administration → Comptes → Réinit. 2FA**). Sinon, voir les commandes de secours ci-dessous. |

**Téléphone 2FA perdu, sans autre administrateur.** L'application doit être arrêtée une minute :

```bash
# Route C
sudo systemctl stop ticketndebiso
sudo -u tnb bash -c 'set -a; . /etc/ticketndebiso/ticketndebiso.env; cd /opt/ticketndebiso/app && node server/index.mjs --reset-2fa IDENTIFIANT'
sudo systemctl start ticketndebiso

# Routes A et B (depuis /opt/ticketndebiso/deploy ; route A : -f docker-compose.production.yml)
docker compose --env-file .env.production -f docker-compose.externe.yml stop app
docker compose --env-file .env.production -f docker-compose.externe.yml run --rm app node server/index.mjs --reset-2fa IDENTIFIANT
docker compose --env-file .env.production -f docker-compose.externe.yml start app
```

**Mot de passe oublié du seul administrateur** : mêmes commandes avec `--reset-password IDENTIFIANT` à la place de `--reset-2fa IDENTIFIANT` (un mot de passe provisoire s'affiche, à changer à la connexion).

---

## 12. Aide-mémoire

```bash
# ---- Route C (sans Docker) ----
sudo systemctl status ticketndebiso         # état
journalctl -u ticketndebiso -f              # journal en direct
sudo systemctl restart ticketndebiso        # après un changement de configuration
sudo nano /etc/ticketndebiso/ticketndebiso.env
sudo bash installer-sans-docker.sh --mise-a-jour

# ---- Routes A et B (Docker) — depuis /opt/ticketndebiso/deploy ----
F=docker-compose.externe.yml                # route A : F=docker-compose.production.yml
docker compose --env-file .env.production -f $F ps
docker compose --env-file .env.production -f $F logs -f app
docker compose --env-file .env.production -f $F up -d          # après un changement de .env.production
docker compose --env-file .env.production -f $F restart app

# ---- Votre base ----
mysql -h HÔTE -u tnb -p ticketndebiso -e "SELECT status, COUNT(*) FROM tnb_passes GROUP BY status"
mysql -h HÔTE -u tnb -p ticketndebiso -e "SELECT result, COUNT(*) FROM tnb_logs GROUP BY result"
```

> **Ne modifiez pas les tables `tnb_*` à la main pendant que l'application tourne** : elle garde la base en mémoire et écraserait vos changements. Passez par l'application, ou arrêtez-la d'abord.
