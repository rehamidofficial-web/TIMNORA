# Demo live TIMNORA

Dokumen ini menjelaskan cara menjalankan kantor 3D memakai event nyata dari agen demo.

## 1. Jalankan backend

Di Windows Git Bash:

```bash
cd server
npm run start:dev
```

Backend biasa berjalan di `http://localhost:3000`.

## 2. Buat data demo

Kembali ke folder utama lalu jalankan:

```bash
cd ..
npm run demo:seed
```

Script membuat akun demo, workspace, office, ruangan, lima agen, dan satu koneksi webhook untuk setiap agen.

Jika `DEMO_PASSWORD` tidak disetel, script membuat kata sandi acak dan menyimpannya di `scripts/demo/.demo-state.json`. Kata sandi tidak dicetak.

## 3. Jalankan frontend live

Di Git Bash:

```bash
export VITE_API_BASE_URL=/api/v1
export VITE_SHOW_AUTH_PANEL=1
npm run dev
```

Jika shell memerlukan satu baris, alternatifnya:

```bash
VITE_API_BASE_URL=/api/v1 VITE_SHOW_AUTH_PANEL=1 npm run dev
```

## 4. Masuk ke panel demo

Buka `http://localhost:5173`.

Gunakan email `demo-timnora@example.test`. Ambil kata sandi dari `scripts/demo/.demo-state.json`; jangan menempelkan token atau kata sandi ke URL.

## 5. Buka kantor live

Script seed mencetak alamat lengkap. Contoh bentuknya:

```text
http://localhost:5173/?live=1&workspace=<workspace-uuid>&office=<office-uuid>
```

Jangan memasukkan token ke alamat.

## 6. Kirim event

Skenario tetap:

```bash
npm run demo:send -- --scenario
```

Satu putaran:

```bash
npm run demo:send -- --once
```

Loop lima agen:

```bash
npm run demo:send -- --loop
```

Di loop, `Ctrl+C` menghentikan pengiriman dengan rapi. Interval bawaan 8 detik dan minimum 5 detik.

Status yang terlihat:
- `WORKING`: agen bekerja di meja.
- `WAITING`: agen menunggu, dengan tanda `!`.
- `COMPLETED`: agen tampak selesai.
- `ERROR`: meja berkedip merah.
- `IDLE`: agen santai atau diam.

## 7. Hapus data demo

Dry-run:

```bash
npm run demo:cleanup
```

Penghapusan nyata:

```bash
npm run demo:cleanup -- --yes
```

Cleanup hanya menghapus workspace milik akun email demo dan menghapus file state setelah berhasil.

## 8. Pemecahan masalah

### 401: belum masuk

Pastikan panel masuk terlihat dan email/kata sandi demo sudah dimasukkan. Pesan yang diharapkan: `Belum masuk, menampilkan demo`.

### Tertulis Terputus

Periksa backend di `http://localhost:3000/api/v1/health`. Pastikan jaringan API tersedia dan `VITE_API_BASE_URL=/api/v1`.

### Port 3000 tidak jalan

Jalankan kembali:

```bash
cd server
npm run start:dev
```

Pastikan file `.env` berisi `DATABASE_URL` dan `AUTH_SECRET`.

### HTTP 429

Artinya rate limit webhook terlampaui. Tunggu sesuai `Retry-After`; script pengirim akan menaati jeda ini.
