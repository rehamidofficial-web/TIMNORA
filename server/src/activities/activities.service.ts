import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { assertOfficeInWorkspace } from '../offices/office-access.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { ActivityQueryDto } from './activity-query.dto.js';

const ACTIVITY_STATUSES = ['IDLE', 'WORKING', 'WAITING', 'COMPLETED', 'ERROR', 'OFFLINE'] as const;
const DASHBOARD_AGENT_LIMIT = 500;
const DASHBOARD_ITEM_LIMIT = 50;

type CursorValue = { t: string; id: string };

export function normalizeTextArray(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];
}

function encodeCursor(value: CursorValue): string {
  return Buffer.from(JSON.stringify(value), 'utf8').toString('base64url');
}

function decodeCursor(value: string): CursorValue {
  try {
    const decoded = Buffer.from(value, 'base64url').toString('utf8');
    const parsed = JSON.parse(decoded) as Partial<CursorValue>;
    if (
      typeof parsed.t !== 'string' ||
      typeof parsed.id !== 'string' ||
      !/^\d{4}-/.test(parsed.t) ||
      !/^[0-9a-f-]{36}$/i.test(parsed.id) ||
      Number.isNaN(Date.parse(parsed.t))
    ) {
      throw new Error('Invalid cursor');
    }
    return { t: parsed.t, id: parsed.id };
  } catch {
    throw new BadRequestException('Cursor tidak valid');
  }
}

@Injectable()
export class ActivitiesService {
  constructor(private readonly prisma: PrismaService) {}

  async findWorkspaceActivities(workspaceId: string, query: ActivityQueryDto) {
    return this.findActivities(workspaceId, query, undefined);
  }

  async findAgentActivities(workspaceId: string, agentId: string, query: ActivityQueryDto) {
    await this.assertAgentInWorkspace(workspaceId, agentId);
    return this.findActivities(workspaceId, query, agentId);
  }

  async findAgentOverview(workspaceId: string, agentId: string) {
    const agent = await this.prisma.agent.findFirst({
      where: { id: agentId, office: { workspaceId } },
    });
    if (!agent) throw new NotFoundException('Agent tidak ditemukan');

    const [latestReport, activities] = await Promise.all([
      this.prisma.agentReport.findFirst({
        where: { agentId },
        orderBy: [{ reportDate: 'desc' }, { id: 'desc' }],
      }),
      this.prisma.agentActivity.findMany({
        where: {
          agentId,
          agent: { office: { workspaceId } },
        },
        orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
        take: 10,
      }),
    ]);

    return {
      agent: this.toAgentDto(agent),
      latestReport: latestReport ? this.toReportDto(latestReport) : null,
      activities: activities.map((activity) => this.toActivityDto(activity)),
    };
  }

  async findDashboardSummary(workspaceId: string, officeId?: string) {
    if (officeId) await assertOfficeInWorkspace(this.prisma, workspaceId, officeId);

    const agents = await this.prisma.agent.findMany({
      where: {
        office: { workspaceId, ...(officeId ? { id: officeId } : {}) },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: DASHBOARD_AGENT_LIMIT,
    });

    const agentsByStatus: Record<(typeof ACTIVITY_STATUSES)[number], number> = {
      IDLE: 0,
      WORKING: 0,
      WAITING: 0,
      COMPLETED: 0,
      ERROR: 0,
      OFFLINE: 0,
    };
    for (const agent of agents) {
      if (agent.status in agentsByStatus) {
        agentsByStatus[agent.status as keyof typeof agentsByStatus] += 1;
      }
    }

    const reports = agents.length
      ? await this.prisma.agentReport.findMany({
          where: { agentId: { in: agents.map((agent) => agent.id) } },
          orderBy: [{ reportDate: 'desc' }, { id: 'desc' }],
        })
      : [];

    const latestByAgent = new Map<string, (typeof reports)[number]>();
    for (const report of reports) {
      if (!latestByAgent.has(report.agentId)) latestByAgent.set(report.agentId, report);
    }

    const waitingItems: Array<{ agentId: string; name: string; text: string; reportDate: string }> = [];
    const urgentItems: Array<{ agentId: string; name: string; text: string; reportDate: string }> = [];
    for (const agent of agents) {
      const report = latestByAgent.get(agent.id);
      if (!report) continue;
      for (const text of normalizeTextArray(report.pendingItems)) {
        if (waitingItems.length < DASHBOARD_ITEM_LIMIT) {
          waitingItems.push({ agentId: agent.id, name: agent.name, text, reportDate: report.reportDate.toISOString() });
        }
      }
      for (const text of normalizeTextArray(report.urgentItems)) {
        if (urgentItems.length < DASHBOARD_ITEM_LIMIT) {
          urgentItems.push({ agentId: agent.id, name: agent.name, text, reportDate: report.reportDate.toISOString() });
        }
      }
    }

    waitingItems.sort((a, b) => Date.parse(b.reportDate) - Date.parse(a.reportDate));
    urgentItems.sort((a, b) => Date.parse(b.reportDate) - Date.parse(a.reportDate));

    return {
      totalAgents: agents.length,
      agentsByStatus,
      waitingItems: waitingItems.slice(0, DASHBOARD_ITEM_LIMIT),
      urgentItems: urgentItems.slice(0, DASHBOARD_ITEM_LIMIT),
      counts: {
        waitingAgents: new Set(waitingItems.map((item) => item.agentId)).size,
        urgentAgents: new Set(urgentItems.map((item) => item.agentId)).size,
      },
      generatedAt: new Date().toISOString(),
    };
  }

  private async findActivities(
    workspaceId: string,
    query: ActivityQueryDto,
    fixedAgentId?: string,
  ) {
    if (fixedAgentId && query.agentId !== undefined) {
      throw new BadRequestException('Filter agentId tidak berlaku pada endpoint ini');
    }
    if (query.officeId) await assertOfficeInWorkspace(this.prisma, workspaceId, query.officeId);
    if (query.agentId) await this.assertAgentInWorkspace(workspaceId, query.agentId);

    const from = query.from ? new Date(query.from) : undefined;
    const to = query.to ? new Date(query.to) : undefined;
    if (from && to && from > to) throw new BadRequestException('from tidak boleh setelah to');
    if (from && to && to.getTime() - from.getTime() > 90 * 24 * 60 * 60 * 1000) {
      throw new BadRequestException('Rentang waktu maksimal 90 hari');
    }

    const cursor = query.cursor ? decodeCursor(query.cursor) : undefined;
    const cursorTime = cursor ? new Date(cursor.t) : undefined;

    const agentId = fixedAgentId ?? query.agentId;
    const startedAtRange: { gte?: Date; lte?: Date } = {};
    if (from) startedAtRange.gte = from;
    if (to) startedAtRange.lte = to;
    const activities = await this.prisma.agentActivity.findMany({
      where: {
        agentId,
        agent: {
          office: {
            workspaceId,
            ...(query.officeId ? { id: query.officeId } : {}),
          },
        },
        ...(from || to ? { startedAt: startedAtRange } : {}),
        ...(cursor && cursorTime
          ? {
              OR: [
                { startedAt: { lt: cursorTime } },
                { startedAt: cursorTime, id: { lt: cursor.id } },
              ],
            }
          : {}),
      },
      orderBy: [{ startedAt: 'desc' }, { id: 'desc' }],
      take: query.limit + 1,
    });

    const hasMore = activities.length > query.limit;
    const items = activities.slice(0, query.limit);
    const last = items[items.length - 1];
    const nextCursor = hasMore && last
      ? encodeCursor({
          t: (last.startedAt ?? last.createdAt).toISOString(),
          id: last.id,
        })
      : null;

    return { items: items.map((activity) => this.toActivityDto(activity)), nextCursor };
  }

  private async assertAgentInWorkspace(workspaceId: string, agentId: string) {
    const agent = await this.prisma.agent.findFirst({
      where: { id: agentId, office: { workspaceId } },
    });
    if (!agent) throw new NotFoundException('Agent tidak ditemukan');
    return agent;
  }

  private toAgentDto(agent: {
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
  }) {
    return {
      id: agent.id,
      officeId: agent.officeId,
      roomId: agent.roomId,
      externalId: agent.externalId,
      name: agent.name,
      role: agent.role,
      description: agent.description,
      status: agent.status,
      avatarConfig: agent.avatarConfig ?? null,
      lastSeenAt: agent.lastSeenAt,
      createdAt: agent.createdAt,
      updatedAt: agent.updatedAt,
    };
  }

  private toActivityDto(activity: {
    id: string;
    agentId: string;
    activityType: string;
    title: string;
    description: string | null;
    status: string;
    startedAt: Date | null;
    completedAt: Date | null;
    createdAt: Date;
  }) {
    return {
      id: activity.id,
      agentId: activity.agentId,
      type: activity.activityType,
      title: activity.title,
      description: activity.description,
      status: activity.status,
      occurredAt: (activity.startedAt ?? activity.createdAt).toISOString(),
      startedAt: activity.startedAt,
      completedAt: activity.completedAt,
      createdAt: activity.createdAt,
    };
  }

  private toReportDto(report: {
    id: string;
    agentId: string;
    summary: string;
    pendingItems: unknown;
    urgentItems: unknown;
    metrics: unknown;
    reportDate: Date;
    createdAt: Date;
  }) {
    return {
      id: report.id,
      agentId: report.agentId,
      summary: report.summary,
      pendingItems: normalizeTextArray(report.pendingItems),
      urgentItems: normalizeTextArray(report.urgentItems),
      metrics: Array.isArray(report.metrics)
        ? report.metrics
            .filter((item): item is { label: unknown; value: unknown } =>
              typeof item === 'object' && item !== null,
            )
            .map((item) => ({
              label: typeof item.label === 'string' ? item.label : '',
              value: typeof item.value === 'string' ? item.value : '',
            }))
        : [],
      reportDate: report.reportDate,
      createdAt: report.createdAt,
    };
  }
}
