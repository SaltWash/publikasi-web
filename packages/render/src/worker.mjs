// Worker render: kompilasi Typst berjalan sinkron dan berat, jadi dijalankan di
// thread terpisah agar server tetap responsif. Satu kompilator dipakai ulang
// (font hanya dimuat sekali).
import { parentPort } from 'node:worker_threads';
import { buatKompilator, kompilasiBerkas, pdf, tanya } from './render.mjs';

const compiler = buatKompilator();

parentPort.on('message', ({ id, berkas, mode, halaman }) => {
  try {
    const { dokumen, peringatan } = kompilasiBerkas(berkas, { mode, halaman }, compiler);
    const isi = new Uint8Array(pdf(compiler, dokumen)); // salin: buffer napi tidak bisa ditransfer
    const ringkasan = tanya(compiler, dokumen, '<ringkasan>')[0]?.value ?? null;
    const jumlahHalaman = tanya(compiler, dokumen, '<jumlah-halaman>')[0]?.value ?? null;
    parentPort.postMessage({ id, ok: true, pdf: isi, ringkasan, jumlahHalaman, peringatan });
  } catch (e) {
    parentPort.postMessage({ id, ok: false, pesan: e.message, diagnostik: e.diagnostik ?? [] });
  }
});
