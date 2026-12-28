/**
 * Tipe domain bersama untuk frontend dan backend TIMNORA.
 * Hanya berisi definisi tipe TypeScript tanpa logika atau import eksternal.
 */

// Asal: enum WorkspaceRole di prisma/schema.prisma
export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';

// Asal: enum AgentStatus di prisma/schema.prisma
export type AgentStatus = 'IDLE' | 'WORKING' | 'WAITING' | 'COMPLETED' | 'ERROR' | 'OFFLINE';

// Asal: enum ConnectionType di prisma/schema.prisma
export type ConnectionType = 'WEBHOOK' | 'API';

// Asal: enum ConnectionStatus di prisma/schema.prisma
export type ConnectionStatus = 'ACTIVE' | 'REVOKED' | 'DISABLED';

// Asal: enum ActivityStatus di prisma/schema.prisma
export type ActivityStatus = 'QUEUED' | 'RUNNING' | 'WAITING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

// Asal: contracts/agent-webhook.example.json & contracts/openapi.yaml (/webhooks/agents/{connectionId})
export interface WebhookEventPayload {
  event_id: string;
  event_type: string;
  occurred_at: string;
  agent_external_id?: string;
  status: AgentStatus;
  activity?: {
    title: string;
    description?: string | null;
    activity_type?: string;
    started_at?: string | null;
    completed_at?: string | null;
  };
  report?: {
    summary: string;
    pending_items?: string[];
    urgent_items?: string[];
    metrics?: { label: string; value: string }[];
  };
}

export interface WebhookEventAcceptedResponse {
  accepted: boolean;
  event_id: string;
  duplicate: boolean;
}

// Asal: model Office di prisma/schema.prisma
export interface OfficeDto {
  id: string;
  workspaceId: string;
  name: string;
  theme: string;
  layoutConfig: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

// Asal: model OfficeRoom di prisma/schema.prisma
export interface OfficeRoomDto {
  id: string;
  officeId: string;
  name: string;
  roomType: string;
  positionX: number;
  positionY: number;
  positionZ: number;
  config: Record<string, unknown> | null;
  createdAt: string;
  updatedAt: string;
}

// Asal: model Agent di prisma/schema.prisma
export interface AgentDto {
  id: string;
  officeId: string;
  roomId: string | null;
  externalId: string | null;
  name: string;
  role: string;
  description: string | null;
  status: AgentStatus;
  avatarConfig: Record<string, unknown> | null;
  lastSeenAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// Asal: model AgentActivity di prisma/schema.prisma
export interface AgentActivityDto {
  id: string;
  agentId: string;
  connectionId: string | null;
  externalEventId: string | null;
  activityType: string;
  title: string;
  description: string | null;
  status: ActivityStatus;
  startedAt: string | null;
  completedAt: string | null;
  payload: Record<string, unknown> | null;
  createdAt: string;
}

// Asal: model AgentReport di prisma/schema.prisma
export interface AgentReportDto {
  id: string;
  agentId: string;
  summary: string;
  pendingItems: string[] | null;
  urgentItems: string[] | null;
  metrics: { label: string; value: string }[] | null;
  reportDate: string;
  createdAt: string;
}

export interface ActivityDto {
  id: string;
  agentId: string;
  type: string;
  title: string;
  description: string | null;
  status: ActivityStatus;
  occurredAt: string;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
}

export type DecisionValue = 'APPROVED' | 'REJECTED' | 'NOTE';

export interface DecisionDto {
  id: string;
  agentId: string;
  item: string;
  decision: DecisionValue;
  note: string | null;
  decidedByUserId: string | null;
  decidedAt: string;
}

export interface MemberDto {
  userId: string;
  name: string;
  email: string;
  role: WorkspaceRole;
  joinedAt: string;
}

export interface InstructionDto {
  id: string;
  agentId: string;
  text: string;
  createdByUserId: string | null;
  createdAt: string;
}

export interface Page<T> {
  items: T[];
  nextCursor: string | null;
}

export interface AgentOverviewDto {
  agent: AgentDto;
  latestReport: AgentReportDto | null;
  activities: ActivityDto[];
}

export interface DashboardItemDto {
  agentId: string;
  name: string;
  text: string;
  reportDate: string;
}

export interface DashboardSummaryDto {
  totalAgents: number;
  agentsByStatus: Record<AgentStatus, number>;
  waitingItems: DashboardItemDto[];
  urgentItems: DashboardItemDto[];
  counts: {
    waitingAgents: number;
    urgentAgents: number;
  };
  generatedAt: string;
}

export interface WorkspaceDto {
  id: string;
  name: string;
  slug: string;
  role: WorkspaceRole;
  createdAt: string;
  updatedAt: string;
}

// Asal: model AgentConnection di prisma/schema.prisma (tanpa secretHash)
export interface AgentConnectionDto {
  id: string;
  agentId: string;
  connectionType: ConnectionType;
  name: string;
  tokenPrefix: string;
  status: ConnectionStatus;
  lastConnectedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CreatedAgentConnectionDto extends AgentConnectionDto {
  token: string;
}
