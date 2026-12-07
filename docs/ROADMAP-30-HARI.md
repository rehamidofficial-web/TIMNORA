# Roadmap TIMNORA — 30 hari

Roadmap ini adalah target kerja yang ketat untuk MVP, bukan jaminan peluncuran komersial. Prioritasnya membuktikan alur end-to-end satu workspace, satu kantor, dan satu agen eksternal.

## Minggu 1 — Stabilkan dan siapkan fondasi

| Hari | Task | Hasil |
|---:|---|---|
| 1 | Simpan baseline, branch Git, catat hasil test/build | Titik pemulihan |
| 2 | Audit komponen dan data flow kantor 3D | Peta integrasi |
| 3 | Buat struktur docs dan definisi domain | Kontrak domain |
| 4 | Siapkan backend NestJS terpisah | API menyala lokal |
| 5 | Siapkan PostgreSQL lokal dan Prisma | Koneksi DB |
| 6 | Terapkan schema awal dan migrasi development | Tabel MVP |
| 7 | Auth dasar dan tes auth | Login/register lokal |

## Minggu 2 — Workspace, office, agent

| Hari | Task | Hasil |
|---:|---|---|
| 8 | Workspace CRUD dan membership owner | Workspace tersimpan |
| 9 | Office CRUD | Kantor per workspace |
| 10 | Room CRUD dan konfigurasi posisi | Ruangan tersimpan |
| 11 | Agent CRUD dan status kanonis | Agen tersimpan |
| 12 | Authorization guard workspace | Isolasi akses |
| 13 | API client frontend + mock fallback | UI membaca API |
| 14 | Tes integrasi dan perbaikan | Alur data stabil |

## Minggu 3 — Integrasi agen dan visualisasi

| Hari | Task | Hasil |
|---:|---|---|
| 15 | Generate/revoke webhook token | Koneksi aman |
| 16 | Webhook endpoint dan validasi payload | Event diterima |
| 17 | Idempotensi dan rate limit | Event aman dari duplikasi/abuse |
| 18 | Simpan AgentActivity dan AgentReport | Riwayat tersimpan |
| 19 | Dashboard aktivitas dan detail agen | Data mudah dibaca |
| 20 | Adapter data API ke OfficeScene | Status live di 3D |
| 21 | Tes end-to-end dengan script pengirim contoh | Demo integrasi |

## Minggu 4 — Template, usage, hardening

| Hari | Task | Hasil |
|---:|---|---|
| 22 | Template kantor bawaan | Template dapat dipasang |
| 23 | Usage records dan batas paket | Kuota dasar |
| 24 | UI paket dan halaman billing placeholder | Struktur monetisasi |
| 25 | Mode 2D/list dan optimasi loading 3D | Fallback responsif |
| 26 | Tes keamanan workspace dan webhook | Temuan keamanan ditangani |
| 27 | Tes browser, mobile, error states | QA |
| 28 | Dokumentasi setup dan API | Panduan pengguna/developer |
| 29 | Deployment staging pada free tier yang tersedia | URL uji coba |
| 30 | Uji pengguna terbatas dan prioritas backlog | Keputusan launch |

## Kriteria MVP hari ke-30

- Pengguna dapat login dan membuat workspace.
- Pengguna dapat membuat kantor dan minimal satu agen.
- Agen eksternal dapat mengirim event melalui webhook.
- Event tervalidasi, tersimpan, dan tidak terduplikasi.
- Status agen di dashboard dan kantor 3D berasal dari data backend.
- Pengguna dapat membaca riwayat aktivitas.
- Data workspace terisolasi.
- Build, unit test, dan tes alur utama berhasil.

## Jika waktu tidak cukup

Prioritas minimum: auth + workspace + agent + webhook + activity history + satu agen terlihat di kantor 3D. Template hub, billing aktif, realtime WebSocket, dan marketplace dapat ditunda. Jangan mengorbankan keamanan untuk mengejar tenggat.
