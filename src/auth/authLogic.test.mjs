import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const cacheDir = path.join(os.tmpdir(), 'timnora-auth-test');

const authLogic = (
  await runnerImport(path.join(root, 'src/auth/authLogic.ts'), {
    root,
    configFile: false,
    cacheDir,
    logLevel: 'error',
  })
).module;

const apiHttp = (
  await runnerImport(path.join(root, 'src/api/http.ts'), {
    root,
    configFile: false,
    cacheDir,
    logLevel: 'error',
  })
).module;

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
}

test('kata sandi di bawah 10 karakter ditolak saat daftar', () => {
  const err = authLogic.validateRegisterInput('Budi', 'budi@example.com', '123456789');
  assert.equal(err, 'Kata sandi minimal 10 karakter.');
});

test('nama dan email kosong ditolak', () => {
  assert.equal(authLogic.validateRegisterInput('   ', 'budi@example.com', '1234567890'), 'Nama wajib diisi.');
  assert.equal(authLogic.validateRegisterInput('Budi', '  ', '1234567890'), 'Email wajib diisi.');
  assert.equal(authLogic.validateLoginInput('', 'rahasia'), 'Email wajib diisi.');
  assert.equal(authLogic.validateLoginInput('budi@example.com', ''), 'Kata sandi wajib diisi.');
});

test('nama workspace kosong atau terlalu panjang ditolak', () => {
  assert.equal(authLogic.validateWorkspaceName('  '), 'Nama workspace wajib diisi.');
  assert.equal(authLogic.validateWorkspaceName('a'.repeat(101)), 'Nama workspace maksimal 100 karakter.');
  assert.equal(authLogic.validateWorkspaceName('Tim Alpha'), null);
});

test('401 dipetakan ke pesan yang tidak membedakan email atau kata sandi', () => {
  const msg = authLogic.mapAuthError(new apiHttp.ApiError(401, 'Invalid password', 'UNAUTHORIZED'));
  assert.equal(msg, 'Email atau kata sandi salah.');
  assert.ok(!msg.includes('Invalid password'));
});

test('409, 400, dan error jaringan dipetakan ke pesan ramah tanpa detail teknis', () => {
  const msg409 = authLogic.mapAuthError(new apiHttp.ApiError(409, 'Unique constraint failed on email'));
  assert.equal(msg409, 'Email sudah terdaftar.');
  assert.ok(!msg409.includes('Unique constraint'));

  const msg400 = authLogic.mapAuthError(new apiHttp.ApiError(400, 'ValidationPipe error'));
  assert.equal(msg400, 'Data tidak valid. Periksa kembali isian Anda.');
  assert.ok(!msg400.includes('ValidationPipe'));

  const msgNet = authLogic.mapAuthError(new apiHttp.NetworkUnavailableError('ECONNREFUSED 127.0.0.1:3000'));
  assert.equal(msgNet, 'Server tidak dapat dihubungi.');
  assert.ok(!msgNet.includes('ECONNREFUSED'));

  const msgApiNet = authLogic.mapAuthError(new apiHttp.ApiError(0, 'timeout 8000ms', 'NETWORK_UNAVAILABLE'));
  assert.equal(msgApiNet, 'Server tidak dapat dihubungi.');
  assert.ok(!msgApiNet.includes('8000ms'));
});

test('timeout dipetakan ke pesan "server lambat", berbeda dari "tidak dapat dihubungi"', () => {
  const msgSlow = authLogic.mapAuthError(
    new apiHttp.NetworkUnavailableError('Permintaan ke server timeout setelah 30000ms', true),
  );
  assert.equal(msgSlow, 'Server lambat merespons, coba lagi.');
  assert.ok(!msgSlow.includes('30000'));

  const msgSlowApi = authLogic.mapAuthError(
    new apiHttp.ApiError(0, 'timeout setelah 30000ms', 'REQUEST_TIMEOUT'),
  );
  assert.equal(msgSlowApi, 'Server lambat merespons, coba lagi.');

  const msgNet = authLogic.mapAuthError(new apiHttp.NetworkUnavailableError('ECONNREFUSED'));
  assert.equal(msgNet, 'Server tidak dapat dihubungi.');
});

test('isAuthMockActive mendeteksi mode mock dari VITE_API_BASE_URL dan ?mock=1', () => {
  globalThis.window = { location: { search: '' } };
  process.env.VITE_API_BASE_URL = '';
  assert.equal(authLogic.isAuthMockActive(), true);

  process.env.VITE_API_BASE_URL = '/api/v1';
  assert.equal(authLogic.isAuthMockActive(), false);

  globalThis.window = { location: { search: '?mock=1' } };
  assert.equal(authLogic.isAuthMockActive(), true);
});

console.log(`${passed} tes auth lulus`);
