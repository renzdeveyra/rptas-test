import { Test } from '@nestjs/testing';
import type { Server } from 'node:http';
import request from 'supertest';
import { afterAll, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { configureApp } from '../src/app.setup.js';
import { signJwt } from '../src/modules/identity/auth.crypto.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { filing, fixture } from './transfer.fixture.js';

const db = fixture();
const authority = { documentType: 'SPA', reference: 'case/spa' };
const role = { code: 'OFFICE_AIDE' };
const personnel = { id: 'staff', division: 'ADMIN', role };
const sub = crypto.randomUUID();
const userType = 'PERSONNEL';
const account = { id: sub, userType, isActive: true, personnel };
const module = await Test.createTestingModule({ imports: [AppModule] })
  .overrideProvider(PrismaService)
  .useValue({ ...db, userAccount: { findFirst: () => account } })
  .compile();
const app = module.createNestApplication();
configureApp(app);
await app.init();
afterAll(() => app.close());
const token = signJwt({ sub, userType }, process.env.JWT_SECRET!, 300);
const post = () =>
  request(app.getHttpServer() as Server).post('/tax-declarations/transfer');
const file = (data: object) =>
  post()
    .auth(token, { type: 'bearer' })
    .set('Sec-Fetch-Site', 'same-origin')
    .send({ ...filing, ...data });

it('rejects unauthenticated or cross-site intake', async () => {
  await post().set('Sec-Fetch-Site', 'same-origin').expect(401);
  await post().set('Sec-Fetch-Site', 'cross-site').expect(403);
  await post().set('Origin', 'https://evil.example').expect(403);
});
it.each([
  { capacity: 'REPRESENTATIVE' },
  { capacity: 'CORPORATE_REPRESENTATIVE' },
  { rdReleasedAt: '2026-11-11' },
  { rdReleaseReference: 'EPEB' },
  { deedDate: '2026-02-30' },
  { ownerId: 'other' },
  { authority: { ...authority, uploadedById: 'other' } },
  { transferee: { ...filing.transferee, id: 'other' } },
  { capacity: 'REPRESENTATIVE', authority: [] },
  { rdReleasedAt: '2026-11-11', rdReleaseReference: ' ' },
])('rejects %j', async (change) => {
  await file(change).expect(400);
});

it('denies staff without either permission', async () => {
  role.code = 'SYSTEM_ADMIN';
  await file({}).expect(403);
  role.code = 'OFFICE_AIDE';
});
it('binds authority and new owner to the case only', async () => {
  const data = { capacity: 'REPRESENTATIVE', authority };
  const response = await file(data).expect(201);
  const body = response.body as { id: string; trackingNumber: string };
  expect(body.id).toBeTypeOf('string');
  expect(body.trackingNumber).toMatch(/^QC-TRANSFER-/);
  expect(body).toEqual({
    id: body.id,
    trackingNumber: body.trackingNumber,
    status: 'SUBMITTED',
    specialRoutingReasons: [],
  });
  expect(db.requestor.create.mock.calls[0][0].data).toMatchObject({
    citizenProfileId: null,
  });
  expect(db.serviceRequest.create.mock.calls[0][0].data).toMatchObject({
    ownerId: 'new',
    documentUploads: { create: { storagePath: 'case/spa', uploadedById: sub } },
  });
  expect(db.property.update).not.toHaveBeenCalled();
  expect(db.property.updateMany).not.toHaveBeenCalled();
});
