// Perender publikasi: memetakan berkas proyek (data.json + aset/) ke /proyek/
// di workspace template, lalu mengompilasi dengan Typst ke PDF.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeCompiler } from '@myriaddreamin/typst-ts-node-compiler';
import { barcodePublikasi } from './barcode.mjs';
import { rumusKeTypst } from '@publikasi-bps/model/rumus';

/** Rumus diubah ke matematika Typst di sini (bukan di template) agar hanya keluaran yang sah yang dievaluasi. */
function siapkanRumus(data) {
  const daftar = [
    ...(data.bab ?? []).flatMap((b) => [...(b.blok ?? []), ...(b.balikPembatas ?? [])]),
    ...(data.penutup?.lampiran ?? []).flatMap((l) => l.blok ?? []),
    ...(data.bagianTambahan ?? []).flatMap((t) => t.blok ?? []),
  ];
  for (const b of daftar) {
    if (b?.tipe !== 'rumus') continue;
    const h = rumusKeTypst(b.rumus);
    if ('typst' in h) b._typst = h.typst; else b._galat = h.galat;
  }
}

export const TEMPLATE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../template');

function* berkasDalam(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* berkasDalam(p);
    else yield p;
  }
}

// Font berlisensi yang tidak boleh didistribusikan ulang (mis. Arial untuk nama BPS)
// tidak disimpan di repo. Bila terpasang di sistem, folder ini ikut dimuat;
// bila tidak, template memakai Liberation Sans (metrik identik dengan Arial).
const FONT_SISTEM = [
  '/usr/share/fonts/truetype/msttcorefonts',
  // Liberation Sans Narrow (paket fonts-liberation) untuk tabel padat; opsional.
  '/usr/share/fonts/truetype/liberation',
  // Font yang dipasang pengguna/admin server (mis. Myriad Pro untuk tata letak Dalam Angka); tidak dibawa repo.
  path.join(os.homedir(), '.local/share/fonts'),
  '/usr/local/share/fonts',
  ...(process.env.FONT_PATHS ? process.env.FONT_PATHS.split(path.delimiter) : []),
].filter((p) => fs.existsSync(p));

/** Buat kompilator dengan font bawaan template ditambah font sistem yang diizinkan. */
export function buatKompilator() {
  return NodeCompiler.create({
    workspace: TEMPLATE,
    fontArgs: [{ fontPaths: [path.join(TEMPLATE, 'fonts'), ...FONT_SISTEM] }],
  });
}

/**
 * Kompilasi dari daftar berkas proyek [[pathRelatif, isi], ...], mis.
 * [["data.json", Buffer], ["aset/abc.svg", Buffer]].
 * opsi.mode: "final" (default), "draf" (tanda air DRAF), atau "panduan-kover".
 * Mengembalikan { compiler, dokumen, peringatan }; melempar Error berisi
 * `diagnostik` bila gagal.
 */
export function kompilasiBerkas(berkas, opsi = {}, compiler = buatKompilator()) {
  compiler.resetShadow();
  for (const [rel, isi] of berkas) {
    if (rel.includes('..') || path.isAbsolute(rel)) throw new Error(`path berkas tidak valid: ${rel}`);
    let konten = Buffer.from(isi);
    // Data turunan untuk template: pola barcode ISBN/ISSN (tidak disimpan di proyek).
    if (rel === 'data.json') {
      const data = JSON.parse(konten.toString('utf8'));
      data._barcode = barcodePublikasi(data.meta);
      siapkanRumus(data);
      konten = Buffer.from(JSON.stringify(data));
    }
    compiler.mapShadow(path.join(TEMPLATE, 'proyek', rel), konten);
  }
  const hasil = compiler.compile({
    mainFilePath: path.join(TEMPLATE, 'main.typ'),
    inputs: { mode: opsi.mode ?? 'final', ...(opsi.halaman ? { halaman: String(opsi.halaman) } : {}) },
  });
  const galat = hasil.takeError?.();
  if (hasil.hasError() || galat) {
    const diag = galat ? compiler.fetchDiagnostics(galat) : [];
    const err = new Error('Kompilasi Typst gagal:\n' + diag.map(formatDiag).join('\n'));
    err.diagnostik = diag;
    throw err;
  }
  const w = hasil.takeWarnings();
  const peringatan = w ? compiler.fetchDiagnostics(w) : [];
  return { compiler, dokumen: hasil.result, peringatan };
}

/** Kompilasi folder proyek di disk (data.json + aset/). */
export function kompilasi(folderProyek, compiler = buatKompilator(), opsi = {}) {
  const akar = path.resolve(folderProyek);
  const berkas = [...berkasDalam(akar)].map((f) => [path.relative(akar, f).split(path.sep).join('/'), fs.readFileSync(f)]);
  return kompilasiBerkas(berkas, opsi, compiler);
}

export function formatDiag(d) {
  const r = d.range ? `${d.range.start.line + 1}:${d.range.start.character + 1}` : '';
  return `${d.path ?? ''}:${r} ${d.message}${d.hints?.length ? ' — ' + d.hints.join('; ') : ''}`;
}

/** Ambil semua metadata berlabel dari dokumen terkompilasi. */
export function tanya(compiler, dokumen, selector) {
  return compiler.query(dokumen, { selector });
}

/** opsi: { pdfStandard?: 'ua-1' | 'a-2a' | ... } (lihat RenderPdfOpts typst.ts). */
export function pdf(compiler, dokumen, opsi = {}) {
  return compiler.pdf(dokumen, opsi);
}
