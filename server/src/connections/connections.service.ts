import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ConnectionStatus } from '../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateConnectionDto } from './dto/create-connection.dto.js';
import {
  extractTokenPrefix,
  generateWebhookToken,
  isValidWebhookTokenFormat,
  verifyWebhookTokenHash,
} from './token.util.js';

export interface VerifiedConnection {
  connectionId: string;
  agentId: string;
  officeId: string;
  workspaceId: string;
}

const CONNECTION_SAFE_SELECT = {
  id: true,
  agentId: true,
  connectionType: true,
  name: true,
  tokenPrefix: true,
  status: true,
  lastConnectedAt: true,
  revokedAt: true,
  createdAt: true,
  updatedAt: true,
} as const;

@Injectable()
export class ConnectionsService {
  constructor(private readonly prisma: PrismaService) {}

  private async assertAgentInWorkspace(workspaceId: string, agentId: string) {
    const agent = await this.prisma.agent.findFirst({
      where: {
        id: agentId,
        office: {
          workspaceId,
        },
      },
      select: { id: true },
    });

    if (!agent) {
      throw new NotFoundException('Agent tidak ditemukan');
    }
  }

  async create(workspaceId: string, agentId: string, dto: CreateConnectionDto) {
    await this.assertAgentInWorkspace(workspaceId, agentId);

    const { rawToken, tokenPrefix, secretHash } = generateWebhookToken();
    const name = dto.name && dto.name.length > 0 ? dto.name : 'Default connection';

    const created = await this.prisma.agentConnection.create({
      data: {
        agentId,
        name,
        tokenPrefix,
        secretHash,
        status: ConnectionStatus.ACTIVE,
      },
      select: CONNECTION_SAFE_SELECT,
    });

    return {
      ...created,
      token: rawToken,
    };
  }

  async findAll(workspaceId: string, agentId: string) {
    await this.assertAgentInWorkspace(workspaceId, agentId);

    return this.prisma.agentConnection.findMany({
      where: { agentId },
      orderBy: { createdAt: 'desc' },
      select: CONNECTION_SAFE_SELECT,
    });
  }

  async revoke(workspaceId: string, agentId: string, connectionId: string) {
    await this.assertAgentInWorkspace(workspaceId, agentId);

    const existing = await this.prisma.agentConnection.findFirst({
      where: { id: connectionId, agentId },
      select: CONNECTION_SAFE_SELECT,
    });

    if (!existing) {
      throw new NotFoundException('Koneksi tidak ditemukan');
    }

    if (existing.status === ConnectionStatus.REVOKED) {
      return existing;
    }

    return this.prisma.agentConnection.update({
      where: { id: connectionId },
      data: {
        status: ConnectionStatus.REVOKED,
        revokedAt: new Date(),
      },
      select: CONNECTION_SAFE_SELECT,
    });
  }

  async remove(workspaceId: string, agentId: string, connectionId: string) {
    await this.assertAgentInWorkspace(workspaceId, agentId);
    const existing = await this.prisma.agentConnection.findFirst({
      where: { id: connectionId, agentId },
      select: { id: true },
    });
    if (!existing) {
      throw new NotFoundException('Koneksi tidak ditemukan');
    }
    // Riwayat aktivitas tetap ada (connectionId menjadi kosong), token langsung tidak berlaku.
    await this.prisma.agentConnection.delete({ where: { id: connectionId } });
  }

  async rotate(workspaceId: string, agentId: string, connectionId: string) {
    await this.assertAgentInWorkspace(workspaceId, agentId);

    const { rawToken, tokenPrefix, secretHash } = generateWebhookToken();

    const created = await this.prisma.$transaction(async (tx) => {
      const existing = await tx.agentConnection.findFirst({
        where: { id: connectionId, agentId },
        select: { id: true, name: true, status: true },
      });

      if (!existing) {
        throw new NotFoundException('Koneksi tidak ditemukan');
      }

      if (existing.status === ConnectionStatus.REVOKED) {
        throw new ConflictException('Koneksi sudah dicabut dan tidak dapat dirotasi');
      }

      await tx.agentConnection.update({
        where: { id: connectionId },
        data: {
          status: ConnectionStatus.REVOKED,
          revokedAt: new Date(),
        },
      });

      return tx.agentConnection.create({
        data: {
          agentId,
          name: existing.name,
          tokenPrefix,
          secretHash,
          status: ConnectionStatus.ACTIVE,
        },
        select: CONNECTION_SAFE_SELECT,
      });
    });

    return {
      ...created,
      token: rawToken,
    };
  }

  async verifyToken(rawToken: string): Promise<VerifiedConnection | null> {
    if (!isValidWebhookTokenFormat(rawToken)) {
      return null;
    }

    const tokenPrefix = extractTokenPrefix(rawToken);
    const connection = await this.prisma.agentConnection.findFirst({
      where: { tokenPrefix },
      select: {
        id: true,
        agentId: true,
        secretHash: true,
        status: true,
        agent: {
          select: {
            officeId: true,
            office: {
              select: {
                workspaceId: true,
              },
            },
          },
        },
      },
    });

    if (!connection) {
      return null;
    }

    if (!verifyWebhookTokenHash(rawToken, connection.secretHash)) {
      return null;
    }

    if (connection.status !== ConnectionStatus.ACTIVE) {
      return null;
    }

    await this.prisma.agentConnection.update({
      where: { id: connection.id },
      data: { lastConnectedAt: new Date() },
    });

    return {
      connectionId: connection.id,
      agentId: connection.agentId,
      officeId: connection.agent.officeId,
      workspaceId: connection.agent.office.workspaceId,
    };
  }
}
