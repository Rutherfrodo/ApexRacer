# APEX Racing — Budowanie APK w GitHub Actions i aktualizacje na Androidzie

Projekt zawiera gotowy workflow **`.github/workflows/android-build.yml`**, który automatycznie buduje plik **`.apk`** w zakładce **Actions** na GitHubie (przy każdym pushu do `main`/`master`, tagu `v*` oraz ręcznie przez przycisk **Run workflow**).

## Jak pobrać APK z GitHuba

1. Wypchnij pliki na GitHub (np. do gałęzi `main`).
2. Wejdź w zakładkę **Actions** → wybierz workflow **Build Android APK**.
3. Po zakończeniu buildu pobierz plik z sekcji **Artifacts** (`ApexRacing-v1.16.0-c16-apk`).
4. Jeśli utworzysz tag (np. `git tag v1.16.0 && git push --tags`), plik `.apk` automatycznie trafi także do **Releases**.

## Zasady bezkonfliktowych aktualizacji

Aby każda kolejna wersja nadpisywała poprzednią bez konfliktu w systemie Android:

1. **Nigdy nie zmieniaj `appId`** (`com.apexracing.game`) w pliku `/version.json`.
2. **Zawsze zwiększaj `versionCode` o +1** (np. `16` → `17`) i aktualizuj `versionName` (np. `1.16.0` → `1.17.0`) w `/version.json`.
3. Zaktualizuj `CACHE_VERSION` w `/sw.js` dla wersji web/PWA.
4. **Stały klucz podpisu (zalecane dla wydań Release)**:
   - Domyślnie (bez sekretów) GitHub Actions buduje **debug APK** (`app-debug.apk`).
   - Jeśli chcesz budować podpisany **release APK**, dodaj w GitHubie (**Settings → Secrets and variables → Actions**) 4 sekrety:
     - `ANDROID_KEYSTORE_BASE64` (zawartość pliku `.jks` zakodowana w base64: `base64 -w0 release.jks`)
     - `ANDROID_KEYSTORE_PASSWORD`
     - `ANDROID_KEY_ALIAS`
     - `ANDROID_KEY_PASSWORD`
   - Zawsze używaj **tego samego klucza**, inaczej Android odrzuci aktualizację błędem `INSTALL_FAILED_UPDATE_INCOMPATIBLE`.

## Synchronizacja i budowanie lokalnie (opcjonalnie)

```bash
npm run android:sync
```

Następnie otwórz folder `android/` w **Android Studio** lub uruchom w nim `gradle assembleDebug`.
