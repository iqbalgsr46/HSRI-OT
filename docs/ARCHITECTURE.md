# Arsitektur Sistem — HSRI OT

## 1. Gambaran Umum

**HSRI OT** menggunakan pola **Thin UI + Pure-Rust Core** di atas **Tauri v2**:
- **Frontend (`src/`)**: Vanilla TypeScript modular tanpa runtime framework berat (`~16 KB` gzipped JS) yang berjalan di Android System WebView (atau browser modern pada mode preview `localhost:4173`).
- **Core Rust (`src-tauri/src/`)**: seluruh aturan bisnis, kalender cut-off tanggal `25`, kalkulator lembur, penyimpanan lokal atomic JSON, dan generator `.xlsx` (`rust_xlsxwriter`).
- **Native Android Bridge (`MainActivity.kt`)**: jembatan ringan `JavascriptInterface` (`window.HsriAndroid`) untuk menyimpan `.xlsx` langsung ke `Download/Absensi_PT_HSRI/` via `MediaStore.Downloads` dan membuka Share Sheet via `FileProvider`.

```mermaid
flowchart TD
    UI["Frontend TypeScript (src/views, src/components)"]
    API["services/api.ts"]
    MOCK["services/mock-store.ts (Preview Browser)"]
    IPC["Tauri v2 IPC Bridge"]
    CMD["commands.rs"]
    PERIOD["period.rs (Cut-off 26-25 & Kalkulasi OT)"]
    STORE["store.rs (Atomic JSON DB)"]
    XLSX["excel.rs (rust_xlsxwriter)"]
    ANDROID["MainActivity.kt (HsriExcelBridge)"]
    MEDIA["MediaStore.Downloads / FileProvider Share"]

    UI --> API
    API -->|mode browser| MOCK
    API -->|mode app / APK| IPC
    IPC --> CMD
    CMD --> PERIOD
    CMD --> STORE
    CMD --> XLSX
    API -->|save / share base64| ANDROID
    ANDROID --> MEDIA
```

---

## 2. Batas Modul (Module Boundaries)

### Backend Rust (`src-tauri/src/`)
| File | Tanggung Jawab |
| --- | --- |
| `models.rs` | Definisi struct & enum serde (`Profile`, `Settings`, `DayEntry`, `PeriodDay`, `PeriodSummary`, `PeriodView`, `SaveDayInput`, `OtPreview`, `ExportInfo`). |
| `period.rs` | Pemetaan tanggal ke periode tutup buku (`period_for_date`), pembangkitan 31 slot kolom tetap `J..AN`, preset libur nasional Indonesia `2025–2027`, kalkulator jam pulang → jam OT (termasuk shift malam), perhitungan Masa Kerja (`MK`), dan agregasi ringkasan periode. |
| `store.rs` | Persistensi *pure-Rust* berbasis file JSON dengan penulisan atomik (`absensi_hsri_db.json.tmp` → `rename`) serta *seed* data contoh Desember 2026 (`KARYAWAN CONTOH`). |
| `excel.rs` | Pembangkitan workbook `.xlsx` 2 sheet (`Rekap Support` + opsional `Rekap Gaji`) lengkap dengan rumus aktif, nilai *cached*, warna, border, merge 4 baris, freeze panes, autofilter, dan kolom tersembunyi. |
| `commands.rs` | Handler command Tauri (`get_period_view`, `preview_ot_from_checkout`, `save_day_entry`, `delete_day_entry`, `quick_fill_missing_workdays`, `update_profile_and_settings`, `export_excel_now`, `get_excel_base64`, `reset_to_seed_data`). Setiap mutasi otomatis membangun ulang file `.xlsx`. |
| `lib.rs` | Entry point mobile/desktop Tauri, inisialisasi folder `app_data_dir/exports/`, dan registrasi command. |
| `main.rs` | Binary bootstrap desktop Windows. |

### Frontend TypeScript (`src/`)
| Folder / File | Tanggung Jawab |
| --- | --- |
| `types/models.ts` | Kontrak tipe TypeScript yang sinkron 1:1 dengan `src-tauri/src/models.rs`. |
| `utils/constants.ts` | Konstanta nama bulan, hari, indeks kolom Yakult, dan daftar libur nasional bawaan (untuk mode preview browser). |
| `utils/format.ts` | Formatter `formatRp`, `formatHours`, serta sanitizer `escapeHtml` dan `escapeAttr`. |
| `utils/overtime.ts` | Kalkulasi preview instan sisi klien (`computeLocalOtPreview`) agar angka jam & rupiah langsung berubah saat user mengetik jam pulang. |
| `services/api.ts` | Satu-satunya gerbang komunikasi ke backend Tauri IPC dan `window.HsriAndroid`. |
| `services/mock-store.ts` | Penyimpanan `localStorage` khusus mode preview browser (`localhost:4173`) agar UI dapat diuji penuh tanpa runtime Tauri. |
| `components/icons.ts` | Set ikon SVG garis tipis minimal (tanpa dependensi font ikon eksternal). |
| `components/day-modal.ts` | Komponen bottom sheet gelap untuk edit jam pulang, jam manual, shift/status, dan catatan harian. |
| `views/` | 4 layar utama: `home.ts`, `catat.ts`, `rekap.ts`, dan `akun.ts`. |
| `styles/` | Arsitektur CSS modular: `tokens.css`, `base.css`, `home.css`, `catat.css`, `rekap.css`, `akun.css`, `modal.css`, diimpor berurutan oleh `styles/index.css`. |
| `main.ts` | Controller ringan untuk routing 4 tab, state lokal layar, binding event, dan notifikasi toast. |

---

## 3. Alur Data & Auto-Export Realtime

```mermaid
sequenceDiagram
    participant U as Pengguna
    participant FE as Frontend (src/)
    participant CMD as commands.rs
    participant DB as store.rs (JSON)
    participant XL as excel.rs (.xlsx)

    U->>FE: Isi jam pulang (mis. 21:00) & Simpan
    FE->>CMD: invoke("save_day_entry", input)
    CMD->>DB: save_db() (atomic write .tmp -> rename)
    CMD->>XL: generate_excel_to_dir() (update .xlsx realtime)
    CMD-->>FE: return PeriodView terbaru
    FE-->>U: Render total gaji baru & tampilkan toast
```

## 4. Keputusan Teknis Penting (ADR Ringkas)

1. **Pure-Rust Atomic JSON alih-alih SQLite C-bundled**: dataset 1 karyawan sangat kecil (`~365` record/tahun ≈ `< 50 KB`). Atomic JSON menghilangkan kompilasi silang `sqlite3.c` di Windows NDK, memangkas ukuran APK, dan tetap mendukung tulis atomik bebas korup.
2. **Pure-Rust `rust_xlsxwriter`**: bebas dependensi C (`libxlsxwriter`), cepat (`< 20 ms`), dan mendukung penuh formula + cached result + hidden columns + autofilter + freeze panes.
3. **Zero Heavy Frontend Framework**: Vanilla TypeScript + CSS modular menghasilkan startup instan dan payload JS sangat kecil (`~16 KB` gzip).
4. **Offline Bundled Fonts**: `@fontsource/plus-jakarta-sans` dan `@fontsource/caveat` dibundel ke `dist/assets/` agar tipografi identik di HP tanpa internet.
