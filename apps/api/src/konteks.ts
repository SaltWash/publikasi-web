import type { Db } from './db.ts';
import type { ProfilKantor } from '@publikasi-bps/model';

export interface Pengguna {
  id: string;
  surel: string;
  nama: string;
  admin: boolean;
}

export type Peran = 'pemilik' | 'penyunting' | 'penulis' | 'pembaca';

/** Urutan kewenangan: peran yang lebih tinggi mencakup semua hak peran di bawahnya. */
export const TINGKAT_PERAN: Record<Peran, number> = { pembaca: 1, penulis: 2, penyunting: 3, pemilik: 4 };

/** Antarmuka antrean render (packages/render/src/antrean.mjs). */
export interface Perender {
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
}

export interface Konteks {
  db: Db;
  /** Folder penyimpanan berkas aset unggahan. */
  dataDir: string;
  /** Profil kantor penerbit (kode wilayah/unit, alamat) untuk seri dan validator. */
  kantor: ProfilKantor;
  perender: Perender;
  /** Cookie Secure dan pesan galat ringkas. */
  produksi: boolean;
  /** Izinkan siapa pun mendaftar. Bila false, hanya pengguna pertama (admin) atau admin yang membuat akun. */
  pendaftaranTerbuka: boolean;
  /** Percayai X-Forwarded-For untuk alamat IP klien (di belakang reverse proxy). */
  percayaiProxy: boolean;
}

export type Env = { Variables: { pengguna: Pengguna } };

/** Galat API dengan status HTTP dan detail opsional yang dikirim ke klien. */
export class Galat extends Error {
  constructor(public status: number, pesan: string, public detail?: Record<string, unknown>) {
    super(pesan);
  }
}
