import { VERSI_SKEMA, type Metadata, type Penerbit, type Publikasi } from './schema.ts';

export interface OpsiPublikasiBaru {
  judul: string;
  wilayah?: string;
  tahunJudul: string;
  tahunTerbit: number;
  /** Nama penerbit, mis. "Badan Pusat Statistik Kabupaten Contoh". */
  penerbit: string;
  kotaPenerbit?: string;
  /** Data penerbit lengkap dari profil kantor (alamat, kontak). */
  penerbitLengkap?: Penerbit;
  /** Isian metadata tambahan, mis. dari seri publikasi (katalog, judul lengkap). */
  meta?: Partial<Metadata>;
}

/** Id pendek acak untuk bab. */
export function idBaru(): string {
  return crypto.randomUUID().replace(/-/g, '').slice(0, 12);
}

/**
 * Data awal publikasi baru. Isian yang belum diketahui diberi penanda
 * "[…]" agar terlihat di PDF draf dan ditangkap validator.
 */
export function publikasiBaru(o: OpsiPublikasiBaru): Publikasi {
  const kota = o.kotaPenerbit ?? '[Kota]';
  const wilayahPenerbit = o.penerbit.replace(/^Badan Pusat Statistik\s*/i, '').trim() || undefined;
  return {
    versiSkema: VERSI_SKEMA,
    gaya: { kertas: 'A4', orientasi: 'potret', posisiFolio: 'footer', nomorBab: 'arab', penomoranTabelGambar: 'per-bab', gayaTabel: 'monokrom' },
    meta: {
      judul: o.judul,
      wilayah: o.wilayah,
      tahunJudul: o.tahunJudul,
      katalog: '[Katalog]',
      nomorPublikasi: '[Nomor Publikasi]',
      tahunTerbit: o.tahunTerbit,
      penerbit: o.penerbitLengkap ?? { nama: o.penerbit, wilayah: wilayahPenerbit, kota, alamat: '[Alamat]' },
      penyusunNaskah: o.penerbit,
      penyunting: o.penerbit,
      pembuatKover: o.penerbit,
      ...Object.fromEntries(Object.entries(o.meta ?? {}).filter(([, v]) => v !== undefined)),
    },
    tim: [
      { peran: 'Pengarah', nama: ['[Nama]'] },
      { peran: 'Penanggung Jawab', nama: ['[Nama]'] },
      { peran: 'Penyunting', nama: ['[Nama]'] },
      { peran: 'Penulis Naskah', nama: ['[Nama]'] },
      { peran: 'Penata Letak', nama: ['[Nama]'] },
    ],
    kataPengantar: {
      paragraf: ['[Isi kata pengantar]'],
      bulanTahun: `[Bulan] ${o.tahunTerbit}`,
      jabatan: `Kepala ${o.penerbit}`,
      nama: '[Nama]',
    },
    penjelasanUmum: true,
    bab: [{ id: idBaru(), judul: 'Pendahuluan', blok: [{ tipe: 'paragraf', teks: '[Tulis isi bab di sini]' }] }],
  };
}
