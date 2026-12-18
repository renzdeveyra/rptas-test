import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { AuthenticatedPrincipal } from '../identity.types.js';
import { RbacMatrixService } from './rbac-matrix.service.js';
import { RequiredPermissions } from './require-permissions.decorator.js';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly matrix: RbacMatrixService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndMerge(RequiredPermissions, [
      context.getClass(),
      context.getHandler(),
    ]);
    if (!required.length) return true;

    const { user } = context
      .switchToHttp()
      .getRequest<{ user?: AuthenticatedPrincipal }>();
    if (!user) throw new UnauthorizedException();
    if (!this.matrix.hasPermissions(user.roleCode, required))
      throw new ForbiddenException();
    return true;
  }
}
