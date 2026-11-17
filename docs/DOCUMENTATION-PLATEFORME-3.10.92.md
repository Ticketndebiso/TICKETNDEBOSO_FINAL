# Ticket Nde Biso — Documentation de la plateforme

Chris Kamanda · 13 novembre 2026 · application en version 3.10.92

> Cette documentation décrit **la plateforme Ticket Nde Biso (TNB)** telle qu'elle est construite dans la version 3.10.92 : ce qu'elle fait, pour qui, comment elle est organisée, quelles règles elle applique, où sont les données, comment elle se protège, comment elle s'exploite et comment elle est testée. Elle s'adresse à la direction, aux responsables d'exploitation, aux partenaires techniques et aux nouveaux membres de l'équipe. Les chiffres sont mesurés sur le code ; les écrans viennent des instances de démonstration.

## 1. Présentation

**Ticket Nde Biso** (« notre billet », en lingala) vend des billets et contrôle l'entrée et les paiements d'événements en République démocratique du Congo. TNB **n'organise pas** les événements : elle fournit la billetterie en ligne, les points de vente, le contrôle d'accès par QR code, les encaissements par Mobile Money et les reversements aux organisateurs.

Un second produit s'y ajoute : les **invitations numériques payantes** pour les hôtes (mariage, fête, gala, conférence, réunion d'affaires), avec carte d'invitation, confirmation de présence (RSVP) et contrôle à l'entrée.

### 1.1 Les acteurs

| Acteur | Ce qu'il attend de TNB |
| --- | --- |
| **Visiteur, client** | trouver un événement, payer par Mobile Money, recevoir un billet QR |
| **Organisateur** | vendre ses billets en ligne et au guichet, contrôler l'entrée, être reversé de ses ventes |
| **Hôte** | créer ses invitations, les envoyer, suivre les réponses, contrôler les invités |
| **Agent de contrôle** | scanner les billets au portique, même sans réseau |
| **Équipe de TNB** | valider les organisateurs, fixer les tarifs, suivre l'argent, auditer |

### 1.2 Chiffres clés (version 3.10.92, mesurés le 13 novembre 2026)

| Élément | Valeur |
| --- | --- |
| Serveur | 21 modules, 9 575 lignes, aucun framework |
| Interface web | 49 composants React, environ 24 000 lignes |
| Application Android des agents | Kotlin, 1 013 lignes |
| Routes de l'API | environ 100, regroupées par préfixe |
| Rôles | 7 + le client (visiteur sans compte) |
| Formules de commission | Concerts 12 %, Concerts Pro 22 %, Billetterie en ligne 8 % |
| Tests automatiques | **47 suites, 2 141 vérifications, 0 échec** |
| Capacité mesurée | 1 million de billets ; opérations courantes sous 25 ms ; paiement groupé de 300 invitations en 156 ms |

## 2. Architecture

![Architecture générale](entreprise/images/cartographie/architecture.png)

*Architecture générale : utilisateurs, interface, serveur, stockage et services externes*

| Couche | Choix | Pourquoi |
| --- | --- | --- |
| Interface web | React 19, Vite, Tailwind 4, TypeScript ; application à page unique servie par le serveur | une seule application pour le public, le personnel et l'administration |
| Serveur | **Node.js 20 ou plus, sans framework** (`server/*.mjs`) ; API JSON et fichiers statiques | peu de dépendances (une seule : le pilote MySQL) donc peu de surface d'attaque |
| Application Android | Kotlin, CameraX et ML Kit | scan rapide, **mode hors ligne** |
| Stockage | **MySQL 8 / MariaDB** en production ; **fichier JSON avec journal** pour les essais | la base ne reçoit que l'état de la plateforme ; PostgreSQL n'est pas pris en charge |
| Paiement | **Mobile Money uniquement** (M-Pesa, Orange Money, Airtel Money) via **FlexPay** | le marché visé ; aucun compte bancaire |
| Messages | SMS (Africa's Talking ou passerelle maison), e-mail SMTP, connexion Google facultative | vérification des comptes, liens d'invitation |
| Déploiement | Docker Compose, sans Docker, Synology, XAMPP, Railway | voir le document de mise en production |

**Principe de fonctionnement.** Le serveur garde l'état de la plateforme **en mémoire** et l'écrit dans le stockage à chaque modification ; c'est pourquoi **un seul serveur par base de données** est autorisé (un verrou MySQL le garantit). Les écritures passent par des fonctions qui valident, appliquent la règle métier, journalisent, puis enregistrent : aucune route n'écrit directement dans les données.

### 2.1 Les modules du serveur

![Organisation des modules du serveur](entreprise/images/plateforme/modules-serveur.png)

*Le routeur appelle le cœur de billetterie et le module d'invitations ; ceux-ci s'appuient sur la sécurité, le stockage et les services externes*

| Module | Lignes | Rôle |
| --- | --- | --- |
| `kolapass.mjs` | 2 691 | cœur de la billetterie : événements, lots, billets, vente, scan et contrôle d'accès, reversements, commandes en ligne, équipe |
| `app.mjs` | 1 973 | routeur HTTP, authentification des requêtes, limitation de débit, en-têtes et CSP, protection anti-copie, tâches périodiques |
| `hotes.mjs` | 1 076 | produit invitations : hôte sans compte, commandes, émission, RSVP, régénération de QR, calendrier ICS, purge |
| `tracking.mjs` | 389 | suivi d'activité et vérification de comptes |
| `index.mjs` | 316 | démarrage, configuration, arrêt propre |
| `backups.mjs` | 316 | sauvegardes, restauration, intégrité |
| `store.mjs`, `store-core.mjs`, `store-mysql.mjs` | 281, 221, 288 | stockage : fichier et journal, noyau commun (deltas, empreintes), MySQL |
| `auth.mjs` | 261 | mots de passe, sessions, signatures des QR et des liens RSVP |
| `partners.mjs`, `payments.mjs`, `filters.mjs`, `notify.mjs` | 180, 178, 172, 167 | partenaires et logos ; FlexPay (initiation, rappel, idempotence) ; filtres des listes ; SMS et e-mail |
| `archives.mjs`, `invitation-templates.mjs`, `audit.mjs`, `fieldcrypto.mjs` | 159, 158, 154, 150 | archivage et rétention ; 13 modèles de carte ; journal d'audit chaîné ; chiffrement des champs sensibles |
| `verification.mjs`, `visits.mjs`, `preflight.mjs`, `invitation-pricing.mjs`, `anti-copie.mjs` | 143, 101, 82, 65, 54 | vérification de compte ; visites ; contrôle de configuration ; tarif d'invitation ; blocage des copieurs |

## 3. Les écrans

L'interface se compose de trois couches, servies par la même application.

| Couche | Public | Écrans principaux |
| --- | --- | --- |
| **Site public** | visiteurs, acheteurs, invités | accueil et événements, page d'un événement, paiement, tarifs, invitations sans compte, confirmation de présence, confidentialité |
| **Espaces connectés** | clients, hôtes, organisateurs | espace client, espace hôte, espace organisateur, vérification de compte, KYC |
| **Personnel et administration** | administrateur, agents, chef d'entreprise, commercial, finance | administration, contrôle, guichet et portique, tableaux de bord, finance, analyses, audit, sauvegardes, rapports |

### 3.1 Site public et achat

![Accueil du site public](entreprise/images/formation/accueil.jpg)

*Accueil : les événements en vente, la recherche et les catégories*

![Page d'un événement](entreprise/images/formation/detail.jpg)

*Page d'un événement : présentation, catégories Standard, VIP, VVIP, prix en dollars et en francs, places restantes*

![Paiement Mobile Money](entreprise/images/formation/payer.jpg)

*Paiement : en dollars ou en francs, par Mobile Money (M-Pesa, Orange Money, Airtel Money)*

Le client choisit un événement, crée un compte (le **téléphone** sert d'identifiant), choisit de 1 à 10 billets et le **nom de chaque porteur**, applique un code promotionnel éventuel, puis paie. Dès que le serveur a **lui-même vérifié** le paiement auprès de FlexPay, les billets sont émis avec leur QR code et se retrouvent dans « Mes billets ».

![Mes billets](entreprise/images/formation/billets.jpg)

*Mes billets : QR code agrandissable, envoi par WhatsApp à chaque invité*

### 3.2 Espace organisateur

![Tableau de bord de l'organisateur](entreprise/images/formation/orga-tableau.jpg)

*Tableau de bord : ventes, billets émis, solde reversable*

![Événements de l'organisateur](entreprise/images/formation/orga-evts.jpg)

*Événements : création, photo, catégories, vente en ligne ouverte ou fermée*

L'organisateur s'inscrit en ligne (vérification du téléphone et de l'e-mail), accepte le **contrat et l'accord de partenariat**, indique son compte Mobile Money de reversement et attend la **validation** de son compte. Tant que son compte n'est pas validé, il peut préparer **3 événements** au plus ; ils sont publiés dès la validation, et les suivants le sont immédiatement. Il crée des **plages de billets**, vend au guichet, suit les ventes en ligne, contrôle l'entrée et demande ses reversements.

### 3.3 Contrôle d'entrée

![Portique](entreprise/images/formation/orga-portique.jpg)

*Portique : le résultat est immédiat — vert, orange (déjà entré) ou rouge*

### 3.4 Administration et finance

![Tableau de bord de l'administrateur](entreprise/images/formation/adm-tableau.jpg)

*Administration : ventes, commissions, événements, alertes*

![Tarifs et formules](entreprise/images/formation/adm-tarifs.jpg)

*Tarifs : formules de commission, prix des invitations, frais de publication*

![Comptes Mobile Money de l'entreprise](entreprise/images/formation/fin-comptes.jpg)

*Finance : les trois comptes Mobile Money de l'entreprise*

### 3.5 Invitations numériques

![Création publique d'invitations](entreprise/images/formation/inv-public.jpg)

*Invitations sans compte : l'hôte démarre avec son téléphone et reçoit un lien personnel*

![Aperçu avant paiement](entreprise/images/formation/apercu-carte.jpg)

*Aperçu obligatoire de la carte réelle avant paiement*

## 4. Rôles, accès et sessions

![Rôles de TNB](entreprise/images/plateforme/roles-acces.png)

*Les rôles et la chaîne de validation des reversements*

| Rôle | Ce qu'il peut faire | Double authentification |
| --- | --- | --- |
| Visiteur | voir les événements, acheter, créer une invitation sans compte (lien personnel secret) | non |
| Client / hôte | acheter, retrouver ses billets ; gérer ses invitations ; KYC | non |
| Organisateur | créer ses événements, plages, ventes, rapports ; demander ses reversements | **oui** |
| Agent | scanner les billets et invitations ; ne voit ni montants, ni téléphones, ni codes complets | non |
| Responsable commercial | suivi des organisateurs ; **2ᵉ** confirmation des reversements | **oui** |
| Admin financier | trois comptes Mobile Money ; transferts ; rapprochement ; **4ᵉ** validation | **oui** |
| Chef d'entreprise | tableaux de bord et analyses ; **1re** confirmation des reversements | **oui** |
| Administrateur | tout, plus utilisateurs, KYC, sauvegardes, réglages, journal d'audit ; **3ᵉ** validation | **oui** |

- L'**hôte sans compte** n'a pas de session : il utilise un jeton signé (`X-Host-Token`) qui n'ouvre que ses propres routes.
- **Sessions** : 12 heures d'inactivité au plus, 24 heures de durée totale ; cookie `HttpOnly`, `SameSite=Strict`, `Secure` en HTTPS.
- **Mots de passe** : 10 caractères au moins, une lettre et un chiffre, ni mot courant ni identifiant ; **5 erreurs bloquent 15 minutes** (par compte et par adresse), un garde-fou ralentit les attaques venant de nombreuses adresses.
- **Opérations sensibles** (téléchargement d'une sauvegarde, validation d'un organisateur…) : le mot de passe est redemandé (avec le code 2FA s'il est actif) ; trop de confirmations erronées ferment la session.

## 5. Ce que fait la plateforme, règle par règle

### 5.1 Événements et billets

- **Cinq catégories d'événements** (Concert & Festival, Conférence & Business, Formation & Masterclass, Sport & Match, Soirée & Gala) ; trois catégories de places : **Standard, VIP, VVIP**.
- Les billets sont émis par **plages (lots)** ; chaque billet porte un code (de la forme `E01-XXXXXXXXXX`) et un **QR code signé** par le serveur : un QR falsifié est rejeté.
- Limites : **20 billets** par client et par événement, **10 places en attente** par client, jusqu'à **120 000 places** par événement, **10 événements par jour** et par organisateur, **30 000 billets émis par jour**.
- Un organisateur dont le compte n'est pas validé peut préparer jusqu'à **3 événements**, mais **ne peut ni les publier ni vendre** avant la validation.
- **Annulation d'un événement** : les commandes en attente sont abandonnées, les paiements simulés sont annulés, les paiements réels passent en « à rembourser ».

### 5.2 Vente en ligne

![Cycle de vie d'une commande et d'un billet](entreprise/images/plateforme/cycle-commande.png)

*De la commande au billet scanné*

- Pendant le paiement, les places sont **réservées 15 minutes** (20 pour la carte) ; passé ce délai la commande expire et les places sont libérées.
- **Un billet n'est émis que lorsque le serveur a lui-même interrogé FlexPay** et vérifié la référence, le montant et la devise. Un « retour » envoyé au site ne suffit jamais ; le rappel de FlexPay porte un **jeton HMAC propre à la commande**.
- Si un paiement arrive alors que la catégorie est devenue complète, la commande passe en **« À rembourser »** (alerte dans « Ventes en ligne »).
- Limites anti-accaparement : 3 paiements en cours par client, 10 commandes par heure, 5 inscriptions par heure et par adresse.
- En **MODE TEST** (essais), les paiements sont simulés ; les billets portent « TEST », ne comptent pas dans les reversements et sont refusés au portique dès que le paiement réel est actif.

### 5.3 Commissions et reversements

| Formule | Commission de TNB | Pour qui |
| --- | --- | --- |
| Concerts | **12 %** | partenariat de billetterie : l'organisateur indique le nombre de places, TNB gère la vente (en ligne, guichet, revendeurs) et le contrôle |
| Concerts Pro | **22 %** | formule complète : billetterie en salle et en ligne, gestion des comptes, émission des billets, contrôle d'accès aux portes |
| Billetterie en ligne | **8 %** | événement standard : page dédiée, paiement Mobile Money, billets nominatifs à QR code signé |
| Partenaires | **Bronze 8 %, Argent 7 %, Or 5 %** | niveaux de partenaires |

La formule d'un organisateur est **fixée par l'administrateur** (proposée d'après le type d'événements déclaré), jamais choisie par l'organisateur.

![Flux du reversement](entreprise/images/cartographie/flux-reversement.png)

*Reversement à l'organisateur : demande, quatre validations, virement Mobile Money*

- L'organisateur ne peut demander que l'argent **encaissé par la plateforme** pour son événement, net de commission et de reversements déjà demandés. Ses ventes en espèces ne passent pas par TNB.
- **Avant l'événement**, un reversement est limité à **50 %** du solde (contrat, article 7.3).
- **Quatre validations, par quatre personnes distinctes, dans l'ordre** : Chef d'entreprise → Responsable commercial → administrateur → Admin financier. Chaque étape est tracée au journal d'audit.
- L'entreprise a **trois comptes Mobile Money** (M-Pesa, Orange Money, Airtel Money) : l'un reçoit les encaissements, un **autre** les commissions (jamais le même opérateur).

### 5.4 Contrôle d'entrée

![Flux du contrôle d'entrée](entreprise/images/cartographie/flux-scan.png)

*Contrôle d'entrée : en ligne ou hors ligne, un billet ne passe qu'une fois*

- Résultats : **ENTRÉE OK** (vert), **DÉJÀ ENTRÉ** avec l'heure et la porte du premier passage (orange), **INVALIDE, BLOQUÉ ou AUTRE ÉVÉNEMENT** (rouge). Saisie manuelle possible (marquée au journal).
- **Hors ligne** : l'application télécharge la liste des billets toutes les 15 secondes (sans téléphone ni montant) et met les entrées en file ; le serveur garde le **premier passage** et signale les doublons dans le journal des scans.
- Capacité mesurée : 3 000 billets scannés par 12 portiques, environ **600 scans par seconde**, aucune double entrée.

### 5.5 Invitations numériques

![Flux des invitations](entreprise/images/cartographie/flux-invitations.png)

*L'hôte crée, aperçoit, paie, envoie ; l'invité confirme ; l'agent contrôle*

| Règle | Valeur |
| --- | --- |
| Prix d'une invitation | **0,60 $** par défaut ; réglable de 0,05 à 50 $, jusqu'à 5 paliers dégressifs |
| Frais de publication d'un événement | **3 $** une seule fois avec la première commande, **désactivés par défaut** : l'Administrateur ou le Chef d'entreprise les active (début ou fin de trimestre) ; montant réglable de 0 à 50 $ |
| Taille d'une commande | jusqu'à 300 invitations ; 3 000 invités par hôte ; 20 événements d'hôte |
| Modèles de carte | **13** (dont Art Déco Or, Damas Bordeaux, Or et Noir) ; faire-part complet |
| Réponse (RSVP) | échéance de 3 jours ; QR régénérable 3 fois |
| Contrôle à l'entrée | de **12 h avant** à **48 h après** l'événement |
| KYC de l'hôte | 5 essais au plus ; âge minimum 18 ans |
| Protection | 3 invités impayés par téléphone ; purge des commandes impayées après 24 h ; 5 SMS manuels (10 minutes d'écart) |
| Remboursement | **aucun** (sauf paiement reçu sans pouvoir émettre) : message avant paiement |

Le prix final est **calculé par le serveur** ; l'interface ne fait qu'afficher. L'aperçu de la carte et le contrôle de fiabilité (numéros, doublons, date, lieu, montant) précèdent le paiement.

### 5.6 Tableau des constantes

| Règle | Valeur |
| --- | --- |
| Réservation d'une commande | mobile 15 min ; carte 20 min |
| Événements préparés avant validation du compte organisateur | 3 |
| Taille maximale d'une image | 700 Kio (logo : 300 Kio) |
| Conservation des données | 24 mois |
| Limites de débit par adresse et par minute | API 1 200 ; routes sensibles 40 ; rappels de paiement 6 000 |
| Connexions simultanées | plafond de 20 000 |
| File d'attente réseau | 1 024 connexions |

## 6. Les données

![Modèle de données](entreprise/images/plateforme/modele-donnees.png)

*Les collections de l'état de la plateforme et leurs liens*

| Collection | Contenu |
| --- | --- |
| `users` | comptes, rôles, hôtes sans compte, KYC, consentements |
| `sessions` | sessions de connexion (empreinte du jeton) |
| `events` | événements ; un événement d'hôte réutilise la même collection |
| `batches` | plages de billets |
| `passes` | billets et invitations (réponse RSVP, SMS, révision du QR) |
| `orders` | commandes (billets ou invitations), statut, jeton HMAC du rappel, frais de publication |
| `payouts`, `transfers` | reversements aux organisateurs ; virements internes (commissions) |
| `logs`, `audit` | journal d'activité et journal d'audit **chaîné** |
| `media`, `messages` | images (logos, photos) et messages SMS ou e-mail en file |

**Statuts.** Commande : `pending`, `paid`, `failed`, `refunded`. Billet : `valid`, `used`. Reversement : `pending`, puis les quatre étapes de validation.

**Protection des données.** Les champs sensibles sont **chiffrés au repos** (AES-256-GCM, clé `TNB_DATA_KEY`) ; les sauvegardes sont compressées et vérifiées par empreinte SHA-256 ; la conservation est de 24 mois ; un client peut **télécharger ses données** et **supprimer son compte** (son nom disparaît des billets, commandes et journaux de scan). Une politique de confidentialité est publiée sur le site.

## 7. L'API

Une centaine de routes, regroupées par préfixe. Les **écritures** exigent l'en-tête anti-CSRF `X-Requested-With` ; les routes publiques et sensibles sont limitées en débit par adresse. `/api/health` et `/robots.txt` sont les deux chemins ouverts à la supervision.

| Famille | Contenu |
| --- | --- |
| `/api/public` | événements, billets publics, démarrage des invitations, lien perdu, RSVP, calendrier ICS |
| `/api/auth`, `/api/verify`, `/api/me` | connexion, inscription, Google, mot de passe, double authentification, vérification du téléphone et de l'e-mail |
| `/api/host`, `/api/invitations` | espace hôte (profil, événements, invitations, aperçu, QR, KYC) ; revenus des invitations |
| `/api/events`, `/api/organizer(s)` | création et gestion des événements, plages, ventes, validation des organisateurs |
| `/api/orders`, `/api/payments` | commandes de billets et d'invitations, état, rappels FlexPay |
| `/api/passes`, `/api/scan` | billets, vérification, scan d'entrée |
| `/api/payouts`, `/api/deposits`, `/api/reconciliation` | reversements en quatre étapes, dépôts, rapprochement |
| `/api/backups`, `/api/restore`, `/api/archives` | sauvegardes, restauration, archivage |
| `/api/admin`, `/api/users`, `/api/settings`, `/api/audit` | KYC, utilisateurs, réglages, journal d'audit |
| Autres | `partners`, `messages`, `objectives`, `transfers`, `visits`, `team`, `state`, `health`, `setup`, `documents`, `invitation-templates`, `sales` |

Les erreurs sont renvoyées en JSON **sans trace de pile** ; un corps de plus de 3 Mo est refusé (413) ; une route inconnue répond 404.

## 8. Sécurité

![En-têtes de sécurité de /api/health](entreprise/images/plateforme/capture-sante.png)

*Terminal réel : la réponse du serveur porte les en-têtes de sécurité (aucun navigateur n'est nécessaire pour les voir)*

| Domaine | Mesures |
| --- | --- |
| **Authentification** | mots de passe hachés ; double authentification obligatoire en production pour le personnel ; blocage après 5 erreurs ; messages identiques que le compte existe ou non |
| **Sessions et cookies** | durée limitée, cookie `HttpOnly`, `SameSite=Strict`, `Secure` |
| **Requêtes** | anti-CSRF sur toutes les écritures ; limitation de débit par adresse ; corps limité ; traversée de dossiers impossible ; code du serveur jamais servi |
| **En-têtes** | `X-Content-Type-Options`, `X-Frame-Options: DENY`, `Referrer-Policy: no-referrer`, `Permissions-Policy`, `Cross-Origin-*`, CSP sans `eval`, HSTS en HTTPS |
| **Données** | chiffrement des champs sensibles ; sauvegardes vérifiées ; journal d'audit **chaîné** (toute altération se voit) |
| **Argent** | un billet n'est émis qu'après vérification serveur auprès de FlexPay ; jeton HMAC par commande ; reversement à quatre validations |
| **Anti-copie** | robots d'IA et d'aspiration refusés (403), `robots.txt`, `X-Robots-Tag: noai`, cadres et scripts tiers refusés, aucun fichier de correspondance du code (limite : un navigateur reçoit forcément le code qu'il exécute) |
| **Exploitation** | garde-fous de démarrage (`APP_ENV=production`), contrôle de configuration, arrêt propre sur erreur imprévue (données enregistrées, code 1, relance par Docker) |
| **Vie privée** | consentements, téléchargement et suppression des données, rétention 24 mois |

Le détail des essais d'attaque et des mesures est dans le **Rapport d'analyse performance et sécurité**.

## 9. Intégrations externes

| Service | Rôle | Réglage |
| --- | --- | --- |
| **FlexPay** | Mobile Money (M-Pesa, Orange Money, Airtel Money) et paiement par carte ; vérification serveur | `PAYMENT_PROVIDER`, `FLEXPAY_*` |
| **SMS** | codes de vérification, liens et invitations | `SMS_PROVIDER` : Africa's Talking ou passerelle maison |
| **E-mail (SMTP)** | vérification, documents, notifications | `SMTP_*`, `MAIL_FROM` |
| **Google** | connexion facultative | `GOOGLE_CLIENT_ID` |
| **MySQL / MariaDB** | stockage de production | `MYSQL_URL` |
| **Application Android** | scan des agents, hors ligne | APK des Releases |

## 10. Exploitation

| Sujet | Ce qu'il faut savoir |
| --- | --- |
| **Installation** | voir le document d'installation (paquet, source, Docker, XAMPP) |
| **Production** | document de mise en production : six méthodes ; garde-fous obligatoires |
| **Démarrage** | `node server/index.mjs --production` ; `npm run preflight` avant ; `/api/health` pour la supervision |
| **Sauvegardes** | automatiques chaque jour (14 jours en fichier) ; manuelles dans l'administration ; copie hors machine indispensable ; restauration essayée avant la production |
| **Clés** | `TNB_DATA_KEY` : ne jamais changer, copie hors serveur ; clé de signature de l'APK : même clé à chaque version |
| **Mise à jour** | `deploy/mettre-a-jour.sh` : sauvegarde, construction, contrôle, retour automatique |
| **Secours** | `--reset-2fa` et `--reset-password` en ligne de commande ; second administrateur recommandé |
| **Tâches périodiques** | purge des sessions et des commandes impayées, archivage, sauvegardes |
| **Surveillance** | `/api/health` surveillé par un service externe ; journal d'audit ; alertes de l'administration |

## 11. Qualité, tests et performance

![Tests de la plateforme](entreprise/images/plateforme/capture-test-plateforme.png)

*Terminal réel : la suite « plateforme » lance le vrai serveur et le met à l'épreuve (16 contrôles, 0 échec)*

Le dépôt contient **47 suites autonomes** (2 141 vérifications, 0 échec le 13 novembre 2026), chacune lancée avec Node sans service externe : API, Android, vente en ligne, sauvegardes, vie privée, durcissement, organisateurs, audit, invitations (hôtes, KYC, faire-part, clôture, prix, sécurité, revenus), reversements, plateforme, protection d'accès, rendu, déploiement, charge, capacité, contrôle avant production.

![Résultats des 47 suites](entreprise/images/rapport/capture-suites.png)

*Résultats des 47 suites d'essais*

> **Mise à jour du 16 novembre 2026 (3.10.92)** : le dépôt compte désormais **53 suites** ; 50 d'entre elles (hors API et Android, qui demandent un serveur actif, et MySQL, qui demande une base) ont été rejouées une à une : **0 échec, environ 2 180 vérifications**. Les chiffres datés du 13 novembre ci-dessus restent ceux de la 3.10.92.


**Performance mesurée** : jusqu'à 1 million de billets, opérations courantes sous 25 ms ; paiement groupé de 300 invitations en 156 ms ; 3 000 scans par 12 portiques sans double entrée.

## 12. Limites connues

- **Un seul serveur par base** : pas de mise à l'échelle horizontale ; la reprise après panne passe par la sauvegarde.
- **PostgreSQL** n'est pas pris en charge (MySQL 8 / MariaDB seulement).
- **Contrôle automatique bloqué** : l'intégration continue GitHub est arrêtée pour un problème de facturation ; les corrections de la branche `version-3.10.93` et les demandes d'intégration n° 69 et n° 70 attendent son rétablissement.
- **Essais réels à faire** : FlexPay en réel, SMS, SMTP, MySQL géré, Docker et hébergement n'ont pas été essayés en réel ; ils relèvent du test limité.
- **Interface** : la compilation ne vérifie pas les types TypeScript ; l'interface s'appuie sur ses captures et sur les tests du serveur.
- **Application Android** : non réinstallée sur un téléphone pour cette documentation.

## 13. Historique des versions

| Version | Apport principal |
| --- | --- |
| 2.3 à 2.4 | essais en local, mode test des paiements, vérification des comptes (code SMS et e-mail) |
| 2.6.0 | **équipe de validation créée à l'installation** ; reversements validés par plusieurs personnes |
| 2.11.0 | nouveaux taux (8 %, 12 %, 22 %) ; **Mobile Money seul**, plus de compte bancaire |
| 2.13.0 | **contrôle avant production** (`preflight`) ; test de charge ; mise à jour avec retour arrière |
| 3.0.0 | **invitations numériques** ; application Android ; mise en ligne pour un test limité |
| 3.0.9 | « aucun remboursement » expliqué partout |
| 3.1.0 et 3.1.1 | audit des invitations, performance mesurée jusqu'à 1 million de billets ; arrêt propre du serveur ; test de bout en bout |
| **3.10.92** | **publication d'un événement à 3 $** ; invitations 0,60 $ ; trois comptes Mobile Money ; aperçu avant paiement ; 13 modèles ; protection contre la copie ; quatre validations de reversement |
| corrections | préparées sur la branche `version-3.10.93`, en attente du contrôle automatique |

## 14. Glossaire

| Terme | Sens |
| --- | --- |
| **Billet / pass** | titre d'entrée avec QR code signé |
| **Plage (lot)** | série de billets créée pour un événement |
| **Portique** | point de contrôle d'entrée (porte) |
| **RSVP** | confirmation de présence d'un invité |
| **KYC** | vérification d'identité de l'hôte avant les envois |
| **Reversement** | paiement à l'organisateur de ses ventes, net de commission |
| **Callback / rappel** | message de FlexPay à TNB après un paiement ; jamais cru sans vérification |
| **Garde-fous** | contrôles de démarrage obligatoires avec `APP_ENV=production` |
| **`TNB_DATA_KEY`** | clé de chiffrement des données sensibles ; à ne jamais changer ni perdre |
| **Mode test** | paiements simulés ; aucun argent réel |

## 15. Questions fréquentes

**TNB organise-t-elle les événements ?** Non. Elle vend les billets, contrôle l'entrée et encaisse pour le compte des organisateurs.

**Peut-on payer par carte bancaire ?** Le paiement par carte passe par FlexPay ; l'entreprise encaisse et verse **uniquement par Mobile Money**, sans compte bancaire.

**Qui choisit la commission d'un organisateur ?** L'administrateur, d'après le type d'événements déclaré. L'organisateur ne la choisit pas.

**Pourquoi quatre personnes pour un reversement ?** Pour qu'aucune personne seule ne puisse déplacer de l'argent ; chaque validation est tracée.

**Peut-on rembourser une invitation ?** Non, sauf paiement reçu sans émission possible.

**Que se passe-t-il sans réseau au portique ?** L'application contrôle avec la liste téléchargée et envoie les entrées au retour du réseau.

**Peut-on utiliser PostgreSQL ?** Pas dans la version 3.10.92 : MySQL 8 ou MariaDB.

## 16. Limites de cette documentation

Les chiffres (lignes, modules, routes, constantes) sont relevés dans le code de la version 3.10.92 ; les tests cités ont été lancés le 13 novembre 2026. Les captures d'écran de l'application viennent des instances de démonstration ; les captures de terminal viennent d'un serveur réellement lancé pour la rédaction. Ni FlexPay, ni les SMS, ni l'e-mail, ni MySQL, ni Docker, ni un hébergeur n'ont été essayés en réel pour cette documentation, et l'application Android n'a pas été réinstallée.
