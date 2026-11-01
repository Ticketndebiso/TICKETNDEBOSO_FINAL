# Logos des partenaires de confiance sur la page d'accueil (versions 2.5.0 et 2.7.0)

La page d'accueil peut afficher une section **« Ils nous font confiance »** : les logos de vos partenaires
(salles, radios, sponsors, opérateurs…), cliquables vers leur site. Vous la gérez **à la main, avec Visual
Studio Code** (ou tout éditeur de texte) : pas de formulaire, pas de redémarrage. Tant qu'aucun logo n'est
publié, la section n'apparaît pas.

![Section « Ils nous font confiance » sur la page d'accueil](images/partenaires/accueil-partenaires.png)

> **Depuis la 2.7.0, le plus simple** : **Administration › Personnalisation › Partenaires** → nom, lien
> `https://` facultatif, image (toute taille : elle est adaptée automatiquement ; un SVG est converti en PNG) → **Ajouter**. Le bouton
> **Retirer** enlève un logo. La section « Ils nous font confiance » est toujours visible sur la page d'accueil ;
> sans logo, elle invite les entreprises à devenir partenaires. La méthode par dossier ci-dessous reste valable.

![Administration : ajout et retrait des logos](images/v270/admin-logos.png)

| Sans logo | Avec logos |
|---|---|
| ![Accueil sans logo : invitation à devenir partenaire](images/v270/accueil-confiance-vide.png) | ![Accueil avec logos](images/v270/accueil-confiance.png) |

## 1. Où se trouve le dossier

Le serveur lit le dossier **`partenaires`** à l'intérieur de son dossier de données (`DATA_DIR`). Il le crée au
premier démarrage de la version 2.5.0, avec un mode d'emploi (`LISEZMOI.txt`) et un exemple
(`partenaires.exemple.json`).

| Installation | Dossier à ouvrir dans VS Code |
|---|---|
| XAMPP / Windows (paquet prêt à lancer) | dossier `data\partenaires` à côté de `demarrer-xampp.bat` (ex. `C:\TicketNdeBiso\data\partenaires`) |
| Synology (Container Manager) | `/volume1/docker/ticketndebiso/deploy/synology/data/partenaires` (File Station : `docker › ticketndebiso › deploy › synology › data › partenaires`) |
| VPS ou serveur avec Docker | `/opt/ticketndebiso/deploy/data/partenaires` (dossier `data` à côté du `docker-compose`) |
| Sans Docker (systemd) | `/var/lib/ticketndebiso/partenaires` |
| Railway / autre PaaS | variable `PARTNERS_DIR` pointant dans le volume (voir le guide de déploiement) |

Un autre emplacement se choisit avec la variable `PARTNERS_DIR` dans le fichier `.env`.

## 2. Préparer les logos

- Formats : **PNG** (idéal, fond transparent), **SVG**, **WebP** ou **JPEG** ; **1 Mo au plus** par logo.
- Taille conseillée : environ **400 × 200 pixels**, logo centré, sans grande marge.
- Nom de fichier **simple** : lettres, chiffres, tirets, sans espace ni accent (`radio-okapi.png`, `salle-lumiere.svg`).
- Les logos s'affichent en gris et reprennent leurs couleurs au survol : ils restent harmonieux quelle que soit leur couleur.
- N'utilisez que des logos que vos partenaires vous ont **autorisé** à afficher (accord écrit ou e-mail).

## 3. Pas à pas avec Visual Studio Code

> Les vues de VS Code ci-dessous sont des **illustrations schématiques** (pas des captures de votre écran) ;
> les captures du site, elles, sont réelles.

![Le dossier partenaires ouvert dans Visual Studio Code](images/partenaires/vscode-dossier.png)

1. **Ouvrir le dossier** : VS Code → *Fichier › Ouvrir le dossier…* → choisissez le dossier `partenaires` du tableau ci-dessus.
   - Serveur distant (VPS) : installez l'extension **Remote - SSH**, puis *F1 › Remote-SSH: Connect to Host…* et ouvrez le dossier sur le serveur.
   - Synology : activez SSH (Panneau de configuration › Terminal & SNMP) et faites de même, ou copiez les fichiers avec File Station.
2. **Copier les logos** : glissez vos images dans le panneau de gauche (Explorateur) de VS Code.
3. **Créer la liste** : clic droit sur `partenaires.exemple.json` › *Copier*, puis *Coller*, et renommez la copie en **`partenaires.json`**.
4. **Remplir la liste** : un bloc par partenaire, dans l'ordre d'affichage.

```json
{
  "titre": "Ils nous font confiance",
  "partenaires": [
    { "nom": "Salle Lumière", "logo": "salle-lumiere.png", "lien": "https://www.salle-lumiere.cd" },
    { "nom": "Radio Okapi FM", "logo": "radio-okapi.svg", "lien": "https://www.exemple.cd" },
    { "nom": "Imprimerie du Fleuve", "logo": "imprimerie-fleuve.png" }
  ]
}
```

   - `nom` : affiché sous le logo et lu par les lecteurs d'écran (60 caractères au plus).
   - `logo` : le nom **exact** du fichier dans le dossier (majuscules comprises).
   - `lien` : facultatif, doit commencer par `https://` (s'ouvre dans un nouvel onglet).
   - `titre` : facultatif, titre de la section.
   - Respectez les **virgules** entre les blocs et **aucune virgule après le dernier** : VS Code souligne en rouge toute erreur.

![partenaires.json dans VS Code : liste, erreur de virgule signalée](images/partenaires/vscode-json.png)

5. **Enregistrer** (Ctrl + S). Le site se met à jour en **30 secondes au plus**, sans redémarrage. Rechargez la page d'accueil.

Sans fichier `partenaires.json`, **toutes** les images du dossier sont affichées par ordre alphabétique, avec un nom
tiré du nom de fichier : pratique pour un premier essai.

Pour **retirer** un partenaire : supprimez son bloc dans `partenaires.json` (et, si vous voulez, son image).

## 4. Vérifier depuis l'administration

**Administration › Personnalisation** montre le nombre de logos affichés, leurs vignettes et, s'il y en a, les
**problèmes** relevés (fichier introuvable, image trop lourde, virgule manquante, lien non `https://`…).
Le bouton **« Revérifier le dossier »** relit le dossier immédiatement.

![Vérification des logos dans l'administration](images/partenaires/admin-partenaires.png)

## 5. Sécurité

Le serveur ne fait pas aveuglément confiance au dossier :

- seuls des noms de fichiers simples sont acceptés (pas de `..`, pas de sous-dossier, pas de lien vers un autre dossier) : personne ne peut se servir de cette fonction pour lire un autre fichier du serveur ;
- le contenu de chaque image est vérifié (une page web renommée en `.png` est refusée) ;
- les SVG contenant du script sont refusés, et tous les SVG sont servis avec une politique de sécurité qui interdit tout script ;
- les liens `javascript:` et autres sont retirés ; seuls `http(s)://` sont gardés ;
- 40 logos et 1 Mo par logo au plus ; seuls les logos de la liste sont servis.

Ces règles sont vérifiées à chaque version par `server/tests/partenaires.test.mjs`.
