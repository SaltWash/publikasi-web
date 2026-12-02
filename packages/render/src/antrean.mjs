// Antrean render di worker thread. Satu worker memproses satu permintaan
// sekaligus; permintaan berikutnya menunggu giliran.
import { Worker } from 'node:worker_threads';

export class AntreanRender {
  #worker = null;
  #tunggu = new Map();
  #id = 0;

  #pastikanWorker() {
    if (this.#worker) return this.#worker;
    const w = new Worker(new URL('./worker.mjs', import.meta.url));
    w.on('message', (m) => {
      const t = this.#tunggu.get(m.id);
      if (!t) return;
      this.#tunggu.delete(m.id);
      if (this.#tunggu.size === 0) w.unref(); // jangan menahan proses saat menganggur
      if (m.ok) t.resolve({ pdf: Buffer.from(m.pdf), ringkasan: m.ringkasan, jumlahHalaman: m.jumlahHalaman, peringatan: m.peringatan, standar: m.standar, balikDiperkecil: m.balikDiperkecil ?? [], tabelKolom: m.tabelKolom ?? [] });
      else t.reject(Object.assign(new Error(m.pesan), { diagnostik: m.diagnostik }));
    });
    w.on('error', (e) => this.#gagalSemua(e));
    w.on('exit', (kode) => {
      this.#worker = null;
      if (kode !== 0) this.#gagalSemua(new Error(`worker render berhenti (kode ${kode})`));
    });
    w.unref();
    this.#worker = w;
    return w;
  }

  #gagalSemua(e) {
    for (const t of this.#tunggu.values()) t.reject(e);
    this.#tunggu.clear();
  }

  /**
   * @param {Array<[string, Uint8Array]>} berkas  berkas proyek, termasuk "data.json"
   * @param {{mode?: 'final'|'draf'|'panduan-kover', halaman?: number}} opsi
   */
  render(berkas, opsi = {}) {
    const id = ++this.#id;
    return new Promise((resolve, reject) => {
      this.#tunggu.set(id, { resolve, reject });
      const w = this.#pastikanWorker();
      w.ref();
      w.postMessage({ id, berkas, mode: opsi.mode ?? 'final', halaman: opsi.halaman });
    });
  }

  async tutup() {
    await this.#worker?.terminate();
  }
}
