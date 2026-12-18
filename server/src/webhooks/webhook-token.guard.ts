import {
  type CanActivate,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ConnectionsService, type VerifiedConnection } from '../connections/connections.service.js';
import { WebhookRateLimiterService } from './rate-limiter.service.js';

export interface WebhookRequest extends Request {
  verifiedConnection?: VerifiedConnection;
}

@Injectable()
export class WebhookTokenGuard implements CanActivate {
  constructor(
    private readonly connectionsService: ConnectionsService,
    private readonly rateLimiter: WebhookRateLimiterService,
  ) {}

  private reject(response: Response): never {
    response.setHeader('WWW-Authenticate', 'Bearer');
    throw new UnauthorizedException('Token koneksi tidak valid');
  }

  private rejectTooMany(response: Response, retryAfterSeconds: number): never {
    response.setHeader('Retry-After', String(Math.max(1, retryAfterSeconds)));
    throw new HttpException('Terlalu banyak permintaan', HttpStatus.TOO_MANY_REQUESTS);
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<WebhookRequest>();
    const response = context.switchToHttp().getResponse<Response>();
    const clientIp = request.ip || request.socket?.remoteAddress || 'unknown';

    const ipCheck = this.rateLimiter.checkIpGeneral(clientIp);
    if (!ipCheck.allowed) {
      this.rejectTooMany(response, ipCheck.retryAfterSeconds);
    }

    const authBlocked = this.rateLimiter.isIpAuthBlocked(clientIp);
    if (!authBlocked.allowed) {
      this.rejectTooMany(response, authBlocked.retryAfterSeconds);
    }

    const authHeader = request.headers.authorization;
    if (typeof authHeader !== 'string') {
      this.rateLimiter.recordIpAuthFailure(clientIp);
      this.reject(response);
    }

    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) {
      this.rateLimiter.recordIpAuthFailure(clientIp);
      this.reject(response);
    }

    const verified = await this.connectionsService.verifyToken(parts[1]);
    if (!verified) {
      this.rateLimiter.recordIpAuthFailure(clientIp);
      this.reject(response);
    }

    const connCheck = this.rateLimiter.checkConnection(verified.connectionId);
    if (!connCheck.allowed) {
      this.rejectTooMany(response, connCheck.retryAfterSeconds);
    }

    request.verifiedConnection = verified;
    return true;
  }
}
