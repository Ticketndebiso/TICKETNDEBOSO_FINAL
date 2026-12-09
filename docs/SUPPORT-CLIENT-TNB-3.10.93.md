# Support Client TNB — chat en direct avec les clients (révision 3.10.93)

Le numéro affiché reste **3.10.92**. Cette révision ajoute le rôle **Support Client TNB** : des conseillers, en nombre illimité, qui répondent aux visiteurs du chat « Nous contacter ».

## Principe

1. Un visiteur écrit dans le chat du site. Son message arrive dans la **file d'attente**, visible de **tous** les conseillers (une pastille et un petit son préviennent).
2. Le conseiller disponible clique sur **« Je prends la main »**. La prise est **atomique** : si deux conseillers cliquent en même temps, un seul l'emporte, l'autre lit « Cette discussion vient d'être prise en main par … ».
3. À partir de là, la discussion n'est lisible **que par ce conseiller et par le client**. Elle disparaît de la file et de l'écran des autres conseillers, **administrateur compris** : celui-ci en voit seulement l'existence (nom du visiteur, date, conseiller, nombre de messages), jamais le contenu ni les coordonnées.
4. Le conseiller peut **Libérer** la discussion (retour dans la file) ou la **Clore** (elle reste dans son historique). Si le client écrit de nouveau, la discussion se rouvre chez le même conseiller.

## Ce que voit le client

Une ligne d'état dans le chat : « 2 conseillers en ligne : l'un d'eux va prendre votre discussion », puis « Vous discutez avec **Awa** (Support Client TNB). Seul ce conseiller voit votre discussion. ». Il ne voit que le **prénom** du conseiller. Les réponses de l'administrateur restent signées « Support » (comme avant).

## Comptes

- Création : Administration → Comptes du personnel → rôle **Support Client TNB** (e-mail facultatif : il reçoit une alerte à chaque nouvelle discussion ; sans conseiller muni d'un e-mail, ce sont les administrateurs qui sont prévenus).
- Mot de passe provisoire à changer à la première connexion ; double authentification possible (et obligatoire si `REQUIRE_2FA` est actif).
- Aucun accès à l'argent, aux billets, aux événements, aux organisateurs ni aux comptes : l'état envoyé au conseiller est vide pour tout cela.
- **Désactiver** un conseiller (ou changer son rôle) remet **ses discussions ouvertes dans la file**. L'administrateur peut aussi remettre une discussion dans la file, ou la clore, sans la lire.

## Historique, export et import

- Tout est **conservé** dans la base (donc dans chaque sauvegarde) : discussions ouvertes, closes, importées. Elles sont supprimées seulement à l'échéance de la durée de conservation des données personnelles (réglage de l'administration, 24 mois par défaut).
- **Historique** : onglet de l'écran, avec recherche (nom, téléphone, mot d'un message).
- **Exporter** (chaque conseiller exporte **ses** discussions) : **JSON** (pour réimporter), **CSV** (pour lire dans Excel) ou **Excel (.xlsx)**. Le jeton secret du client n'y figure jamais. Confirmation d'identité demandée ; chaque export est inscrit dans le journal d'audit.
- **Importer** : un fichier JSON d'export (format `TNB-CHAT`, version 1, 5 Mo et 500 discussions au plus). Les discussions importées deviennent celles du conseiller qui importe (closes, marquées « importée », visibles de lui seul). Tout est revalidé : balises HTML retirées, textes tronqués à 1 000 caractères, identifiants invalides ignorés, discussion déjà présente ignorée, jeton et conseiller imposés par le serveur ; aucun client ne peut rejoindre une discussion importée.

## Limites à connaître

- La confidentialité est celle de l'**application** : une sauvegarde complète de la base contient toutes les discussions, et seul l'administrateur y a accès (comme pour toutes les autres données). Les messages du chat ne sont pas chiffrés champ par champ comme les numéros de compte.
- Un conseiller « en ligne » est un conseiller dont l'écran Discussions est ouvert depuis moins de 30 secondes.
- Une discussion contient 300 messages au plus.

## Pour les développeurs

- Serveur : `server/kolapass.mjs` (section « Chat en direct » : `chatTake`, `chatRelease`, `chatReleaseAllOf`, `chatExportBundle`, `chatImport`…), routes dans `server/app.mjs` (`/api/chats`, `/api/chats/:id/take|release|reply`, `/api/chats/export`, `/api/chats/import`).
- Interface : `src/components/SupportDesk.tsx` (partagé avec la rubrique Chat de l'administrateur), `src/components/SupportChat.tsx` (côté client).
- Tests : `npm run test:support-client` (89 vérifications : prise simultanée, accès refusés, désactivation, export, import hostile…) et `npm run test:chat-support`. Vérifié en plus dans un vrai Chrome avec deux conseillers, un client, l'administrateur et un téléphone.
