import type { Context } from 'hono';
import type { z } from 'zod';
import { Galat } from './konteks.ts';

/** Baca dan validasi badan JSON; 400 bila bukan JSON, 422 bila tidak sesuai skema. */
export async function bacaJson<T extends z.ZodType>(c: Context, skema: T): Promise<z.infer<T>> {
  let badan: unknown;
  try {
    badan = await c.req.json();
  } catch {
    throw new Galat(400, 'Badan permintaan harus JSON');
  }
  const r = skema.safeParse(badan);
  if (!r.success) throw new Galat(422, 'Data tidak valid', { masalah: ringkasMasalah(r.error) });
  return r.data;
}

export function ringkasMasalah(e: z.ZodError) {
  return e.issues.slice(0, 50).map((i) => ({ jalur: i.path.join('.'), pesan: i.message }));
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function pastikanUuid(id: string, apa = 'Data'): string {
  if (!UUID.test(id)) throw new Galat(404, `${apa} tidak ditemukan`);
  return id;
}
