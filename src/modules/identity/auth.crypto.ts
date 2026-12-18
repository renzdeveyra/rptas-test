import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto';
import { isUUID } from 'class-validator';
import type { UserType } from '../../generated/prisma/enums.js';

export function verifyPassword(plaintext: string, storedHash: string): boolean {
  const match = /^scrypt\$([a-f0-9]{32})\$([a-f0-9]{128})$/.exec(storedHash);
  if (!match) return false;
  const derived = scryptSync(plaintext, match[1], 64);
  return timingSafeEqual(derived, Buffer.from(match[2], 'hex'));
}

type Subject = { sub: string; userType: UserType };
type Claims = Subject & { iat: number; exp: number };
const encode = (value: object) =>
  Buffer.from(JSON.stringify(value)).toString('base64url');
// Pin the entire protected header, including local issuer and audience (ADR-003).
const header = encode({
  alg: 'HS256',
  typ: 'JWT',
  iss: 'identity',
  aud: 'rptas',
});
const now = () => Math.floor(Date.now() / 1000);
const mac = (input: string, secret: string) =>
  createHmac('sha256', secret).update(input).digest('base64url');

export function signJwt(payload: Subject, secret: string, expiresIn: number) {
  const { sub, userType } = payload;
  const iat = now();
  const body = encode({ sub, userType, iat, exp: iat + expiresIn });
  const input = `${header}.${body}`;
  return `${input}.${mac(input, secret)}`;
}

export function verifyJwt(token: string, secret: string): Claims | null {
  const [head, body, signature, extra] = token.split('.');
  if (head !== header || !body || !signature || extra !== undefined)
    return null;
  const expected = Buffer.from(mac(`${head}.${body}`, secret));
  const actual = Buffer.from(signature);
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected))
    return null;
  try {
    const json = Buffer.from(body, 'base64url').toString('utf8');
    const claims = JSON.parse(json) as Claims;
    if (!claims || typeof claims !== 'object') return null;
    const { sub, userType, iat, exp } = claims;
    if (
      !isUUID(sub) ||
      (userType !== 'PERSONNEL' && userType !== 'CITIZEN') ||
      !Number.isSafeInteger(iat) ||
      !Number.isSafeInteger(exp) ||
      iat > now() ||
      exp <= now() ||
      encode({ sub, userType, iat, exp }) !== body
    )
      return null;
    return claims;
  } catch {
    return null;
  }
}
