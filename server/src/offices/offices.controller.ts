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
import { CreateOfficeDto } from './dto/create-office.dto.js';
import { UpdateOfficeDto } from './dto/update-office.dto.js';
import { OfficesService } from './offices.service.js';

@Controller('workspaces/:workspaceId/offices')
@UseGuards(JwtAuthGuard, WorkspaceMemberGuard)
export class OfficesController {
  constructor(private readonly officesService: OfficesService) {}

  @Post()
  @WorkspaceRoles('OWNER', 'ADMIN')
  create(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Body() dto: CreateOfficeDto,
  ) {
    return this.officesService.create(user.id, workspaceId, dto);
  }

  @Get()
  findAll(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
  ) {
    return this.officesService.findAll(user.id, workspaceId);
  }

  @Get(':officeId')
  findOne(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('officeId', ParseUUIDPipe) officeId: string,
  ) {
    return this.officesService.findOne(user.id, workspaceId, officeId);
  }

  @Patch(':officeId')
  @WorkspaceRoles('OWNER', 'ADMIN')
  update(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('officeId', ParseUUIDPipe) officeId: string,
    @Body() dto: UpdateOfficeDto,
  ) {
    return this.officesService.update(user.id, workspaceId, officeId, dto);
  }

  @Delete(':officeId')
  @WorkspaceRoles('OWNER', 'ADMIN')
  @HttpCode(HttpStatus.NO_CONTENT)
  remove(
    @CurrentUser() user: AuthenticatedUser,
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('officeId', ParseUUIDPipe) officeId: string,
  ) {
    return this.officesService.remove(user.id, workspaceId, officeId);
  }
}
