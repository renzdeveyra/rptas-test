export interface Env {
  NODE_ENV: 'development' | 'test' | 'production';
  PORT: number;
  DATABASE_URL: string;
  JWT_SECRET: string;
  JWT_EXPIRES_IN: number | `${number}${'s' | 'm' | 'h' | 'd'}`;
}

const NODE_ENVS = ['development', 'test', 'production'] as const;

export function validateEnv(raw: Record<string, unknown>): Env {
  const errors: string[] = [];

  const nodeEnv = raw.NODE_ENV ?? 'development';
  if (!NODE_ENVS.includes(nodeEnv as Env['NODE_ENV'])) {
    errors.push(
      `NODE_ENV must be one of ${NODE_ENVS.join(', ')}, got ${JSON.stringify(nodeEnv)}`,
    );
  }

  const port = Number(raw.PORT ?? 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    errors.push(
      `PORT must be an integer between 1 and 65535, got ${JSON.stringify(raw.PORT)}`,
    );
  }

  const databaseUrl = raw.DATABASE_URL;
  if (typeof databaseUrl !== 'string' || databaseUrl.trim() === '') {
    errors.push('DATABASE_URL is required');
  } else if (!/^postgres(ql)?:\/\/.+/.test(databaseUrl)) {
    errors.push(
      'DATABASE_URL must be a postgres:// or postgresql:// connection string',
    );
  }

  const jwtSecret = raw.JWT_SECRET;
  if (typeof jwtSecret !== 'string' || jwtSecret.trim() === '') {
    errors.push('JWT_SECRET is required');
  } else if (jwtSecret.trim().length < 32) {
    errors.push('JWT_SECRET must be at least 32 characters');
  }

  const expiry = raw.JWT_EXPIRES_IN;
  const match =
    typeof expiry === 'string' ? /^(\d+)([smhd]?)$/.exec(expiry) : null;
  const amount = typeof expiry === 'number' ? expiry : Number(match?.[1]);
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    errors.push(
      'JWT_EXPIRES_IN must be positive integer seconds or a duration such as 15m',
    );
  }

  if (errors.length > 0) {
    throw new Error(
      `Invalid environment configuration:\n  - ${errors.join('\n  - ')}`,
    );
  }

  return {
    NODE_ENV: nodeEnv as Env['NODE_ENV'],
    PORT: port,
    DATABASE_URL: databaseUrl as string,
    JWT_SECRET: jwtSecret as string,
    JWT_EXPIRES_IN: match?.[2] ? (expiry as Env['JWT_EXPIRES_IN']) : amount,
  };
}
