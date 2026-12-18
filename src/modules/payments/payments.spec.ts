import { BadRequestException, ConflictException } from '@nestjs/common';
import { describe, expect, it } from 'vitest';
import { Prisma } from '../../generated/prisma/client.js';
import type { RequestStatus, RoleCode } from '../../generated/prisma/enums.js';
import type { PrismaService } from '../../prisma/prisma.service.js';
import { CertificationsService } from '../certifications/certifications.service.js';
import type { AuthenticatedPrincipal } from '../identity/identity.types.js';
import { RbacMatrixService } from '../identity/rbac/rbac-matrix.service.js';
import { AuditLogService } from '../requests/audit-log.service.js';
import { RequestsService } from '../requests/requests.service.js';
import {
  buildFeeLines,
  generateOrderOfPaymentNo,
  normalizeReference,
  toPaymentDto,
  type PaymentRow,
  PaymentsService,
} from './payments.service.js';

const friday = new Date('2026-03-06T08:00:00.000Z');
const requestId = '66666666-6666-6666-6666-666666666666';
const paymentId = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
const feeId = 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb';

function stubPrisma(overrides: Record<string, unknown>): PrismaService {
  return overrides as unknown as PrismaService;
}

function principal(
  roleCode: RoleCode,
  overrides: Partial<AuthenticatedPrincipal> = {},
): AuthenticatedPrincipal {
  return {
    userAccountId: '11111111-1111-1111-1111-111111111111',
    identifier: 'clerk@qc.example',
    userType: 'PERSONNEL',
    roleCode,
    division: null,
    personnelId: 'personnel-1',
    citizenProfileId: null,
    ...overrides,
  };
}

function payments(prisma: PrismaService): PaymentsService {
  const matrix = new RbacMatrixService();
  const requests = new RequestsService(
    prisma,
    new AuditLogService(prisma),
    matrix,
    () => friday,
  );
  const certifications = new CertificationsService(
    prisma,
    requests,
    matrix,
    () => friday,
  );
  return new PaymentsService(prisma, requests, certifications, () => friday);
}

function paymentRow(overrides: Partial<PaymentRow> = {}): PaymentRow {
  return {
    id: paymentId,
    requestId,
    orderOfPaymentNo: 'OP-20260306-ABCD1234',
    issuedAt: friday,
    officialReceiptNo: null,
    verifiedAt: null,
    amount: new Prisma.Decimal('300.00'),
    status: 'ORDER_ISSUED',
    feeLines: [
      {
        feeId,
        quantity: 3,
        unitAmount: new Prisma.Decimal('100.00'),
        lineTotal: new Prisma.Decimal('300.00'),
        fee: { code: 'SECRETARY_FEE_CTC_TD' },
      },
    ],
    ...overrides,
  };
}

describe('exact fee math', () => {
  it('multiplies the unit amount without float drift', () => {
    const { lines, amount } = buildFeeLines(
      [{ id: feeId, amount: new Prisma.Decimal('100.00') }],
      [{ feeId, quantity: 3 }],
    );
    expect(lines).toEqual([
      {
        feeId,
        quantity: 3,
        unitAmount: new Prisma.Decimal('100.00'),
        lineTotal: new Prisma.Decimal('300.00'),
      },
    ]);
    expect(amount.toFixed(2)).toBe('300.00');
  });

  it('sums several lines exactly', () => {
    const secondFee = 'cccccccc-cccc-cccc-cccc-cccccccccccc';
    const { amount } = buildFeeLines(
      [
        { id: feeId, amount: '0.10' },
        { id: secondFee, amount: '0.20' },
      ],
      [
        { feeId, quantity: 3 },
        { feeId: secondFee, quantity: 3 },
      ],
    );
    expect(amount.toFixed(2)).toBe('0.90');
  });

  it('rejects duplicates, unknown fees and non-positive quantities', () => {
    const fees = [{ id: feeId, amount: '100.00' }];
    expect(() =>
      buildFeeLines(fees, [
        { feeId, quantity: 1 },
        { feeId, quantity: 2 },
      ]),
    ).toThrow(BadRequestException);
    expect(() =>
      buildFeeLines(fees, [
        { feeId: 'dddddddd-dddd-dddd-dddd-dddddddddddd', quantity: 1 },
      ]),
    ).toThrow(BadRequestException);
    expect(() => buildFeeLines(fees, [{ feeId, quantity: 0 }])).toThrow(
      BadRequestException,
    );
  });

  it('normalizes references and formats a fallback OP number', () => {
    expect(normalizeReference('  op 2026/0001 ')).toBe('OP 2026/0001');
    expect(generateOrderOfPaymentNo(friday)).toMatch(
      /^OP-20260306-[0-9A-F]{8}$/,
    );
  });

  it('maps a payment row without internal collector identifiers', () => {
    expect(toPaymentDto(paymentRow())).toEqual({
      id: paymentId,
      requestId,
      orderOfPaymentNo: 'OP-20260306-ABCD1234',
      amount: '300.00',
      status: 'ORDER_ISSUED',
      issuedAt: friday,
      officialReceiptNo: null,
      verifiedAt: null,
      feeLines: [
        {
          feeId,
          feeCode: 'SECRETARY_FEE_CTC_TD',
          quantity: 3,
          unitAmount: '100.00',
          lineTotal: '300.00',
        },
      ],
    });
  });
});

describe('order of payment issuance', () => {
  function issuePrisma(options: {
    status?: RequestStatus;
    fees?: { id: string; amount: string }[];
    captured?: {
      payment?: Record<string, unknown>;
      updates?: unknown[];
      logs?: unknown[];
    };
  }) {
    const captured = options.captured ?? {};
    captured.updates = [];
    captured.logs = [];
    return {
      captured,
      prisma: stubPrisma({
        $transaction: (fn: (tx: unknown) => Promise<unknown>) =>
          fn({
            serviceRequest: {
              findFirst: () => ({
                id: requestId,
                status: options.status ?? 'RECORD_AND_RPT_VERIFIED',
                serviceTypeId: 'service-type-1',
                propertyId: 'property-1',
                sourceTdId: 'td-1',
                submittedAt: friday,
                documentsCompletedAt: null,
                complianceNotifiedAt: null,
                complianceDueAt: null,
              }),
              updateMany: (args: unknown) => {
                captured.updates?.push(args);
                return { count: 1 };
              },
            },
            serviceFee: {
              findMany: () => options.fees ?? [{ id: feeId, amount: '100.00' }],
            },
            payment: {
              create: (args: { data: Record<string, unknown> }) => {
                captured.payment = args.data;
                return paymentRow();
              },
            },
            transactionLog: {
              create: (args: { data: unknown }) => {
                captured.logs?.push(args.data);
                return { id: 'log-1' };
              },
            },
          }),
      }),
    };
  }

  it('issues an OP, sums line totals and advances the request', async () => {
    const { prisma, captured } = issuePrisma({});
    const result = await payments(prisma).issueOrderOfPayment(
      principal('ASSESSMENT_CLERK_III'),
      requestId,
      {
        feeLines: [{ feeId, quantity: 3 }],
        orderOfPaymentNo: ' op-2026-0001 ',
      },
    );

    expect(result.amount).toBe('300.00');
    expect(captured.payment).toMatchObject({
      requestId,
      orderOfPaymentNo: 'OP-2026-0001',
      issuedById: 'personnel-1',
      issuedAt: friday,
      status: 'ORDER_ISSUED',
    });
    expect((captured.payment?.amount as Prisma.Decimal).toFixed(2)).toBe(
      '300.00',
    );
    expect(captured.updates).toEqual([
      {
        where: { id: requestId, status: 'RECORD_AND_RPT_VERIFIED' },
        data: { status: 'ORDER_OF_PAYMENT_ISSUED' },
      },
    ]);
    expect(captured.logs?.[0]).toMatchObject({
      actionPerformed: 'ORDER_OF_PAYMENT_ISSUED',
      fromStatus: 'RECORD_AND_RPT_VERIFIED',
      toStatus: 'ORDER_OF_PAYMENT_ISSUED',
    });
  });

  it('blocks issuance while the special routing hold stands', async () => {
    const { prisma } = issuePrisma({ status: 'HELD_FOR_SPECIAL_ROUTING' });
    await expect(
      payments(prisma).issueOrderOfPayment(
        principal('ASSESSMENT_CLERK_III'),
        requestId,
        { feeLines: [{ feeId, quantity: 1 }] },
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('blocks issuance before the record and RPT gate', async () => {
    const { prisma } = issuePrisma({ status: 'UNDER_EVALUATION' });
    await expect(
      payments(prisma).issueOrderOfPayment(
        principal('ASSESSMENT_CLERK_III'),
        requestId,
        { feeLines: [{ feeId, quantity: 1 }] },
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('rejects a fee that is not active for the request service type', async () => {
    const { prisma } = issuePrisma({ fees: [] });
    await expect(
      payments(prisma).issueOrderOfPayment(
        principal('ASSESSMENT_CLERK_III'),
        requestId,
        { feeLines: [{ feeId, quantity: 1 }] },
      ),
    ).rejects.toThrow(BadRequestException);
  });
});

describe('official receipt verification', () => {
  function verifyPrisma(options: {
    paymentStatus?: 'ORDER_ISSUED' | 'OR_VERIFIED';
    requestStatus?: RequestStatus;
    outstanding?: number;
  }) {
    const updates: unknown[] = [];
    const logs: unknown[] = [];
    const prisma = stubPrisma({
      $transaction: (fn: (tx: unknown) => Promise<unknown>) =>
        fn({
          payment: {
            findFirst: () => ({
              id: paymentId,
              requestId,
              status: options.paymentStatus ?? 'ORDER_ISSUED',
              amount: new Prisma.Decimal('300.00'),
              orderOfPaymentNo: 'OP-20260306-ABCD1234',
            }),
            update: () =>
              paymentRow({
                status: 'OR_VERIFIED',
                officialReceiptNo: 'OR-2026-0001',
                verifiedAt: friday,
              }),
            count: () => options.outstanding ?? 0,
          },
          serviceRequest: {
            findFirst: () => ({
              id: requestId,
              status: options.requestStatus ?? 'ORDER_OF_PAYMENT_ISSUED',
              serviceTypeId: 'service-type-1',
              propertyId: 'property-1',
              sourceTdId: 'td-1',
              submittedAt: friday,
              documentsCompletedAt: null,
              complianceNotifiedAt: null,
              complianceDueAt: null,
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
    return { prisma, updates, logs };
  }

  it('verifies the OR and advances the request once nothing is outstanding', async () => {
    const { prisma, updates, logs } = verifyPrisma({});
    const result = await payments(prisma).verifyOfficialReceipt(
      principal('ASSESSMENT_CLERK_II'),
      paymentId,
      {
        officialReceiptNo: ' or-2026-0001 ',
        paymentMethod: 'CASH',
        paidAt: '2026-03-06T09:30:00.000Z',
      },
    );
    expect(result.status).toBe('OR_VERIFIED');
    expect(updates).toEqual([
      {
        where: { id: requestId, status: 'ORDER_OF_PAYMENT_ISSUED' },
        data: { status: 'PAYMENT_VERIFIED' },
      },
    ]);
    expect(logs[0]).toMatchObject({
      actionPerformed: 'OFFICIAL_RECEIPT_VERIFIED',
      fromStatus: 'ORDER_OF_PAYMENT_ISSUED',
      toStatus: 'PAYMENT_VERIFIED',
      formDataSnapshot: {
        officialReceiptNo: 'OR-2026-0001',
        paymentMethod: 'CASH',
      },
    });
  });

  it('rejects a payment that is already verified', async () => {
    const { prisma } = verifyPrisma({ paymentStatus: 'OR_VERIFIED' });
    await expect(
      payments(prisma).verifyOfficialReceipt(
        principal('ASSESSMENT_CLERK_II'),
        paymentId,
        { officialReceiptNo: 'OR-2026-0001' },
      ),
    ).rejects.toThrow(ConflictException);
  });

  it('keeps the request open while another OP is outstanding', async () => {
    const { prisma, updates } = verifyPrisma({ outstanding: 1 });
    await payments(prisma).verifyOfficialReceipt(
      principal('ASSESSMENT_CLERK_II'),
      paymentId,
      { officialReceiptNo: 'OR-2026-0001' },
    );
    expect(updates).toEqual([]);
  });
});
