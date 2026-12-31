import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { DecisionsService } from '../decisions/decisions.service.js';
import { DecisionQueryDto } from '../decisions/dto/decision-query.dto.js';
import { AgentWebhookDto } from './dto/agent-webhook.dto.js';
import { type WebhookRequest, WebhookTokenGuard } from './webhook-token.guard.js';
import { type WebhookAcceptedResponse, WebhooksService } from './webhooks.service.js';

@Controller('webhooks')
export class WebhooksController {
  constructor(
    private readonly webhooksService: WebhooksService,
    private readonly decisionsService: DecisionsService,
  ) {}

  @Post('agent-events')
  @UseGuards(WebhookTokenGuard)
  @HttpCode(HttpStatus.OK)
  handleAgentEvent(
    @Req() request: WebhookRequest,
    @Body() dto: AgentWebhookDto,
  ): Promise<WebhookAcceptedResponse> {
    return this.webhooksService.processAgentEvent(request.verifiedConnection!, dto);
  }

  @Get('agent-decisions')
  @UseGuards(WebhookTokenGuard)
  @Header('Cache-Control', 'no-store')
  getAgentDecisions(@Req() request: WebhookRequest, @Query() query: DecisionQueryDto) {
    return this.decisionsService.listForAgent(request.verifiedConnection!.agentId, query.after, query.limit);
  }

  @Get('agent-instructions')
  @UseGuards(WebhookTokenGuard)
  @Header('Cache-Control', 'no-store')
  getAgentInstructions(@Req() request: WebhookRequest, @Query() query: DecisionQueryDto) {
    return this.decisionsService.listInstructionsForAgent(
      request.verifiedConnection!.agentId,
      query.after,
      query.limit,
    );
  }

  @Get('agent-profile')
  @UseGuards(WebhookTokenGuard)
  @Header('Cache-Control', 'no-store')
  getAgentProfile(@Req() request: WebhookRequest) {
    return this.decisionsService.getAgentProfile(request.verifiedConnection!.agentId);
  }
}
