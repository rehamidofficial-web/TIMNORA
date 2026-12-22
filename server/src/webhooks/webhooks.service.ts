import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ActivityStatus, AgentStatus, Prisma } from '../generated/prisma/client.js';
import type { VerifiedConnection } from '../connections/connections.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { AgentWebhookDto, type WebhookAllowedAgentStatus } from './dto/agent-webhook.dto.js';

export interface WebhookAcceptedResponse {
  accepted: true;
  event_id: string;
  duplicate: boolean;
}

const MAX_FUTURE_SKEW_MS = 5 * 60 * 1000;

function mapAgentStatusToActivityStatus(status: WebhookAllowedAgentStatus): ActivityStatus {
  switch (status) {
    case 'WORKING':
      return ActivityStatus.RUNNING;
    case 'WAITING':
      return ActivityStatus.WAITING;
    case 'COMPLETED':
      return ActivityStatus.COMPLETED;
    case 'ERROR':
      return ActivityStatus.FAILED;
    case 'IDLE':
    default:
      return ActivityStatus.QUEUED;
  }
}

function isUniqueConstraintError(error: unknown): boolean {
  if (error instanceof Prisma.PrismaClientKnownRequestError) {
    return error.code === 'P2002';
  }
  if (typeof error === 'object' && error !== null && 'code' in error) {
    return (error as { code?: unknown }).code === 'P2002';
  }
  return false;
}

@Injectable()
export class WebhooksService {
  constructor(private readonly prisma: PrismaService) {}

  async processAgentEvent(
    verified: VerifiedConnection,
    dto: AgentWebhookDto,
  ): Promise<WebhookAcceptedResponse> {
    const occurredAt = new Date(dto.occurred_at);
    if (Number.isNaN(occurredAt.getTime())) {
      throw new BadRequestException('occurred_at tidak valid');
    }
    if (occurredAt.getTime() - Date.now() > MAX_FUTURE_SKEW_MS) {
      throw new BadRequestException('occurred_at tidak boleh lebih dari 5 menit di masa depan');
    }

    const existingActivity = await this.prisma.agentActivity.findFirst({
      where: {
        agentId: verified.agentId,
        externalEventId: dto.event_id,
      },
      select: { id: true },
    });

    if (existingActivity) {
      return {
        accepted: true,
        event_id: dto.event_id,
        duplicate: true,
      };
    }

    try {
      await this.prisma.$transaction(async (tx) => {
        const agent = await tx.agent.findUnique({
          where: { id: verified.agentId },
          select: {
            id: true,
            externalId: true,
            lastSeenAt: true,
          },
        });

        if (!agent) {
          throw new ForbiddenException('Akses ditolak');
        }

        if (dto.agent_external_id !== undefined && agent.externalId !== dto.agent_external_id) {
          throw new ForbiddenException('Identitas agent tidak cocok');
        }

        const activityTitle = dto.activity?.title ?? dto.event_type;
        const activityType = dto.activity?.activity_type ?? 'status_update';
        const activityDescription = dto.activity?.description ?? null;
        const startedAt = dto.activity?.started_at ? new Date(dto.activity.started_at) : occurredAt;
        const completedAt = dto.activity?.completed_at ? new Date(dto.activity.completed_at) : null;

        await tx.agentActivity.create({
          data: {
            agentId: verified.agentId,
            connectionId: verified.connectionId,
            externalEventId: dto.event_id,
            activityType: activityType.slice(0, 80),
            title: activityTitle.slice(0, 160),
            description: activityDescription ? activityDescription.slice(0, 2000) : null,
            status: mapAgentStatusToActivityStatus(dto.status),
            startedAt,
            completedAt,
          },
        });

        const shouldUpdateStatus =
          !agent.lastSeenAt || occurredAt.getTime() >= agent.lastSeenAt.getTime();

        if (shouldUpdateStatus) {
          await tx.agent.update({
            where: { id: verified.agentId },
            data: {
              status: dto.status as AgentStatus,
              lastSeenAt: occurredAt,
            },
          });
        }

        if (dto.report) {
          await tx.agentReport.create({
            data: {
              agentId: verified.agentId,
              summary: dto.report.summary.slice(0, 4000),
              pendingItems: dto.report.pending_items ?? [],
              urgentItems: dto.report.urgent_items ?? [],
              metrics: dto.report.metrics
                ? dto.report.metrics.map((m) => ({ label: m.label, value: m.value }))
                : [],
              reportDate: occurredAt,
            },
          });
        }
      });

      return {
        accepted: true,
        event_id: dto.event_id,
        duplicate: false,
      };
    } catch (error) {
      if (isUniqueConstraintError(error)) {
        return {
          accepted: true,
          event_id: dto.event_id,
          duplicate: true,
        };
      }
      throw error;
    }
  }
}
