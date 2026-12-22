import { useRef, useState, type FormEvent } from 'react';
import { login, register } from '../api';
import {
  isAuthMockActive,
  mapAuthError,
  validateLoginInput,
  validateRegisterInput,
} from '../auth/authLogic';

type AuthTab = 'login' | 'register';

export default function LoginScreen({
  notice,
  onAuthenticated,
}: {
  notice: string | null;
  onAuthenticated: () => void;
}) {
  const [tab, setTab] = useState<AuthTab>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const submittingRef = useRef(false);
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

  const selectTab = (nextTab: AuthTab) => {
    setTab(nextTab);
    setErrorMsg(null);
  };

  return (
    <section className="shell-content" aria-labelledby="shell-auth-title">
      <h1 id="shell-auth-title" className="shell-heading">
        {tab === 'login' ? 'Selamat datang kembali' : 'Buat akun TIMNORA'}
      </h1>
      <p className="shell-intro">
        Masuk untuk memilih kantor dan melihat aktivitas agen AI Anda.
      </p>
      <div className="shell-tabs" role="tablist" aria-label="Masuk atau daftar">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'login'}
          onClick={() => selectTab('login')}
        >
          Masuk
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'register'}
          onClick={() => selectTab('register')}
        >
          Daftar
        </button>
      </div>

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
      <a className="shell-demo-link" href="?demo=1">Lihat demo kantor</a>
    </section>
  );
}
