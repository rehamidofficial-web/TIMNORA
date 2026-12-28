import { useEffect, useRef, useState } from 'react';
import type { AgentOverviewDto, DecisionDto, DecisionValue, InstructionDto } from '../../contracts/domain';
import { createDecision, createInstruction, getAgentOverview, listDecisions, listInstructions } from '../api';
import {
  activityLabel,
  activityTone,
  avatarHue,
  formatAgo,
  formatLastSeen,
  initialsOf,
  mapManageError,
  mergePending,
  statusLabel,
  statusTone,
  validateDecisionNote,
} from '../shell/dashboard/agentView';
import { clipText, isUuid } from './live';

export default function AgentDetailPanel({
  workspaceId,
  agentId,
  name,
  role,
  onClose,
}: {
  workspaceId: string;
  agentId: string;
  name: string;
  role: string;
  onClose: () => void;
}) {
  const [data, setData] = useState<AgentOverviewDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [decisions, setDecisions] = useState<DecisionDto[]>([]);
  const [busyItem, setBusyItem] = useState<string | null>(null);
  const [noteFor, setNoteFor] = useState<string | null>(null);
  const [noteText, setNoteText] = useState('');
  const [decisionError, setDecisionError] = useState<string | null>(null);
  const [instructions, setInstructions] = useState<InstructionDto[]>([]);
  const [commandText, setCommandText] = useState('');
  const [sendingCommand, setSendingCommand] = useState(false);
  const [commandError, setCommandError] = useState<string | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  const panelRef = useRef<HTMLElement | null>(null);
  const realAgent = isUuid(agentId);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeRef.current();
    };
    document.addEventListener('keydown', onKey);
    panelRef.current?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  useEffect(() => {
    if (!realAgent) {
      setLoading(false);
      return undefined;
    }
    let cancelled = false;
    setLoading(true);
    setErrorMsg(null);
    const load = (first: boolean) =>
      Promise.all([
        getAgentOverview(workspaceId, agentId),
        listDecisions(workspaceId, agentId).catch(() => null),
        listInstructions(workspaceId, agentId).catch(() => null),
      ])
        .then(([result, decisionResult, instructionResult]) => {
          if (cancelled) return;
          setData(result.data);
          if (decisionResult) setDecisions(decisionResult.data);
          if (instructionResult) setInstructions(instructionResult.data);
          setErrorMsg(null);
        })
        .catch((error) => {
          if (!cancelled && first) setErrorMsg(mapManageError(error));
        })
        .finally(() => {
          if (!cancelled && first) setLoading(false);
        });
    void load(true);
    // Segarkan pelan-pelan supaya status dan laporan baru dari agen ikut muncul tanpa menutup panel.
    const timer = window.setInterval(() => {
      if (!document.hidden) void load(false);
    }, 8000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
  }, [workspaceId, agentId, realAgent]);

  const decide = async (item: string, decision: DecisionValue, note?: string) => {
    setBusyItem(item);
    setDecisionError(null);
    try {
      const result = await createDecision(workspaceId, agentId, { item, decision, ...(note ? { note } : {}) });
      setDecisions((current) => [result.data, ...current]);
      if (decision === 'NOTE') {
        setNoteFor(null);
        setNoteText('');
      }
    } catch (error) {
      const status = (error as { status?: unknown } | null)?.status;
      setDecisionError(
        status === 403 ? 'Peran Anda hanya bisa melihat, tidak bisa memberi keputusan.' : mapManageError(error),
      );
    } finally {
      setBusyItem(null);
    }
  };

  const sendCommand = async () => {
    const text = commandText.trim();
    if (!text) {
      setCommandError('Tulis perintahnya dulu.');
      return;
    }
    if (text.length > 2000) {
      setCommandError('Perintah maksimal 2000 karakter.');
      return;
    }
    setSendingCommand(true);
    setCommandError(null);
    try {
      const result = await createInstruction(workspaceId, agentId, { text });
      setInstructions((current) => [result.data, ...current]);
      setCommandText('');
    } catch (error) {
      const status = (error as { status?: unknown } | null)?.status;
      setCommandError(
        status === 403 ? 'Peran Anda hanya bisa melihat, tidak bisa mengirim perintah.' : mapManageError(error),
      );
    } finally {
      setSendingCommand(false);
    }
  };

  const submitNote = (item: string) => {
    const problem = validateDecisionNote(noteText);
    if (problem) {
      setDecisionError(problem);
      return;
    }
    void decide(item, 'NOTE', noteText.trim());
  };

  const status = data?.agent.status ?? '';
  const report = data?.latestReport ?? null;
  const pending = mergePending(report?.pendingItems ?? [], decisions, report?.createdAt ?? null);
  const urgent = report?.urgentItems ?? [];
  const metrics = report?.metrics ?? [];

  return (
    <aside className="kd" role="dialog" aria-label={`Detail ${name}`} tabIndex={-1} ref={panelRef}>
      <header className="kd-head">
        <span className="kd-avatar" style={{ background: `hsl(${avatarHue(name)} 50% 40%)` }} aria-hidden="true">
          {initialsOf(name)}
        </span>
        <div className="kd-title">
          <h2>{name}</h2>
          <p>{clipText(role, 60) || 'Agen AI'}</p>
        </div>
        <button type="button" className="kd-close" onClick={onClose} aria-label="Tutup detail">×</button>
      </header>

      {!realAgent && <p className="kd-note">Meja ini belum ditempati agen.</p>}
      {realAgent && loading && <p className="kd-note">Memuat detail…</p>}
      {errorMsg && <p className="kd-error" role="alert">{errorMsg}</p>}

      {data && (
        <div className="kd-body">
          <div className="kd-status">
            <span className={`kd-chip kd-chip-${statusTone(status)}`}>{statusLabel(status)}</span>
            <small>{formatLastSeen(data.agent.lastSeenAt)}</small>
          </div>

          {data.agent.description && (
            <section>
              <h3>Tugas</h3>
              <p>{data.agent.description}</p>
            </section>
          )}

          <section>
            <h3>Beri perintah</h3>
            <div className="kd-note-form">
              <textarea
                value={commandText}
                maxLength={2000}
                rows={3}
                placeholder="Contoh: Buat ringkasan laporan minggu ini."
                aria-label="Perintah untuk agen"
                onChange={(event) => setCommandText(event.target.value)}
              />
              <button type="button" className="kd-btn kd-btn-ok" disabled={sendingCommand} onClick={() => void sendCommand()}>
                {sendingCommand ? 'Mengirim…' : 'Kirim perintah'}
              </button>
            </div>
            {commandError && <p className="kd-error" role="alert">{commandError}</p>}
            {instructions.length > 0 && (
              <ul className="kd-acts kd-commands">
                {instructions.slice(0, 3).map((item) => (
                  <li key={item.id}>
                    <span className="kd-dot kd-dot-wait" aria-hidden="true" />
                    <div>
                      <b>{clipText(item.text, 120)}</b>
                      <small>Terkirim · {formatAgo(item.createdAt)}</small>
                    </div>
                  </li>
                ))}
              </ul>
            )}
            <p className="kd-hint">Perintah disimpan di TIMNORA. Agen mengambilnya lewat token koneksinya.</p>
          </section>

          <section>
            <h3>Laporan terbaru</h3>
            {report ? (
              <>
                <p>{report.summary}</p>
                <small className="kd-muted">{formatAgo(report.createdAt)}</small>
              </>
            ) : (
              <p className="kd-muted">Belum ada laporan dari agen ini.</p>
            )}
          </section>

          {urgent.length > 0 && (
            <section>
              <h3>Urgen</h3>
              <ul className="kd-list kd-list-urgent">
                {urgent.map((item, index) => <li key={index}>{item}</li>)}
              </ul>
            </section>
          )}

          {pending.length > 0 && (
            <section>
              <h3>Menunggu keputusan</h3>
              <ul className="kd-decisions">
                {pending.map((entry) => (
                  <li key={entry.item} className={`kd-decision kd-decision-${entry.state}`}>
                    <p>{entry.item}</p>
                    {entry.note && <small className="kd-decision-note">Catatan Anda: {entry.note}</small>}
                    {entry.state !== 'open' && (
                      <span className="kd-decision-result">
                        {entry.state === 'approved' ? '✓ Disetujui' : '✕ Ditolak'} · agen akan menerimanya
                      </span>
                    )}
                    {entry.state === 'open' && (
                      <>
                        <div className="kd-decision-actions">
                          <button type="button" className="kd-btn kd-btn-ok" disabled={busyItem !== null} onClick={() => void decide(entry.item, 'APPROVED')}>Setuju</button>
                          <button type="button" className="kd-btn kd-btn-no" disabled={busyItem !== null} onClick={() => void decide(entry.item, 'REJECTED')}>Tolak</button>
                          <button
                            type="button"
                            className="kd-btn"
                            disabled={busyItem !== null}
                            onClick={() => {
                              setDecisionError(null);
                              setNoteFor(noteFor === entry.item ? null : entry.item);
                            }}
                          >
                            Catatan
                          </button>
                        </div>
                        {noteFor === entry.item && (
                          <div className="kd-note-form">
                            <textarea
                              value={noteText}
                              maxLength={1000}
                              rows={3}
                              placeholder="Tulis arahan untuk agen…"
                              aria-label="Catatan untuk agen"
                              onChange={(event) => setNoteText(event.target.value)}
                            />
                            <button type="button" className="kd-btn kd-btn-ok" disabled={busyItem !== null} onClick={() => submitNote(entry.item)}>
                              Kirim catatan
                            </button>
                          </div>
                        )}
                      </>
                    )}
                  </li>
                ))}
              </ul>
              {decisionError && <p className="kd-error" role="alert">{decisionError}</p>}
              <p className="kd-hint">
                Jawaban Anda disimpan di TIMNORA. Agen mengambilnya lewat token koneksinya (lihat menu Panduan).
              </p>
            </section>
          )}

          {metrics.length > 0 && (
            <section>
              <h3>Angka</h3>
              <dl className="kd-metrics">
                {metrics.slice(0, 6).map((metric, index) => (
                  <div key={index}><dd>{metric.value}</dd><dt>{metric.label}</dt></div>
                ))}
              </dl>
            </section>
          )}

          <section>
            <h3>Aktivitas terakhir</h3>
            {data.activities.length === 0 && <p className="kd-muted">Belum ada aktivitas.</p>}
            <ul className="kd-acts">
              {data.activities.slice(0, 5).map((item) => (
                <li key={item.id}>
                  <span className={`kd-dot kd-dot-${activityTone(item.status)}`} aria-hidden="true" />
                  <div>
                    <b>{item.title}</b>
                    <small>{activityLabel(item.status)} · {formatAgo(item.occurredAt)}</small>
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </aside>
  );
}
