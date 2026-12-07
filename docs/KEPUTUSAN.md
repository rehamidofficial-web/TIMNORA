# Keputusan Produk & Teknis TIMNORA

Dokumen ini mencatat keputusan arsitektur dan produk yang sudah disepakati agar pengembangan tetap konsisten.

1. **Penyimpanan properti visual agen dan ruangan (`Agent.avatarConfig` & `OfficeRoom.config`)**
   Properti visual agen dan ruangan (`warna`, `x`, `z`, `x0`, `x1`, `karpet`) disimpan di field JSON `Agent.avatarConfig` dan `OfficeRoom.config` agar skema database tetap ringkas tanpa migrasi kolom visual berulang.

2. **Pembaruan status live kantor 3D menggunakan polling REST**
   Status live di kantor 3D memakai polling REST terlebih dahulu, sedangkan WebSocket ditunda sampai alur data dan stabilitas backend terbukti.

3. **MVP tidak menjalankan model AI sendiri**
   MVP tidak menjalankan model AI secara langsung; agen dijalankan oleh sistem eksternal dan mengirim event atau laporan ke TIMNORA melalui webhook.

4. **Status izin komersial template**
   Izin komersial dari kreator template masih menunggu (task T0), sehingga pengembangan lokal tetap berjalan namun fitur pembayaran nyata tidak boleh dibuka sebelum izin resmi ada.
