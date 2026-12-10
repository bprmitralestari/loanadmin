# Perubahan eLoanAdmin v1.2.9

## 1. Kecepatan masuk menu
- Setelah login, data semua menu sesuai peran diambil di latar saat browser sedang idle, sehingga halaman pertama yang dibuka sudah tersedia di penyimpanan lokal.
- Menu yang pernah dibuka tampil langsung dari data terakhir dan diperbarui hanya bila isinya berubah (dari v1.2.8).
- Catatan: waktu respons pertama tetap bergantung pada Google Apps Script. Ukur dengan `Perf.summary()` di console browser.

## 2. Mode gelap dan mode terang
- Tombol "Mode gelap" / "Mode terang" ada di bilah atas (setelah masuk) dan di halaman masuk.
- Pilihan disimpan di browser masing-masing.

## 3. Direktur: permohonan Bagian Legal tidak muncul di Beranda
- Penyebab: daftar tugas di Beranda dipotong 20 baris. Permohonan Loan Admin yang lebih lama mengisi seluruh 20 baris, sehingga permohonan Legal terpotong. Nama debitur yang sama bukan penyebabnya.
- Sekarang daftar tugas Direktur memuat hingga 500 baris, dan Beranda menampilkan kedua bagian.

## 4 sampai 9 (sudah ada di v1.2.8)
- Posisi nama organisasi dan keterangan kop, posisi logo horizontal dan vertikal, keterangan per kantor di bawah nama organisasi, dan kolom Status legal yang dihapus untuk Perorangan dan Badan Usaha. Lihat PERUBAHAN-v1.2.8.md.

## 6. PDF permohonan Legal: SKMHT dan APHT
- Status legal pengikatan jaminan kini menampilkan nama pilihan yang dipilih (SKMHT atau APHT), bukan tanda strip.

## 7. Kop PDF Legal sama dengan Loan Admin
- Kop memakai fungsi dan pengaturan yang sama. Judul dokumen di bawah kop tetap berbeda: "LEMBAR HASIL REVIEW LEGAL" untuk Legal, dan judul checklist untuk Loan Admin.
