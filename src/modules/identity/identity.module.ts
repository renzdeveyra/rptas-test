import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';
import { PermissionsGuard } from './rbac/permissions.guard.js';
import { RbacMatrixService } from './rbac/rbac-matrix.service.js';

@Module({
  imports: [PrismaModule],
  controllers: [AuthController],
  providers: [AuthService, JwtAuthGuard, RbacMatrixService, PermissionsGuard],
  exports: [AuthService, JwtAuthGuard, RbacMatrixService, PermissionsGuard],
})
export class IdentityModule {}
