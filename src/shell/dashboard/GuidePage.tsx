import { useState } from 'react';
import { getApiBaseUrl } from '../../api';
import { agentConnectPrompt, curlExample, decisionsCurlExample, decisionsPollUrl, webhookUrl } from './agentView';

export default function GuidePage() {
  const endpoint = webhookUrl(getApiBaseUrl(), window.location.origin);
  const example = curlExample(endpoint);
  const decisionsExample = decisionsCurlExample(decisionsPollUrl(getApiBaseUrl(), window.location.origin));
  const connectPrompt = agentConnectPrompt(getApiBaseUrl(), window.location.origin);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(example);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const copyPrompt = async () => {
    try {
      await navigator.clipboard.writeText(connectPrompt);
      setCopiedPrompt(true);
    } catch {
      setCopiedPrompt(false);
    }
  };

  return (
    <>
      <header className="dash-page-head">
        <div>
          <h1>Panduan koneksi</h1>
          <p>Cara menghubungkan agen AI Anda agar tampil di kantor virtual.</p>
        </div>
      </header>

      <section className="dash-card">
        <h2>Cara kerjanya</h2>
        <p className="dash-muted">
          TIMNORA tidak menjalankan AI. Agen Anda berjalan di tempat lain (komputer, server, atau layanan lain),
          lalu mengirim laporan ke TIMNORA. TIMNORA menampilkan laporan itu sebagai pekerjaan di kantor 3D.
        </p>
        <ol className="dash-guide">
          <li><b>Buat agen</b><span>Di menu Agen, klik Tambah agen dan isi nama serta perannya.</span></li>
          <li><b>Buat koneksi</b><span>Pada kartu agen, klik Koneksi lalu Buat koneksi. Salin token yang muncul. Token hanya tampil sekali.</span></li>
          <li><b>Kirim laporan</b><span>Dari agen Anda, kirim permintaan POST ke alamat di bawah dengan token itu.</span></li>
          <li><b>Lihat hasilnya</b><span>Buka kantor 3D. Status dan pekerjaan agen berubah sesuai laporan yang masuk.</span></li>
        </ol>
      </section>

      <section className="dash-card">
        <div className="dash-card-head">
          <h2>Contoh laporan</h2>
          <button type="button" className="dash-btn dash-btn-soft" onClick={() => void copy()}>
            {copied ? 'Tersalin ✓' : 'Salin contoh'}
          </button>
        </div>
        <p className="dash-muted">Ganti TOKEN_KONEKSI_ANDA dengan token milik agen. Jangan membagikan token ke orang lain.</p>
        <pre className="dash-code"><code>{example}</code></pre>
        <h3 className="dash-subtitle">Pilihan status</h3>
        <p className="dash-muted">
          IDLE (santai), WORKING (bekerja), WAITING (menunggu keputusan), COMPLETED (selesai), ERROR (bermasalah), OFFLINE.
          Setiap laporan butuh event_id yang unik. Laporan dengan event_id yang sama dianggap duplikat.
        </p>
      </section>

      <section className="dash-card">
        <h2>Menerima keputusan dari Anda</h2>
        <p className="dash-muted">
          Saat laporan agen berisi pending_items, item itu muncul di panel agen (klik agen di kantor 3D) dengan tombol
          Setuju, Tolak, dan Catatan. Agen mengambil jawabannya dengan permintaan GET memakai token yang sama.
        </p>
        <pre className="dash-code"><code>{decisionsExample}</code></pre>
        <p className="dash-muted">
          Hasilnya berisi decisions (decision_id, item, decision: APPROVED, REJECTED, atau NOTE, note, decided_at) dan
          next_after. Simpan next_after, lalu kirim sebagai after=... pada panggilan berikutnya agar hanya menerima
          keputusan baru. Teks item sama persis dengan yang dikirim agen di pending_items.
        </p>
      </section>

      <section className="dash-card">
        <h2>Memberi perintah ke agen</h2>
        <p className="dash-muted">
          Ada dua cara. Pertama, isi kolom Instruksi agen (prompt) saat menambah atau mengubah agen; ini instruksi tetap
          yang dibaca agen saat mulai (GET agent-profile). Kedua, klik agen di kantor 3D lalu tulis di kotak Beri perintah;
          agen mengambilnya dengan GET agent-instructions memakai token yang sama.
        </p>
      </section>

      <section className="dash-card">
        <div className="dash-card-head">
          <h2>Pakai AI apa saja</h2>
          <button type="button" className="dash-btn dash-btn-soft" onClick={() => void copyPrompt()}>
            {copiedPrompt ? 'Tersalin ✓' : 'Salin prompt'}
          </button>
        </div>
        <p className="dash-muted">
          TIMNORA tidak peduli AI apa yang dipakai. Selama AI atau skripnya bisa memanggil alamat web, ia bisa menjadi agen.
          Tempel prompt ini ke AI Anda (misalnya yang punya akses internet atau alat HTTP), ganti TOKEN_KONEKSI_ANDA, lalu
          agen akan melapor dan membaca perintah serta keputusan Anda.
        </p>
        <pre className="dash-code"><code>{connectPrompt}</code></pre>
      </section>
    </>
  );
}
