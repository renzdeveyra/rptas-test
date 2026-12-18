import { Type } from 'class-transformer';
import {
  IsBoolean,
  IsEnum,
  IsInt,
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
}

export class ReturnForComplianceDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(1000)
  deficiencyRemarks!: string;
}

export class ResubmitDto {
  @IsOptional()
  @IsBoolean()
  documentsComplete?: boolean;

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
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string;
}
