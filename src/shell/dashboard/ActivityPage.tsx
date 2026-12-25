import { useCallback, useEffect, useRef, useState } from 'react';
import type { ActivityDto, AgentDto } from '../../../contracts/domain';
import { listActivities } from '../../api';
import { activityLabel, activityTone, formatAgo, mapManageError } from './agentView';

export default function ActivityPage({
  workspaceId,
  agents,
}: {
  workspaceId: string;
  agents: AgentDto[];
}) {
  const [agentId, setAgentId] = useState('');
  const [items, setItems] = useState<ActivityDto[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = requestId.current + 1;
    requestId.current = id;
    setLoading(true);
    setErrorMsg(null);
    try {
      const result = await listActivities(workspaceId, { agentId: agentId || undefined, limit: 20 });
      if (requestId.current !== id) return;
      setItems(result.data.items);
      setCursor(result.data.nextCursor);
    } catch (error) {
      if (requestId.current === id) setErrorMsg(mapManageError(error));
    } finally {
      if (requestId.current === id) setLoading(false);
    }
  }, [workspaceId, agentId]);

  useEffect(() => {
    void load();
  }, [load]);

  const loadMore = async () => {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      const result = await listActivities(workspaceId, { agentId: agentId || undefined, limit: 20, cursor });
      setItems((current) => [...current, ...result.data.items]);
      setCursor(result.data.nextCursor);
    } catch (error) {
      setErrorMsg(mapManageError(error));
    } finally {
      setLoadingMore(false);
    }
  };

  const agentName = (id: string) => agents.find((agent) => agent.id === id)?.name ?? 'Agen';

  return (
    <>
      <header className="dash-page-head">
        <div>
          <h1>Aktivitas</h1>
          <p>Riwayat pekerjaan yang dilaporkan agen Anda, terbaru di atas.</p>
        </div>
        <button type="button" className="dash-btn dash-btn-ghost" onClick={() => void load()} disabled={loading}>
          Muat ulang
        </button>
      </header>

      {agents.length > 0 && (
        <div className="dash-toolbar">
          <label htmlFor="activity-agent">Agen</label>
          <select id="activity-agent" value={agentId} onChange={(event) => setAgentId(event.target.value)}>
            <option value="">Semua agen</option>
            {agents.map((agent) => (
              <option key={agent.id} value={agent.id}>{agent.name}</option>
            ))}
          </select>
        </div>
      )}

      {errorMsg && <p className="dash-error" role="alert">{errorMsg}</p>}
      {loading && <p className="dash-state">Memuat aktivitas…</p>}

      {!loading && !errorMsg && items.length === 0 && (
        <div className="dash-empty">
          <h2>Belum ada aktivitas</h2>
          <p>Aktivitas muncul di sini setelah agen mengirim laporan lewat koneksi. Lihat menu Panduan untuk caranya.</p>
        </div>
      )}

      {items.length > 0 && (
        <div className="dash-card dash-card-flush">
          <ul className="dash-timeline">
            {items.map((item) => (
              <li key={item.id}>
                <span className={`dash-dot dash-dot-${activityTone(item.status)}`} aria-hidden="true" />
                <div className="dash-timeline-body">
                  <b>{item.title}</b>
                  {item.description && <p>{item.description}</p>}
                  <small>{agentName(item.agentId)} · {formatAgo(item.occurredAt)}</small>
                </div>
                <span className={`dash-chip dash-chip-${activityTone(item.status)}`}>{activityLabel(item.status)}</span>
              </li>
            ))}
          </ul>
          {cursor && (
            <div className="dash-more">
              <button type="button" className="dash-btn dash-btn-ghost" onClick={() => void loadMore()} disabled={loadingMore}>
                {loadingMore ? 'Memuat…' : 'Muat lebih banyak'}
              </button>
            </div>
          )}
        </div>
      )}
    </>
  );
}
