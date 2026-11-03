# Journal d'audit (version 2.13.0)

Objectif : pouvoir reconstituer, après un incident (erreur, fraude, panne), **qui a fait quoi, quand et depuis où**, avec la certitude que l'historique n'a pas été retouché.

## Ce qui est enregistré

Chaque action importante laisse une ligne : création et modification de comptes, événements, ventes au guichet, commandes en ligne, remboursements, reversements et chacune de leurs validations, comptes Mobile Money de l'entreprise, sauvegardes et restaurations, archivage, paramètres, changements de mot de passe et de double authentification, **connexions et déconnexions du personnel**, commandes de secours sur le serveur, et les **consultations, exports et vérifications du journal lui-même**.

Une ligne contient : numéro d'ordre, date (UTC), compte, rôle, action, détail, adresse, numéro de requête (en-tête `X-Request-Id` de la réponse), empreintes.

Les scans de billets ont leur propre journal (onglet « Journal des scans »). Les connexions des clients ne sont pas inscrites (leur dernière connexion est conservée sur leur compte), pour que le journal reste lisible.

## Pourquoi on ne peut pas le modifier

- Aucune route de l'API ne modifie ou ne supprime une ligne (le test envoie des PUT, PATCH, DELETE et POST : tous refusés, historique inchangé).
- Chaque ligne porte l'empreinte de la précédente (`prev`) et la sienne (`hash`, HMAC-SHA256 avec une clé dérivée de `TNB_DATA_KEY`). Modifier, effacer, ajouter, échanger ou copier une ligne directement dans la base casse la chaîne.
- Le point de tête (`auditHead`) détecte la suppression des lignes les plus récentes.
- Une **restauration de sauvegarde conserve le journal en vigueur** (elle ne ramène pas un vieux journal) et y ajoute sa propre ligne.
- Le journal n'est plus coupé à 5 000 lignes. Un plafond de mémoire très haut (200 000 lignes) subsiste ; les lignes retirées sont rappelées par `auditBase`, la vérification reste valable. Conservez des exports CSV réguliers hors du serveur.

## Qui peut le lire

L'administrateur et le chef d'entreprise (celui-ci contrôle l'administrateur). Les autres rôles reçoivent 403. Onglet **Journal d'audit** : filtres (texte, compte, rôle, action, dates), pagination, bouton **Vérifier l'intégrité**, export CSV (séparateur « ; », formules neutralisées).

API : `GET /api/audit`, `GET /api/audit/verify`, `GET /api/audit/export.csv`.

## Ce que fait la vérification

Elle recalcule toute la chaîne et signale : ligne modifiée, détail modifié, auteur modifié, ligne supprimée (milieu, début ou fin), ligne ajoutée ou déplacée, ligne sans empreinte au milieu du journal. Elle indique le numéro d'ordre concerné.

**En cas d'anomalie** : exporter le journal d'abord, ne rien restaurer avant copie, réunir chef d'entreprise, administrateur et exploitant technique, noter la décision.

## Limites à connaître

- **Vie privée** : après la durée de conservation, adresses IP et certains détails de ventes sont masqués (et, sur demande de suppression d'un client, son nom). La chaîne reste valable : elle couvre l'empreinte du détail écrit à l'origine, pas son texte. Ces lignes sont comptées « données masquées » à la vérification. C'est le seul cas où le texte affiché change, et il est lui-même tracé (« Conservation des données »).
- **Sans `TNB_DATA_KEY`** (essais uniquement) l'empreinte est un SHA-256 que quelqu'un qui modifie la base peut recalculer. La production exige la clé.
- Quelqu'un qui a **la clé et la base** peut recalculer une chaîne entière : la protection est organisationnelle (clé conservée à part, exports hors du serveur, vérification hebdomadaire par deux personnes différentes).
- Les lignes d'avant l'activation du chaînage sont affichées « sans empreinte » : elles ne sont pas protégées.
- Les tests MySQL n'ont pas pu être rejoués dans cet environnement : le stockage MySQL range les valeurs `auditHead` et `auditBase` dans `tnb_meta` comme les autres réglages, à vérifier au premier démarrage sur MySQL.

Test : `node server/tests/journal-audit.test.mjs` (61 vérifications).
