import { Prisma } from '../../generated/prisma/client.js';

/** docs/qc-services.json globalRules.specialRoutingMinAreaSqm */
export const SPECIAL_ROUTING_MIN_AREA_SQM = 5000;

export const SPECIAL_ROUTING_REASONS = {
  landArea: 'LAND_AREA_GTE_5000_SQM',
  legalDispute: 'LEGAL_DISPUTE',
  courtOrder: 'COURT_ORDER',
  overlappingClaim: 'OVERLAPPING_CLAIM',
  bulkRequest: 'BULK_REQUEST',
} as const;

export interface SpecialRoutingSignals {
  lotAreaSqm?: Prisma.Decimal | string | number | null;
  legalDispute?: boolean;
  courtOrder?: boolean;
  overlappingClaim?: boolean;
  bulkRequest?: boolean;
}

export function specialRoutingReasons(
  signals: SpecialRoutingSignals,
): string[] {
  const reasons: string[] = [];
  const area = signals.lotAreaSqm;
  if (
    area !== null &&
    area !== undefined &&
    new Prisma.Decimal(area).gte(SPECIAL_ROUTING_MIN_AREA_SQM)
  )
    reasons.push(SPECIAL_ROUTING_REASONS.landArea);
  if (signals.legalDispute) reasons.push(SPECIAL_ROUTING_REASONS.legalDispute);
  if (signals.courtOrder) reasons.push(SPECIAL_ROUTING_REASONS.courtOrder);
  if (signals.overlappingClaim)
    reasons.push(SPECIAL_ROUTING_REASONS.overlappingClaim);
  if (signals.bulkRequest) reasons.push(SPECIAL_ROUTING_REASONS.bulkRequest);
  return reasons;
}

export function requiresSpecialRouting(
  signals: SpecialRoutingSignals,
): boolean {
  return specialRoutingReasons(signals).length > 0;
}
