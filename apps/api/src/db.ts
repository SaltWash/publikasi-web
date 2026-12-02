// Lapisan database tipis di atas PostgreSQL.
// - DATABASE_URL diisi  → PostgreSQL sungguhan (node-postgres)
// - DATABASE_URL kosong → PGlite (PostgreSQL dalam proses) untuk pengembangan/uji
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export interface Db {
  query<T = any>(sql: string, params?: unknown[]): Promise<T[]>;
  /** Jalankan fn dalam satu transaksi; rollback bila melempar. */
  transaksi<T>(fn: (tx: Db) => Promise<T>): Promise<T>;
  tutup(): Promise<void>;
}

/** Parameter jsonb selalu dikirim sebagai teks JSON agar perilaku kedua driver sama. */
export const json = (v: unknown) => JSON.stringify(v);

async function bukaPglite(dataDir?: string): Promise<Db> {
  const { PGlite } = await import('@electric-sql/pglite');
  const pg = await PGlite.create(dataDir);
  const bungkus = (q: { query: (s: string, p?: unknown[]) => Promise<{ rows: any[] }> }): Db => ({
    async query(sql, params) { return (await q.query(sql, params)).rows; },
    async transaksi(fn) {
      // PGlite tidak mendukung transaksi bersarang; panggilan di dalam transaksi memakai tx yang sama.
      if (q !== pg) return fn(bungkus(q));
      return pg.transaction((tx) => fn(bungkus(tx)));
    },
    async tutup() { await pg.close(); },
  });
  return bungkus(pg);
}

async function bukaPostgres(url: string): Promise<Db> {
  const { default: pgmod } = await import('pg');
  const pool = new pgmod.Pool({ connectionString: url, max: 10 });
  const dari = (c: { query: (s: string, p?: unknown[]) => Promise<{ rows: any[] }> }, dalamTx: boolean): Db => ({
    async query(sql, params) { return (await c.query(sql, params as any[])).rows; },
    async transaksi(fn) {
      if (dalamTx) return fn(dari(c, true));
      const klien = await pool.connect();
      try {
        await klien.query('begin');
        const hasil = await fn(dari(klien, true));
        await klien.query('commit');
        return hasil;
      } catch (e) {
        await klien.query('rollback');
        throw e;
      } finally {
        klien.release();
      }
    },
    async tutup() { await pool.end(); },
  });
  return dari(pool, false);
}

const MIGRASI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../migrasi');

/** Terapkan berkas migrasi/*.sql yang belum pernah dijalankan, berurutan menurut nama. */
export async function migrasi(db: Db): Promise<string[]> {
  await db.query('create table if not exists _migrasi (nama text primary key, dijalankan timestamptz not null default now())');
  const sudah = new Set((await db.query<{ nama: string }>('select nama from _migrasi')).map((r) => r.nama));
  const baru: string[] = [];
  for (const f of fs.readdirSync(MIGRASI).filter((f) => f.endsWith('.sql')).sort()) {
    if (sudah.has(f)) continue;
    const sql = fs.readFileSync(path.join(MIGRASI, f), 'utf8');
    await db.transaksi(async (tx) => {
      for (const perintah of sql.split(/;\s*$/m).map((s) => s.trim()).filter(Boolean)) await tx.query(perintah);
      await tx.query('insert into _migrasi (nama) values ($1)', [f]);
    });
    baru.push(f);
  }
  return baru;
}

export async function bukaDb(opsi: { url?: string; dataDir?: string } = {}): Promise<Db> {
  const db = opsi.url ? await bukaPostgres(opsi.url) : await bukaPglite(opsi.dataDir);
  await migrasi(db);
  return db;
}
