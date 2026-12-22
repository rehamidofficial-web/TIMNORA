import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { ConnectionsService } from './../src/connections/connections.service.js';
import { PrismaService } from './../src/prisma/prisma.service.js';
import { WebhookRateLimiterService } from './../src/webhooks/rate-limiter.service.js';

interface FakeUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: Date;
}

interface FakeWorkspace {
  id: string;
  name: string;
  slug: string;
  ownerId: string;
  createdAt: Date;
  updatedAt: Date;
}

interface FakeMembership {
  id: string;
  workspaceId: string;
  userId: string;
  role: 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';
}

interface FakeOffice {
  id: string;
  workspaceId: string;
  name: string;
  theme: string;
  layoutConfig: unknown;
  createdAt: Date;
  updatedAt: Date;
}

interface FakeOfficeRoom {
  id: string;
  officeId: string;
  name: string;
  roomType: string;
  positionX: number;
  positionY: number;
  positionZ: number;
  config: unknown;
  createdAt: Date;
  updatedAt: Date;
}

interface FakeAgent {
  id: string;
  officeId: string;
  roomId: string | null;
  externalId: string | null;
  name: string;
  role: string;
  description: string | null;
  status: string;
  avatarConfig: unknown;
  lastSeenAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface FakeAgentConnection {
  id: string;
  agentId: string;
  connectionType: 'WEBHOOK' | 'API';
  name: string;
  tokenPrefix: string;
  secretHash: string;
  status: 'ACTIVE' | 'REVOKED' | 'DISABLED';
  lastConnectedAt: Date | null;
  revokedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

interface FakeAgentActivity {
  id: string;
  agentId: string;
  connectionId: string | null;
  externalEventId: string | null;
  activityType: string;
  title: string;
  description: string | null;
  status: 'QUEUED' | 'RUNNING' | 'WAITING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
  startedAt: Date | null;
  completedAt: Date | null;
  createdAt: Date;
}

interface FakeAgentReport {
  id: string;
  agentId: string;
  summary: string;
  pendingItems: unknown;
  urgentItems: unknown;
  metrics: unknown;
  reportDate: Date;
  createdAt: Date;
}

function createFakePrisma() {
  const users: FakeUser[] = [];
  const workspaces: FakeWorkspace[] = [];
  const memberships: FakeMembership[] = [];
  const offices: FakeOffice[] = [];
  const rooms: FakeOfficeRoom[] = [];
  const agents: FakeAgent[] = [];
  const connections: FakeAgentConnection[] = [];
  const activities: FakeAgentActivity[] = [];
  const reports: FakeAgentReport[] = [];

  const client = {
    $connect: async () => undefined,
    $disconnect: async () => undefined,
    $queryRaw: async () => [{ '?column?': 1 }],
    $transaction: async <T>(fn: (tx: any) => Promise<T>): Promise<T> => {
      const wsSnapshot = [...workspaces];
      const memSnapshot = [...memberships];
      const connSnapshot = connections.map((c) => ({ ...c }));
      const agentSnapshot = agents.map((a) => ({ ...a }));
      const actSnapshot = activities.map((a) => ({ ...a }));
      const repSnapshot = reports.map((r) => ({ ...r }));
      try {
        return await fn(client);
      } catch (err) {
        workspaces.length = 0;
        workspaces.push(...wsSnapshot);
        memberships.length = 0;
        memberships.push(...memSnapshot);
        connections.length = 0;
        connections.push(...connSnapshot);
        agents.length = 0;
        agents.push(...agentSnapshot);
        activities.length = 0;
        activities.push(...actSnapshot);
        reports.length = 0;
        reports.push(...repSnapshot);
        throw err;
      }
    },
    user: {
      create: async ({
        data,
        select,
      }: {
        data: { name: string; email: string; passwordHash: string };
        select?: Record<string, boolean>;
      }) => {
        if (users.some((u) => u.email === data.email)) {
          const err = new Error('Unique constraint failed') as Error & { code: string };
          err.code = 'P2002';
          throw err;
        }
        const record: FakeUser = {
          id: randomUUID(),
          name: data.name,
          email: data.email,
          passwordHash: data.passwordHash,
          createdAt: new Date(),
        };
        users.push(record);
        if (!select) return record;
        return Object.fromEntries(Object.entries(record).filter(([k]) => select[k]));
      },
      findUnique: async ({
        where,
        select,
      }: {
        where: { id?: string; email?: string };
        select?: Record<string, boolean>;
      }) => {
        const found = users.find(
          (u) =>
            (where.id !== undefined && u.id === where.id) ||
            (where.email !== undefined && u.email === where.email),
        );
        if (!found) return null;
        if (!select) return found;
        return Object.fromEntries(Object.entries(found).filter(([k]) => select[k]));
      },
    },
    workspace: {
      create: async ({ data }: { data: { name: string; slug: string; ownerId: string } }) => {
        if (workspaces.some((w) => w.slug === data.slug)) {
          const err = new Error('Unique constraint failed') as Error & { code: string };
          err.code = 'P2002';
          throw err;
        }
        const now = new Date();
        const ws: FakeWorkspace = {
          id: randomUUID(),
          name: data.name,
          slug: data.slug,
          ownerId: data.ownerId,
          createdAt: now,
          updatedAt: now,
        };
        workspaces.push(ws);
        return ws;
      },
      update: async ({ where, data }: { where: { id: string }; data: { name: string } }) => {
        const ws = workspaces.find((w) => w.id === where.id);
        if (!ws) throw new Error('Not found');
        ws.name = data.name;
        ws.updatedAt = new Date();
        return ws;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = workspaces.findIndex((w) => w.id === where.id);
        if (idx === -1) throw new Error('Not found');
        const [removed] = workspaces.splice(idx, 1);
        for (let i = memberships.length - 1; i >= 0; i -= 1) {
          if (memberships[i].workspaceId === where.id) {
            memberships.splice(i, 1);
          }
        }
        for (let i = offices.length - 1; i >= 0; i -= 1) {
          if (offices[i].workspaceId === where.id) {
            offices.splice(i, 1);
          }
        }
        return removed;
      },
    },
    workspaceMember: {
      create: async ({
        data,
      }: {
        data: { workspaceId: string; userId: string; role: FakeMembership['role'] };
      }) => {
        const mem: FakeMembership = {
          id: randomUUID(),
          workspaceId: data.workspaceId,
          userId: data.userId,
          role: data.role,
        };
        memberships.push(mem);
        return mem;
      },
      findMany: async ({
        where,
      }: {
        where: { userId: string };
      }) => {
        return memberships
          .filter((m) => m.userId === where.userId)
          .map((m) => ({
            ...m,
            workspace: workspaces.find((w) => w.id === m.workspaceId)!,
          }))
          .sort((a, b) => b.workspace.createdAt.getTime() - a.workspace.createdAt.getTime());
      },
      findUnique: async ({
        where,
        include,
      }: {
        where: { workspaceId_userId: { workspaceId: string; userId: string } };
        include?: { workspace?: boolean };
      }) => {
        const found = memberships.find(
          (m) =>
            m.workspaceId === where.workspaceId_userId.workspaceId &&
            m.userId === where.workspaceId_userId.userId,
        );
        if (!found) return null;
        if (include?.workspace) {
          return {
            ...found,
            workspace: workspaces.find((w) => w.id === found.workspaceId)!,
          };
        }
        return found;
      },
    },
    office: {
      create: async ({
        data,
      }: {
        data: { workspaceId: string; name: string; theme?: string; layoutConfig?: unknown };
      }) => {
        const now = new Date();
        const office: FakeOffice = {
          id: randomUUID(),
          workspaceId: data.workspaceId,
          name: data.name,
          theme: data.theme ?? 'asli',
          layoutConfig: data.layoutConfig ?? null,
          createdAt: now,
          updatedAt: now,
        };
        offices.push(office);
        return office;
      },
      findMany: async ({
        where,
        orderBy,
      }: {
        where: { workspaceId: string };
        orderBy?: { createdAt?: 'asc' | 'desc' };
      }) => {
        const list = offices.filter((o) => o.workspaceId === where.workspaceId);
        if (orderBy?.createdAt === 'desc') {
          return [...list].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        }
        return list;
      },
      findFirst: async ({ where }: { where: { id: string; workspaceId: string } }) => {
        return offices.find((o) => o.id === where.id && o.workspaceId === where.workspaceId) ?? null;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { name?: string; layoutConfig?: unknown };
      }) => {
        const office = offices.find((o) => o.id === where.id);
        if (!office) throw new Error('Not found');
        if (data.name !== undefined) office.name = data.name;
        if (data.layoutConfig !== undefined) office.layoutConfig = data.layoutConfig;
        office.updatedAt = new Date();
        return office;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = offices.findIndex((o) => o.id === where.id);
        if (idx === -1) throw new Error('Not found');
        const [removed] = offices.splice(idx, 1);
        for (let i = rooms.length - 1; i >= 0; i--) {
          if (rooms[i].officeId === removed.id) rooms.splice(i, 1);
        }
        for (let i = agents.length - 1; i >= 0; i--) {
          if (agents[i].officeId === removed.id) agents.splice(i, 1);
        }
        return removed;
      },
    },
    officeRoom: {
      create: async ({
        data,
      }: {
        data: {
          officeId: string;
          name: string;
          roomType?: string;
          positionX?: number;
          positionY?: number;
          positionZ?: number;
          config?: unknown;
        };
      }) => {
        const now = new Date();
        const room: FakeOfficeRoom = {
          id: randomUUID(),
          officeId: data.officeId,
          name: data.name,
          roomType: data.roomType ?? 'GENERAL',
          positionX: data.positionX ?? 0,
          positionY: data.positionY ?? 0,
          positionZ: data.positionZ ?? 0,
          config: data.config ?? null,
          createdAt: now,
          updatedAt: now,
        };
        rooms.push(room);
        return room;
      },
      findMany: async ({
        where,
        orderBy,
      }: {
        where: { officeId: string; office?: { workspaceId: string } };
        orderBy?: { createdAt: 'asc' | 'desc' };
      }) => {
        const filtered = rooms.filter((r) => {
          if (r.officeId !== where.officeId) return false;
          if (where.office?.workspaceId) {
            const office = offices.find((o) => o.id === r.officeId);
            if (!office || office.workspaceId !== where.office.workspaceId) return false;
          }
          return true;
        });
        if (orderBy?.createdAt === 'desc') {
          return [...filtered].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        }
        return filtered;
      },
      findFirst: async ({
        where,
      }: {
        where: { id: string; officeId?: string; office?: { workspaceId: string } };
      }) => {
        return (
          rooms.find((r) => {
            if (r.id !== where.id) return false;
            if (where.officeId !== undefined && r.officeId !== where.officeId) return false;
            if (where.office?.workspaceId) {
              const office = offices.find((o) => o.id === r.officeId);
              if (!office || office.workspaceId !== where.office.workspaceId) return false;
            }
            return true;
          }) ?? null
        );
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: {
          name?: string;
          roomType?: string;
          positionX?: number;
          positionY?: number;
          positionZ?: number;
          config?: unknown;
        };
      }) => {
        const room = rooms.find((r) => r.id === where.id);
        if (!room) throw new Error('Not found');
        if (data.name !== undefined) room.name = data.name;
        if (data.roomType !== undefined) room.roomType = data.roomType;
        if (data.positionX !== undefined) room.positionX = data.positionX;
        if (data.positionY !== undefined) room.positionY = data.positionY;
        if (data.positionZ !== undefined) room.positionZ = data.positionZ;
        if (data.config !== undefined) room.config = data.config;
        room.updatedAt = new Date();
        return room;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = rooms.findIndex((r) => r.id === where.id);
        if (idx === -1) throw new Error('Not found');
        const [removed] = rooms.splice(idx, 1);
        for (const a of agents) {
          if (a.roomId === removed.id) a.roomId = null;
        }
        return removed;
      },
    },
    agent: {
      create: async ({
        data,
      }: {
        data: {
          officeId: string;
          roomId?: string;
          externalId?: string;
          name: string;
          role: string;
          description?: string;
          avatarConfig?: unknown;
        };
      }) => {
        const now = new Date();
        const agent: FakeAgent = {
          id: randomUUID(),
          officeId: data.officeId,
          roomId: data.roomId ?? null,
          externalId: data.externalId ?? null,
          name: data.name,
          role: data.role,
          description: data.description ?? null,
          status: 'IDLE',
          avatarConfig: data.avatarConfig ?? null,
          lastSeenAt: null,
          createdAt: now,
          updatedAt: now,
        };
        agents.push(agent);
        return agent;
      },
      findUnique: async ({
        where,
        select,
      }: {
        where: { id: string };
        select?: Record<string, boolean>;
      }) => {
        const found = agents.find((a) => a.id === where.id);
        if (!found) return null;
        if (!select) return found;
        return Object.fromEntries(Object.entries(found).filter(([k]) => select[k]));
      },
      findMany: async ({
        where,
        orderBy,
        take,
      }: {
        where: { office?: { workspaceId: string; id?: string }; roomId?: string; id?: string };
        orderBy?: Array<{ createdAt?: 'asc' | 'desc'; id?: 'asc' | 'desc' }> | { createdAt: 'asc' | 'desc'; id?: 'asc' | 'desc' };
        take?: number;
      }) => {
        const filtered = agents.filter((a) => {
          if (where.id !== undefined && a.id !== where.id) return false;
          if (where.office?.workspaceId) {
            const office = offices.find((o) => o.id === a.officeId);
            if (!office || office.workspaceId !== where.office.workspaceId) return false;
          }
          if (where.office?.id !== undefined) {
            if (a.officeId !== where.office.id) return false;
          }
          if (where.roomId !== undefined && a.roomId !== where.roomId) return false;
          return true;
        });
        const order = Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : [];
        if (order.some((item) => item.createdAt === 'desc')) {
          return [...filtered].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        }
        let result = [...filtered];
        if (take !== undefined) result = result.slice(0, take);
        return result;
      },
      findFirst: async ({
        where,
      }: {
        where: { id: string; office?: { workspaceId: string } };
      }) => {
        return (
          agents.find((a) => {
            if (a.id !== where.id) return false;
            if (where.office?.workspaceId) {
              const office = offices.find((o) => o.id === a.officeId);
              if (!office || office.workspaceId !== where.office.workspaceId) return false;
            }
            return true;
          }) ?? null
        );
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: {
          roomId?: string | null;
          externalId?: string | null;
          name?: string;
          role?: string;
          description?: string | null;
          avatarConfig?: unknown;
          status?: 'IDLE' | 'WORKING' | 'WAITING' | 'COMPLETED' | 'ERROR' | 'OFFLINE';
          lastSeenAt?: Date | null;
        };
      }) => {
        const agent = agents.find((a) => a.id === where.id);
        if (!agent) throw new Error('Not found');
        if (data.status !== undefined) agent.status = data.status;
        if (data.lastSeenAt !== undefined) agent.lastSeenAt = data.lastSeenAt;
        if (data.roomId !== undefined) agent.roomId = data.roomId;
        if (data.externalId !== undefined) agent.externalId = data.externalId;
        if (data.name !== undefined) agent.name = data.name;
        if (data.role !== undefined) agent.role = data.role;
        if (data.description !== undefined) agent.description = data.description;
        if (data.avatarConfig !== undefined) agent.avatarConfig = data.avatarConfig;
        agent.updatedAt = new Date();
        return agent;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = agents.findIndex((a) => a.id === where.id);
        if (idx === -1) throw new Error('Not found');
        const [removed] = agents.splice(idx, 1);
        for (let i = connections.length - 1; i >= 0; i -= 1) {
          if (connections[i].agentId === removed.id) {
            connections.splice(i, 1);
          }
        }
        for (let i = reports.length - 1; i >= 0; i -= 1) {
          if (reports[i].agentId === removed.id) {
            reports.splice(i, 1);
          }
        }
        return removed;
      },
    },
    agentConnection: {
      create: async ({
        data,
        select,
      }: {
        data: {
          agentId: string;
          name: string;
          tokenPrefix: string;
          secretHash: string;
          status?: 'ACTIVE' | 'REVOKED' | 'DISABLED';
          connectionType?: 'WEBHOOK' | 'API';
        };
        select?: Record<string, boolean>;
      }) => {
        const now = new Date();
        const record: FakeAgentConnection = {
          id: randomUUID(),
          agentId: data.agentId,
          connectionType: data.connectionType ?? 'WEBHOOK',
          name: data.name,
          tokenPrefix: data.tokenPrefix,
          secretHash: data.secretHash,
          status: data.status ?? 'ACTIVE',
          lastConnectedAt: null,
          revokedAt: null,
          createdAt: now,
          updatedAt: now,
        };
        connections.push(record);
        if (!select) return record;
        return Object.fromEntries(Object.entries(record).filter(([k]) => select[k]));
      },
      findMany: async ({
        where,
        orderBy,
        select,
      }: {
        where: { agentId?: string };
        orderBy?: { createdAt?: 'asc' | 'desc' };
        select?: Record<string, boolean>;
      }) => {
        let list = connections.filter((c) => (where.agentId ? c.agentId === where.agentId : true));
        if (orderBy?.createdAt === 'desc') {
          list = [...list].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        } else if (orderBy?.createdAt === 'asc') {
          list = [...list].sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
        }
        if (!select) return list;
        return list.map((item) => Object.fromEntries(Object.entries(item).filter(([k]) => select[k])));
      },
      findFirst: async ({
        where,
        select,
      }: {
        where: { id?: string; agentId?: string; tokenPrefix?: string };
        select?: Record<string, unknown>;
      }) => {
        const found = connections.find(
          (c) =>
            (where.id === undefined || c.id === where.id) &&
            (where.agentId === undefined || c.agentId === where.agentId) &&
            (where.tokenPrefix === undefined || c.tokenPrefix === where.tokenPrefix),
        );
        if (!found) return null;
        if (!select) return found;
        const result: Record<string, unknown> = {};
        for (const [k, v] of Object.entries(select)) {
          if (k === 'agent' && v && typeof v === 'object') {
            const ag = agents.find((a) => a.id === found.agentId);
            const off = ag ? offices.find((o) => o.id === ag.officeId) : undefined;
            result.agent = ag
              ? {
                officeId: ag.officeId,
                office: off ? { workspaceId: off.workspaceId } : undefined,
              }
              : null;
          } else if (v) {
            result[k] = (found as unknown as Record<string, unknown>)[k];
          }
        }
        return result;
      },
      update: async ({
        where,
        data,
        select,
      }: {
        where: { id: string };
        data: { status?: 'ACTIVE' | 'REVOKED' | 'DISABLED'; revokedAt?: Date | null; lastConnectedAt?: Date | null };
        select?: Record<string, boolean>;
      }) => {
        const conn = connections.find((c) => c.id === where.id);
        if (!conn) throw new Error('Not found');
        if (data.status !== undefined) conn.status = data.status;
        if (data.revokedAt !== undefined) conn.revokedAt = data.revokedAt;
        if (data.lastConnectedAt !== undefined) conn.lastConnectedAt = data.lastConnectedAt;
        conn.updatedAt = new Date();
        if (!select) return conn;
        return Object.fromEntries(Object.entries(conn).filter(([k]) => select[k]));
      },
    },
    agentActivity: {
      findFirst: async ({
        where,
      }: {
        where: { agentId?: string; externalEventId?: string | null };
      }) => {
        return (
          activities.find(
            (a) =>
              (where.agentId === undefined || a.agentId === where.agentId) &&
              (where.externalEventId === undefined || a.externalEventId === where.externalEventId),
          ) ?? null
        );
      },
      findMany: async ({
        where,
        orderBy,
        take,
      }: {
        where: {
          agentId?: string;
          agent?: { office?: { workspaceId: string; id?: string } };
          startedAt?: { gte?: Date; lte?: Date; lt?: Date } | Date;
          OR?: Array<{ startedAt?: { lt?: Date } | Date; id?: { lt: string } }>;
        };
        orderBy?: Array<{ startedAt?: 'asc' | 'desc'; id?: 'asc' | 'desc' }>;
        take?: number;
      }) => {
        let list = activities.filter((a) => {
          if (where.agentId !== undefined && a.agentId !== where.agentId) return false;
          if (where.agent?.office) {
            const agent = agents.find((item) => item.id === a.agentId);
            const office = agent ? offices.find((item) => item.id === agent.officeId) : undefined;
            if (!office || office.workspaceId !== where.agent.office.workspaceId) return false;
            if (where.agent.office.id !== undefined && office.id !== where.agent.office.id) return false;
          }
          const activityTime = a.startedAt ?? a.createdAt;
          if (where.startedAt && !(where.startedAt instanceof Date)) {
            if (where.startedAt.gte && activityTime < where.startedAt.gte) return false;
            if (where.startedAt.lte && activityTime > where.startedAt.lte) return false;
          } else if (where.startedAt instanceof Date && activityTime.getTime() !== where.startedAt.getTime()) {
            return false;
          }
          if (where.OR && where.OR.length > 0) {
            const matched = where.OR.some((part) => {
              if (part.startedAt instanceof Date) {
                if (activityTime.getTime() !== part.startedAt.getTime()) return false;
                return part.id ? a.id < part.id.lt : true;
              }
              if (part.startedAt?.lt) return activityTime < part.startedAt.lt;
              return false;
            });
            if (!matched) return false;
          }
          return true;
        });
        list = [...list].sort((a, b) => {
          const aTime = a.startedAt ?? a.createdAt;
          const bTime = b.startedAt ?? b.createdAt;
          const diff = bTime.getTime() - aTime.getTime();
          return diff !== 0 ? diff : b.id.localeCompare(a.id);
        });
        if (take !== undefined) list = list.slice(0, take);
        return list;
      },
      create: async ({
        data,
      }: {
        data: {
          agentId: string;
          connectionId?: string | null;
          externalEventId?: string | null;
          activityType: string;
          title: string;
          description?: string | null;
          status: 'QUEUED' | 'RUNNING' | 'WAITING' | 'COMPLETED' | 'FAILED' | 'CANCELLED';
          startedAt?: Date | null;
          completedAt?: Date | null;
        };
      }) => {
        if (
          data.connectionId &&
          data.externalEventId &&
          activities.some(
            (a) => a.connectionId === data.connectionId && a.externalEventId === data.externalEventId,
          )
        ) {
          const dupErr = new Error('Unique constraint failed') as Error & { code: string };
          dupErr.code = 'P2002';
          throw dupErr;
        }
        const record: FakeAgentActivity = {
          id: randomUUID(),
          agentId: data.agentId,
          connectionId: data.connectionId ?? null,
          externalEventId: data.externalEventId ?? null,
          activityType: data.activityType,
          title: data.title,
          description: data.description ?? null,
          status: data.status,
          startedAt: data.startedAt ?? null,
          completedAt: data.completedAt ?? null,
          createdAt: new Date(),
        };
        activities.push(record);
        return record;
      },
    },
    agentReport: {
      findFirst: async ({
        where,
        orderBy,
      }: {
        where: { agentId: string };
        orderBy?: Array<{ reportDate?: 'asc' | 'desc'; id?: 'asc' | 'desc' }>;
      }) => {
        const list = reports
          .filter((report) => report.agentId === where.agentId)
          .sort((a, b) => {
            const diff = b.reportDate.getTime() - a.reportDate.getTime();
            return diff !== 0 ? diff : b.id.localeCompare(a.id);
          });
        return list[0] ?? null;
      },
      findMany: async ({
        where,
        orderBy,
      }: {
        where: { agentId?: { in: string[] } };
        orderBy?: Array<{ reportDate?: 'asc' | 'desc'; id?: 'asc' | 'desc' }>;
      }) => {
        const ids = where.agentId?.in;
        const list = reports.filter((report) => !ids || ids.includes(report.agentId));
        return [...list].sort((a, b) => {
          const diff = b.reportDate.getTime() - a.reportDate.getTime();
          return diff !== 0 ? diff : b.id.localeCompare(a.id);
        });
      },
      create: async ({
        data,
      }: {
        data: {
          agentId: string;
          summary: string;
          pendingItems?: unknown;
          urgentItems?: unknown;
          metrics?: unknown;
          reportDate?: Date;
        };
      }) => {
        const record: FakeAgentReport = {
          id: randomUUID(),
          agentId: data.agentId,
          summary: data.summary,
          pendingItems: data.pendingItems ?? null,
          urgentItems: data.urgentItems ?? null,
          metrics: data.metrics ?? null,
          reportDate: data.reportDate ?? new Date(),
          createdAt: new Date(),
        };
        reports.push(record);
        return record;
      },
    },
  };

  return { client, memberships, offices, rooms, agents, connections, activities, reports };
}

describe('App (e2e)', () => {
  let app: INestApplication<App>;
  let fakeMemberships: FakeMembership[];
  let fakeOffices: FakeOffice[];
  let fakeRooms: FakeOfficeRoom[];
  let fakeAgents: FakeAgent[];
  let fakeConnections: FakeAgentConnection[];
  let fakeActivities: FakeAgentActivity[];
  let fakeReports: FakeAgentReport[];

  beforeEach(async () => {
    const fake = createFakePrisma();
    fakeMemberships = fake.memberships;
    fakeOffices = fake.offices;
    fakeRooms = fake.rooms;
    fakeAgents = fake.agents;
    fakeConnections = fake.connections;
    fakeActivities = fake.activities;
    fakeReports = fake.reports;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(fake.client)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  async function registerAndLogin(name: string, email: string) {
    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ name, email, password: 'PasswordKuat123!' })
      .expect(201);

    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: 'PasswordKuat123!' })
      .expect(200);

    return { id: reg.body.id as string, token: login.body.accessToken as string };
  }

  it('/api/v1/health (GET)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200)
      .expect((res) => {
        expect(res.body.status).toBe('ok');
        expect(res.body.service).toBe('timnora-api');
        expect(typeof res.body.time).toBe('string');
      });
  });

  it('register, login, and /auth/me flow', async () => {
    const registerRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        name: 'Budi Santoso',
        email: ' Budi@Example.com ',
        password: 'PasswordKuat123!',
      })
      .expect(201);

    expect(registerRes.body).toMatchObject({
      name: 'Budi Santoso',
      email: 'budi@example.com',
    });
    expect(registerRes.body.id).toBeDefined();
    expect(registerRes.body.passwordHash).toBeUndefined();

    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        name: 'Budi Dua',
        email: 'budi@example.com',
        password: 'PasswordKuat123!',
      })
      .expect(409);

    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        name: 'Pendek',
        email: 'pendek@example.com',
        password: '123',
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        name: 'Asing',
        email: 'asing@example.com',
        password: 'PasswordKuat123!',
        role: 'ADMIN',
      })
      .expect(400);

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'budi@example.com',
        password: 'PasswordKuat123!',
      })
      .expect(200);

    expect(loginRes.body.tokenType).toBe('Bearer');
    expect(loginRes.body.accessToken).toBeDefined();
    expect(loginRes.body.user).toEqual({
      id: registerRes.body.id,
      name: 'Budi Santoso',
      email: 'budi@example.com',
    });
    expect(loginRes.body.user.passwordHash).toBeUndefined();

    const wrongPassRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'budi@example.com',
        password: 'SalahPassword123!',
      })
      .expect(401);

    const unknownEmailRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'tidakada@example.com',
        password: 'PasswordKuat123!',
      })
      .expect(401);

    expect(wrongPassRes.body.message).toBe('Email atau password salah');
    expect(unknownEmailRes.body.message).toBe(wrongPassRes.body.message);

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`)
      .expect(200);

    expect(meRes.body).toEqual({
      id: registerRes.body.id,
      name: 'Budi Santoso',
      email: 'budi@example.com',
    });

    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer token-rusak-tidak-valid')
      .expect(401);

    const jwtService = app.get(JwtService);
    const configService = app.get(ConfigService);
    const expiredToken = await jwtService.signAsync(
      { sub: registerRes.body.id },
      { secret: configService.get<string>('AUTH_SECRET'), expiresIn: '-1s' },
    );

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`)
      .expect(401);
  }, 15000);

  it('workspaces CRUD, isolation, and RBAC flow', async () => {
    await request(app.getHttpServer()).get('/api/v1/workspaces').expect(401);

    const userA = await registerAndLogin('User A', 'usera@example.com');
    const userB = await registerAndLogin('User B', 'userb@example.com');

    // Validasi input & UUID
    await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: '   ' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'a'.repeat(101) })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Valid', extraField: true })
      .expect(400);

    await request(app.getHttpServer())
      .get('/api/v1/workspaces/bukan-uuid')
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(400);

    // Buat workspace & slug unik untuk nama yang sama
    const ws1 = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: ' Kantor Utama ' })
      .expect(201);

    expect(ws1.body).toMatchObject({
      name: 'Kantor Utama',
      slug: 'kantor-utama',
      role: 'OWNER',
    });

    const ws2 = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Kantor Utama' })
      .expect(201);

    expect(ws2.body.slug).not.toBe(ws1.body.slug);
    expect(ws2.body.slug.startsWith('kantor-utama-')).toBe(true);

    // Daftar workspace terisolasi
    const listA = await request(app.getHttpServer())
      .get('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(200);
    expect(listA.body).toHaveLength(2);

    const listB = await request(app.getHttpServer())
      .get('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userB.token}`)
      .expect(200);
    expect(listB.body).toHaveLength(0);

    // User B bukan anggota -> 404 pada GET, PATCH, DELETE
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .expect(404);

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ name: 'Dibajak' })
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .expect(404);

    // Tambahkan User B sebagai MEMBER -> bisa GET, tetapi PATCH & DELETE 403
    fakeMemberships.push({
      id: randomUUID(),
      workspaceId: ws1.body.id,
      userId: userB.id,
      role: 'MEMBER',
    });

    const getAsMember = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .expect(200);
    expect(getAsMember.body.role).toBe('MEMBER');

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ name: 'Ubah Member' })
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .expect(403);

    // Ubah role User B menjadi ADMIN -> boleh PATCH, DELETE tetap 403
    const memB = fakeMemberships.find(
      (m) => m.workspaceId === ws1.body.id && m.userId === userB.id,
    )!;
    memB.role = 'ADMIN';

    const patchAsAdmin = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ name: 'Kantor Admin' })
      .expect(200);
    expect(patchAsAdmin.body.name).toBe('Kantor Admin');
    expect(patchAsAdmin.body.slug).toBe('kantor-utama');

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .expect(403);

    // OWNER PATCH & DELETE sukses, lalu GET -> 404
    const patchAsOwner = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Kantor Final' })
      .expect(200);
    expect(patchAsOwner.body.name).toBe('Kantor Final');
    expect(patchAsOwner.body.slug).toBe('kantor-utama');

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(204);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(404);
  }, 20000);

  it('offices CRUD, RBAC, isolation, validation, and cascade delete', async () => {
    const owner = await registerAndLogin('Owner', 'owner-office@example.com');
    const admin = await registerAndLogin('Admin', 'admin-office@example.com');
    const member = await registerAndLogin('Member', 'member-office@example.com');
    const viewer = await registerAndLogin('Viewer', 'viewer-office@example.com');
    const outsider = await registerAndLogin('Outsider', 'outsider-office@example.com');

    const wsA = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Workspace A' })
      .expect(201);

    const wsB = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Workspace B' })
      .expect(201);

    fakeMemberships.push(
      { id: randomUUID(), workspaceId: wsA.body.id, userId: admin.id, role: 'ADMIN' },
      { id: randomUUID(), workspaceId: wsA.body.id, userId: member.id, role: 'MEMBER' },
      { id: randomUUID(), workspaceId: wsA.body.id, userId: viewer.id, role: 'VIEWER' },
    );

    // Tanpa token -> 401
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .expect(401);

    // ID bukan UUID -> 400
    await request(app.getHttpServer())
      .get('/api/v1/workspaces/bukan-uuid/offices')
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(400);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices/bukan-uuid`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(400);

    // OWNER membuat office -> 201
    const office1 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: '  Kantor Pusat  ', layoutConfig: { grid: 10 } })
      .expect(201);

    expect(office1.body).toMatchObject({
      workspaceId: wsA.body.id,
      name: 'Kantor Pusat',
      theme: 'asli',
      layoutConfig: { grid: 10 },
    });

    // ADMIN boleh membuat office -> 201
    const office2 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ name: 'Kantor Cabang' })
      .expect(201);

    // Office di workspace B
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsB.body.id}/offices`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Kantor Workspace B' })
      .expect(201);

    // MEMBER dan VIEWER ditolak (403) pada aksi tulis
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ name: 'Ditolak' })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ name: 'Ditolak' })
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ name: 'Ditolak' })
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsA.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .expect(403);

    // Daftar hanya berisi office di workspace A, urut terbaru
    const listRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .expect(200);

    expect(listRes.body).toHaveLength(2);
    expect(listRes.body[0].id).toBe(office2.body.id);
    expect(listRes.body[1].id).toBe(office1.body.id);

    // Detail oleh anggota -> 200
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${member.token}`)
      .expect(200);

    // Outsider mendapat 404 di semua endpoint
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .expect(404);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ name: 'Outsider' })
      .expect(404);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .expect(404);

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ name: 'Outsider' })
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsA.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .expect(404);

    // Office dari workspace A tidak bisa diakses lewat workspaceId B -> 404
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsB.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(404);

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsB.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Cross' })
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsB.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(404);

    // Validasi body: nama kosong / terlalu panjang / layoutConfig bukan objek / terlalu besar / field asing -> 400
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: '   ' })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'a'.repeat(101) })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Valid', layoutConfig: [1, 2, 3] })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Valid', layoutConfig: { big: 'x'.repeat(21 * 1024) } })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Valid', workspaceId: wsB.body.id })
      .expect(400);

    // PATCH kosong -> 400
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({})
      .expect(400);

    // PATCH sukses -> 200
    const patched = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ name: 'Kantor Pusat Baru', layoutConfig: { grid: 20 } })
      .expect(200);
    expect(patched.body.name).toBe('Kantor Pusat Baru');
    expect(patched.body.layoutConfig).toEqual({ grid: 20 });

    // DELETE sukses -> 204, lalu GET -> 404
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsA.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(204);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(404);

    // onDelete: Cascade — menghapus workspace ikut menghapus office
    expect(fakeOffices.some((o) => o.workspaceId === wsA.body.id)).toBe(true);
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsA.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(204);
    expect(fakeOffices.some((o) => o.workspaceId === wsA.body.id)).toBe(false);
  }, 20000);

  it('menangani Room CRUD dan isolasi antar office, workspace, serta pengguna', async () => {
    const owner = await registerAndLogin('Owner Room', 'room-owner@example.com');
    const admin = await registerAndLogin('Admin Room', 'room-admin@example.com');
    const member = await registerAndLogin('Member Room', 'room-member@example.com');
    const viewer = await registerAndLogin('Viewer Room', 'room-viewer@example.com');
    const outsider = await registerAndLogin('Outsider Room', 'room-outsider@example.com');

    const wsA = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Workspace A' })
      .expect(201);

    const wsB = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ name: 'Workspace B' })
      .expect(201);

    fakeMemberships.push(
      { id: randomUUID(), workspaceId: wsA.body.id, userId: admin.id, role: 'ADMIN' },
      { id: randomUUID(), workspaceId: wsA.body.id, userId: member.id, role: 'MEMBER' },
      { id: randomUUID(), workspaceId: wsA.body.id, userId: viewer.id, role: 'VIEWER' },
    );

    const officeA1 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Office A1' })
      .expect(201);

    const officeA2 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Office A2' })
      .expect(201);

    const officeB1 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsB.body.id}/offices`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ name: 'Office B1' })
      .expect(201);

    // Tanpa token -> 401
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms`)
      .expect(401);

    // ID bukan UUID -> 400
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/not-a-uuid/offices/${officeA1.body.id}/rooms`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(400);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices/not-a-uuid/rooms`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(400);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms/not-a-uuid`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(400);

    // OWNER dan ADMIN boleh membuat room (201)
    const room1 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        name: '  Engineering Room  ',
        roomType: 'DEV',
        positionX: 10,
        positionY: 0,
        positionZ: 5,
        config: { color: '#3366ff' },
      })
      .expect(201);

    expect(room1.body.name).toBe('Engineering Room');
    expect(room1.body.officeId).toBe(officeA1.body.id);
    expect(room1.body.roomType).toBe('DEV');
    expect(room1.body.positionX).toBe(10);
    expect(room1.body.config).toEqual({ color: '#3366ff' });

    const room2 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ name: 'Design Room' })
      .expect(201);

    const roomOtherOffice = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA2.body.id}/rooms`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Room di Office A2' })
      .expect(201);

    // MEMBER dan VIEWER ditolak (403) pada aksi tulis
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ name: 'Ditolak Member' })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ name: 'Ditolak Viewer' })
      .expect(403);

    // Validasi input: nama kosong, terlalu panjang, config bukan objek, config > 20KB, field asing -> 400
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: '   ' })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'x'.repeat(81) })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Bad Config Array', config: ['invalid'] })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Big Config', config: { blob: 'a'.repeat(21 * 1024) } })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Foreign Field', officeId: officeA2.body.id })
      .expect(400);

    // Daftar hanya berisi room di office itu (semua anggota boleh)
    const listRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .expect(200);

    expect(listRes.body).toHaveLength(2);
    const listedIds = listRes.body.map((r: { id: string }) => r.id);
    expect(listedIds).toContain(room1.body.id);
    expect(listedIds).toContain(room2.body.id);
    expect(listedIds).not.toContain(roomOtherOffice.body.id);

    // Bukan anggota mendapat 404 di semua endpoint
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .expect(404);
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ name: 'Outsider' })
      .expect(404);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms/${room1.body.id}`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .expect(404);
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms/${room1.body.id}`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ name: 'Outsider' })
      .expect(404);
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms/${room1.body.id}`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .expect(404);

    // Room dari office A tidak bisa diakses lewat office A2 (404)
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA2.body.id}/rooms/${room1.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(404);

    // Office dari workspace B tidak bisa dipakai lewat workspaceId A (404)
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices/${officeB1.body.id}/rooms`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(404);

    // PATCH kosong -> 400, PATCH sukses -> 200
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms/${room1.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({})
      .expect(400);

    const updated = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms/${room1.body.id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ name: 'Engineering Updated', positionZ: 12 })
      .expect(200);
    expect(updated.body.name).toBe('Engineering Updated');
    expect(updated.body.positionZ).toBe(12);

    // DELETE sukses -> 204, lalu GET -> 404
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms/${room1.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(204);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}/rooms/${room1.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(404);

    // onDelete: Cascade — menghapus office ikut menghapus room
    expect(fakeRooms.some((r) => r.officeId === officeA1.body.id)).toBe(true);
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA1.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(204);
    expect(fakeRooms.some((r) => r.officeId === officeA1.body.id)).toBe(false);
  }, 20000);

  it('menangani Agent CRUD, isolasi workspace/room, proteksi status, dan onDelete', async () => {
    const owner = await registerAndLogin('Owner Agent', 'agent-owner@example.com');
    const admin = await registerAndLogin('Admin Agent', 'agent-admin@example.com');
    const member = await registerAndLogin('Member Agent', 'agent-member@example.com');
    const viewer = await registerAndLogin('Viewer Agent', 'agent-viewer@example.com');
    const outsider = await registerAndLogin('Outsider Agent', 'agent-outsider@example.com');

    const wsA = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Workspace Agent A' })
      .expect(201);

    const wsB = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ name: 'Workspace Agent B' })
      .expect(201);

    fakeMemberships.push(
      { id: randomUUID(), workspaceId: wsA.body.id, userId: admin.id, role: 'ADMIN' },
      { id: randomUUID(), workspaceId: wsA.body.id, userId: member.id, role: 'MEMBER' },
      { id: randomUUID(), workspaceId: wsA.body.id, userId: viewer.id, role: 'VIEWER' },
    );

    const officeA = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Office A' })
      .expect(201);

    const officeB = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsB.body.id}/offices`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ name: 'Office B' })
      .expect(201);

    const roomA1 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA.body.id}/rooms`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Room A1' })
      .expect(201);

    const roomA2 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA.body.id}/rooms`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Room A2' })
      .expect(201);

    const roomB1 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsB.body.id}/offices/${officeB.body.id}/rooms`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ name: 'Room B1' })
      .expect(201);

    // Tanpa token -> 401
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/agents`)
      .expect(401);

    // ID bukan UUID -> 400
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/not-a-uuid/agents`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(400);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/agents/not-a-uuid`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(400);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/agents?officeRoomId=not-a-uuid`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(400);

    // OWNER dan ADMIN boleh membuat agent (201), status default IDLE
    const agent1 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/agents`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        officeId: officeA.body.id,
        roomId: roomA1.body.id,
        name: '  Coder Bot  ',
        role: 'Backend Engineer',
        description: 'Membantu coding',
        avatarConfig: { color: '#00aa88' },
      })
      .expect(201);

    expect(agent1.body.name).toBe('Coder Bot');
    expect(agent1.body.status).toBe('IDLE');
    expect(agent1.body.roomId).toBe(roomA1.body.id);
    expect(agent1.body.secretHash).toBeUndefined();

    const agent2 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/agents`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        officeId: officeA.body.id,
        name: 'Reviewer Bot',
        role: 'QA',
      })
      .expect(201);

    const agentB = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsB.body.id}/agents`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({
        officeId: officeB.body.id,
        roomId: roomB1.body.id,
        name: 'Outsider Bot',
        role: 'Ops',
      })
      .expect(201);

    // MEMBER dan VIEWER ditolak (403) pada aksi tulis
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/agents`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ officeId: officeA.body.id, name: 'Ditolak', role: 'Dev' })
      .expect(403);
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/agents`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ officeId: officeA.body.id, name: 'Ditolak', role: 'Dev' })
      .expect(403);

    // Body mencoba mengisi status atau field asing -> 400
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/agents`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ officeId: officeA.body.id, name: 'Status Bot', role: 'Dev', status: 'WORKING' })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/agents`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ officeId: officeA.body.id, name: 'Foreign', role: 'Dev', workspaceId: wsA.body.id })
      .expect(400);

    // Validasi nama kosong / terlalu panjang / avatarConfig bukan objek atau > 20KB -> 400
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/agents`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ officeId: officeA.body.id, name: '   ', role: 'Dev' })
      .expect(400);
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/agents`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ officeId: officeA.body.id, name: 'x'.repeat(81), role: 'Dev' })
      .expect(400);
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/agents`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ officeId: officeA.body.id, name: 'Bad Avatar', role: 'Dev', avatarConfig: ['arr'] })
      .expect(400);
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/agents`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({
        officeId: officeA.body.id,
        name: 'Big Avatar',
        role: 'Dev',
        avatarConfig: { blob: 'a'.repeat(21 * 1024) },
      })
      .expect(400);

    // Room dari workspace B tidak bisa dipakai untuk menempatkan agent di workspace A -> 404
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/agents`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ officeId: officeA.body.id, roomId: roomB1.body.id, name: 'Cross Room', role: 'Dev' })
      .expect(404);

    // Daftar hanya berisi agent di workspace A
    const listAll = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/agents`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .expect(200);
    expect(listAll.body).toHaveLength(2);
    expect(listAll.body.map((a: { id: string }) => a.id)).not.toContain(agentB.body.id);

    // Filter ?officeRoomId bekerja
    const listFiltered = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/agents?officeRoomId=${roomA1.body.id}`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .expect(200);
    expect(listFiltered.body).toHaveLength(1);
    expect(listFiltered.body[0].id).toBe(agent1.body.id);

    // Bukan anggota mendapat 404 di semua endpoint
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/agents`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .expect(404);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/agents/${agent1.body.id}`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .expect(404);

    // Agent dari workspace B tidak bisa diakses lewat workspaceId A -> 404
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/agents/${agentB.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(404);

    // PATCH kosong -> 400, PATCH status -> 400, PATCH sukses (pindah room) -> 200
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.body.id}/agents/${agent1.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({})
      .expect(400);
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.body.id}/agents/${agent1.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ status: 'WORKING' })
      .expect(400);

    const patched = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.body.id}/agents/${agent1.body.id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ name: 'Coder Bot v2', roomId: roomA2.body.id })
      .expect(200);
    expect(patched.body.name).toBe('Coder Bot v2');
    expect(patched.body.roomId).toBe(roomA2.body.id);

    // onDelete: SetNull — menghapus roomA2 membuat roomId agent1 menjadi null
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA.body.id}/rooms/${roomA2.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(204);
    const afterRoomDel = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/agents/${agent1.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(200);
    expect(afterRoomDel.body.roomId).toBeNull();

    // DELETE agent2 sukses -> 204, lalu GET -> 404
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsA.body.id}/agents/${agent2.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(204);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/agents/${agent2.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(404);

    // onDelete: Cascade — menghapus officeA ikut menghapus agent1
    expect(fakeAgents.some((a) => a.id === agent1.body.id)).toBe(true);
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsA.body.id}/offices/${officeA.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(204);
    expect(fakeAgents.some((a) => a.id === agent1.body.id)).toBe(false);
  }, 20000);

  it('tabel keamanan: semua endpoint bersarang workspace terjaga untuk 6 peran', async () => {
    const owner = await registerAndLogin('Owner Sec', 'sec-owner@example.com');
    const admin = await registerAndLogin('Admin Sec', 'sec-admin@example.com');
    const member = await registerAndLogin('Member Sec', 'sec-member@example.com');
    const viewer = await registerAndLogin('Viewer Sec', 'sec-viewer@example.com');
    const outsider = await registerAndLogin('Outsider Sec', 'sec-outsider@example.com');

    const ws = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Security Workspace' })
      .expect(201);

    fakeMemberships.push(
      { id: randomUUID(), workspaceId: ws.body.id, userId: admin.id, role: 'ADMIN' },
      { id: randomUUID(), workspaceId: ws.body.id, userId: member.id, role: 'MEMBER' },
      { id: randomUUID(), workspaceId: ws.body.id, userId: viewer.id, role: 'VIEWER' },
    );

    const office = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.body.id}/offices`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Sec Office' })
      .expect(201);

    const room = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.body.id}/offices/${office.body.id}/rooms`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Sec Room' })
      .expect(201);

    const agent = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.body.id}/agents`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ officeId: office.body.id, roomId: room.body.id, name: 'Sec Agent', role: 'QA' })
      .expect(201);

    const connection = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.body.id}/agents/${agent.body.id}/connections`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Sec Connection' })
      .expect(201);

    type RoleKey = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER' | 'OUTSIDER' | 'ANON';
    const tokens: Record<RoleKey, string | null> = {
      OWNER: owner.token,
      ADMIN: admin.token,
      MEMBER: member.token,
      VIEWER: viewer.token,
      OUTSIDER: outsider.token,
      ANON: null,
    };

    interface SecurityRow {
      routeKey: string;
      method: 'get' | 'post' | 'patch' | 'delete';
      buildPath: (ids: {
        wsId: string;
        officeId: string;
        roomId: string;
        agentId: string;
        connectionId: string;
      }) => string;
      body?: Record<string, unknown>;
      expected: Record<RoleKey, number>;
    }

    const readExpected: Record<RoleKey, number> = {
      OWNER: 200,
      ADMIN: 200,
      MEMBER: 200,
      VIEWER: 200,
      OUTSIDER: 404,
      ANON: 401,
    };

    const writeCreateExpected: Record<RoleKey, number> = {
      OWNER: 201,
      ADMIN: 201,
      MEMBER: 403,
      VIEWER: 403,
      OUTSIDER: 404,
      ANON: 401,
    };

    const writeUpdateExpected: Record<RoleKey, number> = {
      OWNER: 200,
      ADMIN: 200,
      MEMBER: 403,
      VIEWER: 403,
      OUTSIDER: 404,
      ANON: 401,
    };

    const writeDeleteExpected: Record<RoleKey, number> = {
      OWNER: 204,
      ADMIN: 204,
      MEMBER: 403,
      VIEWER: 403,
      OUTSIDER: 404,
      ANON: 401,
    };

    const table: SecurityRow[] = [
      {
        routeKey: 'GET /api/v1/workspaces/:workspaceId',
        method: 'get',
        buildPath: ({ wsId }) => `/api/v1/workspaces/${wsId}`,
        expected: readExpected,
      },
      {
        routeKey: 'PATCH /api/v1/workspaces/:workspaceId',
        method: 'patch',
        buildPath: ({ wsId }) => `/api/v1/workspaces/${wsId}`,
        body: { name: 'Sec WS Updated' },
        expected: writeUpdateExpected,
      },
      {
        routeKey: 'POST /api/v1/workspaces/:workspaceId/offices',
        method: 'post',
        buildPath: ({ wsId }) => `/api/v1/workspaces/${wsId}/offices`,
        body: { name: 'New Office' },
        expected: writeCreateExpected,
      },
      {
        routeKey: 'GET /api/v1/workspaces/:workspaceId/offices',
        method: 'get',
        buildPath: ({ wsId }) => `/api/v1/workspaces/${wsId}/offices`,
        expected: readExpected,
      },
      {
        routeKey: 'GET /api/v1/workspaces/:workspaceId/offices/:officeId',
        method: 'get',
        buildPath: ({ wsId, officeId }) => `/api/v1/workspaces/${wsId}/offices/${officeId}`,
        expected: readExpected,
      },
      {
        routeKey: 'PATCH /api/v1/workspaces/:workspaceId/offices/:officeId',
        method: 'patch',
        buildPath: ({ wsId, officeId }) => `/api/v1/workspaces/${wsId}/offices/${officeId}`,
        body: { name: 'Sec Office Updated' },
        expected: writeUpdateExpected,
      },
      {
        routeKey: 'POST /api/v1/workspaces/:workspaceId/offices/:officeId/rooms',
        method: 'post',
        buildPath: ({ wsId, officeId }) => `/api/v1/workspaces/${wsId}/offices/${officeId}/rooms`,
        body: { name: 'New Room' },
        expected: writeCreateExpected,
      },
      {
        routeKey: 'GET /api/v1/workspaces/:workspaceId/offices/:officeId/rooms',
        method: 'get',
        buildPath: ({ wsId, officeId }) => `/api/v1/workspaces/${wsId}/offices/${officeId}/rooms`,
        expected: readExpected,
      },
      {
        routeKey: 'GET /api/v1/workspaces/:workspaceId/offices/:officeId/rooms/:roomId',
        method: 'get',
        buildPath: ({ wsId, officeId, roomId }) =>
          `/api/v1/workspaces/${wsId}/offices/${officeId}/rooms/${roomId}`,
        expected: readExpected,
      },
      {
        routeKey: 'PATCH /api/v1/workspaces/:workspaceId/offices/:officeId/rooms/:roomId',
        method: 'patch',
        buildPath: ({ wsId, officeId, roomId }) =>
          `/api/v1/workspaces/${wsId}/offices/${officeId}/rooms/${roomId}`,
        body: { name: 'Sec Room Updated' },
        expected: writeUpdateExpected,
      },
      {
        routeKey: 'POST /api/v1/workspaces/:workspaceId/agents',
        method: 'post',
        buildPath: ({ wsId }) => `/api/v1/workspaces/${wsId}/agents`,
        body: { officeId: office.body.id, name: 'New Agent', role: 'Dev' },
        expected: writeCreateExpected,
      },
      {
        routeKey: 'GET /api/v1/workspaces/:workspaceId/agents',
        method: 'get',
        buildPath: ({ wsId }) => `/api/v1/workspaces/${wsId}/agents`,
        expected: readExpected,
      },
      {
        routeKey: 'GET /api/v1/workspaces/:workspaceId/agents/:agentId',
        method: 'get',
        buildPath: ({ wsId, agentId }) => `/api/v1/workspaces/${wsId}/agents/${agentId}`,
        expected: readExpected,
      },
      {
        routeKey: 'GET /api/v1/workspaces/:workspaceId/activities',
        method: 'get',
        buildPath: ({ wsId }) => `/api/v1/workspaces/${wsId}/activities`,
        expected: readExpected,
      },
      {
        routeKey: 'GET /api/v1/workspaces/:workspaceId/agents/:agentId/activities',
        method: 'get',
        buildPath: ({ wsId, agentId }) => `/api/v1/workspaces/${wsId}/agents/${agentId}/activities`,
        expected: readExpected,
      },
      {
        routeKey: 'GET /api/v1/workspaces/:workspaceId/agents/:agentId/overview',
        method: 'get',
        buildPath: ({ wsId, agentId }) => `/api/v1/workspaces/${wsId}/agents/${agentId}/overview`,
        expected: readExpected,
      },
      {
        routeKey: 'GET /api/v1/workspaces/:workspaceId/dashboard/summary',
        method: 'get',
        buildPath: ({ wsId }) => `/api/v1/workspaces/${wsId}/dashboard/summary`,
        expected: readExpected,
      },
      {
        routeKey: 'PATCH /api/v1/workspaces/:workspaceId/agents/:agentId',
        method: 'patch',
        buildPath: ({ wsId, agentId }) => `/api/v1/workspaces/${wsId}/agents/${agentId}`,
        body: { name: 'Sec Agent Updated' },
        expected: writeUpdateExpected,
      },
      {
        routeKey: 'DELETE /api/v1/workspaces/:workspaceId/agents/:agentId',
        method: 'delete',
        buildPath: ({ wsId, agentId }) => `/api/v1/workspaces/${wsId}/agents/${agentId}`,
        expected: writeDeleteExpected,
      },
      {
        routeKey: 'DELETE /api/v1/workspaces/:workspaceId/offices/:officeId/rooms/:roomId',
        method: 'delete',
        buildPath: ({ wsId, officeId, roomId }) =>
          `/api/v1/workspaces/${wsId}/offices/${officeId}/rooms/${roomId}`,
        expected: writeDeleteExpected,
      },
      {
        routeKey: 'DELETE /api/v1/workspaces/:workspaceId/offices/:officeId',
        method: 'delete',
        buildPath: ({ wsId, officeId }) => `/api/v1/workspaces/${wsId}/offices/${officeId}`,
        expected: writeDeleteExpected,
      },
      {
        routeKey: 'POST /api/v1/workspaces/:workspaceId/agents/:agentId/connections',
        method: 'post',
        buildPath: ({ wsId, agentId }) => `/api/v1/workspaces/${wsId}/agents/${agentId}/connections`,
        body: { name: 'Table Conn' },
        expected: writeCreateExpected,
      },
      {
        routeKey: 'GET /api/v1/workspaces/:workspaceId/agents/:agentId/connections',
        method: 'get',
        buildPath: ({ wsId, agentId }) => `/api/v1/workspaces/${wsId}/agents/${agentId}/connections`,
        expected: {
          OWNER: 200,
          ADMIN: 200,
          MEMBER: 403,
          VIEWER: 403,
          OUTSIDER: 404,
          ANON: 401,
        },
      },
      {
        routeKey: 'POST /api/v1/workspaces/:workspaceId/agents/:agentId/connections/:connectionId/revoke',
        method: 'post',
        buildPath: ({ wsId, agentId, connectionId }) =>
          `/api/v1/workspaces/${wsId}/agents/${agentId}/connections/${connectionId}/revoke`,
        expected: writeUpdateExpected,
      },
      {
        routeKey: 'POST /api/v1/workspaces/:workspaceId/agents/:agentId/connections/:connectionId/rotate',
        method: 'post',
        buildPath: ({ wsId, agentId, connectionId }) =>
          `/api/v1/workspaces/${wsId}/agents/${agentId}/connections/${connectionId}/rotate`,
        expected: writeCreateExpected,
      },
      {
        routeKey: 'DELETE /api/v1/workspaces/:workspaceId',
        method: 'delete',
        buildPath: ({ wsId }) => `/api/v1/workspaces/${wsId}`,
        expected: {
          OWNER: 204,
          ADMIN: 403,
          MEMBER: 403,
          VIEWER: 403,
          OUTSIDER: 404,
          ANON: 401,
        },
      },
    ];

    const rolesToTest: RoleKey[] = ['ANON', 'OUTSIDER', 'VIEWER', 'MEMBER', 'ADMIN', 'OWNER'];
    for (const row of table) {
      for (const role of rolesToTest) {
        let targetIds = {
          wsId: ws.body.id as string,
          officeId: office.body.id as string,
          roomId: room.body.id as string,
          agentId: agent.body.id as string,
          connectionId: connection.body.id as string,
        };

        if (
          row.routeKey === 'POST /api/v1/workspaces/:workspaceId/agents/:agentId/connections/:connectionId/rotate' &&
          (role === 'ADMIN' || role === 'OWNER')
        ) {
          const tempConn = await request(app.getHttpServer())
            .post(`/api/v1/workspaces/${ws.body.id}/agents/${agent.body.id}/connections`)
            .set('Authorization', `Bearer ${owner.token}`)
            .send({ name: 'Temp Rotate Conn' })
            .expect(201);
          targetIds = { ...targetIds, connectionId: tempConn.body.id };
        }

        // Untuk DELETE yang sukses (ADMIN/OWNER), buat resource baru agar tidak mengganggu sel lain
        if (row.method === 'delete' && (role === 'ADMIN' || role === 'OWNER') && row.expected[role] === 204) {
          if (row.routeKey === 'DELETE /api/v1/workspaces/:workspaceId') {
            const tempWs = await request(app.getHttpServer())
              .post('/api/v1/workspaces')
              .set('Authorization', `Bearer ${owner.token}`)
              .send({ name: 'Temp WS' })
              .expect(201);
            targetIds = { ...targetIds, wsId: tempWs.body.id };
          } else if (row.routeKey === 'DELETE /api/v1/workspaces/:workspaceId/offices/:officeId') {
            const tempOffice = await request(app.getHttpServer())
              .post(`/api/v1/workspaces/${ws.body.id}/offices`)
              .set('Authorization', `Bearer ${owner.token}`)
              .send({ name: 'Temp Office' })
              .expect(201);
            targetIds = { ...targetIds, officeId: tempOffice.body.id };
          } else if (
            row.routeKey === 'DELETE /api/v1/workspaces/:workspaceId/offices/:officeId/rooms/:roomId'
          ) {
            const tempRoom = await request(app.getHttpServer())
              .post(`/api/v1/workspaces/${ws.body.id}/offices/${office.body.id}/rooms`)
              .set('Authorization', `Bearer ${owner.token}`)
              .send({ name: 'Temp Room' })
              .expect(201);
            targetIds = { ...targetIds, roomId: tempRoom.body.id };
          } else if (row.routeKey === 'DELETE /api/v1/workspaces/:workspaceId/agents/:agentId') {
            const tempAgent = await request(app.getHttpServer())
              .post(`/api/v1/workspaces/${ws.body.id}/agents`)
              .set('Authorization', `Bearer ${owner.token}`)
              .send({ officeId: office.body.id, name: 'Temp Agent', role: 'QA' })
              .expect(201);
            targetIds = { ...targetIds, agentId: tempAgent.body.id };
          }
        }

        const req = request(app.getHttpServer())[row.method](row.buildPath(targetIds));
        if (tokens[role]) {
          req.set('Authorization', `Bearer ${tokens[role]}`);
        }
        if (row.body) {
          req.send(row.body);
        }
        const res = await req;
        expect(res.status, `${row.routeKey} [${role}]`).toBe(row.expected[role]);
      }
    }

    // Tes pengaman: pastikan semua rute bersarang :workspaceId yang terdaftar di Express ada di tabel
    const expressApp = app.getHttpAdapter().getInstance() as {
      _router?: { stack?: Array<{ route?: { path?: string; methods?: Record<string, boolean> } }> };
      router?: { stack?: Array<{ route?: { path?: string; methods?: Record<string, boolean> } }> };
    };
    const stack = expressApp._router?.stack ?? expressApp.router?.stack ?? [];
    const registeredWorkspaceRoutes: string[] = [];
    for (const layer of stack) {
      if (layer.route?.path && layer.route.path.includes(':workspaceId')) {
        for (const [method, enabled] of Object.entries(layer.route.methods ?? {})) {
          if (enabled) {
            registeredWorkspaceRoutes.push(`${method.toUpperCase()} ${layer.route.path}`);
          }
        }
      }
    }

    const tableKeys = new Set(table.map((r) => r.routeKey));
    expect(registeredWorkspaceRoutes.length).toBeGreaterThan(0);
    for (const route of registeredWorkspaceRoutes) {
      expect(tableKeys.has(route), `Rute ${route} belum ada di tabel keamanan!`).toBe(true);
    }

    // Rute publik webhook (diamankan token koneksi, bukan JWT/workspace)
    const registeredPublicWebhookRoutes: string[] = [];
    for (const layer of stack) {
      if (layer.route?.path && layer.route.path.includes('/webhooks/')) {
        for (const [method, enabled] of Object.entries(layer.route.methods ?? {})) {
          if (enabled) {
            registeredPublicWebhookRoutes.push(`${method.toUpperCase()} ${layer.route.path}`);
          }
        }
      }
    }
    expect(registeredPublicWebhookRoutes).toEqual(['POST /api/v1/webhooks/agent-events']);
  }, 30000);

  it('alur utuh dua pengguna: daftar, workspace, office, room, agent, isolasi B, dan hapus berantai', async () => {
    const userA = await registerAndLogin('Pengguna A', 'flow-a@example.com');
    const userB = await registerAndLogin('Pengguna B', 'flow-b@example.com');

    // A: /auth/me benar
    const meA = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(200);
    expect(meA.body.id).toBe(userA.id);
    expect(meA.body.email).toBe('flow-a@example.com');

    // A: buat workspace, office, room, agent di room itu
    const wsRes = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Flow WS' })
      .expect(201);
    const wsId = wsRes.body.id as string;

    const officeRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/offices`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Flow Office' })
      .expect(201);
    const officeId = officeRes.body.id as string;

    const roomRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/offices/${officeId}/rooms`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Flow Room', roomType: 'work' })
      .expect(201);
    const roomId = roomRes.body.id as string;

    const agentRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsId}/agents`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Agent Satu', role: 'developer', officeId, roomId })
      .expect(201);
    const agentId = agentRes.body.id as string;
    expect(agentRes.body.roomId).toBe(roomId);

    // A: daftar agent dengan filter ?officeRoomId
    const filteredAgents = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/agents?officeRoomId=${roomId}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(200);
    expect(filteredAgents.body).toHaveLength(1);
    expect(filteredAgents.body[0].id).toBe(agentId);

    // A: ubah nama agent dan pindahkan agent ke tanpa room (null)
    const renamedAgent = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsId}/agents/${agentId}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Agent Satu Baru', roomId: null })
      .expect(200);
    expect(renamedAgent.body.name).toBe('Agent Satu Baru');
    expect(renamedAgent.body.roomId).toBeNull();

    // Kembalikan agent ke room untuk uji hapus berantai room -> agent.roomId null
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsId}/agents/${agentId}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ roomId })
      .expect(200);

    // B (bukan anggota): semua endpoint workspace, office, room, agent milik A -> 404
    await request(app.getHttpServer()).get(`/api/v1/workspaces/${wsId}`).set('Authorization', `Bearer ${userB.token}`).expect(404);
    await request(app.getHttpServer()).post(`/api/v1/workspaces/${wsId}/offices`).set('Authorization', `Bearer ${userB.token}`).send({ name: 'Hack' }).expect(404);
    await request(app.getHttpServer()).get(`/api/v1/workspaces/${wsId}/offices/${officeId}`).set('Authorization', `Bearer ${userB.token}`).expect(404);
    await request(app.getHttpServer()).get(`/api/v1/workspaces/${wsId}/offices/${officeId}/rooms/${roomId}`).set('Authorization', `Bearer ${userB.token}`).expect(404);
    await request(app.getHttpServer()).get(`/api/v1/workspaces/${wsId}/agents/${agentId}`).set('Authorization', `Bearer ${userB.token}`).expect(404);

    // Hapus berantai 1: hapus room -> agent tetap ada dengan roomId null
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsId}/offices/${officeId}/rooms/${roomId}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(204);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/offices/${officeId}/rooms/${roomId}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(404);
    const agentAfterRoomDel = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/agents/${agentId}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(200);
    expect(agentAfterRoomDel.body.roomId).toBeNull();

    // Hapus berantai 2: hapus office -> agent dan room di dalamnya hilang (404)
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsId}/offices/${officeId}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(204);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/offices/${officeId}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(404);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}/agents/${agentId}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(404);

    // Hapus berantai 3: hapus workspace -> workspace hilang (404)
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsId}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(204);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsId}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(404);
  }, 30000);

  it('keamanan autentikasi: email dobel, password pendek, 401 seragam, dan token tidak valid', async () => {
    await registerAndLogin('Auth User', 'auth-sec@example.com');

    // Email dobel -> 409
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ name: 'Auth User 2', email: 'auth-sec@example.com', password: 'PasswordKuat123!' })
      .expect(409);

    // Kata sandi < 10 karakter -> 400
    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ name: 'Short Pass', email: 'short@example.com', password: 'short123' })
      .expect(400);

    // Kata sandi salah vs email tidak dikenal -> 401 dengan pesan SAMA
    const wrongPass = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'auth-sec@example.com', password: 'SalahPassword123!' })
      .expect(401);
    const unknownEmail = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email: 'tidak-ada@example.com', password: 'PasswordKuat123!' })
      .expect(401);
    expect(wrongPass.body.message).toBe(unknownEmail.body.message);

    // Tanpa token -> 401
    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);

    // Token dengan tanda tangan rusak -> 401
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjMifQ.rusak')
      .expect(401);

    // Token milik pengguna yang sudah tidak ada -> 401
    const jwtService = app.get(JwtService);
    const configService = app.get(ConfigService);
    const ghostToken = await jwtService.signAsync(
      { sub: randomUUID(), email: 'ghost@example.com' },
      { secret: configService.getOrThrow<string>('AUTH_SECRET') },
    );
    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${ghostToken}`)
      .expect(401);
  }, 30000);

  it('menangani AgentConnection: buat, daftar tanpa rahasia, revoke idempotent, rotate, isolasi, onDelete, dan verifyToken', async () => {
    const userA = await registerAndLogin('Conn User A', 'conn-a@example.com');
    const userB = await registerAndLogin('Conn User B', 'conn-b@example.com');

    const wsA = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Conn WS A' })
      .expect(201);

    const wsA2 = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Conn WS A2' })
      .expect(201);

    const wsB = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ name: 'Conn WS B' })
      .expect(201);

    const officeA = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Conn Office A' })
      .expect(201);

    const agentA1 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/agents`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ officeId: officeA.body.id, name: 'Conn Agent A1', role: 'Ops' })
      .expect(201);

    const agentA2 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/agents`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ officeId: officeA.body.id, name: 'Conn Agent A2', role: 'QA' })
      .expect(201);

    // 1. Buat koneksi: kembalikan token sekali + Cache-Control no-store, tanpa secretHash
    const createRes = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/agents/${agentA1.body.id}/connections`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Webhook Utama' })
      .expect(201);

    expect(createRes.headers['cache-control']).toBe('no-store');
    expect(createRes.body.token).toMatch(/^tmn_[A-Za-z0-9_-]{43}$/);
    expect(createRes.body.tokenPrefix).toBe(createRes.body.token.slice(0, 12));
    expect(createRes.body.status).toBe('ACTIVE');
    expect(createRes.body.secretHash).toBeUndefined();

    const stored1 = fakeConnections.find((c) => c.id === createRes.body.id);
    expect(stored1).toBeDefined();
    expect(stored1!.secretHash).not.toBe(createRes.body.token);
    expect(stored1!.secretHash).toMatch(/^[0-9a-f]{64}$/);

    // 2. Daftar koneksi: tidak boleh mengandung token maupun secretHash
    const listRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/agents/${agentA1.body.id}/connections`)
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(200);

    expect(listRes.body).toHaveLength(1);
    expect(listRes.body[0].id).toBe(createRes.body.id);
    expect(listRes.body[0].token).toBeUndefined();
    expect(listRes.body[0].secretHash).toBeUndefined();

    // 3. verifyToken: valid -> VerifiedConnection & lastConnectedAt terisi; gagal -> null seragam
    const connectionsService = app.get(ConnectionsService);
    const verified = await connectionsService.verifyToken(createRes.body.token);
    expect(verified).toEqual({
      connectionId: createRes.body.id,
      agentId: agentA1.body.id,
      officeId: officeA.body.id,
      workspaceId: wsA.body.id,
    });
    expect(stored1!.lastConnectedAt).toBeInstanceOf(Date);

    expect(await connectionsService.verifyToken('bukan-token')).toBeNull();
    expect(await connectionsService.verifyToken(`tmn_${'a'.repeat(43)}`)).toBeNull();
    const tampered =
      createRes.body.token.slice(0, -1) + (createRes.body.token.at(-1) === 'a' ? 'b' : 'a');
    expect(await connectionsService.verifyToken(tampered)).toBeNull();

    // 4. Rotate: cabut koneksi lama, buat koneksi aktif baru dengan Cache-Control no-store
    const rotateRes = await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${wsA.body.id}/agents/${agentA1.body.id}/connections/${createRes.body.id}/rotate`,
      )
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(201);

    expect(rotateRes.headers['cache-control']).toBe('no-store');
    expect(rotateRes.body.id).not.toBe(createRes.body.id);
    expect(rotateRes.body.token).toMatch(/^tmn_[A-Za-z0-9_-]{43}$/);
    expect(rotateRes.body.token).not.toBe(createRes.body.token);
    expect(rotateRes.body.status).toBe('ACTIVE');
    expect(rotateRes.body.secretHash).toBeUndefined();

    // Token lama sudah dicabut -> verifyToken mengembalikan null
    expect(await connectionsService.verifyToken(createRes.body.token)).toBeNull();
    // Token baru aktif
    const verifiedNew = await connectionsService.verifyToken(rotateRes.body.token);
    expect(verifiedNew?.connectionId).toBe(rotateRes.body.id);

    // Rotate pada koneksi yang sudah REVOKED -> 409 Conflict
    await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${wsA.body.id}/agents/${agentA1.body.id}/connections/${createRes.body.id}/rotate`,
      )
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(409);

    // 5. Revoke idempotent (2x -> tetap 200 REVOKED)
    const revoke1 = await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${wsA.body.id}/agents/${agentA1.body.id}/connections/${rotateRes.body.id}/revoke`,
      )
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(200);
    expect(revoke1.body.status).toBe('REVOKED');
    expect(revoke1.body.revokedAt).toBeTruthy();

    const revoke2 = await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${wsA.body.id}/agents/${agentA1.body.id}/connections/${rotateRes.body.id}/revoke`,
      )
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(200);
    expect(revoke2.body.status).toBe('REVOKED');
    expect(revoke2.body.revokedAt).toBe(revoke1.body.revokedAt);

    // 6. Isolasi antar agent, antar workspace, dan antar pengguna
    await request(app.getHttpServer())
      .post(
        `/api/v1/workspaces/${wsA.body.id}/agents/${agentA2.body.id}/connections/${rotateRes.body.id}/revoke`,
      )
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(404);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA2.body.id}/agents/${agentA1.body.id}/connections`)
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(404);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/agents/${agentA1.body.id}/connections`)
      .set('Authorization', `Bearer ${userB.token}`)
      .expect(404);

    expect(wsB.body.id).toBeTruthy();

    // 7. onDelete cascade: hapus agent -> koneksi ikut terhapus
    expect(fakeConnections.some((c) => c.agentId === agentA1.body.id)).toBe(true);
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsA.body.id}/agents/${agentA1.body.id}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(204);
    expect(fakeConnections.some((c) => c.agentId === agentA1.body.id)).toBe(false);
  }, 30000);

  it('T16: webhook agent-events autentikasi, validasi, isolasi, idempotensi, dan proteksi log', async () => {
    const userA = await registerAndLogin('Hook Owner A', 'hook-a@example.com');
    const userB = await registerAndLogin('Hook Owner B', 'hook-b@example.com');

    const wsA = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Hook WS A' })
      .expect(201);
    const officeA = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Hook Office A' })
      .expect(201);
    const agentA1 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/agents`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ officeId: officeA.body.id, name: 'Agent A1', role: 'Researcher', externalId: 'ext-a1' })
      .expect(201);
    const agentA2 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/agents`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ officeId: officeA.body.id, name: 'Agent A2', role: 'Writer', externalId: 'ext-a2' })
      .expect(201);

    const wsB = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ name: 'Hook WS B' })
      .expect(201);
    const officeB = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsB.body.id}/offices`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ name: 'Hook Office B' })
      .expect(201);
    const agentB1 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsB.body.id}/agents`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ officeId: officeB.body.id, name: 'Agent B1', role: 'Analyst', externalId: 'ext-b1' })
      .expect(201);

    const connA1 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/agents/${agentA1.body.id}/connections`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Conn A1' })
      .expect(201);
    const tokenA1 = connA1.body.token as string;

    const logSpy = vi.spyOn(console, 'log').mockImplementation(() => undefined);
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    try {
      const validPayload = {
        event_id: 'evt_t16_001',
        event_type: 'agent.activity.updated',
        occurred_at: new Date().toISOString(),
        agent_external_id: 'ext-a1',
        status: 'WORKING',
        activity: {
          title: 'Riset pasar T16',
          description: 'Rahasia isi laporan tidak boleh muncul di log',
          activity_type: 'research',
        },
        report: {
          summary: 'Ringkasan laporan rahasia',
          pending_items: ['Item 1'],
          urgent_items: [],
          metrics: [{ label: 'Sumber', value: '3' }],
        },
      };

      // 1. Laporan valid -> 200, status agent berubah, aktivitas tercatat, lastConnectedAt terisi
      const okRes = await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', `Bearer ${tokenA1}`)
        .send(validPayload)
        .expect(200);

      expect(okRes.body).toEqual({
        accepted: true,
        event_id: 'evt_t16_001',
        duplicate: false,
      });
      expect(Object.keys(okRes.body).sort()).toEqual(['accepted', 'duplicate', 'event_id']);

      const updatedAgentA1 = fakeAgents.find((a) => a.id === agentA1.body.id);
      expect(updatedAgentA1?.status).toBe('WORKING');
      expect(fakeActivities).toHaveLength(1);
      expect(fakeActivities[0].externalEventId).toBe('evt_t16_001');
      expect(fakeActivities[0].connectionId).toBe(connA1.body.id);
      const updatedConnA1 = fakeConnections.find((c) => c.id === connA1.body.id);
      expect(updatedConnA1?.lastConnectedAt).toBeTruthy();

      // 2. Laporan ganda -> 200 duplicate: true, tidak menambah baris
      const dupRes = await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', `Bearer ${tokenA1}`)
        .send(validPayload)
        .expect(200);
      expect(dupRes.body).toEqual({
        accepted: true,
        event_id: 'evt_t16_001',
        duplicate: true,
      });
      expect(fakeActivities).toHaveLength(1);

      // 3. Laporan lebih lama tidak menimpa status lebih baru
      const olderPayload = {
        ...validPayload,
        event_id: 'evt_t16_older',
        occurred_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
        status: 'IDLE',
      };
      await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', `Bearer ${tokenA1}`)
        .send(olderPayload)
        .expect(200);
      expect(fakeAgents.find((a) => a.id === agentA1.body.id)?.status).toBe('WORKING');

      // 4. Isolasi: token A1 mengirim agent_external_id milik A2 atau B1 -> 403
      await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', `Bearer ${tokenA1}`)
        .send({ ...validPayload, event_id: 'evt_t16_iso1', agent_external_id: 'ext-a2' })
        .expect(403);
      expect(fakeAgents.find((a) => a.id === agentA2.body.id)?.status).toBe('IDLE');

      await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', `Bearer ${tokenA1}`)
        .send({ ...validPayload, event_id: 'evt_t16_iso2', agent_external_id: 'ext-b1' })
        .expect(403);
      expect(fakeAgents.find((a) => a.id === agentB1.body.id)?.status).toBe('IDLE');

      // 5. Autentikasi gagal: semua memberi 401 yang identik
      const oneCharDiff = tokenA1.slice(0, -1) + (tokenA1.endsWith('a') ? 'b' : 'a');
      const authFailureRequests = [
        request(app.getHttpServer()).post('/api/v1/webhooks/agent-events').send(validPayload),
        request(app.getHttpServer())
          .post('/api/v1/webhooks/agent-events')
          .set('Authorization', `Basic ${tokenA1}`)
          .send(validPayload),
        request(app.getHttpServer())
          .post('/api/v1/webhooks/agent-events')
          .set('Authorization', 'Bearer tmn_wh_randominvalidtoken1234567890')
          .send(validPayload),
        request(app.getHttpServer())
          .post('/api/v1/webhooks/agent-events')
          .set('Authorization', `Bearer ${oneCharDiff}`)
          .send(validPayload),
        request(app.getHttpServer())
          .post('/api/v1/webhooks/agent-events')
          .set('Authorization', `Bearer ${userA.token}`)
          .send(validPayload),
      ];

      const authResponses = await Promise.all(authFailureRequests);
      const baselineBody = authResponses[0].body;
      for (const res of authResponses) {
        expect(res.status).toBe(401);
        expect(res.headers['www-authenticate']).toBe('Bearer');
        expect(res.body).toEqual(baselineBody);
      }

      // Token koneksi tidak lolos di endpoint pengguna biasa
      await request(app.getHttpServer())
        .get('/api/v1/workspaces')
        .set('Authorization', `Bearer ${tokenA1}`)
        .expect(401);

      // Rotate: token lama 401 identik, token baru 200
      const rotated = await request(app.getHttpServer())
        .post(`/api/v1/workspaces/${wsA.body.id}/agents/${agentA1.body.id}/connections/${connA1.body.id}/rotate`)
        .set('Authorization', `Bearer ${userA.token}`)
        .expect(201);
      const rotatedToken = rotated.body.token as string;

      const oldAfterRotate = await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', `Bearer ${tokenA1}`)
        .send(validPayload);
      expect(oldAfterRotate.status).toBe(401);
      expect(oldAfterRotate.headers['www-authenticate']).toBe('Bearer');
      expect(oldAfterRotate.body).toEqual(baselineBody);

      await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', `Bearer ${rotatedToken}`)
        .send({ ...validPayload, event_id: 'evt_t16_after_rotate' })
        .expect(200);

      // Revoke: token dicabut 401 identik
      await request(app.getHttpServer())
        .post(`/api/v1/workspaces/${wsA.body.id}/agents/${agentA1.body.id}/connections/${rotated.body.id}/revoke`)
        .set('Authorization', `Bearer ${userA.token}`)
        .expect(200);
      const afterRevoke = await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', `Bearer ${rotatedToken}`)
        .send(validPayload);
      expect(afterRevoke.status).toBe(401);
      expect(afterRevoke.headers['www-authenticate']).toBe('Bearer');
      expect(afterRevoke.body).toEqual(baselineBody);

      // 6. Tabel validasi payload (12 baris) -> semua 400
      const connA2 = await request(app.getHttpServer())
        .post(`/api/v1/workspaces/${wsA.body.id}/agents/${agentA2.body.id}/connections`)
        .set('Authorization', `Bearer ${userA.token}`)
        .send({ name: 'Conn A2' })
        .expect(201);
      const tokenA2 = connA2.body.token as string;
      const activitiesBeforeValidation = fakeActivities.length;

      const invalidPayloads: Array<{ name: string; body: Record<string, unknown> }> = [
        { name: 'event_id hilang', body: { event_type: 'a', occurred_at: new Date().toISOString(), status: 'IDLE' } },
        { name: 'event_id kosong', body: { event_id: '   ', event_type: 'a', occurred_at: new Date().toISOString(), status: 'IDLE' } },
        { name: 'event_id > 128', body: { event_id: 'x'.repeat(129), event_type: 'a', occurred_at: new Date().toISOString(), status: 'IDLE' } },
        { name: 'status OFFLINE ditolak', body: { event_id: 'e1', event_type: 'a', occurred_at: new Date().toISOString(), status: 'OFFLINE' } },
        { name: 'status enum salah', body: { event_id: 'e2', event_type: 'a', occurred_at: new Date().toISOString(), status: 'UNKNOWN' } },
        { name: 'occurred_at bukan ISO', body: { event_id: 'e3', event_type: 'a', occurred_at: 'bukan-tanggal', status: 'IDLE' } },
        { name: 'occurred_at > 5 menit masa depan', body: { event_id: 'e4', event_type: 'a', occurred_at: new Date(Date.now() + 10 * 60 * 1000).toISOString(), status: 'IDLE' } },
        { name: 'activity.title > 160', body: { event_id: 'e5', event_type: 'a', occurred_at: new Date().toISOString(), status: 'IDLE', activity: { title: 't'.repeat(161) } } },
        { name: 'report.pending_items > 50', body: { event_id: 'e6', event_type: 'a', occurred_at: new Date().toISOString(), status: 'IDLE', report: { summary: 'ok', pending_items: Array.from({ length: 51 }, () => 'item') } } },
        { name: 'field asing', body: { event_id: 'e7', event_type: 'a', occurred_at: new Date().toISOString(), status: 'IDLE', extraField: true } },
        { name: 'tipe salah pada status', body: { event_id: 'e8', event_type: 'a', occurred_at: new Date().toISOString(), status: 123 } },
        { name: 'body kosong', body: {} },
      ];

      for (const row of invalidPayloads) {
        const res = await request(app.getHttpServer())
          .post('/api/v1/webhooks/agent-events')
          .set('Authorization', `Bearer ${tokenA2}`)
          .send(row.body);
        expect(res.status, `Validasi gagal untuk: ${row.name}`).toBe(400);
      }

      const nonJsonRes = await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', `Bearer ${tokenA2}`)
        .set('Content-Type', 'application/json')
        .send('bukan-json{');
      expect(nonJsonRes.status, 'Validasi gagal untuk: body bukan JSON').toBe(400);

      expect(fakeActivities.length).toBe(activitiesBeforeValidation);

      // 7. Payload terlalu besar (> 100kb) -> 413
      await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', `Bearer ${tokenA2}`)
        .send({
          event_id: 'evt_too_large',
          event_type: 'agent.activity.updated',
          occurred_at: new Date().toISOString(),
          status: 'WORKING',
          report: { summary: 'a'.repeat(120 * 1024) },
        })
        .expect(413);

      // 8. Tidak ada token atau isi laporan di output log
      const allLogs = [
        ...logSpy.mock.calls.flat(),
        ...warnSpy.mock.calls.flat(),
        ...errorSpy.mock.calls.flat(),
      ]
        .map((v) => String(v))
        .join('\n');
      expect(allLogs).not.toContain(tokenA1);
      expect(allLogs).not.toContain(rotatedToken);
      expect(allLogs).not.toContain('Rahasia isi laporan');
      expect(allLogs).not.toContain('Ringkasan laporan rahasia');
    } finally {
      logSpy.mockRestore();
      warnSpy.mockRestore();
      errorSpy.mockRestore();
    }
  }, 30000);

  async function setupWebhookAgent(email: string, externalId = 'ext-t17-1') {
    const user = await registerAndLogin('T17 Owner', email);
    const ws = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${user.token}`)
      .send({ name: `WS ${email}` })
      .expect(201);
    const office = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.body.id}/offices`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ name: 'Office T17' })
      .expect(201);
    const agent = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.body.id}/agents`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ officeId: office.body.id, name: 'Agent T17', role: 'Worker', externalId })
      .expect(201);
    const conn = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ws.body.id}/agents/${agent.body.id}/connections`)
      .set('Authorization', `Bearer ${user.token}`)
      .send({ name: 'Conn T17' })
      .expect(201);
    return {
      userToken: user.token,
      workspaceId: ws.body.id as string,
      officeId: office.body.id as string,
      agentId: agent.body.id as string,
      connectionId: conn.body.id as string,
      token: conn.body.token as string,
    };
  }

  it('T17: laporan yang sama dikirim 2 kali -> pertama duplicate false, kedua duplicate true, aktivitas 1 baris', async () => {
    const ctx = await setupWebhookAgent('t17-dup@example.com');
    const payload = {
      event_id: 'evt_t17_dup_1',
      event_type: 'agent.activity.updated',
      occurred_at: new Date().toISOString(),
      status: 'WORKING',
      activity: { title: 'Tugas T17' },
    };

    const first = await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send(payload)
      .expect(200);
    expect(first.body).toEqual({ accepted: true, event_id: 'evt_t17_dup_1', duplicate: false });

    const second = await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send(payload)
      .expect(200);
    expect(second.body).toEqual({ accepted: true, event_id: 'evt_t17_dup_1', duplicate: true });
    expect(fakeActivities.filter((a) => a.externalEventId === 'evt_t17_dup_1')).toHaveLength(1);
  }, 20000);

  it('T17: event_id sama dengan isi berbeda (status lain) -> duplicate true, status agent dan lastSeenAt tidak berubah', async () => {
    const ctx = await setupWebhookAgent('t17-first-wins@example.com');
    const firstTime = new Date(Date.now() - 60_000).toISOString();
    const secondTime = new Date().toISOString();

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send({
        event_id: 'evt_t17_fw_1',
        event_type: 'agent.activity.updated',
        occurred_at: firstTime,
        status: 'WORKING',
      })
      .expect(200);

    const agentBefore = fakeAgents.find((a) => a.id === ctx.agentId)!;
    const lastSeenBefore = agentBefore.lastSeenAt?.toISOString();

    const dupRes = await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send({
        event_id: 'evt_t17_fw_1',
        event_type: 'agent.activity.completed',
        occurred_at: secondTime,
        status: 'COMPLETED',
      })
      .expect(200);

    expect(dupRes.body).toEqual({ accepted: true, event_id: 'evt_t17_fw_1', duplicate: true });
    const agentAfter = fakeAgents.find((a) => a.id === ctx.agentId)!;
    expect(agentAfter.status).toBe('WORKING');
    expect(agentAfter.lastSeenAt?.toISOString()).toBe(lastSeenBefore);
    expect(fakeActivities.filter((a) => a.externalEventId === 'evt_t17_fw_1')).toHaveLength(1);
  }, 20000);

  it('T17: pengiriman bersamaan (Promise.all) 5 laporan identik -> tepat 1 baris aktivitas, tidak ada 500, tepat 1 duplicate false', async () => {
    const ctx = await setupWebhookAgent('t17-race@example.com');
    const payload = {
      event_id: 'evt_t17_race_1',
      event_type: 'agent.activity.updated',
      occurred_at: new Date().toISOString(),
      status: 'WORKING',
    };

    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app.getHttpServer())
          .post('/api/v1/webhooks/agent-events')
          .set('Authorization', `Bearer ${ctx.token}`)
          .send(payload),
      ),
    );

    expect(responses.every((r) => r.status === 200)).toBe(true);
    const nonDuplicates = responses.filter((r) => r.body.duplicate === false);
    const duplicates = responses.filter((r) => r.body.duplicate === true);
    expect(nonDuplicates).toHaveLength(1);
    expect(duplicates).toHaveLength(4);
    expect(fakeActivities.filter((a) => a.externalEventId === 'evt_t17_race_1')).toHaveLength(1);
  }, 20000);

  it('T17: event_id sama pada token koneksi baru setelah rotate -> dianggap duplikat per agent', async () => {
    const ctx = await setupWebhookAgent('t17-rotate@example.com');
    const payload = {
      event_id: 'evt_t17_rotate_1',
      event_type: 'agent.activity.updated',
      occurred_at: new Date().toISOString(),
      status: 'WORKING',
    };

    const first = await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send(payload)
      .expect(200);
    expect(first.body.duplicate).toBe(false);

    const rotated = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${ctx.workspaceId}/agents/${ctx.agentId}/connections/${ctx.connectionId}/rotate`)
      .set('Authorization', `Bearer ${ctx.userToken}`)
      .expect(201);

    const second = await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${rotated.body.token}`)
      .send({ ...payload, status: 'ERROR' })
      .expect(200);
    expect(second.body).toEqual({ accepted: true, event_id: 'evt_t17_rotate_1', duplicate: true });
    expect(fakeActivities.filter((a) => a.externalEventId === 'evt_t17_rotate_1')).toHaveLength(1);
    expect(fakeAgents.find((a) => a.id === ctx.agentId)?.status).toBe('WORKING');
  }, 20000);

  it('T17: event_id sama dari agent berbeda tidak saling mengganggu', async () => {
    const ctxA = await setupWebhookAgent('t17-agent-a@example.com', 'ext-a');
    const ctxB = await setupWebhookAgent('t17-agent-b@example.com', 'ext-b');
    const payload = {
      event_id: 'evt_t17_shared_id',
      event_type: 'agent.activity.updated',
      occurred_at: new Date().toISOString(),
      status: 'WORKING',
    };

    const resA = await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctxA.token}`)
      .send(payload)
      .expect(200);
    const resB = await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctxB.token}`)
      .send(payload)
      .expect(200);

    expect(resA.body.duplicate).toBe(false);
    expect(resB.body.duplicate).toBe(false);
    expect(fakeActivities.filter((a) => a.externalEventId === 'evt_t17_shared_id')).toHaveLength(2);
  }, 20000);

  it('T17: laporan lama yang baru dicatat tetapi tidak menimpa status', async () => {
    const ctx = await setupWebhookAgent('t17-older@example.com');
    const newerTime = new Date().toISOString();
    const olderTime = new Date(Date.now() - 3600_000).toISOString();

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send({
        event_id: 'evt_t17_newer',
        event_type: 'agent.activity.updated',
        occurred_at: newerTime,
        status: 'WORKING',
      })
      .expect(200);

    const olderRes = await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send({
        event_id: 'evt_t17_older',
        event_type: 'agent.activity.updated',
        occurred_at: olderTime,
        status: 'IDLE',
      })
      .expect(200);

    expect(olderRes.body.duplicate).toBe(false);
    expect(fakeAgents.find((a) => a.id === ctx.agentId)?.status).toBe('WORKING');
    expect(fakeActivities.filter((a) => a.agentId === ctx.agentId)).toHaveLength(2);
  }, 20000);

  it('T17: validasi ketat event_type (nilai sah lolos, nilai tidak valid memberi 400)', async () => {
    const ctx = await setupWebhookAgent('t17-event-type@example.com');
    const base = {
      occurred_at: new Date().toISOString(),
      status: 'IDLE',
    };

    const validTypes = ['agent.started', 'agent.activity.updated', 'agent_1.task.step_2.done'];
    for (let i = 0; i < validTypes.length; i++) {
      await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', `Bearer ${ctx.token}`)
        .send({ ...base, event_id: `evt_valid_${i}`, event_type: validTypes[i] })
        .expect(200);
    }

    const invalidTypes: unknown[] = [
      'Agent.activity.updated',
      'agent.activity updated',
      ' agent.activity.updated',
      'agent.activity.updated!',
      '',
      'a',
      'a.b.c.d.e',
      '.agent.started',
      'agent.started.',
      'a'.repeat(40) + '.' + 'b'.repeat(40),
      123,
    ];

    for (let i = 0; i < invalidTypes.length; i++) {
      await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', `Bearer ${ctx.token}`)
        .send({ ...base, event_id: `evt_invalid_${i}`, event_type: invalidTypes[i] })
        .expect(400);
    }
  }, 20000);

  it('T18: per koneksi melebihi batas -> 429 dengan Retry-After bilangan bulat dan tidak mengubah DB tiruan', async () => {
    const ctx = await setupWebhookAgent('t18-conn-limit@example.com');
    const limiter = app.get(WebhookRateLimiterService);
    limiter.reset();
    Object.assign(limiter, { perConnectionLimit: 2, windowSeconds: 60 });

    const makePayload = (id: string) => ({
      event_id: id,
      event_type: 'agent.activity.updated',
      occurred_at: new Date().toISOString(),
      status: 'WORKING',
    });

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send(makePayload('evt_t18_1'))
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send(makePayload('evt_t18_2'))
      .expect(200);

    const activitiesBefore = fakeActivities.length;
    const blocked = await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send(makePayload('evt_t18_3'));

    expect(blocked.status).toBe(429);
    expect(Number.isInteger(Number(blocked.headers['retry-after']))).toBe(true);
    expect(Number(blocked.headers['retry-after'])).toBeGreaterThanOrEqual(1);
    expect(blocked.body.message).toBe('Terlalu banyak permintaan');
    expect(fakeActivities.length).toBe(activitiesBefore);
  }, 20000);

  it('T18: koneksi lain tetap bisa mengirim saat koneksi pertama kena batas 429', async () => {
    const ctxA = await setupWebhookAgent('t18-iso-a@example.com', 'ext-t18-a');
    const ctxB = await setupWebhookAgent('t18-iso-b@example.com', 'ext-t18-b');
    const limiter = app.get(WebhookRateLimiterService);
    limiter.reset();
    Object.assign(limiter, { perConnectionLimit: 1, windowSeconds: 60 });

    const payload = (id: string) => ({
      event_id: id,
      event_type: 'agent.activity.updated',
      occurred_at: new Date().toISOString(),
      status: 'WORKING',
    });

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctxA.token}`)
      .send(payload('evt_t18_a1'))
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctxA.token}`)
      .send(payload('evt_t18_a2'))
      .expect(429);

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctxB.token}`)
      .send(payload('evt_t18_b1'))
      .expect(200);
  }, 20000);

  it('T18: setelah jendela berlalu koneksi pertama bisa mengirim lagi', async () => {
    const ctx = await setupWebhookAgent('t18-window@example.com');
    const limiter = app.get(WebhookRateLimiterService);
    limiter.reset();
    Object.assign(limiter, { perConnectionLimit: 1, windowSeconds: 10 });

    let fakeNow = Date.now();
    const nowSpy = vi.spyOn(Date, 'now').mockImplementation(() => fakeNow);
    try {
      await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', `Bearer ${ctx.token}`)
        .send({
          event_id: 'evt_t18_w1',
          event_type: 'agent.activity.updated',
          occurred_at: new Date(fakeNow).toISOString(),
          status: 'WORKING',
        })
        .expect(200);

      await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', `Bearer ${ctx.token}`)
        .send({
          event_id: 'evt_t18_w2',
          event_type: 'agent.activity.updated',
          occurred_at: new Date(fakeNow).toISOString(),
          status: 'WORKING',
        })
        .expect(429);

      fakeNow += 11_000;

      await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', `Bearer ${ctx.token}`)
        .send({
          event_id: 'evt_t18_w3',
          event_type: 'agent.activity.updated',
          occurred_at: new Date(fakeNow).toISOString(),
          status: 'WORKING',
        })
        .expect(200);
    } finally {
      nowSpy.mockRestore();
    }
  }, 20000);

  it('T18: laporan duplikat dan payload tidak valid tetap menghabiskan jatah per koneksi', async () => {
    const ctx = await setupWebhookAgent('t18-dup-invalid@example.com');
    const limiter = app.get(WebhookRateLimiterService);
    limiter.reset();
    Object.assign(limiter, { perConnectionLimit: 2, windowSeconds: 60 });

    const valid = {
      event_id: 'evt_t18_dup',
      event_type: 'agent.activity.updated',
      occurred_at: new Date().toISOString(),
      status: 'WORKING',
    };

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send(valid)
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send({ ...valid, event_type: 'INVALID' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send(valid)
      .expect(429);
  }, 20000);

  it('T18: kegagalan autentikasi per IP -> 401 identik sampai ambang, lalu 429, lalu pulih setelah jendela berlalu', async () => {
    const ctx = await setupWebhookAgent('t18-auth-fail@example.com');
    const limiter = app.get(WebhookRateLimiterService);
    limiter.reset();
    Object.assign(limiter, { authFailMax: 2, authFailWindowSeconds: 10, perIpLimit: 100 });

    let fakeNow = Date.now();
    const nowSpy = vi.spyOn(Date, 'now').mockImplementation(() => fakeNow);
    try {
      const fail1 = await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', 'Bearer tmn_wh_invalid_1')
        .send({});
      const fail2 = await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', 'Bearer tmn_wh_invalid_2')
        .send({});
      expect(fail1.status).toBe(401);
      expect(fail2.status).toBe(401);
      expect(fail1.body).toEqual(fail2.body);

      const blockedValid = await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', `Bearer ${ctx.token}`)
        .send({
          event_id: 'evt_t18_blocked_by_ip',
          event_type: 'agent.activity.updated',
          occurred_at: new Date(fakeNow).toISOString(),
          status: 'WORKING',
        });
      expect(blockedValid.status).toBe(429);
      expect(blockedValid.body.message).toBe('Terlalu banyak permintaan');

      fakeNow += 11_000;

      await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', `Bearer ${ctx.token}`)
        .send({
          event_id: 'evt_t18_recovered',
          event_type: 'agent.activity.updated',
          occurred_at: new Date(fakeNow).toISOString(),
          status: 'WORKING',
        })
        .expect(200);
    } finally {
      nowSpy.mockRestore();
    }
  }, 20000);

  it('T18: isi 429 identik antar lapis, tidak bocor token, dan endpoint lain tidak terkena', async () => {
    const ctx = await setupWebhookAgent('t18-shape@example.com');
    const limiter = app.get(WebhookRateLimiterService);
    limiter.reset();
    Object.assign(limiter, { perConnectionLimit: 1, authFailMax: 1, windowSeconds: 60, authFailWindowSeconds: 60 });

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send({
        event_id: 'evt_t18_shape_1',
        event_type: 'agent.activity.updated',
        occurred_at: new Date().toISOString(),
        status: 'WORKING',
      })
      .expect(200);
    const connBlocked = await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send({
        event_id: 'evt_t18_shape_2',
        event_type: 'agent.activity.updated',
        occurred_at: new Date().toISOString(),
        status: 'WORKING',
      });
    expect(connBlocked.status).toBe(429);

    limiter.reset();
    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', 'Bearer tmn_wh_wrong')
      .send({})
      .expect(401);
    const ipBlocked = await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send({});
    expect(ipBlocked.status).toBe(429);

    expect(connBlocked.body).toEqual(ipBlocked.body);
    expect(JSON.stringify(connBlocked.body)).not.toContain(ctx.token);

    await request(app.getHttpServer())
      .get('/api/v1/workspaces')
      .set('Authorization', `Bearer ${ctx.userToken}`)
      .expect(200);
  }, 20000);

  it('T18-Report: laporan dengan report -> tepat 1 AgentReport tersimpan dengan field yang benar', async () => {
    const ctx = await setupWebhookAgent('t18r-create@example.com');
    const occurredAt = new Date().toISOString();

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send({
        event_id: 'evt_t18r_1',
        event_type: 'agent.activity.updated',
        occurred_at: occurredAt,
        status: 'WORKING',
        report: {
          summary: 'Ringkasan laporan lengkap',
          pending_items: ['Tugas A', 'Tugas B'],
          urgent_items: ['Kendala X'],
          metrics: [{ label: 'Selesai', value: '5' }],
        },
      })
      .expect(200);

    const agentReports = fakeReports.filter((r) => r.agentId === ctx.agentId);
    expect(agentReports).toHaveLength(1);
    expect(agentReports[0].summary).toBe('Ringkasan laporan lengkap');
    expect(agentReports[0].pendingItems).toEqual(['Tugas A', 'Tugas B']);
    expect(agentReports[0].urgentItems).toEqual(['Kendala X']);
    expect(agentReports[0].metrics).toEqual([{ label: 'Selesai', value: '5' }]);
    expect(agentReports[0].reportDate.toISOString()).toBe(occurredAt);
  }, 20000);

  it('T18-Report: laporan tanpa report -> tidak ada AgentReport baru', async () => {
    const ctx = await setupWebhookAgent('t18r-noreport@example.com');
    const before = fakeReports.length;

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send({
        event_id: 'evt_t18r_norep',
        event_type: 'agent.activity.updated',
        occurred_at: new Date().toISOString(),
        status: 'WORKING',
      })
      .expect(200);

    expect(fakeReports.length).toBe(before);
  }, 20000);

  it('T18-Report: laporan duplikat (event_id sama) -> tetap 1 AgentReport, tidak ditimpa walau isi berbeda', async () => {
    const ctx = await setupWebhookAgent('t18r-dup@example.com');

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send({
        event_id: 'evt_t18r_dup',
        event_type: 'agent.activity.updated',
        occurred_at: new Date().toISOString(),
        status: 'WORKING',
        report: { summary: 'Ringkasan pertama' },
      })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send({
        event_id: 'evt_t18r_dup',
        event_type: 'agent.activity.updated',
        occurred_at: new Date().toISOString(),
        status: 'COMPLETED',
        report: { summary: 'Ringkasan kedua yang harus diabaikan' },
      })
      .expect(200);

    const agentReports = fakeReports.filter((r) => r.agentId === ctx.agentId);
    expect(agentReports).toHaveLength(1);
    expect(agentReports[0].summary).toBe('Ringkasan pertama');
  }, 20000);

  it('T18-Report: pengiriman serentak (Promise.all) 5 laporan identik dengan report -> tepat 1 AgentReport dan 1 aktivitas', async () => {
    const ctx = await setupWebhookAgent('t18r-race@example.com');
    const payload = {
      event_id: 'evt_t18r_race',
      event_type: 'agent.activity.updated',
      occurred_at: new Date().toISOString(),
      status: 'WORKING',
      report: { summary: 'Laporan serentak' },
    };

    const responses = await Promise.all(
      Array.from({ length: 5 }, () =>
        request(app.getHttpServer())
          .post('/api/v1/webhooks/agent-events')
          .set('Authorization', `Bearer ${ctx.token}`)
          .send(payload),
      ),
    );

    expect(responses.every((r) => r.status === 200)).toBe(true);
    expect(fakeActivities.filter((a) => a.externalEventId === 'evt_t18r_race')).toHaveLength(1);
    expect(fakeReports.filter((r) => r.agentId === ctx.agentId)).toHaveLength(1);
  }, 20000);

  it('T18-Report: atomik -> jika pencatatan report gagal, aktivitas dan status agent tidak berubah', async () => {
    const ctx = await setupWebhookAgent('t18r-atomic@example.com');
    const prisma = app.get(PrismaService) as unknown as {
      agentReport: { create: (...args: unknown[]) => Promise<unknown> };
    };
    const origCreate = prisma.agentReport.create;
    prisma.agentReport.create = async () => {
      throw new Error('Simulasi gagal simpan report');
    };

    try {
      const res = await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', `Bearer ${ctx.token}`)
        .send({
          event_id: 'evt_t18r_atomic',
          event_type: 'agent.activity.updated',
          occurred_at: new Date().toISOString(),
          status: 'WORKING',
          report: { summary: 'Akan gagal' },
        });
      expect(res.status).toBe(500);
      expect(fakeActivities.filter((a) => a.externalEventId === 'evt_t18r_atomic')).toHaveLength(0);
      expect(fakeAgents.find((a) => a.id === ctx.agentId)?.status).toBe('IDLE');
    } finally {
      prisma.agentReport.create = origCreate;
    }
  }, 20000);

  it('T18-Report: laporan lama yang baru dicatat dengan reportDate=occurred_at tetapi status agent tidak ditimpa', async () => {
    const ctx = await setupWebhookAgent('t18r-older@example.com');
    const newerTime = new Date().toISOString();
    const olderTime = new Date(Date.now() - 3600_000).toISOString();

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send({
        event_id: 'evt_t18r_newer',
        event_type: 'agent.activity.updated',
        occurred_at: newerTime,
        status: 'WORKING',
        report: { summary: 'Laporan terbaru' },
      })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send({
        event_id: 'evt_t18r_older',
        event_type: 'agent.activity.updated',
        occurred_at: olderTime,
        status: 'IDLE',
        report: { summary: 'Laporan lama' },
      })
      .expect(200);

    expect(fakeAgents.find((a) => a.id === ctx.agentId)?.status).toBe('WORKING');
    expect(fakeReports.filter((r) => r.agentId === ctx.agentId)).toHaveLength(2);
  }, 20000);

  it('T18-Report: isolasi -> report agent A tidak muncul untuk agent B, event_id sama menyimpan report sendiri', async () => {
    const ctxA = await setupWebhookAgent('t18r-iso-a@example.com', 'ext-r-a');
    const ctxB = await setupWebhookAgent('t18r-iso-b@example.com', 'ext-r-b');

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctxA.token}`)
      .send({
        event_id: 'evt_t18r_shared',
        event_type: 'agent.activity.updated',
        occurred_at: new Date().toISOString(),
        status: 'WORKING',
        report: { summary: 'Report A' },
      })
      .expect(200);

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctxB.token}`)
      .send({
        event_id: 'evt_t18r_shared',
        event_type: 'agent.activity.updated',
        occurred_at: new Date().toISOString(),
        status: 'WORKING',
        report: { summary: 'Report B' },
      })
      .expect(200);

    expect(fakeReports.filter((r) => r.agentId === ctxA.agentId).map((r) => r.summary)).toEqual(['Report A']);
    expect(fakeReports.filter((r) => r.agentId === ctxB.agentId).map((r) => r.summary)).toEqual(['Report B']);
  }, 20000);

  it('T18-Report: menghapus agent menghapus report-nya (onDelete Cascade)', async () => {
    const ctx = await setupWebhookAgent('t18r-cascade@example.com');

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send({
        event_id: 'evt_t18r_cas',
        event_type: 'agent.activity.updated',
        occurred_at: new Date().toISOString(),
        status: 'WORKING',
        report: { summary: 'Akan terhapus' },
      })
      .expect(200);
    expect(fakeReports.filter((r) => r.agentId === ctx.agentId)).toHaveLength(1);

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${ctx.workspaceId}/agents/${ctx.agentId}`)
      .set('Authorization', `Bearer ${ctx.userToken}`)
      .expect(204);

    expect(fakeReports.filter((r) => r.agentId === ctx.agentId)).toHaveLength(0);
  }, 20000);

  it('T18-Report: permintaan yang ditolak (401, 400, 413, 429) tidak membuat AgentReport', async () => {
    const ctx = await setupWebhookAgent('t18r-rejected@example.com');
    const before = fakeReports.length;

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', 'Bearer tmn_wh_invalid')
      .send({
        event_id: 'evt_t18r_401',
        event_type: 'agent.activity.updated',
        occurred_at: new Date().toISOString(),
        status: 'WORKING',
        report: { summary: '401' },
      })
      .expect(401);

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send({
        event_id: 'evt_t18r_400',
        event_type: 'INVALID',
        occurred_at: new Date().toISOString(),
        status: 'WORKING',
        report: { summary: '400' },
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send({
        event_id: 'evt_t18r_413',
        event_type: 'agent.activity.updated',
        occurred_at: new Date().toISOString(),
        status: 'WORKING',
        report: { summary: 'x'.repeat(120 * 1024) },
      })
      .expect(413);

    const limiter = app.get(WebhookRateLimiterService);
    limiter.reset();
    Object.assign(limiter, { perConnectionLimit: 1, windowSeconds: 60 });
    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send({
        event_id: 'evt_t18r_429_ok',
        event_type: 'agent.activity.updated',
        occurred_at: new Date().toISOString(),
        status: 'WORKING',
      })
      .expect(200);
    await request(app.getHttpServer())
      .post('/api/v1/webhooks/agent-events')
      .set('Authorization', `Bearer ${ctx.token}`)
      .send({
        event_id: 'evt_t18r_429_blocked',
        event_type: 'agent.activity.updated',
        occurred_at: new Date().toISOString(),
        status: 'WORKING',
        report: { summary: '429' },
      })
      .expect(429);

    expect(fakeReports.length).toBe(before);
  }, 20000);

  it('T19: aktivitas agen berpaginasi, overview report terbaru, dan dashboard tanpa kebocoran', async () => {
    const ctx = await setupWebhookAgent('t19-dashboard@example.com', 't19-ext-a');

    const now = Date.now();
    const times = [5, 4, 3, 2, 1].map((hoursAgo) =>
      new Date(now - hoursAgo * 60 * 60 * 1000).toISOString(),
    );
    for (let i = 0; i < times.length; i += 1) {
      await request(app.getHttpServer())
        .post('/api/v1/webhooks/agent-events')
        .set('Authorization', `Bearer ${ctx.token}`)
        .send({
          event_id: `evt_t19_${i + 1}`,
          event_type: 'agent.activity.updated',
          occurred_at: times[i],
          status: i === 4 ? 'WAITING' : 'WORKING',
          activity: {
            title: `Aktivitas ${i + 1}`,
            description: i === 4 ? '<b>tetap teks biasa</b>' : `Deskripsi ${i + 1}`,
          },
          ...(i === 4
            ? {
                report: {
                  summary: 'Ringkasan terbaru',
                  pending_items: ['Tunggu verifikasi'],
                  urgent_items: ['Periksa kegagalan'],
                },
              }
            : i === 2
              ? {
                  report: {
                    summary: 'Ringkasan lama',
                    pending_items: ['Item lama'],
                    urgent_items: ['Urgent lama'],
                  },
                }
              : {}),
        })
        .expect((res) => {
          if (res.status !== 200) {
            throw new Error(`T19 webhook gagal: ${JSON.stringify(res.body.message ?? res.body)}`);
          }
        });
    }

    let cursor: string | null = null;
    const collected: Array<{ id: string; title: string }> = [];
    do {
      const page: any = await request(app.getHttpServer())
        .get(`/api/v1/workspaces/${ctx.workspaceId}/agents/${ctx.agentId}/activities`)
        .set('Authorization', `Bearer ${ctx.userToken}`)
        .query({ limit: 2, ...(cursor ? { cursor } : {}) })
        .expect(200);
      expect(page.headers['cache-control']).toBe('no-store');
      collected.push(...page.body.items);
      cursor = page.body.nextCursor;
    } while (cursor);

    expect(collected).toHaveLength(5);
    expect(new Set(collected.map((item) => item.id)).size).toBe(5);
    expect(collected[0].title).toBe('Aktivitas 5');

    const workspacePage = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ctx.workspaceId}/activities`)
      .set('Authorization', `Bearer ${ctx.userToken}`)
      .query({ agentId: ctx.agentId, officeId: ctx.officeId, limit: 100 })
      .expect(200);
    expect(workspacePage.body.items).toHaveLength(5);

    const rangePage = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ctx.workspaceId}/agents/${ctx.agentId}/activities`)
      .set('Authorization', `Bearer ${ctx.userToken}`)
      .query({ from: times[1], to: times[3] })
      .expect(200);
    expect(rangePage.body.items).toHaveLength(3);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ctx.workspaceId}/agents/${ctx.agentId}/activities`)
      .set('Authorization', `Bearer ${ctx.userToken}`)
      .query({ from: times[3], to: times[1] })
      .expect(400);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ctx.workspaceId}/activities`)
      .set('Authorization', `Bearer ${ctx.userToken}`)
      .query({ cursor: 'rusak' })
      .expect(400);
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ctx.workspaceId}/activities`)
      .set('Authorization', `Bearer ${ctx.userToken}`)
      .query({ parameterAsing: 'x' })
      .expect(400);

    const overview = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ctx.workspaceId}/agents/${ctx.agentId}/overview`)
      .set('Authorization', `Bearer ${ctx.userToken}`)
      .expect(200);
    expect(overview.headers['cache-control']).toBe('no-store');
    expect(overview.body.latestReport.summary).toBe('Ringkasan terbaru');
    expect(overview.body.latestReport.pendingItems).toEqual(['Tunggu verifikasi']);
    expect(overview.body.activities).toHaveLength(5);
    expect(JSON.stringify(overview.body)).not.toContain('secretHash');
    expect(JSON.stringify(overview.body)).not.toContain('tokenPrefix');
    expect(JSON.stringify(overview.body)).not.toContain('connectionId');

    const dashboard = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ctx.workspaceId}/dashboard/summary`)
      .set('Authorization', `Bearer ${ctx.userToken}`)
      .query({ officeId: ctx.officeId })
      .expect(200);
    expect(dashboard.headers['cache-control']).toBe('no-store');
    expect(dashboard.body.agentsByStatus).toMatchObject({
      IDLE: 0,
      WORKING: 0,
      WAITING: 1,
      COMPLETED: 0,
      ERROR: 0,
      OFFLINE: 0,
    });
    expect(dashboard.body.waitingItems.map((item: { text: string }) => item.text)).toContain('Tunggu verifikasi');
    expect(dashboard.body.urgentItems.map((item: { text: string }) => item.text)).not.toContain('Urgent lama');
    expect(dashboard.body.generatedAt).toEqual(expect.any(String));

    const outsider = await registerAndLogin('T19 Outsider', 't19-outsider@example.com');
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ctx.workspaceId}/dashboard/summary`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .expect(404);
  }, 30000);
});
