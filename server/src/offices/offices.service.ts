import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { assertWorkspaceMember } from '../workspaces/workspace-access.js';
import { CreateOfficeDto } from './dto/create-office.dto.js';
import { UpdateOfficeDto } from './dto/update-office.dto.js';

@Injectable()
export class OfficesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, workspaceId: string, dto: CreateOfficeDto) {
    await assertWorkspaceMember(this.prisma, workspaceId, userId, ['OWNER', 'ADMIN']);

    const office = await this.prisma.office.create({
      data: {
        workspaceId,
        name: dto.name,
        ...(dto.layoutConfig !== undefined
          ? { layoutConfig: dto.layoutConfig as object }
          : {}),
      },
    });

    return this.toResponse(office);
  }

  async findAll(userId: string, workspaceId: string) {
    await assertWorkspaceMember(this.prisma, workspaceId, userId);

    const offices = await this.prisma.office.findMany({
      where: { workspaceId },
      orderBy: { createdAt: 'desc' },
    });

    return offices.map((office) => this.toResponse(office));
  }

  async findOne(userId: string, workspaceId: string, officeId: string) {
    await assertWorkspaceMember(this.prisma, workspaceId, userId);

    const office = await this.prisma.office.findFirst({
      where: {
        id: officeId,
        workspaceId,
      },
    });

    if (!office) {
      throw new NotFoundException('Office tidak ditemukan');
    }

    return this.toResponse(office);
  }

  async update(userId: string, workspaceId: string, officeId: string, dto: UpdateOfficeDto) {
    await assertWorkspaceMember(this.prisma, workspaceId, userId, ['OWNER', 'ADMIN']);

    if (dto.name === undefined && dto.layoutConfig === undefined) {
      throw new BadRequestException('Minimal satu field harus diisi untuk pembaruan');
    }

    const existing = await this.prisma.office.findFirst({
      where: {
        id: officeId,
        workspaceId,
      },
    });

    if (!existing) {
      throw new NotFoundException('Office tidak ditemukan');
    }

    const updated = await this.prisma.office.update({
      where: { id: officeId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.layoutConfig !== undefined
          ? { layoutConfig: dto.layoutConfig as object }
          : {}),
      },
    });

    return this.toResponse(updated);
  }

  async remove(userId: string, workspaceId: string, officeId: string) {
    await assertWorkspaceMember(this.prisma, workspaceId, userId, ['OWNER', 'ADMIN']);

    const existing = await this.prisma.office.findFirst({
      where: {
        id: officeId,
        workspaceId,
      },
    });

    if (!existing) {
      throw new NotFoundException('Office tidak ditemukan');
    }

    await this.prisma.office.delete({
      where: { id: officeId },
    });
  }

  private toResponse(office: {
    id: string;
    workspaceId: string;
    name: string;
    theme: string;
    layoutConfig: unknown;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      id: office.id,
      workspaceId: office.workspaceId,
      name: office.name,
      theme: office.theme,
      layoutConfig: office.layoutConfig ?? null,
      createdAt: office.createdAt,
      updatedAt: office.updatedAt,
    };
  }
}
