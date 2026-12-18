import { Module } from '@nestjs/common';
import { IdentityModule } from '../identity/identity.module.js';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { AuditLogService } from './audit-log.service.js';
import { RequestsController } from './requests.controller.js';
import { RequestsService } from './requests.service.js';

/**
 * Owns `service_request`, `requestor`, `document_upload` and `transaction_log`
 * writes. Public surface for other modules: `RequestsService` (status rules and
 * the audit writer included) plus the pure helpers in `working-days.ts` and
 * `special-routing.ts`.
 */
@Module({
  imports: [PrismaModule, IdentityModule],
  controllers: [RequestsController],
  providers: [AuditLogService, RequestsService],
  exports: [RequestsService],
})
export class RequestsModule {}
