// Perender publikasi: memetakan folder proyek (data.json + aset/) ke /proyek/
// di workspace template, lalu mengompilasi dengan Typst ke PDF.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { NodeCompiler } from '@myriaddreamin/typst-ts-node-compiler';

const TEMPLATE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../template');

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
 * Kompilasi folder proyek. Mengembalikan { compiler, dokumen, peringatan }.
 * Melempar Error berisi diagnostik bila kompilasi gagal.
 */
export function kompilasi(folderProyek, compiler = buatKompilator()) {
  compiler.resetShadow();
  const akar = path.resolve(folderProyek);
  for (const f of berkasDalam(akar)) {
    const rel = path.relative(akar, f).split(path.sep).join('/');
    compiler.mapShadow(path.join(TEMPLATE, 'proyek', rel), fs.readFileSync(f));
  }
  const hasil = compiler.compile({ mainFilePath: path.join(TEMPLATE, 'main.typ') });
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

export function formatDiag(d) {
  return `${d.severity ?? ''} ${d.path ?? ''}:${d.range ? (d.range.start.line + 1) + ":" + (d.range.start.character + 1) : ""} ${d.message}${d.hints?.length ? ' — ' + d.hints.join('; ') : ''}`;
}

/** Ambil semua metadata berlabel dari dokumen terkompilasi. */
export function tanya(compiler, dokumen, selector) {
  return compiler.query(dokumen, { selector });
}

export function pdf(compiler, dokumen) {
  return compiler.pdf(dokumen);
}
