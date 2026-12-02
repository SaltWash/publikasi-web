import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  galatIsbn, galatIssn, istilahAsingTegak, kalimat, kalimatPanjang, periksa, polaGaya, publikasiBaru, salahKapital,
  type Publikasi,
} from '../src/index.ts';

describe('digit pemeriksa', () => {
  test('ISSN modulo 11 (termasuk X)', () => {
    assert.equal(galatIssn('0317-8471'), null);
    assert.equal(galatIssn('2049-3630'), null);
    assert.equal(galatIssn('0000-006X'), null);
    assert.match(galatIssn('0317-8472')!, /pemeriksa/);
    assert.match(galatIssn('03178471')!, /format/);
  });
  test('ISBN-13', () => {
    assert.equal(galatIsbn('978-0-306-40615-7'), null);
    assert.match(galatIsbn('978-0-306-40615-8')!, /pemeriksa/);
    assert.match(galatIsbn('0-306-40615-2')!, /978 atau 979/);
  });
});

describe('gaya bahasa', () => {
  test('kapitalisasi judul: kata tugas kecil, satuan dalam kurung dikecualikan', () => {
    assert.deepEqual(salahKapital('Jumlah Penduduk Menurut Kecamatan dan Jenis Kelamin di Kabupaten Contoh (ribu jiwa), 2024'), []);
    assert.deepEqual(salahKapital('Jumlah penduduk Menurut Kecamatan Dan Jenis Kelamin'), ['penduduk', 'Dan']);
    assert.deepEqual(salahKapital('Laju Pertumbuhan PDRB, 2020–2024'), []);
    assert.deepEqual(salahKapital('Penduduk Laki-laki di Kota Contoh'), []);
    assert.deepEqual(salahKapital('Penduduk Berumur 15 Tahun ke Atas Menurut Jenis Kegiatan'), []);
    assert.deepEqual(salahKapital('PDRB Atas Dasar Harga Berlaku Menurut Lapangan Usaha'), []);
  });
  test('pemecahan kalimat tidak memotong angka desimal dan singkatan', () => {
    assert.deepEqual(kalimat('Angka naik 2.5 persen dll. lalu turun. Kemudian stabil.'), ['Angka naik 2.5 persen dll. lalu turun.', 'Kemudian stabil.']);
  });
  test('kalimat panjang > 50 kata', () => {
    const panjang = Array(55).fill('kata').join(' ') + '.';
    assert.equal(kalimatPanjang(`Pendek saja. ${panjang}`).length, 1);
    assert.equal(kalimatPanjang('Pendek saja. Ini juga pendek.').length, 0);
  });
  test('pola gaya: kontras, klise, penegasan', () => {
    const kode = (s: string) => polaGaya(s).map((x) => x.kode);
    assert.deepEqual(kode('Data ini bukan hanya angka, tetapi juga cerita.'), ['gaya-kontras']);
    assert.deepEqual(kode('Di era digital ini, data sangat dibutuhkan.'), ['gaya-klise']);
    assert.deepEqual(kode('Penduduk naik secara signifikan.'), ['gaya-penegasan']);
    assert.deepEqual(kode('Jumlah penduduk naik 1,2 persen dibanding tahun sebelumnya.'), []);
  });
  test('istilah asing tegak terdeteksi, yang dimiringkan tidak', () => {
    assert.deepEqual(istilahAsingTegak('Penjualan online meningkat.'), ['online']);
    assert.deepEqual(istilahAsingTegak([{ teks: 'Penjualan ' }, { teks: 'online', miring: true }, { teks: ' meningkat.' }]), []);
    assert.deepEqual(istilahAsingTegak('Daring dan luring.'), []);
  });
});

describe('periksa publikasi', () => {
  const dasar = (): Publikasi => {
    const p = publikasiBaru({ judul: 'Statistik Daerah', wilayah: 'Kabupaten Contoh', tahunJudul: '2025', tahunTerbit: 2025, penerbit: 'Badan Pusat Statistik Kabupaten Contoh' });
    p.bab[0]!.blok = [];
    return p;
  };
  const kode = (p: Publikasi) => periksa(p).map((t) => t.kode);

  test('publikasi baru: isian penanda dan kover terdeteksi sebagai wajib', () => {
    const t = periksa(dasar());
    assert.ok(t.some((x) => x.kode === 'isian-kosong' && x.tingkat === 'wajib'));
    assert.ok(t.some((x) => x.kode === 'kover-depan'));
  });
  test('simbol di tabel tanpa penjelasan umum → saran', () => {
    const p = dasar();
    p.penjelasanUmum = false;
    p.bab[0]!.blok.push({ tipe: 'tabel', judul: 'Uji Tabel', kepala: [[{ teks: 'A' }]], judulStub: 'X', baris: [{ stub: 'a', nilai: ['...'] }], sumber: 'S' });
    assert.ok(kode(p).includes('penjelasan-umum'));
    p.penjelasanUmum = true;
    assert.ok(!kode(p).includes('penjelasan-umum'));
  });
  test('gambar tanpa teks alternatif, judul tabel ganda, judul bab panjang', () => {
    const p = dasar();
    const t = { tipe: 'tabel' as const, judul: 'Tabel Sama', kepala: [[{ teks: 'A' }]], judulStub: 'X', baris: [], sumber: 'S' };
    p.bab[0]!.blok.push(t, { ...t }, { tipe: 'gambar', judul: 'Peta Contoh', berkas: 'aset/x.png' });
    p.bab[0]!.judul = 'Judul Bab yang Sangat Panjang Sekali Sehingga Tidak Muat sebagai Running Title';
    const k = kode(p);
    assert.ok(k.includes('teks-alternatif'));
    assert.ok(k.includes('judul-ganda'));
    assert.ok(k.includes('running-title'));
  });
  test('temuan saran dibatasi 15 per kode dengan ringkasan', () => {
    const p = dasar();
    for (let i = 0; i < 20; i++) p.bab[0]!.blok.push({ tipe: 'paragraf', teks: `Penjualan online ke-${i} naik.` });
    const t = periksa(p).filter((x) => x.kode === 'istilah-asing');
    assert.equal(t.length, 16);
    assert.match(t.at(-1)!.pesan, /5 temuan/);
  });
});
