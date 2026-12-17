import {
  BadRequestException,
  type ExecutionContext,
  ForbiddenException,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service.js';
import { WorkspaceMemberGuard, type WorkspaceRequest } from './workspace-member.guard.js';

function createContext(
  request: WorkspaceRequest,
  roles?: string[],
): { context: ExecutionContext; reflector: Reflector } {
  const reflector = {
    getAllAndOverride: vi.fn().mockReturnValue(roles),
  } as unknown as Reflector;

  const context = {
    switchToHttp: () => ({
      getRequest: () => request,
    }),
    getHandler: () => ({}),
    getClass: () => ({}),
  } as unknown as ExecutionContext;

  return { context, reflector };
}

describe('WorkspaceMemberGuard', () => {
  const validWorkspaceId = '11111111-1111-4111-8111-111111111111';
  const userId = '22222222-2222-4222-8222-222222222222';

  it('meloloskan anggota dengan peran yang cukup dan menyimpan membership di request', async () => {
    const membership = { id: 'm1', workspaceId: validWorkspaceId, userId, role: 'ADMIN' };
    const prisma = {
      workspaceMember: { findUnique: vi.fn().mockResolvedValue(membership) },
    } as unknown as PrismaService;
    const request: WorkspaceRequest = {
      user: { id: userId, email: 'a@example.com', name: 'User A' },
      params: { workspaceId: validWorkspaceId },
    };
    const { context, reflector } = createContext(request, ['OWNER', 'ADMIN']);
    const guard = new WorkspaceMemberGuard(reflector, prisma);

    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(request.workspaceMembership).toEqual(membership);
  });

  it('menolak anggota dengan peran kurang (403)', async () => {
    const prisma = {
      workspaceMember: {
        findUnique: vi.fn().mockResolvedValue({
          id: 'm1',
          workspaceId: validWorkspaceId,
          userId,
          role: 'MEMBER',
        }),
      },
    } as unknown as PrismaService;
    const request: WorkspaceRequest = {
      user: { id: userId, email: 'a@example.com', name: 'User A' },
      params: { workspaceId: validWorkspaceId },
    };
    const { context, reflector } = createContext(request, ['OWNER', 'ADMIN']);
    const guard = new WorkspaceMemberGuard(reflector, prisma);

    await expect(guard.canActivate(context)).rejects.toThrow(ForbiddenException);
  });

  it('menolak bukan anggota dengan 404', async () => {
    const prisma = {
      workspaceMember: { findUnique: vi.fn().mockResolvedValue(null) },
    } as unknown as PrismaService;
    const request: WorkspaceRequest = {
      user: { id: userId, email: 'a@example.com', name: 'User A' },
      params: { workspaceId: validWorkspaceId },
    };
    const { context, reflector } = createContext(request);
    const guard = new WorkspaceMemberGuard(reflector, prisma);

    await expect(guard.canActivate(context)).rejects.toThrow(NotFoundException);
  });

  it('menolak workspaceId bukan UUID dengan 400', async () => {
    const prisma = {
      workspaceMember: { findUnique: vi.fn() },
    } as unknown as PrismaService;
    const request: WorkspaceRequest = {
      user: { id: userId, email: 'a@example.com', name: 'User A' },
      params: { workspaceId: 'bukan-uuid' },
    };
    const { context, reflector } = createContext(request);
    const guard = new WorkspaceMemberGuard(reflector, prisma);

    await expect(guard.canActivate(context)).rejects.toThrow(BadRequestException);
  });

  it('menolak tanpa pengguna login dengan 401', async () => {
    const prisma = {
      workspaceMember: { findUnique: vi.fn() },
    } as unknown as PrismaService;
    const request: WorkspaceRequest = {
      params: { workspaceId: validWorkspaceId },
    };
    const { context, reflector } = createContext(request);
    const guard = new WorkspaceMemberGuard(reflector, prisma);

    await expect(guard.canActivate(context)).rejects.toThrow(UnauthorizedException);
  });
});
