import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { Prisma } from '../../generated/prisma/client.js';
import type { RoleCode } from '../../generated/prisma/enums.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedPrincipal } from '../identity/identity.types.js';
import { RbacMatrixService } from '../identity/rbac/rbac-matrix.service.js';
import { AuditLogService, redactSnapshot } from './audit-log.service.js';
import { specialRoutingReasons } from './special-routing.js';
import {
  addWorkingDays,
  complianceDeadline,
  extendToNextWorkingDay,
  hasDeadlineElapsed,
} from './working-days.js';
import { RequestsService } from './requests.service.js';

const friday = new Date('2026-03-06T08:00:00.000Z');

function stubPrisma(overrides: Record<string, unknown>): PrismaService {
  return overrides as unknown as PrismaService;
}

function principal(
  roleCode: RoleCode,
  overrides: Partial<AuthenticatedPrincipal> = {},
): AuthenticatedPrincipal {
  return {
    userAccountId: '11111111-1111-1111-1111-111111111111',
    identifier: 'user@qc.example',
    userType: 'PERSONNEL',
    roleCode,
    division: null,
    personnelId: null,
    citizenProfileId: null,
    ...overrides,
  };
}

function requestsService(prisma: PrismaService): RequestsService {
  const matrix = new RbacMatrixService();
  const audit = new AuditLogService(prisma);
  return new RequestsService(prisma, audit, matrix, () => friday);
}

describe('working-day arithmetic', () => {
  it('skips Saturday and Sunday', () => {
    expect(addWorkingDays(friday, 1).toISOString()).toBe(
      '2026-03-09T08:00:00.000Z',
    );
    expect(addWorkingDays(friday, 5).toISOString()).toBe(
      '2026-03-13T08:00:00.000Z',
    );
  });

  it('counts the 15-working-day compliance deadline', () => {
    expect(complianceDeadline(friday).toISOString()).toBe(
      '2026-03-27T08:00:00.000Z',
    );
  });

  it('skips a declared holiday and extends a weekend deadline', () => {
    const holidays = new Set(['2026-03-10']);
    expect(addWorkingDays(friday, 15, holidays).toISOString()).toBe(
      '2026-03-30T08:00:00.000Z',
    );
    expect(
      extendToNextWorkingDay(
        new Date('2026-03-07T08:00:00.000Z'),
      ).toISOString(),
    ).toBe('2026-03-09T08:00:00.000Z');
  });

  it('rejects a negative count and reports elapsed deadlines', () => {
    expect(() => addWorkingDays(friday, -1)).toThrow(RangeError);
    const deadline = complianceDeadline(friday);
    expect(hasDeadlineElapsed(deadline, friday)).toBe(false);
    expect(
      hasDeadlineElapsed(deadline, new Date('2026-03-27T08:00:00.001Z')),
    ).toBe(true);
  });
});

describe('special routing predicate', () => {
  it('triggers at 5000 sqm or more', () => {
    expect(specialRoutingReasons({ lotAreaSqm: '4999.99' })).toEqual([]);
    expect(specialRoutingReasons({ lotAreaSqm: '5000.00' })).toEqual([
      'LAND_AREA_GTE_5000_SQM',
    ]);
    expect(
      specialRoutingReasons({ lotAreaSqm: new Prisma.Decimal('12000.50') }),
    ).toEqual(['LAND_AREA_GTE_5000_SQM']);
  });

  it('triggers on legal, claim and bulk flags', () => {
    expect(
      specialRoutingReasons({
        lotAreaSqm: '100.00',
        legalDispute: true,
        courtOrder: true,
        overlappingClaim: true,
        bulkRequest: true,
      }),
    ).toEqual([
      'LEGAL_DISPUTE',
      'COURT_ORDER',
      'OVERLAPPING_CLAIM',
      'BULK_REQUEST',
    ]);
    expect(specialRoutingReasons({ lotAreaSqm: null })).toEqual([]);
  });
});

describe('audit snapshot redaction', () => {
  it('drops secrets and keeps case identifiers', () => {
    const snapshot = redactSnapshot({
      passwordHash: 'scrypt$aa$bb',
      nested: { token: 'abc', pin: 'QC-DEMO-PIN-0001' },
      issuedAt: new Date('2026-03-06T08:00:00.000Z'),
      amount: 100,
    });
    expect(snapshot).toEqual({
      passwordHash: '[REDACTED]',
      nested: { token: '[REDACTED]', pin: 'QC-DEMO-PIN-0001' },
      issuedAt: '2026-03-06T08:00:00.000Z',
      amount: 100,
    });
  });

  it('writes the append-only row inside the caller transaction', async () => {
    const created: unknown[] = [];
    const tx = {
      transactionLog: {
        create: (args: unknown) => {
          created.push(args);
          return { id: 'log-1' };
        },
      },
    } as unknown as Prisma.TransactionClient;
    const audit = new AuditLogService(stubPrisma({}));
    await audit.append(tx, {
      requestId: 'request-1',
      actorId: 'actor-1',
      personnelId: null,
      actionPerformed: 'TEST_ACTION',
      fromStatus: 'SUBMITTED',
      toStatus: 'UNDER_EVALUATION',
      remarks: 'ok',
      formDataSnapshot: { apiKey: 'secret-value' },
    });
    expect(created).toEqual([
      {
        data: {
          requestId: 'request-1',
          actorId: 'actor-1',
          personnelId: null,
          actionPerformed: 'TEST_ACTION',
          fromStatus: 'SUBMITTED',
          toStatus: 'UNDER_EVALUATION',
          remarks: 'ok',
          formDataSnapshot: { apiKey: '[REDACTED]' },
        },
        select: { id: true },
      },
    ]);
  });
});

describe('request visibility scoping', () => {
  it('limits a citizen to requests filed by their own profile', async () => {
    const where: unknown[] = [];
    const prisma = stubPrisma({
      serviceRequest: {
        findMany: (args: { where: unknown }) => {
          where.push(args.where);
          return [];
        },
        count: () => 0,
      },
    });
    const service = requestsService(prisma);
    const result = await service.list(
      principal('CITIZEN_APPLICANT', {
        userType: 'CITIZEN',
        citizenProfileId: '22222222-2222-2222-2222-222222222222',
      }),
      { limit: 20, offset: 0, status: 'SUBMITTED' },
    );
    expect(where).toEqual([
      {
        requestor: {
          citizenProfile: {
            userAccountId: '11111111-1111-1111-1111-111111111111',
          },
        },
        status: 'SUBMITTED',
      },
    ]);
    expect(result).toEqual({ items: [], total: 0, limit: 20, offset: 0 });
  });

  it('lets a read_all role list every request', async () => {
    const where: unknown[] = [];
    const prisma = stubPrisma({
      serviceRequest: {
        findMany: (args: { where: unknown }) => {
          where.push(args.where);
          return [];
        },
        count: () => 0,
      },
    });
    const service = requestsService(prisma);
    await service.list(principal('CITY_ASSESSOR'), { limit: 5, offset: 0 });
    expect(where).toEqual([{}]);
  });

  it('hides another filer request as not found', async () => {
    const prisma = stubPrisma({
      serviceRequest: { findFirst: () => null },
    });
    const service = requestsService(prisma);
    await expect(
      service.detail(
        principal('CITIZEN_APPLICANT', { userType: 'CITIZEN' }),
        '33333333-3333-3333-3333-333333333333',
      ),
    ).rejects.toThrow('Not Found');
  });
});

describe('special routing clearance', () => {
  const requestId = '44444444-4444-4444-4444-444444444444';

  it('rejects a request that is not held', async () => {
    const prisma = stubPrisma({
      $transaction: (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          serviceRequest: {
            findFirst: () => ({ id: requestId, status: 'UNDER_EVALUATION' }),
          },
        }),
    });
    const service = requestsService(prisma);
    await expect(
      service.clearSpecialRouting(
        principal('CITY_ASSESSOR', { personnelId: 'personnel-1' }),
        requestId,
        { remarks: 'Cleared after review' },
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('clears the hold, attributes clearance and logs atomically', async () => {
    const updates: unknown[] = [];
    const logs: unknown[] = [];
    const prisma = stubPrisma({
      $transaction: (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          serviceRequest: {
            findFirst: () => ({
              id: requestId,
              status: 'HELD_FOR_SPECIAL_ROUTING',
              specialRoutingReason: 'LAND_AREA_GTE_5000_SQM',
            }),
            updateMany: (args: unknown) => {
              updates.push(args);
              return { count: 1 };
            },
          },
          transactionLog: {
            create: (args: { data: unknown }) => {
              logs.push(args.data);
              return { id: 'log-1' };
            },
          },
        }),
    });
    const service = requestsService(prisma);
    const result = await service.clearSpecialRouting(
      principal('CITY_ASSESSOR', { personnelId: 'personnel-1' }),
      requestId,
      { remarks: 'City Assessor cleared the hold' },
    );
    expect(result).toEqual({
      id: requestId,
      status: 'SUBMITTED',
      specialRoutingClearedAt: friday,
    });
    expect(updates).toEqual([
      {
        where: { id: requestId, status: 'HELD_FOR_SPECIAL_ROUTING' },
        data: {
          specialRoutingClearedAt: friday,
          specialRoutingClearedById: 'personnel-1',
          status: 'SUBMITTED',
        },
      },
    ]);
    expect(logs).toEqual([
      {
        requestId,
        actorId: '11111111-1111-1111-1111-111111111111',
        personnelId: 'personnel-1',
        actionPerformed: 'SPECIAL_ROUTING_CLEARED',
        fromStatus: 'HELD_FOR_SPECIAL_ROUTING',
        toStatus: 'SUBMITTED',
        remarks: 'City Assessor cleared the hold',
        formDataSnapshot: {
          specialRoutingReason: 'LAND_AREA_GTE_5000_SQM',
          clearedAt: '2026-03-06T08:00:00.000Z',
        },
      },
    ]);
  });
});

describe('document metadata intake', () => {
  const requestId = '55555555-5555-5555-5555-555555555555';

  it('rejects uploads on a discarded request', async () => {
    const prisma = stubPrisma({
      serviceRequest: {
        findFirst: () => ({
          id: requestId,
          status: 'DISCARDED_NON_COMPLIANCE',
        }),
      },
    });
    const service = requestsService(prisma);
    await expect(
      service.addDocument(principal('ADMIN_ASSISTANT'), requestId, {
        documentType: 'OWNER_GOV_ID_3_SIGNATURES',
        originalName: 'id.pdf',
        storagePath: 'qc/2026/id.pdf',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('stores metadata only for an assisted filing', async () => {
    const created: unknown[] = [];
    const prisma = stubPrisma({
      serviceRequest: {
        findFirst: () => ({ id: requestId, status: 'UNDER_EVALUATION' }),
      },
      documentUpload: {
        create: (args: unknown) => {
          created.push(args);
          return { id: 'upload-1' };
        },
      },
    });
    const service = requestsService(prisma);
    await service.addDocument(principal('ASSESSMENT_CLERK_II'), requestId, {
      documentType: 'OWNER_GOV_ID_3_SIGNATURES',
      originalName: 'id.pdf',
      storagePath: 'qc/2026/id.pdf',
      fileSizeBytes: 2048,
    });
    expect(created).toEqual([
      {
        data: {
          requestId,
          uploadedById: '11111111-1111-1111-1111-111111111111',
          documentType: 'OWNER_GOV_ID_3_SIGNATURES',
          originalName: 'id.pdf',
          storagePath: 'qc/2026/id.pdf',
          mimeType: null,
          fileSizeBytes: 2048n,
        },
        select: {
          id: true,
          requestId: true,
          documentType: true,
          originalName: true,
          storagePath: true,
          mimeType: true,
          fileSizeBytes: true,
          uploadedAt: true,
        },
      },
    ]);
  });
});
