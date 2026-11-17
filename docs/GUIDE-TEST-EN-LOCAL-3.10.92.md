# Ticket Nde Biso — Guide de test en local

Chris Kamanda · 17 novembre 2026 · application en version 3.10.92

> Ce guide explique comment **tester Ticket Nde Biso (TNB) sur votre propre ordinateur**, sans rien ouvrir au public et sans débiter le moindre franc : d'abord les **tests automatiques** (cinq minutes), puis un **parcours manuel** dans le navigateur avec des paiements simulés, puis, si vous le voulez, un essai depuis un **téléphone** sur le même Wi-Fi. Il se termine par une **fiche de recette** à remplir.

## 1. À quoi sert un test en local (et ce qu'il ne prouve pas)

Un test en local vérifie que **le code fait ce qu'il doit** : les ventes, les invitations, le paiement de publication, les reversements en quatre étapes, la sécurité des comptes. Il se fait avec des **données jetables** et des **paiements simulés**.

| Un test en local prouve | Un test en local ne prouve pas |
| --- | --- |
| Les règles de gestion (prix, totaux, plafonds, droits par rôle) | Qu'un **vrai paiement Mobile Money** (FlexPay) est confirmé et émet le billet |
| Que chaque écran se charge et que le parcours se déroule | Que les **SMS et e-mails réels** partent (en essai, les codes s'affichent dans la fenêtre du serveur) |
| Que les tests automatiques passent (51 suites) | Le comportement avec **MySQL** et **HTTPS** (production) |
| Que le journal d'audit enregistre chaque décision | La tenue à la charge sur Internet et la caméra du navigateur hors `localhost` |

Pour ces points, passez ensuite au guide **Test limité** (`TEST-LIMITE-3.10.92`) avec un seul événement réel et de petits montants.

**Trois niveaux, du plus rapide au plus complet.**

| Niveau | Ce que vous faites | Durée | Il vous faut |
| --- | --- | --- | --- |
| **A. Tests automatiques** | une commande, un verdict « CONFORME » | 6 minutes | Node.js et le code |
| **B. Parcours dans le navigateur** | le site tourne chez vous, vous jouez chaque rôle | 1 à 2 heures | + `npm install` et `npm run build` (ou le paquet « prêt à lancer ») |
| **C. Depuis un téléphone** | même chose, depuis un smartphone sur le même Wi-Fi | 30 minutes | + adresse IP de l'ordinateur |

**Ce que montrent les captures.** Les captures de terminal de ce guide viennent de **vraies exécutions** (Node 22, version 3.10.92, branche `version-3.10.93`). Le serveur d'essai de la capture de la section 6.2 est le serveur de l'application lancé **en mémoire** (mêmes routes, mêmes règles) : sur votre machine, vous obtiendrez les mêmes réponses avec `npm start`. Les **écrans du site** ne sont pas capturés ici : l'application web est compilée sur votre machine (ou par le contrôle automatique GitHub) ; les écrans réels de chaque rôle sont dans le *Guide d'utilisation du personnel*.

## 2. Ce qu'il faut avant de commencer

| Élément | Minimum | Conseillé |
| --- | --- | --- |
| Ordinateur | Windows 10/11, Linux ou macOS ; 4 Go de mémoire ; 1 Go de disque | 8 Go ; SSD |
| **Node.js** | **20** ou plus récent | **22 LTS** |
| **Git** | facultatif (on peut télécharger un zip) | recommandé |
| Navigateur | Chrome, Edge ou Firefox récents | Chrome (fenêtre normale **et** fenêtre privée, pour jouer deux rôles à la fois) |
| Connexion Internet | seulement pour `npm install` (une fois) | — |
| Téléphone (niveau C) | n'importe quel smartphone | même Wi-Fi que l'ordinateur |

Ouvrez un terminal (Windows : touche Windows, taper `cmd`, Entrée) et vérifiez :

```bash
node --version
npm --version
git --version
```

![Les outils nécessaires](entreprise/images/test-local/capture-prerequis.png)

*Terminal réel : Node.js v22, npm, Git, la branche et la version de l'application*

`node --version` doit afficher `v20` ou plus. Si `node` est introuvable, installez la version **LTS** depuis nodejs.org, puis **rouvrez** le terminal.

## 3. Récupérer le code

```bash
git clone -b version-3.10.93 https://github.com/kams77/KolaPos.git
cd KolaPos
```

Sans Git : sur la page du dépôt, choisissez la branche `version-3.10.93`, **Code → Download ZIP**, décompressez, ouvrez un terminal dans le dossier.

> **Version.** La branche s'appelle `version-3.10.93` parce que Railway s'y connecte, mais l'application **porte le numéro 3.10.92** (fichier `package.json`, `/api/health`, écrans et documents). C'est voulu.

Le niveau A fonctionne **tout de suite** : les suites de tests n'ont besoin d'aucune installation de paquets.

## 4. Niveau A — Les tests automatiques (6 minutes)

### 4.1 Tout lancer

```bash
npm run test:tout
```

La commande lance, l'une après l'autre, les **51 suites autonomes** (ventes, invitations, paiement de publication, reversements, sécurité, sauvegardes, attaques, capacité…) et affiche une ligne par suite, puis le verdict.

![Résultat de npm run test:tout](entreprise/images/test-local/capture-test-tout.png)

*Terminal réel : 51 suites réussies, 0 échec, 355 secondes (extrait : le milieu de la liste est abrégé)*

| Ce que vous voyez | Ce que cela veut dire |
| --- | --- |
| `✓ nom-de-la-suite  4 s  …0 échec(s)` | la suite est réussie |
| `✗ nom-de-la-suite` suivie de lignes `✗ …` | une vérification a échoué : **notez le nom de la suite et la ligne**, ne passez pas à la suite du guide |
| `CONFORME : 51 suites réussies, 0 échec` | **le niveau A est validé** |
| `✗ N suite(s) en échec : …` | niveau A non validé ; relancez la suite concernée seule (4.2) |

Un échec isolé sur `capacite` ou `qa-disque-plein` peut venir d'un ordinateur très chargé ou d'un disque presque plein : relancez-la seule avant de conclure.

### 4.2 Lancer une seule suite

```bash
npm run test:tout -- prix          # toutes les suites dont le nom contient « prix »
npm run test:frais-publication     # le paiement de publication (3 $) : 67 vérifications
npm run test:coherence             # cohérence et sécurité de l'argent : 27 vérifications
npm run test:prix-invitation       # prix des invitations et paliers
```

![Deux suites de tests](entreprise/images/test-local/capture-tests-unitaires.png)

*Terminal réel : le paiement de publication (67 vérifications) et la cohérence de l'argent (27)*

Les suites les plus utiles pour un premier essai :

| Commande | Ce qu'elle vérifie |
| --- | --- |
| `npm run test:frais-publication` | Paiement de publication désactivé par défaut ; activation par l'Administrateur ou le Chef d'entreprise seulement ; trimestres et rappels ; confirmation d'identité ; journal d'audit |
| `npm run test:coherence` | Report de date encadré, plafond de 50 % pour tous, revérification au transfert, solde réel |
| `npm run test:prix-invitation` | 0,60 $ par invitation, paliers dégressifs, application aux commandes |
| `npm run test:invitations-hotes` | Parcours complet d'un hôte d'invitations |
| `npm run test:durcissement` | Confirmation d'identité, limitation des essais, blocages de comptes |
| `npm run test:backup` | Sauvegarde et restauration |
| `npm run test:privacy` | Droits sur les données personnelles |

### 4.3 Les trois suites qui demandent autre chose

`api`, `android` et `mysql` ne sont **pas** dans `test:tout` : elles ont besoin d'un serveur déjà lancé (ou d'une base MySQL).

- **`api` et `android`** : démarrez un serveur **sur une base vierge** (niveau B, section 5.2, avec `SETUP_CODE=code-test`), puis, dans un second terminal :

```bash
BASE_URL=http://localhost:3000 SETUP_CODE=code-test node server/tests/api.test.mjs
BASE_URL=http://localhost:3000 SETUP_CODE=code-test node server/tests/android.test.mjs
```

(Windows PowerShell : `$env:BASE_URL="http://localhost:3000"; $env:SETUP_CODE="code-test"; node server/tests/api.test.mjs`.) Ces suites créent l'administrateur : **supprimez ensuite le dossier `data/`** pour repartir proprement.

- **`mysql`** : seulement pour une vraie base MySQL ; inutile pour un test en local.

## 5. Niveau B — Installer et lancer le site chez vous

### 5.1 Installer et compiler (une seule fois)

```bash
npm install        # quelques minutes, connexion Internet
npm run build      # compile l'application web dans dist/ ; à refaire après chaque mise à jour du code
```

Alternative sans compilation : téléchargez le paquet **`TicketNdeBiso-serveur-vX.Y.Z.zip`** (page des Releases du dépôt) : l'application y est déjà compilée. Sous Windows, le double-clic sur `demarrer-windows.bat` fait l'installation et la compilation au premier lancement.

### 5.2 Démarrer le serveur

| Système | Commande |
| --- | --- |
| Linux, macOS | `SETUP_CODE=essai-ticket-2026 npm start` |
| Windows (PowerShell) | `$env:SETUP_CODE="essai-ticket-2026"; npm start` |
| Windows (double-clic) | `demarrer-windows.bat` (il demande le code d'installation) |

Le terminal affiche une ligne « *Ticket Nde Biso prêt sur http://0.0.0.0:3000* » et un avertissement « *Vente en ligne en MODE TEST (paiements simulés…)* » : **c'est le comportement attendu en essai**. **Laissez cette fenêtre ouverte** : elle affiche aussi les codes de vérification (SMS, e-mail) qui, en essai, ne sont pas envoyés.

| Adresse | Ce que c'est |
| --- | --- |
| <http://localhost:3000> | le site public : billets, invitations, achats |
| <http://localhost:3000/pro> | l'espace du personnel : administrateur, équipe, organisateurs, agents |
| <http://localhost:3000/api/health> | `{"ok":true,"version":"3.10.92"}` : le serveur est vivant |

Pour un autre port : `PORT=3001`. Pour arrêter : **Ctrl + C** dans la fenêtre du serveur.

### 5.3 Premier démarrage : créer l'administrateur et l'équipe

Ouvrez <http://localhost:3000/pro> : l'écran « Premier démarrage » demande :

| Champ | Pour l'essai |
| --- | --- |
| Code d'installation | celui du démarrage (`essai-ticket-2026` dans l'exemple) |
| Administrateur | nom, identifiant (par exemple `admin.essai`), mot de passe d'au moins 10 caractères avec une lettre et un chiffre |
| Chef d'entreprise, Responsable commercial, Admin financier | un nom et un **identifiant différent** pour chacun ; région pour le commercial ; e-mail pour l'Admin financier |

À la validation, le serveur affiche **une seule fois** le **mot de passe provisoire** des trois membres : **notez-les** (chacun le change à sa première connexion). Pour jouer plusieurs rôles à la fois, ouvrez chaque compte dans une **fenêtre de navigation privée différente**.

> **Double authentification.** Le menu du compte propose « Activer la double authentification » (Google Authenticator ou Microsoft Authenticator). Pour l'essai, activez-la au moins sur **un** compte : elle sert aussi à **confirmer l'identité** avant les actions sensibles (dont l'activation du paiement de publication).

## 6. Le parcours de test, rôle par rôle

Chaque scénario donne **quoi faire** et **ce que vous devez voir**. Cochez la fiche de la section 10 au fur et à mesure.

### 6.1 Administrateur — vérifier l'installation

| N° | Action | Résultat attendu |
| --- | --- | --- |
| 1 | Se connecter sur `/pro` avec l'administrateur | Tableau de bord ; aucun message d'erreur |
| 2 | Ouvrir **Administration → Tarifs et contact** | Invitation à 0,60 $ ; formules Concerts 12 %, Concerts Pro 22 %, Billetterie en ligne 8 % ; frais de publication de 3 $ réglés (mais désactivés : voir 6.2) |
| 3 | Ouvrir **Journal d'audit**, cliquer **Vérifier l'intégrité** | Intégrité confirmée ; l'installation est la première ligne |
| 4 | Ouvrir <http://localhost:3000/api/health> | `{"ok":true,"version":"3.10.92"}` |

### 6.2 Le paiement de publication (3 $) — Chef d'entreprise ou Administrateur

Le paiement de publication d'un événement d'hôte est **désactivé par défaut** : la première commande d'invitations ne porte que le prix des invitations. L'Administrateur ou le Chef d'entreprise l'active **au début ou à la fin d'un trimestre**.

| N° | Action | Résultat attendu |
| --- | --- | --- |
| 5 | Sans rien activer, ouvrir la page des invitations du site public | Aucune ligne « Publication de l'événement » ; prix : 0,60 $ l'invitation |
| 6 | Connecté en **Chef d'entreprise**, ouvrir **Revenus invitations** | Carte « Paiement de publication d'un événement » : état **DÉSACTIVÉ**, montant 3 $, trimestre en cours (T4 2026 au moment de la rédaction) |
| 7 | Cliquer **Activer le paiement** (motif : « Essai local ») | Demande de **confirmation d'identité** (mot de passe et code de double authentification) ; puis message « Paiement de publication activé » |
| 8 | Recharger la page des invitations du site public | Frais de publication **3 $** annoncés |
| 9 | Dans la carte, ouvrir **Décisions précédentes** | Votre décision : date, nom, rôle « Chef d'entreprise », trimestre, motif |
| 10 | Se connecter en **Responsable commercial** ou **Admin financier** | L'onglet **Revenus invitations** n'apparaît pas ; une tentative directe sur `PUT /api/settings/publish-fee` est refusée (403) |
| 11 | Revenir en Administrateur : **Désactiver le paiement** | Le site public n'annonce plus de frais ; le montant de 3 $ reste enregistré |

> **Rappel de trimestre.** Pendant les 15 premiers et les 15 derniers jours d'un trimestre, un bandeau orange invite l'Administrateur et le Chef d'entreprise à décider tant que rien n'a été décidé : bouton **Décider maintenant**, puis **Maintenir l'état actuel** si l'état convient. Hors de ces périodes, vous pouvez décider quand même ; l'historique le marque « hors période ». Pour **voir** le bandeau pendant l'essai, les tests automatiques (`test:frais-publication`) simulent une date de début de trimestre.

La capture suivante montre la même séquence **au niveau de l'API**, sur un serveur d'essai vierge : publication gratuite, activation par le Chef d'entreprise, 3 $ annoncés.

![Activation du paiement de publication](entreprise/images/test-local/capture-api-publication.png)

*Terminal réel : à l'installation `publishFeeUSD` vaut 0 ; après l'activation par le Chef d'entreprise (rôle « ceo »), il vaut 3*

Pour le refaire à la main avec `curl` (l'en-tête `X-Requested-With: kolapass` est obligatoire, la session passe par un cookie) :

```bash
curl -s -c jar.txt -H "X-Requested-With: kolapass" -H "Content-Type: application/json" \
  -d '{"login":"chef.entreprise","password":"VOTRE-MOT-DE-PASSE"}' http://localhost:3000/api/auth/login
curl -s -b jar.txt -X PUT -H "X-Requested-With: kolapass" -H "Content-Type: application/json" \
  -d '{"enabled":true,"reason":"Essai local"}' http://localhost:3000/api/settings/publish-fee
```

Si la réponse est `{"needConfirm":true…}`, confirmez d'abord l'identité (écran du site) : c'est la protection prévue pour cette action.

### 6.3 Un hôte d'invitations (sans compte)

À faire **avec** puis **sans** le paiement de publication activé, pour comparer.

| N° | Action | Résultat attendu |
| --- | --- | --- |
| 12 | Sur le site public, ouvrir **Invitations**, créer un événement (mariage, par exemple) et saisir 3 invités | Un **aperçu de la carte** s'affiche **avant** tout paiement ; rien n'est encore créé |
| 13 | Essayer de payer sans cocher « J'ai vérifié l'aperçu, les noms et les numéros… » | Paiement impossible |
| 14 | Cocher la case, valider la commande | Total = **3 × 0,60 = 1,80 $** (paiement de publication désactivé) ou **3 + 1,80 = 4,80 $** (activé) |
| 15 | Cliquer **Simuler : payer (MODE TEST)** | « Paiement confirmé : les invitations sont émises, les SMS partent » ; QR code et lien personnel |
| 16 | Faire une **deuxième** commande pour le même événement | Seulement 0,60 $ par invitation : les 3 $ ne sont plus demandés |
| 17 | Dans le terminal du serveur, repérer le SMS « envoyé » (affiché, pas réellement envoyé) | Texte avec le lien de l'invité |
| 18 | Ouvrir le lien de l'invité, répondre « Je viens » | La réponse apparaît dans le tableau de bord de l'hôte |

### 6.4 Un organisateur et la billetterie

| N° | Action | Résultat attendu |
| --- | --- | --- |
| 19 | En Administrateur, créer un compte **organisateur** (Administration → Organisateurs) | Mot de passe provisoire affiché une fois |
| 20 | Se connecter en organisateur, créer un événement (date future, catégorie de billets, prix) | Événement créé ; formule et commission affichées |
| 21 | Sur le site public, créer un compte client ; le code de vérification s'affiche dans le terminal du serveur (« VÉRIFICATION — MODE TEST ») | Compte vérifié |
| 22 | Acheter 1 billet, **Simuler : paiement réussi** | Billet QR dans « Mes billets », portant la mention « TEST » |
| 23 | **Simuler : refus** sur un second achat | Aucun billet émis ; la commande est en échec |
| 24 | Sur `/pro`, ouvrir la vente en ligne de l'événement | Les ventes de l'essai apparaissent dans la vente en ligne de l'événement |

### 6.5 Les reversements en quatre étapes

Rejouez le circuit complet décrit dans *Formation : Simulation à quatre* (Chef d'entreprise → Responsable commercial → Administrateur → Admin financier). Résultat attendu : à chaque étape, seul le rôle concerné peut valider ; le plafond de **50 % avant l'événement** s'applique ; l'Admin financier voit la référence du transfert à saisir ; chaque étape est dans le journal d'audit.

### 6.6 Contrôles de sécurité rapides

| N° | Action | Résultat attendu |
| --- | --- | --- |
| 25 | Se tromper 6 fois de mot de passe sur un compte d'essai | Limitation des essais ; blocage de 15 minutes, jamais définitif |
| 26 | `curl -X POST http://localhost:3000/api/auth/login` (sans l'en-tête `X-Requested-With: kolapass`) | Refus (403 « Requête refusée ») |
| 27 | Ouvrir l'adresse d'un autre rôle (par exemple une page d'administration) avec un compte organisateur | Accès refusé ou page absente du menu |
| 28 | Journal d'audit : **Vérifier l'intégrité** après tous ces essais | Intégrité confirmée |

## 7. Niveau C — Essayer depuis un téléphone

1. Trouvez l'adresse IP de l'ordinateur : Windows `ipconfig` (« Adresse IPv4 »), macOS Réglages → Réseau, Linux `ip -4 addr`.
2. Windows : autorisez le port 3000 pour les réseaux **privés** seulement :

```powershell
New-NetFirewallRule -DisplayName "Ticket Nde Biso" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -Profile Private
```

3. Sur le téléphone (même Wi-Fi), ouvrez `http://192.168.1.20:3000` (remplacez par **votre** adresse).
4. Rejouez les scénarios 12 à 22.

**Limites en HTTP.** Le site, les achats et l'administration fonctionnent. La **caméra dans le navigateur est refusée** hors `localhost` : pour tester le scan à l'entrée, utilisez l'application Android des agents (elle fonctionne en HTTP sur le réseau local) ou passez en HTTPS.

## 8. Repartir de zéro, sauvegarder, arrêter

| Je veux… | Je fais |
| --- | --- |
| **Arrêter** le serveur | **Ctrl + C** dans sa fenêtre |
| **Repartir d'un site vierge** (nouvel essai) | arrêter, **supprimer le dossier `data/`**, redémarrer : l'écran « Premier démarrage » revient |
| **Garder** mon essai | copier le dossier `data/` ailleurs avant toute suppression |
| Changer de port | `PORT=3001 npm start` |
| Voir la version qui tourne | <http://localhost:3000/api/health> |

Le dossier `data/` contient tout l'état de l'essai (`kolapass.json`, son journal et les sauvegardes). **Ne le modifiez jamais à la main.** Il est ignoré par Git : il ne part jamais sur GitHub.

## 9. Dépannage

| Symptôme | Cause probable | Solution |
| --- | --- | --- |
| `node` introuvable | Node.js absent, ou terminal ouvert avant l'installation | installer Node.js LTS puis rouvrir le terminal |
| `npm install` échoue (réseau) | pas d'Internet, proxy d'entreprise | réseau libre, ou utiliser le paquet « prêt à lancer » ; niveau A possible sans `npm install` |
| Page blanche ou 404 sur le site | l'application n'est pas compilée | `npm run build` |
| `EADDRINUSE` | le port 3000 est déjà utilisé | arrêter l'autre programme, ou `PORT=3001` |
| « Code d'installation incorrect » | mauvais `SETUP_CODE` | reprendre celui saisi au démarrage |
| « Le serveur est déjà initialisé » | l'administrateur existe déjà | se connecter sur `/pro` ; pour repartir de zéro : supprimer `data/` |
| `403 Requête refusée` avec `curl` | en-tête anti-CSRF absent | ajouter `-H "X-Requested-With: kolapass"` |
| `{"needConfirm":true…}` | action sensible : identité à reconfirmer | mot de passe + code de double authentification, puis recommencer |
| « Compte bloqué » / « Trop d'essais » | 5 mots de passe erronés | attendre 15 minutes, ou débloquer en Administrateur |
| Code de double authentification perdu | téléphone changé | arrêter le serveur, `node server/index.mjs --reset-2fa IDENTIFIANT`, redémarrer |
| Un test `✗` dans `test:tout` | régression, ou ordinateur surchargé | relancer cette suite seule (`npm run test:tout -- nom`) ; si elle échoue encore, **ne pas déployer** et transmettre le nom de la suite et les lignes `✗` |
| Le téléphone n'atteint pas le site | autre réseau, pare-feu | même Wi-Fi ; règle de pare-feu de la section 7 |

## 10. Fiche de recette du test en local

À imprimer ou à recopier. **Une case non cochée = ne pas passer à la mise en ligne.**

| Rubrique | Contrôle | OK |
| --- | --- | --- |
| Outils | `node --version` : 20 ou plus | ☐ |
| Niveau A | `npm run test:tout` : « CONFORME : 51 suites réussies, 0 échec » | ☐ |
| Niveau A | `api` et `android` rejoués sur base vierge, `data/` supprimé ensuite | ☐ |
| Démarrage | `/api/health` : `{"ok":true,"version":"3.10.92"}` | ☐ |
| Installation | Administrateur et équipe créés ; mots de passe provisoires notés | ☐ |
| Tarifs | 0,60 $ l'invitation ; formules 8 / 12 / 22 % | ☐ |
| Publication | désactivée par défaut ; activée par le Chef d'entreprise ; refusée aux autres rôles | ☐ |
| Publication | décision visible dans « Décisions précédentes » et dans le journal d'audit | ☐ |
| Invitations | aperçu avant paiement ; case obligatoire ; 2e commande sans frais de publication | ☐ |
| Billetterie | achat simulé réussi → billet « TEST » ; refus simulé → aucun billet | ☐ |
| Reversements | quatre étapes jouées ; plafond de 50 % respecté | ☐ |
| Sécurité | 6 mauvais mots de passe → limitation ; `curl` sans en-tête → 403 | ☐ |
| Audit | « Vérifier l'intégrité » : confirmée | ☐ |
| Téléphone (facultatif) | scénarios 12 à 22 rejoués depuis un smartphone | ☐ |
| Fin d'essai | `data/` sauvegardé ou supprimé ; version notée : 3.10.92 | ☐ |

**Et ensuite ?** Toutes les cases cochées prouvent que le **logiciel** est conforme sur votre machine. Pour ouvrir au public : guide **Test limité** (un événement réel, de petits montants), puis **Mise en ligne sur Railway** ou **Mise en production**.
