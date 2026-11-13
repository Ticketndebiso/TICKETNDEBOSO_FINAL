# Exécuter Ticket Nde Biso en local (version de test 2.3.1)

Ce guide installe Ticket Nde Biso sur **votre ordinateur** (Windows, macOS ou Linux) pour le tester, seul ou avec des téléphones branchés sur le même Wi-Fi. Comptez 10 minutes.

> **3.10.92** : ce guide a été écrit pour la 2.3.1. Pour installer la version 3.10.92 (paquet, code source, Docker, XAMPP, premier démarrage avec l'équipe de validation, application Android), suivez [INSTALLATION-3.10.92.md](INSTALLATION-3.10.92.md) ; pour comprendre la plateforme, [DOCUMENTATION-PLATEFORME-3.10.92.md](DOCUMENTATION-PLATEFORME-3.10.92.md).

> En local, la vente en ligne fonctionne en **MODE TEST** : les paiements sont simulés, aucun argent n'est débité. L'écran de paiement le rappelle, et les billets portent la mention « TEST ».

---

## 1. Ce qu'il faut

| Élément | Détail |
|---|---|
| **Node.js 20 ou plus récent** | <https://nodejs.org>, version « LTS » (22 conseillée). Vérifiez dans un terminal : `node --version` |
| Un navigateur récent | Chrome, Edge ou Firefox |
| Facultatif : un téléphone Android | pour l'application des agents (portique), sur le même Wi-Fi que l'ordinateur |

---

## 2. Option A (la plus simple) : le paquet « prêt à lancer »

1. Ouvrez <https://github.com/kams77/KolaPos/releases> et téléchargez, dans la version **Ticket Nde Biso v2.3.1** :
   - `TicketNdeBiso-serveur-v2.3.1.zip` (le serveur, application déjà compilée) ;
   - `TicketNdeBiso-Scan-….apk` (l'application Android des agents, facultative).

   Prenez bien le fichier `TicketNdeBiso-serveur-…zip`, **pas** « Source code (zip) ».
2. Décompressez le dossier où vous voulez, par exemple `C:\TicketNdeBiso` ou `~/TicketNdeBiso`.
3. Lancez le serveur :
   - **Windows** : double-cliquez sur `demarrer-windows.bat` ;
   - **macOS / Linux** : ouvrez un terminal dans le dossier, puis `./demarrer.sh`.
4. Au premier démarrage, le script demande un **code d'installation** : tapez un code de votre choix (par exemple `essai-ticket-2026`) et notez-le. Il ne sert qu'une fois, pour créer le compte administrateur.
5. Laissez la fenêtre ouverte : c'est le serveur. Pour l'arrêter : `Ctrl + C`.

Passez ensuite à la section 4.

---

## 3. Option B : depuis le code source

```bash
git clone https://github.com/kams77/KolaPos.git
cd KolaPos
npm install            # une seule fois (quelques minutes, connexion Internet nécessaire)
npm run build          # compile l'application web (à refaire après chaque mise à jour du code)
```

Puis démarrez :

- **macOS / Linux** :
  ```bash
  SETUP_CODE=essai-ticket-2026 npm start
  ```
- **Windows (PowerShell)** :
  ```powershell
  $env:SETUP_CODE="essai-ticket-2026"; npm start
  ```

Pour suivre l'évolution du code : `git pull`, puis de nouveau `npm install` et `npm run build`.

### Facultatif : tester avec le chiffrement des données (comme en production)

Générez une clé, **notez-la**, et donnez-la au serveur à chaque démarrage :

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
# macOS / Linux
TNB_DATA_KEY=la-cle-obtenue SETUP_CODE=essai-ticket-2026 npm start
# Windows (PowerShell)
$env:TNB_DATA_KEY="la-cle-obtenue"; $env:SETUP_CODE="essai-ticket-2026"; npm start
```

Sans clé, le serveur affiche un avertissement : c'est normal en test, **interdit en production**. Une fois les données créées avec une clé, le serveur refusera de démarrer sans **la même** clé.

---

## 4. Premier démarrage (administrateur, 5 minutes)

| Adresse | Pour qui |
|---|---|
| <http://localhost:3000> | **site public** : Accueil, Événements, Tarifs, Nous contacter, S'inscrire, Se connecter |
| <http://localhost:3000/pro> | **personnel** : administrateur, organisateurs, agents |

1. Ouvrez <http://localhost:3000/pro>, saisissez le code d'installation, puis créez le compte **administrateur** (identifiant, mot de passe d'au moins 10 caractères avec lettres et chiffres).
   Depuis la 2.6.0, le même écran crée aussi l'**équipe de validation des reversements** (Chef d'entreprise, Responsable commercial, Admin financier) : voir [VALIDATION-REVERSEMENTS.md](VALIDATION-REVERSEMENTS.md).
2. Recommandé : menu du compte → **Activer la double authentification** (Google Authenticator ou Microsoft Authenticator).
3. **Administration → Personnalisation du site** : nom, textes de l'accueil, téléphone d'assistance.
4. **Administration → Contrôle des organisateurs et du site public → Tarifs et contact** : e-mail, WhatsApp, adresse, horaires ; vérifiez les formules (Concerts 12 %, Concerts Pro 22 %, Billetterie en ligne 8 %).
5. **Administration → Paramètres** : taux de change, portiques (`Porte A`, `Porte B`), codes promo de test.
6. **Administration → Comptes du personnel** : créez au moins **un agent de contrôle**. Notez son mot de passe provisoire : il ne s'affiche qu'une fois.

---

## 5. Parcours de test conseillé (30 à 45 minutes)

Utilisez **deux navigateurs** (ou une fenêtre de navigation privée) pour être connecté sous deux comptes à la fois.

### A. Visiteur et client
- [ ] Sur <http://localhost:3000>, parcourez **Accueil**, **Événements**, **Tarifs**, **Nous contacter** ; vérifiez le pied de page.
- [ ] Envoyez un message avec le formulaire de contact → il apparaît dans **Administration → Contrôle → Messages**.
- [ ] Cliquez « Acheter un billet » sans compte → l'application demande de **créer un compte client** (ou de se connecter).
- [ ] Créez un compte client (téléphone + mot de passe) : l'écran « Vérifiez votre compte » s'ouvre. En local, aucun SMS n'est envoyé : le **code s'affiche dans la fenêtre du serveur** (ligne « [VÉRIFICATION — MODE TEST] »). Saisissez-le.
- [ ] Achetez un billet, confirmez le **paiement simulé** → le billet QR apparaît dans **Mes billets**.

### B. Organisateur inscrit en ligne
- [ ] Dans la fenêtre privée : **S'inscrire → Organisateur** (e-mail + mot de passe + **type d'événements** : Concerts, Concerts Pro ou Billetterie en ligne).
- [ ] Saisissez les **deux codes** (SMS et e-mail) affichés dans la fenêtre du serveur.
- [ ] L'écran d'accueil impose de **lire jusqu'au bout et accepter** le contrat et l'accord de partenariat, puis de renseigner les **coordonnées de transfert**.
- [ ] Le tableau de bord indique « Compte en attente de validation ».
- [ ] Créez un événement : **aucun choix de formule** (elle est fixée par l'administrateur) ; ajoutez sa **photo** (bouton « Modifier ») → il est « En attente de validation de votre compte » et **absent** du site public.
- [ ] Essayez de vendre au guichet → refusé tant que le compte n'est pas validé.

### C. Contrôle par l'administrateur
- [ ] **Administration → Contrôle → Organisateurs** : choisissez la **formule** (proposée d'après le type d'événements déclaré), validez le compte, puis « Marquer comme vérifiées » les coordonnées de transfert. Une fenêtre redemande votre **mot de passe** (et le code 2FA s'il est activé) : c'est voulu.
- [ ] L'événement préparé apparaît aussitôt sur le site public, avec sa photo et la commission de la formule.
- [ ] L'organisateur crée un deuxième événement → publié immédiatement, sans validation.
- [ ] **Événements des organisateurs** : retirez un événement de la vente (motif obligatoire), puis remettez-le en vente.
- [ ] L'organisateur demande un reversement avant l'événement : au-delà de 50 % du solde, refusé (contrat, article 7.3).
- [ ] Suspendez l'organisateur → ses événements disparaissent du site.

### D. Portique (agents)
- [ ] Connectez l'agent sur <http://localhost:3000/pro> (ou sur un téléphone, section 6) → onglet **Portique**.
- [ ] Scannez le QR d'un billet vendu → **ENTRÉE OK** ; scannez-le une deuxième fois (même autre porte) → **DÉJÀ ENTRÉ**.
- [ ] Tapez le code d'un billet à la main → accepté en ligne, marqué « Saisie manuelle » dans le journal.
- [ ] L'agent ne voit ni les montants, ni les téléphones, ni les codes complets des billets.

### E. Sauvegardes et données personnelles
- [ ] **Administration → Sauvegardes** : créez une sauvegarde, téléchargez-la (confirmation d'identité demandée), restaurez-la.
- [ ] Client : menu du compte → **Télécharger mes données**, puis **Supprimer mon compte** → son nom disparaît des billets, des commandes et du journal des scans.

Notez chaque écart (ce que vous avez fait, ce que vous attendiez, ce qui s'est passé, capture d'écran) : voir aussi `docs/PHASE_TEST.md`.

---

## 6. Avec des téléphones sur le même Wi-Fi

1. Trouvez l'adresse IP de l'ordinateur :
   - Windows : `ipconfig` → « Adresse IPv4 » (ex. `192.168.1.20`) ;
   - macOS : Réglages → Réseau ; Linux : `ip -4 addr`.
2. Windows : à la première ouverture, **autorisez Node.js** dans la fenêtre du pare-feu (réseaux privés).
3. Sur le téléphone, ouvrez `http://192.168.1.20:3000` (site public) ou `http://192.168.1.20:3000/pro` (personnel).
4. **Application Android des agents** : installez l'APK (autorisez « sources inconnues »), puis saisissez l'adresse `http://192.168.1.20:3000`. Sur un réseau local, l'adresse en `http://` est acceptée (avec un avertissement) ; sur Internet, l'application exige `https://`.
5. La **caméra du navigateur** ne fonctionne qu'en HTTPS : en local, utilisez l'application Android, une douchette (lecteur de QR USB ou Bluetooth) ou la saisie du code.

---

## 7. Données, arrêt, remise à zéro

- Les données sont dans le dossier `data/` : `kolapass.json` et son journal `kolapass.journal` (les dernières modifications, repliées dans `kolapass.json` toutes les 10 minutes et à l'arrêt). Copiez toujours les **deux** fichiers. Une copie par jour est gardée dans `data/sauvegardes/` (chiffrée si `TNB_DATA_KEY` est définie).
- Chaque opération est écrite sur le disque **avant** d'être confirmée : vous pouvez couper le serveur brutalement (fenêtre fermée, coupure de courant), rien n'est perdu. Si le serveur refuse de démarrer, lisez son message : il indique quel fichier pose problème et quelle copie utiliser.
- Arrêt : `Ctrl + C` dans la fenêtre du serveur (les données sont enregistrées).
- **Repartir de zéro** (test uniquement) : arrêtez le serveur, renommez le dossier `data/` en `data-ancien/`, puis relancez. Vous recréez l'administrateur avec le code d'installation.

---

## 8. Lancer les tests automatiques (option B)

```bash
npm run test:online && npm run test:backup && npm run test:privacy \
  && npm run test:durcissement && npm run test:organisateurs && npm run test:audit \
  && node server/tests/security.test.mjs
```

Chaque suite affiche « N vérifications réussies ». Les tests de l'API et du contrat Android demandent un serveur lancé (voir le README, section Tests).

---

## 9. Dépannage

| Problème | Solution |
|---|---|
| `node` introuvable, ou version < 20 | installez Node.js LTS, puis rouvrez le terminal |
| « Application non compilée : lancez npm run build » | option B : `npm run build` ; option A : vous avez pris « Source code (zip) » au lieu du paquet serveur |
| Port 3000 déjà utilisé | lancez avec un autre port : `PORT=3001 npm start` (PowerShell : `$env:PORT="3001"; npm start`) |
| Le téléphone n'arrive pas à se connecter | même Wi-Fi ? pare-feu Windows (autoriser Node.js) ? bonne adresse IP ? |
| « Démarrage refusé : TNB_DATA_KEY ne correspond pas » | redonnez au serveur la clé utilisée la première fois |
| Code de double authentification perdu | **arrêtez le serveur**, puis `node server/index.mjs --reset-2fa IDENTIFIANT` (même dossier, même configuration), et redémarrez |
| Mot de passe administrateur oublié | **arrêtez le serveur**, puis `node server/index.mjs --reset-password IDENTIFIANT` : un mot de passe provisoire s'affiche (à changer à la connexion) ; redémarrez |
| « Action sensible : confirmez votre identité » | normal : saisissez votre mot de passe (et le code 2FA) ; valable 5 minutes |

Pour aller plus loin : mise en ligne réelle (`docs/PRODUCTION.md`), déploiement avec votre propre base MySQL (`docs/DEPLOYER-SOI-MEME.md`), NAS Synology (`docs/DEPLOIEMENT-SYNOLOGY.md`), sécurité et vie privée (`docs/SECURITE-ET-VIE-PRIVEE.md`).
