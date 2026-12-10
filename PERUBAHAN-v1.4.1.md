# Perubahan eLoanAdmin v1.4.1

1. Account Officer: setelah membuat pengajuan baru, halaman langsung berpindah ke Dokumen Checklist pengajuan tersebut.
2. Account Officer: setelah Simpan Checklist, tombol "Kirim ke Loan Admin" muncul juga di kanan bawah.
3. Loan Admin: setelah Simpan Checklist, tombol "Kirim ke Direksi" muncul juga di kanan bawah.
4. Bagian Legal: setelah Simpan Pengikatan & Klasifikasi (dan keputusan keduanya Sesuai), tombol "Kirim ke Direksi" muncul juga di kanan bawah.
5. PDF: baris login (username/email) di bawah nama tanda tangan dihapus.
6. PDF: nama bagian dihapus dari keterangan peran di atas tanda tangan (Dibuat oleh, Diperiksa & Difile, Mengetahui/Menyetujui).

Pemasangan: backend tempel ulang berkas .gs dan deploy versi baru (alamat /exec tetap). Frontend salin folder frontend (kecuali js/config.js). Tidak ada migrasi.
