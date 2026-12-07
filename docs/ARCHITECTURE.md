# Arsitektur teknis TIMNORA

## 1. Kondisi awal yang sudah diverifikasi

Berdasarkan arsip repository yang diperiksa:

- Frontend menggunakan React 19, TypeScript, Vite, dan Three.js.
- Entry utama: `src/main.tsx` dan `src/App.tsx`.
- Scene 3D: `src/OfficeScene.tsx`.
- Konfigurasi kantor, ruangan, agen, jadwal, dan laporan contoh: `src/config.ts` serta `src/laporan.json`.
- Logika jadwal dan status: `src/office.ts`.
- Variasi visual 3D berada di `src/gaya/`.
- `npm test` menjalankan `scripts/test.mjs`.

Pengguna melaporkan 6 tes lulus dan `npm run build` berhasil. Build menampilkan warning chunk besar untuk bundle scene 3D (564,58 kB sebelum gzip), bukan error.

## 2. Keputusan arsitektur MVP

Pertahankan frontend yang ada. Tambahkan backend secara terpisah agar perubahan backend tidak merusak kantor 3D.

```text
Browser
  React + TypeScript + Vite
  Existing Three.js OfficeScene
  Dashboard / Office Settings / Agent Management
            |
            | HTTPS REST + WebSocket (later)
            v
Backend API
  NestJS + TypeScript
  Auth / Workspace / Office / Agent
  Webhook ingestion / Reports / Usage
            |
            v
PostgreSQL <---- Prisma ORM
```

Integrasi eksternal:

```text
External AI Agent / n8n / custom script
                |
                | POST signed/token-authenticated event
                v
       TIMNORA Webhook API
                |
        Validate + authorize
        Rate limit + idempotency
                |
          PostgreSQL
                |
        Dashboard / 3D status
```

## 3. Stack yang disarankan

| Area | Pilihan |
|---|---|
| Frontend | React + TypeScript + Vite (existing) |
| 3D | Three.js (existing) |
| Backend | NestJS + TypeScript |
| Database | PostgreSQL |
| ORM | Prisma |
| API | REST, dokumentasi OpenAPI |
| Realtime | Polling awal; WebSocket setelah alur data stabil |
| Auth | Session/JWT dengan strategi aman; password di-hash menggunakan Argon2id atau bcrypt yang dikonfigurasi benar |
| Test | Vitest/Jest sesuai aplikasi, Supertest untuk API, tes integrasi database |

Jangan menambahkan Next.js atau React Three Fiber hanya karena populer. Pertahankan stack yang sudah bekerja kecuali ada alasan teknis dan migrasi yang terukur.

## 4. Struktur folder target

```text
project-root/
  src/                       # frontend existing; pertahankan
    App.tsx
    OfficeScene.tsx
    config.ts                # bertahap diganti sumber data API
    gaya/
  server/                    # backend NestJS baru
    src/
      auth/
      workspaces/
      offices/
      agents/
      connections/
      webhooks/
      activities/
      reports/
      subscriptions/
  prisma/
    schema.prisma
    migrations/
  docs/
  contracts/
  .env.example
  AGENTS.md
```

Struktur ini target, bukan instruksi untuk memindahkan file sekarang. Backend dapat dibuat sebagai workspace/package terpisah setelah struktur dan package manager diputuskan.

## 5. Aturan integrasi dengan frontend lama

- Jangan hapus `config.ts` pada tahap awal; gunakan sebagai data demo/fallback.
- Pisahkan tipe data domain dari komponen Three.js.
- Buat adapter yang mengubah data API menjadi format yang dibutuhkan `OfficeScene`.
- Pertahankan seluruh gaya 3D dan query parameter yang sudah ada sampai ada tes pengganti.
- Gunakan mock API lokal sebelum menghubungkan database.
- Jangan mengikat animasi visual ke status palsu ketika mode data live aktif.

## 6. Keamanan webhook

- Token acak minimal 256 bit.
- Simpan hanya hash token; tampilkan token mentah satu kali.
- Sediakan revoke dan rotate token.
- Batasi ukuran body dan jumlah request.
- Validasi schema payload dan timestamp bila signature dipakai.
- Terapkan idempotency key / external event ID.
- Jangan pernah log token, password, atau data rahasia.
- Pastikan koneksi terikat ke agent dan workspace yang tepat.

## 7. Biaya nol rupiah

Kembangkan dan uji secara lokal terlebih dahulu. Free tier hosting/database dapat berubah, memiliki batas, atau memerlukan kartu pembayaran. Jangan menjanjikan bahwa seluruh deployment produksi akan selalu gratis. Hindari API model AI berbayar; MVP menerima event dari agen yang dijalankan pengguna sendiri.

## 8. Catatan lisensi

Pengguna menyatakan sudah memperoleh izin menggunakan repository. Arsip yang diperiksa memiliki README yang menyebut MIT, tetapi file `LICENSE` menyebut lisensi nonkomersial. Simpan izin tertulis dan pastikan izin tersebut mencakup penggunaan komersial, modifikasi, distribusi, serta atribusi yang diwajibkan. Jangan menghapus kredit atau file lisensi tanpa dasar izin yang jelas.
