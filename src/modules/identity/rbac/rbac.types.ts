import type {
  Division,
  RoleCode,
  UserType,
} from '../../../generated/prisma/enums.js';

export type QcRoleCode = RoleCode;
export type QcDivisionCode = Division;

export type QcPermission =
  | 'request:create_own'
  | 'request:read_own'
  | 'request:read_all'
  | 'request:intake_assist'
  | 'request:evaluate'
  | 'request:return_for_compliance'
  | 'request:discard_non_compliance'
  | 'request:verify_rpt_payment'
  | 'request:route_special'
  | 'payment:issue_order_of_payment'
  | 'payment:verify_or'
  | 'payment:read'
  | 'inspection:assign'
  | 'inspection:conduct'
  | 'faas:prepare_manual'
  | 'faas:encode_print'
  | 'faas:review_approve'
  | 'taxmap:assign_pin'
  | 'taxmap:plot_gis'
  | 'td:print_noa_and_td'
  | 'td:pre_approve'
  | 'td:final_approve'
  | 'td:post_approved'
  | 'td:encode_annotation'
  | 'cert:prepare_print'
  | 'cert:pre_approve'
  | 'cert:approve_sign'
  | 'cert:affix_dry_seal'
  | 'release:notify_applicant'
  | 'release:handover_document'
  | 'release:forward_for_mailing'
  | 'audit:read_logs'
  | 'admin:manage_roles_users'
  | 'admin:manage_reference_tables';

export interface QcRbacMatrix {
  lgu: string;
  sourceDocument: string;
  divisions: { code: QcDivisionCode; name: string }[];
  permissionCatalog: QcPermission[];
  roles: {
    code: QcRoleCode;
    title: string;
    userType: UserType;
    division: QcDivisionCode | null;
    stations: string[];
    permissions: QcPermission[];
  }[];
}
