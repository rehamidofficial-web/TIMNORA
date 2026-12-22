import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runnerImport } from 'vite';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const api = (
  await runnerImport(path.join(root, 'src/api/index.ts'), {
    root,
    configFile: false,
    cacheDir: path.join(os.tmpdir(), 'timnora-api-test'),
    logLevel: 'error',
  })
).module;

let passed = 0;
async function test(name, fn) {
  await fn();
  passed += 1;
}

function setMockLocation(search) {
  globalThis.window = { location: { search } };
}

function setEnvBaseUrl(url) {
  process.env.VITE_API_BASE_URL = url;
}

// 1. Mode mock aktif kalau VITE_API_BASE_URL kosong
await test('mode mock aktif saat VITE_API_BASE_URL kosong', async () => {
  setMockLocation('');
  setEnvBaseUrl('');
  api.resetMockStore();
  assert.equal(api.isMockMode(), true);
  const res = await api.listWorkspaces();
  assert.equal(res.source, 'mock');
  assert.ok(res.data.length >= 1);
});

// 2. Mode mock aktif kalau ?mock=1
await test('mode mock aktif saat ?mock=1 meski VITE_API_BASE_URL diisi', async () => {
  setEnvBaseUrl('http://localhost:3000/api/v1');
  setMockLocation('?jam=08.00&mock=1');
  assert.equal(api.isMockMode(), true);
  const res = await api.listWorkspaces();
  assert.equal(res.source, 'mock');
});

// 3. Header Authorization dikirim hanya saat token ada
await test('header Authorization dikirim hanya saat token ada', async () => {
  setMockLocation('');
  setEnvBaseUrl('http://localhost:3000/api/v1');
  api.clearToken();

  let capturedHeaders = null;
  const fakeFetch = async (_url, init) => {
    capturedHeaders = init.headers;
    return new Response(JSON.stringify([]), { status: 200 });
  };

  await api.listWorkspaces({ fetchImpl: fakeFetch });
  assert.equal(capturedHeaders.Authorization, undefined);

  api.setToken('secret-jwt-token');
  await api.listWorkspaces({ fetchImpl: fakeFetch });
  assert.equal(capturedHeaders.Authorization, 'Bearer secret-jwt-token');
  api.clearToken();
});

// 4. ApiError berisi status dan pesan dari respons server, dan 4xx tidak fallback ke mock
await test('ApiError berisi status & pesan server dan 4xx tidak fallback', async () => {
  setMockLocation('');
  setEnvBaseUrl('http://localhost:3000/api/v1');

  const fakeFetch = async () =>
    new Response(JSON.stringify({ message: 'Workspace tidak ditemukan', code: 'NOT_FOUND' }), {
      status: 404,
    });

  await assert.rejects(
    () => api.getWorkspace('10000000-0000-4000-8000-000000000001', { fetchImpl: fakeFetch }),
    (err) => {
      assert.ok(err instanceof api.ApiError);
      assert.equal(err.status, 404);
      assert.equal(err.message, 'Workspace tidak ditemukan');
      return true;
    },
  );
});

// 5. 401 menghapus token, memanggil onUnauthorized, dan tidak membocorkan token
await test('401 menghapus token dan memanggil callback onUnauthorized', async () => {
  setMockLocation('');
  setEnvBaseUrl('http://localhost:3000/api/v1');
  api.setToken('rahasia-token-123');

  let called = false;
  api.onUnauthorized(() => {
    called = true;
  });

  const fakeFetch = async () =>
    new Response(JSON.stringify({ message: 'Unauthorized' }), { status: 401 });

  await assert.rejects(
    () => api.me({ fetchImpl: fakeFetch }),
    (err) => {
      assert.ok(err instanceof api.ApiError);
      assert.equal(err.status, 401);
      assert.equal(err.message.includes('rahasia-token-123'), false);
      return true;
    },
  );

  assert.equal(called, true);
  assert.equal(api.getToken(), null);
  api.onUnauthorized(null);
});

// 6. Baca jatuh ke mock saat jaringan gagal dengan source "mock"
await test('operasi baca fallback ke mock saat jaringan gagal', async () => {
  setMockLocation('');
  setEnvBaseUrl('http://localhost:3000/api/v1');
  api.resetMockStore();

  const failingFetch = async () => {
    throw new TypeError('Failed to fetch');
  };

  const res = await api.listWorkspaces({ fetchImpl: failingFetch });
  assert.equal(res.source, 'mock');
  assert.ok(res.data.length >= 1);
});

// 7. Tulis TIDAK jatuh ke mock saat jaringan gagal
await test('operasi tulis tidak fallback ke mock saat jaringan gagal', async () => {
  setMockLocation('');
  setEnvBaseUrl('http://localhost:3000/api/v1');

  const failingFetch = async () => {
    throw new TypeError('Failed to fetch');
  };

  await assert.rejects(
    () => api.createWorkspace({ name: 'Baru' }, { fetchImpl: failingFetch }),
    (err) => {
      assert.ok(err instanceof api.ApiError);
      assert.equal(err.code, 'NETWORK_UNAVAILABLE');
      return true;
    },
  );
});

// 8. Timeout menghasilkan error yang jelas pada operasi tulis
await test('timeout menghasilkan error yang jelas', async () => {
  setMockLocation('');
  setEnvBaseUrl('http://localhost:3000/api/v1');

  const slowFetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
      });
    });

  await assert.rejects(
    () => api.createWorkspace({ name: 'Lambat' }, { fetchImpl: slowFetch, timeoutMs: 20 }),
    (err) => {
      assert.ok(err instanceof api.ApiError);
      assert.match(err.message, /timeout/i);
      return true;
    },
  );
});

// 8b. Timeout dibedakan dari gagal jaringan lewat kode REQUEST_TIMEOUT
await test('timeout memakai kode REQUEST_TIMEOUT, jaringan gagal tetap NETWORK_UNAVAILABLE', async () => {
  setMockLocation('');
  setEnvBaseUrl('http://localhost:3000/api/v1');

  const slowFetch = (_url, init) =>
    new Promise((_resolve, reject) => {
      init.signal.addEventListener('abort', () => {
        const err = new Error('Aborted');
        err.name = 'AbortError';
        reject(err);
      });
    });

  await assert.rejects(
    () => api.createWorkspace({ name: 'Lambat' }, { fetchImpl: slowFetch, timeoutMs: 20 }),
    (err) => {
      assert.equal(err.code, 'REQUEST_TIMEOUT');
      return true;
    },
  );

  const failingFetch = async () => {
    throw new TypeError('Failed to fetch');
  };
  await assert.rejects(
    () => api.createWorkspace({ name: 'Putus' }, { fetchImpl: failingFetch }),
    (err) => {
      assert.equal(err.code, 'NETWORK_UNAVAILABLE');
      return true;
    },
  );
});

// 8c. Masuk dan daftar menunggu 30 detik; permintaan lain tetap 8 detik
await test('masuk dan daftar memakai batas waktu 30 detik, permintaan lain 8 detik', async () => {
  setMockLocation('');
  setEnvBaseUrl('http://localhost:3000/api/v1');
  api.clearToken();

  const okFetch = async (url) => {
    const isLogin = String(url).endsWith('/auth/login');
    const body = isLogin ? { accessToken: 'token-uji' } : [];
    return new Response(JSON.stringify(body), { status: isLogin ? 200 : 201 });
  };

  const realSetTimeout = globalThis.setTimeout;
  const delays = [];
  globalThis.setTimeout = (fn, ms, ...rest) => {
    delays.push(ms);
    return realSetTimeout(fn, ms, ...rest);
  };
  try {
    await api.login({ email: 'a@example.test', password: 'rahasia-uji' }, { fetchImpl: okFetch });
    await api.register(
      { name: 'Uji', email: 'a@example.test', password: 'rahasia-uji-1' },
      { fetchImpl: okFetch },
    );
    await api.listWorkspaces({ fetchImpl: okFetch });
  } finally {
    globalThis.setTimeout = realSetTimeout;
    api.clearToken();
  }
  assert.deepEqual(delays.slice(0, 3), [30000, 30000, 8000]);
});

// 9. Operasi mock mengubah data di memori saja
await test('operasi mock mengubah data di memori', async () => {
  setMockLocation('?mock=1');
  api.resetMockStore();
  const before = await api.listWorkspaces();
  const created = await api.createWorkspace({ name: 'Workspace Memori' });
  assert.equal(created.source, 'mock');
  const after = await api.listWorkspaces();
  assert.equal(after.data.length, before.data.length + 1);
  api.resetMockStore();
});

console.log(`${passed} tes API client lulus`);
