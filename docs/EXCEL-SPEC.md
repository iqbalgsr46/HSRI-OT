# Spesifikasi Format Excel PT HSRI (`Rekap Support`)

Dokumen ini memetakan secara presisi struktur workbook `.xlsx` yang dihasilkan oleh `src-tauri/src/excel.rs` agar kompatibel 100% dengan template HR **PT Haeng Sung Raya Indonesia**.

## 1. Penamaan File & Worksheet

- **Format nama file**: `Absensi_PT_HSRI_<Bulan>_<Tahun>_<Nama>.xlsx`
  - Contoh: `Absensi_PT_HSRI_Desember_2026_KARYAWAN_CONTOH.xlsx`
- **Sheet 1**: Default `Rekap Support` *(dapat diubah di tab Akun → Nama Sheet)*.
- **Sheet 2** *(opsional, aktif default)*: `Rekap Gaji`.

---

## 2. Tata Letak Sheet 1 (`Rekap Support`)

### 2.1 Header Atas (Baris 1–5)
| Sel | Isi | Gaya |
| --- | --- | --- |
| `A1` | Nama Perusahaan (`PT HAENG SUNG RAYA INDONESIA`) | Arial Bold 11pt |
| `A2` | Departemen (`HRD & GA DEPT`) | Arial Bold 10pt Underline |
| `A4` | Judul Laporan (`ABSENSI KARYAWAN LPK DEPT. HARNESS`) | Arial Bold 11pt |
| `A5` | `BULAN : <BULAN> <TAHUN>` | Arial Bold 11pt |
| `G5` | Tanggal awal periode (`m/d/yyyy`) | Arial 9pt |

### 2.2 Pengaturan Tampilan
- **Freeze Panes**: baris `10`, kolom `9` (`topLeftCell = J11`, mengunci `A:I` dan baris `1..10`).
- **AutoFilter**: `A10:AY14`.
- **Orientasi cetak**: Landscape, fit 1 halaman lebar.

### 2.3 Peta Kolom (`A..AY`)
| Kolom | Index (0-based) | Judul | Lebar | Tersembunyi? | Warna Header |
| --- | --- | --- | --- | --- | --- |
| `A` | 0 | `NO` | 4.5 | Tidak | `#00FFFF` |
| `B` | 1 | `NIK` | 13.0 | **Ya** | `#00FFFF` |
| `C` | 2 | `SUB` | 18.0 | Tidak | `#00FFFF` |
| `D` | 3 | `NAMA` | 24.0 | Tidak | `#00FFFF` |
| `E` | 4 | `TGL MASUK AWAL` | 12.5 | **Ya** | `#00FFFF` |
| `F` | 5 | *(spacer)* | 3.0 | **Ya** | `#00FFFF` |
| `G` | 6 | `MK` | 17.0 | **Ya** | `#00FFFF` |
| `H` | 7 | `STATUS` | 7.0 | Tidak | `#00FFFF` |
| `I` | 8 | `JENIS KELAMIN` | 5.5 | Tidak | `#00FFFF` |
| `J..O` | 9..14 | Tgl `26..31` bulan lalu | 4.2 | Tidak | `#00FFFF` |
| `P..AN` | 15..39 | Tgl `1..25` bulan berjalan | 4.2 | Tidak | `#00FFFF` |
| `AO` | 40 | `HADIR KERJA Biasa` | 7.5 | Tidak | `#00FFFF` |
| `AP` | 41 | `HADIR KERJA Sabtu` | 7.5 | Tidak | `#00FFFF` |
| `AQ` | 42 | `S3` | 5.5 | **Ya** | `#00FFFF` |
| `AR` | 43 | `Yakult` | 7.0 | **Ya** | `#00FFFF` |
| `AS` | 44 | `S` | 5.5 | Tidak | `#00B050` |
| `AT` | 45 | `SKD` | 5.5 | Tidak | `#00B050` |
| `AU` | 46 | `I` | 5.5 | Tidak | `#FFFF00` |
| `AV` | 47 | `A` | 5.5 | Tidak | `#FF0000` |
| `AW` | 48 | `JAM OT BIASA` | 7.8 | Tidak | `#00FFFF` |
| `AX` | 49 | `JAM OT LIBUR` | 7.8 | Tidak | `#00FFFF` |
| `AY` | 50 | `TOT OT` | 7.8 | Tidak | `#00FFFF` |

> **Catatan Bulan < 31 Hari**: Jika bulan sebelumnya hanya 30 hari (mis. November 2026), kolom `O` (slot tanggal `31`) dikosongkan. Jika Februari (28/29 hari), kolom `M/N/O` atau `N/O` dikosongkan otomatis.

### 2.4 Blok 4 Baris Karyawan (Baris `11..14`)
| Baris Excel | Isi pada Kolom Tanggal `J..AN` |
| --- | --- |
| **Baris 11** | Kode kehadiran hari biasa: `x1`, `x2`, `x3`, `S`, `SKD`, `I`, `A` |
| **Baris 12** | Kode kehadiran hari Sabtu (`Hadir Kerja Sabtu`: `x1`/`x2`/`x3`) |
| **Baris 13** | Jam OT Biasa (angka) |
| **Baris 14** | Jam OT Libur (angka) |

Pewarnaan kolom tanggal `J..AN` (seluruh 4 baris):
- **Hari Biasa**: `#FFFFFF` (Putih)
- **Sabtu**: `#A9D18E` (Hijau muda)
- **Minggu / Libur Nasional / Cuti Bersama**: `#F4B183` (Peach / Oranye lembut)

Baris `15` adalah bar penutup hijau (`#00B050`) mengikuti tampilan template asli.

### 2.5 Rumus Aktif Sheet 1 (Dengan Nilai *Cached*)
| Sel (Merged `11:14`) | Rumus Excel | Baseline Des 2026 |
| --- | --- | --- |
| `G11` *(jika `tgl_masuk` diisi)* | `=""&DATEDIF(E11,TODAY(),"Y")&" tahun "&DATEDIF(E11,TODAY(),"YM")&" bulan "` | *(opsional)* |
| `AO11` | `=+COUNTIF(J11:AN11,"x1")+COUNTIF(J11:AN11,"x2")+COUNTIF(J11:AN11,"x3")` | `21` (`21.0`) |
| `AP11` | `=+COUNTIF(J12:AN12,"x1")+COUNTIF(J12:AN12,"x2")+COUNTIF(J12:AN12,"x3")` | `0` (`-`) |
| `AQ11` | `=COUNTIF(J11:AN11,"x3")+COUNTIF(J12:AN12,"x3")` | `0` (`-`) |
| `AR11` | `=COUNTIF(K11,"x1")+COUNTIF(M11,"x1")+...` *(kolom `K,M,R,T,Y,AA,AF,AH,AM` × `x1/x2/x3`)* | `5` |
| `AS11` | `=COUNTIF(J11:AN11,"s")` | `0` (`-`) |
| `AT11` | `=COUNTIF(J11:AN11,"skd")` | `0` (`-`) |
| `AU11` | `=COUNTIF(J11:AN11,"i")` | `0` (`-`) |
| `AV11` | `=COUNTIF(J11:AN11,"a")` | `0` (`-`) |
| `AW11` | `=SUM(J13:AN13)` | `85` |
| `AX11` | `=SUM(J14:AN14)` | `10` |
| `AY11` | `=+AW11+AX11` | `95` |

---

## 3. Tata Letak Sheet 2 (`Rekap Gaji`)

Sheet 2 mengambil jumlah jam lembur langsung dari Sheet 1 menggunakan rumus lintas-sheet:

| Baris | Komponen | Qty / Jam | Tarif | Jumlah (Rp) | Baseline Des 2026 |
| --- | --- | --- | --- | --- | --- |
| `5` | Gaji Pokok | `1` | `3.300.000` | `=D5*E5` | `Rp 3.300.000` |
| `6` | Lembur Hari Biasa | `='Rekap Support'!AW11` | `17.000` | `=D6*E6` | `Rp 1.445.000` |
| `7` | Lembur Hari Libur | `='Rekap Support'!AX11` | `21.000` | `=D7*E7` | `Rp 210.000` |
| `8` | **TOTAL ESTIMASI GAJI** | `=D6+D7` (`95`) | — | `=SUM(F5:F7)` | **`Rp 4.955.000`** |

Mulai baris `10` ke bawah berisi log harian lengkap: `Tanggal | Hari | Shift | Jam Masuk | Jam Pulang | OT Biasa | OT Libur | Catatan / Keterangan`.
