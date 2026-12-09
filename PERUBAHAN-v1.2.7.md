# Perubahan eLoanAdmin v1.2.7

## 1. Kecepatan buka halaman dan pindah menu
- Semua halaman (detail pengajuan, dokumen checklist, master checklist, pengguna, laporan, tampilan login, kop, daftar persetujuan) kini tampil dari data terakhir secara langsung, lalu diperbarui di latar hanya bila isinya berubah.
- Logo dan gambar halaman masuk di-cache di server per ID berkas, tidak lagi dibaca dari Drive setiap kali login atau memuat profil.
- Script Properties dibaca sekali per eksekusi, tidak lagi di setiap pemanggilan.
- Catatan: angka pasti waktu muat tetap bergantung pada respons Google Apps Script. Perbandingan sebelum dan sesudah sebaiknya diukur dengan `Perf.summary()` di console browser.

## 2. Keamanan (Script Properties dan pemeriksaan server)
- Sandi sementara wajib diganti dan kini ditegakkan di server (sebelumnya hanya di tampilan): akun dengan sandi sementara hanya dapat memakai `me` dan `gantiSandi`.
- Pembandingan sandi memakai pembanding waktu-konstan; waktu respons login tidak lagi membocorkan keberadaan akun.
- Akses berkas dokumen (`fileDokumen`) dan data jaminan (`dataJaminan`) diperiksa kepemilikannya.
- Kesalahan tak terduga tidak lagi menampilkan detail internal ke layar; detail dicatat di log server.
- Batas panjang nama pengguna dan sandi pada login.
- Konfigurasi (ID spreadsheet, folder, token) tetap di Script Properties.

## 3. Isolasi tugas Account Officer
- Setiap AO hanya melihat, mengisi, dan mengunduh pengajuan yang ia buat sendiri, walaupun AO lain berada di kantor yang sama.
- Loan Admin tetap melihat seluruh pengajuan kantornya.
- Pembatasan dilakukan di server (bukan hanya tampilan), termasuk daftar, detail, dashboard, ekspor CSV, dan unduhan berkas.

## 4. Kop surat
- Posisi logo (kiri, tengah, kanan) dan tinggi logo diatur di menu Kop Dokumen PDF (Administrator).
- Garis kop kini selalu hitam, di pratinjau maupun di PDF.

## 5. Keterangan per kantor
- Menu Kop Dokumen PDF (Administrator) memiliki panel "Keterangan per kantor": satu untuk Kantor Pusat dan satu untuk Kantor Cabang Tembesi.
- Keterangan tampil di detail pengajuan bagi pengguna kantor tersebut, dan di bagian bawah PDF pengajuan dari kantor tersebut.

## 6. PDF
- Keterangan "Tahap" dihapus dari lembar PDF.

## 7. Pengaturan Master Checklist
- Tombol tambah persyaratan kini memuat inputan: Kode (diisi Administrator, harus unik), Nama persyaratan, Sumber (Bank dan/atau Nasabah).
- Perorangan dan Badan Usaha: tambah Sifat (Wajib/Opsional). Status legal dihapus.
- Pengikatan Jaminan: Kode, Nama, Sumber, Status legal. Jenis (HT atau Fidusia) dipilih dari tab di atas daftar. Status legal berupa daftar pilihan yang diketik dipisah koma, atau dikosongkan.
- Klasifikasi Nasabah: Kode, Nama, Kelas (A sampai E), Sumber, Status legal (sama seperti pengikatan).
- Sifat untuk pengikatan dan klasifikasi otomatis WAJIB.

## Langkah pemasangan
Lihat PANDUAN-INSTALASI.md bagian F. Tidak ada migrasi data.
