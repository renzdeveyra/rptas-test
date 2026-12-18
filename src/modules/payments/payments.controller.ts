import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedPrincipal } from '../identity/identity.types.js';
import { CurrentUser } from '../identity/identity.types.js';
import { JwtAuthGuard } from '../identity/jwt-auth.guard.js';
import { PermissionsGuard } from '../identity/rbac/permissions.guard.js';
import { RequirePermissions } from '../identity/rbac/require-permissions.decorator.js';
import {
  IssueOrderOfPaymentDto,
  VerifyOfficialReceiptDto,
} from './payments.dto.js';
import { PaymentsService } from './payments.service.js';

@Controller()
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @Post('requests/:id/payments/order-of-payment')
  @RequirePermissions('payment:issue_order_of_payment')
  @HttpCode(201)
  issueOrderOfPayment(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: IssueOrderOfPaymentDto,
  ) {
    return this.payments.issueOrderOfPayment(principal, id, body);
  }

  /** payment:read or filer-own; the service resolves the scope. */
  @Get('requests/:id/payments')
  listPayments(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.payments.listForRequest(principal, id);
  }

  @Post('payments/:paymentId/verify-or')
  @RequirePermissions('payment:verify_or')
  @HttpCode(200)
  verifyOfficialReceipt(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('paymentId', new ParseUUIDPipe()) paymentId: string,
    @Body() body: VerifyOfficialReceiptDto,
  ) {
    return this.payments.verifyOfficialReceipt(principal, paymentId, body);
  }
}
