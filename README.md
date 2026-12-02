# Publikasi BPS

Aplikasi web untuk menyusun publikasi BPS sesuai **Pedoman Pembuatan Publikasi BPS 2023**.
Pengguna hanya mengisi konten; ukuran kertas, margin, penomoran halaman, urutan bagian,
dan aturan wajib lainnya diterapkan otomatis oleh template Typst.

## Status: tahap 1 — template buku

| Folder | Isi |
|---|---|
| `packages/template` | Template Typst `bps-buku` (`src/lib.typ`) beserta font bawaan |
| `packages/model` | Skema konten publikasi (`src/types.ts`) |
| `packages/render` | Perender Node: memetakan folder proyek ke `/proyek/` lalu mengompilasi ke PDF |
| `examples/contoh` | Publikasi contoh **fiktif** (dibuat oleh `tools/buat-contoh.mjs`) |
| `tools/` | Skrip render dan lembar kontak untuk pemeriksaan visual |

```bash
npm install
npm run contoh      # buat data contoh lalu render ke out/contoh.pdf
npm test            # uji aturan paginasi pada PDF hasil
```

Folder proyek berisi `data.json` (lihat `packages/model/src/types.ts`) dan folder `aset/`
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
  - nomor per bab (`Tabel 2.3`) dan nomor kolom `(1)…(n)`
  - hanya garis horizontal; angka format Indonesia rata kanan
  - kepala tabel diulang dengan judul `Lanjutan Tabel x.y` bila berlanjut ke halaman berikutnya
  - opsi halaman lanskap untuk tabel lebar
- Gambar: catatan dan sumber ditaruh sebelum judul (judul di bawah).

## Aset resmi

Logo BPS, Garuda, dan logo kegiatan **tidak disertakan**. Placeholder bertanda `LOGO BPS`
harus diganti dengan aset resmi (`logoBps` di `data.json`). Nama BPS memakai Arial Bold
Italic. Bila Arial tidak terpasang, dipakai Liberation Sans yang metriknya identik.
