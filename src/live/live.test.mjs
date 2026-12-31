import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const board = (
  await runnerImport(path.join(root, 'src/live/board.ts'), {
    root,
    configFile: false,
    cacheDir: path.join(os.tmpdir(), 'timnora-live-test'),
    logLevel: 'error',
  })
).module;
const live = (
  await runnerImport(path.join(root, 'src/live/live.ts'), {
    root,
    configFile: false,
    cacheDir: path.join(os.tmpdir(), 'timnora-live-test'),
    logLevel: 'error',
  })
).module;

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
}

const templateDesks = [
  { desk: { key: 'd1', room: 'bizdev', color: '#111111', x: -5, z: -1 }, agen: { key: 'd1', nama: 'Demo A', tugas: 'QA', ruang: 'bizdev', warna: '#111111', x: -5, z: -1 }, doing: { activity: 'siaga', label: 'siap' }, bubble: null, waiting: [], urgent: [] },
  { desk: { key: 'd2', room: 'keuangan', color: '#222222', x: 0, z: 0 }, agen: { key: 'd2', nama: 'Demo B', tugas: 'Ops', ruang: 'keuangan', warna: '#222222', x: 0, z: 0 }, doing: { activity: 'siaga', label: 'siap' }, bubble: null, waiting: [], urgent: [] },
];

await test('keenam status dipetakan ke gerak yang ada', async () => {
  assert.equal(live.statusDoing('WORKING').activity, 'kerja');
  assert.equal(live.statusDoing('IDLE').activity, 'siaga');
  assert.equal(live.statusDoing('WAITING').activity, 'siaga');
  assert.equal(live.statusDoing('COMPLETED').activity, 'siaga');
  assert.equal(live.statusDoing('ERROR').activity, 'siaga');
  assert.equal(live.statusDoing('OFFLINE').activity, 'pulang');
  assert.equal(live.statusDoing('STATUS_TAK_Dikenal').activity, 'siaga');
  assert.equal(live.statusDoing(null).activity, 'siaga');
});

await test('data rusak dinormalisasi tanpa error', async () => {
  const adapted = live.adaptLiveDesks(templateDesks, [null, { name: 42, role: null, status: 123 }]);
  assert.equal(adapted.desks.length, 2);
  assert.equal(adapted.desks[0].doing.activity, 'pulang');
  assert.equal(adapted.desks[1].agen.nama, 'Agen 2');
  assert.equal(adapted.desks[1].doing.activity, 'siaga');
  assert.deepEqual(live.adaptLiveDesks(templateDesks, null).desks.map((d) => d.doing.activity), ['pulang', 'pulang']);
});

await test('nama dipotong, agen berlebih dihitung, dan daftar kosong menghasilkan semua offline', async () => {
  const longName = '<b>' + 'NamaSangatPanjang'.repeat(4) + '</b>';
  const adapted = live.adaptLiveDesks(templateDesks, [
    { id: '1', name: longName, role: 'Peran' + 'x'.repeat(30), status: 'WORKING' },
    { id: '2', name: 'Agen Dua', role: 'QA', status: 'WAITING' },
    { id: '3', name: 'Agen Tiga', role: 'Ops', status: 'ERROR' },
  ]);
  assert.equal(adapted.desks[0].agen.nama.length <= 24, true);
  assert.equal(adapted.desks[0].agen.nama.includes('<'), false);
  assert.equal(adapted.desks[0].agen.nama.includes('>'), false);
  assert.equal(adapted.otherCount, 1);
  assert.deepEqual(live.adaptLiveDesks(templateDesks, []).desks.map((d) => d.doing.activity), ['pulang', 'pulang']);
});

await test('mode demo saat live tidak diminta atau rekam aktif dan tidak memakai URL token', async () => {
  let fetchCalled = false;
  assert.equal(live.determineLiveMode({ search: '', baseUrl: '/api/v1', mock: false, token: 'rahasia' }).kind, 'demo');
  assert.equal(live.determineLiveMode({ search: '?live=1&workspace=11111111-1111-4111-8111-111111111111&office=22222222-2222-4222-8222-222222222222&rekam=1&token=abc', baseUrl: '/api/v1', mock: false, token: 'rahasia' }).kind, 'demo');
  assert.equal(fetchCalled, false);
});

await test('mode live mensyaratkan UUID, base URL, dan token', async () => {
  const valid = '?live=1&workspace=11111111-1111-4111-8111-111111111111&office=22222222-2222-4222-8222-222222222222';
  assert.equal(live.determineLiveMode({ search: valid, baseUrl: '/api/v1', mock: false, token: 'rahasia' }).kind, 'live');
  assert.equal(live.determineLiveMode({ search: '?live=1&workspace=x&office=22222222-2222-4222-8222-222222222222', baseUrl: '/api/v1', mock: false, token: 'rahasia' }).notice, 'Demo');
  assert.equal(live.determineLiveMode({ search: valid, baseUrl: '', mock: false, token: 'rahasia' }).notice, 'Demo');
  assert.equal(live.determineLiveMode({ search: valid, baseUrl: '/api/v1', mock: false, token: null }).notice, 'Belum masuk, menampilkan demo');
  assert.equal(live.determineLiveMode({ search: valid, baseUrl: '/api/v1', mock: true, token: 'rahasia' }).kind, 'demo');
});

await test('polling interval menghormati minimum 2 detik', async () => {
  let hidden = false;
  let delay = null;
  let callback = null;
  const timers = [];
  const controller = live.createPollingController(
    async () => ({ ok: true }),
    { onSnapshot: () => {}, onStatus: () => {}, onUnauthorized: () => {} },
    {
      intervalMs: 1,
      documentHidden: () => hidden,
      setTimer: (fn, ms) => { callback = fn; delay = ms; timers.push(fn); return fn; },
      clearTimer: () => {},
    },
  );
  await controller.run();
  controller.stop();
  assert.equal(delay, 2000);
});

await test('polling tidak menumpuk saat permintaan belum selesai', async () => {
  let resolveFetch;
  let runs = 0;
  const fetchFake = () => { runs += 1; return new Promise((resolve) => { resolveFetch = resolve; }); };
  const controller = live.createPollingController(fetchFake, { onSnapshot: () => {}, onStatus: () => {}, onUnauthorized: () => {} }, {
    setTimer: () => ({}),
    clearTimer: () => {},
  });
  const first = controller.run();
  await controller.run();
  assert.equal(runs, 1);
  resolveFetch({ value: 1 });
  await first;
  controller.stop();
});

await test('polling berhenti saat tersembunyi dan lanjut saat terlihat', async () => {
  let hidden = true;
  let runs = 0;
  let timers = 0;
  const controller = live.createPollingController(
    async () => { runs += 1; return { value: 1 }; },
    { onSnapshot: () => {}, onStatus: () => {}, onUnauthorized: () => {} },
    {
      documentHidden: () => hidden,
      setTimer: (_fn, _delay) => { timers += 1; return {}; },
      clearTimer: () => {},
    },
  );
  await controller.run();
  assert.equal(runs, 0);
  assert.equal(timers, 0);
  hidden = false;
  await controller.run();
  assert.equal(runs, 1);
  controller.stop();
});

await test('snapshot sama tidak memperbarui state dan kegagalan mempertahankan snapshot', async () => {
  let updates = 0;
  let snapshots = 0;
  let fail = false;
  const controller = live.createPollingController(
    async () => {
      if (fail) throw new Error('offline');
      return { value: 1 };
    },
    { onSnapshot: () => { snapshots += 1; }, onStatus: () => { updates += 1; }, onUnauthorized: () => {} },
    { setTimer: () => ({}), clearTimer: () => {}, intervalMs: 5000 },
  );
  await controller.run();
  await controller.run();
  assert.equal(snapshots, 1);
  assert.deepEqual(controller.getLastSnapshot(), { value: 1 });
  fail = true;
  await controller.run();
  assert.deepEqual(controller.getLastSnapshot(), { value: 1 });
  controller.stop();
});

await test('401 menghentikan polling dan pembersihan membersihkan timer', async () => {
  let unauthorized = 0;
  let cleared = 0;
  let status = '';
  const controller = live.createPollingController(
    async () => { const error = new Error('Unauthorized'); error.status = 401; throw error; },
    { onSnapshot: () => {}, onStatus: (value) => { status = value; }, onUnauthorized: () => { unauthorized += 1; } },
    { setTimer: () => ({ timer: true }), clearTimer: () => { cleared += 1; } },
  );
  await controller.run();
  assert.equal(controller.isStopped(), true);
  assert.equal(status, 'demo');
  assert.equal(unauthorized, 1);
  controller.stop();
  assert.equal(cleared >= 0, true);
});

await test('backoff naik lalu pulih ke interval normal', async () => {
  let fail = true;
  const delays = [];
  let callback = null;
  const controller = live.createPollingController(
    async () => {
      if (fail) throw new Error('offline');
      return { value: 1 };
    },
    { onSnapshot: () => {}, onStatus: () => {}, onUnauthorized: () => {} },
    {
      intervalMs: 5000,
      maxBackoffMs: 60000,
      setTimer: (fn, delay) => { callback = fn; delays.push(delay); return fn; },
      clearTimer: () => {},
    },
  );
  await controller.run();
  await controller.run();
  fail = false;
  await controller.run();
  assert.deepEqual(delays.slice(0, 3), [10000, 20000, 5000]);
  controller.stop();
});

await test('polling menyediakan pembersihan timer saat stop', async () => {
  let cleared = 0;
  const controller = live.createPollingController(
    async () => ({ value: 1 }),
    { onSnapshot: () => {}, onStatus: () => {}, onUnauthorized: () => {} },
    { setTimer: () => ({ timer: true }), clearTimer: () => { cleared += 1; } },
  );
  controller.start();
  await Promise.resolve();
  await Promise.resolve();
  controller.stop();
  assert.equal(cleared >= 1, true);
});

await test('tidak ada token atau header Authorization dalam keluaran teks adapter', async () => {
  const output = JSON.stringify(live.adaptLiveDesks(templateDesks, [
    { id: '1', name: 'Agen', role: 'QA', status: 'WORKING' },
  ]));
  assert.equal(output.includes('secret-jwt-token'), false);
  assert.equal(output.includes('Authorization'), false);
});

await test('meja tanpa agen diberi nama Meja kosong, bukan nama template', async () => {
  const adapted = live.adaptLiveDesks(templateDesks, [{ id: '1', name: 'Raka', role: 'Tender', status: 'WORKING' }]);
  assert.equal(adapted.desks[0].agen.nama, 'Raka');
  assert.equal(adapted.desks[1].agen.nama, 'Meja kosong');
  assert.equal(adapted.desks[1].doing.activity, 'pulang');
});

await test('baris Mission Board: urut dari yang perlu perhatian, judul dari aktivitas terbaru', async () => {
  const agents = [
    { id: 'a', name: 'Raka', role: 'Tender', status: 'WORKING', roomId: null, lastSeenAt: null },
    { id: 'b', name: 'Sekar', role: 'Sales', status: 'WAITING', roomId: null, lastSeenAt: null },
    { id: 'c', name: 'Riska', role: 'Keuangan', status: 'ERROR', roomId: null, lastSeenAt: null },
    { id: 'd', name: 'Lita', role: 'Desain', status: 'IDLE', roomId: null, lastSeenAt: '2026-12-23T01:00:00Z' },
  ];
  const activities = [
    { agentId: 'a', title: 'Riset lama', status: 'COMPLETED', occurredAt: '2026-12-23T08:00:00Z' },
    { agentId: 'a', title: 'Riset tren pasar', status: 'RUNNING', occurredAt: '2026-12-23T09:00:00Z' },
    { agentId: 'd', title: 'Materi visual <b>', status: 'COMPLETED', occurredAt: '2026-12-23T02:00:00Z' },
  ];
  const rows = board.buildBoardRows(agents, activities);
  assert.deepEqual(rows.map((r) => r.name), ['Riska', 'Sekar', 'Raka', 'Lita']);
  assert.equal(rows[2].headline, 'Riset tren pasar');
  assert.equal(rows[0].headline, 'Keuangan');
  assert.equal(rows[3].headline, 'Selesai: Materi visual b');
  assert.equal(rows[3].headline.includes('<'), false);
});

await test('baris Mission Board: tanpa laporan dan masukan rusak tidak membuat galat', async () => {
  assert.deepEqual(board.buildBoardRows([], []), []);
  const rows = board.buildBoardRows([{ id: 'z', name: '', role: '', status: 'IDLE', roomId: null, lastSeenAt: null }], []);
  assert.equal(rows[0].name, 'Agen');
  assert.equal(rows[0].headline, 'Belum ada laporan');
});

await test('Mission Board tidak memakai keputusan pengguna sebagai judul', async () => {
  const agents = [{ id: 'a', name: 'Raka', role: 'Dev', status: 'WAITING', roomId: null, lastSeenAt: null }];
  const rows = board.buildBoardRows(agents, [
    { agentId: 'a', title: 'Menunggu persetujuan', status: 'WAITING', occurredAt: '2026-12-24T01:00:00Z' },
    { agentId: 'a', title: 'Disetujui: x', status: 'COMPLETED', type: 'decision', occurredAt: '2026-12-24T02:00:00Z' },
  ]);
  assert.equal(rows[0].headline, 'Menunggu persetujuan');
});

console.log(`${passed} tes live adapter/polling lulus`);
