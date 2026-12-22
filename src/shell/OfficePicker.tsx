import { useEffect, useState } from 'react';
import type { OfficeDto } from '../../contracts/domain';
import {
  clearToken,
  listOffices,
  listWorkspaces,
  me,
  onUnauthorized,
  type AuthUserDto,
  type WorkspaceDto,
} from '../api';
import { mapAuthError } from '../auth/authLogic';

export default function OfficePicker({
  onLogout,
  onSessionExpired,
}: {
  onLogout: () => void;
  onSessionExpired: () => void;
}) {
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceDto[]>([]);
  const [selectedWorkspaceId, setSelectedWorkspaceId] = useState('');
  const [offices, setOffices] = useState<OfficeDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [loadingOffices, setLoadingOffices] = useState(false);

  const loadAccount = async (preferredWorkspaceId?: string) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [meResult, workspaceResult] = await Promise.all([me(), listWorkspaces()]);
      setUser(meResult.data);
      setWorkspaces(workspaceResult.data);
      const selectedWorkspace = workspaceResult.data.find(
        (workspace) => workspace.id === preferredWorkspaceId,
      ) ?? workspaceResult.data[0];
      const workspaceId = selectedWorkspace?.id ?? '';
      setSelectedWorkspaceId(workspaceId);
      if (workspaceId) {
        const officeResult = await listOffices(workspaceId);
        setOffices(officeResult.data);
      } else {
        setOffices([]);
      }
    } catch (error) {
      if (isUnauthorized(error)) {
        onSessionExpired();
      } else {
        setErrorMsg(mapAuthError(error));
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    onUnauthorized(onSessionExpired);
    void loadAccount();
    return () => onUnauthorized(null);
  }, []);

  const handleWorkspaceChange = async (workspaceId: string) => {
    setSelectedWorkspaceId(workspaceId);
    setErrorMsg(null);
    setLoadingOffices(true);
    try {
      const officeResult = await listOffices(workspaceId);
      setOffices(officeResult.data);
    } catch (error) {
      if (isUnauthorized(error)) {
        onSessionExpired();
      } else {
        setErrorMsg(mapAuthError(error));
      }
    } finally {
      setLoadingOffices(false);
    }
  };

  const openOffice = (workspaceId: string, officeId: string) => {
    const url = new URL('/', window.location.origin);
    url.searchParams.set('live', '1');
    url.searchParams.set('workspace', workspaceId);
    url.searchParams.set('office', officeId);
    window.location.assign(url.toString());
  };

  const logout = () => {
    clearToken();
    onLogout();
  };

  return (
    <section className="shell-content shell-picker" aria-labelledby="shell-picker-title">
      <div className="shell-picker-heading">
        <div>
          <h1 id="shell-picker-title" className="shell-heading">
            Halo, {user?.name ?? '…'}
          </h1>
          <p className="shell-intro">Pilih kantor untuk melihat aktivitas agen AI Anda.</p>
        </div>
        <button className="shell-logout" type="button" onClick={logout}>Keluar</button>
      </div>

      {workspaces.length > 1 && (
        <div className="shell-field">
          <label htmlFor="shell-workspace">Workspace</label>
          <select
            id="shell-workspace"
            value={selectedWorkspaceId}
            onChange={(event) => void handleWorkspaceChange(event.target.value)}
            disabled={loading || loadingOffices}
          >
            {workspaces.map((workspace) => (
              <option key={workspace.id} value={workspace.id}>{workspace.name}</option>
            ))}
          </select>
        </div>
      )}

      {loading && <p className="shell-state">Memuat kantor…</p>}
      {!loading && errorMsg && (
        <div className="shell-error-state">
          <p className="shell-error" role="alert">{errorMsg}</p>
          <button
            className="shell-retry"
            type="button"
            onClick={() => void loadAccount(selectedWorkspaceId)}
          >
            Coba lagi
          </button>
        </div>
      )}
      {!loading && !errorMsg && loadingOffices && (
        <p className="shell-state">Memuat kantor…</p>
      )}
      {!loading && !errorMsg && !loadingOffices && offices.length === 0 && (
        <p className="shell-empty">
          Belum ada kantor. Pembuatan kantor dan agen tersedia di tahap berikutnya.
        </p>
      )}
      {!loading && !errorMsg && !loadingOffices && offices.length > 0 && (
        <div className="shell-office-list">
          {offices.map((office) => (
            <article className="shell-office-card" key={office.id}>
              <div className="shell-office-icon" aria-hidden="true">⌂</div>
              <div className="shell-office-detail">
                <h2>{office.name}</h2>
                <p>{workspaces.find((workspace) => workspace.id === selectedWorkspaceId)?.name}</p>
              </div>
              <button
                className="shell-open-office"
                type="button"
                onClick={() => openOffice(selectedWorkspaceId, office.id)}
              >
                Buka kantor 3D
              </button>
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

function isUnauthorized(error: unknown): boolean {
  return !!error && typeof error === 'object' && 'status' in error
    && (error as { status?: unknown }).status === 401;
}
