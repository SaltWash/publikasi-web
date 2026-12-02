// Hash kata sandi dengan scrypt (bawaan Node, tanpa dependensi native).
import { randomBytes, scrypt as scryptCb, timingSafeEqual, createHash } from 'node:crypto';
import { promisify } from 'node:util';

const scrypt = promisify(scryptCb) as (pwd: string, salt: Buffer, len: number, opt: object) => Promise<Buffer>;
const N = 16384, R = 8, P = 1, PANJANG = 64;

export async function hashSandi(sandi: string): Promise<string> {
  const garam = randomBytes(16);
  const h = await scrypt(sandi, garam, PANJANG, { N, r: R, p: P, maxmem: 64 * 1024 * 1024 });
  return `scrypt$${N}$${R}$${P}$${garam.toString('base64url')}$${h.toString('base64url')}`;
}

export async function cocokSandi(sandi: string, tersimpan: string): Promise<boolean> {
  const [alg, n, r, p, garam, hash] = tersimpan.split('$');
  if (alg !== 'scrypt' || !garam || !hash) return false;
  const harap = Buffer.from(hash, 'base64url');
  const h = await scrypt(sandi, Buffer.from(garam, 'base64url'), harap.length, { N: Number(n), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024 });
  return h.length === harap.length && timingSafeEqual(h, harap);
}

/** Token sesi acak; yang disimpan di DB hanya hash-nya. */
export function tokenBaru(): string {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Syarat minimal kata sandi. */
export function sandiLemah(sandi: string): string | null {
  if (sandi.length < 10) return 'Kata sandi minimal 10 karakter';
  if (sandi.length > 200) return 'Kata sandi terlalu panjang';
  return null;
}
