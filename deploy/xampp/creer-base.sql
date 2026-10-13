-- Ticket Nde Biso : base et utilisateur dans la MariaDB de XAMPP.
-- phpMyAdmin (http://localhost/phpmyadmin) → onglet « Importer » → ce fichier → « Importer ».
-- Ou : C:\xampp\mysql\bin\mysql.exe -u root -p < creer-base.sql
--
-- ► EN LIGNE : remplacez d'abord Tnb-Local-2026 (4 fois) par un mot de passe long, le même que
--   MYSQL_PASSWORD dans en-ligne.env. Les tables sont créées par le serveur au premier démarrage.

CREATE DATABASE IF NOT EXISTS ticketndebiso CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

CREATE USER IF NOT EXISTS 'tnb'@'localhost' IDENTIFIED BY 'Tnb-Local-2026';
CREATE USER IF NOT EXISTS 'tnb'@'127.0.0.1' IDENTIFIED BY 'Tnb-Local-2026';
ALTER USER 'tnb'@'localhost' IDENTIFIED BY 'Tnb-Local-2026';
ALTER USER 'tnb'@'127.0.0.1' IDENTIFIED BY 'Tnb-Local-2026';

-- Droits limités à cette base (pas d'accès aux autres bases de XAMPP).
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, INDEX ON ticketndebiso.* TO 'tnb'@'localhost';
GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, INDEX ON ticketndebiso.* TO 'tnb'@'127.0.0.1';
FLUSH PRIVILEGES;
