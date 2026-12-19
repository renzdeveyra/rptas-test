import { applyDecorators } from '@nestjs/common';
import { Type } from 'class-transformer';
import * as v from 'class-validator';
import * as Db from '../../generated/prisma/enums.js';
import * as Intake from '../certifications/certifications.dto.js';
import { RequestorDto } from '../requests/requests.dto.js';

const TextField = (max: number) =>
  applyDecorators(v.Matches(/\S/), v.MaxLength(max));
const CalendarDate = applyDecorators(
  v.Matches(/^\d{4}-\d{2}-\d{2}$/),
  v.IsISO8601({ strict: true }),
);
const Nested = (type: () => new () => object) =>
  applyDecorators(v.IsObject(), v.ValidateNested(), Type(type));

class TransfereeDto {
  @TextField(64) ownerType!: string;
  @TextField(64) tin!: string;
  @v.IsOptional() @TextField(120) firstName?: string;
  @v.IsOptional() @TextField(120) middleName?: string;
  @v.IsOptional() @TextField(120) lastName?: string;
  @v.IsOptional() @TextField(255) companyName?: string;
}

export class CreateTransferDto {
  @v.IsUUID() propertyId!: string;
  @v.IsUUID() sourceTdId!: string;
  @v.IsEnum(Db.SubmissionChannel) channel!: Db.SubmissionChannel;
  @v.IsEnum(Db.FilingCapacity) capacity!: Db.FilingCapacity;

  @Nested(() => RequestorDto) requestor!: RequestorDto;
  @Nested(() => TransfereeDto) transferee!: TransfereeDto;
  @v.IsOptional()
  @Nested(() => Intake.FilingAuthorityDto)
  authority?: Intake.FilingAuthorityDto;
  @v.IsOptional()
  @Nested(() => Intake.SpecialRoutingFlagsDto)
  specialRouting?: Intake.SpecialRoutingFlagsDto;

  @TextField(128) tctNumber!: string;
  @TextField(128) ecarNumber!: string;
  @CalendarDate tctIssuedAt!: string;
  @CalendarDate deedDate!: string;
  @v.IsOptional() @CalendarDate rdReleasedAt?: string;
  @v.IsOptional() @TextField(512) rdReleaseReference?: string;
}
