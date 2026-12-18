import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import { IsString, MinLength, Matches } from 'class-validator';
import type * as Db from '../../generated/prisma/enums.js';

export interface AuthenticatedPrincipal {
  userAccountId: string;
  identifier: string;
  userType: Db.UserType;
  roleCode: Db.RoleCode;
  division: Db.Division | null;
  personnelId: string | null;
  citizenProfileId: string | null;
}

export class LoginDto {
  @Matches(/\S/)
  identifier!: string;

  @IsString()
  @MinLength(1)
  password!: string;
}

export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext) =>
    ctx.switchToHttp().getRequest<{ user: AuthenticatedPrincipal }>().user,
);
