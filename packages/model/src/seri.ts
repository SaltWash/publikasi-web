// Profil kantor penerbit dan seri publikasi rutin.
//
// Seri memberi pola judul, akar nomor katalog, dan periodisasi sehingga
// publikasi baru langsung mengikuti penamaan yang dipakai di situs BPS.
// Nomor yang belum diketahui diisi penanda "[…]" agar ditangkap validator.
import type { Metadata, Penerbit } from './schema.ts';

export interface ProfilKantor {
  /** Kode wilayah BPS penerbit, mis. "6106" untuk Kabupaten Ketapang. */
  kodeWilayah: string;
  /** Kode unit lima digit untuk nomor publikasi, mis. "61060". */
  kodeUnit: string;
  /** Nama wilayah resmi, mis. "Kabupaten Ketapang". */
  wilayah: string;
  penerbit: Penerbit;
  /** ISSN seri yang sudah terdaftar untuk kantor ini, menurut id seri. */
  issnSeri?: Record<string, string>;
}

/**
 * Profil bawaan: BPS Kabupaten Ketapang (data kontak dari situs resmi
 * ketapangkab.bps.go.id). Dapat diganti lewat variabel lingkungan PROFIL_KANTOR.
 */
export const KANTOR_KETAPANG: ProfilKantor = {
  kodeWilayah: '6106',
  kodeUnit: '61060',
  wilayah: 'Kabupaten Ketapang',
  penerbit: {
    nama: 'Badan Pusat Statistik Kabupaten Ketapang',
    wilayah: 'Kabupaten Ketapang',
    kota: 'Ketapang',
    alamat: 'Jl. Letjen S. Parman No. 101 Ketapang, Kalimantan Barat',
    telepon: '(0534) 32017',
    faks: '(0534) 3037840',
    situs: 'https://ketapangkab.bps.go.id',
    surel: 'bps6106@bps.go.id',
  },
  issnSeri: { 'dalam-angka-kabupaten': '0215-4390' },
};

export interface Seri {
  id: string;
  nama: string;
  /** Akar katalog tujuh digit, bila diketahui. */
  katalog?: string;
  periodisasi: 'rutin' | 'ad-hoc';
  /** Tingkat wilayah judul. */
  tingkat: 'kabupaten' | 'kecamatan';
  /** Tahun judul berupa rentang lima tahun sampai tahun sebelum terbit (mis. PDRB 2021–2025). */
  rentangLimaTahun?: boolean;
  /** Tahun judul = tahun data, yaitu setahun sebelum terbit (mis. Statistik Harga Konsumen 2024 terbit 2025). */
  tahunDataSebelum?: boolean;
  keterangan: string;
}

export const SERI: Seri[] = [
  { id: 'dalam-angka-kabupaten', nama: 'Kabupaten … Dalam Angka', katalog: '1102001', periodisasi: 'rutin', tingkat: 'kabupaten', keterangan: 'Rilis Februari; tahun judul = tahun terbit, data sampai tahun sebelumnya' },
  { id: 'dalam-angka-kecamatan', nama: 'Kecamatan … Dalam Angka', katalog: '1102001', periodisasi: 'rutin', tingkat: 'kecamatan', keterangan: 'Satu publikasi per kecamatan; katalog berakhiran kode kecamatan 7 digit' },
  { id: 'statistik-daerah', nama: 'Statistik Daerah', katalog: '1101002', periodisasi: 'rutin', tingkat: 'kabupaten', keterangan: 'Ringkasan kondisi daerah' },
  { id: 'statistik-kesra', nama: 'Statistik Kesejahteraan Rakyat', katalog: '4101002', periodisasi: 'rutin', tingkat: 'kabupaten', keterangan: 'Hasil Susenas' },
  { id: 'indikator-kesra', nama: 'Indikator Kesejahteraan Rakyat', katalog: '4102004', periodisasi: 'rutin', tingkat: 'kabupaten', keterangan: '' },
  { id: 'ipm', nama: 'Indeks Pembangunan Manusia', katalog: '4102002', periodisasi: 'rutin', tingkat: 'kabupaten', keterangan: '' },
  { id: 'ketenagakerjaan', nama: 'Statistik Ketenagakerjaan', katalog: '2301004', periodisasi: 'rutin', tingkat: 'kabupaten', keterangan: 'Hasil Sakernas' },
  { id: 'pdrb-lapangan-usaha', nama: 'Produk Domestik Regional Bruto … Menurut Lapangan Usaha', katalog: '9302021', periodisasi: 'rutin', tingkat: 'kabupaten', rentangLimaTahun: true, keterangan: 'Rentang lima tahun' },
  { id: 'pdrb-pengeluaran', nama: 'Produk Domestik Regional Bruto … Menurut Pengeluaran', katalog: '9302023', periodisasi: 'rutin', tingkat: 'kabupaten', rentangLimaTahun: true, keterangan: 'Rentang lima tahun' },
  { id: 'potensi-desa', nama: 'Statistik Potensi Desa', katalog: '1105014', periodisasi: 'rutin', tingkat: 'kabupaten', keterangan: 'Hasil Podes' },
  { id: 'harga-konsumen', nama: 'Statistik Harga Konsumen', katalog: '7104002', periodisasi: 'rutin', tingkat: 'kabupaten', tahunDataSebelum: true, keterangan: 'Tahun judul = tahun data' },
  { id: 'harga-konsumen-perdesaan', nama: 'Statistik Harga Konsumen Perdesaan', katalog: '7104004', periodisasi: 'rutin', tingkat: 'kabupaten', tahunDataSebelum: true, keterangan: 'Tahun judul = tahun data' },
  { id: 'hortikultura', nama: 'Statistik Pertanian Tanaman Hortikultura', katalog: '5204003', periodisasi: 'rutin', tingkat: 'kabupaten', tahunDataSebelum: true, keterangan: 'Tahun judul = tahun data' },
  { id: 'pelabuhan-laut', nama: 'Statistik Pelabuhan Laut', katalog: '8304001', periodisasi: 'rutin', tingkat: 'kabupaten', tahunDataSebelum: true, keterangan: 'Tahun judul = tahun data' },
  { id: 'transportasi-udara', nama: 'Statistik Transportasi Udara', katalog: '8303003', periodisasi: 'rutin', tingkat: 'kabupaten', tahunDataSebelum: true, keterangan: 'Tahun judul = tahun data' },
  { id: 'survei-kebutuhan-data', nama: 'Analisis Hasil Survei Kebutuhan Data', katalog: '1399013', periodisasi: 'rutin', tingkat: 'kabupaten', tahunDataSebelum: true, keterangan: 'Tahun judul = tahun survei' },
  { id: 'lainnya', nama: 'Lainnya (judul bebas)', periodisasi: 'ad-hoc', tingkat: 'kabupaten', keterangan: '' },
];

export interface MasukanSeri {
  seri: string;
  tahunTerbit: number;
  /** Untuk seri kecamatan: nama kecamatan tanpa kata "Kecamatan". */
  kecamatan?: string;
  /** Untuk seri kecamatan: kode kecamatan 7 digit, mis. "6106071". */
  kodeKecamatan?: string;
  /** Untuk seri "lainnya". */
  judul?: string;
}

/** Isian metadata awal dari seri dan profil kantor. */
export function metadataSeri(m: MasukanSeri, kantor: ProfilKantor): Pick<Metadata, 'judul' | 'wilayah' | 'tahunJudul' | 'judulLengkap' | 'katalog' | 'nomorPublikasi' | 'issn' | 'periodisasi' | 'sifat'> {
  const s = SERI.find((x) => x.id === m.seri) ?? SERI.at(-1)!;
  const yy = String(m.tahunTerbit % 100).padStart(2, '0');
  const tahunJudul = s.rentangLimaTahun ? `${m.tahunTerbit - 5}–${m.tahunTerbit - 1}` : String(s.tahunDataSebelum ? m.tahunTerbit - 1 : m.tahunTerbit);
  const kec = m.kecamatan?.trim().replace(/^kecamatan\s+/i, '');
  const wilayah = s.tingkat === 'kecamatan' ? `Kecamatan ${kec || '[Nama Kecamatan]'}` : kantor.wilayah;
  const akhiran = s.tingkat === 'kecamatan' ? (m.kodeKecamatan?.trim() || '[Kode Kecamatan]') : kantor.kodeWilayah;
  let judul = s.nama;
  let judulLengkap: string | undefined;
  switch (s.id) {
    case 'dalam-angka-kabupaten':
    case 'dalam-angka-kecamatan':
      judul = 'Dalam Angka';
      judulLengkap = `${wilayah} Dalam Angka ${tahunJudul}`;
      break;
    case 'pdrb-lapangan-usaha':
    case 'pdrb-pengeluaran':
      judul = 'Produk Domestik Regional Bruto';
      judulLengkap = `Produk Domestik Regional Bruto ${wilayah} Menurut ${s.id === 'pdrb-pengeluaran' ? 'Pengeluaran' : 'Lapangan Usaha'} ${tahunJudul}`;
      break;
    case 'lainnya':
      judul = m.judul?.trim() || '[Judul]';
      break;
  }
  return {
    judul,
    wilayah,
    tahunJudul,
    judulLengkap,
    katalog: s.katalog ? `${s.katalog}.${akhiran}` : '[Katalog]',
    nomorPublikasi: `${kantor.kodeUnit}.${yy}[Nomor urut]`,
    issn: kantor.issnSeri?.[s.id],
    periodisasi: s.periodisasi,
    sifat: 'eksternal',
  };
}
