import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  UseGuards,
} from '@nestjs/common';
import { CurrentUser } from '../auth/current-user.decorator.js';
import { type AuthenticatedUser, JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { WorkspaceMemberGuard } from '../workspaces/workspace-member.guard.js';
import { WorkspaceRoles } from '../workspaces/workspace-roles.decorator.js';
import { CreateRoomDto } from './dto/create-room.dto.js';
import { UpdateRoomDto } from './dto/update-room.dto.js';
import { RoomsService } from './rooms.service.js';

@Controller('workspaces/:workspaceId/offices/:officeId/rooms')
@UseGuards(JwtAuthGuard, WorkspaceMemberGuard)
export class RoomsController {
  constructor(private readonly roomsService: RoomsService) {}

  @Post()
  @WorkspaceRoles('OWNER', 'ADMIN')
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('officeId', ParseUUIDPipe) officeId: string,
    @Body() dto: CreateRoomDto,
  ) {
    return this.roomsService.create(user.id, workspaceId, officeId, dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('officeId', ParseUUIDPipe) officeId: string,
  ) {
    return this.roomsService.findAll(user.id, workspaceId, officeId);
  }

  @Get(':roomId')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('officeId', ParseUUIDPipe) officeId: string,
    @Param('roomId', ParseUUIDPipe) roomId: string,
  ) {
    return this.roomsService.findOne(user.id, workspaceId, officeId, roomId);
  }

  @Patch(':roomId')
  @WorkspaceRoles('OWNER', 'ADMIN')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('officeId', ParseUUIDPipe) officeId: string,
    @Param('roomId', ParseUUIDPipe) roomId: string,
    @Body() dto: UpdateRoomDto,
  ) {
    return this.roomsService.update(user.id, workspaceId, officeId, roomId, dto);
  }

  @Delete(':roomId')
  @WorkspaceRoles('OWNER', 'ADMIN')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('officeId', ParseUUIDPipe) officeId: string,
    @Param('roomId', ParseUUIDPipe) roomId: string,
  ) {
    return this.roomsService.remove(user.id, workspaceId, officeId, roomId);
  }
}
