import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { createObserveModule } from '@nestjs/observe';
import { HealthModule } from './health/health.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

export const { ObserveModule, ObserveInstrument } = createObserveModule();

function validateEnv(config: Record<string, unknown>) {
  const rawPort = config.PORT;
  if (rawPort !== undefined && rawPort !== '') {
    const port = Number(rawPort);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('Konfigurasi PORT tidak valid: harus berupa angka bulat antara 1 dan 65535.');
    }
  }
  return {
    ...config,
    NODE_ENV: typeof config.NODE_ENV === 'string' && config.NODE_ENV ? config.NODE_ENV : 'development',
    PORT: rawPort !== undefined && rawPort !== '' ? Number(rawPort) : 3000,
    APP_URL: typeof config.APP_URL === 'string' && config.APP_URL ? config.APP_URL : 'http://localhost:5173',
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
    HealthModule,
  ],
})
export class AppModule {}
