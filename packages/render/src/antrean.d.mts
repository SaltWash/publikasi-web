export class AntreanRender {
  render(berkas: Array<[string, Uint8Array]>, opsi?: { mode?: 'final' | 'draf' | 'panduan-kover'; halaman?: number }): Promise<{
    pdf: Buffer;
    ringkasan: any;
    jumlahHalaman: { romawi: number; arab: number } | null;
    peringatan: unknown[];
    /** Standar PDF yang terpenuhi, mis. 'ua-1'; null bila PDF bertag biasa. */
    standar: string | null;
  }>;
  tutup(): Promise<void>;
}
