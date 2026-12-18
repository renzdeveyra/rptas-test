import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Inject, Injectable, Optional } from '@nestjs/common';
import { Division, RoleCode } from '../../../generated/prisma/enums.js';
import type { QcPermission, QcRbacMatrix } from './rbac.types.js';

/** Runtime mirror of the `QcPermission` union in `rbac.types.ts`; drift fails startup. */
export const PERMISSION_ALLOWLIST: ReadonlySet<string> = new Set([
  'request:create_own',
  'request:read_own',
  'request:read_all',
  'request:intake_assist',
  'request:evaluate',
  'request:return_for_compliance',
  'request:discard_non_compliance',
  'request:verify_rpt_payment',
  'request:route_special',
  'payment:issue_order_of_payment',
  'payment:verify_or',
  'payment:read',
  'inspection:assign',
  'inspection:conduct',
  'faas:prepare_manual',
  'faas:encode_print',
  'faas:review_approve',
  'taxmap:assign_pin',
  'taxmap:plot_gis',
  'td:print_noa_and_td',
  'td:pre_approve',
  'td:final_approve',
  'td:post_approved',
  'td:encode_annotation',
  'cert:prepare_print',
  'cert:pre_approve',
  'cert:approve_sign',
  'cert:affix_dry_seal',
  'release:notify_applicant',
  'release:handover_document',
  'release:forward_for_mailing',
  'audit:read_logs',
  'admin:manage_roles_users',
  'admin:manage_reference_tables',
]);

const PERMISSION_SYNTAX = /^[a-z]+:[a-z_]+$/;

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
    if (typeof permission !== 'string' || !PERMISSION_SYNTAX.test(permission))
      throw new Error('Invalid permission in permissionCatalog');
    if (!PERMISSION_ALLOWLIST.has(permission))
      throw new Error(`Unknown permission in permissionCatalog: ${permission}`);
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
    if (divisions.has(division.code))
      throw new Error(`Duplicate division code: ${division.code}`);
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
    const granted = new Set<QcPermission>();
    for (const permission of permissions) {
      if (!catalog.has(permission))
        throw new Error(`Unknown permission for ${code}: ${permission}`);
      if (granted.has(permission))
        throw new Error(`Duplicate permission for ${code}: ${permission}`);
      granted.add(permission);
    }
    grants.set(code, granted);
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
