# Ticket Nde Biso — mise en production réelle

> **Vous voulez utiliser votre propre base MySQL, ou installer sans Docker ?** Suivez le guide pas à pas [DEPLOYER-SOI-MEME.md](DEPLOYER-SOI-MEME.md) (assistant `deploy/install.sh`, installateur `deploy/sans-docker/installer-sans-docker.sh`).

Ce guide met **Ticket Nde Biso** en ligne pour le public. La plateforme comprend :

- la billetterie en ligne et le paiement FlexPay ;
- l'espace professionnel ;
- l'application Android des agents.

Il s'appuie sur la pile de production fournie dans `deploy/` : application, **MySQL 8**, **Caddy** (HTTPS automatique) et sauvegardes quotidiennes.

> Pour un essai sur un PC ou sur le réseau local, voyez plutôt `docs/DEPLOIEMENT.md` et le paquet « serveur prêt à lancer ».

---

## 1. Quelle plateforme d'hébergement ?

Il faut **un serveur Linux (VPS) avec Docker**. Toute la pile tient sur une seule machine.

| Option | Pour qui | Avantages | Points d'attention |
|---|---|---|---|
| **VPS en Europe** : Hetzner, OVHcloud, Contabo, Scaleway… *(recommandé pour démarrer)* | La plupart des cas | Bon rapport prix/performances. Les liaisons Internet de la RDC passent souvent par l'Europe (câble WACS). | Vérifiez la latence depuis Kinshasa (`ping`) avant de choisir le centre de données. |
| **Cloud en Afrique** : AWS Cape Town (af-south-1), Azure Afrique du Sud… | Trafic important, exigences d'entreprise | Plus proche géographiquement, services managés (MySQL managé). | Plus cher. Configuration plus technique. |
| **Hébergeur ou centre de données en RDC** | Données qui doivent rester dans le pays | Latence minimale pour les clients congolais | Vérifiez la disponibilité de Docker, l'électricité de secours et la qualité du lien Internet. |

**Taille conseillée du serveur :**

- **Système** : Ubuntu 24.04 LTS.
- **Démarrage** : **2 vCPU, 4 Go de RAM, 40 Go de SSD**, avec la sauvegarde automatique de l'hébergeur activée.
- **Gros événements** (plus de 50 000 billets ou plusieurs milliers d'acheteurs simultanés) : passez à 4 vCPU et 8 Go.

**Nom de domaine** : prenez par exemple `billets.mondomaine.cd`, chez n'importe quel registraire. Créez un enregistrement DNS **A** qui pointe vers l'IP du VPS (et `www` si vous le voulez).

> Un seul serveur Ticket Nde Biso doit utiliser une base MySQL donnée : le serveur garde les données en mémoire pour aller vite. Pour une haute disponibilité, prévoyez un serveur de secours à démarrer à partir de la dernière sauvegarde (section 6).

---

## 2. Architecture

```
 Internet ──► Caddy (443, HTTPS Let's Encrypt, HSTS)
                 │
                 ▼
            app : Ticket Nde Biso (Node.js, utilisateur sans droits, port 3000 interne)
                 │                         │
                 ▼                         ▼
            MySQL 8 (réseau interne,   FlexPay (paiements, vérification de chaque paiement)
            aucun port public)
                 │
                 ▼
            backup : mysqldump chaque nuit → deploy/sauvegardes/ (30 jours)
```

---

## 3. Installation pas à pas

### 3.1 Préparer et sécuriser le serveur (une fois)

Connectez-vous en SSH, puis :

```bash
# Mises à jour, y compris automatiques pour les correctifs de sécurité
apt update && apt -y upgrade && apt -y install unattended-upgrades fail2ban ufw git
dpkg-reconfigure -plow unattended-upgrades

# Pare-feu : seuls SSH, HTTP et HTTPS sont ouverts
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw enable

# Docker
curl -fsSL https://get.docker.com | sh
```

Ensuite :

- connectez-vous par **clé SSH** et désactivez la connexion SSH par mot de passe : `PasswordAuthentication no` dans `/etc/ssh/sshd_config`, puis `systemctl restart ssh` ;
- fail2ban bloque automatiquement les adresses qui tentent de deviner le mot de passe SSH.

### 3.2 Récupérer Ticket Nde Biso

```bash
git clone https://github.com/kams77/KolaPos.git /opt/ticketndebiso
cd /opt/ticketndebiso/deploy
cp .env.production.example .env.production
chmod 600 .env.production
nano .env.production
```

### 3.3 Remplir `deploy/.env.production` (toute la configuration est ici)

| Variable | À mettre | Exemple |
|---|---|---|
| `DOMAINE` | votre nom de domaine | `billets.mondomaine.cd` |
| `EMAIL` | e-mail pour le certificat HTTPS | `admin@mondomaine.cd` |
| `SETUP_CODE` | code secret pour créer le 1er administrateur (12 caractères min.) | `openssl rand -base64 18` |
| `TNB_DATA_KEY` | **clé de chiffrement** (billets, 2FA, sauvegardes) — **à recopier en lieu sûr, à part du serveur** ; ne jamais la changer | `openssl rand -hex 32` |
| `REQUIRE_2FA` | `true` : double authentification obligatoire (administrateurs, organisateurs) | `true` |
| `MYSQL_PASSWORD`, `MYSQL_ROOT_PASSWORD` | deux mots de passe longs et aléatoires | `openssl rand -base64 24` |
| `PAYMENT_PROVIDER` | `flexpay`, ou `off` pour ouvrir la billetterie sans vente en ligne | `flexpay` |
| `VERIFICATION` | `on` : vérification des comptes obligatoire : **code OTP par SMS** (prouve le numéro) + **lien envoyé par e-mail** (SMTP) ou « Vérifier avec Google » (`GOOGLE_CLIENT_ID`, facultatif) ; `off` : désactivée (déconseillé) | `on` |
| `SMS_PROVIDER`, `AT_USERNAME`, `AT_API_KEY`, `AT_SENDER_ID` | SMS par Africa's Talking (ou `SMS_PROVIDER=webhook` + `SMS_WEBHOOK_URL`, `SMS_WEBHOOK_TOKEN` pour votre agrégateur) | compte Africa's Talking |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | messagerie qui envoie les codes aux organisateurs (`SMTP_SECURE` : `starttls` sur 587, `ssl` sur 465) | votre messagerie |
| `FLEXPAY_ENV` | `live` (argent réel) | `live` |
| `FLEXPAY_MERCHANT`, `FLEXPAY_TOKEN` | **fournis par FlexPay** | — |
| `FLEXPAY_API_URL`, `FLEXPAY_CHECK_URL` | seulement si FlexPay vous donne d'autres adresses | (vide) |

### 3.3 bis Contrôler la configuration (2.13.0, inchangé en 3.0.0)

Avant de démarrer, lancez le contrôle : il lit le fichier sans rien démarrer ni afficher de secret.

```bash
node server/preflight.mjs --docker --env-file deploy/.env.production
```

`PRÊT` s'affiche si tout passe ; `NON PRÊT` liste les points bloquants. Lisez aussi les avertissements (utilisateur MySQL « root », pas de copie des sauvegardes sur un second disque). Liste complète avant l'ouverture : [RAPPORT-MISE-EN-PRODUCTION.md](RAPPORT-MISE-EN-PRODUCTION.md).

### 3.4 Démarrer

```bash
cd /opt/ticketndebiso/deploy
docker compose --env-file .env.production -f docker-compose.production.yml up -d --build
docker compose --env-file .env.production -f docker-compose.production.yml logs -f app
```

Le journal doit afficher :

```
Ticket Nde Biso prêt sur http://0.0.0.0:3000 (données : MySQL) — mode EXPLOITATION
Vente en ligne : FlexPay
```

Le mode exploitation (`APP_ENV=production`) **refuse de démarrer** si un réglage est dangereux, en expliquant ce qu'il faut corriger :

- paiement simulé, ou FlexPay en sandbox ;
- pas de HTTPS ;
- pas de MySQL ;
- code d'installation trop court.

### 3.5 Premiers réglages (navigateur)

1. Ouvrez `https://billets.mondomaine.cd/pro` et créez le **compte administrateur** avec le `SETUP_CODE`.
2. Menu du compte (en haut à droite) → **Double authentification → Activer**. Scannez le QR avec Google Authenticator ou Microsoft Authenticator.
3. Créez un **deuxième administrateur** et activez aussi sa double authentification. Si un téléphone est perdu, l'autre administrateur pourra la réinitialiser.
4. Dans **Administration → Personnalisation**, réglez le nom, le sigle, les titres et le bas de page.
5. Dans **Administration → Paramètres**, réglez le taux du jour, la commission, les portiques et les codes promo (case « en ligne » pour ceux du site).
6. Dans **Administration → Comptes**, créez les organisateurs et les agents.
7. Faites un **vrai achat de 1 $** avec un compte client, puis scannez le billet avec l'APK.

### 3.6 Données de la phase de test

Si vous avez testé avec le fichier JSON : **arrêtez proprement** le serveur de test (le journal `kolapass.journal` est alors replié dans `kolapass.json`), puis copiez `kolapass.json` (et `kolapass.journal` s'il n'est pas vide) dans `deploy/data/` **avant le premier démarrage**. Au premier lancement, quand MySQL est encore vide, il est **importé automatiquement** : comptes, événements, billets et journal. Ensuite, retirez ce fichier.

---

## 4. Où mettre les APIs de paiement (FlexPay)

**Un seul endroit : `deploy/.env.production`**, dans la section « PAIEMENT EN LIGNE ».

```bash
PAYMENT_PROVIDER=flexpay
FLEXPAY_ENV=live
FLEXPAY_MERCHANT=VOTRE_CODE_MARCHAND      # fourni par FlexPay
FLEXPAY_TOKEN=VOTRE_JETON_API              # fourni par FlexPay (secret)
# Seulement si FlexPay vous donne d'autres adresses que celles par défaut :
FLEXPAY_API_URL=https://backend.flexpay.cd/api/rest/v1
FLEXPAY_CHECK_URL=https://backend.flexpay.cd/api/rest/v1
```

Puis :

1. **Adresse de retour (« callback »)** : depuis la 2.12.0, le serveur envoie lui-même à FlexPay, pour chaque commande, une adresse de retour qui porte un jeton propre à la commande (`https://billets.mondomaine.cd/api/payments/flexpay/callback?t=…`). Vous n'avez rien à déclarer ; si FlexPay exige une adresse fixe dans son espace, indiquez celle sans jeton : elle sera ignorée par le serveur (un retour sans jeton valide ne déclenche rien), et la vérification se fait de toute façon auprès de FlexPay.
2. Appliquez les nouvelles valeurs :

   ```bash
   docker compose --env-file .env.production -f docker-compose.production.yml up -d
   ```

3. Le journal affiche « Vente en ligne : FlexPay ». S'il manque une valeur, il affiche « À CORRIGER : … ».

**Conseillé avant l'ouverture :**

- testez d'abord en sandbox, sur un serveur d'essai (sans `APP_ENV=production`), avec `FLEXPAY_ENV=sandbox` et les clés de sandbox ;
- vérifiez les adresses d'API avec votre contrat FlexPay ;
- ouvrez ensuite en `live` et faites un achat réel de 1 $.

**Sécurité du paiement** :

- un billet n'est émis **qu'après vérification du paiement par le serveur auprès de FlexPay** : référence, montant et devise ;
- un « retour » envoyé au site n'est jamais cru sur parole ;
- les clés ne quittent jamais le serveur : elles ne sont ni dans le navigateur, ni dans Git.

*Pour un développeur* : l'intégration se trouve dans `server/payments.mjs`.

- `initiate` lance un paiement Mobile Money .
- `check` vérifie un paiement.
- Un autre agrégateur (CinetPay, MaxiCash…) s'ajoute en écrivant un fournisseur avec ces deux fonctions.

---

## 5. MySQL

| Table | Contenu |
|---|---|
| `tnb_meta` | réglages, personnalisation, clé de signature des billets |
| `tnb_users` | comptes : personnel et clients (mots de passe hachés, jamais en clair) |
| `tnb_events` | événements |
| `tnb_passes` | billets (colonnes indexées : `pass_code`, `event_id`, `status`, `holder_name`…) |
| `tnb_orders` | commandes en ligne (`reference`, `status`, `user_id`…) |
| `tnb_logs` | journal des scans aux portiques |
| `tnb_payouts`, `tnb_batches`, `tnb_audit`, `tnb_sessions` | reversements, plages, journal d'administration, sessions |

Chaque ligne contient l'enregistrement complet (colonne JSON `data`) et des colonnes indexées pour vos requêtes SQL. Exemple :

```bash
docker compose --env-file .env.production -f docker-compose.production.yml exec mysql \
  sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" ticketndebiso -e "SELECT status, COUNT(*) FROM tnb_passes GROUP BY status"'
```

> Ne modifiez pas les tables à la main pendant que le serveur tourne : il écrase ces changements. Passez par l'application.

---

## 6. Sauvegardes et restauration

- **Automatique** : le service `backup` écrit chaque nuit `deploy/sauvegardes/ticketndebiso-AAAAMMJJ-HHMM.sql.gz` et garde 30 jours.
- **Copie hors du serveur (indispensable)** : récupérez régulièrement ce dossier, avec `rsync` vers un autre serveur ou le stockage objet de l'hébergeur.
- **Module Sauvegardes de l'application** (**Administration → Sauvegardes**) : sauvegardes automatiques planifiées (fréquence et nombre conservé réglables), manuelles, téléchargement, restauration en un clic (avec sauvegarde de sécurité préalable), import d'un fichier. Fichiers dans `deploy/data/sauvegardes/`. Détails : [DEPLOYER-SOI-MEME.md § 9](DEPLOYER-SOI-MEME.md#9-sauvegardes-et-restauration).
- **Archives des événements** (**Administration → Contrôle → Archives**, v2.3.5) : les événements terminés et soldés quittent la base vers `deploy/data/sauvegardes/archives/` (fichiers chiffrés, anonymisés). Ces fichiers ne sont **pas** dans les sauvegardes MySQL : copiez aussi ce dossier hors du serveur.
- **Un seul serveur par base** : l'application prend un verrou MySQL ; un second serveur branché sur la même base refuse de démarrer.

Pour restaurer une sauvegarde MySQL :

```bash
cd /opt/ticketndebiso/deploy
docker compose --env-file .env.production -f docker-compose.production.yml stop app
gunzip -c sauvegardes/ticketndebiso-20261201-0300.sql.gz | docker compose --env-file .env.production -f docker-compose.production.yml exec -T mysql \
  sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" ticketndebiso'
docker compose --env-file .env.production -f docker-compose.production.yml start app
```

---

## 7. Sécurité : ce qui est en place

| Menace | Protection |
|---|---|
| Vol de mots de passe | Mots de passe hachés (PBKDF2), blocage de 15 min après 5 erreurs, mot de passe provisoire à changer, **double authentification (TOTP)** pour les administrateurs et organisateurs |
| Rejeu d'un code 2FA | Un code déjà utilisé est refusé |
| Force brute, saturation | Limite par adresse IP : 40 actions sensibles par minute (connexion, inscription, commandes) et 1 200 requêtes par minute au total, plus fail2ban pour SSH |
| Vol de session, CSRF, XSS | Cookie `HttpOnly`, `Secure`, `SameSite=Strict` ; en-tête anti-CSRF obligatoire ; CSP stricte ; HSTS ; aucune injection HTML |
| Faux billets, double entrée | QR signés HMAC-SHA256 (clé uniquement sur le serveur) ; une seule entrée par billet, toutes portes confondues ; les agents ne reçoivent pas les signatures |
| Paiement falsifié | Vérification serveur auprès de FlexPay (référence, montant, devise) ; billets de test refusés en exploitation |
| Requêtes lentes ou malformées | Délais maximaux (anti-« slowloris »), taille des requêtes limitée, aucune requête ne peut arrêter le serveur |
| Base de données | MySQL sans port public, mots de passe aléatoires, sauvegardes quotidiennes |
| Conteneur | Application exécutée sans droits administrateur (`no-new-privileges`) ; journaux limités en taille |
| Mauvaise configuration | `APP_ENV=production` refuse de démarrer si un réglage est dangereux |

**À faire de votre côté :**

- activer la double authentification pour **tous** les administrateurs et organisateurs ;
- protéger `deploy/.env.production` (`chmod 600`) et ne jamais le publier ;
- utiliser des mots de passe uniques ;
- faire une copie des sauvegardes hors du serveur ;
- appliquer les mises à jour (section 9) ;
- consulter de temps en temps **Administration → Journal d'administration**.

**Téléphone 2FA perdu** :

- un autre administrateur va dans **Administration → Comptes → « Réinit. 2FA »** ;
- s'il n'y a pas d'autre administrateur, lancez sur le serveur (l'application est arrêtée une minute) :

  ```bash
  cd /opt/ticketndebiso/deploy
  docker compose --env-file .env.production -f docker-compose.production.yml stop app
  docker compose --env-file .env.production -f docker-compose.production.yml run --rm app node server/index.mjs --reset-2fa <identifiant>
  docker compose --env-file .env.production -f docker-compose.production.yml start app
  ```

**Mot de passe oublié du seul administrateur** : même procédure, avec `--reset-password <identifiant>` à la place de `--reset-2fa`. Un mot de passe provisoire s'affiche ; il est à changer à la connexion, et l'opération est tracée dans le journal d'audit.

---

### 7 bis. Capacité et dimensionnement (mesures 3.0.1)

Mesuré sur 2 cœurs et 8 Go (stockage fichier, FlexPay simulé, sans HTTPS ni MySQL réels : à refaire sur votre machine avec `node server/tests/capacite.test.mjs`) :

| Besoin | Capacité mesurée | Conseil |
|---|---|---|
| Pages et catalogue publics | environ 1 500 requêtes/s | largement suffisant |
| Connexions et inscriptions | environ 23/s (hachage volontairement lent) | pic de vente annoncé : 4 cœurs, file d'attente côté proxy |
| Création de commandes | 600 à 870/s | suffisant |
| Confirmations de paiement | file traitée 3 par 3 ; test : 100 commandes en moins de 10 s | la vitesse réelle dépend de FlexPay |
| Scan à l'entrée | environ 600/s (12 portiques) | un stade de 50 000 places : quelques scans/s en moyenne |
| Données | 50 000 billets : 15 à 28 Mo, rechargement 0,3 s, environ 550 Mo de mémoire | 2 Go de mémoire libres pour l'application suffisent |

Recommandation : **2 cœurs et 4 Go** pour le pilote ; **4 cœurs et 8 Go** pour un événement de plusieurs milliers de personnes avec vente en ligne à heure fixe. Faites un essai de charge sur la vraie machine avant l'événement.

## 8. Modifier les titres et les textes

**Sans toucher au code (recommandé)** :

| Quoi | Où |
|---|---|
| Nom de la plateforme (en-tête, onglet du navigateur, billets, application 2FA) | **Administration → Personnalisation → Nom de la plateforme** |
| Sigle du logo (ex. TNB) | **Administration → Personnalisation → Sigle** |
| Grand titre et texte de la page d'accueil | **Administration → Personnalisation** |
| Bas de page (slogan, adresse, horaires) | **Administration → Personnalisation** |
| Numéro d'assistance affiché aux clients | **Administration → Paramètres → Téléphone** |
| Titre, lieu, ville, date, catégorie et présentation d'un événement | **Événements & Vente → ✏️ Modifier** sur la carte de l'événement. Les billets déjà vendus sont mis à jour et leurs QR restent valables. |

**Dans le code (développeur)** : modifiez le fichier, puis reconstruisez avec `docker compose … up -d --build`.

| Texte | Fichier |
|---|---|
| Titre de l'onglet avant chargement, description pour les moteurs de recherche | `index.html` |
| Textes de la billetterie (boutons, étapes d'achat) | `src/components/ClientPortal.tsx`, `src/components/CheckoutModal.tsx` |
| Écran de connexion du personnel | `src/components/LoginScreen.tsx` |
| Onglets du personnel | `src/KolaPassApp.tsx` (fonction `tabsFor`) |
| Page publique d'un billet | `src/components/PublicTicket.tsx` |
| Nom de l'application Android | `android/app/src/main/res/values/strings.xml` (`app_name`) |

---

## 9. Mises à jour

```bash
cd /opt/ticketndebiso && git pull
cd deploy && docker compose --env-file .env.production -f docker-compose.production.yml up -d --build
```

Faites d'abord une sauvegarde manuelle. Les données (MySQL) sont conservées.

**Application Android** :

- installez le nouvel APK des Releases par-dessus l'ancien ;
- l'adresse du serveur à saisir dans l'application est `https://billets.mondomaine.cd`.

---

## 10. Supervision

- **État** : `https://billets.mondomaine.cd/api/health` répond `{"ok":true}`. Il renvoie une erreur 503 si MySQL n'accepte plus les enregistrements. Branchez-le sur un service de surveillance gratuit (UptimeRobot…).
- **Journaux** : `docker compose --env-file .env.production -f docker-compose.production.yml logs --tail 200 app`.
- **Accès HTTPS** : le fichier `access.log` du volume Caddy.

**À mettre en place avant d'ouvrir au public (2.9.0)** :

1. **Alerte si le site tombe** : créez une sonde sur un service de surveillance externe (UptimeRobot, Better Stack…)
   vers `https://VOTRE_DOMAINE/api/health`, toutes les 5 minutes, avec alerte par SMS et e-mail à deux personnes.
   La sonde doit tourner hors de votre serveur (sinon une panne du serveur coupe aussi l'alerte).
2. **Contrôle quotidien** (5 minutes, par l'administrateur ou l'Admin financier) :
   - **Ventes en ligne** : aucune commande « à rembourser », aucune commande en attente depuis plus d'une heure ;
   - **Administration › Sauvegardes** : dernière sauvegarde de moins de 24 h, pas d'avertissement ;
   - journal du serveur : aucune ligne `ÉCHEC de la sauvegarde SQL` ni `INTÉGRITÉ` ;
   - **Tableau de bord financier** : solde attendu du compte d'encaissement Mobile Money comparé à l'historique de transactions de l'opérateur (chaque semaine).
3. **Copie hors site** : chaque semaine, une sauvegarde chiffrée copiée hors du serveur (disque externe, autre
   hébergeur). La clé `TNB_DATA_KEY` est gardée à part (coffre-fort de mots de passe et copie papier sous clé).
4. **Restauration testée** : une fois avant l'ouverture, restaurez une sauvegarde sur une machine vierge et notez le
   temps nécessaire.
