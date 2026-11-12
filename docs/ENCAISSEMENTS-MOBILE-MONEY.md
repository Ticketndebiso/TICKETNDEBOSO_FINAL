# Encaisser par Mobile Money : choix, normes et contrôles

Version 3.0.0 · 9 novembre 2026

Ticket Nde Biso encaisse **uniquement par Mobile Money**, par l'intermédiaire d'un agrégateur agréé (FlexPay). Ce document dit pourquoi c'est le bon choix pour la RDC, ce que l'application contrôle déjà, ce qui reste à obtenir de l'agrégateur, et ce que vous devez faire chaque jour.

## 1. Le modèle recommandé

| Élément | Choix | Pourquoi |
| --- | --- | --- |
| Moyen de paiement du client | Mobile Money (M-Pesa, Orange Money, Airtel Money, Afrimoney) | Le client valide sur son téléphone avec son code secret : Ticket Nde Biso ne voit jamais ce code. |
| Intermédiaire | un agrégateur agréé (FlexPay) | Un seul contrat et une seule intégration couvrent les opérateurs. Faire quatre intégrations directes coûterait plus et multiplierait les points de rupture. |
| Carte bancaire | retirée en ligne depuis la 2.11.0 | Aucune donnée de carte ne passe par Ticket Nde Biso : la norme PCI DSS des cartes ne s'applique pas à votre plateforme en ligne. |
| Comptes de l'entreprise | trois comptes Mobile Money (M-Pesa, Orange Money, Airtel Money), un par opérateur | Un encaisse, un reçoit les commissions, le troisième sert de relais (plafonds journaliers, opérateur en panne). |
| Reversement à l'organisateur | Mobile Money, après clôture, quatre validations | Le compte bancaire n'est plus accepté : pas de frais ni de délai bancaires. |

Le circuit de l'argent : le client paie, l'agrégateur crédite le compte d'encaissement, la commission est transférée au compte des commissions, la part de l'organisateur lui est reversée après l'événement.

## 2. Ce que l'application contrôle déjà

1. **Aucun billet sur la foi d'un appel entrant.** La documentation publique de FlexPay ne décrit aucune signature des notifications (callback). Le serveur n'y croit donc jamais : il redemande l'état réel du paiement à FlexPay avant d'émettre les billets.
2. **La transaction doit être celle de la commande.** La référence renvoyée par FlexPay doit être identique à celle de la commande ; un faux numéro n'a aucun effet.
3. **Montant et devise vérifiés.** Un paiement reçu avec un autre montant ou une autre devise ne crée aucun billet : la commande passe « à rembourser ».
4. **Réservation de 15 minutes**, expiration automatique, puis vérification en tâche de fond (par roulement) des paiements dont le retour s'est perdu, pendant 24 heures. Un paiement tardif est repris pendant 7 jours sur demande du personnel.
5. **Jamais de survente** : si le dernier billet est pris pendant le paiement, la commande passe « à rembourser ».
6. **Billets et argent scellés** (signature d'intégrité) : une commande modifiée directement dans la base n'émet aucun billet.
7. **Reversement après clôture**, validé par quatre personnes ; transfert bloqué tant que les trois comptes Mobile Money ne sont pas configurés et que les espèces du guichet ne sont pas versées.
8. **Comptes de l'entreprise** (2.12.0) : numéros chiffrés en base, visibles seulement du Chef d'entreprise et de l'Admin financier ; toute modification doit être **confirmée par l'autre des deux** ; chaque étape est au journal.
9. **Rapprochement** (2.12.0) : export CSV des paiements réels d'une période (onglet Finance), à comparer au relevé FlexPay.
10. **Plafond propre aux notifications FlexPay** (2.12.0) : un pic de ventes ne les bloque pas.
11. **Jeton par commande sur les notifications** (2.12.0) et **taux de change bornés** : un rappel falsifié ou une faute de frappe sur le taux ne peut ni déclencher de vérifications en masse ni produire un montant faux.

## 3. Normes et cadre de référence

| Référence | Ce qu'elle apporte | Où vous en êtes |
| --- | --- | --- |
| OWASP ASVS (niveau 2) | liste de contrôles pour une application qui manipule de l'argent : sessions, droits, validation, journalisation | audits internes successifs, 5 revues + celle de la 2.12.0 ; un audit externe reste à faire |
| OWASP API Security Top 10 | autorisations par objet, abus de flux, mauvaise configuration | contrôles d'accès par rôle testés (accès croisés), limites de débit |
| ISO/IEC 27001, annexe A | gestion des accès, cryptographie, journaux, sauvegardes, fournisseurs | chiffrement des données sensibles, journal d'audit, sauvegardes chiffrées ; politique écrite à compléter |
| PCI DSS | protection des données de carte | **hors périmètre** en ligne depuis le retrait de la carte ; reste un terminal TPE au guichet, sans saisie dans l'application (référence d'autorisation seulement) |
| Cadre de la Banque centrale du Congo sur les prestataires de paiement et la monnaie électronique | agrément, fonds des clients, déclarations | **à faire confirmer par un avocat** : Ticket Nde Biso n'est ni banque ni émetteur de monnaie électronique et doit rester dans le rôle d'un vendeur de billets qui passe par un agrégateur agréé |
| Code du numérique de la RDC | protection des données personnelles | sections « Vie privée » du document de sécurité, conservation limitée |

## 4. À obtenir de FlexPay (clauses du contrat)

1. **Authentification des notifications** : une signature, ou la liste des adresses IP d'où partent les notifications. Si FlexPay fournit les adresses, filtrez-les sur le serveur frontal. La documentation publique n'en parle pas : posez la question par écrit.
2. **Règlement** : délai de crédit du compte d'encaissement, jours de non-règlement, plafonds par transaction et par jour de chaque opérateur.
3. **Frais** : frais de paiement (estimés à 3 % dans le plan d'affaires) et frais de chaque transfert vers un autre compte Mobile Money. À chiffrer avant de figer les taux.
4. **Règlement direct à l'organisateur** : demandez si l'agrégateur peut verser lui-même la part de l'organisateur. C'est la solution qui évite le plus que Ticket Nde Biso détienne l'argent des organisateurs ; elle dépend de l'agrément de l'agrégateur.
5. **Remboursements** : FlexPay propose-t-il un remboursement par son interface ou son API ? Aujourd'hui, l'Admin financier rembourse à la main et saisit la référence.
6. **Litiges et incidents** : contact d'urgence, délai de réponse, journal des transactions téléchargeable.
7. **Jeton d'API** : rotation possible sans interruption ; jeton distinct entre test et production.
8. **Environnement de test** : un paiement réel de 1 $ avant l'ouverture au public (déjà prévu dans le plan d'affaires).

## 5. Routine de l'Admin financier

| Quand | Quoi |
| --- | --- |
| Chaque jour de vente | ouvrir Ventes en ligne : aucune commande « à rembourser » ni en attente depuis plus d'une heure |
| Chaque jour de gros événement | télécharger le rapprochement du jour et le comparer au relevé FlexPay ligne à ligne |
| Chaque semaine | rapprochement de la semaine ; comparer le solde attendu du compte d'encaissement à la réalité sur le téléphone |
| Chaque modification de compte | proposer, faire confirmer par le Chef d'entreprise, vérifier le message de succès |
| Chaque mois | contrôler les limites quotidiennes de chaque opérateur par rapport aux ventes prévues du mois |
| Chaque trimestre | changer le jeton FlexPay, relire les accès du personnel |

## 6. Limites connues

- Le rapprochement est un fichier à comparer : il n'y a pas encore d'import automatique du relevé FlexPay.
- Les remboursements sont manuels.
- Les quatre numéros de l'entreprise sont chiffrés par l'application avec la clé `TNB_DATA_KEY` ; cette clé ne doit jamais changer et doit exister en copie hors du serveur.
- Le pourcentage de frais de paiement et les plafonds par opérateur sont des hypothèses tant que le contrat FlexPay n'est pas signé.

## Du clic « Payer » au billet : comment la plateforme sait que l'argent est arrivé

1. Le client choisit ses billets et son numéro Mobile Money. La plateforme crée une **commande en attente** (aucun billet, places réservées 15 minutes) et envoie la demande à FlexPay avec la référence de la commande ; FlexPay répond par un **numéro de transaction**, enregistré sur la commande.
2. Le client valide sur son téléphone avec son code secret. L'opérateur (M-Pesa, Orange Money, Airtel Money, Afrimoney) débite le client et prévient FlexPay.
3. FlexPay renvoie un **signal** à la plateforme (adresse de retour portant le jeton propre à la commande). **Ce signal ne prouve rien à lui seul** : il sert seulement à dire « va vérifier ».
4. La plateforme **interroge FlexPay elle-même** (serveur à serveur) et exige que : la transaction porte la **référence de cette commande**, le **montant** soit au moins celui de la commande et la **devise** la même. Elle fait de même toutes les quelques secondes tant que le client attend, et par un balayage de fond si le signal s'est perdu.
5. Seulement alors la commande passe à « payée » et les **billets sont émis**, chacun lié à la commande (`orderId`) et à sa référence. La commande garde la date, le numéro de transaction et la mention « Confirmé par FlexPay ».
6. Le client voit sa **preuve de paiement** (date, numéro de transaction, référence) avec ses billets ; le rapprochement (onglet Finance) permet à l'Admin financier de comparer chaque ligne au relevé FlexPay.

Cas qui ne donnent **jamais** de billet : paiement refusé ou expiré ; signal falsifié ou sans le bon jeton ; client qui se déclare payé ; montant ou devise différents (la commande passe « à rembourser »). Vérifié par `server/tests/achat-mobile-money.test.mjs`.
