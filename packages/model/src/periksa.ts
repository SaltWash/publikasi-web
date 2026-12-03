// Validator pedoman (dasar). Memeriksa data konten sebelum ekspor PDF final.
// Temuan "wajib" adalah penyimpangan dari ketentuan wajib Pedoman 2023;
// "saran" adalah saran penyajian. Ekspor final tetap boleh setelah konfirmasi.
import type { Blok, Gaya, Publikasi, Teks } from './schema.ts';
import type { ProfilKantor } from './seri.ts';
import { rumusKeTypst } from './rumus.ts';
import { ISTILAH_ASING, istilahAsingTegak, kalimatPanjang, polaGaya, rentangTahunSalah, salahKapital } from './gaya-bahasa.ts';

export interface Temuan {
  kode: string;
  tingkat: 'wajib' | 'saran';
  /** Lokasi yang bisa dibaca manusia, mis. "Bab 2 › Tabel 3". */
  lokasi: string;
  pesan: string;
  /** Rujukan pedoman, mis. "Pedoman §4.4.1 hlm. 88–98". */
  rujukan?: string;
}

const UKURAN: Record<string, [number, number]> = {
  A4: [21, 29.7], A5: [14.8, 21], 'B5-JIS': [18.2, 25.7], 'B5-ISO': [17.6, 25],
};

/** Ukuran halaman (cm) sesuai gaya, sudah memperhitungkan orientasi. */
export function ukuranHalamanCm(gaya: Gaya | undefined): { lebar: number; tinggi: number } {
  const k = gaya?.kertas ?? 'A4';
  let [lebar, tinggi] = typeof k === 'string' ? UKURAN[k]! : [k.lebarCm, k.tinggiCm];
  if (gaya?.orientasi === 'lanskap') [lebar, tinggi] = [tinggi, lebar];
  return { lebar, tinggi };
}

/** Isian penanda dari publikasiBaru, mis. "[Nama]" atau "[Katalog]". */
const PENANDA = /\[(?:[A-Z][^\]\n]{0,40})\]/;

function teksPolos(t: unknown): string {
  if (typeof t === 'string') return t;
  if (Array.isArray(t)) return t.map((p: any) => p?.teks ?? '').join('');
  return '';
}

/** Galat ISSN (format XXXX-XXXX dan digit pemeriksa modulo 11), atau null. */
export function galatIssn(issn: string): string | null {
  const m = /^(\d{4})-(\d{3})([\dX])$/.exec(issn.trim());
  if (!m) return `ISSN "${issn}" harus berformat XXXX-XXXX`;
  const d = (m[1]! + m[2]!).split('').map(Number);
  const sisa = d.reduce((s, x, i) => s + x * (8 - i), 0) % 11;
  const harap = (11 - sisa) % 11;
  const cek = harap === 10 ? 'X' : String(harap);
  return cek === m[3] ? null : `Digit pemeriksa ISSN "${issn}" tidak cocok (seharusnya ${cek}); periksa kembali nomornya`;
}

/** Galat ISBN-13 (awalan 978/979 dan digit pemeriksa), atau null. */
export function galatIsbn(isbn: string): string | null {
  const d = isbn.replace(/[-\s]/g, '');
  if (!/^97[89]\d{10}$/.test(d)) return `ISBN "${isbn}" harus 13 digit diawali 978 atau 979`;
  const n = d.split('').map(Number);
  const cek = (10 - (n.slice(0, 12).reduce((s, x, i) => s + x * (i % 2 ? 3 : 1), 0) % 10)) % 10;
  return cek === n[12] ? null : `Digit pemeriksa ISBN "${isbn}" tidak cocok (seharusnya ${cek}); periksa kembali nomornya`;
}

export function periksa(p: Publikasi, opsi: { kantor?: ProfilKantor } = {}): Temuan[] {
  const hasil: Temuan[] = [];
  const tambah = (t: Temuan) => hasil.push(t);
  const m = p.meta;

  // --- Isian penanda yang belum diganti -----------------------------------
  const cariPenanda = (nilai: unknown, lokasi: string) => {
    const s = teksPolos(nilai);
    if (PENANDA.test(s)) tambah({ kode: 'isian-kosong', tingkat: 'wajib', lokasi, pesan: `Isian belum dilengkapi: "${s.slice(0, 60)}"` });
  };
  for (const [k, v] of Object.entries(m)) if (typeof v === 'string') cariPenanda(v, `Metadata › ${k}`);
  for (const [k, v] of Object.entries(m.penerbit)) if (typeof v === 'string') cariPenanda(v, `Penerbit › ${k}`);
  p.tim.forEach((r) => r.nama.forEach((n) => cariPenanda(n, `Tim › ${r.peran}`)));
  for (const k of ['bulanTahun', 'jabatan', 'nama'] as const) cariPenanda(p.kataPengantar[k], `Kata Pengantar › ${k}`);
  p.kataPengantar.paragraf.forEach((x, i) => cariPenanda(x, `Kata Pengantar › paragraf ${i + 1}`));

  // --- Penomoran (Bab 3) ----------------------------------------------------
  if (!PENANDA.test(m.katalog) && !/^\d{7}(\.(\d{2}|\d{4}|\d{7}))?$/.test(m.katalog)) {
    tambah({ kode: 'format-katalog', tingkat: 'wajib', lokasi: 'Metadata › katalog', pesan: `Nomor katalog "${m.katalog}" harus 7 digit, opsional diikuti titik dan kode wilayah 2/4/7 digit`, rujukan: 'Pedoman §3.2 hlm. 22–25' });
  }
  if (!PENANDA.test(m.nomorPublikasi)) {
    const cocok = /^(\d{5})\.(\d{2})(\d{3})$/.exec(m.nomorPublikasi);
    if (!cocok) tambah({ kode: 'format-nomor-publikasi', tingkat: 'wajib', lokasi: 'Metadata › nomorPublikasi', pesan: `Nomor publikasi "${m.nomorPublikasi}" harus berformat UUUUU.YYNNN`, rujukan: 'Pedoman §3.3 hlm. 25–27' });
    else if (Number(cocok[2]) !== m.tahunTerbit % 100) tambah({ kode: 'tahun-nomor-publikasi', tingkat: 'wajib', lokasi: 'Metadata › nomorPublikasi', pesan: `Dua digit tahun pada nomor publikasi (${cocok[2]}) tidak sama dengan tahun terbit ${m.tahunTerbit}`, rujukan: 'Pedoman §3.3 hlm. 25–27' });
  }
  if (m.issn) {
    const e = galatIssn(m.issn);
    if (e) tambah({ kode: 'format-issn', tingkat: 'wajib', lokasi: 'Metadata › issn', pesan: e });
  }
  if (m.isbn) {
    const e = galatIsbn(m.isbn);
    if (e) tambah({ kode: 'format-isbn', tingkat: 'wajib', lokasi: 'Metadata › isbn', pesan: e });
  }
  if (m.sifat === 'eksternal' && m.periodisasi === 'rutin' && !m.issn) {
    tambah({ kode: 'issn-rutin', tingkat: 'saran', lokasi: 'Metadata › issn', pesan: 'Buku eksternal rutin didaftarkan ISSN (boleh rilis tanpa ISSN bila belum terbit)', rujukan: 'Pedoman §3.5 hlm. 33–38' });
  }
  // Tingkat wilayah ditulis lengkap (Kabupaten, Kecamatan, Provinsi), bukan singkatan (Pedoman hlm. 59–60).
  for (const [kunci, nilai] of [['judul', m.judul], ['wilayah', m.wilayah], ['judulLengkap', m.judulLengkap], ['anakJudul', m.anakJudul]] as const) {
    const s = /(^|\s)(Kab|Kec|Prov|Kel|Kepl?)(\.|\s)/.exec(nilai ?? '');
    if (s) tambah({ kode: 'singkatan-wilayah', tingkat: 'wajib', lokasi: `Metadata › ${kunci}`, pesan: `Tulis tingkat wilayah lengkap, bukan singkatan "${s[2]}${s[3].trim()}" (mis. Kabupaten, Kecamatan, Provinsi)`, rujukan: 'Pedoman §4.2.1 hlm. 59–60' });
  }
  // Kecocokan nomor dengan kantor penerbit.
  const k = opsi.kantor;
  if (k) {
    const np = /^(\d{5})\.\d{5}$/.exec(m.nomorPublikasi);
    if (np && np[1] !== k.kodeUnit) tambah({ kode: 'kode-unit', tingkat: 'saran', lokasi: 'Metadata › nomorPublikasi', pesan: `Kode unit ${np[1]} berbeda dari kode unit penerbit ${k.kodeUnit} (${k.penerbit.nama}); pastikan unit penanggung jawabnya benar`, rujukan: 'Pedoman §3.3 hlm. 25–27' });
    const kt = /^\d{7}\.(\d{2}|\d{4}|\d{7})$/.exec(m.katalog);
    if (kt) {
      const akhiran = kt[1]!;
      if (m.wilayah === k.wilayah && akhiran !== k.kodeWilayah) {
        tambah({ kode: 'kode-wilayah-katalog', tingkat: 'saran', lokasi: 'Metadata › katalog', pesan: `Akhiran katalog .${akhiran} tidak sama dengan kode ${k.wilayah} (${k.kodeWilayah})`, rujukan: 'Pedoman §3.2 hlm. 22–25' });
      } else if (/^Kecamatan\b/.test(m.wilayah ?? '') && !(akhiran.length === 7 && akhiran.startsWith(k.kodeWilayah))) {
        tambah({ kode: 'kode-wilayah-katalog', tingkat: 'saran', lokasi: 'Metadata › katalog', pesan: `Judul berwilayah kecamatan: akhiran katalog seharusnya kode kecamatan 7 digit berawalan ${k.kodeWilayah}`, rujukan: 'Pedoman §3.2 hlm. 22–25' });
      }
    }
  }
  const periksaRentang = (teks: string, lokasi: string) => {
    for (const r of rentangTahunSalah(teks)) {
      tambah({ kode: 'rentang-tahun', tingkat: 'saran', lokasi, pesan: `Rentang tahun ditulis dengan tanda pisah tanpa spasi: "${r.asli}" → "${r.benar}"`, rujukan: 'PUEBI; Pedoman §4.2.1' });
    }
  };
  periksaRentang(m.tahunJudul, 'Metadata › tahunJudul');
  periksaRentang(m.judul, 'Metadata › judul');
  if (/\btahun\b/i.test(m.tahunJudul)) tambah({ kode: 'kata-tahun', tingkat: 'wajib', lokasi: 'Metadata › tahunJudul', pesan: 'Kata "Tahun" dihilangkan dari tahun judul', rujukan: 'Pedoman §4.2.1 hlm. 60' });

  // --- Kover (Bab 4.2) ------------------------------------------------------
  if (!p.kover?.depan) tambah({ kode: 'kover-depan', tingkat: 'wajib', lokasi: 'Kover', pesan: 'Kover depan belum diunggah (PDF memakai placeholder)' });
  if (!p.kover?.belakang) tambah({ kode: 'kover-belakang', tingkat: 'wajib', lokasi: 'Kover', pesan: 'Kover belakang belum diunggah (PDF memakai placeholder)' });

  // --- Bagian awal ----------------------------------------------------------
  if (!p.tim.some((r) => /pengarah/i.test(r.peran))) tambah({ kode: 'tim-pengarah', tingkat: 'wajib', lokasi: 'Tim Penyusun', pesan: 'Peran Pengarah belum dicantumkan', rujukan: 'Pedoman §4.2.6 hlm. 78' });
  if (p.kataPengantar.paragraf.every((x) => teksPolos(x).trim() === '')) tambah({ kode: 'pengantar-kosong', tingkat: 'wajib', lokasi: 'Kata Pengantar', pesan: 'Kata pengantar belum diisi' });

  // --- Gaya penulisan (saran) -------------------------------------------------
  const RUJUKAN_GAYA = 'Pedoman hlm. 102–103';
  const periksaTeks = (t: Teks, lokasi: string) => {
    const s = teksPolos(t);
    for (const k of kalimatPanjang(s)) {
      tambah({ kode: 'kalimat-panjang', tingkat: 'saran', lokasi, pesan: `Kalimat ${k.split(/\s+/).length} kata (lebih dari ±4 baris); pecah menjadi beberapa kalimat: "${k.slice(0, 70)}…"`, rujukan: RUJUKAN_GAYA });
    }
    periksaRentang(s, lokasi);
    for (const x of polaGaya(s)) tambah({ kode: x.kode, tingkat: 'saran', lokasi, pesan: `${x.pesan}: "${x.kutipan}"`, rujukan: RUJUKAN_GAYA });
    for (const a of istilahAsingTegak(t)) {
      tambah({ kode: 'istilah-asing', tingkat: 'saran', lokasi, pesan: `Istilah asing "${a}" tidak dicetak miring; gunakan padanan "${ISTILAH_ASING[a]}" atau miringkan`, rujukan: 'Pedoman hlm. 14–15' });
    }
  };
  const periksaJudul = (judul: string, lokasi: string) => {
    const salah = salahKapital(judul);
    if (salah.length) tambah({ kode: 'judul-kapital', tingkat: 'saran', lokasi, pesan: `Kapital awal kata kecuali kata tugas; periksa: ${salah.map((x) => `"${x}"`).join(', ')}`, rujukan: 'Pedoman §4.4.1' });
  };
  p.kataPengantar.paragraf.forEach((x, i) => periksaTeks(x, `Kata Pengantar › paragraf ${i + 1}`));

  // --- Isi -------------------------------------------------------------------
  const SIMBOL = new Set(['...', '–', '-', '~0', 'NA', 'e', 'r', '*', '**', '***']);
  let pakaiSimbol = false;
  const judulTabel = new Map<string, string>();
  const periksaBlok = (bs: Blok[] | undefined, lokasiInduk: string) => {
    let t = 0, g = 0;
    for (const b of bs ?? []) {
      if (b.tipe === 'paragraf') periksaTeks(b.teks, lokasiInduk);
      else if (b.tipe === 'daftar') b.butir.forEach((x) => periksaTeks(x, lokasiInduk));
      else if (b.tipe === 'sorotan') b.teks.forEach((x) => periksaTeks(x, `${lokasiInduk} › sorotan`));
      if (b.tipe === 'tabel') {
        t++;
        const lok = `${lokasiInduk} › Tabel ${t}`;
        if (!b.sumber.trim()) tambah({ kode: 'tabel-sumber', tingkat: 'wajib', lokasi: lok, pesan: 'Tabel belum mencantumkan sumber', rujukan: 'Pedoman §4.4.1 hlm. 96–97' });
        if (/\.\s*$/.test(b.judul)) tambah({ kode: 'judul-titik', tingkat: 'wajib', lokasi: lok, pesan: 'Judul tabel tidak diakhiri titik', rujukan: 'Pedoman §4.4.1' });
        const nKol = b.kepala[0]!.reduce((s, c) => s + (c.rentangKolom ?? 1), 0);
        b.baris.forEach((r, i) => {
          if (r.nilai.length !== nKol) tambah({ kode: 'tabel-kolom', tingkat: 'wajib', lokasi: `${lok} › baris ${i + 1}`, pesan: `Baris berisi ${r.nilai.length} nilai, kepala tabel memiliki ${nKol} kolom data` });
        });
        if (/(,\s*|\b)(Tahun|Bulan)\s+(\d{4}|Januari|Februari|Maret|April|Mei|Juni|Juli|Agustus|September|Oktober|November|Desember)\b/.test(b.judul)) tambah({ kode: 'judul-label-waktu', tingkat: 'saran', lokasi: lok, pesan: 'Hindari kata "Tahun/Bulan" sebagai label waktu pada judul tabel', rujukan: 'Pedoman §4.4.1' });
        periksaJudul(b.judul, lok);
        periksaRentang(b.judul, lok);
        b.kepala.flat().forEach((c) => periksaRentang(c.teks, `${lok} › kepala`));
        if (b.baris.some((r) => r.nilai.some((v) => typeof v === 'string' && SIMBOL.has(v.trim())))) pakaiSimbol = true;
        const kunciJudul = b.judul.trim().toLowerCase();
        if (kunciJudul && judulTabel.has(kunciJudul)) tambah({ kode: 'judul-ganda', tingkat: 'saran', lokasi: lok, pesan: `Judul sama dengan ${judulTabel.get(kunciJudul)}; bedakan apa, di mana, atau kapan` });
        else judulTabel.set(kunciJudul, lok);
      } else if (b.tipe === 'gambar') {
        g++;
        const lok = `${lokasiInduk} › Gambar ${g}`;
        if (/\.\s*$/.test(b.judul)) tambah({ kode: 'judul-titik', tingkat: 'wajib', lokasi: lok, pesan: 'Judul gambar tidak diakhiri titik', rujukan: 'Pedoman §4.4.3' });
        periksaJudul(b.judul, lok);
        periksaRentang(b.judul, lok);
        if (!b.alt?.trim()) tambah({ kode: 'teks-alternatif', tingkat: 'saran', lokasi: lok, pesan: 'Teks alternatif kosong; pembaca layar hanya mendapat judul. Jelaskan isi gambar (temuan utama peta/infografis)' });
      } else if (b.tipe === 'grafik') {
        g++;
        const lok = `${lokasiInduk} › Gambar ${g} (grafik)`;
        if (!b.judul.trim()) tambah({ kode: 'grafik-judul', tingkat: 'wajib', lokasi: lok, pesan: 'Grafik belum berjudul' });
        if (/\.\s*$/.test(b.judul)) tambah({ kode: 'judul-titik', tingkat: 'wajib', lokasi: lok, pesan: 'Judul gambar tidak diakhiri titik', rujukan: 'Pedoman §4.4.3' });
        if (b.judul.trim()) periksaJudul(b.judul, lok);
        periksaRentang(b.judul, lok);
        b.seri.forEach((sr) => {
          if (sr.nilai.length !== b.kategori.length) tambah({ kode: 'grafik-seri', tingkat: 'wajib', lokasi: `${lok} › ${sr.nama}`, pesan: `Seri berisi ${sr.nilai.length} nilai, kategori ${b.kategori.length}` });
        });
        if (!b.sumber?.trim()) tambah({ kode: 'grafik-sumber', tingkat: 'saran', lokasi: lok, pesan: 'Cantumkan sumber bila grafik disusun dari data publikasi lain atau beberapa sumber', rujukan: 'Pedoman §4.4.3 hlm. 98–99' });
        if (b.jenis === 'lingkaran' || b.jenis === 'donat') {
          const nilai = b.seri[0]!.nilai.filter((v): v is number => v !== null);
          if (nilai.some((v) => v < 0)) tambah({ kode: 'grafik-lingkaran-negatif', tingkat: 'wajib', lokasi: lok, pesan: 'Grafik lingkaran/donat tidak dapat memuat nilai negatif; pakai grafik batang' });
          if (b.seri.length > 1) tambah({ kode: 'grafik-lingkaran-seri', tingkat: 'saran', lokasi: lok, pesan: `Grafik ${b.jenis} hanya memakai seri pertama (${b.seri[0]!.nama}); seri lain tidak digambar. Pakai batang bertumpuk untuk membandingkan komposisi`, rujukan: 'Pedoman Gbr. 41' });
          if (b.kategori.length > 6) tambah({ kode: 'grafik-lingkaran-kategori', tingkat: 'saran', lokasi: lok, pesan: `${b.kategori.length} irisan sulit dibandingkan; batasi ±6 kategori (gabungkan sisanya menjadi "Lainnya") atau pakai batang horizontal`, rujukan: 'Pedoman Gbr. 41' });
        } else if (b.seri.length > 4) tambah({ kode: 'grafik-seri-banyak', tingkat: 'saran', lokasi: lok, pesan: 'Batasi jumlah seri agar tetap terbaca, termasuk oleh pembaca buta warna', rujukan: 'Pedoman Gbr. 41' });
      }
      if (b.tipe === 'rumus') {
        const h = rumusKeTypst(b.rumus);
        if ('galat' in h) tambah({ kode: 'rumus', tingkat: 'wajib', lokasi: lokasiInduk, pesan: `Rumus "${b.rumus.slice(0, 50)}": ${h.galat}` });
      }
      if (b.tipe === 'paragraf' && PENANDA.test(teksPolos(b.teks))) tambah({ kode: 'isian-kosong', tingkat: 'wajib', lokasi: lokasiInduk, pesan: `Isian belum dilengkapi: "${teksPolos(b.teks).slice(0, 60)}"` });
    }
  };
  if (p.bab.length === 0) tambah({ kode: 'bab-kosong', tingkat: 'wajib', lokasi: 'Isi', pesan: 'Publikasi belum memiliki bab' });
  p.bab.forEach((b, i) => {
    periksaBlok(b.blok, `Bab ${i + 1} (${b.judul})`);
    // Judul bab dipakai sebagai running title di halaman ganjil.
    if (b.judul.length > 55) tambah({ kode: 'running-title', tingkat: 'saran', lokasi: `Bab ${i + 1}`, pesan: `Judul bab ${b.judul.length} karakter; terlalu panjang untuk running title, pertimbangkan judul yang lebih ringkas` });
  });
  p.penutup?.lampiran?.forEach((l, i) => periksaBlok(l.blok, `Lampiran ${i + 1}`));
  p.bagianTambahan?.forEach((t) => periksaBlok(t.blok, t.judul || 'Bagian tambahan'));
  if (pakaiSimbol && !p.penjelasanUmum) tambah({ kode: 'penjelasan-umum', tingkat: 'saran', lokasi: 'Bagian awal', pesan: 'Tabel memakai simbol baku (..., –, NA, *, dll.); aktifkan Penjelasan Umum agar artinya dijelaskan', rujukan: 'Pedoman §4.4.2' });

  // --- Penutup -------------------------------------------------------------
  // Pedoman hlm. 43 dan Suplemen hlm. 77 menyebut indeks opsional, §4.5 hlm. 104 menyebut wajib.
  if (!p.penutup?.indeks?.length) tambah({ kode: 'indeks', tingkat: 'saran', lokasi: 'Penutup', pesan: 'Belum ada istilah indeks. §4.5 menyebut indeks wajib, sedangkan ringkasan hlm. 43 dan Suplemen hlm. 77 menyebut opsional', rujukan: 'Pedoman §4.5 hlm. 104' });
  if (!p.penutup?.daftarPustaka?.length) tambah({ kode: 'pustaka', tingkat: 'saran', lokasi: 'Penutup', pesan: 'Daftar pustaka wajib untuk buku hasil kegiatan atau kajian statistik', rujukan: 'Pedoman §4.5' });

  // Batasi temuan saran per kode agar daftar tetap terbaca.
  const hitung = new Map<string, number>();
  const ringkas: Temuan[] = [];
  for (const t of hasil) {
    const n = (hitung.get(t.kode) ?? 0) + 1;
    hitung.set(t.kode, n);
    if (t.tingkat === 'wajib' || n <= 15) ringkas.push(t);
  }
  for (const [kode, n] of hitung) {
    const contoh = hasil.find((t) => t.kode === kode)!;
    if (contoh.tingkat === 'saran' && n > 15) ringkas.push({ kode, tingkat: 'saran', lokasi: 'Ringkasan', pesan: `${n - 15} temuan "${kode}" lainnya tidak ditampilkan` });
  }
  return ringkas;
}

/** Temuan yang hanya bisa diketahui dari hasil tata letak. */
export function periksaTataLetak(
  jumlah: { romawi: number; arab: number } | null,
  balikDiperkecil: Array<{ bab: string }> = [],
  tabelKolom: Array<{ judul: string; kelompok: number[] }> = [],
): Temuan[] {
  const t: Temuan[] = [];
  for (const x of tabelKolom) {
    t.push({ kode: 'tabel-kolom-berlanjut', tingkat: 'saran', lokasi: `Tabel "${x.judul.slice(0, 60)}"`,
      pesan: `Tabel terlalu lebar sehingga dipecah menjadi ${x.kelompok.length} bagian kolom (${x.kelompok.join(' + ')} kolom data). Pertimbangkan halaman lanskap atau memecah tabel menurut topik`,
      rujukan: 'Pedoman §4.4.1' });
  }
  for (const b of balikDiperkecil) t.push({ kode: 'balik-pembatas', tingkat: 'saran', lokasi: `Bab ${b.bab}`, pesan: 'Isi balik pembatas lebih dari satu halaman sehingga diperkecil; ringkas isinya agar terbaca' });
  if (!jumlah) return t;
  if (jumlah.romawi > jumlah.arab) t.push({ kode: 'romawi-arab', tingkat: 'wajib', lokasi: 'Paginasi', pesan: `Jumlah halaman romawi (${jumlah.romawi}) melebihi halaman Arab (${jumlah.arab})`, rujukan: 'Pedoman §4.3 hlm. 49' });
  if (jumlah.romawi + jumlah.arab < 49) t.push({ kode: 'kurang-49', tingkat: 'saran', lokasi: 'Paginasi', pesan: `Total ${jumlah.romawi + jumlah.arab} halaman; definisi buku memakai minimal 49 halaman, pertimbangkan bentuk buklet`, rujukan: 'Pedoman hlm. 7' });
  return t;
}
