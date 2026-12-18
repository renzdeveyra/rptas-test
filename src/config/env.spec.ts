import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.js';

const required = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/rptas',
  JWT_SECRET: 'x'.repeat(32),
  JWT_EXPIRES_IN: '15m',
};
const valid = { ...required, NODE_ENV: 'test', PORT: '3000' };

describe('validateEnv', () => {
  it('coerces PORT to a number', () => {
    expect(validateEnv(valid)).toEqual({
      NODE_ENV: 'test',
      PORT: 3000,
      ...required,
    });
  });

  it('defaults NODE_ENV and PORT when absent', () => {
    expect(validateEnv(required)).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      ...required,
    });
  });

  it('rejects a missing DATABASE_URL', () => {
    expect(() => validateEnv({})).toThrow(/DATABASE_URL is required/);
  });

  it('rejects a non-postgres DATABASE_URL', () => {
    expect(() =>
      validateEnv({ ...valid, DATABASE_URL: 'mysql://host/db' }),
    ).toThrow(/must be a postgres/);
  });

  it('rejects an out-of-range PORT', () => {
    expect(() => validateEnv({ ...valid, PORT: '99999' })).toThrow(
      /PORT must be an integer/,
    );
  });

  it('rejects an unknown NODE_ENV', () => {
    expect(() => validateEnv({ ...valid, NODE_ENV: 'staging' })).toThrow(
      /NODE_ENV must be one of/,
    );
  });

  it.each([undefined, '', ' '.repeat(32), 'x'.repeat(31), 123])(
    'rejects a missing or invalid JWT_SECRET (%j)',
    (JWT_SECRET) => {
      expect(() => validateEnv({ ...valid, JWT_SECRET })).toThrow(/JWT_SECRET/);
    },
  );

  it.each(['900', 900])(
    'parses %j as JWT expiry in seconds',
    (JWT_EXPIRES_IN) => {
      expect(validateEnv({ ...valid, JWT_EXPIRES_IN }).JWT_EXPIRES_IN).toBe(
        900,
      );
    },
  );

  it.each(['1s', '15m', '2h', '7d'])(
    'preserves JWT duration %s',
    (JWT_EXPIRES_IN) => {
      expect(validateEnv({ ...valid, JWT_EXPIRES_IN }).JWT_EXPIRES_IN).toBe(
        JWT_EXPIRES_IN,
      );
    },
  );

  it.each([
    undefined,
    '',
    '0',
    '0m',
    '-1',
    1.5,
    '1.5h',
    '1e3',
    ' 60',
    '1h ',
    '1H',
    '10ms',
    '1h30m',
    true,
  ])('rejects invalid JWT_EXPIRES_IN (%j)', (JWT_EXPIRES_IN) => {
    expect(() => validateEnv({ ...valid, JWT_EXPIRES_IN })).toThrow(
      /JWT_EXPIRES_IN/,
    );
  });

  it('reports every problem in a single error', () => {
    expect(() => validateEnv({ NODE_ENV: 'staging', PORT: '0' })).toThrow(
      /NODE_ENV[\s\S]*PORT[\s\S]*DATABASE_URL[\s\S]*JWT_SECRET[\s\S]*JWT_EXPIRES_IN/,
    );
  });
});
