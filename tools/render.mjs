// Pemakaian: node tools/render.mjs <folder-proyek> <keluaran.pdf>
import fs from 'node:fs';
import path from 'node:path';
import { kompilasi, pdf, formatDiag } from '../packages/render/src/render.mjs';

const [folder = 'examples/contoh', keluaran = 'out/contoh.pdf'] = process.argv.slice(2);
const mulai = performance.now();
try {
  const { compiler, dokumen, peringatan } = kompilasi(folder);
  for (const d of peringatan) console.warn('peringatan:', formatDiag(d));
  fs.mkdirSync(path.dirname(keluaran), { recursive: true });
  fs.writeFileSync(keluaran, pdf(compiler, dokumen));
  console.log(`PDF ditulis ke ${keluaran} (${Math.round(performance.now() - mulai)} ms)`);
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
