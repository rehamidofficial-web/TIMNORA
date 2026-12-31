import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { createObserveModule } from '@nestjs/observe';
import { AgentsModule } from './agents/agents.module.js';
import { AuthModule } from './auth/auth.module.js';
import { ConnectionsModule } from './connections/connections.module.js';
import { DecisionsModule } from './decisions/decisions.module.js';
import { MembersModule } from './members/members.module.js';
import { HealthModule } from './health/health.module.js';
import { OfficesModule } from './offices/offices.module.js';
import { PrismaModule } from './prisma/prisma.module.js';
import { RoomsModule } from './rooms/rooms.module.js';
import { WebhooksModule } from './webhooks/webhooks.module.js';
import { WorkspacesModule } from './workspaces/workspaces.module.js';
import { ActivitiesModule } from './activities/activities.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

function validateEnv(config: Record<string, unknown>) {
  const rawPort = config.PORT;
  if (rawPort !== undefined && rawPort !== '') {
    const port = Number(rawPort);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('Konfigurasi PORT tidak valid: harus berupa angka bulat antara 1 dan 65535.');
    }
  }
  const rawAuthSecret = typeof config.AUTH_SECRET === 'string' ? config.AUTH_SECRET.trim() : '';
  if (!rawAuthSecret || rawAuthSecret === 'replace-with-a-long-random-secret' || rawAuthSecret.length < 32) {
    throw new Error(
      'Konfigurasi AUTH_SECRET tidak valid: wajib diisi minimal 32 karakter dan bukan nilai contoh.',
    );
  }

  return {
    ...config,
    NODE_ENV: typeof config.NODE_ENV === 'string' && config.NODE_ENV ? config.NODE_ENV : 'development',
    PORT: rawPort !== undefined && rawPort !== '' ? Number(rawPort) : 3000,
    APP_URL: typeof config.APP_URL === 'string' && config.APP_URL ? config.APP_URL : 'http://localhost:5173',
    AUTH_SECRET: rawAuthSecret,
    AUTH_TOKEN_TTL:
      typeof config.AUTH_TOKEN_TTL === 'string' && config.AUTH_TOKEN_TTL.trim()
        ? config.AUTH_TOKEN_TTL.trim()
        : '15m',
  };
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '../.env'],
      validate: validateEnv,
    }),
    ObserveModule.forRoot({
      appKey: process.env.OBSERVE_APP_KEY ?? 'YOUR_APP_KEY',
      appSecret: process.env.OBSERVE_APP_SECRET ?? 'YOUR_APP_SECRET',
      serviceId: 'server',
    }),
    PrismaModule,
    AuthModule,
    WorkspacesModule,
    OfficesModule,
    RoomsModule,
    AgentsModule,
    ConnectionsModule,
    WebhooksModule,
    ActivitiesModule,
    DecisionsModule,
    MembersModule,
    HealthModule,
  ],
})
export class AppModule {}
