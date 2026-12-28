import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { AgentDto, OfficeDto, OfficeRoomDto } from '../../../contracts/domain';
import { createRoom, deleteRoom, listRooms, updateRoom } from '../../api';
import Modal from './Modal';
import { mapManageError, validateName } from './agentView';

export default function RoomsModal({
  workspaceId,
  office,
  agents,
  canManage,
  onChanged,
  onClose,
}: {
  workspaceId: string;
  office: OfficeDto;
  agents: AgentDto[];
  canManage: boolean;
  onChanged: () => Promise<void>;
  onClose: () => void;
}) {
  const [rooms, setRooms] = useState<OfficeRoomDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const busyRef = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await listRooms(workspaceId, office.id);
      setRooms(result.data);
    } catch (error) {
      setErrorMsg(mapManageError(error));
    } finally {
      setLoading(false);
    }
  }, [workspaceId, office.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const run = async (action: () => Promise<void>) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setErrorMsg(null);
    try {
      await action();
      await load();
      await onChanged();
    } catch (error) {
      setErrorMsg(mapManageError(error));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const problem = validateName('Nama ruangan', name);
    if (problem) {
      setErrorMsg(problem);
      return;
    }
    void run(async () => {
      await createRoom(workspaceId, office.id, { name: name.trim() });
      setName('');
    });
  };

  const saveEdit = (room: OfficeRoomDto) => {
    const problem = validateName('Nama ruangan', editName);
    if (problem) {
      setErrorMsg(problem);
      return;
    }
    void run(async () => {
      await updateRoom(workspaceId, office.id, room.id, { name: editName.trim() });
      setEditingId(null);
    });
  };

  const remove = (room: OfficeRoomDto) => {
    const count = agents.filter((agent) => agent.roomId === room.id).length;
    const extra = count > 0 ? ` ${count} agen di ruangan ini tidak ikut terhapus, hanya menjadi "Tanpa ruangan".` : '';
    if (!window.confirm(`Hapus ruangan "${room.name}"?${extra}`)) return;
    void run(async () => {
      await deleteRoom(workspaceId, office.id, room.id);
    });
  };

  return (
    <Modal title={`Ruangan di ${office.name}`} onClose={onClose}>
      <div className="dash-conn">
        <p className="dash-muted">
          Ruangan adalah zona di dalam kantor, misalnya Keuangan atau Studio. Saat membuat atau mengubah agen, Anda bisa memilih ruangannya.
        </p>

        {canManage && (
          <form className="dash-conn-create" onSubmit={add}>
            <div className="dash-field">
              <label htmlFor="room-name">Nama ruangan baru</label>
              <input
                id="room-name"
                type="text"
                maxLength={80}
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Contoh: Ruang Rapat"
                disabled={busy}
              />
            </div>
            <button type="submit" className="dash-btn dash-btn-primary" disabled={busy}>
              + Tambah
            </button>
          </form>
        )}

        {errorMsg && <p className="dash-error" role="alert">{errorMsg}</p>}

        <h3 className="dash-subtitle">Daftar ruangan</h3>
        {loading && <p className="dash-muted">Memuat ruangan…</p>}
        {!loading && rooms.length === 0 && <p className="dash-empty-line">Belum ada ruangan di kantor ini.</p>}
        {rooms.length > 0 && (
          <ul className="dash-conn-list">
            {rooms.map((room) => {
              const count = agents.filter((agent) => agent.roomId === room.id).length;
              return (
                <li key={room.id}>
                  {editingId === room.id ? (
                    <input
                      type="text"
                      className="dash-room-edit"
                      aria-label="Nama ruangan"
                      maxLength={80}
                      value={editName}
                      autoFocus
                      onChange={(event) => setEditName(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') saveEdit(room);
                        if (event.key === 'Escape') setEditingId(null);
                      }}
                    />
                  ) : (
                    <div>
                      <b>{room.name}</b>
                      <small>{count} agen</small>
                    </div>
                  )}
                  {canManage && (
                    <div className="dash-conn-actions">
                      {editingId === room.id ? (
                        <>
                          <button type="button" className="dash-btn dash-btn-primary" onClick={() => saveEdit(room)} disabled={busy}>Simpan</button>
                          <button type="button" className="dash-btn dash-btn-ghost" onClick={() => setEditingId(null)} disabled={busy}>Batal</button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            className="dash-btn dash-btn-ghost"
                            onClick={() => {
                              setEditingId(room.id);
                              setEditName(room.name);
                            }}
                            disabled={busy}
                          >
                            Ubah nama
                          </button>
                          <button type="button" className="dash-btn dash-btn-danger-ghost" onClick={() => remove(room)} disabled={busy}>Hapus</button>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}
