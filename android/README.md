# Ticket Nde Biso (agents) (Android)

Application des agents de contrôle : scan des QR code des billets Ticket Nde Biso au portique, avec mode hors ligne.

- APK prêt à installer : onglet **Releases** du dépôt (compilé par GitHub Actions, `.github/workflows/android.yml`).
- Installation et configuration : [docs/DEPLOIEMENT.md](../docs/DEPLOIEMENT.md#6-application-android-kolapass-scan-agents).
- Compilation locale (sans GitHub) : voir ci-dessous.

Depuis la 3.0.0, l'application reconnaît les **invitations des hôtes** : « INVITATION OK », « TROP TÔT » (avant 12 h avant l'événement), « INVITATION EXPIRÉE » (48 h après), alerte si l'invité avait décliné ; la fenêtre est aussi contrôlée hors ligne.

Sources : `app/src/main/java/cd/kolapass/scan/`
- `LoginActivity.kt` — connexion, mot de passe provisoire.
- `ScanActivity.kt` — caméra (CameraX + ML Kit), résultat plein écran, hors ligne, synchronisation.
- `Api.kt` — appels au serveur (cookie de session, en-tête anti-CSRF).
- `Store.kt` — préférences, liste des billets en cache, file des scans hors ligne.

Signature : clé de production fournie par les secrets GitHub `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS` (sinon clé de test).

## Compiler l'APK sur votre ordinateur (sans GitHub)

1. Installez **Android Studio** (il fournit le JDK 17 et le SDK Android 35).
2. Ouvrez le dossier `android/` dans Android Studio et laissez-le terminer la synchronisation Gradle.
3. Dans un terminal (Android Studio → Terminal), indiquez votre clé de signature, puis compilez :

   Windows (PowerShell) :
   ```powershell
   $env:KEYSTORE_FILE="C:\chemin\kolapass-release.jks"
   $env:KEYSTORE_PASSWORD="mot de passe du fichier .jks"
   $env:KEY_ALIAS="alias de la clé"
   $env:KEY_PASSWORD="mot de passe de la clé"
   $env:VERSION_NAME="3.0.0"; $env:VERSION_CODE="20261008"
   .\gradlew.bat assembleRelease
   ```
   macOS / Linux : mêmes variables avec `export NOM=valeur`, puis `./gradlew assembleRelease`.
4. L'APK signé se trouve dans `app/build/outputs/apk/release/app-release.apk`.

Gardez **toujours la même clé** (`kolapass-release.jks`) : un APK signé avec une autre clé ne peut pas mettre à jour l'application déjà installée sur les téléphones. `VERSION_CODE` doit augmenter à chaque nouvelle version.
