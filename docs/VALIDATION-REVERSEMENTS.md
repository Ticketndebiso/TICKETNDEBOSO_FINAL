# Reversements validés en trois étapes et comptes de l'entreprise (version 2.6.0)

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

## 3. Les deux comptes bancaires de l'entreprise

À renseigner dans **Administration › Comptes bancaires de l'entreprise** :

1. **Compte d'encaissement** : reçoit le paiement de chaque achat en ligne. C'est le compte à déclarer chez
   FlexPay. Les reversements aux organisateurs partent de ce compte.
2. **Compte des commissions** : reçoit le pourcentage de Ticket Nde Biso. L'Admin financier y vire les
   commissions depuis le compte d'encaissement et enregistre chaque virement (montant, référence bancaire) dans
   l'onglet **Finance**.

Chaque commande payée en ligne garde la trace du compte d'encaissement, de la commission et de la part de
l'organisateur. L'onglet **Finance** montre en permanence : l'argent encaissé (en ligne et au guichet de
l'administration), les commissions à virer et déjà virées, ce qui est dû aux organisateurs, ce qui est reversé, et
le **solde attendu** sur le compte d'encaissement, à rapprocher chaque semaine du relevé bancaire. Les paiements
simulés (mode test) sont affichés à part et jamais comptés.

![Onglet Finance vu par le Responsable commercial : demande à l'étape 2, trésorerie, virement des commissions](images/validation/finance-etape-2.png)

> La plateforme ne déplace pas l'argent elle-même : FlexPay verse les paiements sur le compte d'encaissement, et
> les transferts (reversements, commissions) sont faits par l'Admin financier depuis la banque ou le Mobile Money.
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
  (63 vérifications).
