# Reversements : clôture, circuit de validation et comptes de l'entreprise (versions 2.6.0 à 2.8.0)

> **Depuis la version 2.8.0** (ce qui suit remplace les sections 1 à 6 là où elles diffèrent) :
>
> 1. **L'organisateur voit en direct** ce que Ticket Nde Biso lui doit, événement par événement.
> 2. **Pas de reversement avant la clôture** : après la date de l'événement, l'organisateur (l'auteur) clique
>    **« Signaler la fin de l'événement »** ; l'administrateur reçoit un e-mail et clique **« Déclarer
>    l'événement clos »** (onglet Finance). La vente et le portique sont fermés ; l'organisateur est prévenu.
> 3. **La demande est lancée** par l'organisateur / le partenaire, ou par l'**Admin financier pour son compte**.
>    Elle part toujours vers les coordonnées vérifiées de l'organisateur, qui reçoit un e-mail.
> 4. **Circuit, quatre personnes distinctes, dans cet ordre** :
>
> | Étape | Qui | Ce qu'il fait |
> |---|---|---|
> | 1 | Chef d'entreprise | confirme (ou refuse avec motif) |
> | 2 | Responsable commercial (région) | confirme (ou refuse) |
> | 3 | **Administrateur de la plateforme** | **validation finale** (ou refus) : aucun argent ne sort avant |
> | 4 | Admin financier | effectue le transfert et saisit sa référence |
>
> 5. **Celui qui lance ne paie pas** : une demande lancée par un Admin financier est payée par un **autre** Admin
>    financier. Avant de lancer une demande lui-même, il faut donc deux Admins financiers en service.
> 6. Un événement clos ne peut être rouvert que par l'administrateur, et pas s'il a un reversement en cours.
>
> Ces règles sont vérifiées à chaque version par `server/tests/validation-reversements.test.mjs`,
> `finalisation.test.mjs`, `audit-final.test.mjs` et `attaques.test.mjs`.

![Organisateur : un événement à venir (reversement après clôture) et un événement clos (bouton « Demander un reversement »)](images/v280/organisateur-cloture-sommes-dues.png)

![Administrateur, onglet Finance : « Déclarer l'événement clos » après la fin signalée, et « Validation finale » à l'étape 3](images/v280/admin-validation-finale-cloture.png)

![Admin financier : demande lancée par lui pour l'organisateur, payée par un autre Admin financier](images/v280/admin-financier-demande-lancee.png)

Captures réelles de la version 2.8.0 publiée, avec des données d'essai (noms, comptes et montants fictifs).


Depuis la version 2.6.0, l'argent qui sort de Ticket Nde Biso vers un organisateur ou un partenaire n'est payé
qu'après **trois validations, par trois personnes distinctes, dans cet ordre** :

| Étape | Qui | Ce qu'il fait |
|---|---|---|
| 1 | **Chef d'entreprise** | confirme la demande (ou la refuse avec un motif) |
| 2 | **Responsable commercial (région)** | confirme à son tour (ou refuse) |
| 3 | **Admin financier** | effectue le transfert depuis le compte d'encaissement et saisit sa **référence** (ou refuse) |

L'administrateur de la plateforme ne valide **aucun** reversement. Une même personne ne peut pas valider deux
étapes de la même demande, ni valider sa propre demande.

## 1. Installation : l'équipe d'abord

Au premier démarrage, l'écran d'installation (`/pro`) demande **quatre personnes** : l'administrateur de la
plateforme, puis le Chef d'entreprise, le Responsable commercial (avec sa région) et l'Admin financier (avec
l'e-mail du service financier). Sans ces trois personnes, l'installation est refusée.

L'écran affiche ensuite **une seule fois** l'identifiant et le mot de passe provisoire de chacun : remettez-les en
main propre. Chaque personne choisit son mot de passe à la première connexion, puis active la double
authentification.

![Écran d'installation de la 2.6.0 : administrateur et équipe de validation](images/validation/installation-equipe.png)

**Mise à jour d'une installation existante (2.5.x → 2.6.0)** : le serveur démarre, mais affiche
« Équipe de validation des reversements incomplète ». Tant qu'elle n'est pas créée, **aucun reversement et aucun
nouvel organisateur** ne sont possibles. Créez les trois comptes dans **Administration › Comptes du personnel**
(rôles « Chef d'entreprise », « Responsable commercial », « Admin financier »).

## 2. Organisateurs et partenaires : comptes ouverts par l'administrateur

Il n'y a plus d'inscription en ligne pour les organisateurs et les partenaires. Sur le site public, les boutons
« Organiser un événement » et « Devenir organisateur » mènent à **Nous contacter**, qui explique la démarche et
les documents à apporter. Les acheteurs (clients) s'inscrivent toujours en ligne.

![Page « Nous contacter » : démarche pour les organisateurs et partenaires](images/validation/contact-organisateur.png)

En rendez-vous, l'administrateur :

1. vérifie les originaux (pièce d'identité du responsable, RCCM, identification nationale, NIF, statuts,
   justificatif d'adresse) ;
2. ouvre le compte dans **Administration › Comptes du personnel**, rôle « Organisateur / partenaire » : il coche
   les documents vérifiés (obligatoire), choisit organisateur ou partenaire et, s'il le souhaite, la formule ;
3. remet l'identifiant et le mot de passe provisoire.

À la première connexion, l'organisateur choisit son mot de passe, confirme son e-mail par un code, accepte le
contrat et l'accord de partenariat, puis saisit ses coordonnées de transfert, que l'administrateur vérifie.

## 3. Les trois comptes Mobile Money de l'entreprise (3.10.92 : Afrimoney retiré ; 2.11.0 : plus de compte bancaire)

Ticket Nde Biso encaisse et verse uniquement par Mobile Money. À renseigner par le **Chef d'entreprise** ou
l'**Admin financier**, dans l'onglet **Finance › Comptes Mobile Money de l'entreprise**, dès la création ou la
configuration de l'entreprise :

1. **Les trois opérateurs sont obligatoires** : M-Pesa, Orange Money et Airtel Money, chacun avec son
   numéro (trois numéros différents) et le nom de son titulaire.
2. **Compte d'encaissement** : reçoit le paiement de chaque achat en ligne. C'est le compte à déclarer chez
   FlexPay. Les reversements aux organisateurs partent de ce compte.
3. **Compte des commissions** : reçoit le pourcentage de Ticket Nde Biso. Ce doit être un autre opérateur que le
   compte d'encaissement. L'Admin financier y transfère les commissions depuis le compte d'encaissement et enregistre
   chaque transfert (montant, référence Mobile Money) dans l'onglet **Finance**.
4. Le troisième compte sert de **relais** (plafonds journaliers, opérateur indisponible).

Tant que les trois comptes ne sont pas configurés, aucun versement n'est possible. Les numéros sont chiffrés et
masqués à l'écran (••••) ; chaque configuration ou modification est inscrite au journal. Côté organisateur, un compte
bancaire n'est plus accepté : il indique un compte Mobile Money, vérifié par l'Admin financier avant le premier
reversement.

Chaque commande payée en ligne garde la trace du compte d'encaissement, de la commission et de la part de
l'organisateur. L'onglet **Finance** montre en permanence : l'argent encaissé (en ligne et au guichet de
l'administration), les commissions à transférer et déjà transférées, ce qui est dû aux organisateurs, ce qui est
reversé, et le **solde attendu** sur le compte d'encaissement, à rapprocher chaque semaine de l'historique de
transactions de l'opérateur. Les paiements simulés (mode test) sont affichés à part et jamais comptés.

![Onglet Finance vu par le Responsable commercial : demande à l'étape 2, trésorerie, virement des commissions](images/validation/finance-etape-2.png)

> La plateforme ne déplace pas l'argent elle-même : FlexPay verse les paiements sur le compte d'encaissement, et
> les transferts (reversements, commissions) sont faits par l'Admin financier par Mobile Money, depuis les comptes de l'entreprise.
> La plateforme garde la trace, contrôle les montants et bloque ce qui n'a pas été validé.

## 4. Demande de reversement : non modifiable par l'organisateur

- L'organisateur demande un reversement dans la limite de son solde (et de la part autorisée avant l'événement).
  La demande reçoit une référence **REV-AAAA-NNNNN**.
- Un **e-mail** part aussitôt vers le service financier (adresse des paramètres et Admins financiers). Le numéro
  de compte y est masqué.
- La demande **n'est plus modifiable** par l'organisateur. Pour toute correction, il écrit au service financier
  (lien « Demander une modification » dans son onglet Reversements).
- Seul l'**Admin financier** peut la modifier (montant, compte de destination), avec un **motif obligatoire**.
  L'avant/après est conservé et **le circuit repart de l'étape 1**.

![Onglet Reversements de l'organisateur : étapes, lien « Demander une modification »](images/validation/organisateur-reversements.png)

Captures réelles de la version 2.6.0 publiée, avec des données d'essai (noms et comptes fictifs).

## 5. Contrôles automatiques

- Montant ou compte de destination modifié directement dans la base : le sceau d'intégrité ne correspond plus, le
  circuit est bloqué dès l'étape 1 (seul le refus reste possible).
- Toutes les règles ci-dessus sont vérifiées à chaque version par `server/tests/validation-reversements.test.mjs`
  (75 vérifications) et `server/tests/finalisation.test.mjs` (36 vérifications).

## 6. Nouveautés 2.7.0

### Sommes dues, événement par événement

Le tableau de bord de chaque organisateur et partenaire, et l'onglet **Finance** de l'équipe, affichent la section
**« Sommes dues par Ticket Nde Biso »**. Pour chaque événement :

- billets vendus **en ligne** et **au guichet de l'administration** (montant brut, commission, part nette) ;
- billets **validés au portique** (preuve que l'événement a eu lieu) ;
- **déjà reversé**, **en cours de validation**, **reste à reverser** ;
- espèces du guichet **pas encore versées** sur le compte d'encaissement Mobile Money.

Les ventes faites par l'organisateur lui-même (guichet, plages) sont affichées à part : l'argent est déjà chez lui.
L'organisateur demande un reversement directement depuis la carte de l'événement, dans la limite du reste.

![Tableau de bord de l'organisateur : « Ce que Ticket Nde Biso vous doit », par événement](images/v270/organisateur-sommes-dues.png)

![Onglet financier de l'Admin financier : sommes dues, espèces à déposer, membre à confirmer, trésorerie](images/v270/finance-admin-financier.png)

Sur téléphone, les cartes passent en une colonne :

<img src="images/v270/organisateur-mobile.png" alt="Sommes dues sur téléphone (organisateur)" width="260"> <img src="images/v270/finance-mobile.png" alt="Onglet financier sur téléphone" width="260">

### Confirmation des membres de l'équipe

Un compte d'équipe créé (ou passé à un rôle d'équipe) par l'administrateur est **« à confirmer »** : il ne peut
rien valider tant qu'un **autre membre de l'équipe** ne l'a pas confirmé dans **Finance › Équipe**. Seul un membre
de l'équipe peut réinitialiser le mot de passe ou la double authentification d'un autre membre ; l'administrateur
ne le peut plus.

### Coordonnées de transfert et e-mails

Les coordonnées de transfert des organisateurs sont vérifiées par l'**Admin financier** (Finance › Coordonnées à
vérifier). L'organisateur reçoit un e-mail quand elles changent, quand son mot de passe est réinitialisé, et quand
sa demande est payée, refusée ou modifiée. Au plus 10 demandes par 24 h.

### Dépôt des espèces

L'Admin financier enregistre chaque versement Mobile Money des espèces encaissées au guichet (événement, montant,
référence du transfert). Le montant ne peut pas dépasser les espèces non versées.

### Validations signées

Chaque validation est signée et liée à la précédente. Une validation ajoutée ou modifiée directement dans la base
casse la chaîne : la demande est bloquée et un avertissement s'affiche sur la carte.

Captures réelles de la version 2.7.1 publiée, avec des données d'essai (noms, comptes et montants fictifs).
