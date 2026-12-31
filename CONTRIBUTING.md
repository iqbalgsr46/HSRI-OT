# Panduan Kontribusi & Standar Kode

Dokumen ini mengatur standar kualitas, struktur kode, dan alur pengembangan di repositori **HSRI OT**.

## 1. Prinsip Arsitektur & Clean Code

- **Single Responsibility**: setiap file hanya menangani satu tanggung jawab (types, utils, services, components, views, atau styles).
- **Pure Rust di Inti Bisnis**: semua kalkulasi tanggal cut-off, jam lembur, upah, penyimpanan data, dan pembuatan file `.xlsx` berada di `src-tauri/src/` agar selalu menjadi *single source of truth*.
- **Zero-Unwanted-Stroke**: seluruh perubahan UI harus mematuhi [docs/DESIGN-SYSTEM.md](docs/DESIGN-SYSTEM.md). Hindari menambahkan `border`, `box-shadow`, atau gradient yang tidak ada di referensi desain.
- **Type Safety Ketat**: TypeScript berjalan dengan `strict: true` — tidak boleh ada `any` tanpa alasan eksplisit.

## 2. Format Kode & Editor

Proyek menggunakan `.editorconfig`:
- Encoding `UTF-8`, line ending `LF`.
- Indentasi `2 spasi` untuk `.ts`, `.css`, `.html`, `.json`, `.md`.
- Indentasi `4 spasi` untuk `.rs` dan `.kt`.

## 3. Alur Pengembangan Harian

1. Jalankan live preview di localhost:
   ```powershell
   npx vite --port 4173 --strictPort --host
   ```
2. Edit kode di `src/` atau `src-tauri/src/`.
3. Sebelum commit / rilis, jalankan seluruh pengecekan wajib:
   ```powershell
   npm run build
   Set-Location src-tauri; cargo test --lib
   ```
4. **Jangan** rebuild APK Android untuk setiap perubahan kecil UI; matangkan di `localhost:4173` terlebih dahulu. Lihat [docs/ANDROID-BUILD.md](docs/ANDROID-BUILD.md) saat siap rilis.

## 4. Konvensi Commit (Conventional Commits)

Gunakan awalan standar:
- `feat:` fitur baru (contoh: `feat: tambah preset jam pulang 23:00`)
- `fix:` perbaikan bug (contoh: `fix: kalkulasi lembur lintas tengah malam`)
- `refactor:` perbaikan struktur tanpa mengubah perilaku
- `style:` perubahan visual / CSS / token desain
- `docs:` pembaruan dokumentasi (`PRD.md`, `docs/`, `README.md`)
- `chore:` konfigurasi, dependensi, atau build script

## 5. Checklist Sebelum Rilis APK

- [ ] Seluruh fitur lolos review di `http://localhost:4173/` (mobile viewport `<= 430px`).
- [ ] `npm run build` lulus tanpa warning/error TypeScript.
- [ ] `cargo test --lib` lulus `100%`.
- [ ] Verifikasi struktur XML `.xlsx` (rumus, cached value, warna, freeze pane, hidden cols).
- [ ] Perbarui `CHANGELOG.md` dan versi di `package.json`, `src-tauri/Cargo.toml`, dan `src-tauri/tauri.conf.json`.
