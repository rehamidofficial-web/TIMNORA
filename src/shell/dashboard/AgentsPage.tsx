import { useState } from 'react';
import type { AgentDto, OfficeDto } from '../../../contracts/domain';
import { createAgent, deleteAgent, updateAgent } from '../../api';
import AgentFormModal, { type AgentFormValues } from './AgentFormModal';
import ConnectionsModal from './ConnectionsModal';
import Modal from './Modal';
import {
  avatarHue,
  formatLastSeen,
  initialsOf,
  mapManageError,
  statusLabel,
  statusTone,
} from './agentView';

export default function AgentsPage({
  workspaceId,
  offices,
  agents,
  canManage,
  loading,
  onChanged,
  onFlash,
  onGoOffices,
}: {
  workspaceId: string;
  offices: OfficeDto[];
  agents: AgentDto[];
  canManage: boolean;
  loading: boolean;
  onChanged: () => Promise<void>;
  onFlash: (message: string) => void;
  onGoOffices: () => void;
}) {
  const [officeFilter, setOfficeFilter] = useState('');
  const [formAgent, setFormAgent] = useState<AgentDto | 'new' | null>(null);
  const [connAgent, setConnAgent] = useState<AgentDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<AgentDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const officeName = (id: string) => offices.find((office) => office.id === id)?.name ?? '';
  const visible = officeFilter ? agents.filter((agent) => agent.officeId === officeFilter) : agents;

  const save = async (values: AgentFormValues) => {
    if (formAgent === 'new') {
      await createAgent(workspaceId, {
        officeId: values.officeId,
        name: values.name,
        role: values.role,
        ...(values.description ? { description: values.description } : {}),
        ...(values.roomId ? { roomId: values.roomId } : {}),
      });
      onFlash(`Agen ${values.name} ditambahkan.`);
    } else if (formAgent) {
      await updateAgent(workspaceId, formAgent.id, {
        name: values.name,
        role: values.role,
        description: values.description || null,
        roomId: values.roomId || null,
      });
      onFlash(`Agen ${values.name} diperbarui.`);
    }
    setFormAgent(null);
    await onChanged();
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteAgent(workspaceId, deleteTarget.id);
      onFlash(`Agen ${deleteTarget.name} dihapus.`);
      setDeleteTarget(null);
      await onChanged();
    } catch (error) {
      setDeleteError(mapManageError(error));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <>
      <header className="dash-page-head">
        <div>
          <h1>Agen AI</h1>
          <p>Atur agen yang tampil di kantor virtual Anda.</p>
        </div>
        {canManage && offices.length > 0 && (
          <button type="button" className="dash-btn dash-btn-primary" onClick={() => setFormAgent('new')}>
            + Tambah agen
          </button>
        )}
      </header>

      {!canManage && (
        <p className="dash-note">Peran Anda hanya bisa melihat. Mengelola agen butuh peran Admin atau Pemilik.</p>
      )}

      {offices.length > 1 && (
        <div className="dash-toolbar">
          <label htmlFor="agent-filter">Kantor</label>
          <select id="agent-filter" value={officeFilter} onChange={(event) => setOfficeFilter(event.target.value)}>
            <option value="">Semua kantor</option>
            {offices.map((office) => (
              <option key={office.id} value={office.id}>{office.name}</option>
            ))}
          </select>
        </div>
      )}

      {loading && <p className="dash-state">Memuat agen…</p>}

      {!loading && offices.length === 0 && (
        <div className="dash-empty">
          <h2>Buat kantor dulu</h2>
          <p>Agen ditempatkan di sebuah kantor. Buat kantor pertama Anda untuk mulai menambah agen.</p>
          <button type="button" className="dash-btn dash-btn-primary" onClick={onGoOffices}>Ke menu Kantor</button>
        </div>
      )}

      {!loading && offices.length > 0 && visible.length === 0 && (
        <div className="dash-empty">
          <h2>Belum ada agen</h2>
          <p>Tambahkan agen AI pertama Anda, lalu buat koneksi agar agen bisa mengirim laporan.</p>
          {canManage && (
            <button type="button" className="dash-btn dash-btn-primary" onClick={() => setFormAgent('new')}>
              + Tambah agen
            </button>
          )}
        </div>
      )}

      {!loading && visible.length > 0 && (
        <ul className="dash-agent-grid">
          {visible.map((agent) => (
            <li className="dash-agent" key={agent.id}>
              <div className="dash-agent-top">
                <span
                  className="dash-avatar"
                  style={{ background: `hsl(${avatarHue(agent.name)} 45% 38%)` }}
                  aria-hidden="true"
                >
                  {initialsOf(agent.name)}
                </span>
                <div className="dash-agent-title">
                  <h2>{agent.name}</h2>
                  <p>{agent.role}</p>
                </div>
                <span className={`dash-chip dash-chip-${statusTone(agent.status)}`}>{statusLabel(agent.status)}</span>
              </div>
              {agent.description && <p className="dash-agent-desc">{agent.description}</p>}
              <p className="dash-agent-meta">
                {offices.length > 1 && officeName(agent.officeId) ? `${officeName(agent.officeId)} · ` : ''}
                {formatLastSeen(agent.lastSeenAt)}
              </p>
              {canManage && (
                <div className="dash-agent-actions">
                  <button type="button" className="dash-btn dash-btn-soft" onClick={() => setConnAgent(agent)}>Koneksi</button>
                  <button type="button" className="dash-btn dash-btn-ghost" onClick={() => setFormAgent(agent)}>Ubah</button>
                  <button
                    type="button"
                    className="dash-btn dash-btn-danger-ghost"
                    onClick={() => { setDeleteError(null); setDeleteTarget(agent); }}
                  >
                    Hapus
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {formAgent && (
        <AgentFormModal
          workspaceId={workspaceId}
          agent={formAgent === 'new' ? null : formAgent}
          offices={offices}
          defaultOfficeId={officeFilter || offices[0]?.id || ''}
          onSave={save}
          onClose={() => setFormAgent(null)}
        />
      )}
      {connAgent && (
        <ConnectionsModal workspaceId={workspaceId} agent={connAgent} onClose={() => setConnAgent(null)} />
      )}
      {deleteTarget && (
        <Modal title="Hapus agen" onClose={() => (deleting ? undefined : setDeleteTarget(null))}>
          <div className="dash-form">
            <p>
              Hapus agen <b>{deleteTarget.name}</b>? Riwayat dan koneksi agen ini ikut terhapus dan tidak bisa dikembalikan.
            </p>
            {deleteError && <p className="dash-error" role="alert">{deleteError}</p>}
            <div className="dash-actions">
              <button type="button" className="dash-btn dash-btn-ghost" onClick={() => setDeleteTarget(null)} disabled={deleting}>
                Batal
              </button>
              <button type="button" className="dash-btn dash-btn-danger" onClick={() => void confirmDelete()} disabled={deleting}>
                {deleting ? 'Menghapus…' : 'Ya, hapus'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
