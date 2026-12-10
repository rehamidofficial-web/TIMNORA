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
