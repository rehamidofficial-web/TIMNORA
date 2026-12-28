import {
  Body,
  Controller,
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
import { DecisionsService } from './decisions.service.js';
import { CreateDecisionDto } from './dto/create-decision.dto.js';
import { CreateInstructionDto } from './dto/create-instruction.dto.js';

@Controller('workspaces/:workspaceId/agents/:agentId')
@UseGuards(JwtAuthGuard, WorkspaceMemberGuard)
export class DecisionsController {
  constructor(private readonly decisionsService: DecisionsService) {}

  @Post('decisions')
  @HttpCode(HttpStatus.CREATED)
  @WorkspaceRoles('OWNER', 'ADMIN', 'MEMBER')
  create(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('agentId', ParseUUIDPipe) agentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateDecisionDto,
  ) {
    return this.decisionsService.create(workspaceId, agentId, user.id, dto);
  }

  @Get('decisions')
  @Header('Cache-Control', 'no-store')
  findAll(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('agentId', ParseUUIDPipe) agentId: string,
  ) {
    return this.decisionsService.listForWorkspace(workspaceId, agentId, 100);
  }

  @Post('instructions')
  @HttpCode(HttpStatus.CREATED)
  @WorkspaceRoles('OWNER', 'ADMIN', 'MEMBER')
  createInstruction(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('agentId', ParseUUIDPipe) agentId: string,
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateInstructionDto,
  ) {
    return this.decisionsService.createInstruction(workspaceId, agentId, user.id, dto);
  }

  @Get('instructions')
  @Header('Cache-Control', 'no-store')
  findInstructions(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('agentId', ParseUUIDPipe) agentId: string,
  ) {
    return this.decisionsService.listInstructions(workspaceId, agentId, 30);
  }
}
