import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { signJwt, verifyJwt, verifyPassword } from './auth.crypto.js';
import type { AuthenticatedPrincipal, LoginDto } from './identity.types.js';

const status = { id: true, userType: true, isActive: true, deletedAt: true };

@Injectable()
export class AuthService {
  private readonly secret: string;
  private readonly expiresIn: number;

  constructor(
    private readonly prisma: PrismaService,
    config: ConfigService<Env, true>,
  ) {
    this.secret = config.get('JWT_SECRET', { infer: true });
    const ttl = config.get('JWT_EXPIRES_IN', { infer: true });
    const units: Record<string, number> = { s: 1, m: 60, h: 3600, d: 86400 };
    this.expiresIn =
      typeof ttl === 'number' ? ttl : parseInt(ttl, 10) * units[ttl.slice(-1)];
  }

  async login({ identifier, password }: LoginDto) {
    const normalized = identifier.trim().toLowerCase();
    const account = await this.prisma.userAccount.findFirst({
      where: { identifier: normalized, deletedAt: null },
      select: { ...status, passwordHash: true },
    });
    // Do the same scrypt work even when no live account matches.
    const dummy = `scrypt$${'0'.repeat(32)}$${'0'.repeat(128)}`;
    const valid = verifyPassword(password, account?.passwordHash ?? dummy);
    if (!valid || !account?.isActive || account.deletedAt)
      throw new UnauthorizedException();
    const subject = { sub: account.id, userType: account.userType };
    return {
      accessToken: signJwt(subject, this.secret, this.expiresIn),
      tokenType: 'Bearer',
      expiresIn: this.expiresIn,
    };
  }

  async authenticate(token: string): Promise<AuthenticatedPrincipal> {
    const claims = verifyJwt(token, this.secret);
    if (!claims) throw new UnauthorizedException();
    const role = { select: { code: true } };
    const account = await this.prisma.userAccount.findFirst({
      where: { id: claims.sub, deletedAt: null },
      select: {
        ...status,
        identifier: true,
        personnel: { select: { id: true, division: true, role } },
        citizenProfile: { select: { id: true, role } },
      },
    });
    if (
      !account?.isActive ||
      account.deletedAt ||
      account.userType !== claims.userType
    )
      throw new UnauthorizedException();
    const { id, identifier, userType, personnel, citizenProfile } = account;
    const roleCode = personnel?.role?.code ?? citizenProfile?.role?.code;
    const citizen = roleCode === 'CITIZEN_APPLICANT';
    const linked =
      userType === 'PERSONNEL'
        ? personnel && !citizenProfile && !citizen
        : citizenProfile && !personnel && citizen;
    if (!linked || !roleCode) throw new UnauthorizedException();
    return {
      userAccountId: id,
      identifier,
      userType,
      roleCode,
      division: personnel?.division ?? null,
      personnelId: personnel?.id ?? null,
      citizenProfileId: citizenProfile?.id ?? null,
    };
  }
}
