# Publikasi BPS

*simplify the makings of publication in BPS Ketapang*

Aplikasi web untuk menyusun publikasi BPS sesuai **Pedoman Pembuatan Publikasi BPS 2023**.
Pengguna hanya mengisi konten; ukuran kertas, margin, penomoran halaman, urutan bagian,
dan aturan wajib lainnya diterapkan otomatis oleh template Typst. Publikasi diterbitkan
sebagai **PDF diseminasi** (tidak dicetak), dengan susunan halaman yang sama seperti buku
cetak sesuai Suplemen hlm. 89–91: balik kover dan halaman pengisi tetap ada.

## Status

- **Tahap 1 (selesai):** template buku Typst dan uji paginasi.
- **Tahap 2 (selesai):** API (`apps/api`) untuk login, proyek, anggota dan peran, bab dengan kunci, aset, revisi, dan ekspor PDF.
- **Tahap 5 (selesai):**
  - PDF final memenuhi PDF/UA-1 (bertag, dapat diakses): gambar memiliki teks alternatif, metadata dilengkapi.
  - Ukuran berkas dilaporkan, dan gambar beresolusi berlebih dapat diperkecil ke 220 ppi.
  - Validator lengkap, termasuk saran gaya bahasa.
  - Folio dapat ditempatkan di margin luar.
  - Perbaikan aksesibilitas dan kinerja editor.
- **Tahap 4 (selesai):** grafik dari data, indeks subjek otomatis, barcode ISBN/ISSN, dan panduan desain kover.
- **Tahap 3 (selesai):** editor web (`apps/web`) dengan formulir, editor bab berbasis blok, tabel dengan tempel dari Excel, unggah gambar/kover/pembatas, pratinjau per bentang, serta ekspor PDF draf dan final.

| Folder | Isi |
|---|---|
| `packages/template` | Template Typst `bps-buku` (`src/lib.typ`) beserta font bawaan |
| `apps/web` | Editor web React + TipTap + pdf.js |
| `apps/api` | API Hono + PostgreSQL (PGlite saat pengembangan) |
| `packages/model` | Skema konten (zod), data awal publikasi baru, validator pedoman |
| `packages/render` | Perender Node: memetakan folder proyek ke `/proyek/` lalu mengompilasi ke PDF |
| `examples/contoh` | Publikasi contoh **fiktif** (dibuat oleh `tools/buat-contoh.mjs`) |
| `tools/` | Skrip render dan lembar kontak untuk pemeriksaan visual |

```bash
npm install
npm run contoh      # buat data contoh lalu render ke out/contoh.pdf
npm run api         # API di http://localhost:8787 (PGlite di apps/api/data)
npm run web         # editor di http://localhost:5173 (proksi /api ke 8787)
npm run build       # build web; setelah itu `npm run api` juga menyajikan editor
npm test            # uji template, barcode, validator, dan end-to-end API
npm run cek         # pemeriksaan tipe TypeScript
npm run e2e         # uji end-to-end editor di Chromium headless (sekali: npx playwright install chromium)
```

## API

Konfigurasi lewat variabel lingkungan:

| Variabel | Fungsi |
|---|---|
| `DATABASE_URL` | Koneksi PostgreSQL. Bila kosong, dipakai PGlite di `DATA_DIR/pglite`. |
| `DATA_DIR` | Folder data. Default `./data`. |
| `PORT` | Port server. Default `8787`. |
| `NODE_ENV=production` | Mengaktifkan cookie `Secure`. |
| `PENDAFTARAN_TERBUKA=1` | Mengizinkan pendaftaran terbuka. Bila tidak diisi, pengguna pertama menjadi admin dan akun lain dibuat oleh admin. |
| `PERCAYAI_PROXY=1` | Memakai `X-Forwarded-For` untuk menentukan IP klien. |

Peran per proyek, dari kewenangan terendah:
- `pembaca`: melihat proyek dan mengekspor PDF.
- `penulis`: menyunting isi bab yang sedang dikuncinya dan mengunggah aset.
- `penyunting`: menyunting metadata, gaya, tim, pengantar, penutup, dan struktur bab. Dapat mengambil alih kunci bab dan memulihkan revisi.
- `pemilik`: mengelola anggota dan menghapus proyek.

Setiap penyimpanan menghasilkan revisi baru. Konflik dideteksi per bagian: dua orang
boleh menyunting metadata dan bab yang berbeda secara bersamaan. Ekspor `final`
menjalankan validator pedoman dan menolak dengan status 409 bila ada temuan wajib.
Permintaan yang sama boleh diulang dengan `konfirmasi: true`.

Folder proyek berisi `data.json` (lihat `packages/model/src/schema.ts`) dan folder `aset/`
untuk gambar, pembatas bab, dan kover jadi.

## Yang diterapkan otomatis

- Kover depan dan belakang dari desain jadi; tanpa unggahan, tampil placeholder berzona panduan.
- Judul utama (i), katalog (ii), dan tim (iii) tanpa nomor tercetak.
- Bagian awal dalam angka romawi, setiap komponen mulai di halaman ganjil, jumlah halaman romawi dibuat genap.
- Isi mulai Arab 1 di halaman ganjil. Setiap bab mulai di halaman ganjil. Pembatas di halaman ganjil, baliknya tanpa nomor.
- Halaman pengisi tetap dihitung tetapi tanpa nomor. Balik kover belakang berjumlah 1 atau 2 halaman sehingga total halaman genap.
- Running title: halaman genap memuat judul buku, ganjil memuat judul bab; tidak tampil di halaman pembuka bab.
- Halaman katalog dengan label baku. `Jumlah Halaman` dihitung dari hasil tata letak, mis. `xiv+19 halaman`.
- Daftar isi. Daftar tabel/gambar/lampiran hanya dibuat bila jenisnya ≥ 3.
- Tabel:
  - nomor per bab (`Tabel 2.3`), per subbab seperti Dalam Angka (`Tabel 2.1.3`), atau urut sepanjang buku; nomor kolom `(1)…(n)`
  - gaya monokrom (hanya garis horizontal), kepala berwarna lembut, atau tegas (kepala berwarna penuh dengan teks putih, baris berselang, baris jumlah berlatar); angka format Indonesia rata kanan
  - tabel yang muat dalam satu halaman tidak dibelah, tetapi dipindah utuh ke halaman berikutnya
  - kepala tabel diulang dengan judul `Lanjutan Tabel x.y` bila berlanjut ke halaman berikutnya
  - opsi halaman lanskap untuk tabel lebar
  - lebar kolom mengikuti isinya; kolom berisi teks (nama, instansi) rata kiri dan boleh membungkus
  - tabel padat diperkecil dulu (huruf sans sempit, Liberation Sans Narrow bila terpasang) sebelum dipecah
  - tabel yang tetap terlalu lebar dipecah per kelompok kolom: bagian berikutnya mulai di halaman baru berjudul `Lanjutan Tabel`, kolom uraian diulang, nomor kolom berlanjut, dan potongan diusahakan jatuh di batas kepala kelompok; catatan dan sumber di bagian terakhir
- Bagian tambahan di luar susunan baku, masing-masing mulai di halaman ganjil dan masuk daftar isi; tabel dan gambarnya tidak bernomor:
  - setelah tim penyusun, mis. Kontributor Data
  - setelah penjelasan umum, mis. Daftar Singkatan
  - sebelum bab 1 dengan halaman Arab, mis. Statistik Kunci
- Kata pengantar dan sambutan dapat memuat foto penanda tangan (3 × 4 cm) dan pindaian tanda tangan. Unggah tanda tangan hanya dengan izin pejabat yang bersangkutan.
- Judul tanpa nomor (mis. Penjelasan Teknis dan Ulasan di awal bab Dalam Angka) tidak menggeser nomor subbab dan tabel.
- Subjudul yang langsung diikuti tabel lanskap ikut ke halaman lanskap agar tidak tertinggal sendirian.
- Tata letak **Seri Dalam Angka** (otomatis untuk seri Dalam Angka, atau dipilih di Tampilan):
  - huruf sans, judul bagian kapital di tengah, running title di header dan nomor halaman berlatar di footer
  - halaman judul berjudul besar kapital (Myriad Pro Bold Condensed bila terpasang di server), halaman katalog sebaris, tim penyusun rata tengah
  - isi bab langsung mulai setelah pembatas; Penjelasan Teknis dan Ulasan di halaman baru
  - satu tabel per halaman, kepala tabel oranye berteks gelap, baris berselang, baris jumlah oranye, "Bersambung" bila tabel berlanjut
  - daftar isi sampai tingkat bab
- Tata letak **Kecamatan Dalam Angka** (otomatis untuk seri itu): aksen kuning, halaman judul bertumpuk ("KECAMATAN / nama / Dalam angka / tahun"), Kata Pengantar dengan foto di samping teks, running title di footer, daftar isi sampai subbab, gambar bernomor urut sepanjang buku.
- Tata letak **majalah dua kolom** (otomatis untuk Statistik Daerah, B5): teks dua kolom, pembatas bab otomatis dengan pita garis miring, kalimat sorotan bab opsional di bawah judul bab, nomor halaman dalam kotak di footer. Tabel lanskap dan pindah halaman disusun di luar kolom.
- Tata letak **laporan** (otomatis untuk Statistik Kesejahteraan Rakyat, B5 JIS): judul bab "BAB I" di tengah, paragraf berinden baris pertama, tabel berkepala biru dengan baris kelompok berlatar dan teks hampir seukuran isi, daftar isi berawalan "Bab I".
- Daftar Singkatan sebagai bagian awal (setelah Penjelasan Umum), diisi satu baris per singkatan atau ditempel dari Excel.
- Tabel tanpa nomor (lampiran, bagian tambahan seperti Statistik Kunci) tetap mencetak judulnya; tabel yang sedikit lebih tinggi dari satu halaman diperkecil agar utuh.
- Rumus ditulis dengan sintaks sederhana, mis. `AM = JPKK / (Jumlah Penduduk) × 100` (pecahan, pangkat `x^2`, indeks `P_(t-1)`, `sum`, `sqrt(…)`), dengan daftar keterangan simbol. Rumus yang belum benar ditandai saat mengetik dan menjadi temuan wajib; tidak pernah menggagalkan penyusunan PDF.
- Pembatas bab otomatis (opsional): bab tanpa desain pembatas mendapat halaman warna aksen berisi nomor dan judul bab.
- Ornamen halaman (opsional): lengkung konsentris berwarna aksen di sudut atas luar dan nomor halaman berlatar, hanya pada halaman bernomor.
- Gambar: catatan dan sumber ditaruh sebelum judul (judul di bawah).
- Grafik dari data (batang, batang horizontal, batang bertumpuk, garis, lingkaran, donat; opsional garis acuan) digambar sebagai vektor dengan font dan format angka publikasi. Seri dibedakan dengan warna sekaligus gaya garis dan penanda agar tetap terbaca dalam cetak hitam putih.
- Indeks subjek: penulis cukup mendaftar istilah. Halaman kemunculan diisi otomatis, diurutkan menurut abjad, dan ditempatkan setelah daftar pustaka.
- Barcode EAN-13 dari ISSN (awalan 977) atau ISBN, setelah digit pemeriksanya divalidasi. Barcode tampil di kover belakang placeholder dan tersedia sebagai SVG untuk desainer.
- Panduan desain kover (PDF) berisi spesifikasi ukuran dan bleed, judul yang harus persis, posisi katalog/ISSN, aturan Garuda, nama BPS, perkiraan tebal punggung, serta kover berzona dengan data publikasi.

## Aset resmi

Logo BPS dan Garuda bawaan diambil dari Wikimedia Commons (domain publik di Indonesia).
Keduanya bukan berkas asli SK Kepala BPS 248/2006; lihat `packages/template/assets/SUMBER.md`.
Untuk menggantinya dengan berkas resmi, isi `logoBps` di `data.json` per proyek, atau
timpa berkas di folder tersebut. Logo kegiatan (sensus, HUT RI) tidak disertakan.

Nama BPS memakai Arial Bold Italic. Arial tidak disertakan karena lisensinya; bila
terpasang di sistem, Arial dimuat otomatis, dan bila tidak dipakai Liberation Sans
yang metriknya identik.

## Seri publikasi dan duplikasi

Publikasi baru dibuat dari **seri rutin**. Pola judul, akar nomor katalog, dan periodisasinya
mengikuti publikasi BPS Kabupaten Ketapang di situs resmi:
- Kabupaten/Kecamatan … Dalam Angka (1102001)
- Statistik Daerah (1101002)
- Statistik Kesejahteraan Rakyat (4101002)
- Indeks Pembangunan Manusia (4102002)
- Statistik Ketenagakerjaan (2301004)
- PDRB menurut lapangan usaha (9302021) dan pengeluaran (9302023), rentang lima tahun
- Indikator Kesejahteraan Rakyat (4102004)
- Statistik Potensi Desa (1105014)
- Statistik Harga Konsumen (7104002) dan Statistik Harga Konsumen Perdesaan (7104004)
- Statistik Pertanian Tanaman Hortikultura (5204003)
- Statistik Pelabuhan Laut (8304001) dan Statistik Transportasi Udara (8303003)
- Analisis Hasil Survei Kebutuhan Data (1399013)

Seri yang terbit setahun setelah tahun datanya (harga konsumen, hortikultura, transportasi, SKD) otomatis memakai tahun data sebagai tahun judul.

Penerbit, alamat, kode wilayah (6106), dan awalan nomor publikasi (61060.YY) diambil dari
profil kantor. Untuk kantor lain, isi variabel lingkungan `PROFIL_KANTOR` dengan JSON profil.

**Duplikasi** menyalin seluruh isi beserta asetnya ke publikasi baru. Contoh pemakaiannya:
edisi tahun berikutnya, atau Kecamatan Dalam Angka untuk kecamatan lain. Angka tabel dan
grafik dapat dikosongkan untuk diisi ulang. Bila tahun terbit berubah:
- nomor publikasi dan tanggal kata pengantar dikosongkan
- volume edisi bertambah

## Pemeriksaan pedoman

Temuan **wajib** adalah penyimpangan dari ketentuan wajib Pedoman 2023. Contohnya:
- isian yang belum diganti
- format atau digit pemeriksa katalog, nomor publikasi, ISSN, dan ISBN
- tabel tanpa sumber
- judul tabel atau gambar yang diakhiri titik
- jumlah halaman romawi yang melebihi Arab

Temuan **saran** menyangkut penyajian. Contohnya:
- kapitalisasi judul (kata tugas ditulis kecil; istilah baku BPS seperti "ke Atas" dan "Atas Dasar Harga Berlaku" dikecualikan)
- kalimat yang lebih dari ±4 baris
- istilah asing yang tidak dimiringkan, disertai padanannya
- teks alternatif gambar yang kosong
- simbol baku yang dipakai tanpa Penjelasan Umum
- judul bab yang terlalu panjang untuk running title
- tabel yang dipecah per kelompok kolom karena terlalu lebar (diperiksa saat ekspor final)
- rentang tahun yang ditulis dengan spasi atau tanda hubung, mis. "2024 – 2029" atau "2021-2025" (seharusnya "2024–2029")
- pola tulisan yang "berbunyi mesin", seperti kontras "bukan hanya …, tetapi …", frasa klise, dan penegasan subjektif. Pola ini diadaptasi dari Humanizer / Wikipedia "Signs of AI writing".
