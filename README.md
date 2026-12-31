# HSRI OT — Absensi & Lembur PT HSRI

Aplikasi mobile Android ringan berbasis **Rust + Tauri v2** untuk mencatat absensi dan jam lembur individu (1 akun) dengan **tutup buku tanggal 25**, dashboard gaji otomatis, dan **export Excel `.xlsx` realtime** identik format **PT Haeng Sung Raya Indonesia (`Rekap Support`)**.

## Dokumentasi Proyek

| Dokumen | Isi |
| --- | --- |
| [PRD.md](PRD.md) | Kebutuhan produk, masalah pengguna, aturan bisnis, formula lembur/gaji, `FR-01..FR-12`, roadmap |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | Arsitektur sistem, diagram alur data, kontrak IPC Tauri, bridge native Android |
| [docs/EXCEL-SPEC.md](docs/EXCEL-SPEC.md) | Spesifikasi sel demi sel file `.xlsx` (`Rekap Support` + `Rekap Gaji`), rumus, warna, kolom tersembunyi |
| [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md) | Token warna, tipografi offline, aturan *zero-unwanted-stroke*, spesifikasi 4 layar |
| [docs/ANDROID-BUILD.md](docs/ANDROID-BUILD.md) | Setup JDK/SDK/NDK, perintah build APK release, 16KB page alignment, signing |
| [CHANGELOG.md](CHANGELOG.md) | Riwayat perubahan per versi |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Standar clean code, konvensi commit, checklist rilis |

## Ringkasan Fitur & Aturan Default

- **Jadwal kerja**: masuk `07:30`, mulai lembur `17:00` → pulang **`21:00` = `4 jam` OT Biasa**, pulang **`22:00` = `5 jam`**.
- **Hari libur (Sabtu / Minggu / Libur Nasional)**: `(jam pulang − jam masuk) − 60 mnt istirahat` → `07:30–18:30` = **`10 jam` OT Libur**.
- **Komponen gaji** *(dapat diubah di tab Akun)*:
  - Gaji Pokok: **`Rp 3.300.000`**
  - OT Hari Biasa: **`Rp 17.000 / jam`**
  - OT Hari Libur: **`Rp 21.000 / jam`**
- **Baseline Desember 2026 (`KARYAWAN CONTOH`)**: `21.0` HK, `85 jam` OT Biasa (`Rp 1.445.000`), `10 jam` OT Libur (`Rp 210.000`), Total OT `95 jam`, **Total Estimasi Gaji `Rp 4.955.000`**.
- **100% Offline-First**: font `Plus Jakarta Sans` & `Caveat`, penyimpanan lokal atomic JSON, dan generator `.xlsx` berjalan tanpa internet.

## Struktur Repositori

```text
APK-ABSENSI-PT-HSRI/
├── PRD.md                    # Product Requirements Document
├── CHANGELOG.md              # Riwayat versi (SemVer)
├── CONTRIBUTING.md           # Standar clean code & kontribusi
├── docs/                     # Spesifikasi arsitektur, Excel, desain, & build Android
├── src/                      # Frontend TypeScript modular & ringan (tanpa framework berat)
│   ├── main.ts               # Controller aplikasi & routing tab
│   ├── types/models.ts       # Tipe data sinkron dengan Rust serde
│   ├── utils/                # Helper murni: format, overtime, constants
│   ├── services/             # Tauri IPC client & mock-store preview browser
│   ├── components/           # Ikon SVG & modal bottom sheet edit harian
│   ├── views/                # 4 layar utama: home, catat, rekap, akun
│   └── styles/               # CSS modular (tokens, base, per-layar)
├── src-tauri/                # Core Rust + Tauri v2 + native Android
│   ├── src/                  # models, period, store, excel, commands, lib, main
│   ├── capabilities/         # Tauri v2 permission scope
│   ├── icons/                # Aset ikon desktop & Android
│   └── gen/android/          # Proyek Android + HsriExcelBridge (MainActivity.kt)
└── releases/                 # Hasil build APK lokal (diabaikan oleh git)
```

## Unduh APK Android (GitHub Releases)

Setiap push ke branch `main` atau tag `v*` otomatis memicu workflow [build-android-apk.yml](.github/workflows/build-android-apk.yml) di GitHub Actions untuk menjalankan:
1. `npm ci && npm run build` (TypeScript + Vite)
2. `cargo test --lib` (seluruh unit test Rust)
3. `npx tauri android build --apk --target aarch64` (release APK `arm64-v8a`)
4. Upload **`HSRI-OT.apk`** ke **GitHub Releases (`latest`)** dan **Actions Artifacts**

## Quick Start

```powershell
# Install dependensi frontend
npm install

# Jalankan live dev server (preview localhost)
npx vite --port 4173 --strictPort --host

# Validasi TypeScript + build frontend
npm run build

# Jalankan unit test core Rust
Set-Location src-tauri; cargo test --lib
```

Untuk build APK Android release (`arm64-v8a`), lihat [docs/ANDROID-BUILD.md](docs/ANDROID-BUILD.md).
