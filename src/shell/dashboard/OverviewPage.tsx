import { useEffect, useState } from 'react';
import type { ActivityDto, AgentDto, DashboardSummaryDto, OfficeDto } from '../../../contracts/domain';
import { getDashboardSummary, listActivities } from '../../api';
import {
  activityLabel,
  activityTone,
  formatAgo,
  mapManageError,
} from './agentView';

type Section = 'overview' | 'agents' | 'offices' | 'activity' | 'guide' | 'settings';

export default function OverviewPage({
  workspaceId,
  userName,
  offices,
  agents,
  canManage,
  onGo,
}: {
  workspaceId: string;
  userName: string;
  offices: OfficeDto[];
  agents: AgentDto[];
  canManage: boolean;
  onGo: (section: Section) => void;
}) {
  const [summary, setSummary] = useState<DashboardSummaryDto | null>(null);
  const [recent, setRecent] = useState<ActivityDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    Promise.all([getDashboardSummary(workspaceId), listActivities(workspaceId, { limit: 6 })])
      .then(([summaryResult, activityResult]) => {
        if (cancelled) return;
        setSummary(summaryResult.data);
        setRecent(activityResult.data.items);
      })
      .catch((error) => {
        if (!cancelled) setErrorMsg(mapManageError(error));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, agents.length]);

  const agentName = (id: string) => agents.find((agent) => agent.id === id)?.name ?? 'Agen';
  const hasOffice = offices.length > 0;
  const hasAgent = agents.length > 0;
  const hasReported = agents.some((agent) => agent.lastSeenAt !== null);
  const steps = [
    { done: hasOffice, title: 'Buat kantor', text: 'Tempat agen Anda bekerja di ruang 3D.', go: 'offices' as const, cta: 'Buat kantor' },
    { done: hasAgent, title: 'Tambah agen', text: 'Beri nama dan peran untuk agen AI Anda.', go: 'agents' as const, cta: 'Tambah agen' },
    { done: hasAgent, title: 'Buat koneksi', text: 'Ambil token agar agen bisa mengirim laporan.', go: 'agents' as const, cta: 'Buka Agen' },
    { done: hasReported, title: 'Kirim laporan pertama', text: 'Ikuti panduan, lalu agen akan tampil hidup.', go: 'guide' as const, cta: 'Lihat panduan' },
  ];
  const allDone = steps.every((step) => step.done);
  const by = summary?.agentsByStatus;

  const openFirstOffice = () => {
    const office = offices[0];
    if (!office) return;
    const url = new URL('/', window.location.origin);
    url.searchParams.set('live', '1');
    url.searchParams.set('workspace', workspaceId);
    url.searchParams.set('office', office.id);
    window.location.assign(url.toString());
  };

  return (
    <>
      <header className="dash-page-head">
        <div>
          <h1>Halo, {userName || 'selamat datang'}</h1>
          <p>Ringkasan agen AI di workspace Anda.</p>
        </div>
        {hasOffice && (
          <button type="button" className="dash-btn dash-btn-primary" onClick={openFirstOffice}>
            Buka kantor 3D
          </button>
        )}
      </header>

      {errorMsg && <p className="dash-error" role="alert">{errorMsg}</p>}

      <ul className="dash-stats" aria-busy={loading}>
        <li><span>Total agen</span><b>{loading ? '–' : summary?.totalAgents ?? agents.length}</b></li>
        <li className="dash-stat-busy"><span>Sedang bekerja</span><b>{loading ? '–' : by?.WORKING ?? 0}</b></li>
        <li className="dash-stat-wait"><span>Menunggu keputusan</span><b>{loading ? '–' : summary?.counts.waitingAgents ?? 0}</b></li>
        <li className="dash-stat-bad"><span>Perlu perhatian</span><b>{loading ? '–' : (summary?.counts.urgentAgents ?? 0) + (by?.ERROR ?? 0)}</b></li>
      </ul>

      {!allDone && (
        <section className="dash-card" aria-labelledby="dash-start">
          <h2 id="dash-start">Mulai dari sini</h2>
          <ol className="dash-steps">
            {steps.map((step, index) => (
              <li key={step.title} className={step.done ? 'is-done' : undefined}>
                <span className="dash-step-no" aria-hidden="true">{step.done ? '✓' : index + 1}</span>
                <div>
                  <b>{step.title}</b>
                  <small>{step.text}</small>
                </div>
                {!step.done && (canManage || step.go === 'guide') && (
                  <button type="button" className="dash-btn dash-btn-soft" onClick={() => onGo(step.go)}>{step.cta}</button>
                )}
              </li>
            ))}
          </ol>
        </section>
      )}

      <div className="dash-two">
        <section className="dash-card" aria-labelledby="dash-attn">
          <h2 id="dash-attn">Perlu perhatian</h2>
          {!loading && summary && summary.urgentItems.length === 0 && summary.waitingItems.length === 0 && (
            <p className="dash-empty-line">Tidak ada yang mendesak atau menunggu keputusan.</p>
          )}
          <ul className="dash-feed">
            {summary?.urgentItems.slice(0, 5).map((item, index) => (
              <li key={`u${index}`}>
                <span className="dash-chip dash-chip-bad">Urgen</span>
                <div><b>{item.name}</b><small>{item.text}</small></div>
              </li>
            ))}
            {summary?.waitingItems.slice(0, 5).map((item, index) => (
              <li key={`w${index}`}>
                <span className="dash-chip dash-chip-wait">Menunggu</span>
                <div><b>{item.name}</b><small>{item.text}</small></div>
              </li>
            ))}
          </ul>
        </section>

        <section className="dash-card" aria-labelledby="dash-recent">
          <div className="dash-card-head">
            <h2 id="dash-recent">Aktivitas terbaru</h2>
            <button type="button" className="dash-link" onClick={() => onGo('activity')}>Lihat semua</button>
          </div>
          {!loading && recent.length === 0 && (
            <p className="dash-empty-line">Belum ada aktivitas. Muncul setelah agen mengirim laporan.</p>
          )}
          <ul className="dash-feed">
            {recent.map((item) => (
              <li key={item.id}>
                <span className={`dash-chip dash-chip-${activityTone(item.status)}`}>{activityLabel(item.status)}</span>
                <div>
                  <b>{item.title}</b>
                  <small>{agentName(item.agentId)} · {formatAgo(item.occurredAt)}</small>
                </div>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
