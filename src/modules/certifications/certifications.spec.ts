import { ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { Prisma } from '../../generated/prisma/client.js';
import type { RequestStatus, RoleCode } from '../../generated/prisma/enums.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedPrincipal } from '../identity/identity.types.js';
import { RbacMatrixService } from '../identity/rbac/rbac-matrix.service.js';
import { AuditLogService } from '../requests/audit-log.service.js';
import { RequestsService } from '../requests/requests.service.js';
import {
  ALLOWED_CERT_TRANSITIONS,
  CertificationsService,
  canTransitionCertification,
} from './certifications.service.js';

const friday = new Date('2026-03-06T08:00:00.000Z');
const requestId = '66666666-6666-6666-6666-666666666666';
const propertyId = '77777777-7777-7777-7777-777777777777';
const sourceTdId = '88888888-8888-8888-8888-888888888888';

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
    personnelId: 'personnel-1',
    citizenProfileId: null,
    ...overrides,
  };
}

function certifications(
  prisma: PrismaService,
  clock: () => Date = () => friday,
): CertificationsService {
  const requests = new RequestsService(
    prisma,
    new AuditLogService(prisma),
    new RbacMatrixService(),
    clock,
  );
  return new CertificationsService(
    prisma,
    requests,
    new RbacMatrixService(),
    clock,
  );
}

function activeSourceTd(lotAreaSqm = '200.00', status = 'ACTIVE') {
  return {
    id: sourceTdId,
    tdNumber: 'QC-DEMO-TD-0001',
    status,
    property: {
      ownerId: 'owner-1',
      lotAreaSqm: new Prisma.Decimal(lotAreaSqm),
    },
  };
}

function intakeTransaction(captured: {
  request?: { data: Record<string, unknown> };
  certification?: { data: Record<string, unknown> };
  logs?: Record<string, unknown>[];
}) {
  return (fn: (tx: unknown) => Promise<unknown>) =>
    fn({
      serviceType: { findUnique: () => ({ id: 'service-type-1' }) },
      requestor: { create: () => ({ id: 'requestor-1' }) },
      serviceRequest: {
        create: (args: { data: Record<string, unknown> }) => {
          captured.request = args;
          return {
            id: requestId,
            trackingNumber: 'QC-CTC-TD-20260306-ABCD1234',
            status: args.data.status as RequestStatus,
            submittedAt: friday,
          };
        },
      },
      certificationRequest: {
        create: (args: { data: Record<string, unknown> }) => {
          captured.certification = args;
          return { id: requestId };
        },
      },
      transactionLog: {
        create: (args: { data: Record<string, unknown> }) => {
          captured.logs?.push(args.data);
          return { id: 'log-1' };
        },
      },
    });
}

function ctcTdBody(overrides: Record<string, unknown> = {}) {
  return {
    propertyId,
    sourceTdId,
    copyCount: 2,
    channel: 'ONLINE_PORTAL' as const,
    capacity: 'SELF' as const,
    requestor: { firstName: 'Ana', lastName: 'Sample' },
    ...overrides,
  };
}

describe('certification transition map', () => {
  it('allows only the declared edges', () => {
    expect(canTransitionCertification('SUBMITTED', 'UNDER_EVALUATION')).toBe(
      true,
    );
    expect(
      canTransitionCertification('RETURNED_FOR_COMPLIANCE', 'UNDER_EVALUATION'),
    ).toBe(true);
    expect(
      canTransitionCertification('SUBMITTED', 'RECORD_AND_RPT_VERIFIED'),
    ).toBe(false);
    expect(canTransitionCertification('RELEASED', 'SUBMITTED')).toBe(false);
    expect(ALLOWED_CERT_TRANSITIONS.SUBMITTED).toEqual(['UNDER_EVALUATION']);
  });

  it('rejects an invalid transition with 409', () => {
    const service = certifications(stubPrisma({}));
    expect(() =>
      service.assertTransition('SUBMITTED', 'PAYMENT_VERIFIED'),
    ).toThrow(ConflictException);
  });
});

describe('Service 2.1 intake', () => {
  it('files a submitted certification request with an initial log', async () => {
    const captured: {
      request?: { data: Record<string, unknown> };
      certification?: { data: Record<string, unknown> };
      logs?: Record<string, unknown>[];
    } = { logs: [] };
    const prisma = stubPrisma({
      taxDeclaration: { findFirst: () => activeSourceTd() },
      $transaction: intakeTransaction(captured),
    });
    const service = certifications(prisma);
    const result = await service.fileCtcTd(
      principal('CITIZEN_APPLICANT', {
        userType: 'CITIZEN',
        personnelId: null,
        citizenProfileId: '99999999-9999-9999-9999-999999999999',
      }),
      ctcTdBody(),
    );

    expect(result).toEqual({
      id: requestId,
      trackingNumber: 'QC-CTC-TD-20260306-ABCD1234',
      status: 'SUBMITTED',
      copyCount: 2,
      specialRoutingReasons: [],
    });
    expect(captured.request?.data).toMatchObject({
      serviceTypeId: 'service-type-1',
      requestorId: 'requestor-1',
      ownerId: 'owner-1',
      propertyId,
      sourceTdId,
      status: 'SUBMITTED',
      specialRoutingReason: null,
      submittedAt: friday,
    });
    expect(String(captured.request?.data.trackingNumber)).toMatch(
      /^QC-CTC-TD-\d{8}-[0-9A-F]{8}$/,
    );
    expect(captured.certification).toEqual({
      data: { id: requestId, copyCount: 2 },
      select: { id: true },
    });
    expect(captured.logs?.[0]).toMatchObject({
      requestId,
      actionPerformed: 'CTC_TD_FILED',
      toStatus: 'SUBMITTED',
      formDataSnapshot: {
        copyCount: 2,
        specialRoutingReasons: [],
        sourceTdNumber: 'QC-DEMO-TD-0001',
      },
    });
  });

  it('holds a large lot for special routing at intake', async () => {
    const captured: {
      request?: { data: Record<string, unknown> };
      logs?: Record<string, unknown>[];
    } = { logs: [] };
    const prisma = stubPrisma({
      taxDeclaration: { findFirst: () => activeSourceTd('6000.00') },
      $transaction: intakeTransaction(captured),
    });
    const service = certifications(prisma);
    const result = await service.fileCtcTd(
      principal('ADMIN_ASSISTANT'),
      ctcTdBody({ specialRouting: { overlappingClaim: true } }),
    );

    expect(result.status).toBe('HELD_FOR_SPECIAL_ROUTING');
    expect(result.specialRoutingReasons).toEqual([
      'LAND_AREA_GTE_5000_SQM',
      'OVERLAPPING_CLAIM',
    ]);
    expect(captured.request?.data).toMatchObject({
      status: 'HELD_FOR_SPECIAL_ROUTING',
      specialRoutingReason: 'LAND_AREA_GTE_5000_SQM,OVERLAPPING_CLAIM',
    });
  });

  it('refuses a non-active source declaration and an unrelated property', async () => {
    const superseded = certifications(
      stubPrisma({
        taxDeclaration: {
          findFirst: () => activeSourceTd('200.00', 'SUPERSEDED'),
        },
      }),
    );
    await expect(
      superseded.fileCtcTd(principal('ADMIN_ASSISTANT'), ctcTdBody()),
    ).rejects.toThrow(ConflictException);

    const missing = certifications(
      stubPrisma({ taxDeclaration: { findFirst: () => null } }),
    );
    await expect(
      missing.fileCtcTd(principal('ADMIN_ASSISTANT'), ctcTdBody()),
    ).rejects.toThrow('Source tax declaration does not match the property');
  });

  it('denies intake to a role without create_own or intake_assist', async () => {
    const service = certifications(
      stubPrisma({ taxDeclaration: { findFirst: () => activeSourceTd() } }),
    );
    await expect(
      service.fileCtcTd(principal('COMPUTER_OPERATOR'), ctcTdBody()),
    ).rejects.toThrow('Forbidden');
  });
});

describe('Service 2.1 compliance loop', () => {
  function evaluateTransaction(status: RequestStatus) {
    const updates: unknown[] = [];
    const prisma = stubPrisma({
      $transaction: (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          serviceRequest: {
            findFirst: () => ({ id: requestId, status }),
            updateMany: (args: unknown) => {
              updates.push(args);
              return { count: 1 };
            },
          },
          transactionLog: { create: () => ({ id: 'log-1' }) },
        }),
    });
    return { prisma, updates };
  }

  it('starts evaluation from the submitted entry state', async () => {
    const { prisma, updates } = evaluateTransaction('SUBMITTED');
    const result = await certifications(prisma).evaluate(
      principal('ASSESSMENT_CLERK_III'),
      requestId,
    );
    expect(result).toEqual({ id: requestId, status: 'UNDER_EVALUATION' });
    expect(updates).toEqual([
      {
        where: { id: requestId, status: 'SUBMITTED' },
        data: { status: 'UNDER_EVALUATION' },
      },
    ]);
  });

  it('blocks evaluation while the special routing hold stands', async () => {
    const { prisma } = evaluateTransaction('HELD_FOR_SPECIAL_ROUTING');
    await expect(
      certifications(prisma).evaluate(
        principal('ASSESSMENT_CLERK_III'),
        requestId,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('returns for compliance with a 15-working-day deadline', async () => {
    const { prisma, updates } = evaluateTransaction('UNDER_EVALUATION');
    const result = await certifications(prisma).returnForCompliance(
      principal('ASSESSMENT_CLERK_III'),
      requestId,
      { deficiencyRemarks: 'Missing owner government ID' },
    );
    expect(result.complianceNotifiedAt).toEqual(friday);
    expect(result.complianceDueAt.toISOString()).toBe(
      '2026-03-27T08:00:00.000Z',
    );
    expect(updates).toEqual([
      {
        where: { id: requestId, status: 'UNDER_EVALUATION' },
        data: {
          deficiencyRemarks: 'Missing owner government ID',
          complianceNotifiedAt: friday,
          complianceDueAt: new Date('2026-03-27T08:00:00.000Z'),
          status: 'RETURNED_FOR_COMPLIANCE',
        },
      },
    ]);
  });

  it('keeps submittedAt on resubmission and stamps completion only when complete', async () => {
    const updates: unknown[] = [];
    const prisma = stubPrisma({
      $transaction: (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          serviceRequest: {
            findFirst: () => ({
              id: requestId,
              status: 'RETURNED_FOR_COMPLIANCE',
              submittedAt: new Date('2026-02-02T01:00:00.000Z'),
              documentsCompletedAt: null,
              complianceDueAt: new Date('2026-03-27T08:00:00.000Z'),
            }),
            updateMany: (args: unknown) => {
              updates.push(args);
              return { count: 1 };
            },
          },
          transactionLog: { create: () => ({ id: 'log-1' }) },
        }),
    });
    const result = await certifications(prisma).resubmit(
      principal('ADMIN_ASSISTANT'),
      requestId,
      { documentsComplete: true },
    );
    expect(result.submittedAt.toISOString()).toBe('2026-02-02T01:00:00.000Z');
    expect(result.documentsCompletedAt).toEqual(friday);
    expect(updates).toEqual([
      {
        where: { id: requestId, status: 'RETURNED_FOR_COMPLIANCE' },
        data: { documentsCompletedAt: friday, status: 'UNDER_EVALUATION' },
      },
    ]);
  });

  it('rejects an early discard and allows it after the deadline', async () => {
    function discardPrisma() {
      const updates: unknown[] = [];
      const prisma = stubPrisma({
        $transaction: (fn: (tx: unknown) => Promise<unknown>) =>
          fn({
            serviceRequest: {
              findFirst: () => ({
                id: requestId,
                status: 'RETURNED_FOR_COMPLIANCE',
                complianceNotifiedAt: friday,
                complianceDueAt: new Date('2026-03-27T08:00:00.000Z'),
                deficiencyRemarks: 'Missing owner government ID',
              }),
              updateMany: (args: unknown) => {
                updates.push(args);
                return { count: 1 };
              },
            },
            transactionLog: { create: () => ({ id: 'log-1' }) },
          }),
      });
      return { prisma, updates };
    }

    const early = discardPrisma();
    await expect(
      certifications(early.prisma).discard(
        principal('ASSESSMENT_CLERK_III'),
        requestId,
        { remarks: 'No compliance' },
      ),
    ).rejects.toThrow(ConflictException);

    const elapsed = discardPrisma();
    const result = await certifications(
      elapsed.prisma,
      () => new Date('2026-03-30T00:00:00.000Z'),
    ).discard(principal('ASSESSMENT_CLERK_III'), requestId, {
      remarks: 'No compliance after 15 working days',
    });
    expect(result.status).toBe('DISCARDED_NON_COMPLIANCE');
    expect(elapsed.updates).toEqual([
      {
        where: { id: requestId, status: 'RETURNED_FOR_COMPLIANCE' },
        data: { status: 'DISCARDED_NON_COMPLIANCE' },
      },
    ]);
  });

  it('refuses to print until an official receipt is verified', async () => {
    const prisma = stubPrisma({
      $transaction: (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          serviceRequest: {
            findFirst: () => ({ id: requestId, status: 'PAYMENT_VERIFIED' }),
          },
          payment: {
            count: (args: { where: { status: string } }) =>
              args.where.status === 'OR_VERIFIED' ? 0 : 1,
          },
          transactionLog: { create: () => ({ id: 'log-1' }) },
        }),
    });
    await expect(
      certifications(prisma).print(
        principal('ASSESSMENT_CLERK_II'),
        requestId,
        {
          storagePath: 'qc/2026/ctc-td.pdf',
        },
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('prints, pre-approves and releases the document output', async () => {
    const transitions: unknown[] = [];
    const prisma = stubPrisma({
      $transaction: (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          serviceRequest: {
            findFirst: () => ({ id: requestId, status: 'PAYMENT_VERIFIED' }),
            updateMany: (args: unknown) => {
              transitions.push(args);
              return { count: 1 };
            },
          },
          payment: {
            count: (args: { where: { status: string } }) =>
              args.where.status === 'OR_VERIFIED' ? 1 : 0,
          },
          certificationRequest: { findFirst: () => ({ id: requestId }) },
          certificationRecord: {
            findFirst: () => null,
            create: () => ({ id: 'record-1' }),
          },
          documentOutput: {
            create: (args: { data: Record<string, unknown> }) => ({
              id: 'output-1',
              ...args.data,
            }),
          },
          transactionLog: { create: () => ({ id: 'log-1' }) },
        }),
    });
    const result = await certifications(prisma).print(
      principal('ASSESSMENT_CLERK_II'),
      requestId,
      { storagePath: 'qc/2026/ctc-td.pdf' },
    );
    expect(result.status).toBe('DOCUMENT_PRINTED');
    expect(result.certificationNumber).toMatch(/^CTC-\d{8}-[0-9A-F]{8}$/);
    expect(result.documentOutputId).toBe('output-1');
    expect(transitions).toEqual([
      {
        where: { id: requestId, status: 'PAYMENT_VERIFIED' },
        data: { status: 'DOCUMENT_PRINTED' },
      },
    ]);
  });

  it('stamps releasedAt on the document output at handover', async () => {
    const updates: unknown[] = [];
    const prisma = stubPrisma({
      $transaction: (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          serviceRequest: {
            findFirst: () => ({ id: requestId, status: 'READY_FOR_RELEASE' }),
            updateMany: () => ({ count: 1 }),
          },
          payment: {
            count: (args: { where: { status: string } }) =>
              args.where.status === 'OR_VERIFIED' ? 1 : 0,
          },
          documentOutput: {
            findFirst: () => ({ id: 'output-1', releasedAt: null }),
            update: (args: unknown) => {
              updates.push(args);
              return { id: 'output-1' };
            },
          },
          transactionLog: { create: () => ({ id: 'log-1' }) },
        }),
    });
    const result = await certifications(prisma).release(
      principal('ADMIN_ASSISTANT'),
      requestId,
      { receivedBy: 'Ana Sample' },
    );
    expect(result).toEqual({
      id: requestId,
      status: 'RELEASED',
      releasedAt: friday,
    });
    expect(updates).toEqual([
      {
        where: { id: 'output-1' },
        data: { releasedAt: friday },
        select: { id: true },
      },
    ]);
  });

  it('verifies an active source declaration before the payment gate', async () => {
    const updates: unknown[] = [];
    const prisma = stubPrisma({
      $transaction: (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          serviceRequest: {
            findFirst: () => ({
              id: requestId,
              status: 'UNDER_EVALUATION',
              sourceTdId,
              propertyId,
            }),
            updateMany: (args: unknown) => {
              updates.push(args);
              return { count: 1 };
            },
          },
          taxDeclaration: {
            findFirst: () => ({
              id: sourceTdId,
              tdNumber: 'QC-DEMO-TD-0001',
              status: 'ACTIVE',
            }),
          },
          transactionLog: { create: () => ({ id: 'log-1' }) },
        }),
    });
    const result = await certifications(prisma).verifyRecordAndRpt(
      principal('ASSESSMENT_CLERK_III'),
      requestId,
      {},
    );
    expect(result).toEqual({
      id: requestId,
      status: 'RECORD_AND_RPT_VERIFIED',
      rptPaymentVerified: true,
      rptVerifiedAt: friday,
    });
    expect(updates).toEqual([
      {
        where: { id: requestId, status: 'UNDER_EVALUATION' },
        data: {
          rptPaymentVerified: true,
          rptVerifiedAt: friday,
          rptVerifiedById: 'personnel-1',
          status: 'RECORD_AND_RPT_VERIFIED',
        },
      },
    ]);
  });
});
