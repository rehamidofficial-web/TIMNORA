import type {
  ActivityDto,
  AgentOverviewDto,
  AgentConnectionDto,
  AgentDto,
  DashboardSummaryDto,
  Page,
  CreatedAgentConnectionDto,
  DecisionDto,
  DecisionValue,
  InstructionDto,
  MemberDto,
  OfficeDto,
  OfficeRoomDto,
} from '../../contracts/domain';
import {
  ApiError,
  isMockMode,
  NetworkUnavailableError,
  requestJson,
  type RequestOptions,
} from './http';
import {
  type AuthLoginResponseDto,
  type AuthUserDto,
  createMockAgent,
  createMockOffice,
  createMockRoom,
  createMockWorkspace,
  mockStore,
  type WorkspaceDto,
} from './mock';
import { setToken } from './token';

export type DataSource = 'api' | 'mock';

export interface ApiResult<T> {
  data: T;
  source: DataSource;
}

export interface ClientCallOptions {
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Batas waktu khusus masuk dan daftar. Proses hash kata sandi di server bisa
 * memakan waktu lebih lama dari batas bawaan (8 detik) pada komputer yang lambat.
 */
export const AUTH_TIMEOUT_MS = 30000;

function authOpts(opts?: ClientCallOptions): ClientCallOptions {
  return { ...opts, timeoutMs: opts?.timeoutMs ?? AUTH_TIMEOUT_MS };
}

async function readWithFallback<T>(
  apiCall: () => Promise<T>,
  mockCall: () => T,
): Promise<ApiResult<T>> {
  if (isMockMode()) {
    return { data: mockCall(), source: 'mock' };
  }
  try {
    const data = await apiCall();
    return { data, source: 'api' };
  } catch (err) {
    if (err instanceof NetworkUnavailableError) {
      return { data: mockCall(), source: 'mock' };
    }
    throw err;
  }
}

async function writeWithoutFallback<T>(
  apiCall: () => Promise<T>,
  mockCall: () => T,
): Promise<ApiResult<T>> {
  if (isMockMode()) {
    return { data: mockCall(), source: 'mock' };
  }
  try {
    const data = await apiCall();
    return { data, source: 'api' };
  } catch (err) {
    if (err instanceof NetworkUnavailableError) {
      throw new ApiError(0, err.message, err.timedOut ? 'REQUEST_TIMEOUT' : 'NETWORK_UNAVAILABLE');
    }
    throw err;
  }
}

function reqOpts(
  method: RequestOptions['method'],
  body: unknown,
  opts?: ClientCallOptions,
): RequestOptions {
  return {
    method,
    body,
    fetchImpl: opts?.fetchImpl,
    timeoutMs: opts?.timeoutMs,
  };
}

// --- Auth ---

export async function register(
  input: { name: string; email: string; password: string },
  opts?: ClientCallOptions,
): Promise<ApiResult<AuthUserDto>> {
  return writeWithoutFallback(
    () => requestJson<AuthUserDto>('/auth/register', reqOpts('POST', input, authOpts(opts))),
    () => ({ ...mockStore.user, name: input.name, email: input.email }),
  );
}

export async function login(
  input: { email: string; password: string },
  opts?: ClientCallOptions,
): Promise<ApiResult<AuthLoginResponseDto>> {
  return writeWithoutFallback(
    async () => {
      const res = await requestJson<AuthLoginResponseDto>(
        '/auth/login',
        reqOpts('POST', input, authOpts(opts)),
      );
      setToken(res.accessToken);
      return res;
    },
    () => {
      const token = 'mock-access-token';
      setToken(token);
      return { accessToken: token };
    },
  );
}

export async function me(opts?: ClientCallOptions): Promise<ApiResult<AuthUserDto>> {
  return readWithFallback(
    () => requestJson<AuthUserDto>('/auth/me', reqOpts('GET', undefined, opts)),
    () => ({ ...mockStore.user }),
  );
}

// --- Workspaces ---

export async function listWorkspaces(
  opts?: ClientCallOptions,
): Promise<ApiResult<WorkspaceDto[]>> {
  return readWithFallback(
    () => requestJson<WorkspaceDto[]>('/workspaces', reqOpts('GET', undefined, opts)),
    () => [...mockStore.workspaces],
  );
}

export async function createWorkspace(
  input: { name: string },
  opts?: ClientCallOptions,
): Promise<ApiResult<WorkspaceDto>> {
  return writeWithoutFallback(
    () => requestJson<WorkspaceDto>('/workspaces', reqOpts('POST', input, opts)),
    () => createMockWorkspace(input.name),
  );
}

export async function getWorkspace(
  workspaceId: string,
  opts?: ClientCallOptions,
): Promise<ApiResult<WorkspaceDto>> {
  return readWithFallback(
    () => requestJson<WorkspaceDto>(`/workspaces/${workspaceId}`, reqOpts('GET', undefined, opts)),
    () => {
      const found = mockStore.workspaces.find((w) => w.id === workspaceId);
      if (!found) throw new ApiError(404, 'Workspace tidak ditemukan', 'NOT_FOUND');
      return { ...found };
    },
  );
}

export async function updateWorkspace(
  workspaceId: string,
  input: { name: string },
  opts?: ClientCallOptions,
): Promise<ApiResult<WorkspaceDto>> {
  return writeWithoutFallback(
    () => requestJson<WorkspaceDto>(`/workspaces/${workspaceId}`, reqOpts('PATCH', input, opts)),
    () => {
      const found = mockStore.workspaces.find((w) => w.id === workspaceId);
      if (!found) throw new ApiError(404, 'Workspace tidak ditemukan', 'NOT_FOUND');
      found.name = input.name.trim();
      found.updatedAt = new Date().toISOString();
      return { ...found };
    },
  );
}

export async function deleteWorkspace(
  workspaceId: string,
  opts?: ClientCallOptions,
): Promise<ApiResult<void>> {
  return writeWithoutFallback(
    () => requestJson<void>(`/workspaces/${workspaceId}`, reqOpts('DELETE', undefined, opts)),
    () => {
      const idx = mockStore.workspaces.findIndex((w) => w.id === workspaceId);
      if (idx === -1) throw new ApiError(404, 'Workspace tidak ditemukan', 'NOT_FOUND');
      mockStore.workspaces.splice(idx, 1);
    },
  );
}

// --- Offices ---

export async function listOffices(
  workspaceId: string,
  opts?: ClientCallOptions,
): Promise<ApiResult<OfficeDto[]>> {
  return readWithFallback(
    () =>
      requestJson<OfficeDto[]>(
        `/workspaces/${workspaceId}/offices`,
        reqOpts('GET', undefined, opts),
      ),
    () => mockStore.offices.filter((o) => o.workspaceId === workspaceId),
  );
}

export async function createOffice(
  workspaceId: string,
  input: { name: string; layoutConfig?: Record<string, unknown> },
  opts?: ClientCallOptions,
): Promise<ApiResult<OfficeDto>> {
  return writeWithoutFallback(
    () =>
      requestJson<OfficeDto>(
        `/workspaces/${workspaceId}/offices`,
        reqOpts('POST', input, opts),
      ),
    () => createMockOffice(workspaceId, input.name, input.layoutConfig),
  );
}

export async function getOffice(
  workspaceId: string,
  officeId: string,
  opts?: ClientCallOptions,
): Promise<ApiResult<OfficeDto>> {
  return readWithFallback(
    () =>
      requestJson<OfficeDto>(
        `/workspaces/${workspaceId}/offices/${officeId}`,
        reqOpts('GET', undefined, opts),
      ),
    () => {
      const found = mockStore.offices.find(
        (o) => o.id === officeId && o.workspaceId === workspaceId,
      );
      if (!found) throw new ApiError(404, 'Office tidak ditemukan', 'NOT_FOUND');
      return { ...found };
    },
  );
}

export async function updateOffice(
  workspaceId: string,
  officeId: string,
  input: { name?: string; layoutConfig?: Record<string, unknown> },
  opts?: ClientCallOptions,
): Promise<ApiResult<OfficeDto>> {
  return writeWithoutFallback(
    () =>
      requestJson<OfficeDto>(
        `/workspaces/${workspaceId}/offices/${officeId}`,
        reqOpts('PATCH', input, opts),
      ),
    () => {
      const found = mockStore.offices.find(
        (o) => o.id === officeId && o.workspaceId === workspaceId,
      );
      if (!found) throw new ApiError(404, 'Office tidak ditemukan', 'NOT_FOUND');
      if (input.name !== undefined) found.name = input.name.trim();
      if (input.layoutConfig !== undefined) found.layoutConfig = input.layoutConfig;
      found.updatedAt = new Date().toISOString();
      return { ...found };
    },
  );
}

export async function deleteOffice(
  workspaceId: string,
  officeId: string,
  opts?: ClientCallOptions,
): Promise<ApiResult<void>> {
  return writeWithoutFallback(
    () =>
      requestJson<void>(
        `/workspaces/${workspaceId}/offices/${officeId}`,
        reqOpts('DELETE', undefined, opts),
      ),
    () => {
      const idx = mockStore.offices.findIndex(
        (o) => o.id === officeId && o.workspaceId === workspaceId,
      );
      if (idx === -1) throw new ApiError(404, 'Office tidak ditemukan', 'NOT_FOUND');
      mockStore.offices.splice(idx, 1);
    },
  );
}

// --- Rooms ---

export async function listRooms(
  workspaceId: string,
  officeId: string,
  opts?: ClientCallOptions,
): Promise<ApiResult<OfficeRoomDto[]>> {
  return readWithFallback(
    () =>
      requestJson<OfficeRoomDto[]>(
        `/workspaces/${workspaceId}/offices/${officeId}/rooms`,
        reqOpts('GET', undefined, opts),
      ),
    () => mockStore.rooms.filter((r) => r.officeId === officeId),
  );
}

export async function createRoom(
  workspaceId: string,
  officeId: string,
  input: {
    name: string;
    roomType?: string;
    positionX?: number;
    positionY?: number;
    positionZ?: number;
    config?: Record<string, unknown>;
  },
  opts?: ClientCallOptions,
): Promise<ApiResult<OfficeRoomDto>> {
  return writeWithoutFallback(
    () =>
      requestJson<OfficeRoomDto>(
        `/workspaces/${workspaceId}/offices/${officeId}/rooms`,
        reqOpts('POST', input, opts),
      ),
    () => createMockRoom(officeId, input),
  );
}

export async function getRoom(
  workspaceId: string,
  officeId: string,
  roomId: string,
  opts?: ClientCallOptions,
): Promise<ApiResult<OfficeRoomDto>> {
  return readWithFallback(
    () =>
      requestJson<OfficeRoomDto>(
        `/workspaces/${workspaceId}/offices/${officeId}/rooms/${roomId}`,
        reqOpts('GET', undefined, opts),
      ),
    () => {
      const found = mockStore.rooms.find((r) => r.id === roomId && r.officeId === officeId);
      if (!found) throw new ApiError(404, 'Room tidak ditemukan', 'NOT_FOUND');
      return { ...found };
    },
  );
}

export async function updateRoom(
  workspaceId: string,
  officeId: string,
  roomId: string,
  input: {
    name?: string;
    roomType?: string;
    positionX?: number;
    positionY?: number;
    positionZ?: number;
    config?: Record<string, unknown>;
  },
  opts?: ClientCallOptions,
): Promise<ApiResult<OfficeRoomDto>> {
  return writeWithoutFallback(
    () =>
      requestJson<OfficeRoomDto>(
        `/workspaces/${workspaceId}/offices/${officeId}/rooms/${roomId}`,
        reqOpts('PATCH', input, opts),
      ),
    () => {
      const found = mockStore.rooms.find((r) => r.id === roomId && r.officeId === officeId);
      if (!found) throw new ApiError(404, 'Room tidak ditemukan', 'NOT_FOUND');
      if (input.name !== undefined) found.name = input.name.trim();
      if (input.roomType !== undefined) found.roomType = input.roomType;
      if (input.positionX !== undefined) found.positionX = input.positionX;
      if (input.positionY !== undefined) found.positionY = input.positionY;
      if (input.positionZ !== undefined) found.positionZ = input.positionZ;
      if (input.config !== undefined) found.config = input.config;
      found.updatedAt = new Date().toISOString();
      return { ...found };
    },
  );
}

export async function deleteRoom(
  workspaceId: string,
  officeId: string,
  roomId: string,
  opts?: ClientCallOptions,
): Promise<ApiResult<void>> {
  return writeWithoutFallback(
    () =>
      requestJson<void>(
        `/workspaces/${workspaceId}/offices/${officeId}/rooms/${roomId}`,
        reqOpts('DELETE', undefined, opts),
      ),
    () => {
      const idx = mockStore.rooms.findIndex((r) => r.id === roomId && r.officeId === officeId);
      if (idx === -1) throw new ApiError(404, 'Room tidak ditemukan', 'NOT_FOUND');
      mockStore.rooms.splice(idx, 1);
    },
  );
}

// --- Agents ---

export async function listAgents(
  workspaceId: string,
  query?: { officeRoomId?: string },
  opts?: ClientCallOptions,
): Promise<ApiResult<AgentDto[]>> {
  const qs = query?.officeRoomId
    ? `?officeRoomId=${encodeURIComponent(query.officeRoomId)}`
    : '';
  return readWithFallback(
    () =>
      requestJson<AgentDto[]>(
        `/workspaces/${workspaceId}/agents${qs}`,
        reqOpts('GET', undefined, opts),
      ),
    () => {
      const officeIds = new Set(
        mockStore.offices.filter((o) => o.workspaceId === workspaceId).map((o) => o.id),
      );
      return mockStore.agents.filter(
        (a) =>
          officeIds.has(a.officeId) &&
          (!query?.officeRoomId || a.roomId === query.officeRoomId),
      );
    },
  );
}

export async function createAgent(
  workspaceId: string,
  input: {
    officeId: string;
    roomId?: string;
    name: string;
    role: string;
    description?: string;
    externalId?: string;
    avatarConfig?: Record<string, unknown>;
  },
  opts?: ClientCallOptions,
): Promise<ApiResult<AgentDto>> {
  return writeWithoutFallback(
    () =>
      requestJson<AgentDto>(
        `/workspaces/${workspaceId}/agents`,
        reqOpts('POST', input, opts),
      ),
    () => createMockAgent(input),
  );
}

export async function getAgent(
  workspaceId: string,
  agentId: string,
  opts?: ClientCallOptions,
): Promise<ApiResult<AgentDto>> {
  return readWithFallback(
    () =>
      requestJson<AgentDto>(
        `/workspaces/${workspaceId}/agents/${agentId}`,
        reqOpts('GET', undefined, opts),
      ),
    () => {
      const found = mockStore.agents.find((a) => a.id === agentId);
      if (!found) throw new ApiError(404, 'Agent tidak ditemukan', 'NOT_FOUND');
      return { ...found };
    },
  );
}

export async function updateAgent(
  workspaceId: string,
  agentId: string,
  input: {
    roomId?: string | null;
    name?: string;
    role?: string;
    description?: string | null;
    externalId?: string | null;
    avatarConfig?: Record<string, unknown> | null;
  },
  opts?: ClientCallOptions,
): Promise<ApiResult<AgentDto>> {
  return writeWithoutFallback(
    () =>
      requestJson<AgentDto>(
        `/workspaces/${workspaceId}/agents/${agentId}`,
        reqOpts('PATCH', input, opts),
      ),
    () => {
      const found = mockStore.agents.find((a) => a.id === agentId);
      if (!found) throw new ApiError(404, 'Agent tidak ditemukan', 'NOT_FOUND');
      if (input.roomId !== undefined) found.roomId = input.roomId;
      if (input.name !== undefined) found.name = input.name.trim();
      if (input.role !== undefined) found.role = input.role.trim();
      if (input.description !== undefined) found.description = input.description;
      if (input.externalId !== undefined) found.externalId = input.externalId;
      if (input.avatarConfig !== undefined) found.avatarConfig = input.avatarConfig;
      found.updatedAt = new Date().toISOString();
      return { ...found };
    },
  );
}

export async function deleteAgent(
  workspaceId: string,
  agentId: string,
  opts?: ClientCallOptions,
): Promise<ApiResult<void>> {
  return writeWithoutFallback(
    () =>
      requestJson<void>(
        `/workspaces/${workspaceId}/agents/${agentId}`,
        reqOpts('DELETE', undefined, opts),
      ),
    () => {
      const idx = mockStore.agents.findIndex((a) => a.id === agentId);
      if (idx === -1) throw new ApiError(404, 'Agent tidak ditemukan', 'NOT_FOUND');
      mockStore.agents.splice(idx, 1);
    },
  );
}

// --- Connections (token koneksi agen) ---

function connectionsNeedServer(): never {
  throw new ApiError(0, 'Koneksi agen memerlukan server', 'NETWORK_UNAVAILABLE');
}

export async function listConnections(
  workspaceId: string,
  agentId: string,
  opts?: ClientCallOptions,
): Promise<ApiResult<AgentConnectionDto[]>> {
  return writeWithoutFallback(
    () =>
      requestJson<AgentConnectionDto[]>(
        `/workspaces/${workspaceId}/agents/${agentId}/connections`,
        reqOpts('GET', undefined, opts),
      ),
    connectionsNeedServer,
  );
}

/** Token hanya ada di hasil panggilan ini; server tidak menyimpannya dalam bentuk asli. */
export async function createConnection(
  workspaceId: string,
  agentId: string,
  input: { name?: string },
  opts?: ClientCallOptions,
): Promise<ApiResult<CreatedAgentConnectionDto>> {
  return writeWithoutFallback(
    () =>
      requestJson<CreatedAgentConnectionDto>(
        `/workspaces/${workspaceId}/agents/${agentId}/connections`,
        reqOpts('POST', input, opts),
      ),
    connectionsNeedServer,
  );
}

export async function revokeConnection(
  workspaceId: string,
  agentId: string,
  connectionId: string,
  opts?: ClientCallOptions,
): Promise<ApiResult<AgentConnectionDto>> {
  return writeWithoutFallback(
    () =>
      requestJson<AgentConnectionDto>(
        `/workspaces/${workspaceId}/agents/${agentId}/connections/${connectionId}/revoke`,
        reqOpts('POST', {}, opts),
      ),
    connectionsNeedServer,
  );
}

// --- Ringkasan dan aktivitas (hanya baca, memerlukan server) ---

export async function getDashboardSummary(
  workspaceId: string,
  query?: { officeId?: string },
  opts?: ClientCallOptions,
): Promise<ApiResult<DashboardSummaryDto>> {
  const qs = query?.officeId ? `?officeId=${encodeURIComponent(query.officeId)}` : '';
  return writeWithoutFallback(
    () =>
      requestJson<DashboardSummaryDto>(
        `/workspaces/${workspaceId}/dashboard/summary${qs}`,
        reqOpts('GET', undefined, opts),
      ),
    connectionsNeedServer,
  );
}

export async function listActivities(
  workspaceId: string,
  query?: { agentId?: string; officeId?: string; limit?: number; cursor?: string },
  opts?: ClientCallOptions,
): Promise<ApiResult<Page<ActivityDto>>> {
  const params = new URLSearchParams();
  if (query?.agentId) params.set('agentId', query.agentId);
  if (query?.officeId) params.set('officeId', query.officeId);
  if (query?.limit) params.set('limit', String(query.limit));
  if (query?.cursor) params.set('cursor', query.cursor);
  const qs = params.toString() ? `?${params.toString()}` : '';
  return writeWithoutFallback(
    () =>
      requestJson<Page<ActivityDto>>(
        `/workspaces/${workspaceId}/activities${qs}`,
        reqOpts('GET', undefined, opts),
      ),
    connectionsNeedServer,
  );
}

export async function getAgentOverview(
  workspaceId: string,
  agentId: string,
  opts?: ClientCallOptions,
): Promise<ApiResult<AgentOverviewDto>> {
  return writeWithoutFallback(
    () =>
      requestJson<AgentOverviewDto>(
        `/workspaces/${workspaceId}/agents/${agentId}/overview`,
        reqOpts('GET', undefined, opts),
      ),
    connectionsNeedServer,
  );
}

export async function listDecisions(
  workspaceId: string,
  agentId: string,
  opts?: ClientCallOptions,
): Promise<ApiResult<DecisionDto[]>> {
  return writeWithoutFallback(
    () =>
      requestJson<DecisionDto[]>(
        `/workspaces/${workspaceId}/agents/${agentId}/decisions`,
        reqOpts('GET', undefined, opts),
      ),
    connectionsNeedServer,
  );
}

export async function createDecision(
  workspaceId: string,
  agentId: string,
  input: { item: string; decision: DecisionValue; note?: string },
  opts?: ClientCallOptions,
): Promise<ApiResult<DecisionDto>> {
  return writeWithoutFallback(
    () =>
      requestJson<DecisionDto>(
        `/workspaces/${workspaceId}/agents/${agentId}/decisions`,
        reqOpts('POST', input, opts),
      ),
    connectionsNeedServer,
  );
}

export async function deleteConnection(
  workspaceId: string,
  agentId: string,
  connectionId: string,
  opts?: ClientCallOptions,
): Promise<ApiResult<void>> {
  return writeWithoutFallback(
    () =>
      requestJson<void>(
        `/workspaces/${workspaceId}/agents/${agentId}/connections/${connectionId}`,
        reqOpts('DELETE', undefined, opts),
      ),
    connectionsNeedServer,
  );
}

/** Membuat token baru untuk koneksi yang sama. Token lama langsung tidak berlaku. */
export async function rotateConnection(
  workspaceId: string,
  agentId: string,
  connectionId: string,
  opts?: ClientCallOptions,
): Promise<ApiResult<CreatedAgentConnectionDto>> {
  return writeWithoutFallback(
    () =>
      requestJson<CreatedAgentConnectionDto>(
        `/workspaces/${workspaceId}/agents/${agentId}/connections/${connectionId}/rotate`,
        reqOpts('POST', {}, opts),
      ),
    connectionsNeedServer,
  );
}

export async function listInstructions(
  workspaceId: string,
  agentId: string,
  opts?: ClientCallOptions,
): Promise<ApiResult<InstructionDto[]>> {
  return writeWithoutFallback(
    () =>
      requestJson<InstructionDto[]>(
        `/workspaces/${workspaceId}/agents/${agentId}/instructions`,
        reqOpts('GET', undefined, opts),
      ),
    connectionsNeedServer,
  );
}

export async function createInstruction(
  workspaceId: string,
  agentId: string,
  input: { text: string },
  opts?: ClientCallOptions,
): Promise<ApiResult<InstructionDto>> {
  return writeWithoutFallback(
    () =>
      requestJson<InstructionDto>(
        `/workspaces/${workspaceId}/agents/${agentId}/instructions`,
        reqOpts('POST', input, opts),
      ),
    connectionsNeedServer,
  );
}

export async function listMembers(workspaceId: string, opts?: ClientCallOptions): Promise<ApiResult<MemberDto[]>> {
  return writeWithoutFallback(
    () => requestJson<MemberDto[]>(`/workspaces/${workspaceId}/members`, reqOpts('GET', undefined, opts)),
    connectionsNeedServer,
  );
}

export async function addMember(
  workspaceId: string,
  input: { email: string; role: 'ADMIN' | 'MEMBER' | 'VIEWER' },
  opts?: ClientCallOptions,
): Promise<ApiResult<MemberDto>> {
  return writeWithoutFallback(
    () => requestJson<MemberDto>(`/workspaces/${workspaceId}/members`, reqOpts('POST', input, opts)),
    connectionsNeedServer,
  );
}

export async function removeMember(
  workspaceId: string,
  userId: string,
  opts?: ClientCallOptions,
): Promise<ApiResult<void>> {
  return writeWithoutFallback(
    () => requestJson<void>(`/workspaces/${workspaceId}/members/${userId}`, reqOpts('DELETE', undefined, opts)),
    connectionsNeedServer,
  );
}
