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

console.log(`${passed} tes pemilihan layar lulus`);
