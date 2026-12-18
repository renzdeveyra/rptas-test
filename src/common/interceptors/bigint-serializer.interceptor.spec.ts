import 'reflect-metadata';
import { ExecutionContextHost } from '@nestjs/core/internal';
import { firstValueFrom, of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { BigIntSerializerInterceptor } from './bigint-serializer.interceptor.js';

describe('BigIntSerializerInterceptor', () => {
  const interceptor = new BigIntSerializerInterceptor();

  function serialize(payload: unknown) {
    return firstValueFrom(
      interceptor.intercept(new ExecutionContextHost([]), {
        handle: () => of(payload),
      }),
    );
  }

  it('round-trips nested file sizes through JSON without losing precision', async () => {
    const file = { bytes: 9007199254740993n };
    const result = await serialize({ files: [file] });

    expect(JSON.parse(JSON.stringify(result))).toStrictEqual({
      files: [{ bytes: '9007199254740993' }],
    });
    expect(file.bytes).toBe(9007199254740993n);
  });

  it('handles scalar and array bigints, including zero and negatives', async () => {
    expect(await serialize(0n)).toBe('0');
    expect(await serialize([-12n, [34n]])).toStrictEqual(['-12', ['34']]);
  });

  it('preserves Date instances and ordinary JSON values', async () => {
    const date = new Date('2026-12-18T00:00:00Z');
    expect(await serialize(date)).toBe(date);
    const payload = { date, values: [true, false, null, 3.5, '007'] };
    expect(await serialize(payload)).toStrictEqual(payload);
  });
});
