<div align="center">

# HSRI OT

**Aplikasi mobile Android pencatat absensi, jam lembur, dan export Excel `.xlsx` realtime**  
berbasis **Rust + Tauri v2** &mdash; ringan, cepat, dan **100% offline-first**.

[![Build Android APK](https://github.com/iqbalgsr46/HSRI-OT/actions/workflows/build-android-apk.yml/badge.svg)](https://github.com/iqbalgsr46/HSRI-OT/actions/workflows/build-android-apk.yml)
![Version](https://img.shields.io/badge/version-v1.2.0-79e4c1?style=flat)
![Platform](https://img.shields.io/badge/Android-arm64--v8a%20%7C%207.0+-0d1413?style=flat&logo=android&logoColor=white)
![Stack](https://img.shields.io/badge/Rust%20%2B%20Tauri-v2-e05d44?style=flat&logo=rust&logoColor=white)
![Offline First](https://img.shields.io/badge/mode-offline--first-2563eb?style=flat)

**[Unduh APK Terbaru (`HSRI-OT.apk`)](https://github.com/iqbalgsr46/HSRI-OT/releases/download/latest/HSRI-OT.apk)** &bull; **[Halaman Release](https://github.com/iqbalgsr46/HSRI-OT/releases/tag/latest)** &bull; **[Dokumentasi PRD](PRD.md)** &bull; **[Arsitektur](docs/ARCHITECTURE.md)**

</div>

---

## Tentang Aplikasi

**HSRI OT** dirancang untuk karyawan individu (1 akun) yang bekerja dengan sistem **tutup buku tanggal 25** dan membutuhkan rekap lembur yang rapi tanpa ribet mencatat manual setiap hari.

Cukup isi **jam pulang** (atau balas langsung lewat notifikasi Android ala WhatsApp), maka jam lembur, estimasi gaji bulanan, dan file Excel `.xlsx` berformat laporan HR (`Rekap Support`) langsung diperbarui secara otomatis.

## Fitur Utama

| Fitur | Keterangan |
| --- | --- |
| **Alur Aplikasi Lengkap** | Splash screen halus, onboarding 3 halaman, dan autentikasi lokal (Daftar / Login nama & status yayasan/kontrak) |
| **Catat Jam Pulang Otomatis** | Konversi jam pulang menjadi jam lembur harian/libur secara otomatis, lengkap dengan dukungan shift lintas tengah malam |
| **Kalender Realtime 7 Kolom** | Tampilan `Sen–Min` periode tutup buku `26–25` dengan pembeda warna hari kerja, Sabtu, Minggu/Libur Nasional (`2025–2027`), dan penanda hari ini |
| **Dashboard & Rekap Gaji** | Perhitungan otomatis Gaji Pokok + OT Biasa + OT Libur, tabel absensi/lembur, serta ringkasan visual bulanan |
| **Export Excel `.xlsx` Realtime** | Core Rust (`rust_xlsxwriter`) membangun workbook 2 sheet (`Rekap Support` + `Rekap Gaji`) dengan rumus aktif (`COUNTIF`, `SUM`, `DATEDIF`, link lintas-sheet), nilai *cached*, merge, warna, freeze panes, dan kolom tersembunyi |
| **Asisten AI Offline (Rust)** | Parsing bahasa natural Bahasa Indonesia langsung di perangkat (contoh: `"pulang setengah sepuluh"`, `"kemarin sakit"`, `"total gaji bulan ini"`), insight kebiasaan, dan prediksi tutup buku |
| **Notifikasi Cerdas Ala WhatsApp** | Pengingat harian + follow-up otomatis menggunakan Android `MessagingStyle` & `RemoteInput` sehingga bisa langsung balas jam pulang dari layar notifikasi |
| **Mode Hybrid AI *(Opsional)*** | Dapat dihubungkan ke endpoint AI eksternal yang kompatibel dengan format OpenAI (`/v1/chat/completions`) melalui menu **Setelan** |
| **Menu Navigasi Samping & Mobile UI** | Drawer samping kanan, floating bottom navigation, animasi transisi halus, dan tipografi offline (`Plus Jakarta Sans`, `Caveat`, `Fraunces`) |

## Aturan Perhitungan Default

Seluruh parameter gaji, tarif lembur, jam kerja, dan tanggal tutup buku dapat diubah di tab **Akun / Setelan**.

| Parameter | Default | Contoh Kalkulasi |
| --- | --- | --- |
| **Siklus Tutup Buku** | Tanggal `25` | `26 Nov – 25 Des` masuk periode **Desember 2026** |
| **Gaji Pokok** | `Rp x.xxx.xxx` | Tetap per periode *(dapat diatur di Setelan)* |
| **OT Hari Biasa (Sen–Jum)** | `Rp xx.xxx / jam` | Masuk `07:30`, mulai OT `17:00` → pulang `21:00` = **`4 jam`**, pulang `22:00` = **`5 jam`** |
| **OT Hari Libur (Sabtu/Minggu/Libur)** | `Rp xx.xxx / jam` | `(jam pulang − jam masuk) − 60 mnt istirahat` → `07:30–18:30` = **`10 jam`** |

> **Contoh Ringkasan Periode (`KARYAWAN CONTOH`):**  
> `xx` HK &bull; `xx jam` OT Biasa (`Rp x.xxx.xxx`) &bull; `xx jam` OT Libur (`Rp xxx.xxx`) &bull; Total OT `xx jam` &bull; **Total Estimasi Gaji `Rp x.xxx.xxx`**  
> *Seluruh nominal gaji dan rincian real disensor pada dokumentasi publik.*

## Unduh & Pasang APK Android

1. Buka **[Download `HSRI-OT.apk` (Latest)](https://github.com/iqbalgsr46/HSRI-OT/releases/download/latest/HSRI-OT.apk)** (perangkat `arm64-v8a`, Android `7.0+`).
2. Izinkan pemasangan aplikasi dari sumber tidak dikenal (*sideload*) bila diminta sistem.
3. Setelah masuk, atur nama, status/yayasan, dan jadwal pengingat harian di tab **Akun / Setelan**.
4. *(Opsional)* Jika ingin memakai asisten AI eksternal (misalnya `Qwen3-4B` atau server OpenAI-compatible mandiri), aktifkan **Server AI Eksternal** di tab **Setelan** lalu isi **URL Endpoint** dan **API Key**. Secara default seluruh alamat server dikosongkan demi keamanan.

> APK pada GitHub Releases dibangun otomatis oleh [build-android-apk.yml](.github/workflows/build-android-apk.yml) setiap push ke branch `main` atau tag `v*` setelah `npm run build` dan seluruh unit test Rust lulus.

## Mode Development Lokal

### Prasyarat
- **Node.js** `22+` & `npm`
- **Rust** stable toolchain (untuk menjalankan unit test core dan build Tauri)
- **JDK 21**, **Android SDK**, dan **NDK** *(khusus build APK lokal — lihat [docs/ANDROID-BUILD.md](docs/ANDROID-BUILD.md))*

### Perintah Umum

```powershell
# 1. Install dependensi frontend
npm install

# 2. Jalankan preview lokal (browser mobile viewport <= 430px)
npx vite --port 4173 --strictPort --host

# 3. Validasi TypeScript & build production frontend
npm run build

# 4. Jalankan unit test core Rust (12 test)
cargo test --manifest-path src-tauri/Cargo.toml --lib
```

## Struktur Proyek

```text
HSRI-OT/
├── .github/workflows/          # CI/CD build APK Android (arm64-v8a) & rilis otomatis
├── docs/                       # Dokumentasi teknis (arsitektur, Excel, desain, build)
├── PRD.md                      # Product Requirements Document
├── CHANGELOG.md                # Riwayat perubahan versi (SemVer)
├── CONTRIBUTING.md             # Standar kode & panduan kontribusi
├── src/                        # Frontend TypeScript modular (tanpa framework berat)
│   ├── main.ts                 # Controller utama, navigasi, & integrasi bridge
│   ├── assets/                 # Wordmark & ilustrasi onboarding (WebP)
│   ├── components/             # Splash, onboarding, auth, drawer, modal, AI assistant, ikon
│   ├── views/                  # Layar utama: home, catat, rekap, akun
│   ├── services/               # IPC Tauri, auth lokal, AI lokal/eksternal, Excel browser, mock store
│   ├── utils/                  # Formatter, kalkulasi lembur, & konstanta
│   ├── types/                  # Kontrak tipe TypeScript (sinkron dengan Rust serde)
│   └── styles/                 # CSS modular per komponen & layar
└── src-tauri/                  # Core Rust + Tauri v2 + native Android
    ├── src/
    │   ├── models.rs           # Struct & enum data (serde)
    │   ├── period.rs           # Siklus tutup buku 26–25, libur nasional, & kalkulator OT
    │   ├── store.rs            # Penyimpanan lokal atomic JSON & seed contoh
    │   ├── excel.rs            # Generator workbook .xlsx (rust_xlsxwriter)
    │   ├── ai.rs               # Engine asisten AI offline pure-Rust
    │   ├── commands.rs         # Handler command Tauri IPC
    │   ├── lib.rs              # Bootstrap aplikasi Tauri
    │   └── main.rs             # Entry point desktop
    ├── capabilities/           # Permission scope Tauri v2
    ├── icons/                  # Aset ikon aplikasi desktop & mobile
    └── gen/android/            # Proyek Android + bridge Kotlin native
        └── app/src/main/java/id/hsri/absensi/
            ├── MainActivity.kt          # Bridge MediaStore, Share Sheet, & AI config
            ├── HsriReminderHelper.kt    # Notifikasi MessagingStyle & RemoteInput
            ├── HsriReminderReceiver.kt  # Alarm harian, follow-up, & boot reschedule
            └── HsriAiReplyService.kt    # Foreground service balasan chat AI di notif
```

## Keamanan & Privasi

- **Offline & lokal**: data absensi, profil, dan file `.xlsx` disimpan langsung di perangkat pengguna tanpa backend cloud.
- **Tanpa kredensial di repositori**: tidak ada API key, token, alamat server pribadi, maupun data karyawan asli yang disimpan di kode sumber.
- **Konfigurasi AI opsional**: endpoint server AI eksternal hanya dimasukkan oleh masing-masing pengguna langsung di perangkat melalui menu **Setelan**.

## Dokumentasi Lengkap

| Dokumen | Deskripsi |
| --- | --- |
| [PRD.md](PRD.md) | Kebutuhan produk, masalah pengguna, formula lembur/gaji, `FR-01..FR-12`, roadmap |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Arsitektur sistem, alur data, kontrak IPC Tauri, bridge native Android |
| [docs/EXCEL-SPEC.md](docs/EXCEL-SPEC.md) | Spesifikasi sel demi sel file `.xlsx` (`Rekap Support` + `Rekap Gaji`), rumus, warna |
| [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md) | Token warna, tipografi offline, dan panduan desain UI |
| [docs/ANDROID-BUILD.md](docs/ANDROID-BUILD.md) | Setup JDK/SDK/NDK, perintah build APK release, 16KB page alignment, signing |
| [CHANGELOG.md](CHANGELOG.md) | Riwayat perubahan per versi |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Standar clean code, konvensi commit, checklist rilis |
