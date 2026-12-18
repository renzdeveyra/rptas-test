import {
  Body,
  Controller,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedPrincipal } from '../identity/identity.types.js';
import { CurrentUser } from '../identity/identity.types.js';
import { JwtAuthGuard } from '../identity/jwt-auth.guard.js';
import { PermissionsGuard } from '../identity/rbac/permissions.guard.js';
import { RequirePermissions } from '../identity/rbac/require-permissions.decorator.js';
import {
  CreateCtcTdDto,
  DiscardDto,
  PreApproveCertificationDto,
  PrintCertificationDto,
  ReadyForReleaseDto,
  ReleaseCertificationDto,
  ResubmitDto,
  ReturnForComplianceDto,
  VerifyRecordAndRptDto,
} from './certifications.dto.js';
import { CertificationsService } from './certifications.service.js';

@Controller('certifications')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class CertificationsController {
  constructor(private readonly certifications: CertificationsService) {}

  /** create_own OR intake_assist; the service enforces the disjunction. */
  @Post('ctc-td')
  @HttpCode(201)
  fileCtcTd(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Body() body: CreateCtcTdDto,
  ) {
    return this.certifications.fileCtcTd(principal, body);
  }

  @Post(':id/evaluate')
  @RequirePermissions('request:evaluate')
  @HttpCode(200)
  evaluate(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.certifications.evaluate(principal, id);
  }

  @Post(':id/return-for-compliance')
  @RequirePermissions('request:return_for_compliance')
  @HttpCode(200)
  returnForCompliance(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ReturnForComplianceDto,
  ) {
    return this.certifications.returnForCompliance(principal, id, body);
  }

  /** create_own (own request) OR intake_assist; the service enforces it. */
  @Post(':id/resubmit')
  @HttpCode(200)
  resubmit(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ResubmitDto,
  ) {
    return this.certifications.resubmit(principal, id, body);
  }

  @Post(':id/discard')
  @RequirePermissions('request:discard_non_compliance')
  @HttpCode(200)
  discard(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: DiscardDto,
  ) {
    return this.certifications.discard(principal, id, body);
  }

  @Post(':id/verify-record-and-rpt')
  @RequirePermissions('request:verify_rpt_payment')
  @HttpCode(200)
  verifyRecordAndRpt(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: VerifyRecordAndRptDto,
  ) {
    return this.certifications.verifyRecordAndRpt(principal, id, body);
  }

  @Post(':id/print')
  @RequirePermissions('cert:prepare_print')
  @HttpCode(200)
  print(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: PrintCertificationDto,
  ) {
    return this.certifications.print(principal, id, body);
  }

  @Post(':id/pre-approve')
  @RequirePermissions('cert:pre_approve')
  @HttpCode(200)
  preApprove(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: PreApproveCertificationDto,
  ) {
    return this.certifications.preApprove(principal, id, body);
  }

  @Post(':id/ready-for-release')
  @RequirePermissions('release:notify_applicant')
  @HttpCode(200)
  markReadyForRelease(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ReadyForReleaseDto,
  ) {
    return this.certifications.markReadyForRelease(principal, id, body);
  }

  @Post(':id/release')
  @RequirePermissions('release:handover_document')
  @HttpCode(200)
  release(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ReleaseCertificationDto,
  ) {
    return this.certifications.release(principal, id, body);
  }
}
