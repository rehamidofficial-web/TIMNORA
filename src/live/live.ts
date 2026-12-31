import type { DeskState, Doing } from '../office';
import type { AgentStatus } from '../../contracts/domain';

export interface LiveAgent {
  id: string;
  name: string;
  role: string;
  status: AgentStatus | string;
  roomId: string | null;
  lastSeenAt: string | null;
}

export type LiveMode =
  | { kind: 'demo'; notice: 'Demo' | 'Belum masuk, menampilkan demo' | null }
  | { kind: 'live'; workspaceId: string; officeId: string };

export function clipText(value: unknown, max = 24): string {
  if (typeof value !== 'string') return '';
  const plain = value
    .replace(/[\u0000-\u001F\u007F]/g, ' ')
    .replace(/[<>]/g, '')
    .trim();
  if (plain.length <= max) return plain;
  return `${plain.slice(0, max - 1).replace(/\s+\S*$/, '')}…`;
}

export function statusDoing(status: unknown): Doing {
  switch (status) {
    case 'WORKING':
      return { activity: 'kerja', label: 'bekerja' };
    case 'WAITING':
      return { activity: 'siaga', label: 'menunggu keputusan' };
    case 'COMPLETED':
      return { activity: 'siaga', label: 'tugas selesai' };
    case 'ERROR':
      return { activity: 'siaga', label: 'perlu perhatian' };
    case 'OFFLINE':
      return { activity: 'pulang', label: 'offline' };
    case 'IDLE':
    default:
      return { activity: 'siaga', label: 'siap menerima perintah' };
  }
}

export function determineLiveMode(input: {
  search: string;
  baseUrl: string;
  mock: boolean;
  token: string | null;
}): LiveMode {
  const query = new URLSearchParams(input.search);
  if (query.get('rekam') === '1') return { kind: 'demo', notice: null };
  if (query.get('live') !== '1') return { kind: 'demo', notice: null };

  const workspaceId = query.get('workspace');
  const officeId = query.get('office');
  if (!isUuid(workspaceId) || !isUuid(officeId)) {
    return { kind: 'demo', notice: 'Demo' };
  }
  if (!input.baseUrl || input.mock) return { kind: 'demo', notice: 'Demo' };
  if (!input.token) return { kind: 'demo', notice: 'Belum masuk, menampilkan demo' };

  return { kind: 'live', workspaceId, officeId };
}

export function isUuid(value: string | null): value is string {
  if (!value) return false;
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

export function adaptLiveDesks(
  templateDesks: readonly DeskState[],
  rawAgents: unknown,
  deskLimit = templateDesks.length,
): { desks: DeskState[]; otherCount: number } {
  const agents = Array.isArray(rawAgents) ? rawAgents : [];
  const limit = Math.max(0, Math.min(deskLimit, templateDesks.length));
  const desks = templateDesks.map((template, index) => {
    const source = index < limit && agents[index] && typeof agents[index] === 'object'
      ? (agents[index] as Partial<LiveAgent>)
      : null;
    if (!source) {
      return {
        ...template,
        agen: { ...template.agen, nama: 'Meja kosong', tugas: '' },
        doing: { activity: 'pulang' as const, label: 'kosong' },
        bubble: null,
        waiting: [],
        urgent: [],
      };
    }

    const name = clipText(source.name, 24) || `Agen ${index + 1}`;
    const role = clipText(source.role, 24);
    const doing = statusDoing(source.status);
    const waiting = doing.activity === 'siaga' && source.status === 'WAITING'
      ? ['Menunggu keputusan']
      : [];
    const urgent = doing.activity === 'siaga' && source.status === 'ERROR'
      ? ['Perlu perhatian']
      : [];

    return {
      ...template,
      desk: { ...template.desk, key: template.desk.key },
      agen: {
        ...template.agen,
        key: typeof source.id === 'string' && source.id ? source.id : template.agen.key,
        nama: name,
        tugas: role || template.agen.tugas,
      },
      doing,
      bubble: null,
      waiting,
      urgent,
    };
  });

  return {
    desks,
    otherCount: Math.max(0, agents.length - limit),
  };
}

export function snapshotsEqual(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  try {
    return JSON.stringify(left) === JSON.stringify(right);
  } catch {
    return false;
  }
}

export interface PollingCallbacks {
  onSnapshot: (snapshot: unknown) => void;
  onStatus: (status: 'live' | 'disconnected' | 'demo') => void;
  onUnauthorized: () => void;
}

export interface PollingOptions {
  intervalMs?: number;
  maxBackoffMs?: number;
  documentHidden?: () => boolean;
  setTimer?: (callback: () => void, delay: number) => unknown;
  clearTimer?: (timer: unknown) => void;
}

export function createPollingController(
  fetchSnapshot: () => Promise<unknown>,
  callbacks: PollingCallbacks,
  options: PollingOptions = {},
) {
  const normal = Math.max(2000, options.intervalMs ?? 5000);
  const maxBackoff = options.maxBackoffMs ?? 60000;
  const setTimer = options.setTimer ?? ((callback, delay) => setTimeout(callback, delay));
  const clearTimer = options.clearTimer ?? ((timer) => clearTimeout(timer as ReturnType<typeof setTimeout>));
  const documentHidden = options.documentHidden ?? (() => typeof document !== 'undefined' && document.hidden);

  let timer: unknown = null;
  let stopped = false;
  let inFlight = false;
  let backoff = normal;
  let lastSnapshot: unknown = undefined;

  const clear = () => {
    if (timer !== null) {
      clearTimer(timer);
      timer = null;
    }
  };

  const schedule = (delay = normal) => {
    clear();
    if (stopped || documentHidden()) return;
    timer = setTimer(() => {
      timer = null;
      void run();
    }, delay);
  };

  const run = async () => {
    if (stopped || inFlight || documentHidden()) return;
    inFlight = true;
    try {
      const snapshot = await fetchSnapshot();
      if (stopped) return;
      if (!snapshotsEqual(lastSnapshot, snapshot)) {
        lastSnapshot = snapshot;
        callbacks.onSnapshot(snapshot);
      }
      callbacks.onStatus('live');
      backoff = normal;
      schedule(normal);
    } catch (error) {
      if (stopped) return;
      if (isUnauthorized(error)) {
        stopped = true;
        clear();
        callbacks.onStatus('demo');
        callbacks.onUnauthorized();
        return;
      }
      callbacks.onStatus('disconnected');
      backoff = Math.min(maxBackoff, backoff * 2);
      schedule(backoff);
    } finally {
      inFlight = false;
    }
  };

  const onVisibility = () => {
    if (stopped) return;
    if (documentHidden()) clear();
    else schedule(normal);
  };

  const start = () => {
    stopped = false;
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', onVisibility);
    }
    void run();
  };

  const stop = () => {
    stopped = true;
    clear();
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', onVisibility);
    }
  };

  return { start, stop, run, isStopped: () => stopped, getLastSnapshot: () => lastSnapshot };
}

function isUnauthorized(error: unknown): boolean {
  return !!error && typeof error === 'object' && 'status' in error && (error as { status?: unknown }).status === 401;
}
