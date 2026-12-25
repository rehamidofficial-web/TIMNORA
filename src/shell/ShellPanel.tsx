import { useCallback, useState } from 'react';
import LoginScreen, { type AuthMode } from './LoginScreen';
import Dashboard from './dashboard/Dashboard';
import { screenAfterLogin, type Screen } from './screen';

type ShellPanelScreen = Extract<Screen, 'login' | 'picker'>;

function BrandMark() {
  return (
    <svg className="shell-brand-mark" viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="9" fill="currentColor" />
      <path d="M9 10.5h14M16 10.5V23" stroke="#fff" strokeWidth="3" strokeLinecap="round" fill="none" />
    </svg>
  );
}

export default function ShellPanel({ initialScreen }: { initialScreen: ShellPanelScreen }) {
  const [screen, setScreen] = useState<ShellPanelScreen>(initialScreen);
  const [mode, setMode] = useState<AuthMode>('login');
  const [notice, setNotice] = useState<string | null>(null);

  const handleAuthenticated = useCallback(() => {
    setNotice(null);
    if (screenAfterLogin(window.location.search) === 'live') {
      // Muat ulang halaman yang sama: layar live membaca token saat dibuka.
      window.location.assign(window.location.href);
      return;
    }
    setScreen('picker');
  }, []);
  const handleSessionExpired = useCallback(() => {
    setNotice('Sesi berakhir, silakan masuk lagi.');
    setScreen('login');
  }, []);
  const handleLogout = useCallback(() => {
    setNotice(null);
    setMode('login');
    setScreen('login');
  }, []);

  if (screen === 'picker') {
    return <Dashboard onLogout={handleLogout} onSessionExpired={handleSessionExpired} />;
  }

  return (
    <div className="shell-layout">
      <main className="shell-card">
        <section className="shell-side">
          <header className="shell-brand">
            <BrandMark />
            <a className="shell-wordmark" href="/" aria-label="TIMNORA beranda">TIMNORA</a>
          </header>
          <div className="shell-body">
            <LoginScreen
              mode={mode}
              onModeChange={setMode}
              notice={notice}
              onAuthenticated={handleAuthenticated}
            />
          </div>
          <footer className="shell-foot">© 2026 TIMNORA · Gratis dan nonkomersial</footer>
        </section>

        <aside className="shell-hero" aria-label="Tentang TIMNORA">
          <span className="shell-hero-badge">
            <i aria-hidden="true" /> Kantor virtual untuk agen AI
          </span>
          <div className="shell-hero-copy">
            <h2>Pantau agen AI Anda di kantor virtual</h2>
            <p>
              Lihat siapa yang sedang bekerja, apa yang dikerjakan, dan laporan terbaru
              dari setiap agen, semuanya dalam satu ruang kerja 3D yang hidup.
            </p>
          </div>
        </aside>
      </main>
    </div>
  );
}
