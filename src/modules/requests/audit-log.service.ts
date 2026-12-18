import { Injectable } from '@nestjs/common';
import { Prisma } from '../../generated/prisma/client.js';
import type { RequestStatus } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';

const REDACTED = '[REDACTED]';
const SECRET_KEY =
  /(password|hash|secret|token|credential|authorization|api[_-]?key)/i;

export interface AuditEntry {
  requestId?: string | null;
  actorId: string;
  personnelId?: string | null;
  actionPerformed: string;
  fromStatus?: RequestStatus | null;
  toStatus?: RequestStatus | null;
  remarks?: string | null;
  formDataSnapshot?: Record<string, unknown>;
}

export const auditLogSelect = {
  id: true,
  requestId: true,
  actorId: true,
  personnelId: true,
  actionPerformed: true,
  fromStatus: true,
  toStatus: true,
  remarks: true,
  formDataSnapshot: true,
  createdAt: true,
} satisfies Prisma.TransactionLogSelect;

/** Drops secrets and hashes before a snapshot is frozen into the audit trail. */
export function redactSnapshot(
  snapshot: Record<string, unknown>,
): Prisma.InputJsonObject {
  const redacted: Record<string, Prisma.InputJsonValue | null> = {};
  for (const [key, value] of Object.entries(snapshot)) {
    redacted[key] = SECRET_KEY.test(key) ? REDACTED : toJson(value, 1);
  }
  return redacted;
}

function toJson(value: unknown, depth: number): Prisma.InputJsonValue | null {
  if (depth > 6) return '[TRUNCATED]';
  if (value === null) return null;
  if (typeof value === 'string' || typeof value === 'boolean') return value;
  if (typeof value === 'number')
    return Number.isFinite(value) ? value : String(value);
  if (value instanceof Date) return value.toISOString();
  if (Array.isArray(value)) return value.map((item) => toJson(item, depth + 1));
  if (typeof value === 'object') {
    const nested: Record<string, Prisma.InputJsonValue | null> = {};
    for (const [key, entry] of Object.entries(
      value as Record<string, unknown>,
    )) {
      nested[key] = SECRET_KEY.test(key) ? REDACTED : toJson(entry, depth + 1);
    }
    return nested;
  }
  if (typeof value === 'bigint') return value.toString();
  return value === undefined ? null : '[UNSUPPORTED]';
}

@Injectable()
export class AuditLogService {
  constructor(private readonly prisma: PrismaService) {}

  /** Append-only: the caller's transaction owns the write, failures propagate. */
  async append(
    tx: Prisma.TransactionClient,
    entry: AuditEntry,
  ): Promise<{ id: string }> {
    return tx.transactionLog.create({
      data: {
        requestId: entry.requestId ?? null,
        actorId: entry.actorId,
        personnelId: entry.personnelId ?? null,
        actionPerformed: entry.actionPerformed,
        fromStatus: entry.fromStatus ?? null,
        toStatus: entry.toStatus ?? null,
        remarks: entry.remarks ?? null,
        formDataSnapshot: redactSnapshot(entry.formDataSnapshot ?? {}),
      },
      select: { id: true },
    });
  }

  async listForRequest(requestId: string, limit: number, offset: number) {
    const where: Prisma.TransactionLogWhereInput = { requestId };
    const [items, total] = await Promise.all([
      this.prisma.transactionLog.findMany({
        where,
        select: auditLogSelect,
        orderBy: { createdAt: 'asc' },
        take: limit,
        skip: offset,
      }),
      this.prisma.transactionLog.count({ where }),
    ]);
    return { items, total, limit, offset };
  }
}
