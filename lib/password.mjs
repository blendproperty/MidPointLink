import { randomBytes, scrypt as derive, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(derive);

export async function hashPassword(password) {
  const salt = randomBytes(16).toString('hex');
  const key = await scrypt(password, salt, 64);
  return salt + ':' + key.toString('hex');
}

export async function verifyPassword(password, hash) {
  const [salt, value] = hash.split(':');
  const expected = Buffer.from(value, 'hex');
  const actual = await scrypt(password, salt, 64);
  return timingSafeEqual(expected, actual);
}
