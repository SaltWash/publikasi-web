// Uji aturan paginasi Pedoman Pembuatan Publikasi BPS 2023 (§4.3) pada PDF hasil template.
// Halaman disebut menurut urutan fisik: 1 = kover depan (rekto/ganjil).
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buatKompilator, kompilasi, tanya } from '../../render/src/render.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const CONTOH = path.join(ROOT, 'examples/contoh');

if (!fs.existsSync(path.join(CONTOH, 'data.json'))) {
  execFileSync('node', [path.join(ROOT, 'tools/buat-contoh.mjs'), CONTOH]);
}
const dataContoh = JSON.parse(fs.readFileSync(path.join(CONTOH, 'data.json'), 'utf8'));
const compiler = buatKompilator();

/** Kompilasi varian data contoh di folder sementara. */
function render(ubah = (d) => d, opsi = {}) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pub-bps-'));
  fs.cpSync(path.join(CONTOH, 'aset'), path.join(dir, 'aset'), { recursive: true });
  const data = ubah(structuredClone(dataContoh));
  fs.writeFileSync(path.join(dir, 'data.json'), JSON.stringify(data));
  const { dokumen } = kompilasi(dir, compiler, opsi);
  const ambil = (sel) => tanya(compiler, dokumen, sel).map((m) => m.value);
  fs.rmSync(dir, { recursive: true });
  return {
    data,
    r: ambil('<ringkasan>')[0],
    folio: ambil('<folio-tercetak>'),
    lanjutan: ambil('<lanjutan-tabel>'),
    lanskap: ambil('<tabel-lanskap>'),
    balikDiperkecil: ambil('<balik-pembatas-diperkecil>'),
    jumlah: ambil('<jumlah-halaman>')[0],
    indeks: ambil('<isi-indeks>')[0],
    barcode: ambil('<barcode-tercetak>'),
    nomorTabel: ambil('<nomor-tabel>'),
    tambahan: ambil('<bagian-tambahan>'),
    tabelKolom: ambil('<tabel-kolom>'),
    rumusGalat: ambil('<rumus-galat>'),
  };
}

const romawi = (n) => {
  const t = [[1000, 'm'], [900, 'cm'], [500, 'd'], [400, 'cd'], [100, 'c'], [90, 'xc'], [50, 'l'], [40, 'xl'], [10, 'x'], [9, 'ix'], [5, 'v'], [4, 'iv'], [1, 'i']];
  let s = '';
  for (const [v, h] of t) while (n >= v) { s += h; n -= v; }
  return s;
};
const ganjil = (p) => p % 2 === 1;

/** Invarian yang wajib berlaku untuk semua varian. */
function ujiInvarian({ data, r, folio, jumlah }) {
  const judulBuku = data.meta.judulLengkap ?? [data.meta.judul, data.meta.wilayah, data.meta.tahunJudul].filter(Boolean).join(' ');

  // Jumlah halaman kover ke kover genap; kover belakang di halaman genap terakhir.
  assert.equal(r.totalHalaman % 2, 0, 'total halaman harus genap');
  assert.ok(r.tanpaMarginal.includes(1) && r.tanpaMarginal.includes(2), 'kover depan dan baliknya tanpa folio');
  assert.ok(r.tanpaMarginal.includes(r.totalHalaman), 'kover belakang tanpa folio');

  // Judul utama = i di halaman fisik 3; awal isi (Arab 1) di halaman ganjil.
  assert.equal(r.judulUtama, 3);
  assert.ok(ganjil(r.awalIsi), 'isi harus mulai di halaman ganjil');
  const nRomawi = r.awalIsi - r.judulUtama;
  assert.equal(nRomawi % 2, 0, 'jumlah halaman romawi harus genap');

  // Setiap komponen/bab/bagian penutup mulai di halaman ganjil.
  for (const p of r.mulai) assert.ok(ganjil(p), `komponen mulai di halaman genap ${p}`);
  for (const p of r.awalBab) assert.ok(ganjil(p), `pembuka bab/bagian di halaman genap ${p}`);

  // Nomor i–iii (judul, katalog, tim) tidak dicetak; folio pertama tercetak ≥ v.
  const tercetak = new Map(folio.map((f) => [f.hal, f]));
  for (let p = 1; p < r.awalFolio; p++) assert.ok(!tercetak.has(p), `folio tercetak di hal ${p} sebelum kata sambutan/pengantar`);
  assert.ok(ganjil(r.awalFolio));

  // Halaman tanpa marginal (kover, pembatas, balik pembatas) tanpa folio.
  for (const p of r.tanpaMarginal) assert.ok(!tercetak.has(p), `folio tercetak di halaman tanpa marginal ${p}`);

  // Halaman pengisi (antara <akhir> dan <mulai>) tidak bernomor, tetapi tetap dihitung:
  // folio = posisi fisik relatif (romawi dari judul utama, Arab dari awal isi).
  for (const f of folio) {
    if (f.hal < r.awalIsi) assert.equal(f.folio, romawi(f.hal - r.judulUtama + 1), `folio romawi hal ${f.hal}`);
    else assert.equal(f.folio, String(f.hal - r.awalIsi + 1), `folio Arab hal ${f.hal}`);
    assert.ok(f.hal <= r.akhirIsi, `folio tercetak setelah halaman berisi terakhir (hal ${f.hal})`);
  }
  // Tidak ada folio di halaman pengisi: setiap halaman bernomor harus berada di dalam komponen.
  const tanda = [...r.mulai.map((p) => [p, 0]), ...r.akhir.map((p) => [p, 1])].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (const f of folio) {
    const sebelum = tanda.filter(([p]) => p < f.hal);
    const mulaiDiSini = r.mulai.includes(f.hal);
    assert.ok(mulaiDiSini || sebelum.length === 0 || sebelum.at(-1)[1] === 0, `folio di halaman pengisi ${f.hal}`);
  }

  // Bagian awal tanpa running title; isi: genap = judul buku, ganjil = judul bab; pembuka bab tanpa running title.
  for (const f of folio) {
    if (f.hal < r.awalIsi || r.awalBab.includes(f.hal)) { assert.equal(f.rt, null, `running title di hal ${f.hal}`); continue; }
    if (!ganjil(f.hal)) assert.equal(f.rt, judulBuku, `running title genap hal ${f.hal}`);
    else {
      const bagian = r.judulBagian.filter((h) => h.hal <= f.hal).at(-1);
      assert.equal(f.rt, bagian.judul, `running title ganjil hal ${f.hal}`);
    }
  }

  // Jumlah halaman katalog = romawi+Arab sampai halaman berisi terakhir.
  // (Aturan "romawi ≤ Arab" bergantung pada banyaknya konten, jadi diuji pada
  // publikasi contoh saja dan menjadi peringatan validator, bukan invarian.)
  const nArab = r.akhirIsi - r.awalIsi + 1;
  assert.deepEqual(jumlah, { romawi: nRomawi, arab: nArab });

  // Setelah halaman berisi terakhir: 1 halaman (bila terakhir genap) atau 2 (bila ganjil) sebelum kover belakang.
  const sisa = r.totalHalaman - r.akhirIsi - 1;
  assert.equal(sisa, ganjil(r.akhirIsi) ? 2 : 1, 'halaman balik kover belakang');

  // Bab dengan pembatas: pembatas ganjil, balik genap tanpa folio, teks bab ganjil berikutnya.
  const bab = r.judulBagian.filter((h) => data.bab.some((b) => b.judul === h.judul));
  data.bab.forEach((b, i) => {
    const h = bab[i];
    assert.ok(ganjil(h.hal), `bab ${b.judul} mulai di halaman genap`);
    if (b.pembatas || data.gaya?.pembatasOtomatis) {
      assert.ok(r.tanpaMarginal.includes(h.hal) && r.tanpaMarginal.includes(h.hal + 1), `pembatas bab ${b.judul}`);
      if (data.gaya?.tataLetak?.startsWith('dalam-angka')) {
        // Dalam Angka: judul bab sudah di pembatas; isi langsung mulai dengan running title.
        assert.ok(!r.awalBab.includes(h.hal + 2), `bab ${b.judul}: tanpa halaman pembuka bab`);
        assert.ok(folio.some((f) => f.hal === h.hal + 2 && f.rt === b.judul), `bab ${b.judul}: isi mulai di ${h.hal + 2} dengan running title`);
      } else {
        assert.ok(r.awalBab.includes(h.hal + 2), `teks bab ${b.judul} harus mulai setelah balik pembatas`);
      }
    } else {
      assert.ok(r.awalBab.includes(h.hal), `teks bab ${b.judul} tanpa pembatas`);
    }
  });
}

describe('publikasi contoh (A4, dengan pembatas)', () => {
  const hasil = render();
  test('invarian paginasi', () => ujiInvarian(hasil));
  test('jumlah halaman romawi tidak melebihi Arab', () => {
    assert.ok(hasil.jumlah.romawi <= hasil.jumlah.arab, JSON.stringify(hasil.jumlah));
  });
  test('daftar tabel dan gambar dibuat karena masing-masing ≥ 3', () => {
    const judul = hasil.r.judulBagian.map((h) => h.judul);
    assert.ok(judul.includes('Daftar Tabel'));
    assert.ok(judul.includes('Daftar Gambar'));
    assert.ok(!judul.includes('Daftar Lampiran'), 'lampiran < 3 tidak perlu daftar');
  });
  test('tabel panjang berlanjut dengan judul "Lanjutan Tabel"', () => {
    assert.ok(hasil.lanjutan.length >= 1);
    assert.ok(hasil.lanjutan.every((l) => l.nomor === '1.2'), JSON.stringify(hasil.lanjutan));
  });
});

describe('varian', () => {
  test('tanpa pembatas, A5, folio di header', () => {
    ujiInvarian(render((d) => {
      d.gaya.kertas = 'A5';
      d.gaya.posisiFolio = 'header';
      d.bab.forEach((b) => delete b.pembatas);
      return d;
    }));
  });
  test('tabel lanskap panjang dibagi ke beberapa halaman dengan "Lanjutan Tabel"', () => {
    const h = render((d) => {
      for (const b of d.bab) for (const x of b.blok) {
        if (x.tipe === 'tabel' && x.lanskap) {
          const asli = x.baris.slice(0, -1);
          x.baris = [...[0, 1, 2, 3].flatMap((k) => asli.map((r) => ({ ...r, stub: `${r.stub} (wilayah ${k + 1})` }))), x.baris.at(-1)];
        }
      }
      return d;
    });
    ujiInvarian(h);
    assert.equal(h.lanskap.length, 1);
    const [l] = h.lanskap;
    assert.ok(l.potongan >= 2, JSON.stringify(l));
    assert.equal(l.baris.reduce((a, b) => a + b, 0), 69); // tidak ada baris hilang atau ganda
    const nomor = h.lanjutan.filter((x) => x.nomor === '3.1');
    assert.equal(nomor.length, l.potongan - 1);
  });
  test('tabel lanskap yang muat satu halaman tetap satu potongan', () => {
    assert.deepEqual(render().lanskap.map((x) => x.potongan), [1]);
  });
  test('isi balik pembatas: tetap satu halaman genap tanpa folio; isi panjang diperkecil', () => {
    const pendek = render((d) => {
      d.bab[0].balikPembatas = [{ tipe: 'paragraf', teks: 'Ringkasan bab ini.' }, { tipe: 'sorotan', judul: 'Sorotan', teks: ['Angka penting.'] }];
      return d;
    });
    ujiInvarian(pendek);
    assert.deepEqual(pendek.balikDiperkecil, []);
    const panjang = render((d) => {
      d.bab[0].balikPembatas = Array.from({ length: 60 }, (_, i) => ({ tipe: 'paragraf', teks: `Paragraf ringkasan ke-${i + 1} yang cukup panjang untuk mengisi halaman balik pembatas dan memaksanya diperkecil agar muat.` }));
      return d;
    });
    ujiInvarian(panjang);
    assert.equal(panjang.balikDiperkecil.length, 1);
    assert.equal(panjang.balikDiperkecil[0].bab, 'Kependudukan');
  });
  test('folio di margin luar', () => {
    const h = render((d) => { d.gaya.posisiFolio = 'margin-luar'; return d; });
    ujiInvarian(h);
    assert.ok(h.folio.length > 10);
  });
  test('tanpa penjelasan umum dan penutup, dengan sambutan dan abstraksi', () => {
    ujiInvarian(render((d) => {
      d.penjelasanUmum = false;
      delete d.penutup;
      d.sambutan = { ...d.kataPengantar, nama: 'Nama Pemberi Sambutan (contoh)' };
      d.abstraksi = ['Abstraksi contoh.'];
      return d;
    }));
  });
  test('buku pusat dengan Garuda di kover placeholder', () => {
    ujiInvarian(render((d) => {
      d.meta.garuda = true;
      d.meta.wilayah = undefined;
      d.meta.penerbit.wilayah = undefined;
      return d;
    }));
  });
  test('daftar tabel/gambar tidak dibuat bila < 3', () => {
    const h = render((d) => {
      d.bab = d.bab.slice(1, 2); // satu bab: 1 tabel, 1 gambar
      return d;
    });
    ujiInvarian(h);
    const judul = h.r.judulBagian.map((x) => x.judul);
    assert.ok(!judul.includes('Daftar Tabel'));
    assert.ok(!judul.includes('Daftar Gambar'));
  });
});

describe('tata letak gaya Dalam Angka', () => {
  test('penomoran per subbab: Tabel bab.subbab.urut, termasuk "Lanjutan Tabel"', () => {
    const h = render((d) => { d.gaya.penomoranTabelGambar = 'per-subbab'; return d; });
    ujiInvarian(h);
    assert.deepEqual(h.nomorTabel.map((x) => x.nomor), ['1.2.1', '1.2.2', '2.1.1', '3.1.1', '3.2.1']);
    assert.ok(h.lanjutan.length >= 1 && h.lanjutan.every((l) => l.nomor === '1.2.2'), JSON.stringify(h.lanjutan));
  });
  test('per buku tetap urut tanpa awalan bab', () => {
    const h = render((d) => { d.gaya.penomoranTabelGambar = 'per-buku'; return d; });
    assert.deepEqual(h.nomorTabel.map((x) => x.nomor), ['1', '2', '3', '4', '5']);
  });
  test('tabel kecil tidak terbelah: pindah utuh ke halaman berikutnya', () => {
    const h = render((d) => {
      // Dorong tabel 10 baris di bab 2 ke dekat kaki halaman dengan paragraf pengisi.
      const isi = d.bab[1].blok;
      const i = isi.findIndex((b) => b.tipe === 'tabel');
      const pengisi = Array.from({ length: 8 }, (_, k) => ({ tipe: "paragraf", teks: `Paragraf pengisi ke-${k + 1}. `.repeat(6) }));
      isi.splice(i, 0, ...pengisi);
      return d;
    });
    ujiInvarian(h);
    // Satu-satunya tabel yang berlanjut adalah tabel panjang 56 baris di bab 1.
    assert.ok(h.lanjutan.every((l) => l.nomor === '1.2'), JSON.stringify(h.lanjutan));
  });
  test('gaya tabel tegas tetap memenuhi invarian', () => {
    ujiInvarian(render((d) => { d.gaya.gayaTabel = 'tegas'; return d; }));
  });
  test('bagian tambahan di tiga posisi masuk daftar isi dan berurutan benar', () => {
    const tabel = { tipe: 'tabel', judul: 'Indikator Utama', judulStub: 'Indikator', kepala: [[{ teks: '2024' }, { teks: '2025' }]],
      baris: [{ stub: 'Penduduk (ribu jiwa)', nilai: [120.5, 122.1] }, { stub: 'TPT (persen)', nilai: [4.1, 3.9] }], desimal: [1, 1], sumber: 'BPS' };
    const h = render((d) => {
      d.bagianTambahan = [
        { id: 'a', judul: 'Kontributor Data', posisi: 'setelah-tim', blok: [{ tipe: 'daftar', butir: ['Dinas Kesehatan', 'Dinas Pendidikan'] }] },
        { id: 'b', judul: 'Daftar Singkatan', posisi: 'setelah-penjelasan-umum', blok: [{ tipe: 'paragraf', teks: 'BPS: Badan Pusat Statistik' }] },
        { id: 'c', judul: 'Statistik Kunci', posisi: 'sebelum-bab', blok: [tabel] },
      ];
      return d;
    });
    ujiInvarian(h);
    const judul = h.r.judulBagian.map((x) => x.judul);
    const i = (j) => judul.indexOf(j);
    assert.ok(i('Kontributor Data') >= 0 && i('Kontributor Data') < i('Kata Pengantar'));
    assert.ok(i('Penjelasan Umum') < i('Daftar Singkatan') && i('Daftar Singkatan') < i('Statistik Kunci'));
    assert.ok(i('Statistik Kunci') < i('Kependudukan'));
    const sk = h.r.judulBagian.find((x) => x.judul === 'Statistik Kunci');
    assert.equal(sk.hal, h.r.awalIsi, 'Statistik Kunci mulai di halaman Arab 1');
    // Tabel bagian tambahan tidak bernomor: nomor tabel bab tidak bergeser.
    assert.deepEqual(h.nomorTabel.map((x) => x.nomor).slice(0, 2), ['1.1', '1.2']);
    assert.equal(h.tambahan.length, 3);
  });
  test('foto dan tanda tangan di kata pengantar', () => {
    ujiInvarian(render((d) => {
      d.kataPengantar.foto = 'aset/gbr-ipm.svg';
      d.kataPengantar.tandaTangan = 'aset/gbr-tpt.svg';
      d.sambutan = { ...d.kataPengantar, nama: 'Pemberi Sambutan (contoh)', foto: 'aset/gbr-penduduk.svg' };
      return d;
    }));
  });
});

/** Tabel lebar: n kelompok kepala × 3 tahun, angka jutaan. */
function tabelLebar(nGrup, lanskap = false) {
  const grup = ['Pertanian', 'Industri Pengolahan', 'Perdagangan', 'Konstruksi', 'Jasa Lainnya', 'Pertambangan', 'Listrik dan Gas', 'Transportasi'].slice(0, nGrup);
  const tahun = ['2022', '2023', '2024'];
  const n = nGrup * 3;
  return {
    tipe: 'tabel', lanskap, judulStub: 'Kecamatan', sumber: 'BPS (data fiktif)',
    judul: 'Nilai Produksi Menurut Kecamatan dan Lapangan Usaha di Kabupaten Contoh (ribu rupiah), 2022–2024',
    kepala: [grup.map((g) => ({ teks: g, rentangKolom: 3 })), grup.flatMap(() => tahun.map((t) => ({ teks: t })))],
    baris: [...Array.from({ length: 12 }, (_, i) => ({ stub: `Kecamatan Nomor ${i + 1}`, nilai: Array.from({ length: n }, (_, j) => 1234567 + i * 1111 + j * 77) })),
      { stub: 'Kabupaten Contoh', tebal: true, nilai: Array.from({ length: n }, () => 98765432) }],
  };
}

describe('tabel lebar dan ornamen', () => {
  test('tabel potret yang terlalu lebar dipecah per kelompok kolom di batas kepala kelompok', () => {
    const h = render((d) => { d.bab[1].blok.push(tabelLebar(5)); return d; });
    ujiInvarian(h);
    assert.equal(h.tabelKolom.length, 1);
    const k = h.tabelKolom[0].kelompok;
    assert.ok(k.length >= 2, JSON.stringify(k));
    assert.equal(k.reduce((a, b) => a + b, 0), 15, 'tidak ada kolom hilang atau ganda');
    assert.ok(k.every((x) => x % 3 === 0), `potongan jatuh di batas kelompok: ${k}`);
    // Bagian kolom berikutnya berjudul "Lanjutan Tabel" dengan nomor tabel yang sama.
    const lanjut = h.lanjutan.filter((l) => l.nomor === '2.2');
    assert.ok(lanjut.length >= k.length - 1, JSON.stringify(h.lanjutan));
    // Tabel bernomor tetap satu di daftar.
    assert.equal(h.nomorTabel.filter((x) => x.nomor === '2.2').length, 1);
  });
  test('tabel yang muat tidak dipecah; tabel lanskap lebar dipecah juga', () => {
    assert.deepEqual(render().tabelKolom, []);
    const h = render((d) => { d.bab[1].blok.push(tabelLebar(8, true)); return d; });
    ujiInvarian(h);
    const k = h.tabelKolom[0].kelompok;
    assert.ok(k.length >= 2 && k.reduce((a, b) => a + b, 0) === 24, JSON.stringify(k));
    // Satu potongan lanskap per kelompok kolom (tabel lanskap contoh menyumbang satu).
    assert.equal(h.lanskap.length, 1 + k.length);
  });
  test('ornamen sudut: invarian paginasi tetap, PDF/UA-1 tetap terpenuhi', () => {
    const h = render((d) => { d.gaya.ornamen = 'sudut'; return d; });
    ujiInvarian(h);
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pub-bps-'));
    fs.cpSync(path.join(CONTOH, 'aset'), path.join(dir, 'aset'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'data.json'), JSON.stringify({ ...dataContoh, gaya: { ...dataContoh.gaya, ornamen: 'sudut' } }));
    const { dokumen } = kompilasi(dir, compiler);
    fs.rmSync(dir, { recursive: true });
    assert.match(Buffer.from(compiler.pdf(dokumen, { pdfStandard: 'ua-1' })).toString('latin1'), /pdfuaid:part/);
  });
});

describe('uji dari Kabupaten Ketapang Dalam Angka', () => {
  test('judul tanpa nomor (Penjelasan Teknis, Ulasan) tidak menggeser nomor subbab dan tabel', () => {
    const h = render((d) => {
      d.gaya.penomoranTabelGambar = 'per-subbab';
      d.bab[0].blok.unshift({ tipe: 'subjudul', tingkat: 1, teks: 'Penjelasan Teknis', bernomor: false }, { tipe: 'paragraf', teks: 'Definisi.' },
        { tipe: 'subjudul', tingkat: 1, teks: 'Ulasan', bernomor: false }, { tipe: 'paragraf', teks: 'Ulasan singkat.' });
      return d;
    });
    ujiInvarian(h);
    assert.deepEqual(h.nomorTabel.map((x) => x.nomor), ['1.2.1', '1.2.2', '2.1.1', '3.1.1', '3.2.1']);
  });
  test('tabel padat (angka belasan digit dan kolom teks) diperkecil, tidak dipecah per kolom', () => {
    const t = {
      tipe: 'tabel', judulStub: 'No.', sumber: 'KPPN (data fiktif)', judul: 'Alokasi Dana APBN Menurut Instansi di Kabupaten Contoh (Rp), 2025',
      kepala: [[{ teks: 'Instansi' }, { teks: 'Pagu DIPA' }, { teks: 'Realisasi' }, { teks: 'Blokir' }]],
      baris: Array.from({ length: 12 }, (_, i) => ({ stub: `${i + 1}.`, nilai: [`KANTOR KEMENTERIAN AGAMA KABUPATEN CONTOH ${i + 1}`, 2395862924000 + i, 2286747942332 + i, 13406559000 + i] })),
    };
    const h = render((d) => { d.gaya.kertas = 'A5'; d.bab[1].blok.push(t); return d; });
    ujiInvarian(h);
    assert.deepEqual(h.tabelKolom.filter((x) => x.judul === t.judul), []);
  });
});

describe('tata letak Dalam Angka', () => {
  test('preset: invarian paginasi, singkatan, tabel tanpa nomor berjudul, satu tabel per halaman', () => {
    const h = render((d) => {
      d.gaya = { kertas: 'A5', tataLetak: 'dalam-angka' };
      d.singkatan = [{ singkatan: 'BPS', kepanjangan: 'Badan Pusat Statistik' }, { singkatan: 'TPT', kepanjangan: 'Tingkat Pengangguran Terbuka' }];
      d.bagianTambahan = [{ id: 's', judul: 'Statistik Kunci', posisi: 'sebelum-bab', blok: [{ tipe: 'tabel', judul: 'Statistik Kunci, 2023–2025', judulStub: 'Rincian',
        kepala: [[{ teks: '2024' }, { teks: '2025' }]], baris: [{ stub: 'Penduduk (ribu jiwa)', nilai: [120.5, 122.1] }], desimal: [1, 1], sumber: 'BPS' }] }];
      d.bab[0].blok.unshift({ tipe: 'subjudul', tingkat: 1, teks: 'Ulasan', bernomor: false }, { tipe: 'paragraf', teks: 'Ulasan singkat.' });
      return d;
    });
    ujiInvarian(h);
    const judul = h.r.judulBagian.map((x) => x.judul);
    assert.ok(judul.indexOf('Penjelasan Umum') < judul.indexOf('Daftar Singkatan'));
    // Penomoran per subbab otomatis dari preset.
    assert.deepEqual(h.nomorTabel.map((x) => x.nomor), ['1.2.1', '1.2.2', '2.1.1', '3.1.1', '3.2.1']);
    // Satu tabel per halaman: tabel bernomor tidak berbagi halaman.
    const hal = h.nomorTabel.map((x) => x.hal);
    assert.equal(new Set(hal).size, hal.length, JSON.stringify(h.nomorTabel));
  });
});

describe('preset seri lain', () => {
  test('Kecamatan Dalam Angka: invarian paginasi, gambar bernomor urut sepanjang buku', () => {
    const h = render((d) => { d.gaya = { kertas: 'A5', tataLetak: 'dalam-angka-kecamatan' }; return d; });
    ujiInvarian(h);
    const nomor = h.nomorTabel.map((x) => x.nomor);
    assert.ok(nomor.every((n) => /^\d+\.\d+\.\d+$/.test(n)), nomor.join(','));
  });
  test('majalah dua kolom (Statistik Daerah): invarian paginasi dengan pembatas otomatis dan kalimat sorotan bab', () => {
    const h = render((d) => {
      d.gaya = { kertas: 'B5-ISO', tataLetak: 'majalah', pembatasOtomatis: true };
      d.bab.forEach((b) => { delete b.pembatas; b.anakJudul = `Sorotan ${b.judul}`; });
      return d;
    });
    ujiInvarian(h);
  });
  test('laporan (Statistik Kesra): invarian paginasi, bab romawi', () => {
    const h = render((d) => { d.gaya = { kertas: 'B5-JIS', tataLetak: 'laporan', nomorBab: 'romawi' }; return d; });
    ujiInvarian(h);
  });
});

describe('grafik lingkaran, rumus, pembatas otomatis', () => {
  const tambah = (d) => {
    d.gaya.pembatasOtomatis = true;
    d.bab.forEach((b) => delete b.pembatas);
    d.bab[0].blok.push(
      { tipe: 'grafik', jenis: 'lingkaran', judul: 'Komposisi Sumber Air Minum Rumah Tangga di Kabupaten Contoh (persen), 2024', kategori: ['Leding', 'Sumur', 'Air hujan', 'Lainnya'], seri: [{ nama: 'Persen', nilai: [21.4, 30.2, 39.1, 9.3] }], sumber: 'BPS' },
      { tipe: 'grafik', jenis: 'donat', judul: 'Komposisi Personel Keamanan di Kabupaten Contoh (orang), 2025', kategori: ['TNI AD', 'TNI AL', 'POLRI'], seri: [{ nama: 'Orang', nilai: [373, 79, 547] }], satuan: 'orang', sumber: 'BPS' },
      { tipe: 'rumus', rumus: 'AM = JPKK / (Jumlah Penduduk) × 100', keterangan: [{ simbol: 'AM', arti: 'Angka morbiditas' }, { simbol: 'JPKK', arti: 'Jumlah penduduk dengan keluhan kesehatan' }] },
      { tipe: 'rumus', rumus: 'x = (a + b' },
    );
    return d;
  };
  test('grafik lingkaran/donat dan rumus tersusun; rumus tidak sah tampil sebagai peringatan, bukan galat kompilasi', () => {
    const h = render(tambah);
    ujiInvarian(h);
    assert.equal(h.rumusGalat.length, 1);
    assert.match(h.rumusGalat[0].galat, /belum ditutup/);
  });
  test('pembatas otomatis untuk bab tanpa desain; PDF/UA-1 tetap terpenuhi', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pub-bps-'));
    fs.cpSync(path.join(CONTOH, 'aset'), path.join(dir, 'aset'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'data.json'), JSON.stringify(tambah(structuredClone(dataContoh))));
    const { dokumen } = kompilasi(dir, compiler);
    fs.rmSync(dir, { recursive: true });
    assert.match(Buffer.from(compiler.pdf(dokumen, { pdfStandard: 'ua-1' })).toString('latin1'), /pdfuaid:part/);
  });
});

describe('format angka Indonesia', () => {
  const kasus = [
    [1234567, 0, '1.234.567'], [1234.5, 2, '1.234,50'], [-12.345, 2, '-12,35'],
    [0.004, 2, '0,00'], [999, null, '999'], [70.6, null, '70,6'], ['...', null, '...'], ['–', 2, '–'],
  ];
  test('titik ribuan, koma desimal, minus berdempetan', () => {
    const src = `#import "/src/util.typ": format-angka\n` + kasus.map(([v, d], i) =>
      `#metadata(format-angka(${typeof v === 'string' ? JSON.stringify(v) : v}, desimal: ${d ?? 'none'}))<a${i}>`).join('\n');
    const res = compiler.compile({ mainFileContent: src });
    assert.ok(!res.hasError());
    kasus.forEach(([, , harap], i) => assert.equal(tanya(compiler, res.result, `<a${i}>`)[0].value, harap));
  });
});

describe('tahap 4: grafik, indeks, barcode, panduan kover', () => {
  const hasil = render((d) => {
    d.penutup.indeks = [...d.penutup.indeks, 'Istilahtidakada'];
    return d;
  });
  test('grafik dari data dinomori sebagai Gambar dan masuk Daftar Gambar', () => {
    const n = hasil.data.bab.flatMap((b) => b.blok).filter((b) => b.tipe === 'gambar' || b.tipe === 'grafik').length;
    assert.equal(hasil.r.gambar.length, n);
    assert.ok(hasil.data.bab.flatMap((b) => b.blok).some((b) => b.tipe === 'grafik'));
  });
  test('indeks: urut abjad, halaman Arab di dalam isi, istilah tanpa kemunculan tidak dicetak', () => {
    const e = hasil.indeks;
    assert.ok(e.length >= 5, JSON.stringify(e));
    const nama = e.map((x) => x.istilah);
    assert.deepEqual(nama, [...nama].sort((a, b) => a.toLowerCase().localeCompare(b.toLowerCase())));
    assert.ok(!nama.includes('Istilahtidakada'));
    const nArab = hasil.r.akhirIsi - hasil.r.awalIsi + 1;
    for (const x of e) for (const h of x.hal) assert.ok(/^\d+$/.test(h) && Number(h) >= 1 && Number(h) <= nArab, `${x.istilah}: ${h}`);
    // Urutan penutup: Daftar Pustaka, Indeks, lalu Lampiran.
    const j = hasil.r.judulBagian.map((h) => h.judul);
    assert.ok(j.indexOf('Daftar Pustaka') < j.indexOf('Indeks') && j.indexOf('Indeks') < j.indexOf('Lampiran'), j.join(' | '));
    ujiInvarian(hasil);
  });
  test('barcode ISSN tercetak di placeholder kover belakang', () => {
    assert.equal(hasil.barcode.length, 1);
    assert.match(hasil.barcode[0], /^977\d{10}$/);
  });
  test('ISBN tanpa ISSN → barcode ISBN; nomor tidak valid → tanpa barcode', () => {
    const isbn = render((d) => { delete d.meta.issn; d.meta.isbn = '978-0-306-40615-7'; return d; });
    assert.deepEqual(isbn.barcode, ['9780306406157']);
    const salah = render((d) => { d.meta.issn = '0000-0001'; return d; });
    assert.deepEqual(salah.barcode, []);
  });
  test('panduan kover: spesifikasi + kover depan + kover belakang', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pub-bps-'));
    fs.cpSync(path.join(CONTOH, 'aset'), path.join(dir, 'aset'), { recursive: true });
    fs.writeFileSync(path.join(dir, 'data.json'), JSON.stringify(dataContoh));
    const { dokumen } = kompilasi(dir, compiler, { mode: 'panduan-kover', halaman: 36 });
    fs.rmSync(dir, { recursive: true });
    const pdfTeks = compiler.pdf(dokumen);
    assert.ok(pdfTeks.length > 1000);
    assert.equal(tanya(compiler, dokumen, '<barcode-tercetak>').length, 1);
    assert.equal(tanya(compiler, dokumen, '<ringkasan>').length, 0); // bukan buku
  });
});

describe('PDF diseminasi', () => {
  test('publikasi contoh memenuhi PDF/UA-1 (bertag, teks alternatif) dengan metadata', () => {
    const { dokumen } = kompilasi(CONTOH, compiler);
    const isi = compiler.pdf(dokumen, { pdfStandard: 'ua-1' });
    const teks = Buffer.from(isi).toString('latin1');
    assert.match(teks, /pdfuaid:part/);
    assert.match(teks, /Statistik Daerah Kabupaten Contoh 2025/);
  });
  test('gambar tanpa teks alternatif tetap lolos PDF/UA-1 (judul dipakai sebagai alternatif)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'pub-bps-'));
    fs.cpSync(path.join(CONTOH, 'aset'), path.join(dir, 'aset'), { recursive: true });
    const d = structuredClone(dataContoh);
    for (const b of d.bab) for (const x of b.blok) delete x.alt;
    fs.writeFileSync(path.join(dir, 'data.json'), JSON.stringify(d));
    const { dokumen } = kompilasi(dir, compiler);
    fs.rmSync(dir, { recursive: true });
    assert.ok(compiler.pdf(dokumen, { pdfStandard: 'ua-1' }).length > 1000);
  });
});
