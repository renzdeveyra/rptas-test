import * as nest from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service.js';
import type { AuthenticatedPrincipal } from '../identity/identity.types.js';
import { RbacMatrixService } from '../identity/rbac/rbac-matrix.service.js';
import { isUniqueViolation } from '../payments/payments.service.js';
import { CLOCK_TOKEN, RequestsService } from '../requests/requests.service.js';
import { specialRoutingReasons } from '../requests/special-routing.js';
import type { CreateTransferDto } from './tax-declarations.dto.js';

export const currentTaxDeclarationWhere = { status: 'ACTIVE' } as const;

@nest.Injectable()
export class TaxDeclarationsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly requests: RequestsService,
    private readonly matrix: RbacMatrixService,
    @nest.Optional()
    @nest.Inject(CLOCK_TOKEN)
    private readonly clock: () => Date = () => new Date(),
  ) {}

  async fileTransfer(actor: AuthenticatedPrincipal, dto: CreateTransferDto) {
    const { roleCode, division, userAccountId, personnelId } = actor;
    const grants = this.matrix.getPermissionsForRole(roleCode);
    const assist = grants.has('request:intake_assist');
    if (!assist && !grants.has('request:create_own'))
      throw new nest.ForbiddenException();
    const { authority, capacity, channel, propertyId, sourceTdId } = dto;
    const subject = { propertyId, sourceTdId, capacity, channel };
    const { transferee: newOwner, rdReleasedAt, rdReleaseReference } = dto;
    if (capacity !== 'SELF' && !authority)
      throw new nest.BadRequestException('Filing authority required');
    const { companyName, firstName, lastName } = newOwner;
    if (!companyName && !(firstName && lastName))
      throw new nest.BadRequestException('Transferee name required');
    if (Boolean(rdReleasedAt) !== Boolean(rdReleaseReference?.trim()))
      throw new nest.BadRequestException('RD date and reference required');

    try {
      return await this.prisma.$transaction(async (tx) => {
        const property = { select: { lotAreaSqm: true, propertyType: true } };
        const source = await tx.taxDeclaration.findFirst({
          where: { id: sourceTdId, propertyId, ...currentTaxDeclarationWhere },
          select: { declaredArea: true, declaredOwnerId: true, property },
        });
        if (!source) throw new nest.NotFoundException('No matching current TD');
        const { lotAreaSqm, propertyType } = source.property;
        const landArea = propertyType === 'LAND' ? source.declaredArea : null;
        const reasons = specialRoutingReasons({
          ...dto.specialRouting,
          lotAreaSqm: lotAreaSqm ?? landArea,
        });
        const select = { id: true } as const;
        const owner = await tx.propertyOwner.create({ data: newOwner, select });
        const { id, trackingNumber, status } =
          await this.requests.createIntakeRequest(tx, {
            serviceCode: 'TRANSFER',
            requestor: dto.requestor,
            ...subject,
            ownerId: owner.id,
            submittedAt: this.clock(),
            specialRoutingReasons: reasons,
            citizenProfileId: assist ? null : actor.citizenProfileId,
            authority: authority
              ? {
                  uploadedById: userAccountId,
                  documentType: authority.documentType,
                  originalName:
                    authority.originalName ?? authority.documentType,
                  storagePath: authority.reference,
                  mimeType: authority.mimeType,
                }
              : undefined,
          });
        await tx.taxDeclarationRequest.create({
          data: {
            id,
            tctNumber: dto.tctNumber.trim(),
            ecarNumber: dto.ecarNumber.trim(),
            tctIssuedAt: new Date(dto.tctIssuedAt),
            deedDate: new Date(dto.deedDate),
            rdReleasedAt: rdReleasedAt ? new Date(rdReleasedAt) : null,
            rdReleaseReference: rdReleaseReference?.trim() ?? null,
          },
          select,
        });
        await this.requests.logEvent(tx, {
          requestId: id,
          actorId: userAccountId,
          personnelId,
          actionPerformed: 'TRANSFER_FILED',
          toStatus: status,
          formDataSnapshot: {
            roleCode,
            division,
            ...subject,
            transferorId: source.declaredOwnerId,
            transfereeId: owner.id,
            authorityDocumentType: authority?.documentType ?? null,
            specialRoutingReasons: reasons,
          },
        });
        return { id, trackingNumber, status, specialRoutingReasons: reasons };
      });
    } catch (error) {
      if (isUniqueViolation(error))
        throw new nest.ConflictException('Filing conflict');
      throw error;
    }
  }
}
