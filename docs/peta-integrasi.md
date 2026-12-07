# Peta Integrasi Kantor 3D TIMNORA

Dokumen ini merangkum hasil audit alur data kantor 3D saat ini dan titik sambung yang diusulkan untuk integrasi dengan backend/API tanpa merusak tampilan 3D maupun fitur demo.

---

## a. Alur Data dari Awal sampai Tampil

```mermaid
flowchart LR
  L["src/laporan.json"] -->|import| C["src/config.ts<br/>(KANTOR, RUANGAN, AGEN, JADWAL, LAPORAN, BABAK)"]
  C -->|import| O["src/office.ts<br/>(officeDesks, missionBoard, lapseAt, idleAt, params)"]
  C -->|import| A["src/App.tsx"]
  O -->|import| A
  G["src/gaya/daftar.ts<br/>(DAFTAR_GAYA, cariGaya, gayaAwal)"] -->|import| A
  A -->|props: desks, night, boardCount, gaya, manual, drive| S["src/OfficeScene.tsx<br/>(Three.js WebGLRenderer)"]
  C -->|import RUANGAN| S
  O -->|import idleAt, DeskState| S
```

**Penjelasan singkat:**
1. `src/laporan.json` menyimpan data laporan harian contoh per agen, lalu diimpor oleh `src/config.ts` menjadi `LAPORAN` bersama konstanta statis `KANTOR`, `RUANGAN`, `AGEN`, `JADWAL`, `JAM_KANTOR`, `BABAK`, `GAYA`, dan `TAMPIL_PEMILIH_GAYA`.
2. `src/office.ts` mengolah data dari `src/config.ts` menjadi fungsi murni: `officeDesks()` menghasilkan daftar `DeskState[]`, `missionBoard()` merangkum item menunggu & metrik, `lapseAt()` menghitung waktu timelapse dari `BABAK`, `idleAt()` mengatur animasi santai, dan `params()` membaca query URL.
3. `src/App.tsx` memanggil fungsi-fungsi dari `src/office.ts` dan `src/gaya/daftar.ts`, merender HUD HTML (jam, daftar misi, pemilih gaya, tag/gelembung di atas meja), serta meneruskan `desks`, `night`, `boardCount`, `gaya`, `manual`, dan `drive` ke `src/OfficeScene.tsx`.
4. `src/OfficeScene.tsx` merender scene 3D menggunakan Three.js dan memproyeksikan posisi HTML `anchors` & `boardAnchor` tiap frame; saat ini `OfficeScene.tsx` masih mengimpor `RUANGAN` langsung dari `src/config.ts`.

---

## b. Tabel Data Hardcode vs Model Prisma

| Data Hardcode (`src/config.ts`) | Model Prisma (`prisma/schema.prisma`) | Field yang Cocok | Field yang Belum Cocok / Catatan |
|---|---|---|---|
| `KANTOR` (`nama`, `subjudul`) | `Office` | `name` ↔ `nama`, `theme` ↔ `GAYA` | `subjudul` belum ada di `Office` (bisa disimpan di `Office.layoutConfig` atau `Workspace.name`). |
| `RUANGAN` (`key`, `label`, `x0`, `x1`, `warna`, `karpet`) | `OfficeRoom` | `name` ↔ `label`, `roomType` ↔ `key`, `positionX` | `x0`, `x1`, `warna`, `karpet` tidak ada sebagai kolom terpisah; bisa disimpan di `OfficeRoom.config` (Json). |
| `AGEN` (`key`, `nama`, `tugas`, `ruang`, `warna`, `x`, `z`) | `Agent` | `externalId` ↔ `key`, `name` ↔ `nama`, `role` ↔ `tugas`, `roomId` ↔ `ruang` | `warna`, `x`, `z` belum ada kolomnya; bisa disimpan di `Agent.avatarConfig` (Json). |
| `LAPORAN` (`ringkasan`, `menunggu`, `mendesak`, `angka`) | `AgentReport` | `summary` ↔ `ringkasan`, `pendingItems` ↔ `menunggu`, `urgentItems` ↔ `mendesak`, `metrics` ↔ `angka` | Semua field inti sudah sepadan; `AgentReport` memiliki `reportDate` untuk filter laporan terbaru. |
| `JADWAL` (`agen`, `mulai`, `menit`, `hari`, `aktivitas`, `label`) | *Belum ada model khusus* | — | Di backend, status agen datang dari event/aktivitas (`AgentActivity` + `Agent.status`), bukan jadwal statis. |
| `BABAK` (`dari`, `sampai`, `detik`, `judul`) | *Belum ada model khusus* | — | Khusus fitur demo/timelapse frontend; dapat dipertahankan di `src/config.ts` atau disimpan di `Office.layoutConfig`. |

---

## c. Pemetaan Status: `Activity` (`office.ts`) vs `AgentStatus` (Prisma / PRD)

Di `src/office.ts`, tipe `Activity` adalah `'kerja' | 'laporan' | 'belajar' | 'siaga' | 'pulang'`. Di `prisma/schema.prisma`, enum `AgentStatus` adalah `IDLE | WORKING | WAITING | COMPLETED | ERROR | OFFLINE`.

| `AgentStatus` (Prisma) | `Activity` (`office.ts`) | Keterangan / Perilaku di Scene 3D |
|---|---|---|
| `WORKING` | `'kerja'` | Agen duduk bekerja di meja, layar menyala. |
| `IDLE` | `'siaga'` | Agen santai / berjalan antara `meja`, `papan`, `kopi`, `sofa` (`idleAt()`). |
| `OFFLINE` | `'pulang'` | Di luar jam kerja / akhir pekan. |
| `WAITING` | *Tidak ada padanan langsung* | Di `office.ts`, kondisi menunggu ditandai lewat `DeskState.waiting` (tanda `!` dan Mission Board), bukan `Activity`. |
| `COMPLETED` | *Tidak ada padanan langsung* | Bisa dipetakan sementara ke `'laporan'` atau `'siaga'` dengan label selesai. |
| `ERROR` | *Tidak ada padanan langsung* | Di `office.ts` belum ada status error; kondisi mendesak ditandai lewat `DeskState.urgent` (meja berkedip). |

---

## d. Bagian yang Wajib Dijaga

1. **Gaya 3D (`src/gaya/`)**: 17 gaya pada `DAFTAR_GAYA` di `src/gaya/daftar.ts` dan pembangunnya di `src/gaya/<id>.ts`.
2. **Query parameter URL (`office.ts: params()` & `App.tsx`)**: `?jam=HH.MM`, `?timelapse=1`, `?libur=1`, `?gaya=<id>`, dan `?rekam=1`.
3. **Pemilih gaya (`App.tsx`)**: tombol pemilih gaya di pojok kanan bawah (`TAMPIL_PEMILIH_GAYA`) dan penyimpanan preferensi ke `localStorage` (`KUNCI_SIMPAN`).
4. **Timelapse (`office.ts: lapseAt()`, `BABAK`)**: pemutaran 3 babak dalam 30 detik (`LAPSE_SECONDS`).
5. **Skrip rekam (`scripts/rekam.mjs` & `window.__koFrame` di `App.tsx`)**: mode `manual={p.rec}` pada `OfficeScene` untuk render frame-by-frame.

---

## e. Usulan Titik Sambung Adapter API

- **Nama file usulan**: `src/adapters/officeAdapter.ts` (atau `src/services/officeAdapter.ts`)
- **Fungsi utama yang diusulkan**:
  - `mapApiOfficeToSceneData(apiOffice, apiRooms, apiAgents, apiReports)`: mengubah respons API menjadi struktur yang dibutuhkan `App.tsx` dan `OfficeScene.tsx`.
  - `mapAgentStatusToActivity(status: AgentStatus): Activity`: memetakan `AgentStatus` dari backend ke `Activity` milik `office.ts`.
  - `buildDeskStatesFromApi(...)`: menghasilkan `DeskState[]` yang kompatibel dengan `OfficeScene` (`SceneProps['desks']`) dan `missionBoard()`.
- **Tipe data**:
  - Input: tipe DTO dari API backend (`Office`, `OfficeRoom`, `Agent`, `AgentReport` sesuai `prisma/schema.prisma`).
  - Output: `DeskState[]` (dari `src/office.ts`), daftar ruangan (`RoomConfig[]` untuk menggantikan `RUANGAN` yang saat ini diimpor langsung di `OfficeScene.tsx`), serta metadata kantor (`nama`, `subjudul`, `gaya`).

---

## f. Daftar Risiko dan Hal yang Belum Jelas

1. `src/OfficeScene.tsx` mengimpor `RUANGAN` langsung dari `src/config.ts` (baris 21 & 56), sehingga ruangan dinamis dari API belum bisa langsung masuk tanpa menambah prop `rooms` opsional di `SceneProps`.
2. `Agent` di `prisma/schema.prisma` belum memiliki kolom eksplisit untuk warna baju (`warna`) dan koordinat meja (`x`, `z`); perlu kesepakatan apakah disimpan di `avatarConfig` (Json) atau ditambah kolom baru.
3. `OfficeRoom` di `prisma/schema.prisma` belum memiliki kolom `x0`, `x1`, `warna`, dan `karpet`; perlu kesepakatan penyimpanan di `OfficeRoom.config` (Json).
4. `AgentStatus.ERROR` dan `AgentStatus.WAITING` belum punya representasi `Activity` khusus di `src/office.ts` (saat ini `waiting` dan `urgent` berasal dari `LAPORAN`).
5. `KANTOR.subjudul` belum memiliki padanan field di model `Office` pada `prisma/schema.prisma`.
6. Mode demo (`config.ts` + `laporan.json`) harus tetap berjalan saat user belum login atau saat tidak ada workspace/API yang aktif.
7. Belum ada keputusan apakah `OfficeScene.tsx` akan menerima data live via polling REST atau WebSocket/SSE untuk pembaruan status agen real-time.
