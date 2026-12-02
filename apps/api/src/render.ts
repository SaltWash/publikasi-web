// Ekspor PDF. Mode "draf" selalu bisa (bertanda air DRAF). Mode "final"
// menjalankan validator pedoman; bila ada temuan wajib, respons 409 berisi
// daftar temuan dan klien boleh mengulang dengan konfirmasi=true
// (keputusan: peringatkan, boleh lanjut).
import { Hono } from 'hono';
import { z } from 'zod';
import { periksa, periksaTataLetak, type Publikasi } from '@publikasi-bps/model';
import { wajibMasuk } from './auth.ts';
import { aksesProyek, judulLengkap } from './proyek.ts';
import { berkasRender } from './aset.ts';
import { Galat, type Env, type Konteks } from './konteks.ts';
import { bacaJson } from './util.ts';
import { barcodePublikasi, svgBarcode } from '@publikasi-bps/render/barcode';

export function ruteRender(k: Konteks) {
  const r = new Hono<Env>();
  r.use('*', wajibMasuk(k));

  r.get('/:id/periksa', async (c) => {
    const id = c.req.param('id');
    await aksesProyek(k.db, id, c.var.pengguna, 'pembaca');
    const [p] = await k.db.query<{ data: Publikasi }>('select data from proyek where id = $1', [id]);
    return c.json({ temuan: periksa(p!.data) });
  });

  r.post('/:id/pdf', async (c) => {
    const id = c.req.param('id');
    await aksesProyek(k.db, id, c.var.pengguna, 'pembaca');
    const o = await bacaJson(c, z.object({
      // pratinjau: seperti final tanpa tanda air dan tanpa validator.
      mode: z.enum(['draf', 'final', 'pratinjau']).default('draf'),
      /** Lanjutkan ekspor final walaupun ada temuan wajib. */
      konfirmasi: z.boolean().default(false),
      /** Versi yang diharapkan; mencegah mengekspor konten yang berbeda dari yang dilihat pengguna. */
      versi: z.number().int().optional(),
    }));
    const [p] = await k.db.query<{ data: Publikasi; versi: number }>('select data, versi from proyek where id = $1', [id]);
    if (o.versi !== undefined && o.versi !== p!.versi) {
      throw new Galat(409, 'Konten sudah berubah sejak dimuat', { versi: p!.versi });
    }

    let temuan = o.mode === 'final' ? periksa(p!.data) : [];
    if (o.mode === 'final' && !o.konfirmasi && temuan.some((t) => t.tingkat === 'wajib')) {
      throw new Galat(409, 'Ada temuan wajib pedoman. Perbaiki, atau konfirmasi untuk tetap mengekspor.', { temuan });
    }

    let hasil;
    try {
      hasil = await k.perender.render(await berkasRender(k, id, p!.data), { mode: o.mode === 'draf' ? 'draf' : 'final' });
    } catch (e: any) {
      throw new Galat(500, 'Gagal menyusun PDF', k.produksi ? undefined : { diagnostik: e.diagnostik ?? e.message });
    }
    if (o.mode === 'final') {
      const tl = periksaTataLetak(hasil.jumlahHalaman);
      temuan = [...temuan, ...tl];
      if (!o.konfirmasi && tl.some((t) => t.tingkat === 'wajib')) {
        throw new Galat(409, 'Ada temuan wajib pada tata letak. Perbaiki, atau konfirmasi untuk tetap mengekspor.', { temuan });
      }
    }

    const nama = `${judulLengkap(p!.data)}${o.mode === 'final' ? '' : ` (${o.mode})`}.pdf`;
    return c.body(new Uint8Array(hasil.pdf), 200, {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${nama.replace(/[^\w .()-]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(nama)}`,
      'X-Versi': String(p!.versi),
      'X-Jumlah-Halaman': hasil.jumlahHalaman ? `${hasil.jumlahHalaman.romawi}+${hasil.jumlahHalaman.arab}` : '',
      'X-Jumlah-Temuan': String(temuan.length),
    });
  });

  // Berkas barcode ISBN/ISSN untuk ditempel desainer di kover belakang.
  r.get('/:id/barcode.svg', async (c) => {
    const id = c.req.param('id');
    await aksesProyek(k.db, id, c.var.pengguna, 'pembaca');
    const [p] = await k.db.query<{ data: Publikasi }>('select data from proyek where id = $1', [id]);
    const b = barcodePublikasi(p!.data.meta);
    if (!b) throw new Galat(404, 'Belum ada ISSN atau ISBN yang valid untuk dibuatkan barcode');
    return c.body(svgBarcode(b), 200, {
      'Content-Type': 'image/svg+xml',
      'Content-Disposition': `attachment; filename="barcode-${b.jenis.toLowerCase()}-${b.ean}.svg"`,
      'X-Content-Type-Options': 'nosniff',
    });
  });

  // Panduan desain kover: spesifikasi + kover berzona dengan data publikasi ini.
  r.get('/:id/panduan-kover.pdf', async (c) => {
    const id = c.req.param('id');
    await aksesProyek(k.db, id, c.var.pengguna, 'pembaca');
    const [p] = await k.db.query<{ data: Publikasi }>('select data from proyek where id = $1', [id]);
    try {
      const berkas = await berkasRender(k, id, p!.data);
      // Render buku dulu untuk mengetahui jumlah halaman isi (perkiraan tebal punggung).
      const buku = await k.perender.render(berkas, { mode: 'final' });
      const halamanIsi = Math.max(0, (buku.ringkasan?.totalHalaman ?? 4) - 4);
      const hasil = await k.perender.render(berkas, { mode: 'panduan-kover', halaman: halamanIsi });
      return c.body(new Uint8Array(hasil.pdf), 200, {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="panduan-kover.pdf"; filename*=UTF-8''${encodeURIComponent(`Panduan kover - ${judulLengkap(p!.data)}.pdf`)}`,
      });
    } catch (e: any) {
      throw new Galat(500, 'Gagal menyusun panduan kover', k.produksi ? undefined : { diagnostik: e.diagnostik ?? e.message });
    }
  });

  return r;
}
