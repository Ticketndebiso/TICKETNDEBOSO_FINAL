# Ticket Nde Biso — Déploiement en ligne sur Synology DS923+

Version 2.4.1 · 13 octobre 2026

> **Note (3.0.0)** : ce guide a été écrit pour la version 2.4.1. Les étapes d'installation restent valables ; pour les nouveautés (contrôle de configuration, `mettre-a-jour.sh`, `verifier-deploiement.sh`, invitations) et le test limité, voir [DEPLOIEMENT.md](DEPLOIEMENT.md) et [TEST-LIMITE-3.10.92.md](TEST-LIMITE-3.10.92.md).


Ce guide met Ticket Nde Biso en ligne, en HTTPS, sur un Synology DS923+ sous DSM 7.4.1, avec MySQL et des sauvegardes automatiques, uniquement depuis l'interface DSM (sans ligne de commande).

## 1. Vue d'ensemble

Le site tourne dans Container Manager sous forme de trois conteneurs (application, MySQL, sauvegarde SQL) ; seul le proxy inversé de DSM est ouvert sur Internet, en HTTPS.

![Internet n'atteint le NAS que par le proxy HTTPS de DSM](images/synology-architecture.png)

Le port 3000 de l'application n'est accessible que depuis le NAS lui-même ; la base MySQL n'a aucun port ouvert.

### Ce qu'il vous faut

| Élément | Détail |
| --- | --- |
| NAS | DS923+ sous DSM 7.4.1-90080, avec un volume Btrfs (`volume1`). La mémoire d'origine (4 Go) suffit. |
| Connexion Internet | une box qui accepte la redirection de ports, avec une **adresse IP publique** (section 3 si votre fournisseur n'en donne pas) |
| Une adresse | votre nom de domaine (`billets.mondomaine.cd`) ou un nom gratuit Synology (`monnom.synology.me`) |
| Le code | **Source code (zip)** de la dernière release sur GitHub (`kams77/KolaPos`, release v2.4.1) |
| L'application des agents | `TicketNdeBiso-Scan-v2.4.1.apk` (même release), pour les téléphones Android des portiques |
| Un ordinateur | sur le même réseau que le NAS, pour ouvrir DSM dans le navigateur |
| Un contrat FlexPay | facultatif au début : sans lui, la vente en ligne est désactivée et le guichet fonctionne |
| Un compte SMS | **Africa's Talking** (ou votre agrégateur SMS) : il envoie les codes OTP de vérification des téléphones, les invitations et les rappels |
| Une messagerie | le serveur SMTP de votre messagerie (Google Workspace, Zoho, OVH…) pour les codes envoyés aux organisateurs |

Comptez environ une heure. Tout se fait dans DSM ; aucune ligne de commande n'est nécessaire. Les menus sont donnés en français (entre parenthèses : l'anglais).

## 2. Préparer le NAS

Quatre réglages à faire une seule fois : DSM à jour, une adresse fixe pour le NAS, les paquets nécessaires et un compte administrateur sécurisé.

### 2.1 Mettre DSM à jour

**Panneau de configuration → Mise à jour et restauration → Mise à jour du DSM** (Control Panel → Update & Restore). Vérifiez que la version est **DSM 7.4.1-90080** ou plus récente, sinon cliquez sur **Télécharger** puis **Mettre à jour maintenant**. Le NAS redémarre.

### 2.2 Donner une adresse fixe au NAS sur le réseau local

La box doit toujours envoyer les visiteurs au même appareil.

1. **Panneau de configuration → Réseau → Interface réseau** (Network → Network Interface) → sélectionnez **LAN 1** → **Modifier**.
2. Onglet **IPv4** : choisissez **Utiliser la configuration manuelle**. Indiquez une adresse libre hors de la plage DHCP de la box (exemple : `192.168.1.50`), le masque `255.255.255.0`, la passerelle (adresse de la box, souvent `192.168.1.1`) et un DNS (`1.1.1.1`).
3. **OK**, puis reconnectez-vous à DSM sur la nouvelle adresse : `https://192.168.1.50:5001`.

> Variante : une réservation DHCP dans la box pour l'adresse MAC du NAS donne le même résultat.

### 2.3 Installer les paquets

Dans le **Centre de paquets** (Package Center), installez :

| Paquet | Rôle |
| --- | --- |
| **Container Manager** | fait tourner l'application et MySQL ; crée le dossier partagé `docker` |
| **Text Editor** (Éditeur de texte) | modifier le fichier de configuration directement dans DSM |
| **Hyper Backup** | copier les sauvegardes hors du NAS (section 9) |

À l'installation de Container Manager, DSM propose le volume du dossier `docker` : choisissez `volume1`.

### 2.4 Sécuriser l'accès à DSM

Le NAS sera joignable depuis Internet : son compte administrateur doit être solide.

1. **Panneau de configuration → Utilisateur et groupe** (User & Group) : utilisez un compte administrateur personnel avec un mot de passe long ; le compte système `admin` doit rester désactivé.
2. **Panneau de configuration → Sécurité → Compte** (Security → Account) : activez la **validation en deux étapes** pour les administrateurs.
3. **Panneau de configuration → Sécurité → Protection** : cochez **Activer le blocage automatique** (Auto Block), par exemple 10 tentatives en 5 minutes.
4. N'ouvrez **jamais** les ports de DSM (5000, 5001) sur la box : seul le site Ticket Nde Biso sera publié.

## 3. Rendre le NAS joignable depuis Internet

Les clients doivent atteindre votre NAS par un nom (`billets.mondomaine.cd` ou `monnom.synology.me`) : il faut une adresse IP publique, un nom qui pointe dessus, et deux ports redirigés par la box.

### 3.1 Vérifier que vous avez une adresse IP publique

1. Dans l'interface de votre box, notez l'**adresse IP WAN** (ou « adresse Internet »).
2. Sur un téléphone connecté au Wi-Fi du bureau, ouvrez `https://ifconfig.me` et notez l'adresse affichée.
3. Les deux sont identiques : c'est bon. L'adresse WAN commence par `100.64` à `100.127`, `10.` ou `192.168.`, ou diffère de celle du téléphone : votre fournisseur partage son adresse entre plusieurs clients (CG-NAT). Demandez-lui une **IP publique** (souvent une option payante), ou utilisez la variante Cloudflare de la section 3.5.

### 3.2 Choisir l'adresse du site

| Option | Exemple | Quand la choisir |
| --- | --- | --- |
| Nom gratuit Synology (DDNS) | `ticketndebiso.synology.me` | pour démarrer vite ; suit automatiquement les changements d'IP |
| Votre nom de domaine | `billets.mondomaine.cd` | pour la production, image plus professionnelle |

**Nom gratuit Synology** : **Panneau de configuration → Accès externe → DDNS → Ajouter** (External Access → DDNS → Add).

1. Fournisseur de services : **Synology**.
2. Nom d'hôte : choisissez un nom, domaine `synology.me`.
3. Connectez votre compte Synology si DSM le demande.
4. Laissez **Obtenir un certificat de Let's Encrypt et le définir par défaut** décoché : le certificat sera créé à la section 4, une fois les ports ouverts.
5. **OK** : l'état doit passer à **Normal**.

**Votre nom de domaine** : chez votre registraire, dans la zone DNS, créez :

- si votre IP publique est fixe : un enregistrement **A** `billets` → votre IP publique ;
- si elle change : créez d'abord le nom gratuit Synology ci-dessus, puis un **CNAME** `billets` → `ticketndebiso.synology.me`. Votre domaine suivra alors les changements d'IP.

### 3.3 Rediriger les ports sur la box

Dans votre box (menu « NAT », « Redirection de ports » ou « Port forwarding »), créez deux règles vers l'adresse fixe du NAS :

| Port externe | Protocole | Vers | Port interne | Pourquoi |
| --- | --- | --- | --- | --- |
| 443 | TCP | 192.168.1.50 | 443 | le site en HTTPS |
| 80 | TCP | 192.168.1.50 | 80 | obtention et renouvellement du certificat Let's Encrypt |

Ne redirigez aucun autre port (ni 5000/5001 de DSM, ni 3000, ni 3306).

### 3.4 Pare-feu du NAS

Si le pare-feu de DSM est activé (**Panneau de configuration → Sécurité → Pare-feu**), ajoutez une règle **Autoriser** pour les ports **80 et 443** (TCP), source **Tous**, placée au-dessus de toute règle « Refuser ». Gardez l'accès à DSM (5000/5001) limité à votre réseau local (`192.168.1.0/24`).

### 3.5 Sans IP publique : Cloudflare Tunnel (variante)

Si votre fournisseur ne peut pas vous donner d'IP publique, un tunnel Cloudflare publie le site sans ouvrir aucun port sur la box. Il faut un nom de domaine géré par Cloudflare (offre gratuite).

1. Sur `dash.cloudflare.com` : **Zero Trust → Networks → Tunnels → Create a tunnel → Cloudflared**. Nommez-le, choisissez l'environnement **Docker**, et copiez le **jeton** (la longue chaîne après `--token`).
2. Onglet **Public Hostname** du tunnel : sous-domaine `billets`, votre domaine, service **HTTP** `ticketndebiso-app:3000`.
3. Dans `ticketndebiso.env` (section 5), ajoutez `TUNNEL_TOKEN=` suivi du jeton.
4. Dans `docker-compose.yml`, retirez les `#` devant le bloc `cloudflared` (en bas du fichier).

Avec le tunnel, Cloudflare gère le HTTPS : **sautez les sections 3.3, 4 et 7**.

## 4. Certificat HTTPS Let's Encrypt

DSM obtient et renouvelle gratuitement le certificat HTTPS du site ; il faut que le nom pointe déjà sur votre IP et que le port 80 soit redirigé (section 3).

1. **Panneau de configuration → Sécurité → Certificat** (Security → Certificate) → **Ajouter**.
2. **Ajouter un nouveau certificat** → **Suivant**.
3. **Obtenir un certificat auprès de Let's Encrypt** (Get a certificate from Let's Encrypt) → **Suivant**.
4. Nom de domaine : `billets.mondomaine.cd` (ou `ticketndebiso.synology.me`). E-mail : le vôtre (avis d'expiration). Laissez **Autre nom de l'objet** vide.
5. **Terminé** : après quelques secondes, le certificat apparaît dans la liste avec sa date d'expiration (90 jours ; DSM le renouvelle seul).

> Échec « impossible de se connecter à Let's Encrypt » : vérifiez depuis un téléphone en 4G (hors Wi-Fi) que `http://votre-nom` répond. Si rien ne répond, le port 80 n'arrive pas au NAS : règle de la box, pare-feu DSM, ou absence d'IP publique (section 3.1).

Le certificat sera associé au site à la section 7, après la création du proxy inversé.

## 5. Copier le projet et préparer la configuration

Le code source va dans le dossier `docker` du NAS ; toute la configuration tient dans un seul fichier, `ticketndebiso.env`.

### 5.1 Envoyer et décompresser le code

1. Ouvrez **File Station**, puis le dossier partagé **docker**.
2. **Charger → Charger - Ignorer** (Upload → Upload - Skip) et choisissez le **Source code (zip)** de la release v2.4.1.
3. Clic droit sur le fichier → **Extraire → Extraire ici** (Extract → Extract here), puis renommez le dossier obtenu (`KolaPos-2.4.1`) en **`ticketndebiso`**.
4. Le chemin complet est donc `/volume1/docker/ticketndebiso`. Le dossier qui nous intéresse est `ticketndebiso/deploy/synology` : il contient `docker-compose.yml` et `ticketndebiso.env.exemple`.

### 5.2 Créer le fichier de configuration

1. Dans `ticketndebiso/deploy/synology`, clic droit sur `ticketndebiso.env.exemple` → **Ouvrir avec Text Editor**.
2. Remplacez chaque `A_REMPLACER` (voir le tableau).
3. **Fichier → Enregistrer sous** (File → Save as), dans le même dossier, sous le nom exact **`ticketndebiso.env`**.

| Ligne | À mettre | Exemple |
| --- | --- | --- |
| `PUBLIC_URL` | l'adresse du site, en `https://`, sans `/` final | `https://billets.mondomaine.cd` |
| `SETUP_CODE` | un code secret de 12 caractères ou plus, demandé une seule fois | `Gombe2026Lancement` |
| `TNB_DATA_KEY` | la **clé de chiffrement** des données : 64 lettres et chiffres tirés au hasard (au moins 32) | 64 caractères au hasard |
| `REQUIRE_2FA` | laissez `true` : double authentification obligatoire pour administrateurs et organisateurs | `true` |
| `MYSQL_PASSWORD` | mot de passe de l'application dans MySQL | 24 lettres et chiffres au hasard |
| `MYSQL_ROOT_PASSWORD` | mot de passe administrateur de MySQL, différent du précédent | 24 lettres et chiffres au hasard |
| `PAYMENT_PROVIDER` | `off` pour l'instant ; `flexpay` quand le contrat est signé (section 8) | `off` |
| `AT_USERNAME`, `AT_API_KEY` | identifiants Africa's Talking (codes OTP, invitations et rappels par SMS) ; `AT_SENDER_ID` = nom d'expéditeur validé, facultatif | `ticketndebiso`, clé de l'API |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | messagerie qui envoie les codes aux organisateurs (`SMTP_PORT=587`, `SMTP_SECURE=starttls` ; port 465 → `ssl`) | `smtp.zoho.com`, `no-reply@mondomaine.cd` |

> **Vérification des comptes** : les clients confirment leur **téléphone** (code OTP par SMS) et leur **e-mail** (lien reçu par e-mail, ou « Vérifier avec Google »). Sans SMS ni messagerie (SMTP) configurés, le serveur refuse de démarrer en exploitation. Votre agrégateur SMS n'est pas Africa's Talking : `SMS_PROVIDER=webhook`, `SMS_WEBHOOK_URL` (adresse https qui reçoit `{to, message}`) et `SMS_WEBHOOK_TOKEN`. Pour démarrer sans vérification (déconseillé) : `VERIFICATION=off`.

Règles d'écriture : pas d'espace autour de `=`, pas de guillemets, et uniquement des lettres et des chiffres dans les mots de passe (les caractères `@ : / # %` posent problème). Le générateur de mots de passe de votre navigateur ou de votre gestionnaire de mots de passe, réglé sur « lettres et chiffres », fait l'affaire.

> **Clé de chiffrement `TNB_DATA_KEY`** : elle chiffre la clé de signature des billets, les secrets de double authentification et les sauvegardes de l'application. Générez-la avec le générateur de mots de passe (64 caractères, lettres et chiffres), ou en SSH sur le NAS : `openssl rand -hex 32`. **Recopiez-la dans votre coffre-fort de mots de passe, à part du NAS** : si le NAS est perdu, les sauvegardes chiffrées ne se relisent qu'avec elle. Ne la changez jamais une fois le site lancé (le serveur refuserait de démarrer). Détails : `docs/SECURITE-ET-VIE-PRIVEE.md`.

> Notez `SETUP_CODE` et les deux mots de passe MySQL dans un endroit sûr. Les mots de passe MySQL ne doivent plus changer après le premier démarrage : MySQL les enregistre à la création de la base.

## 6. Créer le projet dans Container Manager

Container Manager lit `docker-compose.yml`, construit l'application et démarre trois conteneurs : `ticketndebiso-app`, `ticketndebiso-mysql` et `ticketndebiso-backup`.

1. Ouvrez **Container Manager → Projet → Créer** (Project → Create).
2. **Nom du projet** : `ticketndebiso`.
3. **Chemin** : **Définir le chemin** → `docker/ticketndebiso/deploy/synology`.
4. **Source** : DSM détecte le fichier et propose **Utiliser le docker-compose.yml existant** (Use existing docker-compose.yml) : acceptez. Le contenu s'affiche ; ne le modifiez pas.
5. **Suivant**. À l'écran **Paramètres du portail Web** (Web portal settings), ne cochez rien : la publication se fait par le proxy inversé (section 7).
6. **Suivant**, cochez **Démarrer le projet une fois qu'il a été créé**, puis **Terminé**.

La première construction télécharge les images et compile l'application : comptez 5 à 15 minutes selon votre connexion. La fenêtre de journal montre l'avancement ; elle se termine par `Exit Code: 0`.

### Vérifier que tout tourne

1. **Container Manager → Conteneur** : les trois conteneurs sont **En cours d'exécution** (Running). MySQL met environ 30 secondes à s'initialiser la première fois ; l'application démarre juste après.
2. Double-cliquez sur `ticketndebiso-app` → onglet **Journal** (Log). La ligne attendue :

   `Ticket Nde Biso prêt sur http://0.0.0.0:3000 (données : MySQL) — mode EXPLOITATION`
3. Dans File Station, le dossier `deploy/synology` contient maintenant `data`, `mysql` et `sauvegardes-mysql` : ce sont **vos données**, sur le NAS.

| Message dans le journal | Correction |
| --- | --- |
| `Démarrage refusé (APP_ENV=production)` suivi d'une liste | corrigez chaque ligne citée dans `ticketndebiso.env` (souvent `PUBLIC_URL` sans `https://`, `SETUP_CODE` trop court ou `TNB_DATA_KEY` laissée à `A_REMPLACER`) |
| `Démarrage refusé : Donnée chiffrée illisible : TNB_DATA_KEY ne correspond pas…` | la clé a été modifiée : remettez la `TNB_DATA_KEY` d'origine (celle de votre coffre-fort) |
| `MySQL injoignable` | MySQL démarre encore : attendez une minute ; sinon ouvrez le journal de `ticketndebiso-mysql` |
| `Access denied for user` | les mots de passe MySQL ont été changés après le premier démarrage : remettez les anciens |
| `SMS : choisissez SMS_PROVIDER…` ou `E-mail : SMTP_HOST et MAIL_FROM obligatoires` | renseignez le compte SMS et la messagerie dans `ticketndebiso.env` |
| `Vérification : envoi SMS impossible` (à l'inscription) | crédit Africa's Talking épuisé, clé fausse ou numéro mal formé ; les clients voient « Le SMS n'a pas pu être envoyé » |
| `Base MySQL … verrouillée par un autre serveur : attente` | normal juste après une coupure brutale (75 s au plus) |
| `Un autre serveur Ticket Nde Biso utilise déjà la base` | un second serveur tourne sur la même base : arrêtez-le |

Appliquer une modification de `ticketndebiso.env` : **Projet → ticketndebiso → Action → Construire** (Build). Les conteneurs sont recréés avec la nouvelle configuration ; les données restent dans les dossiers du NAS.

## 7. Proxy inversé DSM : publier le site en HTTPS

Le proxy inversé reçoit les visiteurs en HTTPS sur le port 443 et les transmet à l'application, sur le port 3000 du NAS.

### 7.1 Créer la règle

1. **Panneau de configuration → Portail de connexion → Avancé → Proxy inversé** (Login Portal → Advanced → Reverse Proxy) → **Créer**.
2. Onglet **Général**, remplissez :

| Champ | Valeur |
| --- | --- |
| Nom du proxy inversé | `Ticket Nde Biso` |
| Source — Protocole | `HTTPS` |
| Source — Nom d'hôte | `billets.mondomaine.cd` (ou `ticketndebiso.synology.me`) |
| Source — Port | `443` |
| Activer HSTS | coché |
| Destination — Protocole | `HTTP` |
| Destination — Nom d'hôte | `localhost` |
| Destination — Port | `3000` |

3. Ne touchez pas aux onglets **En-tête personnalisé** et **Paramètres avancés** : les valeurs par défaut conviennent.
4. **Enregistrer**.

### 7.2 Associer le certificat

1. **Panneau de configuration → Sécurité → Certificat → Paramètres** (Settings).
2. Dans la liste des services, trouvez la ligne **Ticket Nde Biso** (le proxy inversé) et choisissez le certificat créé à la section 4.
3. **OK**.

### 7.3 Tester depuis l'extérieur

Sur un téléphone **en 4G** (Wi-Fi coupé, car beaucoup de box ne savent pas renvoyer le trafic vers l'intérieur), ouvrez `https://billets.mondomaine.cd` : la billetterie s'affiche avec le cadenas du navigateur. `https://billets.mondomaine.cd/api/health` doit répondre `{"ok":true}`.

| Symptôme | Cause probable |
| --- | --- |
| Page introuvable ou délai dépassé | port 443 non redirigé par la box, pare-feu DSM, ou pas d'IP publique |
| Avertissement de certificat | certificat non associé à la règle (7.2) ou nom d'hôte différent de celui du certificat |
| `502 Bad Gateway` | le conteneur `ticketndebiso-app` est arrêté ou redémarre : voir son journal (section 6) |
| Page de connexion DSM au lieu du site | le nom d'hôte de la règle ne correspond pas exactement à l'adresse tapée |

## 8. Premier démarrage, FlexPay et vérifications

### 8.1 Créer l'administrateur

1. Ouvrez `https://billets.mondomaine.cd/pro`.
2. Saisissez le `SETUP_CODE` de `ticketndebiso.env`, puis créez le compte administrateur.
3. Activez tout de suite la **double authentification** (menu de votre nom, en haut à droite).
4. Suivez ensuite le **Guide utilisateur** illustré : personnalisation, paramètres, comptes des organisateurs et des agents, premier événement.

![Écran d'installation : code d'installation et compte administrateur](images/guide/installation.jpg)

> Version 2.6.0 : l'écran d'installation demande en plus l'**équipe de validation des reversements** (Chef d'entreprise, Responsable commercial, Admin financier). La capture ci-dessus date d'une version antérieure. Détails : [VALIDATION-REVERSEMENTS.md](VALIDATION-REVERSEMENTS.md).

![Paramètres à régler au premier démarrage](images/guide/admin-parametres.jpg)

Les téléphones des agents utilisent la même adresse dans l'application Android : `https://billets.mondomaine.cd`.

### 8.2 Activer le paiement en ligne FlexPay

1. Dans l'espace marchand FlexPay, déclarez l'adresse de retour : `https://billets.mondomaine.cd/api/payments/flexpay/callback`.
2. Dans `ticketndebiso.env` (Text Editor) : `PAYMENT_PROVIDER=flexpay`, `FLEXPAY_ENV=live`, puis votre `FLEXPAY_MERCHANT` et votre `FLEXPAY_TOKEN`. Laissez les trois adresses `FLEXPAY_..._URL` vides sauf si FlexPay vous en donne d'autres.
3. **Container Manager → Projet → ticketndebiso → Action → Construire**.
4. Faites un achat réel de 1 $ avec votre propre numéro Mobile Money, puis scannez le billet reçu.

### 8.3 Liste de contrôle avant l'ouverture

- [ ] Le site s'ouvre en HTTPS depuis un téléphone en 4G, avec le cadenas.
- [ ] Le journal de `ticketndebiso-app` affiche `données : MySQL` et `mode EXPLOITATION`.
- [ ] La double authentification est active pour l'administrateur du site **et** pour celui de DSM.
- [ ] Aucun port autre que 80 et 443 n'est redirigé par la box.
- [ ] **Administration → Sauvegardes** : état « À jour » après un clic sur **Sauvegarder maintenant**.
- [ ] Hyper Backup est configuré et une première copie a réussi (section 9).
- [ ] L'achat réel de 1 $ est confirmé et le billet a été scanné.
- [ ] Un client test reçoit son code SMS **et** son lien e-mail ; le compte est débloqué après les deux.

![Vérification d'un compte organisateur : lien de confirmation par e-mail](images/guide/verification-organisateur.jpg)

## 9. Sauvegardes sur le NAS

Quatre protections se complètent ; les trois premières restent sur le NAS, la quatrième (Hyper Backup) envoie une copie ailleurs et c'est elle qui vous sauve si le NAS est volé ou détruit.

| Protection | Ce qu'elle copie | Où | Fréquence |
| --- | --- | --- | --- |
| Module Sauvegardes de l'application | toute la base (fichier `.json.gz.enc` chiffré par `TNB_DATA_KEY` et vérifié) | `deploy/synology/data/sauvegardes` | réglable dans **Administration → Sauvegardes** (24 h par défaut) |
| Archives des événements (v2.3.5) | événements terminés et soldés sortis de la base, chiffrés et anonymisés | `deploy/synology/data/sauvegardes/archives` | à chaque archivage (**Administration → Contrôle → Archives**) |
| Sauvegarde SQL (conteneur `ticketndebiso-backup`) | la base MySQL complète (`.sql.gz`) | `deploy/synology/sauvegardes-mysql` | chaque nuit à 3 h, 30 jours gardés |
| Instantanés Btrfs (Snapshot Replication) | tout le dossier partagé `docker` | sur le volume | toutes les heures, par exemple |
| Hyper Backup | les deux dossiers de sauvegardes et la configuration | disque USB, autre NAS, Synology C2 ou cloud | chaque nuit à 4 h |

![Administration → Sauvegardes : état, planification, emplacement](images/guide/admin-sauvegardes.jpg)

### 9.1 Hyper Backup (indispensable)

1. **Hyper Backup → + → Tâche de sauvegarde de données** (Data backup task).
2. Destination : **Dossier local et USB** (disque USB branché au NAS), **NAS Synology distant**, **Synology C2 Storage** ou un service cloud (Google Drive, OneDrive…).
3. Dossiers : dépliez `docker/ticketndebiso/deploy/synology` et cochez `data` (archives comprises), `sauvegardes-mysql` et le fichier `ticketndebiso.env`. Laissez `mysql` décoché : ce sont les fichiers de la base en cours d'utilisation, déjà couverts proprement par `sauvegardes-mysql`.
4. Planification : tous les jours à **04:00**. Rotation : activez-la, par exemple **30 versions**.
5. Activez le **chiffrement côté client** si la destination est un cloud, et gardez la clé de chiffrement en lieu sûr.
6. Lancez une première sauvegarde avec **Sauvegarder maintenant** et vérifiez qu'elle se termine en **Réussi**.

### 9.2 Instantanés (recommandé)

Installez **Snapshot Replication** depuis le Centre de paquets → **Instantanés** → dossier partagé `docker` → **Paramètres** → planification toutes les heures, conservation 48 instantanés. En cas d'erreur de manipulation sur les fichiers, vous revenez à l'heure précédente en quelques clics.

### 9.3 Restaurer

**Cas courant (erreur de manipulation dans l'application)** : **Administration → Sauvegardes → Restaurer** sur la sauvegarde voulue (voir le Manuel utilisateur, section 9.5). Aucune manipulation sur le NAS.

**Restaurer la base MySQL depuis une sauvegarde SQL** :

1. **Container Manager → Conteneur** : arrêtez `ticketndebiso-app` (**Action → Arrêter**).
2. Ouvrez `ticketndebiso-backup` → onglet **Terminal** (ou **Action → Ouvrir le terminal**) → **Créer** → choisissez `sh`.
3. Tapez, en remplaçant le nom du fichier par celui voulu (liste : `ls /sauvegardes`) :

```bash
gunzip -c /sauvegardes/ticketndebiso-20261201-0300.sql.gz | MYSQL_PWD="$MYSQL_ROOT_PASSWORD" mysql -h mysql -uroot "$MYSQL_DATABASE"
```

4. Redémarrez `ticketndebiso-app` (**Action → Démarrer**).

**Le NAS est perdu** : sur un nouveau NAS (ou un serveur), réinstallez en suivant ce guide, remettez le fichier `ticketndebiso.env` d'Hyper Backup, démarrez, puis importez la dernière sauvegarde de l'application (**Administration → Sauvegardes → Importer**) ou la dernière sauvegarde SQL comme ci-dessus.

## 10. Mises à jour, sécurité et dépannage

### 10.1 Mettre à jour Ticket Nde Biso

1. Dans le site : **Administration → Sauvegardes → Sauvegarder maintenant** (commentaire « avant mise à jour »).
2. File Station → `docker` → chargez le nouveau **Source code (zip)**, extrayez-le, puis copiez son contenu **par-dessus** le dossier `ticketndebiso` en remplaçant les fichiers existants. Votre `ticketndebiso.env` et vos dossiers `data`, `mysql`, `sauvegardes-mysql` ne sont pas dans le zip : ils sont conservés.
3. **Container Manager → Projet → ticketndebiso → Action → Construire**. Le site est indisponible une à deux minutes.
4. Vérifiez le journal de `ticketndebiso-app` et ouvrez le site.

Retour en arrière : ré-extrayez l'ancien zip de la même façon, puis **Construire**.

### 10.2 Garder le NAS sûr

- **Panneau de configuration → Mise à jour et restauration → Paramètres de mise à jour** : installez automatiquement les **mises à jour importantes** de DSM.
- **Centre de paquets** : gardez Container Manager à jour.
- **Security Advisor** (Conseiller en sécurité) : lancez une analyse une fois par mois et corrigez les points signalés.
- **Panneau de configuration → Notification** : renseignez un e-mail pour être prévenu d'un disque défectueux, d'un échec d'Hyper Backup ou d'une tentative de connexion bloquée.
- Branchez le NAS sur un **onduleur** : une coupure de courant pendant une écriture peut abîmer la base.

### 10.3 Dépannage

| Symptôme | Que vérifier |
| --- | --- |
| Le site marche en 4G mais pas depuis le Wi-Fi du bureau | la box ne gère pas le « NAT loopback » : au bureau, utilisez la 4G, ou ajoutez dans la box (DNS local) le nom du site vers `192.168.1.50` |
| La construction s'arrête sur `npm` ou `pull` | le NAS n'accède pas à Internet ou la connexion a coupé : relancez **Action → Construire** |
| `ticketndebiso-app` redémarre en boucle | ouvrez son **Journal** : la première ligne d'erreur dit quoi corriger (section 6) |
| Le certificat n'est pas renouvelé | le port 80 doit rester redirigé vers le NAS en permanence |
| Les paiements restent « en attente » | adresse de retour FlexPay (section 8.2), et `PUBLIC_URL` identique à l'adresse du site |
| « Sauvegarde en retard » dans l'application | espace disque : **Gestionnaire de stockage** ; droits du dossier `data` |
| Téléphone de double authentification perdu, sans autre administrateur | **Conteneur → ticketndebiso-app** (en marche) **→ Terminal → Créer** (`sh`), tapez `node server/index.mjs --reset-2fa IDENTIFIANT` : la demande est enregistrée. **Redémarrez** ensuite le conteneur (**Action → Redémarrer**) : elle est appliquée au démarrage ; reconnectez-vous avec le mot de passe seul |
| Mot de passe oublié du seul administrateur | Comme ci-dessus, avec `node server/index.mjs --reset-password IDENTIFIANT` : notez le mot de passe provisoire affiché, **redémarrez** le conteneur, puis connectez-vous et choisissez un nouveau mot de passe |
| Ventes refusées avec « base de données indisponible » | MySQL est arrêté : redémarrez `ticketndebiso-mysql`, tout reprend seul ; les portiques continuent hors ligne |
| La mémoire du NAS monte | **Administration → Contrôle → Archives** : archivez les événements terminés et soldés |

Les autres questions d'utilisation (ventes, portique, reversements) sont traitées dans le **Manuel utilisateur**.
