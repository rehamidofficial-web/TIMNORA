import { useRef, useState, type FormEvent } from 'react';
import type { AgentDto, OfficeDto } from '../../../contracts/domain';
import Modal from './Modal';
import RoomsModal from './RoomsModal';
import { createOffice, deleteOffice } from '../../api';
import { mapManageError, validateName } from './agentView';

export default function OfficesPage({
  workspaceId,
  offices,
  agents,
  canManage,
  loading,
  onChanged,
  onFlash,
}: {
  workspaceId: string;
  offices: OfficeDto[];
  agents: AgentDto[];
  canManage: boolean;
  loading: boolean;
  onChanged: () => Promise<void>;
  onFlash: (message: string) => void;
}) {
  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const savingRef = useRef(false);
  const [roomsOffice, setRoomsOffice] = useState<OfficeDto | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<OfficeDto | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const confirmDelete = async () => {
    if (!deleteTarget || deleting) return;
    setDeleting(true);
    setDeleteError(null);
    try {
      await deleteOffice(workspaceId, deleteTarget.id);
      onFlash(`Kantor ${deleteTarget.name} dihapus.`);
      setDeleteTarget(null);
      await onChanged();
    } catch (error) {
      setDeleteError(mapManageError(error));
    } finally {
      setDeleting(false);
    }
  };

  const openOffice = (officeId: string) => {
    const url = new URL('/', window.location.origin);
    url.searchParams.set('live', '1');
    url.searchParams.set('workspace', workspaceId);
    url.searchParams.set('office', officeId);
    window.location.assign(url.toString());
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingRef.current) return;
    const problem = validateName('Nama kantor', name);
    if (problem) {
      setErrorMsg(problem);
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setErrorMsg(null);
    try {
      await createOffice(workspaceId, { name: name.trim() });
      onFlash(`Kantor ${name.trim()} dibuat.`);
      setName('');
      await onChanged();
    } catch (error) {
      setErrorMsg(mapManageError(error));
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <>
      <header className="dash-page-head">
        <div>
          <h1>Kantor</h1>
          <p>Pilih kantor untuk melihat aktivitas agen di ruang kerja 3D.</p>
        </div>
      </header>

      {loading && <p className="dash-state">Memuat kantor…</p>}

      {!loading && offices.length === 0 && (
        <div className="dash-empty">
          <h2>Belum ada kantor</h2>
          <p>{canManage ? 'Buat kantor pertama Anda di bawah ini.' : 'Minta Admin atau Pemilik untuk membuat kantor.'}</p>
        </div>
      )}

      {!loading && offices.length > 0 && (
        <ul className="dash-office-grid">
          {offices.map((office) => {
            const count = agents.filter((agent) => agent.officeId === office.id).length;
            return (
              <li className="dash-office" key={office.id}>
                <div className="dash-office-icon" aria-hidden="true">⌂</div>
                <div className="dash-office-text">
                  <h2>{office.name}</h2>
                  <p>{count} agen</p>
                </div>
                <button type="button" className="dash-btn dash-btn-primary" onClick={() => openOffice(office.id)}>
                  Buka kantor 3D
                </button>
                <button type="button" className="dash-btn dash-btn-soft" onClick={() => setRoomsOffice(office)}>
                  Ruangan
                </button>
                {canManage && (
                  <button
                    type="button"
                    className="dash-btn dash-btn-ghost dash-btn-delete"
                    onClick={() => {
                      setDeleteError(null);
                      setDeleteTarget(office);
                    }}
                  >
                    Hapus kantor
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}

      {canManage && (
        <form className="dash-inline-form" onSubmit={submit} aria-busy={saving}>
          <div className="dash-field">
            <label htmlFor="office-name">Nama kantor baru</label>
            <input
              id="office-name"
              type="text"
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Contoh: Kantor Pusat"
              disabled={saving}
            />
          </div>
          <button type="submit" className="dash-btn dash-btn-primary" disabled={saving}>
            {saving ? 'Membuat…' : '+ Buat kantor'}
          </button>
          {errorMsg && <p className="dash-error" role="alert">{errorMsg}</p>}
        </form>
      )}

      {roomsOffice && (
        <RoomsModal
          workspaceId={workspaceId}
          office={roomsOffice}
          agents={agents}
          canManage={canManage}
          onChanged={onChanged}
          onClose={() => setRoomsOffice(null)}
        />
      )}
      {deleteTarget && (
        <Modal title="Hapus kantor" onClose={() => (deleting ? undefined : setDeleteTarget(null))}>
          <div className="dash-form">
            <p>
              Hapus kantor <b>{deleteTarget.name}</b>?{' '}
              {agents.filter((agent) => agent.officeId === deleteTarget.id).length > 0
                ? `${agents.filter((agent) => agent.officeId === deleteTarget.id).length} agen di dalamnya ikut terhapus, `
                : ''}
              beserta riwayat dan koneksinya. Ini tidak bisa dikembalikan.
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
