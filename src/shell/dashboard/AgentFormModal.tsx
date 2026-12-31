import { useEffect, useRef, useState, type FormEvent } from 'react';
import type { AgentDto, OfficeDto, OfficeRoomDto } from '../../../contracts/domain';
import { listRooms } from '../../api';
import Modal from './Modal';
import {
  DESCRIPTION_MAX,
  NAME_MAX,
  ROLE_LABEL_MAX,
  ROLE_MAX,
  mapManageError,
  validateAgentForm,
} from './agentView';

export interface AgentFormValues {
  officeId: string;
  roomId: string;
  name: string;
  role: string;
  description: string;
}

export default function AgentFormModal({
  workspaceId,
  agent,
  offices,
  defaultOfficeId,
  onSave,
  onClose,
}: {
  workspaceId: string;
  agent: AgentDto | null;
  offices: OfficeDto[];
  defaultOfficeId: string;
  onSave: (values: AgentFormValues) => Promise<void>;
  onClose: () => void;
}) {
  const editing = agent !== null;
  const [officeId, setOfficeId] = useState(agent?.officeId ?? defaultOfficeId);
  const [roomId, setRoomId] = useState(agent?.roomId ?? '');
  const [name, setName] = useState(agent?.name ?? '');
  const [role, setRole] = useState(agent?.role ?? '');
  const [description, setDescription] = useState(agent?.description ?? '');
  const [rooms, setRooms] = useState<OfficeRoomDto[]>([]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const savingRef = useRef(false);

  useEffect(() => {
    let cancelled = false;
    if (!officeId) {
      setRooms([]);
      return undefined;
    }
    listRooms(workspaceId, officeId)
      .then((result) => {
        if (cancelled) return;
        setRooms(result.data);
        setRoomId((current) => (result.data.some((room) => room.id === current) ? current : ''));
      })
      .catch(() => {
        if (!cancelled) setRooms([]);
      });
    return () => {
      cancelled = true;
    };
  }, [workspaceId, officeId]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingRef.current) return;
    const problem = validateAgentForm({ name, role, description });
    if (problem) {
      setErrorMsg(problem);
      return;
    }
    if (!officeId) {
      setErrorMsg('Pilih kantor untuk agen ini.');
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSave({ officeId, roomId, name: name.trim(), role: role.trim(), description: description.trim() });
    } catch (error) {
      setErrorMsg(mapManageError(error));
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <Modal title={editing ? 'Ubah agen' : 'Tambah agen'} onClose={onClose}>
      <form className="dash-form" onSubmit={submit} aria-busy={saving}>
        <div className="dash-field">
          <label htmlFor="agent-name">Nama agen</label>
          <input
            id="agent-name"
            type="text"
            maxLength={NAME_MAX}
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Contoh: Raka"
            disabled={saving}
            required
          />
        </div>
        <div className="dash-field">
          <label htmlFor="agent-role">Peran</label>
          <input
            id="agent-role"
            type="text"
            maxLength={ROLE_MAX}
            value={role}
            onChange={(event) => setRole(event.target.value)}
            placeholder="Contoh: Analis tender"
            disabled={saving}
            required
          />
          <small>Di kantor 3D, hanya {ROLE_LABEL_MAX} huruf pertama peran yang tampil.</small>
        </div>
        <div className="dash-field">
          <label htmlFor="agent-description">Instruksi agen / prompt (opsional)</label>
          <textarea
            id="agent-description"
            rows={3}
            maxLength={DESCRIPTION_MAX}
            value={description}
            onChange={(event) => setDescription(event.target.value)}
            placeholder="Contoh: Kamu analis keuangan. Jawab singkat dalam bahasa Indonesia."
            disabled={saving}
          />
          <small>Instruksi tetap untuk agen ini. Agen bisa membacanya lewat token koneksinya (alamat agent-profile, lihat menu Panduan).</small>
        </div>
        <div className="dash-row">
          {!editing && (
            <div className="dash-field">
              <label htmlFor="agent-office">Kantor</label>
              <select
                id="agent-office"
                value={officeId}
                onChange={(event) => setOfficeId(event.target.value)}
                disabled={saving}
              >
                {offices.map((office) => (
                  <option key={office.id} value={office.id}>{office.name}</option>
                ))}
              </select>
            </div>
          )}
          <div className="dash-field">
            <label htmlFor="agent-room">Ruangan</label>
            <select
              id="agent-room"
              value={roomId}
              onChange={(event) => setRoomId(event.target.value)}
              disabled={saving}
            >
              <option value="">Tanpa ruangan</option>
              {rooms.map((room) => (
                <option key={room.id} value={room.id}>{room.name}</option>
              ))}
            </select>
          </div>
        </div>
        {errorMsg && <p className="dash-error" role="alert">{errorMsg}</p>}
        <div className="dash-actions">
          <button type="button" className="dash-btn dash-btn-ghost" onClick={onClose} disabled={saving}>
            Batal
          </button>
          <button type="submit" className="dash-btn dash-btn-primary" disabled={saving}>
            {saving ? 'Menyimpan…' : editing ? 'Simpan perubahan' : 'Tambah agen'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
