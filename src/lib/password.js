import { randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCallback);
const SALT_LENGTH = 16;
const KEY_LENGTH = 64;

export async function hashPassword(password) {
  if (typeof password !== 'string') {
    throw new TypeError('Password must be a string');
  }

  const salt = randomBytes(SALT_LENGTH);
  const hash = await scrypt(password, salt, KEY_LENGTH);
  return `${salt.toString('hex')}:${hash.toString('hex')}`;
}

export async function verifyPassword(password, storedSalt, storedHash) {
  if (typeof password !== 'string'
    || typeof storedSalt !== 'string'
    || typeof storedHash !== 'string'
    || !/^[0-9a-f]{32}$/i.test(storedSalt)
    || !/^[0-9a-f]{128}$/i.test(storedHash)) {
    return false;
  }

  const salt = Buffer.from(storedSalt, 'hex');
  const expectedHash = Buffer.from(storedHash, 'hex');
  const actualHash = await scrypt(password, salt, KEY_LENGTH);
  return timingSafeEqual(actualHash, expectedHash);
}
