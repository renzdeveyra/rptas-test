import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { Prisma } from '../../generated/prisma/client.js';
import type {
  Division,
  FeeCode,
  RequestStatus,
  ServiceCode,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedPrincipal } from '../identity/identity.types.js';
import {
  CLOCK_TOKEN,
  RequestsService,
  assertNotHeld,
  assertNotTerminal,
  assertPayable,
} from '../requests/requests.service.js';
import type {
  FeeLineDto,
  IssueOrderOfPaymentDto,
  VerifyOfficialReceiptDto,
} from './payments.dto.js';

/** docs/qc-services.json service 2.1: PHP 100 per certified copy. */
export const SECRETARY_FEE_CTC_TD: FeeCode = 'SECRETARY_FEE_CTC_TD';

export interface PaymentFlow {
  /** Statuses that accept a new order of payment. */
  orderIssuableFrom: readonly RequestStatus[];
  /** Status to advance to once the OP is issued; null keeps the request in place. */
  orderIssuedStatus: RequestStatus | null;
  /** Statuses that accept an official receipt. */
  receiptVerifiableFrom: readonly RequestStatus[];
  /** Status to advance to once every OP is settled; null keeps the request in place. */
  receiptVerifiedStatus: RequestStatus | null;
  /** Service 2.1 charges one tariffed OP; Service 1.1 may need supplemental OPs. */
  singleOrderPerRequest: boolean;
}

/** Transition eligibility follows the service code, so 1.1 plugs in without edits here. */
export const PAYMENT_FLOWS: Record<ServiceCode, PaymentFlow> = {
  CTC_TD: {
    orderIssuableFrom: ['RECORD_AND_RPT_VERIFIED'],
    orderIssuedStatus: 'ORDER_OF_PAYMENT_ISSUED',
    receiptVerifiableFrom: ['ORDER_OF_PAYMENT_ISSUED'],
    receiptVerifiedStatus: 'PAYMENT_VERIFIED',
    singleOrderPerRequest: true,
  },
  TRANSFER: {
    orderIssuableFrom: ['AWAITING_PAYMENT'],
    orderIssuedStatus: null,
    receiptVerifiableFrom: ['AWAITING_PAYMENT'],
    receiptVerifiedStatus: null,
    singleOrderPerRequest: false,
  },
};

/**
 * docs/qc-rbac-matrix.json: the 2.1 receipt is cleared at the ARMD CTC_PROCESSING
 * station, so a PVSD evaluator holding payment:verify_or cannot clear it. The 1.1
 * late-filing receipt stays with the PVSD evaluator who assessed the transfer.
 */
export const OR_VERIFIER_DIVISIONS = {
  CTC_TD: ['ARMD'],
  TRANSFER: ['PVSD', 'ARMD'],
} as const satisfies Record<ServiceCode, readonly Division[]>;

export function orVerifierDivisions(
  serviceCode: ServiceCode,
): readonly Division[] {
  return OR_VERIFIER_DIVISIONS[serviceCode];
}

export const paymentSelect = {
  id: true,
  requestId: true,
  orderOfPaymentNo: true,
  issuedAt: true,
  officialReceiptNo: true,
  verifiedAt: true,
  amount: true,
  status: true,
  feeLines: {
    select: {
      feeId: true,
      quantity: true,
      unitAmount: true,
      lineTotal: true,
      fee: { select: { code: true } },
    },
  },
} satisfies Prisma.PaymentSelect;

export type PaymentRow = Prisma.PaymentGetPayload<{
  select: typeof paymentSelect;
}>;

export interface FeeCatalogEntry {
  id: string;
  amount: Prisma.Decimal | string;
  code?: FeeCode;
}

export interface PricedFeeLine {
  feeId: string;
  quantity: number;
  unitAmount: Prisma.Decimal;
  lineTotal: Prisma.Decimal;
}

export function normalizeReference(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toUpperCase();
}

export function generateOrderOfPaymentNo(at: Date): string {
  const stamp = at.toISOString().slice(0, 10).replaceAll('-', '');
  return `OP-${stamp}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

/** Exact decimal money math; never float arithmetic. */
export function buildFeeLines(
  fees: readonly FeeCatalogEntry[],
  requested: readonly { feeId: string; quantity?: number }[],
): { lines: PricedFeeLine[]; amount: Prisma.Decimal } {
  const catalog = new Map(fees.map((fee) => [fee.id, fee]));
  const seen = new Set<string>();
  const lines = requested.map((line) => {
    if (seen.has(line.feeId))
      throw new BadRequestException(`Duplicate fee line for ${line.feeId}`);
    seen.add(line.feeId);
    const quantity = line.quantity;
    if (quantity === undefined)
      throw new BadRequestException(`quantity is required for ${line.feeId}`);
    if (!Number.isInteger(quantity) || quantity < 1)
      throw new BadRequestException('quantity must be a positive integer');
    const fee = catalog.get(line.feeId);
    if (!fee)
      throw new BadRequestException(
        `Fee ${line.feeId} is not active for this service type`,
      );
    const unitAmount = new Prisma.Decimal(fee.amount);
    return {
      feeId: fee.id,
      quantity,
      unitAmount,
      lineTotal: unitAmount.mul(quantity),
    };
  });
  const amount = lines.reduce(
    (sum, line) => sum.add(line.lineTotal),
    new Prisma.Decimal(0),
  );
  return { lines, amount };
}

export function isUniqueViolation(error: unknown): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError &&
    error.code === 'P2002'
  );
}

export function toPaymentDto(payment: PaymentRow) {
  return {
    id: payment.id,
    requestId: payment.requestId,
    orderOfPaymentNo: payment.orderOfPaymentNo,
    amount: payment.amount.toFixed(2),
    status: payment.status,
    issuedAt: payment.issuedAt,
    officialReceiptNo: payment.officialReceiptNo,
    verifiedAt: payment.verifiedAt,
    feeLines: payment.feeLines.map((line) => ({
      feeId: line.feeId,
      feeCode: line.fee.code,
      quantity: line.quantity,
      unitAmount: line.unitAmount.toFixed(2),
      lineTotal: line.lineTotal.toFixed(2),
    })),
  };
}

interface PricedRequest {
  id: string;
  serviceTypeId: string;
  serviceType: { code: ServiceCode };
}

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requests: RequestsService,
    @Optional()
    @Inject(CLOCK_TOKEN)
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async issueOrderOfPayment(
    principal: AuthenticatedPrincipal,
    requestId: string,
    dto: IssueOrderOfPaymentDto,
  ) {
    try {
      return await this.prisma.$transaction((tx) =>
        this.issueOrderOfPaymentInTx(tx, principal, requestId, dto),
      );
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException(
          'Order of payment number is already in use',
        );
      throw error;
    }
  }

  /** Transaction-aware seam: the caller owns the transaction boundary. */
  async issueOrderOfPaymentInTx(
    tx: Prisma.TransactionClient,
    principal: AuthenticatedPrincipal,
    requestId: string,
    dto: IssueOrderOfPaymentDto,
  ) {
    const personnelId = this.requirePersonnel(principal);
    const issuedAt = this.clock();
    const orderOfPaymentNo = dto.orderOfPaymentNo
      ? normalizeReference(dto.orderOfPaymentNo)
      : generateOrderOfPaymentNo(issuedAt);
    const request = await this.requests.findRequestForActor(requestId, tx);
    assertNotTerminal(request.status);
    assertNotHeld(request.status);
    assertPayable(request.status);
    const flow = PAYMENT_FLOWS[request.serviceType.code];
    if (!flow.orderIssuableFrom.includes(request.status))
      throw new ConflictException(
        `Service ${request.serviceType.code} does not accept an order of payment from ${request.status}`,
      );
    if (flow.singleOrderPerRequest) {
      const issued = await tx.payment.findFirst({
        where: { requestId, status: { in: ['ORDER_ISSUED', 'OR_VERIFIED'] } },
        select: { orderOfPaymentNo: true },
      });
      if (issued)
        throw new ConflictException(
          `Order of payment ${issued.orderOfPaymentNo} is already issued for this request`,
        );
    }
    const { lines, amount } = await this.priceFeeLines(
      tx,
      request,
      dto.feeLines,
    );
    const payment = await tx.payment.create({
      data: {
        requestId,
        orderOfPaymentNo,
        issuedById: personnelId,
        issuedAt,
        amount,
        status: 'ORDER_ISSUED',
        feeLines: {
          create: lines.map((line) => ({
            feeId: line.feeId,
            quantity: line.quantity,
            unitAmount: line.unitAmount,
            lineTotal: line.lineTotal,
          })),
        },
      },
      select: paymentSelect,
    });
    const snapshot = {
      paymentId: payment.id,
      orderOfPaymentNo,
      amount: amount.toFixed(2),
      feeLines: lines.map((line) => ({
        feeId: line.feeId,
        quantity: line.quantity,
        unitAmount: line.unitAmount.toFixed(2),
        lineTotal: line.lineTotal.toFixed(2),
      })),
    };
    if (flow.orderIssuedStatus) {
      await this.requests.transition(tx, {
        requestId,
        actorId: principal.userAccountId,
        personnelId,
        actionPerformed: 'ORDER_OF_PAYMENT_ISSUED',
        from: request.status,
        to: flow.orderIssuedStatus,
        remarks: dto.remarks ?? null,
        formDataSnapshot: snapshot,
      });
    } else {
      await this.requests.logEvent(tx, {
        requestId,
        actorId: principal.userAccountId,
        personnelId,
        actionPerformed: 'ORDER_OF_PAYMENT_ISSUED',
        fromStatus: request.status,
        toStatus: request.status,
        remarks: dto.remarks ?? null,
        formDataSnapshot: snapshot,
      });
    }
    return toPaymentDto(payment);
  }

  async verifyOfficialReceipt(
    principal: AuthenticatedPrincipal,
    paymentId: string,
    dto: VerifyOfficialReceiptDto,
  ) {
    try {
      return await this.prisma.$transaction((tx) =>
        this.verifyOfficialReceiptInTx(tx, principal, paymentId, dto),
      );
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException(
          'Official receipt number is already in use',
        );
      throw error;
    }
  }

  /** Transaction-aware seam: the caller owns the transaction boundary. */
  async verifyOfficialReceiptInTx(
    tx: Prisma.TransactionClient,
    principal: AuthenticatedPrincipal,
    paymentId: string,
    dto: VerifyOfficialReceiptDto,
  ) {
    const personnelId = this.requirePersonnel(principal);
    const verifiedAt = dto.paidAt ? new Date(dto.paidAt) : this.clock();
    const officialReceiptNo = normalizeReference(dto.officialReceiptNo);
    const existing = await tx.payment.findFirst({
      where: { id: paymentId },
      select: {
        id: true,
        requestId: true,
        status: true,
        amount: true,
        orderOfPaymentNo: true,
      },
    });
    if (!existing) throw new NotFoundException();
    const request = await this.requests.findRequestForActor(
      existing.requestId,
      tx,
    );
    this.assertOrVerifier(principal, request.serviceType.code);
    const flow = PAYMENT_FLOWS[request.serviceType.code];
    if (!flow.receiptVerifiableFrom.includes(request.status))
      throw new ConflictException(
        `Service ${request.serviceType.code} does not accept an official receipt from ${request.status}`,
      );
    const { count } = await tx.payment.updateMany({
      where: { id: paymentId, status: 'ORDER_ISSUED' },
      data: {
        status: 'OR_VERIFIED',
        officialReceiptNo,
        verifiedById: personnelId,
        verifiedAt,
      },
    });
    if (count !== 1)
      throw new ConflictException(
        'Payment is no longer awaiting an official receipt',
      );
    const payment = await tx.payment.findFirst({
      where: { id: paymentId },
      select: paymentSelect,
    });
    if (!payment) throw new NotFoundException();
    // Hold the parent row so a second verifier cannot settle in parallel and lose
    // the advancement decision.
    await this.lockRequestRow(tx, request.id, request.status);
    const outstanding = await tx.payment.count({
      where: { requestId: request.id, status: 'ORDER_ISSUED' },
    });
    const snapshot = {
      paymentId,
      orderOfPaymentNo: existing.orderOfPaymentNo,
      officialReceiptNo,
      paymentMethod: dto.paymentMethod ?? null,
      amount: existing.amount.toFixed(2),
      verifiedAt: verifiedAt.toISOString(),
    };
    if (flow.receiptVerifiedStatus && outstanding === 0) {
      await this.requests.transition(tx, {
        requestId: request.id,
        actorId: principal.userAccountId,
        personnelId,
        actionPerformed: 'OFFICIAL_RECEIPT_VERIFIED',
        from: request.status,
        to: flow.receiptVerifiedStatus,
        remarks: dto.remarks ?? null,
        formDataSnapshot: snapshot,
      });
    } else {
      await this.requests.logEvent(tx, {
        requestId: request.id,
        actorId: principal.userAccountId,
        personnelId,
        actionPerformed: 'OFFICIAL_RECEIPT_VERIFIED',
        fromStatus: request.status,
        toStatus: request.status,
        remarks: dto.remarks ?? null,
        formDataSnapshot: snapshot,
      });
    }
    return toPaymentDto(payment);
  }

  /**
   * Print and release gate: nothing outstanding and verified receipts cover the
   * service tariff, so an underpriced OP can never unlock the document.
   */
  async assertRequiredFeeSettledInTx(
    tx: Prisma.TransactionClient,
    requestId: string,
  ): Promise<{ required: string | null; settled: string }> {
    const request = await tx.serviceRequest.findFirst({
      where: { id: requestId },
      select: {
        id: true,
        serviceTypeId: true,
        serviceType: { select: { code: true } },
      },
    });
    if (!request) throw new NotFoundException();
    const [outstanding, verified] = await Promise.all([
      tx.payment.count({ where: { requestId, status: 'ORDER_ISSUED' } }),
      tx.payment.findMany({
        where: { requestId, status: 'OR_VERIFIED' },
        select: { amount: true },
      }),
    ]);
    if (outstanding > 0)
      throw new ConflictException('An order of payment is still outstanding');
    if (verified.length === 0)
      throw new ConflictException(
        'No verified official receipt for this request',
      );
    const settled = verified.reduce(
      (sum, payment) => sum.add(payment.amount),
      new Prisma.Decimal(0),
    );
    const required =
      request.serviceType.code === 'CTC_TD'
        ? await this.ctcRequiredAmountInTx(tx, requestId, request.serviceTypeId)
        : null;
    if (required && settled.lt(required))
      throw new ConflictException(
        `Verified payments cover ${settled.toFixed(2)} of the required ${required.toFixed(2)}`,
      );
    return {
      required: required?.toFixed(2) ?? null,
      settled: settled.toFixed(2),
    };
  }

  /** `payment:read` reads any request; citizens fall back to their own filing. */
  async listForRequest(principal: AuthenticatedPrincipal, requestId: string) {
    await this.requests.findRequestForRead(
      principal,
      requestId,
      'payment:read',
    );
    const payments = await this.prisma.payment.findMany({
      where: { requestId },
      select: paymentSelect,
      orderBy: { issuedAt: 'desc' },
    });
    return { items: payments.map(toPaymentDto) };
  }

  private async priceFeeLines(
    tx: Prisma.TransactionClient,
    request: PricedRequest,
    requested: readonly FeeLineDto[],
  ): Promise<{ lines: PricedFeeLine[]; amount: Prisma.Decimal }> {
    if (request.serviceType.code === 'CTC_TD')
      return this.priceCtcTariff(tx, request, requested);
    const fees = await tx.serviceFee.findMany({
      where: {
        id: { in: requested.map((line) => line.feeId) },
        serviceTypeId: request.serviceTypeId,
      },
      select: { id: true, amount: true, code: true },
    });
    return buildFeeLines(fees, requested);
  }

  /** Service 2.1 tariff: the stored fee amount against the filed copy count. */
  private async ctcTariffInTx(
    tx: Prisma.TransactionClient,
    requestId: string,
    serviceTypeId: string,
  ): Promise<{ fee: FeeCatalogEntry; copyCount: number }> {
    const [fee, certification] = await Promise.all([
      tx.serviceFee.findFirst({
        where: { serviceTypeId, code: SECRETARY_FEE_CTC_TD },
        select: { id: true, amount: true, code: true },
      }),
      tx.certificationRequest.findFirst({
        where: { id: requestId },
        select: { copyCount: true },
      }),
    ]);
    if (!fee)
      throw new BadRequestException(
        `Fee ${SECRETARY_FEE_CTC_TD} is not active for Service 2.1`,
      );
    if (!certification)
      throw new BadRequestException(
        'Request is not a Certification request (Service 2.1)',
      );
    return { fee, copyCount: certification.copyCount };
  }

  /** Service 2.1: one line, tariff x copyCount, quantity taken from the filing. */
  private async priceCtcTariff(
    tx: Prisma.TransactionClient,
    request: PricedRequest,
    requested: readonly FeeLineDto[],
  ): Promise<{ lines: PricedFeeLine[]; amount: Prisma.Decimal }> {
    const { fee, copyCount } = await this.ctcTariffInTx(
      tx,
      request.id,
      request.serviceTypeId,
    );
    if (requested.length !== 1 || requested[0].feeId !== fee.id)
      throw new BadRequestException(
        `Service 2.1 charges exactly one ${SECRETARY_FEE_CTC_TD} line`,
      );
    const [line] = requested;
    if (line.quantity !== undefined && line.quantity !== copyCount)
      throw new BadRequestException(
        `Quantity must equal the ${copyCount} certified copies requested`,
      );
    return buildFeeLines([fee], [{ feeId: fee.id, quantity: copyCount }]);
  }

  private async ctcRequiredAmountInTx(
    tx: Prisma.TransactionClient,
    requestId: string,
    serviceTypeId: string,
  ): Promise<Prisma.Decimal> {
    const { fee, copyCount } = await this.ctcTariffInTx(
      tx,
      requestId,
      serviceTypeId,
    );
    return new Prisma.Decimal(fee.amount).mul(copyCount);
  }

  private async lockRequestRow(
    tx: Prisma.TransactionClient,
    requestId: string,
    status: RequestStatus,
  ): Promise<void> {
    const { count } = await tx.serviceRequest.updateMany({
      where: { id: requestId, status },
      data: { status },
    });
    if (count !== 1)
      throw new ConflictException(`Request is no longer ${status}`);
  }

  private assertOrVerifier(
    principal: AuthenticatedPrincipal,
    serviceCode: ServiceCode,
  ): void {
    const divisions = orVerifierDivisions(serviceCode);
    if (principal.division === null || !divisions.includes(principal.division))
      throw new ForbiddenException(
        `Service ${serviceCode} official receipts are verified by ${divisions.join(', ')}`,
      );
  }

  private requirePersonnel(principal: AuthenticatedPrincipal): string {
    if (!principal.personnelId) throw new ForbiddenException();
    return principal.personnelId;
  }
}
