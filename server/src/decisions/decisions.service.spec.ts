import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { DecisionsService, toDecisionDto } from './decisions.service.js';

function createService(agentFound = true) {
  const prisma = {
    agent: { findFirst: vi.fn().mockResolvedValue(agentFound ? { id: 'agent-a' } : null) },
    agentActivity: {
      create: vi.fn().mockImplementation(async ({ data }: { data: Record<string, unknown> }) => ({
        id: 'dec-1',
        createdAt: new Date('2026-12-24T03:00:00Z'),
        ...data,
      })),
      findMany: vi.fn().mockResolvedValue([]),
      findFirst: vi.fn().mockResolvedValue(null),
    },
  };
  return { service: new DecisionsService(prisma as never), prisma };
}

describe('DecisionsService', () => {
  it('menyimpan keputusan sebagai aktivitas bertipe decision', async () => {
    const { service, prisma } = createService();
    const result = await service.create('ws-a', 'agent-a', 'user-a', { item: 'Pakai vendor B', decision: 'APPROVED' });
    expect(result).toMatchObject({ id: 'dec-1', item: 'Pakai vendor B', decision: 'APPROVED', note: null, decidedByUserId: 'user-a' });
    const data = prisma.agentActivity.create.mock.calls[0]![0].data;
    expect(data.activityType).toBe('decision');
    expect(data.status).toBe('COMPLETED');
    expect(data.title).toBe('Disetujui: Pakai vendor B');
  });

  it('judul dipotong 160 karakter', async () => {
    const { service, prisma } = createService();
    await service.create('ws-a', 'agent-a', 'u', { item: 'x'.repeat(400), decision: 'REJECTED' });
    expect(prisma.agentActivity.create.mock.calls[0]![0].data.title).toHaveLength(160);
  });

  it('catatan kosong ditolak', async () => {
    const { service } = createService();
    await expect(service.create('ws-a', 'agent-a', 'u', { item: 'a', decision: 'NOTE' })).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('agen di luar workspace -> 404', async () => {
    const { service } = createService(false);
    await expect(service.create('ws-a', 'agent-x', 'u', { item: 'a', decision: 'APPROVED' })).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('daftar untuk agen: format snake_case dan next_after', async () => {
    const { service, prisma } = createService();
    prisma.agentActivity.findMany.mockResolvedValue([
      {
        id: 'd1',
        agentId: 'agent-a',
        createdAt: new Date('2026-12-24T03:00:00Z'),
        payload: { kind: 'decision', item: 'A', decision: 'NOTE', note: 'tunggu', decidedByUserId: 'u' },
      },
      { id: 'd2', agentId: 'agent-a', createdAt: new Date(), payload: { rusak: true } },
    ]);
    const result = await service.listForAgent('agent-a', undefined, 50);
    expect(result.decisions).toEqual([
      { decision_id: 'd1', item: 'A', decision: 'NOTE', note: 'tunggu', decided_at: '2026-12-24T03:00:00.000Z' },
    ]);
    expect(result.next_after).toBe('d1');
  });

  it('after tidak dikenal -> 400', async () => {
    const { service } = createService();
    await expect(service.listForAgent('agent-a', '11111111-1111-4111-8111-111111111111', 10)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('toDecisionDto mengabaikan payload yang bukan keputusan', () => {
    expect(toDecisionDto({ id: 'x', agentId: 'a', createdAt: new Date(), payload: null })).toBeNull();
  });

  it('perintah disimpan sebagai aktivitas bertipe instruction', async () => {
    const { service, prisma } = createService();
    const result = await service.createInstruction('ws-a', 'agent-a', 'user-a', { text: 'Buat ringkasan minggu ini' });
    expect(result).toMatchObject({ id: 'dec-1', text: 'Buat ringkasan minggu ini', createdByUserId: 'user-a' });
    const data = prisma.agentActivity.create.mock.calls[0]![0].data;
    expect(data.activityType).toBe('instruction');
    expect(data.title).toBe('Perintah: Buat ringkasan minggu ini');
  });

  it('daftar perintah untuk agen: format snake_case', async () => {
    const { service, prisma } = createService();
    prisma.agentActivity.findMany.mockResolvedValue([
      {
        id: 'i1',
        agentId: 'agent-a',
        createdAt: new Date('2026-12-25T02:00:00Z'),
        payload: { kind: 'instruction', text: 'Cek email', createdByUserId: 'u' },
      },
    ]);
    const result = await service.listInstructionsForAgent('agent-a', undefined, 50);
    expect(result).toEqual({
      instructions: [{ instruction_id: 'i1', text: 'Cek email', created_at: '2026-12-25T02:00:00.000Z' }],
      next_after: 'i1',
    });
  });

  it('profil agen: instruksi tetap diambil dari kolom Tugas', async () => {
    const { service, prisma } = createService();
    (prisma.agent as Record<string, unknown>).findUnique = vi
      .fn()
      .mockResolvedValue({ id: 'agent-a', name: 'Lita', role: 'Desain', description: 'Jawab singkat' });
    expect(await service.getAgentProfile('agent-a')).toEqual({
      agent_id: 'agent-a',
      name: 'Lita',
      role: 'Desain',
      instructions: 'Jawab singkat',
    });
  });
});
