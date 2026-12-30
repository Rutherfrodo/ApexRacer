# APEX Racing — Budowanie i aktualizacje na Androidzie

Projekt Android znajduje się w folderze `android/` i działa w pełni offline w trybie pełnoekranowym (poziomym) z użyciem `WebViewAssetLoader`.

## Zasady bezkonfliktowych aktualizacji

Aby każda kolejna wersja nadpisywała poprzednią bez konfliktu w systemie Android:

1. **Nigdy nie zmieniaj `appId`** (`com.apexracing.game`) w pliku `/version.json`.
2. **Zawsze zwiększaj `versionCode` o +1** (np. `16` -> `17`) oraz aktualizuj `versionName` (np. `1.16.0` -> `1.17.0`) w `/version.json`.
3. Zaktualizuj również `CACHE_VERSION` w `/sw.js` (np. `apex-racing-v17`) dla wersji web/PWA.
4. **Podpisuj wszystkie wydania tym samym kluczem `.jks`**:
   - Skopiuj `android/keystore.properties.example` jako `android/keystore.properties` i uzupełnij dane swojego klucza.
   - Nigdy nie zmieniaj klucza dla kolejnych wersji (w przeciwnym razie Android odrzuci aktualizację błędem `INSTALL_FAILED_UPDATE_INCOMPATIBLE`).

## Synchronizacja i budowanie APK

1. Zsynchronizuj pliki gry i wersję do projektu Android:
   ```bash
   npm run android:sync
   ```
2. Otwórz folder `android/` w **Android Studio** (lub zbuduj z terminala przez Gradle):
   - Debug APK: `Build -> Build APK(s)` (lub `./gradlew assembleDebug`)
   - Release APK / AAB: `Build -> Generate Signed App Bundle / APK`
