import { IsOptional, IsUUID } from 'class-validator';

export class ListAgentsQueryDto {
  @IsOptional()
  @IsUUID()
  officeRoomId?: string;
}
