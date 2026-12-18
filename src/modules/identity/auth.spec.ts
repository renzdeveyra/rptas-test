import { randomUUID, scryptSync } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host.js';
import { Test } from '@nestjs/testing';
import { expect, it, vi } from 'vitest';
import { PrismaService } from '../../prisma/prisma.service.js';
import { signJwt, verifyJwt, verifyPassword } from './auth.crypto.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

const secret = randomUUID();
const id = randomUUID();
const userType = 'PERSONNEL';
const subject = { sub: id, userType } as const;
const salt = 'ab'.repeat(16);
const password = randomUUID();
const digest = scryptSync(password, salt, 64).toString('hex');
const passwordHash = `scrypt$${salt}$${digest}`;

it('checks seed hashes and rejects wrong or malformed credentials', () => {
  expect(verifyPassword(password, passwordHash)).toBe(true);
  expect(verifyPassword('bad', passwordHash)).toBe(false);
  expect(verifyPassword(password, passwordHash + 'x')).toBe(false);
  expect(verifyPassword(password, 'scrypt$bad')).toBe(false);
});

it('accepts only intact, unexpired HS256 tokens', () => {
  const token = signJwt(subject, secret, 60);
  const [head, body, sig] = token.split('.');
  const none = Buffer.from('{"alg":"none"}').toString('base64url');
  const claims = verifyJwt(token, secret);
  expect(claims).toMatchObject(subject);
  expect(claims?.exp).toBe(Number(claims?.iat) + 60);
  expect(verifyJwt(`${head}.${body}x.${sig}`, secret)).toBeNull();
  expect(verifyJwt(`${none}.${body}.`, secret)).toBeNull();
  expect(verifyJwt(token, randomUUID())).toBeNull();
  expect(verifyJwt(token + '.', secret)).toBeNull();
  expect(verifyJwt(signJwt(subject, secret, 0), secret)).toBeNull();
});

const findFirst = vi.fn();
const module = await Test.createTestingModule({
  providers: [
    AuthService,
    JwtAuthGuard,
    { provide: PrismaService, useValue: { userAccount: { findFirst } } },
    {
      provide: ConfigService,
      useValue: new ConfigService({ JWT_SECRET: secret, JWT_EXPIRES_IN: 60 }),
    },
  ],
}).compile();
const account = { id, userType, passwordHash, isActive: true, deletedAt: null };
const revoked = [{ isActive: false }, { deletedAt: new Date() }];
const denied = { status: 401 };

it('normalizes live identifiers and denies inactive or retired accounts', async () => {
  const login = () =>
    module.get(AuthService).login({ identifier: ' A ', password });
  findFirst.mockResolvedValueOnce(account);
  const { accessToken } = await login();
  expect(verifyJwt(accessToken, secret)).toMatchObject(subject);
  expect(findFirst.mock.calls[0][0]).toMatchObject({
    where: { identifier: 'a', deletedAt: null },
  });
  findFirst.mockResolvedValueOnce(null);
  await expect(login()).rejects.toMatchObject(denied);
  for (const patch of revoked) {
    findFirst.mockResolvedValueOnce({ ...account, ...patch });
    await expect(login()).rejects.toMatchObject(denied);
  }
});

it('reads the live staff role and revokes the same token immediately', async () => {
  const authorization = `Bearer ${signJwt(subject, secret, 60)}`;
  const req = { headers: { authorization } };
  const ctx = new ExecutionContextHost([req]);
  const check = () => module.get(JwtAuthGuard).canActivate(ctx);
  const role = { code: 'TAX_MAPPER' };
  const personnel = { id: randomUUID(), division: 'TMD', role };
  const live = { ...account, personnel, citizenProfile: null };
  findFirst.mockResolvedValueOnce(live);
  expect(await check()).toBe(true);
  expect(req).toMatchObject({ user: { roleCode: 'TAX_MAPPER' } });
  for (const patch of [...revoked, { personnel: null }]) {
    findFirst.mockResolvedValueOnce({ ...live, ...patch });
    await expect(check()).rejects.toMatchObject(denied);
  }
});
