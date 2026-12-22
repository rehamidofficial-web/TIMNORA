import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const statePath = path.join(here, '.demo-state.json');

function readState() {
  try {
    return JSON.parse(fs.readFileSync(statePath, 'utf8'));
  } catch {
    throw new Error('File state demo tidak ditemukan. Jalankan demo:seed terlebih dahulu.');
  }
}

function hasFlag(name) {
  return process.argv.includes(`--${name}`);
}

function argNumber(name, fallback) {
  const index = process.argv.indexOf(`--${name}`);
  if (index < 0) return fallback;
  const value = Number(process.argv[index + 1]);
  return Number.isFinite(value) ? value : fallback;
}

async function postEvent(state, agent, status, scenarioIndex, fixedEventId) {
  const eventId = fixedEventId ?? `demo-${crypto.randomUUID()}`;
  const report = {
    summary: `Ringkasan ${agent.nama}: ${status}`,
    pending_items: status === 'WAITING' ? ['Menunggu keputusan pengguna'] : [],
    urgent_items: status === 'ERROR' ? ['Perlu perhatian segera'] : [],
    metrics: [
      { label: 'Status', value: status },
      { label: 'Putaran', value: String(scenarioIndex + 1) },
    ],
  };
  const payload = {
    event_id: eventId,
    event_type: 'agent.activity.updated',
    occurred_at: new Date().toISOString(),
    agent_external_id: agent.externalId,
    status,
    activity: {
      title: `${agent.nama} ${status.toLowerCase()}`,
      description: `Skenario demo ${status}`,
      activity_type: 'status_update',
    },
    report,
  };

  let response;
  do {
    response = await fetch(`${state.apiUrl}/webhooks/agent-events`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${agent.token}`,
      },
      body: JSON.stringify(payload),
    });
    if (response.status === 429) {
      const retryAfter = Number(response.headers.get('Retry-After'));
      await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 1000);
    }
  } while (response.status === 429);

  let duplicate = false;
  if (response.status === 200) {
    try {
      duplicate = (await response.json())?.duplicate === true;
    } catch {
      duplicate = false;
    }
  }
  return { statusCode: response.status, eventId, duplicate };
}

async function sendOne(state, agent, status, scenarioIndex) {
  const first = await postEvent(state, agent, status, scenarioIndex);
  console.log(`${agent.nama} ${status} ${first.statusCode}`);
  return first;
}

async function sleep(ms) {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

const state = readState();
const once = hasFlag('once');
const loop = hasFlag('loop');
const scenario = hasFlag('scenario');

async function onceMode() {
  const statuses = ['WORKING', 'WAITING', 'ERROR', 'COMPLETED', 'IDLE'];
  for (let i = 0; i < state.agents.length; i += 1) {
    await sendOne(state, state.agents[i], statuses[i], i);
  }

  if (state.agents[0]) {
    const fixedEventId = `demo-duplicate-${crypto.randomUUID()}`;
    const first = await postEvent(state, state.agents[0], 'WORKING', 0, fixedEventId);
    console.log(`${state.agents[0].nama} WORKING ${first.statusCode} duplicate=${first.duplicate}`);
    const duplicate = await postEvent(state, state.agents[0], 'WORKING', 0, fixedEventId);
    console.log(`${state.agents[0].nama} WORKING ${duplicate.statusCode} duplicate=${duplicate.duplicate}`);
  }
}

async function scenarioMode() {
  const steps = [
    ['WORKING', 'WORKING', 'WORKING', 'WORKING', 'WORKING'],
    ['WORKING', 'WORKING', 'WAITING', 'WORKING', 'WORKING'],
    ['ERROR', 'WORKING', 'WORKING', 'WORKING', 'WORKING'],
    ['COMPLETED', 'WORKING', 'WORKING', 'WORKING', 'WORKING'],
    ['IDLE', 'IDLE', 'IDLE', 'IDLE', 'IDLE'],
  ];
  for (let step = 0; step < steps.length; step += 1) {
    for (let i = 0; i < state.agents.length; i += 1) {
      await sendOne(state, state.agents[i], steps[step][i], step);
    }
    if (step < steps.length - 1) await sleep(800);
  }
}

async function loopMode() {
  const interval = Math.max(5000, argNumber('interval', 8000));
  const statuses = ['IDLE', 'WORKING', 'WAITING', 'COMPLETED', 'ERROR'];
  let running = true;
  let turn = 0;
  const stop = () => {
    running = false;
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  while (running) {
    for (let i = 0; i < state.agents.length && running; i += 1) {
      const status = statuses[(i + turn) % statuses.length];
      await sendOne(state, state.agents[i], status, turn);
      await sleep(500);
    }
    turn += 1;
    await sleep(interval);
  }
  console.log('Loop dihentikan.');
}

async function main() {
  if (once) await onceMode();
  else if (scenario) await scenarioMode();
  else if (loop) await loopMode();
  else await onceMode();
}

main().catch((error) => {
  console.log(`GAGAL ${error instanceof Error ? error.message : 'pengiriman gagal'}`);
  process.exitCode = 1;
});
