import { randomBytes } from 'node:crypto';
import {
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { CreateWorkspaceDto } from './dto/create-workspace.dto.js';
import { UpdateWorkspaceDto } from './dto/update-workspace.dto.js';

const MAX_SLUG_LENGTH = 120;
const MAX_SLUG_ATTEMPTS = 5;

export function buildWorkspaceSlug(name: string, suffix?: string): string {
  const base = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  const normalizedBase = base || 'workspace';
  if (!suffix) {
    return normalizedBase.slice(0, MAX_SLUG_LENGTH).replace(/-+$/g, '') || 'workspace';
  }

  const cleanSuffix = suffix.toLowerCase().replace(/[^a-z0-9]/g, '');
  const maxBaseLen = Math.max(1, MAX_SLUG_LENGTH - cleanSuffix.length - 1);
  const trimmedBase = normalizedBase.slice(0, maxBaseLen).replace(/-+$/g, '') || 'w';
  return `${trimmedBase}-${cleanSuffix}`;
}

@Injectable()
export class WorkspacesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, dto: CreateWorkspaceDto) {
    for (let attempt = 0; attempt < MAX_SLUG_ATTEMPTS; attempt += 1) {
      const suffix = attempt === 0 ? undefined : randomBytes(3).toString('hex');
      const slug = buildWorkspaceSlug(dto.name, suffix);

      try {
        const result = await this.prisma.$transaction(async (tx) => {
          const workspace = await tx.workspace.create({
            data: {
              name: dto.name,
              slug,
              ownerId: userId,
            },
          });

          const membership = await tx.workspaceMember.create({
            data: {
              workspaceId: workspace.id,
              userId,
              role: 'OWNER',
            },
          });

          return {
            id: workspace.id,
            name: workspace.name,
            slug: workspace.slug,
            role: membership.role,
            createdAt: workspace.createdAt,
            updatedAt: workspace.updatedAt,
          };
        });

        return result;
      } catch (error: unknown) {
        const isUniqueError =
          typeof error === 'object' &&
          error !== null &&
          'code' in error &&
          (error as { code?: string }).code === 'P2002';

        if (isUniqueError && attempt < MAX_SLUG_ATTEMPTS - 1) {
          continue;
        }
        if (isUniqueError) {
          throw new ConflictException('Gagal membuat slug workspace yang unik.');
        }
        throw error;
      }
    }

    throw new ConflictException('Gagal membuat workspace.');
  }

  async findAll(userId: string) {
    const memberships = await this.prisma.workspaceMember.findMany({
      where: { userId },
      include: {
        workspace: true,
      },
      orderBy: {
        workspace: {
          createdAt: 'desc',
        },
      },
    });

    return memberships.map((m) => ({
      id: m.workspace.id,
      name: m.workspace.name,
      slug: m.workspace.slug,
      role: m.role,
      createdAt: m.workspace.createdAt,
      updatedAt: m.workspace.updatedAt,
    }));
  }

  async findOne(userId: string, workspaceId: string) {
    const membership = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId,
        },
      },
      include: {
        workspace: true,
      },
    });

    if (!membership) {
      throw new NotFoundException('Workspace tidak ditemukan');
    }

    return {
      id: membership.workspace.id,
      name: membership.workspace.name,
      slug: membership.workspace.slug,
      role: membership.role,
      createdAt: membership.workspace.createdAt,
      updatedAt: membership.workspace.updatedAt,
    };
  }

  async update(userId: string, workspaceId: string, dto: UpdateWorkspaceDto) {
    const membership = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId,
        },
      },
    });

    if (!membership) {
      throw new NotFoundException('Workspace tidak ditemukan');
    }

    if (membership.role !== 'OWNER' && membership.role !== 'ADMIN') {
      throw new ForbiddenException('Anda tidak memiliki izin untuk mengubah workspace ini');
    }

    const updated = await this.prisma.workspace.update({
      where: { id: workspaceId },
      data: { name: dto.name },
    });

    return {
      id: updated.id,
      name: updated.name,
      slug: updated.slug,
      role: membership.role,
      createdAt: updated.createdAt,
      updatedAt: updated.updatedAt,
    };
  }

  async remove(userId: string, workspaceId: string): Promise<void> {
    const membership = await this.prisma.workspaceMember.findUnique({
      where: {
        workspaceId_userId: {
          workspaceId,
          userId,
        },
      },
    });

    if (!membership) {
      throw new NotFoundException('Workspace tidak ditemukan');
    }

    if (membership.role !== 'OWNER') {
      throw new ForbiddenException('Hanya pemilik workspace yang dapat menghapus workspace');
    }

    await this.prisma.workspace.delete({
      where: { id: workspaceId },
    });
  }
}
