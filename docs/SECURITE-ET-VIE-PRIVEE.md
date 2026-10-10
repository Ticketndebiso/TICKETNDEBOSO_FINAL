# Sécurité des données et vie privée — Ticket Nde Biso v2.3.1

Ce document présente les audits de la plateforme (octobre 2026) : comment les données des utilisateurs sont protégées, ce qui a été corrigé dans les versions 2.2.0, 2.2.2 et 2.3.1, qui voit quoi, et ce qui reste à faire de votre côté avant la mise en service.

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
| 23 | Un organisateur inscrit en ligne pouvait créer **sans limite** des événements (et leurs photos) avant toute validation | encombrement de la base par des comptes factices | 3 événements préparés au plus tant que le compte n'est pas validé, 10 ensuite |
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

1. **Numéros de téléphone non vérifiés** (clients) et **e-mails non vérifiés** (organisateurs) : à brancher avec un fournisseur SMS et un service d'e-mail. En attendant, l'administrateur valide chaque organisateur et vérifie ses coordonnées par téléphone.
2. **Mot de passe oublié** : procédure manuelle par l'assistance (voir section 6).
3. **Téléphones des agents** : la liste des billets (noms des porteurs) et la session sont gardées dans l'espace privé de l'application, chiffré par Android (chiffrement du stockage, obligatoire depuis Android 10). Exigez un verrouillage d'écran sur ces téléphones et déconnectez-vous après l'événement (la liste est effacée).
4. **Organisateurs** : ils ne peuvent pas supprimer eux-mêmes leur compte (données comptables à conserver) ; l'administrateur le désactive sur demande, une fois les reversements soldés.
5. **Dépôt GitHub public** : le code, le business plan et les modèles de contrat sont lisibles par tous. Passez le dépôt en privé (*Settings → Danger Zone → Change visibility*).
6. **Contrat et accord de partenariat** : modèles avec des passages entre crochets ; à compléter, faire relire par un avocat, puis publier depuis l'administration avant d'ouvrir les inscriptions d'organisateurs.

---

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
2. **Numéros non vérifiés** : un client peut s'inscrire avec le numéro de quelqu'un d'autre. La vérification par SMS demande un fournisseur SMS (Africa's Talking, Orange SMS API…) : à brancher quand vous aurez un contrat.
3. **Inscription** : le message « un compte existe déjà avec ce numéro » révèle qu'un numéro est inscrit. Il est conservé pour l'instant (sinon le client ne comprend pas pourquoi il ne peut pas s'inscrire) ; la vérification SMS le rendra inutile.
4. **Sauvegardes SQL nocturnes** (`sauvegardes-mysql`, `/var/backups/ticketndebiso`) : elles ne sont pas chiffrées (dossier réservé à l'administrateur, `0700`/`0600`). Chiffrez la destination d'Hyper Backup / de votre copie hors site.
5. **Organisateurs** : ils voient nom et téléphone de leurs participants (jamais le numéro qui a payé). Le contrat de billetterie leur interdit tout autre usage : les organisateurs inscrits en ligne l'acceptent avant toute opération ; faites-le signer aux autres.
9. **Validation des organisateurs inscrits en ligne** : avant de valider un compte, vérifiez l'identité de la structure (appel, pièce d'identité, RCCM) ; avant de marquer des coordonnées de transfert comme vérifiées, **appelez le titulaire** sur un numéro que vous connaissez. Choisissez sa formule d'après le type d'événements déclaré. Ses événements sont ensuite publiés sans validation : surveillez « Événements des organisateurs » et retirez de la vente (avec motif) tout événement douteux.
10. **Contrat et accord de partenariat** : complétez les passages entre crochets, faites relire, puis publiez la version finale (Administration → Contrôle → Contrat et partenariat).
6. **Application Android** : un administrateur ou organisateur avec 2FA saisit son code à 6 chiffres à la connexion ; s'il ne l'a pas encore activée, il doit d'abord le faire sur le site (`/pro`).
7. **Commandes de secours** `--reset-2fa IDENTIFIANT` (double authentification perdue) et `--reset-password IDENTIFIANT` (mot de passe oublié, par exemple du seul administrateur) : à lancer **serveur arrêté**, avec la même configuration, puis redémarrer. Elles sont tracées dans le journal d'audit et ferment les sessions du compte. Seule une personne ayant accès au serveur peut les utiliser.
8. **Mises à jour** : appliquez les mises à jour de DSM, du système, de Docker et de Ticket Nde Biso.

---

## 7. Vérifications automatiques

`node server/tests/privacy.test.mjs` (66 vérifications), `durcissement.test.mjs` (46), `organisateurs.test.mjs` (78) et `audit-final.test.mjs` (22), lancés à chaque compilation, contrôlent notamment : organisateurs (contrat, coordonnées, validation, reversements plafonnés), minimisation des données, photos sans métadonnées, copie quotidienne chiffrée, et aussi : vues des agents, énumération, blocage par adresse, 2FA obligatoire, chiffrement des secrets et des sauvegardes, refus d'une mauvaise clé, consentement, export, effacement, durée de conservation, permissions des fichiers. Le filtre des journaux Caddy est validé par la compilation automatique (CI).
