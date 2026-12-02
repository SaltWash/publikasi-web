// Klien API tipis. Semua permintaan memakai cookie sesi (same-origin).

export class GalatApi extends Error {
  constructor(public status: number, pesan: string, public detail: any = {}) {
    super(pesan);
  }
}

async function minta<T>(metode: string, jalur: string, badan?: unknown): Promise<T> {
  const init: RequestInit = { method: metode, credentials: 'same-origin', headers: {} };
  if (badan instanceof FormData) init.body = badan;
  else if (badan !== undefined) {
    init.body = JSON.stringify(badan);
    (init.headers as Record<string, string>)['content-type'] = 'application/json';
  }
  const res = await fetch('/api' + jalur, init);
  if (!res.ok) {
    let isi: any = {};
    try { isi = await res.json(); } catch { /* bukan JSON */ }
    const g = new GalatApi(res.status, isi.galat ?? `Permintaan gagal (${res.status})`, isi);
    if (res.status === 401) window.dispatchEvent(new CustomEvent('sesi-berakhir'));
    throw g;
  }
  const jenis = res.headers.get('content-type') ?? '';
  return (jenis.includes('json') ? res.json() : res.blob()) as Promise<T>;
}

export const api = {
  get: <T = any>(j: string) => minta<T>('GET', j),
  post: <T = any>(j: string, b: unknown = {}) => minta<T>('POST', j, b),
  put: <T = any>(j: string, b: unknown) => minta<T>('PUT', j, b),
  patch: <T = any>(j: string, b: unknown) => minta<T>('PATCH', j, b),
  del: <T = any>(j: string) => minta<T>('DELETE', j),
};

export interface Pengguna { id: string; surel: string; nama: string; admin: boolean }
export type Peran = 'pemilik' | 'penyunting' | 'penulis' | 'pembaca';
export const TINGKAT: Record<Peran, number> = { pembaca: 1, penulis: 2, penyunting: 3, pemilik: 4 };
export const boleh = (peran: Peran, minimal: Peran) => TINGKAT[peran] >= TINGKAT[minimal];

export interface Aset {
  id: string; jalur: string; namaAsli: string; jenis: string; ukuran: number;
  lebar: number | null; tinggi: number | null; dibuat: string;
}
export interface CatatanPeriksa { tingkat: 'wajib' | 'saran'; pesan: string }
export interface Temuan { kode: string; tingkat: 'wajib' | 'saran'; lokasi: string; pesan: string; rujukan?: string }

/** POST yang mengembalikan berkas beserta header respons (mis. ukuran dan standar PDF). */
export async function postBerkas(jalur: string, badan: unknown): Promise<{ blob: Blob; header: Headers }> {
  const res = await fetch('/api' + jalur, {
    method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(badan),
  });
  if (!res.ok) {
    let isi: any = {};
    try { isi = await res.json(); } catch { /* bukan JSON */ }
    if (res.status === 401) window.dispatchEvent(new CustomEvent('sesi-berakhir'));
    throw new GalatApi(res.status, isi.galat ?? `Permintaan gagal (${res.status})`, isi);
  }
  return { blob: await res.blob(), header: res.headers };
}

/** Ukuran berkas yang mudah dibaca: 820 KB, 1,4 MB. */
export function ukuranBerkas(b: number) {
  if (b < 1024 * 1024) return `${Math.max(1, Math.round(b / 1024))} KB`;
  return `${(b / 1024 / 1024).toLocaleString('id-ID', { maximumFractionDigits: 1 })} MB`;
}

export const urlAset = (proyekId: string, a: { id: string }) => `/api/proyek/${proyekId}/aset/${a.id}/berkas`;

/** Unduh blob sebagai berkas. */
export function unduh(blob: Blob, nama: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nama;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
