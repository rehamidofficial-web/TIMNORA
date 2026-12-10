import {
  BadRequestException,
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { isUUID } from 'class-validator';
import type { AuthenticatedUser } from '../auth/jwt-auth.guard.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { assertWorkspaceMember, type WorkspaceRole } from './workspace-access.js';
import { WORKSPACE_ROLES_KEY } from './workspace-roles.decorator.js';

export interface WorkspaceRequest {
  user?: AuthenticatedUser;
  params?: Record<string, string | undefined>;
  workspaceMembership?: Awaited<ReturnType<typeof assertWorkspaceMember>>;
}

@Injectable()
export class WorkspaceMemberGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<WorkspaceRequest>();
    const user = request.user;

    if (!user?.id) {
      throw new UnauthorizedException('Token tidak valid atau tidak ditemukan');
    }

    const workspaceId = request.params?.workspaceId;
    if (!workspaceId || !isUUID(workspaceId)) {
      throw new BadRequestException('Validation failed (uuid is expected)');
    }

    const roles = this.reflector.getAllAndOverride<WorkspaceRole[] | undefined>(
      WORKSPACE_ROLES_KEY,
      [context.getHandler(), context.getClass()],
    );

    const allowedRoles = roles && roles.length > 0 ? roles : undefined;
    const membership = await assertWorkspaceMember(this.prisma, workspaceId, user.id, allowedRoles);
    request.workspaceMembership = membership;

    return true;
  }
}
