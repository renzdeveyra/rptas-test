import { ConfigModule } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { expect, it } from 'vitest';
import { filing, fixture } from '../../../test/transfer.fixture.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TaxDeclarationsModule } from './tax-declarations.module.js';
import { TaxDeclarationsService } from './tax-declarations.service.js';

const actor = {
  userAccountId: 'u',
  identifier: 'a',
  userType: 'CITIZEN',
  roleCode: 'CITIZEN_APPLICANT',
  citizenProfileId: 'c',
  division: null,
  personnelId: null,
} as const;
async function service(db: ReturnType<typeof fixture>) {
  const load = [() => ({ JWT_EXPIRES_IN: 900 })];
  const options = { isGlobal: true, ignoreEnvFile: true, load };
  const imports = [ConfigModule.forRoot(options), TaxDeclarationsModule];
  const module = await Test.createTestingModule({ imports })
    .overrideProvider(PrismaService)
    .useValue(db)
    .compile();
  return module.get(TaxDeclarationsService);
}

const flags = ['legalDispute', 'courtOrder', 'overlappingClaim', 'bulkRequest'];
it.each(['landArea', ...flags])('holds %s', async (flag) => {
  const db = fixture(flag === 'landArea' ? '5000' : '4999.99');
  const specialRouting = flag === 'landArea' ? {} : { [flag]: true };
  const input = { ...filing, specialRouting };
  const td = await service(db);
  const result = await td.fileTransfer(actor, input);
  expect(result.status).toBe('HELD_FOR_SPECIAL_ROUTING');
  expect(result.specialRoutingReasons).toHaveLength(1);
});

it.each(['DRAFT', 'APPROVED', 'SUPERSEDED'])(
  'excludes %s before creating owners',
  async (status) => {
    const db = fixture('200', status);
    const file = (await service(db)).fileTransfer(actor, filing);
    await expect(file).rejects.toMatchObject({ status: 404 });
    expect(db.propertyOwner.create).not.toHaveBeenCalled();
  },
);

it('links the filing profile and audits the transfer without the TIN', async () => {
  const db = fixture();
  const dates = { rdReleasedAt: '2026-11-11', rdReleaseReference: 'EPEB' };
  const td = await service(db);
  const { id } = await td.fileTransfer(actor, { ...filing, ...dates });
  expect(db.requestor.create.mock.calls[0][0].data).toMatchObject({
    citizenProfileId: 'c',
  });
  expect(db.taxDeclarationRequest.create.mock.calls[0][0].data).toMatchObject({
    id,
    rdReleasedAt: new Date(dates.rdReleasedAt),
    rdReleaseReference: 'EPEB',
  });
  const log = db.transactionLog.create.mock.calls[0][0].data;
  const event = { requestId: id, actorId: 'u', toStatus: 'SUBMITTED' };
  expect(log).toMatchObject(event);
  expect(JSON.stringify(log)).not.toContain(filing.transferee.tin);
});
