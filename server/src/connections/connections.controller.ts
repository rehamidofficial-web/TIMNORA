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
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { WorkspaceMemberGuard } from '../workspaces/workspace-member.guard.js';
import { WorkspaceRoles } from '../workspaces/workspace-roles.decorator.js';
import { ConnectionsService } from './connections.service.js';
import { CreateConnectionDto } from './dto/create-connection.dto.js';

@Controller('workspaces/:workspaceId/agents/:agentId/connections')
@UseGuards(JwtAuthGuard, WorkspaceMemberGuard)
@WorkspaceRoles('OWNER', 'ADMIN')
export class ConnectionsController {
  constructor(private readonly connectionsService: ConnectionsService) {}

  @Post()
  @Header('Cache-Control', 'no-store')
  @Header('Pragma', 'no-cache')
  create(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('agentId', ParseUUIDPipe) agentId: string,
    @Body() dto: CreateConnectionDto,
  ) {
    return this.connectionsService.create(workspaceId, agentId, dto);
  }

  @Get()
  findAll(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('agentId', ParseUUIDPipe) agentId: string,
  ) {
    return this.connectionsService.findAll(workspaceId, agentId);
  }

  @Post(':connectionId/revoke')
  @HttpCode(HttpStatus.OK)
  revoke(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('agentId', ParseUUIDPipe) agentId: string,
    @Param('connectionId', ParseUUIDPipe) connectionId: string,
  ) {
    return this.connectionsService.revoke(workspaceId, agentId, connectionId);
  }

  @Delete(':connectionId')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('agentId', ParseUUIDPipe) agentId: string,
    @Param('connectionId', ParseUUIDPipe) connectionId: string,
  ) {
    return this.connectionsService.remove(workspaceId, agentId, connectionId);
  }

  @Post(':connectionId/rotate')
  @Header('Cache-Control', 'no-store')
  @Header('Pragma', 'no-cache')
  rotate(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('agentId', ParseUUIDPipe) agentId: string,
    @Param('connectionId', ParseUUIDPipe) connectionId: string,
  ) {
    return this.connectionsService.rotate(workspaceId, agentId, connectionId);
  }
}
