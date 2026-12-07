# Definition of Done — TIMNORA

Sebuah task dianggap selesai hanya jika:

1. Kriteria penerimaan task terpenuhi.
2. Tidak merusak perilaku kantor 3D yang sudah ada.
3. TypeScript tidak memiliki error.
4. Tes relevan ditambahkan atau diperbarui.
5. `npm test` lulus.
6. `npm run build` lulus untuk frontend; backend memiliki build/test sendiri.
7. Validasi input dan penanganan error tersedia.
8. Endpoint privat memeriksa autentikasi dan akses workspace.
9. Tidak ada secret, token, password, atau data pribadi di log maupun commit.
10. Dokumentasi konfigurasi dan API diperbarui.
11. Perubahan besar diuji manual pada desktop dan viewport mobile.
12. Migrasi database dapat diterapkan di development dan memiliki strategi rollback/backup sebelum production.

Warning bundler bukan otomatis kegagalan, tetapi harus dicatat dan dievaluasi. Jangan menurunkan batas warning hanya untuk menyembunyikan masalah.
