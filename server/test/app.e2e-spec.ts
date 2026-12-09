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

function createFakePrisma() {
  const users: FakeUser[] = [];
  let seq = 1;

  return {
    $connect: async () => undefined,
    $disconnect: async () => undefined,
    $queryRaw: async () => [{ '?column?': 1 }],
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
          id: `user-${seq++}`,
          name: data.name,
          email: data.email,
          passwordHash: data.passwordHash,
          createdAt: new Date(),
        };
        users.push(record);
        if (!select) return record;
        return Object.fromEntries(
          Object.entries(record).filter(([k]) => select[k]),
        );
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
        return Object.fromEntries(
          Object.entries(found).filter(([k]) => select[k]),
        );
      },
    },
  };
}

describe('App (e2e)', () => {
  let app: INestApplication<App>;

  beforeEach(async () => {
    const fakePrisma = createFakePrisma();

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(fakePrisma)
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
});
