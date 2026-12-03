// Uji end-to-end API dengan PGlite dalam memori dan perender Typst sungguhan.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AntreanRender } from '@publikasi-bps/render/antrean';
import { bukaDb, type Db } from '../src/db.ts';
import { buatAplikasi } from '../src/app.ts';
import { KANTOR_KETAPANG } from '@publikasi-bps/model';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const SANDI = 'sandi-rahasia-123';

let db: Db;
let perender: AntreanRender;
let dataDir: string;
let app: ReturnType<typeof buatAplikasi>;

/** Klien sederhana yang menyimpan cookie sesi. */
class Klien {
  cookie = '';
  async minta(metode: string, jalur: string, badan?: unknown, header: Record<string, string> = {}) {
    const init: RequestInit = { method: metode, headers: { ...header, ...(this.cookie ? { cookie: this.cookie } : {}) } };
    if (badan instanceof FormData) init.body = badan;
    else if (badan !== undefined) {
      init.body = JSON.stringify(badan);
      (init.headers as Record<string, string>)['content-type'] = 'application/json';
    }
    const res = await app.request(jalur, init);
    for (const c of res.headers.getSetCookie()) {
      const [kv] = c.split(';');
      if (kv!.startsWith('sesi=')) this.cookie = kv!.endsWith('=') ? '' : kv!;
    }
    const jenis = res.headers.get('content-type') ?? '';
    const isi = jenis.includes('json') ? await res.json() : Buffer.from(await res.arrayBuffer());
    return { status: res.status, isi: isi as any, header: res.headers };
  }
  get = (j: string) => this.minta('GET', j);
  post = (j: string, b?: unknown) => this.minta('POST', j, b ?? {});
  put = (j: string, b: unknown) => this.minta('PUT', j, b);
  patch = (j: string, b: unknown) => this.minta('PATCH', j, b);
  del = (j: string) => this.minta('DELETE', j);
}

const admin = new Klien(), penyunting = new Klien(), penulis = new Klien(), luar = new Klien();
const ids: Record<string, string> = {};
let proyekId = '';
let versi = 1;

const unggah = (k: Klien, nama: string, isi: Buffer | string, penggunaan = 'gambar') => {
  const fd = new FormData();
  fd.set('berkas', new File([typeof isi === 'string' ? isi : new Uint8Array(isi)], nama));
  fd.set('penggunaan', penggunaan);
  return k.minta('POST', `/api/proyek/${proyekId}/aset`, fd);
};

before(async () => {
  db = await bukaDb();
  perender = new AntreanRender();
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'api-bps-'));
  app = buatAplikasi({ db, dataDir, kantor: KANTOR_KETAPANG, perender, produksi: false, pendaftaranTerbuka: false, percayaiProxy: false });
});
after(async () => {
  await perender.tutup();
  await db.tutup();
  fs.rmSync(dataDir, { recursive: true, force: true });
});

describe('autentikasi dan akun', () => {
  test('pengguna pertama mendaftar dan menjadi admin', async () => {
    const r = await admin.post('/api/auth/daftar', { surel: 'Admin@Contoh.id', nama: 'Admin', sandi: SANDI });
    assert.equal(r.status, 201);
    assert.equal(r.isi.pengguna.admin, true);
    assert.equal(r.isi.pengguna.surel, 'admin@contoh.id');
    assert.ok(admin.cookie);
    assert.equal((await admin.get('/api/auth/saya')).isi.pengguna.nama, 'Admin');
  });

  test('pendaftaran berikutnya ditutup', async () => {
    const r = await luar.post('/api/auth/daftar', { surel: 'x@contoh.id', nama: 'X', sandi: SANDI });
    assert.equal(r.status, 403);
  });

  test('admin membuat akun; kata sandi lemah ditolak', async () => {
    assert.equal((await admin.post('/api/pengguna', { surel: 'lemah@contoh.id', nama: 'L', sandi: 'pendek' })).status, 422);
    for (const [k, surel] of [['penyunting', 'sunting@contoh.id'], ['penulis', 'tulis@contoh.id'], ['luar', 'luar@contoh.id']]) {
      const r = await admin.post('/api/pengguna', { surel, nama: k, sandi: SANDI });
      assert.equal(r.status, 201, JSON.stringify(r.isi));
      ids[k!] = r.isi.pengguna.id;
    }
    assert.equal((await admin.post('/api/pengguna', { surel: 'tulis@contoh.id', nama: 'dup', sandi: SANDI })).status, 409);
  });

  test('masuk: sandi salah 401, benar 200; tanpa sesi 401', async () => {
    assert.equal((await penulis.post('/api/auth/masuk', { surel: 'tulis@contoh.id', sandi: 'salah-salah-salah' })).status, 401);
    assert.equal((await penulis.get('/api/auth/saya')).status, 401);
    for (const [k, s] of [[penyunting, 'sunting@contoh.id'], [penulis, 'tulis@contoh.id'], [luar, 'luar@contoh.id']] as const) {
      assert.equal((await k.post('/api/auth/masuk', { surel: s, sandi: SANDI })).status, 200);
    }
  });

  test('admin mereset kata sandi: sesi lama berakhir, sandi baru berlaku', async () => {
    const korban = new Klien();
    await korban.post('/api/auth/masuk', { surel: 'luar@contoh.id', sandi: SANDI });
    assert.equal((await korban.get('/api/auth/saya')).status, 200);
    assert.equal((await penulis.post(`/api/pengguna/${ids.luar}/reset-sandi`, { sandiBaru: 'sandi-sementara-1' })).status, 403);
    assert.equal((await admin.post(`/api/pengguna/${ids.luar}/reset-sandi`, { sandiBaru: 'pendek' })).status, 422);
    assert.equal((await admin.post(`/api/pengguna/bukan-uuid/reset-sandi`, { sandiBaru: 'sandi-sementara-1' })).status, 404);
    assert.equal((await admin.post(`/api/pengguna/${ids.luar}/reset-sandi`, { sandiBaru: 'sandi-sementara-1' })).status, 200);
    assert.equal((await korban.get('/api/auth/saya')).status, 401);
    assert.equal((await korban.post('/api/auth/masuk', { surel: 'luar@contoh.id', sandi: SANDI })).status, 401);
    assert.equal((await korban.post('/api/auth/masuk', { surel: 'luar@contoh.id', sandi: 'sandi-sementara-1' })).status, 200);
    // Kembalikan agar uji berikutnya tetap memakai SANDI.
    assert.equal((await korban.post('/api/auth/ganti-sandi', { sandiLama: 'sandi-sementara-1', sandiBaru: SANDI })).status, 200);
  });

  test('daftar pengguna: admin melihat akun nonaktif, pengguna biasa tidak', async () => {
    assert.equal((await admin.patch(`/api/pengguna/${ids.luar}`, { aktif: false })).status, 200);
    const semua = (await admin.get('/api/pengguna?semua=1')).isi.pengguna;
    assert.equal(semua.find((p: any) => p.id === ids.luar).aktif, false);
    const biasa = (await penulis.get('/api/pengguna?semua=1')).isi.pengguna;
    assert.ok(!biasa.some((p: any) => p.id === ids.luar));
    assert.ok(biasa.every((p: any) => !('aktif' in p)));
    assert.equal((await new Klien().post('/api/auth/masuk', { surel: 'luar@contoh.id', sandi: SANDI })).status, 401);
    assert.equal((await admin.patch(`/api/pengguna/${ids.luar}`, { aktif: true })).status, 200);
    assert.equal((await luar.post('/api/auth/masuk', { surel: 'luar@contoh.id', sandi: SANDI })).status, 200);
  });

  test('non-admin tidak bisa membuat akun', async () => {
    assert.equal((await penulis.post('/api/pengguna', { surel: 'y@contoh.id', nama: 'Y', sandi: SANDI })).status, 403);
  });

  test('permintaan pengubah dari origin lain ditolak', async () => {
    const r = await admin.minta('POST', '/api/proyek', {}, { origin: 'https://jahat.example' });
    assert.equal(r.status, 403);
  });
});

describe('proyek, peran, dan konflik', () => {
  test('membuat proyek', async () => {
    const r = await admin.post('/api/proyek', {
      judul: 'Statistik Daerah', wilayah: 'Kabupaten Contoh', tahunJudul: '2025', tahunTerbit: 2025,
      penerbit: 'Badan Pusat Statistik Kabupaten Contoh', kotaPenerbit: 'Contoh',
    });
    assert.equal(r.status, 201, JSON.stringify(r.isi));
    proyekId = r.isi.id;
    assert.equal(r.isi.data.bab.length, 1);
    const daftar = await admin.get('/api/proyek');
    assert.equal(daftar.isi.proyek[0].judul, 'Statistik Daerah Kabupaten Contoh 2025');
    assert.equal(daftar.isi.proyek[0].peran, 'pemilik');
  });

  test('bukan anggota mendapat 404', async () => {
    assert.equal((await luar.get(`/api/proyek/${proyekId}`)).status, 404);
    assert.equal((await luar.get('/api/proyek/bukan-uuid')).status, 404);
  });

  test('pemilik menambah anggota', async () => {
    assert.equal((await admin.put(`/api/proyek/${proyekId}/anggota/${ids.penyunting}`, { peran: 'penyunting' })).status, 200);
    assert.equal((await admin.put(`/api/proyek/${proyekId}/anggota/${ids.penulis}`, { peran: 'penulis' })).status, 200);
    assert.equal((await penyunting.put(`/api/proyek/${proyekId}/anggota/${ids.luar}`, { peran: 'pembaca' })).status, 403);
    const a = await penulis.get(`/api/proyek/${proyekId}/anggota`);
    assert.equal(a.isi.anggota.length, 3);
  });

  test('pemilik terakhir tidak bisa dihapus', async () => {
    const r = await admin.del(`/api/proyek/${proyekId}/anggota/${(await admin.get('/api/auth/saya')).isi.pengguna.id}`);
    assert.equal(r.status, 422);
  });

  test('penulis tidak boleh mengubah metadata', async () => {
    const p = await penulis.get(`/api/proyek/${proyekId}`);
    const r = await penulis.patch(`/api/proyek/${proyekId}`, { versiDasar: p.isi.versi, ubah: { penjelasanUmum: false } });
    assert.equal(r.status, 403);
  });

  test('konflik dideteksi per bagian', async () => {
    const p = (await penyunting.get(`/api/proyek/${proyekId}`)).isi;
    const meta = { ...p.data.meta, katalog: '1101002.9999', nomorPublikasi: '99990.25001' };
    const a = await penyunting.patch(`/api/proyek/${proyekId}`, { versiDasar: p.versi, ubah: { meta } });
    assert.equal(a.status, 200, JSON.stringify(a.isi));
    // Suntingan lain atas meta dari versi lama → konflik.
    const b = await admin.patch(`/api/proyek/${proyekId}`, { versiDasar: p.versi, ubah: { meta: { ...meta, issn: '0000-0000' } } });
    assert.equal(b.status, 409);
    assert.deepEqual(b.isi.bagian, ['meta']);
    // Bagian berbeda dari versi lama → tetap boleh.
    const c = await admin.patch(`/api/proyek/${proyekId}`, { versiDasar: p.versi, ubah: { tim: [{ peran: 'Pengarah', nama: ['Nama Kepala'] }] } });
    assert.equal(c.status, 200);
    versi = c.isi.versi;
  });

  test('konten tidak valid ditolak dengan rincian', async () => {
    const r = await admin.patch(`/api/proyek/${proyekId}`, { versiDasar: versi, ubah: { gaya: { ukuranTeksPt: 20 } } });
    assert.equal(r.status, 422);
    assert.ok(r.isi.masalah.length > 0);
  });
});

describe('bab dan kunci', () => {
  let babId = '';
  test('penyunting menambah bab', async () => {
    const r = await penyunting.post(`/api/proyek/${proyekId}/bab`, { versiDasar: versi, judul: 'Kependudukan' });
    assert.equal(r.status, 201);
    babId = r.isi.babId;
    versi = r.isi.versi;
  });

  test('menyimpan bab wajib memegang kunci', async () => {
    const bab = { judul: 'Kependudukan', blok: [{ tipe: 'paragraf', teks: 'Isi bab.' }] };
    assert.equal((await penulis.put(`/api/proyek/${proyekId}/bab/${babId}`, { versiDasar: versi, bab })).status, 428);
    const k = await penulis.post(`/api/proyek/${proyekId}/bab/${babId}/kunci`);
    assert.equal(k.status, 200);
    // Orang lain tidak bisa mengunci atau menyimpan.
    const k2 = await admin.post(`/api/proyek/${proyekId}/bab/${babId}/kunci`);
    assert.equal(k2.status, 423);
    assert.equal(k2.isi.oleh, 'penulis');
    assert.equal((await admin.put(`/api/proyek/${proyekId}/bab/${babId}`, { versiDasar: versi, bab })).status, 423);
    const s = await penulis.put(`/api/proyek/${proyekId}/bab/${babId}`, { versiDasar: versi, bab });
    assert.equal(s.status, 200, JSON.stringify(s.isi));
    versi = s.isi.versi;
    const p = await penulis.get(`/api/proyek/${proyekId}`);
    assert.equal(p.isi.kunci[0].babId, babId);
    assert.equal(p.isi.data.bab[1].blok[0].teks, 'Isi bab.');
  });

  test('penyunting dapat mengambil alih kunci; penulis tidak bisa memaksa', async () => {
    const lain = (await penyunting.get(`/api/proyek/${proyekId}`)).isi.data.bab[0].id;
    await admin.post(`/api/proyek/${proyekId}/bab/${lain}/kunci`);
    assert.equal((await penulis.post(`/api/proyek/${proyekId}/bab/${lain}/kunci?paksa=1`)).status, 403);
    assert.equal((await penyunting.post(`/api/proyek/${proyekId}/bab/${lain}/kunci?paksa=1`)).status, 200);
    await penyunting.del(`/api/proyek/${proyekId}/bab/${lain}/kunci`);
  });

  test('urutan bab dapat diubah', async () => {
    const p = (await penyunting.get(`/api/proyek/${proyekId}`)).isi;
    const urutan = p.data.bab.map((b: any) => b.id).reverse();
    const r = await penyunting.put(`/api/proyek/${proyekId}/urutan-bab`, { versiDasar: p.versi, urutan });
    assert.equal(r.status, 200);
    versi = r.isi.versi;
    assert.equal((await penyunting.put(`/api/proyek/${proyekId}/urutan-bab`, { versiDasar: versi, urutan: urutan.slice(1) })).status, 422);
    ids.bab = urutan[0];
  });
});

describe('aset', () => {
  let pembatas = '';
  test('menerima SVG/PNG/PDF dan menolak jenis lain atau SVG aktif', async () => {
    const svg = fs.readFileSync(path.join(ROOT, 'examples/contoh/aset/pembatas-1.svg'));
    const r = await unggah(penulis, 'pembatas.svg', svg, 'pembatas');
    assert.equal(r.status, 201, JSON.stringify(r.isi));
    pembatas = r.isi.aset.jalur;
    assert.match(pembatas, /^aset\/[0-9a-f-]+\.svg$/);
    assert.ok(!r.isi.pemeriksaan.some((c: any) => c.tingkat === 'wajib'), JSON.stringify(r.isi.pemeriksaan));

    // PDF minimal satu halaman A4.
    const pdfA4 = '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n' +
      '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n';
    const pdf = await unggah(penulis, 'kover.pdf', pdfA4, 'kover-depan');
    assert.equal(pdf.status, 201);
    assert.equal(pdf.isi.aset.jenis, 'application/pdf');

    assert.equal((await unggah(penulis, 'a.txt', 'halo')).status, 415);
    assert.equal((await unggah(penulis, 'x.svg', '<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"/>')).status, 422);
    const daftar = await penulis.get(`/api/proyek/${proyekId}/aset`);
    assert.equal(daftar.isi.aset.length, 2);
  });

  test('rasio kover yang salah diperingatkan', async () => {
    const lebar = '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="100" viewBox="0 0 400 100"><rect width="400" height="100"/></svg>';
    const r = await unggah(penulis, 'lebar.svg', lebar, 'kover-depan');
    assert.equal(r.status, 201);
    assert.ok(r.isi.pemeriksaan.some((c: any) => c.tingkat === 'wajib' && c.pesan.includes('Rasio')));
  });

  test('gambar beresolusi berlebihan dapat diperkecil ke kebutuhan layar', async () => {
    const { Jimp } = await import('jimp');
    const besar = await new Jimp({ width: 3600, height: 2400, color: 0x3366ccff }).getBuffer('image/png');
    const r = await unggah(penulis, 'foto-besar.png', besar, 'gambar');
    assert.equal(r.status, 201);
    assert.ok(r.isi.pemeriksaan.some((c: any) => /melebihi kebutuhan/.test(c.pesan)), JSON.stringify(r.isi.pemeriksaan));
    const k = await penulis.post(`/api/proyek/${proyekId}/aset/${r.isi.aset.id}/perkecil`, { penggunaan: 'gambar' });
    assert.equal(k.status, 201, JSON.stringify(k.isi));
    // A4: bidang teks ±16 cm pada 220 ppi → 1.381 px.
    assert.equal(k.isi.aset.lebar, Math.ceil(((21 * 0.76) / 2.54) * 220));
    assert.equal(k.isi.aset.tinggi, Math.round((k.isi.aset.lebar * 2400) / 3600));
    assert.match(k.isi.aset.namaAsli, /diperkecil/);
    // Sudah sesuai → ditolak; SVG tidak bisa diperkecil.
    assert.equal((await penulis.post(`/api/proyek/${proyekId}/aset/${k.isi.aset.id}/perkecil`, { penggunaan: 'gambar' })).status, 422);
  });

  test('berkas disajikan dengan header aman', async () => {
    const id = pembatas.slice(5, -4);
    const r = await penulis.get(`/api/proyek/${proyekId}/aset/${id}/berkas`);
    assert.equal(r.status, 200);
    assert.equal(r.header.get('content-type'), 'image/svg+xml');
    assert.match(r.header.get('content-security-policy')!, /sandbox/);
    assert.equal((await luar.get(`/api/proyek/${proyekId}/aset/${id}/berkas`)).status, 404);
  });

  test('bab merujuk aset; rujukan ke aset yang tidak ada ditolak; aset terpakai tidak bisa dihapus', async () => {
    await penulis.post(`/api/proyek/${proyekId}/bab/${ids.bab}/kunci`);
    const p = (await penulis.get(`/api/proyek/${proyekId}`)).isi;
    const bab = p.data.bab.find((b: any) => b.id === ids.bab);
    const salah = await penulis.put(`/api/proyek/${proyekId}/bab/${ids.bab}`, { versiDasar: p.versi, bab: { ...bab, pembatas: 'aset/tidak-ada.svg' } });
    assert.equal(salah.status, 422);
    const benar = await penulis.put(`/api/proyek/${proyekId}/bab/${ids.bab}`, { versiDasar: p.versi, bab: { ...bab, pembatas } });
    assert.equal(benar.status, 200, JSON.stringify(benar.isi));
    versi = benar.isi.versi;
    assert.equal((await penulis.del(`/api/proyek/${proyekId}/aset/${pembatas.slice(5, -4)}`)).status, 409);
  });
});

describe('ekspor PDF', () => {
  test('draf selalu bisa', async () => {
    const r = await penulis.post(`/api/proyek/${proyekId}/pdf`, { mode: 'draf' });
    assert.equal(r.status, 200, r.isi instanceof Buffer ? '' : JSON.stringify(r.isi));
    assert.equal(r.header.get('content-type'), 'application/pdf');
    assert.equal(r.isi.subarray(0, 5).toString(), '%PDF-');
  });

  test('final dengan temuan wajib meminta konfirmasi, lalu boleh lanjut', async () => {
    const a = await penulis.post(`/api/proyek/${proyekId}/pdf`, { mode: 'final' });
    assert.equal(a.status, 409);
    const kode = a.isi.temuan.map((t: any) => t.kode);
    assert.ok(kode.includes('isian-kosong') && kode.includes('kover-depan'), kode.join(','));
    const b = await penulis.post(`/api/proyek/${proyekId}/pdf`, { mode: 'final', konfirmasi: true });
    assert.equal(b.status, 200);
    assert.equal(b.header.get('x-standar-pdf'), 'ua-1');
    assert.equal(Number(b.header.get('x-ukuran-berkas')), b.isi.length);
    assert.equal(b.isi.subarray(0, 5).toString(), '%PDF-');
  });

  test('barcode SVG: 404 tanpa nomor, tersedia setelah ISSN valid diisi', async () => {
    assert.equal((await penulis.get(`/api/proyek/${proyekId}/barcode.svg`)).status, 404);
    const p = (await admin.get(`/api/proyek/${proyekId}`)).isi;
    const salah = await admin.patch(`/api/proyek/${proyekId}`, { versiDasar: p.versi, ubah: { meta: { ...p.data.meta, issn: '0317-8472' } } });
    assert.equal(salah.status, 200); // tersimpan sebagai draf…
    assert.equal((await penulis.get(`/api/proyek/${proyekId}/barcode.svg`)).status, 404); // …tetapi tidak dibuatkan barcode
    const temuan = (await penulis.get(`/api/proyek/${proyekId}/periksa`)).isi.temuan;
    assert.ok(temuan.some((t: any) => t.kode === 'format-issn' && /pemeriksa/.test(t.pesan)));
    const benar = await admin.patch(`/api/proyek/${proyekId}`, { versiDasar: salah.isi.versi, ubah: { meta: { ...p.data.meta, issn: '0317-8471' } } });
    assert.equal(benar.status, 200);
    const r = await penulis.get(`/api/proyek/${proyekId}/barcode.svg`);
    assert.equal(r.status, 200);
    assert.equal(r.header.get('content-type'), 'image/svg+xml');
    assert.match(r.isi.toString(), /ISSN 0317-8471/);
  });

  test('panduan kover PDF', async () => {
    const r = await penulis.get(`/api/proyek/${proyekId}/panduan-kover.pdf`);
    assert.equal(r.status, 200, r.isi instanceof Buffer ? '' : JSON.stringify(r.isi));
    assert.equal(r.isi.subarray(0, 5).toString(), '%PDF-');
  });

  test('blok grafik disimpan dan dirender; seri tidak sepadan diperingatkan validator', async () => {
    await penulis.post(`/api/proyek/${proyekId}/bab/${ids.bab}/kunci`);
    const p = (await penulis.get(`/api/proyek/${proyekId}`)).isi;
    const bab = p.data.bab.find((b: any) => b.id === ids.bab);
    const grafik = { tipe: 'grafik', jenis: 'garis', judul: 'Uji Grafik', kategori: ['2023', '2024'], seri: [{ nama: 'A', nilai: [1.5, 2] }, { nama: 'B', nilai: [1] }] };
    const s = await penulis.put(`/api/proyek/${proyekId}/bab/${ids.bab}`, { versiDasar: p.versi, bab: { ...bab, blok: [...bab.blok, grafik] } });
    assert.equal(s.status, 200, JSON.stringify(s.isi));
    const temuan = (await penulis.get(`/api/proyek/${proyekId}/periksa`)).isi.temuan;
    assert.ok(temuan.some((t: any) => t.kode === 'grafik-seri'));
    const pdf = await penulis.post(`/api/proyek/${proyekId}/pdf`, { mode: 'draf' });
    assert.equal(pdf.status, 200);
  });

  test('bagian tambahan, foto, dan tanda tangan pengantar disimpan dan dirender', async () => {
    const { Jimp } = await import('jimp');
    const foto = await unggah(admin, 'foto.png', await new Jimp({ width: 300, height: 400, color: 0x888888ff }).getBuffer('image/png'), 'foto');
    assert.equal(foto.status, 201, JSON.stringify(foto.isi));
    assert.ok(!foto.isi.pemeriksaan.some((c: any) => /rasio 3:4/.test(c.pesan)));
    const ttd = await unggah(admin, 'ttd.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="80"><path d="M5 60 C40 0 80 80 195 20" stroke="#000" fill="none"/></svg>', 'tanda-tangan');
    assert.equal(ttd.status, 201);
    assert.ok(ttd.isi.pemeriksaan.some((c: any) => /izin pejabat/.test(c.pesan)));

    const p = (await admin.get(`/api/proyek/${proyekId}`)).isi;
    const salah = await admin.patch(`/api/proyek/${proyekId}`, { versiDasar: p.versi, ubah: { kataPengantar: { ...p.data.kataPengantar, foto: 'aset/tidak-ada.png' } } });
    assert.equal(salah.status, 422);
    const tambahan = [
      { id: 'kontributor', judul: 'Kontributor Data', posisi: 'setelah-tim', blok: [{ tipe: 'daftar', butir: ['Dinas Kesehatan'] }] },
      { id: 'sk', judul: 'Statistik Kunci', posisi: 'sebelum-bab', blok: [{ tipe: 'paragraf', teks: 'Target RPJMD 2024 – 2029.' }] },
    ];
    const r = await admin.patch(`/api/proyek/${proyekId}`, { versiDasar: p.versi, ubah: {
      kataPengantar: { ...p.data.kataPengantar, foto: foto.isi.aset.jalur, tandaTangan: ttd.isi.aset.jalur },
      bagianTambahan: tambahan,
      gaya: { ...p.data.gaya, penomoranTabelGambar: 'per-subbab', gayaTabel: 'tegas' },
    } });
    assert.equal(r.status, 200, JSON.stringify(r.isi));
    const temuan = (await admin.get(`/api/proyek/${proyekId}/periksa`)).isi.temuan;
    assert.ok(temuan.some((t: any) => t.kode === 'rentang-tahun' && t.lokasi === 'Statistik Kunci'), JSON.stringify(temuan.map((t: any) => t.kode)));
    // Aset yang dipakai pengantar tidak bisa dihapus.
    assert.equal((await admin.del(`/api/proyek/${proyekId}/aset/${foto.isi.aset.id}`)).status, 409);
    const pdf = await admin.post(`/api/proyek/${proyekId}/pdf`, { mode: 'draf' });
    assert.equal(pdf.status, 200);
  });

  test('ekspor ditolak bila versi berbeda dari yang dilihat', async () => {
    assert.equal((await penulis.post(`/api/proyek/${proyekId}/pdf`, { mode: 'draf', versi: 1 })).status, 409);
  });
});

describe('seri dan duplikasi', () => {
  test('profil kantor dan daftar seri', async () => {
    const r = await penulis.get('/api/proyek/~/seri');
    assert.equal(r.status, 200);
    assert.equal(r.isi.kantor.kodeUnit, '61060');
    assert.ok(r.isi.seri.some((s: any) => s.id === 'dalam-angka-kecamatan'));
  });

  test('membuat publikasi dari seri Kecamatan Dalam Angka', async () => {
    const r = await penulis.post('/api/proyek', { seri: 'dalam-angka-kecamatan', tahunTerbit: 2026, kecamatan: 'Delta Pawan', kodeKecamatan: '6106071' });
    assert.equal(r.status, 201, JSON.stringify(r.isi));
    assert.equal(r.isi.data.meta.judulLengkap, 'Kecamatan Delta Pawan Dalam Angka 2026');
    assert.equal(r.isi.data.meta.katalog, '1102001.6106071');
    assert.equal(r.isi.data.meta.penerbit.surel, 'bps6106@bps.go.id');
    // Seri Dalam Angka memakai tata letak seri secara otomatis.
    assert.deepEqual({ ...r.isi.data.gaya }, { ...r.isi.data.gaya, kertas: 'A5', tataLetak: 'dalam-angka-kecamatan', penomoranTabelGambar: 'per-subbab', gayaTabel: 'dalam-angka', ornamen: 'polos' });
    assert.equal((await penulis.post('/api/proyek', { seri: 'dalam-angka-kecamatan', tahunTerbit: 2026, kodeKecamatan: '61060' })).status, 422);
    assert.equal((await penulis.post('/api/proyek', { seri: 'tidak-ada', tahunTerbit: 2026 })).status, 422);
    const shk = await penulis.post('/api/proyek', { seri: 'harga-konsumen', tahunTerbit: 2025 });
    assert.equal(shk.status, 201);
    assert.equal(shk.isi.data.meta.judulLengkap ?? `${shk.isi.data.meta.judul} ${shk.isi.data.meta.wilayah} ${shk.isi.data.meta.tahunJudul}`, 'Statistik Harga Konsumen Kabupaten Ketapang 2024');
    assert.equal(shk.isi.data.meta.katalog, '7104002.6106');
    // Statistik Daerah → majalah dua kolom B5; Statistik Kesra → laporan B5 JIS dengan bab romawi.
    const sd = await penulis.post('/api/proyek', { seri: 'statistik-daerah', tahunTerbit: 2025 });
    assert.equal(sd.status, 201, JSON.stringify(sd.isi));
    assert.deepEqual({ ...sd.isi.data.gaya }, { ...sd.isi.data.gaya, kertas: 'B5-ISO', tataLetak: 'majalah', pembatasOtomatis: true });
    const ks = await penulis.post('/api/proyek', { seri: 'statistik-kesra', tahunTerbit: 2025 });
    assert.equal(ks.status, 201, JSON.stringify(ks.isi));
    assert.deepEqual({ ...ks.isi.data.gaya }, { ...ks.isi.data.gaya, kertas: 'B5-JIS', tataLetak: 'laporan', nomorBab: 'romawi' });
    const p = (await penulis.get(`/api/proyek/${r.isi.id}/periksa`)).isi.temuan.map((t: any) => t.kode);
    assert.ok(!p.includes('kode-wilayah-katalog') && !p.includes('kode-unit'), p.join(','));
  });

  test('duplikasi: aset disalin dengan id baru, angka dikosongkan, asal tidak berubah', async () => {
    const asal = (await penulis.get(`/api/proyek/${proyekId}`)).isi;
    assert.equal((await luar.post(`/api/proyek/${proyekId}/duplikat`, {})).status, 404);
    const r = await penulis.post(`/api/proyek/${proyekId}/duplikat`, {
      kosongkanAngka: true,
      ubah: { wilayah: 'Kecamatan Delta Pawan', tahunTerbit: asal.data.meta.tahunTerbit + 1, tahunJudul: '2026', katalog: '1102001.6106071' },
    });
    assert.equal(r.status, 201, JSON.stringify(r.isi));
    assert.ok(r.isi.asetDisalin >= 1);
    const baru = (await penulis.get(`/api/proyek/${r.isi.id}`)).isi;
    assert.equal(baru.peran, 'pemilik');
    assert.equal(baru.data.meta.wilayah, 'Kecamatan Delta Pawan');
    assert.match(baru.data.meta.nomorPublikasi, /^61060\.\d{2}\[Nomor urut\]$/);
    assert.match(baru.data.kataPengantar.bulanTahun, /^\[Bulan\] /);
    // Pembatas menunjuk aset baru yang benar-benar ada di proyek salinan.
    const babAsal = asal.data.bab.find((b: any) => b.pembatas);
    const babBaru = baru.data.bab.find((b: any) => b.id === babAsal.id);
    assert.notEqual(babBaru.pembatas, babAsal.pembatas);
    const asetBaru = (await penulis.get(`/api/proyek/${r.isi.id}/aset`)).isi.aset;
    assert.ok(asetBaru.some((a: any) => a.jalur === babBaru.pembatas));
    const berkas = await penulis.get(`/api/proyek/${r.isi.id}/aset/${babBaru.pembatas.slice(5, -4)}/berkas`);
    assert.equal(berkas.status, 200);
    // Angka grafik dikosongkan; di asal tetap.
    const grafikBaru = babBaru.blok.find((b: any) => b.tipe === 'grafik');
    assert.ok(grafikBaru.seri.every((s: any) => s.nilai.every((v: any) => v === null)));
    const grafikAsal = asal.data.bab.find((b: any) => b.id === babAsal.id).blok.find((b: any) => b.tipe === 'grafik');
    assert.equal(grafikAsal.seri[0].nilai[0], 1.5);
    const rev = (await penulis.get(`/api/proyek/${r.isi.id}/revisi`)).isi.revisi;
    assert.match(rev[0].ringkasan, /^Disalin dari/);
    // Hapus salinan agar uji berikutnya tetap bersih.
    assert.equal((await penulis.del(`/api/proyek/${r.isi.id}`)).status, 200);
  });
});

describe('revisi', () => {
  test('riwayat tercatat dan dapat dipulihkan', async () => {
    const r = await admin.get(`/api/proyek/${proyekId}/revisi`);
    assert.ok(r.isi.revisi.length >= 6);
    assert.equal(r.isi.revisi.at(-1).ringkasan, 'Proyek dibuat');
    // Kunci penulis masih aktif → pemulihan ditolak sampai dilepas.
    assert.equal((await penyunting.post(`/api/proyek/${proyekId}/revisi/1/pulihkan`)).status, 423);
    await penulis.del(`/api/proyek/${proyekId}/bab/${ids.bab}/kunci`);
    const p = await penyunting.post(`/api/proyek/${proyekId}/revisi/1/pulihkan`);
    assert.equal(p.status, 200);
    const d = (await penyunting.get(`/api/proyek/${proyekId}`)).isi.data;
    assert.equal(d.bab.length, 1);
    assert.equal(d.meta.katalog, '[Katalog]');
  });

  test('pemilik menghapus proyek beserta asetnya', async () => {
    assert.equal((await penyunting.del(`/api/proyek/${proyekId}`)).status, 403);
    assert.equal((await admin.del(`/api/proyek/${proyekId}`)).status, 200);
    assert.ok(!fs.existsSync(path.join(dataDir, 'aset', proyekId)));
  });
});

describe('keluar', () => {
  test('sesi dihapus saat keluar', async () => {
    const cookieLama = penulis.cookie;
    await penulis.post('/api/auth/keluar');
    penulis.cookie = cookieLama;
    assert.equal((await penulis.get('/api/auth/saya')).status, 401);
  });
});
