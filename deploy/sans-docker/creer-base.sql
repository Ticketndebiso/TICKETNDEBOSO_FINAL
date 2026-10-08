-- Ticket Nde Biso — création de VOTRE base MySQL et de son utilisateur.
-- À exécuter UNE fois en administrateur MySQL :   sudo mysql < creer-base.sql
-- (ou collez ces lignes dans phpMyAdmin / la console de votre hébergeur).
--
-- AVANT : remplacez  MOT_DE_PASSE_A_CHANGER  par un mot de passe long (ex. : openssl rand -hex 24).
-- Les tables sont créées automatiquement par l'application au premier démarrage.

CREATE DATABASE IF NOT EXISTS ticketndebiso CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- 1) Application installée SANS Docker sur ce serveur (route C) :
CREATE USER IF NOT EXISTS 'tnb'@'localhost' IDENTIFIED BY 'MOT_DE_PASSE_A_CHANGER';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES ON ticketndebiso.* TO 'tnb'@'localhost';
CREATE USER IF NOT EXISTS 'tnb'@'127.0.0.1' IDENTIFIED BY 'MOT_DE_PASSE_A_CHANGER';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES ON ticketndebiso.* TO 'tnb'@'127.0.0.1';

-- 2) Application dans Docker sur ce serveur, MySQL hors Docker (route B, même serveur) :
--    les conteneurs arrivent depuis le réseau Docker 172.16.0.0/12.
CREATE USER IF NOT EXISTS 'tnb'@'172.%' IDENTIFIED BY 'MOT_DE_PASSE_A_CHANGER';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES ON ticketndebiso.* TO 'tnb'@'172.%';

-- 3) Application sur UN AUTRE serveur (base séparée) : remplacez 203.0.113.10 par l'IP du serveur de l'application
--    et exigez le chiffrement (puis MYSQL_SSL=true côté application).
-- CREATE USER IF NOT EXISTS 'tnb'@'203.0.113.10' IDENTIFIED BY 'MOT_DE_PASSE_A_CHANGER' REQUIRE SSL;
-- GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, INDEX, DROP, REFERENCES ON ticketndebiso.* TO 'tnb'@'203.0.113.10';

FLUSH PRIVILEGES;

-- Vérification :  SHOW GRANTS FOR 'tnb'@'localhost';
