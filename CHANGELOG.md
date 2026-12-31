# Changelog

Semua perubahan signifikan pada proyek **HSRI OT** dicatat di dokumen ini mengikuti format [Keep a Changelog](https://keepachangelog.com/id/1.1.0/) dan [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed
- Menata ulang struktur folder & modularisasi kode frontend (`src/types/`, `src/utils/`, `src/services/`, `src/components/`, `src/styles/`, `src/views/`).
- Memisahkan file CSS tunggal menjadi 7 modul terstruktur (`tokens`, `base`, `home`, `catat`, `rekap`, `akun`, `modal`).
- Memisahkan `src/services/api.ts` (client Tauri IPC & Android bridge) dari `src/services/mock-store.ts` (simulasi preview browser).
- Menambahkan suite dokumentasi perusahaan: `PRD.md`, `CHANGELOG.md`, `CONTRIBUTING.md`, `docs/ARCHITECTURE.md`, `docs/EXCEL-SPEC.md`, `docs/DESIGN-SYSTEM.md`, `docs/ANDROID-BUILD.md`, `.gitignore`, dan `.editorconfig`.
- Memindahkan hasil build APK sementara ke folder `releases/HSRI-OT.apk` agar root repositori bersih.

## [1.0.0] - 2026-12-28

### Added
- **Core Rust (`src-tauri/src/`)**: model data (`models.rs`), engine cut-off tanggal `26–25` & kalkulator jam pulang → lembur (`period.rs`), penyimpanan atomic JSON pure-Rust + seed Desember 2026 (`store.rs`), generator `.xlsx` `rust_xlsxwriter` identik format PT HSRI (`excel.rs`), dan command Tauri IPC (`commands.rs`).
- **Auto-export Excel realtime**: Sheet 1 `Rekap Support` (rumus aktif `COUNTIF`, `SUM`, `DATEDIF`, `=AW11+AX11`, warna asli, freeze panes `J11`, autofilter `A10:AY14`, kolom tersembunyi `B/E/F/G/AQ/AR`) + Sheet 2 `Rekap Gaji` (rumus lintas-sheet + log jam masuk/pulang harian).
- **Native Android Bridge (`MainActivity.kt`)**: simpan langsung ke `Download/Absensi_PT_HSRI/` via `MediaStore.Downloads` dan bagikan via `FileProvider` Share Sheet.
- **Redesign UI HSRI OT** mengikuti 4 referensi gaya desain flat neo-pop (zero stroke acak):
  - Beranda terang (`#F2F2F4`) dengan kartu miring Acid Lime `HSRI OT`, stiker ungu `CUT-OFF Tgl 25`, total gaji, 3 aksi cepat putih, dan banner ungu `CATAT CEPAT`.
  - Catat & Kalender gelap (`#111111`) dengan tipografi script ungu (`Caveat`), 4 blok solid miring, dan kalender warna `26–25`.
  - Rekap Gaji gelap (`#111111`) dengan donut chart tebal (lime/pink/ungu), 5 baris tanpa divider, dan pratinjau tabel Excel PT HSRI.
  - Akun & Setelan terang (`#F2F2F4`) dengan input & switch flat.
  - Floating frosted white pill bottom navigation (4 ikon).
- Bundel offline font `Plus Jakarta Sans` & `Caveat`.
- Ikon launcher Android Acid Lime + Obsidian (`mdpi`–`xxxhdpi`).
- Build release APK Android `arm64-v8a` (`6,67 MB`, 16KB page-aligned).
