# Ticket Nde Biso — Guide d'utilisation : Agent de contrôle

Chris Kamanda · 17 novembre 2026 · application en version 3.10.92

> Ce guide décrit **toutes les tâches de l'Agent de contrôle** : installer l'application sur son téléphone, se connecter, **scanner les billets au portique**, comprendre chaque résultat, travailler **hors ligne**, utiliser l'espace web et gérer les incidents. L'Agent de contrôle est la personne qui **laisse entrer ou refuse** les visiteurs : sa décision protège l'argent des organisateurs.

## Comment utiliser ce guide

Ce guide est **le vôtre** : il décrit toutes les tâches que vous faites sur votre compte, **une par une**, avec pour chacune la capture de l'écran concerné et les gestes à faire, dans l'ordre. Lisez d'abord les chapitres 1 à 3 (votre rôle, ce dont vous avez besoin, vos écrans), puis suivez la liste de vos tâches au chapitre 4.

Chaque tâche suit le même plan :

| Rubrique | Ce qu'elle contient |
| --- | --- |
| **Où** | le menu à ouvrir (le texte exact du bouton, tel qu'il apparaît à l'écran) |
| **À quoi ça sert** | la raison d'être de l'écran |
| **Pas à pas** | les gestes à faire, dans l'ordre |
| **À savoir / Attention** | une règle, une limite ou un piège |

Les noms de boutons sont écrits entre guillemets français, par exemple « Validation finale ». Un montant est toujours en dollars américains ($) ; l'affichage peut passer en francs congolais (FC) avec le sélecteur de devise en haut de l'écran. Les captures viennent d'une instance de démonstration de la version 3.10.92 (données fictives, paiements simulés) ; en cas de doute, le texte à l'écran fait foi.

## 1. Votre rôle en bref

L'Agent de contrôle **vérifie les billets et les invitations à l'entrée** d'un événement, avec le téléphone Android de la plateforme (ou dans le navigateur). Il dispose de **3 menus** sur le site : « Portique (scan) », « Billets » et « Journal des scans ».

| Vous êtes… | Vous n'êtes pas… |
| --- | --- |
| La personne qui **laisse entrer ou refuse** au portique | Quelqu'un qui peut **bloquer ou réactiver** un billet (organisateur ou Administrateur) |
| Responsable de **vos scans** : ils sont enregistrés à votre nom, avec la porte et l'heure | Quelqu'un qui voit les **téléphones des clients ou les montants** : vous n'y avez pas accès |
| Chargé de **signaler** les fraudes (doublon, faux billet) à votre superviseur | Quelqu'un qui crée des événements, des billets ou des comptes |

> **Votre rôle clé en une phrase.** Un billet = **une seule entrée**. Si l'écran n'est pas **vert**, on ne laisse pas passer sans l'avis d'un responsable.

## 2. Ce dont vous avez besoin et votre sécurité

| Élément | Détail |
| --- | --- |
| **Un téléphone Android 7.0 ou plus** | Avec caméra et batterie chargée ; un chargeur portable est recommandé les jours d'événement. |
| **L'application « Ticket Nde Biso (agents) »** | Fichier `TicketNdeBiso-Scan-….apk` fourni par votre responsable (Tâche 1). |
| **L'adresse du serveur** | Par exemple `https://billets.mondomaine.cd`, donnée par votre responsable. |
| **Un identifiant et un mot de passe provisoire** | Créés par l'Administrateur, remis **en main propre, une seule fois**. |
| **Une application d'authentification** | Google Authenticator ou Microsoft Authenticator, si la double authentification est exigée. |
| **Du réseau (Wi-Fi ou données)** | Indispensable au moins au début (pour charger la liste des billets) ; le mode hors ligne n'existe que si l'événement l'autorise. |

**Vos règles de sécurité.**

- Votre compte est **personnel** : ne le prêtez jamais ; tout ce que vous scannez est enregistré à votre nom dans le journal d'audit.
- Après plusieurs tentatives de mot de passe échouées, la plateforme ralentit les essais : attendez quelques minutes.
- **Mot de passe oublié ou téléphone perdu** : vous ne pouvez pas vous réinitialiser vous-même, prévenez votre responsable ou l'Administrateur (Tâche 10).
- Le bandeau « Connecté au serveur » du site passe à « Serveur injoignable » si le réseau est coupé.

## 3. Vos écrans

| Où | Écran | Tâche |
| --- | --- | --- |
| Application | Connexion | 2 |
| Application | Contrôle : événement, porte, caméra, résultat | 3 à 8 |
| Site `/pro` | Portique (scan) | 9 |
| Site `/pro` | Billets (n) | 9 |
| Site `/pro` | Journal des scans (n) | 9 |

> **Captures.** Les captures du site (portique et journal des scans, vus par un agent) sont réelles. L'application Android n'a pas été photographiée pour cette édition : ses écrans sont décrits **d'après le code de l'application** (textes, boutons et messages exacts). En cas de différence, c'est l'écran de votre téléphone qui fait foi.

## 4. Vos tâches

| N° | Tâche | Où |
| --- | --- | --- |
| 1 | Installer l'application des agents | Téléphone Android |
| 2 | Vous connecter pour la première fois | Application → écran de connexion |
| 3 | Préparer votre poste : événement, porte, liste de billets | Application → écran de contrôle |
| 4 | Scanner un billet et lire le résultat | Application → zone de la caméra |
| 5 | Saisir un code à la main | Application → « Saisir un code » |
| 6 | Contrôler une invitation d'hôte | Application → scan d'une invitation |
| 7 | Travailler hors ligne | Application → ligne d'état |
| 8 | Synchroniser et terminer votre service | Application → « Synchro », « Déconnexion » |
| 9 | Utiliser l'espace web (Portique, Billets, Journal des scans) | Site → /pro |
| 10 | Sécuriser votre compte | Menu du compte |
| 11 | Gérer les incidents au portique | — |

### Tâche 1 — Installer l'application des agents

**Où.** Sur votre téléphone Android (version 7.0 ou plus) : l'application « **Ticket Nde Biso (agents)** ». Elle n'a pas besoin de Google Play : le lecteur de QR code est intégré.

**À quoi ça sert.** C'est l'outil avec lequel vous contrôlez les billets au portique, avec ou sans Internet.

![De l'APK au premier scan](entreprise/images/installation/installation-android.png)

*De l'APK au premier scan (schéma d'installation)*

**Pas à pas.**

1. Votre responsable vous envoie le lien du fichier `TicketNdeBiso-Scan-….apk` (page « Releases » du dépôt de la plateforme), ou vous le remet par câble USB ou par WhatsApp.
2. Ouvrez le lien **sur le téléphone** et téléchargez le fichier.
3. Autorisez l'installation depuis cette source quand Android le demande, puis installez.
4. Ouvrez **Ticket Nde Biso (agents)** et **autorisez la caméra** quand Android le demande. Sans caméra, vous ne pourrez que saisir les codes à la main.
5. Pour une **mise à jour**, installez le nouveau fichier par-dessus l'ancien : vos réglages sont conservés.

> **À savoir.** Si la caméra est refusée, l'application affiche « Caméra refusée : autorisez-la dans les paramètres, ou utilisez « Saisir un code » ». Ouvrez les paramètres Android de l'application et autorisez la caméra.

### Tâche 2 — Vous connecter pour la première fois

**Où.** Premier écran de l'application : « Ticket Nde Biso — Contrôle des billets au portique ».

**À quoi ça sert.** Relier votre téléphone au serveur de la plateforme avec **votre** compte. À faire **une seule fois par téléphone**.

| Champ | Exemple | Remarque |
| --- | --- | --- |
| **Adresse du serveur** | `https://billets.mondomaine.cd` | Donnée par votre responsable. En dehors d'un réseau local, l'adresse doit commencer par `https://`. |
| **Identifiant** | `agentq1` | Créé par l'Administrateur (« Compte d'agent créé par l'administrateur »). |
| **Mot de passe** | le mot de passe provisoire | Remis **en main propre**, une seule fois. |
| **Code de double authentification (6 chiffres)** | `123456` | Seulement si la double authentification est activée pour votre compte. |

**Pas à pas.**

1. Saisissez l'adresse du serveur, votre identifiant et votre mot de passe, puis touchez **« Se connecter »**.
2. Si on vous demande un **code à 6 chiffres**, ouvrez votre application d'authentification (Google Authenticator ou Microsoft Authenticator) et saisissez le code affiché.
3. À la **première connexion**, le message « Mot de passe provisoire : choisissez votre mot de passe (10 caractères minimum, lettres et chiffres) » apparaît : saisissez un **nouveau mot de passe**, confirmez-le, puis touchez **« Enregistrer et continuer »**.
4. L'écran de contrôle s'ouvre. Aux connexions suivantes, l'adresse du serveur et votre identifiant sont **mémorisés**.

> **À savoir.** Si l'application affiche « La double authentification est obligatoire pour votre compte : activez-la d'abord depuis le site web (espace /pro), puis reconnectez-vous ici », ouvrez le site dans votre navigateur, activez la double authentification dans le menu du compte (voir la Tâche 10), puis revenez.

> **Attention.** Une adresse en `http://` n'est acceptée que pour un serveur du **réseau local** (192.168.x.x…) : l'application affiche alors « Connexion non chiffrée » et demande de confirmer, car le mot de passe circule en clair sur le Wi-Fi. N'acceptez que sur un réseau de confiance.

### Tâche 3 — Préparer votre poste : événement, porte, liste de billets

**Où.** Écran de contrôle, en haut.

**À quoi ça sert.** Dire à l'application **quel événement** vous contrôlez et **à quelle porte** vous êtes : le serveur enregistre ces informations pour chaque entrée, et l'application sait ainsi refuser un billet présenté à la mauvaise porte.

| Élément de l'écran | Rôle |
| --- | --- |
| **Nom de l'organisation** | Rappel du compte qui vous emploie. |
| **Liste « Événement »** | « Tous les événements » ou un événement précis (« Titre — date »). Choisissez l'événement du jour : vous évitez ainsi qu'un billet d'un autre événement soit accepté par erreur. |
| **Liste « Porte : … »** | Votre porte : « Porte A », « Quai 1 », « VIP »… Les portes sont définies par l'Administrateur ; elles incluent celles des événements en contrôle hors ligne. |
| **Ligne d'état** | « ● En ligne · 12/250 entrés » : le téléphone est connecté et 12 billets sur 250 sont déjà entrés. « ○ HORS LIGNE » : pas de réseau. « n en attente d'envoi » : des entrées enregistrées hors ligne n'ont pas encore été envoyées. |
| **Bouton « Lampe »** | Allume la lampe du téléphone dans un lieu sombre (« Lampe ✓ » quand elle est allumée). |
| **Bouton « Synchro »** | Met à jour la liste des billets et envoie les entrées en attente. |
| **Bouton « Saisir un code »** | Pour un QR code abîmé (Tâche 5). |
| **Bouton « Déconnexion »** | Termine votre session (Tâche 9). |

**Pas à pas avant l'ouverture des portes.**

1. Chargez votre téléphone et connectez-le au Wi-Fi ou aux données mobiles.
2. Ouvrez l'application et choisissez l'**événement** puis votre **porte**. Votre choix est mémorisé.
3. Touchez **« Synchro »** : la liste des billets est téléchargée sur le téléphone (sans numéros de téléphone ni montants). Vérifiez que la ligne d'état affiche « En ligne » et un nombre de billets cohérent.
4. Faites un **essai** avec un billet valide fourni par votre responsable avant l'arrivée du public.

> **À savoir.** Une porte nommée **« VIP »** ou **« VVIP »** charge **uniquement** la liste des billets VIP et VVIP. Un billet Standard présenté à cette porte est refusé avec le message « PAS DANS LA LISTE VIP / VVIP » : dirigez la personne vers un portique Standard.

### Tâche 4 — Scanner un billet et lire le résultat

**Où.** Écran de contrôle, zone de la caméra : « Placez le QR code du billet dans le cadre ».

**À quoi ça sert.** Vérifier un billet en une seconde et laisser entrer, ou refuser.

**Pas à pas.**

1. Demandez au visiteur de **présenter son QR code** (sur son téléphone ou sur papier) et placez-le **dans le cadre** de la caméra, à vingt ou trente centimètres. Allumez la **Lampe** si l'endroit est sombre.
2. L'application lit le QR code **toute seule** : il n'y a rien à toucher.
3. Un **écran plein**, vert, orange ou rouge, affiche le **résultat**, le **nom du titulaire**, la **catégorie** du billet et son **code**. Lisez-le et agissez selon la Tâche 4.
4. Touchez l'écran (« Touchez l'écran pour scanner le suivant ») pour revenir à la caméra.

> **À savoir.** Un billet ne peut entrer **qu'une seule fois**, même s'il y a plusieurs portes. Votre nom et la porte sont enregistrés automatiquement pour chaque scan : c'est la preuve de votre travail (et la protection contre la fraude).

> **Attention.** Ne laissez **jamais** entrer une personne sur la foi de ce qu'elle dit ou d'une capture d'écran du résultat : **seul l'écran de votre propre téléphone**, après le scan, fait foi.

Le résultat s'affiche en **vert** (laisser passer), **orange** (attention : arrêtez-vous et lisez) ou **rouge** (refuser). Voici tous les écrans que vous pouvez rencontrer :

| Écran | Couleur | Ce que cela veut dire | Votre geste |
| --- | --- | --- | --- |
| **ENTRÉE OK** (bip court) | Vert | Billet valide, entrée enregistrée | Laisser passer |
| **INVITATION OK** | Vert | Invitation d'un hôte, valable maintenant | Laisser passer |
| **DÉJÀ ENTRÉ** (double vibration) | Orange | Ce billet a déjà été scanné (la date, l'heure et la porte du premier passage sont affichées) | **Refuser** et appeler votre superviseur : c'est une copie ou un partage de billet |
| **TROP TÔT** | Orange | Invitation scannée plus de 12 h avant l'événement | Ne pas laisser entrer ; inviter la personne à revenir |
| **BILLET BLOQUÉ** | Rouge | Billet annulé ou bloqué par l'organisateur | Refuser |
| **INVITATION EXPIRÉE** | Rouge | L'événement est terminé depuis plus de 48 h | Refuser |
| **MAUVAIS PORTIQUE** | Rouge | Le billet doit passer par une autre porte (le nom de la bonne porte est affiché) | Diriger la personne vers la porte indiquée |
| **AUTRE ÉVÉNEMENT** | Rouge | Le billet est pour un autre événement (son nom est affiché) | Refuser ; l'orienter vers le bon événement |
| **ÉVÉNEMENT ANNULÉ** | Rouge | Billet annulé et remboursable | Refuser ; renvoyer vers le service client |
| **REFUSÉ** (événement clôturé) | Rouge | L'événement est clôturé | Refuser |
| **BILLET DE TEST** | Rouge | Billet acheté en mode test (paiement simulé) : non valable | Refuser |
| **PAS DANS LA LISTE VIP / VVIP** | Rouge | Porte VIP ou VVIP : ce billet n'est pas de cette catégorie | Diriger vers un portique Standard |
| **BILLET INVALIDE** | Rouge | Code inconnu ou QR code falsifié | Refuser et **signaler** à votre superviseur |
| **ERREUR** | Orange | Le serveur a répondu par une erreur (le message est affiché) | Rescanner ; si cela persiste, appeler votre superviseur |
| **CONNEXION REQUISE** | Orange | Pas de réseau, et le contrôle hors ligne n'est pas autorisé pour cet événement | **Ne pas laisser entrer** ; attendre le réseau ou appeler un responsable |
| **VÉRIFICATION IMPOSSIBLE** | Orange | Saisie manuelle impossible hors ligne | Scanner le QR code, ou attendre le réseau ; ne pas laisser entrer sans vérification |

> **Règle d'or.** En cas de **doute**, orange ou rouge, ou de réseau coupé alors que le hors ligne n'est pas autorisé : **on ne laisse pas entrer**. Un refus se rattrape en une minute ; une fraude ne se rattrape pas.

### Tâche 5 — Saisir un code à la main

**Où.** Bouton « **Saisir un code** » de l'écran de contrôle.

**À quoi ça sert.** Contrôler un billet dont le **QR code est abîmé**, illisible ou imprimé trop petit.

**Pas à pas.**

1. Touchez **« Saisir un code »** : la fenêtre « Saisir le code du billet » s'ouvre.
2. Saisissez le code **imprimé sur le billet**, par exemple `E01-ABCD234567`.
3. Touchez **« Vérifier »** (ou « Annuler » pour fermer). Le résultat s'affiche comme pour un scan (Tâche 4).

> **À savoir.** Une saisie manuelle est **tracée** (« Saisie manuelle » dans le journal) et **limitée à 30 par heure et par agent** : au-delà, le serveur répond « Limite de 30 saisies manuelles par heure atteinte : scannez le QR code, ou faites contrôler ce billet par un responsable ». Dans les listes, les codes sont **masqués** pour les agents : vous ne pouvez taper que ce que vous lisez sur un billet. **Hors ligne**, la saisie manuelle est impossible (« VÉRIFICATION IMPOSSIBLE »).

### Tâche 6 — Contrôler une invitation d'hôte

**Où.** Écran de contrôle, au scan d'une invitation numérique d'un hôte (mariage, anniversaire…).

**À quoi ça sert.** Les invitations des hôtes se contrôlent comme des billets, mais avec une **fenêtre d'entrée** : de **12 heures avant** le début de l'événement à **48 heures après** sa fin.

| Situation | Écran | Votre geste |
| --- | --- | --- |
| Dans la fenêtre | **INVITATION OK** (vert) | Laisser passer |
| Plus de 12 h avant l'événement | **TROP TÔT** (orange), avec l'heure d'ouverture | Ne pas laisser entrer ; inviter à revenir |
| Plus de 48 h après l'événement | **INVITATION EXPIRÉE** (rouge) | Refuser |
| L'invité avait répondu qu'il ne viendrait pas | **INVITATION OK** avec le message « Cet invité avait DÉCLINÉ sa présence : vérifiez son identité » | **Vérifier la pièce d'identité** avant de laisser passer |

> **À savoir.** La fenêtre est aussi contrôlée **hors ligne**. Une invitation, comme un billet, n'entre qu'une seule fois.

### Tâche 7 — Travailler hors ligne

**Où.** Ligne d'état de l'écran de contrôle (« ● En ligne » / « ○ HORS LIGNE »).

**À quoi ça sert.** Continuer à contrôler quand le réseau est coupé, **à condition que l'Administrateur ou l'organisateur ait autorisé le contrôle hors ligne pour l'événement**.

**Comment ça marche.**

1. **En ligne**, toutes les 15 secondes environ, l'application télécharge la **liste des billets** de l'événement (sans téléphone ni montant) et la garde dans le téléphone.
2. **Si le réseau tombe**, l'état passe à « ○ HORS LIGNE » et l'application **continue avec cette liste** : chaque scan est vérifié sur le téléphone et placé en **file d'attente**. La ligne d'état indique « n en attente d'envoi ».
3. **Au retour du réseau**, les entrées en attente sont envoyées automatiquement. Vous pouvez aussi toucher **« Synchro »** : le message « Synchronisé » s'affiche.
4. Si le serveur reste injoignable : « Serveur injoignable : les scans restent en attente ». Rien n'est perdu : ils partent à la prochaine synchronisation.

**Ce que le hors ligne ne fait pas.**

- Si le hors ligne **n'est pas autorisé** pour l'événement, l'état affiche « ○ HORS LIGNE — scan bloqué (connexion requise) » et chaque scan répond **« CONNEXION REQUISE »** : **ne laissez pas entrer**.
- Hors ligne, chaque lot de billets est rattaché à un **portique** : un billet présenté à la mauvaise porte est refusé (« MAUVAIS PORTIQUE »).
- Si **deux téléphones** hors ligne ont laissé entrer le **même billet**, le serveur garde le premier passage et signale l'anomalie : le responsable en est averti.

> **Attention.** Après la synchronisation, le serveur peut **refuser** certaines entrées enregistrées hors ligne (doublon, billet bloqué, billet inconnu). Ces cas sont visibles dans le journal des scans et traités par votre responsable.

### Tâche 8 — Synchroniser et terminer votre service

**Où.** Boutons « **Synchro** » et « **Déconnexion** » de l'écran de contrôle.

**À quoi ça sert.** S'assurer que **toutes** les entrées de votre téléphone sont arrivées sur le serveur, puis fermer proprement la session.

**Pas à pas.**

1. Une fois le public entré, retrouvez le **réseau** (Wi-Fi ou données).
2. Touchez **« Synchro »** jusqu'à ce que la ligne d'état n'affiche **plus** « en attente d'envoi ».
3. Touchez **« Déconnexion »**. L'application demande « Se déconnecter ? ». S'il reste des scans non envoyés, elle l'écrit : « n scan(s) hors ligne n'ont pas encore été envoyés. Ils seront envoyés à la prochaine connexion sur ce téléphone. » Dans ce cas, **annulez**, retrouvez le réseau et recommencez.
4. Confirmez par **« Déconnexion »** : à la prochaine ouverture, vous devrez saisir à nouveau votre mot de passe.

> **À savoir.** Si la session expire, l'application affiche « Session expirée : reconnectez-vous » : reconnectez-vous, vos scans en attente restent sur le téléphone et seront envoyés.

> **Attention.** Ne remettez pas votre téléphone à quelqu'un d'autre sans vous être **déconnecté** : les scans seraient enregistrés à votre nom.

### Tâche 9 — Utiliser l'espace web (Portique, Billets, Journal des scans)

**Où.** Dans un navigateur (ordinateur ou téléphone), à l'adresse du site suivie de `/pro` : votre compte donne accès à **trois menus** : « Portique (scan) », « Billets » et « Journal des scans ».

**À quoi ça sert.** Contrôler les entrées depuis un **ordinateur ou une tablette** avec une caméra ou une douchette, retrouver un billet, ou relire ce qui a été scanné.

**Le portique dans le navigateur.**

![Le portique vu par un agent](images/guide/agent-portique.jpg)

*Le visuel de contrôle : « Porte d'accès », « Événement contrôlé », caméra (« Activer Caméra Réelle »), résultat d'émargement en direct*

1. Choisissez la **Porte d'accès** (par exemple « Porte A ») et l'**Événement contrôlé** (ou « Tous les événements »). La ligne « Agent : … (enregistré automatiquement par le serveur) » confirme que vos scans sont inscrits à votre nom.
2. Cliquez sur **« Activer Caméra Réelle »** et présentez le QR code devant la caméra, ou saisissez / scannez le code avec une **douchette** puis validez.
3. Lisez le résultat dans « Résultat d'Émargement en Direct » : **ACCÈS VALIDE & AUTORISÉ** (vert), **REFUS : DOUBLON DÉTECTÉ** (billet déjà utilisé), **REFUS : BILLET SUR LISTE NOIRE**, ou billet inconnu / contrefait. Les gestes à faire sont les mêmes que pour l'application (Tâche 4).

**Le journal des scans.**

![Le journal des scans vu par un agent](images/guide/agent-journal.jpg)

*Heure, code (masqué), titulaire, porte et agent, résultat et motif*

- Le filtre texte cherche un code, un nom, une porte ou un agent ; le second filtre sélectionne un type de résultat (autorisés, refusés, inconnus…).
- Chaque ligne indique l'**heure**, le **code billet masqué**, le **titulaire**, la **porte et l'agent** et le **résultat** (« Entrée autorisée — VIP », « Déjà entré le … (Porte A, Agent Porte A) »). Utilisez-le pour **vérifier un doute** (« a-t-il déjà passé la porte ? ») ou **justifier un refus** auprès de votre responsable.

**Les billets.** Le menu « Billets (n) » liste les billets de l'événement avec leur titulaire, leur catégorie et leur statut d'entrée. Les **codes sont masqués** et vous ne voyez **ni numéros de téléphone ni montants**. Vous ne pouvez **ni bloquer ni réactiver** un billet : ces actions sont réservées à l'organisateur de l'événement et à l'Administrateur.

> **À savoir.** Le bandeau « Connecté au serveur » (vert) passe à « Serveur injoignable » si le réseau est coupé : ne vous fiez pas à un résultat affiché tant qu'il n'est pas redevenu vert.

### Tâche 10 — Sécuriser votre compte

**Où.** Dans l'application (écran de connexion) et sur le site, menu du compte (votre nom en haut à droite).

**À quoi ça sert.** Protéger votre compte : tout ce que vous scannez est enregistré à **votre nom**.

| Sujet | Ce qu'il faut faire |
| --- | --- |
| **Mot de passe** | 10 caractères minimum, lettres et chiffres. Changez-le depuis le menu du compte du site (« Changer mon mot de passe »). Ne le notez pas et ne le prêtez à personne. |
| **Double authentification** | Sur le site : menu du compte → « Activer » : scannez le QR code avec Google Authenticator ou Microsoft Authenticator. Ensuite, chaque connexion demande un code à 6 chiffres. |
| **Téléphone perdu ou volé** | Prévenez **immédiatement** votre responsable : l'Administrateur réinitialise votre accès et, si besoin, la double authentification. |
| **Mot de passe oublié** | Vous ne pouvez pas le réinitialiser vous-même : demandez un mot de passe provisoire à l'Administrateur. |
| **Départ ou fin de contrat** | L'Administrateur **désactive** votre compte le jour même. |

> **Attention.** Un mot de passe provisoire se remet **en main propre**, une seule fois. Ne le recevez pas par message.

### Tâche 11 — Gérer les incidents au portique

| Situation | Que faire |
| --- | --- |
| La caméra ne lit pas un QR code | Nettoyer l'objectif, régler la distance, allumer la **Lampe** ; demander à la personne d'augmenter la luminosité de son écran ; à défaut, **« Saisir un code »**. |
| Le visiteur dit « mon billet est valable » mais l'écran est orange ou rouge | **Refuser** poliment ; l'orienter vers votre superviseur, qui consulte le journal et le billet. |
| **DÉJÀ ENTRÉ** | Refuser ; appeler le superviseur ; ne rien promettre. Montrer la date, l'heure et la porte du premier passage. |
| **BILLET INVALIDE** | Refuser et signaler (possible faux billet). |
| Le réseau est coupé | Regarder la ligne d'état : si « HORS LIGNE » simple, continuer ; si « scan bloqué (connexion requise) », **ne laisser personne entrer** et appeler un responsable. |
| « Serveur injoignable » / « Session expirée » | Retrouver le réseau, se reconnecter ; les scans en attente sont conservés. |
| Il reste des scans « en attente d'envoi » en fin de service | Retrouver le réseau et toucher **« Synchro »** avant de vous déconnecter. |
| Le téléphone est volé ou perdu | Prévenir le responsable tout de suite pour qu'il coupe votre compte. |
| Une file se forme | Ouvrir une seconde porte avec un second agent ; chacun choisit sa **porte** sur son téléphone. |

## 5. Ce que l'Agent de contrôle ne fait pas

- Il ne **bloque** ni ne **réactive** de billet : c'est l'organisateur de l'événement ou l'Administrateur.
- Il ne **voit** ni les numéros de téléphone des clients ni les montants payés : ces informations sont retirées de son compte.
- Il ne **crée** ni événement, ni billet, ni compte.
- Il ne laisse **jamais** entrer sans écran vert, sauf instruction d'un responsable.
- Il ne **prête pas** son téléphone connecté ni son mot de passe.

## 6. Votre routine d'un jour d'événement

| Quand | Ce que vous faites |
| --- | --- |
| **La veille** | Charger le téléphone et le chargeur portable ; mettre l'application à jour si une nouvelle version a été diffusée ; vérifier que vous vous connectez (mot de passe, code 2FA). |
| **Avant l'ouverture des portes** | Se connecter ; choisir l'**événement** et la **porte** ; toucher **« Synchro »** ; vérifier « En ligne » et le nombre de billets ; faire un scan d'essai avec un billet valide. |
| **Pendant l'entrée** | Scanner, lire l'écran, agir (vert : passer ; orange ou rouge : arrêter) ; garder la **Lampe** à portée ; ne jamais laisser entrer sans écran vert ; noter les cas douteux pour le superviseur. |
| **Si le réseau tombe** | Lire la ligne d'état ; continuer seulement si le hors ligne est autorisé ; sinon appeler un responsable. |
| **À la fin** | Retrouver le réseau ; **« Synchro »** jusqu'à ne plus voir « en attente d'envoi » ; **« Déconnexion »**. |

## 7. Les erreurs fréquentes et comment les éviter

| Erreur | Conséquence | Bon réflexe |
| --- | --- | --- |
| Laisser entrer sur un écran orange « pour ne pas faire attendre » | Entrée en double : un billet sert à deux personnes | Orange = on s'arrête et on appelle le superviseur |
| Se tromper d'événement ou de porte dans les listes | Billets refusés à tort, ou acceptés au mauvais endroit | Vérifier « Événement » et « Porte » avant d'ouvrir ; ils sont mémorisés d'un jour à l'autre |
| Ne pas toucher « Synchro » avant de se déconnecter | Des entrées restent sur le téléphone, non visibles du serveur | Attendre que « en attente d'envoi » disparaisse |
| Prêter son téléphone connecté | Scans enregistrés à votre nom, fraude possible | Se déconnecter avant de prêter ; ne jamais prêter son mot de passe |
| Taper des codes à la main au lieu de scanner | Limite de 30 saisies par heure, traçabilité, risque d'erreur | Scanner en priorité ; nettoyer l'objectif ; allumer la lampe |
| Faire confiance à une capture d'écran du visiteur | Fraude | Seul votre propre écran, après votre scan, fait foi |
| Ignorer un réseau coupé alors que le hors ligne n'est pas autorisé | Entrées non vérifiées | Lire la ligne d'état ; « scan bloqué » = on n'ouvre pas |

## 8. Que faire quand… (dépannage)

| Situation | Que faire |
| --- | --- |
| La caméra ne lit pas un QR code | Nettoyer l'objectif, régler la distance, allumer la **Lampe** ; demander à la personne d'augmenter la luminosité de son écran ; à défaut, **« Saisir un code »**. |
| Le visiteur dit « mon billet est valable » mais l'écran est orange ou rouge | **Refuser** poliment ; l'orienter vers votre superviseur, qui consulte le journal et le billet. |
| **DÉJÀ ENTRÉ** | Refuser ; appeler le superviseur ; ne rien promettre. Montrer la date, l'heure et la porte du premier passage. |
| **BILLET INVALIDE** | Refuser et signaler (possible faux billet). |
| Le réseau est coupé | Regarder la ligne d'état : si « HORS LIGNE » simple, continuer ; si « scan bloqué (connexion requise) », **ne laisser personne entrer** et appeler un responsable. |
| « Serveur injoignable » / « Session expirée » | Retrouver le réseau, se reconnecter ; les scans en attente sont conservés. |
| Il reste des scans « en attente d'envoi » en fin de service | Retrouver le réseau et toucher **« Synchro »** avant de vous déconnecter. |
| Le téléphone est volé ou perdu | Prévenir le responsable tout de suite pour qu'il coupe votre compte. |
| Une file se forme | Ouvrir une seconde porte avec un second agent ; chacun choisit sa **porte** sur son téléphone. |

## 9. Glossaire

| Terme | Sens |
| --- | --- |
| **Portique / Porte** | Point d'entrée contrôlé (« Porte A », « Quai 1 », « VIP »). Vous choisissez la vôtre dans l'application. |
| **QR code signé** | Code imprimé ou affiché sur le billet ; il est signé par le serveur et ne peut pas être fabriqué. |
| **Doublon** | Billet déjà utilisé : un billet n'entre qu'une fois. |
| **Hors ligne** | Contrôle sans Internet avec la liste des billets déjà téléchargée ; envoyé au serveur au retour du réseau. |
| **Synchro** | Mise à jour de la liste des billets et envoi des entrées en attente. |
| **Invitation** | Billet numérique d'un hôte (mariage, fête…), valable de 12 h avant à 48 h après l'événement. |
| **VIP / VVIP** | Catégories de billets ; une porte nommée VIP ou VVIP ne charge que ces billets. |
| **Liste noire / billet bloqué** | Billet annulé ou bloqué : refusé à toutes les portes. |
| **Journal des scans** | Historique de tous les passages : heure, code, titulaire, porte, agent, résultat. |
| **Double authentification** | Code à 6 chiffres généré par une application sur le téléphone, en plus du mot de passe. |

## 10. Votre fiche de contrôle

Cochez chaque tâche une fois que vous l'avez réalisée au moins une fois en essai, **avant** le premier événement.

| Fait | N° | Tâche |
| --- | --- | --- |
| ☐ | Tâche 1 | Installer l'application des agents |
| ☐ | Tâche 2 | Vous connecter pour la première fois |
| ☐ | Tâche 3 | Préparer votre poste : événement, porte, liste de billets |
| ☐ | Tâche 4 | Scanner un billet et lire le résultat |
| ☐ | Tâche 5 | Saisir un code à la main |
| ☐ | Tâche 6 | Contrôler une invitation d'hôte |
| ☐ | Tâche 7 | Travailler hors ligne |
| ☐ | Tâche 8 | Synchroniser et terminer votre service |
| ☐ | Tâche 9 | Utiliser l'espace web (Portique, Billets, Journal des scans) |
| ☐ | Tâche 10 | Sécuriser votre compte |
| ☐ | Tâche 11 | Gérer les incidents au portique |
