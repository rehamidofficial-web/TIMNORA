import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { MembersService, toMemberDto } from './members.service.js';

function createService(options: { user?: unknown; existing?: unknown; target?: unknown } = {}) {
  const prisma = {
    user: { findUnique: vi.fn().mockResolvedValue(options.user ?? null) },
    workspaceMember: {
      findUnique: vi.fn().mockResolvedValue(options.existing ?? options.target ?? null),
      findMany: vi.fn().mockResolvedValue([]),
      create: vi.fn().mockImplementation(async ({ data }: { data: { userId: string; role: string } }) => ({
        userId: data.userId,
        role: data.role,
        joinedAt: new Date('2026-12-28T01:00:00Z'),
        user: { name: 'Demo', email: 'demo@x.id' },
      })),
      delete: vi.fn().mockResolvedValue({}),
    },
  };
  return { service: new MembersService(prisma as never), prisma };
}

describe('MembersService', () => {
  it('menambah pengguna terdaftar sebagai anggota dengan peran yang dipilih', async () => {
    const { service, prisma } = createService({ user: { id: 'u1' } });
    const result = await service.add('ws', { email: 'demo@x.id', role: 'VIEWER' });
    expect(result).toMatchObject({ userId: 'u1', role: 'VIEWER', email: 'demo@x.id' });
    expect(prisma.workspaceMember.create.mock.calls[0]![0].data.role).toBe('VIEWER');
  });

  it('email belum terdaftar -> 404', async () => {
    const { service } = createService();
    await expect(service.add('ws', { email: 'tidakada@x.id', role: 'MEMBER' })).rejects.toBeInstanceOf(NotFoundException);
  });

  it('sudah anggota -> 409', async () => {
    const { service } = createService({ user: { id: 'u1' }, existing: { userId: 'u1' } });
    await expect(service.add('ws', { email: 'a@x.id', role: 'MEMBER' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('pemilik dan diri sendiri tidak bisa dikeluarkan', async () => {
    const owner = createService({ target: { role: 'OWNER' } });
    await expect(owner.service.remove('ws', 'actor', 'u1')).rejects.toBeInstanceOf(ForbiddenException);
    const self = createService({ target: { role: 'ADMIN' } });
    await expect(self.service.remove('ws', 'u1', 'u1')).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('mengeluarkan anggota biasa', async () => {
    const { service, prisma } = createService({ target: { role: 'VIEWER' } });
    await service.remove('ws', 'actor', 'u2');
    expect(prisma.workspaceMember.delete).toHaveBeenCalled();
  });

  it('toMemberDto', () => {
    expect(toMemberDto({ userId: 'u', role: 'ADMIN', joinedAt: new Date(0), user: { name: 'N', email: 'e' } })).toEqual({
      userId: 'u',
      name: 'N',
      email: 'e',
      role: 'ADMIN',
      joinedAt: '1970-01-01T00:00:00.000Z',
    });
  });
});
