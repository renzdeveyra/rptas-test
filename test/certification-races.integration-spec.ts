import { randomUUID } from 'node:crypto';
import { ConflictException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { TestingModule } from '@nestjs/testing';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import {
  FilingCapacity,
  SubmissionChannel,
} from '../src/generated/prisma/enums.js';
import { CertificationsService } from '../src/modules/certifications/certifications.service.js';
import type { AuthenticatedPrincipal } from '../src/modules/identity/identity.types.js';
import { PaymentsService } from '../src/modules/payments/payments.service.js';
import { PrismaService } from '../src/prisma/prisma.service.js';

if (!process.env.DATABASE_URL) {
  throw new Error(
    'DATABASE_URL is required for race tests. Run `docker compose up -d db`, ' +
      'then `npx prisma migrate deploy` and `npx prisma db seed`.',
  );
}

/**
 * Each stack owns its own PrismaClient, so the two racers open separate
 * connections and genuinely compete for the same rows.
 */
interface Stack {
  module: TestingModule;
  prisma: PrismaService;
  certifications: CertificationsService;
  payments: PaymentsService;
}

async function buildStack(): Promise<Stack> {
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  await moduleRef.init();
  return {
    module: moduleRef,
    prisma: moduleRef.get(PrismaService),
    certifications: moduleRef.get(CertificationsService),
    payments: moduleRef.get(PaymentsService),
  };
}

function uniqueReference(prefix: string): string {
  return `${prefix}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

async function principalFor(
  prisma: PrismaService,
  identifier: string,
): Promise<AuthenticatedPrincipal> {
  const user = await prisma.userAccount.findFirstOrThrow({
    where: { identifier, deletedAt: null },
    select: {
      id: true,
      identifier: true,
      userType: true,
      personnel: {
        select: { id: true, division: true, role: { select: { code: true } } },
      },
      citizenProfile: {
        select: { id: true, role: { select: { code: true } } },
      },
    },
  });
  const roleCode = user.personnel?.role.code ?? user.citizenProfile?.role.code;
  if (!roleCode) throw new Error(`${identifier} has no role`);
  return {
    userAccountId: user.id,
    identifier: user.identifier,
    userType: user.userType,
    roleCode,
    division: user.personnel?.division ?? null,
    personnelId: user.personnel?.id ?? null,
    citizenProfileId: user.citizenProfile?.id ?? null,
  };
}

let first: Stack;
let second: Stack;
let citizen: AuthenticatedPrincipal;
let clerk3: AuthenticatedPrincipal;
let clerk2: AuthenticatedPrincipal;
let propertyId: string;
let sourceTdId: string;
let feeId: string;

const copyCount = 2;

beforeAll(async () => {
  first = await buildStack();
  second = await buildStack();
  citizen = await principalFor(first.prisma, 'citizen_applicant@qc.example');
  clerk3 = await principalFor(first.prisma, 'assessment_clerk_iii@qc.example');
  clerk2 = await principalFor(first.prisma, 'assessment_clerk_ii@qc.example');
  const property = await first.prisma.property.findFirstOrThrow({
    where: { pin: 'QC-DEMO-PIN-0001' },
    select: { id: true },
  });
  const td = await first.prisma.taxDeclaration.findFirstOrThrow({
    where: { tdNumber: 'QC-DEMO-TD-0001' },
    select: { id: true },
  });
  const fee = await first.prisma.serviceFee.findFirstOrThrow({
    where: { code: 'SECRETARY_FEE_CTC_TD' },
    select: { id: true },
  });
  propertyId = property.id;
  sourceTdId = td.id;
  feeId = fee.id;
});

afterAll(async () => {
  await first?.module.close();
  await second?.module.close();
});

/** Walks a fresh 2.1 request as far as the requested stage. */
async function filedRequest(): Promise<string> {
  const filed = await first.certifications.fileCtcTd(citizen, {
    propertyId,
    sourceTdId,
    copyCount,
    channel: SubmissionChannel.ONLINE_PORTAL,
    capacity: FilingCapacity.SELF,
    requestor: { firstName: 'Ana', lastName: 'Sample' },
  });
  return filed.id;
}

async function recordAndRptVerified(): Promise<string> {
  const requestId = await filedRequest();
  await first.certifications.evaluate(clerk3, requestId);
  await first.certifications.verifyRecordAndRpt(clerk3, requestId, {
    rptPaymentVerified: true,
    evidenceReference: uniqueReference('RPT-OR'),
  });
  return requestId;
}

async function orderIssued(): Promise<{
  requestId: string;
  paymentId: string;
}> {
  const requestId = await recordAndRptVerified();
  const payment = await first.payments.issueOrderOfPayment(clerk3, requestId, {
    feeLines: [{ feeId, quantity: copyCount }],
  });
  return { requestId, paymentId: payment.id };
}

async function paymentVerified(): Promise<string> {
  const { requestId, paymentId } = await orderIssued();
  await first.payments.verifyOfficialReceipt(clerk2, paymentId, {
    officialReceiptNo: uniqueReference('OR'),
  });
  return requestId;
}

async function logCount(
  requestId: string,
  actionPerformed: string,
): Promise<number> {
  return first.prisma.transactionLog.count({
    where: { requestId, actionPerformed },
  });
}

async function requestStatus(requestId: string) {
  const row = await first.prisma.serviceRequest.findUniqueOrThrow({
    where: { id: requestId },
    select: { status: true },
  });
  return row.status;
}

describe('competing 2.1 decisions commit exactly one outcome', () => {
  it('lets only one of two concurrent OR verifications commit', async () => {
    const { requestId, paymentId } = await orderIssued();

    const results = await Promise.allSettled([
      first.payments.verifyOfficialReceipt(clerk2, paymentId, {
        officialReceiptNo: uniqueReference('OR-A'),
      }),
      second.payments.verifyOfficialReceipt(clerk2, paymentId, {
        officialReceiptNo: uniqueReference('OR-B'),
      }),
    ]);

    const committed = results.filter((r) => r.status === 'fulfilled');
    const refused = results.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );
    expect(committed).toHaveLength(1);
    expect(refused).toHaveLength(1);
    expect(refused[0].reason).toBeInstanceOf(ConflictException);

    const payment = await first.prisma.payment.findUniqueOrThrow({
      where: { id: paymentId },
      select: { status: true },
    });
    expect(payment.status).toBe('OR_VERIFIED');
    expect(await requestStatus(requestId)).toBe('PAYMENT_VERIFIED');
    expect(await logCount(requestId, 'OFFICIAL_RECEIPT_VERIFIED')).toBe(1);
  });

  it('lets only one of two concurrent prints commit', async () => {
    const requestId = await paymentVerified();

    const results = await Promise.allSettled([
      first.certifications.print(clerk2, requestId, {
        certificationNumber: uniqueReference('CTC-A'),
        storagePath: 'qc/race/a.pdf',
      }),
      second.certifications.print(clerk2, requestId, {
        certificationNumber: uniqueReference('CTC-B'),
        storagePath: 'qc/race/b.pdf',
      }),
    ]);

    const committed = results.filter((r) => r.status === 'fulfilled');
    const refused = results.filter(
      (r): r is PromiseRejectedResult => r.status === 'rejected',
    );
    expect(committed).toHaveLength(1);
    expect(refused).toHaveLength(1);
    expect(refused[0].reason).toBeInstanceOf(ConflictException);

    expect(await requestStatus(requestId)).toBe('DOCUMENT_PRINTED');
    expect(
      await first.prisma.certificationRecord.count({ where: { requestId } }),
    ).toBe(1);
    expect(
      await first.prisma.documentOutput.count({ where: { requestId } }),
    ).toBe(1);
    expect(await logCount(requestId, 'CERTIFICATION_PRINTED')).toBe(1);
  });

  it('lets only one of two concurrent order-of-payment issuances commit', async () => {
    const requestId = await recordAndRptVerified();

    const results = await Promise.allSettled([
      first.payments.issueOrderOfPayment(clerk3, requestId, {
        feeLines: [{ feeId, quantity: copyCount }],
      }),
      second.payments.issueOrderOfPayment(clerk3, requestId, {
        feeLines: [{ feeId, quantity: copyCount }],
      }),
    ]);

    const committed = results.filter((r) => r.status === 'fulfilled');
    expect(committed).toHaveLength(1);

    expect(await first.prisma.payment.count({ where: { requestId } })).toBe(1);
    expect(await logCount(requestId, 'ORDER_OF_PAYMENT_ISSUED')).toBe(1);
    expect(await requestStatus(requestId)).toBe('ORDER_OF_PAYMENT_ISSUED');
  });

  it('rolls the print claim back when a write fails inside the transaction', async () => {
    const requestId = await paymentVerified();
    // A stale account fails the audit insert on its actor foreign key, which runs
    // after the status claim, the record and the output have already been written.
    const staleActor: AuthenticatedPrincipal = {
      ...clerk2,
      userAccountId: randomUUID(),
    };

    await expect(
      first.certifications.print(staleActor, requestId, {
        certificationNumber: uniqueReference('CTC-RB'),
        storagePath: 'qc/race/rollback.pdf',
      }),
    ).rejects.toThrow();

    expect(await requestStatus(requestId)).toBe('PAYMENT_VERIFIED');
    expect(
      await first.prisma.certificationRecord.count({
        where: { requestId },
      }),
    ).toBe(0);
    expect(
      await first.prisma.documentOutput.count({ where: { requestId } }),
    ).toBe(0);
    expect(await logCount(requestId, 'CERTIFICATION_PRINTED')).toBe(0);
  });
});
