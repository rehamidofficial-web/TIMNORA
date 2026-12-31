import { useState } from 'react';
import type { DashboardSummaryDto } from '../../contracts/domain';
import { avatarHue, formatAgo, statusLabel, statusTone } from '../shell/dashboard/agentView';
import { clipText } from './live';
import type { BoardRow } from './board';
import './board.css';

const MAX_ROWS = 6;

export default function MissionBoardPanel({
  rows,
  summary,
  failed,
  updatedAt,
}: {
  rows: BoardRow[];
  summary: DashboardSummaryDto | null;
  failed: boolean;
  updatedAt: Date | null;
}) {
  const [open, setOpen] = useState(() => window.innerWidth >= 700);
  const shown = rows.slice(0, MAX_ROWS);
  const hidden = rows.length - shown.length;
  const attention = [
    ...(summary?.urgentItems ?? []).map((item) => ({ ...item, urgent: true })),
    ...(summary?.waitingItems ?? []).map((item) => ({ ...item, urgent: false })),
  ].slice(0, 3);
  const now = new Date();

  return (
    <aside className="kb" aria-label="Mission Board">
      <header className="kb-head">
        <h2>Mission Board</h2>
        <span className="kb-count">{rows.length} agen</span>
        <button
          type="button"
          className="kb-toggle"
          aria-expanded={open}
          aria-label={open ? 'Ciutkan Mission Board' : 'Buka Mission Board'}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? '–' : '+'}
        </button>
      </header>

      {open && (
        <>
          {shown.length === 0 && <p className="kb-empty">Belum ada agen di kantor ini.</p>}
          <ul className="kb-rows">
            {shown.map((row) => (
              <li key={row.agentId} className={`kb-row kb-${statusTone(row.status)}`}>
                <span
                  className="kb-avatar"
                  style={{ background: `hsl(${avatarHue(row.name)} 55% 48%)` }}
                  aria-hidden="true"
                >
                  {row.name.charAt(0).toUpperCase()}
                  <i className="kb-dot" />
                </span>
                <div className="kb-text">
                  <b>{row.name}</b>
                  <small title={row.headline}>{row.headline}</small>
                </div>
                <span className="kb-pill">{statusLabel(row.status)}</span>
              </li>
            ))}
          </ul>
          {hidden > 0 && <p className="kb-more">+{hidden} agen lainnya</p>}

          {attention.length > 0 && (
            <section className="kb-attn" aria-label="Perlu keputusan">
              <h3>Perlu keputusan</h3>
              <ul>
                {attention.map((item, index) => (
                  <li key={index} className={item.urgent ? 'is-urgent' : undefined}>
                    <b>{clipText(item.name, 24)}</b> {clipText(item.text, 70)}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <footer className="kb-foot">
            {failed
              ? 'Data papan belum bisa dimuat, mencoba lagi…'
              : updatedAt
                ? `Diperbarui ${formatAgo(updatedAt.toISOString(), now)}`
                : 'Memuat…'}
          </footer>
        </>
      )}
    </aside>
  );
}
