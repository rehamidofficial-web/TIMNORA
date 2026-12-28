import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { type AuthenticatedUser, JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { WorkspaceMemberGuard } from '../workspaces/workspace-member.guard.js';
import { WorkspaceRoles } from '../workspaces/workspace-roles.decorator.js';
import { AddMemberDto } from './dto/add-member.dto.js';
import { MembersService } from './members.service.js';

@Controller('workspaces/:workspaceId/members')
@UseGuards(JwtAuthGuard, WorkspaceMemberGuard)
export class MembersController {
  constructor(private readonly membersService: MembersService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  list(@Param('workspaceId', ParseUUIDPipe) workspaceId: string) {
    return this.membersService.list(workspaceId);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @WorkspaceRoles('OWNER', 'ADMIN')
  add(@Param('workspaceId', ParseUUIDPipe) workspaceId: string, @Body() dto: AddMemberDto) {
    return this.membersService.add(workspaceId, dto);
  }

  @Delete(':userId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @WorkspaceRoles('OWNER', 'ADMIN')
  remove(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('userId', ParseUUIDPipe) userId: string,
    @CurrentUser() user: AuthenticatedUser,
  ) {
    return this.membersService.remove(workspaceId, user.id, userId);
  }
}
