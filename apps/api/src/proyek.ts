// Proyek publikasi: konten, anggota/peran, revisi, bab, dan kunci per bab.
//
// Konflik dideteksi per bagian, bukan per dokumen: setiap penyimpanan mencatat
// versi terakhir bagian yang diubah (versi_bagian). Klien mengirim versiDasar,
// yaitu versi yang menjadi dasar suntingannya; penyimpanan ditolak (409) hanya
// bila bagian yang sama sudah diubah orang lain setelah versiDasar. Dengan
// begitu dua orang bisa menyunting metadata dan bab berbeda bersamaan.
import fs from 'node:fs';
import path from 'node:path';
import { Hono } from 'hono';
import { z } from 'zod';
import {
  Publikasi, Bab, BagianTambahan, Blok, Gaya, Metadata, PeranTim, Pengantar, Penutup, Teks,
  asetDirujuk, idBaru, metadataSeri, publikasiBaru, SERI,
} from '@publikasi-bps/model';
import type { Db } from './db.ts';
import { json } from './db.ts';
import { wajibMasuk } from './auth.ts';
import { Galat, TINGKAT_PERAN, type Env, type Konteks, type Peran, type Pengguna } from './konteks.ts';
import { bacaJson, pastikanUuid, ringkasMasalah } from './util.ts';

const MENIT_KUNCI = 5;

export interface BarisProyek {
  id: string;
  judul: string;
  data: Publikasi;
  versi: number;
  versi_bagian: Record<string, number>;
}

/** Peran pengguna di proyek; 404 (bukan 403) bila bukan anggota agar keberadaan proyek tidak bocor. */
export async function aksesProyek(db: Db, proyekId: string, pengguna: Pengguna, minimal: Peran): Promise<Peran> {
  pastikanUuid(proyekId, 'Proyek');
  const [a] = await db.query<{ peran: Peran }>(
    'select peran from anggota where proyek_id = $1 and pengguna_id = $2', [proyekId, pengguna.id]);
  if (!a) throw new Galat(404, 'Proyek tidak ditemukan');
  if (TINGKAT_PERAN[a.peran] < TINGKAT_PERAN[minimal]) {
    throw new Galat(403, `Tindakan ini memerlukan peran ${minimal} atau lebih tinggi (peran Anda: ${a.peran})`);
  }
  return a.peran;
}

async function muat(db: Db, id: string, kunciBaris = false): Promise<BarisProyek> {
  const [p] = await db.query<BarisProyek>(
    `select id, judul, data, versi, versi_bagian from proyek where id = $1${kunciBaris ? ' for update' : ''}`, [id]);
  if (!p) throw new Galat(404, 'Proyek tidak ditemukan');
  return p;
}

function cekKonflik(p: BarisProyek, versiDasar: number, bagian: string[]) {
  const bentrok = bagian.filter((b) => (p.versi_bagian[b] ?? 0) > versiDasar);
  if (bentrok.length) {
    throw new Galat(409, 'Bagian ini sudah diubah orang lain. Muat ulang lalu ulangi perubahan Anda.', { versi: p.versi, bagian: bentrok });
  }
}

export function judulLengkap(d: Publikasi): string {
  return d.meta.judulLengkap ?? [d.meta.judul, d.meta.wilayah, d.meta.tahunJudul].filter(Boolean).join(' ');
}

/** Validasi, periksa rujukan aset, naikkan versi, catat revisi. */
async function simpan(tx: Db, p: BarisProyek, dataBaru: unknown, bagian: string[], pengguna: Pengguna, ringkasan: string) {
  const r = Publikasi.safeParse(dataBaru);
  if (!r.success) throw new Galat(422, 'Konten tidak sesuai skema publikasi', { masalah: ringkasMasalah(r.error) });
  const data = r.data;
  const ids = new Set(data.bab.map((b) => b.id));
  if (ids.size !== data.bab.length) throw new Galat(422, 'Id bab harus unik');

  const dirujuk = [...asetDirujuk(data)];
  if (dirujuk.length) {
    const ada = new Set((await tx.query<{ jalur: string }>(
      `select 'aset/' || id || '.' || ekstensi as jalur from aset where proyek_id = $1`, [p.id])).map((a) => a.jalur));
    const hilang = dirujuk.filter((j) => !ada.has(j));
    if (hilang.length) throw new Galat(422, 'Konten merujuk aset yang tidak ada di proyek', { aset: hilang });
  }

  const versi = p.versi + 1;
  const vb = { ...p.versi_bagian };
  for (const b of bagian) vb[b] = versi;
  await tx.query(
    'update proyek set data = $2, versi = $3, versi_bagian = $4, judul = $5, diubah = now() where id = $1',
    [p.id, json(data), versi, json(vb), judulLengkap(data)]);
  await tx.query(
    'insert into revisi (proyek_id, versi, data, pengguna_id, ringkasan) values ($1, $2, $3, $4, $5)',
    [p.id, versi, json(data), pengguna.id, ringkasan]);
  return { versi, data };
}

/** Kunci bab aktif milik orang lain, atau null. */
async function kunciOrangLain(db: Db, proyekId: string, babId: string, penggunaId: string) {
  const [k] = await db.query<{ pengguna_id: string; nama: string; kedaluwarsa: string }>(
    `select k.pengguna_id, p.nama, k.kedaluwarsa from kunci_bab k join pengguna p on p.id = k.pengguna_id
      where k.proyek_id = $1 and k.bab_id = $2 and k.kedaluwarsa > now() and k.pengguna_id <> $3`,
    [proyekId, babId, penggunaId]);
  return k ?? null;
}

const galatTerkunci = (k: { nama: string; kedaluwarsa: string }) =>
  new Galat(423, `Bab sedang disunting oleh ${k.nama}`, { oleh: k.nama, sampai: k.kedaluwarsa });

// Bagian dokumen yang dapat diubah lewat PATCH (selain bab).
const Ubahan = z.object({
  meta: Metadata.optional(),
  gaya: Gaya.optional(),
  kover: z.object({ depan: z.string().optional(), belakang: z.string().optional() }).nullable().optional(),
  logoBps: z.string().nullable().optional(),
  tim: z.array(PeranTim).optional(),
  sambutan: Pengantar.extend({ judul: z.string().optional() }).nullable().optional(),
  kataPengantar: Pengantar.optional(),
  abstraksi: z.array(Teks).nullable().optional(),
  penjelasanUmum: z.boolean().optional(),
  singkatan: z.array(z.object({ singkatan: z.string().trim().min(1).max(300), kepanjangan: z.string().trim().min(1).max(300) })).nullable().optional(),
  bagianTambahan: z.array(BagianTambahan).nullable().optional(),
  penutup: Penutup.nullable().optional(),
}).strict();

const IsiBab = z.object({
  judul: z.string().min(1).max(500),
  anakJudul: z.string().trim().max(300).nullable().optional(),
  pembatas: z.string().nullable().optional(),
  balikPembatas: z.array(Blok).optional(),
  blok: z.array(Blok),
});

export function ruteProyek(k: Konteks) {
  const r = new Hono<Env>();
  r.use('*', wajibMasuk(k));

  // --- Daftar dan buat ------------------------------------------------------

  r.get('/', async (c) => {
    const baris = await k.db.query(
      `select p.id, p.judul, p.versi, p.diubah, a.peran from proyek p
         join anggota a on a.proyek_id = p.id and a.pengguna_id = $1
        order by p.diubah desc`, [c.var.pengguna.id]);
    return c.json({ proyek: baris });
  });

  // Profil kantor dan daftar seri untuk formulir publikasi baru.
  r.get('/~/seri', (c) => c.json({ kantor: k.kantor, seri: SERI }));

  r.post('/', async (c) => {
    const badan = await bacaJson(c, z.union([
      // Dari seri publikasi rutin: judul, katalog, dan penerbit diisi dari profil kantor.
      z.object({
        seri: z.string().max(60),
        tahunTerbit: z.number().int().min(1945).max(2200),
        kecamatan: z.string().trim().max(200).optional(),
        kodeKecamatan: z.string().trim().regex(/^\d{7}$/, 'Kode kecamatan 7 digit').optional(),
        judul: z.string().trim().max(300).optional(),
      }),
      z.object({
        judul: z.string().trim().min(1).max(300),
        wilayah: z.string().trim().max(200).optional(),
        tahunJudul: z.string().trim().min(1).max(50),
        tahunTerbit: z.number().int().min(1945).max(2200),
        penerbit: z.string().trim().min(1).max(300),
        kotaPenerbit: z.string().trim().max(200).optional(),
      }),
    ]));
    let data;
    if ('seri' in badan) {
      if (!SERI.some((s) => s.id === badan.seri)) throw new Galat(422, 'Seri publikasi tidak dikenal');
      const m = metadataSeri(badan, k.kantor);
      data = publikasiBaru({
        judul: m.judul, wilayah: m.wilayah, tahunJudul: m.tahunJudul, tahunTerbit: badan.tahunTerbit,
        penerbit: k.kantor.penerbit.nama, penerbitLengkap: k.kantor.penerbit, meta: m,
      });
      // Seri Dalam Angka: tata letak seri (A5, nomor tabel per subbab, tabel berlatar oranye).
      if (badan.seri.startsWith('dalam-angka')) {
        data.gaya = { ...data.gaya, kertas: 'A5', tataLetak: 'dalam-angka', penomoranTabelGambar: 'per-subbab', gayaTabel: 'dalam-angka', ornamen: 'sudut' };
      }
      // Statistik Daerah: majalah dua kolom, B5, pembatas otomatis. Statistik/Indikator Kesra: laporan klasik, B5 JIS.
      if (badan.seri === 'statistik-daerah') data.gaya = { ...data.gaya, kertas: 'B5-ISO', tataLetak: 'majalah', pembatasOtomatis: true, penomoranTabelGambar: undefined, gayaTabel: undefined, fontTeks: 'Calibri Light', fontJudul: 'Calibri' };
      if (badan.seri === 'statistik-kesra') data.gaya = { ...data.gaya, kertas: 'B5-JIS', tataLetak: 'laporan', nomorBab: 'romawi', penomoranTabelGambar: undefined, gayaTabel: undefined, fontTeks: 'Calibri', fontJudul: 'Calibri' };
      // Kecamatan Dalam Angka: aksen kuning, running title di footer, gambar bernomor urut sepanjang buku.
      if (badan.seri === 'dalam-angka-kecamatan') {
        data.gaya = { ...data.gaya, tataLetak: 'dalam-angka-kecamatan', ornamen: 'polos', fontTeks: 'Segoe UI', fontJudul: 'Segoe UI' };
      }
    } else {
      data = publikasiBaru(badan);
    }
    const id = await k.db.transaksi(async (tx) => {
      const [p] = await tx.query<{ id: string }>(
        'insert into proyek (judul, data, versi_bagian, dibuat_oleh) values ($1, $2, $3, $4) returning id',
        [judulLengkap(data), json(data), json({}), c.var.pengguna.id]);
      await tx.query(`insert into anggota (proyek_id, pengguna_id, peran) values ($1, $2, 'pemilik')`, [p!.id, c.var.pengguna.id]);
      await tx.query(
        'insert into revisi (proyek_id, versi, data, pengguna_id, ringkasan) values ($1, 1, $2, $3, $4)',
        [p!.id, json(data), c.var.pengguna.id, 'Proyek dibuat']);
      return p!.id;
    });
    return c.json({ id, versi: 1, data }, 201);
  });

  r.get('/:id', async (c) => {
    const id = c.req.param('id');
    const peran = await aksesProyek(k.db, id, c.var.pengguna, 'pembaca');
    const p = await muat(k.db, id);
    const kunci = await k.db.query(
      `select k.bab_id as "babId", k.pengguna_id as "penggunaId", u.nama, k.kedaluwarsa as sampai
         from kunci_bab k join pengguna u on u.id = k.pengguna_id
        where k.proyek_id = $1 and k.kedaluwarsa > now()`, [id]);
    return c.json({ id: p.id, judul: p.judul, versi: p.versi, versiBagian: p.versi_bagian, data: p.data, peran, kunci });
  });

  r.delete('/:id', async (c) => {
    const id = c.req.param('id');
    await aksesProyek(k.db, id, c.var.pengguna, 'pemilik');
    await k.db.query('delete from proyek where id = $1', [id]);
    fs.rmSync(path.join(k.dataDir, 'aset', id), { recursive: true, force: true });
    return c.json({ ok: true });
  });

  // --- Ubah bagian non-bab --------------------------------------------------

  r.patch('/:id', async (c) => {
    const id = c.req.param('id');
    await aksesProyek(k.db, id, c.var.pengguna, 'penyunting');
    const { versiDasar, ubah } = await bacaJson(c, z.object({ versiDasar: z.number().int(), ubah: Ubahan }));
    const kunciUbah = Object.keys(ubah);
    if (!kunciUbah.length) throw new Galat(422, 'Tidak ada perubahan');
    const hasil = await k.db.transaksi(async (tx) => {
      const p = await muat(tx, id, true);
      cekKonflik(p, versiDasar, kunciUbah);
      const data: Record<string, unknown> = { ...p.data };
      for (const [kunci, nilai] of Object.entries(ubah)) {
        if (nilai === null) delete data[kunci];
        else data[kunci] = nilai;
      }
      return simpan(tx, p, data, kunciUbah, c.var.pengguna, `Ubah ${kunciUbah.join(', ')}`);
    });
    return c.json({ versi: hasil.versi });
  });

  // --- Bab ------------------------------------------------------------------

  r.post('/:id/bab', async (c) => {
    const id = c.req.param('id');
    await aksesProyek(k.db, id, c.var.pengguna, 'penyunting');
    const d = await bacaJson(c, z.object({ versiDasar: z.number().int(), judul: z.string().trim().min(1).max(500), posisi: z.number().int().min(0).optional() }));
    const babId = idBaru();
    const hasil = await k.db.transaksi(async (tx) => {
      const p = await muat(tx, id, true);
      cekKonflik(p, d.versiDasar, ['urutan-bab']);
      const bab = [...p.data.bab];
      bab.splice(d.posisi ?? bab.length, 0, { id: babId, judul: d.judul, blok: [] });
      return simpan(tx, p, { ...p.data, bab }, ['urutan-bab', `bab:${babId}`], c.var.pengguna, `Tambah bab "${d.judul}"`);
    });
    return c.json({ versi: hasil.versi, babId }, 201);
  });

  r.put('/:id/urutan-bab', async (c) => {
    const id = c.req.param('id');
    await aksesProyek(k.db, id, c.var.pengguna, 'penyunting');
    const d = await bacaJson(c, z.object({ versiDasar: z.number().int(), urutan: z.array(z.string()) }));
    const hasil = await k.db.transaksi(async (tx) => {
      const p = await muat(tx, id, true);
      cekKonflik(p, d.versiDasar, ['urutan-bab']);
      const peta = new Map(p.data.bab.map((b) => [b.id, b]));
      if (d.urutan.length !== peta.size || !d.urutan.every((x) => peta.has(x)) || new Set(d.urutan).size !== peta.size) {
        throw new Galat(422, 'Urutan harus memuat setiap id bab tepat satu kali');
      }
      return simpan(tx, p, { ...p.data, bab: d.urutan.map((x) => peta.get(x)!) }, ['urutan-bab'], c.var.pengguna, 'Ubah urutan bab');
    });
    return c.json({ versi: hasil.versi });
  });

  // Isi bab: wajib memegang kunci bab (semua peran), agar suntingan tidak saling menimpa.
  r.put('/:id/bab/:babId', async (c) => {
    const id = c.req.param('id');
    const babId = c.req.param('babId');
    await aksesProyek(k.db, id, c.var.pengguna, 'penulis');
    const d = await bacaJson(c, z.object({ versiDasar: z.number().int(), bab: IsiBab }));
    const hasil = await k.db.transaksi(async (tx) => {
      const p = await muat(tx, id, true);
      const i = p.data.bab.findIndex((b) => b.id === babId);
      if (i < 0) throw new Galat(404, 'Bab tidak ditemukan');
      const [kunci] = await tx.query(
        'select 1 from kunci_bab where proyek_id = $1 and bab_id = $2 and pengguna_id = $3 and kedaluwarsa > now()',
        [id, babId, c.var.pengguna.id]);
      if (!kunci) {
        const lain = await kunciOrangLain(tx, id, babId, c.var.pengguna.id);
        if (lain) throw galatTerkunci(lain);
        throw new Galat(428, 'Kunci bab dulu sebelum menyimpan (POST …/kunci)');
      }
      cekKonflik(p, d.versiDasar, [`bab:${babId}`]);
      const bab = [...p.data.bab];
      const baru: Bab = { id: babId, judul: d.bab.judul, blok: d.bab.blok };
      if (d.bab.pembatas) baru.pembatas = d.bab.pembatas;
      if (d.bab.balikPembatas?.length) baru.balikPembatas = d.bab.balikPembatas;
      bab[i] = baru;
      // Perpanjang kunci saat menyimpan.
      await tx.query(`update kunci_bab set kedaluwarsa = now() + interval '${MENIT_KUNCI} minutes' where proyek_id = $1 and bab_id = $2`, [id, babId]);
      return simpan(tx, p, { ...p.data, bab }, [`bab:${babId}`], c.var.pengguna, `Sunting bab "${d.bab.judul}"`);
    });
    return c.json({ versi: hasil.versi });
  });

  r.delete('/:id/bab/:babId', async (c) => {
    const id = c.req.param('id');
    const babId = c.req.param('babId');
    await aksesProyek(k.db, id, c.var.pengguna, 'penyunting');
    const versiDasar = Number(c.req.query('versiDasar'));
    if (!Number.isInteger(versiDasar)) throw new Galat(422, 'Parameter versiDasar wajib');
    const hasil = await k.db.transaksi(async (tx) => {
      const p = await muat(tx, id, true);
      const target = p.data.bab.find((b) => b.id === babId);
      if (!target) throw new Galat(404, 'Bab tidak ditemukan');
      const lain = await kunciOrangLain(tx, id, babId, c.var.pengguna.id);
      if (lain && c.req.query('paksa') !== '1') throw galatTerkunci(lain);
      cekKonflik(p, versiDasar, ['urutan-bab', `bab:${babId}`]);
      await tx.query('delete from kunci_bab where proyek_id = $1 and bab_id = $2', [id, babId]);
      return simpan(tx, p, { ...p.data, bab: p.data.bab.filter((b) => b.id !== babId) }, ['urutan-bab', `bab:${babId}`], c.var.pengguna, `Hapus bab "${target.judul}"`);
    });
    return c.json({ versi: hasil.versi });
  });

  // --- Kunci bab -------------------------------------------------------------

  r.post('/:id/bab/:babId/kunci', async (c) => {
    const id = c.req.param('id');
    const babId = c.req.param('babId');
    const peran = await aksesProyek(k.db, id, c.var.pengguna, 'penulis');
    const paksa = c.req.query('paksa') === '1';
    if (paksa && TINGKAT_PERAN[peran] < TINGKAT_PERAN.penyunting) throw new Galat(403, 'Hanya penyunting yang dapat mengambil alih kunci');
    const hasil = await k.db.transaksi(async (tx) => {
      const p = await muat(tx, id, true); // serialisasi perebutan kunci per proyek
      if (!p.data.bab.some((b) => b.id === babId)) throw new Galat(404, 'Bab tidak ditemukan');
      const lain = await kunciOrangLain(tx, id, babId, c.var.pengguna.id);
      if (lain && !paksa) throw galatTerkunci(lain);
      const [kunci] = await tx.query<{ sampai: string }>(
        `insert into kunci_bab (proyek_id, bab_id, pengguna_id, kedaluwarsa)
         values ($1, $2, $3, now() + interval '${MENIT_KUNCI} minutes')
         on conflict (proyek_id, bab_id) do update set pengguna_id = excluded.pengguna_id, kedaluwarsa = excluded.kedaluwarsa
         returning kedaluwarsa as sampai`, [id, babId, c.var.pengguna.id]);
      return { sampai: kunci!.sampai, versi: p.versi };
    });
    return c.json(hasil);
  });

  r.delete('/:id/bab/:babId/kunci', async (c) => {
    const id = c.req.param('id');
    await aksesProyek(k.db, id, c.var.pengguna, 'penulis');
    await k.db.query('delete from kunci_bab where proyek_id = $1 and bab_id = $2 and pengguna_id = $3',
      [id, c.req.param('babId'), c.var.pengguna.id]);
    return c.json({ ok: true });
  });

  // --- Anggota ----------------------------------------------------------------

  r.get('/:id/anggota', async (c) => {
    const id = c.req.param('id');
    await aksesProyek(k.db, id, c.var.pengguna, 'pembaca');
    const baris = await k.db.query(
      `select u.id, u.nama, u.surel, a.peran from anggota a join pengguna u on u.id = a.pengguna_id
        where a.proyek_id = $1 order by u.nama`, [id]);
    return c.json({ anggota: baris });
  });

  r.put('/:id/anggota/:penggunaId', async (c) => {
    const id = c.req.param('id');
    const target = pastikanUuid(c.req.param('penggunaId'), 'Pengguna');
    await aksesProyek(k.db, id, c.var.pengguna, 'pemilik');
    const { peran } = await bacaJson(c, z.object({ peran: z.enum(['pemilik', 'penyunting', 'penulis', 'pembaca']) }));
    await k.db.transaksi(async (tx) => {
      const [u] = await tx.query('select 1 from pengguna where id = $1 and aktif', [target]);
      if (!u) throw new Galat(404, 'Pengguna tidak ditemukan');
      await tx.query(
        `insert into anggota (proyek_id, pengguna_id, peran) values ($1, $2, $3)
         on conflict (proyek_id, pengguna_id) do update set peran = excluded.peran`, [id, target, peran]);
      await pastikanAdaPemilik(tx, id);
    });
    return c.json({ ok: true });
  });

  r.delete('/:id/anggota/:penggunaId', async (c) => {
    const id = c.req.param('id');
    const target = pastikanUuid(c.req.param('penggunaId'), 'Pengguna');
    // Anggota boleh keluar sendiri; selain itu hanya pemilik.
    await aksesProyek(k.db, id, c.var.pengguna, target === c.var.pengguna.id ? 'pembaca' : 'pemilik');
    await k.db.transaksi(async (tx) => {
      await tx.query('delete from anggota where proyek_id = $1 and pengguna_id = $2', [id, target]);
      await tx.query('delete from kunci_bab where proyek_id = $1 and pengguna_id = $2', [id, target]);
      await pastikanAdaPemilik(tx, id);
    });
    return c.json({ ok: true });
  });

  // --- Revisi -------------------------------------------------------------------

  r.get('/:id/revisi', async (c) => {
    const id = c.req.param('id');
    await aksesProyek(k.db, id, c.var.pengguna, 'pembaca');
    const baris = await k.db.query(
      `select r.versi, r.ringkasan, r.dibuat, u.nama as pengguna from revisi r
         left join pengguna u on u.id = r.pengguna_id
        where r.proyek_id = $1 order by r.versi desc limit 200`, [id]);
    return c.json({ revisi: baris });
  });

  r.get('/:id/revisi/:versi', async (c) => {
    const id = c.req.param('id');
    await aksesProyek(k.db, id, c.var.pengguna, 'pembaca');
    const [rev] = await k.db.query('select versi, data, ringkasan, dibuat from revisi where proyek_id = $1 and versi = $2',
      [id, Number(c.req.param('versi')) || 0]);
    if (!rev) throw new Galat(404, 'Revisi tidak ditemukan');
    return c.json(rev);
  });

  r.post('/:id/revisi/:versi/pulihkan', async (c) => {
    const id = c.req.param('id');
    await aksesProyek(k.db, id, c.var.pengguna, 'penyunting');
    const versiLama = Number(c.req.param('versi')) || 0;
    const hasil = await k.db.transaksi(async (tx) => {
      const p = await muat(tx, id, true);
      const [rev] = await tx.query<{ data: Publikasi }>('select data from revisi where proyek_id = $1 and versi = $2', [id, versiLama]);
      if (!rev) throw new Galat(404, 'Revisi tidak ditemukan');
      const terkunci = await tx.query<{ nama: string; kedaluwarsa: string }>(
        `select u.nama, k.kedaluwarsa from kunci_bab k join pengguna u on u.id = k.pengguna_id
          where k.proyek_id = $1 and k.kedaluwarsa > now() and k.pengguna_id <> $2`, [id, c.var.pengguna.id]);
      if (terkunci.length) throw galatTerkunci(terkunci[0]!);
      const bagian = ['urutan-bab', ...Object.keys(rev.data), ...p.data.bab.map((b) => `bab:${b.id}`), ...rev.data.bab.map((b) => `bab:${b.id}`)];
      return simpan(tx, p, rev.data, bagian, c.var.pengguna, `Pulihkan revisi ${versiLama}`);
    });
    return c.json({ versi: hasil.versi });
  });

  return r;
}

async function pastikanAdaPemilik(tx: Db, proyekId: string) {
  const [{ n }] = await tx.query<{ n: number }>(
    `select count(*)::int as n from anggota where proyek_id = $1 and peran = 'pemilik'`, [proyekId]);
  if (n === 0) throw new Galat(422, 'Proyek harus memiliki minimal satu pemilik');
}
