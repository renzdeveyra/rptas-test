import 'dotenv/config';
import { randomBytes, scryptSync } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  Prisma,
  PrismaClient,
  type Role,
} from '../src/generated/prisma/client.js';

const matrix: { roles: Pick<Role, 'code' | 'division'>[] } = JSON.parse(
  readFileSync(join(import.meta.dirname, '../docs/qc-rbac-matrix.json'), 'utf8'),
);

// No shared default password. Set QC_SEED_PASSWORD before the first local seed.
function samplePasswordHash() {
  const salt = randomBytes(16).toString('hex');
  const secret = process.env.QC_SEED_PASSWORD || randomBytes(32);
  const digest = scryptSync(secret, salt, 64).toString('hex');
  return `scrypt$${salt}$${digest}`;
}

async function seedAccounts(tx: Prisma.TransactionClient) {
  for (const { code, division } of matrix.roles) {
    const role = await tx.role.upsert({
      where: { code },
      create: { code, division },
      update: {},
    });
    const identifier = `${code.toLowerCase()}@qc.example`;
    // A partial unique index is not a Prisma upsert selector.
    const existing = await tx.userAccount.findFirst({
      where: { identifier, deletedAt: null },
      select: { id: true },
    });
    if (existing) continue;
    const user = await tx.userAccount.create({
      data: {
        identifier,
        passwordHash: samplePasswordHash(),
        userType: division ? 'PERSONNEL' : 'CITIZEN',
      },
      select: { id: true },
    });
    const profile = { userAccountId: user.id, roleId: role.id };
    if (division) {
      await tx.personnel.create({
        data: {
          ...profile,
          division,
          firstName: 'Sample',
          lastName: code.replaceAll('_', ' '),
        },
      });
    } else {
      await tx.citizenProfile.create({ data: profile });
    }
  }
}

async function seedServices(tx: Prisma.TransactionClient) {
  const services = [
    {
      code: 'TRANSFER',
      leadDivision: 'PVSD',
      fee: {
        code: 'LATE_FILING_PENALTY',
        amount: '2000.00',
        perUnit: 'REQUEST',
      },
    },
    {
      code: 'CTC_TD',
      leadDivision: 'ARMD',
      fee: { code: 'SECRETARY_FEE_CTC_TD', amount: '100.00', perUnit: 'COPY' },
    },
  ] as const;
  for (const { code, leadDivision, fee } of services) {
    const service = await tx.serviceType.upsert({
      where: { code },
      create: { code, leadDivision },
      update: {},
    });
    await tx.serviceFee.upsert({
      where: {
        serviceTypeId_code: { serviceTypeId: service.id, code: fee.code },
      },
      create: { serviceTypeId: service.id, ...fee },
      update: {},
    });
  }
}

async function seedLegacyDeclaration(tx: Prisma.TransactionClient) {
  const tdNumber = 'QC-DEMO-TD-0001';
  // Rerunning the seed must not undo a transfer or reactivate a superseded TD.
  const existing = await tx.taxDeclaration.findUnique({
    where: { tdNumber },
    select: { id: true },
  });
  if (existing) return;
  const assessor = await tx.personnel.findFirstOrThrow({
    where: {
      role: { code: 'CITY_ASSESSOR' },
      user: {
        identifier: 'city_assessor@qc.example',
        deletedAt: null,
        isActive: true,
      },
    },
    select: { id: true, userAccountId: true },
  });
  const property = await tx.property.create({
    data: {
      pin: 'QC-DEMO-PIN-0001',
      propertyType: 'LAND',
      streetAddress: '1 Sample Street',
      barangay: 'Teachers Village East',
      district: 'IV',
      city: 'Quezon City',
      boundaries: 'N: Lot 2; E: Lot 3; S: Sample Street; W: Lot 4',
      lotAreaSqm: '200.00',
      owner: {
        create: {
          ownerType: 'INDIVIDUAL',
          firstName: 'Ana',
          lastName: 'Sample',
          tin: '000-000-000-000',
        },
      },
    },
    select: { id: true, ownerId: true },
  });
  const td = await tx.taxDeclaration.create({
    data: {
      tdNumber,
      titleNumber: 'QC-DEMO-TCT-0001',
      propertyId: property.id,
      declaredOwnerId: property.ownerId,
      faasRecordId: null,
      declaredArea: '200.00',
      marketValue: '4000000.00',
      assessmentLevel: '0.0500',
      assessedValue: '200000.00',
      effectivityYear: 2026,
      effectivityQuarter: 1,
      taxability: 'TAXABLE',
      memoranda: 'Sample verified legacy TD; no electronic FAAS.',
      approvedById: assessor.id,
      approvedAt: new Date('2025-12-15T09:00:00+08:00'),
      status: 'ACTIVE',
    },
    select: { id: true },
  });
  await tx.transactionLog.create({
    data: {
      actorId: assessor.userAccountId,
      personnelId: assessor.id,
      actionPerformed: 'LEGACY_TD_VERIFIED',
      formDataSnapshot: {
        role: 'CITY_ASSESSOR',
        division: 'OCA',
        taxDeclarationId: td.id,
      },
    },
  });
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString || process.env.NODE_ENV === 'production') {
    throw new Error('QC sample seed requires a non-production DATABASE_URL.');
  }
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  try {
    await prisma.$transaction(
      async (tx) => {
        await seedAccounts(tx);
        await seedServices(tx);
        await seedLegacyDeclaration(tx);
      },
      { timeout: 30_000 },
    );
  } finally {
    await prisma.$disconnect();
  }
}

main().catch((error: unknown) => {
  console.error(
    'QC seed failed:',
    error instanceof Prisma.PrismaClientKnownRequestError
      ? error.code
      : 'Check the local database configuration and migration.',
  );
  process.exitCode = 1;
});
