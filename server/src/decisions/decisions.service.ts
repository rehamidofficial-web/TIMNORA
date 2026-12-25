import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ActivityStatus, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateDecisionDto, DecisionValue } from './dto/create-decision.dto.js';

export const DECISION_ACTIVITY_TYPE = 'decision';

export interface DecisionDto {
  id: string;
  agentId: string;
  item: string;
  decision: DecisionValue;
  note: string | null;
  decidedByUserId: string | null;
  decidedAt: string;
}

const DECISION_LABEL: Record<DecisionValue, string> = {
  APPROVED: 'Disetujui',
  REJECTED: 'Ditolak',
  NOTE: 'Catatan',
};

interface DecisionPayload {
  kind: 'decision';
  item: string;
  decision: DecisionValue;
  note: string | null;
  decidedByUserId: string | null;
}

function readPayload(value: unknown): DecisionPayload | null {
  if (typeof value !== 'object' || value === null) return null;
  const raw = value as Record<string, unknown>;
  if (raw.kind !== 'decision' || typeof raw.item !== 'string') return null;
  if (raw.decision !== 'APPROVED' && raw.decision !== 'REJECTED' && raw.decision !== 'NOTE') return null;
  return {
    kind: 'decision',
    item: raw.item,
    decision: raw.decision,
    note: typeof raw.note === 'string' ? raw.note : null,
    decidedByUserId: typeof raw.decidedByUserId === 'string' ? raw.decidedByUserId : null,
  };
}

/** Mengubah satu baris aktivitas menjadi keputusan; null bila bukan keputusan yang sah. */
export function toDecisionDto(row: {
  id: string;
  agentId: string;
  payload: unknown;
  createdAt: Date;
}): DecisionDto | null {
  const payload = readPayload(row.payload);
  if (!payload) return null;
  return {
    id: row.id,
    agentId: row.agentId,
    item: payload.item,
    decision: payload.decision,
    note: payload.note,
    decidedByUserId: payload.decidedByUserId,
    decidedAt: row.createdAt.toISOString(),
  };
}

@Injectable()
export class DecisionsService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertAgentInWorkspace(workspaceId: string, agentId: string) {
    const agent = await this.prisma.agent.findFirst({
      where: { id: agentId, office: { workspaceId } },
      select: { id: true },
    });
    if (!agent) throw new NotFoundException('Agent tidak ditemukan');
  }

  async create(workspaceId: string, agentId: string, userId: string, dto: CreateDecisionDto): Promise<DecisionDto> {
    await this.assertAgentInWorkspace(workspaceId, agentId);
    if (dto.decision === 'NOTE' && !dto.note) {
      throw new BadRequestException('Catatan tidak boleh kosong');
    }

    const now = new Date();
    const payload: DecisionPayload = {
      kind: 'decision',
      item: dto.item,
      decision: dto.decision,
      note: dto.note ? dto.note : null,
      decidedByUserId: userId,
    };
    const row = await this.prisma.agentActivity.create({
      data: {
        agentId,
        activityType: DECISION_ACTIVITY_TYPE,
        title: `${DECISION_LABEL[dto.decision]}: ${dto.item}`.slice(0, 160),
        description: dto.note ? dto.note.slice(0, 2000) : null,
        status: ActivityStatus.COMPLETED,
        startedAt: now,
        completedAt: now,
        payload: payload as unknown as Prisma.InputJsonValue,
      },
    });
    return toDecisionDto(row)!;
  }

  /** Untuk tampilan pengguna: keputusan terbaru lebih dulu. */
  async listForWorkspace(workspaceId: string, agentId: string, limit: number): Promise<DecisionDto[]> {
    await this.assertAgentInWorkspace(workspaceId, agentId);
    const rows = await this.prisma.agentActivity.findMany({
      where: { agentId, activityType: DECISION_ACTIVITY_TYPE },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    return rows.map(toDecisionDto).filter((item): item is DecisionDto => item !== null);
  }

  /** Untuk agen: keputusan lama lebih dulu, mulai setelah `after` (id keputusan terakhir yang sudah diterima). */
  async listForAgent(agentId: string, after: string | undefined, limit: number) {
    let cursorWhere: Prisma.AgentActivityWhereInput = {};
    if (after) {
      const anchor = await this.prisma.agentActivity.findFirst({
        where: { id: after, agentId, activityType: DECISION_ACTIVITY_TYPE },
        select: { id: true, createdAt: true },
      });
      if (!anchor) throw new BadRequestException('Parameter after tidak dikenal');
      cursorWhere = {
        OR: [
          { createdAt: { gt: anchor.createdAt } },
          { createdAt: anchor.createdAt, id: { gt: anchor.id } },
        ],
      };
    }
    const rows = await this.prisma.agentActivity.findMany({
      where: { agentId, activityType: DECISION_ACTIVITY_TYPE, ...cursorWhere },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit,
    });
    const items = rows.map(toDecisionDto).filter((item): item is DecisionDto => item !== null);
    return {
      decisions: items.map((item) => ({
        decision_id: item.id,
        item: item.item,
        decision: item.decision,
        note: item.note,
        decided_at: item.decidedAt,
      })),
      next_after: items.length > 0 ? items[items.length - 1]!.id : (after ?? null),
    };
  }
}
