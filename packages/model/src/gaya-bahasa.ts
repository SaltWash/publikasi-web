// Pemeriksaan gaya penulisan (saran, bukan wajib).
// - Kapitalisasi judul tabel/gambar: kapital awal kata kecuali kata tugas (Pedoman §4.4).
// - Panjang kalimat: sebaiknya tidak lebih dari empat baris (Pedoman hlm. 103).
// - Istilah asing tanpa cetak miring, dengan padanan bahasa Indonesia bila ada.
// - Pola tulisan "berbunyi mesin" (diadaptasi dari pola Humanizer / Wikipedia
//   "Signs of AI writing" ke bahasa Indonesia): kontras "bukan hanya …, tetapi …",
//   frasa klise, dan penekanan yang tidak menambah fakta.
import type { Teks } from './schema.ts';

/** Kata tugas yang ditulis kecil di tengah judul. */
export const KATA_TUGAS = new Set([
  'di', 'ke', 'dari', 'dan', 'atau', 'yang', 'untuk', 'pada', 'dengan', 'dalam', 'oleh', 'per', 'sebagai',
  'terhadap', 'tentang', 'serta', 'bagi', 'antara', 'tanpa', 'sejak', 'hingga', 'sampai', 'akan',
  'para', 'si', 'sang', 'kepada', 'daripada', 'karena', 'agar', 'bahwa', 'pun', 'lah', 'kah', 'nya', 'vs',
]);

/** Kata pada judul yang menyalahi kapitalisasi (di luar tanda kurung satuan). */
export function salahKapital(judul: string): string[] {
  // Satuan dalam kurung ditulis kecil, mis. "(jiwa)", jadi dikecualikan.
  const tanpaKurung = judul.replace(/\([^)]*\)/g, ' ');
  const kata = tanpaKurung.split(/[\s,:;/]+/).filter(Boolean);
  const salah: string[] = [];
  kata.forEach((k, i) => {
    const huruf = k.replace(/^[^\p{L}]+/u, '');
    if (!huruf || !/^\p{L}/u.test(huruf)) return; // angka, simbol, rentang tahun
    const kecil = huruf.toLowerCase();
    if (i > 0 && KATA_TUGAS.has(kecil)) {
      if (huruf[0] !== huruf[0]!.toLowerCase()) salah.push(k);
    } else if (huruf[0] === huruf[0]!.toLowerCase() && huruf[0] !== huruf[0]!.toUpperCase()) {
      salah.push(k);
    }
  });
  return salah;
}

/** Pecah teks menjadi kalimat (sederhana; tidak memotong singkatan umum dan angka desimal). */
export function kalimat(teks: string): string[] {
  const aman = teks.replace(/\b(dll|dsb|dst|mis|yth|no|hlm|tbk|kab|kec|prov)\./gi, '$1․').replace(/(\d)\.(\d)/g, '$1․$2');
  return aman.split(/(?<=[.!?])\s+(?=[\p{Lu}"“(0-9])/u).map((s) => s.replace(/․/g, '.').trim()).filter(Boolean);
}

/** Kalimat dengan lebih dari ~50 kata (± empat baris pada bidang teks A4). */
export function kalimatPanjang(teks: string, batas = 50): string[] {
  return kalimat(teks).filter((s) => s.split(/\s+/).length > batas);
}

/** Istilah asing umum → padanan bahasa Indonesia (KBBI/PUEBI). */
export const ISTILAH_ASING: Record<string, string> = {
  online: 'daring', offline: 'luring', trend: 'tren', smartphone: 'ponsel pintar', update: 'pembaruan',
  'e-commerce': 'niaga elektronik', gadget: 'gawai', download: 'unduh', upload: 'unggah', email: 'surel',
  'e-mail': 'surel', website: 'situs web', dashboard: 'dasbor', feedback: 'umpan balik', workshop: 'lokakarya',
  meeting: 'rapat', deadline: 'tenggat', stakeholder: 'pemangku kepentingan', leverage: 'daya ungkit',
  'real-time': 'waktu nyata', input: 'masukan', 'big data': 'mahadata', platform: 'platform (miringkan bila istilah asing)',
};

/** Istilah asing yang muncul tanpa cetak miring. */
export function istilahAsingTegak(t: Teks): string[] {
  const potongan = typeof t === 'string' ? [{ teks: t, miring: false }] : t;
  const temu = new Set<string>();
  for (const p of potongan) {
    if (p.miring) continue;
    const s = p.teks.toLowerCase();
    for (const istilah of Object.keys(ISTILAH_ASING)) {
      if (istilah === 'input' || istilah === 'platform') continue; // sudah lazim/diserap; terlalu banyak positif palsu
      if (new RegExp(`(^|[^\\p{L}-])${istilah}($|[^\\p{L}-])`, 'u').test(s)) temu.add(istilah);
    }
  }
  return [...temu];
}

interface Pola { kode: string; pola: RegExp; pesan: string }

export const POLA_GAYA: Pola[] = [
  {
    kode: 'gaya-kontras',
    pola: /\b(bukan|tidak)\s+(hanya|sekadar|semata(-mata)?|cuma)\b[^.;]{0,120}?\b(tetapi|melainkan|namun)\b/i,
    pesan: 'Kontras "bukan hanya …, tetapi …" menambah kesan tanpa menambah fakta; nyatakan pokoknya langsung',
  },
  {
    kode: 'gaya-klise',
    pola: /\b(di era (digital|modern|globalisasi|saat ini)|perlu (diketahui|dicatat|digarisbawahi) bahwa|tidak dapat dipungkiri( bahwa)?|tak dapat dimungkiri|dapat dikatakan bahwa|menjadi bukti nyata|menandai (sebuah )?(tonggak|babak|momen)|lanskap (ekonomi|sosial|statistik)|memainkan peran (yang )?(penting|krusial|vital)|sangat krusial)\b/i,
    pesan: 'Frasa klise; ganti dengan fakta atau angka yang spesifik',
  },
  {
    kode: 'gaya-penegasan',
    pola: /\b(secara signifikan|sangat signifikan|luar biasa|dramatis|fantastis)\b/i,
    pesan: 'Penegasan subjektif; dalam publikasi statistik sebutkan besaran perubahannya (mis. naik 2,3 persen)',
  },
  {
    kode: 'gaya-penutup',
    pola: /^(hal ini (menunjukkan|membuktikan) (betapa|pentingnya)|dengan demikian,? dapat disimpulkan bahwa|singkatnya,|pada akhirnya,)/i,
    pesan: 'Kalimat penutup yang mengulang paragraf; hapus bila tidak menambah fakta baru',
  },
];

/** Pola gaya yang ditemukan pada teks: [{kode, pesan, kutipan}]. */
export function polaGaya(teks: string): Array<{ kode: string; pesan: string; kutipan: string }> {
  const hasil: Array<{ kode: string; pesan: string; kutipan: string }> = [];
  for (const k of kalimat(teks)) {
    for (const p of POLA_GAYA) {
      const m = p.pola.exec(k);
      if (m) hasil.push({ kode: p.kode, pesan: p.pesan, kutipan: k.length > 90 ? k.slice(0, 87) + '…' : k });
    }
  }
  return hasil;
}

/**
 * Rentang tahun yang tidak memakai tanda pisah (en dash) tanpa spasi,
 * mis. "2024 – 2029", "2021-2025", atau "2020 - 2024" (seharusnya "2024–2029").
 * Mengembalikan pasangan teks asli dan perbaikannya.
 */
export function rentangTahunSalah(s: string): { asli: string; benar: string }[] {
  const hasil: { asli: string; benar: string }[] = [];
  for (const m of s.matchAll(/\b((?:19|20)\d{2})(\s*[-\u2010\u2011\u2012\u2013\u2014]\s*)((?:19|20)\d{2})\b/gu)) {
    if (m[2] === '\u2013') continue;
    // "2023-2024" juga bisa berupa tahun ajaran; tetap disarankan memakai tanda pisah.
    if (Number(m[3]) <= Number(m[1])) continue;
    hasil.push({ asli: m[0], benar: `${m[1]}\u2013${m[3]}` });
  }
  return hasil;
}
