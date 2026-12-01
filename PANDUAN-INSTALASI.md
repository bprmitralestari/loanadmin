# Panduan Pemasangan eLoanAdmin (versi 1.0.0)

Panduan ini untuk pengguna awam. Ikuti urutan langkah. Setiap langkah bisa dicek ulang dari versi HTML (panduan artifact) yang disediakan terpisah.

Yang dibutuhkan: akun Google (pemilik aplikasi), akun GitHub, browser Chrome/Edge, dan koneksi internet.

## A. Backend (Google Apps Script)

1. Buka https://script.google.com/home/projects/create. Ganti nama proyek menjadi **eLoanAdmin Backend**.
2. Tampilkan `appsscript.json`: ⚙ Project Settings → centang *Show "appsscript.json" manifest file in editor*.
3. Buat 6 berkas dengan isi dari folder `backend/`:
   - `appsscript.json` — sudah ada, cukup ganti isinya.
   - `Config.gs` — ganti nama `Code.gs` bawaan menjadi `Config`, lalu tempel isinya.
   - `Core.gs`, `Db.gs`, `Pengajuan.gs`, `Setup.gs` — tombol **+** → **Skrip**, tempel isinya.
   Simpan semua berkas dengan Ctrl+S.
4. Pilih fungsi **setupAppEnvironment** di toolbar, lalu klik ▷ Jalankan. Berikan izin akses saat diminta.
   - Fungsi ini hanya perlu dijalankan **sekali**. Bila dijalankan ulang, ia tidak mengubah apa pun.
   - Tunggu sampai log menulis *Setup selesai*.
5. Isi Client ID Google: ⚙ Project Settings → **Script properties** → **Add script property**. Nama `GOOGLE_CLIENT_ID`, nilai Client ID dari langkah C di panduan artifact. Simpan.
6. Deploy → **Deployment baru** → jenis **Aplikasi web**.
   - Execute as: **Saya**
   - Who has access: **Siapa saja**
   - Salin URL yang berakhiran `/exec`.
7. Tes koneksi: buka `URL-EXEC?ping`. Balasan harus diawali `{"success":true`.

## B. Frontend (GitHub Pages)

1. Buat akun di https://github.com bila belum ada.
2. Buat repository baru dengan nama **NAMA-USER.github.io** (ganti NAMA-USER dengan username GitHub Anda). Pilih **Public**. Jangan centang README.
   > Nama ini membuat situs Anda berada di `https://NAMA-USER.github.io`. Alamat ini yang didaftarkan di Google Cloud sebagai origin.
3. Ekstrak `eloanadmin-frontend-v1.0.0.zip`. Buka folder hasil ekstrak. Di dalamnya ada `index.html`.
4. Isi `js/config.js`: ganti `GANTI_DENGAN_URL_EXEC` dengan URL `/exec` dari langkah A6. Simpan.
5. Buka folder hasil ekstrak, ketik `powershell` di kolom alamat File Explorer, lalu jalankan satu per satu:

```bash
git init
git add .
git commit -m "eLoanAdmin v1.0.0"
git branch -M main
git remote add origin https://github.com/NAMA-USER/NAMA-USER.github.io.git
git push -u origin main
```

   Saat diminta password, pakai **Personal Access Token** (GitHub → Settings → Developer settings → Tokens, centang *repo*), bukan kata sandi akun.
6. Aktifkan situs: repository → **Settings** → **Pages** → Source: *Deploy from a branch* → Branch: **main**, folder **/ (root)** → Save. Tunggu 1–2 menit.
7. Salin alamat situs yang tampil, misalnya `https://NAMA-USER.github.io`.

## C. Login Google (Google Cloud)

1. Buka https://console.cloud.google.com, buat proyek **eLoanAdmin**.
2. Buka **Google Auth Platform** → Branding. Isi nama aplikasi dan email. Audience: **Internal** (bila memakai Google Workspace Bank Mitra) atau **External**.
3. Buka **Clients** → **Create client** → Web application.
   - **Authorized JavaScript origins**: tambahkan `https://NAMA-USER.github.io`.
   - Tanpa garis miring di akhir, dan tanpa `/nama-repo`.
4. Salin **Client ID**. Tempel ke Script properties Apps Script seperti pada langkah A5.

## D. Setelan awal

1. Buka alamat situs Anda. Klik **Masuk dengan Akun Google Bank Mitra**.
2. Akun yang masuk pertama kali adalah **Loan Admin** pertama (pemilik proyek Apps Script).
3. Tambah pengguna lain: buka spreadsheet **Database — eLoanAdmin** → sheet **Pengguna** → isi kolom `email`, `nama`, `role`, `aktif`.
   - `role` harus salah satu dari: `AO`, `LOAN_ADMIN`, `LEGAL`, `DIREKSI`.
   - `aktif` diisi `TRUE` atau `FALSE`.
4. Uji alur: buat satu pengajuan uji sebagai AO, lalu teruskan melalui setiap tahap.

## E. Memperbarui setelah perubahan

- **Frontend**: ubah file di folder, lalu jalankan `git add .` → `git commit -m "keterangan"` → `git push`. Situs diperbarui dalam 1–2 menit. Tekan Ctrl+Shift+R di browser bila tampilan belum berubah.
- **Backend**: tempel kode baru, Simpan, lalu Deploy → **Kelola deployment** → ikon pensil → **Versi: Versi baru** → Deploy. Alamat `/exec` tetap sama.

## Masalah umum

| Gejala | Penyebab dan solusi |
|---|---|
| Layar masuk kosong atau tombol Google tidak muncul | GOOGLE_CLIENT_ID belum diisi, atau origin belum didaftarkan. Lihat langkah A5 dan C3. |
| `Akun Anda belum terdaftar` | Email belum ada di sheet Pengguna, atau kolom aktif bernilai FALSE. |
| `Sesi Google tidak valid` | Token kedaluwarsa. Masuk ulang. |
| `Server sedang sibuk` | Dua aksi tulis terjadi bersamaan. Tunggu sebentar lalu coba lagi. |
| `git push` ditolak: Password authentication | Gunakan Personal Access Token, bukan kata sandi. |
| Situs 404 di GitHub Pages | `index.html` tidak berada di root repository. Lihat langkah B5. |
| Data tidak berubah setelah edit langsung di Sheets | Tekan tombol Segarkan, atau tunggu hingga 60 detik. |

## Kuota

Pemicu pemeliharaan (`pasangKeepWarm`) bersifat opsional. Pada akun Gmail biasa, kuota trigger sekitar 90 menit per hari. Pada Google Workspace sekitar 6 jam per hari.

## Keamanan

- Tidak ada kata sandi atau kunci rahasia di kode frontend. Client ID bersifat publik.
- Hak akses ditentukan di server, bukan di browser.
- Setiap perubahan status tercatat di sheet `LogAktivitas`.
