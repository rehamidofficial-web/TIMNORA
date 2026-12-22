import { useCallback, useState } from 'react';
import LoginScreen from './LoginScreen';
import OfficePicker from './OfficePicker';
import type { Screen } from './screen';

type ShellPanelScreen = Extract<Screen, 'login' | 'picker'>;

export default function ShellPanel({ initialScreen }: { initialScreen: ShellPanelScreen }) {
  const [screen, setScreen] = useState<ShellPanelScreen>(initialScreen);
  const [notice, setNotice] = useState<string | null>(null);
  const handleAuthenticated = useCallback(() => {
    setNotice(null);
    setScreen('picker');
  }, []);
  const handleSessionExpired = useCallback(() => {
    setNotice('Sesi berakhir, silakan masuk lagi.');
    setScreen('login');
  }, []);
  const handleLogout = useCallback(() => {
    setNotice(null);
    setScreen('login');
  }, []);

  return (
    <div className="shell-layout">
      <aside className="shell-panel">
        <header className="shell-brand">
          <a className="shell-wordmark" href="/" aria-label="TIMNORA beranda">TIMNORA</a>
          <p>Platform untuk memantau agen AI di kantor virtual.</p>
        </header>
        {screen === 'login' ? (
          <LoginScreen
            notice={notice}
            onAuthenticated={handleAuthenticated}
          />
        ) : (
          <OfficePicker
            onLogout={handleLogout}
            onSessionExpired={handleSessionExpired}
          />
        )}
      </aside>
      <p className="shell-preview-label">Pratinjau demo</p>
    </div>
  );
}
