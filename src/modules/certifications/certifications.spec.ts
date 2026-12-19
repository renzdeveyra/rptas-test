import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { Prisma } from '../../generated/prisma/client.js';
import type { RequestStatus, RoleCode } from '../../generated/prisma/enums.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedPrincipal } from '../identity/identity.types.js';
import { RbacMatrixService } from '../identity/rbac/rbac-matrix.service.js';
import { PaymentsService } from '../payments/payments.service.js';
import { AuditLogService } from '../requests/audit-log.service.js';
import { RequestsService } from '../requests/requests.service.js';
import { NotificationChannel } from './certifications.dto.js';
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
    division: 'ARMD',
    personnelId: 'personnel-1',
    citizenProfileId: null,
    ...overrides,
  };
}

function certifications(
  prisma: PrismaService,
  clock: () => Date = () => friday,
): CertificationsService {
  const matrix = new RbacMatrixService();
  const requests = new RequestsService(
    prisma,
    new AuditLogService(prisma),
    matrix,
    clock,
  );
  return new CertificationsService(
    prisma,
    requests,
    matrix,
    new PaymentsService(prisma, requests, clock),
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

interface ScenarioOptions {
  status?: RequestStatus;
  actor?: Record<string, unknown>;
  /** false simulates a Service 1.1 request with no CertificationRequest row. */
  subtype?: boolean;
  claim?: number;
  settled?: string[];
  outstanding?: number;
  copyCount?: number;
  recordPrinted?: { id: string } | null;
  createError?: Error;
  outputReleasedAt?: Date | null;
}

interface Scenario extends ScenarioOptions {
  prisma: PrismaService;
  updates: unknown[];
  logs: unknown[];
}

/** One transaction stand-in for every certification endpoint under test. */
function scenario(options: ScenarioOptions = {}): Scenario {
  const updates: unknown[] = [];
  const logs: unknown[] = [];
  const actor = {
    id: requestId,
    status: options.status ?? 'SUBMITTED',
    serviceTypeId: 'service-type-1',
    serviceType: { code: 'CTC_TD' },
    propertyId,
    sourceTdId,
    submittedAt: friday,
    documentsCompletedAt: null,
    deficiencyRemarks: null,
    complianceNotifiedAt: null,
    complianceDueAt: null,
    ...options.actor,
  };
  const prisma = stubPrisma({
    $transaction: (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        serviceRequest: {
          findFirst: () => actor,
          updateMany: (args: unknown) => {
            updates.push(args);
            return { count: options.claim ?? 1 };
          },
        },
        certificationRequest: {
          findFirst: () =>
            options.subtype === false
              ? null
              : { copyCount: options.copyCount ?? 2 },
        },
        taxDeclaration: {
          findFirst: () => ({
            id: sourceTdId,
            tdNumber: 'QC-DEMO-TD-0001',
            status: 'ACTIVE',
          }),
        },
        payment: {
          count: () => options.outstanding ?? 0,
          findMany: () =>
            (options.settled ?? ['200.00']).map((amount) => ({
              amount: new Prisma.Decimal(amount),
            })),
        },
        serviceFee: { findFirst: () => ({ amount: '100.00' }) },
        certificationRecord: {
          findFirst: () =>
            options.recordPrinted === undefined ? null : options.recordPrinted,
          create: () => {
            if (options.createError) throw options.createError;
            return { id: 'record-1' };
          },
        },
        documentOutput: {
          findFirst: () => ({
            id: 'output-1',
            releasedAt: options.outputReleasedAt ?? null,
          }),
          create: (args: { data: Record<string, unknown> }) => ({
            id: 'output-1',
            ...args.data,
          }),
          update: (args: unknown) => {
            updates.push(args);
            return { id: 'output-1' };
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
  return { ...options, prisma, updates, logs };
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
  interface IntakeCapture {
    request?: { data: Record<string, unknown> };
    certification?: { data: Record<string, unknown> };
    uploads: unknown[];
    logs: Record<string, unknown>[];
  }

  function intake(capture: IntakeCapture) {
    return (fn: (tx: unknown) => Promise<unknown>) =>
      fn({
        serviceType: { findUnique: () => ({ id: 'service-type-1' }) },
        requestor: { create: () => ({ id: 'requestor-1' }) },
        serviceRequest: {
          create: (args: { data: Record<string, unknown> }) => {
            capture.request = args;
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
            capture.certification = args;
            return { id: requestId };
          },
        },
        documentUpload: {
          create: (args: unknown) => {
            capture.uploads.push(args);
            return { id: 'upload-1' };
          },
        },
        transactionLog: {
          create: (args: { data: Record<string, unknown> }) => {
            capture.logs.push(args.data);
            return { id: 'log-1' };
          },
        },
      });
  }

  function intakePrisma(lotAreaSqm = '200.00', status = 'ACTIVE') {
    const capture: IntakeCapture = { uploads: [], logs: [] };
    return {
      capture,
      prisma: stubPrisma({
        taxDeclaration: { findFirst: () => activeSourceTd(lotAreaSqm, status) },
        $transaction: intake(capture),
      }),
    };
  }

  it('files a submitted certification request with an initial log', async () => {
    const { prisma, capture } = intakePrisma();
    const result = await certifications(prisma).fileCtcTd(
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
    expect(capture.request?.data).toMatchObject({
      serviceTypeId: 'service-type-1',
      requestorId: 'requestor-1',
      ownerId: 'owner-1',
      propertyId,
      sourceTdId,
      status: 'SUBMITTED',
      specialRoutingReason: null,
      submittedAt: friday,
    });
    expect(String(capture.request?.data.trackingNumber)).toMatch(
      /^QC-CTC-TD-\d{8}-[0-9A-F]{8}$/,
    );
    expect(capture.certification).toEqual({
      data: { id: requestId, copyCount: 2 },
      select: { id: true },
    });
    expect(capture.uploads).toEqual([]);
    expect(capture.logs[0]).toMatchObject({
      requestId,
      actionPerformed: 'CTC_TD_FILED',
      toStatus: 'SUBMITTED',
      formDataSnapshot: {
        copyCount: 2,
        specialRoutingReasons: [],
        sourceTdNumber: 'QC-DEMO-TD-0001',
        authorityDocumentType: null,
      },
    });
  });

  it('holds a large lot for special routing at intake', async () => {
    const { prisma, capture } = intakePrisma('6000.00');
    const result = await certifications(prisma).fileCtcTd(
      principal('ADMIN_ASSISTANT'),
      ctcTdBody({ specialRouting: { overlappingClaim: true } }),
    );

    expect(result.status).toBe('HELD_FOR_SPECIAL_ROUTING');
    expect(result.specialRoutingReasons).toEqual([
      'LAND_AREA_GTE_5000_SQM',
      'OVERLAPPING_CLAIM',
    ]);
    expect(capture.request?.data).toMatchObject({
      status: 'HELD_FOR_SPECIAL_ROUTING',
      specialRoutingReason: 'LAND_AREA_GTE_5000_SQM,OVERLAPPING_CLAIM',
    });
  });

  it('refuses a non-active source declaration and an unrelated property', async () => {
    const { prisma: superseded } = intakePrisma('200.00', 'SUPERSEDED');
    await expect(
      certifications(superseded).fileCtcTd(
        principal('ADMIN_ASSISTANT'),
        ctcTdBody(),
      ),
    ).rejects.toThrow(ConflictException);

    const missing = certifications(
      stubPrisma({ taxDeclaration: { findFirst: () => null } }),
    );
    await expect(
      missing.fileCtcTd(principal('ADMIN_ASSISTANT'), ctcTdBody()),
    ).rejects.toThrow('Source tax declaration does not match the property');
  });

  it('denies intake to a role without create_own or intake_assist', async () => {
    const { prisma } = intakePrisma();
    await expect(
      certifications(prisma).fileCtcTd(
        principal('COMPUTER_OPERATOR'),
        ctcTdBody(),
      ),
    ).rejects.toThrow('Forbidden');
  });

  it('requires request-scoped authority for a representative filing', async () => {
    const { prisma } = intakePrisma();
    await expect(
      certifications(prisma).fileCtcTd(
        principal('ADMIN_ASSISTANT'),
        ctcTdBody({ capacity: 'CORPORATE_REPRESENTATIVE' }),
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('records the authority document against the filed request', async () => {
    const { prisma, capture } = intakePrisma();
    await certifications(prisma).fileCtcTd(
      principal('ADMIN_ASSISTANT'),
      ctcTdBody({
        capacity: 'REPRESENTATIVE',
        authority: {
          documentType: 'AUTHORIZATION_LETTER',
          reference: 'qc/2026/authority/letter.pdf',
        },
      }),
    );

    expect(capture.uploads).toEqual([
      {
        data: {
          requestId,
          uploadedById: '11111111-1111-1111-1111-111111111111',
          documentType: 'AUTHORIZATION_LETTER',
          originalName: 'letter.pdf',
          storagePath: 'qc/2026/authority/letter.pdf',
          mimeType: null,
        },
        select: { id: true },
      },
    ]);
    expect(capture.logs[0]).toMatchObject({
      formDataSnapshot: { authorityDocumentType: 'AUTHORIZATION_LETTER' },
    });
  });
});

describe('Service 2.1 evaluation and compliance loop', () => {
  it('starts evaluation from the submitted entry state', async () => {
    const { prisma, updates } = scenario({ status: 'SUBMITTED' });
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

  it.each([
    'RETURNED_FOR_COMPLIANCE',
    'UNDER_EVALUATION',
    'RECORD_AND_RPT_VERIFIED',
  ] as const)('refuses to start evaluation from %s', async (status) => {
    const { prisma, updates } = scenario({ status });
    await expect(
      certifications(prisma).evaluate(
        principal('ASSESSMENT_CLERK_III'),
        requestId,
      ),
    ).rejects.toThrow(ConflictException);
    expect(updates).toEqual([]);
  });

  it('blocks evaluation while the special routing hold stands', async () => {
    const { prisma } = scenario({ status: 'HELD_FOR_SPECIAL_ROUTING' });
    await expect(
      certifications(prisma).evaluate(
        principal('ASSESSMENT_CLERK_III'),
        requestId,
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects a Service 1.1 request on a certification endpoint', async () => {
    const { prisma } = scenario({ subtype: false });
    await expect(
      certifications(prisma).evaluate(
        principal('ASSESSMENT_CLERK_III'),
        requestId,
      ),
    ).rejects.toThrow(BadRequestException);
  });

  it('records the deficiency and leaves the notice dates unset', async () => {
    const { prisma, updates, logs } = scenario({
      status: 'UNDER_EVALUATION',
    });
    const result = await certifications(prisma).returnForCompliance(
      principal('ASSESSMENT_CLERK_III'),
      requestId,
      { deficiencyRemarks: 'Missing owner government ID' },
    );
    expect(result.complianceNotifiedAt).toBeNull();
    expect(result.complianceDueAt).toBeNull();
    expect(result.notificationChannel).toBe(NotificationChannel.PORTAL);
    expect(result.deliveryVerified).toBe(false);
    expect(updates).toEqual([
      {
        where: { id: requestId, status: 'UNDER_EVALUATION' },
        data: {
          deficiencyRemarks: 'Missing owner government ID',
          complianceNotifiedAt: null,
          complianceDueAt: null,
          status: 'RETURNED_FOR_COMPLIANCE',
        },
      },
    ]);
    expect(logs[0]).toMatchObject({
      formDataSnapshot: {
        deficiencyRemarks: 'Missing owner government ID',
        complianceNotifiedAt: null,
        complianceDueAt: null,
        previousComplianceNotifiedAt: null,
        previousComplianceDueAt: null,
        notification: { deliveryVerified: false, deliveryReference: null },
      },
    });
  });

  it('clears the dates of a previous cycle and keeps them in the audit history', async () => {
    const { prisma, updates, logs } = scenario({
      status: 'UNDER_EVALUATION',
      actor: {
        complianceNotifiedAt: new Date('2026-01-05T08:00:00.000Z'),
        complianceDueAt: new Date('2026-01-26T08:00:00.000Z'),
      },
    });
    const result = await certifications(prisma).returnForCompliance(
      principal('ASSESSMENT_CLERK_III'),
      requestId,
      { deficiencyRemarks: 'Missing owner government ID' },
    );
    expect(result.complianceNotifiedAt).toBeNull();
    expect(result.complianceDueAt).toBeNull();
    expect(updates).toEqual([
      {
        where: { id: requestId, status: 'UNDER_EVALUATION' },
        data: {
          deficiencyRemarks: 'Missing owner government ID',
          complianceNotifiedAt: null,
          complianceDueAt: null,
          status: 'RETURNED_FOR_COMPLIANCE',
        },
      },
    ]);
    expect(logs[0]).toMatchObject({
      formDataSnapshot: {
        previousComplianceNotifiedAt: '2026-01-05T08:00:00.000Z',
        previousComplianceDueAt: '2026-01-26T08:00:00.000Z',
      },
    });
  });

  it('records a supplied delivery reference as unverified', async () => {
    const { prisma, logs } = scenario({ status: 'UNDER_EVALUATION' });
    const result = await certifications(prisma).returnForCompliance(
      principal('ASSESSMENT_CLERK_III'),
      requestId,
      {
        deficiencyRemarks: 'Missing owner government ID',
        notificationChannel: NotificationChannel.EMAIL,
        deliveryReference: 'SMTP-QUEUE-8891',
      },
    );
    expect(result.notificationChannel).toBe(NotificationChannel.EMAIL);
    expect(result.deliveryVerified).toBe(false);
    expect(result.complianceDueAt).toBeNull();
    expect(logs[0]).toMatchObject({
      formDataSnapshot: {
        complianceDueAt: null,
        notification: {
          deliveryReference: 'SMTP-QUEUE-8891',
          deliveryVerified: false,
        },
      },
    });
  });

  it('keeps submittedAt on resubmission and stamps completion only when complete', async () => {
    const { prisma, updates } = scenario({
      status: 'RETURNED_FOR_COMPLIANCE',
      actor: {
        submittedAt: new Date('2026-02-02T01:00:00.000Z'),
        complianceDueAt: new Date('2026-03-27T08:00:00.000Z'),
      },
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

  it('rejects a resubmission from a request that never left evaluation', async () => {
    const { prisma, updates } = scenario({ status: 'SUBMITTED' });
    await expect(
      certifications(prisma).resubmit(principal('ADMIN_ASSISTANT'), requestId, {
        documentsComplete: true,
      }),
    ).rejects.toThrow(ConflictException);
    expect(updates).toEqual([]);
  });

  it('keeps resubmission available when no notice is recorded', async () => {
    const { prisma, updates } = scenario({
      status: 'RETURNED_FOR_COMPLIANCE',
      actor: { deficiencyRemarks: 'Missing owner government ID' },
    });
    const result = await certifications(prisma).resubmit(
      principal('ADMIN_ASSISTANT'),
      requestId,
      { documentsComplete: false },
    );
    expect(result.status).toBe('UNDER_EVALUATION');
    expect(updates).toEqual([
      {
        where: { id: requestId, status: 'RETURNED_FOR_COMPLIANCE' },
        data: { status: 'UNDER_EVALUATION' },
      },
    ]);
  });

  it('does not enforce a deadline that no served notice started', async () => {
    const { prisma } = scenario({
      status: 'RETURNED_FOR_COMPLIANCE',
      actor: {
        complianceNotifiedAt: friday,
        complianceDueAt: new Date('2026-03-05T08:00:00.000Z'),
      },
    });
    const result = await certifications(
      prisma,
      () => new Date('2026-06-01T00:00:00.000Z'),
    ).resubmit(principal('ADMIN_ASSISTANT'), requestId, {
      documentsComplete: true,
    });
    expect(result.status).toBe('UNDER_EVALUATION');
  });

  it('refuses non-compliance discard for a new return', async () => {
    const { prisma, updates } = scenario({
      status: 'RETURNED_FOR_COMPLIANCE',
      actor: { deficiencyRemarks: 'Missing owner government ID' },
    });
    await expect(
      certifications(prisma).discard(
        principal('ASSESSMENT_CLERK_III'),
        requestId,
      ),
    ).rejects.toThrow(/paused for Service 2.1/);
    expect(updates).toEqual([]);
  });

  it('refuses to discard a case whose deadline was written before notice was recorded', async () => {
    const { prisma, updates } = scenario({
      status: 'RETURNED_FOR_COMPLIANCE',
      actor: {
        complianceNotifiedAt: friday,
        complianceDueAt: new Date('2026-03-05T08:00:00.000Z'),
        deficiencyRemarks: 'Missing owner government ID',
      },
    });
    await expect(
      certifications(
        prisma,
        () => new Date('2026-06-01T00:00:00.000Z'),
      ).discard(principal('ASSESSMENT_CLERK_III'), requestId),
    ).rejects.toThrow(/paused for Service 2.1/);
    expect(updates).toEqual([]);
  });

  it('verifies an active source declaration before the payment gate', async () => {
    const { prisma, updates, logs } = scenario({
      status: 'UNDER_EVALUATION',
    });
    const result = await certifications(prisma).verifyRecordAndRpt(
      principal('ASSESSMENT_CLERK_III'),
      requestId,
      { rptPaymentVerified: true, evidenceReference: 'RPT-OR-2026-0001' },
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
    expect(logs[0]).toMatchObject({
      formDataSnapshot: {
        rptPaymentVerified: true,
        rptEvidenceReference: 'RPT-OR-2026-0001',
        rptVerifiedById: 'personnel-1',
      },
    });
  });

  it('rejects an unverified RPT with 409', async () => {
    const { prisma } = scenario({ status: 'UNDER_EVALUATION' });
    await expect(
      certifications(prisma).verifyRecordAndRpt(
        principal('ASSESSMENT_CLERK_III'),
        requestId,
        { rptPaymentVerified: false, evidenceReference: 'RPT-OR-2026-0001' },
      ),
    ).rejects.toThrow(ConflictException);
  });
});

describe('Service 2.1 print and release gates', () => {
  it('refuses to print until an official receipt is verified', async () => {
    const { prisma } = scenario({
      status: 'PAYMENT_VERIFIED',
      outstanding: 1,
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

  it('refuses to print when verified payments underpay the tariff', async () => {
    const { prisma, updates } = scenario({
      status: 'PAYMENT_VERIFIED',
      settled: ['100.00'],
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
    expect(updates).toEqual([]);
  });

  it('prints the certification after the status claim', async () => {
    const { prisma, updates, logs } = scenario({ status: 'PAYMENT_VERIFIED' });
    const result = await certifications(prisma).print(
      principal('ASSESSMENT_CLERK_II'),
      requestId,
      { storagePath: 'qc/2026/ctc-td.pdf' },
    );
    expect(result.status).toBe('DOCUMENT_PRINTED');
    expect(result.certificationNumber).toMatch(/^CTC-\d{8}-[0-9A-F]{8}$/);
    expect(result.documentOutputId).toBe('output-1');
    expect(updates).toEqual([
      {
        where: { id: requestId, status: 'PAYMENT_VERIFIED' },
        data: { status: 'DOCUMENT_PRINTED' },
      },
    ]);
    expect(logs[0]).toMatchObject({
      actionPerformed: 'CERTIFICATION_PRINTED',
      toStatus: 'DOCUMENT_PRINTED',
    });
  });

  it.each([
    ['a lost status claim', { claim: 0 }],
    [
      'a duplicate certification record',
      {
        createError: new Prisma.PrismaClientKnownRequestError(
          'Unique constraint failed on the fields: (`request_id`)',
          {
            code: 'P2002',
            clientVersion: 'test',
            meta: { target: ['request_id'] },
          },
        ),
      },
    ],
  ] as const)('maps %s to 409', async (_label, options) => {
    const { prisma } = scenario({ status: 'PAYMENT_VERIFIED', ...options });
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

  it('stamps releasedAt on the document output at handover', async () => {
    const { prisma, updates } = scenario({ status: 'READY_FOR_RELEASE' });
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
      {
        where: { id: requestId, status: 'READY_FOR_RELEASE' },
        data: { status: 'RELEASED' },
      },
    ]);
  });

  it('blocks release while the tariff is unpaid', async () => {
    const { prisma } = scenario({
      status: 'READY_FOR_RELEASE',
      settled: ['100.00'],
    });
    await expect(
      certifications(prisma).release(principal('ADMIN_ASSISTANT'), requestId, {
        receivedBy: 'Ana Sample',
      }),
    ).rejects.toThrow(ConflictException);
  });

  it('records release notice intent without claiming delivery', async () => {
    const { prisma, logs } = scenario({ status: 'PRE_APPROVED' });
    const result = await certifications(prisma).markReadyForRelease(
      principal('ASSESSMENT_CLERK_II'),
      requestId,
      {},
    );
    expect(result.notificationChannel).toBe(NotificationChannel.PORTAL);
    expect(result.deliveryVerified).toBe(false);
    expect(logs[0]).toMatchObject({
      actionPerformed: 'APPLICANT_NOTIFIED',
      formDataSnapshot: {
        notification: {
          channel: NotificationChannel.PORTAL,
          deliveryReference: null,
          deliveryVerified: false,
        },
      },
    });
  });
});
