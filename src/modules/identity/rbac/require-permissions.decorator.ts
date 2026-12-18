import { Reflector } from '@nestjs/core';
import type { QcPermission } from './rbac.types.js';

export const RequiredPermissions = Reflector.createDecorator<QcPermission[]>();

export const RequirePermissions = (...permissions: QcPermission[]) =>
  RequiredPermissions(permissions);
