# Ticket Nde Biso — Cartographie de l'application

Chris Kamanda · 13 novembre 2026 · application en version 3.10.92

> Ce document montre comment l'application est construite : les couches, les écrans, les rôles, les modules du serveur, les routes, les données, les flux principaux, la sécurité, les intégrations, le déploiement et les tests. Il remplace la cartographie 3.0.1 (9 novembre 2026). Les chiffres sont mesurés sur le code de la version 3.10.92 ; les captures viennent d'une instance de démonstration (données d'essai).

## 1. Vue d'ensemble

Ticket Nde Biso (TNB) vend des billets et contrôle l'entrée et les paiements d'événements en RDC. TNB n'organise pas les événements : elle fournit la billetterie, les points de vente, le contrôle d'accès par QR code et les encaissements Mobile Money (FlexPay). Un second produit s'y ajoute : les **invitations numériques payantes** pour les hôtes (mariage, fête, gala, conférence, réunion d'affaires), payées avant émission.

| Élément | Choix technique |
| --- | --- |
| Serveur | Node 20 ou plus, sans framework (`server/*.mjs`), API JSON + fichiers statiques ; 9 575 lignes |
| Interface | React 19, Vite, Tailwind 4, TypeScript ; environ 44 composants, environ 17 900 lignes (l'ancien code caisse/stock a été retiré en 3.10.93) ; la compilation ne vérifie pas les types |
| Application Android | Kotlin, CameraX et ML Kit ; 1 013 lignes ; scan des agents |
| Stockage | MySQL/MariaDB en production ; fichiers JSON en démonstration ou secours |
| Paiement | Mobile Money uniquement (M-Pesa, Orange Money, Airtel Money) via FlexPay ; rappels jamais crus sur parole (jeton HMAC par commande) |
| Messages | SMS (Africa's Talking ou webhook), e-mail SMTP, connexion Google facultative |
| Déploiement | Docker Compose, sans Docker, Synology, XAMPP, Railway |
| Tests | 47 suites autonomes, 2 141 vérifications, 0 échec (mesuré le 13 novembre 2026) |

![Architecture générale](images/cartographie/architecture.png)

*Architecture générale : utilisateurs, interface, serveur, stockage et services externes*

## 2. Ce qui a changé depuis la cartographie 3.0.1

| Sujet | 3.0.1 | 3.10.92 |
| --- | --- | --- |
| Prix d'une invitation | 0,62 $ fixe | **0,60 $** par défaut, réglable de 0,05 à 50 $, jusqu'à 5 paliers dégressifs |
| Publication d'un événement | n'existait pas | **3 $**, une seule fois, avec la première commande ; réglable de 0 à 50 $ |
| Aperçu avant paiement | non | **obligatoire** : carte réelle + contrôle de fiabilité + case « J'ai vérifié l'aperçu » |
| Comptes Mobile Money de l'entreprise | non cartographiés | **trois** : M-Pesa, Orange Money, Airtel Money ; encaissement et commissions sur deux opérateurs différents |
| Reversements | validation par la finance | **quatre validations** : chef d'entreprise, responsable commercial, administrateur, admin financier |
| Modèles de carte d'invitation | 6 | **13** (dont Art Déco Or, Damas Bordeaux, Or et Noir) ; carte rectangulaire avec souche |
| Faire-part | carte seule | **page d'invitation complète** : cérémonie, réception, programme, aperçu en direct |
| Clôture d'un événement d'hôte | non | bouton « Clôturer l'événement » |
| Protection contre la copie | non | **robots d'IA et d'aspiration refusés**, `robots.txt`, `X-Robots-Tag`, cadres et scripts tiers refusés, aucun fichier de correspondance du code |
| Modules serveur | 19 | 21 : ajout de `anti-copie.mjs` et `invitation-pricing.mjs` |
| Tests | 43 suites, 1 933 vérifications | 47 suites, 2 141 vérifications |
| Performance | non mesurée à grande échelle | mesurée jusqu'à 1 million de billets : opérations courantes sous 25 ms, paiement groupé de 300 invitations 156 ms |

## 3. Les trois couches de l'application

| Couche | Public concerné | Écrans principaux |
| --- | --- | --- |
| Site public | Visiteurs, acheteurs, invités | Accueil et événements (`PublicSite`), page d'un événement (`PublicTicket`), paiement (`CheckoutModal`), tarifs, invitations sans compte, confirmation de présence (`RsvpPage`), confidentialité |
| Espaces connectés | Clients, hôtes, organisateurs | `ClientPortal`, `HostSpace`, `OrganizerSpace`, vérification de compte, KYC |
| Personnel et administration | Admin, agents, chef d'entreprise, commercial, finance | `AdminPanel`, `AdminControl`, `DashboardView`, `FinanceView`, `CeoAnalyticsView`, `KycReviewView`, `AuditView`, `BackupPanel`, `ReportsView` |

### 3.1 Site public

![Accueil de la billetterie](images/formation/accueil.jpg)

*Accueil : `PublicSite`. Présente les événements, les trois promesses (QR signé, contrôle anti-fraude, paiement Mobile Money) et l'accès aux invitations.*

![Page d'un événement](images/formation/detail.jpg)

*Page d'un événement : `PublicTicket`. Catégories, prix en dollars, disponibilité, bouton d'achat.*

![Paiement](images/formation/payer.jpg)

*Paiement : `CheckoutModal`. Numéro Mobile Money, confirmation sur le téléphone ; le montant est toujours recalculé par le serveur.*

![Page publique des invitations](images/formation/inv-public.jpg)

*Invitations : page publique d'entrée du produit hôtes, avec les tarifs (3 $ de publication, 0,60 $ par invitation).*

### 3.2 Espaces connectés

![Mes billets](images/formation/billets.jpg)

*Client : `ClientPortal`, « Mes billets » avec QR codes et « Mes commandes ».*

![Espace hôte](images/formation/hote-evts.jpg)

*Hôte : `HostSpace`, liste de ses événements, vérification de l'identité, création des invitations.*

![Suivi hôte](images/formation/hote-suivi.jpg)

*Hôte : suivi des invitations (réponses, présence, renvoi du SMS, clôture).*

![Aperçu de la carte](images/formation/apercu-carte.jpg)

*Aperçu obligatoire avant paiement : `InvitationCard` et `FairePart`.*

![Tableau de bord organisateur](images/formation/orga-tableau.jpg)

*Organisateur : `OrganizerSpace`, dossier, formule, sommes dues. Autres onglets : événements, ventes en ligne, plages de billets, répertoire, reversements, rapports.*

### 3.3 Personnel et administration

![Portique](images/formation/orga-portique.jpg)

*Portique : lecture des QR codes par le navigateur (l'application Android fait de même).*

![Tableau de bord de supervision](images/formation/adm-tableau.jpg)

*Administrateur : `DashboardView`, événements, billets, recettes, commission, remplissage, entrées.*

![Tarifs](images/formation/adm-tarifs.jpg)

*Administrateur : `AdminControl`, tarifs des formules, des invitations et de la publication.*

![Journal d'audit](images/formation/adm-audit.jpg)

*Administrateur : `AuditView`, journal d'audit chaîné de toutes les actions sensibles.*

![Finance](images/formation/fin-accueil.jpg)

*Admin financier : `FinanceView`, sommes dues, demandes à traiter, rapprochement.*

![Comptes Mobile Money](images/formation/fin-comptes.jpg)

*Admin financier : les trois comptes Mobile Money de l'entreprise.*

![KYC](images/formation/adm-kyc.jpg)

*Vérification de l'identité des hôtes : `KycReviewView`.*

![Revenus des invitations](images/formation/adm-revinv.jpg)

*Revenus des invitations par événement et par créateur : `InvitationRevenueView`.*

![Analyse et objectifs](images/formation/adm-analyse.jpg)

*Chef d'entreprise : `CeoAnalyticsView`, prévisions sur trois mois et objectifs.*

## 4. Rôles et accès

| Rôle | Ce qu'il peut faire | Double authentification |
| --- | --- | --- |
| Visiteur | Voir les événements, acheter un billet, créer une invitation sans compte (lien personnel secret) | non |
| Client / hôte | Acheter, retrouver ses billets ; gérer ses invitations ; KYC | non |
| Organisateur | Créer ses événements, plages de billets, ventes, rapports, demander ses reversements | **oui** |
| Agent | Scanner les billets et invitations à l'entrée | non |
| Responsable commercial | Suivi des organisateurs ; 2e confirmation des reversements | **oui** |
| Admin financier | Trois comptes Mobile Money ; transferts ; rapprochement | **oui** |
| Chef d'entreprise | Tableaux de bord et analyses ; 1re confirmation des reversements | **oui** |
| Administrateur | Tout, plus utilisateurs, KYC, sauvegardes, réglages, journal d'audit ; validation finale | **oui** |

L'hôte sans compte n'a pas de session : il utilise un jeton signé (en-tête `X-Host-Token`) qui n'ouvre que ses propres routes.

## 5. Modules du serveur

| Module | Lignes | Rôle |
| --- | --- | --- |
| `kolapass.mjs` | 2 691 | Cœur billetterie : événements, lots, billets, vente, scan et contrôle d'accès, reversements, commandes en ligne, rôles de l'équipe |
| `app.mjs` | 1 973 | Routeur HTTP, authentification des requêtes, limitation de débit, CSP et en-têtes, protection anti-copie, tâches périodiques |
| `hotes.mjs` | 1 076 | Produit invitations : hôte sans compte, commandes, émission, RSVP, régénération de QR, calendrier ICS, purge |
| `tracking.mjs` | 389 | Suivi d'activité et vérification de comptes |
| `index.mjs` | 316 | Démarrage, configuration, arrêt propre |
| `backups.mjs` | 316 | Sauvegardes, restauration, intégrité |
| `store.mjs` / `store-core.mjs` / `store-mysql.mjs` | 281 / 221 / 288 | Stockage : mémoire/JSON, noyau commun (deltas, empreintes), MySQL |
| `auth.mjs` | 261 | Mots de passe, sessions, signatures des QR et des liens RSVP |
| `partners.mjs` | 180 | Partenaires et logos |
| `payments.mjs` | 178 | FlexPay : initiation, rappel, idempotence |
| `filters.mjs` | 172 | Filtres et recherches des listes |
| `notify.mjs` | 167 | SMS et e-mail |
| `archives.mjs` | 159 | Archivage et rétention |
| `invitation-templates.mjs` | 158 | Les 13 modèles de carte d'invitation |
| `audit.mjs` | 154 | Journal d'audit chaîné |
| `fieldcrypto.mjs` | 150 | Chiffrement des champs sensibles au repos (clé `TNB_DATA_KEY`) |
| `verification.mjs` / `visits.mjs` / `preflight.mjs` | 143 / 101 / 82 | Vérification du compte, visites, contrôles de configuration au démarrage |
| `invitation-pricing.mjs` | 65 | Tarif d'invitation, paliers, frais de publication, événement « publié » |
| `anti-copie.mjs` | 54 | Blocage des robots et copieurs, `robots.txt`, `X-Robots-Tag` |

## 6. Familles de routes API

Une centaine de routes, regroupées par préfixe. Les écritures exigent l'en-tête anti-CSRF `X-Requested-With` ; les routes sensibles et publiques sont limitées en débit par adresse IP. `/api/health` et `/robots.txt` sont les deux chemins ouverts aux outils de supervision.

| Famille | Contenu |
| --- | --- |
| `/api/public` | Événements, billets publics, configuration et démarrage des invitations, lien perdu, RSVP, calendrier ICS |
| `/api/auth`, `/api/verify`, `/api/me` | Connexion, inscription, Google, mot de passe, double authentification, vérification du téléphone et de l'e-mail |
| `/api/host`, `/api/invitations` | Espace hôte (profil, événements, invitations, aperçu, QR, KYC) et revenus des invitations (administrateur et chef d'entreprise) |
| `/api/events`, `/api/organizer(s)` | Création et gestion des événements, plages, ventes, validation des organisateurs |
| `/api/orders`, `/api/payments` | Commandes de billets et d'invitations, état, rappels FlexPay |
| `/api/passes`, `/api/scan` | Billets, vérification, scan d'entrée |
| `/api/payouts`, `/api/deposits`, `/api/reconciliation` | Reversements en quatre étapes, dépôts, rapprochement |
| `/api/backups`, `/api/restore`, `/api/archives` | Sauvegardes, restauration, archivage |
| `/api/admin`, `/api/users`, `/api/settings`, `/api/audit` | KYC, utilisateurs, réglages (tarifs, comptes), journal d'audit |
| Autres | `partners`, `messages`, `objectives`, `transfers`, `visits`, `team`, `state`, `health`, `setup`, `documents`, `invitation-templates`, `sales` |

## 7. Les données

| Collection | Contenu |
| --- | --- |
| `users` | Comptes, rôles, hôtes sans compte, KYC, consentements |
| `sessions` | Sessions de connexion (empreinte du jeton) |
| `events` | Événements ; un événement d'hôte réutilise la même collection |
| `batches` | Plages de billets |
| `passes` | Billets et invitations (réponse RSVP, SMS, révision du QR) |
| `orders` | Commandes (billets ou invitations), statut, jeton HMAC du rappel, frais de publication |
| `payouts`, `transfers` | Reversements aux organisateurs ; virements internes (commissions) |
| `logs`, `audit` | Journal d'activité et journal d'audit chaîné |
| `media`, `messages` | Images (logos, photos) et messages SMS/e-mail en file |

Les champs sensibles sont chiffrés au repos ; les sauvegardes sont compressées et vérifiées par empreinte SHA-256.

## 8. Flux principaux

### 8.1 Achat d'un billet

![Flux d'achat](images/cartographie/flux-achat.png)

*Le rappel FlexPay n'est jamais cru : le serveur revérifie la transaction ; le jeton HMAC de la commande empêche de forger un rappel. L'émission est idempotente.*

### 8.2 Invitations numériques

![Flux des invitations](images/cartographie/flux-invitations.png)

*Aucune invitation n'existe avant le paiement. Le serveur est seul juge du montant. Pas de remboursement d'une invitation payée. Un hôte jamais payé est purgé après 24 h.*

### 8.3 Contrôle d'entrée

![Flux de contrôle](images/cartographie/flux-scan.png)

*Pour une invitation : refus « trop tôt » avant 12 h avant l'événement, « trop tard » après 48 h. Un invité qui avait décliné est signalé. Régénérer un QR (3 fois au plus) invalide l'ancien.*

### 8.4 Reversement à l'organisateur

![Flux de reversement](images/cartographie/flux-reversement.png)

*Quatre personnes différentes interviennent, dans l'ordre. Avant l'événement, le reversement est limité à 50 % du solde. Chaque étape est dans le journal d'audit.*

## 9. Sécurité (vue d'ensemble)

| Domaine | Mesures |
| --- | --- |
| Accès | Mots de passe hachés, sessions, double authentification (admin, organisateurs, équipe), limitation de débit par adresse IP, anti-CSRF |
| Billets | QR signé HMAC-SHA256, billet à usage unique, régénération limitée, hors ligne contrôlé |
| Argent | Mobile Money seul, rappels revérifiés, montants calculés par le serveur, quatre validations, rapprochement |
| Données | Chiffrement des champs sensibles, sauvegardes vérifiées par empreinte, journal d'audit chaîné, rétention et anonymisation |
| Protection de la plateforme (3.10.92) | Robots d'IA et d'aspiration, intégration dans un site tiers et scripts depuis un autre site refusés ; pages privées non indexées ; aucun fichier `.map` |
| Messages | Aucun lien web dans les textes SMS envoyés (anti-hameçonnage) |

Limite : un navigateur reçoit forcément le code de l'interface ; la vraie protection est côté serveur (authentification, signatures, limites de débit). Le blocage par nom de robot arrête ceux qui s'annoncent honnêtement.

## 10. Intégrations externes

| Service | Usage et état |
| --- | --- |
| FlexPay | Encaissement Mobile Money. Contrat et test en réel à faire (le mode test simule) |
| SMS | Africa's Talking ou webhook : codes de vérification, invitations, rappels ; exigé en exploitation |
| SMTP | Liens de vérification des comptes et e-mails de service |
| Google | Connexion facultative |
| MySQL/MariaDB | Stockage de production ; suite de tests MySQL à exécuter sur un vrai MySQL |

### 10.1 Application Android des agents

Application de scan (Kotlin, CameraX et ML Kit, 1 013 lignes) : connexion, choix de l'événement et du portique, lecture du QR, contrôle hors ligne si l'administrateur l'autorise, file des scans envoyés au retour du réseau. Elle reconnaît les invitations (INVITATION OK, TROP TÔT, INVITATION EXPIRÉE), signale un invité qui avait décliné et contrôle la fenêtre d'entrée (12 h avant, 48 h après) même hors ligne.

### 10.2 Rendu et marque

Le logo Ticket Nde Biso (celui que l'administrateur a téléversé, sinon le logo intégré) apparaît en filigrane dans le fond de l'application, masqué à l'impression. Les 13 modèles d'invitation ont un contraste d'au moins 4,5:1.

## 11. Déploiement

| Voie | Description |
| --- | --- |
| A. Docker Compose | `deploy/docker-compose.production.yml` : init, arrêt propre 30 s, santé |
| B. Sans Docker | Node + MySQL installés sur le serveur |
| C. Hébergeurs | Railway, Synology, XAMPP (guides et exemples d'environnement) |
| Mise à jour | `deploy/mettre-a-jour.sh` : contrôle préalable, sauvegarde, étiquette d'image, reconstruction, attente de santé, retour arrière automatique |
| Vérification | `deploy/verifier-deploiement.sh` : contrôles après déploiement (santé, en-têtes, secrets non exposés, CSRF, limitation de débit) |

Depuis la protection anti-copie, un script de vérification qui utilise `curl` ou un navigateur sans interface doit s'identifier avec un nom de navigateur normal, sinon il reçoit l'erreur 403.

## 12. Tests

47 suites autonomes et 2 141 vérifications, 0 échec (mesure du 13 novembre 2026). Suites propres aux invitations : `invitations-hotes` (207), `kyc-hotes` (61), `invites-sans-compte` (38), `securite-invitations` (96), `revenus-invitations` (28), `prix-invitation` (53), `faire-part` (29), `rendu` (63). Suites d'argent : `validation-reversements` (110), `momo` (49), `qa-argent` (40). Protection : `protection-acces` (47), `qa-crash` (97). Les suites `api`, `android`, `mysql`, `charge` et `capacite` demandent un serveur lancé ou un vrai MySQL : elles ne sont pas comptées ici et se rejouent en intégration continue.

## 13. Limites connues

- L'interface n'est compilée que par l'intégration continue GitHub, qui est actuellement bloquée par la facturation du compte : rien n'est fusionné ni publié depuis les branches en attente.
- FlexPay, SMS, Google, MySQL et Docker n'ont pas été testés en réel.
- Le nombre exact de routes n'est pas figé : il faut lire `app.mjs` pour un décompte exact.
- Sans compte ni KYC, le risque d'abus (créations en masse) est borné par des plafonds ; un code SMS avant paiement serait un renfort possible.
- La politique de remboursement des invitations est « aucun remboursement » ; elle reste une décision commerciale à confirmer par contrat.
