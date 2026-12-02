// Duplikasi publikasi: salin isi dan aset ke proyek baru, lalu sesuaikan
// identitasnya (wilayah, tahun, katalog). Dipakai untuk seri berulang, mis.
// Kecamatan Dalam Angka untuk tiap kecamatan atau edisi tahun berikutnya.
import fs from 'node:fs';
import path from 'node:path';
import { createHash, randomUUID } from 'node:crypto';
import { Hono } from 'hono';
import { z } from 'zod';
import { asetDirujuk, Publikasi, type Blok } from '@publikasi-bps/model';
import { json } from './db.ts';
import { wajibMasuk } from './auth.ts';
import { aksesProyek, judulLengkap } from './proyek.ts';
import { jalurBerkas } from './aset.ts';
import { Galat, type Env, type Konteks } from './konteks.ts';
import { bacaJson, ringkasMasalah } from './util.ts';

const Ubahan = z.object({
  judul: z.string().trim().min(1).max(300).optional(),
  wilayah: z.string().trim().max(200).nullable().optional(),
  judulLengkap: z.string().trim().max(500).nullable().optional(),
  tahunJudul: z.string().trim().min(1).max(50).optional(),
  tahunTerbit: z.number().int().min(1945).max(2200).optional(),
  katalog: z.string().trim().max(50).optional(),
  nomorPublikasi: z.string().trim().max(50).optional(),
  issn: z.string().trim().max(20).nullable().optional(),
});

/** Kosongkan angka tabel dan grafik (struktur, judul, kepala, dan uraian dipertahankan). */
function kosongkanAngka(bs: Blok[] | undefined): Blok[] | undefined {
  return bs?.map((b) => {
    if (b.tipe === 'tabel') return { ...b, baris: b.baris.map((r) => ({ ...r, nilai: r.nilai.map(() => null) })) };
    if (b.tipe === 'grafik') return { ...b, seri: b.seri.map((s) => ({ ...s, nilai: s.nilai.map(() => null) })) };
    return b;
  });
}

export function ruteDuplikat(k: Konteks) {
  const r = new Hono<Env>();
  r.use('*', wajibMasuk(k));

  r.post('/:id/duplikat', async (c) => {
    const asal = c.req.param('id');
    // Anggota mana pun boleh menyalin; salinan menjadi milik penyalin.
    await aksesProyek(k.db, asal, c.var.pengguna, 'pembaca');
    const o = await bacaJson(c, z.object({ ubah: Ubahan.default({}), kosongkanAngka: z.boolean().default(false) }));

    const [p] = await k.db.query<{ data: Publikasi; versi: number; judul: string }>('select data, versi, judul from proyek where id = $1', [asal]);
    const data: Publikasi = structuredClone(p!.data);
    const m = data.meta;
    const tahunLama = m.tahunTerbit;

    // Identitas baru.
    for (const [kunci, nilai] of Object.entries(o.ubah)) {
      if (nilai === undefined) continue;
      if (nilai === null) delete (m as Record<string, unknown>)[kunci];
      else (m as Record<string, unknown>)[kunci] = nilai;
    }
    if (m.tahunTerbit !== tahunLama) {
      const selisih = m.tahunTerbit - tahunLama;
      // Volume bertambah tiap tahun untuk seri tahunan (Pedoman §4.2.1); nomor publikasi dan tanggal pengantar perlu diisi ulang.
      if (m.edisi) m.edisi = { ...m.edisi, volume: Math.max(1, m.edisi.volume + selisih), tahun: m.tahunTerbit };
      if (o.ubah.nomorPublikasi === undefined) m.nomorPublikasi = `${k.kantor.kodeUnit}.${String(m.tahunTerbit % 100).padStart(2, '0')}[Nomor urut]`;
      data.kataPengantar = { ...data.kataPengantar, bulanTahun: `[Bulan] ${m.tahunTerbit}` };
      if (data.sambutan) data.sambutan = { ...data.sambutan, bulanTahun: `[Bulan] ${m.tahunTerbit}` };
    }
    if (o.kosongkanAngka) {
      data.bab = data.bab.map((b) => ({ ...b, blok: kosongkanAngka(b.blok)!, balikPembatas: kosongkanAngka(b.balikPembatas) }));
      if (data.bagianTambahan) data.bagianTambahan = data.bagianTambahan.map((t) => ({ ...t, blok: kosongkanAngka(t.blok)! }));
      if (data.penutup?.lampiran) data.penutup.lampiran = data.penutup.lampiran.map((l) => ({ ...l, blok: kosongkanAngka(l.blok)! }));
    }

    // Aset yang dirujuk disalin dengan id baru; rujukan di data diganti.
    const dirujuk = asetDirujuk(data);
    const asetAsal = (await k.db.query<any>('select * from aset where proyek_id = $1', [asal]))
      .filter((a) => dirujuk.has(`aset/${a.id}.${a.ekstensi}`));
    const peta = new Map<string, { baru: string; a: any }>();
    for (const a of asetAsal) peta.set(`aset/${a.id}.${a.ekstensi}`, { baru: randomUUID(), a });
    let teks = JSON.stringify(data);
    for (const [lama, { baru, a }] of peta) teks = teks.split(`"${lama}"`).join(`"aset/${baru}.${a.ekstensi}"`);
    const hasil = Publikasi.safeParse(JSON.parse(teks));
    if (!hasil.success) throw new Galat(422, 'Data salinan tidak valid', { masalah: ringkasMasalah(hasil.error) });
    const dataBaru = hasil.data;

    const id = randomUUID();
    const berkasDisalin: string[] = [];
    try {
      await k.db.transaksi(async (tx) => {
        await tx.query('insert into proyek (id, judul, data, versi_bagian, dibuat_oleh) values ($1, $2, $3, $4, $5)',
          [id, judulLengkap(dataBaru), json(dataBaru), json({}), c.var.pengguna.id]);
        await tx.query(`insert into anggota (proyek_id, pengguna_id, peran) values ($1, $2, 'pemilik')`, [id, c.var.pengguna.id]);
        for (const { baru, a } of peta.values()) {
          const sumber = jalurBerkas(k.dataDir, asal, a.id, a.ekstensi);
          const tujuan = jalurBerkas(k.dataDir, id, baru, a.ekstensi);
          fs.mkdirSync(path.dirname(tujuan), { recursive: true });
          fs.copyFileSync(sumber, tujuan);
          berkasDisalin.push(tujuan);
          const isi = fs.readFileSync(tujuan);
          await tx.query(
            `insert into aset (id, proyek_id, nama_asli, jenis, ekstensi, ukuran, sha256, lebar_px, tinggi_px, diunggah_oleh)
             values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
            [baru, id, a.nama_asli, a.jenis, a.ekstensi, isi.length, createHash('sha256').update(isi).digest('hex'), a.lebar_px, a.tinggi_px, c.var.pengguna.id]);
        }
        await tx.query('insert into revisi (proyek_id, versi, data, pengguna_id, ringkasan) values ($1, 1, $2, $3, $4)',
          [id, json(dataBaru), c.var.pengguna.id, `Disalin dari "${p!.judul}" (versi ${p!.versi})${o.kosongkanAngka ? ', angka dikosongkan' : ''}`]);
      });
    } catch (e) {
      for (const f of berkasDisalin) fs.rmSync(f, { force: true });
      throw e;
    }
    return c.json({ id, versi: 1, judul: judulLengkap(dataBaru), asetDisalin: peta.size }, 201);
  });

  return r;
}
