import { BadRequestException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { ActivitiesService, normalizeTextArray } from './activities.service.js';

function createService(overrides: Record<string, unknown> = {}) {
  const prisma = {
    office: { findFirst: vi.fn().mockResolvedValue({ id: 'office-a', workspaceId: 'ws-a' }) },
    agent: {
      findFirst: vi.fn().mockResolvedValue({
        id: 'agent-a',
        officeId: 'office-a',
        roomId: null,
        externalId: 'ext-a',
        name: 'Agen A',
        role: 'QA',
        description: null,
        status: 'WORKING',
        avatarConfig: null,
        lastSeenAt: new Date('2026-12-21T01:00:00Z'),
        createdAt: new Date('2026-12-20T01:00:00Z'),
        updatedAt: new Date('2026-12-21T01:00:00Z'),
      }),
      findMany: vi.fn().mockResolvedValue([]),
    },
    agentActivity: {
      findMany: vi.fn().mockResolvedValue([]),
    },
    agentReport: {
      findFirst: vi.fn().mockResolvedValue(null),
      findMany: vi.fn().mockResolvedValue([]),
    },
    ...overrides,
  };
  return { service: new ActivitiesService(prisma as never), prisma };
}

describe('ActivitiesService', () => {
  it('T19 normalisasi JSON: null dan item bukan teks menghasilkan array kosong', () => {
    expect(normalizeTextArray(null)).toEqual([]);
    expect(normalizeTextArray({ text: 'bukan array' })).toEqual([]);
    expect(normalizeTextArray(['teks', 42, null, 'lain'])).toEqual(['teks', 'lain']);
  });

  it('T19 rentang: from setelah to memberi BadRequestException', async () => {
    const { service } = createService();
    await expect(
      service.findWorkspaceActivities('ws-a', {
        from: '2026-12-21T00:00:00Z',
        to: '2026-12-20T00:00:00Z',
        limit: 20,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('T19 rentang: rentang lebih dari 90 hari memberi BadRequestException', async () => {
    const { service } = createService();
    await expect(
      service.findWorkspaceActivities('ws-a', {
        from: '2026-01-01T00:00:00Z',
        to: '2026-05-01T00:00:00Z',
        limit: 20,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('T19 overview: agen lain workspace memberi NotFoundException', async () => {
    const { service } = createService({
      agent: { findFirst: vi.fn().mockResolvedValue(null), findMany: vi.fn().mockResolvedValue([]) },
    });
    await expect(service.findAgentOverview('ws-a', 'agent-a')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('T19 dashboard: semua enam status nol ada meski workspace kosong', async () => {
    const { service } = createService();
    const result = await service.findDashboardSummary('ws-a');
    expect(result.totalAgents).toBe(0);
    expect(result.agentsByStatus).toEqual({
      IDLE: 0,
      WORKING: 0,
      WAITING: 0,
      COMPLETED: 0,
      ERROR: 0,
      OFFLINE: 0,
    });
    expect(result.waitingItems).toEqual([]);
    expect(result.urgentItems).toEqual([]);
    expect(result.generatedAt).toEqual(expect.any(String));
  });

  it('T19 kursor: kursor rusak memberi BadRequestException', async () => {
    const { service } = createService();
    await expect(
      service.findWorkspaceActivities('ws-a', { cursor: 'bukan-kursor', limit: 20 }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});
