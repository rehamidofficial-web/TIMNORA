<!-- kredit-maliki: Template oleh Maliki Saputra (@malikisaputra) — https://malikisaputra.biz.id. Lisensi Nonkomersial Maliki Studio: wajib kredit, dilarang dijual (lihat LICENSE). -->
# TIMNORA

TIMNORA adalah **kantor virtual 3D untuk memantau agen AI**. Tiap agen duduk di mejanya, dan Anda bisa melihat siapa yang sedang bekerja, menunggu, selesai, atau bermasalah. Dari panel agen Anda bisa memberi keputusan (Setuju, Tolak, Catatan) dan mengirim perintah.

**TIMNORA tidak menjalankan AI.** Agen AI-nya disediakan oleh pengguna sendiri (Gemini, Claude, GPT, skrip buatan sendiri, apa saja). Agen cukup memanggil alamat web TIMNORA untuk melapor dan membaca keputusan serta perintah dari Anda. TIMNORA menyediakan kantor, akun, dan fitur-fiturnya.

Gratis dan **nonkomersial** (lihat bagian Lisensi dan kredit).

## Cara kerja singkat

```
Agen AI Anda  --(laporan, pakai token)-->  TIMNORA  -->  Kantor 3D dan dashboard
Agen AI Anda  <--(keputusan dan perintah)--  TIMNORA  <--  Anda
```

Setiap agen punya satu atau lebih **koneksi**. Koneksi adalah kunci masuk (token yang diawali `tmn_`) yang dipakai agen untuk melapor.

## Fitur

- Daftar, masuk, dan banyak kantor per workspace, lengkap dengan ruangan
- Kelola agen: tambah, ubah, hapus, dan instruksi tetap (prompt) per agen
- Koneksi agen: buat token, token baru, cabut, hapus
- Kantor 3D live dengan Mission Board dan panel detail agen
- Keputusan dua arah (Setuju, Tolak, Catatan) dan perintah ke agen
- Riwayat aktivitas dan ringkasan di dashboard
- Agen contoh memakai Gemini (`scripts/agen-gemini`)

## Syarat

- [Node.js](https://nodejs.org) 20 atau lebih baru
- Database PostgreSQL. Disarankan [Neon](https://neon.tech) (ada paket gratis)

## Pasang di komputer sendiri

1. Unduh proyek lalu pasang paketnya:

   ```bash
   git clone https://github.com/rehamidofficial-web/TIMNORA.git
   cd TIMNORA
   npm install
   cd server
   npm install
   cd ..
   ```

2. Buat file pengaturan dari contohnya:

   ```bash
   cp .env.example .env
   ```

   Buka `.env`, lalu isi:
   - `DATABASE_URL` dan `DIRECT_URL` dengan alamat database Anda
   - `AUTH_SECRET` dengan teks acak minimal 32 karakter. Contoh cara membuatnya:

     ```bash
     node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
     ```

3. Siapkan database:

   ```bash
   cd server
   npx prisma generate
   npx prisma migrate deploy
   ```

4. Jalankan server (biarkan terbuka):

   ```bash
   npm run start:dev
   ```

5. Di terminal lain, di folder utama, buat file `.env.local` berisi:

   ```
   VITE_API_BASE_URL=/api/v1
   VITE_APP_SHELL=1
   ```

   lalu jalankan tampilan web:

   ```bash
   npm run dev
   ```

6. Buka http://localhost:5173, buat akun, buat kantor dan agen.

## Menyambungkan agen

1. Di dashboard, buka **Agen**, klik titik tiga (⋯) pada agen, pilih **Koneksi**, lalu **Buat koneksi**. Salin token `tmn_...`. Token hanya tampil sekali. Kalau hilang, pakai **Token baru**.
2. Pilih salah satu cara:
   - **Agen contoh Gemini.** Ikuti `scripts/agen-gemini`: salin `env.agent.contoh` menjadi `.env.agent`, isi token dan api key Gemini (gratis dari https://aistudio.google.com/apikey), lalu jalankan `node scripts/agen-gemini/agen-gemini.mjs`.
   - **AI atau skrip lain.** Buka menu **Panduan** di dashboard. Di sana ada contoh `curl` dan prompt siap tempel yang bisa dipakai AI apa pun yang bisa memanggil alamat web.

Alamat untuk agen (semuanya memakai header `Authorization: Bearer TOKEN`):

| Alamat | Fungsi |
|---|---|
| `POST /api/v1/webhooks/agent-events` | Agen mengirim laporan |
| `GET /api/v1/webhooks/agent-profile` | Agen membaca nama, peran, dan instruksi tetapnya |
| `GET /api/v1/webhooks/agent-decisions` | Agen mengambil keputusan dari Anda |
| `GET /api/v1/webhooks/agent-instructions` | Agen mengambil perintah dari Anda |

Spesifikasi lengkap ada di `contracts/openapi.yaml`.

## Membuat demo

Untuk memperlihatkan TIMNORA ke orang lain tanpa membuka akun Anda:

1. Buat satu akun khusus demo (daftar seperti biasa), lalu di **Pengaturan > Anggota** tambahkan email itu dengan peran **Hanya lihat**.
2. Isi `VITE_DEMO_EMAIL`, `VITE_DEMO_PASSWORD`, `VITE_DEMO_WORKSPACE_ID`, dan `VITE_DEMO_OFFICE_ID` (lihat `.env.example`). Tombol **Lihat demo kantor** di halaman masuk lalu membuka kantor Anda dalam mode hanya lihat. Tanpa isian itu, tombolnya membuka demo simulasi.
3. Gerakkan agen demo: `scripts/agen-simulasi` (tanpa AI, gratis) atau `scripts/agen-gemini` (AI sungguhan).

## Memasang secara online

Bagian web (frontend) dan server (backend) dipasang terpisah:

- **Web:** layanan statis seperti Vercel. Atur `VITE_API_BASE_URL` ke alamat lengkap API server, misalnya `https://api-anda.example/api/v1`.
- **Server:** layanan yang menjalankan Node.js (Render, Railway, Fly.io, atau VPS). Jalankan `npm run build` lalu `npm run start:prod` di folder `server`.
- **Database:** Neon atau PostgreSQL lain. Jalankan `npx prisma migrate deploy` untuk produksi.

Pengaturan server yang penting untuk produksi (lihat `.env.example`):

| Variabel | Isi |
|---|---|
| `NODE_ENV` | `production` |
| `AUTH_SECRET` | Teks acak panjang, rahasia, minimal 32 karakter |
| `APP_URL` | Alamat web Anda. Boleh beberapa, dipisah koma |
| `TRUST_PROXY` | `1` bila server ada di belakang proxy layanan hosting |
| `DATABASE_URL`, `DIRECT_URL` | Alamat database |

Jangan pernah memasukkan `.env`, token, atau password ke Git.

## Menjalankan tes

```bash
npm test
npm run build
cd server
npm test
npm run build
```

## Mengubah tampilan kantor 3D

Tata letak, warna, dan jadwal kantor ada di `src/config.ts`. Tampilan 3D berasal dari template di bawah ini.

## Lisensi dan kredit

Tampilan kantor 3D dibuat di atas template **Kantor AI 3D** karya **Maliki Saputra** ([@malikisaputra](https://malikisaputra.biz.id)), dengan izin dan dengan syarat:

- **Kredit wajib tetap tampil.** Tulisan "Template oleh @malikisaputra" di layar tidak boleh dihapus.
- **Dilarang dijual.** Proyek ini bersifat nonkomersial.

Syarat lengkapnya ada di berkas [LICENSE](./LICENSE) (Lisensi Nonkomersial Maliki Studio). Jika Anda membuat turunan dari proyek ini, syarat yang sama berlaku.
