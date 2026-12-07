# PRD — TIMNORA

**Versi:** 1.0  
**Status:** Draft dasar untuk MVP  
**Target pengerjaan awal:** 30 hari  
**Model:** SaaS untuk menghubungkan dan memantau AI Agent melalui kantor virtual 3D.

## 1. Ringkasan produk

TIMNORA adalah platform web untuk membuat kantor virtual, menghubungkan AI Agent yang berjalan di sistem lain, dan memantau aktivitas serta laporan mereka dari satu tempat. Pengguna dapat melihat agen dalam kantor 3D, memeriksa status pekerjaan, membaca laporan, dan mengelola konfigurasi kantor.

TIMNORA pada MVP **bukan** mesin yang membuat atau menjalankan model AI sendiri. Eksekusi AI tetap dilakukan oleh sistem eksternal milik pengguna. TIMNORA menerima event/laporan, menyimpannya, lalu menampilkannya.

## 2. Masalah yang ingin diselesaikan

Pengguna yang menjalankan beberapa AI Agent sering harus memeriksa banyak dashboard, log, atau aplikasi. Status pekerjaan dan hasil agen tersebar sehingga sulit dipantau secara cepat.

TIMNORA menyatukan ringkasan aktivitas itu dalam satu workspace dan visual kantor yang mudah dipahami.

## 3. Sasaran produk

- Memudahkan pengguna memantau beberapa agen dari satu dashboard.
- Menyediakan kantor virtual yang bisa dikonfigurasi per workspace.
- Menyediakan jalur integrasi sederhana melalui webhook dan API.
- Menyimpan riwayat aktivitas dan laporan.
- Menjadi dasar produk SaaS dengan paket gratis dan berbayar.

## 4. Target pengguna awal

1. Developer dan pengguna AI Agent yang sudah menjalankan agen eksternal.
2. Freelancer dan content creator yang menggunakan beberapa asisten AI.
3. Pemilik usaha kecil yang ingin memantau aktivitas otomasi.

MVP diprioritaskan untuk pengguna teknis terlebih dahulu karena mereka lebih siap menghubungkan webhook/API. Antarmuka tetap dirancang agar dapat dipahami pengguna nonteknis.

## 5. Prinsip produk

- Visual kantor 3D yang sudah ada dipertahankan sebagai fondasi.
- Status karakter harus berasal dari data backend, bukan animasi acak yang memberi kesan pekerjaan sungguhan.
- Pengguna dapat melihat detail aktivitas tanpa harus memahami istilah teknis.
- Pengalaman 2D/list tetap tersedia sebagai alternatif jika perangkat tidak kuat menjalankan 3D.
- Data setiap workspace harus terisolasi.
- Mulai dari integrasi dan monitoring; jangan membangun AI execution engine pada MVP.

## 6. Ruang lingkup MVP

### P0 — wajib untuk MVP

| ID | Fitur | Kriteria ringkas |
|---|---|---|
| FR-01 | Registrasi dan login | Pengguna dapat membuat akun dan masuk dengan aman. |
| FR-02 | Workspace | Pengguna dapat membuat dan mengelola workspace. |
| FR-03 | Office | Workspace dapat memiliki kantor virtual dengan konfigurasi tersimpan. |
| FR-04 | Room | Pengguna dapat mengatur nama dan tipe ruangan. |
| FR-05 | Agent | Pengguna dapat menambah, mengubah, menonaktifkan, dan menghapus agen. |
| FR-06 | Agent connection | Pengguna dapat membuat koneksi webhook/API untuk agen. |
| FR-07 | Webhook ingestion | TIMNORA menerima event dengan autentikasi, validasi, dan rate limit. |
| FR-08 | Activity monitor | Aktivitas dan status agen tampil di dashboard dan kantor 3D. |
| FR-09 | Reports | Ringkasan, daftar menunggu, urgensi, dan metrik dapat dilihat. |
| FR-10 | Activity history | Pengguna dapat melihat riwayat aktivitas berdasarkan agen dan waktu. |
| FR-11 | Template dasar | Pengguna dapat memasang template kantor bawaan. |
| FR-12 | Usage limits | Sistem mencatat dan menegakkan batas paket dasar. |
| FR-13 | Responsive & fallback | Dashboard tetap dapat digunakan tanpa tampilan 3D. |

### P1 — setelah MVP stabil

- Integrasi siap pakai untuk n8n dan framework agen populer.
- Template Hub dengan template buatan pengguna.
- Notifikasi email/in-app.
- Kolaborasi anggota workspace dan peran lebih rinci.
- Ekspor laporan.
- Analitik penggunaan dan performa.

### Tidak termasuk MVP

- Menjalankan model AI atau menyediakan token AI.
- Training/fine-tuning model.
- Multi-agent orchestration engine.
- Marketplace dengan pembayaran antarcreator.
- Aplikasi mobile native.
- Workflow builder visual.

## 7. Alur utama pengguna

1. Pengguna membuat akun dan workspace.
2. Pengguna membuat kantor atau memasang template.
3. Pengguna menambahkan agen dan mengisi nama, peran, serta ruangan.
4. Pengguna membuat koneksi webhook untuk agen.
5. TIMNORA menampilkan token webhook satu kali; server hanya menyimpan hash token.
6. Sistem eksternal mengirim event aktivitas ke endpoint TIMNORA.
7. TIMNORA memvalidasi token, payload, workspace, dan idempotency key.
8. Event disimpan sebagai aktivitas/laporan.
9. Dashboard dan kantor 3D memperbarui status agen.
10. Pengguna membuka detail agen untuk membaca riwayat dan hasil.

## 8. Status agen

Status kanonis MVP: `IDLE`, `WORKING`, `WAITING`, `COMPLETED`, `ERROR`, `OFFLINE`.

Status harus diturunkan dari event terbaru dan aturan backend. `OFFLINE` dapat ditentukan dari `last_seen_at` melewati ambang waktu yang dikonfigurasi. Animasi 3D hanya representasi visual dari status ini.

## 9. Kebutuhan nonfungsional

- Keamanan: password di-hash; token webhook tidak disimpan mentah; semua endpoint memeriksa keanggotaan workspace.
- Isolasi: query data wajib dibatasi berdasarkan workspace pengguna.
- Validasi: payload memiliki ukuran maksimum, tipe data tervalidasi, dan teks dibatasi panjangnya.
- Reliabilitas: event duplikat tidak boleh menggandakan aktivitas jika idempotency key sama.
- Performa: dashboard memuat data bertahap; scene 3D dapat dimuat secara lazy.
- Aksesibilitas: kontrol penting tersedia di tampilan 2D dan memiliki label.
- Observabilitas: error server dan kegagalan webhook dicatat tanpa membocorkan secret.
- Privasi: jangan menyimpan data sensitif yang tidak diperlukan; sediakan penghapusan data workspace.

## 10. Model bisnis awal

Harga berikut hanya hipotesis untuk diuji, bukan harga final.

| Paket | Harga uji | Batas awal yang diusulkan |
|---|---:|---|
| Free | Rp0 | 1 workspace, 1 kantor, 3 agen, 1 koneksi |
| Starter | Rp39.000/bulan | 1 workspace, 2 kantor, 10 agen, 5 koneksi |
| Pro | Rp99.000/bulan | 3 workspace, 5 kantor, 30 agen, 20 koneksi |
| Business | Rp249.000/bulan | Batas lebih tinggi dan dukungan tim |

Monetisasi awal berbasis kapasitas workspace, agen, koneksi, dan retensi riwayat. Jangan menjual kredit AI karena eksekusi model bukan layanan TIMNORA pada MVP.

## 11. Metrik keberhasilan

- Activation: pengguna berhasil membuat kantor dan menghubungkan minimal satu agen.
- Time-to-first-event: waktu dari pembuatan koneksi hingga event pertama diterima.
- Weekly active workspaces.
- Jumlah agen aktif per workspace.
- Persentase webhook berhasil diproses.
- Retensi workspace minggu ke-1 dan bulan ke-1.
- Konversi Free ke berbayar setelah ada pengguna aktif.

## 12. Risiko dan mitigasi

| Risiko | Mitigasi |
|---|---|
| 3D berat pada perangkat | Lazy loading, optimasi aset, mode 2D/list. |
| Integrasi tiap framework berbeda | Mulai dari webhook generik dengan kontrak stabil. |
| Data antarworkspace bocor | Otorisasi workspace di setiap service/query dan tes isolasi. |
| Spam/abuse webhook | Secret kuat, rate limit, ukuran payload, rotasi/revoke token. |
| Biaya hosting gratis berubah | Pisahkan konfigurasi dan siapkan opsi pindah provider. |
| Scope melebar | Kunci P0; P1/P2 tidak masuk sprint MVP. |

## 13. Asumsi yang perlu divalidasi

- Ada pengguna yang mau membayar untuk monitoring dan visualisasi AI Agent.
- Webhook generik cukup untuk mendapatkan pengguna awal.
- Paket gratis membantu akuisisi, tetapi batas penggunaan mencegah biaya tak terkendali.
- Pengguna memahami bahwa TIMNORA memonitor agen eksternal, bukan otomatis menjalankan agen tersebut.
