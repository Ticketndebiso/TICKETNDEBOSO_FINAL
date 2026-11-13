# Ticket Nde Biso — Business plan

Chris Kamanda · mis à jour le 12 novembre 2026 · application en version 3.10.92

## 1. Résumé

Ticket Nde Biso vise **236 événements et 118 000 billets par an en troisième année**, pour environ **94 000 $ de chiffre d'affaires et 28 000 $ de résultat d'exploitation**, avec un besoin de financement de départ d'environ **30 000 $**, porté à **40 000 $** pour couvrir aussi un démarrage plus lent (section 7.3). Ces chiffres tiennent compte des nouveaux taux de commission (8 %, 12 % et 22 %).

- **L'opportunité** : la RDC compte environ 34 millions de comptes Mobile Money actifs (M-Pesa, Airtel Money, Orange Money, fin 2025), mais la plupart des billets d'événements se vendent encore en espèces, sur papier facile à copier.
- **L'offre** : une billetterie complète, déjà construite (version 3.10.92, 53 suites de tests automatiques, cinq audits de sécurité, plus un audit et un test de bout en bout du module des invitations, et une analyse du fond de la plateforme) et prête à héberger, qui vend au guichet et en ligne, émet des billets à QR code signé et les contrôle au portique, même sans réseau, avec un tableau de bord en direct pour l'organisateur.
- **Le revenu** : une commission sur les billets vendus, selon trois formules déjà réglées dans l'application (8 %, 12 % ou 22 %, frais de paiement inclus), plus des services facturés par événement (contrôle d'accès, matériel, promotion). Un second produit s'ajoute : les **invitations numériques payantes** pour les hôtes (mariage, fête, gala, conférence, réunion d'affaires). Depuis la version 3.10.92, l'hôte paie **3 $ pour publier son événement** (une seule fois, avec sa première commande) et **0,60 $ par invitation**, après avoir contrôlé un aperçu de sa carte, sans compte obligatoire et sans remboursement. Ce revenu **n'est pas inclus** dans les projections de base de ce document : la section 4.5 en donne l'économie unitaire et l'ordre de grandeur, et il sera mesuré pendant le pilote.
- **La rentabilité** : les recettes couvrent les coûts fixes dès le 7e trimestre, et la trésorerie redevient positive au 12e trimestre (section 7).
- **L'état du projet** : l'application est prête pour un **pilote contrôlé** ; trois contrats restent à signer avant l'ouverture au grand public : FlexPay (paiement), un fournisseur SMS et la relecture juridique des contrats (section 2.1).
- **La priorité des 12 premiers mois** : signer 5 organisateurs de référence à Kinshasa, réussir 50 événements sans incident de fraude, puis étendre à Lubumbashi et Goma.

> Les montants de ce plan sont des hypothèses de travail, à remplacer par vos propres chiffres (prix moyen des billets, taille des événements, salaires) avant de le présenter à un banquier ou un investisseur.

## 2. Le problème et la solution

Les organisateurs perdent de l'argent à trois endroits : les faux billets, l'argent liquide qui disparaît entre le guichet et la caisse, et les files d'attente qui découragent le public. Ticket Nde Biso répond à chacun.

| Problème vécu par l'organisateur | Ce que fait Ticket Nde Biso |
| --- | --- |
| Billets papier photocopiés ou falsifiés | QR code signé par le serveur : un billet ne peut entrer qu'une seule fois, même avec plusieurs portes et plusieurs agents |
| Argent liquide difficile à contrôler | chaque vente est enregistrée avec le vendeur, le moyen de paiement et l'heure ; paiement en ligne par Mobile Money uniquement |
| Ventes limitées aux points physiques | billetterie en ligne 24 h/24 sur téléphone, billets envoyés par WhatsApp |
| Aucune visibilité avant le jour J | tableau de bord en direct : recettes par jour, remplissage, entrées par heure |
| Réseau instable le soir de l'événement | contrôle hors ligne sur l'application Android, synchronisé au retour du réseau |
| Revendeurs et lots papier | plages de billets numérotés, suivies une par une jusqu'à l'entrée |

Pour le public, l'achat se fait en quelques minutes sur téléphone, sans se déplacer, avec le moyen de paiement qu'il utilise déjà.

### 2.1 Où en est le produit (octobre 2026)

La technologie n'est plus un risque : tout ce qu'il faut pour vendre et contrôler existe et est testé. Ce qui reste à faire est commercial et juridique.

| Fait (version 3.10.92) | Reste à faire avant l'ouverture au grand public |
| --- | --- |
| Site public, comptes clients et organisateurs, vente en ligne, guichet, plages revendeurs, portique Android hors ligne, tableaux de bord, reversements | contrat marchand **FlexPay** au nom de la société, puis un vrai paiement de 1 $ testé |
| Vérification des comptes : téléphone par code OTP (SMS) et adresse e-mail par lien (ou « Vérifier avec Google ») | compte **SMS** (Africa's Talking ou agrégateur local) avec nom d'expéditeur validé, et messagerie d'envoi des e-mails |
| Contrat et accord de partenariat remis aux seuls organisateurs, lecture et acceptation obligatoires | contrat et accord complétés et **relus par un avocat** inscrit au barreau en RDC |
| Sécurité : 5 audits, plus de 40 failles corrigées, 2FA obligatoire, chiffrement des secrets et des sauvegardes | dépôt GitHub passé en **privé** ; clé `TNB_DATA_KEY` rangée hors du serveur |
| Données durables : écritures confirmées sur disque, journal, sauvegardes automatiques, archives des événements terminés | hébergement sur NAS Synology ou VPS sur onduleur ; Hyper Backup vers un second support |
| Guides : déploiement Synology, guide utilisateur illustré, procédures de secours | un pilote de 2 à 3 événements réels avant d'ouvrir largement (procédure : `docs/TEST-LIMITE-3.10.92.md`) |
| Invitations numériques sans compte : publication 3 $ + 0,60 $ par invitation, aperçu et contrôle de fiabilité avant paiement, 13 modèles de cartes, QR sécurisés, scan Android, règle « aucun remboursement » affichée partout (version 3.10.92) | faire relire les conditions des invitations par un avocat ; mesurer le coût réel des SMS d'invitation (section 4.5) |
| Protection de la plateforme : robots d'IA, aspirateurs de sites et intégration par des sites tiers refusés ; aucun fichier de correspondance du code publié ; performance vérifiée jusqu'à un million de billets | dépôt GitHub passé en privé (la protection technique ne remplace pas la confidentialité du code source) |

### 2.2 Le produit en images

Captures de la version 3.10.92 (instance de démonstration : données d'essai, paiements simulés).

![La billetterie publique : accueil et accès aux événements](images/captures/accueil.jpg)

*La billetterie publique : accueil et accès aux événements*

![Le public choisit sa catégorie de billet et paie par Mobile Money](images/captures/detail.jpg)

*Le public choisit sa catégorie de billet et paie par Mobile Money*

![Invitations : l'hôte voit la carte de son invité avant de payer](images/captures/apercu-carte.jpg)

*Invitations : l'hôte voit la carte de son invité avant de payer*

![Contrôle de fiabilité, montant (publication 3 $ + 0,60 $ par invitation) et case de vérification](images/captures/apercu-controle.jpg)

*Contrôle de fiabilité, montant (publication 3 $ + 0,60 $ par invitation) et case de vérification*

![L'organisateur suit son dossier, sa formule et ce que TNB lui doit](images/captures/orga-tableau.jpg)

*L'organisateur suit son dossier, sa formule et ce que TNB lui doit*

![Le portique : contrôle des QR codes, même sans réseau (application Android)](images/captures/orga-portique.jpg)

*Le portique : contrôle des QR codes, même sans réseau (application Android)*

![L'administrateur règle commissions, prix d'une invitation et frais de publication](images/captures/adm-tarifs.jpg)

*L'administrateur règle commissions, prix d'une invitation et frais de publication*

![Les trois comptes Mobile Money de l'entreprise : encaissement, commissions, relais](images/captures/fin-comptes.jpg)

*Les trois comptes Mobile Money de l'entreprise : encaissement, commissions, relais*

## 3. Marché

Le marché de départ est Kinshasa : environ 17 millions d'habitants en 2024, avec une croissance de 4,4 % par an ([Macrotrends](https://www.macrotrends.net/global-metrics/cities/20853/kinshasa/population)). Le paiement mobile y est déjà un réflexe.

### 3.1 Le Mobile Money, moteur de la vente en ligne

Fin 2025, l'autorité de régulation (ARPTC) comptait **15,4 millions** d'abonnés M-Pesa actifs, **11,1 millions** chez Airtel Money et **7,7 millions** chez Orange Money, soit environ 34 millions de comptes utilisés au moins une fois en 90 jours. Orange Money progresse de 50 % en un an et Airtel Money de 22 % ([Bankable, d'après l'ARPTC](https://bankable.africa/en/numerique/1205-2922-mobile-money-avec-194-8-millions-de-revenus-en-2025-airtel-money-talonne-m-pesa-en-rdc)). Une billetterie qui accepte les trois opérateurs touche donc presque tout le public urbain.

### 3.2 Les clients visés

| Segment | Exemples | Ce qui compte pour eux |
| --- | --- | --- |
| Concerts et festivals | artistes de rumba et ndombolo, festivals de quartier, grandes scènes | lutte contre la fraude, vente en ligne avant le jour J, contrôle rapide de milliers d'entrées |
| Conférences et formations | forums, salons, masterclass, événements d'entreprise | inscription nominative, badges, liste des participants |
| Sport | matchs de championnat, galas de boxe, tournois | plusieurs portes, revendeurs, affluence au dernier moment |
| Soirées, galas, églises, universités | dîners de gala, concerts de louange, fêtes de fin d'année | simplicité, prix bas, paiement en francs congolais |

### 3.3 La concurrence

Plusieurs billetteries en ligne existent déjà en RDC ; aucune ne met en avant, à la fois, la vente au guichet, les plages de revendeurs et le contrôle hors ligne.

| Acteur | Ce qu'il propose | Prix affiché |
| --- | --- | --- |
| [Événements RDC](https://www.evenementsrdc.com/) | billets QR nominatifs, Mobile Money et Visa, marketing digital | 10 % (événement standard), 15 % (concerts en partenariat), 30 % (offre complète avec salle et contrôle d'accès) |
| [Passora](https://passora.biz/) | billets QR envoyés par WhatsApp, 7 pays dont la RDC | 8 % frais de paiement inclus ; versement 72 h après paiement |
| [BissoEvent](https://www.bisso-event.com/download) | billetterie Kinshasa et Brazzaville, Orange Money et Airtel Money | non publié |
| [Somba Ticket](https://sombaticket.com/events/all-kin-festival-1783087572053) | billets en ligne pour des festivals à Kinshasa | non publié |

**Ce qui différencie Ticket Nde Biso** : le même système sert au guichet, chez les revendeurs (plages numérotées) et en ligne ; le contrôle continue sans réseau ; l'organisateur suit tout en direct ; et la plateforme peut être hébergée localement, sur votre propre serveur ou NAS, avec vos propres données.

## 4. Modèle économique

Ticket Nde Biso gagne une **commission sur chaque billet vendu**, déjà calculée par l'application selon la formule attribuée à l'organisateur (réglable aussi événement par événement), complétée par des **services facturés par événement**.

### 4.1 Grille de prix proposée

Cette grille est celle de la page publique « Tarifs » et des formules de l'application : le business plan, le site et le contrat disent la même chose.

| Formule | Pour qui | Ce qui est inclus | Commission |
| --- | --- | --- | --- |
| Billetterie en ligne | conférences, formations, soirées | page dédiée, paiement Mobile Money, billets QR nominatifs | **8 %** |
| Concerts | concerts et festivals ; l'organisateur fixe ses places | vente en ligne, guichet et revendeurs, contrôle aux portes | **12 %** |
| Concerts Pro | grands concerts, stades | formule complète : salle et en ligne, comptes, contrôle d'accès avec l'application, reversements | **22 %** |
| Partenaire Bronze / Argent / Or | organisations signées sous l'accord de partenariat (3, 8 ou 15 événements par an au moins) | les mêmes services | **8 % / 7 % / 5 %** |
| Taux négocié | plus de 2 000 billets prévus | saisi par l'administrateur pour cet événement | à partir de 7 % |
| Événement gratuit | cultes, portes ouvertes | billets QR et contrôle | 0,30 $ par billet émis, facturé après l'événement |
| Minimum par événement | tous | — | 50 $ |

### 4.2 Services complémentaires

| Service | Prix indicatif |
| --- | --- |
| Kit portique : 2 téléphones Android configurés + 1 agent formé, par porte et par soirée | 100 $ |
| Impression des planches de billets (plages revendeurs) | au coût + 20 % |
| Mise en avant sur la page d'accueil de la billetterie, 7 jours | 50 $ |
| Plateforme en marque blanche (nom, logo, hébergement dédié) pour un grand organisateur ou une salle | 1 500 $ d'installation + 150 $ par mois |

### 4.3 Ce que rapporte un billet

Les frais de paiement FlexPay, à confirmer dans votre contrat marchand, sont estimés ici à 3 % du prix du billet. La vérification d'un nouveau compte client coûte un à deux SMS, soit environ 0,10 à 0,25 $ selon le fournisseur ([tarifs SMS vers la RDC](https://sent.dm/resources/dr-congo-sms-pricing)), une seule fois par client.

| Billet à 15 $ vendu en ligne | Billetterie en ligne (8 %) | Concerts (12 %) | Concerts Pro (22 %) | Partenaire Or (5 %) |
| --- | --- | --- | --- | --- |
| Commission | 1,20 $ | 1,80 $ | 3,30 $ | 0,75 $ |
| Frais de paiement (3 %) | − 0,45 $ | − 0,45 $ | − 0,45 $ | − 0,45 $ |
| **Marge par billet** | **0,75 $** | **1,35 $** | **2,85 $** | **0,30 $** |

La formule Partenaire Or ne laisse presque rien sur la vente en ligne : elle se justifie par le volume et par la vente au guichet, sans frais de paiement. Un client qui achète deux billets ou plus rembourse son SMS de vérification dès son premier achat.

Vendu au guichet par l'organisateur, le même billet ne coûte aucun frais de paiement à Ticket Nde Biso : la commission est entièrement une marge, mais elle doit être facturée (ou déduite des reversements en ligne), car l'argent est dans la caisse de l'organisateur.

> Le taux de 8 % en ligne est le plancher : en dessous, les frais de paiement mangent la marge (0,75 $ restent sur un billet de 15 $). Il place Ticket Nde Biso au niveau de Passora (8 %) et sous Événements RDC (10 %). Réservez le taux Or (5 %) aux partenaires dont l'essentiel des ventes passe par le guichet. Les concurrents affichent entre 8 % et 15 % (section 3.3), et jusqu'à 30 % avec salle et contrôle d'accès. Le niveau Partenaire Bronze (8 %) n'est plus une réduction sur la formule en ligne : il ne baisse que le taux Concerts.

### 4.4 Encaissements et reversements : Mobile Money uniquement

Ticket Nde Biso n'utilise aucun compte bancaire. Les clients paient par Mobile Money, les commissions sont prélevées et les reversements aux organisateurs sont envoyés par Mobile Money.

- **Trois comptes à configurer** à l'installation, par le Chef d'entreprise ou l'Admin financier : M-Pesa, Orange Money et Airtel Money, chacun avec son numéro et le nom de son titulaire (Afrimoney n'est plus un compte de l'entreprise depuis la 3.10.92).
- **Deux rôles** parmi ces trois comptes : un compte reçoit les achats en ligne (celui déclaré chez FlexPay), un autre reçoit les commissions de Ticket Nde Biso. Le troisième sert de relais si un opérateur est indisponible ou atteint ses plafonds.
- **Tant que les trois comptes ne sont pas configurés**, aucun versement n'est possible. Chaque configuration ou modification est inscrite au journal.
- **Organisateurs** : ils indiquent un compte Mobile Money pour être reversés ; un compte bancaire n'est plus accepté. L'Admin financier vérifie ce compte avant le premier reversement.
- **Frais** : les frais de transfert de chaque opérateur ne sont pas encore chiffrés dans ce plan. Ils sont à confirmer et à ajouter aux frais de paiement de 3 % (section 4.3).

### 4.5 Les invitations numériques : économie unitaire

Depuis la 3.10.92, une invitation coûte **0,60 $** à l'hôte, et la **publication de l'événement 3 $**, une seule fois (réglables par l'administrateur : 0,05 à 50 $ et 0 à 50 $). L'hôte voit un aperçu et un contrôle de fiabilité avant de payer ; une invitation payée n'est pas remboursée. Cet argent est une recette de Ticket Nde Biso : aucun reversement.

Exemple : un mariage de 80 invités. Hypothèses à confirmer : frais de paiement 3 % ; 2 SMS par invité (invitation et rappel) à 0,10 $ pièce, dans la fourchette des tarifs SMS vers la RDC.

| Poste | Un événement d'hôte (80 invitations) |
| --- | --- |
| Publication de l'événement | 3,00 $ |
| 80 invitations × 0,60 $ | 48,00 $ |
| **Payé par l'hôte** | **51,00 $** |
| Frais de paiement (3 %) | − 1,53 $ |
| SMS (80 × 2 × 0,10 $) | − 16,00 $ |
| **Marge** | **33,47 $ (66 %)** |

Si le fournisseur SMS facture 0,05 $, la marge monte à 41,47 $ ; à 0,15 $, elle tombe à 25,47 $. **Le coût des SMS est donc le chiffre à mesurer en premier** : il décide si le prix de 0,60 $ est assez haut.

Ordre de grandeur (hypothèse non mesurée, hors projections de base) :

| Événements d'hôtes par mois | Marge mensuelle | Part des coûts fixes de l'an 1 (3 167 $) |
| --- | --- | --- |
| 20 | environ 670 $ | 21 % |
| 50 | environ 1 670 $ | 53 % |
| 100 | environ 3 350 $ | 106 % |

Un événement d'hôte rapporte environ douze fois moins qu'un événement de billetterie (400 $ en moyenne, section 7.2) : c'est un produit de **volume**, qui ne vaut que s'il est vendu sans effort commercial, par le bouche-à-oreille et par WhatsApp. Il apporte aussi du public à la billetterie et fait connaître la marque.

## 5. Stratégie commerciale

La croissance viendra des organisateurs, pas du public : un organisateur satisfait amène des milliers d'acheteurs à chaque événement. L'effort commercial porte donc d'abord sur 5 organisateurs de référence.

### 5.1 Les trois premiers mois : prouver sur le terrain

1. **Choisir 5 organisateurs de référence** : un concert, une conférence, un club sportif, une église ou une université, une salle de spectacle.
2. **Offrir le premier événement** à chacun (commission ramenée à 5 %, kit portique offert) en échange d'un témoignage et d'un bilan chiffré : billets vendus, faux billets bloqués, temps d'attente.
3. **Être présent le soir de l'événement** : former les agents une heure avant l'ouverture, rester aux portes, régler les problèmes sur place.
4. **Publier le bilan** après chaque événement (avec l'accord de l'organisateur) : « 3 200 entrées, 0 doublon accepté, 41 tentatives bloquées » est l'argument commercial le plus fort.

### 5.2 Les partenariats qui ouvrent des portes

| Partenaire | Ce qu'il apporte | Ce que Ticket Nde Biso offre |
| --- | --- | --- |
| Salles et stades | tous les événements qu'ils accueillent | billetterie par défaut de la salle, commission réduite, tableau de bord |
| Opérateurs Mobile Money (via FlexPay) | visibilité auprès de leurs clients, promotions | volume de paiements |
| Médias, radios, influenceurs | annonces des événements | codes promo à leur nom, part des ventes générées |
| Revendeurs de quartier | ventes au comptant là où le public paie en espèces | plages de billets numérotés, commission de revente |

Le modèle d'**accord de partenariat** fourni avec ce plan sert de base à ces relations.

### 5.3 Marketing

- **WhatsApp d'abord** : chaque billet envoyé par WhatsApp porte le nom Ticket Nde Biso et le lien de la billetterie ; c'est le canal le plus utilisé à Kinshasa.
- **Codes promo** par média ou influenceur (« RADIO10 »), suivis dans l'application, pour mesurer qui vend vraiment.
- **Facebook, Instagram et TikTok** : vidéos courtes des entrées fluides et des faux billets refusés le soir des événements.
- **Démonstrations** chez les organisateurs avec l'installation de démonstration (achat en direct sur leur téléphone, scan au portique).

## 6. Opérations, équipe et coûts fixes

La première année tourne avec une équipe de quatre personnes et environ **3 170 $ de coûts fixes par mois**. La technologie est déjà construite : l'argent va au terrain et à la vente.

### 6.1 Équipe de départ

| Rôle | Missions | Coût mensuel (an 1) |
| --- | --- | --- |
| Directeur (fondateur) | stratégie, grands comptes, partenariats, finances | rémunéré sur les bénéfices la 1re année |
| Responsable commercial | prospection des organisateurs, démonstrations, suivi des contrats | 700 $ |
| Technicien support et terrain | hébergement, sauvegardes, formation et présence aux portiques | 800 $ |
| Community manager (mi-temps) | réseaux sociaux, WhatsApp, bilans d'événements | 400 $ |
| Agents de portique | contrôle le soir des événements | à la tâche, payés sur le kit portique facturé |

### 6.2 Coûts fixes mensuels (an 1)

| Poste | Par mois |
| --- | --- |
| Salaires (commercial, technicien, community manager) | 1 900 $ |
| Marketing (publicités, impressions, événements de démonstration) | 600 $ |
| Administration, comptabilité, juridique, téléphone | 300 $ |
| Hébergement et Internet (serveur ou NAS, nom de domaine, connexion) | 150 $ |
| SMS de vérification et messagerie d'envoi (environ 600 nouveaux comptes par mois en fin d'année 1) | inclus dans les imprévus, environ 100 $ |
| Imprévus | 217 $ |
| **Total** | **3 167 $ (9 500 $ par trimestre)** |

En année 2, un deuxième commercial et un second technicien portent les coûts à 13 000 $ par trimestre ; en année 3, l'ouverture d'une antenne à Lubumbashi les porte à 16 500 $. **Ces embauches ne se déclenchent qu'une fois le jalon atteint** : 20 événements par trimestre pour l'année 2, 40 pour l'antenne de Lubumbashi. C'est ce qui protège la trésorerie si les ventes démarrent plus lentement (section 7.3).

### 6.3 Investissement de départ (environ 5 000 $)

- 6 téléphones Android pour les kits portique : environ 900 $.
- Serveur : NAS Synology avec disques, ou serveur VPS payé un an d'avance : environ 1 500 $.
- Création de la société (RCCM), dépôt de la marque, modèles de contrats relus par un avocat : environ 1 000 $.
- Lancement (visuels, première campagne, événement de présentation) : environ 1 600 $.

### 6.4 Cadre légal à mettre en place

- Société commerciale immatriculée au RCCM (SARL ou SAS selon le droit OHADA), avec numéro d'identification nationale et numéro fiscal.
- Contrat marchand FlexPay au nom de la société, et trois comptes Mobile Money professionnels (M-Pesa, Orange Money, Airtel Money) pour encaisser et reverser, sans compte bancaire (section 4.4).
- Compte d'envoi de SMS (Africa's Talking ou agrégateur Orange, Vodacom, Airtel) avec nom d'expéditeur « TNB » validé, et adresse e-mail d'envoi sur votre nom de domaine.
- Contrat de prestation signé avec chaque organisateur (modèle fourni) et conditions générales de vente affichées sur la billetterie.
- Protection des données des clients (téléphones, noms) : faites vérifier par un avocat vos obligations au titre du Code du numérique de la RDC.

## 7. Prévisions financières sur 3 ans

Avec les hypothèses ci-dessous, Ticket Nde Biso couvre ses coûts fixes dès le 7e trimestre et rembourse son démarrage au 12e : le besoin de financement est d'environ **30 000 $** (point bas de trésorerie d'environ 25 400 $, plus une marge de sécurité). Pour couvrir aussi un démarrage plus lent, prévoyez **40 000 $** (section 7.3). Avant la baisse des taux, ces chiffres étaient de 20 000 $ et 30 000 $ : la baisse de la commission moyenne (de 7 % à 5 %) coûte environ 10 000 $ de financement supplémentaire.

![Les recettes couvrent les coûts fixes dès le 7e trimestre](images/previsions-trimestrielles.png)

### 7.1 Hypothèses

| Hypothèse | Valeur retenue |
| --- | --- |
| Billets vendus par événement | 500 en moyenne |
| Prix moyen d'un billet | 12 $ |
| Commission nette moyenne (mélange des formules 8 à 22 %, tarifs partenaires, après frais de paiement) | 5 % (7 % avant la baisse des taux ; prudent : la grille donne plus, mais les premiers clients auront des remises) |
| Services facturés par événement (kit portique, promotion) | 100 $ |
| Événements par trimestre | de 6 au 1er trimestre à 68 au 12e (environ +6 par trimestre) |
| Investissement de départ | 5 000 $ |

### 7.2 Résultat par année (scénario de base)

| Année | Événements | Billets | Chiffre d'affaires | Coûts fixes | Résultat d'exploitation |
| --- | --- | --- | --- | --- | --- |
| 1 | 51 | 25 500 | 20 400 $ | 38 000 $ | − 17 600 $ |
| 2 | 140 | 70 000 | 56 000 $ | 52 000 $ | + 4 000 $ |
| 3 | 236 | 118 000 | 94 400 $ | 66 000 $ | + 28 400 $ |

Le chiffre qui compte le plus est le **nombre d'événements par trimestre**. Chaque événement rapporte en moyenne 400 $ (500 billets × 12 $ × 5 %, plus 100 $ de services). Il en faut donc **24 par trimestre** pour couvrir les coûts fixes de l'année 1, 33 en année 2 et 42 en année 3 (contre 19, 25 et 32 avec une commission moyenne de 7 %).

### 7.3 Trois scénarios et besoin de financement

Le scénario prudent montre pourquoi les embauches doivent suivre les jalons : avec 350 billets par événement et une croissance plus lente, maintenir les recrutements prévus laisserait la trésorerie négative pendant les trois ans (environ − 64 300 $ au 12e trimestre). En gelant les coûts au niveau de l'année 1, les recettes couvrent les coûts fixes dès le 8e trimestre, le point bas est de 36 800 $ et la trésorerie reste encore négative au 12e trimestre (− 22 300 $) : avec les nouveaux taux, ce scénario ne se rembourse pas en trois ans.

![Trésorerie cumulée : scénario de base et scénario prudent](images/scenarios-tresorerie.png)

| Scénario | Hypothèses | Recette par événement | Coûts fixes couverts dès | Point bas de trésorerie | Trésorerie positive dès | Résultat année 3 |
| --- | --- | --- | --- | --- | --- | --- |
| Prudent | 350 billets, 4 événements au 1er trimestre puis +4 par trimestre, embauches gelées | 310 $ | T8 | − 36 780 $ | pas avant le T12 (− 22 280 $ au T12) | + 14 080 $ |
| Base | 500 billets, de 6 à 68 événements par trimestre | 400 $ | T7 | − 25 400 $ | T12 | + 28 400 $ |
| Ambitieux | 700 billets, commission nette 6 %, 8 événements au 1er trimestre puis +7 | 604 $ | T3 | − 10 110 $ | T4 | + 113 990 $ |

**Utilisation des 40 000 $ demandés**

| Poste | Montant |
| --- | --- |
| Investissement de départ (téléphones, serveur, société et contrats, lancement : section 6.3) | 5 000 $ |
| Pertes d'exploitation jusqu'au point bas (scénario prudent) | 31 800 $ |
| Réserve (fonds de roulement des reversements, imprévus) | 3 200 $ |
| **Total** | **40 000 $** |

Une solution souple : 30 000 $ en fonds propres au départ (ce qui couvre le scénario de base), et une ligne de 10 000 $ mobilisable seulement si, au 4e trimestre, l'activité suit le scénario prudent.

**Pour réduire ce besoin sans remonter les taux publics** : offrir la baisse seulement aux organisateurs qui la méritent (premier événement, gros volume), facturer le kit portique à 100 $ sans le brader, et vendre davantage de services complémentaires (section 4.2). Chaque point de commission moyenne gagné vaut environ 60 $ par événement de 500 billets à 12 $.

## 8. Risques et parades

Le risque principal n'est pas technique : c'est un échec visible le soir d'un grand événement. Chaque parade ci-dessous vise à l'éviter.

| Risque | Conséquence | Parade |
| --- | --- | --- |
| Panne de réseau ou d'électricité le soir de l'événement | file d'attente, public mécontent | contrôle hors ligne sur Android ; téléphones chargés et batteries externes ; test des portes une heure avant |
| Panne du serveur | ventes en ligne arrêtées | hébergement professionnel (VPS ou NAS sur onduleur), sauvegardes automatiques, procédure de restauration testée |
| Organisateurs qui gardent l'argent du guichet sans payer la commission | perte de revenus | contrat signé, commission déduite des reversements en ligne, acompte pour les grands événements |
| Concurrents moins chers | pression sur les prix | se différencier par le guichet, les plages, le hors ligne et la présence terrain ; tarifs partenaires plutôt que baisse générale |
| Annulation ou report d'un événement | remboursements, image | règles d'annulation dans le contrat ; reversements après l'événement, pas avant |
| Frais Mobile Money élevés ou modifiés | marge réduite | négocier avec FlexPay à partir du volume ; ne pas descendre sous 8 % en ligne |
| Fuite de données des clients | perte de confiance, risque juridique | double authentification obligatoire, accès limité par rôle, serveur à jour, aucune revente de données |
| SMS de vérification qui n'arrivent pas | inscriptions bloquées, clients perdus | deux fournisseurs possibles (Africa's Talking ou agrégateur local par adresse web) ; vérification manuelle par l'administrateur après appel |
| Dépendance à FlexPay | ventes en ligne arrêtées si FlexPay est en panne | guichet et plages revendeurs toujours disponibles ; le connecteur de paiement est séparé et peut accueillir un second prestataire |
| Code et modèles de contrat visibles sur GitHub | copie de la plateforme, contrats lus avant signature | passer le dépôt en privé avant le lancement ; la 3.10.92 refuse déjà les robots d'IA, les aspirateurs de sites et l'intégration par des sites tiers, et ne publie aucun fichier de correspondance du code (un navigateur reçoit toujours le code de l'interface : la vraie protection est côté serveur) |
| Coût des SMS d'invitation plus élevé que prévu | marge des invitations réduite (section 4.5) | mesurer pendant le pilote ; deux fournisseurs possibles ; ajuster le prix de l'invitation (réglage de l'administrateur) |
| Dépendance au fondateur | blocage si absence | documentation complète (guide utilisateur illustré, guide de déploiement, procédures de secours), deuxième administrateur formé dès l'année 1 |

## 9. Plan d'action des 12 premiers mois

Le plan avance par preuves : on ne passe à la phase suivante qu'une fois le jalon atteint.

![Plan d'action des 12 premiers mois](images/plan-12-mois.png)

| Phase | Actions clés | Jalon de sortie |
| --- | --- | --- |
| Lancement (M1–M2) | immatriculer la société, signer FlexPay et le fournisseur SMS, installer le site sur le NAS, faire relire les contrats, passer le dépôt en privé | site en ligne : paiement réel de 1 $ et SMS de vérification testés |
| Preuve sur le terrain (M2–M4) | 5 organisateurs pilotes, présence aux portes, bilans chiffrés | premier bilan public (M3) |
| Croissance à Kinshasa (M4–M9) | accords avec 2 salles et 3 médias, réseau de revendeurs, campagne WhatsApp et réseaux sociaux | 20 événements par trimestre (M6) |
| Deuxième ville (M9–M12) | partenaire local à Lubumbashi, recrutement d'un relais terrain, premiers événements | 50 événements cumulés et première vente à Lubumbashi (M12) |

## 10. Indicateurs à suivre chaque mois

Huit chiffres suffisent pour piloter ; la plupart se lisent directement dans le **Tableau de bord** et l'onglet **Ventes en ligne** de l'application.

| Indicateur | Où le lire | Objectif an 1 |
| --- | --- | --- |
| Événements réalisés | Tableau de bord, liste des événements | 24 par trimestre à partir du 7e trimestre (seuil de rentabilité) |
| Billets vendus et part vendue en ligne | Tableau de bord, « Ventes par canal » | 25 000 billets ; 30 % en ligne |
| Commission encaissée | Rentabilité, Reversements | couvrir les 3 167 $ de coûts fixes mensuels |
| Taux de remplissage moyen | Tableau de bord, « Remplissage » | au moins 60 % |
| Doublons et faux billets bloqués | Journal des scans | 100 % bloqués, aucun doublon accepté |
| Organisateurs qui reviennent | liste des événements par organisateur | 70 % refont un événement dans les 6 mois |
| Invitations vendues et événements d'hôtes publiés | Revenus invitations (par événement et par créateur) | à mesurer au pilote ; marge visée : 25 $ par événement de 80 invitations |
| Inscriptions vérifiées | Administration → Clients et Organisateurs (étiquettes « vérifié ») | au moins 90 % des comptes créés vérifiés dans l'heure ; sinon, contrôler le fournisseur SMS |

Une fois par trimestre, comparez ces chiffres aux hypothèses de la section 7 et mettez à jour les prévisions.

## Sources

- [Macrotrends — Kinshasa Metro Area Population](https://www.macrotrends.net/global-metrics/cities/20853/kinshasa/population) (population 2024)
- [Bankable — Mobile Money en RDC, revenus et abonnés actifs 2025, d'après l'ARPTC](https://bankable.africa/en/numerique/1205-2922-mobile-money-avec-194-8-millions-de-revenus-en-2025-airtel-money-talonne-m-pesa-en-rdc)
- [sent.dm — tarifs des SMS vers la RDC](https://sent.dm/resources/dr-congo-sms-pricing) (prix par SMS des principaux fournisseurs, page de mai 2025)
- [Événements RDC](https://www.evenementsrdc.com/), [Passora](https://passora.biz/), [BissoEvent](https://www.bisso-event.com/download), [Somba Ticket](https://sombaticket.com/events/all-kin-festival-1783087572053) (offres et prix affichés, consultés le 9 octobre 2026)
