# Déploiement client-serveur de Ticket Nde Biso

> **3.10.92** : pour choisir entre les six méthodes de mise en production (localhost, Synology, PostgreSQL, MySQL, Railway, VPS) et suivre la procédure de chacune, voir [MISE-EN-PRODUCTION-3.10.92.md](MISE-EN-PRODUCTION-3.10.92.md). Ce guide reste la référence détaillée des routes A, B et C. Pour l'installation pas à pas du serveur et de l'application Android, voir [INSTALLATION-3.10.92.md](INSTALLATION-3.10.92.md).

Ce guide installe Ticket Nde Biso de bout en bout :

- le **serveur**, qui garde toutes les données ;
- la **billetterie en ligne**, où les clients créent leur compte, achètent et paient (FlexPay : Mobile Money ou carte) ;
- les **postes web** des guichets, des organisateurs et de l'administrateur ;
- l'**application Android « Ticket Nde Biso (agents) »** des agents de contrôle (portiques, quais).

---

## 1. Comment ça fonctionne

```
   Clients (Internet)                                        FlexPay
   https://billets.…/  ── achat, paiement ──┐       ┌── Mobile Money / carte
   « Mes billets » (QR)                     │       │   (confirmations vérifiées)
                    ┌───────────────────────▼───────▼──────────┐
                    │  SERVEUR Ticket Nde Biso (un seul)              │
                    │  Node.js · port 3000 · data/kolapass.json│
                    │  (+ Caddy en HTTPS sur 443, conseillé)   │
                    └───────────────▲──────────────────────────┘
                                    │  HTTPS (ou HTTP sur le réseau local)
          ┌─────────────────────────┼─────────────────────────────┐
          │                         │                             │
  Navigateur  …/pro          Navigateur  …/pro           Téléphones Android
  Guichet / organisateur     Administrateur              « Ticket Nde Biso (agents) »
  vente, plages, ventes      comptes, clients,           agents : scan des QR
  en ligne, reversements     paramètres, sauvegardes     (fonctionne aussi hors ligne)
```

- **Deux entrées sur le même site** : la page d'accueil `https://billets.mondomaine.cd/` est la **billetterie publique** (clients) ; le personnel se connecte sur `https://billets.mondomaine.cd/pro`.

- **Un seul serveur fait foi.** Un billet ne peut entrer qu'une fois, quel que soit le nombre de portes ou de téléphones.
- **Les postes ne stockent rien d'important.** Seule exception : la file des scans faits hors connexion, envoyée dès que le réseau revient.
- **Aucune base de données à installer.** Les données tiennent dans `data/kolapass.json` et son journal `data/kolapass.journal` (modifications des dernières minutes, repliées dans `kolapass.json` toutes les 10 minutes et à l'arrêt). Chaque opération est enregistrée sur le disque **avant** d'être confirmée : une coupure de courant ne fait rien perdre. Le serveur garde aussi une copie par jour dans `data/sauvegardes/` (les 14 dernières).

---

## 2. Choisir où installer le serveur

| Situation | Solution | HTTPS | Accès depuis Internet |
|---|---|---|---|
| Essai rapide, un seul site, réseau Wi-Fi local | **A. PC Windows / Linux** | non | non |
| Bureau équipé d'un NAS Synology | **B. Synology (Docker)** | oui, via le proxy inversé du NAS | possible |
| Plusieurs sites (port, guichets en ville), vente en ligne | **C. Serveur VPS Linux + Caddy** (conseillé) | oui, automatique | oui |

Côté matériel :

- **Machine** : 1 cœur, 1 Go de RAM et 2 Go de disque suffisent pour des dizaines de milliers de billets.
- **Réseau** : il faut une adresse **fixe**, c'est-à-dire une IP fixe sur le réseau local ou un nom de domaine. Les téléphones et les postes s'y connectent.

---

## 3. Installer le serveur

### A. PC Windows ou Linux (réseau local)

> **Le plus simple :** téléchargez `TicketNdeBiso-serveur-vX.Y.Z.zip` dans les [Releases](https://github.com/kams77/KolaPos/releases), décompressez-le (par exemple dans `C:\Ticket Nde Biso`), installez Node.js 20+ et double-cliquez sur **`demarrer-windows.bat`**. Il n'y a ni `npm install` ni compilation. Passez ensuite directement à l'étape 5 ci-dessous.
>
> Les étapes 1 à 4 servent à installer **depuis les sources** (développeurs).

1. Installez **Node.js 20 ou plus récent** (<https://nodejs.org>, version LTS).
2. Récupérez le projet : `git clone https://github.com/kams77/KolaPos.git`. Vous pouvez aussi télécharger le ZIP depuis GitHub.
3. Ouvrez un terminal dans le dossier du projet, puis :

   ```bash
   npm install
   npm run build
   ```

4. Démarrez le serveur avec votre propre code d'installation :
   - Windows (PowerShell) :

     ```powershell
     $env:SETUP_CODE="mon-code-secret"; npm start
     ```

   - Linux :

     ```bash
     SETUP_CODE=mon-code-secret npm start
     ```

5. Donnez au PC une **IP fixe**. Dans la box ou le routeur, cherchez « réservation DHCP » et fixez par exemple `192.168.1.20`.
6. Ouvrez le **port 3000** dans le pare-feu.
   - Windows : *Pare-feu Windows Defender → Paramètres avancés → Règles de trafic entrant → Nouvelle règle → Port TCP 3000*.
7. Les autres appareils du Wi-Fi ouvrent `http://192.168.1.20:3000`.

> Pour que le serveur démarre tout seul avec Windows, deux possibilités :
>
> - le **Planificateur de tâches** : déclencheur « Au démarrage », action `npm start` dans le dossier du projet ;
> - **NSSM** (<https://nssm.cc>), qui le transforme en service.

### B. Synology (Container Manager)

Guide complet pas à pas, pour un DS923+ sous DSM 7.4 (production, HTTPS, MySQL, sauvegardes, Hyper Backup) : **[DEPLOIEMENT-SYNOLOGY.md](DEPLOIEMENT-SYNOLOGY.md)**.

Le projet à importer dans Container Manager est `deploy/synology/docker-compose.yml`, et sa configuration `deploy/synology/ticketndebiso.env`.

### C. Serveur Linux / VPS avec HTTPS automatique (conseillé en production)

Il faut :

- un VPS sous Ubuntu 22.04 ou plus récent ;
- un **nom de domaine** (par exemple `billets.mondomaine.cd`) avec un enregistrement DNS **A** qui pointe vers l'IP du VPS.

```bash
# 1. Docker
curl -fsSL https://get.docker.com | sh

# 2. Le projet
git clone https://github.com/kams77/KolaPos.git kolapass
cd kolapass/deploy
cp .env.example .env
nano .env            # DOMAINE, EMAIL, SETUP_CODE

# 3. Pare-feu : seuls SSH, HTTP et HTTPS sont ouverts
ufw allow OpenSSH && ufw allow 80/tcp && ufw allow 443/tcp && ufw enable

# 4. Démarrage (Ticket Nde Biso + Caddy, certificat Let's Encrypt obtenu tout seul)
docker compose -f docker-compose.https.yml up -d --build
docker compose -f docker-compose.https.yml logs -f      # Ctrl+C pour quitter
```

Le site répond sur `https://billets.mondomaine.cd`. Le port 3000 n'est **pas** exposé : seul Caddy reçoit le trafic. Les données sont dans `kolapass/deploy/data/`.

> **Serveur au bureau plutôt que VPS ?** Le même `docker-compose.https.yml` fonctionne. Il faut alors :
>
> - rediriger les ports 80 et 443 de la box vers le serveur ;
> - utiliser un nom DDNS (DuckDNS, No-IP…) si l'IP publique change.

### Variables de configuration

| Variable | Rôle | Valeur conseillée |
|---|---|---|
| `SETUP_CODE` | Code demandé **une seule fois**, à la création du compte administrateur | un code à vous, au moins 8 caractères |
| `PORT` | Port HTTP du serveur | `3000` |
| `DATA_DIR` | Dossier des données | `./data` (`/data` dans Docker) |
| `COOKIE_SECURE` | Cookie de session réservé au HTTPS | `true` dès que le site est en HTTPS |
| `TRUST_PROXY` | Lire la vraie IP des clients derrière Caddy, le Synology ou Nginx | `true` seulement derrière un proxy |
| `PAYMENT_PROVIDER` | Paiement en ligne : `simulation` (défaut, phase de test), `flexpay` (réel) ou `off` (vente en ligne fermée) | `flexpay` en exploitation |
| `PUBLIC_URL` | Adresse publique du site, utilisée pour les retours FlexPay | `https://billets.mondomaine.cd` |
| `FLEXPAY_MERCHANT`, `FLEXPAY_TOKEN` | Code marchand et jeton d'API fournis par FlexPay | secrets : jamais dans Git |
| `FLEXPAY_ENV` | `sandbox` (tests FlexPay) ou `live` (argent réel) | `live` en exploitation |
| `FLEXPAY_API_URL`, `FLEXPAY_CHECK_URL` | Adresses de l'API FlexPay, si elles diffèrent des valeurs par défaut | voir section 6 |

---

## 4. Premier démarrage (administrateur)

1. Ouvrez l'adresse du serveur et créez le **compte administrateur** avec le `SETUP_CODE`. Ensuite, le personnel se connecte toujours sur **`/pro`** (lien « Espace professionnel » en bas de la billetterie).
2. Remplissez **Administration → Paramètres** :
   - nom de l'organisation (affiché dans l'appli Android) ;
   - taux du jour et commission ;
   - **portiques**, par exemple `Quai 1`, `Quai 2`, `Porte A`. L'appli Android les propose dans sa liste.
3. Dans **Administration → Comptes**, créez :
   - les organisateurs ou guichetiers (rôle *Organisateur*) ;
   - **un compte par agent de contrôle** (rôle *Agent*).

   Notez le **mot de passe provisoire** de chaque compte : il ne s'affiche qu'une fois.
4. Remettez à chaque agent :
   - l'**adresse du serveur** ;
   - son **identifiant** et son mot de passe provisoire.

   À sa première connexion, l'agent choisit son propre mot de passe : au moins 10 caractères, avec des lettres et des chiffres.

---

## 5. Postes web (guichets, organisateurs, administration)

- **Navigateur** : Chrome, Edge ou Firefox récent, sur PC, tablette ou téléphone.
- **Raccourci** : ajoutez l'adresse du serveur aux favoris ou à l'écran d'accueil. Chrome : *⋮ → Ajouter à l'écran d'accueil*.
- **Imprimante de billets** : n'importe quelle imprimante reconnue par le système. Les billets s'impriment depuis la fiche du billet ou depuis une plage.
- **Envoi du billet au client** : depuis la fiche du billet, par **WhatsApp, SMS ou e-mail**. Le client reçoit un lien `https://…/billet?c=…&s=…` qui affiche son QR code. Le lien est signé : il ne peut pas être deviné.
- **Session** : chaque poste a la sienne. Un compte désactivé est déconnecté partout.

---

## 6. Billetterie en ligne (clients) et paiement FlexPay

### Ce que voit et fait le client

1. Il ouvre `https://billets.mondomaine.cd/` : liste des **événements en vente** (date, lieu, organisateur, prix à partir de…), recherche et filtre par catégorie.
2. Il ouvre un événement : **présentation**, catégories (Standard, VIP, VVIP) avec **prix en $ et en FC** et **places restantes**.
3. Il clique sur **Choisir** : s'il n'a pas de compte, il le crée (nom, **téléphone** — qui sert d'identifiant —, e-mail facultatif, mot de passe).
4. **Billets** : nombre (1 à 10) et **nom sur chaque billet**, code promo éventuel.
5. **Paiement** : en **dollars ou en francs**, par **Mobile Money** (M-Pesa, Orange Money, Airtel Money : il reçoit une demande à valider avec son code secret) ou par **carte** (page sécurisée FlexPay).
6. **Confirmation** : dès que FlexPay confirme, les billets sont émis avec leur **QR code**. Il les retrouve dans **« Mes billets »** (ouvrir, agrandir le QR, envoyer par WhatsApp à chaque invité) et suit ses achats dans **« Mes commandes »**.

Règles appliquées par le serveur :

- Pendant le paiement, les places sont **réservées 15 minutes** (20 pour la carte). Sans paiement, la commande **expire** et les places sont libérées. Le guichet ne peut pas vendre une place réservée.
- **Un billet n'est émis que lorsque le serveur a lui-même interrogé FlexPay** et vérifié la référence, le montant et la devise. Un « retour » envoyé au site ne suffit jamais.
- Limites anti-accaparement : 3 paiements en cours et 10 billets en attente par client, 20 billets par client et par événement, 10 commandes par heure, 5 inscriptions par heure et par connexion.
- Si un paiement arrive alors que la catégorie est devenue complète, la commande passe en **« À rembourser »** (alerte rouge dans « Ventes en ligne »).
- Les **codes promo** ne sont valables en ligne que si la case **« en ligne »** est cochée (Administration → Paramètres).

### Ce que fait le personnel

- **Organisateur** : à la création d'un événement, rédigez la **présentation** et laissez cochée **« Mettre en vente en ligne »**. Sur chaque carte d'événement, le bouton **« En vente en ligne — fermer »** ouvre ou ferme la vente sur le site.
- Onglet **« Ventes en ligne »** (organisateur et administrateur) : commandes payées, montant encaissé, commandes en attente / échouées / expirées, alerte « à rembourser », recherche par référence, nom ou téléphone, et bouton **« Vérifier le paiement »** (paiement confirmé tardivement par le client).
- **Administration → Clients inscrits en ligne** : recherche, désactivation d'un compte abusif, **mot de passe provisoire** pour un client qui l'a oublié.
- Les billets vendus en ligne apparaissent dans **Billets** et au **portique** comme les autres.
- **Reversements** : l'organisateur ne peut demander que l'argent **encaissé par la plateforme** pour son événement. Ce sont les ventes en ligne réelles et les ventes faites par un administrateur, net de la commission et des reversements déjà demandés. Ses propres ventes en espèces et les plages remises aux revendeurs ne passent pas par la plateforme. Le solde reversable s'affiche sur le bouton « Reversement » de chaque événement.

### Phase de test : mode simulation (par défaut)

Sans configuration FlexPay, le site est en **MODE TEST** : l'écran de paiement l'annonce (« MODE TEST : aucun argent réel n'est débité »), et le client choisit lui-même « paiement réussi » ou « refus ». Aucun argent n'est encaissé. Ces billets portent la mention **TEST**, ne comptent pas dans les reversements et **sont refusés au portique dès que le paiement réel est activé**.

### Passer au paiement réel avec FlexPay

1. Ouvrez un **compte marchand FlexPay** (<https://flexpay.cd>) et demandez :
   - votre **code marchand** et votre **jeton d'API** (sandbox puis production) ;
   - les **adresses de l'API** de paiement Mobile Money, de vérification (`check`) et de paiement par carte, pour la sandbox et pour la production.
2. Donnez à FlexPay l'adresse de retour (« callback ») : `https://billets.mondomaine.cd/api/payments/flexpay/callback`.
3. Dans `deploy/.env` (VPS) ou dans `docker-compose.yml` (Synology), ajoutez :

   ```bash
   PAYMENT_PROVIDER=flexpay
   FLEXPAY_ENV=sandbox            # puis live
   FLEXPAY_MERCHANT=VOTRE_CODE
   FLEXPAY_TOKEN=VOTRE_JETON
   PUBLIC_URL=https://billets.mondomaine.cd
   # Seulement si FlexPay vous donne d'autres adresses que les valeurs par défaut :
   # FLEXPAY_API_URL=https://backend.flexpay.cd/api/rest/v1
   # FLEXPAY_CHECK_URL=https://backend.flexpay.cd/api/rest/v1
   ```

   Redémarrez (`docker compose … up -d`). Le journal du serveur affiche la passerelle active, ou ce qu'il manque.
4. **Essais en sandbox** : un achat Mobile Money réussi, un refusé, un abandonné (expiration), un paiement par carte. Vérifiez à chaque fois l'onglet « Ventes en ligne ». Les adresses par défaut sont celles connues publiquement : **si un essai échoue, comparez-les avec celles de votre contrat FlexPay**.
5. Passez en **`FLEXPAY_ENV=live`**, refaites **un vrai achat de 1 $** et scannez le billet au portique.

### Fermer la vente en ligne

`PAYMENT_PROVIDER=off` : la billetterie reste visible mais les achats sont fermés (message « vente en ligne momentanément fermée »). Pour un seul événement, utilisez le bouton de sa carte.

---

## 7. Application Android « Ticket Nde Biso (agents) » (agents)

### Récupérer l'APK

Chaque modification du dossier `android/` déclenche GitHub Actions, qui compile l'application et publie l'APK. Pour la récupérer :

- ouvrez <https://github.com/kams77/KolaPos/releases> ;
- téléchargez le fichier `TicketNdeBiso-Scan-1.0.X.apk` de la version la plus récente.

L'application fonctionne sur **Android 7.0 ou plus récent**. Elle n'a pas besoin de Google Play : le lecteur de QR est intégré.

### Installer sur chaque téléphone

1. Ouvrez le lien de l'APK **sur le téléphone**. Vous pouvez aussi le copier par câble USB ou l'envoyer par WhatsApp.
2. Android demande d'autoriser l'installation depuis cette source (Chrome, Fichiers…) : acceptez.
3. Ouvrez **Ticket Nde Biso (agents)** et autorisez la **caméra**.

### Configurer (une fois par téléphone)

| Champ | Exemple |
|---|---|
| Adresse du serveur | `https://billets.mondomaine.cd`, ou `http://192.168.1.20:3000` sur le réseau local |
| Identifiant | `agentq1` |
| Mot de passe | le mot de passe provisoire, puis le mot de passe choisi |

Choisissez ensuite l'**événement** (ou « Tous les événements ») et la **porte** : ce choix reste mémorisé.

### Utilisation au portique

| Écran | Signification | Que faire |
|---|---|---|
| **Vert « ENTRÉE OK »** + bip court | Billet valide, entrée enregistrée | Laisser passer |
| **Orange « DÉJÀ ENTRÉ »** + double vibration | Billet déjà scanné, avec l'heure et la porte du 1er passage | Refuser, appeler le superviseur |
| **Rouge « BILLET INVALIDE / BLOQUÉ / AUTRE ÉVÉNEMENT »** | Faux billet, billet annulé ou mauvais événement | Refuser |

Autres commandes :

- **Saisir un code** : pour un QR abîmé, tapez le code imprimé (`E01-XXXXXXXXXX`).
- **Lampe** : pour les quais mal éclairés.
- **Synchro** : force l'envoi des scans en attente.
- Touchez l'écran de résultat pour scanner le billet suivant.

### Sans réseau (mode hors ligne)

- Toutes les 15 secondes, l'appli télécharge la liste des billets des événements en cours. Elle ne contient ni téléphone ni montant.
- Si le réseau tombe, la ligne d'état passe à **« HORS LIGNE »**. L'appli continue de contrôler avec cette liste et refuse un billet déjà scanné **sur ce téléphone**.
- Les entrées sont mises en file (« N en attente d'envoi ») et envoyées automatiquement au retour du réseau.
- Si deux téléphones hors ligne ont laissé entrer le même billet, le serveur garde le premier passage et signale l'autre dans le **journal des scans**.

> Conseil : avant l'ouverture des portes, vérifiez que chaque téléphone affiche **« ● En ligne »**, ce qui garantit une liste à jour.

### Mettre à jour l'application

Installez le nouvel APK par-dessus l'ancien.

- **Avec une clé de signature** enregistrée sur GitHub (voir ci-dessous), la mise à jour garde les réglages.
- **Sans clé**, chaque version est signée avec une clé de test différente. Il faut alors **désinstaller** l'ancienne version avant d'installer la nouvelle.

#### Clé de signature stable (à faire une fois)

1. Créez une clé sur un PC qui a Java installé (`keytool` est fourni avec Java) :

   ```bash
   keytool -genkeypair -keystore kolapass-release.jks -alias kolapass -keyalg RSA -keysize 2048 -validity 10000
   ```

   Gardez ce fichier et son mot de passe en lieu sûr. Perdre la clé oblige à réinstaller l'application sur tous les téléphones.
2. Encodez le fichier en base64 :
   - Linux / macOS : `base64 -w0 kolapass-release.jks`
   - Windows PowerShell : `[Convert]::ToBase64String([IO.File]::ReadAllBytes("kolapass-release.jks"))`
3. Sur GitHub, ouvrez *Settings → Secrets and variables → Actions → New repository secret* et créez :
   - `KEYSTORE_BASE64` : le texte base64 ;
   - `KEYSTORE_PASSWORD` : le mot de passe de la clé ;
   - `KEY_ALIAS` : `kolapass` (facultatif, c'est la valeur par défaut).
4. Relancez la compilation : *Actions → Android (Ticket Nde Biso (agents)) → Run workflow*. Vous pouvez aussi pousser une modification.

### Compiler soi-même (facultatif)

Il faut Android Studio, ou le JDK 17 avec le SDK Android :

```bash
cd android
./gradlew assembleRelease
# APK : android/app/build/outputs/apk/release/app-release.apk
```

---

## 8. Sauvegardes et restauration

| Quoi | Où | Fréquence |
|---|---|---|
| Copie automatique | `data/sauvegardes/kolapass-AAAA-MM-JJ.json` (14 jours) | chaque jour |
| Copie manuelle | **Administration → Télécharger une sauvegarde** | avant chaque événement important |
| Copie hors du serveur | `deploy/sauvegarde.sh /mnt/disque-externe/kolapass` (dans `cron`) | toutes les heures, par exemple |

Exemple de ligne `cron` (`crontab -e`) :

```cron
0 * * * * /home/ubuntu/kolapass/deploy/sauvegarde.sh /mnt/sauvegardes/kolapass
```

Pour **restaurer** : **Administration → Restaurer…**, puis choisissez le fichier `.json`. **Toutes** les données actuelles sont remplacées et tout le monde est déconnecté.

Si le serveur ne démarre plus :

1. arrêtez-le ;
2. lisez son message : il indique ce qui ne va pas (fichier illisible, journal endommagé, fichier absent alors que des sauvegardes existent) ;
3. remplacez `data/kolapass.json` par la copie voulue. Pour revenir **à cet état-là**, mettez aussi le `kolapass.journal` de la même copie (copie faite par `sauvegarde.sh`), ou **supprimez** `data/kolapass.journal` (copie du jour de `data/sauvegardes/`, qui est complète). Sinon, le journal actuel serait rejoué par-dessus ;
4. redémarrez.

---

## 9. Mettre à jour le serveur

```bash
cd kolapass
git pull
# Docker (Synology / VPS) :
cd deploy && docker compose -f docker-compose.https.yml up -d --build
# PC sans Docker :
npm install && npm run build && npm start
```

Les données (`data/`) sont conservées. Faites une **sauvegarde manuelle** avant chaque mise à jour.

### Mise à jour sûre avec retour arrière (installation Docker de production, 2.13.0)

```bash
cd deploy
bash mettre-a-jour.sh            # ou : bash mettre-a-jour.sh v3.0.0
```

Le script enchaîne : contrôle de la configuration (`preflight`) → **sauvegarde de la base** (arrêt si elle est vide) → mise de côté de l'image actuelle (`ticketndebiso:avant-maj`) → récupération du code → construction et redémarrage → attente de la santé (2 minutes) → **contrôle du site** → en cas d'échec, **retour automatique** à l'ancienne image. Rien n'est supprimé.

### Contrôler un site après chaque déploiement

```bash
bash deploy/verifier-deploiement.sh https://billets.mondomaine.cd
```

19 contrôles sans aucun secret ni compte : santé, HTTPS et HSTS, redirection http vers https, en-têtes de sécurité, CSP sans eval, page « Invitations » publique, paiement disponible, liens inconnus (404), création sans en-tête anti-CSRF (403), lien personnel invalide (401), administration fermée, pièces d'identité jamais publiques, rappel FlexPay sans jeton sans effet, fichiers sensibles non exposés, installation fermée. Code de sortie 0 = conforme. Pour un essai sur la machine : `... http://127.0.0.1:3000 --local`.

### Réglages des invitations numériques

| Variable | Rôle |
| --- | --- |
| `PUBLIC_URL` | adresse **publique en https** : les liens envoyés par SMS aux invités et aux organisateurs sans compte en sont construits |
| `SMS_PROVIDER` (+ `AT_*` ou `SMS_WEBHOOK_*`) | **indispensable** : sans SMS, ni invitation ni lien de confirmation ne partent |
| `GOOGLE_CLIENT_ID` | facultatif : « Continuer avec Google » (forme `xxxx.apps.googleusercontent.com`) |

`npm run preflight` vérifie ces trois points (avertissements).

---

## 10. Dépannage

| Symptôme | Cause probable | Solution |
|---|---|---|
| Android : « Serveur injoignable » | Mauvaise adresse, téléphone sur un autre réseau, pare-feu | Ouvrez l'adresse dans Chrome sur le téléphone : la page de connexion doit s'afficher. Vérifiez le port 3000 ou 443. |
| Android : « Redirection : vérifiez l'adresse » | `http://` saisi alors que le site est en HTTPS | Saisissez `https://…` |
| « Réponse inattendue : est-ce bien un serveur Ticket Nde Biso ? » | Adresse d'une autre page, ou portail Wi-Fi captif | Corrigez l'adresse, connectez-vous au Wi-Fi |
| « Compte bloqué » | 5 mots de passe erronés | Attendez 15 minutes, ou faites débloquer le compte dans **Administration → Comptes** |
| « Session expirée » | Compte désactivé, mot de passe réinitialisé ou session de plus de 24 h | Reconnectez-vous |
| Le QR ne se lit pas | Écran du client trop sombre, reflet, QR abîmé | Faites monter la luminosité, allumez la lampe, ou utilisez **Saisir un code** |
| La caméra ne marche pas dans le **navigateur** | Le site n'est pas en HTTPS | Utilisez l'appli Android (elle marche aussi en HTTP), ou passez le site en HTTPS |
| « HORS LIGNE » en permanence | Réseau absent sur le quai | Continuez : les scans partent au retour du réseau. Gardez le même téléphone jusqu'à la synchronisation. |
| Certificat HTTPS absent (Caddy) | DNS pas encore propagé, ports 80/443 fermés | `docker compose -f docker-compose.https.yml logs caddy`, puis vérifiez le DNS et le pare-feu |
| Le serveur ne démarre pas : « SETUP_CODE contient encore la valeur d'exemple » | `CHANGEZ_MOI` laissé tel quel | Mettez votre propre code |
| Client : « Paiement en ligne momentanément indisponible » | FlexPay mal configuré, ou `PAYMENT_PROVIDER=off` | Lisez le journal du serveur au démarrage (variable manquante) |
| Client : « Demande de paiement refusée par la passerelle » | Numéro invalide, solde insuffisant, opérateur indisponible | Réessayer avec un autre numéro ou par carte |
| Commande payée par le client mais restée « en attente » | Retour FlexPay perdu | « Ventes en ligne » → **Vérifier le paiement** ; sinon, contrôlez la référence `CMD-…` dans l'espace marchand FlexPay |
| Client qui a oublié son mot de passe | — | Administration → Clients → **Réinitialiser** : communiquez-lui le mot de passe provisoire |

Journaux du serveur :

- Docker : `docker logs kolapass` ;
- PC : la fenêtre du terminal.

---

## 11. Liste de contrôle avant la mise en service

- [ ] Le site est en **HTTPS**, avec `COOKIE_SECURE=true` et `TRUST_PROXY=true` derrière un proxy.
- [ ] Le `SETUP_CODE` est personnel, et le compte administrateur est créé avec un mot de passe solide.
- [ ] Chaque agent a **son propre compte**, et les comptes inutiles sont désactivés.
- [ ] Les portiques sont configurés, l'appli est installée et connectée sur chaque téléphone, et chacun affiche « ● En ligne ».
- [ ] Un essai complet est fait : vente, envoi WhatsApp, scan vert, 2ᵉ scan orange, faux code rouge, scan hors ligne puis synchronisation.
- [ ] Une sauvegarde automatique hors serveur est en place, et une **restauration a été essayée** au moins une fois.
- [ ] L'APK est signé avec la clé stable (secret `KEYSTORE_BASE64`).
- [ ] Vente en ligne : `PAYMENT_PROVIDER=flexpay`, `FLEXPAY_ENV=live`, `PUBLIC_URL` correct, adresse de retour déclarée chez FlexPay, **un vrai achat de 1 $** réussi puis scanné. L’écran de paiement n’affiche plus « MODE TEST ».
- [ ] Chaque événement en vente a sa présentation, ses prix et ses jauges vérifiés ; les codes promo « en ligne » sont voulus.

## 10. Ouvrir au public à petite échelle (version 3.0.0)

Avant le lancement général, faites un test limité : un événement, quelques dizaines de personnes, de petits montants. La procédure complète (prérequis, pas à pas, scénarios réels, retour arrière, critères go / no-go) est dans **[TEST-LIMITE-3.10.92.md](TEST-LIMITE-3.10.92.md)**. Côté Android : installez l'APK 3.0.0 sur les téléphones des agents, qui comprend les invitations (« INVITATION OK », « TROP TÔT », « INVITATION EXPIRÉE »).
