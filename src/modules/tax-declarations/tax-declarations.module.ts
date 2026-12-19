import { Module } from '@nestjs/common';
import { PrismaModule } from '../../prisma/prisma.module.js';
import { IdentityModule } from '../identity/identity.module.js';
import { PaymentsModule } from '../payments/payments.module.js';
import { RequestsModule } from '../requests/requests.module.js';
import { TaxDeclarationsController } from './tax-declarations.controller.js';
import { TaxDeclarationsService } from './tax-declarations.service.js';

@Module({
  imports: [PrismaModule, IdentityModule, RequestsModule, PaymentsModule],
  controllers: [TaxDeclarationsController],
  providers: [TaxDeclarationsService],
  exports: [TaxDeclarationsService],
})
export class TaxDeclarationsModule {}
