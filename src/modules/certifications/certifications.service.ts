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
import type { Prisma } from '../../generated/prisma/client.js';
import type { RequestStatus } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedPrincipal } from '../identity/identity.types.js';
import { RbacMatrixService } from '../identity/rbac/rbac-matrix.service.js';
import type { QcPermission } from '../identity/rbac/rbac.types.js';
import {
  isUniqueViolation,
  PaymentsService,
} from '../payments/payments.service.js';
import {
  CLOCK_TOKEN,
  COMPLIANCE_STATUS,
  RequestsService,
  assertNotHeld,
  assertNotTerminal,
} from '../requests/requests.service.js';
import { specialRoutingReasons } from '../requests/special-routing.js';
import { hasDeadlineElapsed } from '../requests/working-days.js';
import {
  type CreateCtcTdDto,
  type DiscardDto,
  NotificationChannel,
  type PreApproveCertificationDto,
  type PrintCertificationDto,
  type ReadyForReleaseDto,
  type ReleaseCertificationDto,
  type ResubmitDto,
  type ReturnForComplianceDto,
  type VerifyRecordAndRptDto,
} from './certifications.dto.js';

/** Service 2.1 stages only; every other edge is a 409. */
export const ALLOWED_CERT_TRANSITIONS = {
  SUBMITTED: ['UNDER_EVALUATION'],
  HELD_FOR_SPECIAL_ROUTING: ['SUBMITTED'],
  UNDER_EVALUATION: ['RETURNED_FOR_COMPLIANCE', 'RECORD_AND_RPT_VERIFIED'],
  RETURNED_FOR_COMPLIANCE: ['UNDER_EVALUATION', 'DISCARDED_NON_COMPLIANCE'],
  RECORD_AND_RPT_VERIFIED: ['ORDER_OF_PAYMENT_ISSUED'],
  ORDER_OF_PAYMENT_ISSUED: ['PAYMENT_VERIFIED'],
  PAYMENT_VERIFIED: ['DOCUMENT_PRINTED'],
  DOCUMENT_PRINTED: ['PRE_APPROVED'],
  PRE_APPROVED: ['READY_FOR_RELEASE'],
  READY_FOR_RELEASE: ['RELEASED'],
} as const satisfies Partial<Record<RequestStatus, readonly RequestStatus[]>>;

export function canTransitionCertification(
  from: RequestStatus,
  to: RequestStatus,
): boolean {
  const allowed: readonly RequestStatus[] =
    ALLOWED_CERT_TRANSITIONS[from as keyof typeof ALLOWED_CERT_TRANSITIONS] ??
    [];
  return allowed.includes(to);
}

/**
 * Evaluation starts only from intake. RETURNED_FOR_COMPLIANCE also reaches
 * UNDER_EVALUATION, but only through resubmit, which enforces the deadline.
 */
export const EVALUATION_ENTRY_STATUSES: readonly RequestStatus[] = [
  'SUBMITTED',
];

/**
 * Nothing in the schema records that a compliance notice was served, and a
 * `complianceDueAt` written before this change started a period from a notice
 * that was never served. A stored deadline therefore cannot stand in for proof,
 * so no compliance period is started, ended, or enforced. Flip this when the
 * notice rule and the column that records service land.
 */
const NOTICE_SERVICE_RECORDED: boolean = false;

function hasVerifiedNotice(request: {
  complianceNotifiedAt: Date | null;
}): boolean {
  return NOTICE_SERVICE_RECORDED && request.complianceNotifiedAt !== null;
}

export function normalizeCertificationNumber(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toUpperCase();
}

export function generateCertificationNumber(at: Date): string {
  const stamp = at.toISOString().slice(0, 10).replaceAll('-', '');
  return `CTC-${stamp}-${randomUUID().slice(0, 8).toUpperCase()}`;
}

/** Authority is request-scoped (ADR-001); a self-filer needs no third-party proof. */
export function requiresFilingAuthority(capacity: string): boolean {
  return (
    capacity === 'REPRESENTATIVE' || capacity === 'CORPORATE_REPRESENTATIVE'
  );
}

export interface NotificationInput {
  notificationChannel?: NotificationChannel;
  deliveryReference?: string;
}

export interface NotificationIntent {
  channel: NotificationChannel;
  intendedAt: string;
  deliveryReference: string | null;
  deliveryVerified: boolean;
}

@Injectable()
export class CertificationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requests: RequestsService,
    private readonly matrix: RbacMatrixService,
    private readonly payments: PaymentsService,
    @Optional()
    @Inject(CLOCK_TOKEN)
    private readonly clock: () => Date = () => new Date(),
  ) {}

  assertTransition(from: RequestStatus, to: RequestStatus): void {
    if (!canTransitionCertification(from, to))
      throw new ConflictException(
        `Certification request cannot move from ${from} to ${to}`,
      );
  }

  async fileCtcTd(principal: AuthenticatedPrincipal, dto: CreateCtcTdDto) {
    const canAssist = this.has(principal, 'request:intake_assist');
    if (!canAssist && !this.has(principal, 'request:create_own'))
      throw new ForbiddenException();
    if (requiresFilingAuthority(dto.capacity) && !dto.authority)
      throw new BadRequestException(
        `Filing capacity ${dto.capacity} requires the representative authority document`,
      );

    const sourceTd = await this.prisma.taxDeclaration.findFirst({
      where: { id: dto.sourceTdId, propertyId: dto.propertyId },
      select: {
        id: true,
        tdNumber: true,
        status: true,
        property: { select: { ownerId: true, lotAreaSqm: true } },
      },
    });
    if (!sourceTd)
      throw new NotFoundException(
        'Source tax declaration does not match the property',
      );
    if (sourceTd.status !== 'ACTIVE')
      throw new ConflictException(
        `Source tax declaration is ${sourceTd.status}, not ACTIVE`,
      );

    const reasons = specialRoutingReasons({
      lotAreaSqm: sourceTd.property.lotAreaSqm,
      legalDispute: dto.specialRouting?.legalDispute,
      courtOrder: dto.specialRouting?.courtOrder,
      overlappingClaim: dto.specialRouting?.overlappingClaim,
      bulkRequest: dto.specialRouting?.bulkRequest,
    });
    const submittedAt = this.clock();

    return this.prisma.$transaction(async (tx) => {
      const request = await this.requests.createIntakeRequest(tx, {
        serviceCode: 'CTC_TD',
        requestor: dto.requestor,
        capacity: dto.capacity,
        channel: dto.channel,
        propertyId: dto.propertyId,
        sourceTdId: dto.sourceTdId,
        ownerId: sourceTd.property.ownerId,
        submittedAt,
        specialRoutingReasons: reasons,
        citizenProfileId: canAssist ? null : principal.citizenProfileId,
      });
      await tx.certificationRequest.create({
        data: { id: request.id, copyCount: dto.copyCount },
        select: { id: true },
      });
      if (dto.authority) {
        await tx.documentUpload.create({
          data: {
            requestId: request.id,
            uploadedById: principal.userAccountId,
            documentType: dto.authority.documentType,
            originalName:
              dto.authority.originalName ??
              dto.authority.reference.split('/').pop() ??
              dto.authority.documentType,
            storagePath: dto.authority.reference,
            mimeType: dto.authority.mimeType ?? null,
          },
          select: { id: true },
        });
      }
      await this.requests.logEvent(tx, {
        requestId: request.id,
        actorId: principal.userAccountId,
        personnelId: principal.personnelId,
        actionPerformed: 'CTC_TD_FILED',
        toStatus: request.status,
        remarks: reasons.length
          ? `Special routing: ${reasons.join(', ')}`
          : null,
        formDataSnapshot: {
          serviceCode: 'CTC_TD',
          copyCount: dto.copyCount,
          propertyId: dto.propertyId,
          sourceTdId: dto.sourceTdId,
          sourceTdNumber: sourceTd.tdNumber,
          capacity: dto.capacity,
          channel: dto.channel,
          authorityDocumentType: dto.authority?.documentType ?? null,
          specialRoutingReasons: reasons,
        },
      });
      return {
        id: request.id,
        trackingNumber: request.trackingNumber,
        status: request.status,
        copyCount: dto.copyCount,
        specialRoutingReasons: reasons,
      };
    });
  }

  async evaluate(principal: AuthenticatedPrincipal, id: string) {
    const personnelId = this.requirePersonnel(principal);
    const startedAt = this.clock();
    return this.prisma.$transaction(async (tx) => {
      const request = await this.requireCertification(tx, id);
      assertNotTerminal(request.status);
      assertNotHeld(request.status);
      if (!EVALUATION_ENTRY_STATUSES.includes(request.status))
        throw new ConflictException(
          `Evaluation starts from SUBMITTED, not ${request.status}; returned cases go through resubmit`,
        );
      await this.requests.transition(tx, {
        requestId: id,
        actorId: principal.userAccountId,
        personnelId,
        actionPerformed: 'EVALUATION_STARTED',
        from: request.status,
        to: 'UNDER_EVALUATION',
        formDataSnapshot: { startedAt: startedAt.toISOString() },
      });
      return { id, status: 'UNDER_EVALUATION' as RequestStatus };
    });
  }

  async returnForCompliance(
    principal: AuthenticatedPrincipal,
    id: string,
    dto: ReturnForComplianceDto,
  ) {
    const personnelId = this.requirePersonnel(principal);
    const recordedAt = this.clock();
    const notification = this.notificationIntent(dto, recordedAt);
    return this.prisma.$transaction(async (tx) => {
      const request = await this.requireCertification(tx, id);
      assertNotTerminal(request.status);
      assertNotHeld(request.status);
      this.assertTransition(request.status, COMPLIANCE_STATUS);
      await this.requests.transition(tx, {
        requestId: id,
        actorId: principal.userAccountId,
        personnelId,
        actionPerformed: 'RETURNED_FOR_COMPLIANCE',
        from: request.status,
        to: COMPLIANCE_STATUS,
        remarks: dto.deficiencyRemarks,
        formDataSnapshot: {
          deficiencyRemarks: dto.deficiencyRemarks,
          complianceNotifiedAt: null,
          complianceDueAt: null,
          notification,
        },
        data: { deficiencyRemarks: dto.deficiencyRemarks },
      });
      return {
        id,
        status: COMPLIANCE_STATUS,
        complianceNotifiedAt: null,
        complianceDueAt: null,
        notificationChannel: notification.channel,
        deliveryVerified: notification.deliveryVerified,
      };
    });
  }

  async resubmit(
    principal: AuthenticatedPrincipal,
    id: string,
    dto: ResubmitDto,
  ) {
    const canAssist = this.has(principal, 'request:intake_assist');
    if (!canAssist) {
      if (!this.has(principal, 'request:create_own'))
        throw new ForbiddenException();
      await this.requests.findOwnRequest(principal, id);
    }
    const completedAt = this.clock();
    return this.prisma.$transaction(async (tx) => {
      const request = await this.requireCertification(tx, id);
      assertNotTerminal(request.status);
      assertNotHeld(request.status);
      if (request.status !== COMPLIANCE_STATUS)
        throw new ConflictException(
          `Request is ${request.status}, not returned for compliance`,
        );
      // The stored deadline is carried into the audit snapshot as history, but
      // it cannot end a period that no served notice ever started.
      const dueAt = request.complianceDueAt;
      this.assertTransition(request.status, 'UNDER_EVALUATION');
      await this.requests.transition(tx, {
        requestId: id,
        actorId: principal.userAccountId,
        personnelId: principal.personnelId,
        actionPerformed: 'RESUBMITTED',
        from: request.status,
        to: 'UNDER_EVALUATION',
        remarks: dto.remarks ?? null,
        formDataSnapshot: {
          documentsComplete: dto.documentsComplete,
          submittedAt: request.submittedAt.toISOString(),
          complianceDueAt: dueAt?.toISOString() ?? null,
        },
        data: dto.documentsComplete
          ? { documentsCompletedAt: completedAt }
          : {},
      });
      return {
        id,
        status: 'UNDER_EVALUATION' as RequestStatus,
        submittedAt: request.submittedAt,
        documentsCompletedAt: dto.documentsComplete
          ? completedAt
          : request.documentsCompletedAt,
      };
    });
  }

  async discard(
    principal: AuthenticatedPrincipal,
    id: string,
    dto: DiscardDto,
  ) {
    const personnelId = this.requirePersonnel(principal);
    const discardedAt = this.clock();
    return this.prisma.$transaction(async (tx) => {
      const request = await this.requireCertification(tx, id);
      if (request.status !== COMPLIANCE_STATUS)
        throw new ConflictException(
          `Request is ${request.status}, not returned for compliance`,
        );
      if (!hasVerifiedNotice(request))
        throw new ConflictException(
          'Non-compliance discard is paused for Service 2.1 until a served compliance notice is recorded',
        );
      const dueAt = request.complianceDueAt;
      if (!dueAt)
        throw new ConflictException('Compliance deadline is not recorded');
      if (!hasDeadlineElapsed(dueAt, discardedAt))
        throw new ConflictException(
          'The 15-working-day compliance period has not elapsed',
        );
      this.assertTransition(request.status, 'DISCARDED_NON_COMPLIANCE');
      await this.requests.transition(tx, {
        requestId: id,
        actorId: principal.userAccountId,
        personnelId,
        actionPerformed: 'DISCARDED_NON_COMPLIANCE',
        from: request.status,
        to: 'DISCARDED_NON_COMPLIANCE',
        remarks: dto.remarks,
        formDataSnapshot: {
          deficiencyRemarks: request.deficiencyRemarks,
          complianceNotifiedAt:
            request.complianceNotifiedAt?.toISOString() ?? null,
          complianceDueAt: dueAt.toISOString(),
          discardedAt: discardedAt.toISOString(),
        },
      });
      return {
        id,
        status: 'DISCARDED_NON_COMPLIANCE' as RequestStatus,
        discardedAt,
      };
    });
  }

  async verifyRecordAndRpt(
    principal: AuthenticatedPrincipal,
    id: string,
    dto: VerifyRecordAndRptDto,
  ) {
    const personnelId = this.requirePersonnel(principal);
    const verifiedAt = dto.verifiedAt ? new Date(dto.verifiedAt) : this.clock();
    return this.prisma.$transaction(async (tx) => {
      const request = await this.requireCertification(tx, id);
      assertNotTerminal(request.status);
      assertNotHeld(request.status);
      if (!dto.rptPaymentVerified)
        throw new ConflictException(
          'RPT payment is not verified for this request',
        );
      this.assertTransition(request.status, 'RECORD_AND_RPT_VERIFIED');
      const sourceTd = await tx.taxDeclaration.findFirst({
        where: { id: request.sourceTdId, propertyId: request.propertyId },
        select: { id: true, tdNumber: true, status: true },
      });
      if (!sourceTd)
        throw new NotFoundException('Source tax declaration not found');
      if (sourceTd.status !== 'ACTIVE')
        throw new ConflictException(
          `Source tax declaration is ${sourceTd.status}, not ACTIVE`,
        );
      await this.requests.transition(tx, {
        requestId: id,
        actorId: principal.userAccountId,
        personnelId,
        actionPerformed: 'RECORD_AND_RPT_VERIFIED',
        from: request.status,
        to: 'RECORD_AND_RPT_VERIFIED',
        remarks: dto.remarks ?? null,
        formDataSnapshot: {
          sourceTdId: sourceTd.id,
          sourceTdNumber: sourceTd.tdNumber,
          rptPaymentVerified: true,
          rptEvidenceReference: dto.evidenceReference,
          rptVerifiedById: personnelId,
          verifiedAt: verifiedAt.toISOString(),
        },
        data: {
          rptPaymentVerified: true,
          rptVerifiedAt: verifiedAt,
          rptVerifiedById: personnelId,
        },
      });
      return {
        id,
        status: 'RECORD_AND_RPT_VERIFIED' as RequestStatus,
        rptPaymentVerified: true,
        rptVerifiedAt: verifiedAt,
      };
    });
  }

  /** Print gate: an official receipt must be verified and nothing outstanding. */
  async print(
    principal: AuthenticatedPrincipal,
    id: string,
    dto: PrintCertificationDto,
  ) {
    const personnelId = this.requirePersonnel(principal);
    const printedAt = this.clock();
    const certificationNumber = dto.certificationNumber
      ? normalizeCertificationNumber(dto.certificationNumber)
      : generateCertificationNumber(printedAt);
    return this.prisma.$transaction(async (tx) => {
      const request = await this.requireCertification(tx, id);
      assertNotTerminal(request.status);
      assertNotHeld(request.status);
      this.assertTransition(request.status, 'DOCUMENT_PRINTED');
      await this.payments.assertRequiredFeeSettledInTx(tx, id);
      const printed = await tx.certificationRecord.findFirst({
        where: { requestId: id },
        select: { id: true },
      });
      if (printed)
        throw new ConflictException('Certification is already printed');
      // Claim the status first so a concurrent print loses before any record exists.
      await this.requests.claimTransition(tx, {
        requestId: id,
        from: request.status,
        to: 'DOCUMENT_PRINTED',
      });
      let record: { id: string };
      try {
        record = await tx.certificationRecord.create({
          data: { requestId: id, certificationNumber, printedAt },
          select: { id: true },
        });
      } catch (error) {
        if (isUniqueViolation(error))
          throw new ConflictException('Certification is already printed');
        throw error;
      }
      const output = await tx.documentOutput.create({
        data: {
          requestId: id,
          documentType: 'CTC_TD',
          storagePath: dto.storagePath,
          certificationRecordId: record.id,
        },
        select: { id: true },
      });
      await this.requests.logEvent(tx, {
        requestId: id,
        actorId: principal.userAccountId,
        personnelId,
        actionPerformed: 'CERTIFICATION_PRINTED',
        fromStatus: request.status,
        toStatus: 'DOCUMENT_PRINTED',
        remarks: dto.remarks ?? null,
        formDataSnapshot: {
          certificationNumber,
          printedAt: printedAt.toISOString(),
          documentOutputId: output.id,
          storagePath: dto.storagePath,
        },
      });
      return {
        id,
        status: 'DOCUMENT_PRINTED' as RequestStatus,
        certificationNumber,
        printedAt,
        documentOutputId: output.id,
      };
    });
  }

  async preApprove(
    principal: AuthenticatedPrincipal,
    id: string,
    dto: PreApproveCertificationDto,
  ) {
    const personnelId = this.requirePersonnel(principal);
    const preApprovedAt = this.clock();
    return this.prisma.$transaction(async (tx) => {
      const request = await this.requireCertification(tx, id);
      assertNotTerminal(request.status);
      assertNotHeld(request.status);
      this.assertTransition(request.status, 'PRE_APPROVED');
      const record = await tx.certificationRecord.findFirst({
        where: { requestId: id },
        select: { id: true, preApprovedAt: true },
      });
      if (!record)
        throw new ConflictException('Certification has not been printed');
      if (record.preApprovedAt)
        throw new ConflictException('Certification is already pre-approved');
      await tx.certificationRecord.update({
        where: { requestId: id },
        data: { preApprovedById: personnelId, preApprovedAt },
        select: { id: true },
      });
      await this.requests.transition(tx, {
        requestId: id,
        actorId: principal.userAccountId,
        personnelId,
        actionPerformed: 'CERTIFICATION_PRE_APPROVED',
        from: request.status,
        to: 'PRE_APPROVED',
        remarks: dto.remarks ?? null,
        formDataSnapshot: {
          certificationRecordId: record.id,
          preApprovedAt: preApprovedAt.toISOString(),
        },
      });
      return {
        id,
        status: 'PRE_APPROVED' as RequestStatus,
        preApprovedAt,
      };
    });
  }

  async markReadyForRelease(
    principal: AuthenticatedPrincipal,
    id: string,
    dto: ReadyForReleaseDto,
  ) {
    const notifiedAt = this.clock();
    const notification = this.notificationIntent(dto, notifiedAt);
    return this.prisma.$transaction(async (tx) => {
      const request = await this.requireCertification(tx, id);
      assertNotTerminal(request.status);
      assertNotHeld(request.status);
      this.assertTransition(request.status, 'READY_FOR_RELEASE');
      await this.requests.transition(tx, {
        requestId: id,
        actorId: principal.userAccountId,
        personnelId: principal.personnelId,
        actionPerformed: 'APPLICANT_NOTIFIED',
        from: request.status,
        to: 'READY_FOR_RELEASE',
        remarks: dto.remarks ?? null,
        formDataSnapshot: {
          notifiedAt: notifiedAt.toISOString(),
          notification,
        },
      });
      return {
        id,
        status: 'READY_FOR_RELEASE' as RequestStatus,
        notifiedAt,
        notificationChannel: notification.channel,
        deliveryVerified: notification.deliveryVerified,
      };
    });
  }

  async release(
    principal: AuthenticatedPrincipal,
    id: string,
    dto: ReleaseCertificationDto,
  ) {
    const personnelId = this.requirePersonnel(principal);
    const releasedAt = this.clock();
    return this.prisma.$transaction(async (tx) => {
      const request = await this.requireCertification(tx, id);
      assertNotTerminal(request.status);
      assertNotHeld(request.status);
      this.assertTransition(request.status, 'RELEASED');
      await this.payments.assertRequiredFeeSettledInTx(tx, id);
      const output = await tx.documentOutput.findFirst({
        where: { requestId: id, documentType: 'CTC_TD' },
        select: { id: true, releasedAt: true },
      });
      if (!output)
        throw new ConflictException('No document output is recorded');
      if (output.releasedAt)
        throw new ConflictException('Document output is already released');
      await tx.documentOutput.update({
        where: { id: output.id },
        data: { releasedAt },
        select: { id: true },
      });
      await this.requests.transition(tx, {
        requestId: id,
        actorId: principal.userAccountId,
        personnelId,
        actionPerformed: 'DOCUMENT_RELEASED',
        from: request.status,
        to: 'RELEASED',
        remarks: dto.remarks ?? null,
        formDataSnapshot: {
          documentOutputId: output.id,
          releasedAt: releasedAt.toISOString(),
          receivedBy: dto.receivedBy ?? null,
        },
      });
      return { id, status: 'RELEASED' as RequestStatus, releasedAt };
    });
  }

  /** Certification endpoints only serve Service 2.1; other subtypes are rejected. */
  private async requireCertification(
    tx: Prisma.TransactionClient,
    requestId: string,
  ) {
    const request = await this.requests.findRequestForActor(requestId, tx);
    const certification = await tx.certificationRequest.findFirst({
      where: { id: requestId },
      select: { copyCount: true },
    });
    if (!certification)
      throw new BadRequestException(
        'Request is not a Certification request (Service 2.1)',
      );
    return request;
  }

  /** Intent is recorded always; delivery is only claimed with a reference. */
  private notificationIntent(
    dto: NotificationInput,
    intendedAt: Date,
  ): NotificationIntent {
    const deliveryReference = dto.deliveryReference ?? null;
    return {
      channel: dto.notificationChannel ?? NotificationChannel.PORTAL,
      intendedAt: intendedAt.toISOString(),
      deliveryReference,
      deliveryVerified: deliveryReference !== null,
    };
  }

  private has(
    principal: AuthenticatedPrincipal,
    permission: QcPermission,
  ): boolean {
    return this.matrix.hasPermissions(principal.roleCode, [permission]);
  }

  private requirePersonnel(principal: AuthenticatedPrincipal): string {
    if (!principal.personnelId) throw new ForbiddenException();
    return principal.personnelId;
  }
}
