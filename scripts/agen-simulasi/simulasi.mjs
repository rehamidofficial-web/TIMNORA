// Simulator agen untuk DEMO TIMNORA. Menggerakkan agen-agen yang sudah Anda buat (nama dan peran Anda sendiri)
// dengan laporan yang terlihat nyata, tanpa memakai AI dan tanpa biaya. Butuh Node.js 18 ke atas.
//
// Siapkan file .env.simulasi (lihat env.simulasi.contoh), lalu: node scripts/agen-simulasi/simulasi.mjs
// Berhenti dengan Ctrl+C. Jangan commit .env.simulasi (berisi token).
import { randomInt, randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const envFile = join(here, '.env.simulasi');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}

const API = (process.env.TIMNORA_API_URL || 'http://localhost:3000/api/v1').replace(/\/+$/, '');
const TOKENS = (process.env.TOKEN_AGEN || '')
  .split(',')
  .map((t) => t.trim())
  .filter(Boolean);
const SPEED = Math.max(0.1, Number(process.env.KECEPATAN || 1));

if (TOKENS.length === 0 || TOKENS.some((t) => !t.startsWith('tmn_'))) {
  console.error('Isi TOKEN_AGEN di scripts/agen-simulasi/.env.simulasi (token diawali tmn_, dipisah koma).');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms / SPEED));
const pick = (list) => list[randomInt(list.length)];

const TUGAS = [
  'menyusun ringkasan laporan mingguan',
  'memeriksa data terbaru',
  'merapikan catatan pekerjaan',
  'menyiapkan bahan rapat',
  'membandingkan beberapa pilihan',
  'menulis draf pesan untuk tim',
];
const KEPUTUSAN = [
  'Kirim ringkasan ke tim sekarang',
  'Lanjutkan ke tahap berikutnya',
  'Setujui draf yang sudah disiapkan',
];

async function timnora(token, path, init = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
  });
  if (!res.ok) throw new Error(`${res.status} ${(await res.text().catch(() => '')).slice(0, 120)}`);
  return res.json();
}

function lapor(token, { status, judul, ringkasan, tertunda = [], mendesak = [] }) {
  return timnora(token, '/webhooks/agent-events', {
    method: 'POST',
    body: JSON.stringify({
      event_id: `sim-${randomUUID()}`,
      event_type: 'agent.activity.updated',
      occurred_at: new Date().toISOString(),
      status,
      activity: { title: judul.slice(0, 160) },
      report: {
        summary: ringkasan.slice(0, 3900),
        ...(tertunda.length ? { pending_items: tertunda } : {}),
        ...(mendesak.length ? { urgent_items: mendesak } : {}),
      },
    }),
  });
}

async function jalankanAgen(token, nomor) {
  let nama = `Agen ${nomor + 1}`;
  let peran = 'agen';
  try {
    const profil = await timnora(token, '/webhooks/agent-profile');
    nama = profil.name;
    peran = profil.role;
  } catch (err) {
    console.log(`[${nama}] profil tidak terbaca (${err.message}), lanjut dengan nama bawaan.`);
  }
  console.log(`[${nama}] mulai (${peran})`);
  await sleep(randomInt(1000, 8000)); // agar tiap agen tidak bergerak serempak

  let putaran = 0;
  for (;;) {
    putaran += 1;
    const tugas = pick(TUGAS);
    try {
      await lapor(token, { status: 'WORKING', judul: `${nama} ${tugas}`, ringkasan: `${nama} (${peran}) sedang ${tugas}.` });
      await sleep(randomInt(15000, 40000));

      const kejadian = randomInt(10);
      if (kejadian < 3) {
        const item = pick(KEPUTUSAN);
        await lapor(token, {
          status: 'WAITING',
          judul: `${nama} menunggu keputusan`,
          ringkasan: `${nama} sudah menyiapkan hasil dan menunggu persetujuan.`,
          tertunda: [item],
        });
        await sleep(randomInt(30000, 60000));
      } else if (kejadian === 3 && putaran % 4 === 0) {
        await lapor(token, {
          status: 'ERROR',
          judul: `${nama} menemui kendala`,
          ringkasan: `${nama} gagal mengambil data dan mencoba lagi.`,
          mendesak: ['Sumber data tidak merespons'],
        });
        await sleep(randomInt(15000, 25000));
      }

      await lapor(token, { status: 'COMPLETED', judul: `Selesai: ${tugas}`, ringkasan: `${nama} selesai ${tugas}.` });
      await sleep(randomInt(10000, 20000));
      await lapor(token, { status: 'IDLE', judul: `${nama} siaga`, ringkasan: `${nama} siap menerima pekerjaan berikutnya.` });
      await sleep(randomInt(10000, 30000));
    } catch (err) {
      console.log(`[${nama}] gagal mengirim: ${err.message}. Coba lagi sebentar.`);
      await sleep(15000);
    }
  }
}

console.log(`Simulasi demo: ${TOKENS.length} agen. Tekan Ctrl+C untuk berhenti.`);
await Promise.all(TOKENS.map((token, i) => jalankanAgen(token, i)));
