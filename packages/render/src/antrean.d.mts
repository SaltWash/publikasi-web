export class AntreanRender {
  render(berkas: Array<[string, Uint8Array]>, opsi?: { mode?: 'final' | 'draf' | 'panduan-kover'; halaman?: number }): Promise<{
    pdf: Buffer;
    ringkasan: any;
    jumlahHalaman: { romawi: number; arab: number } | null;
    peringatan: unknown[];
  }>;
  tutup(): Promise<void>;
}
