import { useCallback, useEffect, useRef, useState } from 'react';
import type { AgentConnectionDto, AgentDto } from '../../../contracts/domain';
import {
  createConnection,
  deleteConnection,
  getApiBaseUrl,
  listConnections,
  revokeConnection,
  rotateConnection,
} from '../../api';
import Modal from './Modal';
import { formatLastSeen, mapManageError, webhookUrl } from './agentView';

export default function ConnectionsModal({
  workspaceId,
  agent,
  onClose,
}: {
  workspaceId: string;
  agent: AgentDto;
  onClose: () => void;
}) {
  const [connections, setConnections] = useState<AgentConnectionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [name, setName] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  // Token hanya disimpan di memori komponen ini dan hilang saat ditutup.
  const [newToken, setNewToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const busyRef = useRef(false);

  const load = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const result = await listConnections(workspaceId, agent.id);
      setConnections(result.data);
    } catch (error) {
      setErrorMsg(mapManageError(error));
    } finally {
      setLoading(false);
    }
  }, [workspaceId, agent.id]);

  useEffect(() => {
    void load();
  }, [load]);

  const create = async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setErrorMsg(null);
    try {
      const trimmed = name.trim();
      const result = await createConnection(workspaceId, agent.id, trimmed ? { name: trimmed } : {});
      setNewToken(result.data.token);
      setCopied(false);
      setName('');
      await load();
    } catch (error) {
      setErrorMsg(mapManageError(error));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const revoke = async (connection: AgentConnectionDto) => {
    if (busyRef.current) return;
    if (!window.confirm(`Cabut koneksi "${connection.name}"? Agen tidak bisa lagi mengirim laporan dengan token ini.`)) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setErrorMsg(null);
    try {
      await revokeConnection(workspaceId, agent.id, connection.id);
      await load();
    } catch (error) {
      setErrorMsg(mapManageError(error));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const rotate = async (connection: AgentConnectionDto) => {
    if (busyRef.current) return;
    if (
      !window.confirm(
        `Buat token baru untuk "${connection.name}"? Token lama langsung tidak berlaku, jadi agen harus memakai token baru.`,
      )
    ) {
      return;
    }
    busyRef.current = true;
    setBusy(true);
    setErrorMsg(null);
    try {
      const result = await rotateConnection(workspaceId, agent.id, connection.id);
      setNewToken(result.data.token);
      setCopied(false);
      await load();
    } catch (error) {
      setErrorMsg(mapManageError(error));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const remove = async (connection: AgentConnectionDto) => {
    if (busyRef.current) return;
    if (!window.confirm(`Hapus koneksi "${connection.name}" dari daftar? Tidak bisa dikembalikan.`)) return;
    busyRef.current = true;
    setBusy(true);
    setErrorMsg(null);
    try {
      await deleteConnection(workspaceId, agent.id, connection.id);
      await load();
    } catch (error) {
      setErrorMsg(mapManageError(error));
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const copyToken = async () => {
    if (!newToken) return;
    try {
      await navigator.clipboard.writeText(newToken);
      setCopied(true);
    } catch {
      setCopied(false);
      setErrorMsg('Tidak bisa menyalin otomatis. Pilih token lalu salin dengan Ctrl+C.');
    }
  };

  const endpoint = webhookUrl(getApiBaseUrl(), window.location.origin);

  return (
    <Modal title={`Koneksi ${agent.name}`} onClose={onClose} wide>
      <div className="dash-conn">
        <p className="dash-muted">
          Koneksi itu seperti kunci masuk. Token lama tidak bisa dilihat lagi; kalau hilang, klik Token baru. Agen AI Anda memakai kunci ini (disebut token) untuk melapor ke TIMNORA dan mengambil keputusan dari Anda. Tanpa koneksi, agen tidak bisa terhubung. Simpan token seperti password dan jangan dibagikan.
        </p>

        {newToken && (
          <div className="dash-token" role="status">
            <strong>Token koneksi baru</strong>
            <p>Salin dan simpan sekarang. Token ini hanya tampil sekali dan tidak bisa dilihat lagi.</p>
            <code className="dash-token-value">{newToken}</code>
            <div className="dash-token-actions">
              <button type="button" className="dash-btn dash-btn-primary" onClick={() => void copyToken()}>
                {copied ? 'Tersalin ✓' : 'Salin token'}
              </button>
              <button type="button" className="dash-btn dash-btn-ghost" onClick={() => setNewToken(null)}>
                Saya sudah menyimpannya
              </button>
            </div>
            <div className="dash-usage">
              <span>Cara memakai: kirim laporan dengan metode POST ke</span>
              <code>{endpoint}</code>
              <span>dengan header</span>
              <code>Authorization: Bearer (token di atas)</code>
            </div>
          </div>
        )}

        <div className="dash-conn-create">
          <div className="dash-field">
            <label htmlFor="conn-name">Nama koneksi (opsional)</label>
            <input
              id="conn-name"
              type="text"
              maxLength={100}
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="Contoh: Server kantor"
              disabled={busy}
            />
          </div>
          <button type="button" className="dash-btn dash-btn-primary" onClick={() => void create()} disabled={busy}>
            {busy ? 'Memproses…' : 'Buat koneksi'}
          </button>
        </div>

        {errorMsg && <p className="dash-error" role="alert">{errorMsg}</p>}

        <h3 className="dash-subtitle">Daftar koneksi</h3>
        {loading && <p className="dash-muted">Memuat koneksi…</p>}
        {!loading && connections.length === 0 && !errorMsg && (
          <p className="dash-empty-line">Belum ada koneksi untuk agen ini.</p>
        )}
        {connections.length > 0 && (
          <ul className="dash-conn-list">
            {connections.map((connection) => (
              <li key={connection.id}>
                <div>
                  <b>{connection.name}</b>
                  <small>
                    {connection.tokenPrefix}… · {connection.lastConnectedAt ? formatLastSeen(connection.lastConnectedAt).replace('Aktif', 'Terakhir terhubung') : 'Belum pernah terhubung'}
                  </small>
                </div>
                <span className={`dash-chip dash-chip-${connection.status === 'ACTIVE' ? 'done' : 'off'}`}>
                  {connection.status === 'ACTIVE' ? 'Aktif' : 'Dicabut'}
                </span>
                <div className="dash-conn-actions">
                  {connection.status === 'ACTIVE' && (
                    <>
                      <button type="button" className="dash-btn dash-btn-soft" onClick={() => void rotate(connection)} disabled={busy}>
                        Token baru
                      </button>
                      <button type="button" className="dash-btn dash-btn-danger-ghost" onClick={() => void revoke(connection)} disabled={busy}>
                        Cabut
                      </button>
                    </>
                  )}
                  <button type="button" className="dash-btn dash-btn-ghost" onClick={() => void remove(connection)} disabled={busy}>
                    Hapus
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  );
}
