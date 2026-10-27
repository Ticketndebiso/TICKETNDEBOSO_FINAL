# Mise en production avec PostgreSQL : protéger les données

Version 2.12.0 · 22 octobre 2026

**État réel du produit.** La version 2.12.0 stocke ses données dans **MySQL 8 ou MariaDB** (et dans un fichier pour les essais). **Elle ne sait pas encore parler à PostgreSQL.** Ce document décrit comment l'exploiter en sécurité quand ce support sera ajouté (chantier à planifier après la 2.12, avant ou après le module Formation), ce qu'il faut développer, et ce qui protège déjà les données quelle que soit la base.

## 1. Pourquoi PostgreSQL, et pourquoi pas obligatoirement

Les données les plus sensibles (noms, téléphones, coordonnées de paiement, détails du journal) sont **déjà chiffrées par l'application** (AES-256-GCM, clé `TNB_DATA_KEY`) avant d'arriver à la base. La base ne voit donc jamais ces champs en clair, quelle que soit sa marque. PostgreSQL apporte une défense en plus, pas la protection principale :

| Apport de PostgreSQL | Effet pour Ticket Nde Biso |
| --- | --- |
| Authentification SCRAM-SHA-256 (MD5 déprécié en 18) | mots de passe de la base non rejouables |
| Droits fins par rôle, schémas séparés | l'application ne peut ni créer ni supprimer de tables |
| Sécurité au niveau des lignes (RLS) | utile surtout si plusieurs applications partagent la base ; ici, une seule |
| Sauvegarde continue (archivage des journaux WAL) et retour à l'instant voulu (PITR) | perte maximale de quelques minutes après un incident, au lieu d'une nuit |
| Sommes de contrôle des pages, par défaut dès la version 18 | corruption silencieuse du disque détectée |
| Outils de sauvegarde mûrs (pgBackRest) : chiffrement du dépôt, vérification, copie hors site | restaurations testables |

Si vous restez sur MySQL 8.4 ou MariaDB, appliquez les mêmes règles (rôles, TLS, sauvegarde continue des journaux binaires, chiffrement du disque) : la section 3 s'y transpose.

**Version à viser : PostgreSQL 18** (supportée jusqu'au 14 novembre 2030). N'installez pas la 19 avant sa sortie finale et sa première mise à jour mineure. La 14 n'est plus corrigée après le 12 novembre 2026.

## 2. Ce qu'il faut développer (non fait)

1. Un module de stockage `server/store-postgres.mjs`, sur le modèle de `store-mysql.mjs` (288 lignes) et du noyau commun `store-core.mjs` : une table par collection, une colonne `data JSONB`, les colonnes de recherche, des transactions, `INSERT … ON CONFLICT DO UPDATE`.
2. La dépendance `pg` (comme `mysql2` aujourd'hui), la variable `POSTGRES_URL`, TLS vérifié (`sslmode=verify-full`).
3. L'import depuis la base actuelle (JSON ou MySQL), avec comptage et contrôle des sceaux.
4. Un service PostgreSQL dans l'intégration continue, et les tests existants rejoués sur cette base.
5. Les fichiers de déploiement (Docker, Synology, sans Docker) avec PostgreSQL à la place de MySQL.

Ordre de grandeur : quelques jours de développement et d'essais. Tant que ce n'est pas fait et testé sous coupure (comme MySQL l'a été), ne mettez pas PostgreSQL en production.

## 3. Architecture cible

| Élément | Réglage |
| --- | --- |
| Serveurs | l'application et PostgreSQL sur des machines (ou conteneurs) séparés, réseau privé ; **aucun port PostgreSQL ouvert sur Internet** |
| Écoute | `listen_addresses` limitée à l'adresse privée de la base |
| Chiffrement du transport | `ssl = on`, certificat de l'autorité interne ; côté application `verify-full` |
| Authentification | `password_encryption = scram-sha-256` ; `pg_hba.conf` : seulement `hostssl … scram-sha-256` depuis l'adresse de l'application |
| Rôles | `tnb_migrateur` (crée les tables, utilisé seulement aux mises à jour), `tnb_app` (lecture, écriture, sans création ni suppression de tables), `tnb_sauvegarde` (sauvegardes) ; aucun usage du super-utilisateur par l'application |
| Journalisation | `log_connections`, `log_disconnections`, `log_statement = 'ddl'`, `log_min_duration_statement` ; journaux envoyés hors du serveur |
| Disque | chiffré (LUKS ou équivalent du fournisseur) : PostgreSQL de la communauté n'a pas de chiffrement transparent intégré |
| Sauvegarde | pgBackRest : complète chaque semaine, différentielle chaque jour, journaux WAL archivés en continu, dépôt chiffré, copie dans un autre site |
| Réplique | une base de secours dans un autre lieu (réplication par flux) dès que le budget le permet |

Exemples de réglages (à adapter, sans valeur secrète) :

```conf
# postgresql.conf
listen_addresses = '10.0.0.5'
ssl = on
password_encryption = scram-sha-256
wal_level = replica
archive_mode = on
archive_command = 'pgbackrest --stanza=tnb archive-push %p'
log_connections = on
log_disconnections = on
log_statement = 'ddl'
```

```conf
# pg_hba.conf : rien d'autre que l'application, en TLS
hostssl  tnb  tnb_app        10.0.0.4/32  scram-sha-256
hostssl  tnb  tnb_migrateur  10.0.0.4/32  scram-sha-256
```

```sql
-- Droits : l'application lit et écrit, ne modifie pas la structure
REVOKE ALL ON SCHEMA public FROM PUBLIC;
CREATE ROLE tnb_app LOGIN PASSWORD '…';          -- mot de passe long, hors du dépôt
GRANT CONNECT ON DATABASE tnb TO tnb_app;
GRANT USAGE ON SCHEMA public TO tnb_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO tnb_app;
ALTER DEFAULT PRIVILEGES FOR ROLE tnb_migrateur IN SCHEMA public
  GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO tnb_app;
```

## 4. Les trois clés à ne pas confondre

| Clé | Protège | Perdue ou changée |
| --- | --- | --- |
| `TNB_DATA_KEY` (application) | champs sensibles chiffrés, sceaux de l'argent, sauvegardes chiffrées | **toutes les données chiffrées deviennent illisibles : elle ne change jamais**, copie hors serveur obligatoire |
| Clé du dépôt pgBackRest | sauvegardes de la base | sauvegardes inutilisables : copie séparée |
| Clé du disque (LUKS) | le disque du serveur de base | disque illisible au démarrage : copie séparée |

Rangez les trois dans un coffre de mots de passe, avec une copie papier sous clé.

## 5. Objectifs de reprise après incident

| Incident | Perte maximale visée (RPO) | Remise en service visée (RTO) | Moyen |
| --- | --- | --- | --- |
| Erreur humaine, mauvaise suppression | quelques minutes | 1 à 2 h | retour à l'instant voulu (PITR) |
| Panne du serveur de base | quelques minutes (réplique) ou la dernière archive | 30 min à 2 h | réplique promue, ou restauration |
| Disque corrompu | quelques minutes | 1 à 3 h | sommes de contrôle, restauration |
| Perte du site | selon la copie hors site | 4 à 24 h | dépôt de sauvegarde distant |
| Rançongiciel | selon la dernière sauvegarde saine | 4 à 24 h | copie hors site en écriture seule |

Ces valeurs sont des objectifs à confirmer par un exercice réel, pas des garanties.

## 6. Passer de MySQL ou du fichier à PostgreSQL (le jour venu)

1. Faire une sauvegarde complète et en garder une copie hors serveur.
2. Annoncer une fenêtre de maintenance ; mettre la vente en ligne en pause (`PAYMENT_PROVIDER=off`).
3. Exporter l'état de l'application ; l'importer dans PostgreSQL avec `TNB_VERIFY_TRACKING=1`.
4. Comparer : nombre d'événements, de billets, de commandes, de reversements ; solde attendu du compte d'encaissement ; sceaux des commandes et des reversements.
5. Démarrer l'application sur PostgreSQL, faire un paiement réel de 1 $ et un scan.
6. Garder l'ancienne base en lecture seule pendant 30 jours : c'est le retour arrière.

## 7. Exercice de restauration (chaque mois)

1. Restaurer la dernière sauvegarde sur une machine vide.
2. Démarrer l'application avec la clé `TNB_DATA_KEY` de production sur cette copie, sans paiement actif.
3. Vérifier qu'un billet récent se contrôle et que les totaux de l'onglet Finance sont ceux de la veille.
4. Noter la durée : c'est votre vrai RTO.

## 8. Liste avant ouverture

- [ ] Support PostgreSQL développé, relu et testé sous coupure et disque plein
- [ ] PostgreSQL 18, dernière mise à jour mineure, non exposé à Internet
- [ ] TLS vérifié, SCRAM, rôles séparés, aucun super-utilisateur dans l'application
- [ ] Disque chiffré ; trois clés rangées hors du serveur
- [ ] Sauvegarde complète + journaux WAL, dépôt chiffré, copie hors site
- [ ] Un exercice de restauration réussi, durée notée
- [ ] Surveillance : espace disque, retard de réplication, échecs de connexion, âge de la dernière sauvegarde
- [ ] Journaux de la base envoyés hors du serveur

## Sources

- [Fin de vie de PostgreSQL 14 et versions supportées (wz-it, octobre 2026)](https://wz-it.com/en/blog/postgresql-14-end-of-life-upgrade-guide/) : versions 14 à 18, dates de fin, sommes de contrôle par défaut en 18, MD5 déprécié, SCRAM-SHA-256.
