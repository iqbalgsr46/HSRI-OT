# Design System — HSRI OT

Gaya visual **HSRI OT** mengadopsi pendekatan **Flat Neo-Pop Fintech** berbasis 4 layar referensi: kontras blok warna solid matte, tipografi tebal ketat dipadukan satu aksen *script*, navigasi kapsul frosted mengambang, dan **tanpa stroke/border dekoratif**.

---

## 1. Prinsip Utama (Wajib Dipatuhi)

1. **Zero Unwanted Stroke**: jangan menambahkan `border` pada kartu, tile, tombol, baris ringkasan, maupun input form. Pemisahan visual murni memakai kontras bidang warna solid.
2. **Satu Pengecualian Grid**: garis sel (`border: 1px solid #374151`) **hanya** digunakan di dalam pratinjau tabel Excel PT HSRI agar identik dengan file spreadsheet asli.
3. **Warna Matte Solid**: hindari gradient neon atau glow sintetis. Satu-satunya elevasi halus terdapat pada *floating pill bottom nav* dan *toast*.
4. **Numerik Tabular**: semua nominal rupiah, jam lembur, dan waktu wajib menggunakan `.num` (`font-variant-numeric: tabular-nums`).

---

## 2. Token Warna (`src/styles/tokens.css`)

| Token | Hex | Kegunaan |
| --- | --- | --- |
| `--canvas-light` | `#F2F2F4` | Kanvas layar Beranda & Akun |
| `--canvas-dark` | `#111111` | Kanvas layar Catat & Rekap |
| `--surface-white` | `#FFFFFF` | Kartu/tombol datar di layar terang, blok putih di layar gelap |
| `--surface-dark-2` | `#1C1C1E` | Tile hari biasa & input modal gelap |
| `--surface-dark-3` | `#262629` | Tombol sekunder modal gelap |
| `--backing-grey` | `#D2D3D7` | Bidang belakang miring kartu `HSRI OT` |
| `--ink-black` | `#111111` | Teks utama di bidang terang & aksen neon |
| `--ink-dark-navy` | `#11171F` | Squircle tab aktif & avatar monogram |
| `--lime` | `#D8FF4F` | Acid Lime — kartu utama `HSRI OT`, aksi 1-tap, Gaji Pokok donut |
| `--purple` | `#C87DFF` | Electric Purple — stiker cut-off, script aksen, banner Catat Cepat, OT Libur donut |
| `--pink` | `#FF5CA8` | Hot Pink — OT Biasa donut & ikon |
| `--orange` | `#FF9B42` | Ikon Hadir Kerja |
| `--sky` | `#89C4FF` | Ikon S / SKD / I / A |
| `--olive-bg` | `#2A3516` | Latar pill `▲ 95 jam OT` di tengah donut |
| `--xl-sat` | `#A9D18E` | Warna hari Sabtu (sinkron dengan Excel) |
| `--xl-hol` | `#F4B183` | Warna hari Minggu / Libur Nasional (sinkron dengan Excel) |

---

## 3. Tipografi (100% Offline via `@fontsource`)

- **Utama**: `Plus Jakarta Sans` (`500`, `600`, `700`, `800`) — tracking rapat (`-0.025em` s.d. `-0.055em`) pada angka & judul besar.
- **Aksen Script**: `Caveat` (`700`) — dipakai hemat hanya untuk penekanan kata kunci (contoh: *`berapa?`* ungu di layar Catat, stiker `Tgl 25`, dan cap `EXCEL REALTIME`).

---

## 4. Arsitektur 4 Layar & Navigasi

| Tab | Ikon Floating Nav | Tema Kanvas | Peran Utama |
| --- | --- | --- | --- |
| **Beranda** (`home`) | Rumah | Terang (`#F2F2F4`) | Kartu miring `HSRI OT`, Total Estimasi Gaji (`Rp 4.955.000`), 3 tombol putih cepat, banner ungu `CATAT CEPAT`. |
| **Catat & Kalender** (`catat`) | Dua lingkaran tukar | Gelap (`#111111`) | Headline `"Pulang jam lembur berapa?"`, 4 blok aksi solid miring, kalender tutup buku `26–25`. |
| **Rekap Gaji** (`rekap`) | Koin | Gelap (`#111111`) | Donut chart komposisi gaji, 5 baris breakdown tanpa divider, tombol `Unduh .xlsx` & `Bagikan`, pratinjau Excel PT HSRI. |
| **Akun & Setelan** (`akun`) | User | Terang (`#F2F2F4`) | Form datar tanpa stroke untuk gaji, tarif, jadwal, profil karyawan, opsi export, & hari libur tambahan. |
