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

function createFakePrisma() {
  const users: FakeUser[] = [];
  const workspaces: FakeWorkspace[] = [];
  const memberships: FakeMembership[] = [];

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
  };

  return { client, memberships };
}

describe('App (e2e)', () => {
  let app: INestApplication<App>;
  let fakeMemberships: FakeMembership[];

  beforeEach(async () => {
    const fake = createFakePrisma();
    fakeMemberships = fake.memberships;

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
});
