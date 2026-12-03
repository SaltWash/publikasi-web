import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import {
  galatIsbn, galatIssn, istilahAsingTegak, KANTOR_KETAPANG, metadataSeri, kalimat, kalimatPanjang, periksa, periksaTataLetak, polaGaya, rumusKeTypst, publikasiBaru, rentangTahunSalah, salahKapital,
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

describe('seri publikasi dan profil kantor', () => {
  // Pola judul dan nomor dicocokkan dengan publikasi BPS Kabupaten Ketapang di situs resmi.
  const K = KANTOR_KETAPANG;
  const ms = metadataSeri;
  const judulDari = (m: any) => m.judulLengkap ?? [m.judul, m.wilayah, m.tahunJudul].join(' ');
  test('Kabupaten Ketapang Dalam Angka: wilayah di depan, katalog 1102001.6106, ISSN seri', () => {
    const m = ms({ seri: 'dalam-angka-kabupaten', tahunTerbit: 2026 }, K);
    assert.equal(judulDari(m), 'Kabupaten Ketapang Dalam Angka 2026');
    assert.equal(m.katalog, '1102001.6106');
    assert.equal(m.issn, '0215-4390');
    assert.equal(m.nomorPublikasi, '61060.26[Nomor urut]');
  });
  test('Kecamatan Dalam Angka: kode kecamatan 7 digit', () => {
    const m = ms({ seri: 'dalam-angka-kecamatan', tahunTerbit: 2026, kecamatan: 'Kecamatan Delta Pawan', kodeKecamatan: '6106071' }, K);
    assert.equal(judulDari(m), 'Kecamatan Delta Pawan Dalam Angka 2026');
    assert.equal(m.katalog, '1102001.6106071');
  });
  test('Statistik Daerah dan PDRB (rentang lima tahun, wilayah sebelum "Menurut")', () => {
    assert.equal(judulDari(ms({ seri: 'statistik-daerah', tahunTerbit: 2025 }, K)), 'Statistik Daerah Kabupaten Ketapang 2025');
    assert.equal(ms({ seri: 'statistik-daerah', tahunTerbit: 2025 }, K).katalog, '1101002.6106');
    assert.equal(judulDari(ms({ seri: 'pdrb-lapangan-usaha', tahunTerbit: 2026 }, K)),
      'Produk Domestik Regional Bruto Kabupaten Ketapang Menurut Lapangan Usaha 2021–2025');
    assert.equal(ms({ seri: 'indikator-kesra', tahunTerbit: 2025 }, K).katalog, '4102004.6106');
    assert.equal(ms({ seri: 'lainnya', tahunTerbit: 2025, judul: 'Kajian Khusus' }, K).katalog, '[Katalog]');
  });
  test('validator: singkatan wilayah, kode unit, dan akhiran katalog', () => {
    const p = publikasiBaru({ judul: 'Statistik Daerah', wilayah: 'Kab. Ketapang', tahunJudul: '2025', tahunTerbit: 2025, penerbit: K.penerbit.nama });
    p.meta.katalog = '1101002.6104';
    p.meta.nomorPublikasi = '61040.25001';
    const kode = periksa(p, { kantor: K }).map((t) => t.kode);
    assert.ok(kode.includes('singkatan-wilayah'));
    assert.ok(kode.includes('kode-unit'));
    p.meta.wilayah = 'Kabupaten Ketapang';
    p.meta.nomorPublikasi = '61060.25001';
    assert.ok(periksa(p, { kantor: K }).some((t) => t.kode === 'kode-wilayah-katalog'));
    p.meta.katalog = '1101002.6106';
    const k2 = periksa(p, { kantor: K }).map((t) => t.kode);
    assert.ok(!k2.includes('kode-wilayah-katalog') && !k2.includes('kode-unit') && !k2.includes('singkatan-wilayah'));
    // Judul Kecamatan Dalam Angka dengan akhiran kabupaten saja → saran.
    p.meta.wilayah = 'Kecamatan Delta Pawan';
    assert.ok(periksa(p, { kantor: K }).some((t) => t.kode === 'kode-wilayah-katalog'));
  });
});

describe('rentang tahun', () => {
  test('spasi di sekitar tanda pisah atau tanda hubung → saran tanda pisah tanpa spasi', () => {
    assert.deepEqual(rentangTahunSalah('RPJMD 2024 – 2029'), [{ asli: '2024 – 2029', benar: '2024–2029' }]);
    assert.deepEqual(rentangTahunSalah('Periode 2021-2025').map((x) => x.benar), ['2021–2025']);
    assert.deepEqual(rentangTahunSalah('2020 - 2024'), [{ asli: '2020 - 2024', benar: '2020–2024' }]);
    assert.deepEqual(rentangTahunSalah('Tahun 2024–2029'), []);
    assert.deepEqual(rentangTahunSalah('Nomor 1102001-6106'), [], 'bukan tahun');
    assert.deepEqual(rentangTahunSalah('kode 2025-2001'), [], 'tahun akhir lebih kecil: bukan rentang');
  });
  test('terdeteksi di tahun judul, judul tabel, kepala tabel, dan bagian tambahan', () => {
    const p = publikasiBaru({ judul: 'Statistik Daerah', wilayah: 'Kabupaten Ketapang', tahunJudul: '2020 - 2024', tahunTerbit: 2025, penerbit: 'Badan Pusat Statistik Kabupaten Ketapang' });
    const tabel = { tipe: 'tabel' as const, judul: 'Jumlah Penduduk Kabupaten Ketapang, 2021-2025', judulStub: 'Kecamatan',
      kepala: [[{ teks: '2021 – 2023' }]], baris: [{ stub: 'Delta Pawan', nilai: [1] }], sumber: 'BPS' };
    p.bab = [{ id: 'b1', judul: 'Kependudukan', blok: [tabel] }];
    p.bagianTambahan = [{ id: 't1', judul: 'Statistik Kunci', posisi: 'sebelum-bab', blok: [{ tipe: 'paragraf', teks: 'Rata-rata 2019 -2023.' }] }];
    const lok = periksa(p).filter((t) => t.kode === 'rentang-tahun').map((t) => t.lokasi);
    assert.ok(lok.includes('Metadata › tahunJudul'), JSON.stringify(lok));
    assert.ok(lok.some((l) => l.endsWith('Tabel 1')));
    assert.ok(lok.some((l) => l.endsWith('kepala')));
    assert.ok(lok.includes('Statistik Kunci'));
  });
});

describe('tata letak', () => {
  test('tabel yang dipecah per kolom → saran', () => {
    const t = periksaTataLetak(null, [], [{ judul: 'Nilai Produksi', kelompok: [6, 6, 3] }]);
    assert.equal(t.length, 1);
    assert.equal(t[0]!.kode, 'tabel-kolom-berlanjut');
    assert.equal(t[0]!.tingkat, 'saran');
    assert.match(t[0]!.pesan, /3 bagian kolom \(6 \+ 6 \+ 3/);
  });
});

describe('seri 2025-2026 BPS Kabupaten Ketapang', () => {
  test('tahun judul = tahun data untuk seri yang terbit setahun kemudian', () => {
    const K = KANTOR_KETAPANG;
    const shk = metadataSeri({ seri: 'harga-konsumen', tahunTerbit: 2025 }, K);
    assert.equal(shk.tahunJudul, '2024');
    assert.equal(shk.katalog, '7104002.6106');
    assert.equal(metadataSeri({ seri: 'hortikultura', tahunTerbit: 2025 }, K).katalog, '5204003.6106');
    assert.equal(metadataSeri({ seri: 'pelabuhan-laut', tahunTerbit: 2025 }, K).katalog, '8304001.6106');
    assert.equal(metadataSeri({ seri: 'transportasi-udara', tahunTerbit: 2025 }, K).katalog, '8303003.6106');
    assert.equal(metadataSeri({ seri: 'survei-kebutuhan-data', tahunTerbit: 2026 }, K).tahunJudul, '2025');
    assert.equal(metadataSeri({ seri: 'statistik-kesra', tahunTerbit: 2025 }, K).tahunJudul, '2025');
    assert.equal(metadataSeri({ seri: 'pdrb-lapangan-usaha', tahunTerbit: 2026 }, K).katalog, '9302021.6106');
  });
});

describe('rumus', () => {
  test('sintaks sederhana → matematika Typst; nama panjang dikutip, huruf tunggal miring', () => {
    assert.deepEqual(rumusKeTypst('AM = JPKK / (Jumlah Penduduk) × 100'), { typst: '"AM" = "JPKK" / ("Jumlah Penduduk") times 100' });
    assert.deepEqual(rumusKeTypst('P_(t-1)'), { typst: 'P_(t - 1)' });
    assert.deepEqual(rumusKeTypst('r = sqrt(x^2 + y^2)'), { typst: 'r = sqrt(x^2 + y^2)' });
    assert.deepEqual(rumusKeTypst('IKD = Σ w_i'), { typst: '"IKD" = sum w_i' });
    assert.deepEqual(rumusKeTypst('nilai = 1,5 × 2'), { typst: '"nilai" = "1,5" times 2' });
  });
  test('masukan tidak sah ditolak dengan pesan, tidak pernah menghasilkan Typst rusak', () => {
    for (const s of ['', 'a /', 'x^', '(a + b', 'a ) b', 'sqrt x', 'harga @ 5', '()', '#read("x")', 'a"b']) {
      assert.ok('galat' in rumusKeTypst(s), s);
    }
  });
  test('validator: rumus tidak sah = wajib; grafik lingkaran: nilai negatif wajib, banyak irisan saran', () => {
    const p = publikasiBaru({ judul: 'Uji', tahunJudul: '2025', tahunTerbit: 2025, penerbit: 'Badan Pusat Statistik' });
    p.bab = [{ id: 'b1', judul: 'Uji', blok: [
      { tipe: 'rumus', rumus: 'a / ' },
      { tipe: 'grafik', jenis: 'lingkaran', judul: 'Komposisi', kategori: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], seri: [{ nama: 'n', nilai: [1, 2, 3, 4, 5, 6, -1] }] },
    ] }];
    const kode = periksa(p).map((t) => `${t.tingkat}:${t.kode}`);
    assert.ok(kode.includes('wajib:rumus'), kode.join());
    assert.ok(kode.includes('wajib:grafik-lingkaran-negatif'));
    assert.ok(kode.includes('saran:grafik-lingkaran-kategori'));
  });
});
