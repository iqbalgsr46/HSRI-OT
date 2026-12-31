# Product Requirements Document (PRD) — HSRI OT

| Field | Detail |
| --- | --- |
| **Nama Produk** | HSRI OT (Absensi & Lembur Individu PT HSRI) |
| **Versi Dokumen** | `1.0.0` |
| **Status** | Active Development (Localhost Review Sebelum Final Release APK) |
| **Platform Target** | Android Mobile (ARM64, `minSdk 24` / Android 7.0+) & Preview Web Localhost |
| **Tech Stack** | Rust + Tauri v2 + TypeScript + Vite + `rust_xlsxwriter` |
| **Tanggal Pembaruan** | 28 Desember 2026 |

---

## 1. Latar Belakang & Masalah Pengguna

Karyawan harian / operasional di **PT Haeng Sung Raya Indonesia (LPK Dept. Harness)** mengalami kendala pencatatan absensi dan jam lembur rutin:

1. **Rasa malas mencatat harian** setelah bekerja panjang (masuk `07:30`, pulang `21:00` = `13,5 jam` di pabrik).
2. **Rekap manual rawan selisih** karena periode **tutup buku jatuh pada tanggal 25** (tanggal `26` bulan lalu s.d. `25` bulan berjalan), bukan tanggal `1–31`.
3. **Format laporan HR baku dan kompleks** (`Rekap Support`): 4 baris per karyawan, 31 slot tanggal tetap `J..AN`, kolom tersembunyi (`NIK`, `TGL MASUK`, `MK`, `S3`, `Yakult`), warna pembeda Sabtu/Minggu/Libur Nasional, dan rumus `COUNTIF`/`SUM`/`DATEDIF`.
4. **Estimasi gaji sulit dipantau harian** sebelum slip gaji keluar (Gaji Pokok + OT Biasa + OT Libur dengan tarif berbeda).

---

## 2. Tujuan Produk & Non-Goals

### Tujuan (Goals)
- Memangkas waktu pencatatan harian menjadi **1 tap / cukup mengisi jam pulang**.
- Menghitung **jam lembur otomatis** dari jam pulang (hari biasa vs Sabtu/Minggu/Libur Nasional).
- Menampilkan **dashboard realtime** berisi total jam OT Biasa, OT Libur, Gaji Pokok, dan **Total Estimasi Gaji**.
- Menghasilkan file **Excel `.xlsx` realtime** yang identik dengan format HR PT HSRI, lengkap dengan rumus aktif dan nilai *cached*.
- Berjalan **ringan, cepat, dan 100% offline** di Android dengan inti logika bahasa **Rust**.

### Bukan Tujuan (Non-Goals pada v1.0)
- Sistem multi-karyawan / manajemen tim HRD terpusat.
- Autentikasi cloud, server backend, atau sinkronisasi antar perangkat.
- Penggajian pajak (PPh 21), BPJS, atau komponen tunjangan lain di luar Gaji Pokok + OT Biasa + OT Libur (dapat ditambahkan sebagai roadmap v1.2).
- Publikasi otomatis ke Google Play Store (saat ini fokus penggunaan individu via APK sideload).

---

## 3. Target Pengguna & Persona

| Persona | Konteks | Kebutuhan Utama |
| --- | --- | --- |
| **Karyawan Individu (1 Akun)** | Bekerja di line produksi/support, masuk `07:30`, sering pulang `21:00`, tutup buku tgl `25`. | Input super cepat saat pulang malam, langsung tahu akumulasi rupiah & jam OT bulan ini, dan file Excel siap kirim ke HRD kapan saja. |

---

## 4. Aturan Bisnis & Formula Inti

### 4.1 Siklus Tutup Buku (Default: Tanggal `25`)
- Tanggal `1..=25` masuk periode **bulan berjalan**.
- Tanggal `26..=31` masuk periode **bulan berikutnya**.
  - Contoh: `2026-11-26` s.d. `2026-12-25` → Periode **`DESEMBER 2026`**.
  - Contoh: `2026-12-26` s.d. `2027-01-25` → Periode **`JANUARI 2027`**.
- Slot kolom Excel `J..AN` selalu tetap **31 kolom**. Jika bulan sebelumnya kurang dari 31 hari (mis. November = 30 hari), slot tanggal `31` (kolom `O`) dikosongkan otomatis sehingga kolom ringkasan `AO..AY` tidak bergeser.

### 4.2 Kalkulasi Jam Lembur Otomatis dari Jam Pulang
| Jenis Hari | Jadwal Default | Rumus Jam OT | Contoh |
| --- | --- | --- | --- |
| **Hari Biasa (Sen–Jum)** | Masuk `07:30`, Mulai OT `17:00` | `max(0, jam_pulang − jam_mulai_ot)` | Pulang `21:00` → **`4 jam`**; `22:00` → **`5 jam`** |
| **Sabtu / Minggu / Libur Nasional** | Masuk `07:30`, Istirahat `60 mnt` | `max(0, (jam_pulang − jam_masuk) − istirahat)` *(istirahat dipotong jika durasi > 4 jam)* | `07:30–18:30` → **`10 jam`**; `07:30–16:30` → **`8 jam`** |

- Shift lintas tengah malam (`jam_pulang < jam_masuk`) ditangani otomatis (`+24 jam`).
- Mode pembulatan dapat dipilih: `1 jam (turun)` (default), `0.5 jam (turun)`, atau `terdekat`.
- Jika status hari biasa adalah `S`, `SKD`, `I`, atau `A`, jam lembur otomatis diset **`0 jam`**.

### 4.3 Kalkulasi Gaji Bulanan (Default Configurable)
| Komponen | Nilai Default | Rumus |
| --- | --- | --- |
| **Gaji Pokok** | `Rp 3.300.000` | Tetap per bulan |
| **OT Hari Biasa** | `Rp 17.000 / jam` | `total_ot_biasa_jam × tarif_ot_biasa` |
| **OT Hari Libur** | `Rp 21.000 / jam` | `total_ot_libur_jam × tarif_ot_libur` |
| **Total Estimasi Gaji** | — | `Gaji Pokok + OT Biasa + OT Libur` |

### 4.4 Validasi Baseline Data (Desember 2026 — `KARYAWAN CONTOH`)
- Hadir Biasa (`x1`): `21.0` hari | Hadir Sabtu: `0` (`-`) | Yakult (`AR11`): `5`
- OT Biasa: `20 × 4 + 1 × 5 (16 Des)` = **`85 jam`** (`Rp 1.445.000`)
- OT Libur: `12 Des (Sabtu)` = **`10 jam`** (`Rp 210.000`)
- Total Jam OT: **`95 jam`** (`Rp 1.655.000`)
- **Total Estimasi Gaji**: `Rp 3.300.000 + Rp 1.445.000 + Rp 210.000` = **`Rp 4.955.000`**

---

## 5. Kebutuhan Fungsional (Functional Requirements)

| ID | Fitur | Deskripsi | Prioritas | Status |
| --- | --- | --- | --- | --- |
| `FR-01` | Dashboard Beranda (`HSRI OT`) | Menampilkan kartu periode `HSRI OT`, total estimasi gaji (dengan toggle sembunyi nominal), rincian pokok + OT Biasa + OT Libur, tombol aksi cepat, dan navigasi periode. | P0 | Selesai |
| `FR-02` | Catat Cepat Jam Pulang | Input jam pulang (`HH:MM`) atau preset 1-tap langsung menghitung jam OT dan estimasi rupiah secara instan. | P0 | Selesai |
| `FR-03` | Input Manual Jam OT | Mode alternatif untuk mengetik langsung jumlah jam lembur (`0..24`, kelipatan `0.5`). | P1 | Selesai |
| `FR-04` | Kalender Tutup Buku `26–25` | Grid visual 31 slot sesuai urutan kolom Excel `J..AN`, pembeda warna Sabtu (`#A9D18E`), Minggu/Libur (`#F4B183`), slot kosong bulan 30 hari, serta tap tanggal untuk edit. | P0 | Selesai |
| `FR-05` | Isi Cepat Hari Kerja Kosong | Otomatis mengisi hari kerja kosong s.d. hari ini (atau seluruh hari kerja periode) menggunakan shift & jam pulang default. | P1 | Selesai |
| `FR-06` | Status Kehadiran | Mendukung kode `x1`, `x2`, `x3`, `S`, `SKD`, `I`, `A` untuk hari biasa dan opsional `x1/x2/x3` untuk Hadir Kerja Sabtu (baris 2 Excel). | P0 | Selesai |
| `FR-07` | Grafik Rekap Gaji | Donut chart komposisi Gaji Pokok, OT Biasa, dan OT Libur beserta persentase & ringkasan hadir/absensi. | P0 | Selesai |
| `FR-08` | Auto-Export Excel `.xlsx` Realtime | Core Rust (`rust_xlsxwriter`) membangun ulang file `.xlsx` setiap kali data disimpan/diubah/dihapus. | P0 | Selesai |
| `FR-09` | Pratinjau Sheet PT HSRI | Menampilkan tabel spreadsheet interaktif (scroll horizontal, kolom kiri sticky, warna asli PT HSRI) langsung di tab Rekap. | P0 | Selesai |
| `FR-10` | Unduh & Bagikan Native Android | Android bridge menyimpan `.xlsx` ke `Download/Absensi_PT_HSRI/` via `MediaStore.Downloads` dan membuka Share Sheet via `FileProvider`. | P0 | Selesai |
| `FR-11` | Konfigurasi Lengkap | Pengaturan gaji, tarif OT, jam masuk/mulai OT/default pulang, istirahat libur, tanggal tutup buku, pembulatan, profil karyawan, header/nama sheet Excel, kolom tersembunyi HR, dan Sheet 2 Rekap Gaji. | P0 | Selesai |
| `FR-12` | Hari Libur Nasional & Kustom | Preset libur nasional Indonesia `2025–2027` + CRUD libur/cuti bersama tambahan. | P1 | Selesai |

---

## 6. Kebutuhan Non-Fungsional (Non-Functional Requirements)

| Aspek | Target |
| --- | --- |
| **Performa & Ukuran** | APK Android release ARM64 `< 10 MB` (saat ini `6,67 MB`), build UI `< 1 detik`, kalkulasi & simpan lokal `< 10 ms`. |
| **Offline-First** | 100% fitur inti termasuk font (`Plus Jakarta Sans` & `Caveat`), database lokal (atomic JSON pure-Rust), dan export `.xlsx` berjalan tanpa koneksi internet. |
| **Integritas Data** | Penulisan file database & Excel menggunakan pola **atomic write** (`.tmp` → `rename`) agar tidak korup saat aplikasi ditutup paksa. |
| **Kompatibilitas Android** | Mendukung `minSdk 24`–`targetSdk 37`, 16KB page alignment untuk `arm64-v8a`. |
| **Kualitas UI/UX** | Mengikuti gaya desain referensi flat neo-pop tanpa border/stroke acak, nol overflow horizontal di layar mobile, kontras teks jelas. |

---

## 7. Kriteria Penerimaan (Acceptance Criteria)

1. Memasukkan `21:00` pada hari kerja (default `07:30` / mulai OT `17:00`) menghasilkan **`4 jam` OT Biasa (`Rp 68.000`)**.
2. Memasukkan `18:30` pada hari Sabtu/Minggu/Libur Nasional menghasilkan **`10 jam` OT Libur (`Rp 210.000`)**.
3. Periode **Desember 2026** menampilkan tepat **`21.0` HK**, **`85` OT Biasa**, **`10` OT Libur**, **`95` Total OT**, dan **`Rp 4.955.000`**.
4. File `.xlsx` yang dihasilkan dapat dibuka di Microsoft Excel / WPS / Google Sheets dengan **rumus aktif** (`COUNTIF`, `SUM`, `DATEDIF`, `=AW11+AX11`, link lintas-sheet) dan **nilai cached akurat**.
5. Tidak ada error TypeScript, error build Rust, maupun console error di seluruh layar.

---

## 8. Roadmap Pengembangan Selanjutnya

| Versi | Rencana Fitur |
| --- | --- |
| `v1.1` *(current localhost polish)* | Finalisasi detail UI/UX sesuai review user di `http://localhost:4173`, lalu rebuild APK final. |
| `v1.2` | Notifikasi pengingat harian jam `21:00` (`tauri-plugin-notification`), backup/restore JSON dari tab Akun, komponen tunjangan/potongan opsional. |
| `v1.3` | Riwayat perbandingan multi-periode (grafik tren jam OT & gaji bulanan), dukungan multi-shift otomatis per minggu. |

---

## 9. Referensi Dokumentasi Terkait

- [Arsitektur Sistem](docs/ARCHITECTURE.md)
- [Spesifikasi Format Excel PT HSRI](docs/EXCEL-SPEC.md)
- [Design System & Token Visual](docs/DESIGN-SYSTEM.md)
- [Panduan Build Android & Release](docs/ANDROID-BUILD.md)
- [Changelog](CHANGELOG.md)
