# Ticket Nde Biso — billetterie et contrôle d'accès

Billets à QR code signé, vendus au guichet ou par plages, contrôlés au portique depuis plusieurs téléphones ou postes. Toutes les données sont sur **un seul serveur** : un billet ne peut entrer qu'une fois, même avec plusieurs portes.

## Tester en local

Guide pas à pas (Windows, macOS, Linux ; paquet prêt à lancer ou code source ; téléphones sur le même Wi-Fi ; parcours de test) : **[docs/EXECUTION-LOCALE.md](docs/EXECUTION-LOCALE.md)**. Plan de test complet : [docs/PHASE_TEST.md](docs/PHASE_TEST.md).

## Mise en production

Le guide **[docs/PRODUCTION.md](docs/PRODUCTION.md)** couvre toute la mise en ligne :

- le choix de l'hébergement ;
- l'installation pas à pas : **MySQL 8**, HTTPS automatique, sauvegardes quotidiennes ;
- **l'endroit où mettre les clés de paiement FlexPay**, à savoir le fichier unique `deploy/.env.production` ;
- la sécurité (double authentification, limitation de débit, mode exploitation) ;
- la modification des titres.

**Déployer vous-même avec votre propre base MySQL** : guide détaillé **[docs/DEPLOYER-SOI-MEME.md](docs/DEPLOYER-SOI-MEME.md)**. Il propose trois routes :

| Route | Base de données | Installation |
|---|---|---|
| A | MySQL fourni dans Docker | `sudo bash deploy/install.sh`, choix A |
| B | **votre MySQL** (même serveur, autre serveur, base managée) + Docker | `sudo bash deploy/install.sh`, choix B |
| C | **votre MySQL**, **sans Docker** (Node + systemd + Caddy) | `sudo bash deploy/sans-docker/installer-sans-docker.sh` |
| Synology | NAS DS923+ / DSM 7.4 (Container Manager, MySQL, proxy inversé HTTPS) | guide **[docs/DEPLOIEMENT-SYNOLOGY.md](docs/DEPLOIEMENT-SYNOLOGY.md)** |

**Business plan, modèle de contrat organisateur et accord de partenariat** : [docs/entreprise](docs/entreprise/README.md).

**Garder le projet sur votre ordinateur et le retirer de GitHub** : [docs/COPIE-LOCALE-ET-GITHUB.md](docs/COPIE-LOCALE-ET-GITHUB.md).

**Sécurité des données et vie privée** (audit, corrections, clé `TNB_DATA_KEY`) : [docs/SECURITE-ET-VIE-PRIVEE.md](docs/SECURITE-ET-VIE-PRIVEE.md).

## Support Client TNB (3.10.93)

Nouveau rôle (en nombre illimité) pour répondre au chat en direct : file d'attente commune, bouton « Je prends la main » (un seul conseiller l'emporte), discussion lisible **seulement** du conseiller et du client, historique conservé, export (JSON, CSV, Excel) et import. Détails : [docs/SUPPORT-CLIENT-TNB-3.10.93.md](docs/SUPPORT-CLIENT-TNB-3.10.93.md). Test : `npm run test:support-client`.

## Design commun et réglages d'affichage (3.10.93)

Cartes plus fines, chiffres en deux colonnes sur téléphone, ombres de défilement sur les tableaux, squelette de chargement, très grands écrans mieux exploités. Chaque utilisateur peut régler la **taille du texte** et la **densité** (menu du compte, ou pied du site public) ; le choix reste dans son navigateur. Détails : [docs/DESIGN-ET-AFFICHAGE-3.10.93.md](docs/DESIGN-ET-AFFICHAGE-3.10.93.md). Test : `npm run test:affichage`.

## Nouveautés 3.10.92

Business plan, présentation du projet global et présentation aux investisseurs et partenaires mis à jour en 3.10.92 (Word et PowerPoint, avec captures) : voir [docs/entreprise/README.md](docs/entreprise/README.md).

Guide d'utilisation illustré (Word et PowerPoint ; pour le personnel, voir le Guide d'utilisation du personnel ci-dessous) : [docs/word/TNB-3.10.92-Guide-d-utilisation.docx](docs/word/TNB-3.10.92-Guide-d-utilisation.docx) et [docs/presentation/TNB-3.10.92-Guide-d-utilisation.pptx](docs/presentation/TNB-3.10.92-Guide-d-utilisation.pptx). Correction : un événement déjà publié n'annonce plus les 3 $ de publication dans l'espace hôte ; le badge des comptes Mobile Money indique « 3 comptes configurés ».

La page publique des invitations annonce les frais de publication (3 $, une seule fois) **lorsqu'ils sont activés** (ils sont désactivés par défaut) et les textes de paiement des acheteurs ne citent plus que M-Pesa, Orange Money et Airtel Money.

## Nouveautés 3.10.92 (suite) — heure de début et de fin, clôture automatique

- **Chaque événement a une heure de début ET une heure de fin**, obligatoires à la création (administrateur, organisateur, hôte d'invitations) : la fin doit être après le début, 14 jours au plus. Reporter le début décale la fin (même durée). Les événements créés avant gardent « début + 6 h » tant qu'on ne saisit pas leur heure de fin (signalé dans « Modifier »).
- **Après l'heure de fin, la vente se ferme** (en ligne et au guichet). **Le délai de clôture automatique** (6 h par défaut, réglable de 0 à 72 h dans Administration → Tarifs) passé, **le système signale la fin et déclare l'événement clos** : le portique se ferme, les reversements deviennent possibles (leurs quatre validations ne changent pas). Tâche de fond toutes les 30 secondes, tracée au journal d'audit (« Événement clos automatiquement », utilisateur « Système »).
- **Jamais clos automatiquement** : un événement annulé, archivé, ou dont l'administrateur a suspendu la clôture automatique (case dans « Modifier », pour un litige). Un événement clos automatiquement puis rouvert par l'administrateur ne se reclôt pas tout seul.
- **Scans hors ligne** faits avant la clôture et synchronisés après : acceptés (leur horodatage fait foi) ; un scan daté après la clôture est refusé.
- **Dossier d'événement** : affiche début, fin, clôture automatique prévue, et le point d'attention correspondant ; la liste de l'équipe classe « passé » un événement après son heure de fin.
- **Nouvelle suite** `server/tests/fin-evenement.test.mjs` (`npm run test:fin`, 41 vérifications). Pour les tests, `TNB_AUTO_CLOSE=off` (défaut dans les suites) coupe la tâche de clôture automatique. Version affichée inchangée : **3.10.92**.
- **Vente en ligne et plages : fermées 2 h 30 après l'heure de début** (réglable de 0 à 720 minutes dans Administration → Tarifs, 150 par défaut), sans jamais dépasser l'heure de fin. Passé ce délai : plus de commande en ligne, plus de génération de plages de billets, et l'événement disparaît du catalogue public (la fiche publique indique « Vente en ligne ouverte jusqu'à HH:MM »). **Le guichet reste ouvert jusqu'à l'heure de fin** (ventes sur place). Une commande créée avant la limite et payée après est honorée (l'argent est déjà reçu). Suite `server/tests/vente-limite.test.mjs` (`npm run test:limite`, 20 vérifications).
- **Guide de test d'une demande de reversement, pas à pas** : [Word](docs/word/TNB-3.10.92-Guide-test-demande-de-reversement.docx) et [PDF](docs/pdf/TNB-3.10.92-Guide-test-demande-de-reversement.pdf) (rôles, règles, 9 étapes avec captures d'un vrai serveur, liste de contrôle, dépannage). Le déroulé est rejouable : `node server/tests/demonstration-reversement.mjs`.
- **Application Android des agents : écran d'accueil à quatre options** (la caméra ne s'ouvre plus toute seule) : **1. Commencer le scan** (avec **1.1 Choix de l'événement** et du portique : seuls les portiques de l'événement choisi sont proposés), **2. Paramètres** (bip, vibration, écran allumé, durée d'affichage du résultat, intervalle de synchronisation, test des signaux, resynchronisation complète, version, déconnexion), **3. Historique des scans** (mes scans / tous les agents / doublons et refus, recherche, scans hors ligne en attente d'envoi), **4. Billets scannés et non scannés** (totaux et taux d'entrée, **nombre et coût total des billets non scannés**, détail par catégorie et par portique, listes « Non scannés » et « Scannés » avec recherche). Nouvelle route `GET /api/scan/summary` : totaux seulement (ni nom, ni code, ni prix d'un billet isolé), calculée une fois par version de la base ; suite `server/tests/resume-scan.test.mjs` (`npm run test:resume`, 24 vérifications). Performance : compteurs d'entrées précalculés (plus de parcours de la liste à chaque scan), listes construites hors du fil d'affichage et affichées à la demande (ListView), synchronisation partagée entre écrans (un seul passage à la fois, liste rechargée seulement si la base a changé), intervalle réglable.

## Nouveautés 3.10.92 (suite) — rapprochement du relevé de l'agrégateur

- **Finance → Rapprochement des paiements en ligne** : le Chef d'entreprise, l'Admin financier et l'administrateur choisissent le relevé CSV exporté du portail de l'agrégateur ; l'application le compare aux commandes (`POST /api/reconciliation/import`). Colonnes reconnues (français ou anglais, séparateur `;` `,` ou tabulation) : référence ou n° de transaction, montant, devise, statut, date, frais.
- **Écarts détectés** : argent encaissé par l'agrégateur sans commande chez nous ; commande payée chez nous mais refusée chez lui ; montant ou devise différents ; payé chez lui mais commande restée en attente ; commande payée absente du relevé (sur la période du relevé, premier et dernier jours exclus) ; lignes en double. Totaux encaissés, frais de l'agrégateur et différence avec l'application.
- **Confidentialité** : le relevé n'est pas conservé (seul un résumé va au journal d'audit) ; la réponse ne contient ni nom ni téléphone. Liste des écarts téléchargeable en CSV. Responsable commercial, organisateurs et clients : accès refusé.
- **Nouvelle suite** `server/tests/rapprochement-agregateur.test.mjs` (`npm run test:releve`, 30 vérifications).

## Nouveautés 3.10.92 (suite) — dossier de l'événement

- **Un clic sur un événement, en cours ou passé, ouvre son dossier** pour l'administrateur, le Chef d'entreprise, l'Admin financier, le Responsable commercial et l'organisateur (les siens seulement). Sept rubriques : **Résumé** (chiffres clés, remplissage, points d'attention), **Ventes** (par canal : en ligne, guichet de l'administration, guichet de l'organisateur ; par catégorie ; paiements en ligne par moyen), **Portiques** (entrées par porte, doublons, liste noire, saisies manuelles, scans hors ligne, affluence par heure), **Commissions** de l'événement, **Reversements** (chaque demande avec son circuit de validation en quatre étapes et ce qui reste à faire), **Remboursements et espèces** (événement annulé, espèces du guichet versées ou non), **Historique** (chronologie et, pour l'administrateur et le Chef d'entreprise, journal d'audit de l'événement).
- **Où cliquer** : onglet « Dossiers des événements » (administrateur, organisateur) ou « Événements en cours et passés » (équipe) ; bouton « Ouvrir le dossier » sur chaque carte d'événement ; titre de l'événement dans « Ce que Ticket Nde Biso doit » (organisateur) et dans les sommes dues de l'onglet Finance.
- **Calculé par le serveur** (`GET /api/events/:id/dossier`) : l'équipe de validation n'a toujours ni billets, ni commandes, ni journal de scans en mémoire. Aucun nom, téléphone ni QR code d'acheteur n'est transmis à l'équipe (noms complets seulement pour l'Admin financier, pour rembourser) ; comptes de destination masqués sauf pour l'Admin financier ; un organisateur ne peut pas ouvrir le dossier d'un autre, ni le sien tant que son compte est suspendu ou pas encore validé (403).
- **Commissions** : celles de l'événement sont calculées sur ses ventes ; les virements de commissions vers le compte des commissions restent globaux (Finance → Trésorerie).
- **Nouvelle suite** `server/tests/dossier-evenement.test.mjs` (`npm run test:dossier`, 44 vérifications). Version affichée inchangée : **3.10.92**.

## Nouveautés 3.10.92 (suite) — cohérence et sécurité de l'argent (audit du 16 novembre 2026)

- **Report de date encadré** : avec des billets vendus, l'organisateur reporte de 365 jours au plus d'un coup et au plus 3 fois (l'administrateur peut déroger) ; l'historique des reports est conservé. La date d'un événement **clos, dont la fin est signalée, ou annulé** ne peut plus changer (sinon un événement clos reporté dans le futur retardait les remboursements et contournait la logique du plafond d'avant événement).
- **Plafond d'avant événement pour tous** : les 50 % (contrat, article 7.3) s'appliquent à tout organisateur ou partenaire, y compris les comptes ouverts par l'administration (ils en étaient exclus).
- **Paiement d'un reversement revérifié au moment du transfert** : événement toujours clos et non annulé, bénéficiaire toujours validé, coordonnées de transfert inchangées et vérifiées, plafond d'avant événement sur le total payé. Un reversement qui ne passe plus ces contrôles est refusé à l'Admin financier (il le rejette).
- **Trésorerie** : nouveau « solde réel » (espèces réellement déposées) à comparer au relevé Mobile Money, à côté du « solde attendu » (une fois toutes les espèces déposées) ; l'écran Finance affiche l'écart quand des espèces restent à déposer.
- **Sans clé de chiffrement en exploitation** (`APP_ENV` ou `NODE_ENV` = production) : le rappel FlexPay et les sceaux d'intégrité sont refusés (avant : acceptés). L'installation de production refusait déjà de démarrer sans clé ; c'est une seconde barrière.
- **Version** : source unique `package.json` (3.10.92), affichée par `/api/health` pour la supervision. Doublon de clé retiré dans la réponse des invitations publiques. Libellés des rapports de tests corrigés (« undefined »).
- **Nouvelle suite** `server/tests/coherence-3-10-92.test.mjs` (`npm run test:coherence`, 27 vérifications).
- **Paiement de publication activable** : les 3 $ de publication d'un événement d'hôte (payés avec la première commande d'invitations) s'**activent et se désactivent** par l'**Administrateur ou le Chef d'entreprise** (onglet *Revenus invitations*, carte « Paiement de publication »), **en début ou en fin de chaque trimestre** (les 15 premiers et 15 derniers jours, heure de Kinshasa). **Désactivé par défaut** : tant que l'Administrateur ou le Chef d'entreprise ne l'a pas activé, la publication est gratuite ; désactivé, il vaut 0 $ partout (site public, commande, tableau de bord de l'hôte) et le montant réglé (3 $ par défaut) est conservé. Chaque décision est journalisée (qui, quand, trimestre, motif) et demande la confirmation d'identité (mot de passe + code 2FA) ; l'application rappelle de décider (bandeau) tant que rien n'a été décidé dans la fenêtre, et l'on peut simplement « maintenir l'état actuel ». Route `PUT /api/settings/publish-fee` (`{ enabled, amountUSD?, reason? }`), réservée aux rôles `admin` et `ceo`. Suite `npm run test:frais-publication` (67 vérifications).

## Nouveautés 3.10.92 — version finale

- **Publication d'un événement : 3 $** (réglable 0–50 $ dans Administration → Tarifs), ajoutés une seule fois à la première commande d'invitations de l'événement ; **invitations : 0,60 $ pièce** par défaut. Un événement déjà payé est considéré comme publié. Pas de remboursement.
- **Trois comptes Mobile Money pour l'entreprise** : M-Pesa, Orange Money, Airtel Money (Afrimoney retiré des comptes de l'entreprise ; la destination de reversement d'un organisateur n'a pas changé). Une ancienne configuration à quatre comptes doit être refaite dans Finance.
- **Aperçu avant génération** : l'hôte voit la carte réelle (premier invité, faire-part) et un contrôle de fiabilité (numéros, doublons, date, lieu, montant) et doit cocher « J'ai vérifié l'aperçu » avant de payer. Contrôle fait dans l'interface ; le serveur reste seul juge du montant.
- **Protection contre la copie** : robots d'IA et d'entraînement (GPTBot, ClaudeBot, CCBot, PerplexityBot, Google-Extended…), aspirateurs de sites et scripts anonymes refusés (403) ; `robots.txt`, `X-Robots-Tag: noai`, pages privées non indexables ; intégration en cadre ou chargement des scripts depuis un autre site refusés ; aucun fichier de correspondance du code. Limite : un navigateur reçoit forcément le code de l'interface ; la vraie protection est côté serveur (authentification, signatures, limites). Le blocage par nom de robot arrête ceux qui s'annoncent honnêtement. Tests : `server/tests/protection-acces.test.mjs`.

## Nouveautés 3.1.1 — fond de la plateforme

Analyse et conseils finaux : `docs/ANALYSE-PLATEFORME-3.1.1.md`. Le serveur enregistre ses données puis s'arrête (code 1, relance automatique par Docker) sur une erreur imprévue, au lieu de s'arrêter brutalement ou de rester dans un état inconnu ; plafond de 20 000 connexions simultanées ; nouveau test du vrai serveur de bout en bout (`server/tests/plateforme.test.mjs`, 16 contrôles).

## Nouveautés 3.1.0 — module invitations : analyse, performance, sécurité

Analyse complète dans `docs/AUDIT-INVITATIONS-3.1.0.md`. Performance mesurée jusqu'à 1 million de billets (toutes les opérations sous 100 ms). Corrections : **liens web refusés dans les textes envoyés par SMS** (anti-hameçonnage), **lien personnel renouvelable** (« Renouveler mon lien »), échappement du calendrier .ics, grosses écritures sans dépassement de pile. Test : `server/tests/durcissement-invitations.test.mjs` (37 contrôles).

## Nouveautés 3.0.9 — « aucun remboursement » expliqué partout

Décision : une invitation payée n'est **jamais remboursée** (événement annulé, reporté ou invités modifiés). Seule exception : un paiement reçu sans que les invitations puissent être émises (erreur technique). Le message figure maintenant avant le paiement, dans la confirmation d'annulation et sur la page Tarifs, qui affiche aussi le tarif dégressif et le bon nombre de modèles (13).

## Nouveautés 3.0.8 — prix des invitations réglable

L'administrateur règle le **prix d'une invitation** (0,60 $ par défaut, entre 0,05 et 50 $) et, au choix, jusqu'à 5 **paliers dégressifs** par commande (« dès 100 invitations : 0,50 $ chacune ») dans Administration → Tarifs et contact. Le nouveau prix ne s'applique qu'aux commandes futures ; chaque commande garde le prix du jour. L'hôte voit le tarif dégressif au moment de payer. Le serveur reste seul juge du montant. Test : `server/tests/prix-invitation.test.mjs` (35 contrôles).

## Nouveautés 3.0.7 — clôture d'un événement d'hôte

Après la date, l'hôte peut **clôturer** son événement (bouton « Clôturer l'événement » dans le suivi) : il passe à « terminé », ne compte plus parmi ses événements actifs et n'accepte plus de nouvelles invitations ; le suivi, les invitations et les paiements sont conservés. Différent de l'annulation, qui invalide tout et prévient les invités. Test : `server/tests/cloture-hote.test.mjs`.

## Nouveautés 3.0.6 — modèles d'invitation sophistiqués

Trois nouveaux modèles : **Art Déco Or** (treillis doré sur vert profond), **Damas Bordeaux** (motif damassé) et **Or et Noir** (feuille d'or pour les galas). Double cadre, coins ornés et titre doré dégradé. Treize modèles au total (cinq pour le mariage). Contrastes de couleurs vérifiés par les tests (4,5:1 au moins).

## Nouveautés 3.0.5 — faire-part plus vivant

Apparition en douceur des sections, ornements d'angle, titre « Invitation » scintillant, cœur du calendrier qui bat, tracé animé, compte à rebours (« Dans N jours »), jour de la semaine, bouton **Ajouter à mon agenda** (.ics) et bouton **Appeler** pour le contact. Toutes les animations respectent le réglage « réduire les animations » de l'appareil.

## Nouveautés 3.0.4 — éditeur de faire-part détaillé

L'hôte peut désormais composer, en plus de la carte QR, une **page d'invitation complète** (mariage surtout) : filtre et contraste de la photo, ambiance de couleurs (9), mot des familles, texte d'accueil, thème/dress code, lieu et heure de la **cérémonie** et de la **réception** (avec bouton « Ouvrir dans Maps »), **programme** (12 étapes max), note de confirmation et contact, avec **aperçu en direct**. La page s'affiche sous la carte de l'invité (`/rsvp`). Non repris volontairement : musique, livre d'or, galerie photo supplémentaire. Tests : `server/tests/faire-part.test.mjs` (26 contrôles).

## Nouveautés 3.0.3 — galerie de dix modèles d'invitation

- Quatre nouveaux modèles (**Bleu Prestige**, **Anniversaire Prestige**, **Éclat du Soir** avec décor d'étincelles, **Essentiel Moderne**) et deux renommés (**Élégance Classique**, **Célébration Joyeuse**) : la galerie des hôtes passe de 6 à 10 modèles, tous au contraste conforme. Les invitations déjà créées gardent leur modèle (identifiants inchangés).

## Nouveautés 3.0.2 — cartes d'invitation rectangulaires

- **Carte rectangulaire** : format paysage (environ 7:4) avec souche détachable (QR code, date, lieu) et perforation verticale ; empilée sur téléphone ; angles plus nets ; impression A4 paysage. Test `rendu.test.mjs` : 49 vérifications. Détail : [docs/INVITATIONS.md](docs/INVITATIONS.md). L'interface n'est compilée que par la CI : vérifiez le rendu à l'écran (téléphone et ordinateur) après la mise en ligne.

## Nouveautés 3.0.1 — test global final, sécurité des données, capacité et performance

- **Test global** : 54 suites autonomes (dont `dossier-evenement`, `rapprochement-agregateur` et `fin-evenement`), **0 échec** (l'API, Android et MySQL se rejouent en CI).
- **Capacité et performance** (`npm run test:capacite`) : environ 1 500 lectures/s, 23 connexions/s sur 2 cœurs (hachage volontairement lent), 600 à 870 commandes/s, 150 acheteurs pour 100 places sans survente, 50 000 billets en base (15 à 28 Mo, rechargement 0,3 s). Dimensionnement conseillé dans [docs/PRODUCTION.md](docs/PRODUCTION.md) (7 bis).
- **Correction** : les rappels FlexPay arrivés en pic (au-delà de 3 simultanés) étaient abandonnés puis rattrapés 30 s plus tard ; ils sont maintenant mis en file et traités 3 par 3, et le balayage de fond vérifie 60 commandes par passage (avant : 20). Test : 100 billets émis sur 100 (avant : 26 en 10 s).
- **Sécurité des données** : audit final dans [docs/SECURITE-ET-VIE-PRIVEE.md](docs/SECURITE-ET-VIE-PRIVEE.md) (3 septies) ; surveillance automatique des dépendances (`.github/dependabot.yml`) ; risque à traiter : générer le fichier `package-lock.json`.
- **Rapport de mise en production** mis à jour : [docs/RAPPORT-MISE-EN-PRODUCTION.md](docs/RAPPORT-MISE-EN-PRODUCTION.md) (2 ter).

## Nouveautés 3.0.0 — version finale : application Android et mise en ligne pour un test limité

- **Application Android des agents** : l'écran de scan comprend les invitations des hôtes. « **INVITATION OK** » à l'entrée, « **TROP TÔT** » (entrée ouverte 12 h avant l'événement) et « **INVITATION EXPIRÉE** » (48 h après), avec l'heure d'ouverture ; alerte quand l'invité avait **décliné** sa présence ; la fenêtre d'entrée est aussi contrôlée **hors ligne**.
- **Serveur** : la réponse au scan signale `invitation`, `declined` et `entryOpensAt` ; la liste des agents indique les invitations et la réponse de l'invité.
- **Filigrane et rendu** : le logo Ticket Nde Biso (celui que l'administrateur a téléversé, sinon le logo intégré) apparaît en arrière-plan de toute l'application, à très faible visibilité (6 %), fixe, sans gêner la lecture ni les clics, masqué à l'impression ; fonds enrichis, focus visible, icône de l'onglet.
- **Modèles d'invitation perfectionnés** : cadre à double filet et coins ornés, fleurs d'angle, séparateurs, billet détachable pour le QR code, logo TNB discret dans la carte ; contrastes des 12 modèles portés à 4,5:1 au moins.
- **Revenus des invitations** : le Chef d'entreprise et l'administrateur ont un onglet « Revenus invitations » (total, par événement associé, par créateur avec nom et téléphone, par jour, export CSV) ; paiements simulés comptés à part ; consultation tracée au journal d'audit.
- **Guide de test en local (3.10.92)** : [docs/GUIDE-TEST-EN-LOCAL-3.10.92.md](docs/GUIDE-TEST-EN-LOCAL-3.10.92.md) ; [Word](docs/word/TNB-3.10.92-Guide-de-test-en-local.docx) · [PDF](docs/pdf/TNB-3.10.92-Guide-de-test-en-local.pdf) · [PowerPoint](docs/presentation/TNB-3.10.92-Guide-de-test-en-local.pptx) ; commande `npm run test:tout` (51 suites autonomes).
- **Guides utilisateur par type de personnel (3.10.92)** : une notice par compte, avec toutes les tâches, captures et explications détaillées.
  - Administrateur : [docs/GUIDE-UTILISATEUR-ADMINISTRATEUR-3.10.92.md](docs/GUIDE-UTILISATEUR-ADMINISTRATEUR-3.10.92.md) ; [Word](docs/word/TNB-3.10.92-Guide-utilisateur-Administrateur.docx) · [PDF](docs/pdf/TNB-3.10.92-Guide-utilisateur-Administrateur.pdf) · [PowerPoint](docs/presentation/TNB-3.10.92-Guide-utilisateur-Administrateur.pptx)
  - Chef d'entreprise : [docs/GUIDE-UTILISATEUR-CHEF-ENTREPRISE-3.10.92.md](docs/GUIDE-UTILISATEUR-CHEF-ENTREPRISE-3.10.92.md) ; [Word](docs/word/TNB-3.10.92-Guide-utilisateur-Chef-entreprise.docx) · [PDF](docs/pdf/TNB-3.10.92-Guide-utilisateur-Chef-entreprise.pdf) · [PowerPoint](docs/presentation/TNB-3.10.92-Guide-utilisateur-Chef-entreprise.pptx)
  - Responsable commercial : [docs/GUIDE-UTILISATEUR-RESPONSABLE-COMMERCIAL-3.10.92.md](docs/GUIDE-UTILISATEUR-RESPONSABLE-COMMERCIAL-3.10.92.md) ; [Word](docs/word/TNB-3.10.92-Guide-utilisateur-Responsable-commercial.docx) · [PDF](docs/pdf/TNB-3.10.92-Guide-utilisateur-Responsable-commercial.pdf) · [PowerPoint](docs/presentation/TNB-3.10.92-Guide-utilisateur-Responsable-commercial.pptx)
  - Admin financier : [docs/GUIDE-UTILISATEUR-ADMIN-FINANCIER-3.10.92.md](docs/GUIDE-UTILISATEUR-ADMIN-FINANCIER-3.10.92.md) ; [Word](docs/word/TNB-3.10.92-Guide-utilisateur-Admin-financier.docx) · [PDF](docs/pdf/TNB-3.10.92-Guide-utilisateur-Admin-financier.pdf) · [PowerPoint](docs/presentation/TNB-3.10.92-Guide-utilisateur-Admin-financier.pptx)
  - Agent de contrôle : [docs/GUIDE-UTILISATEUR-AGENT-CONTROLE-3.10.92.md](docs/GUIDE-UTILISATEUR-AGENT-CONTROLE-3.10.92.md) ; [Word](docs/word/TNB-3.10.92-Guide-utilisateur-Agent-controle.docx) · [PDF](docs/pdf/TNB-3.10.92-Guide-utilisateur-Agent-controle.pdf) · [PowerPoint](docs/presentation/TNB-3.10.92-Guide-utilisateur-Agent-controle.pptx)
- **Modèles de contrat de travail par poste (3.10.92)** : à compléter et à faire relire par un conseil juridique avant signature.
  - Administrateur : [docs/CONTRAT-PERSONNEL-ADMINISTRATEUR-3.10.92.md](docs/CONTRAT-PERSONNEL-ADMINISTRATEUR-3.10.92.md) ; [Word](docs/word/TNB-3.10.92-Contrat-Administrateur.docx) · [PDF](docs/pdf/TNB-3.10.92-Contrat-Administrateur.pdf)
  - Chef d'entreprise : [docs/CONTRAT-PERSONNEL-CHEF-ENTREPRISE-3.10.92.md](docs/CONTRAT-PERSONNEL-CHEF-ENTREPRISE-3.10.92.md) ; [Word](docs/word/TNB-3.10.92-Contrat-Chef-entreprise.docx) · [PDF](docs/pdf/TNB-3.10.92-Contrat-Chef-entreprise.pdf)
  - Responsable commercial : [docs/CONTRAT-PERSONNEL-RESPONSABLE-COMMERCIAL-3.10.92.md](docs/CONTRAT-PERSONNEL-RESPONSABLE-COMMERCIAL-3.10.92.md) ; [Word](docs/word/TNB-3.10.92-Contrat-Responsable-commercial.docx) · [PDF](docs/pdf/TNB-3.10.92-Contrat-Responsable-commercial.pdf)
  - Admin financier : [docs/CONTRAT-PERSONNEL-ADMIN-FINANCIER-3.10.92.md](docs/CONTRAT-PERSONNEL-ADMIN-FINANCIER-3.10.92.md) ; [Word](docs/word/TNB-3.10.92-Contrat-Admin-financier.docx) · [PDF](docs/pdf/TNB-3.10.92-Contrat-Admin-financier.pdf)
  - Agent de contrôle : [docs/CONTRAT-PERSONNEL-AGENT-CONTROLE-3.10.92.md](docs/CONTRAT-PERSONNEL-AGENT-CONTROLE-3.10.92.md) ; [Word](docs/word/TNB-3.10.92-Contrat-Agent-controle.docx) · [PDF](docs/pdf/TNB-3.10.92-Contrat-Agent-controle.pdf)
- **Spots publicitaires (3.10.92)** : scripts radio, accroches et storyboards vidéo : [docs/SPOTS-PUBLICITAIRES-3.10.92.md](docs/SPOTS-PUBLICITAIRES-3.10.92.md) ; [Word](docs/word/TNB-3.10.92-Spots-publicitaires.docx) · [PDF](docs/pdf/TNB-3.10.92-Spots-publicitaires.pdf)
- **Dépliant 3 volets A4 (3.10.92)** : [PDF](docs/pdf/TNB-3.10.92-Depliant.pdf) · [PowerPoint éditable](docs/presentation/TNB-3.10.92-Depliant.pptx)
- **Projet de statuts de la société Ticket Nde Biso SARL (3.10.92)** : à faire finaliser par un notaire ou un avocat : [docs/STATUTS-TICKET-NDE-BISO-3.10.92.md](docs/STATUTS-TICKET-NDE-BISO-3.10.92.md) ; [Word](docs/word/TNB-3.10.92-Statuts.docx) · [PDF](docs/pdf/TNB-3.10.92-Statuts.pdf)
- **Mettre à jour la plateforme dans la durée (3.10.92)** : [docs/MISES-A-JOUR-DANS-LA-DUREE-3.10.92.md](docs/MISES-A-JOUR-DANS-LA-DUREE-3.10.92.md) ; [Word](docs/word/TNB-3.10.92-Mises-a-jour-dans-la-duree.docx) · [PDF](docs/pdf/TNB-3.10.92-Mises-a-jour-dans-la-duree.pdf) · [PowerPoint](docs/presentation/TNB-3.10.92-Mises-a-jour-dans-la-duree.pptx)
- **Mise en ligne sur Railway, pas à pas (3.10.92)** : [docs/DEPLOIEMENT-RAILWAY-PAS-A-PAS-3.10.92.md](docs/DEPLOIEMENT-RAILWAY-PAS-A-PAS-3.10.92.md) ; [Word](docs/word/TNB-3.10.92-Mise-en-ligne-Railway.docx) · [PDF](docs/pdf/TNB-3.10.92-Mise-en-ligne-Railway.pdf) · [PowerPoint](docs/presentation/TNB-3.10.92-Mise-en-ligne-Railway.pptx)
- **Guide d'utilisation du personnel (3.10.92)** : [docs/GUIDE-PERSONNEL-3.10.92.md](docs/GUIDE-PERSONNEL-3.10.92.md) ; Word, PDF et PowerPoint : [docs/word/TNB-3.10.92-Guide-d-utilisation-du-personnel.docx](docs/word/TNB-3.10.92-Guide-d-utilisation-du-personnel.docx) (toutes les options de l'Administrateur, du Chef d'entreprise, du Responsable commercial et de l'Admin financier, avec captures ; remplace les chapitres « administrateur » et « finance » de l'ancien Guide d'utilisation).
- **Formation détaillée du personnel (3.10.92)** : [docs/FORMATION-PERSONNEL-3.10.92.md](docs/FORMATION-PERSONNEL-3.10.92.md) ; Word, PDF et PowerPoint : [docs/word/TNB-3.10.92-Formation-detaillee-du-personnel.docx](docs/word/TNB-3.10.92-Formation-detaillee-du-personnel.docx) (72 tâches à exécuter par rôle, travaux pratiques, QCM corrigés, simulation à quatre et attestation ; corrige les fascicules 3 et 5 de l'ancienne formation pour les quatre rôles du personnel).
  Un guide de formation séparé par personnel :
  - Administrateur : [Word](docs/word/TNB-3.10.92-Formation-Administrateur.docx) · [PDF](docs/pdf/TNB-3.10.92-Formation-Administrateur.pdf) · [PowerPoint](docs/presentation/TNB-3.10.92-Formation-Administrateur.pptx) · [Markdown](docs/FORMATION-ADMINISTRATEUR-3.10.92.md)
  - Chef d'entreprise : [Word](docs/word/TNB-3.10.92-Formation-Chef-d-entreprise.docx) · [PDF](docs/pdf/TNB-3.10.92-Formation-Chef-d-entreprise.pdf) · [PowerPoint](docs/presentation/TNB-3.10.92-Formation-Chef-d-entreprise.pptx) · [Markdown](docs/FORMATION-CHEF-ENTREPRISE-3.10.92.md)
  - Responsable commercial : [Word](docs/word/TNB-3.10.92-Formation-Responsable-commercial.docx) · [PDF](docs/pdf/TNB-3.10.92-Formation-Responsable-commercial.pdf) · [PowerPoint](docs/presentation/TNB-3.10.92-Formation-Responsable-commercial.pptx) · [Markdown](docs/FORMATION-RESPONSABLE-COMMERCIAL-3.10.92.md)
  - Admin financier : [Word](docs/word/TNB-3.10.92-Formation-Admin-financier.docx) · [PDF](docs/pdf/TNB-3.10.92-Formation-Admin-financier.pdf) · [PowerPoint](docs/presentation/TNB-3.10.92-Formation-Admin-financier.pptx) · [Markdown](docs/FORMATION-ADMIN-FINANCIER-3.10.92.md)
- **Plan, modèles et méthode de demande de financement de 6 000 à 10 000 $ (3.10.92)** : [docs/entreprise/PLAN-FINANCEMENT-6000-10000-3.10.92.md](docs/entreprise/PLAN-FINANCEMENT-6000-10000-3.10.92.md) ; Word, PDF et PowerPoint : [docs/word/TNB-3.10.92-Plan-Modeles-et-Methode-financement-6000-10000.docx](docs/word/TNB-3.10.92-Plan-Modeles-et-Methode-financement-6000-10000.docx) (trois paliers, résultats du modèle sur 6 et 12 mois, méthode en dix étapes, grille de tri des financeurs, neuf modèles). Le plan de 30 000 à 40 000 $ reste valable pour le déploiement complet.
- **Document d'installation du site (3.10.92)** : [docs/INSTALLATION-3.10.92.md](docs/INSTALLATION-3.10.92.md) ; Word, PDF et PowerPoint : [docs/word/TNB-3.10.92-Document-d-installation.docx](docs/word/TNB-3.10.92-Document-d-installation.docx) (prérequis, paquet, code source, Docker, XAMPP, premier démarrage, configuration, application Android, sauvegardes, mises à jour, dépannage ; captures d'un vrai serveur lancé). Première version Word/PDF/PowerPoint : elle remplace `EXECUTION-LOCALE.md` comme point d'entrée.
- **Documentation de la plateforme (3.10.92)** : [docs/DOCUMENTATION-PLATEFORME-3.10.92.md](docs/DOCUMENTATION-PLATEFORME-3.10.92.md) ; Word, PDF et PowerPoint : [docs/word/TNB-3.10.92-Documentation-de-la-plateforme.docx](docs/word/TNB-3.10.92-Documentation-de-la-plateforme.docx) (architecture, écrans, rôles, règles métier, données, API, sécurité, exploitation, tests, limites, historique, glossaire, FAQ).
- **Mise en production, six méthodes (3.10.92)** : [docs/MISE-EN-PRODUCTION-3.10.92.md](docs/MISE-EN-PRODUCTION-3.10.92.md) ; Word, PDF et PowerPoint : [docs/word/TNB-3.10.92-Mise-en-production.docx](docs/word/TNB-3.10.92-Mise-en-production.docx) (localhost, Synology, PostgreSQL — non disponible aujourd'hui —, MySQL sans Docker, Railway, VPS + Docker ; captures, coûts, sauvegardes, mises à jour, dépannage). Remplace le rapport 3.0.1 pour les procédures.
- **Procédure de test limité (mise à jour 3.10.92)** : [docs/TEST-LIMITE-3.10.92.md](docs/TEST-LIMITE-3.10.92.md) ; Word, PDF et PowerPoint : [docs/word/TNB-3.10.92-Procedure-de-test-limite.docx](docs/word/TNB-3.10.92-Procedure-de-test-limite.docx) (cadre, prérequis, pas à pas, 20 scénarios réels, conseils, retour arrière, critères go / no-go).
- **Documents** (Word, PowerPoint, Excel) mis à jour en 3.0.0 ; Word dans [docs/word/](docs/word/) : cartographie de l'application, rapport de sécurité et d'analyse, procédure de test limité. PowerPoint et Excel (commissions et invitations) dans [docs/presentation/](docs/presentation/).
- Contrôle final du code : toutes les suites autonomes passent ; le test de sécurité des invitations compte maintenant 96 vérifications.

## Nouveautés 2.13.0 — version finale : contrôle avant production et test de charge

- **`npm run preflight`** : vérifie la configuration (HTTPS, double authentification, FlexPay réel, MySQL, clé `TNB_DATA_KEY`, messagerie) avant le démarrage, avec les mêmes règles que le serveur et des avertissements en plus ; il n'affiche aucun secret. Exemple : `npm run preflight -- --docker --env-file deploy/.env.production`.
- **Test de charge** (`charge.test.mjs`) : 3 000 billets scannés par 12 portiques, environ 600 scans par seconde en test, aucune double entrée.
- File d'attente réseau du serveur portée à 1 024 connexions.
- **Logo de toute taille** : l'administrateur choisit n'importe quelle image (même plusieurs mégaoctets, PNG, JPEG, WebP, GIF ou SVG) ; elle est adaptée automatiquement une seule fois, avant l'envoi (512 px au plus, proportions et transparence gardées, poids réduit sous la limite du serveur). Même chose pour les logos des partenaires. Le serveur garde sa limite de 300 Ko et son contrôle du fichier.
- **Achat lié à la confirmation Mobile Money** : le billet n'existe que si FlexPay confirme le paiement de cette commande (référence, montant, devise recoupés). Le client voit sa preuve de paiement (date, n° de transaction) avec ses billets. Parcours détaillé dans [docs/ENCAISSEMENTS-MOBILE-MONEY.md](docs/ENCAISSEMENTS-MOBILE-MONEY.md) ; test `achat-mobile-money.test.mjs`.
- **Journal d'audit chaîné et non modifiable** : toute action est inscrite (compte, rôle, date, adresse), connexions du personnel comprises ; chaque ligne est liée à la précédente par une empreinte, une falsification ou une suppression est détectée, une restauration de sauvegarde conserve le journal. Nouvel onglet **Journal d'audit** (administrateur et chef d'entreprise) : filtres, vérification d'intégrité, export CSV. Voir [docs/JOURNAL-AUDIT.md](docs/JOURNAL-AUDIT.md) ; test `journal-audit.test.mjs`.
- **Invitations numériques, sans compte obligatoire** : mariage, fêtes, gala, conférence, réunion d'affaires. Tout le monde peut créer son événement et ses invitations (6 modèles de la plateforme ou un modèle personnalisé), par groupe (table) ou par individu, à **0,60 $ par QR code payé avant l'émission** ; gestion par **lien personnel secret** envoyé par SMS ; compte et KYC facultatifs ; suivi des réponses (confirmation 3 jours avant) et de la présence. Guide : [docs/INVITATIONS.md](docs/INVITATIONS.md). Documents Word : [cartographie de l'application 3.10.92](docs/word/TNB-3.10.92-Cartographie-de-l-application.docx), [rapport d'analyse : performance et sécurité 3.10.92](docs/word/TNB-3.10.92-Rapport-d-analyse-performance-et-securite.docx).
- **Invitations offertes** (outil du personnel) : billets gratuits et nominatifs avec six modèles pré-établis (concert, soirée, conférence, sport, cérémonie, VIP), message prêt pour WhatsApp, carte à imprimer, plafond de 10 % de la capacité pour les organisateurs, aucune incidence sur les ventes ni les reversements. Nouvel onglet **Invitations**. test `invitations.test.mjs`.
- **QR des invités durcis** : lien SMS à signature distincte de celle du QR, fenêtre d'entrée (12 h avant à 48 h après l'événement), **régénération** d'un QR qui a fuité (l'ancien QR et l'ancien lien cessent de fonctionner), export calendrier signé, limitation du lien public.
- **Test de sécurité de bout en bout** `securite-invitations.test.mjs` (96 vérifications) : 11 étapes, de la création de l'événement à l'entrée de l'invité.
- **Déploiement amélioré** : `deploy/verifier-deploiement.sh` (19 contrôles d'un site en ligne), `deploy/mettre-a-jour.sh` (sauvegarde, construction, santé, contrôle, **retour arrière automatique**), `preflight` étendu (SMS, `PUBLIC_URL`, `GOOGLE_CLIENT_ID`), `GOOGLE_CLIENT_ID` dans tous les modèles de configuration.
- **Cartographie de l'application** (Word) : [docs/word/](docs/word/) avec le rapport de sécurité et d'analyse.
- **Rapport de mise en production** : [docs/RAPPORT-MISE-EN-PRODUCTION.md](docs/RAPPORT-MISE-EN-PRODUCTION.md) (conclusion, risques restants, liste de passage). 43 suites autonomes, 1 933 vérifications, 0 échec (l'API, Android et MySQL se rejouent avec un serveur ou une base : voir CI).

## Nouveautés 2.12.0 — encaissements durcis, prêt pour la production

- **Retours FlexPay authentifiés par commande** : l'adresse de rappel porte un jeton propre à la commande (HMAC dérivé de `TNB_DATA_KEY`). Un rappel sans le bon jeton est ignoré, sans appel sortant : plus de saturation possible en devinant les références `CMD-AAAA-00001`. Les rappels ont leur propre plafond de débit.
- **Comptes Mobile Money de l'entreprise** : numéros et titulaires chiffrés en base ; seuls le Chef d'entreprise et l'Admin financier les voient en clair. La première configuration est directe ; **toute modification doit être confirmée par l'autre des deux** (proposition valable 72 h). Une restauration de sauvegarde ne change jamais ces comptes.
- **Rapprochement** : export CSV des paiements réels d'une période (Finance), à comparer au relevé FlexPay, numéros masqués, protégé contre l'injection de formule.
- **Taux de change bornés** (CDF 500–20 000, XOF 300–1 500, EUR 0,2–3) : un taux absurde ne peut plus produire un montant faux envoyé à l'agrégateur.
- **Production** : `APP_ENV=production` refuse de démarrer avec un réglage dangereux (simulation, sandbox, pas de clé…) ; la clé `TNB_DATA_KEY` est obligatoire dans les fichiers de déploiement ; `FLEXPAY_CARD_URL` supprimé.
- Nouveaux guides : [docs/ENCAISSEMENTS-MOBILE-MONEY.md](docs/ENCAISSEMENTS-MOBILE-MONEY.md) (choix, normes, clauses FlexPay, routine) et [docs/POSTGRESQL-PRODUCTION.md](docs/POSTGRESQL-PRODUCTION.md) (le support PostgreSQL n'est pas encore développé : le guide dit quoi faire et dans quel ordre). Tests : `callback.test.mjs`, `taux-change.test.mjs`.

## Nouveautés 2.11.0 — nouveaux taux et Mobile Money seul

- **Nouveaux taux de commission** : Billetterie en ligne **8 %** (avant 10 %), Concerts **12 %** (avant 15 %), Concerts Pro **22 %** (inchangé). Au démarrage, la mise à jour ne change que les taux restés à leur valeur d'origine : un taux fixé par l'administrateur est conservé. Les niveaux partenaires (Bronze 8 %, Argent 7 %, Or 5 %) sont inchangés ; Bronze égale désormais la formule en ligne.
- **Plus de compte bancaire** : l'entreprise encaisse et verse uniquement par Mobile Money. Les organisateurs indiquent un compte Mobile Money pour leurs reversements (un compte bancaire est refusé) ; les anciens comptes bancaires sont retirés au démarrage et tracés au journal.
- **Trois comptes Mobile Money à configurer** par le Chef d'entreprise ou l'Admin financier (onglet **Finance › Comptes Mobile Money de l'entreprise**) : M-Pesa, Orange Money et Airtel Money, avec numéro et titulaire. L'un reçoit les achats en ligne, un autre les commissions ; les deux autres servent de relais. Tant qu'ils ne sont pas tous configurés, aucun versement n'est possible. Numéros masqués dans le journal, jamais envoyés aux organisateurs, modifications tracées (chiffrement champ par champ à prévoir).
- Contrat, accord de partenariat, plan d'affaires (prévisions recalculées : besoin de financement d'environ 30 000 $, 40 000 $ pour le scénario prudent), guides et présentations adaptés. Nouveau test : `server/tests/momo.test.mjs`.

## Nouveautés 2.10.2 — test global final et corrections

Un test global de toute l'application (8 rôles, site public, espace client, ordinateur et téléphone, environ 90 pages, toutes les impressions, la suite de tests du serveur) a trouvé 12 points, tous corrigés :

- **Plantage corrigé** : après un remboursement en ligne enregistré, « Mes commandes » (client) et « Ventes en ligne » (admin, organisateur) n'affichaient plus rien. Un statut inconnu ne peut plus casser l'affichage.
- **Événement annulé, argent juste** : un billet annulé ne peut plus être bloqué puis réactivé (il était recompté comme encaissé) ; aucune plage ni vente sur un événement annulé ou terminé ; les billets annulés ne comptent plus dans les places écoulées ni les ventes ; un événement annulé ne se déclare pas clos.
- **Commissions** : plus de « Commissions à virer » négatif. Si des commissions ont été virées sur des billets annulés depuis, la Finance voit « Commissions à ramener au compte 1 » et enregistre le retour (compte 2 → compte 1) pour rembourser les acheteurs.
- **Remboursements au guichet** : identifiant calculé par le serveur (une référence de vente libre avec espaces ou « / » se rembourse) ; téléphone du porteur visible par l'Admin financier ; nom de l'acheteur sans « (invité 1) » ; initiales seulement pour le Chef d'entreprise et le Responsable commercial.
- **Logo de Ticket Nde Biso** : l'administrateur ajoute, remplace ou retire l'image du logo dans **Administration → Personnalisation du site** (**toute taille et tout format d'image** : le navigateur l'adapte une fois au choix, 512 px au plus, transparence gardée, poids réduit ; carré conseillé). Il s'affiche dans les en-têtes, le site public, la page de connexion, l'espace client et sur les rapports et bons imprimés ; sans logo, le sigle « TNB » reste affiché.
- **Affichage** : badge « Annulé » sur les cartes et pour l'équipe ; plus de bouton Plage ni Reversement sur un événement annulé ; billet annulé sans QR code ni partage dans l'espace client ; « Rapports et impressions » ne déborde plus sur téléphone ; formats de montants harmonisés ; libellés en français dans le journal.

## Nouveautés 2.10.1 — annulation d'un événement et remboursement des acheteurs

- **Annuler un événement** (administrateur ; motif et code de l'événement à saisir ; irréversible) : vente fermée, tous les billets annulés (refusés au portique : « événement annulé »), paiements en cours abandonnés, **commandes en ligne et ventes au guichet de l'administration « à rembourser »**, demandes de reversement ouvertes refusées, aucun reversement possible. Les acheteurs reçoivent un SMS ; l'organisateur et le service financier un e-mail. Refusé si un reversement a déjà été payé (fonds à restituer d'abord).
- **Remboursements suivis** dans Finance : une ligne par commande en ligne et par vente au guichet ; l'Admin financier enregistre chaque remboursement avec sa référence ; la trésorerie montre ce qui reste dû aux acheteurs. Les billets vendus par l'organisateur ou ses revendeurs sont remboursés par l'organisateur (l'argent n'est pas passé par la plateforme).
- **Téléphones des agents** : sur les listes reçues à l'avance, seulement les initiales du porteur (nom complet pour les événements en contrôle hors ligne autorisé, et dans la réponse d'un scan en ligne) ; liste effacée après 48 h sans synchronisation ; captures d'écran bloquées dans l'application. **Mettez à jour l'application Android (2.10.1).**

## Nouveautés 2.10.0 — portiques par catégorie, robustesse des données et de l'argent

**Portiques par catégorie (Standard, VIP, VVIP)**
- À la création d'un événement (administrateur, organisateur, partenaire), le **nombre de portiques Standard** est obligatoire (1 à 20, noms modifiables). Les portiques **VIP** et **VVIP** sont créés d'office si l'événement a ces catégories.
- Chaque billet est rattaché à sa catégorie de portique. **En ligne**, un billet Standard passe par n'importe quel portique Standard, jamais par VIP ou VVIP ; un VIP seulement par VIP, un VVIP seulement par VVIP. L'administrateur, au bureau, n'est pas limité.
- **Hors ligne** (autorisé par l'administrateur **ou l'organisateur / partenaire de l'événement**) : chaque billet est rattaché à un seul portique — VIP et VVIP à leur portique, Standard réparti par lot entre les portiques Standard. Au mauvais portique : « Veuillez vous présenter au portique : … pour un scan sécurisé » ; au bon portique, validé directement.
- Les agents reçoivent **à l'avance** les listes de tous les billets des événements en cours ; au portique VIP ou VVIP, seulement les billets VIP et VVIP.
- Portiques modifiables (« Modifier » l'événement) ; en contrôle hors ligne, les billets d'un portique retiré sont répartis à nouveau. Un événement créé avant la 2.10 garde son fonctionnement (pas de contrainte) jusqu'à ce que ses portiques soient définis.

**Robustesse (test intensif sur la volatilité des données et les pertes financières)**
- **Disque presque plein** : une écriture partielle n'est plus jamais confirmée (écriture complète vérifiée ; journal ramené à sa dernière longueur saine) ; la photographie des données, la copie du jour et les archives sont **relues et vérifiées avant de remplacer** l'ancien fichier.
- **Restauration d'une ancienne sauvegarde** : les reversements payés, virements, dépôts, commandes payées (avec leurs billets), billets vendus et entrées au portique depuis la sauvegarde sont **repris** — plus de double paiement ni de seconde entrée ; tout est inscrit au journal d'audit.
- **Paiement d'abord « échoué » puis confirmé** : revérifiable (personnel ou retour de la passerelle, 7 jours) ; montant ou devise différents : « à rembourser » au lieu d'« échoué ».
- **Remboursements** : montant dû aux clients suivi en trésorerie ; l'Admin financier enregistre chaque remboursement avec sa référence (onglet Finance).
- La vente « par l'administration » est figée sur le billet : un changement de rôle du vendeur ne déplace plus l'argent dû.
- Synchronisation hors ligne renvoyée deux fois : reconnue comme renvoi, plus comme fraude.
- Nouveaux tests : `qa-argent`, `qa-billets`, `qa-crash` (arrêts brutaux), `qa-disque-plein`, `qa-sauvegarde`.

**Mettez à jour l'application Android des agents (2.10.0).**

## Nouveautés 2.9.5 — hors ligne : un portique par lot de billets

- **Avant d'autoriser le contrôle hors ligne, l'administrateur définit les portiques** de l'événement (nombre et noms, 20 au plus) et confirme qu'il y aura **un seul téléphone par portique**. Sans portiques, l'autorisation est refusée.
- **Chaque lot de billets est rattaché à un seul portique** : une plage (revendeur), une commande en ligne ou une vente au guichet. Les lots sont répartis pour équilibrer les files ; les billets vendus ensuite reçoivent aussitôt leur portique. Un billet copié a le même portique que l'original : présenté une seconde fois, il est refusé par le téléphone de ce portique, même sans réseau.
- Au mauvais portique, en ligne comme hors ligne : « MAUVAIS PORTIQUE → Porte B » ; le billet reste valable pour son portique. L'administrateur, au bureau, n'est pas limité.
- L'acheteur voit « Entrée par : … » sur son billet ; nouveau rapport **Répartition des portiques** (Rapports et impressions) pour les agents et les revendeurs.
- Une autorisation donnée en 2.9.3 ou 2.9.4 (sans portiques) ne vaut plus : autorisez de nouveau en définissant les portiques.
- Texte du portique web aligné sur le scan en ligne. **Mettez à jour l'application Android des agents (2.9.5).**

## Nouveautés 2.9.4

- Rapports et impressions : la période proposée commence bien le 1er du mois (heure de Kinshasa) ; bouton « Tous les bons de la période » lisible ; le bilan d'un événement n'affiche plus les catégories sans places.

## Nouveautés 2.9.3 — scan en ligne uniquement, impressions et rapports

- **Portique : scan uniquement avec connexion internet.** Le contrôle hors ligne est désactivé par défaut : sans réseau, l'application Android et le scanner web affichent « CONNEXION REQUISE — ne laissez pas entrer ». Hors ligne, deux portiques ne se voient pas : un même billet copié pourrait entrer une fois à chaque portique.
- **Seul l'administrateur autorise le hors ligne**, événement par événement (onglet Événements : « Scan en ligne uniquement — autoriser le hors ligne »). L'autorisation est tracée (qui, quand) et peut être retirée à tout moment. Les agents ne reçoivent les empreintes de contrôle hors ligne que pour les événements autorisés.
- **Alertes immédiates** : à la synchronisation, les administrateurs reçoivent un e-mail pour chaque billet « déjà entré ailleurs » (copie probable) et pour tout scan fait hors ligne sans autorisation (le billet est quand même marqué utilisé, l'anomalie est inscrite au journal).
- **Rapports et impressions** (nouvel onglet, pour l'administrateur, l'organisateur et l'équipe) : bon de reversement (montant en chiffres et en lettres, équivalent en francs congolais, quatre validations, cachet « ne pas payer » tant que la validation finale manque, cases de signature), tous les bons d'une période, état des reversements, sommes dues par événement, trésorerie et virements, bilan d'un événement, journal des accès (ou seulement les refus et anomalies), analyse et objectifs. Montants en dollars, en francs congolais ou les deux ; PDF par « Imprimer → Enregistrer au format PDF ».
- Bouton « Bon » sur chaque demande dans l'onglet Finance.
- **Mettez à jour l'application Android des agents** (2.9.3).

## Nouveautés 2.9.2

- Tableau de bord de l'administrateur : alertes « reversements qui attendent votre validation finale » et « événements à déclarer clos » affichées en tête.

## Nouveautés 2.9.1

- Analyse et objectifs : rythme nécessaire lisible pour les petits nombres (« 1 tous les 3 j » au lieu de « 0 / jour »).

## Nouveautés 2.9.0 — événements de l'équipe, analyse prédictive et objectifs, devises CDF et $

- **Événements en cours et passés** pour le Chef d'entreprise, le Responsable commercial et l'Admin financier :
  ventes, remplissage, état de clôture (fin à signaler, fin signalée, clos), reversé et reste dû, par événement.
- **Analyse et objectifs** (Chef d'entreprise ; l'administrateur en lecture) :
  - objectifs par mois, trimestre et année : ventes, commissions, billets, nouveaux événements, organisateurs
    actifs ;
  - pour chacun : réalisé, projection de fin de période, rythme nécessaire, statut ;
  - 12 derniers mois et prévision des 3 suivants, avec fourchette ;
  - remplissage prévu de chaque événement à venir, avec un niveau de risque.
  - Chiffres agrégés seulement, aucune donnée d'acheteur.
- **Devises de la plateforme : dollar (USD) et franc congolais (CDF)**. Le sélecteur ne propose plus que ces deux
  devises ; le site public affiche le prix en dollars et son équivalent en francs congolais.

**Correctifs de l'audit 2.9.0** (sécurité et mise en production, vérifiés par des tests) :

- l'équipe de validation peut activer la double authentification (elle lui est exigée en exploitation) ;
- un compte d'équipe réinitialisé par un collègue repasse « à confirmer » par un troisième membre ; le titulaire
  reçoit le mot de passe provisoire par e-mail et toute l'équipe est prévenue ;
- un reversement ne part que vers des coordonnées vérifiées (plus de compte saisi à la main, y compris par l'Admin
  financier) ; celui qui modifie une demande n'effectue pas son transfert ;
- les espèces du guichet doivent être déposées en banque avant d'être reversées ;
- toute validation doit être signée ; aucune demande ouverte n'est rescellée d'office ; une restauration refuse les
  demandes ouvertes qu'elle ramène (pas de double paiement) ;
- MySQL : les virements des commissions et les dépôts d'espèces sont enfin enregistrés (ils étaient perdus au
  redémarrage) ;
- assistants d'installation : la messagerie (e-mail, et SMS pour les invitations) est demandée, la configuration produite démarre ;
- sauvegardes SQL : un échec de `mysqldump` est signalé au lieu d'être masqué ; vérification des paiements en
  attente par roulement ; contrôle hors ligne : billets de test refusés.

## Nouveautés 2.8.0 — clôture des événements et validation finale de l'administrateur

- **Reversement après la clôture seulement** : l'organisateur ou le partenaire voit en direct ce que Ticket Nde
  Biso lui doit, mais ne demande son reversement qu'une fois l'événement **clos** : il en **signale la fin**
  (après la date de l'événement), puis l'**administrateur le déclare clos** (vente et portique fermés).
- **Qui lance la demande** : l'organisateur / le partenaire, ou l'**Admin financier pour son compte** (toujours
  vers les coordonnées vérifiées de l'organisateur, qui est prévenu par e-mail). L'administrateur ne lance pas de
  demande.
- **Circuit** : 1. Chef d'entreprise → 2. Responsable commercial → 3. **Administrateur (validation finale)** →
  4. Admin financier (transfert et référence). Aucun argent ne sort avant le feu vert de l'administrateur. Quatre
  personnes distinctes ; celui qui a lancé la demande ne la paie pas (il faut alors un deuxième Admin financier).
- E-mails à chaque étape : à l'administrateur (fin signalée, validation finale attendue), aux Admins financiers
  (transfert à effectuer), à l'organisateur (événement clos, demande lancée pour lui, payée, refusée, modifiée).
- Guide : **[docs/VALIDATION-REVERSEMENTS.md](docs/VALIDATION-REVERSEMENTS.md)**.

## Nouveautés 2.7.1 — corrections d'affichage

- Tableau de bord sur téléphone : plus de défilement horizontal (listes « Derniers passages au portique » et
  « Dernières commandes en ligne »).
- Coordonnées de transfert de l'organisateur : « vérifiées par l'Admin financier » (et non plus l'administrateur).

## Nouveautés 2.7.0 — sommes dues par événement, anti-fraude renforcé, logos depuis l'administration

- **Sommes dues** : chaque tableau de bord (Chef d'entreprise, Admin financier, Responsable commercial,
  organisateur, partenaire) affiche, **événement par événement**, ce que Ticket Nde Biso doit : billets vendus en
  ligne et au guichet de l'administration, commission, part nette, billets **validés au portique**, déjà reversé,
  en cours de validation, reste à reverser, et espèces pas encore déposées en banque.
- **Demande de reversement depuis la section « Sommes dues »**, limitée au reste disponible ; 10 demandes au
  plus par 24 h ; e-mail à l'organisateur quand sa demande est payée, refusée ou modifiée ; e-mail quand ses
  coordonnées de transfert changent ou que son mot de passe est réinitialisé.
- **Anti-fraude** : chaque validation est signée et chaînée (une validation insérée dans la base est détectée) ;
  un compte d'équipe créé par l'administrateur doit être **confirmé par un autre membre de l'équipe** ;
  l'administrateur ne peut plus réinitialiser le mot de passe, la double authentification ni changer le rôle
  d'un membre de l'équipe ; les coordonnées de transfert sont vérifiées par l'**Admin financier** seulement.
- **Dépôts des espèces** du guichet enregistrés par l'Admin financier (référence de bordereau, scellés).
- **Page d'accueil** : section « Ils nous font confiance » toujours visible ; logos ajoutés ou retirés depuis
  **Administration › Personnalisation** (plus besoin de toucher au serveur).
- **Interface** : fonds retravaillés, graphiques avec moyenne et détail au toucher, meilleur affichage mobile.
- Guides mis à jour : [docs/VALIDATION-REVERSEMENTS.md](docs/VALIDATION-REVERSEMENTS.md),
  [docs/PARTENAIRES-LOGOS.md](docs/PARTENAIRES-LOGOS.md), [docs/SECURITE-ET-VIE-PRIVEE.md](docs/SECURITE-ET-VIE-PRIVEE.md).

## Nouveautés 2.6.0 — reversements validés en trois étapes, deux comptes bancaires

- **Équipe de validation créée à l'installation** : Chef d'entreprise, Responsable commercial (région), Admin
  financier. Sans elle, aucun reversement ni nouvel organisateur.
- **Chaque reversement** passe par trois validations, par trois personnes distinctes, dans l'ordre ; l'Admin
  financier effectue le transfert et saisit la référence. L'administrateur de la plateforme ne valide plus rien.
- **Demande non modifiable par l'organisateur** : e-mail automatique au service financier, modification par
  l'Admin financier seulement (motif, avant/après conservés, circuit relancé).
- **Organisateurs et partenaires** : plus d'inscription en ligne ; compte ouvert par l'administrateur après
  vérification des documents (liste cochée et tracée).
- **Deux comptes bancaires** (encaissement des achats en ligne, commissions), trace sur chaque commande payée,
  virements des commissions scellés, onglet **Finance** avec la trésorerie.
- Guide : **[docs/VALIDATION-REVERSEMENTS.md](docs/VALIDATION-REVERSEMENTS.md)**.

## Nouveautés 2.5.0 — chiffrement au repos, filtrage de l'argent, logos des partenaires

- **Données chiffrées au repos** (clé `TNB_DATA_KEY`) : numéros Mobile Money, comptes de reversement, noms,
  téléphones et e-mails des acheteurs et organisateurs, messages, journal d'audit sont chiffrés (AES-256-GCM)
  dans le journal, la photographie `kolapass.json` et les tables MySQL. Une base existante est chiffrée
  automatiquement au premier démarrage de la 2.5.0. Mauvaise clé : démarrage refusé, jamais une base vide.
- **Sceaux d'intégrité** sur chaque commande (argent qui entre) et chaque reversement (argent qui sort) : un
  montant, une quantité ou un compte de destination modifié directement dans la base bloque l'émission des
  billets ou le paiement.
- **Filtrage strict des entrées** à chaque achat (en ligne, guichet) et à chaque reversement : liste blanche
  des champs, montants à 2 décimales plafonnés, refus des balises, formules de tableur et caractères de contrôle.
- **Logos des partenaires** sur l'accueil (« Ils nous font confiance »), gérés à la main dans un dossier avec
  Visual Studio Code : **[docs/PARTENAIRES-LOGOS.md](docs/PARTENAIRES-LOGOS.md)**.
- Nouveaux tests : `filtres`, `chiffrement`, `partenaires`, `securite-avancee` (+ chiffrement MySQL en CI).
- Formulaire d'événement : champs « Prix $ » et « Places » indiqués dans chaque catégorie.

## Nouveautés 2.4.8 et 2.4.9 — tableau de bord embelli

- En-tête d'accueil (bonjour, date, en direct) avec filtres, et bandeau de chiffres : événements à venir, billets émis, organisateurs validés, visiteurs du jour.
- Administrateur : cartes « À traiter » cliquables (organisateurs, coordonnées, reversements, messages, remboursements) dans le tableau de bord.
- Chiffres clés avec icônes, tendances et anneaux de progression ; commission de la plateforme (admin) ou net après commission (organisateur).
- Classement des meilleurs événements avec leurs photos, statuts en pastilles, activité récente plus lisible.

## Nouveautés 2.4.7 — formulaire de création d'événement encadré

- Fenêtre « Créer un événement » redimensionnée : en-tête et boutons (Annuler, Publier) toujours visibles, contenu qui défile dans un cadre, tient sur un portable comme sur un téléphone.
- Sections encadrées et numérotées : 1. L'événement, 2. Présentation et photo (côte à côte sur ordinateur), 3. Tarifs et jauges, 4. Formule. Clic à côté de la fenêtre : fermeture.
- Fenêtre « Modifier » : défile aussi si l'écran est petit.

## Nouveautés 2.4.6 (version finale) — sans bandeau « MODE TEST »

- Le bandeau jaune « MODE TEST » n'apparaît plus en haut du site. Tant que le paiement réel n'est pas activé, l'acheteur est toujours averti au moment de payer (« MODE TEST : aucun argent réel n'est débité ») et ses billets portent la mention « TEST », refusés au portique une fois FlexPay activé.

## Nouveautés 2.4.5 — photo jointe à la création d'un événement

- Formulaire « Créer un événement » (organisateur et administrateur) : **photo facultative** jointe directement, avec aperçu ; compressée dans le navigateur, vérifiée par le serveur (JPEG, PNG, WebP, 700 Ko, métadonnées retirées). Une photo refusée n'empêche rien d'être corrigé : l'événement n'est pas créé à moitié.
- La photo se change ou se retire toujours avec « Modifier ».

## Nouveautés 2.4.4 — XAMPP (MariaDB) et dernier audit

- **XAMPP sous Windows** : `demarrer-xampp.bat` (test en local, diagnostic de la base) et `demarrer-xampp.bat en-ligne`
  (Apache de XAMPP en HTTPS devant le serveur) ; fichiers dans `deploy/xampp/`, guide `docs/DEPLOIEMENT-XAMPP.md`.
- **MariaDB** (10.4 de XAMPP, 11.4) testée en CI comme MySQL 8, avec `max_allowed_packet` de 1 Mo : les écritures sont
  découpées sous cette limite et le serveur prévient si elle est basse.
- `HOST=127.0.0.1` : le serveur n'écoute que sur la machine quand le proxy y est aussi (XAMPP, systemd).
- CI : audit des dépendances de production (`npm audit`).

## Nouveautés 2.4.2 et 2.4.3 — compteur de visiteurs

- Page d'accueil : visiteurs **aujourd'hui**, **cette semaine** et **ce mois-ci** (visiteurs uniques, heure de Kinshasa, robots exclus).
- Aucune donnée personnelle : ni IP, ni cookie, ni identifiant ; seuls des totaux sont enregistrés.
- Administration → Personnalisation : afficher ou masquer le compteur, et courbe des 30 derniers jours.
- 2.4.3 : compteur lisible sur téléphone (titre au-dessus, trois cases sur toute la largeur).

## Nouveautés 2.4.1 — guides illustrés et corrections

- **Guide utilisateur illustré** (captures de chaque écran, par rôle) et guide de déploiement Synology illustré ; captures dans `docs/images/guide/`.
- Correction : un client pas encore vérifié ne déclenche plus de requêtes en boucle vers « Mes billets » ; l'écran organisateur affiche « En attente de validation de votre compte » au bon destinataire.
- Business plan mis à jour (grille de prix alignée sur l'application, scénarios de trésorerie, état du produit).

## Vérification des comptes (2.4.0, refondue en 3.0.0 : code SMS + lien e-mail ou Google)

- **Téléphone (OTP par SMS)** : le client saisit le **code à 6 chiffres** reçu par SMS (valable 10 min). Il prouve que le numéro lui appartient : un numéro vérifié n'est jamais repris, et les comptes déjà inscrits sans preuve du numéro doivent le vérifier à leur prochaine connexion.
- **E-mail** : le client confirme son adresse en cliquant sur un **lien reçu par e-mail** (page `/verifier`, bouton « Confirmer »), ou en un clic avec **« Vérifier avec Google »** (même adresse ; nécessite `GOOGLE_CLIENT_ID`). Les organisateurs ouverts par l'administrateur confirment leur e-mail.
- Lien : jeton de 256 bits, code SMS de 6 chiffres : stockés hachés, **à usage unique**, 5 essais faux, 1 renvoi par minute, 5 par heure (lien valable 24 h). Un compte jamais vérifié ne bloque pas le vrai titulaire du numéro (remplacé après 30 min).
- **Envoi** : SMS par Africa's Talking ou votre agrégateur ; e-mails par votre messagerie SMTP (client intégré, STARTTLS). Les deux sont obligatoires en exploitation. En local : codes et liens affichés dans la fenêtre du serveur.
- **Administration** : état de vérification de chaque compte, « Marquer vérifié » après contrôle.
- Tests : `verification.test.mjs` (73 vérifications).

## Nouveautés 2.3.7 — Synology : commandes de secours, guide à jour

- Commandes de secours `--reset-2fa` et `--reset-password` utilisables avec MySQL, conteneur en marche : demande enregistrée, appliquée au redémarrage.
- Guide `docs/DEPLOIEMENT-SYNOLOGY.md` mis à jour pour la 2.3.x (archives, verrou MySQL, mise à jour depuis le code source).

## Nouveautés 2.3.6 — relecture défensive

- **Double authentification** : l'activer demande une identité confirmée récemment (mot de passe) ; l'activer ou la désactiver ferme les autres sessions ouvertes du compte.
- **Calculs de mots de passe plafonnés** (4 en parallèle, 64 en attente) : une rafale de connexions ne ralentit plus le reste (scans, ventes) ; au-delà, réponse « occupé » (503). Mots de passe limités à 200 caractères.
- **Limites par adresse** : une adresse « locale » annoncée dans un en-tête de proxy n'exempte plus des limites.
- **En-têtes** : `object-src 'none'` dans la politique de contenu, `Cross-Origin-Resource-Policy: same-origin` ; fichiers cachés (`.env`, `.git`…) jamais servis.

## Nouveautés 2.3.5 — risques restants traités

- **Archivage des événements terminés et soldés** (Administration → Contrôle → Archives). Leurs billets, scans et commandes quittent la base, donc la mémoire, et vont dans un fichier chiffré et anonymisé de `BACKUP_DIR/archives/`. Un résumé reste sur l'événement ; restauration possible.
- **Index des codes de billets** : scan durable en 0,7 ms à 150 000 billets (3 600 scans/s).
- **Un seul serveur par base MySQL** : verrou exclusif ; un second serveur refuse de démarrer.
- Tests : `archives.test.mjs` (39 vérifications), et un test du second serveur refusé dans le test MySQL.

## Nouveautés 2.3.4 — données à l'épreuve des pannes, tests d'attaque

Audit de la volatilité des données, avec des pannes réellement provoquées, et tests d'attaque (détails : [docs/SECURITE-ET-VIE-PRIVEE.md](docs/SECURITE-ET-VIE-PRIVEE.md), section 3 ter).

- **Rien n'est confirmé avant d'être enregistré.** Une vente, une entrée ou un paiement n'est confirmé qu'une fois écrit sur le disque (`fsync`) ou validé dans MySQL. Avant, un serveur coupé juste après 20 ventes les perdait toutes ; désormais aucune.
- **Transactions.** Une opération qui échoue à mi-chemin est entièrement annulée.
- **Seules les lignes modifiées sont écrites.** Avant, toute la base était réécrite : 0,7 s de blocage par seconde à 150 000 billets. Désormais un scan s'enregistre en quelques millisecondes. Le stockage fichier ajoute un journal, `kolapass.journal`.
- **Stockage en panne** (MySQL arrêté, disque plein) : les écritures sont refusées (503) au lieu d'être gardées en mémoire, avec un nouvel essai automatique. L'application Android passe en mode hors ligne sur toute réponse 5xx.
- **Démarrage sûr.** Un fichier endommagé ou absent provoque un refus clair, jamais une base vide créée par erreur (avec une nouvelle clé qui invaliderait tous les billets).
- **Fraude et inondation bloquées.** Un organisateur ne peut plus avancer la date d'un événement vendu (contournement du plafond des reversements). Les organisateurs inscrits en ligne sont limités à 10 événements et 30 000 billets émis par 24 h, et à 120 000 places par événement.
- **Nouvelles suites de tests.** `volatilite.test.mjs` (26 vérifications) et `attaques.test.mjs` (32), plus une coupure brutale dans le test MySQL.

## Nouveautés 2.3.3 — type d'événements et publication libre

- À l'inscription, l'organisateur choisit son **type d'événements** : Concerts, Concerts Pro ou Billetterie en ligne.
- Il ne choisit **jamais** sa formule ni sa commission. L'administrateur la fixe en validant le compte (proposée d'après le type déclaré) et peut la changer ensuite.
- Une fois son compte validé, l'organisateur **publie ses événements sans validation**. Les événements préparés avant la validation sont publiés automatiquement à la validation du compte, avec la commission de la formule.
- L'administrateur garde la main : il peut changer la formule d'un événement, le retirer de la vente (avec motif) et le remettre en vente.
- Le contrat (articles 5 et 6.1) est mis à jour ; les organisateurs déjà inscrits doivent l'accepter de nouveau à leur connexion.

## Nouveautés 2.3.2 — contrat et partenariat confidentiels

- Le contrat de billetterie et l'accord de partenariat ne sont plus publics : plus de lien ni de texte sur le site, ni dans le code de l'application web. Le serveur (`server/modeles/`) les remet aux seuls organisateurs connectés et à l'administrateur.
- Ils sont **épinglés** en tête de l'écran d'accueil de chaque organisateur (« Documents épinglés »), après leur lecture et leur acceptation obligatoires à l'ouverture du compte.

## Nouveautés 2.3.1 — audit final (version de test)

- Organisateurs : plus de numéro Mobile Money des payeurs dans leur vue ; au plus 3 événements en attente avant validation du compte ; reversements avant l'événement plafonnés (contrat, article 7.3 ; 50 % par défaut).
- Photos : métadonnées (position GPS, appareil) retirées par le serveur.
- Conservation : adresses IP du journal d'audit et de l'acceptation du contrat masquées après la durée de conservation ; copie quotidienne du stockage fichier chiffrée.
- Commande de secours `--reset-password IDENTIFIANT` (mot de passe oublié du seul administrateur) ; « Télécharger mes données » pour le personnel.
- Détail : [docs/SECURITE-ET-VIE-PRIVEE.md](docs/SECURITE-ET-VIE-PRIVEE.md), section 3 bis.

## Nouveautés 2.3 — site public et organisateurs

- **Site public** avec barre de navigation : **Accueil** (présentation de la plateforme), **Événements** (photo, prix, date, achat après création d'un compte client), **Tarifs** (Concerts 12 %, Concerts Pro 22 %, Billetterie en ligne 8 %, niveaux de partenariat), **Nous contacter** (coordonnées et formulaire), boutons **S'inscrire** et **Se connecter**, pied de page complet. Adresses partageables : `/#evenements`, `/#tarifs`, `/#contact`.
- **Inscription au choix** : *client* (achat de billets, réservation) ou *organisateur* (connexion par e-mail).
- **Organisateur inscrit en ligne** : à sa première connexion, il lit et accepte le **contrat de billetterie** et l'**accord de partenariat**, puis renseigne ses **coordonnées de transfert**. Il dispose ensuite de son propre espace (tableau de bord, événements, ventes, portique), mais l'administrateur garde la main : validation du compte, vérification des coordonnées de transfert, **validation de chaque événement** avant sa mise en vente, suspension. Les reversements partent uniquement vers les coordonnées vérifiées.
- **Administration → Contrôle des organisateurs et du site public** : organisateurs, événements à valider, messages du formulaire de contact, grille tarifaire et coordonnées publiques, contrat et accord de partenariat (version finale à publier : chaque nouvelle version doit être acceptée de nouveau).
- **Photo des événements** (Modifier l'événement → Ajouter une photo), compressée automatiquement dans le navigateur.
- Les organisateurs créés par l'administrateur gardent le fonctionnement habituel (contrat signé hors ligne, événements validés d'office).

## Nouveautés 2.2.2 — durcissement

- **Portique** : les agents ne reçoivent plus les codes complets des billets (code abrégé à l'écran, empreinte du QR pour le contrôle hors ligne). Un code tapé à la main reste accepté en ligne, mais il est signalé dans le journal et limité à 30 par agent et par heure. Hors ligne, seuls les QR codes se vérifient. **Mettez à jour l'application Android des agents.**
- **Effacement d'un compte client** : le nom disparaît aussi du journal des scans.
- **Connexion** : une connexion réussie ne remet plus à zéro le compteur d'échecs d'une adresse ; une attaque répartie sur plusieurs adresses ralentit les essais au lieu de bloquer le titulaire.
- **Mode exploitation** : `REQUIRE_2FA=true` et `TRUST_PROXY=true` sont obligatoires (déjà le cas dans toutes les configurations fournies).
- **Actions sensibles** (réinitialiser un compte, changer un rôle, créer un administrateur, télécharger ou restaurer les données, décider d'un reversement, lever la 2FA obligatoire) : mot de passe et code 2FA redemandés, valables 5 minutes.

## Nouveautés 2.2 — sécurité et vie privée

- **Chiffrement** (`TNB_DATA_KEY`) : clé de signature des billets, secrets 2FA et sauvegardes chiffrés (AES-256-GCM).
- **Double authentification obligatoire** pour administrateurs et organisateurs (`REQUIRE_2FA=true` ou Administration → Paramètres).
- **Agents** : plus aucune signature de billet, téléphone ni prix sur leurs téléphones.
- **Connexion** : pas d'énumération des comptes ; un tiers ne peut plus bloquer le compte d'un autre ; PBKDF2 600 000 itérations.
- **Clients** : politique de confidentialité (`/confidentialite`), consentement à l'inscription, téléchargement de leurs données, suppression de leur compte.
- **Conservation** : anonymisation automatique des acheteurs après 24 mois (réglable).
- **Android** : `http://` refusé hors réseau local. **Caddy** : journaux sans signature de billet.

## Nouveautés 2.1

- **Tableau de bord**, premier onglet pour les administrateurs et les organisateurs :
  - chiffres clés avec évolution sur la période précédente ;
  - recettes par jour et entrées au portique par heure ;
  - ventes par canal et remplissage par catégorie ;
  - tableau des événements ;
  - alertes : remboursements, reversements en attente, faible remplissage ;
  - derniers scans et dernières commandes ;
  - filtres par période (7 j, 30 j, 90 j, 12 mois) et par événement.
- **Module Sauvegardes**, dans Administration :
  - sauvegardes automatiques planifiées et manuelles ;
  - téléchargement ;
  - restauration en un clic, précédée d'une sauvegarde de sécurité automatique ;
  - import d'un fichier ;
  - contrôle d'intégrité SHA-256 ;
  - copie miroir.
- **Votre propre base MySQL** : connexion chiffrée (`MYSQL_SSL`, `MYSQL_SSL_CA`), assistant d'installation et installation sans Docker.

> Les anciens écrans caisse pharmacie/salon, stock et KolaPay (`src/App.tsx` et ses composants, environ 11 200 lignes) ont été **retirés du code en 3.10.93** : ils n'étaient jamais chargés. Ils restent consultables dans l'historique Git (commit précédant « Retrait du code inutilisé »).

## Rôles

| Rôle | Peut faire |
|---|---|
| **Administrateur** | Tout. Il crée aussi les comptes, règle les paramètres (taux, codes promo, portiques, commission) et la **personnalisation** (nom, titres), valide les reversements et gère les sauvegardes. Double authentification recommandée. |
| **Organisateur** | Ses propres événements : création, vente de billets, plages, blocage d'un billet, demande de reversement. |
| **Agent de contrôle** | Portique (scan), liste des billets et journal des scans. Il ne voit ni les montants ni les téléphones. |
| **Client** | S'inscrit lui-même sur la billetterie en ligne (téléphone + mot de passe), achète et paie ses billets (Mobile Money ou carte via FlexPay), retrouve ses billets QR et ses commandes. Il ne voit que ses propres données. |

La page d'accueil du site est la **billetterie publique** ; le personnel se connecte sur **`/pro`**.

## Billetterie en ligne

- Vitrine des événements en vente (présentation, prix en $ et en FC, places restantes), inscription du client, tunnel d'achat (billets nominatifs, code promo, paiement), « Mes billets » avec QR et partage WhatsApp, « Mes commandes ».
- Paiement **FlexPay** (M-Pesa, Orange Money, Airtel Money, Visa/Mastercard). Les billets ne sont émis qu'après vérification du paiement **par le serveur auprès de FlexPay** (référence, montant, devise).
- Sans clés FlexPay, le site fonctionne en **MODE TEST** (paiement simulé, signalé à l'étape du paiement et sur les billets « TEST ») : idéal pour la phase de test. Ces billets de test sont refusés au portique dès que le paiement réel est activé.
- Côté personnel : onglet **Ventes en ligne**, ouverture/fermeture de la vente en ligne par événement, liste des clients.
- Configuration : [docs/DEPLOIEMENT.md, section 6](docs/DEPLOIEMENT.md#6-billetterie-en-ligne-clients-et-paiement-flexpay).

## Version prête à lancer (le plus simple)

Dans les [Releases](https://github.com/kams77/KolaPos/releases), la version **Ticket Nde Biso vX.Y.Z** contient :

- `TicketNdeBiso-serveur-vX.Y.Z.zip` : le serveur **prêt à lancer**. L'application web est déjà compilée, il n'y a rien à installer à part **Node.js 20+**. Décompressez, puis double-cliquez sur `demarrer-windows.bat` (ou `./demarrer.sh` sous Linux/macOS) ;
- `TicketNdeBiso-Scan-vX.Y.Z.apk` : l'application Android des agents.

Prenez bien **`TicketNdeBiso-serveur-vX.Y.Z.zip`**, et non « Source code (zip) ». Si vous partez quand même du code source, lancez `demarrer-windows.bat` à la racine du dossier : au premier lancement, il installe et compile l'application (connexion Internet requise, quelques minutes).

## Lancer sur un PC depuis les sources (Windows, macOS, Linux)

Il faut Node.js 20 ou plus récent (<https://nodejs.org>).

```bash
npm install
npm run build
npm start              # http://localhost:3000
```

Au premier démarrage, le **code d'installation** s'affiche dans la fenêtre du serveur. Pour choisir le vôtre, définissez la variable `SETUP_CODE` :

- Windows (PowerShell) : `$env:SETUP_CODE="mon-code"; npm start`
- macOS/Linux : `SETUP_CODE=mon-code npm start`

Ouvrez ensuite l'adresse affichée et créez le compte administrateur avec ce code.

Les autres postes du même réseau ouvrent `http://IP-DU-PC:3000`. Les données sont dans le dossier `data/`, avec une copie automatique par jour dans `data/sauvegardes/`.

Mode développement (rechargement à chaud) : `npm run dev`.

## Application Android des agents (« Ticket Nde Biso (agents) »)

Le dossier `android/` contient l'application native des agents de contrôle (portiques, quais). Elle permet :

- le scan des QR code par la caméra, avec un écran vert, orange ou rouge, un bip et une vibration ;
- la saisie manuelle du code et l'usage de la lampe ;
- le **contrôle hors ligne** quand l'administrateur l'a autorisé pour l'événement (sinon : scan uniquement en ligne), avec synchronisation automatique au retour du réseau.

GitHub Actions compile l'APK à chaque modification et le publie dans les [Releases](https://github.com/kams77/KolaPos/releases). Installation et configuration : [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md#7-application-android-kolapass-scan-agents).

### Vitesse du scan et synchronisation en temps réel (3.10.93)

Le serveur répond à un scan en 1 à 2 ms (mesuré sur 20 000 billets et 100 000 lignes de journal ; `npm run bench:scan`). Le temps perdu à un portique venait du téléphone et du réseau ; il est réduit ainsi :

- **Validation instantanée** (Paramètres → « Validation instantanée », activée par défaut) : un billet *valide* de la liste du téléphone est accepté tout de suite, sans attendre le réseau. Le téléphone l'envoie au serveur aussitôt (scan « confirmé », route `POST /api/scan/sync` avec `confirm: true`). Le serveur reste l'autorité : s'il refuse (copie déjà entrée ailleurs au même instant, billet bloqué), une alerte rouge s'affiche sur le téléphone avec le porteur, le portique et l'heure du premier passage. Le serveur décide toujours seul pour une saisie manuelle, un billet inconnu, bloqué, d'un autre événement, au mauvais portique, une invitation, ou quand la liste n'est pas à jour.
- **Flux temps réel entre portiques** (`GET /api/scan/stream`, Server-Sent Events) : dès qu'un portique accepte un billet, le serveur le signale aux autres, avant même de répondre au premier téléphone (0,5 ms d'écart mesuré en local). Un agent reçoit le code abrégé et l'empreinte de la signature, comme dans sa liste ; l'administrateur et l'organisateur (pour ses événements seulement) reçoivent le code complet. Jamais de téléphone, de montant ni de signature. Si le flux est coupé, tout continue comme avant (synchronisation toutes les N secondes) et il se reconnecte seul ; l'écran affiche « En ligne ⚡ » quand il est ouvert.
- **Connexion gardée ouverte** : l'application ne referme plus la connexion sécurisée après chaque appel, et le serveur garde les connexions 65 s (au lieu de 10 s) : plus de nouvelle négociation TLS entre deux scans.
- **Caméra** : l'analyse des images se fait sur son propre fil, et un résultat encore affiché n'empêche plus de scanner le billet suivant.
- **Hors ligne** : file d'attente en mémoire (plus de relecture complète à chaque scan).

Mesure et test : `npm run bench:scan` (latences) et `npm run test:flux` (27 vérifications : diffusion, confidentialité, doublon, idempotence).

#### Temps de réponse du serveur : 0,3 ms par scan (3.10.93)

Mesuré avec `npm run bench:serveur [strict|fast]` (serveur et générateur de charge dans deux processus ; 20 000 billets, 100 000 lignes de journal ; en-tête `Server-Timing` activé par `TNB_SERVER_TIMING=1`). Machine de test : 2 cœurs partagés avec le générateur, donc les durées « client » sont pessimistes.

| Mode | 1 portique (dans le serveur) | 30 scans simultanés (dans le serveur) | Mesuré par le client (1 portique) |
|---|---|---|---|
| avant (3.10.92) | non mesuré (pas d'en-tête) | non mesuré | ≈ 1,45 ms (30 scans simultanés : ≈ 11 ms vus par le client) |
| strict (défaut) | ≈ 0,95 ms | ≈ 3 ms | ≈ 1,4 ms |
| `TNB_SCAN_DURABILITY=fast` | ≈ 0,3–0,4 ms | ≈ 0,1 ms | ≈ 0,7–1,1 ms |

Ce qui a été fait :
- **Journal des scans** : l'insertion en tête d'une liste de 100 000 lignes déplaçait toute la liste à chaque scan (≈ 194 µs, premier poste). Les nouvelles lignes attendent maintenant en tête et sont placées par lot (à la première lecture, ou au plus tard 20 ms après) : 14 µs par scan. Les lectures voient toujours la liste complète et dans l'ordre ; l'enregistrement et l'annulation (rollback) sont inchangés (`npm run test:differe`, 17 vérifications).
- **Disque** : l'attente du disque (`fdatasync`) ne bloque plus la boucle principale du serveur ; plusieurs scans simultanés partent dans le même lot d'enregistrement (débit ≈ 2 000 → 2 800 scans/s).
- **Identifiants** et en-têtes : un seul appel système de hasard pour plusieurs milliers d'identifiants (`server/random.mjs`) ; les jetons de session et mots de passe gardent `crypto.randomBytes`.
- **Mode `fast`** (`TNB_SCAN_DURABILITY=fast`, désactivé par défaut) : la réponse du scan part dès que la décision est prise en mémoire (la mémoire fait foi : un doublon est refusé immédiatement) ; l'enregistrement part juste derrière. **Contrepartie** : si le *processus* est tué (kill -9, panne mémoire) dans la fenêtre d'un lot (≈ 1 ms sur fichier, quelques ms sur MySQL), l'entrée confirmée est perdue et le billet redevient valable une fois. L'arrêt normal (SIGTERM, redéploiement Railway) enregistre tout avant de quitter. Le test de plantage `qa-crash` échoue volontairement dans ce mode : ne l'activez que si cette fenêtre est acceptable. Les synchronisations hors ligne et tous les autres traitements (argent, reversements…) restent toujours confirmés après enregistrement (`npm run test:durabilite`).


## Billet envoyé au client

Depuis la fiche d'un billet, on peut l'envoyer par **WhatsApp, SMS ou e-mail**, ou copier son lien. Le client ouvre `…/billet?c=CODE&s=SIGNATURE` et voit son QR code. Le lien est signé et ne peut pas être deviné.

## Déploiement client-serveur

La procédure complète se trouve dans [docs/DEPLOIEMENT.md](docs/DEPLOIEMENT.md). Elle couvre :

- l'installation du serveur : PC, Synology, ou VPS avec HTTPS automatique (`deploy/`) ;
- les postes web et les téléphones Android ;
- les sauvegardes, les mises à jour et le dépannage.

## Installer sur un Synology (Container Manager) ou un serveur Docker

1. Copiez le dossier du projet sur le NAS, par exemple dans `docker/kolapass`.
2. Dans `docker-compose.yml`, remplacez `CHANGEZ_MOI` par votre code d'installation.
3. Ouvrez **Container Manager → Projet → Créer**. Choisissez le dossier, puis le fichier `docker-compose.yml`, et lancez la construction.
4. Ouvrez `http://IP-DU-NAS:3000` et créez le compte administrateur.

Pour le scan avec la **caméra du téléphone**, le site doit être servi en **HTTPS** : sinon le navigateur refuse l'accès à la caméra.

- Sur le Synology, passez par **Panneau de configuration → Portail de connexion → Proxy inversé**, avec un certificat Let's Encrypt.
- Mettez ensuite `COOKIE_SECURE: "true"` et `TRUST_PROXY: "true"` dans `docker-compose.yml`.

La lecture automatique des QR fonctionne avec **Chrome sur Android**. Sur les autres appareils, utilisez une **douchette** (lecteur USB ou Bluetooth) dans le champ « Code du billet », ou tapez le code imprimé.

## Tests

```bash
npm run build
SETUP_CODE=code-test npm start &
BASE_URL=http://localhost:3000 SETUP_CODE=code-test npm run test:api       # 83 vérifications sur une base vierge
# (sur une autre base vierge) contrat d'API de l'application Android :
BASE_URL=http://localhost:3001 SETUP_CODE=code-test npm run test:android   # 23 vérifications
npm run test:online    # vente en ligne : 72 vérifications (serveurs en mémoire + faux FlexPay, autonome)
node server/tests/security.test.mjs   # sécurité : 19 vérifications (2FA, débit, mode exploitation)
npm run test:backup    # sauvegardes : 81 vérifications (création, restauration, planification, intégrité)
npm run test:durcissement   # durcissement 2.2.2 : 46 vérifications (portique, connexion, confirmation d'identité)
npm run test:organisateurs  # site public et organisateurs : 70 vérifications
node server/tests/audit-final.test.mjs   # audit final 2.3.1 : 22 vérifications
# MySQL (base MySQL 8 nécessaire, lancé automatiquement par GitHub Actions) :
MYSQL_URL=mysql://u:p@127.0.0.1/tnb MYSQL_URL_IMPORT=mysql://u:p@127.0.0.1/tnb2 node server/tests/mysql.test.mjs
```

Le plan de la phase de test se trouve dans [docs/PHASE_TEST.md](docs/PHASE_TEST.md).

## Sécurité

- Mots de passe hachés (PBKDF2), session en cookie `HttpOnly`, protection contre la falsification de requêtes (CSRF).
- Blocage de 15 minutes après 5 erreurs de mot de passe.
- Mot de passe provisoire à changer à la première connexion.
- Billets à code aléatoire, signés par le serveur avec HMAC-SHA256. La clé ne quitte jamais le serveur.
- Prix, remises, capacités et entrées sont calculés et vérifiés **par le serveur**.
- Journal d'administration (comptes, paramètres, ventes, blocages, reversements) et journal des scans, que personne ne peut effacer.

## Onglet « Invitations » du site public : interrupteur de la direction, photo et modèles (3.10.93)

**Qui décide.** Seuls l'**administrateur** et le **Chef d'entreprise** peuvent activer ou désactiver l'onglet **« Invitations » du site public** (l'espace des hôtes) : carte « Onglet Invitations du site public » en haut de *Revenus invitations*, avec confirmation d'identité et motif facultatif. Il est **actif par défaut**. L'onglet « Invitations offertes » des organisateurs n'est **pas** concerné.

| Situation | Qui peut le réactiver |
|---|---|
| Désactivé par le **Chef d'entreprise** | **Lui seul** (l'administrateur ne peut même pas le demander) |
| Désactivé par l'**administrateur** | L'administrateur **demande** la réactivation, qui ne prend effet qu'une fois **validée par le Chef d'entreprise** (qui peut aussi la refuser, ou réactiver directement) |

**Effet.** Désactivé, l'onglet « Invitations » disparaît du site (et la page « Tarifs » n'y renvoie plus) ; le serveur refuse tout **nouvel** hôte, nouvel événement d'hôte et nouvelle commande d'invitations. Les invitations **déjà envoyées** gardent leur QR code et restent valables à l'entrée ; les réponses des invités et les paiements déjà lancés ne sont pas coupés. Chaque décision est dans le journal d'audit et dans un historique de 20 entrées (`PUT /api/settings/invitations-tab`, action `disable`, `enable`, `approve`, `reject` ou `withdraw`).

**Photo.** Dans l'onglet « Invitations offertes », on peut joindre une photo à un envoi d'invitations : réduite dans le navigateur (≈ 1000 px, 380 Ko), contrôlée par le serveur (type, signature, métadonnées GPS retirées, 400 Ko au plus), stockée **une seule fois** et partagée par les invitations du lot, ou réutilisée depuis un envoi précédent du même événement (30 photos au plus par événement). Elle disparaît de la base quand plus aucune invitation active ne l'utilise ; elle est archivée avec l'événement.

**Modèles et parcours.** Trois modèles ajoutés (baptême/communion, inauguration, retrouvailles de famille) et un décor, une police et une occasion pour chacun des neuf modèles du personnel. La page de l'invité utilise désormais la même carte riche que les hôtes. La création suit cinq étapes en langage simple (événement, modèle par occasion, photo, invités ajoutés un par un ou collés en liste, envoi) avec aperçu en direct de la vraie carte ; le message WhatsApp est prêt et reste modifiable.

Tests : `npm run test:invitations-interrupteur` (74 vérifications).

## Navigation groupée et tableaux de bord de direction (3.10.93)

**Navigation à deux niveaux.** La longue barre d'onglets est remplacée par des **rubriques** (rangée du haut) et, dessous, les **sections** de la rubrique active. Une pastille orange indique ce qui attend une action, sur la rubrique et sur la section.

| Rubrique | Sections |
|---|---|
| Pilotage | Tableau de bord · Analyse et objectifs · Rapports et impressions |
| Événements & ventes | Événements & Vente · Ventes en ligne · Plages · Dossiers / Événements en cours et passés |
| Accès & billets | Portique (scan) · Billets · Journal des scans |
| Invitations | Invitations offertes · Revenus invitations |
| Argent | Finance / Reversements · Rentabilité |
| Contrôle & sécurité | KYC des hôtes · Journal d'audit |
| Administration | Administration |

Chaque rôle ne voit que les rubriques où il a au moins une section ; une rubrique à une seule section l'ouvre directement ; un seul groupe (agent de contrôle) → seule la rangée des sections s'affiche. Les identifiants d'onglets sont inchangés. Fichiers : `src/utils/navGroups.ts` (règles de regroupement), `src/components/GroupedNav.tsx`, `src/utils/todo.ts` (pastilles).

**Tableau de bord du Chef d'entreprise** (nouvel onglet d'ouverture) : « À décider maintenant » (reversements à confirmer, membres d'équipe, réactivation de l'onglet Invitations, décision trimestrielle, événements à risque), objectifs du mois / trimestre / année avec projection, ventes sur douze mois et prévision, événements à surveiller, trésorerie, raccourcis. Données agrégées, aucune donnée d'acheteur.

**Tableau de bord de l'administrateur** : « À traiter » complété (événements à déclarer clos, décision trimestrielle) et trois blocs de pilotage sous les chiffres clés (objectifs, trésorerie, événements à surveiller). Le compteur « à traiter » n'est plus collé dans le libellé de l'onglet Administration : c'est une pastille.

Tests : `npm run test:navigation-groupee` (32 vérifications).

## Événements : en cours, à venir, passés — historique réservé à l'équipe de validation (3.10.93)

**Trois rubriques** dans l'onglet « Événements & Vente » (administrateur, organisateur) et dans « Événements » (Chef d'entreprise, Responsable commercial, Admin financier) :

| Rubrique | Règle |
|---|---|
| **En cours** | en direct, ou qui commence dans **14 jours au plus** |
| **À venir** | qui commence dans **plus de 14 jours** |
| **Passés** | heure de fin dépassée, ou événement clos |

La règle est la même côté serveur (`eventPhaseOf`, `server/kolapass.mjs`) et côté écran (`src/utils/eventPhase.ts`).

**Historique des événements passés.** Un événement passé reste dans l'historique mais son détail (billets, plages, scans, commandes, rapports, dossier avec revenus) n'est plus accessible qu'à l'**équipe de validation** : administrateur, Chef d'entreprise, Responsable commercial, Admin financier. Pour l'**organisateur** et l'**agent de contrôle**, l'événement est « scellé » dès qu'il est **clos**, ou une fois écoulé le **délai de clôture automatique** après sa fin (6 h par défaut, réglage `autoCloseGraceHours`). Ce délai laisse à l'organisateur le temps de signaler la fin et de relever ses chiffres.

- Le serveur n'envoie plus les billets, plages, journaux et commandes des événements scellés (`stateFor`), refuse le dossier, la synthèse des entrées, la consultation d'un billet, la vente, les plages et les invitations (403, message « historique réservé à l'équipe de validation »), et ne les ouvre plus dans le flux temps réel des entrées.
- L'organisateur garde une **fiche verrouillée** (titre, date, lieu) dans la rubrique « Passés », et conserve ses **reversements, soldes et sommes dues** (l'argent qui lui revient) dans « Reversements ».
- Exception volontaire : si la clôture automatique est suspendue et que la fin n'a pas été signalée, l'événement n'est pas scellé tant que l'organisateur ne l'a pas signalée (sinon aucun reversement possible).
- Les agents ne reçoivent plus les listes de billets des événements scellés.

Tests : `npm run test:evenements-phases` (48 vérifications) ; `dossier-evenement` adapté (le dossier d'un événement clos est désormais fermé à l'organisateur).

## Mesure de charge et gros volumes (3.10.93)

`node server/outils/charge.mjs` mesure, sur un serveur réel avec stockage **fichier durable** (écriture forcée sur disque à chaque opération), la génération de plages, les ventes au guichet, les scans au portique et le poids de l'état envoyé aux écrans. Réglages : `CHARGE_BILLETS` (20 000), `CHARGE_VENTES` (2 000), `CHARGE_SCANS` (2 000), `CHARGE_CONCURRENCE` (40). Tout est créé dans un dossier temporaire supprimé à la fin ; aucune donnée réelle n'est touchée.

Résultats relevés le 2 décembre 2026 (machine de test à 2 cœurs, serveur et simulateur de postes sur la même machine : les chiffres sont donc plutôt pessimistes ; ils ne remplacent pas un essai sur le serveur de production) :

| Opération | Débit | Médiane | p95 |
|---|---|---|---|
| Vente au guichet, une par une | 8 à 16 /s | 60 à 110 ms | 90 à 170 ms |
| Vente au guichet, 20 postes simultanés | 350 à 600 /s | 40 à 55 ms | 75 ms |
| Scan d'entrée, plusieurs postes | 240 à 750 /s | 30 à 180 ms | 110 à 330 ms |
| Scan d'un billet déjà utilisé (refus) | 320 à 1 000 /s | 30 à 125 ms | 150 à 350 ms |

Le goulot n'est pas l'écriture mais l'**état envoyé aux écrans** : environ 0,7 Ko par billet. Coût de construction côté serveur (bloquant, une fois par vue et par version) : environ 155 ms à 20 000 billets, 360 ms à 50 000, 0,9 s à 100 000 ; rechargement de la base au démarrage : environ 0,5 s à 22 000 billets.

Mesures prises en 3.10.93 :
- **Rafraîchissement automatique espacé** : 5 s, 15 s au-delà de 5 000 billets, 30 s au-delà de 30 000.
- **Plafond de reconstruction** : au-delà de 6 Mo d'état, les rafraîchissements automatiques (`?since=`) réutilisent la vue calculée il y a moins de 4 s ; une demande explicite (après une action de l'utilisateur) reste toujours à jour. Réglable dans `createApp({ stateThrottle: { bytes, ms } })`.
- Test : `npm run test:etat-gros-volume`.

Au-delà de 50 000 billets sur un même serveur, prévoir la **pagination de la liste des billets** (non faite : elle change l'interface et ne peut être validée sans compilation).

## Chat en direct avec le support (3.10.93)

La page publique **« Nous contacter »** propose deux onglets : **Chat en direct** (par défaut) et **Écrire un message** (le formulaire habituel).

- **Visiteur** : il donne son nom (téléphone ou e-mail facultatifs) et sa question ; le serveur lui remet un **jeton secret** gardé dans son navigateur (la base ne conserve que son empreinte SHA-256). Il retrouve sa conversation à son retour ; les réponses sont relevées toutes les 4 s tant que l'onglet est visible. Les réponses sont signées « Support TNB » (le nom de l'administrateur n'est pas montré).
- **Administrateur** : Administration → **Contrôle** → **Chat en direct** (liste des conversations, non lus, réponse, clôture/réouverture, liens e-mail / téléphone / WhatsApp). Un e-mail part aux administrateurs à l'ouverture d'une conversation. Le compteur de non lus s'ajoute aux éléments « à traiter » du tableau de bord.
- **Limites** : 5 conversations par heure et par adresse ; 30 messages par 10 minutes et par conversation ; 1 000 caractères par message ; 300 messages par conversation ; 1 000 conversations conservées ; champ piège anti-robot. Aucun autre rôle (CEO, finance, commercial, organisateur) ne voit le chat.
- **Vie privée** : les conversations sont supprimées avec les messages de contact après la durée de conservation (24 mois par défaut, Administration → Confidentialité).
- Test : `npm run test:chat-support`.

## Pièces justificatives chiffrées et export des données (3.10.93)

**Pièces justificatives des établissements.** À l'ouverture d'un compte organisateur ou partenaire (Administration → Comptes), l'administrateur joint les documents de l'établissement : RCCM, Id. Nat., NIF, statuts, agrément, pièce d'identité du représentant. Formats : PDF, JPG, PNG, WebP, Word, Excel (5 Mo, 12 documents par compte). Le type est reconnu par la **signature** du fichier (pas par l'extension) ; exécutables, HTML déguisé et PDF contenant des scripts sont refusés.
- **Chiffrement** : AES-256-GCM avec une clé propre à chaque fichier, elle-même chiffrée par `TNB_DATA_KEY`. Sans cette variable, le dépôt est refusé (jamais de document en clair). Les fichiers sont dans le dossier `pieces` du volume de données (`DATA_DIR/pieces`, Railway : `/data/pieces`), pas dans MySQL ; les fiches (nom, type, état) sont dans la collection `pieces`. **Pensez à inclure ce dossier dans les sauvegardes du volume** (les sauvegardes JSON de l'application ne contiennent pas les fichiers).
- **Qui voit quoi** : l'administrateur, le Chef d'entreprise, le Responsable commercial et l'Admin financier ouvrent les pièces (onglet **Dossiers établissements**, groupe « Contrôle & sécurité », pastille des pièces à examiner). Le titulaire voit la liste (nom, type, état) mais jamais le contenu ; tout autre rôle n'a aucun accès. Chaque consultation, décision et suppression est tracée dans le journal d'audit.
- **Examen** : chaque pièce est jugée « conforme » ou « refusée » (motif obligatoire). Réglage **« Pièces obligatoires pour valider un compte »** (Dossiers établissements, administrateur) : sans une pièce d'établissement et la pièce d'identité du représentant jugées conformes, la validation du compte est refusée.
- Un fichier modifié sur le disque est détecté (chiffrement authentifié + empreinte SHA-256) et refusé à la lecture.

**Export des données.** Écran **Rapports et exports** : jeux de données par rôle (événements, billets et ventes, commandes, scans, reversements, soldes, trésorerie, organisateurs, messages et chats, comptes), en **CSV** (Excel français : `;`, virgule décimale, UTF-8) ou **Excel (.xlsx)**, avec la période et l'événement choisis. Un export ne donne jamais plus que l'écran du rôle ; les formules (`=`, `+`, `-`, `@`) sont neutralisées ; 100 000 lignes au plus ; 10 exports par minute ; chaque export est tracé dans le journal d'audit. Aucun export ne contient de pièce justificative ni de mot de passe.

Test : `npm run test:pieces-export`.

## Correctifs de l'analyse sécurité (3.10.93)

Tous les risques relevés (haute, moyenne et faible priorité) sont corrigés ; test : `npm run test:risques-securite`.

| Risque | Correction |
|---|---|
| 2FA non obligatoire par défaut | En exploitation (`NODE_ENV=production`), la double authentification est **obligatoire** (administration, équipe, organisateurs). `REQUIRE_2FA=false` pour l'éviter. |
| Drapeau `Secure` du cookie dépendant de `COOKIE_SECURE` | Cookie « Secure » et HSTS **dès que la requête arrive en HTTPS** (en-tête du proxy de confiance), ou si `PUBLIC_URL` est en https. |
| Une seule clé, pas de rotation | **Rotation** : `TNB_DATA_KEY_PREVIOUS`, ré-écriture automatique au démarrage — `docs/ROTATION-CLE.md`, `npm run cle:generer`. |
| Pièces absentes des sauvegardes | Chaque sauvegarde copie les fichiers chiffrés des pièces (`BACKUP_DIR/pieces`), l'export « Pièces » les sort du serveur, la restauration les remet. `node server/outils/pieces-importer.mjs`. |
| Contrôle des PDF limité | Scripts, actions, fichiers incorporés, noms codés (`#xx`), **flux d'objets compressés** inspectés ; PDF chiffrés refusés ; Word/Excel : macros, objets incorporés, archives piégées refusés. Antivirus ClamAV facultatif (`CLAMAV_HOST`, `CLAMAV_REQUIRED`). |
| Limites de débit perdues au redémarrage | Compteurs anti-abus enregistrés (chiffrés) et repris : `DATA_DIR/limites.json`. Un seul serveur par base (verrou MySQL). |
| Spam sur le chat et le contact | Preuve de travail sans service tiers (`CAPTCHA=off` pour couper, `CAPTCHA_BITS`), en plus du champ piège et des limites par adresse. |
| CSP avec `style-src 'unsafe-inline'` | Plus de balise `<style>` : feuilles construites par le code (`src/utils/cssSheet.ts`) ; attributs `style` seuls permis. |
| `X-Forwarded-For` dépendant de `TRUST_PROXY` | Proxy reconnu automatiquement (Railway, ou `PUBLIC_URL` en https) ; `TRUST_PROXY_HOPS` pour plusieurs proxys (Cloudflare + Railway = 2). Posture affichée au démarrage. |
