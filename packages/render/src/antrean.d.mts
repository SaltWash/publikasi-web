export class AntreanRender {
  render(berkas: Array<[string, Uint8Array]>, opsi?: { mode?: 'final' | 'draf' | 'panduan-kover'; halaman?: number }): Promise<{
    pdf: Buffer;
    ringkasan: any;
    jumlahHalaman: { romawi: number; arab: number } | null;
    peringatan: unknown[];
    /** Standar PDF yang terpenuhi, mis. 'ua-1'; null bila PDF bertag biasa. */
    standar: string | null;
    /** Bab yang isi balik pembatasnya diperkecil agar muat satu halaman. */
    balikDiperkecil: Array<{ bab: string; skala: number | string }>;
    /** Tabel lebar yang dipecah per kelompok kolom. */
    tabelKolom: Array<{ judul: string; kelompok: number[] }>;
  }>;
  tutup(): Promise<void>;
}
