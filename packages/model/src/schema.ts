/**
 * Skema konten publikasi BPS (versi 1), dipakai bersama oleh API, web, dan template.
 *
 * Pengguna hanya mengisi konten dan memilih opsi gaya yang dibolehkan Pedoman
 * Pembuatan Publikasi BPS 2023. Aturan wajib (urutan bagian, paginasi, label
 * katalog, penomoran tabel/gambar, dll.) diterapkan oleh template Typst.
 */
import { z } from 'zod';

export const VERSI_SKEMA = 1;

const teksPendek = z.string().max(500);
const teksPanjang = z.string().max(20_000);
/** Path aset relatif folder proyek, mis. "aset/3f2a….svg". */
const jalurAset = z.string().regex(/^aset\/[A-Za-z0-9._-]+$/, 'path aset tidak valid');

// --- Teks kaya --------------------------------------------------------------

export const Potongan = z.object({
  teks: teksPanjang,
  tebal: z.boolean().optional(),
  miring: z.boolean().optional(),
  /** Superskrip, mis. penanda catatan "1)" atau simbol "*". */
  sup: z.boolean().optional(),
  sub: z.boolean().optional(),
});
/** String biasa = teks polos; larik potongan = teks berformat. */
export const Teks = z.union([teksPanjang, z.array(Potongan).max(500)]);

// --- Gaya (opsi yang dibolehkan pedoman) -------------------------------------

export const UkuranKertas = z.union([
  z.enum(['A4', 'A5', 'B5-JIS', 'B5-ISO']),
  z.object({ lebarCm: z.number().min(10).max(42), tinggiCm: z.number().min(10).max(42) }),
]);

export const Gaya = z.object({
  /** Pedoman hlm. 9: A4, A5, B5 JIS, B5 ISO, atau kustom. Default A4. */
  kertas: UkuranKertas.optional(),
  orientasi: z.enum(['potret', 'lanskap']).optional(),
  fontTeks: teksPendek.optional(),
  fontJudul: teksPendek.optional(),
  /** Pedoman hlm. 17: 8–11 pt untuk pembaca dewasa. */
  ukuranTeksPt: z.number().min(8).max(11).optional(),
  warnaAksen: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  /** §4.3: footer, margin luar, atau header (kurang lazim). */
  posisiFolio: z.enum(['footer', 'margin-luar', 'header']).optional(),
  /** polos: tanpa hiasan; sudut: lengkung di sudut atas luar dan nomor halaman berlatar warna aksen. */
  ornamen: z.enum(['polos', 'sudut', 'pita']).optional(),
  /**
   * baku: tata letak umum. dalam-angka: seperti seri Dalam Angka (sans, judul bagian kapital di tengah,
   * running title di header dan folio di footer, satu tabel per halaman, tabel berlatar oranye).
   */
  tataLetak: z.enum(['baku', 'dalam-angka', 'dalam-angka-kecamatan', 'majalah', 'laporan']).optional(),
  /** Bab tanpa desain pembatas unggahan mendapat pembatas otomatis: halaman warna aksen dengan nomor dan judul bab. */
  pembatasOtomatis: z.boolean().optional(),
  nomorBab: z.enum(['arab', 'romawi']).optional(),
  /** per-bab: Tabel 2.3; per-subbab: Tabel 2.1.3 (bab.subbab.urut, seperti Dalam Angka); per-buku: Tabel 7. */
  penomoranTabelGambar: z.enum(['per-bab', 'per-subbab', 'per-buku']).optional(),
  /** Penomoran gambar bila berbeda dari tabel (mis. Kecamatan Dalam Angka: tabel per subbab, gambar per buku). */
  penomoranGambar: z.enum(['per-bab', 'per-subbab', 'per-buku']).optional(),
  /** Tata letak Dalam Angka: running title di header (kabupaten) atau di footer di samping folio (kecamatan). */
  runningTitle: z.enum(['header', 'footer']).optional(),
  /** monokrom: garis horizontal; warna: kepala berlatar lembut; tegas: kepala berwarna penuh, teks putih, baris berselang. */
  /** dalam-angka: kepala berwarna penuh berteks gelap, baris berselang, baris jumlah berwarna, tanpa garis. */
  gayaTabel: z.enum(['monokrom', 'warna', 'tegas', 'dalam-angka']).optional(),
  labelBab: z.boolean().optional(),
});

// --- Metadata ---------------------------------------------------------------

export const Penerbit = z.object({
  /** Mis. "Badan Pusat Statistik Kabupaten Contoh". */
  nama: teksPendek,
  /** Baris kedua nama di logo, mis. "Kabupaten Contoh". */
  wilayah: teksPendek.optional(),
  /** Ibu kota tempat penandatanganan kata pengantar. */
  kota: teksPendek,
  alamat: teksPendek,
  kodePos: teksPendek.optional(),
  telepon: teksPendek.optional(),
  faks: teksPendek.optional(),
  situs: teksPendek.optional(),
  surel: teksPendek.optional(),
});

export const Metadata = z.object({
  /** Judul inti tanpa wilayah dan tahun, mis. "Statistik Daerah". */
  judul: teksPendek,
  anakJudul: teksPendek.optional(),
  /** Nama wilayah resmi MFD untuk lingkup nonnasional. */
  wilayah: teksPendek.optional(),
  /** Tahun data terbaru, rentang "2021–2023", atau "2022 dan 2023". */
  tahunJudul: teksPendek,
  /** Judul lengkap manual bila urutan baku (judul, wilayah, tahun) tidak cocok. */
  judulLengkap: teksPendek.optional(),
  edisi: z.object({ volume: z.number().int().min(1), nomor: z.number().int().min(1).optional(), tahun: z.number().int() }).optional(),
  /** Mis. "1102001.9999"; format diperiksa validator, bukan di sini, agar draf tetap bisa disimpan. */
  katalog: teksPendek,
  /** Format UUUUU.YYNNN. */
  nomorPublikasi: teksPendek,
  issn: teksPendek.optional(),
  isbn: teksPendek.optional(),
  sifat: z.enum(['eksternal', 'internal']).optional(),
  periodisasi: z.enum(['rutin', 'ad-hoc']).optional(),
  tahunTerbit: z.number().int(),
  penerbit: Penerbit,
  penyusunNaskah: teksPendek,
  penyunting: teksPendek,
  pembuatKover: teksPendek,
  /** Hanya untuk publikasi lama yang dicetak; publikasi PDF tidak mengisinya. */
  dicetakOleh: teksPendek.optional(),
  sumberIlustrasi: teksPendek.optional(),
  cetakan: teksPendek.optional(),
  /** Garuda di kover: hanya buku eksternal pusat yang ditandatangani Kepala BPS (§4.2.1). */
  garuda: z.boolean().optional(),
});

// --- Bagian awal ------------------------------------------------------------

export const PeranTim = z.object({ peran: teksPendek, nama: z.array(teksPendek).max(100) });

export const Pengantar = z.object({
  paragraf: z.array(Teks).max(100),
  tempat: teksPendek.optional(),
  /** Mis. "Februari 2025" (paling lama satu bulan sebelum rilis). */
  bulanTahun: teksPendek,
  jabatan: teksPendek,
  /** Nama jelas tanpa NIP; dicetak tebal. */
  nama: teksPendek,
  /** Foto penanda tangan (opsional), ditampilkan di samping teks. */
  foto: jalurAset.optional(),
  /** Tanda tangan pindaian resmi (opsional; hanya dengan izin pejabat yang bersangkutan). */
  tandaTangan: jalurAset.optional(),
});

// --- Blok isi ---------------------------------------------------------------

export const SelKepala = z.object({
  teks: teksPendek,
  rentangKolom: z.number().int().min(1).max(50).optional(),
  rentangBaris: z.number().int().min(1).max(10).optional(),
});
/** Angka (diformat Indonesia otomatis) atau simbol/teks ("...", "–", "NA"). */
export const NilaiSel = z.union([z.number(), teksPendek, z.null()]);
export const BarisTabel = z.object({
  stub: Teks,
  nilai: z.array(NilaiSel).max(60),
  tingkat: z.number().int().min(0).max(4).optional(),
  tebal: z.boolean().optional(),
});

export const BlokParagraf = z.object({ tipe: z.literal('paragraf'), teks: Teks });
export const BlokSubjudul = z.object({
  tipe: z.literal('subjudul'),
  tingkat: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  teks: teksPendek,
  /** false: judul tanpa nomor (mis. Penjelasan Teknis, Ulasan); tidak menggeser nomor subbab dan tabel. */
  bernomor: z.boolean().optional(),
});
export const BlokDaftar = z.object({ tipe: z.literal('daftar'), berurut: z.boolean().optional(), butir: z.array(Teks).max(500) });
export const BlokSorotan = z.object({ tipe: z.literal('sorotan'), judul: teksPendek.optional(), teks: z.array(Teks).max(50) });
export const BlokPindahHalaman = z.object({ tipe: z.literal('pindah-halaman') });
export const BlokTabel = z.object({
  tipe: z.literal('tabel'),
  judul: teksPendek,
  /** Kepala kolom bertingkat; baris pertama mencakup semua kolom data. */
  kepala: z.array(z.array(SelKepala).max(60)).min(1).max(6),
  judulStub: teksPendek,
  baris: z.array(BarisTabel).max(5000),
  desimal: z.array(z.number().int().min(0).max(6)).optional(),
  catatan: z.array(Teks).max(30).optional(),
  sumber: teksPendek,
  lanskap: z.boolean().optional(),
  lebarKolom: z.array(z.number().positive()).optional(),
});
export const BlokGambar = z.object({
  tipe: z.literal('gambar'),
  judul: teksPendek,
  berkas: jalurAset,
  /** Teks alternatif untuk pembaca layar (PDF/UA): isi gambar, bukan judulnya. Bila kosong dipakai judul. */
  alt: z.string().max(1000).optional(),
  lebar: z.enum(['penuh', 'tiga-perempat', 'setengah']).optional(),
  catatan: z.array(Teks).max(30).optional(),
  sumber: teksPendek.optional(),
});

/**
 * Grafik dari data, digambar template sebagai vektor dengan font dan format
 * angka publikasi. Jenis mengikuti Pedoman Gbr. 41: perbandingan (batang),
 * komposisi (batang bertumpuk), perubahan waktu (garis).
 */
export const BlokGrafik = z.object({
  tipe: z.literal('grafik'),
  /** lingkaran/donat: komposisi satu seri (seri pertama) menurut kategori. */
  jenis: z.enum(['batang', 'batang-horizontal', 'batang-bertumpuk', 'garis', 'lingkaran', 'donat']),
  judul: teksPendek,
  /** Label sumbu kategori, mis. tahun atau nama kecamatan. */
  kategori: z.array(teksPendek).min(1).max(60),
  seri: z.array(z.object({ nama: teksPendek, nilai: z.array(z.number().nullable()).max(60) })).min(1).max(8),
  /** Satuan pada sumbu nilai, mis. "persen" atau "ribu jiwa". */
  satuan: teksPendek.optional(),
  desimal: z.number().int().min(0).max(4).optional(),
  /** Tampilkan nilai pada batang/titik. */
  labelNilai: z.boolean().optional(),
  /** Garis tolok ukur, mis. rata-rata provinsi. */
  garisAcuan: z.object({ nilai: z.number(), label: teksPendek }).optional(),
  lebar: z.enum(['penuh', 'tiga-perempat', 'setengah']).optional(),
  catatan: z.array(Teks).max(30).optional(),
  sumber: teksPendek.optional(),
});

/**
 * Rumus dalam sintaks sederhana (lihat rumus.ts), mis. "AM = JPKK / (Jumlah Penduduk) × 100",
 * beserta keterangan simbolnya.
 */
export const BlokRumus = z.object({
  tipe: z.literal('rumus'),
  rumus: z.string().max(300),
  keterangan: z.array(z.object({ simbol: teksPendek, arti: z.string().max(500) })).max(40).optional(),
});

export const Blok = z.discriminatedUnion('tipe', [
  BlokParagraf, BlokSubjudul, BlokDaftar, BlokSorotan, BlokTabel, BlokGambar, BlokGrafik, BlokPindahHalaman, BlokRumus,
]);

export const Bab = z.object({
  /** Id stabil untuk kunci dan penyuntingan per bab. */
  id: z.string().min(1).max(64),
  judul: teksPendek,
  /** Kalimat sorotan di bawah judul bab (mis. Statistik Daerah: temuan utama bab). */
  anakJudul: z.string().max(300).optional(),
  /** Gambar pembatas jadi (unggahan), satu halaman penuh. */
  pembatas: jalurAset.optional(),
  balikPembatas: z.array(Blok).max(200).optional(),
  blok: z.array(Blok).max(5000),
});

// --- Penutup ----------------------------------------------------------------

export const Lampiran = z.object({ judul: teksPendek, blok: z.array(Blok).max(5000) });
export const Penutup = z.object({
  daftarPustaka: z.array(Teks).max(2000).optional(),
  /**
   * Indeks subjek: istilah yang dicari pembaca. Halaman diisi otomatis dari
   * kemunculan istilah (tanpa membedakan huruf besar/kecil) di isi bab.
   */
  indeks: z.array(teksPendek).max(1000).optional(),
  glosarium: z.array(z.object({ istilah: teksPendek, definisi: Teks })).max(2000).optional(),
  lampiran: z.array(Lampiran).max(200).optional(),
});

// --- Bagian tambahan -----------------------------------------------------------

/**
 * Bagian bebas di luar susunan baku, mis. Kontributor Data (setelah tim),
 * Daftar Singkatan (setelah penjelasan umum), atau Statistik Kunci (sebelum bab 1,
 * bernomor Arab). Masuk daftar isi; tabel/gambarnya tidak bernomor.
 */
export const BagianTambahan = z.object({
  id: z.string().min(1).max(64),
  judul: teksPendek,
  posisi: z.enum(['setelah-tim', 'setelah-penjelasan-umum', 'sebelum-bab']),
  blok: z.array(Blok).max(2000),
});

// --- Publikasi --------------------------------------------------------------

export const Publikasi = z.object({
  versiSkema: z.literal(VERSI_SKEMA),
  gaya: Gaya.optional(),
  meta: Metadata,
  kover: z.object({ depan: jalurAset.optional(), belakang: jalurAset.optional() }).optional(),
  logoBps: jalurAset.optional(),
  tim: z.array(PeranTim).max(50),
  sambutan: Pengantar.extend({ judul: teksPendek.optional() }).optional(),
  kataPengantar: Pengantar,
  abstraksi: z.array(Teks).max(100).optional(),
  /** Tampilkan Penjelasan Umum berisi legenda simbol baku §4.4.2. */
  penjelasanUmum: z.boolean().optional(),
  /** Daftar Singkatan (bagian awal, setelah Penjelasan Umum). */
  singkatan: z.array(z.object({ singkatan: teksPendek, kepanjangan: teksPendek })).max(1000).optional(),
  bagianTambahan: z.array(BagianTambahan).max(20).optional(),
  bab: z.array(Bab).max(100),
  penutup: Penutup.optional(),
});

export type Potongan = z.infer<typeof Potongan>;
export type SelKepala = z.infer<typeof SelKepala>;
export type BarisTabel = z.infer<typeof BarisTabel>;
export type Teks = z.infer<typeof Teks>;
export type Gaya = z.infer<typeof Gaya>;
export type Metadata = z.infer<typeof Metadata>;
export type Penerbit = z.infer<typeof Penerbit>;
export type PeranTim = z.infer<typeof PeranTim>;
export type Pengantar = z.infer<typeof Pengantar>;
export type Blok = z.infer<typeof Blok>;
export type BlokTabel = z.infer<typeof BlokTabel>;
export type BlokGambar = z.infer<typeof BlokGambar>;
export type BlokGrafik = z.infer<typeof BlokGrafik>;
export type BlokRumus = z.infer<typeof BlokRumus>;
export type Bab = z.infer<typeof Bab>;
export type BagianTambahan = z.infer<typeof BagianTambahan>;
export type Penutup = z.infer<typeof Penutup>;
export type Publikasi = z.infer<typeof Publikasi>;

/** Semua path aset yang dirujuk oleh data publikasi. */
export function asetDirujuk(p: Publikasi): Set<string> {
  const s = new Set<string>();
  const blok = (bs: Blok[] | undefined) => bs?.forEach((b) => { if (b.tipe === 'gambar') s.add(b.berkas); });
  if (p.kover?.depan) s.add(p.kover.depan);
  if (p.kover?.belakang) s.add(p.kover.belakang);
  if (p.logoBps) s.add(p.logoBps);
  for (const x of [p.kataPengantar, p.sambutan]) {
    if (x?.foto) s.add(x.foto);
    if (x?.tandaTangan) s.add(x.tandaTangan);
  }
  p.bagianTambahan?.forEach((b) => blok(b.blok));
  for (const b of p.bab) {
    if (b.pembatas) s.add(b.pembatas);
    blok(b.balikPembatas);
    blok(b.blok);
  }
  p.penutup?.lampiran?.forEach((l) => blok(l.blok));
  return s;
}
