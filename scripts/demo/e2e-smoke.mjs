import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { seedDemo } from './seed-demo.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..');
const serverDir = path.join(root, 'server');
const port = 3321;
const apiUrl = `http://127.0.0.1:${port}/api/v1`;
let serverProcess = null;
let state = null;
let pool = null;

function readEnv() {
  const envPath = path.join(root, '.env');
  const env = {};
  const text = fs.readFileSync(envPath, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (match) env[match[1]] = match[2].trim().replace(/^['"]|['"]$/g, '');
  }
  if (!env.DATABASE_URL) throw new Error('DATABASE_URL tidak ditemukan.');
  return env;
}

async function request(route, options = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 30000);
  try {
    const response = await fetch(`${apiUrl}${route}`, {
      ...options,
      signal: controller.signal,
    });
    const text = await response.text();
    let body = null;
    try {
      body = text ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    if (!response.ok) {
      const message = serverMessage(body);
      if (message) console.log(`API ${response.status}: ${message}`);
    }
    return { status: response.status, body };
  } catch {
    throw new Error('Permintaan smoke gagal atau timeout.');
  } finally {
    clearTimeout(timer);
  }
}

function jwtHeaders(token) {
  return { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
}

function serverMessage(body) {
  const value = body?.message;
  const message = Array.isArray(value)
    ? value.map((item) => String(item)).join('; ')
    : typeof value === 'string' ? value : '';
  return message.slice(0, 300);
}

async function waitHealthy() {
  const deadline = Date.now() + 60000;
  while (Date.now() < deadline) {
    try {
      const result = await request('/health');
      if (result.status === 200) return;
    } catch {
      // Ulangi sampai batas 60 detik.
    }
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  throw new Error('Server smoke tidak sehat dalam 60 detik.');
}

async function sendEvent(agentToken, agentExternalId, status, options = {}) {
  return request('/webhooks/agent-events', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${agentToken}`,
    },
    body: JSON.stringify({
      event_id: options.eventId ?? `smoke-${crypto.randomUUID()}`,
      event_type: 'agent.activity.updated',
      occurred_at: options.occurredAt ?? new Date().toISOString(),
      agent_external_id: agentExternalId,
      status,
      activity: {
        title: `Smoke ${status}`,
        description: `Skenario ${status}`,
        activity_type: 'status_update',
      },
      report: options.report ?? {
        summary: `Report ${status}`,
        pending_items: status === 'WAITING' ? ['Menunggu verifikasi'] : [],
        urgent_items: status === 'ERROR' ? ['Perlu perhatian'] : [],
        metrics: [{ label: 'Status', value: status }],
      },
    }),
  });
}

function logStep(name, ok) {
  console.log(`${ok ? 'LULUS' : 'GAGAL'} ${name}`);
  if (!ok) process.exitCode = 1;
  return ok;
}

async function cleanup(email) {
  if (!pool) {
    const env = readEnv();
    const require = createRequire(import.meta.url);
    const pg = require(path.join(root, 'server/node_modules/pg'));
    pool = new pg.Pool({ connectionString: env.DATABASE_URL });
  }
  const client = await pool.connect();
  const counts = {};
  try {
    await client.query('BEGIN');
    async function del(table, sql) {
      const result = await client.query(sql, [email]);
      counts[table] = result.rowCount ?? 0;
    }
    await del('agent_reports',
      'DELETE FROM agent_reports ar USING agents a, offices o, workspaces w, users u WHERE ar.agent_id=a.id AND a.office_id=o.id AND o.workspace_id=w.id AND w.owner_id=u.id AND u.email=$1');
    await del('agent_activities',
      'DELETE FROM agent_activities aa USING agents a, offices o, workspaces w, users u WHERE aa.agent_id=a.id AND a.office_id=o.id AND o.workspace_id=w.id AND w.owner_id=u.id AND u.email=$1');
    await del('agent_connections',
      'DELETE FROM agent_connections ac USING agents a, offices o, workspaces w, users u WHERE ac.agent_id=a.id AND a.office_id=o.id AND o.workspace_id=w.id AND w.owner_id=u.id AND u.email=$1');
    await del('agents',
      'DELETE FROM agents a USING offices o, workspaces w, users u WHERE a.office_id=o.id AND o.workspace_id=w.id AND w.owner_id=u.id AND u.email=$1');
    await del('office_rooms',
      'DELETE FROM office_rooms r USING offices o, workspaces w, users u WHERE r.office_id=o.id AND o.workspace_id=w.id AND w.owner_id=u.id AND u.email=$1');
    await del('offices',
      'DELETE FROM offices o USING workspaces w, users u WHERE o.workspace_id=w.id AND w.owner_id=u.id AND u.email=$1');
    await del('workspaces',
      'DELETE FROM workspaces w USING users u WHERE w.owner_id=u.id AND u.email=$1');
    await del('users',
      'DELETE FROM users u WHERE u.email=$1');

    const check = await client.query(
      'SELECT (SELECT COUNT(*) FROM users u WHERE u.email=$1) AS users_left, (SELECT COUNT(*) FROM workspaces w JOIN users u ON u.id=w.owner_id WHERE u.email=$1) AS ws_left',
      [email],
    );
    await client.query('COMMIT');
    for (const table of ['agent_reports', 'agent_activities', 'agent_connections', 'agents', 'office_rooms', 'offices', 'workspaces', 'users']) {
      console.log(`${table}=${counts[table] ?? 0}`);
    }
    console.log(`users_left=${check.rows[0].users_left} ws_left=${check.rows[0].ws_left}`);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
    await pool.end();
    pool = null;
  }
}

async function main() {
  const env = readEnv();
  const distMain = path.join(serverDir, 'dist/main.js');
  if (!fs.existsSync(distMain)) {
    const build = spawnSync('npm', ['run', 'build'], { cwd: serverDir, stdio: 'pipe', encoding: 'utf8', shell: true });
    if (build.status !== 0) throw new Error('Build server gagal.');
  }

  serverProcess = spawn(process.execPath, [distMain], {
    cwd: serverDir,
    env: { ...process.env, ...env, PORT: String(port) },
    stdio: 'ignore',
  });

  const stamp = Date.now();
  const email = `smoke-t21-${stamp}@example.test`;
  const password = crypto.randomBytes(24).toString('base64url');
  const tempState = path.join(os.tmpdir(), `timnora-t21-${stamp}.json`);

  try {
    await waitHealthy();
    state = await seedDemo({
      apiUrl,
      email,
      password,
      statePath: tempState,
      writeState: false,
    });
    logStep('seed lima agen', state.agents.length === 5);

    const login = await request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, password }),
    });
    const jwt = login.body?.accessToken;
    logStep('login smoke', login.status === 200 && typeof jwt === 'string');

    const statuses = ['WORKING', 'WAITING', 'COMPLETED', 'ERROR', 'IDLE'];
    for (let i = 0; i < state.agents.length; i += 1) {
      const sent = await sendEvent(state.agents[i].token, state.agents[i].externalId, statuses[i]);
      logStep(`event ${statuses[i]} agen ${i + 1}`, sent.status === 200);
    }

    const agentsResult = await request(`/workspaces/${state.workspaceId}/agents`, {
      headers: jwtHeaders(jwt),
    });
    const adapterFields = ['id', 'name', 'role', 'status', 'roomId', 'lastSeenAt'];
    const fieldsPresent = agentsResult.status === 200
      && Array.isArray(agentsResult.body)
      && agentsResult.body.every((agent) => adapterFields.every((field) => Object.prototype.hasOwnProperty.call(agent, field)));
    console.log(`FIELD_ADAPTER ${adapterFields.join(',')}`);
    logStep('daftar agen memuat field adapter', fieldsPresent);

    const dashboard = await request(`/workspaces/${state.workspaceId}/dashboard/summary?officeId=${state.officeId}`, {
      headers: jwtHeaders(jwt),
    });
    const allStatuses = ['IDLE', 'WORKING', 'WAITING', 'COMPLETED', 'ERROR', 'OFFLINE'];
    logStep(
      'dashboard enam status',
      dashboard.status === 200 && allStatuses.every((status) => Number.isInteger(dashboard.body.agentsByStatus[status]))
    );

    const activities = await request(`/workspaces/${state.workspaceId}/activities?limit=100`, {
      headers: jwtHeaders(jwt),
    });
    logStep('aktivitas tersedia', activities.status === 200 && Array.isArray(activities.body.items));

    const overview = await request(`/workspaces/${state.workspaceId}/agents/${state.agents[0].agentId}/overview`, {
      headers: jwtHeaders(jwt),
    });
    logStep('overview report terbaru', overview.status === 200 && overview.body.latestReport !== undefined);

    const duplicateId = `smoke-duplicate-${crypto.randomUUID()}`;
    const duplicate1 = await sendEvent(state.agents[0].token, state.agents[0].externalId, 'WORKING', { eventId: duplicateId });
    const beforeCount = await request(`/workspaces/${state.workspaceId}/agents/${state.agents[0].agentId}/activities?limit=100`, {
      headers: jwtHeaders(jwt),
    });
    const duplicate2 = await sendEvent(state.agents[0].token, state.agents[0].externalId, 'WORKING', { eventId: duplicateId });
    const afterCount = await request(`/workspaces/${state.workspaceId}/agents/${state.agents[0].agentId}/activities?limit=100`, {
      headers: jwtHeaders(jwt),
    });
    logStep(
      'duplikat tidak menambah aktivitas',
      duplicate1.status === 200 && duplicate2.status === 200
        && beforeCount.body.items.length === afterCount.body.items.length,
    );

    const older = await sendEvent(
      state.agents[0].token,
      state.agents[0].externalId,
      'COMPLETED',
      { occurredAt: new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString() },
    );
    const olderAgent = await request(`/workspaces/${state.workspaceId}/agents/${state.agents[0].agentId}`, {
      headers: jwtHeaders(jwt),
    });
    logStep(
      'event lama tidak menimpa status',
      older.status === 200 && olderAgent.status === 200 && olderAgent.body.status === 'WORKING',
    );

    const wrongToken = await sendEvent('tmn_wh_invalid', state.agents[0].externalId, 'WORKING');
    logStep('token salah 401', wrongToken.status === 401);
  } finally {
    try {
      await cleanup(email);
    } finally {
      if (fs.existsSync(tempState)) fs.unlinkSync(tempState);
      if (serverProcess && !serverProcess.killed) {
        serverProcess.kill('SIGTERM');
      }
    }
  }
}

main().catch((error) => {
  console.log(`GAGAL ${error instanceof Error ? error.message : 'smoke gagal'}`);
  if (serverProcess && !serverProcess.killed) serverProcess.kill('SIGTERM');
  process.exitCode = 1;
});
