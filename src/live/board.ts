import { clipText, type LiveAgent } from './live';

export interface BoardActivity {
  agentId: string;
  title: string;
  status: string;
  occurredAt: string;
  /** Jenis aktivitas; keputusan dari pengguna ('decision') tidak dipakai sebagai judul papan. */
  type?: string;
}

export interface BoardRow {
  agentId: string;
  name: string;
  status: string;
  headline: string;
  since: string | null;
}

const ORDER: Record<string, number> = {
  ERROR: 0,
  WAITING: 1,
  WORKING: 2,
  COMPLETED: 3,
  IDLE: 4,
  OFFLINE: 5,
};

/**
 * Satu baris per agen untuk Mission Board: apa yang sedang atau terakhir dikerjakan,
 * diurutkan dari yang paling perlu perhatian. Aktivitas boleh datang dalam urutan apa pun.
 */
export function buildBoardRows(agents: readonly LiveAgent[], activities: readonly BoardActivity[]): BoardRow[] {
  const newestFirst = [...activities]
    .filter((activity) => activity.type !== 'decision' && activity.type !== 'instruction')
    .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
  const rows = agents.map((agent): BoardRow => {
    const latest = newestFirst.find((activity) => activity.agentId === agent.id) ?? null;
    const title = latest ? clipText(latest.title, 60) : '';
    let headline: string;
    if (title && (latest!.status === 'COMPLETED')) headline = `Selesai: ${title}`;
    else if (title && latest!.status === 'FAILED') headline = `Gagal: ${title}`;
    else if (title) headline = title;
    else headline = clipText(agent.role, 60) || 'Belum ada laporan';
    return {
      agentId: agent.id,
      name: clipText(agent.name, 24) || 'Agen',
      status: String(agent.status),
      headline,
      since: latest?.occurredAt ?? agent.lastSeenAt ?? null,
    };
  });
  return rows.sort((a, b) => {
    const byStatus = (ORDER[a.status] ?? 9) - (ORDER[b.status] ?? 9);
    return byStatus !== 0 ? byStatus : a.name.localeCompare(b.name, 'id');
  });
}
