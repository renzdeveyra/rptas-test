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
import { PrismaService } from '../../prisma/prisma.service.js';
import { CertificationsService } from '../certifications/certifications.service.js';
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
  requested: readonly FeeLineDto[],
): { lines: PricedFeeLine[]; amount: Prisma.Decimal } {
  const catalog = new Map(fees.map((fee) => [fee.id, fee]));
  const seen = new Set<string>();
  const lines = requested.map((line) => {
    if (seen.has(line.feeId))
      throw new BadRequestException(`Duplicate fee line for ${line.feeId}`);
    seen.add(line.feeId);
    if (!Number.isInteger(line.quantity) || line.quantity < 1)
      throw new BadRequestException('quantity must be a positive integer');
    const fee = catalog.get(line.feeId);
    if (!fee)
      throw new BadRequestException(
        `Fee ${line.feeId} is not active for this service type`,
      );
    const unitAmount = new Prisma.Decimal(fee.amount);
    return {
      feeId: fee.id,
      quantity: line.quantity,
      unitAmount,
      lineTotal: unitAmount.mul(line.quantity),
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

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requests: RequestsService,
    private readonly certifications: CertificationsService,
    @Optional()
    @Inject(CLOCK_TOKEN)
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async issueOrderOfPayment(
    principal: AuthenticatedPrincipal,
    requestId: string,
    dto: IssueOrderOfPaymentDto,
  ) {
    const personnelId = this.requirePersonnel(principal);
    const issuedAt = this.clock();
    const orderOfPaymentNo = dto.orderOfPaymentNo
      ? normalizeReference(dto.orderOfPaymentNo)
      : generateOrderOfPaymentNo(issuedAt);
    try {
      return await this.prisma.$transaction(async (tx) => {
        const request = await this.requests.findRequestForActor(requestId, tx);
        assertNotTerminal(request.status);
        assertNotHeld(request.status);
        assertPayable(request.status);
        const fees = await tx.serviceFee.findMany({
          where: {
            id: { in: dto.feeLines.map((line) => line.feeId) },
            serviceTypeId: request.serviceTypeId,
          },
          select: { id: true, amount: true },
        });
        const { lines, amount } = buildFeeLines(fees, dto.feeLines);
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
        if (request.status === 'RECORD_AND_RPT_VERIFIED') {
          this.certifications.assertTransition(
            request.status,
            'ORDER_OF_PAYMENT_ISSUED',
          );
          await this.requests.transition(tx, {
            requestId,
            actorId: principal.userAccountId,
            personnelId,
            actionPerformed: 'ORDER_OF_PAYMENT_ISSUED',
            from: request.status,
            to: 'ORDER_OF_PAYMENT_ISSUED',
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
      });
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException(
          'Order of payment number is already in use',
        );
      throw error;
    }
  }

  async verifyOfficialReceipt(
    principal: AuthenticatedPrincipal,
    paymentId: string,
    dto: VerifyOfficialReceiptDto,
  ) {
    const personnelId = this.requirePersonnel(principal);
    const verifiedAt = dto.paidAt ? new Date(dto.paidAt) : this.clock();
    const officialReceiptNo = normalizeReference(dto.officialReceiptNo);
    try {
      return await this.prisma.$transaction(async (tx) => {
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
        if (existing.status !== 'ORDER_ISSUED')
          throw new ConflictException(
            `Payment is ${existing.status}, not awaiting an official receipt`,
          );
        const payment = await tx.payment.update({
          where: { id: paymentId },
          data: {
            status: 'OR_VERIFIED',
            officialReceiptNo,
            verifiedById: personnelId,
            verifiedAt,
          },
          select: paymentSelect,
        });
        const request = await this.requests.findRequestForActor(
          existing.requestId,
          tx,
        );
        const outstanding = await tx.payment.count({
          where: { requestId: existing.requestId, status: 'ORDER_ISSUED' },
        });
        const snapshot = {
          paymentId,
          orderOfPaymentNo: existing.orderOfPaymentNo,
          officialReceiptNo,
          paymentMethod: dto.paymentMethod ?? null,
          amount: existing.amount.toFixed(2),
          verifiedAt: verifiedAt.toISOString(),
        };
        if (request.status === 'ORDER_OF_PAYMENT_ISSUED' && outstanding === 0) {
          this.certifications.assertTransition(
            request.status,
            'PAYMENT_VERIFIED',
          );
          await this.requests.transition(tx, {
            requestId: request.id,
            actorId: principal.userAccountId,
            personnelId,
            actionPerformed: 'OFFICIAL_RECEIPT_VERIFIED',
            from: request.status,
            to: 'PAYMENT_VERIFIED',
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
      });
    } catch (error) {
      if (isUniqueViolation(error))
        throw new ConflictException(
          'Official receipt number is already in use',
        );
      throw error;
    }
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

  private requirePersonnel(principal: AuthenticatedPrincipal): string {
    if (!principal.personnelId) throw new ForbiddenException();
    return principal.personnelId;
  }
}
