import * as nest from '@nestjs/common';
import { AuthService } from './auth.service.js';
import {
  type AuthenticatedPrincipal,
  CurrentUser,
  LoginDto,
} from './identity.types.js';
import { JwtAuthGuard } from './jwt-auth.guard.js';

@nest.Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  @nest.Post('login')
  @nest.HttpCode(200)
  login(@nest.Body() body: LoginDto) {
    return this.auth.login(body);
  }

  @nest.Get('me')
  @nest.UseGuards(JwtAuthGuard)
  me(@CurrentUser() principal: AuthenticatedPrincipal) {
    return principal;
  }
}
