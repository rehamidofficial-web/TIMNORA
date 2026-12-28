import { useRef, useState, type FormEvent } from 'react';
import { updateWorkspace, type AuthUserDto, type WorkspaceDto } from '../../api';
import MembersSection from './MembersSection';
import { mapManageError, validateName } from './agentView';

const ROLE_LABEL: Record<string, string> = {
  OWNER: 'Pemilik',
  ADMIN: 'Admin',
  MEMBER: 'Anggota',
  VIEWER: 'Hanya lihat',
};

export default function SettingsPage({
  user,
  workspace,
  canManage,
  onChanged,
  onFlash,
}: {
  user: AuthUserDto | null;
  workspace: WorkspaceDto;
  canManage: boolean;
  onChanged: () => Promise<void>;
  onFlash: (message: string) => void;
}) {
  const [name, setName] = useState(workspace.name);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const savingRef = useRef(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (savingRef.current) return;
    const problem = validateName('Nama workspace', name);
    if (problem) {
      setErrorMsg(problem);
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setErrorMsg(null);
    try {
      await updateWorkspace(workspace.id, { name: name.trim() });
      onFlash('Nama workspace diperbarui.');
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
          <h1>Pengaturan</h1>
          <p>Akun dan workspace Anda.</p>
        </div>
      </header>

      <section className="dash-card">
        <h2>Akun</h2>
        <dl className="dash-defs">
          <div><dt>Nama</dt><dd>{user?.name ?? '-'}</dd></div>
          <div><dt>Email</dt><dd>{user?.email ?? '-'}</dd></div>
          <div><dt>Peran di workspace</dt><dd>{ROLE_LABEL[workspace.role] ?? workspace.role}</dd></div>
        </dl>
      </section>

      <section className="dash-card">
        <h2>Workspace</h2>
        <form className="dash-inline-form dash-inline-form-flat" onSubmit={submit} aria-busy={saving}>
          <div className="dash-field">
            <label htmlFor="settings-ws-name">Nama workspace</label>
            <input
              id="settings-ws-name"
              type="text"
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
              disabled={!canManage || saving}
            />
          </div>
          {canManage && (
            <button type="submit" className="dash-btn dash-btn-primary" disabled={saving || name.trim() === workspace.name}>
              {saving ? 'Menyimpan…' : 'Simpan'}
            </button>
          )}
          {!canManage && <p className="dash-muted">Hanya Admin atau Pemilik yang bisa mengubah nama workspace.</p>}
          {errorMsg && <p className="dash-error" role="alert">{errorMsg}</p>}
        </form>
      </section>

      <MembersSection
        workspaceId={workspace.id}
        currentUserEmail={user?.email ?? null}
        canManage={canManage}
        onFlash={onFlash}
      />

      <section className="dash-card">
        <h2>Tentang TIMNORA</h2>
        <p className="dash-muted">
          TIMNORA gratis dan nonkomersial. Tampilan kantor 3D berasal dari template karya Maliki Saputra
          (@malikisaputra), digunakan dengan izin dan dengan mencantumkan kredit.
        </p>
      </section>
    </>
  );
}
