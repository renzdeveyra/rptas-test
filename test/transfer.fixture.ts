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

export function fixture(declaredArea = '200', status = 'ACTIVE') {
  const source = { declaredArea, declaredOwnerId: 'old', faasRecordId: null };
  const create = () =>
    vi.fn(({ data }: { data: object }) => ({ id: randomUUID(), ...data }));
  const tx = {
    taxDeclaration: {
      findFirst: ({ where }: { where: object }) => {
        expect(where).toEqual({
          id: filing.sourceTdId,
          propertyId: filing.propertyId,
          status: 'ACTIVE',
        });
        return status === 'ACTIVE' ? source : null;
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
  return { ...tx, $transaction };
}
