# Ticket Nde Biso — Présentation du projet global

Chris Kamanda · 12 novembre 2026 · application en version 3.10.92

## 1. En bref

Ticket Nde Biso (TNB) est une plateforme congolaise de **billetterie, de contrôle d'accès et d'invitations numériques**. Elle vend des billets au guichet, chez des revendeurs et en ligne par Mobile Money, émet des billets à QR code signé, contrôle les entrées aux portes (même sans réseau) et vend des invitations personnelles pour les mariages, fêtes, galas et conférences.

| En chiffres | Valeur |
| --- | --- |
| Version de l'application | 3.10.92 (12 novembre 2026) |
| Moyens de paiement | Mobile Money : M-Pesa, Orange Money, Airtel Money |
| Billetterie | commission de 8 %, 12 % ou 22 % selon la formule ; 5 à 8 % pour les partenaires |
| Invitations numériques | 3 $ de publication d'événement (une fois) + 0,60 $ par invitation |
| Qualité | 53 suites de tests automatiques, cinq audits de sécurité, performance vérifiée jusqu'à un million de billets |
| Besoin de financement | 30 000 $ (scénario de base), 40 000 $ avec marge de sécurité |

## 2. Le problème

Les organisateurs d'événements en RDC perdent de l'argent à trois endroits : les **faux billets** (papier photocopié), l'**argent liquide** qui disparaît entre le guichet et la caisse, et les **files d'attente** qui découragent le public. Les mariages et fêtes, eux, se gèrent avec des cartes papier et des listes sur téléphone : personne ne sait qui vient, ni qui est entré.

Côté public, plus de 34 millions de comptes Mobile Money sont actifs, mais peu de billets s'achètent en ligne.

## 3. La solution : trois produits, une plateforme

| Produit | Pour qui | Ce qu'il fait |
| --- | --- | --- |
| **Billetterie** | organisateurs de concerts, conférences, sport, soirées | vente en ligne, au guichet et par revendeurs (plages numérotées), billets à QR code signé, suivi en direct |
| **Contrôle d'accès** | agents aux portes | application Android et portique web : un billet n'entre qu'une fois, même avec plusieurs portes, même hors connexion |
| **Invitations numériques** | hôtes de mariages, fêtes, galas | une invitation personnelle avec QR code unique par invité, SMS de confirmation, suivi des réponses et de la présence |
| **Finance** | entreprise et organisateurs | encaissement Mobile Money, reversements validés par quatre personnes, rapports imprimables |

![Accueil de la billetterie](images/captures/accueil.jpg)

*Accueil de la billetterie publique*

## 4. Le produit en détail

### 4.1 Acheter un billet

Le public choisit un événement, une catégorie (Standard, VIP, VVIP), paie par Mobile Money et reçoit immédiatement un billet à QR code, qu'il peut envoyer par WhatsApp.

![Choix de la catégorie](images/captures/detail.jpg)

*Le client choisit sa catégorie ; les prix sont affichés en dollars et en francs congolais*

### 4.2 Les invitations numériques

L'hôte décrit son événement sans créer de compte, choisit un modèle de carte parmi 13, ajoute ses invités par groupe (table) ou par individu, vérifie l'aperçu et paie. Chaque invité reçoit son invitation par SMS avec un lien pour confirmer sa présence.

![Page publique des invitations](images/captures/inv-public.jpg)

*Page publique : création de l'événement et prix annoncés*

**Aperçu et contrôle de fiabilité (3.10.92).** Avant de payer, l'hôte voit la carte telle que son invité la recevra, puis un contrôle point par point : nombre d'invitations, noms complets, numéros valides, doublons, date, lieu, modèle, montant. Il doit confirmer avoir vérifié l'aperçu et comprendre qu'une invitation payée n'est pas remboursée.

![Aperçu de la carte](images/captures/apercu-carte.jpg)

*L'invitation avant génération : le QR code définitif n'existe qu'après le paiement*

![Contrôle de fiabilité](images/captures/apercu-controle.jpg)

*Contrôle de fiabilité et montant : 3 $ de publication la première fois, puis 0,60 $ par invitation*

![Suivi des invités](images/captures/hote-suivi.jpg)

*Suivi : réponses, relances, corrections, envoi WhatsApp, export*

### 4.3 L'espace de l'organisateur

L'organisateur crée ses événements, vend, suit les ventes en direct et demande le reversement de ses recettes après la clôture de l'événement.

![Tableau de bord de l'organisateur](images/captures/orga-tableau.jpg)

*Dossier, formule, coordonnées de transfert et sommes dues*

![Portique](images/captures/orga-portique.jpg)

*Le portique lit le QR code, vérifie la signature et refuse les billets déjà utilisés, bloqués ou inconnus*

### 4.4 L'administration et la finance

L'administrateur valide les organisateurs, règle les tarifs, vérifie l'identité des hôtes (KYC) et consulte le journal d'audit. L'Admin financier gère les trois comptes Mobile Money et effectue les transferts.

![Tarifs](images/captures/adm-tarifs.jpg)

*Réglage des commissions, du prix d'une invitation (0,60 $) et des frais de publication (3 $)*

![Comptes Mobile Money](images/captures/fin-comptes.jpg)

*Trois comptes Mobile Money : encaissement, commissions, relais*

## 5. Rôles et gouvernance

| Rôle | Responsabilité |
| --- | --- |
| Client | achète des billets, retrouve ses billets et commandes |
| Hôte | crée un événement et des invitations numériques, avec ou sans compte |
| Organisateur | vend et contrôle ses événements, demande ses reversements |
| Agent de contrôle | scanne les QR codes au portique |
| Administrateur | supervise comptes, événements, tarifs, vérifications d'identité, audit |
| Chef d'entreprise, Responsable commercial | confirment les reversements, pilotent les objectifs |
| Admin financier | gère les trois comptes Mobile Money, effectue les transferts |

**Un reversement exige quatre personnes différentes, dans l'ordre** : Chef d'entreprise, Responsable commercial, Administrateur (validation finale), Admin financier (transfert). L'argent n'est reversé qu'après la clôture de l'événement, dans la limite du solde reversable (50 % maximum avant l'événement).

## 6. Technologie et déploiement

| Élément | Choix |
| --- | --- |
| Serveur | Node.js 20 ou plus, sans framework, API JSON et fichiers statiques |
| Interface | React 19, Vite, Tailwind 4, TypeScript |
| Stockage | MySQL ou MariaDB en production, PostgreSQL possible, fichiers JSON en démonstration ; écritures confirmées sur disque, journal, sauvegardes automatiques |
| Paiement | FlexPay (Mobile Money) ; chaque rappel de paiement est contrôlé par un jeton signé, jamais cru sur parole |
| Messages | SMS (Africa's Talking ou passerelle web), e-mail, connexion Google facultative |
| Mobile | application Android de contrôle, hors ligne |
| Hébergement | Docker Compose, sans Docker, NAS Synology, XAMPP, Railway : au choix, avec ses propres données |

La technologie n'est plus un risque : tout ce qu'il faut pour vendre et contrôler existe et est testé. Ce qui reste est commercial et juridique.

## 7. Sécurité, confidentialité et conformité

- **Billets infalsifiables** : QR code signé (HMAC-SHA256) par le serveur ; une seule entrée par billet ; billets bloquables.
- **Comptes** : double authentification obligatoire pour l'administration ; droits limités par rôle ; mots de passe temporaires remis une seule fois ; journal d'audit de toutes les actions sensibles, y compris la consultation des pièces d'identité.
- **Données** : secrets et sauvegardes chiffrés ; aucune revente de données ; les données des acheteurs ne sont données qu'à l'organisateur concerné ; conformité au Code du numérique de la RDC à faire valider par un avocat.
- **Argent** : Mobile Money seul, aucun compte bancaire ; transferts bloqués tant que les trois comptes de l'entreprise ne sont pas configurés ; invitations : aucun remboursement, paiement confirmé par le serveur avant toute émission.
- **Audits** : cinq audits de sécurité (plus de 40 failles corrigées), un audit et un test de bout en bout du module des invitations (96 vérifications sur 11 étapes), une analyse du fond de la plateforme.
- **Protection contre la copie (3.10.92)** : les robots d'IA et d'entraînement de modèles, les aspirateurs de sites et l'intégration dans un site tiers sont refusés ; les pages privées ne sont pas indexées ; aucun fichier de correspondance du code n'est publié. Un navigateur reçoit toujours le code de l'interface : la vraie protection est côté serveur (authentification, signatures, limites de débit).

## 8. Qualité et performance

53 suites de tests automatiques couvrent les ventes, les invitations, les paiements, les reversements, la sécurité, la reprise après panne et le déploiement. La performance est vérifiée jusqu'à **un million de billets** avec des réponses de contrôle en **100 ms ou moins**. Chaque modification passe par 16 contrôles automatiques avant publication.

## 9. Marché et concurrence

Le marché de départ est Kinshasa (environ 17 millions d'habitants). Fin 2025, l'ARPTC comptait 15,4 millions d'abonnés M-Pesa actifs, 11,1 millions chez Airtel Money et 7,7 millions chez Orange Money. Plusieurs billetteries existent déjà (Événements RDC, Passora, BissoEvent, Somba Ticket) ; aucune ne met en avant à la fois le guichet, les plages de revendeurs et le contrôle hors ligne. TNB peut en plus être hébergée sur le serveur du client, avec ses propres données. Détail et sources : business plan, section 3.

## 10. Modèle économique

| Source | Règle |
| --- | --- |
| Commission sur les billets | 8 % (billetterie en ligne), 12 % (concerts), 22 % (concerts pro) ; partenaires Bronze, Argent, Or : 8 %, 7 %, 5 % ; minimum 50 $ par événement ; 0,30 $ par billet pour un événement gratuit |
| Services par événement | kit portique 100 $, mise en avant 50 $, impression au coût + 20 %, marque blanche 1 500 $ + 150 $ par mois |
| Invitations numériques | 3 $ de publication (une fois par événement) + 0,60 $ par invitation, payés avant l'émission, sans remboursement |

Un événement d'hôte de 80 invitations rapporte environ 51 $ à TNB et laisse une marge d'environ 33 $ après les frais de paiement et les SMS (hypothèses du business plan, section 4.5).

## 11. Feuille de route

| Phase | Actions | Jalon |
| --- | --- | --- |
| Lancement (mois 1 à 2) | société, contrat FlexPay, fournisseur SMS, installation, contrats relus par un avocat, dépôt privé | paiement réel de 1 $ et SMS testés |
| Preuve (mois 2 à 4) | 5 organisateurs pilotes, présence aux portes | premier bilan public |
| Croissance à Kinshasa (mois 4 à 9) | 2 salles, 3 médias, revendeurs, campagne WhatsApp | 20 événements par trimestre |
| Deuxième ville (mois 9 à 12) | partenaire à Lubumbashi | 50 événements cumulés |

Améliorations produit prévues : faire-part imprimable et partage WhatsApp, fiabilité des SMS, réponses d'invités plus riches, import Excel des invités, plan de table.

## 12. Besoins et financement

Besoin de départ : **30 000 $** (scénario de base : couverture des coûts fixes dès le 7e trimestre, trésorerie positive au 12e), **40 000 $** pour couvrir un démarrage plus lent, dont 5 000 $ d'investissement de départ, environ 31 800 $ de pertes d'exploitation jusqu'au point bas et 3 200 $ de réserve. Une formule souple : 30 000 $ au départ et une ligne de 10 000 $ mobilisable si l'activité suit le scénario prudent au 4e trimestre.

## 13. Risques principaux

| Risque | Parade |
| --- | --- |
| Panne réseau ou électricité le soir de l'événement | contrôle hors ligne, batteries externes, test des portes avant l'ouverture |
| Panne du serveur ou de FlexPay | hébergement professionnel, sauvegardes, guichet et plages toujours disponibles |
| Organisateurs qui gardent l'argent du guichet | contrat, commission déduite des reversements en ligne, acompte |
| Coût des SMS d'invitation plus élevé que prévu | mesure au pilote, deux fournisseurs, prix de l'invitation réglable |
| Concurrence moins chère | différenciation (guichet, plages, hors ligne) et tarifs partenaires |
| Copie de la plateforme | dépôt privé, protection serveur, contrats de confidentialité |

## 14. Documents associés

- Business plan (version 3.10.92) et présentation aux investisseurs et partenaires.
- Guide d'utilisation illustré (Word et PowerPoint).
- Contrat de billetterie, accord de partenariat et note de partenariat (3.10.92).
- Guides de déploiement (Synology, XAMPP, production), rapport de sécurité, procédure de test limité.
