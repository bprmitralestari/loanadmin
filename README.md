# eLoanAdmin — Frontend (GitHub Pages) v1.2.0

Aplikasi manajemen administrasi kredit **PT BPR Mitra Lestari (Bank Mitra)**.
Frontend ini statis (HTML, CSS, JavaScript). Semua data dan aturan ada di backend Google Apps Script.

## Struktur folder

```
index.html            ← halaman utama (wajib di root repository)
css/style.css         ← tampilan (palet Bank Mitra)
js/config.js          ← alamat URL /exec backend (diisi saat pemasangan)
js/api.js             ← komunikasi ke Apps Script, cache, pengukur waktu
js/app.js             ← login Google, routing, dan semua layar
assets/logo_mitra.png ← logo Bank Mitra
PANDUAN-INSTALASI.md  ← panduan pemasangan lengkap
```

## Cara kerja singkat

- Login memakai nama pengguna dan sandi. Backend memberi sesi bertanda tangan HMAC yang berlaku 8 jam.
- Setiap permintaan membawa sesi. Backend memeriksa tanda tangan, masa berlaku, dan status akun di sheet `Pengguna` (RBAC).
- Permintaan baca dan tulis dikirim sebagai POST JSON (`Content-Type: text/plain`) agar tidak memicu preflight CORS.
- Data baca disimpan sementara di `localStorage` (stale-while-revalidate) agar layar terbuka instan.
- Untuk memeriksa kecepatan di console browser: `Perf.table()` dan `Perf.summary()`.

## Batas yang perlu diketahui

- Pratinjau dokumen mengunduh berkas dari backend (maksimal 15 MB).
- Export "Excel" menghasilkan CSV yang dibuka langsung oleh Microsoft Excel.
- Versi ini memakai kuota Google Apps Script gratis/Workspace. Batas harian tercantum di PANDUAN-INSTALASI.md.
