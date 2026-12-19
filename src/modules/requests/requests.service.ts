import {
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
  FilingCapacity,
  RequestStatus,
  ServiceCode,
  SubmissionChannel,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedPrincipal } from '../identity/identity.types.js';
import { RbacMatrixService } from '../identity/rbac/rbac-matrix.service.js';
import type { QcPermission } from '../identity/rbac/rbac.types.js';
import { AuditLogService, type AuditEntry } from './audit-log.service.js';
import type {
  ClearSpecialRoutingDto,
  CreateDocumentUploadDto,
  ListRequestsQueryDto,
  PaginationQueryDto,
  RequestorInput,
} from './requests.dto.js';

/** DI token for the injectable clock; deterministic tests supply a fixed value. */
export const CLOCK_TOKEN = 'RPTAS_CLOCK';

export const HELD_STATUS: RequestStatus = 'HELD_FOR_SPECIAL_ROUTING';

/** A discarded or released request accepts no further mutation. */
export const TERMINAL_STATUSES: readonly RequestStatus[] = [
  'DISCARDED_NON_COMPLIANCE',
  'RELEASED',
  'FORWARDED_FOR_MAILING',
];

/** A request may only be charged after the record and RPT gate has passed. */
export const PAYABLE_STATUSES: readonly RequestStatus[] = [
  'AWAITING_PAYMENT',
  'RECORD_AND_RPT_VERIFIED',
  'ORDER_OF_PAYMENT_ISSUED',
];

export const COMPLIANCE_STATUS: RequestStatus = 'RETURNED_FOR_COMPLIANCE';

export function isTerminalStatus(status: RequestStatus): boolean {
  return TERMINAL_STATUSES.includes(status);
}

export function isHeldStatus(status: RequestStatus): boolean {
  return status === HELD_STATUS;
}

export function assertNotTerminal(status: RequestStatus): void {
  if (isTerminalStatus(status))
    throw new ConflictException(
      `Request is ${status} and accepts no further changes`,
    );
}

export function assertNotHeld(status: RequestStatus): void {
  if (isHeldStatus(status))
    throw new ConflictException(
      'Request is held for special routing and must be cleared first',
    );
}

export function assertPayable(status: RequestStatus): void {
  if (!PAYABLE_STATUSES.includes(status))
    throw new ConflictException(`Request is ${status}, not payable`);
}

export const requestSummarySelect = {
  id: true,
  trackingNumber: true,
  status: true,
  capacity: true,
  channel: true,
  submittedAt: true,
  documentsCompletedAt: true,
  specialRoutingReason: true,
  specialRoutingClearedAt: true,
  complianceNotifiedAt: true,
  complianceDueAt: true,
  createdAt: true,
  updatedAt: true,
  serviceType: { select: { code: true } },
} satisfies Prisma.ServiceRequestSelect;

export const requestDetailSelect = {
  ...requestSummarySelect,
  sourceTdId: true,
  propertyId: true,
  deficiencyRemarks: true,
  rptPaymentVerified: true,
  rptVerifiedAt: true,
  requestor: {
    select: {
      firstName: true,
      lastName: true,
      middleName: true,
      contactNumber: true,
      email: true,
      address: true,
    },
  },
  property: {
    select: {
      pin: true,
      barangay: true,
      district: true,
      city: true,
      lotAreaSqm: true,
    },
  },
  documentUploads: {
    select: {
      id: true,
      documentType: true,
      originalName: true,
      mimeType: true,
      fileSizeBytes: true,
      uploadedAt: true,
    },
    orderBy: { uploadedAt: 'desc' },
  },
} satisfies Prisma.ServiceRequestSelect;

const documentUploadSelect = {
  id: true,
  requestId: true,
  documentType: true,
  originalName: true,
  storagePath: true,
  mimeType: true,
  fileSizeBytes: true,
  uploadedAt: true,
} satisfies Prisma.DocumentUploadSelect;

export type RequestDetailRow = Prisma.ServiceRequestGetPayload<{
  select: typeof requestDetailSelect;
}>;

/** Decimal and BigInt columns leave as strings so clients never see raw internals. */
export function toRequestDetailDto(request: RequestDetailRow) {
  return {
    ...request,
    property: {
      ...request.property,
      lotAreaSqm: request.property.lotAreaSqm?.toFixed(2) ?? null,
    },
    documentUploads: request.documentUploads.map((upload) => ({
      ...upload,
      fileSizeBytes: upload.fileSizeBytes?.toString(10) ?? null,
    })),
  };
}

export interface IntakeRequestInput {
  serviceCode: ServiceCode;
  requestor: RequestorInput;
  capacity: FilingCapacity;
  channel: SubmissionChannel;
  propertyId: string;
  sourceTdId: string;
  ownerId: string;
  submittedAt: Date;
  specialRoutingReasons: readonly string[];
  authority?: Omit<CreateDocumentUploadDto, 'fileSizeBytes'> & {
    uploadedById: string;
  };
  citizenProfileId: string | null;
}

export interface TransitionInput {
  requestId: string;
  actorId: string;
  personnelId?: string | null;
  actionPerformed: string;
  from: RequestStatus;
  to: RequestStatus;
  remarks?: string | null;
  formDataSnapshot?: Record<string, unknown>;
  data?: Prisma.ServiceRequestUncheckedUpdateManyInput;
}

export function buildTrackingNumber(
  serviceCode: ServiceCode,
  at: Date,
): string {
  const stamp = at.toISOString().slice(0, 10).replaceAll('-', '');
  return `QC-${serviceCode.replaceAll('_', '-')}-${stamp}-${randomUUID()
    .slice(0, 8)
    .toUpperCase()}`;
}

function ownScope(userAccountId: string): Prisma.ServiceRequestWhereInput {
  return { requestor: { citizenProfile: { userAccountId } } };
}

@Injectable()
export class RequestsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditLogService,
    private readonly matrix: RbacMatrixService,
    @Optional()
    @Inject(CLOCK_TOKEN)
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async list(principal: AuthenticatedPrincipal, query: ListRequestsQueryDto) {
    const scope = this.readScope(principal);
    if (!scope) throw new ForbiddenException();
    const where: Prisma.ServiceRequestWhereInput = query.status
      ? { ...scope, status: query.status }
      : { ...scope };
    const [items, total] = await Promise.all([
      this.prisma.serviceRequest.findMany({
        where,
        select: requestSummarySelect,
        orderBy: { submittedAt: 'desc' },
        take: query.limit,
        skip: query.offset,
      }),
      this.prisma.serviceRequest.count({ where }),
    ]);
    return { items, total, limit: query.limit, offset: query.offset };
  }

  async detail(principal: AuthenticatedPrincipal, id: string) {
    return toRequestDetailDto(await this.findRequestForRead(principal, id));
  }

  /** Read scope: read_all, an extra granted permission, or strictly filer-own. */
  async findRequestForRead(
    principal: AuthenticatedPrincipal,
    id: string,
    extraPermission?: QcPermission,
  ) {
    const scope = this.readScope(principal, extraPermission);
    if (!scope) throw new ForbiddenException();
    const request = await this.prisma.serviceRequest.findFirst({
      where: { id, ...scope },
      select: requestDetailSelect,
    });
    if (!request) throw new NotFoundException();
    return request;
  }

  async findOwnRequest(principal: AuthenticatedPrincipal, id: string) {
    const request = await this.prisma.serviceRequest.findFirst({
      where: { id, ...ownScope(principal.userAccountId) },
      select: requestSummarySelect,
    });
    if (!request) throw new NotFoundException();
    return request;
  }

  /** Internal read for case workers; callers enforce their own permission gate. */
  async findRequestForActor(id: string, tx?: Prisma.TransactionClient) {
    const client: Prisma.TransactionClient = tx ?? this.prisma;
    const request = await client.serviceRequest.findFirst({
      where: { id },
      select: {
        id: true,
        status: true,
        serviceTypeId: true,
        serviceType: { select: { code: true } },
        propertyId: true,
        sourceTdId: true,
        submittedAt: true,
        documentsCompletedAt: true,
        deficiencyRemarks: true,
        complianceNotifiedAt: true,
        complianceDueAt: true,
      },
    });
    if (!request) throw new NotFoundException();
    return request;
  }

  async listLogs(id: string, query: PaginationQueryDto) {
    const exists = await this.prisma.serviceRequest.findFirst({
      where: { id },
      select: { id: true },
    });
    if (!exists) throw new NotFoundException();
    return this.audit.listForRequest(id, query.limit, query.offset);
  }

  async addDocument(
    principal: AuthenticatedPrincipal,
    id: string,
    dto: CreateDocumentUploadDto,
  ) {
    const scope = this.writeScope(principal, [
      'request:intake_assist',
      'request:evaluate',
    ]);
    if (!scope) throw new ForbiddenException();
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.serviceRequest.findFirst({
        where: { id, ...scope },
        select: { id: true, status: true },
      });
      if (!request) throw new NotFoundException();
      assertNotTerminal(request.status);
      // Re-check under the row lock so a concurrent disposition cannot be overwritten.
      const { count } = await tx.serviceRequest.updateMany({
        where: { id, status: request.status },
        data: { status: request.status },
      });
      if (count !== 1)
        throw new ConflictException(
          'Request changed while the document was being recorded',
        );
      const upload = await tx.documentUpload.create({
        data: {
          requestId: id,
          uploadedById: principal.userAccountId,
          documentType: dto.documentType,
          originalName: dto.originalName,
          storagePath: dto.storagePath,
          mimeType: dto.mimeType ?? null,
          fileSizeBytes:
            dto.fileSizeBytes === undefined ? null : BigInt(dto.fileSizeBytes),
        },
        select: documentUploadSelect,
      });
      await this.logEvent(tx, {
        requestId: id,
        actorId: principal.userAccountId,
        personnelId: principal.personnelId,
        actionPerformed: 'DOCUMENT_UPLOADED',
        toStatus: request.status,
        formDataSnapshot: {
          documentUploadId: upload.id,
          documentType: dto.documentType,
          originalName: dto.originalName,
          mimeType: dto.mimeType ?? null,
          fileSizeBytes: upload.fileSizeBytes?.toString(10) ?? null,
        },
      });
      return upload;
    });
  }

  async clearSpecialRouting(
    principal: AuthenticatedPrincipal,
    id: string,
    dto: ClearSpecialRoutingDto,
  ) {
    const personnelId = principal.personnelId;
    if (!personnelId) throw new ForbiddenException();
    return this.prisma.$transaction(async (tx) => {
      const request = await tx.serviceRequest.findFirst({
        where: { id },
        select: { id: true, status: true, specialRoutingReason: true },
      });
      if (!request) throw new NotFoundException();
      if (request.status !== HELD_STATUS)
        throw new ConflictException(
          `Request is ${request.status}, not held for special routing`,
        );
      const clearedAt = this.clock();
      await this.transition(tx, {
        requestId: id,
        actorId: principal.userAccountId,
        personnelId,
        actionPerformed: 'SPECIAL_ROUTING_CLEARED',
        from: HELD_STATUS,
        to: 'SUBMITTED',
        remarks: dto.remarks,
        formDataSnapshot: {
          specialRoutingReason: request.specialRoutingReason,
          clearedAt: clearedAt.toISOString(),
        },
        data: {
          specialRoutingClearedAt: clearedAt,
          specialRoutingClearedById: personnelId,
        },
      });
      return {
        id,
        status: 'SUBMITTED' as RequestStatus,
        specialRoutingClearedAt: clearedAt,
      };
    });
  }

  /** Status claim without an audit row; the caller logs once dependent rows exist. */
  async claimTransition(
    tx: Prisma.TransactionClient,
    input: Pick<TransitionInput, 'requestId' | 'from' | 'to' | 'data'>,
  ): Promise<void> {
    const { count } = await tx.serviceRequest.updateMany({
      where: { id: input.requestId, status: input.from },
      data: { ...input.data, status: input.to },
    });
    if (count === 0)
      throw new ConflictException(`Request is no longer ${input.from}`);
  }

  /** Status change and audit row share the caller's transaction. */
  async transition(
    tx: Prisma.TransactionClient,
    input: TransitionInput,
  ): Promise<void> {
    await this.claimTransition(tx, input);
    await this.logEvent(tx, {
      requestId: input.requestId,
      actorId: input.actorId,
      personnelId: input.personnelId ?? null,
      actionPerformed: input.actionPerformed,
      fromStatus: input.from,
      toStatus: input.to,
      remarks: input.remarks ?? null,
      formDataSnapshot: input.formDataSnapshot,
    });
  }

  async logEvent(
    tx: Prisma.TransactionClient,
    entry: AuditEntry,
  ): Promise<void> {
    await this.audit.append(tx, entry);
  }

  /**
   * Each filing gets its own Requestor row: representative authority is
   * request-scoped (ADR-001), so no shared person record is mutated.
   */
  async createIntakeRequest(
    tx: Prisma.TransactionClient,
    input: IntakeRequestInput,
  ) {
    const serviceType = await tx.serviceType.findUnique({
      where: { code: input.serviceCode },
      select: { id: true },
    });
    if (!serviceType)
      throw new ConflictException(
        `Service ${input.serviceCode} is not configured`,
      );
    const requestor = await tx.requestor.create({
      data: {
        citizenProfileId: input.citizenProfileId,
        firstName: input.requestor.firstName.trim(),
        lastName: input.requestor.lastName.trim(),
        middleName: input.requestor.middleName ?? null,
        contactNumber: input.requestor.contactNumber ?? null,
        email: input.requestor.email ?? null,
        address: input.requestor.address ?? null,
      },
      select: { id: true },
    });
    const held = input.specialRoutingReasons.length > 0;
    return tx.serviceRequest.create({
      data: {
        trackingNumber: buildTrackingNumber(
          input.serviceCode,
          input.submittedAt,
        ),
        serviceTypeId: serviceType.id,
        requestorId: requestor.id,
        ownerId: input.ownerId,
        sourceTdId: input.sourceTdId,
        propertyId: input.propertyId,
        capacity: input.capacity,
        channel: input.channel,
        status: held ? HELD_STATUS : 'SUBMITTED',
        specialRoutingReason: held
          ? input.specialRoutingReasons.join(',')
          : null,
        submittedAt: input.submittedAt,
        ...(input.authority && {
          documentUploads: { create: input.authority },
        }),
      },
      select: {
        id: true,
        trackingNumber: true,
        status: true,
        submittedAt: true,
      },
    });
  }

  private can(
    principal: AuthenticatedPrincipal,
    permission: QcPermission,
  ): boolean {
    return this.matrix.hasPermissions(principal.roleCode, [permission]);
  }

  private readScope(
    principal: AuthenticatedPrincipal,
    extraPermission?: QcPermission,
  ): Prisma.ServiceRequestWhereInput | null {
    if (this.can(principal, 'request:read_all')) return {};
    if (extraPermission && this.can(principal, extraPermission)) return {};
    if (this.can(principal, 'request:read_own'))
      return ownScope(principal.userAccountId);
    return null;
  }

  private writeScope(
    principal: AuthenticatedPrincipal,
    permissions: readonly QcPermission[],
  ): Prisma.ServiceRequestWhereInput | null {
    if (permissions.some((permission) => this.can(principal, permission)))
      return {};
    if (this.can(principal, 'request:read_own'))
      return ownScope(principal.userAccountId);
    return null;
  }
}
