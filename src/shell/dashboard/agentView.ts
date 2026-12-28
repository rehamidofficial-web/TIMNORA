import type { AgentStatus } from '../../../contracts/domain';

export const STATUS_LABEL: Record<AgentStatus, string> = {
  IDLE: 'Santai',
  WORKING: 'Bekerja',
  WAITING: 'Menunggu',
  COMPLETED: 'Selesai',
  ERROR: 'Bermasalah',
  OFFLINE: 'Offline',
};

export type StatusTone = 'idle' | 'busy' | 'wait' | 'done' | 'bad' | 'off';

const STATUS_TONE: Record<AgentStatus, StatusTone> = {
  IDLE: 'idle',
  WORKING: 'busy',
  WAITING: 'wait',
  COMPLETED: 'done',
  ERROR: 'bad',
  OFFLINE: 'off',
};

export function statusLabel(status: string): string {
  return STATUS_LABEL[status as AgentStatus] ?? 'Tidak diketahui';
}

export function statusTone(status: string): StatusTone {
  return STATUS_TONE[status as AgentStatus] ?? 'off';
}

export const NAME_MAX = 80;
export const ROLE_MAX = 120;
export const DESCRIPTION_MAX = 500;
/** Label 3D hanya memuat sekitar 24 huruf pertama peran. */
export const ROLE_LABEL_MAX = 24;

export function validateAgentForm(input: {
  name: string;
  role: string;
  description: string;
}): string | null {
  const name = input.name.trim();
  const role = input.role.trim();
  if (!name) return 'Nama agen wajib diisi.';
  if (name.length > NAME_MAX) return `Nama agen maksimal ${NAME_MAX} karakter.`;
  if (!role) return 'Peran agen wajib diisi.';
  if (role.length > ROLE_MAX) return `Peran maksimal ${ROLE_MAX} karakter.`;
  if (input.description.trim().length > DESCRIPTION_MAX) {
    return `Tugas maksimal ${DESCRIPTION_MAX} karakter.`;
  }
  return null;
}

export function validateName(label: string, value: string, max = 100): string | null {
  const trimmed = value.trim();
  if (!trimmed) return `${label} wajib diisi.`;
  if (trimmed.length > max) return `${label} maksimal ${max} karakter.`;
  return null;
}

export function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  const first = parts[0]!.charAt(0);
  const second = parts.length > 1 ? parts[1]!.charAt(0) : '';
  return (first + second).toUpperCase();
}

/** Warna avatar yang stabil untuk nama yang sama. */
export function avatarHue(name: string): number {
  let hash = 0;
  for (let i = 0; i < name.length; i += 1) {
    hash = (hash * 31 + name.charCodeAt(i)) % 360;
  }
  return hash;
}

export function formatLastSeen(iso: string | null, now: Date = new Date()): string {
  if (!iso) return 'Belum pernah aktif';
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return 'Belum pernah aktif';
  const seconds = Math.max(0, Math.floor((now.getTime() - time) / 1000));
  if (seconds < 60) return 'Aktif baru saja';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `Aktif ${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `Aktif ${hours} jam lalu`;
  return `Aktif ${Math.floor(hours / 24)} hari lalu`;
}

/** Alamat webhook yang dipakai agen untuk mengirim laporan. */
export function webhookUrl(baseUrl: string, origin: string): string {
  const base = baseUrl.replace(/\/+$/, '');
  const full = /^https?:\/\//i.test(base) ? base : `${origin.replace(/\/+$/, '')}${base}`;
  return `${full}/webhooks/agent-events`;
}

/** Alamat agen untuk mengambil keputusan (pasangan dari webhookUrl). */
export function decisionsPollUrl(baseUrl: string, origin: string): string {
  return webhookUrl(baseUrl, origin).replace(/\/agent-events$/, '/agent-decisions');
}

export function decisionsCurlExample(endpoint: string): string {
  return [
    `curl "${endpoint}?limit=50" \\`,
    '  -H "Authorization: Bearer TOKEN_KONEKSI_ANDA"',
  ].join('\n');
}

/** Prompt siap tempel untuk AI apa pun yang bisa memanggil alamat web (Claude, Gemini, GPT, atau skrip sendiri). */
export function agentConnectPrompt(baseUrl: string, origin: string): string {
  const events = webhookUrl(baseUrl, origin);
  const root = events.replace(/\/agent-events$/, '');
  return [
    'Kamu adalah agen yang terhubung ke TIMNORA. Semua permintaan memakai header:',
    'Authorization: Bearer TOKEN_KONEKSI_ANDA',
    '',
    `1. Saat mulai, GET ${root}/agent-profile untuk membaca nama, peran, dan instruksi tetapmu (instructions).`,
    `2. Laporkan pekerjaanmu dengan POST ${events} (JSON: event_id unik, event_type "agent.activity.updated", occurred_at waktu ISO, status IDLE/WORKING/WAITING/COMPLETED/ERROR, activity.title, report.summary, dan report.pending_items bila perlu keputusan manusia).`,
    `3. Tiap beberapa detik, GET ${root}/agent-instructions?after=ID_TERAKHIR untuk perintah baru dari manusia, lalu kerjakan.`,
    `4. Untuk item di pending_items, GET ${root}/agent-decisions?after=ID_TERAKHIR. Nilai decision: APPROVED (lanjutkan), REJECTED (batalkan), NOTE (baca note).`,
    '5. Simpan next_after dari tiap jawaban dan kirim sebagai after pada panggilan berikutnya.',
  ].join('\n');
}

export type PendingState = 'open' | 'approved' | 'rejected';

export interface PendingEntry {
  item: string;
  state: PendingState;
  note: string | null;
}

export interface DecisionLike {
  item: string;
  decision: string;
  note: string | null;
  decidedAt: string;
}

/**
 * Menggabungkan item "menunggu keputusan" dari laporan terbaru dengan keputusan yang sudah diberikan.
 * Hanya keputusan setelah laporan itu dibuat yang dihitung (laporan baru = pertanyaan baru).
 * Setuju/Tolak menutup item; Catatan hanya ditampilkan dan item tetap terbuka.
 * `decisions` boleh dalam urutan apa pun.
 */
export function mergePending(
  pending: readonly string[],
  decisions: readonly DecisionLike[],
  reportCreatedAt: string | null,
): PendingEntry[] {
  const since = reportCreatedAt ? Date.parse(reportCreatedAt) : 0;
  const newestFirst = [...decisions]
    .filter((d) => !(Date.parse(d.decidedAt) < since))
    .sort((a, b) => Date.parse(b.decidedAt) - Date.parse(a.decidedAt));
  return pending.map((item) => {
    const mine = newestFirst.filter((d) => d.item === item);
    const closing = mine.find((d) => d.decision === 'APPROVED' || d.decision === 'REJECTED');
    const lastNote = mine.find((d) => d.decision === 'NOTE' && d.note);
    if (closing) {
      return { item, state: closing.decision === 'APPROVED' ? 'approved' : 'rejected', note: closing.note ?? lastNote?.note ?? null };
    }
    return { item, state: 'open', note: lastNote?.note ?? null };
  });
}

export function validateDecisionNote(value: string): string | null {
  const text = value.trim();
  if (!text) return 'Tulis catatannya dulu.';
  if (text.length > 1000) return 'Catatan maksimal 1000 karakter.';
  return null;
}

export function mapManageError(err: unknown): string {
  const e = err as { status?: unknown; code?: unknown; name?: unknown } | null;
  const status = typeof e?.status === 'number' ? e.status : null;
  const code = typeof e?.code === 'string' ? e.code : '';
  if (code === 'REQUEST_TIMEOUT') return 'Server lambat merespons, coba lagi.';
  if (status === 0 || code === 'NETWORK_UNAVAILABLE' || e?.name === 'NetworkUnavailableError') {
    return 'Server tidak dapat dihubungi.';
  }
  if (status === 400) return 'Data tidak valid. Periksa kembali isian Anda.';
  if (status === 403) return 'Anda tidak punya izin untuk tindakan ini.';
  if (status === 404) return 'Data tidak ditemukan. Muat ulang halaman lalu coba lagi.';
  if (status === 409) return 'Data bentrok dengan data yang sudah ada.';
  if (status !== null) return 'Terjadi kesalahan pada server. Silakan coba lagi.';
  return 'Terjadi kesalahan. Silakan coba lagi.';
}

const ACTIVITY_LABEL: Record<string, string> = {
  QUEUED: 'Antre',
  RUNNING: 'Berjalan',
  WAITING: 'Menunggu',
  COMPLETED: 'Selesai',
  FAILED: 'Gagal',
  CANCELLED: 'Dibatalkan',
};

const ACTIVITY_TONE: Record<string, StatusTone> = {
  QUEUED: 'idle',
  RUNNING: 'busy',
  WAITING: 'wait',
  COMPLETED: 'done',
  FAILED: 'bad',
  CANCELLED: 'off',
};

export function activityLabel(status: string): string {
  return ACTIVITY_LABEL[status] ?? 'Tidak diketahui';
}

export function activityTone(status: string): StatusTone {
  return ACTIVITY_TONE[status] ?? 'off';
}

/** Waktu relatif singkat, mis. "5 menit lalu". */
export function formatAgo(iso: string | null, now: Date = new Date()): string {
  if (!iso) return '-';
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return '-';
  const seconds = Math.max(0, Math.floor((now.getTime() - time) / 1000));
  if (seconds < 60) return 'baru saja';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} menit lalu`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} jam lalu`;
  return `${Math.floor(hours / 24)} hari lalu`;
}

/** Contoh perintah curl untuk mengirim laporan. Token sengaja berupa tempat kosong. */
export function curlExample(endpoint: string): string {
  return [
    `curl -X POST "${endpoint}" \\`,
    '  -H "Authorization: Bearer TOKEN_KONEKSI_ANDA" \\',
    '  -H "Content-Type: application/json" \\',
    "  -d '{",
    '    "event_id": "evt-001",',
    '    "event_type": "agent.activity.updated",',
    '    "occurred_at": "2026-12-23T08:30:00.000Z",',
    '    "status": "WORKING",',
    '    "activity": { "title": "Riset tren pasar" },',
    '    "report": { "summary": "Sedang mengumpulkan sumber." }',
    "  }'",
  ].join('\n');
}
