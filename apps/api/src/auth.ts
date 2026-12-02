// Autentikasi berbasis sesi (cookie httpOnly) dan manajemen akun.
import { Hono, type Context, type MiddlewareHandler } from 'hono';
import { getCookie, setCookie, deleteCookie } from 'hono/cookie';
import { z } from 'zod';
import { Galat, type Env, type Konteks, type Pengguna } from './konteks.ts';
import { cocokSandi, hashSandi, hashToken, sandiLemah, tokenBaru } from './sandi.ts';
import { bacaJson, pastikanUuid } from './util.ts';

const COOKIE = 'sesi';
const UMUR_SESI_HARI = 30;

const Surel = z.string().trim().toLowerCase().email().max(200);
const DataDaftar = z.object({ surel: Surel, nama: z.string().trim().min(1).max(200), sandi: z.string() });
const DataMasuk = z.object({ surel: Surel, sandi: z.string().max(200) });

function ipKlien(c: Context, k: Konteks): string {
  if (k.percayaiProxy) {
    const xff = c.req.header('x-forwarded-for');
    if (xff) return xff.split(',')[0]!.trim();
  }
  const env = c.env as { incoming?: { socket?: { remoteAddress?: string } } } | undefined;
  return env?.incoming?.socket?.remoteAddress ?? 'lokal';
}

/** Pembatas percobaan masuk sederhana di memori: 10 kegagalan per 15 menit per IP+surel. */
class PembatasMasuk {
  #gagal = new Map<string, { n: number; sampai: number }>();
  periksa(kunci: string) {
    const e = this.#gagal.get(kunci);
    if (e && e.sampai > Date.now() && e.n >= 10) throw new Galat(429, 'Terlalu banyak percobaan masuk. Coba lagi beberapa menit lagi.');
  }
  catatGagal(kunci: string) {
    const e = this.#gagal.get(kunci);
    if (!e || e.sampai < Date.now()) this.#gagal.set(kunci, { n: 1, sampai: Date.now() + 15 * 60_000 });
    else e.n++;
  }
  bersihkan(kunci: string) { this.#gagal.delete(kunci); }
}

async function buatSesi(c: Context, k: Konteks, penggunaId: string) {
  const token = tokenBaru();
  await k.db.query(
    `insert into sesi (id, pengguna_id, kedaluwarsa) values ($1, $2, now() + interval '${UMUR_SESI_HARI} days')`,
    [hashToken(token), penggunaId],
  );
  setCookie(c, COOKIE, token, {
    httpOnly: true, sameSite: 'Lax', secure: k.produksi, path: '/', maxAge: UMUR_SESI_HARI * 86400,
  });
}

async function buatPengguna(k: Konteks, d: z.infer<typeof DataDaftar>, admin: boolean): Promise<Pengguna> {
  const lemah = sandiLemah(d.sandi);
  if (lemah) throw new Galat(422, lemah);
  const ada = await k.db.query('select 1 from pengguna where surel = $1', [d.surel]);
  if (ada.length) throw new Galat(409, 'Surel sudah terdaftar');
  const [p] = await k.db.query<Pengguna>(
    'insert into pengguna (surel, nama, hash_sandi, admin) values ($1, $2, $3, $4) returning id, surel, nama, admin',
    [d.surel, d.nama, await hashSandi(d.sandi), admin],
  );
  return p!;
}

/** Middleware: isi c.var.pengguna dari cookie sesi; 401 bila tidak masuk. */
export function wajibMasuk(k: Konteks): MiddlewareHandler<Env> {
  return async (c, next) => {
    const token = getCookie(c, COOKIE);
    if (!token) throw new Galat(401, 'Belum masuk');
    const [baris] = await k.db.query<Pengguna & { sisa_detik: number }>(
      `select p.id, p.surel, p.nama, p.admin, extract(epoch from (s.kedaluwarsa - now()))::float8 as sisa_detik
         from sesi s join pengguna p on p.id = s.pengguna_id
        where s.id = $1 and s.kedaluwarsa > now() and p.aktif`,
      [hashToken(token)],
    );
    if (!baris) {
      deleteCookie(c, COOKIE, { path: '/' });
      throw new Galat(401, 'Sesi berakhir, silakan masuk kembali');
    }
    // Perpanjang sesi yang sudah lewat separuh umurnya.
    if (baris.sisa_detik < (UMUR_SESI_HARI * 86400) / 2) {
      await k.db.query(`update sesi set kedaluwarsa = now() + interval '${UMUR_SESI_HARI} days' where id = $1`, [hashToken(token)]);
    }
    const { sisa_detik: _, ...pengguna } = baris;
    c.set('pengguna', pengguna);
    await next();
  };
}

export function ruteAuth(k: Konteks) {
  const r = new Hono<Env>();
  const pembatas = new PembatasMasuk();

  // Pendaftaran: pengguna pertama otomatis menjadi admin. Setelah itu hanya
  // bila pendaftaran terbuka; selain itu akun dibuat admin lewat /api/pengguna.
  r.post('/daftar', async (c) => {
    const d = await bacaJson(c, DataDaftar);
    const p = await k.db.transaksi(async (tx) => {
      const [{ n }] = await tx.query<{ n: number }>('select count(*)::int as n from pengguna');
      if (n > 0 && !k.pendaftaranTerbuka) throw new Galat(403, 'Pendaftaran ditutup. Minta admin membuatkan akun.');
      return buatPengguna({ ...k, db: tx }, d, n === 0);
    });
    await buatSesi(c, k, p.id);
    return c.json({ pengguna: p }, 201);
  });

  r.post('/masuk', async (c) => {
    const d = await bacaJson(c, DataMasuk);
    const kunci = `${ipKlien(c, k)}|${d.surel}`;
    pembatas.periksa(kunci);
    const [p] = await k.db.query<Pengguna & { hash_sandi: string; aktif: boolean }>(
      'select id, surel, nama, admin, hash_sandi, aktif from pengguna where surel = $1', [d.surel]);
    // Selalu hitung hash agar waktu respons tidak membocorkan keberadaan akun.
    const cocok = await cocokSandi(d.sandi, p?.hash_sandi ?? 'scrypt$16384$8$1$AAAAAAAAAAAAAAAAAAAAAA$AAAA');
    if (!p || !cocok || !p.aktif) {
      pembatas.catatGagal(kunci);
      throw new Galat(401, 'Surel atau kata sandi salah');
    }
    pembatas.bersihkan(kunci);
    await buatSesi(c, k, p.id);
    return c.json({ pengguna: { id: p.id, surel: p.surel, nama: p.nama, admin: p.admin } });
  });

  r.post('/keluar', async (c) => {
    const token = getCookie(c, COOKIE);
    if (token) await k.db.query('delete from sesi where id = $1', [hashToken(token)]);
    deleteCookie(c, COOKIE, { path: '/' });
    return c.json({ ok: true });
  });

  r.get('/saya', wajibMasuk(k), (c) => c.json({ pengguna: c.var.pengguna }));

  r.post('/ganti-sandi', wajibMasuk(k), async (c) => {
    const d = await bacaJson(c, z.object({ sandiLama: z.string(), sandiBaru: z.string() }));
    const [p] = await k.db.query<{ hash_sandi: string }>('select hash_sandi from pengguna where id = $1', [c.var.pengguna.id]);
    if (!(await cocokSandi(d.sandiLama, p!.hash_sandi))) throw new Galat(401, 'Kata sandi lama salah');
    const lemah = sandiLemah(d.sandiBaru);
    if (lemah) throw new Galat(422, lemah);
    await k.db.transaksi(async (tx) => {
      await tx.query('update pengguna set hash_sandi = $1 where id = $2', [await hashSandi(d.sandiBaru), c.var.pengguna.id]);
      // Keluarkan semua sesi lain.
      await tx.query('delete from sesi where pengguna_id = $1 and id <> $2', [c.var.pengguna.id, hashToken(getCookie(c, COOKIE)!)]);
    });
    return c.json({ ok: true });
  });

  return r;
}

/** Manajemen akun oleh admin global. */
export function rutePengguna(k: Konteks) {
  const r = new Hono<Env>();
  r.use('*', wajibMasuk(k));

  // Daftar pengguna aktif (nama dan surel) untuk menambahkan anggota proyek.
  // Admin dengan ?semua=1 juga melihat akun nonaktif untuk pengelolaan akun.
  r.get('/', async (c) => {
    const q = (c.req.query('cari') ?? '').trim().toLowerCase();
    const semua = c.req.query('semua') === '1' && c.var.pengguna.admin;
    const baris = await k.db.query<Pengguna & { aktif: boolean }>(
      `select id, surel, nama, admin, aktif from pengguna
        where ($3 or aktif) and ($1 = '' or lower(nama) like $2 or surel like $2)
        order by aktif desc, nama limit ${semua ? 500 : 50}`, [q, `%${q}%`, semua]);
    return c.json({ pengguna: semua ? baris : baris.map(({ aktif: _, ...p }) => p) });
  });

  // Reset kata sandi oleh admin (pengganti "lupa kata sandi" tanpa layanan surel).
  // Semua sesi pengguna itu diakhiri; sampaikan sandi sementara secara langsung.
  r.post('/:id/reset-sandi', async (c) => {
    if (!c.var.pengguna.admin) throw new Galat(403, 'Hanya admin yang dapat mereset kata sandi');
    const id = pastikanUuid(c.req.param('id'), 'Pengguna');
    const { sandiBaru } = await bacaJson(c, z.object({ sandiBaru: z.string() }));
    const lemah = sandiLemah(sandiBaru);
    if (lemah) throw new Galat(422, lemah);
    const hasil = await k.db.transaksi(async (tx) => {
      const [p] = await tx.query<Pengguna>('update pengguna set hash_sandi = $2 where id = $1 returning id, surel, nama, admin', [id, await hashSandi(sandiBaru)]);
      if (!p) throw new Galat(404, 'Pengguna tidak ditemukan');
      await tx.query('delete from sesi where pengguna_id = $1', [id]);
      return p;
    });
    return c.json({ pengguna: hasil });
  });

  r.post('/', async (c) => {
    if (!c.var.pengguna.admin) throw new Galat(403, 'Hanya admin yang dapat membuat akun');
    const d = await bacaJson(c, DataDaftar.extend({ admin: z.boolean().optional() }));
    const p = await buatPengguna(k, d, d.admin ?? false);
    return c.json({ pengguna: p }, 201);
  });

  r.patch('/:id', async (c) => {
    if (!c.var.pengguna.admin) throw new Galat(403, 'Hanya admin yang dapat mengubah akun');
    pastikanUuid(c.req.param('id'), 'Pengguna');
    const d = await bacaJson(c, z.object({ aktif: z.boolean().optional(), admin: z.boolean().optional() }));
    if (c.req.param('id') === c.var.pengguna.id && (d.aktif === false || d.admin === false)) {
      throw new Galat(422, 'Admin tidak dapat menonaktifkan atau mencabut hak adminnya sendiri');
    }
    const [p] = await k.db.query<Pengguna>(
      `update pengguna set aktif = coalesce($2, aktif), admin = coalesce($3, admin) where id = $1
       returning id, surel, nama, admin`, [c.req.param('id'), d.aktif ?? null, d.admin ?? null]);
    if (!p) throw new Galat(404, 'Pengguna tidak ditemukan');
    if (d.aktif === false) await k.db.query('delete from sesi where pengguna_id = $1', [p.id]);
    return c.json({ pengguna: p });
  });

  return r;
}
