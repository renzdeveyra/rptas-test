import { randomUUID } from 'node:crypto';
import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ExecutionContextHost } from '@nestjs/core/helpers/execution-context-host.js';
import { Test } from '@nestjs/testing';
import { afterAll, expect, it, vi } from 'vitest';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { signJwt } from '../auth.crypto.js';
import { IdentityModule } from '../identity.module.js';
import { JwtAuthGuard } from '../jwt-auth.guard.js';
import { PermissionsGuard } from './permissions.guard.js';
import { RequirePermissions } from './require-permissions.decorator.js';

const secret = randomUUID();
const findFirst = vi.fn();
const module = await Test.createTestingModule({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, ignoreEnvFile: true }),
    IdentityModule,
  ],
})
  .overrideProvider(PrismaService)
  .useValue({ userAccount: { findFirst } })
  .overrideProvider(ConfigService)
  .useValue(new ConfigService({ JWT_SECRET: secret, JWT_EXPIRES_IN: 60 }))
  .compile();
afterAll(() => module.close());
const guard = module.get(PermissionsGuard);

class Actions {
  static open(this: void) {}

  @RequirePermissions('request:read_all', 'td:final_approve')
  static approve(this: void) {}
}

@RequirePermissions('payment:read', 'payment:issue_order_of_payment')
class Payments {
  @RequirePermissions('payment:verify_or')
  static verify(this: void) {}
}

it('passes through without permissions but requires a principal otherwise', () => {
  const open = new ExecutionContextHost([{}], Actions, Actions.open);
  expect(guard.canActivate(open)).toBe(true);
  const protectedAction = new ExecutionContextHost(
    [{}],
    Actions,
    Actions.approve,
  );
  expect(() => guard.canActivate(protectedAction)).toThrow(
    UnauthorizedException,
  );
});

it('requires both class and handler permissions and denies unknown roles', () => {
  const check = (roleCode: string) =>
    guard.canActivate(
      new ExecutionContextHost(
        [{ user: { roleCode } }],
        Payments,
        Payments.verify,
      ),
    );
  expect(check('LAOO_EVALUATOR')).toBe(true);
  expect(() => check('ASSESSMENT_CLERK_II')).toThrow(ForbiddenException);
  expect(() => check('ASSESSMENT_CLERK_III')).toThrow(ForbiddenException);
  expect(() => check('UNKNOWN')).toThrow(ForbiddenException);
});

it('revokes final approval on the next request with the same JWT', async () => {
  const id = randomUUID();
  const userType = 'PERSONNEL';
  const token = signJwt({ sub: id, userType }, secret, 60);
  const account = {
    id,
    userType,
    isActive: true,
    deletedAt: null,
    citizenProfile: null,
  };
  const personnelId = randomUUID();
  const approve = async (code: string, division: string) => {
    findFirst.mockResolvedValueOnce({
      ...account,
      personnel: { id: personnelId, division, role: { code } },
    });
    const req = { headers: { authorization: `Bearer ${token}` } };
    const ctx = new ExecutionContextHost([req], Actions, Actions.approve);
    await module.get(JwtAuthGuard).canActivate(ctx);
    return guard.canActivate(ctx);
  };
  await expect(approve('CITY_ASSESSOR', 'OCA')).resolves.toBe(true);
  await expect(approve('COMPUTER_OPERATOR', 'EDP')).rejects.toThrow(
    ForbiddenException,
  );
  expect(findFirst).toHaveBeenCalledTimes(2);
});
