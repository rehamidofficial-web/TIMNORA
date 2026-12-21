import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/jwt-auth.guard.js';
import { WorkspaceMemberGuard } from '../workspaces/workspace-member.guard.js';
import { ActivitiesService } from './activities.service.js';
import { ActivityQueryDto } from './activity-query.dto.js';
import { DashboardQueryDto } from './dashboard-query.dto.js';

@Controller('workspaces/:workspaceId')
@UseGuards(JwtAuthGuard, WorkspaceMemberGuard)
export class ActivitiesController {
  constructor(private readonly activitiesService: ActivitiesService) {}

  @Get('activities')
  @Header('Cache-Control', 'no-store')
  findWorkspaceActivities(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Query() query: ActivityQueryDto,
  ) {
    return this.activitiesService.findWorkspaceActivities(workspaceId, query);
  }

  @Get('agents/:agentId/activities')
  @Header('Cache-Control', 'no-store')
  findAgentActivities(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('agentId', ParseUUIDPipe) agentId: string,
    @Query() query: ActivityQueryDto,
  ) {
    return this.activitiesService.findAgentActivities(workspaceId, agentId, query);
  }

  @Get('agents/:agentId/overview')
  @Header('Cache-Control', 'no-store')
  findAgentOverview(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Param('agentId', ParseUUIDPipe) agentId: string,
  ) {
    return this.activitiesService.findAgentOverview(workspaceId, agentId);
  }

  @Get('dashboard/summary')
  @Header('Cache-Control', 'no-store')
  findDashboardSummary(
    @Param('workspaceId', ParseUUIDPipe) workspaceId: string,
    @Query() query: DashboardQueryDto,
  ) {
    return this.activitiesService.findDashboardSummary(workspaceId, query.officeId);
  }
}
