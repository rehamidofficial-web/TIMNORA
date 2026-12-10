import { NotFoundException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service.js';

export async function assertOfficeInWorkspace(
  prisma: PrismaService,
  workspaceId: string,
  officeId: string,
) {
  const office = await prisma.office.findFirst({
    where: {
      id: officeId,
      workspaceId,
    },
  });

  if (!office) {
    throw new NotFoundException('Office tidak ditemukan');
  }

  return office;
}

export async function assertRoomInWorkspace(
  prisma: PrismaService,
  workspaceId: string,
  roomId: string,
) {
  const room = await prisma.officeRoom.findFirst({
    where: {
      id: roomId,
      office: {
        workspaceId,
      },
    },
  });

  if (!room) {
    throw new NotFoundException('Room tidak ditemukan');
  }

  return room;
}
