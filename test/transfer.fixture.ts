import { randomUUID } from 'node:crypto';
import { expect, vi } from 'vitest';

const requestor = { firstName: 'Ana', lastName: 'Sample' };
export const filing = {
  propertyId: randomUUID(),
  sourceTdId: randomUUID(),
  requestor,
  transferee: { ...requestor, ownerType: 'INDIVIDUAL', tin: 'test-tin' },
  capacity: 'SELF',
  channel: 'ONLINE_PORTAL',
  tctNumber: 'T1',
  ecarNumber: 'E1',
  tctIssuedAt: '2026-11-10',
  deedDate: '2026-10-10',
} as const;

export function fixture(status = 'ACTIVE') {
  const property = { lotAreaSqm: null as string | null, propertyType: 'LAND' };
  const source = { declaredArea: '200', property };
  const { sourceTdId: id, propertyId } = filing;
  const create = () =>
    vi.fn(({ data }: { data: object }) => ({ id: randomUUID(), ...data }));
  const tx = {
    taxDeclaration: {
      findFirst: ({ where }: { where: object }) => {
        expect(where).toEqual({ id, propertyId, status: 'ACTIVE' });
        const legacy = { declaredOwnerId: 'old', faasRecordId: null };
        return status === 'ACTIVE' ? { ...source, ...legacy } : null;
      },
    },
    property: { update: vi.fn<() => void>(), updateMany: vi.fn<() => void>() },
    propertyOwner: { create: vi.fn(() => ({ id: 'new' })) },
    serviceType: { findUnique: () => ({ id: 'transfer' }) },
    requestor: { create: create() },
    serviceRequest: { create: create() },
    taxDeclarationRequest: { create: create() },
    transactionLog: { create: create() },
  };
  const $transaction = (run: (client: typeof tx) => unknown) => run(tx);
  return { ...tx, source, $transaction };
}
