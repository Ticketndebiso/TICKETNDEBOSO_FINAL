# Ticket Nde Biso — Business plan

Chris Kamanda · 9 octobre 2026

## 1. Résumé

Ticket Nde Biso vise **236 événements et 118 000 billets par an en troisième année**, pour environ **123 000 $ de chiffre d'affaires et 57 000 $ de résultat d'exploitation**, avec un besoin de financement de départ d'environ **20 000 $**.

- **L'opportunité** : la RDC compte environ 34 millions de comptes Mobile Money actifs (M-Pesa, Airtel Money, Orange Money, fin 2025), mais la plupart des billets d'événements se vendent encore en espèces, sur papier facile à copier.
- **L'offre** : une billetterie complète, déjà construite et prête à héberger, qui vend au guichet et en ligne, émet des billets à QR code signé et les contrôle au portique, même sans réseau, avec un tableau de bord en direct pour l'organisateur.
- **Le revenu** : une commission sur les billets vendus (10 % en ligne, frais de paiement inclus), plus des services facturés par événement (contrôle d'accès, matériel, promotion).
- **La rentabilité** : les recettes couvrent les coûts fixes dès le 4e trimestre, et la trésorerie redevient positive au 8e trimestre (section 7).
- **La priorité des 12 premiers mois** : signer 5 organisateurs de référence à Kinshasa, réussir 50 événements sans incident de fraude, puis étendre à Lubumbashi et Goma.

> Les montants de ce plan sont des hypothèses de travail, à remplacer par vos propres chiffres (prix moyen des billets, taille des événements, salaires) avant de le présenter à un banquier ou un investisseur.

## 2. Le problème et la solution

Les organisateurs perdent de l'argent à trois endroits : les faux billets, l'argent liquide qui disparaît entre le guichet et la caisse, et les files d'attente qui découragent le public. Ticket Nde Biso répond à chacun.

| Problème vécu par l'organisateur | Ce que fait Ticket Nde Biso |
| --- | --- |
| Billets papier photocopiés ou falsifiés | QR code signé par le serveur : un billet ne peut entrer qu'une seule fois, même avec plusieurs portes et plusieurs agents |
| Argent liquide difficile à contrôler | chaque vente est enregistrée avec le vendeur, le moyen de paiement et l'heure ; paiement en ligne par Mobile Money et carte |
| Ventes limitées aux points physiques | billetterie en ligne 24 h/24 sur téléphone, billets envoyés par WhatsApp |
| Aucune visibilité avant le jour J | tableau de bord en direct : recettes par jour, remplissage, entrées par heure |
| Réseau instable le soir de l'événement | contrôle hors ligne sur l'application Android, synchronisé au retour du réseau |
| Revendeurs et lots papier | plages de billets numérotés, suivies une par une jusqu'à l'entrée |

Pour le public, l'achat se fait en quelques minutes sur téléphone, sans se déplacer, avec le moyen de paiement qu'il utilise déjà.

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

Ticket Nde Biso gagne une **commission sur chaque billet vendu**, déjà calculée par l'application (10 % par défaut, réglable événement par événement), complétée par des **services facturés par événement**.

### 4.1 Grille de prix proposée

| Offre | Pour qui | Prix |
| --- | --- | --- |
| Standard | tout événement payant | 10 % du prix de chaque billet vendu (en ligne, au guichet ou par plage), frais Mobile Money et carte inclus |
| Grand événement | plus de 2 000 billets prévus | 7 % négocié (taux négocié dans l'application) |
| Partenaire | organisations signées sous l'accord de partenariat | 5 à 8 % selon le niveau (Bronze, Argent, Or) |
| Événement gratuit | conférences, cultes, portes ouvertes | 0,30 $ par billet émis, facturé après l'événement |
| Minimum par événement | tous | 50 $ |

### 4.2 Services complémentaires

| Service | Prix indicatif |
| --- | --- |
| Kit portique : 2 téléphones Android configurés + 1 agent formé, par porte et par soirée | 100 $ |
| Impression des planches de billets (plages revendeurs) | au coût + 20 % |
| Mise en avant sur la page d'accueil de la billetterie, 7 jours | 50 $ |
| Plateforme en marque blanche (nom, logo, hébergement dédié) pour un grand organisateur ou une salle | 1 500 $ d'installation + 150 $ par mois |

### 4.3 Ce que rapporte un billet

Pour un billet à 15 $ vendu en ligne : la commission est de 1,50 $. Les frais de paiement FlexPay, à confirmer dans votre contrat marchand, sont estimés ici à 3 %, soit 0,45 $. Il reste environ **1,05 $ de marge par billet** pour couvrir l'hébergement, l'équipe et le marketing.

Vendu au guichet par l'organisateur, le même billet ne coûte aucun frais de paiement à Ticket Nde Biso : la commission est entièrement une marge, mais elle doit être facturée (ou déduite des reversements en ligne), car l'argent est dans la caisse de l'organisateur.

> Ne descendez pas sous 8 % sur la vente en ligne : en dessous, les frais de paiement mangent la marge. Les concurrents affichent entre 8 % et 15 % (section 3.3).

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
| Imprévus | 217 $ |
| **Total** | **3 167 $ (9 500 $ par trimestre)** |

En année 2, un deuxième commercial et un second technicien portent les coûts à 13 000 $ par trimestre ; en année 3, l'ouverture d'une antenne à Lubumbashi les porte à 16 500 $.

### 6.3 Investissement de départ (environ 5 000 $)

- 6 téléphones Android pour les kits portique : environ 900 $.
- Serveur : NAS Synology avec disques, ou serveur VPS payé un an d'avance : environ 1 500 $.
- Création de la société (RCCM), dépôt de la marque, modèles de contrats relus par un avocat : environ 1 000 $.
- Lancement (visuels, première campagne, événement de présentation) : environ 1 600 $.

### 6.4 Cadre légal à mettre en place

- Société commerciale immatriculée au RCCM (SARL ou SAS selon le droit OHADA), avec numéro d'identification nationale et numéro fiscal.
- Contrat marchand FlexPay au nom de la société, compte bancaire professionnel pour les reversements.
- Contrat de prestation signé avec chaque organisateur (modèle fourni) et conditions générales de vente affichées sur la billetterie.
- Protection des données des clients (téléphones, noms) : faites vérifier par un avocat vos obligations au titre du Code du numérique de la RDC.

## 7. Prévisions financières sur 3 ans

Avec les hypothèses ci-dessous, Ticket Nde Biso couvre ses coûts fixes dès le 4e trimestre et rembourse son démarrage au 8e : le besoin de financement est d'environ **20 000 $** (point bas de trésorerie d'environ 17 400 $, plus une marge de sécurité).

![Les recettes couvrent les coûts fixes dès le 4e trimestre](images/previsions-trimestrielles.png)

### Hypothèses

| Hypothèse | Valeur retenue |
| --- | --- |
| Billets vendus par événement | 500 en moyenne |
| Prix moyen d'un billet | 12 $ |
| Commission nette moyenne (mélange en ligne, guichet, tarifs partenaires, après frais de paiement) | 7 % |
| Services facturés par événement (kit portique, promotion) | 100 $ |
| Événements par trimestre | de 6 au 1er trimestre à 68 au 12e (environ +6 par trimestre) |
| Investissement de départ | 5 000 $ |

### Résultat par année

| Année | Événements | Billets | Chiffre d'affaires | Coûts fixes | Résultat d'exploitation |
| --- | --- | --- | --- | --- | --- |
| 1 | 51 | 25 500 | 26 520 $ | 38 000 $ | − 11 480 $ |
| 2 | 140 | 70 000 | 72 800 $ | 52 000 $ | + 20 800 $ |
| 3 | 236 | 118 000 | 122 720 $ | 66 000 $ | + 56 720 $ |

Le chiffre qui compte le plus est le **nombre d'événements par trimestre** : avec 20 événements par trimestre, l'activité se finance seule. Si le prix moyen des billets ou leur nombre est plus bas que prévu, il faut plus d'événements pour le même résultat ; mettez à jour ce tableau avec vos premiers événements réels.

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
| Dépendance au fondateur | blocage si absence | documentation complète (manuels fournis), deuxième administrateur formé dès l'année 1 |

## 9. Plan d'action des 12 premiers mois

Le plan avance par preuves : on ne passe à la phase suivante qu'une fois le jalon atteint.

![Plan d'action des 12 premiers mois](images/plan-12-mois.png)

| Phase | Actions clés | Jalon de sortie |
| --- | --- | --- |
| Lancement (M1–M2) | immatriculer la société, signer le contrat marchand FlexPay, mettre le site en ligne, faire relire les contrats | site en ligne avec paiement réel testé |
| Preuve sur le terrain (M2–M4) | 5 organisateurs pilotes, présence aux portes, bilans chiffrés | premier bilan public (M3) |
| Croissance à Kinshasa (M4–M9) | accords avec 2 salles et 3 médias, réseau de revendeurs, campagne WhatsApp et réseaux sociaux | 20 événements par trimestre (M6) |
| Deuxième ville (M9–M12) | partenaire local à Lubumbashi, recrutement d'un relais terrain, premiers événements | 50 événements cumulés et première vente à Lubumbashi (M12) |

## 10. Indicateurs à suivre chaque mois

Six chiffres suffisent pour piloter ; la plupart se lisent directement dans le **Tableau de bord** et l'onglet **Ventes en ligne** de l'application.

| Indicateur | Où le lire | Objectif an 1 |
| --- | --- | --- |
| Événements réalisés | Tableau de bord, liste des événements | 20 par trimestre à partir du 4e trimestre |
| Billets vendus et part vendue en ligne | Tableau de bord, « Ventes par canal » | 25 000 billets ; 30 % en ligne |
| Commission encaissée | Rentabilité, Reversements | couvrir les 3 167 $ de coûts fixes mensuels |
| Taux de remplissage moyen | Tableau de bord, « Remplissage » | au moins 60 % |
| Doublons et faux billets bloqués | Journal des scans | 100 % bloqués, aucun doublon accepté |
| Organisateurs qui reviennent | liste des événements par organisateur | 70 % refont un événement dans les 6 mois |

Une fois par trimestre, comparez ces chiffres aux hypothèses de la section 7 et mettez à jour les prévisions.

## Sources

- [Macrotrends — Kinshasa Metro Area Population](https://www.macrotrends.net/global-metrics/cities/20853/kinshasa/population) (population 2024)
- [Bankable — Mobile Money en RDC, revenus et abonnés actifs 2025, d'après l'ARPTC](https://bankable.africa/en/numerique/1205-2922-mobile-money-avec-194-8-millions-de-revenus-en-2025-airtel-money-talonne-m-pesa-en-rdc)
- [Événements RDC](https://www.evenementsrdc.com/), [Passora](https://passora.biz/), [BissoEvent](https://www.bisso-event.com/download), [Somba Ticket](https://sombaticket.com/events/all-kin-festival-1783087572053) (offres et prix affichés, consultés le 9 octobre 2026)
