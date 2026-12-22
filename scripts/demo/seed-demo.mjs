import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const statePath = path.join(here, '.demo-state.json');
const DEMO_API_DEFAULT = 'http://localhost:3000/api/v1';

function arg(name) {
  const index = process.argv.indexOf(`--${name}`);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`);
}

function isUuid(value) {
  return typeof value === 'string'
    && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function normalizeApiUrl(value) {
  const raw = (value || DEMO_API_DEFAULT).trim().replace(/\/+$/, '');
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('Alamat API tidak valid.');
  }
  if (!hasFlag('allow-remote') && !['localhost', '127.0.0.1'].includes(parsed.hostname)) {
    throw new Error('Alamat API ditolak. Gunakan localhost/127.0.0.1 atau --allow-remote.');
  }
  return raw;
}

async function requestJson(apiUrl, route, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(`${apiUrl}${route}`, {
      ...options,
      headers: options.headers,
      signal: controller.signal,
    });
    const text = await response.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    return { status: response.status, body };
  } catch {
    throw new Error('Permintaan ke API gagal atau timeout.');
  } finally {
    clearTimeout(timer);
  }
}

function serverMessage(body) {
  const value = body?.message;
  const message = Array.isArray(value)
    ? value.map((item) => String(item)).join('; ')
    : typeof value === 'string' ? value : '';
  return message.slice(0, 300);
}

function responseError(action, result) {
  const message = serverMessage(result.body);
  return new Error(`${action} dengan kode ${result.status}.${message ? ` Pesan: ${message}` : ''}`);
}

function jwtHeaders(token) {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

function readState(customPath = statePath) {
  try {
    return JSON.parse(fs.readFileSync(customPath, 'utf8'));
  } catch {
    return null;
  }
}

function writeState(state, customPath = statePath) {
  fs.mkdirSync(path.dirname(customPath), { recursive: true });
  fs.writeFileSync(customPath, JSON.stringify(state, null, 2), { encoding: 'utf8', mode: 0o600 });
  try {
    fs.chmodSync(customPath, 0o600);
  } catch {
    // Izin file tetap sebaik mungkin pada sistem yang tidak mendukung chmod.
  }
}

export async function seedDemo(options = {}) {
  const apiUrl = normalizeApiUrl(options.apiUrl ?? arg('api') ?? process.env.DEMO_API_URL);
  const email = options.email ?? process.env.DEMO_EMAIL ?? 'demo-timnora@example.test';
  const existing = options.statePath ? readState(options.statePath) : readState();
  let password = options.password ?? process.env.DEMO_PASSWORD ?? existing?.password;
  let generatedPassword = false;
  if (!password) {
    password = crypto.randomBytes(24).toString('base64url');
    generatedPassword = true;
  }

  const registered = await requestJson(apiUrl, '/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Demo TIMNORA', email, password }),
  });
  if (registered.status === 409) {
    const message = serverMessage(registered.body);
    if (message) console.log(`API ${registered.status}: ${message}`);
  }
  if (![201, 409].includes(registered.status)) {
    throw responseError('Pendaftaran demo gagal', registered);
  }

  const login = await requestJson(apiUrl, '/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (login.status !== 200 || typeof login.body?.accessToken !== 'string') {
    throw responseError('Login demo gagal', login);
  }
  const token = login.body.accessToken;
  const headers = jwtHeaders(token);

  let workspaces = await requestJson(apiUrl, '/workspaces', { headers });
  if (workspaces.status !== 200) throw responseError('Pembacaan workspace gagal', workspaces);
  let workspace = workspaces.body.find((item) => item.name === 'Demo TIMNORA');
  if (!workspace) {
    const created = await requestJson(apiUrl, '/workspaces', {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'Demo TIMNORA' }),
    });
    if (created.status !== 201) throw responseError('Pembuatan workspace gagal', created);
    workspace = created.body;
  }

  let offices = await requestJson(apiUrl, `/workspaces/${workspace.id}/offices`, { headers });
  if (offices.status !== 200) throw responseError('Pembacaan office gagal', offices);
  let office = offices.body.find((item) => item.name === 'Office TIMNORA');
  if (!office) {
    const created = await requestJson(apiUrl, `/workspaces/${workspace.id}/offices`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ name: 'Office TIMNORA' }),
    });
    if (created.status !== 201) throw responseError('Pembuatan office gagal', created);
    office = created.body;
  }

  let rooms = await requestJson(apiUrl, `/workspaces/${workspace.id}/offices/${office.id}/rooms`, { headers });
  if (rooms.status !== 200) throw responseError('Pembacaan ruangan gagal', rooms);
  const roomNames = ['Bizdev', 'Keuangan', 'Studio'];
  const roomsByName = new Map(rooms.body.map((room) => [room.name, room]));
  for (const name of roomNames) {
    if (!roomsByName.has(name)) {
      const created = await requestJson(apiUrl, `/workspaces/${workspace.id}/offices/${office.id}/rooms`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ name, roomType: name.toUpperCase() }),
      });
      if (created.status !== 201) throw responseError('Pembuatan ruangan gagal', created);
      roomsByName.set(name, created.body);
    }
  }

  const agentSpecs = [
    { name: 'Raka', role: 'Tender', externalId: 'demo-raka', roomName: 'Bizdev' },
    { name: 'Sekar', role: 'Sales', externalId: 'demo-sekar', roomName: 'Bizdev' },
    { name: 'Gilang', role: 'Riset', externalId: 'demo-gilang', roomName: 'Bizdev' },
    { name: 'Riska', role: 'Keuangan', externalId: 'demo-riska', roomName: 'Keuangan' },
    { name: 'Lita', role: 'Desain', externalId: 'demo-lita', roomName: 'Studio' },
  ];

  let agents = await requestJson(apiUrl, `/workspaces/${workspace.id}/agents`, { headers });
  if (agents.status !== 200) throw responseError('Pembacaan agen gagal', agents);
  const agentByExternal = new Map(agents.body.map((agent) => [agent.externalId, agent]));
  const seededAgents = [];

  for (const spec of agentSpecs) {
    let agent = agentByExternal.get(spec.externalId);
    if (!agent) {
      const room = roomsByName.get(spec.roomName);
      const created = await requestJson(apiUrl, `/workspaces/${workspace.id}/agents`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          officeId: office.id,
          roomId: room?.id,
          externalId: spec.externalId,
          name: spec.name,
          role: spec.role,
        }),
      });
      if (created.status !== 201) throw responseError('Pembuatan agen gagal', created);
      agent = created.body;
      agentByExternal.set(spec.externalId, agent);
    }

    const existingAgentState = existing?.agents?.find((item) => item.externalId === spec.externalId);
    let connections = await requestJson(apiUrl, `/workspaces/${workspace.id}/agents/${agent.id}/connections`, { headers });
    if (connections.status !== 200) throw responseError('Pembacaan koneksi gagal', connections);

    let active = connections.body.filter((item) => item.status === 'ACTIVE');
    let webhookToken = existingAgentState?.token;
    if (!webhookToken) {
      for (const connection of active) {
        await requestJson(apiUrl, `/workspaces/${workspace.id}/agents/${agent.id}/connections/${connection.id}/revoke`, {
          method: 'POST',
          headers,
        });
      }
      const created = await requestJson(apiUrl, `/workspaces/${workspace.id}/agents/${agent.id}/connections`, {
        method: 'POST',
        headers,
        body: JSON.stringify({ name: `Demo ${spec.name}` }),
      });
      if (created.status !== 201) throw responseError('Pembuatan koneksi gagal', created);
      webhookToken = created.body.token;
      active = [created.body];
    }

    if (!isUuid(agent.id) || typeof webhookToken !== 'string') {
      throw new Error('Data agen atau koneksi tidak lengkap.');
    }
    seededAgents.push({
      nama: spec.name,
      agentId: agent.id,
      externalId: spec.externalId,
      token: webhookToken,
    });
  }

  const state = {
    apiUrl,
    email,
    ...(generatedPassword ? { password } : {}),
    workspaceId: workspace.id,
    officeId: office.id,
    agents: seededAgents,
  };
  const stateFile = options.statePath ?? statePath;
  if (options.writeState !== false) writeState(state, stateFile);

  return state;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  seedDemo()
    .then((state) => {
      console.log(`workspaceId=${state.workspaceId}`);
      console.log(`officeId=${state.officeId}`);
      console.log(`agents=${state.agents.length}`);
      console.log(`live=http://localhost:5173/?live=1&workspace=${state.workspaceId}&office=${state.officeId}`);
      console.log('email dan kata sandi tersimpan di file state demo.');
    })
    .catch((error) => {
      console.log(`GAGAL ${error instanceof Error ? error.message : 'seeding gagal'}`);
      process.exitCode = 1;
    });
}
