// Penyimpan keadaan proyek di sisi klien.
//
// - Setiap bagian (meta, gaya, tim, …, bab:<id>) disimpan otomatis secara
//   terpisah setelah jeda mengetik.
// - `sinkron[bagian]` = versi server saat bagian itu terakhir diselaraskan; nilai
//   ini dikirim sebagai versiDasar sehingga server menolak (409) bila orang lain
//   sudah mengubah bagian yang sama.
// - Penyegaran berkala mengambil perubahan orang lain untuk bagian yang tidak
//   sedang disunting secara lokal.
import { useSyncExternalStore } from 'react';
import type { Bab, Publikasi } from '@publikasi-bps/model';
import { api, GalatApi, type Peran } from '../api.ts';

export type Bagian = 'meta' | 'gaya' | 'tim' | 'kataPengantar' | 'sambutan' | 'abstraksi' | 'penjelasanUmum' | 'singkatan' | 'bagianTambahan' | 'penutup' | 'kover' | 'logoBps';
export const SEMUA_BAGIAN: Bagian[] = ['meta', 'gaya', 'tim', 'kataPengantar', 'sambutan', 'abstraksi', 'penjelasanUmum', 'singkatan', 'bagianTambahan', 'penutup', 'kover', 'logoBps'];

export interface InfoKunci { babId: string; penggunaId: string; nama: string; sampai: string }

export interface Keadaan {
  status: 'memuat' | 'siap' | 'galat';
  galat?: string;
  id: string;
  judul: string;
  versi: number;
  peran: Peran;
  data: Publikasi;
  kunci: InfoKunci[];
  /** Bagian yang punya perubahan lokal belum tersimpan. */
  kotor: ReadonlySet<string>;
  menyimpan: ReadonlySet<string>;
  /** Bagian yang ditolak server karena diubah orang lain. */
  konflik: ReadonlySet<string>;
  /** Pesan galat terakhir dari penyimpanan. */
  pesan?: string;
  /**
   * Bertambah setiap kali isi bagian diganti dari server (bukan dari ketikan
   * sendiri). Dipakai sebagai `key` editor agar dimuat ulang hanya saat itu.
   */
  generasi: Readonly<Record<string, number>>;
}

const JEDA_SIMPAN = 1200;

export class TokoProyek {
  #k: Keadaan;
  #pendengar = new Set<() => void>();
  #pewaktu = new Map<string, ReturnType<typeof setTimeout>>();
  #berjalan = new Map<string, Promise<void>>();
  sinkron: Record<string, number> = {};

  constructor(id: string) {
    this.#k = {
      status: 'memuat', id, judul: '', versi: 0, peran: 'pembaca', data: null as unknown as Publikasi, kunci: [],
      kotor: new Set(), menyimpan: new Set(), konflik: new Set(), generasi: {},
    };
  }

  langganan = (f: () => void) => { this.#pendengar.add(f); return () => this.#pendengar.delete(f); };
  ambil = () => this.#k;
  #set(p: Partial<Keadaan>) {
    this.#k = { ...this.#k, ...p };
    for (const f of this.#pendengar) f();
  }
  #naikkanGenerasi(bagian: string[]) {
    if (!bagian.length) return;
    const g = { ...this.#k.generasi };
    for (const b of bagian) g[b] = (g[b] ?? 0) + 1;
    this.#set({ generasi: g });
  }
  #ubahSet(kunci: 'kotor' | 'menyimpan' | 'konflik', bagian: string, ada: boolean) {
    const s = new Set(this.#k[kunci]);
    if (ada) s.add(bagian); else s.delete(bagian);
    this.#set({ [kunci]: s } as Partial<Keadaan>);
  }

  async muat() {
    try {
      const p = await api.get(`/proyek/${this.#k.id}`);
      this.sinkron = {};
      for (const b of SEMUA_BAGIAN) this.sinkron[b] = p.versi;
      for (const b of p.data.bab) this.sinkron[`bab:${b.id}`] = p.versi;
      this.sinkron['urutan-bab'] = p.versi;
      this.#set({ status: 'siap', judul: p.judul, versi: p.versi, peran: p.peran, data: p.data, kunci: p.kunci, kotor: new Set(), konflik: new Set(), pesan: undefined });
    } catch (e) {
      this.#set({ status: 'galat', galat: e instanceof GalatApi ? e.message : String(e) });
    }
  }

  /** Ambil perubahan orang lain untuk bagian yang tidak sedang disunting. */
  async segarkan() {
    if (this.#k.status !== 'siap') return;
    let p;
    try { p = await api.get(`/proyek/${this.#k.id}`); } catch { return; }
    const k = this.#k;
    const data: Record<string, unknown> = { ...k.data };
    const vb: Record<string, number> = p.versiBagian ?? {};
    const diganti: string[] = [];
    for (const b of SEMUA_BAGIAN) {
      if (k.kotor.has(b) || k.menyimpan.has(b)) continue;
      if ((vb[b] ?? 0) > (this.sinkron[b] ?? 0)) {
        if (p.data[b] === undefined) delete data[b]; else data[b] = p.data[b];
        this.sinkron[b] = p.versi;
        diganti.push(b);
      }
    }
    // Bab: urutan dari server; isi lokal dipertahankan untuk bab yang sedang disunting.
    const lokal = new Map(k.data.bab.map((b) => [b.id, b]));
    const bab = (p.data.bab as Bab[]).map((b) => {
      const kunci = `bab:${b.id}`;
      const milikLokal = lokal.get(b.id);
      if (milikLokal && (k.kotor.has(kunci) || k.menyimpan.has(kunci))) return milikLokal;
      if (!milikLokal || (vb[kunci] ?? 0) > (this.sinkron[kunci] ?? 0)) {
        this.sinkron[kunci] = p.versi;
        if (milikLokal) diganti.push(kunci);
        return b;
      }
      return milikLokal;
    });
    this.sinkron['urutan-bab'] = Math.max(this.sinkron['urutan-bab'] ?? 0, vb['urutan-bab'] ?? 0);
    this.#set({ data: { ...(data as Publikasi), bab }, kunci: p.kunci, peran: p.peran, judul: p.judul, versi: Math.max(k.versi, p.versi) });
    this.#naikkanGenerasi(diganti);
  }

  /** Ubah bagian non-bab secara lokal dan jadwalkan penyimpanan. */
  ubah<B extends Bagian>(bagian: B, nilai: Publikasi[B]) {
    const data = { ...this.#k.data } as Record<string, unknown>;
    if (nilai === undefined) delete data[bagian]; else data[bagian] = nilai;
    this.#set({ data: data as Publikasi });
    this.#ubahSet('kotor', bagian, true);
    this.#jadwalkan(bagian, () => this.#simpanBagian(bagian));
  }

  /** Ubah isi bab secara lokal dan jadwalkan penyimpanan (bab harus sudah dikunci). */
  ubahBab(bab: Bab) {
    const data = { ...this.#k.data, bab: this.#k.data.bab.map((b) => (b.id === bab.id ? bab : b)) };
    this.#set({ data });
    this.#ubahSet('kotor', `bab:${bab.id}`, true);
    this.#jadwalkan(`bab:${bab.id}`, () => this.#simpanBab(bab.id));
  }

  #jadwalkan(bagian: string, f: () => Promise<void>) {
    clearTimeout(this.#pewaktu.get(bagian));
    this.#pewaktu.set(bagian, setTimeout(() => { this.#pewaktu.delete(bagian); this.#jalankan(bagian, f); }, JEDA_SIMPAN));
  }

  /** Satu penyimpanan per bagian pada satu waktu; perubahan baru selama menyimpan dijadwalkan ulang. */
  #jalankan(bagian: string, f: () => Promise<void>) {
    const sebelum = this.#berjalan.get(bagian) ?? Promise.resolve();
    const p = sebelum.then(f).finally(() => { if (this.#berjalan.get(bagian) === p) this.#berjalan.delete(bagian); });
    this.#berjalan.set(bagian, p);
    return p;
  }

  /** Simpan segera semua perubahan yang tertunda (mis. sebelum ekspor PDF atau berpindah bab). */
  async tuntaskan() {
    for (const [bagian, t] of [...this.#pewaktu]) {
      clearTimeout(t);
      this.#pewaktu.delete(bagian);
      this.#jalankan(bagian, () => (bagian.startsWith('bab:') ? this.#simpanBab(bagian.slice(4)) : this.#simpanBagian(bagian as Bagian)));
    }
    await Promise.all([...this.#berjalan.values()].map((p) => p.catch(() => {})));
  }

  #catatVersi(versi: number) {
    this.#set({ versi: Math.max(this.#k.versi, versi) });
  }

  async #simpanBagian(bagian: Bagian) {
    if (!this.#k.kotor.has(bagian)) return;
    const nilai = this.#k.data[bagian];
    this.#ubahSet('kotor', bagian, false);
    this.#ubahSet('menyimpan', bagian, true);
    try {
      const r = await api.patch(`/proyek/${this.#k.id}`, { versiDasar: this.sinkron[bagian] ?? 0, ubah: { [bagian]: nilai ?? null } });
      this.sinkron[bagian] = r.versi;
      this.#catatVersi(r.versi);
      if (bagian === 'meta') {
        const m = this.#k.data.meta;
        this.#set({ judul: m.judulLengkap ?? [m.judul, m.wilayah, m.tahunJudul].filter(Boolean).join(' ') });
      }
      this.#set({ pesan: undefined });
    } catch (e) {
      this.#tanganiGalat(bagian, e);
    } finally {
      this.#ubahSet('menyimpan', bagian, false);
    }
  }

  async #simpanBab(babId: string, ulang = true): Promise<void> {
    const kunci = `bab:${babId}`;
    if (!this.#k.kotor.has(kunci)) return;
    const bab = this.#k.data.bab.find((b) => b.id === babId);
    if (!bab) return;
    this.#ubahSet('kotor', kunci, false);
    this.#ubahSet('menyimpan', kunci, true);
    try {
      const { id: _, ...isi } = bab;
      const r = await api.put(`/proyek/${this.#k.id}/bab/${babId}`, { versiDasar: this.sinkron[kunci] ?? 0, bab: isi });
      this.sinkron[kunci] = r.versi;
      this.#catatVersi(r.versi);
      this.#set({ pesan: undefined });
    } catch (e) {
      // Kunci kedaluwarsa (mis. komputer tidur): ambil ulang sekali lalu coba lagi.
      if (ulang && e instanceof GalatApi && e.status === 428 && (await this.kunciBab(babId)).ok) {
        this.#ubahSet('menyimpan', kunci, false);
        this.#ubahSet('kotor', kunci, true);
        return this.#simpanBab(babId, false);
      }
      this.#tanganiGalat(kunci, e);
    } finally {
      this.#ubahSet('menyimpan', kunci, false);
    }
  }

  #tanganiGalat(bagian: string, e: unknown) {
    this.#ubahSet('kotor', bagian, true); // perubahan lokal tetap ada
    if (e instanceof GalatApi && e.status === 409) this.#ubahSet('konflik', bagian, true);
    const rincian = e instanceof GalatApi && e.detail?.masalah ? ': ' + e.detail.masalah.map((m: any) => `${m.jalur} ${m.pesan}`).slice(0, 3).join('; ') : '';
    this.#set({ pesan: (e instanceof GalatApi ? e.message : 'Gagal menyimpan; periksa koneksi') + rincian });
  }

  /** Buang perubahan lokal bagian yang konflik dan ambil versi server. */
  async ambilVersiServer(bagian: string) {
    const p = await api.get(`/proyek/${this.#k.id}`);
    const data: Record<string, unknown> = { ...this.#k.data };
    if (bagian.startsWith('bab:')) {
      const srv = (p.data.bab as Bab[]).find((b) => b.id === bagian.slice(4));
      data.bab = srv ? this.#k.data.bab.map((b) => (b.id === srv.id ? srv : b)) : this.#k.data.bab.filter((b) => `bab:${b.id}` !== bagian);
    } else if (p.data[bagian] === undefined) delete data[bagian];
    else data[bagian] = p.data[bagian];
    this.sinkron[bagian] = p.versi;
    this.#ubahSet('kotor', bagian, false);
    this.#ubahSet('konflik', bagian, false);
    this.#set({ data: data as Publikasi, pesan: undefined });
    this.#naikkanGenerasi([bagian]);
  }

  // --- Struktur bab (langsung ke server) --------------------------------------

  async tambahBab(judul: string, posisi?: number) {
    const r = await api.post(`/proyek/${this.#k.id}/bab`, { versiDasar: this.sinkron['urutan-bab'] ?? 0, judul, posisi });
    await this.segarkanStruktur(r.versi);
    return r.babId as string;
  }

  async hapusBab(babId: string, paksa = false) {
    await this.tuntaskan();
    const r = await api.del(`/proyek/${this.#k.id}/bab/${babId}?versiDasar=${this.sinkron['urutan-bab'] ?? 0}${paksa ? '&paksa=1' : ''}`);
    await this.segarkanStruktur(r.versi);
  }

  async urutkanBab(urutan: string[]) {
    const r = await api.put(`/proyek/${this.#k.id}/urutan-bab`, { versiDasar: this.sinkron['urutan-bab'] ?? 0, urutan });
    await this.segarkanStruktur(r.versi);
  }

  async segarkanStruktur(versi: number) {
    this.sinkron['urutan-bab'] = versi;
    await this.segarkan();
  }

  // --- Kunci bab ---------------------------------------------------------------

  /** Bertambah setiap kali kunci bab diminta; pelepasan yang tertinggal tidak boleh menghapus kunci yang lebih baru. */
  #genKunci = new Map<string, number>();

  async kunciBab(babId: string, paksa = false): Promise<{ ok: true } | { ok: false; oleh?: string; pesan: string }> {
    this.#genKunci.set(babId, (this.#genKunci.get(babId) ?? 0) + 1);
    try {
      await api.post(`/proyek/${this.#k.id}/bab/${babId}/kunci${paksa ? '?paksa=1' : ''}`);
      return { ok: true };
    } catch (e) {
      if (e instanceof GalatApi) return { ok: false, oleh: e.detail?.oleh, pesan: e.message };
      return { ok: false, pesan: String(e) };
    }
  }

  /** Lepas kunci tanpa menunggu, tetap terkirim walau halaman sedang ditutup. */
  lepasBabSegera(babId: string) {
    fetch(`/api/proyek/${this.#k.id}/bab/${babId}/kunci`, { method: 'DELETE', keepalive: true, credentials: 'same-origin' }).catch(() => {});
  }

  async lepasBab(babId: string) {
    const gen = this.#genKunci.get(babId);
    await this.tuntaskan();
    // Bab dibuka lagi (mis. kembali cepat ke bab yang sama) sebelum pelepasan terkirim: kunci tetap dipegang.
    if (this.#genKunci.get(babId) !== gen) return;
    await api.del(`/proyek/${this.#k.id}/bab/${babId}/kunci`).catch(() => {});
  }
}

export function useToko(toko: TokoProyek) {
  return useSyncExternalStore(toko.langganan, toko.ambil);
}
