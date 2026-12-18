import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { AuthenticatedPrincipal } from '../identity/identity.types.js';
import { CurrentUser } from '../identity/identity.types.js';
import { JwtAuthGuard } from '../identity/jwt-auth.guard.js';
import { PermissionsGuard } from '../identity/rbac/permissions.guard.js';
import { RequirePermissions } from '../identity/rbac/require-permissions.decorator.js';
import {
  ClearSpecialRoutingDto,
  CreateDocumentUploadDto,
  ListRequestsQueryDto,
  PaginationQueryDto,
} from './requests.dto.js';
import { RequestsService } from './requests.service.js';

@Controller('requests')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class RequestsController {
  constructor(private readonly requests: RequestsService) {}

  @Get()
  list(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Query() query: ListRequestsQueryDto,
  ) {
    return this.requests.list(principal, query);
  }

  @Get(':id')
  detail(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
  ) {
    return this.requests.detail(principal, id);
  }

  @Get(':id/logs')
  @RequirePermissions('audit:read_logs')
  logs(
    @Param('id', new ParseUUIDPipe()) id: string,
    @Query() query: PaginationQueryDto,
  ) {
    return this.requests.listLogs(id, query);
  }

  @Post(':id/documents')
  @HttpCode(201)
  addDocument(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: CreateDocumentUploadDto,
  ) {
    return this.requests.addDocument(principal, id, body);
  }

  @Post(':id/special-routing/clear')
  @RequirePermissions('request:route_special')
  @HttpCode(200)
  clearSpecialRouting(
    @CurrentUser() principal: AuthenticatedPrincipal,
    @Param('id', new ParseUUIDPipe()) id: string,
    @Body() body: ClearSpecialRoutingDto,
  ) {
    return this.requests.clearSpecialRouting(principal, id, body);
  }
}
