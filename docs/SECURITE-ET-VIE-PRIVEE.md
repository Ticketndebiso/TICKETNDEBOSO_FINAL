# Sécurité des données et vie privée — Ticket Nde Biso v2.6.0

Ce document présente les audits de la plateforme (octobre 2026) : comment les données des utilisateurs sont protégées, ce qui a été corrigé dans les versions 2.2.0, 2.2.2, 2.3.1, 2.3.4 (volatilité des données et tests d'attaque) et 2.4.4 (audit final avant XAMPP), qui voit quoi, et ce qui reste à faire de votre côté avant la mise en service.

---

## 1. Les données traitées

| Qui | Données | Où |
|---|---|---|
| **Clients** (acheteurs en ligne) | nom, téléphone (identifiant), e-mail facultatif, mot de passe, commandes, numéro Mobile Money du paiement, noms sur les billets | base MySQL |
| **Personnel** (administrateurs, organisateurs, agents) | nom, identifiant, téléphone, mot de passe, secret de double authentification | base MySQL |
| **Billets** | code, nom et téléphone du porteur, prix, signature HMAC, date et porte d'entrée | base MySQL ; copie réduite sur les téléphones des agents (hors ligne) |
| **Paiements** | référence, montant, statut — **jamais** le code PIN Mobile Money ni le numéro de carte (saisis chez FlexPay) | base MySQL |
| **Organisateurs inscrits en ligne** (v2.3) | structure, responsable, e-mail (identifiant), téléphone, coordonnées de transfert (opérateur ou banque, numéro, titulaire), date, version et adresse IP de l'acceptation du contrat | base MySQL |
| **Visiteurs du formulaire « Nous contacter »** (v2.3) | nom, e-mail ou téléphone, sujet, message | base MySQL ; supprimés après la durée de conservation |
| **Photos des événements** (v2.3) | image publique de l'événement ; métadonnées (position GPS, appareil) retirées à l'enregistrement | base MySQL (collection « media ») |

---

## 2. Ce que l'audit a vérifié et trouvé solide

- **Injections SQL** : toutes les requêtes sont paramétrées.
- **XSS** : React échappe tout ; aucun HTML injecté.
- **Sessions** : jetons aléatoires de 256 bits, stockés uniquement sous forme d'empreinte ; cookie `HttpOnly`, `Secure`, `SameSite=Strict` ; expiration après inactivité.
- **CSRF** : chaque requête doit porter l'en-tête de l'application (`X-Requested-With`).
- **Contrôle d'accès** : chaque route vérifie le rôle ; un organisateur ne voit que ses événements, un client que ses billets ; impossible de lire la commande d'un autre en changeant l'identifiant dans l'adresse.
- **Billets** : signés HMAC-SHA256 ; la page publique d'un billet exige la signature.
- **FlexPay** : l'état d'un paiement est toujours redemandé à FlexPay avant d'émettre un billet (un faux « retour de paiement » ne sert à rien).
- **En-têtes** : HSTS, `X-Frame-Options: DENY`, CSP, `nosniff`.
- **Mode exploitation** (`APP_ENV=production`) : le serveur refuse de démarrer avec un réglage dangereux.

---

## 3. Failles corrigées dans la version 2.2.0

| # | Problème trouvé | Risque | Correction |
|---|---|---|---|
| 1 | Les téléphones des agents recevaient la **signature** de chaque billet | un agent malveillant pouvait fabriquer de faux QR codes valides | les agents reçoivent une vue réduite : ni signature, ni téléphone, ni prix (liste blanche, aussi dans les réponses de scan) |
| 2 | **Sauvegardes en clair**, avec la clé de signature et les sessions | une sauvegarde volée = toutes les données + possibilité de fabriquer des billets | sauvegardes **chiffrées AES-256-GCM** (`.json.gz.enc`) avec `TNB_DATA_KEY`, fichiers en `0600` ; copie du jour sans sessions |
| 3 | Clé de signature des billets et secrets 2FA **en clair dans la base** | une copie de la base permettait de fabriquer des billets et de générer les codes 2FA | chiffrés avec `TNB_DATA_KEY` au démarrage ; démarrage refusé si la clé ne correspond pas |
| 4 | Messages de connexion différents selon que le compte existe ou non | liste des numéros de clients devinable | message et blocage **identiques** dans tous les cas |
| 5 | N'importe qui pouvait **bloquer le compte** d'un autre (5 essais faux) | panne volontaire d'un administrateur le jour d'un événement | blocage par (compte + adresse) : l'attaquant se bloque lui-même ; garde-fou global à 25 essais |
| 6 | L'export CSV des billets contenait les **signatures** | fuite par un simple fichier Excel partagé | colonne retirée ; cellules protégées contre l'injection de formules |
| 7 | Les agents recevaient le téléphone des organisateurs et les prix | données inutiles au contrôle | vues réduites des événements et du journal |
| 8 | Mots de passe : PBKDF2 à 150 000 itérations | cassage plus rapide en cas de vol de la base | **600 000 itérations** (recommandation OWASP) ; mise à niveau automatique à la connexion |
| 9 | Le retour FlexPay pouvait associer un faux numéro de commande | blocage d'une commande | numéro adopté seulement si FlexPay le confirme |
| 10 | Désactivation 2FA rejouable avec un ancien code | — | codes déjà utilisés refusés |
| 11 | Double authentification **facultative** pour le personnel | un mot de passe volé suffisait | réglage « 2FA obligatoire » (`REQUIRE_2FA=true` ou Administration → Paramètres) : écran d'activation imposé |
| 12 | L'application Android acceptait `http://` sur Internet | mot de passe des agents en clair | `http://` refusé hors réseau local (192.168.x, 10.x, 172.16-31.x) |
| 13 | Le journal de Caddy enregistrait les liens complets des billets | quiconque lit le journal peut afficher les billets | filtre : le paramètre `s=` (signature) et les cookies ne sont plus écrits |
| 14 | Un chemin piégé (`/api/auth/../state`) pouvait contourner la 2FA obligatoire *(trouvé par la relecture indépendante)* | accès sans 2FA | exemption limitée à 5 routes exactes, sur le chemin normalisé |
| 15 | L'anonymisation automatique pouvait bloquer le serveur (calcul clients × commandes) | gel de plusieurs dizaines de secondes | un seul passage sur les données |

### Corrections de la version 2.2.2 (deuxième audit, octobre 2026)

| # | Problème trouvé | Risque | Correction |
|---|---|---|---|
| 16 | Le portique acceptait un billet sur son **code seul**, sans signature, et chaque agent recevait **tous les codes** des événements actifs | un agent malhonnête (ou un téléphone volé) pouvait faire entrer des gens avec des codes encore valides : la correction n° 1 était contournée | les agents ne reçoivent plus que le code **abrégé** (`E01-•••••••567`) et une **empreinte** de la signature du QR, qui suffit au contrôle hors ligne sans permettre de fabriquer un QR. Un code tapé à la main reste accepté **en ligne**, signalé « Saisie manuelle » dans le journal et limité à **30 par agent et par heure** ; hors ligne, seuls les QR se vérifient. À la synchronisation, la signature des QR lus hors ligne est revérifiée par le serveur |
| 17 | Après la suppression d'un compte client, le **journal des scans** gardait son nom | droit à l'effacement incomplet | entrées du journal liées au billet (`passId`) ; effacement aussi par code pour les anciennes entrées |
| 18 | Une connexion réussie **remettait à zéro** le compteur d'échecs de l'adresse | il suffisait d'alterner avec son propre compte client pour essayer des mots de passe sans limite | seuls les échecs comptent, et une connexion réussie ne les efface plus |
| 19 | 25 échecs depuis 5 adresses **bloquaient le compte** 15 minutes | bloquer un administrateur le jour d'un événement | plus de blocage global : les adresses qui ont déjà échoué n'ont plus droit qu'à un essai toutes les 10 s (toutes ensemble) ; le titulaire, depuis sa propre adresse, passe toujours ; l'administrateur est prévenu (« Connexion ralentie ») |
| 20 | Le mode exploitation n'exigeait ni la **2FA obligatoire** ni `TRUST_PROXY` | serveur en production sans 2FA ; limites par adresse inopérantes derrière le proxy | `APP_ENV=production` refuse de démarrer sans `REQUIRE_2FA=true` et `TRUST_PROXY=true` |
| 21 | Les **actions critiques** d'un administrateur ne demandaient aucune confirmation | une session volée ou un poste resté ouvert suffisait pour tout réinitialiser ou tout télécharger | mot de passe **et** code 2FA redemandés (valables 5 minutes) pour : réinitialiser un mot de passe ou une 2FA, changer un rôle, désactiver ou effacer un compte, créer un administrateur, télécharger, restaurer ou supprimer une sauvegarde, décider d'un reversement, lever la 2FA obligatoire. 5 confirmations erronées ferment la session |

**Mise à jour** : installez la nouvelle application Android des agents. L'ancienne fonctionne encore en ligne, mais plus hors ligne (elle ne reçoit plus les codes).

---

## 3 bis. Audit final de la version 2.3.1 (octobre 2026)

### Ce qui a été relu

Tout le serveur (authentification, sessions, API, contrôle des droits, données, sauvegardes, chiffrement, paiements, stockage MySQL et fichier, démarrage), l'application web (site public, espace professionnel, stockage dans le navigateur), l'application Android des agents, les configurations de déploiement (Docker, Caddy, Synology, sans Docker), l'historique Git (aucun secret réel trouvé) et les documents. Chaque correction est vérifiée par un test automatique (`server/tests/audit-final.test.mjs`).

### Qui voit quoi

| Donnée | Visiteur | Client | Agent | Organisateur | Administrateur |
|---|---|---|---|---|---|
| Événements validés (titre, date, lieu, prix, photo) | ✓ | ✓ | ✓ (sans prix) | ses événements | tout |
| Nom et téléphone des acheteurs | — | les siens | nom seul (contrôle à l'entrée) | ses événements | tout |
| Numéro Mobile Money qui a payé | — | le sien | — | **— (retiré en 2.3.1)** | tout (rapprochement des paiements) |
| Code complet et signature des billets | — | les siens | **— (empreinte seulement)** | ses événements | tout |
| Coordonnées de transfert d'un organisateur | — | — | — | les siennes | tout |
| Messages « Nous contacter » | — | — | — | — | tout |
| Journal d'audit, comptes, sauvegardes | — | — | — | — | tout (téléchargement : identité confirmée) |

### Failles corrigées dans la version 2.3.1 (et 2.3.2 pour le n° 29)

| # | Problème trouvé | Risque | Correction |
|---|---|---|---|
| 22 | Les organisateurs recevaient le **numéro Mobile Money** qui avait payé chaque commande, et des détails de la passerelle | donnée financière inutile à l'organisation de l'événement, exposée chez un tiers | retirés de la vue des organisateurs ; seul l'administrateur les voit |
| 23 | Un organisateur inscrit en ligne pouvait créer **sans limite** des événements (et leurs photos) avant toute validation | encombrement de la base par des comptes factices | 3 événements préparés au plus tant que le compte n'est pas validé ; ensuite 10 nouveaux par 24 h (voir n° 39) |
| 24 | Les **photos** envoyées directement à l'API gardaient leurs métadonnées EXIF | position GPS et appareil de l'organisateur publiés sur la billetterie | métadonnées retirées par le serveur (en plus de la compression dans le navigateur) |
| 25 | Le contrat (article 7.3) limite les reversements **avant l'événement**, mais l'application ne le faisait pas | un organisateur inscrit en ligne pouvait tout retirer avant l'événement, sans réserve pour rembourser les acheteurs en cas d'annulation | plafond appliqué (50 % par défaut, réglable : Administration → Tarifs et contact) ; le reste est reversable après l'événement |
| 26 | Les **adresses IP** restaient sans limite de durée dans le journal d'audit et sur l'acceptation du contrat | donnée personnelle conservée trop longtemps | masquées après la durée de conservation (date et version de l'acceptation gardées) |
| 27 | La **copie quotidienne** du stockage fichier (`data/sauvegardes/kolapass-AAAA-MM-JJ`) était en clair | une copie du disque exposait toutes les données | chiffrée avec `TNB_DATA_KEY` (`.json.gz.enc`) ; les anciennes copies en clair disparaissent au bout de 14 jours (supprimez-les à la main pour aller plus vite) |
| 28 | Politique de confidentialité muette sur les nouvelles données (formulaire de contact, organisateurs) | information des personnes incomplète | page `/confidentialite` complétée |
| 29 | Le **contrat** et l'**accord de partenariat** étaient lisibles par tous (adresse publique de l'API, liens du site, et texte intégré au code JavaScript du site) | documents commerciaux confidentiels exposés à la concurrence | textes rangés côté serveur (`server/modeles/`) et remis aux seuls organisateurs connectés et à l'administrateur ; épinglés sur l'écran d'accueil de l'organisateur, lecture et acceptation obligatoires avant toute opération ; plus aucune trace sur le site public |

### Points vérifiés et solides

- **Injections** : requêtes SQL paramétrées ; aucune construction de HTML (React), y compris pour le contrat affiché (lecteur Markdown sans HTML) et les messages de contact.
- **Fichiers envoyés** : photos limitées à JPEG, PNG, WebP de 700 Ko, type vérifié sur les premiers octets, servies avec `nosniff` et une politique de sécurité « rien d'autre » ; jamais de SVG.
- **Sessions** : jeton de 256 bits stocké sous forme d'empreinte, cookie `HttpOnly`, `Secure`, `SameSite=Strict` ; fermées au changement de mot de passe, à la réinitialisation, à la suspension, à la suppression du compte.
- **Requêtes d'un autre site** (CSRF) : impossibles (cookie `SameSite=Strict` et en-tête obligatoire) ; aucune autorisation CORS.
- **Formulaire de contact** : 5 messages par heure et par adresse, champ piège contre les robots, 5 000 messages au plus.
- **Secrets** : aucun mot de passe, jeton FlexPay ni clé réelle dans le dépôt ni dans son historique.

### Risques résiduels (acceptés pour la phase de test, à traiter ensuite)

1. ~~Numéros et e-mails non vérifiés~~ : **traité en 2.4.0** (voir « Vérification des comptes » ci-dessous).
2. **Mot de passe oublié** : procédure manuelle par l'assistance (voir section 6).
3. **Téléphones des agents** : la liste des billets (noms des porteurs) et la session sont gardées dans l'espace privé de l'application, chiffré par Android (chiffrement du stockage, obligatoire depuis Android 10). Exigez un verrouillage d'écran sur ces téléphones et déconnectez-vous après l'événement (la liste est effacée).
4. **Organisateurs** : ils ne peuvent pas supprimer eux-mêmes leur compte (données comptables à conserver) ; l'administrateur le désactive sur demande, une fois les reversements soldés.
5. **Dépôt GitHub public** : le code, le business plan et les modèles de contrat sont lisibles par tous. Passez le dépôt en privé (*Settings → Danger Zone → Change visibility*).
6. **Contrat et accord de partenariat** : modèles avec des passages entre crochets ; à compléter, faire relire par un avocat, puis publier depuis l'administration avant d'ouvrir les inscriptions d'organisateurs.

---

## 3 ter. Audit 2.3.4 : volatilité des données et tests d'attaque (octobre 2026)

**Méthode.** Pannes **réellement provoquées** sur un serveur en marche : processus tué sans prévenir (`kill -9`, comme une coupure de courant) juste après des ventes et des entrées, fichier de données coupé en deux, journal coupé en pleine écriture, disque qui refuse d'écrire, volume de données absent. Puis mesures sur une base de 150 000 billets et 225 000 scans. Puis **attaques** menées contre l'API avec de vrais comptes : organisateurs malveillants, clients, agents, opérations lancées en même temps pour provoquer des courses.

**Mesure de départ.** 20 ventes confirmées au guichet, puis serveur coupé : **les 20 billets avaient disparu** au redémarrage. Le client avait payé et avait son billet, mais celui-ci était refusé à l'entrée. Dans la version 2.3.4, avec la même expérience, **aucun billet n'est perdu**.

### Failles corrigées dans la version 2.3.4

| # | Problème trouvé | Conséquence | Correction |
| --- | --- | --- | --- |
| 30 | Les opérations étaient **confirmées avant d'être enregistrées** : en mémoire d'abord, puis écrites au plus une fois par seconde (fichier et MySQL) | une coupure de courant, un plantage ou un redémarrage forcé effaçait les dernières ventes, entrées, commandes payées et reversements, alors qu'ils avaient été confirmés (billet remis, argent encaissé, entrée accordée : le billet pouvait resservir) | **écriture durable** : une opération n'est confirmée qu'une fois **enregistrée** (fichier forcé sur le disque, ou transaction MySQL validée). Les opérations rapprochées partagent un même enregistrement : environ 2 à 5 ms par scan |
| 31 | Une opération qui échouait **à mi-chemin** (erreur, bogue) laissait ses premières modifications en mémoire, et elles étaient enregistrées ensuite | places comptées sans billet, journal incohérent | **transactions** : en cas d'échec, toutes les modifications de l'opération sont annulées |
| 32 | **Toute la base** était relue et réécrite à chaque enregistrement (MySQL : chaque ligne comparée ; fichier : tout le fichier réécrit) | à 150 000 billets, **0,6 à 0,7 s de blocage par seconde** : portiques ralentis au moment de l'affluence, puis serveur saturé | seules les **lignes modifiées** sont écrites (suivi des modifications) : 40 scans = 160 lignes, au lieu de toute la base. Stockage fichier : un **journal** (`kolapass.journal`) reçoit les modifications, et il est replié dans `kolapass.json` toutes les 10 minutes et à l'arrêt |
| 33 | **Stockage en panne** (MySQL arrêté, disque plein) : le serveur continuait à confirmer les opérations, gardées en mémoire seulement | une coupure pendant la panne effaçait tout ce qui avait été fait depuis son début | écritures **refusées (503)** tant que le stockage ne répond pas, avec un nouvel essai automatique et `/api/health` en 503 (supervision). Les opérations en cours ne sont confirmées qu'une fois enregistrées. Les lectures continuent |
| 34 | Fichier de données **endommagé** : arrêt du serveur sans explication. Fichier **absent** (volume Docker non monté, mauvais `DATA_DIR`) : création silencieuse d'une base vide avec une **nouvelle clé de signature** | tous les billets déjà vendus devenaient invalides ; la vraie base risquait d'être écrasée | démarrage **refusé** avec un message clair qui indique la copie du jour à utiliser ; le fichier endommagé n'est jamais écrasé. Aucune base vide n'est créée à côté de sauvegardes existantes. Une ligne de journal coupée par une panne (opération jamais confirmée) est ignorée ; une ligne illisible au milieu du journal arrête le démarrage |
| 35 | Fichiers écrits **sans être forcés sur le disque** (`fsync`) | après une coupure de courant, fichier de données vide possible (selon le système de fichiers) | `fsync` du fichier et du dossier ; copie du jour écrite de la même façon (fichier temporaire, puis renommage) |
| 36 | Vérification de l'unicité des codes de billets **billet par billet sur toute la base** | une plage de 5 000 billets sur une base de 150 000 bloquait le serveur plusieurs secondes | vérification instantanée (index des codes construit une fois par opération) |
| 37 | Application **Android** : une réponse « serveur en panne » (502 ou 504 du proxy quand le serveur est arrêté, 503 quand la base est indisponible) affichait « ERREUR » | file bloquée à l'entrée alors que le mode hors ligne existe | toute réponse 5xx bascule en **contrôle hors ligne** (comme sans réseau) ; les scans restent en attente jusqu'à la synchronisation |
| 38 | **Fraude au reversement** : un organisateur pouvait **avancer dans le passé** la date d'un événement déjà vendu (sans validation depuis la 2.3.3) | il retirait alors **85 $ sur 90** avant le vrai concert, en contournant le plafond du contrat (article 7.3) | l'organisateur peut **reporter** un événement vendu, pas l'avancer ; seul l'administrateur le peut |
| 39 | **Inondation** par un organisateur validé (compte piraté ou malveillant) : 60 000 billets générés en 5 s, événements illimités publiés aussitôt | saturation de la mémoire du serveur, site public envahi | pour les organisateurs inscrits en ligne : **10 nouveaux événements par 24 h**, **120 000 places** au plus par événement, **30 000 billets** émis au guichet et en plages par 24 h. L'administrateur n'est pas limité |
| 40 | Corps JSON acceptés avec les clés `__proto__` et `constructor` | aucune exploitation trouvée (défense en profondeur contre la pollution de prototype) | ces clés sont retirées de toutes les requêtes et des sauvegardes importées |

### Attaques tentées et repoussées

- **Courses** :
  - 12 clients achètent les 5 dernières places au même instant → 5 commandes, aucune survente ;
  - la même commande confirmée 3 fois en même temps → billets émis une seule fois ;
  - le même billet présenté à 4 portiques à la fois → une seule entrée ;
  - 5 demandes de reversement simultanées → plafond respecté.
- **Accès croisés** : un organisateur tente de modifier, photographier, vendre, générer des plages ou demander un reversement sur l'événement d'un autre, de valider son propre compte, de changer sa formule ou de modifier les réglages. Les 11 tentatives sont refusées, et il ne voit ni les événements ni les coordonnées bancaires des autres.
- **Champs imposés** :
  - à la création d'un événement, propriétaire, commission, identifiant, statut et ventes envoyés par l'organisateur sont ignorés ;
  - un compte en attente ne peut pas vendre en ligne (commande directe refusée).
- **Fichiers piégés** : un SVG avec script, ou du HTML déguisé en PNG, est refusé.
- **Vues** : un client ne voit pas la commande d'un autre ; un agent ne reçoit ni signatures ni coordonnées bancaires.

### Risques restants de l'audit 2.3.4, traités dans la version 2.3.5

| Risque | Traitement |
| --- | --- |
| **Base en mémoire** (environ 1 Go par million de billets) | **Archivage** (Administration → Contrôle → Archives). Un événement terminé depuis plus de 30 jours, sans paiement, remboursement ni reversement en cours et dont le solde est reversé, quitte la base : billets, scans, commandes, plages, reversements et photo. Ils sont rangés dans `BACKUP_DIR/archives/`, dans un fichier compressé et chiffré (`TNB_DATA_KEY`), avec une empreinte SHA-256 et une copie dans `BACKUP_MIRROR_DIR`. Les données personnelles sont **anonymisées** dans l'archive. L'événement garde un résumé (billets, entrées, recette, commission, reversements). La restauration est possible à tout moment, sans les noms. L'écran indique la taille de la base et la mémoire du serveur. |
| **Recherche d'un billet** par parcours de la liste | **Index des codes** : un scan durable prend 0,7 ms à 150 000 billets (3 600 scans/s), quelle que soit la taille de la base. Les codes neufs sont aussi vérifiés par l'index. |
| **Deux serveurs sur la même base MySQL** | **Verrou exclusif** (`GET_LOCK`), tenu pendant toute la vie du serveur. Un second serveur refuse de démarrer. Le verrou d'un serveur éteint brutalement se libère en 60 s, et le redémarrage l'attend jusqu'à 75 s (`MYSQL_LOCK_WAIT_S`). Un serveur qui perd son verrou au profit d'un autre s'arrête aussitôt (ses opérations confirmées sont déjà enregistrées). |
| **Copie externe du stockage fichier** | `deploy/sauvegarde.sh` copie `kolapass.journal` puis `kolapass.json`. Les lignes du journal sont numérotées, donc jamais rejouées deux fois. |
| **MySQL indisponible pendant un événement** | Comportement voulu : les ventes sont refusées pendant la panne plutôt que confirmées sans être enregistrées, et les portiques passent hors ligne. Supervisez `/api/health` (503 pendant la panne). |

### Vérification des comptes (2.4.0)

| Point | Mesure |
| --- | --- |
| Client inscrit avec le numéro de quelqu'un d'autre | code à 6 chiffres par **SMS** ; tant qu'il n'est pas saisi, le compte ne peut rien faire (ni achat, ni données) |
| Organisateur avec un faux téléphone ou une fausse adresse | **SMS + e-mail** obligatoires avant le contrat, les événements et les reversements |
| Devinette du code | 6 chiffres, valable 10 min, 5 essais, puis nouveau code obligatoire ; codes conservés sous forme d'empreinte seulement |
| Harcèlement d'un numéro, coût des SMS | un renvoi par minute, 5 codes par heure et par compte, limites par adresse IP |
| Numéro « réservé » par un inconnu | un compte jamais vérifié est remplacé par une nouvelle inscription après 30 minutes (sauf achat) ; un compte vérifié ne l'est jamais |
| SMS ou e-mail qui n'arrive pas | l'administrateur peut marquer un canal comme vérifié après contrôle (confirmation d'identité, journal d'audit) |
| Faux serveur de messagerie | certificat TLS vérifié avant l'envoi du mot de passe SMTP ; adresses piégées (sauts de ligne) refusées |
| Exploitation | démarrage refusé sans SMS ni e-mail configurés (ou `VERIFICATION=off`, choix explicite) ; mode « codes dans le journal » interdit |

### Compteur de visiteurs (2.4.2)

| Point | Choix |
| --- | --- |
| Ce qui est compté | visiteurs uniques de la page d'accueil, aujourd'hui, cette semaine (lundi → dimanche) et ce mois-ci, heure de Kinshasa |
| Données conservées | uniquement des totaux par jour (400 jours), par semaine et par mois ; ni adresse IP, ni cookie, ni identifiant |
| Côté navigateur | `localStorage` « tnb-visite » : les trois périodes déjà comptées (ex. `2026-10-13`, `2026-W42`, `2026-10`) |
| Abus | robots et aperçus de liens ignorés ; au plus 50 nouveaux visiteurs par adresse et par jour (adresse tenue en mémoire, jamais enregistrée) |
| Affichage | masquable par l'administrateur (Administration → Personnalisation) ; les chiffres détaillés (30 jours) restent réservés à l'administrateur |

### Relecture défensive 2.3.6

| Point renforcé | Mesure |
| --- | --- |
| Activation de la double authentification depuis une session détournée | identité confirmée récemment exigée ; activation et désactivation ferment les autres sessions du compte |
| Rafale de connexions (calculs de mots de passe coûteux) | 4 calculs en parallèle, 64 en attente, puis « occupé » (503) ; mots de passe de 200 caractères au plus |
| Exemption des limites pour le serveur lui-même | seulement pour une vraie connexion locale sans en-tête de proxy |
| En-têtes et fichiers statiques | `object-src 'none'`, `Cross-Origin-Resource-Policy: same-origin`, fichiers cachés jamais servis |

---

### Audit final 2.4.4 (13 octobre 2026) : vulnérabilités, volatilité, XAMPP

Toutes les suites automatiques passent avec le contrôle du suivi des modifications activé (`TNB_VERIFY_TRACKING=1`) : 669 vérifications sur le stockage fichier et en mémoire, plus la suite MySQL 8.4 et, nouveau, **MariaDB 10.4 et 11.4** (la base de XAMPP) avec `max_allowed_packet` réduit à 1 Mo comme dans XAMPP.

| Suite | Vérifications | Ce qu'elle couvre |
| --- | --- | --- |
| API, contrat Android | 83 + 23 | parcours complets sur un serveur de production neuf |
| Volatilité | 26 | coupures brutales, fichiers endommagés, stockage en panne, opérations interrompues |
| Attaques (régression) | 32 | accès croisés, courses, fraude au reversement, inondation, fichiers piégés |
| Durcissement, audit final, sécurité | 46 + 22 + 19 | sessions, 2FA, en-têtes, énumération, limites |
| Vie privée, sauvegardes, archives | 66 + 81 + 39 | chiffrement, effacement, conservation, restauration |
| Vente en ligne, organisateurs, vérification, visiteurs | 72 + 78 + 43 + 39 | paiements, contrat privé, codes SMS/e-mail, compteur |
| MySQL 8.4, MariaDB 10.4 et 11.4 | CI | persistance, redémarrage, import, coupure `kill -9`, verrou d'un seul serveur |

Points relevés et corrigés dans la 2.4.4 :

| Point | Risque | Correction |
| --- | --- | --- |
| XAMPP limite chaque requête MySQL à 1 Mo (`max_allowed_packet`) | une restauration ou un lot d'écritures (photos, gros import) refusé : écritures bloquées en 503 | lots découpés selon la limite réelle lue au démarrage ; avertissement au démarrage et dans `preparer.mjs` si elle est sous 16 Mo |
| Le serveur écoutait toujours sur toutes les interfaces | derrière un proxy sur la même machine (XAMPP, systemd), le port 3000 restait joignable sur le réseau local, où l'en-tête X-Forwarded-For pouvait être falsifié pour contourner les limites par adresse | réglage `HOST=127.0.0.1` (fichiers XAMPP en ligne et sans Docker) |
| Pas de contrôle des dépendances | faille connue d'une bibliothèque non signalée | `npm audit` des dépendances de production à chaque compilation (CI) |
| XAMPP : root sans mot de passe, phpMyAdmin et MariaDB ouverts | prise de contrôle de la base | utilisateur `tnb` limité à sa base (sans DROP), liste de sécurité obligatoire dans le guide XAMPP (mot de passe root, `bind-address=127.0.0.1`, phpMyAdmin local, pare-feu) |

Compteur de visiteurs (2.4.2) relu : corps limité à 1 Ko, valeurs tronquées, aucune donnée personnelle enregistrée, adresses tenues en mémoire un jour au plus, chiffres détaillés réservés à l'administrateur.

Risque résiduel : XAMPP n'est pas un serveur durci pour Internet. Il convient au test et à un pilote ; pour un public large, préférez le NAS Synology ou un VPS (guides fournis).

### Version 2.9.0 (15 octobre 2026) : audit indépendant de sécurité et de mise en production

Un audit mené en parallèle par plusieurs relecteurs (sécurité, exploitation) a reproduit chaque faille par un test.
Toutes celles qui suivent sont corrigées et vérifiées dans la 2.9.0 :

| Gravité | Faille | Correction |
|---|---|---|
| Critique | Un membre de l'équipe réinitialisait le compte d'un collègue et validait deux étapes | compte réinitialisé « à confirmer » par un troisième membre ; mot de passe envoyé au titulaire ; équipe prévenue |
| Élevée (bloquant) | La double authentification exigée ne pouvait pas être activée par l'équipe | activation ouverte aux trois rôles |
| Élevée | L'Admin financier pouvait remplacer le compte de destination puis payer lui-même | destination limitée aux coordonnées vérifiées ; celui qui modifie ne paie pas |
| Élevée | Validations fabriquées dans la base (champ « chain » effacé) acceptées | signature exigée sur toute validation |
| Élevée | Sceaux reposés d'office au redémarrage ou après restauration | jamais sur une demande ouverte ; restauration : demandes ouvertes refusées |
| Élevée (bloquant) | MySQL : virements et dépôts perdus au redémarrage | table ajoutée, test sur vraie base |
| Moyenne | Compte de destination libre (événement sans organisateur, anciens comptes) | coordonnées vérifiées obligatoires |
| Moyenne | Demande de reversement sans confirmation d'identité | confirmation exigée |
| Moyenne | Espèces du guichet reversées sans dépôt en banque | transfert bloqué tant que le dépôt n'est pas enregistré |
| Moyenne | Hors ligne : billet de test accepté | refusé (navigateur et Android) |
| Faible | Numéro Mobile Money du payeur visible par l'organisateur (une route) | retiré |

**Risques restants, acceptés pour un test public limité** : l'administrateur reçoit les mots de passe provisoires
à l'installation (remise en main propre) ; hors ligne, deux portiques sans réseau peuvent accepter le même billet
(détecté à la synchronisation ; **depuis la 2.9.3, le hors ligne est désactivé par défaut** et seulement autorisé
par l'administrateur, événement par événement) ; l'état complet est renvoyé au navigateur à chaque synchronisation (à alléger avant
de grands stades) ; la surveillance externe et la copie hors site sont à mettre en place par l'exploitant
(docs/PRODUCTION.md, section 10).

### Version 2.13.0 (29 octobre 2026) : revue finale

Relecture défensive de la 2.12.0 avant la mise en production : secrets absents du dépôt (`.env*` ignorés), en-têtes (X-Frame-Options, Referrer-Policy, Permissions-Policy, CSP, HSTS), cookies, jeton des rappels FlexPay comparé en temps constant, comptes Mobile Money, export CSV protégé contre les formules, garde-fous de démarrage. **Aucune nouvelle faille.** Ajouts : `npm run preflight` (refuse une configuration dangereuse avant le démarrage, sans afficher de secret) et file d'attente réseau agrandie. **Toujours à faire** : audit externe, copie des sauvegardes hors du serveur, exercice de restauration, test de charge sur la vraie machine. Voir [RAPPORT-MISE-EN-PRODUCTION.md](RAPPORT-MISE-EN-PRODUCTION.md).

### Version 2.12.0 (26 octobre 2026) : audit des encaissements et corrections

Revue du circuit d'argent (paiement, rappels, reversements, comptes de l'entreprise, sauvegardes) avec essais défensifs. Corrigé ou ajouté :

| Gravité | Constat | Correction |
| --- | --- | --- |
| Élevée | Les rappels FlexPay se déclenchaient avec une simple référence devinable : un tiers pouvait provoquer des centaines de vérifications chez FlexPay | jeton HMAC par commande ; rappel sans jeton ignoré sans appel sortant ; plafond propre aux rappels ; 3 vérifications simultanées au plus déclenchées par rappel |
| Élevée | Une seule personne pouvait changer les comptes qui reçoivent l'argent | modification confirmée par l'autre du Chef d'entreprise et de l'Admin financier (72 h) ; auteur désactivé : confirmation refusée |
| Moyenne | Une restauration de sauvegarde pouvait remettre d'anciens comptes Mobile Money | les comptes en vigueur sont conservés |
| Moyenne | Numéros Mobile Money de l'entreprise en clair dans les réglages | chiffrés en base ; clair seulement pour le Chef d'entreprise et l'Admin financier |
| Moyenne | Taux de change sans bornes (10^308 accepté) | bornes par devise, montant fini exigé à la commande |
| Faible | Aucun moyen de comparer les paiements au relevé | export de rapprochement (CSV masqué, protégé contre les formules) |

Vérifié solide, sans modification : aucune évaluation de code ni exécution de commande à partir de données ; secrets comparés en temps constant ; cookies HttpOnly, SameSite=Strict et HSTS ; en-têtes et CSP ; limites de taille des corps ; clés dangereuses retirées des JSON ; paiement jamais cru sur la foi d'un rappel ; montant, devise et référence recoupés ; démarrage refusé en production avec un réglage dangereux. **Reste à faire** : audit externe, relevé FlexPay automatisé, support PostgreSQL (voir docs/POSTGRESQL-PRODUCTION.md).

### Version 2.11.0 (21 octobre 2026) : Mobile Money seul, quatre comptes, nouveaux taux

- **Moins de données sensibles** : plus aucun compte bancaire (ni de l'entreprise, ni des organisateurs) n'est enregistré ; les anciens sont supprimés au démarrage et la suppression est tracée.
- **Comptes de l'entreprise** : quatre comptes Mobile Money, configurés seulement par le Chef d'entreprise ou l'Admin financier (les autres rôles reçoivent 403), numéros jamais envoyés aux organisateurs ni aux clients, et masqués (••••) dans le journal et les messages de l'application ; chaque création ou modification est inscrite au journal. **Limite connue** : contrairement aux coordonnées des organisateurs, ces quatre numéros ne sont pas chiffrés champ par champ dans la base (ils le sont dans les sauvegardes) ; à prévoir dans une prochaine version. Quatre numéros différents, un opérateur d'encaissement et un opérateur de commissions distincts.
- **Garde-fou** : aucun versement tant que les quatre comptes ne sont pas configurés.
- **Taux** : migration unique au démarrage, qui ne touche pas un taux fixé par l'administrateur. Vérifié par `momo.test.mjs`.

### Version 2.10.2 (16 octobre 2026) : test global final

Test de bout en bout de la 2.10.1 (tous les rôles, ordinateur et téléphone, impressions, parcours d'annulation et de
remboursement, suite de tests du serveur). Points corrigés touchant l'argent ou les données :

| Gravité | Défaut | Correction |
|---|---|---|
| Critique | Après un remboursement en ligne, l'espace client et les ventes en ligne plantaient | Statut « Remboursée » ajouté ; statut inconnu affiché sans erreur |
| Élevée | Billet annulé bloqué puis réactivé : redevenait « valide » et son argent était compté deux fois | Blocage et réactivation refusés sur un billet ou un événement annulé |
| Élevée | Plages de billets encore possibles sur un événement annulé ou terminé | Mêmes contrôles que la vente au guichet |
| Élevée | « Commissions à virer » négatif après une annulation | Plancher à 0 ; « Commissions à ramener au compte 1 » et retour enregistré (compte 2 → compte 1) |
| Moyenne | Événement annulé compté comme vendu (places, ventes, « passés pas encore clos ») | Billets annulés retirés des places écoulées (aussi pour les annulations faites en 2.10.1, au démarrage) ; équipe informée de l'annulation ; clôture refusée |
| Moyenne | Remboursement au guichet impossible avec une référence libre ; deux ventes de même référence fusionnées | Identifiant de remboursement calculé par le serveur |
| Faible | Nom des acheteurs à rembourser visible par le Chef d'entreprise et le Responsable commercial | Initiales seulement ; nom et téléphone pour l'Admin financier |

Logo de la marque (nouveau) : ajouté par l'administrateur seul ; type et signature du fichier vérifiés (une page
renommée en image est refusée), SVG refusé, métadonnées JPEG retirées, 300 Ko au plus côté serveur (le navigateur adapte d'abord l'image choisie, quelle que soit sa taille) ; servi avec une politique
de sécurité qui interdit tout contenu actif ; ajout et retrait tracés au journal d'audit.

### Version 2.10.1 (16 octobre 2026) : annulation et remboursements, données des agents

- **Annulation d'un événement** : réservée à l'administrateur, confirmée par le code de l'événement et une
  confirmation d'identité, irréversible, tracée au journal d'audit. Les billets sont annulés avant toute autre
  opération ; aucun reversement n'est possible ensuite ; annulation refusée si un reversement est déjà payé.
- **Remboursements** : enregistrés par l'Admin financier seul, avec référence, une seule fois ; le numéro de
  téléphone de l'acheteur n'est visible que par l'Admin financier.
- **Téléphones des agents** : les listes envoyées à l'avance ne contiennent plus que les initiales des porteurs
  (sauf événement en contrôle hors ligne autorisé) ; effacées après 48 h sans synchronisation et à la
  déconnexion ; capture d'écran interdite dans l'application.

### Version 2.10.0 (16 octobre 2026) : test de robustesse des données et de l'argent

Un test indépendant (arrêts brutaux du serveur, disque plein réel, restaurations, paiements désordonnés, ventes et
scans simultanés) a trouvé 9 défauts, tous corrigés et couverts par des tests (`server/tests/qa-*.test.mjs`) :

| Gravité | Défaut | Correction |
|---|---|---|
| Critique | Disque presque plein : écriture partielle du journal confirmée, puis vente perdue | écriture complète vérifiée ; échec = non confirmé |
| Critique | Même cause : journal endommagé au milieu, serveur qui refuse de redémarrer | journal ramené à sa dernière longueur saine avant tout nouvel essai |
| Critique | Repli du journal sur disque plein : fichier de données tronqué, journal vidé | fichier relu et comparé avant le renommage ; journal gardé en cas d'échec |
| Critique | Restauration d'une ancienne sauvegarde : reversement payé une seconde fois, billet entré deux fois, commande payée perdue | reprise automatique des faits financiers et des entrées, au journal d'audit |
| Élevée | Archive tronquée sur disque plein, événement retiré de la base | archive relue et vérifiée avant tout retrait |
| Élevée | Paiement « échoué » puis confirmé : client débité sans billet | revérification ; écart de montant → « à rembourser » |
| Moyenne | Argent à rembourser absent de la trésorerie, aucun moyen de solder | suivi en trésorerie, remboursement par l'Admin financier avec référence |
| Moyenne | Argent dû recalculé selon le rôle actuel du vendeur | origine figée sur le billet à la vente |
| Faible | Synchronisation renvoyée : signalée comme fraude | renvoi reconnu |

Portiques par catégorie : un billet Standard ne peut pas entrer par VIP ou VVIP (en ligne et hors ligne) ; les
listes envoyées à l'avance aux agents ne contiennent ni signature ni code complet (empreintes seulement) et ne
servent sans réseau que si le hors ligne est autorisé pour l'événement.

### Version 2.9.5 (15 octobre 2026) : un portique par lot de billets en hors ligne

- Quand l'administrateur autorise le hors ligne, il définit d'abord les portiques ; chaque lot (plage, commande,
  vente au guichet) est rattaché à un seul portique. Un billet copié porte le même code, donc le même portique :
  sa seconde présentation tombe sur le même téléphone, qui le refuse même sans réseau. Au mauvais portique, le
  billet est refusé (en ligne et hors ligne) sans être consommé.
- Risque restant : deux téléphones hors ligne au MÊME portique ne se voient pas (doublon vu à la synchronisation,
  alerte e-mail) ; règle d'exploitation : un seul téléphone par portique en mode hors ligne.

### Version 2.9.3 (15 octobre 2026) : scan en ligne uniquement, impressions

- **Doublon entre portiques hors ligne** : sans réseau, chaque téléphone ne connaît que ses propres scans ; un même
  billet copié présenté à deux portiques hors ligne entrait deux fois, la fraude n'étant vue qu'à la synchronisation.
  Le scan se fait désormais **uniquement en ligne**. Le contrôle hors ligne n'est possible que pour un événement où
  l'**administrateur** l'a autorisé (autorisation tracée, retirable ; un organisateur ou un agent ne peut pas
  l'activer). Pour les autres événements, les agents ne reçoivent même plus les empreintes de contrôle hors ligne :
  un téléphone modifié ne peut rien vérifier sans réseau.
- **Alertes** : à la synchronisation, e-mail immédiat aux administrateurs pour chaque billet déjà entré ailleurs et
  pour tout scan hors ligne non autorisé (billet marqué utilisé quand même, anomalie inscrite au journal).
- **Impressions** : les bons et rapports n'utilisent que les données déjà visibles par la personne (mêmes droits,
  mêmes masquages : l'équipe, hors Admin financier, voit le compte de destination masqué). Fenêtre d'impression
  sans script ; tout texte venant des données est échappé.

### Version 2.8.0 (15 octobre 2026) : clôture obligatoire et validation finale de l'administrateur

- **Pas d'argent avant la fin** : un reversement n'est possible qu'après la clôture de l'événement (fin signalée
  par son auteur après la date, puis déclarée close par l'administrateur). Un organisateur ne peut ni avancer la
  date d'un événement vendu, ni signaler sa fin avant qu'il ait lieu, ni le rouvrir une fois clos. Cela couvre les
  remboursements éventuels aux acheteurs (événement annulé ou reporté).
- **Quatre personnes distinctes** : deux confirmations (Chef d'entreprise, Responsable commercial), la validation
  finale de l'administrateur, puis le transfert par l'Admin financier. Chaque décision est signée et chaînée.
- **Demande lancée par l'Admin financier** : vers les coordonnées vérifiées de l'organisateur seulement (aucun
  compte saisi à la main), organisateur prévenu par e-mail, et payée par un **autre** Admin financier.
- Un administrateur piraté ne peut toujours pas, seul, faire sortir de l'argent : il lui faudrait aussi deux
  confirmations de l'équipe et un Admin financier pour le transfert.

### Version 2.7.0 (15 octobre 2026) : analyse des fraudes possibles et corrections

Failles à haute priorité relevées en relisant le circuit de l'argent, et ce qui a été corrigé :

| Scénario de fraude | Avant | Correction 2.7.0 |
|---|---|---|
| Un administrateur piraté crée trois faux membres d'équipe et valide seul un reversement | possible | tout compte d'équipe créé ou changé de rôle par l'administrateur reste **« à confirmer »** tant qu'un **autre** membre de l'équipe ne l'a pas confirmé ; un compte à confirmer ne valide rien |
| L'administrateur réinitialise le mot de passe ou la double authentification d'un membre de l'équipe pour prendre sa place | possible | interdit ; seul un autre membre de l'équipe peut le faire, avec session confirmée |
| L'administrateur change les coordonnées de transfert d'un organisateur puis les « vérifie » | possible | la vérification des coordonnées est réservée à l'**Admin financier** ; l'organisateur reçoit un e-mail à chaque changement |
| Une validation est ajoutée directement dans la base pour sauter une étape | détectée par le sceau de la demande seulement | chaque validation porte une **signature chaînée** (personne, rôle, étape, montant, compte) ; une chaîne cassée bloque la demande |
| L'organisateur inonde le service financier de demandes | possible | 10 demandes au plus par 24 h et par compte |
| Les espèces du guichet ne sont jamais déposées en banque | invisible | « espèces non déposées » par événement ; dépôts enregistrés et scellés par l'Admin financier |
| Un organisateur ne sait pas qu'une demande a été modifiée ou payée | possible | e-mail à chaque décision (payée, refusée, modifiée) |

Autres durcissements : en-têtes `Permissions-Policy`, `X-Permitted-Cross-Domain-Policies`,
`Origin-Agent-Cluster` ; changement de mot de passe autorisé pendant la vérification de l'e-mail ; logos des
partenaires ajoutés par l'administrateur avec contrôle du contenu de l'image. Vérifié par
`server/tests/finalisation.test.mjs` et `server/tests/validation-reversements.test.mjs`.

**Risques qui restent hors du logiciel** (à traiter avant l'ouverture au grand public) : cadre légal pour
l'encaissement de fonds de tiers (BCC, contrat FlexPay), audit indépendant, discipline de l'équipe (ne jamais
partager un compte, double authentification activée), SMTP configuré pour que les e-mails partent vraiment,
copie de `TNB_DATA_KEY` hors du serveur.

### Version 2.6.0 (14 octobre 2026) : séparation des tâches sur l'argent qui sort

- **Quatre personnes** dès l'installation : l'administrateur de la plateforme (technique) et l'équipe de
  validation (Chef d'entreprise, Responsable commercial, Admin financier). L'administrateur ne valide aucun
  reversement ; un compte administrateur piraté ne peut donc plus, seul, faire sortir de l'argent.
- **Trois validations distinctes et ordonnées** par reversement ; la même personne ne peut pas valider deux
  étapes ni sa propre demande, même après un changement de rôle. Chaque validation exige une session confirmée
  (mot de passe et code de double authentification récents) ; la double authentification est exigible pour ces
  trois rôles comme pour l'administrateur.
- **Demande figée** : l'organisateur ne peut ni la modifier ni la supprimer ; seul l'Admin financier la modifie,
  avec motif, avant/après conservés et circuit relancé ; nouveau sceau d'intégrité à chaque modification.
- **Comptes ouverts après vérification des documents** : plus aucune inscription en ligne d'organisateur ou de
  partenaire ; liste des pièces vérifiées, date et auteur conservés.
- **Moindre accès** : l'équipe ne voit ni les billets ni les acheteurs ; seul l'Admin financier voit les
  coordonnées complètes de destination ; les comptes Mobile Money de l'entreprise (qui remplacent les comptes bancaires depuis la 2.11.0) ne sont jamais
  envoyés aux organisateurs.
- **Traçabilité** : chaque commande payée porte le compte d'encaissement, la commission et la part de
  l'organisateur ; chaque virement de commission est scellé ; la trésorerie se rapproche de l'historique de transactions Mobile Money.

### Version 2.5.0 (14 octobre 2026) : chiffrement au repos, sceaux, filtrage, tests avancés

**Chiffrement au repos.** Le serveur travaille en clair en mémoire, mais tout ce qu'il écrit est chiffré champ
par champ (AES-256-GCM, clé dérivée de `TNB_DATA_KEY`, vecteur aléatoire à chaque écriture) :

| Données | Champs chiffrés |
|---|---|
| Comptes | nom, identifiant, téléphone, e-mail, adresse IP d'acceptation du contrat, coordonnées de reversement (numéro, titulaire, banque) |
| Commandes en ligne | nom et téléphone du client, numéro Mobile Money payeur, noms sur les billets |
| Billets, scans | nom et téléphone du porteur |
| Reversements, événements | compte de destination, téléphone de l'organisateur |
| Plages de billets (revendeurs) | nom et téléphone du revendeur |
| Audit, messages | auteur et détail des opérations ; nom, e-mail, téléphone et texte des messages |

Fichiers concernés : journal `kolapass.journal`, photographie `kolapass.json`, tables MySQL/MariaDB. Les copies
du jour, sauvegardes et archives étaient déjà chiffrées en entier. Au premier démarrage de la 2.5.0 avec la clé,
les données existantes sont chiffrées automatiquement (message « Chiffrement au repos : … »). Avec une clé
absente ou différente, le serveur **refuse de démarrer** au lieu de repartir d'une base vide.

**Sceaux d'intégrité (HMAC-SHA256, clé distincte dérivée de `TNB_DATA_KEY`).** Chaque commande est scellée
sur : client, événement, catégorie, quantité, prix, total, devise, moyen de paiement, date. Chaque reversement
sur : événement, montant, canal, compte de destination, date. Une modification faite directement dans la base
(phpMyAdmin, fichier) est détectée : les billets ne sont pas émis, le reversement ne peut pas être marqué payé
(il peut toujours être rejeté). Un sceau retiré n'est jamais reposé en silence.

**Filtrage des entrées** (`server/filters.mjs`) à l'achat en ligne, à la vente au guichet, à la demande et à la
décision de reversement, et à l'enregistrement des coordonnées de transfert : champs inconnus ignorés (prix,
statut, propriétaire imposés par le client sans effet), montants `125.50` au format strict (pas de `1e3`, de
négatif, de 3 décimales, plafond 1 000 000 $), refus des balises `< >`, des formules de tableur (`= + @` en
tête) et des caractères de contrôle, téléphones de 8 à 15 chiffres. Réponse 400 avec le champ en cause.

**Tests de sécurité avancés** (défensifs, sur l'application elle-même) : en-têtes (CSP, anti-cadre, nosniff,
pas de Referrer), cookie de session HttpOnly/SameSite/Secure, CSRF (requête d'un autre site, `text/plain`),
JSON tronqué, imbriqué 5 000 fois ou de 3 Mo, injection d'objets dans la connexion, sortie du dossier des
fichiers statiques (`..`, encodages `%2e`, `%5c`, `%00`, UTF-8 trop long), absence de trace d'erreur interne,
méthode TRACE, énumération de comptes, escalade de rôle à l'inscription, routes d'administration refusées
à un organisateur, aucune donnée personnelle ni secret dans les réponses publiques. Logos des partenaires :
noms piégés, liens symboliques, fausses images, SVG avec script, fichiers trop lourds.

**Ce qui reste à faire de votre côté.** Garder une copie de `TNB_DATA_KEY` hors du serveur (gestionnaire de
mots de passe, coffre) : sans elle, ni la base ni les sauvegardes ne se relisent. Ne jamais la changer une fois
le site en service. Limiter l'accès à phpMyAdmin / DSM / SSH aux seuls administrateurs.

## 3 quater. Invitations numériques sans compte (2.13.0)

Parcours évalué étape par étape par `securite-invitations.test.mjs` (96 vérifications, 0 échec) :

1. **Création publique** : consentement obligatoire, validation stricte, image contrôlée (contenu réel), pollution de prototype impossible, corps limité, en-tête anti-CSRF exigé, limitation par adresse.
2. **Lien personnel** : jeton signé (HMAC), jamais stocké en clair, comparaison à temps constant ; un autre organisateur ne voit, ne modifie ni ne supprime rien (IDOR) ; il n'ouvre aucune route d'administration ; le compte invité ne se connecte pas.
3. **Commande** : prix, montant, quantité et statut envoyés par le client ignorés (0,62 $ × quantité calculée par le serveur) ; plafonds 100 par groupe et 300 par commande ; modèle personnalisé validé (contraste, couleurs, polices en liste fermée).
4. **Paiement** : faux rappel sans jeton sans effet ; rejouer un paiement ne crée aucun doublon ; seul le propriétaire confirme.
5. **Émission et QR** : un QR distinct par invité, 128 bits, sans donnée personnelle.
6. **SMS** : le lien d'invitation ne contient pas la signature du QR ; le lien de gestion n'est envoyé qu'au numéro de l'organisateur.
7. **Confirmation** : pas d'énumération, pas de téléphone ni d'autre invité exposé, page jamais mise en cache.
8. **Portique** : code ou signature modifiés, signature d'un autre billet ou du lien, signature tronquée : refusés ; fenêtre d'entrée ; rejeu détecté ; organisateur étranger refusé ; QR régénéré (ancien refusé) ; annulation ; saisie manuelle tracée.
9. **Tableau de bord** : isolation, export CSV sans injection de formule.
10. **Transport** : en-têtes de sécurité, CSP sans eval ni script en ligne.
11. **Données** : journal d'audit sans nom ni numéro d'invité, aucun mot de passe en clair, pièces d'identité jamais servies publiquement.

**Risque résiduel assumé** : sans compte ni KYC, le garde-fou est le paiement avant émission (0,62 $ par QR), le plafond par commande, la limitation par adresse et par numéro (3 événements non payés au plus) et la suppression des événements non payés après 24 h. Si des abus apparaissent : code SMS de vérification du téléphone avant le paiement.

## 4. Vie privée : nouveaux droits des utilisateurs

| Droit | Comment |
|---|---|
| **Information** | page publique **`/confidentialite`** (lien en bas de chaque page) : quelles données, pourquoi, qui y accède, combien de temps |
| **Consentement** | case obligatoire à l'inscription ; date et version de la politique enregistrées sur le compte |
| **Accès / portabilité** | menu du compte → **Télécharger mes données** (fichier JSON : compte, commandes, billets, sessions) |
| **Effacement** | menu du compte → **Supprimer mon compte** (mot de passe demandé). Nom, téléphone et e-mail sont effacés partout ; les montants restent pour la comptabilité ; les billets déjà achetés restent valables. L'administrateur peut aussi le faire sur demande : Administration → Clients → **Effacer** |
| **Limite** | les sauvegardes (chiffrées) contiennent encore les données effacées jusqu'à leur rotation (30 sauvegardes / 14 copies quotidiennes / 30 jours de SQL) ; restaurer une ancienne sauvegarde ré-introduit des données effacées : refaites alors l'effacement des comptes concernés |
| **Durée de conservation** | Administration → Paramètres → « Conservation des données personnelles » (24 mois par défaut, de 6 à 120). Passé ce délai après l'événement, noms et téléphones des acheteurs sont anonymisés automatiquement (billets, commandes, journal des scans) ; les comptes clients inactifs aussi. Les messages du formulaire de contact sont supprimés et les adresses IP du journal d'audit masquées après le même délai |
| **Organisateurs** | consultation et export de leurs données (menu du compte) ; leurs coordonnées de transfert ne servent qu'aux reversements ; l'acceptation du contrat est horodatée |

**Cadre légal** : en RDC, le Code du numérique (ordonnance-loi n° 23/010 du 13 mars 2023) encadre la protection des données personnelles. Faites relire la page `/confidentialite` (fichier `src/components/PrivacyPolicy.tsx`) par un juriste, et vérifiez les déclarations éventuelles à faire auprès de l'autorité compétente.

---

## 5. La clé de chiffrement `TNB_DATA_KEY` — à lire absolument

- **Générer** : `openssl rand -hex 32` (64 caractères). Les installateurs le font pour vous et l'affichent à la fin.
- **Où** : dans la configuration du serveur (`deploy/.env.production`, `/etc/ticketndebiso/ticketndebiso.env` ou `ticketndebiso.env` sur Synology).
- **Sauvegarder à part** : recopiez-la dans votre coffre-fort de mots de passe (Bitwarden, 1Password, KeePass) **et** sur papier sous clé. **Sans elle, les sauvegardes chiffrées sont irrécupérables**, même pour vous.
- **Ne jamais la changer** une fois le site lancé : le serveur refuse de démarrer avec une autre clé (message « TNB_DATA_KEY ne correspond pas »).
- **Restaurer sur un nouveau serveur** : mettez la même clé dans sa configuration, puis importez la sauvegarde (Administration → Sauvegardes → Importer).
- **Mise à jour depuis la v2.1** : la clé est ajoutée automatiquement par `install.sh` et `installer-sans-docker.sh --mise-a-jour`. Sur Synology, ajoutez la ligne `TNB_DATA_KEY=` à `ticketndebiso.env` (section 5 du guide Synology). Au premier démarrage, les secrets existants sont chiffrés ; les anciennes sauvegardes `.json.gz` restent importables.

---

## 6. Ce qui reste de votre responsabilité

1. **Mot de passe oublié d'un client** : avant de générer un mot de passe provisoire, **rappelez vous-même** le numéro du compte (ne faites pas confiance au numéro qui appelle) et faites confirmer une commande récente (référence CMD-…, montant). L'application vous le rappelle à chaque fois.
2. **Vérification des comptes** (2.4.0) : configurez un fournisseur SMS (Africa's Talking, ou votre agrégateur via `SMS_WEBHOOK_URL`) et une messagerie SMTP. Gardez du crédit SMS ; surveillez les envois ratés dans le journal du serveur.
3. **Inscription** : le message « un compte existe déjà avec ce numéro » révèle qu'un numéro est inscrit. Il est conservé pour l'instant (sinon le client ne comprend pas pourquoi il ne peut pas s'inscrire) ; la vérification SMS le rendra inutile.
4. **Sauvegardes SQL nocturnes** (`sauvegardes-mysql`, `/var/backups/ticketndebiso`) : elles ne sont pas chiffrées (dossier réservé à l'administrateur, `0700`/`0600`). Chiffrez la destination d'Hyper Backup / de votre copie hors site.
5. **Organisateurs** : ils voient nom et téléphone de leurs participants (jamais le numéro qui a payé). Le contrat de billetterie leur interdit tout autre usage : les organisateurs inscrits en ligne l'acceptent avant toute opération ; faites-le signer aux autres.
9. **Validation des organisateurs inscrits en ligne** : avant de valider un compte, vérifiez l'identité de la structure (appel, pièce d'identité, RCCM) ; avant de marquer des coordonnées de transfert comme vérifiées, **appelez le titulaire** sur un numéro que vous connaissez. Choisissez sa formule d'après le type d'événements déclaré. Ses événements sont ensuite publiés sans validation : surveillez « Événements des organisateurs » et retirez de la vente (avec motif) tout événement douteux.
10. **Contrat et accord de partenariat** : complétez les passages entre crochets, faites relire, puis publiez la version finale (Administration → Contrôle → Contrat et partenariat).
6. **Application Android** : un administrateur ou organisateur avec 2FA saisit son code à 6 chiffres à la connexion ; s'il ne l'a pas encore activée, il doit d'abord le faire sur le site (`/pro`).
7. **Commandes de secours** `--reset-2fa IDENTIFIANT` (double authentification perdue) et `--reset-password IDENTIFIANT` (mot de passe oublié, par exemple du seul administrateur), avec la même configuration. Stockage fichier : **serveur arrêté**. MySQL : dans le conteneur **en marche** ; la demande est enregistrée dans `DATA_DIR/secours` et appliquée au **redémarrage** suivant. Elles sont tracées dans le journal d'audit et ferment les sessions du compte. Seule une personne ayant accès au serveur peut les utiliser.
8. **Mises à jour** : appliquez les mises à jour de DSM, du système, de Docker et de Ticket Nde Biso.

---

## 7. Vérifications automatiques

`node server/tests/privacy.test.mjs` (66 vérifications), `durcissement.test.mjs` (46), `organisateurs.test.mjs` (78), `audit-final.test.mjs` (22), `volatilite.test.mjs` (26 : pannes réelles) et `attaques.test.mjs` (32 : attaques et courses), `archives.test.mjs` (39 : archivage), `verification.test.mjs` (43 : vérification des comptes), lancés à chaque compilation, contrôlent notamment : organisateurs (contrat, coordonnées, validation, reversements plafonnés), minimisation des données, photos sans métadonnées, copie quotidienne chiffrée, et aussi : vues des agents, énumération, blocage par adresse, 2FA obligatoire, chiffrement des secrets et des sauvegardes, refus d'une mauvaise clé, consentement, export, effacement, durée de conservation, permissions des fichiers, coupures brutales, fichiers endommagés, stockage en panne, opérations interrompues, accès croisés et opérations simultanées. Dans tous les tests, un **contrôle du suivi des modifications** vérifie après chaque enregistrement que la base reconstruite à partir des seules lignes enregistrées est identique à la base en mémoire. Le test MySQL coupe aussi le serveur (`kill -9`) après des ventes, et vérifie qu'un second serveur sur la même base est refusé. Le filtre des journaux Caddy est validé par la compilation automatique (CI).

## 3 quinquies. Application Android des agents : invitations (3.0.0)

La réponse au scan indique maintenant s'il s'agit d'une invitation, si l'invité avait décliné et l'heure d'ouverture de l'entrée. L'application les affiche sans rien décider elle-même : **le serveur reste l'autorité** (signature du QR, fenêtre d'entrée, double passage). Hors ligne, l'application applique la même fenêtre d'entrée à partir de la date de l'événement mise en cache, et le serveur revérifie à la synchronisation. Le code Android est compilé par GitHub Actions ; le scan doit être essayé sur un vrai téléphone avant le pilote ([TEST-LIMITE-3.10.92.md](TEST-LIMITE-3.10.92.md)).

## 3 sexies. Vérification des comptes : code SMS + lien e-mail ou Google (3.0.0)

**Deux preuves** : le **téléphone** par un code OTP à 6 chiffres envoyé par SMS, l'**e-mail** par un lien envoyé par e-mail ou par « Vérifier avec Google ».

| Point | Choix |
|---|---|
| Code SMS | 6 chiffres, stocké haché, à usage unique, valable 10 min, 5 essais faux puis nouveau code |
| Lien e-mail | jeton de 256 bits, haché, à usage unique, valable 24 h ; la page `/verifier` demande de **cliquer sur « Confirmer »** (les antivirus qui « visitent » les liens ne valident rien) |
| Limites | 60 s entre deux envois, 5 envois par heure et par canal |
| Google | jeton contrôlé par le serveur auprès de Google ; adresse identique obligatoire ; un compte Google ne valide qu'un seul compte |
| Numéros déjà inscrits | un numéro vérifié n'est jamais repris ; un compte jamais vérifié peut être repris par le vrai titulaire après 30 min ; les clients inscrits avec un numéro mais sans preuve (période « e-mail seul ») doivent le vérifier par SMS à leur prochaine connexion |
| Journal d'audit | « Téléphone vérifié », « E-mail vérifié (lien) », « E-mail vérifié (Google) », « Vérification manuelle » |

**Risques résiduels** : SMS et messagerie sont tous deux indispensables en exploitation (le serveur refuse de démarrer sans eux) ; un crédit SMS épuisé bloque les nouvelles inscriptions (vérification manuelle par l'administrateur possible).

Test : `node server/tests/verification.test.mjs` (73 vérifications).

## 3 septies. Audit final 3.0.1 : sécurité des données et mise en production (9 novembre 2026)

**Méthode** : relecture du code serveur et des nouveaux parcours de vérification, recherche de secrets et de fonctions dangereuses (`eval`, `new Function`, exécution de commandes, `innerHTML`) : aucune dans le code applicatif ; 43 suites rejouées (dont attaques, sécurité avancée, durcissement, vie privée, chiffrement, volatilité) ; test de capacité. Aucune attaque offensive externe n'a été menée.

| Domaine | Constat |
|---|---|
| Mots de passe | PBKDF2-SHA256, 600 000 tours, blocage de 15 min après 5 erreurs, hachage limité en parallèle (anti-saturation) |
| Données sensibles | AES-256-GCM au niveau des champs (numéros Mobile Money, secrets 2FA) et des sauvegardes, clé `TNB_DATA_KEY` hors base ; perte de la clé = données illisibles |
| Sessions | cookie `HttpOnly`, `SameSite=Strict`, `Secure` en HTTPS ; en-tête anti-CSRF ; HSTS ; CSP ; `X-Frame-Options: DENY` ; `Referrer-Policy: no-referrer` |
| Code SMS et lien e-mail | haché, usage unique, 5 essais, 60 s entre deux envois, 5 par heure : au plus 25 essais par heure et par compte pour 1 000 000 de combinaisons |
| Paiement | jamais sur la foi d'un rappel : vérification auprès de FlexPay ; jeton propre à chaque commande ; billet émis une seule fois |
| Journal d'audit | chaîné par empreintes (toute modification est détectable) |
| Démarrage | `APP_ENV=production` refuse un réglage dangereux (HTTPS, 2FA, FlexPay, SMS, e-mail, clé) |

**Défaut corrigé** : rappels FlexPay abandonnés lors d'un pic (voir le rapport de mise en production, section 2 ter).

**Risques résiduels acceptés**

1. **Énumération** : l'inscription répond qu'un numéro ou une adresse e-mail est déjà utilisé (nécessaire pour que le client comprenne). Limite : 20 inscriptions par heure et par adresse IP, 40 actions sensibles par minute.
2. **Message à un tiers** : une inscription malveillante avec le numéro ou l'adresse d'un autre envoie un SMS et un e-mail à cette personne (1 de chaque par inscription, 5 par heure et par canal pour un même compte, jamais pour un numéro déjà vérifié). Surveiller les plaintes et le crédit SMS.
3. **Dépendances sans fichier de verrouillage** (`package-lock.json` absent : `npm install` prend la dernière version compatible) : une dépendance compromise pourrait entrer à la prochaine construction. Atténuation : surveillance automatique ajoutée (`.github/dependabot.yml`) ; **à faire** : générer et publier le fichier de verrouillage depuis une machine avec accès au registre, puis utiliser `npm ci`.
4. **Pas d'audit externe** ni de test d'intrusion : recommandé avant le grand public.
5. **Style en ligne** (`'unsafe-inline'` pour les styles dans la CSP) : risque faible (pas de script en ligne).

**Mise en production** : les prérequis sont inchangés (voir le rapport, section 5). Points de vigilance de cette version : SMS **et** e-mail obligatoires, crédit SMS à surveiller, copie hors serveur de `TNB_DATA_KEY` et des sauvegardes, exercice de restauration avant l'ouverture.

Test : `node server/tests/capacite.test.mjs` (8 vérifications).

## Audit du 16 novembre 2026 (3.10.92) : cohérence de l'argent

Audit de la logique des paiements, reversements, billets et comptes, suivi de corrections (suite `coherence-3-10-92.test.mjs`).

| N° | Constat | Risque | Correction |
|---|---|---|---|
| 26 | Un événement clos pouvait être reporté dans le futur par son organisateur | retard des remboursements ; plafond d'avant événement détourné | date figée dès qu'un événement est annulé, signalé terminé ou clos |
| 27 | Report de date illimité (billets vendus) | acheteurs retenus sans fin | 365 jours et 3 reports au plus pour l'organisateur ; l'administrateur peut déroger |
| 28 | Plafond de 50 % avant événement réservé aux organisateurs « contrôlés » | comptes ouverts par l'administration non plafonnés | plafond pour tous |
| 29 | Le transfert ne revérifiait rien après la demande | paiement vers d'anciennes coordonnées, d'un événement plus clos ou d'un compte devenu non validé | revérification complète au moment du transfert |
| 30 | « Solde attendu » ambigu (comptait les espèces non déposées) | écart apparent avec le relevé Mobile Money | solde réel (espèces déposées) affiché à côté |
| 31 | Rappel FlexPay et sceaux acceptés sans clé de chiffrement | contrôle d'intégrité inopérant si la clé disparaît | refusés en exploitation |
| 32 | Le paiement de publication (3 $) ne pouvait être supprimé que par une modification de tarif réservée à l'administrateur, sans cadre | décision commerciale sans contre-pouvoir ni trace de période | interrupteur **désactivé par défaut**, réservé à l'Administrateur et au Chef d'entreprise, confirmation d'identité, journal d'audit, historique, rappel de début et de fin de trimestre ; refusé aux autres rôles |

Constats examinés et **maintenus tels quels** : la reprise d'un compte jamais vérifié à l'inscription reste possible mais n'intervient qu'après un délai, sans commande ni événement, et seulement si la vérification est active ; la double authentification ne s'impose pas aux clients (acheteurs), mais les actions sensibles (remboursement) demandent une confirmation.

