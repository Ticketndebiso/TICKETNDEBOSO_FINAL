# Rotation de la clé de chiffrement `TNB_DATA_KEY` (3.10.93)

`TNB_DATA_KEY` protège : la clé de signature des billets, les secrets de double authentification, les champs sensibles de la base
(noms, téléphones, comptes Mobile Money…), les clés des pièces justificatives, les sauvegardes, et sert de base aux sceaux
d'intégrité (commandes, reversements, validations) et à la chaîne du journal d'audit.

**Quand la changer** : au moins une fois par an, quand une personne qui la connaissait quitte l'entreprise, ou dès qu'une fuite est soupçonnée.

## Procédure (sans interruption notable, un seul redémarrage)

1. **Sauvegardez d'abord** : Administration → Sauvegardes → « Créer une sauvegarde », puis téléchargez-la (et les pièces : bouton « Pièces »).
2. Générez la nouvelle clé : `npm run cle:generer` (ou `openssl rand -hex 32`). Rangez-la dans un coffre de mots de passe, **à part** du serveur.
3. Dans la configuration du serveur (Railway : Variables) :
   - `TNB_DATA_KEY_PREVIOUS` = l'**ancienne** clé ;
   - `TNB_DATA_KEY` = la **nouvelle** clé.
4. Redémarrez. Au démarrage le serveur lit tout avec l'ancienne clé et **ré-écrit tout avec la nouvelle** :
   secrets, champs sensibles de toute la base, sceaux des commandes et des reversements, chaîne des validations, chaîne du journal d'audit,
   sauvegardes et copies du jour chiffrées. Les pièces justificatives ne sont pas ré-écrites (seule leur clé l'est) : c'est rapide.
5. Le journal du serveur doit afficher **« Rotation terminée : vous pouvez RETIRER TNB_DATA_KEY_PREVIOUS »**.
   Retirez alors `TNB_DATA_KEY_PREVIOUS`, redémarrez, et **détruisez l'ancienne clé**.

## Si le journal affiche « Rotation incomplète »

Le serveur ne « répare » jamais en silence : un sceau de commande ou de reversement déjà invalide (enregistrement modifié directement dans la base)
ou un journal d'audit déjà rompu reste tel quel et est signalé. **Gardez `TNB_DATA_KEY_PREVIOUS`** tant que ces points ne sont pas expliqués
(Administration → Audit → Vérifier le journal), car les anciennes sauvegardes chiffrées avec l'ancienne clé en ont besoin.

## Ce qu'il ne faut jamais faire

- Changer `TNB_DATA_KEY` **sans** mettre l'ancienne dans `TNB_DATA_KEY_PREVIOUS` : le serveur refuse de démarrer (données illisibles).
- Perdre la clé : les données chiffrées, les pièces et les sauvegardes deviennent illisibles. Il n'existe aucun moyen de les récupérer.
- Garder la clé dans les mêmes sauvegardes que les données qu'elle protège.
