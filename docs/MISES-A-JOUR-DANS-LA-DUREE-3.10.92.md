# Ticket Nde Biso — Mettre à jour la plateforme dans la durée

Chris Kamanda · 16 novembre 2026 · application en version 3.10.92

Une plateforme qui vend des billets et fait transiter de l'argent ne se met pas à jour « quand on a le temps ». Ce guide donne **la méthode à suivre à chaque mise à jour**, du petit correctif à la nouvelle fonction, avec les contrôles avant, pendant et après, et le retour arrière si quelque chose se passe mal. Il part de la mise en ligne sur Railway (guide « Mise en ligne sur Railway, pas à pas »), et indique les différences pour un VPS avec Docker.

> **À propos des captures.** Les captures de ce guide sont **réelles** : l'écran Sauvegardes de l'application, le contrôle du site (19 points) et la réponse de santé du site, relevés sur une instance de démonstration le 16 novembre 2026. Je n'ai pas de captures de votre écran Railway (elles dépendent de votre compte) : pour ces écrans, un encadré **« Vous devez voir »** décrit ce qui doit apparaître.

## 1. Les sept règles d'or

| N° | Règle | Pourquoi |
| --- | --- | --- |
| 1 | **Toujours sauvegarder avant** de mettre à jour | c'est ce qui permet de revenir en arrière sans perdre une vente |
| 2 | **Jamais pendant un événement**, ni la veille, ni le lendemain d'un gros événement | portiques et ventes en ligne ne doivent pas être interrompus |
| 3 | **Une seule chose à la fois** | si quelque chose casse, on sait quoi |
| 4 | **Tester avant** sur une copie, pas sur le site réel | un défaut se découvre sans client |
| 5 | **Ne jamais changer** `TNB_DATA_KEY` ni les mots de passe de la base | sans la clé, les sauvegardes sont illisibles |
| 6 | **Noter** ce qui a été déployé, quand, par qui | pour savoir quoi annuler |
| 7 | **Surveiller 24 à 48 heures** après chaque mise à jour | un défaut peut n'apparaître qu'au premier gros achat |

## 2. Le cycle d'une mise à jour

![Le cycle d'une mise à jour : préparer, contrôler, essayer, sauvegarder, déployer, contrôler, surveiller](entreprise/images/mise-a-jour/cycle-mise-a-jour.png)

*Sept étapes, et un retour arrière à tout moment après le déploiement*

| Étape | Ce qu'on fait | Qui |
| --- | --- | --- |
| 1. Préparer | le changement est fait sur une **branche de travail**, jamais directement sur ce qui tourne | le développeur |
| 2. Contrôle automatique | tests et compilation sur GitHub (Actions) : tout doit être vert | automatique |
| 3. Essai limité | la nouvelle version tourne sur une **copie** (ordinateur local ou second projet), avec une sauvegarde restaurée | le développeur + un membre du personnel |
| 4. Sauvegarde | sauvegarde manuelle dans l'application **et** copie hors de Railway | l'Administrateur |
| 5. Déployer | fusion dans la branche de production, déploiement, hors événement | le développeur |
| 6. Contrôler | santé du site, connexion, un billet de test, les totaux de Finance | l'Administrateur |
| 7. Surveiller | alertes, journal d'audit, premiers achats réels | l'Administrateur |

## 3. Ce qui change et ce qui ne change jamais

| Change à chaque mise à jour | Ne change **jamais** |
| --- | --- |
| le code de l'application (la branche déployée) | `TNB_DATA_KEY` (la clé de chiffrement) |
| les écrans et les règles métier | les mots de passe de la base MySQL |
| les documents (guides, formations) | le nom du service de base `MySQL` sur Railway |
| l'application des agents (nouvelle APK éventuelle) | vos données : ventes, billets, comptes, reversements |

Au démarrage, l'application applique elle-même les petites mises à niveau de données prévues (par exemple, marquer d'anciens billets). **Il n'y a pas de commande de migration à lancer à la main.** C'est pourquoi la sauvegarde d'avant reste indispensable : une mise à niveau de données ne se défait pas toute seule.

> **Numéro de version.** Vous avez décidé de **garder le numéro 3.10.92**. Il reste donc le même d'une mise à jour à l'autre : il ne permet plus de distinguer deux déploiements. Pour savoir ce qui tourne, on s'appuie sur le **journal de déploiement** (section 10) : date, identifiant court du commit (7 caractères, visible dans l'onglet Deployments de Railway) et résultat.

## 4. Mettre à jour sur Railway, pas à pas

### 4.1 Avant de commencer (la veille ou le matin même)

1. **Vérifier le calendrier** : aucun événement en cours, ni aujourd'hui, ni demain. Choisir de préférence la nuit ou le début de matinée.
2. **Vérifier que le contrôle automatique est vert** sur GitHub (onglet Actions) pour le commit à déployer.
3. **Noter l'état actuel** : ouvrir `https://VOTRE-ADRESSE/api/health` et noter la réponse.

![La réponse de santé du site : ok, et la version](entreprise/images/mise-a-jour/capture-health.png)

*La réponse de `/api/health` : « ok » (la base accepte les écritures) et la version qui tourne*

> **Vous devez voir :** `{"ok":true,"version":"3.10.92"}`. Si « ok » est faux, **ne mettez pas à jour** : réglez d'abord le problème.

### 4.2 Sauvegarder

![Administration, Sauvegardes : sauvegarde manuelle, téléchargement, restauration](entreprise/images/guide-personnel/adm-sauvegardes.jpg)

*Administration → Sauvegardes (instance de démonstration)*

1. **Administration → Sauvegardes → Sauvegarde manuelle.**
2. **Téléchargez** la sauvegarde sur votre ordinateur et rangez-la **hors de Railway** (dossier chiffré, disque externe).
3. Dans Railway, vérifiez que la fonction **Backups** du service MySQL est active (onglet Backups) : c'est la seconde protection.
4. Vérifiez que `TNB_DATA_KEY` est bien dans votre gestionnaire de mots de passe.

> **Vous devez voir :** une nouvelle ligne datée du jour dans la liste des sauvegardes, et un fichier téléchargé de taille non nulle.

### 4.3 Déployer

**Méthode recommandée : une branche de production.**

1. Créez (une seule fois) une branche **`production`** sur GitHub, et connectez Railway à **cette** branche : Service → Settings → Source → Branch.
2. Pour une mise à jour : faites le changement sur une branche de travail, ouvrez une **demande d'intégration** vers `production`, attendez que le contrôle automatique soit vert, puis **fusionnez**.
3. Railway détecte le nouveau commit et lance le déploiement tout seul.

**Méthode simple (au début) :** continuer de connecter Railway à la branche actuelle, et y pousser les commits. C'est plus rapide, mais n'importe quel commit part en production : utilisez-la seulement pour de petits changements testés.

> **Vous devez voir :** dans **Deployments**, un nouveau déploiement « Building », puis « Active ». Le journal (View logs) finit par : `Ticket Nde Biso prêt … (données : MySQL) — mode EXPLOITATION`. L'ancien déploiement est remplacé par le nouveau.

Si le journal affiche **« Démarrage refusé »** suivi d'une liste, c'est le contrôle de sécurité : une variable manque ou est incorrecte. Corrigez chaque ligne, ou faites le retour arrière (section 4.5).

### 4.4 Contrôler après la mise à jour

Dans cet ordre :

1. **La santé** : `https://VOTRE-ADRESSE/api/health` répond `ok: true`.
2. **Le contrôle de déploiement** (depuis un ordinateur avec le dépôt) :

```bash
bash deploy/verifier-deploiement.sh https://VOTRE-ADRESSE
```

![Contrôle du site : 19 points sur 19](entreprise/images/mise-a-jour/capture-verifier.png)

*Résultat réel d'un contrôle complet : 19 points vérifiés (en-têtes de sécurité, zones protégées, fichiers sensibles non exposés)*

3. **La connexion** : l'Administrateur se connecte sur `/pro` avec sa double authentification.
4. **Un billet de test** : acheter ou émettre un billet, le **scanner** au portique avec l'application des agents.
5. **Les totaux de Finance** : ceux d'avant la mise à jour, à l'unité près (trésorerie, sommes dues, reversements en cours).
6. **Le journal d'audit** : aucune ligne inattendue.

> **Vous devez voir :** « CONFORME : 19 contrôles réussis », un billet qui se scanne, et des totaux identiques à ceux d'avant.

### 4.5 Revenir en arrière

| Situation | Que faire |
| --- | --- |
| Le déploiement échoue, ou le site ne démarre pas | Railway → **Deployments** → choisir le dernier déploiement qui marchait → **Redeploy** |
| Le site démarre mais un défaut apparaît (écran cassé, chiffre faux) | même chose : **Redeploy** de la version précédente, puis corriger sur une branche de travail |
| Les **données** semblent abîmées (totaux différents de la veille) | **ne continuez pas à vendre** ; arrêter le service ; **Administration → Sauvegardes → Restaurer** (une sauvegarde de sécurité est faite avant), ou restauration de la base depuis la sauvegarde de l'étape 4.2 |

Le retour arrière du code ne défait **pas** les mises à niveau de données déjà faites au démarrage : c'est la raison de la sauvegarde. Après un retour arrière, vérifiez de nouveau la santé et les totaux (section 4.4).

## 5. Variante : VPS avec Docker (méthode 6)

Sur un VPS installé avec `install.sh`, un script fait la mise à jour **avec retour arrière automatique** :

```bash
cd ~/TicketNdeBiso-serveur-*/deploy
bash mettre-a-jour.sh            # ou : bash mettre-a-jour.sh NOM-DE-LA-BRANCHE
```

Le script enchaîne sept étapes : contrôle de la configuration, **sauvegarde de la base** (`sauvegardes/avant-maj-AAAAMMJJ-HHMMSS.sql.gz`), mise de côté de l'image actuelle (`ticketndebiso:avant-maj`), récupération du code, construction et redémarrage, attente de la santé (2 minutes au plus), contrôle du site. **Si le site ne passe pas les contrôles, il remet l'ancienne version en service tout seul**, sans toucher à la base.

| À savoir | Détail |
| --- | --- |
| Le dossier doit être un `git clone` | sinon, déposez d'abord la nouvelle version dans le dossier |
| Des fichiers modifiés sur le serveur | le script s'arrête : enregistrez-les ou annulez-les avant |
| Après la mise à jour | refaire les contrôles de la section 4.4 |

## 6. Quand ne PAS mettre à jour

- un événement a lieu aujourd'hui, ou aura lieu demain (portiques, ventes en ligne) ;
- une **vente en ligne** est en cours ou une campagne vient de commencer ;
- des **reversements** sont en cours de validation à l'étape 3 ou 4 : attendez qu'ils soient payés ;
- le contrôle automatique n'est **pas vert** ;
- la sauvegarde d'avant n'a **pas** été faite et téléchargée ;
- vous êtes **seul** et pressé : une mise à jour demande de l'attention, pas de la précipitation.

## 7. Garder le code propre : branches, contrôle automatique, dépendances

| Sujet | Règle conseillée |
| --- | --- |
| **Branches** | `production` (ce que Railway déploie), une branche de travail par changement, fusion par demande d'intégration |
| **Contrôle automatique** | les tests et la compilation doivent être verts avant toute fusion. **Aujourd'hui il est bloqué** par la facturation du compte GitHub : tant qu'il l'est, la compilation de l'interface n'est faite qu'au déploiement sur Railway. Rétablissez la facturation pour retrouver ce garde-fou |
| **Dépendances** (bibliothèques) | une revue **par mois** : l'audit de dépendances du contrôle automatique signale les failles connues ; corriger les failles « élevées », jamais de mise à niveau majeure juste avant un événement |
| **Accès GitHub et Railway** | double authentification activée sur les deux comptes ; au plus deux personnes avec droit de fusion ; retirer l'accès d'une personne qui quitte l'équipe |
| **Secrets** | jamais dans le code ni dans un message : uniquement dans les variables Railway et le gestionnaire de mots de passe |

## 8. Mettre à jour l'application des agents (Android)

L'application « Ticket Nde Biso (agents) » est livrée à part (fichier APK, page **Releases** du dépôt).

1. Installer d'abord la nouvelle APK sur **un seul** téléphone de test, et vérifier la connexion et un scan.
2. Puis la déployer sur les autres téléphones, **avant** le jour de l'événement, jamais le jour même.
3. Vérifier qu'un scan **hors ligne** est bien envoyé au retour du réseau.

Une mise à jour du serveur ne demande pas toujours une nouvelle APK : n'en déployez une que si le changement l'exige.

## 9. Le calendrier de maintenance

| Quand | Quoi | Qui |
| --- | --- | --- |
| **Chaque jour** | surveillance externe de `/api/health` (UptimeRobot, Better Stack) : une alerte arrive par SMS et e-mail à deux personnes | automatique |
| **Chaque semaine** | télécharger une sauvegarde et la ranger hors de Railway ; lire le journal d'audit (comptes, reversements, modifications) | Administrateur |
| **Chaque semaine** | rapprocher les paiements en ligne avec le relevé FlexPay et le solde réel du compte d'encaissement | Chef d'entreprise + Admin financier |
| **Chaque mois** | **exercice de restauration** : restaurer la dernière sauvegarde sur une machine vide et vérifier un billet récent et les totaux ; notez la durée, c'est votre vrai délai de reprise | Administrateur |
| **Chaque mois** | revue des dépendances et des failles ; revue des comptes du personnel (départs, accès) | développeur + Administrateur |
| **Avant chaque gros événement** | pas de mise à jour pendant la semaine ; test de charge si l'affluence dépasse les chiffres habituels ; APK à jour sur les téléphones | Administrateur |
| **Chaque trimestre** | relire les tarifs, le contrat et les textes publics ; revoir les coûts Railway | Chef d'entreprise |
| **Chaque année** | renouveler le nom de domaine ; vérifier le contrat FlexPay ; revoir la copie de `TNB_DATA_KEY` | Chef d'entreprise |

## 10. Le journal de déploiement (modèle)

Tenez ce tableau dans un fichier partagé : il remplace le numéro de version, que vous gardez fixe.

| Date | Identifiant du commit | Changement | Fait par | Sauvegarde faite | Contrôles | Résultat |
| --- | --- | --- | --- | --- | --- | --- |
| 2026-11-17 | `abc1234` | exemple : correctif d'un texte | nom | ☑ | 19/19, billet scanné | réussi |
|  |  |  |  | ☐ |  |  |
|  |  |  |  | ☐ |  |  |

## 11. La fiche de contrôle d'une mise à jour

**Avant**

- ☐ Aucun événement aujourd'hui ni demain
- ☐ Contrôle automatique vert pour le commit à déployer
- ☐ `/api/health` : ok, version notée
- ☐ Sauvegarde manuelle faite, **téléchargée** et rangée hors de Railway
- ☐ Fonction Backups de MySQL active
- ☐ `TNB_DATA_KEY` présente dans le gestionnaire de mots de passe

**Pendant**

- ☐ Déploiement « Active », journal « mode EXPLOITATION »
- ☐ Pas de « Démarrage refusé »

**Après**

- ☐ `/api/health` : ok
- ☐ `verifier-deploiement.sh` : 19 contrôles réussis
- ☐ Connexion Administrateur avec double authentification
- ☐ Billet de test scanné au portique
- ☐ Totaux de Finance identiques à ceux d'avant
- ☐ Journal d'audit sans ligne inattendue
- ☐ Journal de déploiement rempli
- ☐ Surveillance renforcée pendant 24 à 48 heures

## 12. Dépannage

| Symptôme | Cause probable | Que faire |
| --- | --- | --- |
| « Démarrage refusé » + liste | variable manquante ou incorrecte | corriger chaque ligne, redéployer ; sinon retour arrière |
| Le déploiement reste en rouge | erreur de construction | lire le journal de construction ; retour arrière |
| `/api/health` répond 503 | la base n'accepte plus les écritures | vérifier le service MySQL et le volume ; ne pas vendre |
| Les totaux de Finance ont changé | mise à niveau de données ou défaut | arrêter les ventes ; comparer avec la sauvegarde ; restaurer si besoin |
| Les e-mails ou SMS ne partent plus | variables `SMTP_*` ou `AT_*` modifiées | vérifier les variables Railway |
| Les téléphones des agents n'arrivent plus à se connecter | adresse du serveur ou certificat | vérifier l'adresse saisie dans l'application |
| Un scan hors ligne n'est pas remonté | réseau ou version de l'APK | reconnecter le téléphone ; vérifier l'APK |
| Le contrôle automatique GitHub ne démarre pas | facturation bloquée | rétablir la facturation du compte |

## 13. En résumé

1. **Sauvegarder, tester, déployer hors événement, contrôler, surveiller.**
2. **Retour arrière rapide** (Railway : Redeploy ; VPS : automatique) ; restauration si les données sont touchées.
3. **Ne jamais changer** `TNB_DATA_KEY` ni les mots de passe de la base.
4. **Un journal de déploiement** remplace le numéro de version fixe.
5. **Un exercice de restauration chaque mois** : c'est la seule preuve que vos sauvegardes servent à quelque chose.
