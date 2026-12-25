import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import type { AgentDto, OfficeDto } from '../../../contracts/domain';
import {
  ApiError,
  clearToken,
  createWorkspace,
  isMockMode,
  listAgents,
  listOffices,
  listWorkspaces,
  me,
  onUnauthorized,
  type ApiResult,
  type AuthUserDto,
  type WorkspaceDto,
} from '../../api';
import ActivityPage from './ActivityPage';
import AgentsPage from './AgentsPage';
import GuidePage from './GuidePage';
import OfficesPage from './OfficesPage';
import OverviewPage from './OverviewPage';
import SettingsPage from './SettingsPage';
import { mapManageError, validateName } from './agentView';
import './dashboard.css';

type Section = 'overview' | 'agents' | 'offices' | 'activity' | 'guide' | 'settings';

const NAV_MAIN: { id: Section; label: string; icon: string }[] = [
  { id: 'overview', label: 'Ringkasan', icon: '▦' },
  { id: 'agents', label: 'Agen', icon: '☺' },
  { id: 'offices', label: 'Kantor', icon: '⌂' },
  { id: 'activity', label: 'Aktivitas', icon: '↻' },
];

const NAV_HELP: { id: Section; label: string; icon: string }[] = [
  { id: 'guide', label: 'Panduan', icon: '?' },
  { id: 'settings', label: 'Pengaturan', icon: '⚙' },
];

/** Kalau server mati, klien diam-diam memakai data contoh. Di dashboard itu menyesatkan, jadi dianggap gagal. */
function requireApi<T>(result: ApiResult<T>): T {
  if (result.source === 'mock' && !isMockMode()) {
    throw new ApiError(0, 'Server tidak dapat dihubungi', 'NETWORK_UNAVAILABLE');
  }
  return result.data;
}

function isUnauthorized(error: unknown): boolean {
  return !!error && typeof error === 'object' && 'status' in error
    && (error as { status?: unknown }).status === 401;
}

export default function Dashboard({
  onLogout,
  onSessionExpired,
}: {
  onLogout: () => void;
  onSessionExpired: () => void;
}) {
  const [section, setSection] = useState<Section>('overview');
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceDto[]>([]);
  const [workspaceId, setWorkspaceId] = useState('');
  const [offices, setOffices] = useState<OfficeDto[]>([]);
  const [agents, setAgents] = useState<AgentDto[]>([]);
  const [booting, setBooting] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const [wsName, setWsName] = useState('');
  const [wsError, setWsError] = useState<string | null>(null);
  const [wsSaving, setWsSaving] = useState(false);
  const flashTimer = useRef<number | null>(null);

  const showFlash = useCallback((message: string) => {
    setFlash(message);
    if (flashTimer.current !== null) window.clearTimeout(flashTimer.current);
    flashTimer.current = window.setTimeout(() => setFlash(null), 4000);
  }, []);

  const handleError = useCallback((error: unknown) => {
    if (isUnauthorized(error)) {
      onSessionExpired();
    } else {
      setErrorMsg(mapManageError(error));
    }
  }, [onSessionExpired]);

  const loadWorkspaceData = useCallback(async (id: string) => {
    setLoadingData(true);
    try {
      const [officeResult, agentResult] = await Promise.all([listOffices(id), listAgents(id)]);
      setOffices(requireApi(officeResult));
      setAgents(requireApi(agentResult));
      setErrorMsg(null);
    } catch (error) {
      handleError(error);
    } finally {
      setLoadingData(false);
    }
  }, [handleError]);

  const loadAccount = useCallback(async (preferredId?: string) => {
    setBooting(true);
    setErrorMsg(null);
    try {
      const [meResult, wsResult] = await Promise.all([me(), listWorkspaces()]);
      const list = requireApi(wsResult);
      setUser(requireApi(meResult));
      setWorkspaces(list);
      const chosen = list.find((ws) => ws.id === preferredId) ?? list[0];
      setWorkspaceId(chosen?.id ?? '');
      if (chosen) {
        await loadWorkspaceData(chosen.id);
      } else {
        setOffices([]);
        setAgents([]);
      }
    } catch (error) {
      handleError(error);
    } finally {
      setBooting(false);
    }
  }, [handleError, loadWorkspaceData]);

  useEffect(() => {
    onUnauthorized(onSessionExpired);
    void loadAccount();
    return () => {
      onUnauthorized(null);
      if (flashTimer.current !== null) window.clearTimeout(flashTimer.current);
    };
  }, []);

  const changeWorkspace = (id: string) => {
    setWorkspaceId(id);
    setOffices([]);
    setAgents([]);
    void loadWorkspaceData(id);
  };

  const refresh = useCallback(async () => {
    if (workspaceId) await loadWorkspaceData(workspaceId);
  }, [workspaceId, loadWorkspaceData]);

  const createFirstWorkspace = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (wsSaving) return;
    const problem = validateName('Nama workspace', wsName);
    if (problem) {
      setWsError(problem);
      return;
    }
    setWsSaving(true);
    setWsError(null);
    try {
      const result = await createWorkspace({ name: wsName.trim() });
      setWsName('');
      await loadAccount(result.data.id);
    } catch (error) {
      if (isUnauthorized(error)) onSessionExpired();
      else setWsError(mapManageError(error));
    } finally {
      setWsSaving(false);
    }
  };

  const logout = () => {
    clearToken();
    onLogout();
  };

  const currentWorkspace = workspaces.find((ws) => ws.id === workspaceId);
  const canManage = currentWorkspace?.role === 'OWNER' || currentWorkspace?.role === 'ADMIN';

  return (
    <div className="dash">
      <aside className="dash-side">
        <div className="dash-brand">
          <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false">
            <rect width="32" height="32" rx="9" fill="#fff" />
            <path d="M9 10.5h14M16 10.5V23" stroke="#0f3d3e" strokeWidth="3" strokeLinecap="round" fill="none" />
          </svg>
          <span>TIMNORA</span>
        </div>

        {workspaces.length > 1 && (
          <div className="dash-ws">
            <label htmlFor="dash-workspace">Workspace</label>
            <select
              id="dash-workspace"
              value={workspaceId}
              onChange={(event) => changeWorkspace(event.target.value)}
            >
              {workspaces.map((ws) => (
                <option key={ws.id} value={ws.id}>{ws.name}</option>
              ))}
            </select>
          </div>
        )}
        {workspaces.length === 1 && currentWorkspace && (
          <p className="dash-ws-name" title={currentWorkspace.name}>{currentWorkspace.name}</p>
        )}

        <nav className="dash-nav" aria-label="Menu utama">
          {NAV_MAIN.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={section === item.id ? 'page' : undefined}
              onClick={() => setSection(item.id)}
            >
              <span aria-hidden="true">{item.icon}</span> {item.label}
            </button>
          ))}
          <p className="dash-nav-label">Bantuan</p>
          {NAV_HELP.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-current={section === item.id ? 'page' : undefined}
              onClick={() => setSection(item.id)}
            >
              <span aria-hidden="true">{item.icon}</span> {item.label}
            </button>
          ))}
        </nav>

        <div className="dash-user">
          <div className="dash-user-text">
            <b>{user?.name ?? '…'}</b>
            <small>{user?.email ?? ''}</small>
          </div>
          <button type="button" className="dash-logout" onClick={logout}>Keluar</button>
        </div>
      </aside>

      <main className="dash-main">
        {flash && <p className="dash-flash" role="status">{flash}</p>}

        {booting && <p className="dash-state">Memuat akun…</p>}

        {!booting && errorMsg && (
          <div className="dash-empty">
            <p className="dash-error" role="alert">{errorMsg}</p>
            <button type="button" className="dash-btn dash-btn-primary" onClick={() => void loadAccount(workspaceId)}>
              Coba lagi
            </button>
          </div>
        )}

        {!booting && !errorMsg && workspaces.length === 0 && (
          <div className="dash-empty">
            <h2>Buat workspace pertama</h2>
            <p>Workspace adalah ruang kerja tim Anda. Semua kantor dan agen ada di dalamnya.</p>
            <form className="dash-inline-form" onSubmit={createFirstWorkspace} aria-busy={wsSaving}>
              <div className="dash-field">
                <label htmlFor="ws-name">Nama workspace</label>
                <input
                  id="ws-name"
                  type="text"
                  maxLength={100}
                  value={wsName}
                  onChange={(event) => setWsName(event.target.value)}
                  placeholder="Contoh: Tim Saya"
                  disabled={wsSaving}
                />
              </div>
              <button type="submit" className="dash-btn dash-btn-primary" disabled={wsSaving}>
                {wsSaving ? 'Membuat…' : 'Buat workspace'}
              </button>
              {wsError && <p className="dash-error" role="alert">{wsError}</p>}
            </form>
          </div>
        )}

        {!booting && !errorMsg && workspaceId && section === 'overview' && (
          <OverviewPage
            workspaceId={workspaceId}
            userName={user?.name ?? ''}
            offices={offices}
            agents={agents}
            canManage={canManage}
            onGo={setSection}
          />
        )}
        {!booting && !errorMsg && workspaceId && section === 'activity' && (
          <ActivityPage workspaceId={workspaceId} agents={agents} />
        )}
        {!booting && !errorMsg && section === 'guide' && <GuidePage />}
        {!booting && !errorMsg && currentWorkspace && section === 'settings' && (
          <SettingsPage
            key={currentWorkspace.id}
            user={user}
            workspace={currentWorkspace}
            canManage={canManage}
            onChanged={() => loadAccount(currentWorkspace.id)}
            onFlash={showFlash}
          />
        )}
        {!booting && !errorMsg && workspaceId && section === 'agents' && (
          <AgentsPage
            workspaceId={workspaceId}
            offices={offices}
            agents={agents}
            canManage={canManage}
            loading={loadingData}
            onChanged={refresh}
            onFlash={showFlash}
            onGoOffices={() => setSection('offices')}
          />
        )}
        {!booting && !errorMsg && workspaceId && section === 'offices' && (
          <OfficesPage
            workspaceId={workspaceId}
            offices={offices}
            agents={agents}
            canManage={canManage}
            loading={loadingData}
            onChanged={refresh}
            onFlash={showFlash}
          />
        )}
      </main>
    </div>
  );
}
