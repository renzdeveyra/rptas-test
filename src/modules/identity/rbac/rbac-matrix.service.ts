import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { Division, RoleCode } from '../../../generated/prisma/enums.js';
import type { QcPermission, QcRbacMatrix } from './rbac.types.js';

function indexMatrix(matrix: QcRbacMatrix) {
  if (
    !Array.isArray(matrix?.roles) ||
    !matrix.roles.length ||
    !Array.isArray(matrix.divisions) ||
    !Array.isArray(matrix.permissionCatalog) ||
    !matrix.permissionCatalog.length
  )
    throw new Error('Invalid QC RBAC matrix');

  const catalog = new Set<string>();
  for (const permission of matrix.permissionCatalog) {
    if (typeof permission !== 'string' || !/^[a-z]+:[a-z_]+$/.test(permission))
      throw new Error('Invalid permission in permissionCatalog');
    if (catalog.has(permission))
      throw new Error(
        `Duplicate permission in permissionCatalog: ${permission}`,
      );
    catalog.add(permission);
  }

  const divisions = new Set<string>();
  for (const division of matrix.divisions) {
    if (
      typeof division?.code !== 'string' ||
      !Object.hasOwn(Division, division.code)
    )
      throw new Error('Invalid division code');
    divisions.add(division.code);
  }

  const grants = new Map<string, ReadonlySet<QcPermission>>();
  for (const role of matrix.roles) {
    if (typeof role?.code !== 'string' || !Object.hasOwn(RoleCode, role.code))
      throw new Error('Invalid role code');
    const { code, division, permissions } = role;
    if (grants.has(code)) throw new Error(`Duplicate role code: ${code}`);
    if (division !== null && !divisions.has(division))
      throw new Error(`Unknown division for ${code}: ${division}`);
    if (!Array.isArray(permissions))
      throw new Error(`Invalid permissions for ${code}`);
    for (const permission of permissions) {
      if (!catalog.has(permission))
        throw new Error(`Unknown permission for ${code}: ${permission}`);
    }
    grants.set(code, new Set(permissions));
  }
  return grants;
}

@Injectable()
export class RbacMatrixService {
  readonly #grants: ReadonlyMap<string, ReadonlySet<QcPermission>>;

  constructor(
    @Optional()
    @Inject('QC_RBAC_MATRIX_PATH')
    path: string = resolve(process.cwd(), 'docs/qc-rbac-matrix.json'),
  ) {
    const matrix = JSON.parse(readFileSync(path, 'utf8')) as QcRbacMatrix;
    this.#grants = indexMatrix(matrix);
  }

  hasPermissions(roleCode: string, required: readonly QcPermission[]): boolean {
    const grants = this.#grants.get(roleCode);
    return grants !== undefined && required.every((p) => grants.has(p));
  }

  getPermissionsForRole(roleCode: string): ReadonlySet<QcPermission> {
    return new Set(this.#grants.get(roleCode));
  }
}
