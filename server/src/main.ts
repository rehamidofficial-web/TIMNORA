import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NextFunction, Request, Response } from 'express';
import { AppModule, ObserveInstrument } from './app.module.js';
import { parseAllowedOrigins, parseTrustProxy, securityHeaders } from './http-settings.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    instrument: ObserveInstrument,
  });

  const config = app.get(ConfigService);
  const port = config.get<number>('PORT', 3000);
  const appUrl = config.get<string>('APP_URL', 'http://localhost:5173');

  const isProduction = config.get<string>('NODE_ENV') === 'production';
  const express = app.getHttpAdapter().getInstance();
  express.disable('x-powered-by');
  // Di belakang proxy (Render, Railway, Vercel), alamat IP asli ada di header proxy. Atur TRUST_PROXY=1.
  const trustProxy = parseTrustProxy(config.get('TRUST_PROXY'));
  if (trustProxy !== false) express.set('trust proxy', trustProxy);
  const headers = securityHeaders(isProduction);
  app.use((_request: Request, response: Response, next: NextFunction) => {
    for (const [name, value] of Object.entries(headers)) response.setHeader(name, value);
    next();
  });

  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.enableCors({ origin: parseAllowedOrigins(appUrl, 'http://localhost:5173') });

  await app.listen(port);
}
await bootstrap();
