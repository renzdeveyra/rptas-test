import { randomUUID, scryptSync } from 'node:crypto';
import type { Server } from 'node:http';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { Prisma } from '../src/generated/prisma/client.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { CLOCK_TOKEN } from '../src/modules/requests/requests.service.js';

/**
 * Service 2.1 through HTTP with an in-memory Prisma stand-in: the real guards,
 * validation pipe, CSRF and transaction flow run, only storage is faked.
 */

type Where = Record<string, unknown>;

interface RequestRow {
  id: string;
  trackingNumber: string;
  serviceTypeId: string;
  serviceType: { code: string };
  requestorId: string;
  ownerId: string;
  sourceTdId: string;
  propertyId: string;
  capacity: string;
  channel: string;
  status: string;
  specialRoutingReason: string | null;
  specialRoutingClearedAt: Date | null;
  specialRoutingClearedById: string | null;
  submittedAt: Date;
  documentsCompletedAt: Date | null;
  deficiencyRemarks: string | null;
  complianceNotifiedAt: Date | null;
  complianceDueAt: Date | null;
  rptPaymentVerified: boolean;
  rptVerifiedAt: Date | null;
  rptVerifiedById: string | null;
  property: {
    pin: string;
    barangay: string;
    district: string;
    city: string;
    lotAreaSqm: Prisma.Decimal;
  };
  documentUploads: { fileSizeBytes: bigint | null }[];
}

interface PaymentLineRow {
  feeId: string;
  quantity: number;
  unitAmount: Prisma.Decimal;
  lineTotal: Prisma.Decimal;
  fee: { code: string };
}

interface PaymentRow {
  id: string;
  requestId: string;
  orderOfPaymentNo: string;
  issuedAt: Date;
  officialReceiptNo: string | null;
  verifiedAt: Date | null;
  verifiedById: string | null;
  amount: Prisma.Decimal;
  status: string;
  feeLines: PaymentLineRow[];
}

interface RecordRow {
  id: string;
  requestId: string;
  certificationNumber: string;
  printedAt: Date;
  preApprovedAt: Date | null;
  preApprovedById: string | null;
}

interface OutputRow {
  id: string;
  requestId: string;
  documentType: string;
  storagePath: string;
  certificationRecordId: string | null;
  releasedAt: Date | null;
}

const serviceTypeId = '11111111-1111-4111-8111-111111111111';
const feeId = '22222222-2222-4222-8222-222222222222';
const smallPropertyId = '33333333-3333-4333-8333-333333333333';
const smallTdId = '44444444-4444-4444-8444-444444444444';
const largePropertyId = '55555555-5555-4555-8555-555555555555';
const largeTdId = '66666666-6666-4666-8666-666666666666';
const ownerId = '77777777-7777-4777-8777-777777777777';
const password = randomUUID();
const salt = '02'.repeat(16);
const passwordHash = `scrypt$${salt}$${scryptSync(password, salt, 64).toString('hex')}`;

const db = {
  requests: [] as RequestRow[],
  requestors: [] as { id: string; citizenProfileId: string | null }[],
  certifications: [] as { id: string; copyCount: number }[],
  records: [] as RecordRow[],
  outputs: [] as OutputRow[],
  payments: [] as PaymentRow[],
  logs: [] as Record<string, unknown>[],
};

function matches(row: object, where: Where): boolean {
  const values = row as Record<string, unknown>;
  return Object.entries(where).every(([key, condition]) => {
    if (
      condition !== null &&
      typeof condition === 'object' &&
      !(condition instanceof Date)
    ) {
      const filter = condition as { in?: unknown[]; not?: unknown };
      if (Array.isArray(filter.in)) return filter.in.includes(values[key]);
      if ('not' in filter) return values[key] !== filter.not;
      throw new Error(`e2e fake does not support a filter on "${key}"`);
    }
    return values[key] === condition;
  });
}

function applyRequestUpdate(
  row: RequestRow,
  data: Prisma.ServiceRequestUncheckedUpdateManyInput,
): void {
  if (typeof data.status === 'string') row.status = data.status;
  if (data.specialRoutingClearedAt instanceof Date)
    row.specialRoutingClearedAt = data.specialRoutingClearedAt;
  if (typeof data.specialRoutingClearedById === 'string')
    row.specialRoutingClearedById = data.specialRoutingClearedById;
  if (data.documentsCompletedAt instanceof Date)
    row.documentsCompletedAt = data.documentsCompletedAt;
  if (typeof data.deficiencyRemarks === 'string')
    row.deficiencyRemarks = data.deficiencyRemarks;
  if (data.complianceNotifiedAt instanceof Date)
    row.complianceNotifiedAt = data.complianceNotifiedAt;
  else if (data.complianceNotifiedAt === null) row.complianceNotifiedAt = null;
  if (data.complianceDueAt instanceof Date)
    row.complianceDueAt = data.complianceDueAt;
  else if (data.complianceDueAt === null) row.complianceDueAt = null;
  if (typeof data.rptPaymentVerified === 'boolean')
    row.rptPaymentVerified = data.rptPaymentVerified;
  if (data.rptVerifiedAt instanceof Date)
    row.rptVerifiedAt = data.rptVerifiedAt;
  if (typeof data.rptVerifiedById === 'string')
    row.rptVerifiedById = data.rptVerifiedById;
}

function newRequest(
  data: Prisma.ServiceRequestUncheckedCreateInput,
): RequestRow {
  const row: RequestRow = {
    id: randomUUID(),
    trackingNumber: data.trackingNumber,
    serviceTypeId: data.serviceTypeId,
    serviceType: { code: 'CTC_TD' },
    requestorId: data.requestorId,
    ownerId: data.ownerId,
    sourceTdId: data.sourceTdId,
    propertyId: data.propertyId,
    capacity: String(data.capacity),
    channel: String(data.channel),
    status: String(data.status),
    specialRoutingReason: data.specialRoutingReason ?? null,
    specialRoutingClearedAt: null,
    specialRoutingClearedById: null,
    submittedAt: new Date(data.submittedAt),
    documentsCompletedAt: null,
    deficiencyRemarks: null,
    complianceNotifiedAt: null,
    complianceDueAt: null,
    rptPaymentVerified: false,
    rptVerifiedAt: null,
    rptVerifiedById: null,
    property: {
      pin: 'QC-DEMO-PIN-0001',
      barangay: 'Sample',
      district: 'District 1',
      city: 'Quezon City',
      lotAreaSqm: new Prisma.Decimal('49.37'),
    },
    documentUploads: [],
  };
  db.requests.push(row);
  return row;
}

const taxDeclarations = [
  {
    id: smallTdId,
    tdNumber: 'QC-DEMO-TD-0001',
    propertyId: smallPropertyId,
    status: 'ACTIVE',
    property: { ownerId, lotAreaSqm: new Prisma.Decimal('200.00') },
  },
  {
    id: largeTdId,
    tdNumber: 'QC-DEMO-TD-0002',
    propertyId: largePropertyId,
    status: 'ACTIVE',
    property: { ownerId, lotAreaSqm: new Prisma.Decimal('6200.00') },
  },
];

function account(
  identifier: string,
  roleCode: string,
  userType: string,
  division = 'OCA',
) {
  return {
    id: randomUUID(),
    identifier,
    userType,
    isActive: true,
    deletedAt: null,
    passwordHash,
    personnel:
      userType === 'PERSONNEL'
        ? { id: randomUUID(), division, role: { code: roleCode } }
        : null,
    citizenProfile:
      userType === 'CITIZEN'
        ? { id: randomUUID(), role: { code: roleCode } }
        : null,
  };
}

const accounts = [
  account('assistant@qc.example', 'ADMIN_ASSISTANT', 'PERSONNEL', 'ADMIN'),
  account('clerk3@qc.example', 'ASSESSMENT_CLERK_III', 'PERSONNEL', 'ARMD'),
  account('clerk2@qc.example', 'ASSESSMENT_CLERK_II', 'PERSONNEL', 'ARMD'),
  account('evaluator@qc.example', 'LAOO_EVALUATOR', 'PERSONNEL', 'PVSD'),
  account('assessor@qc.example', 'CITY_ASSESSOR', 'PERSONNEL', 'OCA'),
  account('sysadmin@qc.example', 'SYSTEM_ADMIN', 'PERSONNEL', 'EDP'),
];

const serviceFees = [
  {
    id: feeId,
    serviceTypeId,
    code: 'SECRETARY_FEE_CTC_TD',
    amount: new Prisma.Decimal('100.00'),
  },
];

const prisma = {
  userAccount: {
    findFirst: (args: { where: Where }) =>
      accounts.find((row) => matches(row, args.where)) ?? null,
  },
  serviceType: {
    findUnique: (args: { where: { code: string } }) =>
      args.where.code === 'CTC_TD' ? { id: serviceTypeId } : null,
  },
  serviceFee: {
    findMany: (args: { where: Where }) =>
      serviceFees.filter((row) => matches(row, args.where)),
    findFirst: (args: { where: Where }) =>
      serviceFees.find((row) => matches(row, args.where)) ?? null,
  },
  requestor: {
    create: (args: { data: { citizenProfileId: string | null } }) => {
      const row = {
        id: randomUUID(),
        citizenProfileId: args.data.citizenProfileId,
      };
      db.requestors.push(row);
      return row;
    },
  },
  taxDeclaration: {
    findFirst: (args: { where: Where }) =>
      taxDeclarations.find((row) => matches(row, args.where)) ?? null,
  },
  certificationRequest: {
    create: (args: { data: { id: string; copyCount: number } }) => {
      const row = { id: args.data.id, copyCount: args.data.copyCount };
      db.certifications.push(row);
      return { id: row.id };
    },
    findFirst: (args: { where: Where }) =>
      db.certifications.find((row) => matches(row, args.where)) ?? null,
  },
  certificationRecord: {
    create: (args: {
      data: { requestId: string; certificationNumber: string; printedAt: Date };
    }) => {
      const row: RecordRow = {
        id: randomUUID(),
        requestId: args.data.requestId,
        certificationNumber: args.data.certificationNumber,
        printedAt: args.data.printedAt,
        preApprovedAt: null,
        preApprovedById: null,
      };
      db.records.push(row);
      return row;
    },
    findFirst: (args: { where: Where }) =>
      db.records.find((row) => matches(row, args.where)) ?? null,
    update: (args: {
      where: { requestId: string };
      data: { preApprovedById: string; preApprovedAt: Date };
    }) => {
      const row = db.records.find(
        (entry) => entry.requestId === args.where.requestId,
      );
      if (!row) throw new Error('certification record missing');
      row.preApprovedById = args.data.preApprovedById;
      row.preApprovedAt = args.data.preApprovedAt;
      return row;
    },
  },
  documentOutput: {
    create: (args: {
      data: {
        requestId: string;
        documentType: string;
        storagePath: string;
        certificationRecordId: string;
      };
    }) => {
      const row: OutputRow = {
        id: randomUUID(),
        releasedAt: null,
        ...args.data,
      };
      db.outputs.push(row);
      return row;
    },
    findFirst: (args: { where: Where }) =>
      db.outputs.find((row) => matches(row, args.where)) ?? null,
    update: (args: { where: { id: string }; data: { releasedAt: Date } }) => {
      const row = db.outputs.find((entry) => entry.id === args.where.id);
      if (!row) throw new Error('document output missing');
      row.releasedAt = args.data.releasedAt;
      return row;
    },
  },
  payment: {
    create: (args: {
      data: {
        requestId: string;
        orderOfPaymentNo: string;
        issuedById: string;
        issuedAt: Date;
        amount: Prisma.Decimal;
        status: string;
        feeLines: {
          create: {
            feeId: string;
            quantity: number;
            unitAmount: Prisma.Decimal;
            lineTotal: Prisma.Decimal;
          }[];
        };
      };
    }) => {
      const row: PaymentRow = {
        id: randomUUID(),
        requestId: args.data.requestId,
        orderOfPaymentNo: args.data.orderOfPaymentNo,
        issuedAt: args.data.issuedAt,
        officialReceiptNo: null,
        verifiedAt: null,
        verifiedById: null,
        amount: args.data.amount,
        status: args.data.status,
        feeLines: args.data.feeLines.create.map((line) => ({
          ...line,
          fee: { code: 'SECRETARY_FEE_CTC_TD' },
        })),
      };
      db.payments.push(row);
      return row;
    },
    findFirst: (args: { where: Where }) =>
      db.payments.find((row) => matches(row, args.where)) ?? null,
    findMany: (args: { where: Where }) =>
      db.payments.filter((row) => matches(row, args.where)),
    update: (args: {
      where: { id: string };
      data: {
        status: string;
        officialReceiptNo: string;
        verifiedById: string;
        verifiedAt: Date;
      };
    }) => {
      const row = db.payments.find((entry) => entry.id === args.where.id);
      if (!row) throw new Error('payment missing');
      Object.assign(row, args.data);
      return row;
    },
    updateMany: (args: { where: Where; data: Partial<PaymentRow> }) => {
      const rows = db.payments.filter((row) => matches(row, args.where));
      for (const row of rows) Object.assign(row, args.data);
      return { count: rows.length };
    },
    count: (args: { where: Where }) =>
      db.payments.filter((row) => matches(row, args.where)).length,
  },
  transactionLog: {
    create: (args: { data: Record<string, unknown> }) => {
      db.logs.push(args.data);
      return { id: randomUUID() };
    },
  },
  serviceRequest: {
    create: (args: { data: Prisma.ServiceRequestUncheckedCreateInput }) =>
      newRequest(args.data),
    findFirst: (args: { where: Where }) =>
      db.requests.find((row) => matches(row, args.where)) ?? null,
    updateMany: (args: {
      where: Where;
      data: Prisma.ServiceRequestUncheckedUpdateManyInput;
    }) => {
      const rows = db.requests.filter((row) => matches(row, args.where));
      for (const row of rows) applyRequestUpdate(row, args.data);
      return { count: rows.length };
    },
  },
  $transaction: async <T>(fn: (tx: unknown) => Promise<T>): Promise<T> =>
    fn(prisma),
};

/** Fixed clock so compliance deadlines never depend on the day CI runs. */
const NOW = new Date('2026-12-18T01:00:00.000Z');

const fixture = await Test.createTestingModule({ imports: [AppModule] })
  .overrideProvider(PrismaService)
  .useValue(prisma)
  .overrideProvider(CLOCK_TOKEN)
  .useValue(() => NOW)
  .compile();
const app = fixture.createNestApplication();
configureApp(app);
await app.init();
afterAll(() => app.close());

const api = request(app.getHttpServer() as Server);
const tokens = new Map<string, string>();

async function login(identifier: string): Promise<string> {
  const cached = tokens.get(identifier);
  if (cached) return cached;
  const res = await api
    .post('/auth/login')
    .set('Sec-Fetch-Site', 'same-origin')
    .send({ identifier, password })
    .expect(200);
  const token = (res.body as { accessToken: string }).accessToken;
  tokens.set(identifier, token);
  return token;
}

function post(path: string, token: string, body: unknown = {}) {
  return api
    .post(path)
    .set('Sec-Fetch-Site', 'same-origin')
    .auth(token, { type: 'bearer' })
    .send(body as object);
}

const intakeBody = (propertyId: string, sourceTdId: string) => ({
  propertyId,
  sourceTdId,
  copyCount: 2,
  channel: 'ONLINE_PORTAL',
  capacity: 'SELF',
  requestor: { firstName: 'Ana', lastName: 'Sample' },
});

describe('Service 2.1 certified true copy of tax declaration', () => {
  let requestId = '';

  beforeAll(async () => {
    await login('assistant@qc.example');
  });

  it('files, evaluates, verifies the record and issues an order of payment', async () => {
    const assistant = await login('assistant@qc.example');
    const clerk3 = await login('clerk3@qc.example');

    const filed = await post(
      '/certifications/ctc-td',
      assistant,
      intakeBody(smallPropertyId, smallTdId),
    ).expect(201);
    requestId = (filed.body as { id: string }).id;
    expect(filed.body).toMatchObject({
      status: 'SUBMITTED',
      copyCount: 2,
      specialRoutingReasons: [],
    });
    expect(
      String((filed.body as { trackingNumber: string }).trackingNumber),
    ).toMatch(/^QC-CTC-TD-\d{8}-[0-9A-F]{8}$/);

    await post(`/certifications/${requestId}/evaluate`, clerk3)
      .expect(200)
      .expect({ id: requestId, status: 'UNDER_EVALUATION' });

    await post(`/certifications/${requestId}/verify-record-and-rpt`, clerk3, {
      rptPaymentVerified: true,
      evidenceReference: 'RPT-OR-2026-0001',
    })
      .expect(200)
      .expect((res) => {
        expect(res.body).toMatchObject({
          status: 'RECORD_AND_RPT_VERIFIED',
          rptPaymentVerified: true,
        });
      });

    const op = await post(
      `/requests/${requestId}/payments/order-of-payment`,
      clerk3,
      { feeLines: [{ feeId, quantity: 2 }] },
    ).expect(201);
    expect(op.body).toMatchObject({
      amount: '200.00',
      status: 'ORDER_ISSUED',
      feeLines: [
        {
          feeCode: 'SECRETARY_FEE_CTC_TD',
          quantity: 2,
          unitAmount: '100.00',
          lineTotal: '200.00',
        },
      ],
    });
    expect(
      String((op.body as { orderOfPaymentNo: string }).orderOfPaymentNo),
    ).toMatch(/^OP-\d{8}-[0-9A-F]{8}$/);
  });

  it('rejects an RPT verification without positive evidence', async () => {
    const clerk3 = await login('clerk3@qc.example');
    await post(
      `/certifications/${requestId}/verify-record-and-rpt`,
      clerk3,
      {},
    ).expect(400);
  });

  it('refuses to print before the official receipt is verified', async () => {
    const clerk2 = await login('clerk2@qc.example');
    await post(`/certifications/${requestId}/print`, clerk2, {
      storagePath: 'qc/2026/ctc-td.pdf',
    }).expect(409);
  });

  it('verifies the OR, prints, pre-approves, notifies and releases', async () => {
    const clerk2 = await login('clerk2@qc.example');
    const assistant = await login('assistant@qc.example');
    const paymentId = db.payments[0].id;

    await post(`/payments/${paymentId}/verify-or`, clerk2, {
      officialReceiptNo: 'or-2026-0001',
      paymentMethod: 'CASH',
    })
      .expect(200)
      .expect((res) => {
        expect(res.body).toMatchObject({
          status: 'OR_VERIFIED',
          officialReceiptNo: 'OR-2026-0001',
        });
      });

    const printed = await post(`/certifications/${requestId}/print`, clerk2, {
      storagePath: 'qc/2026/ctc-td.pdf',
    }).expect(200);
    expect(printed.body).toMatchObject({ status: 'DOCUMENT_PRINTED' });
    expect(
      String(
        (printed.body as { certificationNumber: string }).certificationNumber,
      ),
    ).toMatch(/^CTC-\d{8}-[0-9A-F]{8}$/);
    expect(db.outputs).toHaveLength(1);

    await post(`/certifications/${requestId}/pre-approve`, clerk2)
      .expect(200)
      .expect((res) => {
        expect(res.body).toMatchObject({ status: 'PRE_APPROVED' });
      });
    expect(db.records[0].preApprovedById).toBeTruthy();

    await post(`/certifications/${requestId}/ready-for-release`, clerk2)
      .expect(200)
      .expect((res) => {
        expect(res.body).toMatchObject({ status: 'READY_FOR_RELEASE' });
      });

    await post(`/certifications/${requestId}/release`, assistant, {
      receivedBy: 'Ana Sample',
    })
      .expect(200)
      .expect((res) => {
        expect(res.body).toMatchObject({ status: 'RELEASED' });
      });
    expect(db.outputs[0].releasedAt).toBeInstanceOf(Date);
    expect(db.requests[0].status).toBe('RELEASED');
    expect(db.logs.map((log) => log.actionPerformed)).toEqual([
      'CTC_TD_FILED',
      'EVALUATION_STARTED',
      'RECORD_AND_RPT_VERIFIED',
      'ORDER_OF_PAYMENT_ISSUED',
      'OFFICIAL_RECEIPT_VERIFIED',
      'CERTIFICATION_PRINTED',
      'CERTIFICATION_PRE_APPROVED',
      'APPLICANT_NOTIFIED',
      'DOCUMENT_RELEASED',
    ]);
  });

  it('lists the payments for a payment:read role', async () => {
    const clerk2 = await login('clerk2@qc.example');
    const res = await api
      .get(`/requests/${requestId}/payments`)
      .auth(clerk2, { type: 'bearer' })
      .expect(200);
    expect(res.body).toMatchObject({
      items: [{ amount: '200.00', status: 'OR_VERIFIED' }],
    });
  });

  it('holds a large lot for special routing until the hold is cleared', async () => {
    const assistant = await login('assistant@qc.example');
    const clerk3 = await login('clerk3@qc.example');
    const assessor = await login('assessor@qc.example');

    const filed = await post(
      '/certifications/ctc-td',
      assistant,
      intakeBody(largePropertyId, largeTdId),
    ).expect(201);
    const heldId = (filed.body as { id: string }).id;
    expect(filed.body).toMatchObject({
      status: 'HELD_FOR_SPECIAL_ROUTING',
      specialRoutingReasons: ['LAND_AREA_GTE_5000_SQM'],
    });

    await post(`/certifications/${heldId}/evaluate`, clerk3).expect(409);

    await post(`/requests/${heldId}/special-routing/clear`, assessor, {
      remarks: 'Cleared after title verification',
    })
      .expect(200)
      .expect((res) => {
        expect(res.body).toMatchObject({ id: heldId, status: 'SUBMITTED' });
      });

    await post(`/certifications/${heldId}/evaluate`, clerk3)
      .expect(200)
      .expect({ id: heldId, status: 'UNDER_EVALUATION' });
  });

  it('returns a deficient case through resubmit, never back through evaluation', async () => {
    const assistant = await login('assistant@qc.example');
    const clerk3 = await login('clerk3@qc.example');

    const filed = await post(
      '/certifications/ctc-td',
      assistant,
      intakeBody(smallPropertyId, smallTdId),
    ).expect(201);
    const returnedId = (filed.body as { id: string }).id;

    await post(`/certifications/${returnedId}/evaluate`, clerk3).expect(200);
    await post(`/certifications/${returnedId}/return-for-compliance`, clerk3, {
      deficiencyRemarks: 'Missing owner government ID',
      notificationChannel: 'PORTAL',
    }).expect(200);

    await post(`/certifications/${returnedId}/evaluate`, clerk3).expect(409);

    await post(`/certifications/${returnedId}/resubmit`, assistant, {
      documentsComplete: true,
    })
      .expect(200)
      .expect((res) => {
        expect(res.body).toMatchObject({
          id: returnedId,
          status: 'UNDER_EVALUATION',
        });
      });
  });

  it('clears legacy notice dates on a repeat return and reads them back as unset', async () => {
    const assistant = await login('assistant@qc.example');
    const clerk3 = await login('clerk3@qc.example');

    const filed = await post(
      '/certifications/ctc-td',
      assistant,
      intakeBody(smallPropertyId, smallTdId),
    ).expect(201);
    const requestId = (filed.body as { id: string }).id;

    await post(`/certifications/${requestId}/evaluate`, clerk3).expect(200);

    // A case carrying dates the earlier code wrote, before any notice was served.
    const row = db.requests.find((entry) => entry.id === requestId);
    if (!row) throw new Error('request row missing');
    row.complianceNotifiedAt = new Date('2026-01-05T08:00:00.000Z');
    row.complianceDueAt = new Date('2026-01-26T08:00:00.000Z');

    await post(`/certifications/${requestId}/return-for-compliance`, clerk3, {
      deficiencyRemarks: 'Missing owner government ID',
      notificationChannel: 'EMAIL',
      deliveryReference: 'SMTP-QUEUE-8891',
    })
      .expect(200)
      .expect((res) => {
        expect(res.body).toMatchObject({
          id: requestId,
          status: 'RETURNED_FOR_COMPLIANCE',
          complianceNotifiedAt: null,
          complianceDueAt: null,
          deliveryVerified: false,
        });
      });

    await api
      .get(`/requests/${requestId}`)
      .set('Sec-Fetch-Site', 'same-origin')
      .auth(clerk3, { type: 'bearer' })
      .expect(200)
      .expect((res) => {
        expect(res.body).toMatchObject({
          status: 'RETURNED_FOR_COMPLIANCE',
          complianceNotifiedAt: null,
          complianceDueAt: null,
        });
      });
  });

  it('enforces the role matrix with 403', async () => {
    const sysadmin = await login('sysadmin@qc.example');
    const clerk3 = await login('clerk3@qc.example');
    await post(`/certifications/${requestId}/print`, sysadmin, {
      storagePath: 'qc/2026/ctc-td.pdf',
    }).expect(403);
    await post(`/certifications/${requestId}/pre-approve`, clerk3).expect(403);
    await api
      .get(`/requests/${requestId}`)
      .auth(await login('sysadmin@qc.example'), { type: 'bearer' })
      .expect(200)
      .expect((res) => {
        expect(res.body).toMatchObject({ property: { lotAreaSqm: '49.37' } });
      });
  });

  it('reserves Service 2.1 receipt verification for the ARMD station', async () => {
    const evaluator = await login('evaluator@qc.example');
    await post(`/payments/${db.payments[0].id}/verify-or`, evaluator, {
      officialReceiptNo: 'or-2026-9999',
    }).expect(403);
  });

  it('rejects cross-site writes with 403 and unauthenticated calls with 401', async () => {
    const assistant = await login('assistant@qc.example');
    await api
      .post('/certifications/ctc-td')
      .set('Sec-Fetch-Site', 'cross-site')
      .auth(assistant, { type: 'bearer' })
      .send(intakeBody(smallPropertyId, smallTdId))
      .expect(403);
    await api
      .post('/certifications/ctc-td')
      .set('Sec-Fetch-Site', 'same-origin')
      .send(intakeBody(smallPropertyId, smallTdId))
      .expect(401);
  });
});
