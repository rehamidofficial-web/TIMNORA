import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  clearToken,
  createWorkspace,
  getToken,
  listWorkspaces,
  login,
  me,
  onUnauthorized,
  register,
  type AuthUserDto,
  type WorkspaceDto,
} from '../api';
import {
  isAuthMockActive,
  mapAuthError,
  validateLoginInput,
  validateRegisterInput,
  validateWorkspaceName,
} from './authLogic';
import './auth.css';

type AuthTab = 'login' | 'register';

export default function AuthPanel() {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<AuthTab>('login');
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [workspaces, setWorkspaces] = useState<WorkspaceDto[]>([]);
  const [loadingSession, setLoadingSession] = useState(false);
  const [loadingWorkspaces, setLoadingWorkspaces] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [workspaceName, setWorkspaceName] = useState('');

  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const wasOpenRef = useRef(false);
  // true hanya bila ada sesi yang pernah aktif (token lama saat halaman dibuka, atau setelah masuk berhasil).
  // Dipakai agar banner "Sesi berakhir" tidak muncul saat login gagal (401 karena salah kata sandi).
  const hadSessionRef = useRef(false);

  const mockActive = isAuthMockActive();

  const loadAccountData = async () => {
    setLoadingWorkspaces(true);
    try {
      const [meRes, wsRes] = await Promise.all([me(), listWorkspaces()]);
      setUser(meRes.data);
      setWorkspaces(wsRes.data);
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setLoadingWorkspaces(false);
    }
  };

  useEffect(() => {
    onUnauthorized(() => {
      setUser(null);
      setWorkspaces([]);
      if (hadSessionRef.current) {
        setInfoMsg('Sesi berakhir, silakan masuk lagi.');
        setErrorMsg(null);
      }
      hadSessionRef.current = false;
    });

    if (!mockActive && getToken()) {
      hadSessionRef.current = true;
      setLoadingSession(true);
      loadAccountData().finally(() => setLoadingSession(false));
    }

    return () => {
      onUnauthorized(null);
    };
  }, [mockActive]);

  useEffect(() => {
    if (open) {
      wasOpenRef.current = true;
      panelRef.current?.focus();
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      triggerRef.current?.focus();
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    if (mockActive || submitting) return;
    const validationError = validateLoginInput(email, password);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      await login({ email: email.trim(), password });
      hadSessionRef.current = true;
      setPassword('');
      await loadAccountData();
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    if (mockActive || submitting) return;
    const validationError = validateRegisterInput(name, email, password);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    setInfoMsg(null);
    try {
      const trimmedEmail = email.trim();
      await register({ name: name.trim(), email: trimmedEmail, password });
      await login({ email: trimmedEmail, password });
      hadSessionRef.current = true;
      setPassword('');
      setName('');
      await loadAccountData();
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleCreateWorkspace = async (e: FormEvent) => {
    e.preventDefault();
    if (mockActive || submitting) return;
    const validationError = validateWorkspaceName(workspaceName);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      await createWorkspace({ name: workspaceName.trim() });
      setWorkspaceName('');
      const wsRes = await listWorkspaces();
      setWorkspaces(wsRes.data);
    } catch (err) {
      setErrorMsg(mapAuthError(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    clearToken();
    setUser(null);
    setWorkspaces([]);
    setPassword('');
    setErrorMsg(null);
    setInfoMsg(null);
  };

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className="auth-trigger"
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
      >
        {user ? 'Akun' : 'Masuk'}
      </button>

      {open && (
        <div className="auth-backdrop" onClick={() => setOpen(false)}>
          <div
            ref={panelRef}
            className="auth-panel"
            role="dialog"
            aria-modal="true"
            aria-label={user ? 'Panel Akun' : 'Masuk atau Daftar'}
            tabIndex={-1}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="auth-header">
              <h2 className="auth-title">{user ? 'Akun Saya' : 'Akun TIMNORA'}</h2>
              <button
                type="button"
                className="auth-close"
                aria-label="Tutup panel akun"
                onClick={() => setOpen(false)}
              >
                ×
              </button>
            </div>

            {mockActive && (
              <p className="auth-notice auth-notice-info">
                Mode demo/mock aktif. Daftar, masuk, dan pembuatan workspace membutuhkan server.
                Untuk mengaktifkan, atur <code>VITE_API_BASE_URL</code> di lingkungan lokal.
              </p>
            )}

            {infoMsg && <p className="auth-notice auth-notice-info">{infoMsg}</p>}
            {errorMsg && (
              <p className="auth-notice auth-notice-error" role="alert">
                {errorMsg}
              </p>
            )}

            {loadingSession ? (
              <p className="auth-empty">Memulihkan sesi…</p>
            ) : user ? (
              <div>
                <div className="auth-profile">
                  <p className="auth-profile-name">{user.name}</p>
                  <p className="auth-profile-email">{user.email}</p>
                </div>

                <h3 className="auth-section-title">Workspace Anda</h3>
                {loadingWorkspaces ? (
                  <p className="auth-empty">Memuat daftar workspace…</p>
                ) : workspaces.length === 0 ? (
                  <p className="auth-empty">Belum ada workspace. Buat workspace pertama Anda di bawah.</p>
                ) : (
                  <ul className="auth-ws-list">
                    {workspaces.map((ws) => (
                      <li key={ws.id} className="auth-ws-item">
                        <span className="auth-ws-name">{ws.name}</span>
                        <span className="auth-ws-role">{ws.role}</span>
                      </li>
                    ))}
                  </ul>
                )}

                <form className="auth-form" onSubmit={handleCreateWorkspace}>
                  <div className="auth-field">
                    <label className="auth-label" htmlFor="auth-ws-name">
                      Buat workspace baru
                    </label>
                    <input
                      id="auth-ws-name"
                      className="auth-input"
                      type="text"
                      maxLength={100}
                      placeholder="Nama workspace (1-100 karakter)"
                      value={workspaceName}
                      onChange={(e) => setWorkspaceName(e.target.value)}
                      disabled={mockActive || submitting}
                    />
                  </div>
                  <button
                    type="submit"
                    className="auth-submit"
                    disabled={mockActive || submitting}
                  >
                    {submitting ? 'Memproses...' : 'Buat workspace'}
                  </button>
                </form>

                <button type="button" className="auth-logout" onClick={handleLogout}>
                  Keluar
                </button>
              </div>
            ) : (
              <div>
                <div className="auth-tabs" role="tablist" aria-label="Pilihan autentikasi">
                  <button
                    type="button"
                    role="tab"
                    className="auth-tab"
                    aria-selected={tab === 'login'}
                    onClick={() => {
                      setTab('login');
                      setErrorMsg(null);
                    }}
                  >
                    Masuk
                  </button>
                  <button
                    type="button"
                    role="tab"
                    className="auth-tab"
                    aria-selected={tab === 'register'}
                    onClick={() => {
                      setTab('register');
                      setErrorMsg(null);
                    }}
                  >
                    Daftar
                  </button>
                </div>

                {tab === 'login' ? (
                  <form className="auth-form" onSubmit={handleLogin}>
                    <div className="auth-field">
                      <label className="auth-label" htmlFor="auth-login-email">
                        Email
                      </label>
                      <input
                        id="auth-login-email"
                        className="auth-input"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        disabled={mockActive || submitting}
                      />
                    </div>

                    <div className="auth-field">
                      <label className="auth-label" htmlFor="auth-login-password">
                        Kata sandi
                      </label>
                      <div className="auth-input-wrap">
                        <input
                          id="auth-login-password"
                          className="auth-input"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="current-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          disabled={mockActive || submitting}
                        />
                        <button
                          type="button"
                          className="auth-toggle-pw"
                          onClick={() => setShowPassword((s) => !s)}
                        >
                          {showPassword ? 'Sembunyikan' : 'Tampilkan'}
                        </button>
                      </div>
                    </div>

                    <button
                      type="submit"
                      className="auth-submit"
                      disabled={mockActive || submitting}
                    >
                      {submitting ? 'Memproses...' : 'Masuk'}
                    </button>
                  </form>
                ) : (
                  <form className="auth-form" onSubmit={handleRegister}>
                    <div className="auth-field">
                      <label className="auth-label" htmlFor="auth-reg-name">
                        Nama
                      </label>
                      <input
                        id="auth-reg-name"
                        className="auth-input"
                        type="text"
                        maxLength={80}
                        autoComplete="name"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        disabled={mockActive || submitting}
                      />
                    </div>

                    <div className="auth-field">
                      <label className="auth-label" htmlFor="auth-reg-email">
                        Email
                      </label>
                      <input
                        id="auth-reg-email"
                        className="auth-input"
                        type="email"
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        disabled={mockActive || submitting}
                      />
                    </div>

                    <div className="auth-field">
                      <label className="auth-label" htmlFor="auth-reg-password">
                        Kata sandi
                      </label>
                      <div className="auth-input-wrap">
                        <input
                          id="auth-reg-password"
                          className="auth-input"
                          type={showPassword ? 'text' : 'password'}
                          autoComplete="new-password"
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          disabled={mockActive || submitting}
                        />
                        <button
                          type="button"
                          className="auth-toggle-pw"
                          onClick={() => setShowPassword((s) => !s)}
                        >
                          {showPassword ? 'Sembunyikan' : 'Tampilkan'}
                        </button>
                      </div>
                      <span className="auth-hint">Minimal 10 karakter.</span>
                    </div>

                    <button
                      type="submit"
                      className="auth-submit"
                      disabled={mockActive || submitting}
                    >
                      {submitting ? 'Memproses...' : 'Daftar'}
                    </button>
                  </form>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
