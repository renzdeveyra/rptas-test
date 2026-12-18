import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { map, type Observable } from 'rxjs';
import { Prisma } from '../../generated/prisma/client.js';

function isPlainObject(value: object): boolean {
  const prototype: object | null = Object.getPrototypeOf(value) as
    object | null;
  return prototype === Object.prototype || prototype === null;
}

function serializeBigInts(value: unknown): unknown {
  if (typeof value === 'bigint') return value.toString(10);
  if (value === null || typeof value !== 'object') return value;
  // Decimal carries its own JSON contract; recursing into it would leak {s, e, d}.
  if (value instanceof Prisma.Decimal) return value.toString();
  if (Array.isArray(value)) return value.map(serializeBigInts);
  // Class instances (Date, Buffer, Decimal) keep their own toJSON implementation.
  if (!isPlainObject(value)) return value;

  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, serializeBigInts(item)]),
  );
}

@Injectable()
export class BigIntSerializerInterceptor implements NestInterceptor {
  intercept(
    _context: ExecutionContext,
    next: CallHandler<unknown>,
  ): Observable<unknown> {
    return next.handle().pipe(map(serializeBigInts));
  }
}
