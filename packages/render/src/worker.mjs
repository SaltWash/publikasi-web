// Worker render: kompilasi Typst berjalan sinkron dan berat, jadi dijalankan di
// thread terpisah agar server tetap responsif. Satu kompilator dipakai ulang
// (font hanya dimuat sekali).
import { parentPort } from 'node:worker_threads';
import { buatKompilator, kompilasiBerkas, pdf, tanya } from './render.mjs';

const compiler = buatKompilator();

parentPort.on('message', ({ id, berkas, mode, halaman }) => {
  try {
    const { dokumen, peringatan } = kompilasiBerkas(berkas, { mode, halaman }, compiler);
    // PDF final: PDF/UA-1 (bertag, dapat diakses). Bila konten belum memenuhi
    // (mis. data lama tanpa teks alternatif), tetap hasilkan PDF bertag biasa.
    let standar = mode === 'final' ? 'ua-1' : null;
    let mentah;
    try {
      mentah = pdf(compiler, dokumen, standar ? { pdfStandard: standar } : {});
    } catch (e) {
      if (!standar) throw e;
      peringatan.push({ severity: 2, message: `PDF/UA-1 tidak terpenuhi: ${String(e.message ?? e).slice(0, 300)}` });
      standar = null;
      mentah = pdf(compiler, dokumen, {});
    }
    const isi = new Uint8Array(mentah); // salin: buffer napi tidak bisa ditransfer
    const ringkasan = tanya(compiler, dokumen, '<ringkasan>')[0]?.value ?? null;
    const jumlahHalaman = tanya(compiler, dokumen, '<jumlah-halaman>')[0]?.value ?? null;
    const balikDiperkecil = tanya(compiler, dokumen, '<balik-pembatas-diperkecil>').map((m) => m.value);
    const tabelKolom = tanya(compiler, dokumen, '<tabel-kolom>').map((m) => m.value);
    parentPort.postMessage({ id, ok: true, pdf: isi, ringkasan, jumlahHalaman, peringatan, standar, balikDiperkecil, tabelKolom });
  } catch (e) {
    parentPort.postMessage({ id, ok: false, pesan: e.message, diagnostik: e.diagnostik ?? [] });
  }
});
