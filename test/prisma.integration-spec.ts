import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

if (!process.env.DATABASE_URL) {
  throw new Error(
    'DATABASE_URL is required for integration tests. Run `docker compose up -d db`, ' +
      'then `npx prisma migrate deploy` and `npx prisma db seed`.',
  );
}

let moduleRef: TestingModule;
let prisma: PrismaService;

beforeAll(async () => {
  moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  prisma = moduleRef.get(PrismaService);
});

afterAll(async () => {
  await moduleRef.close();
});

describe('PrismaService against a real database', () => {
  it('connects and reads seeded rows', async () => {
    expect(await prisma.role.count()).toBeGreaterThan(0);
    expect(await prisma.serviceType.count()).toBeGreaterThan(0);
  });

  it('executes an insert and rolls it back', async () => {
    const actor = await prisma.userAccount.findFirstOrThrow();
    const before = await prisma.transactionLog.count();

    await expect(
      prisma.$transaction(async (tx) => {
        await tx.transactionLog.create({
          data: {
            actorId: actor.id,
            actionPerformed: 'integration-test',
            formDataSnapshot: {},
          },
        });
        throw new Error('intentional-rollback');
      }),
    ).rejects.toThrow('intentional-rollback');

    expect(await prisma.transactionLog.count()).toBe(before);
  });

  it('enforces the role/division matrix at the database level', async () => {
    await expect(
      prisma.role.create({
        data: { code: 'CITY_ASSESSOR', division: 'TMD' },
      }),
    ).rejects.toThrow();
  });
});
