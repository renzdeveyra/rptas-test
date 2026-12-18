import * as nest from '@nestjs/common';
import type { Request } from 'express';
import { AuthService } from './auth.service.js';
import type { AuthenticatedPrincipal } from './identity.types.js';

@nest.Injectable()
export class JwtAuthGuard implements nest.CanActivate {
  constructor(private readonly auth: AuthService) {}

  async canActivate(context: nest.ExecutionContext) {
    type AuthRequest = Request & { user: AuthenticatedPrincipal };
    const request = context.switchToHttp().getRequest<AuthRequest>();
    const auth = request.headers.authorization ?? '';
    const token = /^Bearer +(\S+)$/i.exec(auth)?.[1];
    if (!token) throw new nest.UnauthorizedException();
    request.user = await this.auth.authenticate(token);
    return true;
  }
}
