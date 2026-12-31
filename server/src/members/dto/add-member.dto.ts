import { Transform } from 'class-transformer';
import { IsEmail, IsIn } from 'class-validator';

/** OWNER tidak bisa diberikan lewat undangan. */
export const INVITABLE_ROLES = ['ADMIN', 'MEMBER', 'VIEWER'] as const;
export type InvitableRole = (typeof INVITABLE_ROLES)[number];

export class AddMemberDto {
  @IsEmail()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toLowerCase() : value))
  email!: string;

  @IsIn(INVITABLE_ROLES)
  role!: InvitableRole;
}
