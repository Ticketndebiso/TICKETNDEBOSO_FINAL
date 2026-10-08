# Ticket Nde Biso (agents) (Android)

Application des agents de contrôle : scan des QR code des billets Ticket Nde Biso au portique, avec mode hors ligne.

- APK prêt à installer : onglet **Releases** du dépôt (compilé par GitHub Actions, `.github/workflows/android.yml`).
- Installation et configuration : [docs/DEPLOIEMENT.md](../docs/DEPLOIEMENT.md#6-application-android-kolapass-scan-agents).
- Compilation locale : `./gradlew assembleRelease` (JDK 17 + SDK Android 35).

Sources : `app/src/main/java/cd/kolapass/scan/`
- `LoginActivity.kt` — connexion, mot de passe provisoire.
- `ScanActivity.kt` — caméra (CameraX + ML Kit), résultat plein écran, hors ligne, synchronisation.
- `Api.kt` — appels au serveur (cookie de session, en-tête anti-CSRF).
- `Store.kt` — préférences, liste des billets en cache, file des scans hors ligne.

Signature : clé de production fournie par les secrets GitHub `KEYSTORE_BASE64`, `KEYSTORE_PASSWORD`, `KEY_ALIAS` (sinon clé de test).
