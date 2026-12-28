import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { ActivityStatus, Prisma } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import type { CreateDecisionDto, DecisionValue } from './dto/create-decision.dto.js';
import type { CreateInstructionDto } from './dto/create-instruction.dto.js';

export const DECISION_ACTIVITY_TYPE = 'decision';
export const INSTRUCTION_ACTIVITY_TYPE = 'instruction';

export interface InstructionDto {
  id: string;
  agentId: string;
  text: string;
  createdByUserId: string | null;
  createdAt: string;
}

export function toInstructionDto(row: {
  id: string;
  agentId: string;
  payload: unknown;
  createdAt: Date;
}): InstructionDto | null {
  if (typeof row.payload !== 'object' || row.payload === null) return null;
  const raw = row.payload as Record<string, unknown>;
  if (raw.kind !== 'instruction' || typeof raw.text !== 'string') return null;
  return {
    id: row.id,
    agentId: row.agentId,
    text: raw.text,
    createdByUserId: typeof raw.createdByUserId === 'string' ? raw.createdByUserId : null,
    createdAt: row.createdAt.toISOString(),
  };
}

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

  private async rowsAfter(agentId: string, type: string, after: string | undefined, limit: number) {
    let cursorWhere: Prisma.AgentActivityWhereInput = {};
    if (after) {
      const anchor = await this.prisma.agentActivity.findFirst({
        where: { id: after, agentId, activityType: type },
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
    return this.prisma.agentActivity.findMany({
      where: { agentId, activityType: type, ...cursorWhere },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
      take: limit,
    });
  }

  /** Untuk agen: keputusan lama lebih dulu, mulai setelah `after` (id keputusan terakhir yang sudah diterima). */
  async listForAgent(agentId: string, after: string | undefined, limit: number) {
    const rows = await this.rowsAfter(agentId, DECISION_ACTIVITY_TYPE, after, limit);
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

  // ---------- Perintah dari pengguna ke agen ----------

  async createInstruction(workspaceId: string, agentId: string, userId: string, dto: CreateInstructionDto): Promise<InstructionDto> {
    await this.assertAgentInWorkspace(workspaceId, agentId);
    const now = new Date();
    const payload = { kind: 'instruction', text: dto.text, createdByUserId: userId };
    const row = await this.prisma.agentActivity.create({
      data: {
        agentId,
        activityType: INSTRUCTION_ACTIVITY_TYPE,
        title: `Perintah: ${dto.text}`.slice(0, 160),
        description: dto.text.slice(0, 2000),
        status: ActivityStatus.COMPLETED,
        startedAt: now,
        completedAt: now,
        payload: payload as unknown as Prisma.InputJsonValue,
      },
    });
    return toInstructionDto(row)!;
  }

  async listInstructions(workspaceId: string, agentId: string, limit: number): Promise<InstructionDto[]> {
    await this.assertAgentInWorkspace(workspaceId, agentId);
    const rows = await this.prisma.agentActivity.findMany({
      where: { agentId, activityType: INSTRUCTION_ACTIVITY_TYPE },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: limit,
    });
    return rows.map(toInstructionDto).filter((item): item is InstructionDto => item !== null);
  }

  async listInstructionsForAgent(agentId: string, after: string | undefined, limit: number) {
    const rows = await this.rowsAfter(agentId, INSTRUCTION_ACTIVITY_TYPE, after, limit);
    const items = rows.map(toInstructionDto).filter((item): item is InstructionDto => item !== null);
    return {
      instructions: items.map((item) => ({
        instruction_id: item.id,
        text: item.text,
        created_at: item.createdAt,
      })),
      next_after: items.length > 0 ? items[items.length - 1]!.id : (after ?? null),
    };
  }

  /** Profil agen untuk agen itu sendiri: nama, peran, dan instruksi tetap (kolom Tugas di dashboard). */
  async getAgentProfile(agentId: string) {
    const agent = await this.prisma.agent.findUnique({
      where: { id: agentId },
      select: { id: true, name: true, role: true, description: true },
    });
    if (!agent) throw new NotFoundException('Agent tidak ditemukan');
    return { agent_id: agent.id, name: agent.name, role: agent.role, instructions: agent.description };
  }
}
