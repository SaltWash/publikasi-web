// Uji end-to-end editor publikasi di Chromium headless.
// Alur berurutan dan berbagi keadaan (satu database uji per jalankan).
import fs from 'node:fs';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { test, expect, type Browser, type Page } from '@playwright/test';

test.describe.configure({ mode: 'serial' });

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const sandi = () => randomBytes(12).toString('base64url');
const ADMIN = { nama: 'Admin Uji', surel: 'admin@contoh.test', sandi: sandi() };
const PENULIS = { nama: 'Penulis Uji', surel: 'penulis@contoh.test', sandi: sandi() };

let admin: Page;
let proyekId = '';
let babId = '';

async function masuk(browser: Browser, akun: { surel: string; sandi: string }) {
  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.goto('/');
  await p.getByLabel('Surel').fill(akun.surel);
  await p.getByLabel('Kata sandi').fill(akun.sandi);
  await p.getByRole('button', { name: 'Masuk', exact: true }).click();
  await expect(p.getByRole('heading', { name: 'Publikasi saya' })).toBeVisible();
  return p;
}

const dataProyek = async (p: Page) => (await (await p.request.get(`/api/proyek/${proyekId}`)).json()).data;
const tersimpan = (p: Page) => expect(p.locator('.status-simpan')).toHaveText('Tersimpan');

test('admin pertama mendaftar dan membuat publikasi', async ({ browser }) => {
  admin = await (await browser.newContext()).newPage();
  await admin.goto('/');
  await admin.getByRole('button', { name: /Belum punya akun/ }).click();
  await admin.getByLabel('Nama').fill(ADMIN.nama);
  await admin.getByLabel('Surel').fill(ADMIN.surel);
  await admin.getByLabel('Kata sandi').fill(ADMIN.sandi);
  // Tombol tampilkan kata sandi.
  await expect(admin.getByLabel('Kata sandi')).toHaveAttribute('type', 'password');
  await admin.getByRole('button', { name: 'Tampilkan' }).click();
  await expect(admin.getByLabel('Kata sandi')).toHaveAttribute('type', 'text');
  await admin.getByRole('button', { name: 'Sembunyikan' }).click();
  await admin.getByRole('button', { name: 'Daftar', exact: true }).click();
  await expect(admin.getByRole('heading', { name: 'Publikasi saya' })).toBeVisible();
  await expect(admin.getByText('Belum ada publikasi')).toBeVisible();

  await admin.getByRole('button', { name: '+ Publikasi baru' }).click();
  const d = admin.getByRole('dialog', { name: 'Publikasi baru' });
  // Seri publikasi: judul, katalog, dan penerbit terisi dari profil BPS Kabupaten Ketapang.
  await d.getByLabel('Seri publikasi').selectOption('statistik-daerah');
  await d.getByLabel('Tahun terbit').fill('2025');
  await expect(d.getByRole('status')).toContainText('Statistik Daerah Kabupaten Ketapang 2025');
  await expect(d.getByRole('status')).toContainText('Katalog 1101002.6106');
  await d.getByLabel('Seri publikasi').selectOption('dalam-angka-kecamatan');
  await d.getByLabel('Nama kecamatan').fill('Delta Pawan');
  await d.getByLabel(/^Kode kecamatan/).fill('6106071');
  await expect(d.getByRole('status')).toContainText('Kecamatan Delta Pawan Dalam Angka 2025');
  await d.getByLabel('Seri publikasi').selectOption('statistik-daerah');
  await d.getByRole('button', { name: 'Buat' }).click();

  await expect(admin).toHaveURL(/#\/proyek\/[0-9a-f-]+/);
  proyekId = /proyek\/([0-9a-f-]+)/.exec(admin.url())![1]!;
  await expect(admin.locator('.judul-bilah')).toHaveText('Statistik Daerah Kabupaten Ketapang 2025');
});

test('formulir memvalidasi saat ditinggalkan dan menyimpan otomatis', async () => {
  const katalog = admin.getByLabel(/^Nomor katalog/);
  await katalog.fill('12345');
  await katalog.blur();
  await expect(katalog).toHaveAttribute('aria-invalid', 'true');
  await expect(admin.getByText(/Nomor katalog: 7 digit/)).toBeVisible();

  // Spasi dirapikan saat kolom ditinggalkan, sebelum divalidasi.
  await katalog.fill(' 1101002 .9999 ');
  await katalog.blur();
  await expect(katalog).toHaveValue('1101002.9999');
  await expect(katalog).not.toHaveAttribute('aria-invalid', 'true');
  await admin.getByLabel(/^Nomor publikasi/).fill('99990.25001');
  await tersimpan(admin);
  const d = await dataProyek(admin);
  expect(d.meta.katalog).toBe('1101002.9999');
  expect(d.meta.nomorPublikasi).toBe('99990.25001');
});

test('pratinjau menampilkan halaman PDF per bentang', async () => {
  await expect(admin.locator('.isi-pratinjau canvas').first()).toBeVisible({ timeout: 30_000 });
  expect(await admin.locator('.isi-pratinjau canvas').count()).toBeGreaterThan(10);
  await expect(admin.locator('.label-bentang').first()).toHaveText('Kover depan');
});

test('bab: narasi, tabel dari tempelan Excel, dan pembatas', async () => {
  await admin.getByRole('link', { name: /^1\. Pendahuluan/ }).click();
  babId = /bab\/([0-9a-z]+)/.exec(admin.url())![1]!;
  const narasi = admin.getByRole('textbox', { name: 'Narasi' });
  await expect(narasi).toHaveAttribute('contenteditable', 'true');

  await narasi.click();
  await admin.keyboard.press('Control+A');
  await admin.keyboard.type('Bab ini menjelaskan latar belakang publikasi.');
  await admin.keyboard.press('Enter');
  await admin.getByRole('button', { name: 'Subjudul tingkat 1 (1.1)' }).click();
  await admin.keyboard.type('Latar Belakang');

  await admin.getByRole('button', { name: 'Sisipkan blok di sini' }).last().click();
  await admin.getByRole('menuitem', { name: 'Tabel' }).click();
  const tabel = admin.locator('.editor-tabel');
  await tabel.getByLabel(/^Judul tabel/).fill('Jumlah Penduduk Menurut Kecamatan di Kabupaten Contoh (jiwa), 2024');
  await tabel.locator('.editor-kepala input').nth(0).fill('Kecamatan');
  await tabel.locator('.editor-kepala input').nth(1).fill('Laki-laki');
  await tabel.locator('.editor-kepala input').nth(2).fill('Perempuan');

  // Tempelan dari Excel (format Indonesia) di sel uraian baris pertama.
  await tabel.locator('input[data-r="0"][data-c="-1"]').focus();
  await admin.evaluate(() => {
    const dt = new DataTransfer();
    dt.setData('text/plain', 'Sukamaju\t7.649\t7.591\nMekarsari\t6.554\t6.333,5\nJumlah\t14.203\t-\n');
    document.activeElement!.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true }));
  });
  await expect(tabel.locator('tbody tr')).toHaveCount(3);
  await tabel.locator('tbody tr').nth(2).getByRole('button', { name: 'Tebal' }).click();
  await tabel.getByLabel(/^Sumber/).fill('Badan Pusat Statistik Kabupaten Contoh, Proyeksi Penduduk');

  // Pembatas bab: unggah SVG lewat dialog.
  await admin.getByRole('button', { name: 'Pilih pembatas' }).click();
  const dialog = admin.getByRole('dialog', { name: 'Pilih atau unggah berkas' });
  await dialog.locator('input[type=file]').setInputFiles(path.join(ROOT, 'examples/contoh/aset/pembatas-1.svg'));
  await expect(dialog.getByText('terunggah')).toBeVisible();
  await dialog.getByRole('button', { name: 'Gunakan berkas ini' }).click();
  await expect(dialog).toBeHidden();

  await tersimpan(admin);
  const bab = (await dataProyek(admin)).bab.find((b: any) => b.id === babId);
  expect(bab.pembatas).toMatch(/^aset\/[0-9a-f-]+\.svg$/);
  expect(bab.blok.slice(0, 2)).toEqual([
    { tipe: 'paragraf', teks: 'Bab ini menjelaskan latar belakang publikasi.' },
    { tipe: 'subjudul', tingkat: 1, teks: 'Latar Belakang' },
  ]);
  const t = bab.blok.find((b: any) => b.tipe === 'tabel');
  expect(t.kepala).toEqual([[{ teks: 'Laki-laki' }, { teks: 'Perempuan' }]]);
  expect(t.judulStub).toBe('Kecamatan');
  expect(t.baris).toEqual([
    { stub: 'Sukamaju', nilai: [7649, 7591] },
    { stub: 'Mekarsari', nilai: [6554, 6333.5] },
    { stub: 'Jumlah', nilai: [14203, '–'], tebal: true },
  ]);
});

test('grafik dari data: tempel dari Excel, pilih jenis, tersimpan', async () => {
  await admin.getByRole('button', { name: 'Sisipkan blok di sini' }).last().click();
  await admin.getByRole('menuitem', { name: 'Grafik dari data' }).click();
  const kartu = admin.locator('.kartu-blok').filter({ hasText: 'Grafik' }).last();
  await kartu.getByLabel(/^Judul grafik/).fill('Tingkat Pengangguran Terbuka di Kabupaten Contoh (persen), 2022–2024');
  await kartu.getByLabel('Jenis grafik').selectOption('garis');
  await kartu.getByLabel(/^Satuan/).fill('persen');
  await kartu.getByRole('button', { name: 'Tempel data dari Excel' }).click();
  const d = admin.getByRole('dialog', { name: 'Tempel data grafik' });
  await d.getByLabel('Data grafik').fill('Tahun\tLaki-laki\tPerempuan\n2022\t5,83\t4,63\n2023\t5,31\t4,42\n2024\t5,12\t4,11');
  await expect(d.getByText('3 kategori, 2 seri terbaca.')).toBeVisible();
  await d.getByRole('button', { name: 'Ganti data grafik' }).click();
  await tersimpan(admin);
  await kartu.screenshot({ path: test.info().outputPath('kartu-grafik.png') });
  const g = (await dataProyek(admin)).bab.find((b: any) => b.id === babId).blok.find((b: any) => b.tipe === 'grafik');
  expect(g).toMatchObject({
    jenis: 'garis', satuan: 'persen', kategori: ['2022', '2023', '2024'],
    seri: [{ nama: 'Laki-laki', nilai: [5.83, 5.31, 5.12] }, { nama: 'Perempuan', nilai: [4.63, 4.42, 4.11] }],
  });
});

test('rumus: galat tampil saat mengetik, rumus sah tersimpan', async () => {
  await admin.getByRole('button', { name: 'Sisipkan blok di sini' }).last().click();
  await admin.getByRole('menuitem', { name: 'Rumus' }).click();
  const kartu = admin.locator('.kartu-blok').filter({ has: admin.locator('.editor-rumus') }).last();
  const kolom = kartu.getByLabel('Rumus', { exact: true });
  await kolom.fill('AM = JPKK / (Jumlah Penduduk');
  await expect(kartu.getByRole('status')).toContainText('belum ditutup');
  await kolom.fill('AM = JPKK / (Jumlah Penduduk) × 100');
  await expect(kartu.getByRole('status')).toContainText('dapat dibaca');
  await tersimpan(admin);
  await expect.poll(async () => (await dataProyek(admin)).bab.find((b: any) => b.id === babId).blok.find((b: any) => b.tipe === 'rumus')?.rumus)
    .toBe('AM = JPKK / (Jumlah Penduduk) × 100');
});

test('isi balik pembatas dapat disunting dan tersimpan', async () => {
  const bagian = admin.locator('details.balik-pembatas');
  await bagian.locator('summary').click();
  const narasi = bagian.getByRole('textbox', { name: 'Narasi' });
  await narasi.click();
  await admin.keyboard.type('Ringkasan bab di balik pembatas.');
  await tersimpan(admin);
  const bab = (await dataProyek(admin)).bab.find((b: any) => b.id === babId);
  expect(bab.balikPembatas).toEqual([{ tipe: 'paragraf', teks: 'Ringkasan bab di balik pembatas.' }]);
});

test('judul tanpa nomor (mis. Ulasan) disimpan sebagai subjudul bernomor: false', async () => {
  await admin.goto(`/#/proyek/${proyekId}/bab/${babId}`);
  // Muat ulang penuh: tunggu sampai tenang (Vite dapat memuat ulang modul pada muatan pertama).
  await admin.waitForLoadState('networkidle');
  const wadah = admin.locator('.teks-kaya').filter({ hasText: 'Bab ini menjelaskan latar belakang' });
  const narasi = wadah.getByRole('textbox', { name: 'Narasi' });
  await expect(narasi).toHaveAttribute('contenteditable', 'true');
  // Baris baru di akhir narasi, jadikan judul tanpa nomor.
  await narasi.focus();
  await expect(narasi).toBeFocused();
  await admin.keyboard.press('Control+End');
  await admin.keyboard.press('Enter');
  await wadah.getByRole('button', { name: /Judul tanpa nomor/ }).click();
  await admin.keyboard.type('Ulasan');
  await expect(wadah.locator('h5')).toHaveText('Ulasan');
  // Simpan otomatis berjeda: tunggu sampai data server memuat judulnya.
  await expect.poll(async () => (await dataProyek(admin)).bab.find((b: any) => b.id === babId).blok
    .find((b: any) => b.tipe === 'subjudul' && b.teks === 'Ulasan'), { timeout: 10_000 })
    .toEqual({ tipe: 'subjudul', tingkat: 1, teks: 'Ulasan', bernomor: false });
  await tersimpan(admin);
});

test('kover: unduh panduan kover; barcode menunggu ISSN/ISBN', async () => {
  await admin.goto(`/#/proyek/${proyekId}/kover`);
  await expect(admin.getByRole('button', { name: 'Unduh barcode (SVG)' })).toBeDisabled();
  const [unduhan] = await Promise.all([
    admin.waitForEvent('download'),
    admin.getByRole('button', { name: 'Unduh panduan kover (PDF)' }).click(),
  ]);
  expect(unduhan.suggestedFilename()).toMatch(/^Panduan kover - .*\.pdf$/);
  expect(fs.readFileSync((await unduhan.path())!).subarray(0, 5).toString()).toBe('%PDF-');
});

test('bagian tambahan: Statistik Kunci sebelum bab 1, tersimpan', async () => {
  await admin.getByRole('link', { name: 'Bagian tambahan' }).click();
  await expect(admin.getByText('Belum ada bagian tambahan')).toBeVisible();
  await admin.getByRole('button', { name: '+ Statistik Kunci' }).click();
  const kartu = admin.locator('.kartu').filter({ hasText: 'Statistik Kunci' });
  await expect(kartu.getByLabel('Letak')).toHaveValue('sebelum-bab');
  const narasi = kartu.getByRole('textbox', { name: 'Narasi' });
  await narasi.click();
  await admin.keyboard.type('Ringkasan indikator utama Kabupaten Ketapang.');
  await expect(admin.getByRole('button', { name: '+ Statistik Kunci' })).toHaveCount(0);
  await tersimpan(admin);
  const t = (await dataProyek(admin)).bagianTambahan;
  expect(t).toHaveLength(1);
  expect(t[0]).toMatchObject({ judul: 'Statistik Kunci', posisi: 'sebelum-bab', blok: [{ tipe: 'paragraf', teks: 'Ringkasan indikator utama Kabupaten Ketapang.' }] });
});

test('kata pengantar: tanda tangan pindaian diunggah ke slotnya', async () => {
  await admin.getByRole('link', { name: 'Kata pengantar' }).click();
  const slot = admin.locator('.slot-berkas').filter({ hasText: 'Tanda tangan (opsional)' }).first();
  await expect(slot.getByText('Ruang tanda tangan dibiarkan kosong')).toBeVisible();
  await slot.getByRole('button', { name: 'Unggah atau pilih' }).click();
  const dialog = admin.getByRole('dialog', { name: 'Pilih atau unggah berkas' });
  await dialog.locator('input[type=file]').setInputFiles({ name: 'ttd.svg', mimeType: 'image/svg+xml',
    buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="200" height="80"><path d="M5 60 C40 0 80 80 195 20" stroke="#000" fill="none"/></svg>') });
  await expect(dialog.getByText(/izin pejabat/).first()).toBeVisible();
  await dialog.getByRole('button', { name: 'Gunakan berkas ini' }).click();
  await expect(dialog).toBeHidden();
  await tersimpan(admin);
  expect((await dataProyek(admin)).kataPengantar.tandaTangan).toMatch(/^aset\/[0-9a-f-]+\.svg$/);
});

test('daftar singkatan: tempel dua kolom, tersimpan saat kolom ditinggalkan', async () => {
  const kolom = admin.getByLabel('Daftar singkatan');
  await kolom.fill('BPS: Badan Pusat Statistik\nTPT\tTingkat Pengangguran Terbuka\ntanpa pemisah');
  await expect(admin.getByText(/1 baris tanpa titik dua/)).toBeVisible();
  await kolom.blur();
  await tersimpan(admin);
  expect((await dataProyek(admin)).singkatan).toEqual([
    { singkatan: 'BPS', kepanjangan: 'Badan Pusat Statistik' },
    { singkatan: 'TPT', kepanjangan: 'Tingkat Pengangguran Terbuka' },
  ]);
});

test('admin membuat akun penulis dan menambahkannya sebagai anggota', async () => {
  await admin.goto('/');
  await admin.getByRole('button', { name: 'Kelola pengguna' }).click();
  const d = admin.getByRole('dialog', { name: 'Kelola pengguna' });
  await d.getByLabel('Nama').fill(PENULIS.nama);
  await d.getByLabel('Surel').fill(PENULIS.surel);
  await d.getByLabel(/^Kata sandi awal/).fill(PENULIS.sandi);
  await d.getByRole('button', { name: 'Buat akun' }).click();
  await expect(d.getByText(`Akun ${PENULIS.surel} dibuat`)).toBeVisible();
  await d.getByRole('button', { name: 'Tutup' }).click();

  await admin.goto(`/#/proyek/${proyekId}/anggota`);
  await admin.getByLabel('Tambah anggota').fill('Penulis');
  await admin.getByRole('button', { name: 'Tambahkan sebagai penulis' }).click();
  await expect(admin.getByRole('cell', { name: PENULIS.nama })).toBeVisible();
  await expect(admin.getByRole('combobox', { name: `Peran ${PENULIS.nama}` })).toHaveValue('penulis');
});

test('admin mereset kata sandi penulis lewat Kelola pengguna', async () => {
  await admin.goto('/');
  await admin.getByRole('button', { name: 'Kelola pengguna' }).click();
  const d = admin.getByRole('dialog', { name: 'Kelola pengguna' });
  await d.getByRole('row', { name: new RegExp(PENULIS.nama) }).getByRole('button', { name: 'Reset sandi' }).click();
  const r = admin.getByRole('dialog', { name: `Reset kata sandi: ${PENULIS.nama}` });
  const sementara = await r.getByLabel('Kata sandi sementara').inputValue();
  expect(sementara).toMatch(/^[A-Za-z0-9]{14}$/);
  await r.getByRole('button', { name: 'Reset kata sandi' }).click();
  await expect(d.getByText(`Kata sandi ${PENULIS.nama} direset`)).toBeVisible();
  PENULIS.sandi = sementara; // penulis masuk dengan sandi sementara pada uji berikutnya
  await d.getByRole('button', { name: 'Tutup' }).first().click();
});

test('peran penulis: formulir hanya-baca; bab yang dikunci tidak bisa disunting orang lain', async ({ browser }) => {
  const penulis = await masuk(browser, PENULIS);
  await penulis.goto(`/#/proyek/${proyekId}/info`);
  await expect(penulis.getByLabel(/^Judul inti/)).toBeDisabled();
  await expect(penulis.getByText('Peran: penulis')).toBeVisible();

  // Penulis membuka bab lebih dulu dan memegang kuncinya.
  await penulis.goto(`/#/proyek/${proyekId}/bab/${babId}`);
  // Narasi isi bab (bukan balik pembatas).
  const narasiPenulis = penulis.locator('.editor-bab > .sunting-blok').getByRole('textbox', { name: 'Narasi' }).first();
  await expect(narasiPenulis).toHaveAttribute('contenteditable', 'true');

  // Admin membuka bab yang sama: hanya-baca, dengan opsi ambil alih.
  await admin.goto(`/#/proyek/${proyekId}/bab/${babId}`);
  await expect(admin.getByText(/Bab sedang disunting oleh Penulis Uji/)).toBeVisible();
  await expect(admin.getByRole('button', { name: 'Ambil alih' })).toBeVisible();
  await expect(admin.getByRole('textbox', { name: 'Narasi' }).first()).toHaveAttribute('contenteditable', 'false');

  // Suntingan penulis tersimpan.
  await narasiPenulis.click();
  await penulis.keyboard.press('Control+End');
  await penulis.keyboard.press('Enter');
  await penulis.keyboard.type('Paragraf dari penulis.');
  await tersimpan(penulis);
  const bab = (await dataProyek(penulis)).bab.find((b: any) => b.id === babId);
  expect(bab.blok.some((b: any) => b.tipe === 'paragraf' && b.teks === 'Paragraf dari penulis.')).toBe(true);
  await penulis.context().close();
});

test('konflik per bagian: suntingan kedua atas bagian yang sama diperingatkan', async ({ browser }) => {
  await admin.goto(`/#/proyek/${proyekId}/info`);
  await expect(admin.getByLabel(/^Anak judul/)).toBeEnabled();
  const lain = await masuk(browser, ADMIN);
  await lain.goto(`/#/proyek/${proyekId}/info`);
  await expect(lain.getByLabel(/^Anak judul/)).toBeEnabled();

  await admin.getByLabel(/^Anak judul/).fill('Dari tab pertama');
  await tersimpan(admin);

  await lain.getByLabel(/^Anak judul/).fill('Dari tab kedua');
  await expect(lain.locator('.pemberitahuan')).toContainText('sudah diubah orang lain');
  await lain.getByRole('button', { name: /Muat versi terbaru/ }).click();
  await expect(lain.getByLabel(/^Anak judul/)).toHaveValue('Dari tab pertama');
  await expect(lain.locator('.pemberitahuan')).toBeHidden();
  expect((await dataProyek(lain)).meta.anakJudul).toBe('Dari tab pertama');
  await lain.context().close();
});

test('ekspor PDF final: temuan wajib ditampilkan, lalu tetap bisa diekspor', async () => {
  await admin.getByRole('button', { name: 'Ekspor PDF final' }).click();
  const d = admin.getByRole('dialog', { name: 'Ada temuan pedoman' });
  await expect(d.getByText('Kover depan belum diunggah')).toBeVisible();
  const [unduhan] = await Promise.all([
    admin.waitForEvent('download'),
    d.getByRole('button', { name: 'Tetap ekspor PDF final' }).click(),
  ]);
  expect(unduhan.suggestedFilename()).toBe('Statistik Daerah Kabupaten Ketapang 2025.pdf');
  const isi = fs.readFileSync((await unduhan.path())!);
  expect(isi.subarray(0, 5).toString()).toBe('%PDF-');
  await expect(d).toBeHidden();
});

test('duplikasi: edisi tahun berikutnya dengan aset dan tanpa angka', async () => {
  await admin.goto('/');
  await admin.getByRole('button', { name: 'Duplikasi Statistik Daerah Kabupaten Ketapang 2025' }).click();
  const d = admin.getByRole('dialog', { name: 'Duplikasi publikasi' });
  await d.getByRole('button', { name: 'Edisi tahun berikutnya (+1)' }).click();
  await expect(d.getByLabel('Judul lengkap')).toHaveValue('Statistik Daerah Kabupaten Ketapang 2026');
  await expect(d.getByLabel('Tahun terbit')).toHaveValue('2026');
  await d.getByRole('button', { name: 'Duplikasi', exact: true }).click();
  await expect(admin.locator('.judul-bilah')).toHaveText('Statistik Daerah Kabupaten Ketapang 2026');
  const salinan = /proyek\/([0-9a-f-]+)/.exec(admin.url())![1]!;
  expect(salinan).not.toBe(proyekId);
  const data = (await (await admin.request.get(`/api/proyek/${salinan}`)).json()).data;
  const tabel = data.bab.flatMap((b: any) => b.blok).find((b: any) => b.tipe === 'tabel');
  expect(tabel.baris.every((r: any) => r.nilai.every((v: any) => v === null))).toBe(true);
  expect(data.bab.find((b: any) => b.pembatas)).toBeTruthy();
  await admin.goto('/');
  await expect(admin.getByRole('link', { name: /Statistik Daerah Kabupaten Ketapang 2026/ })).toBeVisible();
  await expect(admin.getByRole('link', { name: /Statistik Daerah Kabupaten Ketapang 2025/ })).toBeVisible();
});
