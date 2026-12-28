import { ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import type { AddMemberDto, InvitableRole } from './dto/add-member.dto.js';

export interface MemberDto {
  userId: string;
  name: string;
  email: string;
  role: string;
  joinedAt: string;
}

const MEMBER_SELECT = {
  userId: true,
  role: true,
  joinedAt: true,
  user: { select: { name: true, email: true } },
} as const;

type MemberRow = {
  userId: string;
  role: string;
  joinedAt: Date;
  user: { name: string; email: string };
};

export function toMemberDto(row: MemberRow): MemberDto {
  return {
    userId: row.userId,
    name: row.user.name,
    email: row.user.email,
    role: row.role,
    joinedAt: row.joinedAt.toISOString(),
  };
}

@Injectable()
export class MembersService {
  constructor(private readonly prisma: PrismaService) {}

  async list(workspaceId: string): Promise<MemberDto[]> {
    const rows = await this.prisma.workspaceMember.findMany({
      where: { workspaceId },
      select: MEMBER_SELECT,
      orderBy: [{ joinedAt: 'asc' }],
    });
    return rows.map(toMemberDto);
  }

  /** Menambahkan pengguna yang sudah terdaftar ke workspace. */
  async add(workspaceId: string, dto: AddMemberDto): Promise<MemberDto> {
    const user = await this.prisma.user.findUnique({ where: { email: dto.email }, select: { id: true } });
    if (!user) {
      throw new NotFoundException('Email ini belum terdaftar. Minta orangnya membuat akun dulu.');
    }
    const existing = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId: user.id } },
      select: { userId: true },
    });
    if (existing) {
      throw new ConflictException('Pengguna ini sudah menjadi anggota workspace');
    }
    const created = await this.prisma.workspaceMember.create({
      data: { workspaceId, userId: user.id, role: dto.role as InvitableRole },
      select: MEMBER_SELECT,
    });
    return toMemberDto(created);
  }

  async remove(workspaceId: string, actorId: string, userId: string): Promise<void> {
    const target = await this.prisma.workspaceMember.findUnique({
      where: { workspaceId_userId: { workspaceId, userId } },
      select: { role: true },
    });
    if (!target) throw new NotFoundException('Anggota tidak ditemukan');
    if (target.role === 'OWNER') throw new ForbiddenException('Pemilik workspace tidak bisa dikeluarkan');
    if (userId === actorId) throw new ForbiddenException('Anda tidak bisa mengeluarkan diri sendiri');
    await this.prisma.workspaceMember.delete({
      where: { workspaceId_userId: { workspaceId, userId } },
    });
  }
}
