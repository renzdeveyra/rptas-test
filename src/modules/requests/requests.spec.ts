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
  DEFAULT_HOLIDAY_CALENDAR,
  extendToNextWorkingDay,
  hasDeadlineElapsed,
  isWorkingDay,
  PHILIPPINE_HOLIDAY_CALENDAR,
  PHILIPPINE_HOLIDAYS,
  toManilaDateKey,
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
    const calendar = {
      holidays: new Set(['2026-03-10']),
      coveredThrough: '2026-12-31',
    };
    expect(addWorkingDays(friday, 15, calendar).toISOString()).toBe(
      '2026-03-30T08:00:00.000Z',
    );
    expect(
      extendToNextWorkingDay(
        new Date('2026-03-07T08:00:00.000Z'),
        calendar,
      ).toISOString(),
    ).toBe('2026-03-09T08:00:00.000Z');
  });

  it('applies the Philippine holiday calendar to the compliance deadline', () => {
    expect(PHILIPPINE_HOLIDAYS.has('2026-12-25')).toBe(true);
    expect(PHILIPPINE_HOLIDAYS.has('2026-04-02')).toBe(true);
    expect(
      complianceDeadline(
        new Date('2026-04-01T08:00:00.000Z'),
        PHILIPPINE_HOLIDAY_CALENDAR,
      ).toISOString(),
    ).toBe('2026-04-27T08:00:00.000Z');
    expect(DEFAULT_HOLIDAY_CALENDAR).toBe(PHILIPPINE_HOLIDAY_CALENDAR);
  });

  it('counts Manila calendar days, not UTC days', () => {
    // 2026-03-06T23:00Z is Saturday 07:00 in Quezon City, so the next working
    // day is Monday 07:00 Manila == 2026-03-08T23:00Z.
    const lateFridayUtc = new Date('2026-03-06T23:00:00.000Z');
    expect(toManilaDateKey(lateFridayUtc)).toBe('2026-03-07');
    expect(isWorkingDay(lateFridayUtc)).toBe(false);
    expect(addWorkingDays(lateFridayUtc, 1).toISOString()).toBe(
      '2026-03-08T23:00:00.000Z',
    );
    // Sunday 16:30 UTC is already Monday 00:30 Manila, a working day.
    const mondayMidnightManila = new Date('2026-03-08T16:30:00.000Z');
    expect(toManilaDateKey(mondayMidnightManila)).toBe('2026-03-09');
    expect(isWorkingDay(mondayMidnightManila)).toBe(true);
  });

  it('carries the deadline across the year boundary', () => {
    expect(
      complianceDeadline(new Date('2026-12-18T01:00:00.000Z')).toISOString(),
    ).toBe('2027-01-14T01:00:00.000Z');
    expect(PHILIPPINE_HOLIDAYS.has('2027-01-01')).toBe(true);
  });

  it('fails loudly past the calendar coverage instead of shortening a deadline', () => {
    expect(() =>
      complianceDeadline(new Date('2027-12-20T01:00:00.000Z')),
    ).toThrow(/covers through 2027-12-31/);
    expect(() => isWorkingDay(new Date('2028-01-03T01:00:00.000Z'))).toThrow(
      RangeError,
    );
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

describe('request detail projection', () => {
  const requestId = '99999999-9999-9999-9999-999999999999';

  it('projects Decimal area and BigInt sizes to strings', async () => {
    const prisma = stubPrisma({
      serviceRequest: {
        findFirst: () => ({
          id: requestId,
          status: 'SUBMITTED',
          serviceType: { code: 'CTC_TD' },
          property: {
            pin: 'QC-DEMO-PIN-0001',
            lotAreaSqm: new Prisma.Decimal('49.37'),
          },
          documentUploads: [
            { id: 'upload-1', fileSizeBytes: 9007199254740993n },
          ],
        }),
      },
    });
    const result = await requestsService(prisma).detail(
      principal('CITY_ASSESSOR'),
      requestId,
    );
    expect(result.property.lotAreaSqm).toBe('49.37');
    expect(result.documentUploads[0].fileSizeBytes).toBe('9007199254740993');

    const empty = stubPrisma({
      serviceRequest: {
        findFirst: () => ({
          id: requestId,
          property: { pin: 'QC-DEMO-PIN-0001', lotAreaSqm: null },
          documentUploads: [],
        }),
      },
    });
    const bare = await requestsService(empty).detail(
      principal('CITY_ASSESSOR'),
      requestId,
    );
    expect(bare.property.lotAreaSqm).toBeNull();
  });
});

describe('document metadata intake', () => {
  const requestId = '55555555-5555-5555-5555-555555555555';

  function uploadPrisma(options: {
    status?: string;
    count?: number;
    captured?: { uploads?: unknown[]; logs?: unknown[] };
  }) {
    const captured = options.captured ?? {};
    captured.uploads = [];
    captured.logs = [];
    const prisma = stubPrisma({
      $transaction: (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          serviceRequest: {
            findFirst: () => ({
              id: requestId,
              status: options.status ?? 'UNDER_EVALUATION',
            }),
            updateMany: () => ({ count: options.count ?? 1 }),
          },
          documentUpload: {
            create: (args: unknown) => {
              captured.uploads?.push(args);
              return { id: 'upload-1', fileSizeBytes: 2048n };
            },
          },
          transactionLog: {
            create: (args: { data: unknown }) => {
              captured.logs?.push(args.data);
              return { id: 'log-1' };
            },
          },
        }),
    });
    return { prisma, captured };
  }

  it.each([
    ['a discarded request', { status: 'DISCARDED_NON_COMPLIANCE' }],
    ['a request released while uploading', { count: 0 }],
    ['a released request', { status: 'RELEASED' }],
  ] as const)('rejects uploads on %s', async (_label, options) => {
    const { prisma } = uploadPrisma(options);
    await expect(
      requestsService(prisma).addDocument(
        principal('ADMIN_ASSISTANT'),
        requestId,
        {
          documentType: 'OWNER_GOV_ID_3_SIGNATURES',
          originalName: 'id.pdf',
          storagePath: 'qc/2026/id.pdf',
        },
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('stores metadata and the audit row in one transaction', async () => {
    const { prisma, captured } = uploadPrisma({});
    const service = requestsService(prisma);
    const result = await service.addDocument(
      principal('ASSESSMENT_CLERK_II'),
      requestId,
      {
        documentType: 'OWNER_GOV_ID_3_SIGNATURES',
        originalName: 'id.pdf',
        storagePath: 'qc/2026/id.pdf',
        fileSizeBytes: 2048,
      },
    );
    expect(result).toEqual({ id: 'upload-1', fileSizeBytes: 2048n });
    expect(captured.uploads).toEqual([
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
    expect(captured.logs).toEqual([
      {
        requestId,
        actorId: '11111111-1111-1111-1111-111111111111',
        personnelId: null,
        actionPerformed: 'DOCUMENT_UPLOADED',
        fromStatus: null,
        toStatus: 'UNDER_EVALUATION',
        remarks: null,
        formDataSnapshot: {
          documentUploadId: 'upload-1',
          documentType: 'OWNER_GOV_ID_3_SIGNATURES',
          originalName: 'id.pdf',
          mimeType: null,
          fileSizeBytes: '2048',
        },
      },
    ]);
  });
});
