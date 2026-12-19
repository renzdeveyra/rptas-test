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
async function file(db = fixture(), changes = {}) {
  const load = [() => ({ JWT_EXPIRES_IN: 900 })];
  const options = { isGlobal: true, ignoreEnvFile: true, load };
  const imports = [ConfigModule.forRoot(options), TaxDeclarationsModule];
  const module = await Test.createTestingModule({ imports })
    .overrideProvider(PrismaService)
    .useValue(db)
    .compile();
  const td = module.get(TaxDeclarationsService);
  return td.fileTransfer(actor, { ...filing, ...changes });
}

const flags = ['legalDispute', 'courtOrder', 'overlappingClaim', 'bulkRequest'];
it.each(flags)('holds %s', async (flag) => {
  const result = await file(fixture(), { specialRouting: { [flag]: true } });
  expect(result.status).toBe('HELD_FOR_SPECIAL_ROUTING');
  expect(result.specialRoutingReasons).toHaveLength(1);
});

const areas = [
  ['LAND', '5000', '4999', true],
  ['LAND', '4999.99', '5000', false],
  ['LAND', null, '5000', true],
  ['BUILDING', null, '5000', false],
] as const;
it.each(areas)('%s lot %s TD %s', async (kind, lot, area, held) => {
  const db = fixture();
  db.source.property = { propertyType: kind, lotAreaSqm: lot };
  db.source.declaredArea = area;
  const result = await file(db);
  const status = held ? 'HELD_FOR_SPECIAL_ROUTING' : 'SUBMITTED';
  const specialRoutingReasons = held ? ['LAND_AREA_GTE_5000_SQM'] : [];
  expect(result).toMatchObject({ status, specialRoutingReasons });
});

const inactive = ['DRAFT', 'APPROVED', 'SUPERSEDED'];
it.each(inactive)('excludes %s', async (status) => {
  const db = fixture(status);
  await expect(file(db)).rejects.toMatchObject({ status: 404 });
  expect(db.propertyOwner.create).not.toHaveBeenCalled();
});

it('links the filing profile and audits the transfer without the TIN', async () => {
  const db = fixture();
  const dates = { rdReleasedAt: '2026-11-11', rdReleaseReference: 'EPEB' };
  const { id } = await file(db, dates);
  const filer = db.requestor.create.mock.calls[0][0].data;
  expect(filer).toMatchObject({ citizenProfileId: 'c' });
  const subtype = db.taxDeclarationRequest.create.mock.calls[0][0].data;
  const rdReleasedAt = new Date(dates.rdReleasedAt);
  expect(subtype).toMatchObject({ ...dates, id, rdReleasedAt });
  const log = db.transactionLog.create.mock.calls[0][0].data;
  const event = { requestId: id, actorId: 'u', toStatus: 'SUBMITTED' };
  expect(log).toMatchObject(event);
  expect(JSON.stringify(log)).not.toContain(filing.transferee.tin);
});
