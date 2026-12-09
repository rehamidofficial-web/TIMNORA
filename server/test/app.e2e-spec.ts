import { randomUUID } from 'node:crypto';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from './../src/app.module.js';
import { PrismaService } from './../src/prisma/prisma.service.js';

interface FakeUser {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  createdAt: Date;
}

interface FakeWorkspace {
  id: string;
  name: string;
  slug: string;
  ownerId: string;
  createdAt: Date;
  updatedAt: Date;
}

interface FakeMembership {
  id: string;
  workspaceId: string;
  userId: string;
  role: 'OWNER' | 'ADMIN' | 'MEMBER' | 'VIEWER';
}

interface FakeOffice {
  id: string;
  workspaceId: string;
  name: string;
  theme: string;
  layoutConfig: unknown;
  createdAt: Date;
  updatedAt: Date;
}

function createFakePrisma() {
  const users: FakeUser[] = [];
  const workspaces: FakeWorkspace[] = [];
  const memberships: FakeMembership[] = [];
  const offices: FakeOffice[] = [];

  const client = {
    $connect: async () => undefined,
    $disconnect: async () => undefined,
    $queryRaw: async () => [{ '?column?': 1 }],
    $transaction: async <T>(fn: (tx: typeof client) => Promise<T>): Promise<T> => {
      const wsSnapshot = [...workspaces];
      const memSnapshot = [...memberships];
      try {
        return await fn(client);
      } catch (err) {
        workspaces.length = 0;
        workspaces.push(...wsSnapshot);
        memberships.length = 0;
        memberships.push(...memSnapshot);
        throw err;
      }
    },
    user: {
      create: async ({
        data,
        select,
      }: {
        data: { name: string; email: string; passwordHash: string };
        select?: Record<string, boolean>;
      }) => {
        if (users.some((u) => u.email === data.email)) {
          const err = new Error('Unique constraint failed') as Error & { code: string };
          err.code = 'P2002';
          throw err;
        }
        const record: FakeUser = {
          id: randomUUID(),
          name: data.name,
          email: data.email,
          passwordHash: data.passwordHash,
          createdAt: new Date(),
        };
        users.push(record);
        if (!select) return record;
        return Object.fromEntries(Object.entries(record).filter(([k]) => select[k]));
      },
      findUnique: async ({
        where,
        select,
      }: {
        where: { id?: string; email?: string };
        select?: Record<string, boolean>;
      }) => {
        const found = users.find(
          (u) =>
            (where.id !== undefined && u.id === where.id) ||
            (where.email !== undefined && u.email === where.email),
        );
        if (!found) return null;
        if (!select) return found;
        return Object.fromEntries(Object.entries(found).filter(([k]) => select[k]));
      },
    },
    workspace: {
      create: async ({ data }: { data: { name: string; slug: string; ownerId: string } }) => {
        if (workspaces.some((w) => w.slug === data.slug)) {
          const err = new Error('Unique constraint failed') as Error & { code: string };
          err.code = 'P2002';
          throw err;
        }
        const now = new Date();
        const ws: FakeWorkspace = {
          id: randomUUID(),
          name: data.name,
          slug: data.slug,
          ownerId: data.ownerId,
          createdAt: now,
          updatedAt: now,
        };
        workspaces.push(ws);
        return ws;
      },
      update: async ({ where, data }: { where: { id: string }; data: { name: string } }) => {
        const ws = workspaces.find((w) => w.id === where.id);
        if (!ws) throw new Error('Not found');
        ws.name = data.name;
        ws.updatedAt = new Date();
        return ws;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = workspaces.findIndex((w) => w.id === where.id);
        if (idx === -1) throw new Error('Not found');
        const [removed] = workspaces.splice(idx, 1);
        for (let i = memberships.length - 1; i >= 0; i -= 1) {
          if (memberships[i].workspaceId === where.id) {
            memberships.splice(i, 1);
          }
        }
        for (let i = offices.length - 1; i >= 0; i -= 1) {
          if (offices[i].workspaceId === where.id) {
            offices.splice(i, 1);
          }
        }
        return removed;
      },
    },
    workspaceMember: {
      create: async ({
        data,
      }: {
        data: { workspaceId: string; userId: string; role: FakeMembership['role'] };
      }) => {
        const mem: FakeMembership = {
          id: randomUUID(),
          workspaceId: data.workspaceId,
          userId: data.userId,
          role: data.role,
        };
        memberships.push(mem);
        return mem;
      },
      findMany: async ({
        where,
      }: {
        where: { userId: string };
      }) => {
        return memberships
          .filter((m) => m.userId === where.userId)
          .map((m) => ({
            ...m,
            workspace: workspaces.find((w) => w.id === m.workspaceId)!,
          }))
          .sort((a, b) => b.workspace.createdAt.getTime() - a.workspace.createdAt.getTime());
      },
      findUnique: async ({
        where,
        include,
      }: {
        where: { workspaceId_userId: { workspaceId: string; userId: string } };
        include?: { workspace?: boolean };
      }) => {
        const found = memberships.find(
          (m) =>
            m.workspaceId === where.workspaceId_userId.workspaceId &&
            m.userId === where.workspaceId_userId.userId,
        );
        if (!found) return null;
        if (include?.workspace) {
          return {
            ...found,
            workspace: workspaces.find((w) => w.id === found.workspaceId)!,
          };
        }
        return found;
      },
    },
    office: {
      create: async ({
        data,
      }: {
        data: { workspaceId: string; name: string; theme?: string; layoutConfig?: unknown };
      }) => {
        const now = new Date();
        const office: FakeOffice = {
          id: randomUUID(),
          workspaceId: data.workspaceId,
          name: data.name,
          theme: data.theme ?? 'asli',
          layoutConfig: data.layoutConfig ?? null,
          createdAt: now,
          updatedAt: now,
        };
        offices.push(office);
        return office;
      },
      findMany: async ({
        where,
        orderBy,
      }: {
        where: { workspaceId: string };
        orderBy?: { createdAt?: 'asc' | 'desc' };
      }) => {
        const list = offices.filter((o) => o.workspaceId === where.workspaceId);
        if (orderBy?.createdAt === 'desc') {
          return [...list].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
        }
        return list;
      },
      findFirst: async ({ where }: { where: { id: string; workspaceId: string } }) => {
        return offices.find((o) => o.id === where.id && o.workspaceId === where.workspaceId) ?? null;
      },
      update: async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { name?: string; layoutConfig?: unknown };
      }) => {
        const office = offices.find((o) => o.id === where.id);
        if (!office) throw new Error('Not found');
        if (data.name !== undefined) office.name = data.name;
        if (data.layoutConfig !== undefined) office.layoutConfig = data.layoutConfig;
        office.updatedAt = new Date();
        return office;
      },
      delete: async ({ where }: { where: { id: string } }) => {
        const idx = offices.findIndex((o) => o.id === where.id);
        if (idx === -1) throw new Error('Not found');
        const [removed] = offices.splice(idx, 1);
        return removed;
      },
    },
  };

  return { client, memberships, offices };
}

describe('App (e2e)', () => {
  let app: INestApplication<App>;
  let fakeMemberships: FakeMembership[];
  let fakeOffices: FakeOffice[];

  beforeEach(async () => {
    const fake = createFakePrisma();
    fakeMemberships = fake.memberships;
    fakeOffices = fake.offices;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(fake.client)
      .compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  async function registerAndLogin(name: string, email: string) {
    const reg = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({ name, email, password: 'PasswordKuat123!' })
      .expect(201);

    const login = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({ email, password: 'PasswordKuat123!' })
      .expect(200);

    return { id: reg.body.id as string, token: login.body.accessToken as string };
  }

  it('/api/v1/health (GET)', () => {
    return request(app.getHttpServer())
      .get('/api/v1/health')
      .expect(200)
      .expect((res) => {
        expect(res.body.status).toBe('ok');
        expect(res.body.service).toBe('timnora-api');
        expect(typeof res.body.time).toBe('string');
      });
  });

  it('register, login, and /auth/me flow', async () => {
    const registerRes = await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        name: 'Budi Santoso',
        email: ' Budi@Example.com ',
        password: 'PasswordKuat123!',
      })
      .expect(201);

    expect(registerRes.body).toMatchObject({
      name: 'Budi Santoso',
      email: 'budi@example.com',
    });
    expect(registerRes.body.id).toBeDefined();
    expect(registerRes.body.passwordHash).toBeUndefined();

    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        name: 'Budi Dua',
        email: 'budi@example.com',
        password: 'PasswordKuat123!',
      })
      .expect(409);

    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        name: 'Pendek',
        email: 'pendek@example.com',
        password: '123',
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/auth/register')
      .send({
        name: 'Asing',
        email: 'asing@example.com',
        password: 'PasswordKuat123!',
        role: 'ADMIN',
      })
      .expect(400);

    const loginRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'budi@example.com',
        password: 'PasswordKuat123!',
      })
      .expect(200);

    expect(loginRes.body.tokenType).toBe('Bearer');
    expect(loginRes.body.accessToken).toBeDefined();
    expect(loginRes.body.user).toEqual({
      id: registerRes.body.id,
      name: 'Budi Santoso',
      email: 'budi@example.com',
    });
    expect(loginRes.body.user.passwordHash).toBeUndefined();

    const wrongPassRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'budi@example.com',
        password: 'SalahPassword123!',
      })
      .expect(401);

    const unknownEmailRes = await request(app.getHttpServer())
      .post('/api/v1/auth/login')
      .send({
        email: 'tidakada@example.com',
        password: 'PasswordKuat123!',
      })
      .expect(401);

    expect(wrongPassRes.body.message).toBe('Email atau password salah');
    expect(unknownEmailRes.body.message).toBe(wrongPassRes.body.message);

    const meRes = await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${loginRes.body.accessToken}`)
      .expect(200);

    expect(meRes.body).toEqual({
      id: registerRes.body.id,
      name: 'Budi Santoso',
      email: 'budi@example.com',
    });

    await request(app.getHttpServer()).get('/api/v1/auth/me').expect(401);

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', 'Bearer token-rusak-tidak-valid')
      .expect(401);

    const jwtService = app.get(JwtService);
    const configService = app.get(ConfigService);
    const expiredToken = await jwtService.signAsync(
      { sub: registerRes.body.id },
      { secret: configService.get<string>('AUTH_SECRET'), expiresIn: '-1s' },
    );

    await request(app.getHttpServer())
      .get('/api/v1/auth/me')
      .set('Authorization', `Bearer ${expiredToken}`)
      .expect(401);
  }, 15000);

  it('workspaces CRUD, isolation, and RBAC flow', async () => {
    await request(app.getHttpServer()).get('/api/v1/workspaces').expect(401);

    const userA = await registerAndLogin('User A', 'usera@example.com');
    const userB = await registerAndLogin('User B', 'userb@example.com');

    // Validasi input & UUID
    await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: '   ' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'a'.repeat(101) })
      .expect(400);

    await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Valid', extraField: true })
      .expect(400);

    await request(app.getHttpServer())
      .get('/api/v1/workspaces/bukan-uuid')
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(400);

    // Buat workspace & slug unik untuk nama yang sama
    const ws1 = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: ' Kantor Utama ' })
      .expect(201);

    expect(ws1.body).toMatchObject({
      name: 'Kantor Utama',
      slug: 'kantor-utama',
      role: 'OWNER',
    });

    const ws2 = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Kantor Utama' })
      .expect(201);

    expect(ws2.body.slug).not.toBe(ws1.body.slug);
    expect(ws2.body.slug.startsWith('kantor-utama-')).toBe(true);

    // Daftar workspace terisolasi
    const listA = await request(app.getHttpServer())
      .get('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(200);
    expect(listA.body).toHaveLength(2);

    const listB = await request(app.getHttpServer())
      .get('/api/v1/workspaces')
      .set('Authorization', `Bearer ${userB.token}`)
      .expect(200);
    expect(listB.body).toHaveLength(0);

    // User B bukan anggota -> 404 pada GET, PATCH, DELETE
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .expect(404);

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ name: 'Dibajak' })
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .expect(404);

    // Tambahkan User B sebagai MEMBER -> bisa GET, tetapi PATCH & DELETE 403
    fakeMemberships.push({
      id: randomUUID(),
      workspaceId: ws1.body.id,
      userId: userB.id,
      role: 'MEMBER',
    });

    const getAsMember = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .expect(200);
    expect(getAsMember.body.role).toBe('MEMBER');

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ name: 'Ubah Member' })
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .expect(403);

    // Ubah role User B menjadi ADMIN -> boleh PATCH, DELETE tetap 403
    const memB = fakeMemberships.find(
      (m) => m.workspaceId === ws1.body.id && m.userId === userB.id,
    )!;
    memB.role = 'ADMIN';

    const patchAsAdmin = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .send({ name: 'Kantor Admin' })
      .expect(200);
    expect(patchAsAdmin.body.name).toBe('Kantor Admin');
    expect(patchAsAdmin.body.slug).toBe('kantor-utama');

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userB.token}`)
      .expect(403);

    // OWNER PATCH & DELETE sukses, lalu GET -> 404
    const patchAsOwner = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .send({ name: 'Kantor Final' })
      .expect(200);
    expect(patchAsOwner.body.name).toBe('Kantor Final');
    expect(patchAsOwner.body.slug).toBe('kantor-utama');

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(204);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${ws1.body.id}`)
      .set('Authorization', `Bearer ${userA.token}`)
      .expect(404);
  }, 20000);

  it('offices CRUD, RBAC, isolation, validation, and cascade delete', async () => {
    const owner = await registerAndLogin('Owner', 'owner-office@example.com');
    const admin = await registerAndLogin('Admin', 'admin-office@example.com');
    const member = await registerAndLogin('Member', 'member-office@example.com');
    const viewer = await registerAndLogin('Viewer', 'viewer-office@example.com');
    const outsider = await registerAndLogin('Outsider', 'outsider-office@example.com');

    const wsA = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Workspace A' })
      .expect(201);

    const wsB = await request(app.getHttpServer())
      .post('/api/v1/workspaces')
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Workspace B' })
      .expect(201);

    fakeMemberships.push(
      { id: randomUUID(), workspaceId: wsA.body.id, userId: admin.id, role: 'ADMIN' },
      { id: randomUUID(), workspaceId: wsA.body.id, userId: member.id, role: 'MEMBER' },
      { id: randomUUID(), workspaceId: wsA.body.id, userId: viewer.id, role: 'VIEWER' },
    );

    // Tanpa token -> 401
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .expect(401);

    // ID bukan UUID -> 400
    await request(app.getHttpServer())
      .get('/api/v1/workspaces/bukan-uuid/offices')
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(400);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices/bukan-uuid`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(400);

    // OWNER membuat office -> 201
    const office1 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: '  Kantor Pusat  ', layoutConfig: { grid: 10 } })
      .expect(201);

    expect(office1.body).toMatchObject({
      workspaceId: wsA.body.id,
      name: 'Kantor Pusat',
      theme: 'asli',
      layoutConfig: { grid: 10 },
    });

    // ADMIN boleh membuat office -> 201
    const office2 = await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ name: 'Kantor Cabang' })
      .expect(201);

    // Office di workspace B
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsB.body.id}/offices`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Kantor Workspace B' })
      .expect(201);

    // MEMBER dan VIEWER ditolak (403) pada aksi tulis
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ name: 'Ditolak' })
      .expect(403);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .send({ name: 'Ditolak' })
      .expect(403);

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${member.token}`)
      .send({ name: 'Ditolak' })
      .expect(403);

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsA.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .expect(403);

    // Daftar hanya berisi office di workspace A, urut terbaru
    const listRes = await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${viewer.token}`)
      .expect(200);

    expect(listRes.body).toHaveLength(2);
    expect(listRes.body[0].id).toBe(office2.body.id);
    expect(listRes.body[1].id).toBe(office1.body.id);

    // Detail oleh anggota -> 200
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${member.token}`)
      .expect(200);

    // Outsider mendapat 404 di semua endpoint
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .expect(404);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ name: 'Outsider' })
      .expect(404);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .expect(404);

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .send({ name: 'Outsider' })
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsA.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${outsider.token}`)
      .expect(404);

    // Office dari workspace A tidak bisa diakses lewat workspaceId B -> 404
    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsB.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(404);

    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsB.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Cross' })
      .expect(404);

    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsB.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(404);

    // Validasi body: nama kosong / terlalu panjang / layoutConfig bukan objek / terlalu besar / field asing -> 400
    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: '   ' })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'a'.repeat(101) })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Valid', layoutConfig: [1, 2, 3] })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Valid', layoutConfig: { big: 'x'.repeat(21 * 1024) } })
      .expect(400);

    await request(app.getHttpServer())
      .post(`/api/v1/workspaces/${wsA.body.id}/offices`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({ name: 'Valid', workspaceId: wsB.body.id })
      .expect(400);

    // PATCH kosong -> 400
    await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .send({})
      .expect(400);

    // PATCH sukses -> 200
    const patched = await request(app.getHttpServer())
      .patch(`/api/v1/workspaces/${wsA.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ name: 'Kantor Pusat Baru', layoutConfig: { grid: 20 } })
      .expect(200);
    expect(patched.body.name).toBe('Kantor Pusat Baru');
    expect(patched.body.layoutConfig).toEqual({ grid: 20 });

    // DELETE sukses -> 204, lalu GET -> 404
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsA.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(204);

    await request(app.getHttpServer())
      .get(`/api/v1/workspaces/${wsA.body.id}/offices/${office1.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(404);

    // onDelete: Cascade — menghapus workspace ikut menghapus office
    expect(fakeOffices.some((o) => o.workspaceId === wsA.body.id)).toBe(true);
    await request(app.getHttpServer())
      .delete(`/api/v1/workspaces/${wsA.body.id}`)
      .set('Authorization', `Bearer ${owner.token}`)
      .expect(204);
    expect(fakeOffices.some((o) => o.workspaceId === wsA.body.id)).toBe(false);
  }, 20000);
});
