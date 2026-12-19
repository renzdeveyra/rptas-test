import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { validateEnv } from './config/env.js';
import { HealthController } from './modules/health/health.controller.js';
import { CertificationsModule } from './modules/certifications/certifications.module.js';
import { IdentityModule } from './modules/identity/identity.module.js';
import { PaymentsModule } from './modules/payments/payments.module.js';
import { RequestsModule } from './modules/requests/requests.module.js';
import { TaxDeclarationsModule } from './modules/tax-declarations/tax-declarations.module.js';
import { PrismaModule } from './prisma/prisma.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validate: validateEnv,
    }),
    PrismaModule,
    IdentityModule,
    RequestsModule,
    CertificationsModule,
    PaymentsModule,
    TaxDeclarationsModule,
  ],
  controllers: [AppController, HealthController],
  providers: [AppService],
})
export class AppModule {}
