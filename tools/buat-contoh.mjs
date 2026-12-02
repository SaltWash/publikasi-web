// Membuat publikasi contoh FIKTIF untuk menguji template.
// Semua nama wilayah, nomor, nama orang, dan angka adalah rekaan.
// Pemakaian: node tools/buat-contoh.mjs [folder-keluaran]
import fs from 'node:fs';
import path from 'node:path';

const out = process.argv[2] ?? 'examples/contoh';
fs.mkdirSync(path.join(out, 'aset'), { recursive: true });

// Bilangan acak deterministik agar hasil stabil antar-render.
let seed = 20250;
const acak = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
const antara = (a, b) => a + acak() * (b - a);

const kecamatan = [
  'Sukamaju', 'Mekarsari', 'Sindangrasa', 'Cibening', 'Karanganyar', 'Wanasari',
  'Tegalwaru', 'Sumberjaya', 'Pasirlaja', 'Mulyasari', 'Cikaret', 'Bojongsari',
  'Rawamekar', 'Sirnagalih', 'Margaluyu', 'Jatimulya', 'Kertajaya', 'Lembahsari',
  'Gunungsari', 'Pancawati', 'Sukasirna', 'Cilembang', 'Tanjungsari', 'Nagrak',
];

// ---------------------------------------------------------------------------
// Aset SVG sederhana (grafik dan pembatas placeholder)
// ---------------------------------------------------------------------------

function svgBatang(judulSumbu, label, nilai, warna = '#1f5fa8') {
  const W = 640, H = 340, kiri = 60, bawah = 40, atas = 20;
  const maks = Math.max(...nilai) * 1.15;
  const lebar = (W - kiri - 20) / nilai.length;
  const y = (v) => H - bawah - (v / maks) * (H - bawah - atas);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Noto Sans, sans-serif" font-size="12">`;
  for (let i = 0; i <= 4; i++) {
    const v = (maks / 4) * i;
    s += `<line x1="${kiri}" x2="${W - 20}" y1="${y(v)}" y2="${y(v)}" stroke="#ddd"/>`;
    s += `<text x="${kiri - 6}" y="${y(v) + 4}" text-anchor="end" fill="#555">${v.toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}</text>`;
  }
  nilai.forEach((v, i) => {
    const x = kiri + i * lebar + lebar * 0.18;
    s += `<rect x="${x}" y="${y(v)}" width="${lebar * 0.64}" height="${H - bawah - y(v)}" fill="${warna}"/>`;
    s += `<text x="${x + lebar * 0.32}" y="${H - bawah + 16}" text-anchor="middle" fill="#333">${label[i]}</text>`;
  });
  s += `<text x="14" y="${H / 2}" transform="rotate(-90 14 ${H / 2})" text-anchor="middle" fill="#333">${judulSumbu}</text>`;
  return s + '</svg>';
}

function svgGaris(label, seri, warna = ['#1f5fa8', '#e07b00']) {
  const W = 640, H = 320, kiri = 50, bawah = 50, atas = 20;
  const semua = seri.flatMap((s) => s.nilai);
  const min = Math.min(...semua) * 0.95, maks = Math.max(...semua) * 1.05;
  const x = (i) => kiri + (i * (W - kiri - 30)) / (label.length - 1);
  const y = (v) => H - bawah - ((v - min) / (maks - min)) * (H - bawah - atas);
  let s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" font-family="Noto Sans, sans-serif" font-size="12">`;
  for (let i = 0; i <= 4; i++) {
    const v = min + ((maks - min) / 4) * i;
    s += `<line x1="${kiri}" x2="${W - 30}" y1="${y(v)}" y2="${y(v)}" stroke="#ddd"/>`;
    s += `<text x="${kiri - 6}" y="${y(v) + 4}" text-anchor="end" fill="#555">${v.toFixed(1).replace('.', ',')}</text>`;
  }
  label.forEach((l, i) => (s += `<text x="${x(i)}" y="${H - bawah + 18}" text-anchor="middle" fill="#333">${l}</text>`));
  seri.forEach((sr, k) => {
    s += `<polyline fill="none" stroke="${warna[k]}" stroke-width="2.5" ${k ? 'stroke-dasharray="7 4"' : ''} points="${sr.nilai.map((v, i) => `${x(i)},${y(v)}`).join(' ')}"/>`;
    sr.nilai.forEach((v, i) => (s += `<circle cx="${x(i)}" cy="${y(v)}" r="3.5" fill="${warna[k]}"/>`));
    s += `<rect x="${kiri + k * 200}" y="${H - 16}" width="22" height="4" fill="${warna[k]}"/><text x="${kiri + 28 + k * 200}" y="${H - 11}" fill="#333">${sr.nama}</text>`;
  });
  return s + '</svg>';
}

function svgPembatas(nomor, judul, warna) {
  // Placeholder: di aplikasi, pembatas adalah desain jadi yang diunggah pengguna.
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 210 297" font-family="Noto Sans, sans-serif">
<rect width="210" height="297" fill="${warna}"/>
<circle cx="170" cy="60" r="90" fill="#ffffff" opacity="0.08"/><circle cx="30" cy="250" r="70" fill="#ffffff" opacity="0.08"/>
<text x="24" y="200" font-size="60" font-weight="700" fill="#ffffff" opacity="0.9">${nomor}</text>
<text x="24" y="222" font-size="11" fill="#ffffff">${judul}</text>
<text x="24" y="285" font-size="4.5" fill="#ffffff" opacity="0.8">CONTOH PEMBATAS — ganti dengan desain jadi unggahan</text>
</svg>`;
}

const tulis = (nama, isi) => fs.writeFileSync(path.join(out, 'aset', nama), isi);

const tahun = [2020, 2021, 2022, 2023, 2024];
const penduduk = tahun.map((_, i) => Math.round(412000 * Math.pow(1.012, i)));
tulis('gbr-penduduk.svg', svgBatang('Jiwa', tahun.map(String), penduduk));
tulis('gbr-pertumbuhan.svg', svgGaris(tahun.map(String), [
  { nama: 'Kabupaten Contoh', nilai: [-1.8, 3.2, 5.1, 4.9, 5.0] },
  { nama: 'Provinsi Contoh', nilai: [-2.1, 3.5, 5.3, 5.0, 4.8] },
]));
tulis('gbr-ipm.svg', svgBatang('Indeks', tahun.map(String), [68.1, 68.6, 69.3, 70.0, 70.6], '#2e8b57'));
tulis('gbr-tpt.svg', svgGaris(tahun.map(String), [
  { nama: 'Laki-laki', nilai: [6.9, 6.4, 5.8, 5.3, 5.1] },
  { nama: 'Perempuan', nilai: [5.2, 5.0, 4.6, 4.4, 4.1] },
]));
tulis('pembatas-1.svg', svgPembatas('01', 'Kependudukan', '#1f5fa8'));
tulis('pembatas-2.svg', svgPembatas('02', 'Ketenagakerjaan', '#2e8b57'));
tulis('pembatas-3.svg', svgPembatas('03', 'Perekonomian', '#b8560f'));

// ---------------------------------------------------------------------------
// Tabel
// ---------------------------------------------------------------------------

const p = (s) => s; // penanda paragraf, agar mudah dibaca

const tabelPendudukKecamatan = {
  tipe: 'tabel',
  judul: 'Jumlah Penduduk Menurut Kecamatan dan Jenis Kelamin di Kabupaten Contoh (jiwa), 2024',
  judulStub: 'Kecamatan',
  kepala: [
    [{ teks: 'Laki-laki' }, { teks: 'Perempuan' }, { teks: 'Jumlah' }, { teks: 'Rasio Jenis Kelamin' }],
  ],
  desimal: [0, 0, 0, 1],
  baris: (() => {
    let tl = 0, tp = 0;
    const rows = kecamatan.map((k) => {
      const l = Math.round(antara(6500, 13500));
      const pr = Math.round(l * antara(0.94, 1.03));
      tl += l; tp += pr;
      return { stub: k, nilai: [l, pr, l + pr, (l / pr) * 100] };
    });
    rows.push({ stub: 'Kabupaten Contoh', tebal: true, nilai: [tl, tp, tl + tp, (tl / tp) * 100] });
    return rows;
  })(),
  catatan: ['Angka proyeksi penduduk hasil rekaan untuk contoh.'],
  sumber: 'Badan Pusat Statistik Kabupaten Contoh, Proyeksi Penduduk (data fiktif)',
};

// Tabel panjang: 24 kecamatan × kelompok umur → pasti berlanjut ke halaman berikutnya.
const kelompokUmur = ['0–14', '15–64', '65+'];
const tabelUmur = {
  tipe: 'tabel',
  judul: 'Jumlah Penduduk Menurut Kecamatan, Desa, dan Kelompok Umur di Kabupaten Contoh (jiwa), 2024',
  judulStub: 'Kecamatan/Desa',
  kepala: [
    [{ teks: 'Kelompok Umur', rentangKolom: 3 }, { teks: 'Jumlah', rentangBaris: 2 }],
    kelompokUmur.map((u) => ({ teks: u })),
  ],
  desimal: [0, 0, 0, 0],
  baris: kecamatan.slice(0, 14).flatMap((k, i) => {
    const desa = [1, 2, 3].map((j) => {
      const a = Math.round(antara(600, 1400)), b = Math.round(antara(1800, 3600)), c = Math.round(antara(120, 420));
      return { stub: `Desa ${k} ${['Kulon', 'Wetan', 'Tengah'][j - 1]}`, tingkat: 1, nilai: [a, b, c, a + b + c] };
    });
    const tot = [0, 1, 2, 3].map((x) => desa.reduce((s, d) => s + d.nilai[x], 0));
    return [{ stub: k, tebal: true, nilai: tot }, ...desa];
  }),
  catatan: ['Desa dan angka adalah rekaan untuk menguji tabel yang berlanjut ke halaman berikutnya.'],
  sumber: 'Badan Pusat Statistik Kabupaten Contoh, Registrasi Penduduk (data fiktif)',
};

const tabelTenagaKerja = {
  tipe: 'tabel',
  judul: 'Penduduk Berumur 15 Tahun ke Atas Menurut Jenis Kegiatan Utama di Kabupaten Contoh (jiwa), 2023 dan 2024',
  judulStub: 'Jenis Kegiatan Utama',
  kepala: [[{ teks: '2023' }, { teks: '2024' }, { teks: 'Perubahan (persen)' }]],
  desimal: [0, 0, 2],
  baris: [
    { stub: 'Angkatan kerja', tebal: true, nilai: [214533, 219874, 2.49] },
    { stub: 'Bekerja', tingkat: 1, nilai: [202105, 208110, 2.97] },
    { stub: 'Pengangguran terbuka', tingkat: 1, nilai: [12428, 11764, -5.34] },
    { stub: 'Bukan angkatan kerja', tebal: true, nilai: [97211, 96402, -0.83] },
    { stub: 'Sekolah', tingkat: 1, nilai: [24310, 24905, 2.45] },
    { stub: 'Mengurus rumah tangga', tingkat: 1, nilai: [61877, 60120, -2.84] },
    { stub: 'Lainnya', tingkat: 1, nilai: [11024, 11377, 3.2] },
    { stub: 'Jumlah', tebal: true, nilai: [311744, 316276, 1.45] },
    { stub: 'Tingkat pengangguran terbuka (persen)', nilai: [5.79, 5.35, '–'] },
    { stub: 'Tingkat partisipasi angkatan kerja (persen)', nilai: [68.82, 69.52, '–'] },
  ],
  catatan: ['Tanda – menyatakan tidak ada/nol mutlak; perubahan tidak dihitung untuk indikator persentase.'],
  sumber: 'Badan Pusat Statistik Kabupaten Contoh, Survei Angkatan Kerja Nasional Agustus (data fiktif)',
};

const lapanganUsaha = [
  'Pertanian, kehutanan, dan perikanan', 'Pertambangan dan penggalian', 'Industri pengolahan',
  'Pengadaan listrik dan gas', 'Pengadaan air, pengelolaan sampah, limbah, dan daur ulang',
  'Konstruksi', 'Perdagangan besar dan eceran; reparasi mobil dan sepeda motor',
  'Transportasi dan pergudangan', 'Penyediaan akomodasi dan makan minum', 'Informasi dan komunikasi',
  'Jasa keuangan dan asuransi', 'Real estat', 'Jasa perusahaan',
  'Administrasi pemerintahan, pertahanan, dan jaminan sosial wajib', 'Jasa pendidikan',
  'Jasa kesehatan dan kegiatan sosial', 'Jasa lainnya',
];

// Tabel lebar → halaman lanskap.
const tabelPdrb = {
  tipe: 'tabel',
  lanskap: true,
  judul: 'Produk Domestik Regional Bruto Atas Dasar Harga Berlaku Menurut Lapangan Usaha di Kabupaten Contoh (miliar rupiah), 2020–2024',
  judulStub: 'Lapangan Usaha',
  kepala: [[...tahun.map((t) => ({ teks: String(t) + (t === 2024 ? '*' : t === 2023 ? '**' : '') })), { teks: 'Distribusi 2024 (persen)' }]],
  desimal: [2, 2, 2, 2, 2, 2],
  lebarKolom: [3.4, 1, 1, 1, 1, 1, 1.1],
  baris: (() => {
    const rows = lapanganUsaha.map((l) => {
      let v = antara(80, 2400);
      const seri = tahun.map(() => (v *= antara(1.02, 1.11)));
      return { stub: l, nilai: seri };
    });
    const total = tahun.map((_, i) => rows.reduce((s, r) => s + r.nilai[i], 0));
    rows.forEach((r) => r.nilai.push((r.nilai[4] / total[4]) * 100));
    rows.push({ stub: 'PDRB', tebal: true, nilai: [...total, 100] });
    return rows;
  })(),
  catatan: ['* angka sementara; ** angka sangat sementara.'],
  sumber: 'Badan Pusat Statistik Kabupaten Contoh, Produk Domestik Regional Bruto (data fiktif)',
};

const tabelIpm = {
  tipe: 'tabel',
  judul: 'Komponen Indeks Pembangunan Manusia Kabupaten Contoh, 2022–2024',
  judulStub: 'Komponen',
  kepala: [[{ teks: '2022' }, { teks: '2023' }, { teks: '2024' }]],
  desimal: [2, 2, 2],
  baris: [
    { stub: 'Umur harapan hidup saat lahir (tahun)', nilai: [71.42, 71.68, 71.95] },
    { stub: 'Harapan lama sekolah (tahun)', nilai: [12.61, 12.74, 12.86] },
    { stub: 'Rata-rata lama sekolah (tahun)', nilai: [7.88, 8.02, 8.17] },
    { stub: 'Pengeluaran per kapita disesuaikan (ribu rupiah)', nilai: [10934, 11278, 11702] },
    { stub: 'Indeks Pembangunan Manusia', tebal: true, nilai: [69.3, 70.0, 70.6] },
  ],
  sumber: 'Badan Pusat Statistik Kabupaten Contoh, Indeks Pembangunan Manusia (data fiktif)',
};

const paragrafPanjang = (topik) => [
  `${topik} merupakan salah satu indikator penting dalam perencanaan pembangunan daerah. Data yang disajikan dalam bab ini bersumber dari kegiatan statistik yang dilaksanakan secara berkala oleh Badan Pusat Statistik Kabupaten Contoh, sehingga dapat dibandingkan antarperiode dan antarwilayah.`,
  `Seluruh angka dalam publikasi contoh ini adalah data rekaan yang dibuat untuk menguji tata letak. Angka tidak menggambarkan kondisi wilayah mana pun dan tidak boleh dikutip sebagai statistik resmi.`,
  `Perkembangan selama lima tahun terakhir menunjukkan pola yang relatif stabil. Perbedaan antarkecamatan terutama dipengaruhi oleh struktur ekonomi wilayah, aksesibilitas, dan sebaran fasilitas pelayanan publik. Penjelasan konsep dan definisi setiap indikator dapat dilihat pada bagian penjelasan teknis di akhir subbab.`,
];

// ---------------------------------------------------------------------------
// Publikasi
// ---------------------------------------------------------------------------

const data = {
  versiSkema: 1,
  gaya: {
    kertas: 'A4',
    orientasi: 'potret',
    posisiFolio: 'footer',
    nomorBab: 'arab',
    penomoranTabelGambar: 'per-bab',
    gayaTabel: 'monokrom',
  },
  meta: {
    judul: 'Statistik Daerah',
    wilayah: 'Kabupaten Contoh',
    tahunJudul: '2025',
    edisi: { volume: 9, tahun: 2025 },
    katalog: '1101002.9999',
    nomorPublikasi: '99990.25001',
    issn: '0000-0000',
    sifat: 'eksternal',
    periodisasi: 'rutin',
    tahunTerbit: 2025,
    penerbit: {
      nama: 'Badan Pusat Statistik Kabupaten Contoh',
      wilayah: 'Kabupaten Contoh',
      kota: 'Contoh',
      alamat: 'Jl. Contoh Raya No. 1, Contoh',
      kodePos: '99999',
      telepon: '(0000) 000000',
      faks: '(0000) 000001',
      situs: 'https://contohkab.bps.go.id',
      surel: 'bps9999@bps.go.id',
    },
    penyusunNaskah: 'Badan Pusat Statistik Kabupaten Contoh',
    penyunting: 'Badan Pusat Statistik Kabupaten Contoh',
    pembuatKover: 'Badan Pusat Statistik Kabupaten Contoh',
    sumberIlustrasi: 'Badan Pusat Statistik Kabupaten Contoh',
  },
  tim: [
    { peran: 'Pengarah', nama: ['Nama Kepala (contoh)'] },
    { peran: 'Penanggung Jawab', nama: ['Nama Penanggung Jawab (contoh)'] },
    { peran: 'Penyunting', nama: ['Nama Penyunting A (contoh)', 'Nama Penyunting B (contoh)'] },
    { peran: 'Penulis Naskah', nama: ['Nama Penulis A (contoh)', 'Nama Penulis B (contoh)', 'Nama Penulis C (contoh)'] },
    { peran: 'Pengolah Data', nama: ['Nama Pengolah Data (contoh)'] },
    { peran: 'Penata Letak', nama: ['Nama Penata Letak (contoh)'] },
  ],
  kataPengantar: {
    paragraf: [
      'Publikasi Statistik Daerah Kabupaten Contoh 2025 menyajikan gambaran ringkas mengenai kondisi kependudukan, ketenagakerjaan, dan perekonomian Kabupaten Contoh. Publikasi ini disusun sebagai bahan rujukan bagi pemerintah daerah, akademisi, dunia usaha, dan masyarakat umum.',
      [
        { teks: 'Publikasi ini adalah ' },
        { teks: 'contoh fiktif', tebal: true },
        { teks: ' yang dibuat untuk menguji template tata letak sesuai Pedoman Pembuatan Publikasi BPS. Seluruh nama, nomor, dan angka di dalamnya adalah rekaan.' },
      ],
      'Terima kasih disampaikan kepada semua pihak yang telah membantu penyusunan publikasi ini. Kritik dan saran untuk penyempurnaan publikasi berikutnya sangat kami harapkan.',
    ],
    bulanTahun: 'Februari 2025',
    jabatan: 'Kepala Badan Pusat Statistik Kabupaten Contoh',
    nama: 'Nama Kepala (contoh)',
  },
  penjelasanUmum: true,
  bab: [
    {
      id: 'bab-1',
      judul: 'Kependudukan',
      pembatas: 'aset/pembatas-1.svg',
      blok: [
        { tipe: 'paragraf', teks: paragrafPanjang('Jumlah dan komposisi penduduk')[0] },
        { tipe: 'paragraf', teks: paragrafPanjang('Jumlah dan komposisi penduduk')[1] },
        { tipe: 'subjudul', tingkat: 1, teks: 'Jumlah dan Pertumbuhan Penduduk' },
        { tipe: 'paragraf', teks: paragrafPanjang('Pertumbuhan penduduk')[2] },
        { tipe: 'gambar', judul: 'Jumlah Penduduk Kabupaten Contoh (jiwa), 2020–2024', berkas: 'aset/gbr-penduduk.svg', alt: 'Grafik batang jumlah penduduk 2020–2024 yang naik bertahap dari sekitar 412 ribu menjadi 432 ribu jiwa.', lebar: 'tiga-perempat', sumber: 'Badan Pusat Statistik Kabupaten Contoh, Proyeksi Penduduk (data fiktif)' },
        { tipe: 'sorotan', judul: 'Sorotan', teks: ['Jumlah penduduk Kabupaten Contoh tahun 2024 diperkirakan mencapai sekitar 432 ribu jiwa, naik 1,2 persen per tahun sejak 2020 (data fiktif).'] },
        { tipe: 'subjudul', tingkat: 1, teks: 'Persebaran Penduduk' },
        { tipe: 'paragraf', teks: 'Tabel 1.1 menyajikan jumlah penduduk menurut kecamatan dan jenis kelamin. Rasio jenis kelamin menunjukkan banyaknya penduduk laki-laki untuk setiap 100 penduduk perempuan.' },
        tabelPendudukKecamatan,
        { tipe: 'subjudul', tingkat: 2, teks: 'Struktur Umur Menurut Desa' },
        { tipe: 'paragraf', teks: 'Rincian penduduk menurut desa dan kelompok umur disajikan pada tabel berikut. Tabel ini sengaja dibuat panjang untuk memperlihatkan judul lanjutan dan pengulangan kepala kolom pada halaman berikutnya.' },
        tabelUmur,
        { tipe: 'subjudul', tingkat: 1, teks: 'Penjelasan Teknis' },
        { tipe: 'daftar', butir: [
          'Penduduk adalah semua orang yang berdomisili di wilayah geografis Republik Indonesia selama enam bulan atau lebih dan/atau mereka yang berdomisili kurang dari enam bulan tetapi bertujuan untuk menetap.',
          'Rasio jenis kelamin adalah perbandingan antara banyaknya penduduk laki-laki dan banyaknya penduduk perempuan pada suatu daerah dan waktu tertentu, dikalikan 100.',
        ] },
      ],
    },
    {
      id: 'bab-2',
      judul: 'Ketenagakerjaan',
      pembatas: 'aset/pembatas-2.svg',
      blok: [
        { tipe: 'paragraf', teks: paragrafPanjang('Kondisi ketenagakerjaan')[0] },
        { tipe: 'subjudul', tingkat: 1, teks: 'Angkatan Kerja' },
        { tipe: 'paragraf', teks: paragrafPanjang('Partisipasi angkatan kerja')[2] },
        tabelTenagaKerja,
        { tipe: 'subjudul', tingkat: 1, teks: 'Pengangguran' },
        { tipe: 'paragraf', teks: [
          { teks: 'Tingkat pengangguran terbuka (TPT) laki-laki dan perempuan sama-sama menurun selama periode 2020–2024. Penurunan terbesar terjadi pada TPT laki-laki' },
          { teks: '1)', sup: true },
          { teks: '.' },
        ] },
        // Grafik dari data: digambar template sebagai vektor (bukan berkas unggahan).
        { tipe: 'grafik', jenis: 'garis', judul: 'Tingkat Pengangguran Terbuka Menurut Jenis Kelamin di Kabupaten Contoh (persen), 2020–2024',
          kategori: tahun.map(String), satuan: 'persen', desimal: 2, labelNilai: true, lebar: 'tiga-perempat',
          seri: [{ nama: 'Laki-laki', nilai: [6.92, 6.41, 5.83, 5.31, 5.12] }, { nama: 'Perempuan', nilai: [5.24, 5.01, 4.63, 4.42, 4.11] }],
          catatan: ['1) Data fiktif untuk contoh.'], sumber: 'Badan Pusat Statistik Kabupaten Contoh, Survei Angkatan Kerja Nasional Agustus (data fiktif)' },
        { tipe: 'grafik', jenis: 'batang-bertumpuk', judul: 'Penduduk Bekerja Menurut Sektor di Kabupaten Contoh (ribu jiwa), 2022–2024',
          kategori: ['2022', '2023', '2024'], satuan: 'ribu jiwa', desimal: 1, lebar: 'tiga-perempat',
          seri: [{ nama: 'Pertanian', nilai: [71.2, 69.8, 68.1] }, { nama: 'Industri', nilai: [38.5, 40.1, 42.6] }, { nama: 'Jasa', nilai: [88.9, 92.2, 97.4] }],
          sumber: 'Badan Pusat Statistik Kabupaten Contoh, Survei Angkatan Kerja Nasional Agustus (data fiktif)' },
      ],
    },
    {
      id: 'bab-3',
      judul: 'Perekonomian',
      pembatas: 'aset/pembatas-3.svg',
      blok: [
        { tipe: 'paragraf', teks: paragrafPanjang('Kinerja perekonomian')[0] },
        { tipe: 'subjudul', tingkat: 1, teks: 'Produk Domestik Regional Bruto' },
        { tipe: 'paragraf', teks: 'Struktur perekonomian Kabupaten Contoh menurut lapangan usaha disajikan pada tabel lanskap berikut. Tabel dengan banyak kolom diputar agar tetap terbaca tanpa mengecilkan huruf.' },
        tabelPdrb,
        { tipe: 'paragraf', teks: paragrafPanjang('Pertumbuhan ekonomi')[2] },
        { tipe: 'gambar', judul: 'Laju Pertumbuhan Ekonomi Kabupaten Contoh dan Provinsi Contoh (persen), 2020–2024', berkas: 'aset/gbr-pertumbuhan.svg', alt: 'Grafik garis laju pertumbuhan ekonomi kabupaten dan provinsi: minus sekitar 2 persen pada 2020, lalu naik ke sekitar 5 persen sejak 2022.', lebar: 'tiga-perempat', sumber: 'Badan Pusat Statistik Kabupaten Contoh, Produk Domestik Regional Bruto (data fiktif)' },
        { tipe: 'subjudul', tingkat: 1, teks: 'Pembangunan Manusia' },
        { tipe: 'paragraf', teks: paragrafPanjang('Indeks Pembangunan Manusia')[2] },
        tabelIpm,
        { tipe: 'grafik', jenis: 'batang', judul: 'Indeks Pembangunan Manusia Kabupaten Contoh, 2020–2024', lebar: 'tiga-perempat', desimal: 2, labelNilai: true,
          kategori: tahun.map(String), seri: [{ nama: 'IPM', nilai: [68.1, 68.6, 69.3, 70.0, 70.6] }], garisAcuan: { nilai: 71.4, label: 'Provinsi Contoh 2024' },
          sumber: 'Badan Pusat Statistik Kabupaten Contoh, Indeks Pembangunan Manusia (data fiktif)' },
        { tipe: 'grafik', jenis: 'batang-horizontal', judul: 'Distribusi PDRB Menurut Lima Lapangan Usaha Terbesar di Kabupaten Contoh (persen), 2024', satuan: 'persen', desimal: 1, labelNilai: true,
          kategori: ['Pertanian, kehutanan, dan perikanan', 'Industri pengolahan', 'Perdagangan besar dan eceran', 'Konstruksi', 'Administrasi pemerintahan'],
          seri: [{ nama: 'Distribusi', nilai: [21.4, 18.7, 15.2, 9.8, 6.1] }],
          sumber: 'Badan Pusat Statistik Kabupaten Contoh, Produk Domestik Regional Bruto (data fiktif)' },
      ],
    },
  ],
  penutup: {
    indeks: ['Penduduk', 'Rasio jenis kelamin', 'Angkatan kerja', 'Tingkat pengangguran terbuka', 'Produk Domestik Regional Bruto', 'Indeks Pembangunan Manusia', 'Kecamatan', 'Lapangan usaha'],
    daftarPustaka: [
      [{ teks: 'Badan Pusat Statistik. 2023. ' }, { teks: 'Pedoman Pembuatan Publikasi Badan Pusat Statistik', miring: true }, { teks: '. Jakarta: Badan Pusat Statistik.' }],
      [{ teks: 'Badan Pusat Statistik Kabupaten Contoh. 2024. ' }, { teks: 'Statistik Daerah Kabupaten Contoh 2024', miring: true }, { teks: '. Contoh: Badan Pusat Statistik Kabupaten Contoh. (Rujukan fiktif.)' }],
    ],
    lampiran: [
      { judul: 'Daftar Kecamatan di Kabupaten Contoh', blok: [
        { tipe: 'daftar', berurut: true, butir: kecamatan.slice(0, 12) },
      ] },
    ],
  },
};

fs.writeFileSync(path.join(out, 'data.json'), JSON.stringify(data, null, 2));
console.log(`Contoh ditulis ke ${out}/data.json dan ${out}/aset/`);
