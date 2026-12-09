# Panduan Pemasangan eLoanAdmin (versi 1.1.0)

Untuk pengguna awam. Ikuti urutan langkah. Versi HTML dari panduan ini juga tersedia.

Yang dibutuhkan: akun Google (pemilik proyek Apps Script), akun GitHub, browser Chrome atau Firefox, dan koneksi internet.

## A. Backend (Google Apps Script)

1. Buka https://script.google.com/home/projects/create. Ganti nama proyek menjadi **eLoanAdmin Backend**.
2. Tampilkan `appsscript.json`: ⚙ Project Settings → centang *Show "appsscript.json" manifest file in editor*.
3. Buat berkas dari folder `backend/`:
   - `appsscript.json`: sudah ada, cukup ganti isinya.
   - `Config.gs`: ganti nama `Code.gs` bawaan menjadi `Config`, lalu tempel isinya.
   - `Core.gs`, `Db.gs`, `Pengajuan.gs`, `Auth.gs`, `Setup.gs`: tombol **+** → **Skrip**, lalu tempel isinya.
   Simpan semua berkas dengan Ctrl+S.
4. Pilih fungsi **setupAppEnvironment**, lalu klik ▷ Jalankan. Berikan izin akses saat diminta.
   - Jalankan **sekali**. Jika dijalankan lagi, tidak ada yang berubah.
   - Di Log eksekusi akan tampil lima sandi sementara (administrator, loanadmin, ao, legal, direktur). **Catat sekarang**, karena hanya tampil sekali.
5. Deploy → **Deployment baru** → **Aplikasi web**. Execute as: **Saya**. Who has access: **Siapa saja**. Salin URL yang berakhiran `/exec`.
6. Tes koneksi: buka `URL-EXEC?ping`. Balasan harus diawali `{"success":true`.

Jika berkas backend sudah pernah dipasang sebelumnya (dari versi Google login), jalankan **pasangAkunLogin** sekali. Fungsi ini hanya menambah akun yang belum ada.

## B. Frontend (GitHub Pages)

1. Buat repository publik bernama **NAMA-USER.github.io** di GitHub. Jangan centang README.
2. Ekstrak `eloanadmin-frontend-v1.1.0.zip`. Isi `js/config.js`: ganti `GANTI_DENGAN_URL_EXEC` dengan URL `/exec`. Simpan.
3. Buka folder hasil ekstrak, ketik `powershell` di kolom alamat File Explorer, lalu jalankan satu per satu:

```bash
git init
git add .
git commit -m "eLoanAdmin v1.1.0"
git branch -M main
git remote add origin https://github.com/NAMA-USER/NAMA-USER.github.io.git
git push -u origin main
```

   Saat diminta password, gunakan **Personal Access Token** (centang *repo*), bukan kata sandi akun.
4. Repository → **Settings** → **Pages** → Source: *Deploy from a branch*, Branch: **main**, folder **/ (root)** → Save.

## C. Masuk pertama dan setelan awal

1. Buka alamat situs, misalnya `https://NAMA-USER.github.io`.
2. Masuk dengan nama pengguna **administrator** dan sandi sementara dari langkah A4.
3. Sistem meminta sandi baru. Buat sandi minimal 8 karakter yang memuat huruf dan angka.
4. Buka menu **Pengguna & Akses**, lalu tambah pengguna sesuai kebutuhan. Setiap pengguna baru mendapat sandi sementara yang wajib diganti saat masuk pertama.

## D. Memperbarui setelah perubahan

- **Frontend**: ubah file, lalu `git add .` → `git commit -m "keterangan"` → `git push`. Situs diperbarui dalam 1–2 menit. Tekan Ctrl+Shift+R bila tampilan belum berubah.
- **Backend**: tempel kode baru, Simpan, lalu Deploy → **Kelola deployment** → ikon pensil → **Versi: Versi baru** → Deploy. Alamat `/exec` tetap sama.

## E. Pembaruan ke versi 1.2.0

1. Backend: tempel ulang seluruh berkas `.gs` dan `appsscript.json`, lalu Deploy → **Kelola deployment** → ikon pensil → **Versi: Versi baru** → Deploy. Alamat `/exec` tetap sama.
2. Jalankan **migrasiKlasifikasi** sekali dari editor Apps Script. Fungsi ini mengganti checklist klasifikasi nasabah (A sampai E) ke versi baru. Aman diulang.
3. Frontend: salin isi folder baru ke repository, lalu `git add .` → `git commit` → `git push`. Tekan Ctrl+Shift+R di browser bila tampilan belum berubah.

Sheet arsip (ArsipDebitur, DataJaminan, DokumenScan) kini dibuat otomatis bila belum ada. Tidak perlu menjalankan fungsi migrasi arsip secara manual.

## Masalah umum

| Gejala | Solusi |
|---|---|
| "Nama pengguna atau sandi salah" | Periksa huruf besar dan kecil. Bila sandi sementara sudah dipakai, minta Administrator mereset sandi. |
| "Terlalu banyak percobaan salah" | Akun terkunci 15 menit setelah 5 kali salah. Tunggu lalu coba lagi. |
| "Akun Anda tidak aktif" | Administrator perlu mengaktifkan kembali akun di menu Pengguna & Akses. |
| Lupa sandi administrator | Jalankan `resetSandiAdministrator` di Apps Script. Sandi baru muncul di Log eksekusi. |
| `git push` ditolak: Password authentication | Gunakan Personal Access Token, bukan kata sandi. |
| Situs 404 di GitHub Pages | `index.html` tidak berada di root repository. Ulangi langkah B3 dari dalam folder hasil ekstrak. |

## Keamanan

- Sandi disimpan sebagai hash dengan garam acak. Sandi tidak pernah disimpan dalam bentuk teks biasa.
- Sesi berlaku 8 jam. Sesi dicabut saat sandi diganti, akun dinonaktifkan, atau sandi direset.
- Setiap perubahan tercatat di sheet `LogAktivitas`.

## F. Pembaruan ke versi 1.2.7

1. Backend: tempel ulang seluruh berkas `.gs` dari folder `backend/`, lalu Deploy → **Kelola deployment** → ikon pensil → **Versi: Versi baru** → Deploy. Alamat `/exec` tetap sama.
2. Tidak perlu menjalankan fungsi migrasi. Tidak ada kolom baru di sheet.
3. Frontend: salin isi folder `frontend/` ke repository (kecuali `js/config.js` yang sudah berisi alamat `/exec` Anda), lalu `git add .` → `git commit` → `git push`. Tekan Ctrl+Shift+R bila tampilan belum berubah.
4. Di menu Administrator: **Pengaturan Master** untuk kode persyaratan baru, **Kop Dokumen PDF** untuk posisi dan ukuran logo serta keterangan per kantor.
