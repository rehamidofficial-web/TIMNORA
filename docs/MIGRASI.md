# Panduan Migrasi Database TIMNORA

Panduan singkat ini menjelaskan alur migrasi database PostgreSQL (Neon) menggunakan Prisma di folder `server/`.

## 1. Membuat Migrasi Baru (Development)

Setelah mengubah `prisma/schema.prisma`, jalankan dari folder `server/`:

```bash
npx prisma migrate dev --name nama_perubahan
```

Perintah ini akan membuat file SQL baru di `prisma/migrations/` dan menerapkannya ke database development (`DIRECT_URL` di `.env`).

## 2. Menerapkan Migrasi di Staging / Production

Di lingkungan staging atau production, **selalu** gunakan:

```bash
npx prisma migrate deploy
```

**Jangan** pernah menjalankan `prisma migrate dev` di staging atau production.

## 3. Perintah yang Dilarang pada Database Berisi Data Penting

Dilarang menjalankan perintah berikut pada database yang sudah memiliki data penting (staging/production):
- `prisma migrate reset` (menghapus seluruh data dan mengulang migrasi dari awal)
- `prisma db push` (mengubah skema tanpa jejak riwayat migrasi)
- Flag `--force` atau `--accept-data-loss`

## 4. Strategi Pemulihan Sebelum Migrasi Production

Prisma **tidak memiliki perintah rollback otomatis** untuk membatalkan migrasi yang sudah diterapkan. Sebelum menjalankan `prisma migrate deploy` di production:
1. **Buat branch cadangan (snapshot) di Neon** terlebih dahulu dari branch production.
2. Jika terjadi masalah setelah migrasi, lakukan pemulihan dengan mengembalikan ke branch cadangan Neon atau membuat migrasi perbaikan baru (`migrate dev` di lokal lalu `migrate deploy`).
