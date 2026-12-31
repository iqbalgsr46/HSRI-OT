# Panduan Build Android & Release APK

## 1. Prasyarat Toolchain (Windows)

| Komponen | Versi Teruji | Lokasi / Catatan |
| --- | --- | --- |
| **Node.js / npm** | Node 20+ | Untuk Vite, TypeScript, dan `@tauri-apps/cli` |
| **Rust (`rustup`)** | `rustc 1.101.0` | Target wajib: `aarch64-linux-android` (opsional `armv7-linux-androideabi`) |
| **JDK** | OpenJDK 21 | `C:\Program Files\Android\Android Studio\jbr` |
| **Android SDK** | Platform `35` & `37.0` | `%LOCALAPPDATA%\Android\Sdk` |
| **Android NDK** | `27.3.13750724` | `%LOCALAPPDATA%\Android\Sdk\ndk\27.3.13750724` |

## 2. Konfigurasi 16KB Page Alignment

`src-tauri/.cargo/config.toml` sudah mengatur linker flag untuk kompatibilitas perangkat Android modern (Android 15/16+):

```toml
[target.aarch64-linux-android]
rustflags = ["-C", "link-arg=-Wl,-z,max-page-size=16384"]
```

## 3. Native Android Excel Bridge (`MainActivity.kt`)

File `src-tauri/gen/android/app/src/main/java/id/hsri/absensi/MainActivity.kt` menambahkan `window.HsriAndroid`:
- **`saveExcelToDownloads(fileName, base64Data)`**:
  - Android 10+ (API 29+): menulis ke `Download/Absensi_PT_HSRI/` via `MediaStore.Downloads` (tanpa izin penyimpanan tambahan).
  - Android 7–9: menulis ke folder publik `Downloads/Absensi_PT_HSRI/`.
- **`shareExcel(fileName, base64Data)`**: menulis ke `cacheDir/exports/` lalu membuka `Intent.ACTION_SEND` menggunakan `FileProvider` (`${applicationId}.fileprovider`).

## 4. Perintah Build APK Release (`arm64-v8a`)

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
$env:NDK_HOME = "$env:ANDROID_HOME\ndk\27.3.13750724"
$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:JAVA_HOME\bin;$env:ANDROID_HOME\platform-tools;$env:PATH"

# Pastikan semua test Rust lulus
Set-Location src-tauri; cargo test --lib; Set-Location ..

# Build APK release teroptimasi (LTO, stripped)
npx tauri android build --apk --target aarch64
```

Output build:
`src-tauri\gen\android\app\build\outputs\apk\universal\release\app-universal-release.apk`

Salinan praktis untuk pengujian pribadi diletakkan di `releases/HSRI-OT.apk` (diabaikan oleh `.gitignore`).

## 5. Verifikasi Signature APK

```powershell
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"
& "$env:LOCALAPPDATA\Android\Sdk\build-tools\35.0.0\apksigner.bat" verify --print-certs releases\HSRI-OT.apk
```

## 6. Signing untuk Rilis Publik (Google Play Store)

Saat ini konfigurasi `release` pada `src-tauri/gen/android/app/build.gradle.kts` memakai debug keystore agar bisa langsung dipasang (sideload) di HP pribadi. Untuk rilis publik:
1. Buat keystore pribadi dengan `keytool -genkey -v -keystore hsri-ot-release.jks -keyalg RSA -keysize 2048 -validity 10000 -alias hsri-ot`.
2. Simpan credential di file `keystore.properties` (jangan di-commit ke git).
3. Arahkan `signingConfigs.create("release")` di `build.gradle.kts` ke keystore tersebut.
