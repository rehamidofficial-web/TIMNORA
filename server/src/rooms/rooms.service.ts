import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { assertOfficeInWorkspace } from '../offices/office-access.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { assertWorkspaceMember } from '../workspaces/workspace-access.js';
import { CreateRoomDto } from './dto/create-room.dto.js';
import { UpdateRoomDto } from './dto/update-room.dto.js';

@Injectable()
export class RoomsService {
  constructor(private readonly prisma: PrismaService) {}

  async create(userId: string, workspaceId: string, officeId: string, dto: CreateRoomDto) {
    await assertWorkspaceMember(this.prisma, workspaceId, userId, ['OWNER', 'ADMIN']);
    await assertOfficeInWorkspace(this.prisma, workspaceId, officeId);

    const room = await this.prisma.officeRoom.create({
      data: {
        officeId,
        name: dto.name,
        ...(dto.roomType !== undefined ? { roomType: dto.roomType } : {}),
        ...(dto.positionX !== undefined ? { positionX: dto.positionX } : {}),
        ...(dto.positionY !== undefined ? { positionY: dto.positionY } : {}),
        ...(dto.positionZ !== undefined ? { positionZ: dto.positionZ } : {}),
        ...(dto.config !== undefined ? { config: dto.config as object } : {}),
      },
    });

    return this.toResponse(room);
  }

  async findAll(userId: string, workspaceId: string, officeId: string) {
    await assertWorkspaceMember(this.prisma, workspaceId, userId);
    await assertOfficeInWorkspace(this.prisma, workspaceId, officeId);

    const rooms = await this.prisma.officeRoom.findMany({
      where: {
        officeId,
        office: {
          workspaceId,
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return rooms.map((room) => this.toResponse(room));
  }

  async findOne(userId: string, workspaceId: string, officeId: string, roomId: string) {
    await assertWorkspaceMember(this.prisma, workspaceId, userId);
    await assertOfficeInWorkspace(this.prisma, workspaceId, officeId);

    const room = await this.prisma.officeRoom.findFirst({
      where: {
        id: roomId,
        officeId,
        office: {
          workspaceId,
        },
      },
    });

    if (!room) {
      throw new NotFoundException('Room tidak ditemukan');
    }

    return this.toResponse(room);
  }

  async update(
    userId: string,
    workspaceId: string,
    officeId: string,
    roomId: string,
    dto: UpdateRoomDto,
  ) {
    await assertWorkspaceMember(this.prisma, workspaceId, userId, ['OWNER', 'ADMIN']);

    if (
      dto.name === undefined &&
      dto.roomType === undefined &&
      dto.positionX === undefined &&
      dto.positionY === undefined &&
      dto.positionZ === undefined &&
      dto.config === undefined
    ) {
      throw new BadRequestException('Minimal satu field harus diisi untuk pembaruan');
    }

    await assertOfficeInWorkspace(this.prisma, workspaceId, officeId);

    const existing = await this.prisma.officeRoom.findFirst({
      where: {
        id: roomId,
        officeId,
        office: {
          workspaceId,
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('Room tidak ditemukan');
    }

    const updated = await this.prisma.officeRoom.update({
      where: { id: roomId },
      data: {
        ...(dto.name !== undefined ? { name: dto.name } : {}),
        ...(dto.roomType !== undefined ? { roomType: dto.roomType } : {}),
        ...(dto.positionX !== undefined ? { positionX: dto.positionX } : {}),
        ...(dto.positionY !== undefined ? { positionY: dto.positionY } : {}),
        ...(dto.positionZ !== undefined ? { positionZ: dto.positionZ } : {}),
        ...(dto.config !== undefined ? { config: dto.config as object } : {}),
      },
    });

    return this.toResponse(updated);
  }

  async remove(userId: string, workspaceId: string, officeId: string, roomId: string) {
    await assertWorkspaceMember(this.prisma, workspaceId, userId, ['OWNER', 'ADMIN']);
    await assertOfficeInWorkspace(this.prisma, workspaceId, officeId);

    const existing = await this.prisma.officeRoom.findFirst({
      where: {
        id: roomId,
        officeId,
        office: {
          workspaceId,
        },
      },
    });

    if (!existing) {
      throw new NotFoundException('Room tidak ditemukan');
    }

    await this.prisma.officeRoom.delete({
      where: { id: roomId },
    });
  }

  private toResponse(room: {
    id: string;
    officeId: string;
    name: string;
    roomType: string;
    positionX: number;
    positionY: number;
    positionZ: number;
    config: unknown;
    createdAt: Date;
    updatedAt: Date;
  }) {
    return {
      id: room.id,
      officeId: room.officeId,
      name: room.name,
      roomType: room.roomType,
      positionX: room.positionX,
      positionY: room.positionY,
      positionZ: room.positionZ,
      config: room.config ?? null,
      createdAt: room.createdAt,
      updatedAt: room.updatedAt,
    };
  }
}
