# Design commun et réglages d'affichage (révision 3.10.93)

Cette révision affine le design de **toute** la plateforme (site public, espace client, administration, équipe de direction, organisateurs) sans changer sa structure ni les couleurs de la marque. Le numéro affiché reste **3.10.92**.

## Ce qui change pour les utilisateurs

| Sujet | Avant | Maintenant |
|---|---|---|
| Cartes | cadre épais de 2 px | filet fin et ombre douce ; relief léger au survol |
| Téléphone | un bloc de chiffres par ligne | deux blocs par ligne, textes qui ne dépassent plus, jauges masquées (le pourcentage reste affiché) |
| Tableaux défilants | rien n'indiquait qu'on pouvait faire défiler | ombre sur le bord où il reste du contenu |
| Très grands écrans | texte petit, contenu étiré | texte un cran plus grand dès 1536 px, largeur du contenu plafonnée à 1640 px |
| Chargement | écran vide avec un cercle | squelette de page (annoncé aux lecteurs d'écran) |
| Texte | police fixe | choix **A / A / A** : petit, normal, grand |
| Densité | une seule | **Aéré** ou **Compact** (plus d'informations par écran) |

## Réglages personnels « Affichage »

- Où : menu du compte (en haut à droite, une fois connecté) et pied de page du site public.
- Portée : ce navigateur seulement. Rien n'est envoyé au serveur ; le réglage est repris à la prochaine visite. **Rétablir** remet les valeurs par défaut.
- Technique : attributs `data-size` et `data-density` sur `<html>` (src/lib/display.ts) ; règles dans src/index.css. Aucun style en ligne : la politique CSP stricte de la production reste respectée.

## Pour les développeurs

- La couche de design est en fin de src/index.css (« Couche de design commune »). Elle est hors des couches Tailwind : elle passe donc devant les classes d'un écran. Pour qu'un écran y échappe, ajouter `!` à la fin de la classe (ex. `border-2!`).
- Un tableau de chiffres devient adaptatif en ajoutant `tnb-tiles grid grid-cols-2 gap-2 sm:gap-4 lg:grid-cols-4` à sa grille.
- Un champ dans une grille ou une ligne flexible ne force plus la largeur de la page (`min-width: 0` appliqué globalement).
- Test : `npm run test:affichage` (14 vérifications). Vérification visuelle faite dans un vrai Chrome : 86 captures de tous les espaces, puis 114 pages avec texte grand ou petit et densité compacte sur écrans de 360 et 768 px : aucun débordement horizontal.
