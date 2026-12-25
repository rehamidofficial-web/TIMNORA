// Agen contoh TIMNORA yang memakai Gemini (api key gratis dari Google AI Studio).
// Butuh Node.js 18 ke atas. Tanpa paket tambahan.
//
// Alur: agen mulai bekerja -> minta Gemini meriset sebuah topik -> melapor ke TIMNORA
// dan meminta keputusan Anda -> menunggu Setuju/Tolak/Catatan dari panel agen ->
// menindaklanjuti keputusan itu -> melapor selesai.
//
// Jangan commit file .env.agent (berisi token dan api key).
import { randomUUID } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

// ---------- Pengaturan (dari file .env.agent di folder ini, atau variabel lingkungan) ----------
const here = dirname(fileURLToPath(import.meta.url));
const envFile = join(here, '.env.agent');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = /^\s*([A-Z_][A-Z0-9_]*)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !line.trim().startsWith('#') && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}

const API = (process.env.TIMNORA_API_URL || 'http://localhost:3000/api/v1').replace(/\/+$/, '');
const TOKEN = process.env.TIMNORA_TOKEN || '';
const GEMINI_KEY = process.env.GEMINI_API_KEY || '';
const MODEL = process.env.GEMINI_MODEL || 'gemini-3.5-flash';
const TOPIC = process.env.TOPIC || 'Tren belajar coding untuk pemula di Indonesia';
const POLL_MS = 5000;
const MAX_WAIT_MS = 30 * 60 * 1000;

if (!TOKEN.startsWith('tmn_') || !GEMINI_KEY) {
  console.error('Isi dulu TIMNORA_TOKEN (diawali tmn_) dan GEMINI_API_KEY di file scripts/agen-gemini/.env.agent');
  process.exit(1);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const clip = (text, max) => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

// ---------- TIMNORA ----------
async function timnora(path, init = {}) {
  const res = await fetch(`${API}${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' },
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`TIMNORA menjawab ${res.status}: ${clip(body, 200)}`);
  }
  return res.json();
}

function kirimLaporan({ status, judul, ringkasan, tertunda = [] }) {
  return timnora('/webhooks/agent-events', {
    method: 'POST',
    body: JSON.stringify({
      event_id: `gemini-${randomUUID()}`,
      event_type: 'agent.activity.updated',
      occurred_at: new Date().toISOString(),
      status,
      activity: { title: clip(judul, 160) },
      report: {
        summary: clip(ringkasan, 3900),
        ...(tertunda.length ? { pending_items: tertunda.map((t) => clip(t, 480)) } : {}),
      },
    }),
  });
}

// ---------- Gemini ----------
async function tanyaGemini(prompt) {
  const res = await fetch(
    `${process.env.GEMINI_BASE_URL || "https://generativelanguage.googleapis.com"}/v1beta/models/${MODEL}:generateContent`,
    {
      method: 'POST',
      headers: { 'x-goog-api-key': GEMINI_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ role: 'user', parts: [{ text: prompt }] }] }),
    },
  );
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`Gemini menjawab ${res.status}: ${clip(body, 300)}`);
  }
  const data = await res.json();
  const text = (data.candidates?.[0]?.content?.parts ?? []).map((p) => p.text ?? '').join('').trim();
  if (!text) throw new Error('Gemini tidak memberi jawaban.');
  return text;
}

// ---------- Alur agen ----------
async function main() {
  console.log(`Agen Gemini mulai. Topik: ${TOPIC}`);
  await kirimLaporan({ status: 'WORKING', judul: `Riset: ${TOPIC}`, ringkasan: 'Sedang meminta Gemini meriset topik ini.' });

  const riset = await tanyaGemini(
    `Kamu analis riset. Dalam bahasa Indonesia sederhana, tulis ringkasan maksimal 5 kalimat tentang: ${TOPIC}. ` +
      `Lalu di baris terakhir tulis "OPSI:" diikuti dua tindak lanjut yang bisa dipilih, dipisah tanda " | ", ` +
      `masing-masing maksimal 80 karakter.`,
  );
  const [ringkasan, opsiBaris = ''] = riset.split(/\n?\s*OPSI:/i);
  const opsi = opsiBaris.split('|').map((o) => clip(o, 120)).filter(Boolean).slice(0, 2);
  const pertanyaan = opsi.length ? opsi : [`Lanjutkan riset tentang ${TOPIC}`];

  await kirimLaporan({
    status: 'WAITING',
    judul: 'Menunggu keputusan Anda',
    ringkasan: ringkasan,
    tertunda: pertanyaan,
  });
  console.log('Laporan terkirim. Buka kantor 3D, klik agen ini, lalu beri keputusan:');
  pertanyaan.forEach((p) => console.log(`  - ${p}`));

  // Menunggu keputusan. next_after menandai keputusan terakhir yang sudah dibaca.
  let after = null;
  const sisa = new Set(pertanyaan);
  const mulai = Date.now();
  while (sisa.size > 0 && Date.now() - mulai < MAX_WAIT_MS) {
    await sleep(POLL_MS);
    const qs = new URLSearchParams({ limit: '50' });
    if (after) qs.set('after', after);
    const { decisions, next_after: next } = await timnora(`/webhooks/agent-decisions?${qs}`);
    after = next ?? after;
    for (const d of decisions) {
      console.log(`Keputusan masuk: ${d.decision} untuk "${d.item}"${d.note ? ` (catatan: ${d.note})` : ''}`);
      if (d.decision === 'NOTE') {
        await kirimLaporan({ status: 'WORKING', judul: 'Membaca catatan Anda', ringkasan: `Catatan: ${d.note}` });
        const balasan = await tanyaGemini(
          `Pengguna memberi catatan untuk "${d.item}": "${d.note}". Balas singkat (maks 3 kalimat) bagaimana kamu akan menyesuaikan.`,
        );
        await kirimLaporan({ status: 'WAITING', judul: 'Catatan diterima', ringkasan: balasan, tertunda: [d.item] });
        continue;
      }
      sisa.delete(d.item);
      if (d.decision === 'APPROVED') {
        await kirimLaporan({ status: 'WORKING', judul: `Mengerjakan: ${d.item}`, ringkasan: 'Disetujui, sedang diproses.' });
        const hasil = await tanyaGemini(
          `Tindak lanjut ini disetujui: "${d.item}" (topik: ${TOPIC}). Tulis hasil singkat (maks 5 kalimat, bahasa Indonesia sederhana).`,
        );
        await kirimLaporan({ status: 'COMPLETED', judul: `Selesai: ${d.item}`, ringkasan: hasil });
      } else {
        await kirimLaporan({ status: 'IDLE', judul: `Dibatalkan: ${d.item}`, ringkasan: 'Ditolak, tidak dikerjakan.' });
      }
    }
  }

  console.log(sisa.size === 0 ? 'Semua keputusan sudah ditindaklanjuti. Selesai.' : 'Waktu menunggu habis (30 menit).');
}

main().catch((err) => {
  console.error('Gagal:', err.message);
  process.exit(1);
});
