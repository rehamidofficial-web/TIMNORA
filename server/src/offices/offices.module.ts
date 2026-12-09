import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { OfficesController } from './offices.controller.js';
import { OfficesService } from './offices.service.js';

@Module({
  imports: [AuthModule],
  controllers: [OfficesController],
  providers: [OfficesService],
})
export class OfficesModule {}
