import { useEffect, useRef, useState, type FormEvent } from 'react';
import { login, register } from '../api';
import { demoLiveUrl, readDemoConfig } from './demoConfig';
import {
  isAuthMockActive,
  mapAuthError,
  validateLoginInput,
  validateRegisterInput,
} from '../auth/authLogic';

export type AuthMode = 'login' | 'register';

export default function LoginScreen({
  mode: tab,
  onModeChange,
  notice,
  onAuthenticated,
}: {
  mode: AuthMode;
  onModeChange: (mode: AuthMode) => void;
  notice: string | null;
  onAuthenticated: () => void;
}) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const submittingRef = useRef(false);
  const demo = readDemoConfig(import.meta.env as Record<string, unknown>);

  // Demo live: masuk otomatis dengan akun demo (hanya lihat), lalu buka kantor demo.
  // Tanpa pengaturan demo, tombol ini membuka demo simulasi (?demo=1) yang tidak butuh server.
  const openDemo = async () => {
    if (!demo || submittingRef.current) return;
    submittingRef.current = true;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await login({ email: demo.email, password: demo.password });
      window.location.assign(demoLiveUrl(demo));
    } catch (error) {
      setErrorMsg(mapAuthError(error));
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  useEffect(() => {
    setErrorMsg(null);
  }, [tab]);
  const mockActive = isAuthMockActive();

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (mockActive || submittingRef.current) return;

    const validationError = tab === 'login'
      ? validateLoginInput(email, password)
      : validateRegisterInput(name, email, password);
    if (validationError) {
      setErrorMsg(validationError);
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      const trimmedEmail = email.trim();
      if (tab === 'register') {
        await register({ name: name.trim(), email: trimmedEmail, password });
      }
      await login({ email: trimmedEmail, password });
      setPassword('');
      setName('');
      onAuthenticated();
    } catch (error) {
      setErrorMsg(mapAuthError(error));
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const switchMode = (next: AuthMode) => {
    onModeChange(next);
    setErrorMsg(null);
  };

  return (
    <section className="shell-content" aria-labelledby="shell-auth-title">
      <h1 id="shell-auth-title" className="shell-heading">
        {tab === 'login' ? 'Masuk' : 'Buat akun'}
      </h1>
      <p className="shell-intro">
        {tab === 'login' ? 'Belum punya akun? ' : 'Sudah punya akun? '}
        <button
          type="button"
          className="shell-link"
          onClick={() => switchMode(tab === 'login' ? 'register' : 'login')}
        >
          {tab === 'login' ? 'Buat akun' : 'Masuk'}
        </button>
      </p>

      {mockActive && (
        <p className="shell-notice" role="status">
          Masuk dan daftar memerlukan server. Atur VITE_API_BASE_URL di lingkungan lokal.
        </p>
      )}
      {notice && <p className="shell-message" role="status">{notice}</p>}
      <form className="shell-form" onSubmit={handleSubmit} aria-busy={submitting}>
        {tab === 'register' && (
          <div className="shell-field">
            <label htmlFor="shell-name">Nama</label>
            <input
              id="shell-name"
              type="text"
              autoComplete="name"
              maxLength={80}
              value={name}
              onChange={(event) => setName(event.target.value)}
              autoFocus
              required
              disabled={mockActive || submitting}
            />
          </div>
        )}
        <div className="shell-field">
          <label htmlFor="shell-email">Email</label>
          <input
            id="shell-email"
            type="email"
            autoComplete="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoFocus={tab === 'login'}
            required
            disabled={mockActive || submitting}
          />
        </div>
        <div className="shell-field">
          <label htmlFor="shell-password">Kata sandi</label>
          <div className="shell-password">
            <input
              id="shell-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete={tab === 'login' ? 'current-password' : 'new-password'}
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              minLength={tab === 'register' ? 10 : undefined}
              disabled={mockActive || submitting}
            />
            <button
              type="button"
              aria-pressed={showPassword}
              onClick={() => setShowPassword((visible) => !visible)}
              disabled={mockActive || submitting}
            >
              {showPassword ? 'Sembunyikan' : 'Tampilkan'}
            </button>
          </div>
          {tab === 'register' && (
            <small className="shell-hint">Kata sandi minimal 10 karakter</small>
          )}
        </div>
        <button
          className="shell-submit"
          type="submit"
          disabled={mockActive || submitting}
          aria-busy={submitting}
        >
          {submitting ? 'Memproses…' : tab === 'login' ? 'Masuk' : 'Daftar'}
        </button>
      </form>
      {errorMsg && (
        <p className="shell-error" role="alert" aria-live="polite">{errorMsg}</p>
      )}
      {demo ? (
        <button className="shell-demo-link" type="button" onClick={() => void openDemo()} disabled={submitting}>
          Lihat demo kantor
        </button>
      ) : (
        <a className="shell-demo-link" href="?demo=1">Lihat demo kantor</a>
      )}
    </section>
  );
}
