import { Module } from '@nestjs/common';
import { ConnectionsModule } from '../connections/connections.module.js';
import { DecisionsModule } from '../decisions/decisions.module.js';
import { WebhookRateLimiterService } from './rate-limiter.service.js';
import { WebhookTokenGuard } from './webhook-token.guard.js';
import { WebhooksController } from './webhooks.controller.js';
import { WebhooksService } from './webhooks.service.js';

@Module({
  imports: [ConnectionsModule, DecisionsModule],
  controllers: [WebhooksController],
  providers: [WebhooksService, WebhookTokenGuard, WebhookRateLimiterService],
})
export class WebhooksModule {}
