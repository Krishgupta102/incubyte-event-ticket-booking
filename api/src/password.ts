import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);

export async function hashPassword(password: string) {
  const salt = randomBytes(16).toString('hex');
  const key = await derive(password, salt, 64) as Buffer;
  return salt + ':' + key.toString('hex');
}

export async function matchesPassword(password: string, hash?: string) {
  const [salt, stored] = (hash ?? '0'.repeat(32) + ':' + '0'.repeat(128)).split(':');
  const key = await derive(password, salt, 64) as Buffer;
  return timingSafeEqual(key, Buffer.from(stored, 'hex')) && Boolean(hash);
}
