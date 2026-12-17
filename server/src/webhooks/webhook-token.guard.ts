import {
  type CanActivate,
  type ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { ConnectionsService, type VerifiedConnection } from '../connections/connections.service.js';

export interface WebhookRequest extends Request {
  verifiedConnection?: VerifiedConnection;
}

@Injectable()
export class WebhookTokenGuard implements CanActivate {
  constructor(private readonly connectionsService: ConnectionsService) {}

  private reject(response: Response): never {
    response.setHeader('WWW-Authenticate', 'Bearer');
    throw new UnauthorizedException('Token koneksi tidak valid');
  }

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<WebhookRequest>();
    const response = context.switchToHttp().getResponse<Response>();

    const authHeader = request.headers.authorization;
    if (typeof authHeader !== 'string') {
      this.reject(response);
    }

    const parts = authHeader.split(' ');
    if (parts.length !== 2 || parts[0] !== 'Bearer' || !parts[1]) {
      this.reject(response);
    }

    const verified = await this.connectionsService.verifyToken(parts[1]);
    if (!verified) {
      this.reject(response);
    }

    request.verifiedConnection = verified;
    return true;
  }
}
