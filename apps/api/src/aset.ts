// Unggah, pemeriksaan, dan penyajian aset (gambar, kover jadi, pembatas).
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { imageSize } from 'image-size';
import { asetDirujuk, ukuranHalamanCm, type Gaya } from '@publikasi-bps/model';
import { wajibMasuk } from './auth.ts';
import { aksesProyek } from './proyek.ts';
import { Galat, type Env, type Konteks } from './konteks.ts';
import { pastikanUuid } from './util.ts';

export const BATAS_UNGGAH = 25 * 1024 * 1024;

export type Penggunaan = 'kover-depan' | 'kover-belakang' | 'pembatas' | 'gambar' | 'logo';

export interface InfoBerkas {
  jenis: 'image/png' | 'image/jpeg' | 'image/svg+xml' | 'application/pdf';
  ekstensi: 'png' | 'jpg' | 'svg' | 'pdf';
  /** Piksel untuk raster; untuk PDF dalam poin (1/72 inci); untuk SVG satuan viewBox. */
  lebar: number | null;
  tinggi: number | null;
  vektor: boolean;
}

/** Kenali jenis berkas dari isinya (bukan dari nama/MIME kiriman klien). */
export function kenaliBerkas(b: Buffer): InfoBerkas {
  const awal = b.subarray(0, 8);
  if (awal[0] === 0x89 && awal.toString('latin1', 1, 4) === 'PNG') return raster(b, 'image/png', 'png');
  if (awal[0] === 0xff && awal[1] === 0xd8 && awal[2] === 0xff) return raster(b, 'image/jpeg', 'jpg');
  if (awal.toString('latin1', 0, 5) === '%PDF-') {
    const kepala = b.toString('latin1', 0, Math.min(b.length, 2_000_000));
    const m = /\/MediaBox\s*\[\s*(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)\s*\]/.exec(kepala);
    const lebar = m ? Number(m[3]) - Number(m[1]) : null;
    const tinggi = m ? Number(m[4]) - Number(m[2]) : null;
    return { jenis: 'application/pdf', ekstensi: 'pdf', lebar, tinggi, vektor: true };
  }
  const teks = b.toString('utf8', 0, Math.min(b.length, 4096)).replace(/^﻿/, '');
  if (/^\s*(<\?xml[\s\S]*?\?>\s*)?(<!--[\s\S]*?-->\s*|<!DOCTYPE[^>]*>\s*)*<svg[\s>]/i.test(teks)) {
    const isi = b.toString('utf8');
    // SVG disajikan kembali ke peramban; tolak konten aktif sejak awal.
    if (/<script|<foreignObject|\son[a-z]+\s*=|javascript:/i.test(isi)) {
      throw new Galat(422, 'SVG berisi skrip atau konten aktif; ekspor ulang sebagai SVG statis atau PNG/PDF');
    }
    let lebar: number | null = null, tinggi: number | null = null;
    try { const u = imageSize(b); lebar = u.width ?? null; tinggi = u.height ?? null; } catch { /* ukuran opsional */ }
    return { jenis: 'image/svg+xml', ekstensi: 'svg', lebar, tinggi, vektor: true };
  }
  throw new Galat(415, 'Jenis berkas tidak didukung. Gunakan PNG, JPEG, SVG, atau PDF.');
}

function raster(b: Buffer, jenis: InfoBerkas['jenis'], ekstensi: InfoBerkas['ekstensi']): InfoBerkas {
  let u;
  try { u = imageSize(b); } catch { throw new Galat(422, 'Berkas gambar rusak atau tidak dapat dibaca'); }
  return { jenis, ekstensi, lebar: u.width ?? null, tinggi: u.height ?? null, vektor: false };
}

export interface CatatanPeriksa { tingkat: 'wajib' | 'saran'; pesan: string }

/**
 * Pemeriksaan kecocokan berkas untuk penggunaannya. Kover dan pembatas mengisi
 * satu halaman penuh, jadi rasio harus sama dengan halaman dan resolusi cukup
 * untuk cetak (≥ 300 ppi; 150 ppi cukup untuk layar, Suplemen Bab 3).
 */
export function periksaBerkas(info: InfoBerkas, penggunaan: Penggunaan, gaya: Gaya | undefined): CatatanPeriksa[] {
  const c: CatatanPeriksa[] = [];
  const { lebar: Wcm, tinggi: Hcm } = ukuranHalamanCm(gaya);
  const halamanPenuh = penggunaan === 'kover-depan' || penggunaan === 'kover-belakang' || penggunaan === 'pembatas';
  if (halamanPenuh) {
    if (info.lebar && info.tinggi) {
      const rasio = info.lebar / info.tinggi, harap = Wcm / Hcm;
      if (Math.abs(rasio / harap - 1) > 0.02) {
        c.push({ tingkat: 'wajib', pesan: `Rasio berkas ${rasio.toFixed(3)} tidak sesuai halaman ${Wcm} × ${Hcm} cm (${harap.toFixed(3)}); bagian tepi akan terpotong` });
      }
      if (info.jenis === 'application/pdf') {
        const lebarCm = (info.lebar / 72) * 2.54;
        if (Math.abs(lebarCm / Wcm - 1) > 0.02) c.push({ tingkat: 'saran', pesan: `Ukuran halaman PDF ${lebarCm.toFixed(1)} cm berbeda dari ${Wcm} cm; akan diskalakan` });
      } else if (!info.vektor) {
        const ppi = info.lebar / (Wcm / 2.54);
        if (ppi < 150) c.push({ tingkat: 'wajib', pesan: `Resolusi ${Math.round(ppi)} ppi terlalu rendah; minimal 150 ppi untuk layar dan 300 ppi untuk cetak` });
        else if (ppi < 300) c.push({ tingkat: 'saran', pesan: `Resolusi ${Math.round(ppi)} ppi cukup untuk PDF layar, kurang untuk cetak (≥ 300 ppi)` });
      }
    } else {
      c.push({ tingkat: 'saran', pesan: 'Ukuran berkas tidak dapat dibaca; periksa hasilnya pada pratinjau' });
    }
  } else if (penggunaan === 'gambar' && !info.vektor && info.lebar && info.lebar < 1000) {
    c.push({ tingkat: 'saran', pesan: `Lebar gambar ${info.lebar} px; untuk lebar penuh A4 disarankan ≥ 1.800 px agar tajam saat dicetak` });
  }
  if (penggunaan === 'kover-depan' || penggunaan === 'kover-belakang') {
    c.push({ tingkat: 'saran', pesan: penggunaan === 'kover-depan'
      ? 'Pastikan kover depan memuat: katalog (dan ISSN bila ada) di kanan atas, judul/tahun/edisi, logo dan nama BPS di bawah; Garuda hanya untuk buku eksternal pusat yang ditandatangani Kepala BPS'
      : 'Pastikan kover belakang memuat: slogan DATA MENCERDASKAN BANGSA, logo/nama/alamat penerbit di kiri bawah, barcode ISBN/ISSN di kanan bawah bila ada, tanpa abstraksi' });
  }
  return c;
}

export function jalurBerkas(dataDir: string, proyekId: string, asetId: string, ekstensi: string) {
  return path.join(dataDir, 'aset', proyekId, `${asetId}.${ekstensi}`);
}

const PENGGUNAAN = new Set<Penggunaan>(['kover-depan', 'kover-belakang', 'pembatas', 'gambar', 'logo']);

export function ruteAset(k: Konteks) {
  const r = new Hono<Env>();
  r.use('*', wajibMasuk(k));

  const baris = (a: any) => ({
    id: a.id, jalur: `aset/${a.id}.${a.ekstensi}`, namaAsli: a.nama_asli, jenis: a.jenis, ukuran: a.ukuran,
    lebar: a.lebar_px, tinggi: a.tinggi_px, dibuat: a.dibuat,
  });

  r.post('/:id/aset', bodyLimit({ maxSize: BATAS_UNGGAH, onError: () => { throw new Galat(413, 'Berkas melebihi 25 MB'); } }), async (c) => {
    const id = c.req.param('id');
    await aksesProyek(k.db, id, c.var.pengguna, 'penulis');
    const badan = await c.req.parseBody();
    const berkas = badan['berkas'];
    if (!(berkas instanceof File)) throw new Galat(422, 'Kolom "berkas" wajib berisi berkas');
    const penggunaan = (typeof badan['penggunaan'] === 'string' ? badan['penggunaan'] : 'gambar') as Penggunaan;
    if (!PENGGUNAAN.has(penggunaan)) throw new Galat(422, 'Penggunaan tidak dikenal');
    const isi = Buffer.from(await berkas.arrayBuffer());
    if (isi.length === 0) throw new Galat(422, 'Berkas kosong');
    const info = kenaliBerkas(isi);

    const [p] = await k.db.query<{ data: { gaya?: Gaya } }>('select data from proyek where id = $1', [id]);
    const asetId = randomUUID();
    const tujuan = jalurBerkas(k.dataDir, id, asetId, info.ekstensi);
    fs.mkdirSync(path.dirname(tujuan), { recursive: true });
    fs.writeFileSync(tujuan + '.tmp', isi);
    fs.renameSync(tujuan + '.tmp', tujuan);
    const namaAsli = (berkas.name || `berkas.${info.ekstensi}`).replace(/[\r\n"\\/]/g, '_').slice(0, 200);
    try {
      const [a] = await k.db.query(
        `insert into aset (id, proyek_id, nama_asli, jenis, ekstensi, ukuran, sha256, lebar_px, tinggi_px, diunggah_oleh)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning *`,
        [asetId, id, namaAsli, info.jenis, info.ekstensi, isi.length, createHash('sha256').update(isi).digest('hex'),
          info.lebar ? Math.round(info.lebar) : null, info.tinggi ? Math.round(info.tinggi) : null, c.var.pengguna.id]);
      return c.json({ aset: baris(a), pemeriksaan: periksaBerkas(info, penggunaan, p?.data.gaya) }, 201);
    } catch (e) {
      fs.rmSync(tujuan, { force: true });
      throw e;
    }
  });

  r.get('/:id/aset', async (c) => {
    const id = c.req.param('id');
    await aksesProyek(k.db, id, c.var.pengguna, 'pembaca');
    const daftar = await k.db.query('select * from aset where proyek_id = $1 order by dibuat desc', [id]);
    return c.json({ aset: daftar.map(baris) });
  });

  r.get('/:id/aset/:asetId/berkas', async (c) => {
    const id = c.req.param('id');
    await aksesProyek(k.db, id, c.var.pengguna, 'pembaca');
    const [a] = await k.db.query<any>('select * from aset where proyek_id = $1 and id = $2', [id, pastikanUuid(c.req.param('asetId'), 'Aset')]);
    if (!a) throw new Galat(404, 'Aset tidak ditemukan');
    const isi = fs.readFileSync(jalurBerkas(k.dataDir, id, a.id, a.ekstensi));
    return c.body(isi, 200, {
      'Content-Type': a.jenis,
      'Content-Disposition': `inline; filename="${a.nama_asli}"`,
      'X-Content-Type-Options': 'nosniff',
      // Isi unggahan tidak pernah dijalankan sebagai halaman aktif (penting untuk SVG/PDF).
      'Content-Security-Policy': "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox",
      'Cache-Control': 'private, max-age=31536000, immutable',
    });
  });

  r.delete('/:id/aset/:asetId', async (c) => {
    const id = c.req.param('id');
    await aksesProyek(k.db, id, c.var.pengguna, 'penulis');
    const asetId = pastikanUuid(c.req.param('asetId'), 'Aset');
    await k.db.transaksi(async (tx) => {
      const [a] = await tx.query<any>('select * from aset where proyek_id = $1 and id = $2', [id, asetId]);
      if (!a) throw new Galat(404, 'Aset tidak ditemukan');
      const [p] = await tx.query<any>('select data from proyek where id = $1 for update', [id]);
      if (asetDirujuk(p.data).has(`aset/${a.id}.${a.ekstensi}`)) throw new Galat(409, 'Aset masih dipakai di publikasi; hapus rujukannya dulu');
      await tx.query('delete from aset where id = $1', [asetId]);
      fs.rmSync(jalurBerkas(k.dataDir, id, a.id, a.ekstensi), { force: true });
    });
    return c.json({ ok: true });
  });

  return r;
}

/** Berkas proyek untuk perender: data.json + semua aset yang dirujuk. */
export async function berkasRender(k: Konteks, proyekId: string, data: unknown): Promise<Array<[string, Uint8Array]>> {
  const dirujuk = asetDirujuk(data as any);
  const daftar = await k.db.query<any>('select id, ekstensi from aset where proyek_id = $1', [proyekId]);
  const berkas: Array<[string, Uint8Array]> = [['data.json', Buffer.from(JSON.stringify(data))]];
  for (const a of daftar) {
    const jalur = `aset/${a.id}.${a.ekstensi}`;
    if (dirujuk.has(jalur)) berkas.push([jalur, fs.readFileSync(jalurBerkas(k.dataDir, proyekId, a.id, a.ekstensi))]);
  }
  return berkas;
}
