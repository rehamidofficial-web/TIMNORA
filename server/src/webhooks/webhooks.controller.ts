import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { AgentWebhookDto } from './dto/agent-webhook.dto.js';
import { type WebhookRequest, WebhookTokenGuard } from './webhook-token.guard.js';
import { type WebhookAcceptedResponse, WebhooksService } from './webhooks.service.js';

@Controller('webhooks')
export class WebhooksController {
  constructor(private readonly webhooksService: WebhooksService) {}

  @Post('agent-events')
  @UseGuards(WebhookTokenGuard)
  @HttpCode(HttpStatus.OK)
  handleAgentEvent(
    @Req() request: WebhookRequest,
    @Body() dto: AgentWebhookDto,
  ): Promise<WebhookAcceptedResponse> {
    return this.webhooksService.processAgentEvent(request.verifiedConnection!, dto);
  }
}
