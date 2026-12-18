import { randomUUID, scryptSync } from 'node:crypto';
import type { Server } from 'node:http';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

const input = { identifier: 'user@qc.example', password: randomUUID() };
const salt = '01'.repeat(16);
const hash = scryptSync(input.password, salt, 64).toString('hex');
const role = { code: 'CITIZEN_APPLICANT' };
const account = {
  id: randomUUID(),
  identifier: input.identifier,
  userType: 'CITIZEN',
  isActive: true,
  deletedAt: null,
  passwordHash: `scrypt$${salt}$${hash}`,
  personnel: null,
  citizenProfile: { id: randomUUID(), role },
};
const fixture = await Test.createTestingModule({ imports: [AppModule] })
  .overrideProvider(PrismaService)
  .useValue({ userAccount: { findFirst: () => account } })
  .compile();
const app = fixture.createNestApplication();
configureApp(app);
await app.init();
afterAll(() => app.close());
const api = request(app.getHttpServer() as Server);
const login = () => api.post('/auth/login').send(input);

it('logs in same-origin and returns only the live citizen principal', async () => {
  const res = await login()
    .set('Sec-Fetch-Site', 'same-origin')
    .expect(200)
    .expect('X-Content-Type-Options', 'nosniff');
  expect(res.headers).not.toHaveProperty('x-powered-by');
  const { accessToken } = res.body as { accessToken: string };
  expect(res.body).toEqual({
    accessToken,
    tokenType: 'Bearer',
    expiresIn: 900,
  });
  await api
    .get('/auth/me')
    .auth(accessToken, { type: 'bearer' })
    .expect(200)
    .expect({
      userAccountId: account.id,
      identifier: account.identifier,
      userType: 'CITIZEN',
      roleCode: role.code,
      division: null,
      personnelId: null,
      citizenProfileId: account.citizenProfile.id,
    });
});

it.each([
  ['Sec-Fetch-Site', 'cross-site'],
  ['Origin', 'https://evil.example'],
])('blocks foreign %s', async (key, value) => {
  const res = await login()
    .set(key, value)
    .expect(403)
    .expect('X-Content-Type-Options', 'nosniff');
  expect(res.headers).not.toHaveProperty('x-powered-by');
});

it('rejects unauthenticated reads and unexpected login fields', async () => {
  await api.get('/auth/me').expect(401);
  await login().send({ password: 'wrong' }).expect(401);
  await login().send({ role: 'SYSTEM_ADMIN' }).expect(400);
});
