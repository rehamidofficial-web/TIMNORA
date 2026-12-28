import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { MemberDto } from '../../../contracts/domain';
import { addMember, listMembers, removeMember } from '../../api';
import { mapManageError } from './agentView';

const ROLE_LABEL: Record<string, string> = {
  OWNER: 'Pemilik',
  ADMIN: 'Admin',
  MEMBER: 'Anggota',
  VIEWER: 'Hanya lihat',
};

export default function MembersSection({
  workspaceId,
  currentUserEmail,
  canManage,
  onFlash,
}: {
  workspaceId: string;
  currentUserEmail: string | null;
  canManage: boolean;
  onFlash: (message: string) => void;
}) {
  const [members, setMembers] = useState<MemberDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'ADMIN' | 'MEMBER' | 'VIEWER'>('VIEWER');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const busyRef = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await listMembers(workspaceId);
      setMembers(result.data);
    } catch (error) {
      setErrorMsg(mapManageError(error));
    } finally {
      setLoading(false);
    }
  }, [workspaceId]);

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
    } catch (error) {
      setErrorMsg(mapManageError(error));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const add = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const value = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setErrorMsg('Isi email yang benar.');
      return;
    }
    void run(async () => {
      await addMember(workspaceId, { email: value, role });
      setEmail('');
      onFlash(`${value} ditambahkan sebagai ${ROLE_LABEL[role]}.`);
    });
  };

  const remove = (member: MemberDto) => {
    if (!window.confirm(`Keluarkan ${member.email} dari workspace ini?`)) return;
    void run(async () => {
      await removeMember(workspaceId, member.userId);
      onFlash(`${member.email} dikeluarkan.`);
    });
  };

  return (
    <section className="dash-card">
      <h2>Anggota</h2>
      <p className="dash-muted">
        Orang yang bisa membuka workspace ini. Peran <b>Hanya lihat</b> cocok untuk akun demo: bisa melihat kantor dan
        agen, tapi tidak bisa mengubah apa pun. Orangnya harus sudah punya akun TIMNORA.
      </p>

      {canManage && (
        <form className="dash-inline-form dash-inline-form-flat" onSubmit={add} aria-busy={busy}>
          <div className="dash-field">
            <label htmlFor="member-email">Email</label>
            <input
              id="member-email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="nama@contoh.com"
              disabled={busy}
            />
          </div>
          <div className="dash-field">
            <label htmlFor="member-role">Peran</label>
            <select id="member-role" value={role} onChange={(event) => setRole(event.target.value as typeof role)} disabled={busy}>
              <option value="VIEWER">Hanya lihat</option>
              <option value="MEMBER">Anggota</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
          <button type="submit" className="dash-btn dash-btn-primary" disabled={busy}>Tambah</button>
        </form>
      )}

      {errorMsg && <p className="dash-error" role="alert">{errorMsg}</p>}
      {loading && <p className="dash-muted">Memuat anggota…</p>}
      {members.length > 0 && (
        <ul className="dash-conn-list">
          {members.map((member) => (
            <li key={member.userId}>
              <div>
                <b>{member.name}</b>
                <small>{member.email}</small>
              </div>
              <span className="dash-chip dash-chip-off">{ROLE_LABEL[member.role] ?? member.role}</span>
              {canManage && member.role !== 'OWNER' && member.email !== currentUserEmail && (
                <div className="dash-conn-actions">
                  <button type="button" className="dash-btn dash-btn-danger-ghost" onClick={() => remove(member)} disabled={busy}>
                    Keluarkan
                  </button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
