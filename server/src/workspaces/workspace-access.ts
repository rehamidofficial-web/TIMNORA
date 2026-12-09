import { ForbiddenException, NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';

export type WorkspaceRole = 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';

export async function assertWorkspaceMember(
  prisma: PrismaService,
  workspaceId: string,
  userId: string,
  allowedRoles?: readonly WorkspaceRole[],
) {
  const membership = await prisma.workspaceMember.findUnique({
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

  if (allowedRoles && !allowedRoles.includes(membership.role as WorkspaceRole)) {
    throw new ForbiddenException('Anda tidak memiliki izin untuk melakukan aksi ini di workspace ini');
  }

  return membership;
}
