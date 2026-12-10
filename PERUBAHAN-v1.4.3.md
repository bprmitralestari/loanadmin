# Perubahan eLoanAdmin v1.4.3

1. Account Officer: tombol "Kirim ke Loan Admin" tidak lagi gagal dengan pesan "Tahap ini ditangani oleh peran lain".
   Pengajuan bertahap LEGAL yang belum dikirim ke Loan Admin (data lama, atau dikembalikan Direksi) tampil sebagai
   Draft AO, dan kini diteruskan dari Draft ke Pemeriksaan Admin.
2. Loan Admin: setelah "Kirim ke Direksi", halaman kembali ke Daftar Pengajuan. Permohonan yang sudah dikirim ke Direksi
   keluar dari daftar proses Loan Admin, dan kembali bila Direksi mengembalikannya untuk revisi.

Pemasangan: backend tempel ulang berkas .gs dan deploy versi baru (alamat /exec tetap). Frontend salin folder frontend
(kecuali js/config.js), lalu push. Tidak ada migrasi data.
