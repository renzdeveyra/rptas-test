import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import {
  RbacMatrixService,
  PERMISSION_ALLOWLIST,
} from './rbac-matrix.service.js';
import type { QcRbacMatrix } from './rbac.types.js';

const matrix = new RbacMatrixService();
const data = JSON.parse(
  readFileSync('docs/qc-rbac-matrix.json', 'utf8'),
) as QcRbacMatrix;

it('loads all 14 QC roles and all 34 catalog permissions', () => {
  expect(data.roles).toHaveLength(14);
  expect(data.permissionCatalog).toHaveLength(34);
  const loaded = new Set<string>();
  for (const { code, permissions } of data.roles) {
    const grants = matrix.getPermissionsForRole(code);
    expect(grants).toEqual(new Set(permissions));
    for (const grant of grants) loaded.add(grant);
  }
  expect(loaded).toEqual(new Set(data.permissionCatalog));
});

it('limits citizens to creating and reading their own requests', () => {
  expect(matrix.getPermissionsForRole('CITIZEN_APPLICANT')).toEqual(
    new Set(['request:create_own', 'request:read_own']),
  );
});

it('separates final approval from posting', () => {
  expect(matrix.hasPermissions('CITY_ASSESSOR', ['td:final_approve'])).toBe(
    true,
  );
  expect(matrix.hasPermissions('CITY_ASSESSOR', ['td:post_approved'])).toBe(
    false,
  );
  expect(matrix.hasPermissions('COMPUTER_OPERATOR', ['td:post_approved'])).toBe(
    true,
  );
  expect(matrix.hasPermissions('COMPUTER_OPERATOR', ['td:final_approve'])).toBe(
    false,
  );
});

const dir = mkdtempSync(join(tmpdir(), 'qc-rbac-'));
const path = join(dir, 'matrix.json');
afterAll(() => rmSync(dir, { recursive: true, force: true }));

it('isolates grants from file changes and mutation through returned sets', () => {
  writeFileSync(path, JSON.stringify(data));
  const service = new RbacMatrixService(path);
  rmSync(path);
  const grants = service.getPermissionsForRole('LAOO_EVALUATOR');
  if (grants instanceof Set) grants.clear();
  expect(service.hasPermissions('LAOO_EVALUATOR', ['payment:verify_or'])).toBe(
    true,
  );
  expect(() => new RbacMatrixService(path)).toThrow(/ENOENT/);
});

const [role] = data.roles;
it.each([
  [
    { permissionCatalog: ['payment:read', 'payment:read'] },
    /Duplicate permission/,
  ],
  [{ permissionCatalog: [null] }, /Invalid permission/],
  [
    { permissionCatalog: ['payment:refund'] },
    /Unknown permission in permissionCatalog/,
  ],
  [{ roles: [role, role] }, /Duplicate role code/],
  [{ roles: [{ ...role, division: 'UNKNOWN' }] }, /Unknown division/],
  [
    { roles: [{ ...role, permissions: ['payment:unknown'] }] },
    /Unknown permission/,
  ],
  [
    { roles: [{ ...role, permissions: 'payment:read' }] },
    /Invalid permissions/,
  ],
  [
    { roles: [{ ...role, permissions: ['payment:read', 'payment:read'] }] },
    /Duplicate permission for/,
  ],
  [{ divisions: [...data.divisions, data.divisions[0]] }, /Duplicate division/],
] as const)('rejects a malformed matrix: %s', (patch, error) => {
  writeFileSync(path, JSON.stringify({ ...data, ...patch }));
  expect(() => new RbacMatrixService(path)).toThrow(error);
});

it('keeps the runtime allowlist aligned with the 34 catalog permissions', () => {
  expect(PERMISSION_ALLOWLIST.size).toBe(34);
  expect(new Set(data.permissionCatalog)).toEqual(
    new Set(PERMISSION_ALLOWLIST),
  );
});
