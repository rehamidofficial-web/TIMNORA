import type {
  AgentDto,
  OfficeDto,
  OfficeRoomDto,
  WorkspaceRole,
} from '../../contracts/domain';

export interface AuthUserDto {
  id: string;
  name: string;
  email: string;
  createdAt?: string;
}

export interface AuthLoginResponseDto {
  accessToken: string;
}

export interface WorkspaceDto {
  id: string;
  name: string;
  slug: string;
  role: WorkspaceRole;
  createdAt: string;
  updatedAt: string;
}

const NOW = '2026-12-10T01:00:00.000Z';

const initialUser: AuthUserDto = {
  id: '00000000-0000-4000-8000-000000000001',
  name: 'Pengguna Demo',
  email: 'demo@timnora.local',
  createdAt: NOW,
};

const initialWorkspaces: WorkspaceDto[] = [
  {
    id: '10000000-0000-4000-8000-000000000001',
    name: 'Kantor Demo TIMNORA',
    slug: 'kantor-demo-timnora',
    role: 'OWNER',
    createdAt: NOW,
    updatedAt: NOW,
  },
];

const initialOffices: OfficeDto[] = [
  {
    id: '20000000-0000-4000-8000-000000000001',
    workspaceId: '10000000-0000-4000-8000-000000000001',
    name: 'Markas Utama',
    theme: 'modern',
    layoutConfig: { gridSize: 20 },
    createdAt: NOW,
    updatedAt: NOW,
  },
];

const initialRooms: OfficeRoomDto[] = [
  {
    id: '30000000-0000-4000-8000-000000000001',
    officeId: '20000000-0000-4000-8000-000000000001',
    name: 'Ruang Engineering',
    roomType: 'DEV',
    positionX: 0,
    positionY: 0,
    positionZ: 0,
    config: { color: '#2563eb' },
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: '30000000-0000-4000-8000-000000000002',
    officeId: '20000000-0000-4000-8000-000000000001',
    name: 'Ruang Riset',
    roomType: 'RESEARCH',
    positionX: 8,
    positionY: 0,
    positionZ: 0,
    config: { color: '#059669' },
    createdAt: NOW,
    updatedAt: NOW,
  },
];

const initialAgents: AgentDto[] = [
  {
    id: '40000000-0000-4000-8000-000000000001',
    officeId: '20000000-0000-4000-8000-000000000001',
    roomId: '30000000-0000-4000-8000-000000000001',
    externalId: 'agent-raka',
    name: 'Raka',
    role: 'Radar Tender',
    description: 'Memantau tender masuk dan menyaring peluang',
    status: 'WORKING',
    avatarConfig: { color: '#3b82f6' },
    lastSeenAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: '40000000-0000-4000-8000-000000000002',
    officeId: '20000000-0000-4000-8000-000000000001',
    roomId: '30000000-0000-4000-8000-000000000001',
    externalId: 'agent-riska',
    name: 'Riska',
    role: 'Analis Kepatuhan',
    description: 'Memeriksa kelengkapan dokumen teknis',
    status: 'IDLE',
    avatarConfig: { color: '#10b981' },
    lastSeenAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: '40000000-0000-4000-8000-000000000003',
    officeId: '20000000-0000-4000-8000-000000000001',
    roomId: '30000000-0000-4000-8000-000000000002',
    externalId: 'agent-lita',
    name: 'Lita',
    role: 'Peneliti Pasar',
    description: 'Menyusun ringkasan harian',
    status: 'WAITING',
    avatarConfig: { color: '#f59e0b' },
    lastSeenAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
  },
  {
    id: '40000000-0000-4000-8000-000000000004',
    officeId: '20000000-0000-4000-8000-000000000001',
    roomId: null,
    externalId: 'agent-esok',
    name: 'Esok',
    role: 'Koordinator Laporan',
    description: 'Mengumpulkan laporan akhir hari',
    status: 'COMPLETED',
    avatarConfig: { color: '#8b5cf6' },
    lastSeenAt: NOW,
    createdAt: NOW,
    updatedAt: NOW,
  },
];

let mockCounter = 100;
function nextId(prefix: string): string {
  mockCounter += 1;
  return `${prefix}000000-0000-4000-8000-${String(mockCounter).padStart(12, '0')}`;
}

export const mockStore = {
  user: { ...initialUser },
  workspaces: initialWorkspaces.map((w) => ({ ...w })),
  offices: initialOffices.map((o) => ({ ...o })),
  rooms: initialRooms.map((r) => ({ ...r })),
  agents: initialAgents.map((a) => ({ ...a })),
};

export function resetMockStore(): void {
  mockStore.user = { ...initialUser };
  mockStore.workspaces = initialWorkspaces.map((w) => ({ ...w }));
  mockStore.offices = initialOffices.map((o) => ({ ...o }));
  mockStore.rooms = initialRooms.map((r) => ({ ...r }));
  mockStore.agents = initialAgents.map((a) => ({ ...a }));
}

export function createMockWorkspace(name: string): WorkspaceDto {
  const now = new Date().toISOString();
  const ws: WorkspaceDto = {
    id: nextId('10'),
    name: name.trim(),
    slug: name.trim().toLowerCase().replace(/\s+/g, '-'),
    role: 'OWNER',
    createdAt: now,
    updatedAt: now,
  };
  mockStore.workspaces.unshift(ws);
  return ws;
}

export function createMockOffice(
  workspaceId: string,
  name: string,
  layoutConfig?: Record<string, unknown>,
): OfficeDto {
  const now = new Date().toISOString();
  const office: OfficeDto = {
    id: nextId('20'),
    workspaceId,
    name: name.trim(),
    theme: 'modern',
    layoutConfig: layoutConfig ?? null,
    createdAt: now,
    updatedAt: now,
  };
  mockStore.offices.unshift(office);
  return office;
}

export function createMockRoom(
  officeId: string,
  input: {
    name: string;
    roomType?: string;
    positionX?: number;
    positionY?: number;
    positionZ?: number;
    config?: Record<string, unknown>;
  },
): OfficeRoomDto {
  const now = new Date().toISOString();
  const room: OfficeRoomDto = {
    id: nextId('30'),
    officeId,
    name: input.name.trim(),
    roomType: input.roomType ?? 'GENERAL',
    positionX: input.positionX ?? 0,
    positionY: input.positionY ?? 0,
    positionZ: input.positionZ ?? 0,
    config: input.config ?? null,
    createdAt: now,
    updatedAt: now,
  };
  mockStore.rooms.unshift(room);
  return room;
}

export function createMockAgent(input: {
  officeId: string;
  roomId?: string;
  name: string;
  role: string;
  description?: string;
  externalId?: string;
  avatarConfig?: Record<string, unknown>;
}): AgentDto {
  const now = new Date().toISOString();
  const agent: AgentDto = {
    id: nextId('40'),
    officeId: input.officeId,
    roomId: input.roomId ?? null,
    externalId: input.externalId ?? null,
    name: input.name.trim(),
    role: input.role.trim(),
    description: input.description ?? null,
    status: 'IDLE',
    avatarConfig: input.avatarConfig ?? null,
    lastSeenAt: null,
    createdAt: now,
    updatedAt: now,
  };
  mockStore.agents.unshift(agent);
  return agent;
}
