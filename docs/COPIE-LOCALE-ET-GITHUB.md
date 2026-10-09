# Garder Ticket Nde Biso sur votre ordinateur et le retirer de GitHub

Le **Projet Final** (`TicketNdeBiso-Projet-Final-vX.zip`) contient tout ce qu'il faut pour héberger, modifier et reconstruire l'application sans GitHub. Ce guide explique :
- quoi garder ;
- comment le vérifier ;
- comment retirer le projet de GitHub sans rien perdre.

---

## 1. Contenu du Projet Final

| Dossier | Contenu | Sert à |
|---|---|---|
| `1-Serveur/` | `TicketNdeBiso-serveur-vX.zip` (application compilée et pilote MySQL inclus) et `installer-sans-docker.sh` | héberger sans Docker (route C), ou lancer sur un PC Windows |
| `2-Code-source/` | `TicketNdeBiso-source-vX.zip` : tout le code (web, serveur, Android, déploiement, documentation) | héberger avec Docker (routes A et B), modifier l'application |
| `3-Application-Android/` | `TicketNdeBiso-Scan-vX.apk`, signée avec votre clé | installer sur les téléphones des agents |
| `4-Documentation/` | manuel utilisateur et guide de déploiement (PDF), guides détaillés (Markdown) | utiliser et installer |
| `5-Historique-Git/` | `KolaPos.bundle` : tout l'historique des modifications | retrouver une ancienne version, ou republier le dépôt plus tard |
| `LISEZ-MOI-D-ABORD.txt` | le point de départ | — |

---

## 2. Ce qui n'est PAS dans le Projet Final

Ces éléments ne sont pas dans le Projet Final, et c'est voulu. Gardez-les vous-même, en lieu sûr : clé USB chiffrée, coffre-fort de mots de passe.

| Élément | Où il est | Pourquoi c'est important |
|---|---|---|
| `kolapass-release.jks` et ses mots de passe (`cle-signature-android.txt`) | votre ordinateur, là où vous les avez créés | sans cette clé, impossible de publier une mise à jour de l'application Android déjà installée |
| La configuration de production (`deploy/.env.production` ou `/etc/ticketndebiso/ticketndebiso.env`) | sur le serveur | elle contient les mots de passe MySQL et les clés FlexPay |
| La clé de chiffrement `TNB_DATA_KEY` | dans la configuration du serveur **et** dans votre coffre-fort | sans elle, les sauvegardes chiffrées sont illisibles, même pour vous |
| Vos données (base MySQL et sauvegardes) | sur le serveur | Administration → Sauvegardes → Télécharger |

---

## 3. Vérifier la copie avant de toucher à GitHub

1. Décompressez `TicketNdeBiso-Projet-Final-vX.zip` sur votre ordinateur, par exemple dans `Documents\TicketNdeBiso`.
2. Ouvrez `4-Documentation/Manuel-utilisateur.pdf` : il doit s'afficher avec ses captures.
3. **Test de l'application** :
   - décompressez `1-Serveur/TicketNdeBiso-serveur-vX.zip` ;
   - installez Node.js LTS (https://nodejs.org) ;
   - double-cliquez sur `demarrer-windows.bat` ;
   - ouvrez http://localhost:3000/pro : l'écran d'installation doit apparaître.
4. **Test du code source** : décompressez `2-Code-source/TicketNdeBiso-source-vX.zip`. Vous devez voir les dossiers `src`, `server`, `android`, `deploy` et `docs`.
5. **Test de l'historique** (facultatif, si Git est installé). Lancez `git clone 5-Historique-Git/KolaPos.bundle test-historique`, puis `git -C test-historique log --oneline`. La liste des versions doit s'afficher.
6. **Deux copies au moins.** Faites une deuxième copie du Projet Final sur un autre support : clé USB, disque externe, Google Drive ou OneDrive.

---

## 4. Retirer le projet de GitHub

### 4.1 Option recommandée : rendre le dépôt privé

Personne d'autre que vous ne le voit, et vous gardez une copie de secours en ligne.

GitHub → dépôt `kams77/KolaPos` → **Settings** → **General** → tout en bas, **Danger Zone** → **Change repository visibility** → **Make private**.

### 4.2 Supprimer complètement le dépôt

> **Irréversible.** Faites-le seulement après les vérifications de la section 3.

1. GitHub → dépôt `kams77/KolaPos` → **Settings** → **General**.
2. Tout en bas, **Danger Zone** → **Delete this repository**.
3. Confirmez, puis tapez `kams77/KolaPos` quand GitHub le demande.

La suppression efface tout ce que le dépôt contenait sur GitHub :
- le code et l'historique ;
- les *Releases* (APK et paquets serveur) ;
- l'historique des compilations automatiques (*Actions*) ;
- les secrets enregistrés : clé de signature Android encodée et mots de passe.

### 4.3 Nettoyer les accès (dans tous les cas)

- **Jeton d'accès personnel.** Un jeton `ghp_…` a été partagé au début du projet. Supprimez-le : GitHub → photo de profil → **Settings** → **Developer settings** → **Personal access tokens** → supprimez chaque jeton inutile.
- **Applications autorisées.** GitHub → **Settings** → **Applications** :
  - onglet **Installed GitHub Apps** ;
  - pour chaque application qui a accès au dépôt (par exemple Claude), cliquez sur **Configure** et retirez le dépôt, ou désinstallez l'application.
- **Clés SSH.** GitHub → **Settings** → **SSH and GPG keys** : supprimez les clés que vous n'utilisez plus.

### 4.4 Après la suppression

Sans GitHub, voici ce qui change :

| Avant (avec GitHub) | Maintenant (sans GitHub) |
|---|---|
| APK compilé automatiquement | compilé sur votre ordinateur avec Android Studio : `android/README.md` du code source |
| `installer-sans-docker.sh` télécharge la dernière version | il utilise le paquet `TicketNdeBiso-serveur-vX.zip` posé à côté de lui |
| `git clone` / `git pull` sur le serveur | copie du `TicketNdeBiso-source-vX.zip` par `scp` ou WinSCP (guide de déploiement, section 2.5) |

Le site en production **ne dépend pas de GitHub** : il continue de fonctionner normalement.

---

## 5. Retrouver ou republier l'historique plus tard

**Reconstituer le dépôt complet sur votre ordinateur :**

```bash
git clone KolaPos.bundle ticketndebiso
cd ticketndebiso
git log --oneline          # toutes les versions
```

**Le republier sur un nouveau dépôt privé** (GitHub, GitLab, Bitbucket…) :

1. Créez un dépôt vide et privé chez l'hébergeur de votre choix.
2. Dans le dossier `ticketndebiso` créé ci-dessus :

```bash
git remote set-url origin https://github.com/VOTRE_COMPTE/NOUVEAU_DEPOT.git
git push --all origin && git push --tags origin
```

Pour retrouver la compilation automatique de l'APK, ajoutez les secrets `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS` et `KEY_PASSWORD` dans le nouveau dépôt : **Settings → Secrets and variables → Actions**.
