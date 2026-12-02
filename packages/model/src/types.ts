/**
 * Skema konten publikasi BPS (versi 1).
 *
 * Pengguna hanya mengisi konten dan memilih opsi gaya yang dibolehkan Pedoman
 * Pembuatan Publikasi BPS 2023. Semua aturan wajib (urutan bagian, paginasi,
 * label katalog, penomoran tabel/gambar, dll.) diterapkan oleh template Typst
 * di packages/template, bukan oleh pengguna.
 */

export const VERSI_SKEMA = 1;

// ---------------------------------------------------------------------------
// Teks kaya (inline)
// ---------------------------------------------------------------------------

/** Potongan teks dengan format sederhana. String biasa = teks polos. */
export interface Potongan {
  teks: string;
  tebal?: boolean;
  miring?: boolean;
  /** Superskrip, mis. penanda catatan "1)" atau simbol "*". */
  sup?: boolean;
  sub?: boolean;
}

export type Teks = string | Potongan[];

// ---------------------------------------------------------------------------
// Gaya (opsi yang dibolehkan pedoman)
// ---------------------------------------------------------------------------

export type UkuranKertas = 'A4' | 'A5' | 'B5-JIS' | 'B5-ISO' | { lebarCm: number; tinggiCm: number };

export interface Gaya {
  /** Pedoman hlm. 9: A4, A5, B5 JIS, B5 ISO, atau kustom. Default A4. */
  kertas?: UkuranKertas;
  /** Default "potret". Lanskap untuk buku dominan tabel lebar/peta. */
  orientasi?: 'potret' | 'lanskap';
  fontTeks?: string;
  fontJudul?: string;
  /** Pedoman hlm. 17: 8–11 pt untuk pembaca dewasa. Default 10,5. */
  ukuranTeksPt?: number;
  /** Warna aksen (hex). Default biru BPS. */
  warnaAksen?: string;
  /** Pedoman §4.3: footer, margin luar, atau header (kurang lazim). */
  posisiFolio?: 'footer' | 'margin-luar' | 'header';
  /** Nomor bab Arab atau Romawi. Subbab selalu Arab bertitik. */
  nomorBab?: 'arab' | 'romawi';
  /** Tabel/gambar dinomori per bab (Tabel 2.3) atau urut sepanjang buku. */
  penomoranTabelGambar?: 'per-bab' | 'per-buku';
  /** Tabel monokrom bergaris horizontal, atau dengan bidang warna. */
  gayaTabel?: 'monokrom' | 'warna';
  /** Tampilkan label "Bab N" di atas judul bab. Default true. */
  labelBab?: boolean;
}

// ---------------------------------------------------------------------------
// Metadata
// ---------------------------------------------------------------------------

export interface Penerbit {
  /** Mis. "Badan Pusat Statistik Kabupaten Contoh". */
  nama: string;
  /** Baris kedua nama di logo, mis. "Kabupaten Contoh" (daerah dua baris). */
  wilayah?: string;
  /** Ibu kota tempat penandatanganan kata pengantar. */
  kota: string;
  alamat: string;
  kodePos?: string;
  telepon?: string;
  faks?: string;
  situs?: string;
  surel?: string;
}

export interface Metadata {
  /** Judul inti tanpa wilayah dan tahun, mis. "Statistik Daerah". */
  judul: string;
  anakJudul?: string;
  /** Nama wilayah resmi MFD untuk lingkup nonnasional, mis. "Kabupaten Contoh". */
  wilayah?: string;
  /** Tahun judul: tahun data terbaru, rentang "2021–2023", atau "2022 dan 2023". */
  tahunJudul: string;
  /**
   * Judul lengkap manual bila urutan baku (judul, wilayah, tahun) tidak cocok,
   * mis. "Kabupaten Contoh Dalam Angka 2025".
   */
  judulLengkap?: string;
  /** Edisi untuk buku rutin/ber-ISSN. */
  edisi?: { volume: number; nomor?: number; tahun: number };
  /** Mis. "1102001.9999". */
  katalog: string;
  /** Format UUUUU.YYNNN, mis. "99990.25001". */
  nomorPublikasi: string;
  issn?: string;
  isbn?: string;
  /** Rilis ARC/ad hoc dan sifat, untuk validator. */
  sifat?: 'eksternal' | 'internal';
  periodisasi?: 'rutin' | 'ad-hoc';
  tahunTerbit: number;
  penerbit: Penerbit;
  /** Unit penyusun naskah/penyunting/pembuat kover (nama unit, bukan individu). */
  penyusunNaskah: string;
  penyunting: string;
  pembuatKover: string;
  dicetakOleh?: string;
  sumberIlustrasi?: string;
  /** Garuda di kover: hanya buku eksternal pusat yang ditandatangani Kepala BPS (§4.2.1). */
  garuda?: boolean;
  /** Mis. "Cetakan ke-2 (Juni 2025)". */
  cetakan?: string;
}

// ---------------------------------------------------------------------------
// Bagian awal
// ---------------------------------------------------------------------------

export interface PeranTim {
  /** Mis. "Pengarah", "Penanggung Jawab", "Penyunting", "Penulis Naskah", "Penata Letak", "Pengolah Data". */
  peran: string;
  nama: string[];
}

export interface Pengantar {
  paragraf: Teks[];
  /** Mis. "Contoh". Default kota penerbit. */
  tempat?: string;
  /** Mis. "Februari 2025" (paling lama satu bulan sebelum rilis). */
  bulanTahun: string;
  /** Mis. "Kepala Badan Pusat Statistik Kabupaten Contoh". */
  jabatan: string;
  /** Nama jelas tanpa NIP; dicetak tebal. */
  nama: string;
}

// ---------------------------------------------------------------------------
// Blok isi
// ---------------------------------------------------------------------------

export interface BlokParagraf { tipe: 'paragraf'; teks: Teks }
export interface BlokSubjudul { tipe: 'subjudul'; tingkat: 1 | 2 | 3; teks: string }
export interface BlokDaftar { tipe: 'daftar'; berurut?: boolean; butir: Teks[] }
export interface BlokSorotan { tipe: 'sorotan'; judul?: string; teks: Teks[] }
export interface BlokPindahHalaman { tipe: 'pindah-halaman' }

/** Sel kepala tabel. */
export interface SelKepala { teks: string; rentangKolom?: number; rentangBaris?: number }

/** Nilai sel: angka (diformat Indonesia otomatis) atau simbol/teks ("...", "–", "NA"). */
export type NilaiSel = number | string | null;

export interface BarisTabel {
  /** Uraian stub. */
  stub: Teks;
  nilai: NilaiSel[];
  /** Indentasi stub (0 = induk). */
  tingkat?: number;
  /** Baris total/ringkasan dicetak tebal. */
  tebal?: boolean;
}

export interface BlokTabel {
  tipe: 'tabel';
  judul: string;
  /** Kepala kolom bertingkat. Baris terakhir harus memuat semua kolom data. */
  kepala: SelKepala[][];
  /** Judul kolom stub (kolom pertama). */
  judulStub: string;
  baris: BarisTabel[];
  /** Jumlah desimal per kolom data. Default: apa adanya. */
  desimal?: number[];
  catatan?: Teks[];
  sumber: string;
  /** Halaman diputar untuk tabel lebar. */
  lanskap?: boolean;
  /** Lebar relatif kolom (stub + kolom data). */
  lebarKolom?: number[];
}

export interface BlokGambar {
  tipe: 'gambar';
  judul: string;
  /** Path aset relatif terhadap folder proyek. */
  berkas: string;
  /** Lebar relatif terhadap bidang teks. Default "penuh". */
  lebar?: 'penuh' | 'tiga-perempat' | 'setengah';
  catatan?: Teks[];
  sumber?: string;
}

export type Blok =
  | BlokParagraf
  | BlokSubjudul
  | BlokDaftar
  | BlokSorotan
  | BlokTabel
  | BlokGambar
  | BlokPindahHalaman;

export interface Bab {
  judul: string;
  /** Gambar pembatas jadi (unggahan), satu halaman penuh. */
  pembatas?: string;
  /** Isi balik pembatas; kosong bila tidak diisi. */
  balikPembatas?: Blok[];
  blok: Blok[];
}

// ---------------------------------------------------------------------------
// Penutup
// ---------------------------------------------------------------------------

export interface Lampiran { judul: string; blok: Blok[] }

export interface Penutup {
  /** Sementara berupa entri jadi (Chicago author–date); versi terstruktur menyusul. */
  daftarPustaka?: Teks[];
  glosarium?: { istilah: string; definisi: Teks }[];
  lampiran?: Lampiran[];
}

// ---------------------------------------------------------------------------
// Proyek
// ---------------------------------------------------------------------------

export interface Publikasi {
  versiSkema: typeof VERSI_SKEMA;
  gaya?: Gaya;
  meta: Metadata;
  /** Kover jadi hasil unggahan (path aset). Kosong = placeholder panduan. */
  kover?: { depan?: string; belakang?: string };
  /** Berkas logo BPS resmi pengganti logo bawaan template (path aset). */
  logoBps?: string;
  tim: PeranTim[];
  sambutan?: Pengantar & { judul?: string };
  kataPengantar: Pengantar;
  abstraksi?: Teks[];
  /** Tampilkan Penjelasan Umum berisi legenda simbol baku §4.4.2. */
  penjelasanUmum?: boolean;
  bab: Bab[];
  penutup?: Penutup;
}
