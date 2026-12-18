import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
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

export class FeeLineDto {
  @IsUUID()
  feeId!: string;

  /** Service 2.1 derives the quantity from the filing; other services must send it. */
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  quantity?: number;
}

export class IssueOrderOfPaymentDto {
  @IsOptional()
  @IsString()
  @Matches(/^[A-Za-z0-9][A-Za-z0-9\-/ ]*$/)
  @MaxLength(64)
  orderOfPaymentNo?: string;

  @ValidateNested({ each: true })
  @Type(() => FeeLineDto)
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  feeLines!: FeeLineDto[];

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string;
}

export class VerifyOfficialReceiptDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(64)
  officialReceiptNo!: string;

  /** No column on `payment`; recorded in the audit snapshot only. */
  @IsOptional()
  @IsString()
  @MaxLength(64)
  paymentMethod?: string;

  @IsOptional()
  @IsISO8601()
  paidAt?: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000)
  remarks?: string;
}
