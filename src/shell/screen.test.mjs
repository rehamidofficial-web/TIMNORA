import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const screen = (
  await runnerImport(path.join(root, 'src/shell/screen.ts'), {
    root,
    configFile: false,
    cacheDir: path.join(os.tmpdir(), 'timnora-screen-test'),
    logLevel: 'error',
  })
).module;

const view = (
  await runnerImport(path.join(root, 'src/shell/dashboard/agentView.ts'), {
    root,
    configFile: false,
    cacheDir: path.join(os.tmpdir(), 'timnora-screen-test'),
    logLevel: 'error',
  })
).module;

const demoCfg = (
  await runnerImport(path.join(root, 'src/shell/demoConfig.ts'), {
    root,
    configFile: false,
    cacheDir: path.join(os.tmpdir(), 'timnora-screen-test'),
    logLevel: 'error',
  })
).module;

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
}

const decide = screen.decideScreen;
const shell = { shellEnabled: true, search: '', hasToken: false };

test('shell mati mempertahankan demo untuk semua parameter', () => {
  assert.equal(decide({ shellEnabled: false, search: '?live=1&demo=1', hasToken: true }), 'demo');
});

test('rekam dan demo mengutamakan tampilan demo saat shell aktif', () => {
  assert.equal(decide({ ...shell, search: '?rekam=1' }), 'demo');
  assert.equal(decide({ ...shell, search: '?rekam=1&timelapse=1&gaya=clay' }), 'demo');
  assert.equal(decide({ ...shell, search: '?demo=1', hasToken: true }), 'demo');
});

test('live memerlukan token sesi', () => {
  assert.equal(decide({ ...shell, search: '?live=1' }), 'login');
  assert.equal(decide({ ...shell, search: '?live=1', hasToken: true }), 'live');
});

test('tanpa parameter memilih kantor saat ada token dan login jika belum masuk', () => {
  assert.equal(decide({ ...shell, hasToken: false }), 'login');
  assert.equal(decide({ ...shell, hasToken: true }), 'picker');
});

test('token pada URL tidak dianggap sebagai token sesi', () => {
  assert.equal(decide({ ...shell, search: '?token=rahasia' }), 'login');
  assert.equal(decide({ ...shell, search: '?live=1&token=rahasia' }), 'login');
});

test('setelah masuk: live=1 dengan workspace dan office valid langsung ke live', () => {
  const ws = '31a456f9-8cf3-429f-b7c8-9638a9b6bcd6';
  const of = 'a00f5f81-b0f5-44da-8022-cf49359bfbb6';
  assert.equal(screen.screenAfterLogin(`?live=1&workspace=${ws}&office=${of}`), 'live');
});

test('setelah masuk: tanpa live atau id tidak valid ke pilih kantor', () => {
  const ws = '31a456f9-8cf3-429f-b7c8-9638a9b6bcd6';
  assert.equal(screen.screenAfterLogin(''), 'picker');
  assert.equal(screen.screenAfterLogin('?live=1'), 'picker');
  assert.equal(screen.screenAfterLogin(`?live=1&workspace=${ws}`), 'picker');
  assert.equal(screen.screenAfterLogin(`?live=1&workspace=abc&office=def`), 'picker');
  assert.equal(screen.screenAfterLogin(`?workspace=${ws}&office=${ws}`), 'picker');
});

test('setelah masuk: parameter demo dan rekam tidak mengarah ke live', () => {
  const id = '31a456f9-8cf3-429f-b7c8-9638a9b6bcd6';
  assert.equal(screen.screenAfterLogin(`?demo=1&live=1&workspace=${id}&office=${id}`), 'picker');
});

test('validasi form agen: nama dan peran wajib, batas panjang', () => {
  assert.equal(view.validateAgentForm({ name: ' ', role: 'x', description: '' }), 'Nama agen wajib diisi.');
  assert.equal(view.validateAgentForm({ name: 'Raka', role: '', description: '' }), 'Peran agen wajib diisi.');
  assert.ok(view.validateAgentForm({ name: 'a'.repeat(81), role: 'x', description: '' }));
  assert.ok(view.validateAgentForm({ name: 'Raka', role: 'x', description: 'a'.repeat(501) }));
  assert.equal(view.validateAgentForm({ name: 'Raka', role: 'Analis', description: '' }), null);
});

test('label dan nada status agen', () => {
  assert.equal(view.statusLabel('WORKING'), 'Bekerja');
  assert.equal(view.statusLabel('ERROR'), 'Bermasalah');
  assert.equal(view.statusLabel('ANEH'), 'Tidak diketahui');
  assert.equal(view.statusTone('WAITING'), 'wait');
  assert.equal(view.statusTone('ANEH'), 'off');
});

test('format terakhir aktif', () => {
  const now = new Date('2026-12-23T10:00:00Z');
  assert.equal(view.formatLastSeen(null, now), 'Belum pernah aktif');
  assert.equal(view.formatLastSeen('2026-12-23T09:59:30Z', now), 'Aktif baru saja');
  assert.equal(view.formatLastSeen('2026-12-23T09:50:00Z', now), 'Aktif 10 menit lalu');
  assert.equal(view.formatLastSeen('2026-12-23T07:00:00Z', now), 'Aktif 3 jam lalu');
  assert.equal(view.formatLastSeen('2026-12-20T10:00:00Z', now), 'Aktif 3 hari lalu');
});

test('inisial dan alamat webhook', () => {
  assert.equal(view.initialsOf('Raka Pratama'), 'RP');
  assert.equal(view.initialsOf('sekar'), 'S');
  assert.equal(view.initialsOf('  '), '?');
  assert.equal(view.webhookUrl('/api/v1', 'http://localhost:5173'), 'http://localhost:5173/api/v1/webhooks/agent-events');
  assert.equal(view.webhookUrl('https://api.contoh.id/api/v1/', 'http://x'), 'https://api.contoh.id/api/v1/webhooks/agent-events');
});

test('pesan galat pengelolaan', () => {
  assert.equal(view.mapManageError({ status: 403 }), 'Anda tidak punya izin untuk tindakan ini.');
  assert.equal(view.mapManageError({ status: 0, code: 'NETWORK_UNAVAILABLE' }), 'Server tidak dapat dihubungi.');
  assert.equal(view.mapManageError({ status: 0, code: 'REQUEST_TIMEOUT' }), 'Server lambat merespons, coba lagi.');
  assert.equal(view.mapManageError({ status: 400 }), 'Data tidak valid. Periksa kembali isian Anda.');
});

test('label aktivitas, waktu relatif, dan contoh curl', () => {
  assert.equal(view.activityLabel('RUNNING'), 'Berjalan');
  assert.equal(view.activityLabel('FAILED'), 'Gagal');
  assert.equal(view.activityTone('COMPLETED'), 'done');
  const now = new Date('2026-12-23T10:00:00Z');
  assert.equal(view.formatAgo('2026-12-23T09:55:00Z', now), '5 menit lalu');
  assert.equal(view.formatAgo(null, now), '-');
  const curl = view.curlExample('http://x/api/v1/webhooks/agent-events');
  assert.ok(curl.includes('Bearer TOKEN_KONEKSI_ANDA'));
  assert.ok(!curl.includes('agent_external_id'));
});

test('mergePending: setuju/tolak menutup item, catatan tidak, keputusan lama diabaikan', () => {
  const d = (item, decision, at, note = null) => ({ item, decision, note, decidedAt: at });
  const out = view.mergePending(
    ['A', 'B', 'C', 'D'],
    [
      d('A', 'APPROVED', '2026-12-24T03:00:00Z'),
      d('B', 'NOTE', '2026-12-24T03:01:00Z', 'tunggu dulu'),
      d('C', 'REJECTED', '2026-12-23T01:00:00Z'),
      d('D', 'REJECTED', '2026-12-24T03:00:00Z'),
      d('D', 'NOTE', '2026-12-24T03:05:00Z', 'ulangi'),
    ],
    '2026-12-24T02:00:00Z',
  );
  assert.deepEqual(out.map((e) => e.state), ['approved', 'open', 'open', 'rejected']);
  assert.equal(out[1].note, 'tunggu dulu');
  assert.equal(out[3].state, 'rejected');
  assert.deepEqual(view.mergePending([], [], null), []);
});

test('validateDecisionNote dan alamat pengambilan keputusan', () => {
  assert.ok(view.validateDecisionNote('   '));
  assert.equal(view.validateDecisionNote('ok'), null);
  assert.ok(view.validateDecisionNote('x'.repeat(1001)));
  assert.equal(
    view.decisionsPollUrl('/api/v1', 'http://localhost:5173'),
    'http://localhost:5173/api/v1/webhooks/agent-decisions',
  );
  assert.ok(view.decisionsCurlExample('http://x/agent-decisions').includes('Bearer TOKEN_KONEKSI_ANDA'));
});

test('agentConnectPrompt memuat semua alamat agen dan tidak membocorkan token', () => {
  const text = view.agentConnectPrompt('/api/v1', 'http://localhost:5173');
  for (const part of ['agent-events', 'agent-profile', 'agent-instructions', 'agent-decisions', 'TOKEN_KONEKSI_ANDA']) {
    assert.ok(text.includes(part), part);
  }
  assert.ok(text.includes('http://localhost:5173/api/v1/webhooks/agent-profile'));
  assert.ok(!/tmn_[A-Za-z0-9]/.test(text));
});

test('readDemoConfig butuh email, password, dan dua UUID yang benar', () => {
  const ws = '31a456f9-8cf3-429f-b7c3-9638a9b6bcd6';
  const office = 'a00f5f81-b0f5-44da-8022-cf49359bfbb6';
  assert.equal(demoCfg.readDemoConfig({}), null);
  assert.equal(
    demoCfg.readDemoConfig({ VITE_DEMO_EMAIL: 'a@b.id', VITE_DEMO_PASSWORD: 'x', VITE_DEMO_WORKSPACE_ID: 'salah', VITE_DEMO_OFFICE_ID: office }),
    null,
  );
  const cfg = demoCfg.readDemoConfig({
    VITE_DEMO_EMAIL: 'a@b.id',
    VITE_DEMO_PASSWORD: 'x',
    VITE_DEMO_WORKSPACE_ID: ws,
    VITE_DEMO_OFFICE_ID: office,
  });
  assert.ok(cfg);
  assert.equal(demoCfg.demoLiveUrl(cfg), `/?live=1&workspace=${ws}&office=${office}`);
});

console.log(`${passed} tes pemilihan layar lulus`);
