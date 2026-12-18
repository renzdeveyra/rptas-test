import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
  IsISO8601,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import {
  FilingCapacity,
  SubmissionChannel,
} from '../../generated/prisma/enums.js';
import { RequestorDto } from '../requests/requests.dto.js';

export class SpecialRoutingFlagsDto {
  @IsOptional()
  @IsBoolean()
  legalDispute?: boolean;

  @IsOptional()
  @IsBoolean()
  courtOrder?: boolean;

  @IsOptional()
  @IsBoolean()
  overlappingClaim?: boolean;

  @IsOptional()
  @IsBoolean()
  bulkRequest?: boolean;
}

/** How a notice left the office; delivery is only claimed when a reference proves it. */
export enum NotificationChannel {
  PORTAL = 'PORTAL',
  EMAIL = 'EMAIL',
  SMS = 'SMS',
  IN_PERSON = 'IN_PERSON',
}

/** Request-scoped authority evidence for a representative or corporate filing. */
export class FilingAuthorityDto {
  /** `document_upload.document_type`, e.g. AUTHORIZATION_LETTER or SECRETARY_CERTIFICATE. */
  @IsString()
  @Matches(/^[A-Z0-9_]{1,64}$/)
  documentType!: string;

  /** `document_upload.storage_path` reference for the signed authority document. */
  @IsString()
  @Matches(/\S/)
  @MaxLength(512)
  reference!: string;

  @IsOptional()
  @IsString()
  @MaxLength(255)
  originalName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  mimeType?: string;
}

export class CreateCtcTdDto {
  @IsUUID()
  propertyId!: string;

  @IsUUID()
  sourceTdId!: string;

  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  copyCount!: number;

  @IsEnum(SubmissionChannel)
  channel!: SubmissionChannel;

  @IsOptional()
  @IsEnum(FilingCapacity)
  capacity: FilingCapacity = 'SELF';

  @ValidateNested()
  @Type(() => RequestorDto)
  requestor!: RequestorDto;

  @IsOptional()
  @ValidateNested()
  @Type(() => SpecialRoutingFlagsDto)
  specialRouting?: SpecialRoutingFlagsDto;

  /** Required when capacity is REPRESENTATIVE or CORPORATE_REPRESENTATIVE. */
  @IsOptional()
  @ValidateNested()
  @Type(() => FilingAuthorityDto)
  authority?: FilingAuthorityDto;
}

export class ReturnForComplianceDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(1000)
  deficiencyRemarks!: string;

  @IsOptional()
  @IsEnum(NotificationChannel)
  notificationChannel?: NotificationChannel;

  /** Proof the notice reached the applicant; absent means intent only. */
  @IsOptional()
  @IsString()
  @MaxLength(512)
  deliveryReference?: string;
}

export class ResubmitDto {
  /** Explicit completion status; a resubmission never implies complete documents. */
  @IsBoolean()
  documentsComplete!: boolean;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string;
}

export class DiscardDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(1000)
  remarks!: string;
}

export class VerifyRecordAndRptDto {
  /** The verifier must state the RPT outcome; an unpaid RPT is a 409. */
  @IsBoolean()
  rptPaymentVerified!: boolean;

  /** Official receipt or RPT evidence reference kept on the record and audit trail. */
  @IsString()
  @Matches(/\S/)
  @MaxLength(512)
  evidenceReference!: string;

  @IsOptional()
  @IsISO8601()
  verifiedAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string;
}

export class PrintCertificationDto {
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9\-/ ]*$/)
  @MaxLength(64)
  certificationNumber?: string;

  /** Metadata only: no binary handling in this slice. */
  @IsString()
  @Matches(/\S/)
  @MaxLength(512)
  storagePath!: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string;
}

export class PreApproveCertificationDto {
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string;
}

export class ReadyForReleaseDto {
  @IsOptional()
  @IsEnum(NotificationChannel)
  notificationChannel?: NotificationChannel;

  /** Proof the release notice reached the applicant; absent means intent only. */
  @IsOptional()
  @IsString()
  @MaxLength(512)
  deliveryReference?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string;
}

export class ReleaseCertificationDto {
  /** Recipient who signed the original TD; audit snapshot only (no column). */
  @IsOptional()
  @IsString()
  @MaxLength(120)
  receivedBy?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string;
}
