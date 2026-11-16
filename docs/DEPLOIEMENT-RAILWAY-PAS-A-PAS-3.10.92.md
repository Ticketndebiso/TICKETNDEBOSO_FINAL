# Ticket Nde Biso — Mise en ligne sur Railway, pas à pas

Chris Kamanda · 16 novembre 2026 · application en version 3.10.92

Ce guide met **Ticket Nde Biso en production sur Railway**, sans serveur à administrer. Il suit les fichiers du dépôt (`deploy/railway/railway.json`, `deploy/railway/variables.exemple`) et le chapitre « Méthode 5 » de la mise en production. Comptez **une heure** la première fois, moins de dix minutes pour une mise à jour.

> **À savoir sur les images.** Les images de ce guide sont celles du projet : schéma de l'architecture et fichier de variables. Je n'ai pas de captures de votre écran Railway : elles dépendent de votre compte. À chaque étape, un encadré **« Vous devez voir »** décrit ce qui doit apparaître. Les intitulés de Railway (menus, boutons) sont ceux relevés le 13 novembre 2026 : l'interface peut avoir changé légèrement, la logique reste la même. Si un écran ne ressemble pas à la description, prenez une capture et envoyez-la.

## 1. Ce que vous allez obtenir

![Architecture sur Railway : une application, une base MySQL, une copie hors de Railway](entreprise/images/mise-en-production/archi-railway.png)

*Un projet Railway avec deux services : l'application (volume `/data`) et MySQL. Railway fournit le HTTPS.*

| Élément | Détail |
| --- | --- |
| Adresse du site | `https://xxxx.up.railway.app` tout de suite, votre domaine ensuite (facultatif) |
| Billetterie publique | `/` |
| Espace du personnel | `/pro` |
| Base de données | MySQL géré par Railway, privé |
| Coût indicatif | forfait **Pro : 20 $ par mois** (20 $ de consommation incluse) |

> **Pourquoi le forfait Pro ?** Railway bloque l'envoi d'e-mails par SMTP sur les forfaits Gratuit, Essai et Hobby. Or Ticket Nde Biso envoie des e-mails de vérification des comptes. Pour un tout premier essai sans messagerie, on peut mettre `VERIFICATION=off` (voir l'étape 8).

## 2. Avant de commencer : la liste

| ☐ | À préparer | Remarque |
| --- | --- | --- |
| ☐ | Un compte **GitHub** qui voit le dépôt `kams77/KolaPos` | Railway lit le code sur GitHub |
| ☐ | Une **carte bancaire** internationale | pour le forfait Pro |
| ☐ | Un **gestionnaire de mots de passe** (ou un papier sous clé) | pour ranger la clé `TNB_DATA_KEY` **hors de Railway** |
| ☐ | Un téléphone avec **Google Authenticator** ou Microsoft Authenticator | double authentification obligatoire |
| ☐ | *(plus tard)* compte SMS (Africa's Talking), serveur SMTP, contrat FlexPay | pas nécessaires pour le premier essai |
| ☐ | *(facultatif)* un nom de domaine | sinon l'adresse `up.railway.app` suffit au début |

## 3. Étape 1 — Créer le compte et prendre le forfait Pro

1. Ouvrez **https://railway.com** et choisissez de vous connecter avec **GitHub**.
2. Autorisez Railway à lire vos dépôts : choisissez le dépôt `KolaPos` (ou « tous les dépôts »).
3. Dans les réglages de facturation de votre espace (**Settings → Billing** ou **Plans**), passez au forfait **Pro** et saisissez la carte.

> **Vous devez voir :** votre espace de travail avec le forfait « Pro » indiqué, et un bouton « New Project ».

## 4. Étape 2 — Fabriquer les deux secrets

Faites cette étape **sur votre ordinateur**, pas dans Railway.

| Secret | Règle | Comment le fabriquer |
| --- | --- | --- |
| `SETUP_CODE` | 12 caractères ou plus | choisissez une phrase longue ; il ne sert **qu'une fois**, pour créer l'administrateur |
| `TNB_DATA_KEY` | 32 caractères ou plus | `openssl rand -hex 32` (64 caractères) |

Si `openssl` n'est pas installé, avec Node.js :

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

> **Important.** Recopiez `TNB_DATA_KEY` **tout de suite** dans votre gestionnaire de mots de passe. **Ne la changez jamais ensuite** : elle chiffre les secrets et les sauvegardes. Sans elle, une sauvegarde est illisible. Ne la collez jamais dans un message ou un e-mail.

## 5. Étape 3 — Créer le projet depuis GitHub

1. Allez sur **https://railway.com/new**.
2. Cliquez **Deploy from GitHub repo**.
3. Choisissez **`kams77/KolaPos`**. Autorisez l'application GitHub de Railway si on vous le demande.
4. Railway crée un service et lance un premier déploiement. **Il va échouer : c'est normal**, la configuration n'est pas encore posée.

> **Vous devez voir :** un projet avec **un** service (le nom du dépôt) dont le dernier déploiement est en erreur (rouge).

## 6. Étape 4 — Choisir la bonne branche

Les corrections de l'audit sont sur la branche **`version-3.10.93`**.

1. Cliquez sur le service, puis **Settings → Source**.
2. Dans **Branch**, choisissez (ou saisissez) **`version-3.10.93`**.

> **Vous devez voir :** `version-3.10.93` dans le champ Branch. Chaque nouveau commit sur cette branche relancera un déploiement.

## 7. Étape 5 — Indiquer le fichier de configuration

1. Dans le service : **Settings → Config-as-code** (chemin du fichier de configuration).
2. Saisissez : **`/deploy/railway/railway.json`**.

Ce fichier impose le `Dockerfile` du dépôt, **une seule instance**, le contrôle de santé (`/api/health`) et le redémarrage automatique en cas de panne.

> **Ne montez jamais à plusieurs instances** : deux copies sur la même base se gêneraient (verrou MySQL).

## 8. Étape 6 — Choisir la région

**Settings → Deploy → Region** : choisissez **Amsterdam (EU West)**, vraisemblablement la plus proche de la RDC parmi les quatre régions proposées (Californie, Virginie, Amsterdam, Singapour). Cela n'a pas été mesuré : testez le temps de réponse depuis Kinshasa une fois en ligne.

## 9. Étape 7 — Ajouter la base MySQL

1. Dans le projet : **+ New → Database → Add MySQL**.
2. **Gardez le nom `MySQL`** : la variable `${{MySQL.MYSQL_URL}}` de l'étape 9 s'appuie sur ce nom.

La base est **privée** par défaut : aucun accès depuis Internet.

> **Vous devez voir :** deux cartes dans le projet, l'application et `MySQL`.

## 10. Étape 8 — Ajouter le volume de l'application

1. Cliquez sur le service **application**, puis **+ Volume**.
2. Point de montage : **`/data`**.

Ce volume garde les sauvegardes de l'application, les archives et les logos des partenaires. Un volume est limité à 5 Go sur Hobby, jusqu'à 1 To sur Pro.

## 11. Étape 9 — Saisir les variables

1. Service **application** → **Variables** → **Raw Editor**.
2. Collez le contenu du fichier `deploy/railway/variables.exemple`, puis remplissez les valeurs vides.

![Le fichier de variables à coller dans le Raw Editor (extrait)](entreprise/images/mise-en-production/capture-railway-variables.png)

*Extrait de `deploy/railway/variables.exemple` : `MYSQL_URL` est repris automatiquement du service MySQL.*

| Variable | Quoi mettre |
| --- | --- |
| `SETUP_CODE` | votre code de 12 caractères ou plus |
| `TNB_DATA_KEY` | la clé de l'étape 2 (**copie hors de Railway**) |
| `PUBLIC_URL` | l'adresse finale en `https://`, sans `/` à la fin : on la corrige à l'étape 10 |
| `PAYMENT_PROVIDER` | **`off`** au début (vente au guichet seulement) |
| `VERIFICATION` | `on` si SMS et e-mail sont prêts ; **`off`** pour un tout premier essai (aucun SMS ni e-mail ne part : à corriger avant l'ouverture au public) |
| `AT_USERNAME`, `AT_API_KEY` | SMS Africa's Talking (si `VERIFICATION=on`) |
| `SMTP_HOST`, `SMTP_USER`, `SMTP_PASSWORD`, `MAIL_FROM` | e-mail ; **port 587**, `SMTP_SECURE=starttls` (si `VERIFICATION=on`) |

Ne touchez pas aux lignes `APP_ENV=production`, `REQUIRE_2FA=true`, `COOKIE_SECURE=true`, `TRUST_PROXY=true` : le serveur **refuse de démarrer** sans elles.

> **Vous devez voir :** la liste des variables enregistrées ; `MYSQL_URL` apparaît avec la valeur reprise du service MySQL.

## 12. Étape 10 — Donner une adresse au site

1. Service application → **Settings → Networking** → **Generate Domain**.
2. Railway affiche une adresse `xxxx.up.railway.app` en HTTPS.
3. Retournez dans **Variables** et mettez **`PUBLIC_URL=https://xxxx.up.railway.app`** (exactement la même adresse).

**Avec votre domaine (facultatif)** : **Custom Domain**, saisissez `billets.votredomaine.cd`, puis chez votre registraire créez l'enregistrement **CNAME** indiqué par Railway. Mettez ensuite `PUBLIC_URL=https://billets.votredomaine.cd`.

## 13. Étape 11 — Déployer et contrôler

1. Cliquez **Deploy** (ou redéployez le dernier déploiement).
2. Ouvrez l'onglet **Deployments** → le déploiement en cours → **View logs**.
3. Attendez la fin de la construction (quelques minutes).

> **Vous devez voir**, à la fin du journal, une ligne de la forme : `Ticket Nde Biso prêt … (données : MySQL) — mode EXPLOITATION`.

**Si vous voyez `Démarrage refusé` suivi d'une liste** : c'est le contrôle de sécurité. Corrigez chaque ligne citée (clé trop courte, `PUBLIC_URL` incorrecte, SMS ou e-mail manquants…), puis redéployez.

Ensuite, dans un navigateur, ouvrez :

- `https://VOTRE-ADRESSE/api/health` → doit afficher `{"ok":true,"version":"3.10.92"}` ;
- `https://VOTRE-ADRESSE/` → la billetterie publique, avec le cadenas ;
- `https://VOTRE-ADRESSE/pro` → l'écran d'installation.

Depuis un ordinateur, vous pouvez aussi lancer les 19 contrôles du dépôt :

```bash
bash deploy/verifier-deploiement.sh https://VOTRE-ADRESSE
```

## 14. Étape 12 — Créer l'administrateur et l'équipe

1. Sur `/pro`, saisissez le **`SETUP_CODE`**.
2. Créez le compte **administrateur**, puis l'**équipe de validation des reversements** : Chef d'entreprise, Responsable commercial, Admin financier (quatre personnes distinctes ; l'écran le demande).
3. Menu de votre nom → **Double authentification → Activer** (Google Authenticator ou Microsoft Authenticator).
4. Créez un **deuxième administrateur** et activez aussi sa double authentification : si un téléphone est perdu, l'autre prend le relais.
5. **Administration → Personnalisation** (nom, sigle, titres), puis **Administration → Paramètres** (taux du jour, commission, portiques).
6. L'Admin financier et le Chef d'entreprise configurent les **trois comptes Mobile Money** (M-Pesa, Orange Money, Airtel Money) : sans eux, aucun transfert n'est possible.

> Retirez ensuite la valeur de `SETUP_CODE` de la page Variables si vous le souhaitez : il n'est plus utile une fois l'administrateur créé.

## 15. Étape 13 — Activer SMS, e-mail et FlexPay (quand vous êtes prêt)

| Quoi | Réglage |
| --- | --- |
| SMS et e-mail | renseigner `AT_*` et `SMTP_*`, mettre `VERIFICATION=on`, redéployer ; tester avec un client fictif : il doit recevoir le code SMS **et** le lien e-mail |
| FlexPay | chez FlexPay, déclarer l'adresse de retour `https://VOTRE-ADRESSE/api/payments/flexpay/callback` ; puis `PAYMENT_PROVIDER=flexpay`, `FLEXPAY_ENV=live`, `FLEXPAY_MERCHANT`, `FLEXPAY_TOKEN` ; redéployer |
| Test réel | faire **un achat réel de 1 $** avec votre propre numéro Mobile Money, puis scanner le billet reçu |

Le paiement réel FlexPay, les SMS et l'e-mail n'ont pas été validés avec de l'argent réel pendant le développement : cet achat de 1 $ est le vrai test.

## 16. Étape 14 — Application Android des agents

Installez l'APK `TicketNdeBiso-Scan-v3.10.92.apk` (page Releases du dépôt) sur chaque téléphone (Android 7 ou plus). Saisissez l'adresse du serveur (`https://VOTRE-ADRESSE`), connectez l'agent. Sans réseau, le portique garde les scans et les envoie au retour de la connexion.

## 17. Sauvegardes (à régler dès le premier jour)

| Protection | Comment |
| --- | --- |
| Sauvegarde de l'application | **Administration → Sauvegardes** : écrit dans le volume `/data`. Ce n'est **pas** une copie hors de Railway : **téléchargez-en une régulièrement** et gardez-la ailleurs |
| Base MySQL | onglet **Backups** du service MySQL : activez la fonction proposée par Railway et testez une restauration |
| Clé `TNB_DATA_KEY` | copie dans votre gestionnaire de mots de passe, **sans exception** |

## 18. Mises à jour et retour arrière

- **Mise à jour** : faites d'abord une sauvegarde manuelle dans l'application. Un nouveau commit sur la branche connectée relance un déploiement.
- **Retour arrière** : onglet **Deployments**, choisissez une version précédente et **redéployez**.
- Avec une seule instance et un volume, prévoyez une courte coupure pendant le redéploiement : évitez les heures de forte vente.

## 19. Problèmes fréquents

| Symptôme | Cause probable | Que faire |
| --- | --- | --- |
| `Démarrage refusé` + liste | un réglage de sécurité manque | corriger chaque ligne, redéployer |
| Le premier déploiement est rouge | normal avant les étapes 5 à 9 | continuer le guide |
| Le site s'ouvre mais `/api/health` répond 503 | la base n'accepte plus les écritures | vérifier le service MySQL et le volume |
| Liens des e-mails ou SMS faux | `PUBLIC_URL` différente de l'adresse réelle | la corriger, redéployer |
| Les e-mails ne partent pas | forfait non Pro, ou port 587 bloqué | passer au forfait Pro ; vérifier les variables `SMTP_*` |
| Message « variable `MySQL` introuvable » | le service MySQL ne s'appelle pas `MySQL` | le renommer `MySQL` |
| Facture plus élevée que prévu | trafic sortant (0,05 $ par Go), accès public MySQL laissé ouvert | désactiver l'accès public de la base |

## 20. Liste de contrôle avant d'ouvrir au public

- ☐ Le journal affiche « mode EXPLOITATION », sans point bloquant
- ☐ Le site s'ouvre en HTTPS depuis un téléphone en 4G, avec le cadenas
- ☐ `/api/health` répond `{"ok":true,…}` avec la bonne version
- ☐ Deux administrateurs avec double authentification activée
- ☐ Trois comptes Mobile Money configurés, équipe de validation créée
- ☐ SMS et e-mail testés avec un client fictif
- ☐ Achat réel de 1 $ réussi, billet scanné au portique
- ☐ Sauvegarde téléchargée et gardée hors de Railway ; `TNB_DATA_KEY` rangée hors de Railway
- ☐ Surveillance externe branchée sur `/api/health` (UptimeRobot, Better Stack…), alerte à deux personnes

## 21. Coût

Forfait Pro : 20 $ par mois, qui incluent 20 $ de consommation. Au-delà : mémoire 10 $ par Go et par mois, processeur 20 $ par vCPU et par mois, volume 0,15 $ par Go et par mois, trafic sortant 0,05 $ par Go (tarifs du 13 novembre 2026 : à revérifier sur railway.com). Pour une petite exploitation, comptez de l'ordre de 20 à 30 $ par mois.
