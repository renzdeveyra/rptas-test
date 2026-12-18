import { Type } from 'class-transformer';
import {
  IsEmail,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { RequestStatus } from '../../generated/prisma/enums.js';

export class PaginationQueryDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit: number = 20;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  offset: number = 0;
}

export class ListRequestsQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsEnum(RequestStatus)
  status?: RequestStatus;
}

export class ClearSpecialRoutingDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(1000)
  remarks!: string;
}

export class CreateDocumentUploadDto {
  @IsString()
  @Matches(/^[A-Z0-9_]{1,64}$/)
  documentType!: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(255)
  originalName!: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(512)
  storagePath!: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  mimeType?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(Number.MAX_SAFE_INTEGER)
  fileSizeBytes?: number;
}

/** Filing identity for one request; authority proof stays a request upload. */
export class RequestorDto {
  @IsString()
  @Matches(/\S/)
  @MaxLength(120)
  firstName!: string;

  @IsString()
  @Matches(/\S/)
  @MaxLength(120)
  lastName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(120)
  middleName?: string;

  @IsOptional()
  @IsString()
  @MaxLength(40)
  contactNumber?: string;

  @IsOptional()
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @IsOptional()
  @IsString()
  @MaxLength(500)
  address?: string;
}

export interface RequestorInput {
  firstName: string;
  lastName: string;
  middleName?: string;
  contactNumber?: string;
  email?: string;
  address?: string;
}
