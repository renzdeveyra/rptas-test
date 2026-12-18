import { describe, expect, it } from 'vitest';
import { validateEnv } from './env.js';

const valid = {
  NODE_ENV: 'test',
  PORT: '3000',
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/rptas',
};

describe('validateEnv', () => {
  it('coerces PORT to a number', () => {
    expect(validateEnv(valid)).toEqual({
      NODE_ENV: 'test',
      PORT: 3000,
      DATABASE_URL: valid.DATABASE_URL,
    });
  });

  it('defaults NODE_ENV and PORT when absent', () => {
    expect(validateEnv({ DATABASE_URL: valid.DATABASE_URL })).toEqual({
      NODE_ENV: 'development',
      PORT: 3000,
      DATABASE_URL: valid.DATABASE_URL,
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

  it('reports every problem in a single error', () => {
    expect(() => validateEnv({ NODE_ENV: 'staging', PORT: '0' })).toThrow(
      /NODE_ENV[\s\S]*PORT[\s\S]*DATABASE_URL/,
    );
  });
});
