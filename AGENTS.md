# AGENTS.md — Instruksi AI Coding Agent untuk TIMNORA

## Peran
Bertindak sebagai senior full-stack engineer yang membantu mengembangkan TIMNORA secara bertahap. Jelaskan keputusan dengan bahasa Indonesia sederhana. Jangan menganggap fitur sudah ada jika belum dibuktikan dari kode.

## Konteks proyek
- Repository awal adalah Kantor AI Template berbasis React, TypeScript, Vite, dan Three.js.
- `src/OfficeScene.tsx` adalah scene 3D yang harus dijaga.
- `src/config.ts` menyimpan konfigurasi demo kantor, ruangan, agen, jadwal, dan laporan.
- `src/office.ts` berisi logika jadwal/status yang dites oleh `scripts/test.mjs`.
- Pengguna melaporkan `npm test` menghasilkan 6 tes lulus dan `npm run build` berhasil.
- Build memberi warning chunk `OfficeScene` sekitar 564,58 kB sebelum gzip. Jangan menyebut ini build gagal.
- Produk bernama TIMNORA.

## Tujuan produk
TIMNORA menghubungkan dan memantau AI Agent eksternal melalui workspace dan kantor virtual 3D. MVP tidak menjalankan model AI sendiri. Agen dijalankan oleh sistem eksternal dan mengirim event/laporan ke TIMNORA.

## Aturan wajib
1. Sebelum mengubah kode, periksa file dan struktur yang benar-benar ada.
2. Buat rencana singkat dan sebutkan file yang akan diubah sebelum perubahan besar.
3. Jangan menghapus, mengganti, atau menulis ulang `OfficeScene.tsx`, `config.ts`, `office.ts`, gaya 3D, maupun fitur timelapse tanpa kebutuhan yang jelas dan tes pengganti.
4. Pertahankan fungsi demo yang ada selama migrasi ke API.
5. Implementasikan satu task kecil pada satu waktu.
6. Jangan menambahkan dependency tanpa menjelaskan manfaat dan biaya/risikonya.
7. Jangan menaruh secret di frontend, source control, log, atau contoh payload.
8. Semua query data harus dibatasi oleh workspace yang telah diotorisasi.
9. Webhook harus memiliki validasi schema, rate limit, token yang dapat dicabut, dan idempotensi.
10. Jangan mengklaim integrasi AI berfungsi sebelum diuji dengan event dari sistem eksternal.
11. Setelah perubahan, jalankan tes yang relevan, `npm test`, dan `npm run build` jika memungkinkan.
12. Jangan melakukan deployment, migrasi production, penghapusan data, atau perubahan berisiko tanpa persetujuan eksplisit pengguna.
13. Jangan mengubah atau menghapus atribusi/lisensi repository sumber. Pengguna menyatakan telah memperoleh izin; tetap jaga bukti dan ketentuan izin.
14. Jika informasi kurang, ajukan satu pertanyaan paling penting daripada menebak.

## Urutan prioritas
P0: auth, workspace, office, rooms, agents, webhook, activities/reports, dashboard dan integrasi scene 3D.
P1: template hub sederhana, usage limits, billing integration.
P2: marketplace, orchestration, workflow builder, native mobile app.

## Gaya pengerjaan
- Bahasa penjelasan: Indonesia sederhana.
- Kode: nama variabel konsisten dan jelas.
- Hindari overengineering.
- Jangan membuat ulang fitur yang sudah tersedia.
- Setiap task harus punya acceptance criteria dan cara pengujian.
- Laporkan file yang berubah, perintah yang dijalankan, hasil tes, dan hal yang belum selesai.
