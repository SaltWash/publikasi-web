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
import { bacaJson, pastikanUuid } from './util.ts';
import { z } from 'zod';

export const BATAS_UNGGAH = 25 * 1024 * 1024;

export type Penggunaan = 'kover-depan' | 'kover-belakang' | 'pembatas' | 'gambar' | 'logo' | 'foto' | 'tanda-tangan';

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
 * untuk PDF layar: 150 ppi, atau 220 ppi bila perlu lebih tajam (Suplemen Bab 3).
 * Publikasi diterbitkan sebagai PDF diseminasi, tidak dicetak.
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
        if (ppi < 150) c.push({ tingkat: 'wajib', pesan: `Resolusi ${Math.round(ppi)} ppi terlalu rendah dan akan tampak kabur; minimal 150 ppi pada ukuran halaman (${Math.ceil((Wcm / 2.54) * 150)} px lebar)` });
        else if (ppi > 300) c.push({ tingkat: 'saran', pesan: `Resolusi ${Math.round(ppi)} ppi melebihi kebutuhan layar (150–220 ppi) dan memperbesar PDF; perkecil gambar bila ukuran berkas perlu ditekan` });
      }
    } else {
      c.push({ tingkat: 'saran', pesan: 'Ukuran berkas tidak dapat dibaca; periksa hasilnya pada pratinjau' });
    }
  } else if (penggunaan === 'gambar' && !info.vektor && info.lebar) {
    // Bidang teks A4 ±16 cm: 150 ppi ≈ 950 px, 220 ppi ≈ 1.400 px.
    if (info.lebar < 950) c.push({ tingkat: 'saran', pesan: `Lebar gambar ${info.lebar} px; untuk lebar penuh A4 disarankan 950–1.400 px (150–220 ppi) agar tajam di layar` });
    else if (info.lebar > 2600) c.push({ tingkat: 'saran', pesan: `Lebar gambar ${info.lebar} px melebihi kebutuhan layar (±1.400 px untuk lebar penuh A4) dan memperbesar PDF` });
  } else if (penggunaan === 'foto' && !info.vektor && info.lebar && info.tinggi) {
    // Foto dicetak 3 × 4 cm: 150 ppi ≈ 180 px lebar.
    if (info.lebar < 180) c.push({ tingkat: 'saran', pesan: `Lebar foto ${info.lebar} px; untuk 3 × 4 cm disarankan minimal 180 px (150 ppi) agar tidak kabur` });
    if (Math.abs(info.lebar / info.tinggi / 0.75 - 1) > 0.1) c.push({ tingkat: 'saran', pesan: 'Foto ditampilkan dengan rasio 3:4 (potret); bagian tepi akan dipotong' });
  }
  if (penggunaan === 'tanda-tangan') {
    c.push({ tingkat: 'saran', pesan: 'Unggah hanya pindaian tanda tangan resmi dengan izin pejabat yang bersangkutan. Gunakan PNG berlatar transparan atau SVG agar menyatu dengan halaman' });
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

const PENGGUNAAN = new Set<Penggunaan>(['kover-depan', 'kover-belakang', 'pembatas', 'gambar', 'logo', 'foto', 'tanda-tangan']);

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

  // Perkecil gambar raster ke kebutuhan layar (220 ppi) agar PDF tidak membengkak.
  // Berkas asli tetap ada; hasilnya aset baru yang lalu dipilih pengguna.
  r.post('/:id/aset/:asetId/perkecil', async (c) => {
    const id = c.req.param('id');
    await aksesProyek(k.db, id, c.var.pengguna, 'penulis');
    const { penggunaan } = await bacaJson(c, z.object({ penggunaan: z.enum(['kover-depan', 'kover-belakang', 'pembatas', 'gambar', 'logo']) }));
    const [a] = await k.db.query<any>('select * from aset where proyek_id = $1 and id = $2', [id, pastikanUuid(c.req.param('asetId'), 'Aset')]);
    if (!a) throw new Galat(404, 'Aset tidak ditemukan');
    if (a.jenis !== 'image/png' && a.jenis !== 'image/jpeg') throw new Galat(422, 'Hanya PNG dan JPEG yang dapat diperkecil; SVG/PDF sudah vektor');
    const [p] = await k.db.query<{ data: { gaya?: Gaya } }>('select data from proyek where id = $1', [id]);
    const { lebar: Wcm } = ukuranHalamanCm(p!.data.gaya);
    const halamanPenuh = penggunaan !== 'gambar' && penggunaan !== 'logo';
    // Bidang teks ±76% lebar halaman; 220 ppi sesuai Suplemen Bab 3 untuk gambar yang perlu tajam.
    const target = Math.ceil(((halamanPenuh ? Wcm : Wcm * 0.76) / 2.54) * 220);
    if (!a.lebar_px || a.lebar_px <= target) throw new Galat(422, `Lebar ${a.lebar_px ?? '?'} px sudah sesuai kebutuhan layar (≤ ${target} px)`);

    const { Jimp } = await import('jimp');
    const gambar = await Jimp.read(fs.readFileSync(jalurBerkas(k.dataDir, id, a.id, a.ekstensi)));
    gambar.resize({ w: target });
    const isi = a.jenis === 'image/png'
      ? await gambar.getBuffer('image/png')
      : await gambar.getBuffer('image/jpeg', { quality: 85 });
    const info = kenaliBerkas(isi);
    const asetId = randomUUID();
    const tujuan = jalurBerkas(k.dataDir, id, asetId, info.ekstensi);
    fs.writeFileSync(tujuan + '.tmp', isi);
    fs.renameSync(tujuan + '.tmp', tujuan);
    const nama = a.nama_asli.replace(/(\.[a-z0-9]+)?$/i, ` (diperkecil ${info.lebar} px)$1`).slice(0, 200);
    const [baru] = await k.db.query(
      `insert into aset (id, proyek_id, nama_asli, jenis, ekstensi, ukuran, sha256, lebar_px, tinggi_px, diunggah_oleh)
       values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) returning *`,
      [asetId, id, nama, info.jenis, info.ekstensi, isi.length, createHash('sha256').update(isi).digest('hex'), info.lebar, info.tinggi, c.var.pengguna.id]);
    return c.json({ aset: baris(baru), pemeriksaan: periksaBerkas(info, penggunaan, p!.data.gaya), ukuranAsal: a.ukuran }, 201);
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
