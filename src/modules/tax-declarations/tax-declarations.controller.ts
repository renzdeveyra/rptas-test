import { Body, Controller, Post, UseGuards } from '@nestjs/common';
import * as Identity from '../identity/identity.types.js';
import { JwtAuthGuard } from '../identity/jwt-auth.guard.js';
import { PermissionsGuard } from '../identity/rbac/permissions.guard.js';
import { CreateTransferDto } from './tax-declarations.dto.js';
import { TaxDeclarationsService } from './tax-declarations.service.js';

@Controller('tax-declarations')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class TaxDeclarationsController {
  constructor(private readonly declarations: TaxDeclarationsService) {}

  @Post('transfer')
  fileTransfer(
    @Identity.CurrentUser() actor: Identity.AuthenticatedPrincipal,
    @Body() dto: CreateTransferDto,
  ) {
    return this.declarations.fileTransfer(actor, dto);
  }
}
