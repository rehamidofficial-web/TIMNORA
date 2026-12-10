import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '../generated/prisma/client.js';
import { assertOfficeInWorkspace, assertRoomInWorkspace } from '../offices/office-access.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { assertWorkspaceMember } from '../workspaces/workspace-access.js';
import { CreateAgentDto } from './dto/create-agent.dto.js';
import { ListAgentsQueryDto } from './dto/list-agents-query.dto.js';
import { UpdateAgentDto } from './dto/update-agent.dto.js';

@Injectable()
export class AgentsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, workspaceId: string, dto: CreateAgentDto) {
    await assertWorkspaceMember(this.prisma, workspaceId, userId, ['OWNER', 'ADMIN']);
    await assertOfficeInWorkspace(this.prisma, workspaceId, dto.officeId);

    if (dto.roomId !== undefined) {
      await assertRoomInWorkspace(this.prisma, workspaceId, dto.roomId);
    }

    const agent = await this.prisma.agent.create({
      data: {
        officeId: dto.officeId,
        name: dto.name,
        role: dto.role,
        ...(dto.roomId !== undefined ? { roomId: dto.roomId } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.externalId !== undefined ? { externalId: dto.externalId } : {}),
        ...(dto.avatarConfig !== undefined ? { avatarConfig: dto.avatarConfig as object } : {}),
      },
    });

    return this.toResponse(agent);
  }

  async findAll(userId: string, workspaceId: string, query: ListAgentsQueryDto) {
    await assertWorkspaceMember(this.prisma, workspaceId, userId);

    if (query.officeRoomId !== undefined) {
      await assertRoomInWorkspace(this.prisma, workspaceId, query.officeRoomId);
    }

    const agents = await this.prisma.agent.findMany({
      where: {
        office: {
          workspaceId,
        },
        ...(query.officeRoomId !== undefined ? { roomId: query.officeRoomId } : {}),
      },
      orderBy: { createdAt: 'desc' },
    });

    return agents.map((agent) => this.toResponse(agent));
  }

  async findOne(userId: string, workspaceId: string, agentId: string) {
    await assertWorkspaceMember(this.prisma, workspaceId, userId);

    const agent = await this.prisma.agent.findFirst({
      where: {
        id: agentId,
        office: {
          workspaceId,
        },
      },
    });

    if (!agent) {
      throw new NotFoundException('Agent tidak ditemukan');
    }

    return this.toResponse(agent);
  }

  async update(userId: string, workspaceId: string, agentId: string, dto: UpdateAgentDto) {
    await assertWorkspaceMember(this.prisma, workspaceId, userId, ['OWNER', 'ADMIN']);

    if (
      dto.roomId === undefined &&
      dto.name === undefined &&
      dto.role === undefined &&
      dto.description === undefined &&
      dto.externalId === undefined &&
      dto.avatarConfig === undefined
    ) {
      throw new BadRequestException('Minimal satu field harus diisi untuk pembaruan');
    }

    if (dto.roomId !== undefined && dto.roomId !== null) {
      await assertRoomInWorkspace(this.prisma, workspaceId, dto.roomId);
    }

    const existing = await this.prisma.agent.findFirst({
      where: {
        id: agentId,
        office: {
          workspaceId,
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('Agent tidak ditemukan');
    }

    const updated = await this.prisma.agent.update({
      where: { id: agentId },
      data: {
        ...(dto.roomId !== undefined ? { roomId: dto.roomId } : {}),
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.role !== undefined ? { role: dto.role } : {}),
        ...(dto.description !== undefined ? { description: dto.description } : {}),
        ...(dto.externalId !== undefined ? { externalId: dto.externalId } : {}),
        ...(dto.avatarConfig !== undefined
          ? {
              avatarConfig:
                dto.avatarConfig === null ? Prisma.JsonNull : (dto.avatarConfig as Prisma.InputJsonValue),
            }
          : {}),
      },
    });

    return this.toResponse(updated);
  }

  async remove(userId: string, workspaceId: string, agentId: string) {
    await assertWorkspaceMember(this.prisma, workspaceId, userId, ['OWNER', 'ADMIN']);

    const existing = await this.prisma.agent.findFirst({
      where: {
        id: agentId,
        office: {
          workspaceId,
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('Agent tidak ditemukan');
    }

    await this.prisma.agent.delete({
      where: { id: agentId },
    });
  }

  private toResponse(agent: {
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
      roomId: agent.roomId ?? null,
      externalId: agent.externalId ?? null,
      name: agent.name,
      role: agent.role,
      description: agent.description ?? null,
      status: agent.status,
      avatarConfig: agent.avatarConfig ?? null,
      lastSeenAt: agent.lastSeenAt ?? null,
      createdAt: agent.createdAt,
      updatedAt: agent.updatedAt,
    };
  }
}
