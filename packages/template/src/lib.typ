// Template buku publikasi BPS — Pedoman Pembuatan Publikasi BPS 2023.
//
// Template menerima data konten (lihat packages/model/src/types.ts) dan
// menerapkan semua aturan wajib secara otomatis:
// - urutan bagian awal, isi, dan penutup (§4.1)
// - halaman bernomor ganjil/genap, romawi lalu Arab, halaman pengisi (§4.3)
// - running title, folio, penomoran bab/subbab/tabel/gambar (§4.3–4.4)
// - halaman judul, katalog, tim, pengantar, daftar isi/tabel/gambar (§4.2.6)
// - kover depan/belakang dari desain jadi unggahan, atau placeholder panduan.

#import "util.typ": *

// ---------------------------------------------------------------------------
// Konstanta pedoman
// ---------------------------------------------------------------------------

/// Biru nama BPS: CMYK 100/0/0/0 (Pedoman hlm. 66, Bab 5). Publikasi terbit
/// sebagai PDF layar, jadi dipakai padanan sRGB-nya (process cyan ≈ #00AEEF);
/// warna CMYK juga menghalangi kepatuhan PDF/A.
#let biru-bps = rgb("#00aeef")
/// Font nama BPS: Arial Bold Italic. Liberation Sans memiliki metrik identik
/// dengan Arial dan dipakai bila Arial tidak tersedia.
#let font-nama-bps = ("Arial", "Liberation Sans")

#let ukuran-kertas = (
  "A4": (21cm, 29.7cm),
  "A5": (14.8cm, 21cm),
  "B5-JIS": (18.2cm, 25.7cm),
  "B5-ISO": (17.6cm, 25cm),
)

#let simbol-baku = (
  ("...", "Data tidak tersedia"),
  ("–", "Tidak ada atau nol mutlak"),
  ("~0", "Data dapat diabaikan atau sangat kecil"),
  ("NA", "Data tidak dapat ditampilkan"),
  ("e", "Angka estimasi"),
  ("r", "Angka diperbaiki"),
  ("*", "Angka sementara"),
  ("**", "Angka sangat sementara"),
  ("***", "Angka sangat sangat sementara"),
)

// ---------------------------------------------------------------------------
// Penanda (metadata) untuk aturan halaman
// ---------------------------------------------------------------------------
// <mulai>/<akhir>   awal dan akhir setiap komponen; halaman di antara <akhir>
//                   dan <mulai> berikutnya adalah halaman pengisi (dihitung,
//                   tanpa nomor tercetak).
// <tanpa-marginal>  halaman tanpa folio dan running title (kover, pembatas).
// <awal-bab>        halaman pembuka bab/bagian: folio tanpa running title.

#let m-mulai = [#metadata("mulai")<mulai>]
#let m-akhir = [#metadata("akhir")<akhir>]
#let m-tanpa-marginal = [#metadata("tanpa-marginal")<tanpa-marginal>]
#let m-awal-bab = [#metadata("awal-bab")<awal-bab>]

#let ada-di-hal(lbl, p) = query(lbl).any(m => m.location().page() == p)

/// Halaman fisik awal isi (halaman Arab 1).
#let hal-awal-isi() = {
  let q = query(<awal-isi>)
  if q.len() == 0 { 999999 } else { q.first().location().page() }
}

#let hal-judul-utama() = {
  let q = query(<judul-utama>)
  if q.len() == 0 { 3 } else { q.first().location().page() }
}

/// Nomor halaman untuk halaman fisik p: romawi kecil sejak judul utama (= i),
/// Arab sejak awal isi (= 1). Dihitung dari posisi fisik, bukan counter(page),
/// karena header dievaluasi sebelum pembaruan counter di halaman yang sama dan
/// halaman pengisi tetap harus terhitung.
#let folio-untuk(p) = {
  let isi = hal-awal-isi()
  if p < isi { numbering("i", p - hal-judul-utama() + 1) } else { str(p - isi + 1) }
}

/// Nomor halaman tercetak untuk lokasi: romawi kecil di bagian awal, Arab di isi.
#let nomor-hal(loc) = folio-untuk(loc.page())

// ---------------------------------------------------------------------------
// Template
// ---------------------------------------------------------------------------

#let buku(data, aset: p => "/proyek/" + p, draf: false, panduan-kover: false, halaman-buku: none) = {
  let g = data.at("gaya", default: (:))
  let meta = data.meta

  // --- Geometri halaman ----------------------------------------------------
  let kertas = g.at("kertas", default: "A4")
  let (W, H) = if type(kertas) == str { ukuran-kertas.at(kertas) } else {
    (kertas.lebarCm * 1cm, kertas.tinggiCm * 1cm)
  }
  if g.at("orientasi", default: "potret") == "lanskap" { (W, H) = (H, W) }
  // Margin proporsional; inside margin selalu ≥ 1,5 cm (§4.3).
  let M = (
    inside: calc.max(W * 0.14, 1.5cm),
    outside: W * 0.10,
    top: H * 0.085,
    bottom: H * 0.095,
  )
  let lebar-teks = W - M.inside - M.outside
  let tinggi-teks = H - M.top - M.bottom
  // Lebar wadah isi saat ini (bidang teks, atau satu kolom pada tata letak dua kolom).
  let lebar-wadah = state("lebar-wadah", W - M.inside - M.outside)

  // --- Tipografi -----------------------------------------------------------
  // Preset "dalam-angka": tata letak seri Dalam Angka (sans, judul bagian kapital di tengah,
  // running title di header, tabel berlatar oranye, satu tabel per halaman). Opsi gaya lain tetap bisa menimpa.
  let tata = g.at("tataLetak", default: "baku")
  // dalam-angka-kecamatan: turunan Dalam Angka (aksen kuning, running title di footer, halaman judul bertingkat).
  let kec = tata == "dalam-angka-kecamatan"
  let da = tata == "dalam-angka" or kec
  // majalah: Statistik Daerah (dua kolom, judul oranye, pita bergaris di kaki halaman).
  let mj = tata == "majalah"
  // laporan: Statistik Kesejahteraan Rakyat (klasik: BAB romawi di tengah, tabel kepala biru muda, kaki halaman polos).
  let lp = tata == "laporan"
  // Ciri bersama tata letak seri: judul bagian kapital di tengah, halaman katalog/tim/daftar isi bergaya seri.
  let seri = da or mj or lp
  // Font pilihan (mis. Calibri, Segoe UI) diikuti cadangan terbuka bila tidak terpasang di server.
  let cadangan-sans = ("Carlito", "Selawik", "Noto Sans")
  let font-teks = (g.at("fontTeks", default: if seri { "Noto Sans" } else { "Noto Serif" }), ..cadangan-sans)
  let font-judul = (g.at("fontJudul", default: "Noto Sans"), ..cadangan-sans)
  // Tabel padat (teks diperkecil): Liberation Sans lebar 82% (memakai Liberation Sans Narrow bila
  // terpasang di server; bila tidak, Liberation Sans biasa yang dibawa template).
  let font-padat = ("Liberation Sans", ..font-judul)
  let ukuran = g.at("ukuranTeksPt", default: if kec { 9 } else if lp { 10 } else if W < 16cm { 9.5 } else { 10.5 }) * 1pt
  let aksen = if g.at("warnaAksen", default: none) != none { rgb(g.warnaAksen) } else if kec { rgb("#ffcc30") } else if da { rgb("#f79139") } else if mj { rgb("#f79646") } else if lp { rgb("#4f81bd") } else { rgb("#1f5fa8") }
  // Warna judul: aksen (baku) atau hitam (Dalam Angka; oranye hanya untuk hiasan dan tabel).
  let warna-judul = if da or lp { rgb("#231f20") } else { aksen }
  // Ukuran teks tabel relatif terhadap teks isi (laporan: hampir sama dengan teks isi, seperti seri Kesra).
  let skala-tabel = if lp { 0.95 } else { 0.86 }
  let gaya-tabel = g.at("gayaTabel", default: if da or mj { "dalam-angka" } else if lp { "warna" } else { "monokrom" })
  let mode-nomor = g.at("penomoranTabelGambar", default: if da { "per-subbab" } else if mj { "per-buku" } else { "per-bab" })
  // Penomoran gambar boleh berbeda dari tabel (mis. Kecamatan Dalam Angka: Tabel 2.1.1, Gambar 4).
  let mode-gambar = g.at("penomoranGambar", default: if kec { "per-buku" } else { mode-nomor })
  // Dalam Angka: running title di header (kabupaten) atau di footer di samping folio (kecamatan).
  let rt-di = g.at("runningTitle", default: if kec or mj or lp { "footer" } else { "header" })
  // Judul halaman judul: sans tebal sempit (Myriad Pro Bold Condensed bila terpasang).
  let font-judul-besar = ("Myriad Pro", "Liberation Sans", ..font-judul)
  let fmt-bab = n => if g.at("nomorBab", default: "arab") == "romawi" { numbering("I", n) } else { str(n) }
  let label-bab = g.at("labelBab", default: true)
  let posisi-folio = g.at("posisiFolio", default: "footer")
  // Ornamen halaman: "polos" (bawaan) atau "sudut" (lengkung di sudut atas luar dan folio berlatar).
  let ornamen = g.at("ornamen", default: if da and not kec { "sudut" } else if mj { "pita" } else { "polos" })
  // Pembatas bab otomatis untuk bab tanpa desain pembatas unggahan.
  let pembatas-otomatis = g.at("pembatasOtomatis", default: false)

  let judul-buku = judul-lengkap(meta)
  let edisi = teks-edisi(meta)

  // --- Penanda halaman penuh (kover, pembatas) ----------------------------
  let penuh(isi) = context {
    let ganjil = calc.odd(here().page())
    place(top + left, dx: -(if ganjil { M.inside } else { M.outside }), dy: -M.top,
      block(width: W, height: H, clip: true, isi))
  }

  // --- Folio dan running title -------------------------------------------
  // Halaman yang mencetak folio (dan ornamen). Dipanggil dalam context.
  let bermarginal(p) = {
    if ada-di-hal(<tanpa-marginal>, p) { return false }
    // Sebelum folio pertama (judul utama, katalog, tim): nomor tidak dicetak.
    let q-folio = query(<awal-folio>)
    if q-folio.len() == 0 or p < q-folio.first().location().page() { return false }
    // Setelah halaman berisi terakhir: tanpa nomor.
    let q-akhir = query(<akhir-isi>)
    if q-akhir.len() > 0 and p > q-akhir.first().location().page() { return false }
    // Halaman pengisi: penanda terakhir sebelum halaman ini adalah <akhir>.
    let tanda = query(selector(<mulai>).or(<akhir>))
    let sebelum = tanda.filter(m => m.location().page() < p)
    let mulai-di-sini = tanda.any(m => m.location().page() == p and m.value == "mulai")
    not (not mulai-di-sini and sebelum.len() > 0 and sebelum.last().value == "akhir")
  }

  // Lengkung konsentris di sudut atas luar, di dalam margin (tidak menyentuh bidang teks).
  // Pita bergaris diagonal di kaki halaman (Statistik Daerah).
  let pita-garis(lebar, tinggi, warna) = block(width: lebar, height: tinggi, clip: true, {
    let n = int(lebar / (tinggi * 0.9)) + 2
    for k in range(n) {
      let x = k * tinggi * 0.9
      place(top + left, polygon(fill: warna, (x, tinggi), (x + tinggi * 0.45, tinggi), (x + tinggi * 0.9, 0pt), (x + tinggi * 0.45, 0pt)))
    }
  })
  let ornamen-sudut() = context {
    let p = here().page()
    if ornamen == "pita" and bermarginal(p) {
      place(bottom + left, dy: -M.bottom * 0.18, pita-garis(W, M.bottom * 0.22, aksen))
      return
    }
    if ornamen != "sudut" or not bermarginal(p) { return }
    let kanan = calc.odd(p)
    let r-maks = calc.min(M.top, M.outside) * 0.92
    let cx = if kanan { W } else { 0pt }
    for (k, (f, tebal)) in ((0.25, 2.2pt), (0.4, 1.2pt), (0.55, 2.8pt), (0.72, 1pt), (0.88, 2pt)).enumerate() {
      let r = r-maks * f
      let warna = if calc.even(k) { aksen } else { aksen.lighten(55%) }
      place(top + left, dx: cx - r, dy: -r, circle(radius: r, stroke: tebal + warna, fill: none))
    }
  }

  // bagian: "semua" (folio dan running title bersama), "rt" (hanya running title, di header),
  // atau "folio" (hanya folio, di footer). Dalam Angka memakai rt di header dan folio di footer.
  let marginal(bagian: "semua") = context {
    let p = here().page()
    if not bermarginal(p) { return }

    let di-isi = p >= hal-awal-isi()
    let folio = folio-untuk(p)
    let ganjil = calc.odd(p)

    // Running title hanya pada isi dan penutup, tidak pada halaman pembuka bab.
    let rt = none
    if di-isi and not ada-di-hal(<awal-bab>, p) {
      if ganjil {
        let hs = query(heading.where(level: 1)).filter(h => h.location().page() <= p)
        if hs.len() > 0 { rt = hs.last().body }
      } else { rt = judul-buku }
    }

    set text(font: font-judul, size: ukuran * 0.82)
    let f = if mj {
      box(fill: aksen, width: 2.2em, height: 1.9em, align(center + horizon, text(fill: white, size: ukuran * 1.25, folio)))
    } else if lp {
      text(fill: black, size: ukuran, folio)
    } else if ornamen == "sudut" or da {
      box(fill: aksen, radius: 0.9em, height: 1.75em, inset: (x: 0.6em), width: if da { calc.max(W * 0.12, ukuran * 0.82 * 3.2) } else { auto },
        align(center + horizon, text(weight: "bold", fill: white, folio)))
    } else { text(weight: "bold", fill: aksen, folio) }
    let r = if rt != none { text(fill: luma(35%), rt) }
    let teks-rt = if rt != none {
      if mj { text(fill: aksen, size: ukuran * 1.15, rt) } else if lp { text(fill: black, size: ukuran, rt) }
      else { text(fill: aksen.darken(12%), size: ukuran * 0.78, tracking: 0.03em, upper(rt)) }
    }
    let isi = if bagian == "rt" {
      if rt != none and rt-di == "header" { align(if ganjil { right } else { left }, teks-rt) }
    } else if bagian == "folio" {
      // Running title di footer: di sisi dalam folio (genap: folio lalu judul; ganjil: judul lalu folio).
      if lp {
        // Laporan: judul berjalan di sisi dalam, folio di sisi luar, merentang selebar bidang teks.
        if ganjil { grid(columns: (1fr, auto), teks-rt, f) } else { grid(columns: (auto, 1fr), f, align(right, teks-rt)) }
      } else if rt-di == "footer" and rt != none {
        align(if ganjil { right } else { left }, if ganjil { teks-rt; h(1.2em); f } else { f; h(1.2em); teks-rt })
      } else { align(if ganjil { right } else { left }, f) }
    } else if posisi-folio == "margin-luar" {
      // Di margin luar, tengah tinggi halaman: running title tegak (dibaca dari bawah) di atas folio.
      let lebar-margin = M.outside
      place(if ganjil { right } else { left } + horizon, dx: if ganjil { -lebar-margin / 2 + 0.6em } else { lebar-margin / 2 - 0.6em },
        box(width: 1.2em, {
          set align(center)
          if rt != none { rotate(-90deg, reflow: true, box(width: H * 0.4, align(center, par(justify: false, r)))); v(0.6em) }
          f
        }))
    } else if ganjil {
      align(right, { r; if rt != none { h(0.8em); text(fill: luma(70%))[|]; h(0.8em) }; f })
    } else {
      align(left, { f; if rt != none { h(0.8em); text(fill: luma(70%))[|]; h(0.8em) }; r })
    }
    if bagian != "rt" {
      [#metadata((hal: p, folio: folio, rt: if rt == none { none } else if type(rt) == str { rt } else { rt.text }))<folio-tercetak>]
    }
    isi
  }

  // --- Pengaturan dokumen ---------------------------------------------------
  // Metadata PDF diseminasi: judul, penerbit, deskripsi, kata kunci (istilah indeks).
  let p0 = data.at("penutup", default: none)
  let kata-kunci = if p0 == none { () } else { p0.at("indeks", default: ()) }
  set document(
    title: judul-buku,
    author: meta.penerbit.nama,
    description: (meta.at("anakJudul", default: none), edisi, "Katalog " + meta.katalog).filter(x => x != none).join(" · "),
    keywords: kata-kunci.map(t => t.trim()).filter(t => t != ""),
  )
  set page(
    width: W, height: H,
    margin: (inside: M.inside, outside: M.outside, top: M.top, bottom: M.bottom),
    binding: left,
    background: ornamen-sudut(),
    header: if seri { marginal(bagian: "rt") } else if posisi-folio == "header" { marginal() },
    footer: if seri { marginal(bagian: "folio") } else if posisi-folio == "footer" { marginal() },
    foreground: {
      if posisi-folio == "margin-luar" and not seri { marginal() }
      if draf {
      place(center + horizon, rotate(-45deg, text(font: font-judul, size: W / 4.5, weight: "bold",
        fill: rgb(200, 30, 30, 45))[DRAF]))
      }
    },
  )
  set text(font: font-teks, size: ukuran, lang: "id", region: "ID", hyphenate: true)
  set par(justify: true, leading: 0.68em, spacing: 1.05em)
  set list(indent: 0.6em, body-indent: 0.6em)
  set enum(indent: 0.6em, body-indent: 0.6em)

  // Bab, subbab (Arab bertitik, tanpa titik akhir; maks. tiga tingkat subbab).
  let bab-ctr = counter("bab")
  set heading(numbering: (..n) => {
    let v = n.pos()
    let b = bab-ctr.get().first()
    if v.len() == 1 { fmt-bab(b) } else { (str(b), ..v.slice(1).map(str)).join(".") }
  })
  show heading: set text(font: font-judul, fill: warna-judul)
  show heading.where(level: 1): it => {
    if seri {
      // Judul bagian tata letak seri: kapital, tebal, di tengah.
      set text(size: ukuran * 1.15, weight: "bold")
      block(width: 100%, below: 2em, align(center, upper(it.body)))
    } else {
      set text(size: ukuran * 2, weight: "bold")
      block(below: 1.6em, it.body)
    }
  }
  show heading.where(level: 2): it => {
    // Penomoran per subbab: nomor urut tabel/gambar mulai lagi di tiap subbab.
    if it.numbering != none {
      if mode-nomor == "per-subbab" { counter(figure.where(kind: table)).update(0) }
      if mode-gambar == "per-subbab" { counter(figure.where(kind: image)).update(0) }
    }
    if seri and it.numbering == none {
      // Judul tanpa nomor (Penjelasan Teknis, Ulasan): kapital di tengah (laporan: rata kiri).
      set text(size: ukuran * 1.05, weight: "bold")
      block(width: 100%, above: 1.4em, below: 1.4em, sticky: true, align(if lp { left } else { center }, upper(it.body)))
    } else {
      set text(size: if seri { ukuran * 1.1 } else { ukuran * 1.3 }, weight: "bold")
      block(above: 1.8em, below: 1em, sticky: true, {
        if it.numbering != none { counter(heading).display(it.numbering); h(if seri { 1.6em } else { 0.8em }) }
        if da or mj { upper(it.body) } else { it.body }
      })
    }
  }
  show heading.where(level: 3): it => {
    set text(size: ukuran * 1.12, weight: "bold")
    block(above: 1.5em, below: 0.9em, sticky: true, {
      if it.numbering != none { counter(heading).display(it.numbering); h(0.7em) }
      it.body
    })
  }
  show heading.where(level: 4): it => {
    set text(size: ukuran, weight: "bold", style: "italic")
    block(above: 1.3em, below: 0.8em, sticky: true, {
      if it.numbering != none { counter(heading).display(it.numbering); h(0.6em) }
      it.body
    })
  }

  // Tabel dan gambar: nomor Arab per bab (2.3), per subbab (2.1.3) atau per buku (7),
  // tanpa titik akhir. Dipanggil dalam context; loc = letak tabel/gambar.
  let awalan-nomor(loc, mode: mode-nomor) = {
    if mode == "per-buku" { return "" }
    let b = str(bab-ctr.at(loc).first())
    let s = counter(heading).at(loc).at(1, default: 0)
    if mode == "per-subbab" and s > 0 { b + "." + str(s) + "." } else { b + "." }
  }
  set figure(numbering: n => awalan-nomor(here()) + str(n))
  show figure.where(kind: image): set figure(numbering: n => awalan-nomor(here(), mode: mode-gambar) + str(n))
  set figure(gap: 0.7em)
  show figure.where(kind: table): set figure.caption(position: top)
  show figure.where(kind: table): set block(breakable: true)
  show figure.caption: it => context {
    set text(font: font-judul, size: if seri { ukuran } else { ukuran * 0.92 })
    set par(justify: false)
    align(left, grid(columns: (auto, 1fr), column-gutter: if seri { 1.2em } else { 0.8em },
      text(weight: "bold", fill: warna-judul)[#it.supplement #it.counter.display(it.numbering)],
      text(weight: "bold", it.body)))
  }

  // Entri daftar isi/tabel/gambar dengan nomor halaman romawi atau Arab.
  show outline.entry: it => context {
    let loc = it.element.location()
    let isi = it.indented(it.prefix(), [#it.body() #box(width: 1fr, it.fill) #h(0.3em) #nomor-hal(loc)])
    if it.level == 1 and it.element.func() == heading {
      if seri {
        // Tata letak seri: entri biasa (tidak tebal), nomor bab bertitik.
        let awalan = if it.prefix() == none { none } else if lp [Bab #it.prefix()] else [#it.prefix().]
        let isi-da = it.indented(awalan, [#it.body() #box(width: 1fr, it.fill) #h(0.3em) #nomor-hal(loc)])
        block(above: 0.7em, link(loc, if kec { strong(isi-da) } else { isi-da }))
      } else { block(above: 1.1em, text(weight: "bold", link(loc, isi))) }
    } else { link(loc, isi) }
  }
  set outline(indent: auto)

  // ---------------------------------------------------------------------------
  // Blok isi
  // ---------------------------------------------------------------------------

  let catatan-sumber(b) = {
    set text(size: ukuran * 0.82)
    set par(justify: false, spacing: 0.4em)
    let cat = b.at("catatan", default: none)
    if cat != none and cat.len() > 0 {
      block(width: 100%, above: 0.5em, align(left, grid(columns: (auto, 1fr), column-gutter: 0.4em,
        [Catatan:], { for c in cat { block(below: 0.25em, teks(c)) } })))
    }
    let s = b.at("sumber", default: none)
    if s != none and s != "" {
      block(width: 100%, above: 0.35em, align(left, grid(columns: (auto, 1fr), column-gutter: 0.4em,
        [Sumber:], [#s])))
    }
  }

  // bagian: "utuh" (satu tabel, boleh berlanjut sendiri), "awal" (potongan pertama
  // tabel lanskap, dengan judul bernomor) atau "lanjut" (potongan berikutnya).
  // ukur: versi untuk mengukur tinggi (tanpa penanda dan tanpa label lanjutan).
  // Kolom teks: sebagian besar isinya teks (bukan angka atau simbol baku) → rata kiri.
  let simbol-tabel = ("–", "-", "...", "…", "NA", "x", "~0", "e", "r", "*", "**", "***")
  let kolom-teks(b) = {
    let n = b.kepala.first().map(c => c.at("rentangKolom", default: 1)).sum()
    range(n).map(i => {
      let vs = b.baris.map(r => r.nilai.at(i, default: none)).filter(v => v != none)
      let teks = vs.filter(v => type(v) == str and v.trim() not in simbol-tabel).len()
      teks > 0 and teks * 2 >= vs.len()
    })
  }
  // Bobot lebar kolom dari panjang isi (karakter): uraian, kata terpanjang kepala, dan nilai.
  let panjang-kata(t) = if type(t) != str { 0 } else { t.split(regex("[\\s/]+")).map(w => w.clusters().len()).fold(0, calc.max) }
  let teks-polos(t) = if type(t) == str { t } else { t.map(x => x.teks).join() }
  let bobot-kolom(b) = {
    let n = b.kepala.first().map(c => c.at("rentangKolom", default: 1)).sum()
    let desimal = b.at("desimal", default: ())
    let kt = kolom-teks(b)
    let kepala-kol = range(n).map(_ => 0)
    // Kata terpanjang kepala daun (sel satu kolom) per kolom.
    let terisi = range(b.kepala.len()).map(_ => range(n).map(_ => false))
    for (r, baris) in b.kepala.enumerate() {
      let x = 0
      for c in baris {
        while x < n and terisi.at(r).at(x) { x += 1 }
        let sk = c.at("rentangKolom", default: 1)
        for rr in range(r, calc.min(r + c.at("rentangBaris", default: 1), b.kepala.len())) {
          for xx in range(x, calc.min(x + sk, n)) { terisi.at(rr).at(xx) = true }
        }
        if sk == 1 and x < n {
          let t = if type(c.teks) == str { c.teks } else { "" }
          kepala-kol.at(x) = calc.max(kepala-kol.at(x), panjang-kata(t), calc.ceil(t.clusters().len() / 3))
        }
        x += sk
      }
    }
    let stub = b.baris.map(r => {
      let t = teks-polos(r.stub)
      calc.min(t.clusters().len(), 30) + r.at("tingkat", default: 0) * 2
    }).fold(panjang-kata(b.judulStub), calc.max)
    let data = range(n).map(i => {
      let w = b.baris.map(r => {
        let v = r.nilai.at(i, default: none)
        if v == none { 0 } else if type(v) == str { if kt.at(i) { calc.min(v.clusters().len(), 26) } else { v.clusters().len() } }
        else { format-angka(v, desimal: desimal.at(i, default: none)).clusters().len() + 1 }
      }).fold(0, calc.max)
      calc.max(w, kepala-kol.at(i), 3)
    })
    (calc.max(stub, 4),) + data
  }

  // nomor-kolom: nomor kolom data (default 2..n); dipakai potongan kolom tabel lebar.
  // jaga-utuh: tabel yang muat satu halaman tidak dibelah (default untuk tabel utuh).
  // skala: ukuran teks tabel relatif terhadap teks isi (diperkecil untuk tabel padat agar tidak dipecah).
  let tabel(b, bernomor: true, baris: auto, bagian: "utuh", dengan-catatan: true, ukur: false, nomor-kolom: auto, jaga-utuh: auto, skala: skala-tabel) = {
    let kepala = b.kepala
    let n-data = kepala.first().map(c => c.at("rentangKolom", default: 1)).sum()
    let n-kol = 1 + n-data
    let n-baris-kepala = kepala.len()
    let desimal = b.at("desimal", default: ())
    let lebar = b.at("lebarKolom", default: none)
    let kolom = if lebar != none { lebar.map(x => x * 1fr) } else { bobot-kolom(b).map(x => x * 1fr) }
    let kol-teks = kolom-teks(b)
    let tegas = gaya-tabel == "tegas"
    // Gaya Dalam Angka: kepala oranye penuh berteks gelap, baris berselang oranye muda, baris jumlah oranye, tanpa garis.
    let blok-warna = gaya-tabel == "dalam-angka"
    let isi-kepala = if gaya-tabel == "warna" { aksen.lighten(if lp { 68% } else { 85% }) } else if tegas or blok-warna { aksen } else { none }
    let teks-kepala(x) = if tegas or (blok-warna and mj) { text(fill: white, weight: "bold", x) } else if blok-warna { text(weight: "bold", x) } else { x }
    // Jarak isi baris: lega untuk tata letak seri (seperti naskah Word seri), rapat untuk baku.
    let inset-y = if blok-warna { 0.68em } else if lp { 0.62em } else { 0.36em }
    let garis-tebal = if blok-warna { none } else { 0.8pt + black }
    let garis-tipis = if blok-warna { none } else { 0.5pt + black }

    // Garis bawah sebagian untuk kepala kelompok (baris kepala pertama).
    let garis-kelompok = ()
    let x = 1
    for c in kepala.first() {
      let span = c.at("rentangKolom", default: 1)
      if span > 1 and n-baris-kepala > 1 {
        garis-kelompok.push(table.hline(y: 2, start: x, end: x + span, stroke: 0.4pt + black))
      }
      x += span
    }

    let sel-kepala = ()
    for (i, baris) in kepala.enumerate() {
      if i == 0 {
        sel-kepala.push(table.cell(rowspan: n-baris-kepala, align: left + horizon, fill: isi-kepala, teks-kepala[#b.judulStub]))
      }
      for c in baris {
        sel-kepala.push(table.cell(
          colspan: c.at("rentangKolom", default: 1), rowspan: c.at("rentangBaris", default: 1),
          align: center + horizon, fill: isi-kepala, teks-kepala[#c.teks]))
      }
    }

    let sel-isi = ()
    for (j, r) in (if baris == auto { b.baris } else { baris }).enumerate() {
      let tb = r.at("tebal", default: false)
      // Gaya tegas: baris berselang dan baris jumlah (tebal) berlatar.
      // Dalam Angka: hanya baris jumlah terakhir berlatar aksen; subtotal tebal tetap berselang.
      let n-baris-isi = (if baris == auto { b.baris } else { baris }).len()
      let latar = if blok-warna { if tb and j == n-baris-isi - 1 { aksen } else if calc.odd(j) { aksen.lighten(88%) } else { aksen.lighten(78%) } }
        else if lp and r.nilai.all(v => v == none) { aksen.lighten(80%) }
        else if not tegas { none } else if tb { aksen.lighten(72%) } else if calc.odd(j) { aksen.lighten(92%) } else { none }
      let st = pad(left: r.at("tingkat", default: 0) * 1em, teks(r.stub))
      sel-isi.push(table.cell(align: left, fill: latar, if tb { strong(st) } else { st }))
      for (i, v) in r.nilai.enumerate() {
        let s = format-angka(v, desimal: desimal.at(i, default: none))
        // Rata kanan; bila uraian stub lebih dari satu baris, angka sejajar baris terakhir.
        let sel = if kol-teks.at(i, default: false) {
          table.cell(align: left + bottom, fill: latar, if tb { strong(s) } else { s })
        } else {
          table.cell(align: right + bottom, fill: latar, inset: (right: if skala < 0.8 { 0.5em } else { 1.1em }, left: 0.42em, y: inset-y), if tb { strong(s) } else { s })
        }
        sel-isi.push(sel)
      }
    }

    // Label "Lanjutan Tabel" hanya untuk tabel bernomor (tabel tanpa nomor tidak punya rujukan).
    let lanjutan = if ukur or not bernomor { () } else { (table.cell(colspan: n-kol, inset: 0pt, stroke: none, align: left, context {
      // Label hanya bila halaman ini bukan halaman awal tabel atau awal potongan kolomnya.
      let awal = query(selector(<awal-tabel>).before(here()))
      let pangkal = query(selector(<awal-tabel>).or(<awal-potongan>).before(here()))
      if awal.len() > 0 and pangkal.last().location().page() != here().page() {
        let loc = awal.last().location()
        let nomor = awalan-nomor(loc) + str(counter(figure.where(kind: table)).at(loc).first())
        pad(bottom: 0.55em, text(font: font-judul, weight: "bold", fill: aksen, size: ukuran * 0.92)[Lanjutan Tabel #nomor])
        [#metadata((nomor: nomor, hal: here().page()))<lanjutan-tabel>]
      }
    }),) }

    let t = {
      set text(size: ukuran * skala)
      set text(font: font-padat, stretch: 82%) if skala < 0.8
      set par(justify: false, leading: 0.5em)
      table(
        columns: kolom,
        stroke: none,
        inset: (x: 0.42em, y: inset-y),
        table.header(
          repeat: true,
          ..lanjutan,
          table.hline(stroke: garis-tebal),
          ..sel-kepala,
          ..garis-kelompok,
          table.hline(stroke: garis-tipis),
          ..(1, ..(if nomor-kolom == auto { range(2, n-kol + 1) } else { nomor-kolom })).map(i => table.cell(align: center, fill: if tegas { aksen.lighten(25%) } else if blok-warna { aksen.lighten(45%) } else { isi-kepala },
            text(size: ukuran * skala * 0.86, style: "italic", fill: if tegas { white } else { black })[(#i)])),
          table.hline(stroke: garis-tipis),
        ),
        ..sel-isi,
        table.hline(stroke: garis-tebal),
        ..if lp and not ukur { range(1, (if baris == auto { b.baris } else { baris }).len()).map(k => table.hline(y: n-baris-kepala + 2 + (if lanjutan.len() > 0 { 1 } else { 0 }) + k - 1, stroke: 0.4pt + luma(82%))) } else { () },
        // Dalam Angka: "Bersambung" di kaki halaman bila tabel berlanjut ke halaman berikutnya.
        ..if da and not ukur {
          (table.footer(repeat: true, table.cell(colspan: n-kol, stroke: none, inset: (top: 0.3em, rest: 0pt), align: right, context {
            let akhir = query(selector(<akhir-tabel>).after(here()))
            if akhir.len() > 0 and akhir.first().location().page() != here().page() {
              text(size: ukuran * 0.8, style: "italic")[Bersambung]
            }
          })),)
        } else { () },
      )
      if da and not ukur [#metadata("akhir-tabel")<akhir-tabel>]
    }

    let berjudul = bernomor and bagian != "lanjut"
    let badan = {
      if berjudul and not ukur {
        [#metadata("awal-tabel")<awal-tabel>]
        context [#metadata((nomor: awalan-nomor(here()) + str(counter(figure.where(kind: table)).get().first()), judul: b.judul, hal: here().page()))<nomor-tabel>]
      }
      t
      if dengan-catatan { catatan-sumber(b) }
    }
    let hasil = if berjudul {
      figure(kind: table, supplement: [Tabel], caption: [#b.judul], badan)
    } else if not bernomor and bagian != "lanjut" and b.at("judul", default: "") != "" {
      // Tabel tanpa nomor (lampiran, bagian tambahan): judul tetap dicetak, tanpa "Tabel n".
      block(width: 100%, {
        block(below: 0.7em, sticky: true, text(font: font-judul, weight: "bold", size: if seri { ukuran } else { ukuran * 0.92 }, b.judul))
        badan
      })
    } else {
      block(width: 100%, badan)
    }
    // Tabel yang muat dalam satu halaman tidak dibelah: pindah utuh ke halaman berikutnya.
    if (if jaga-utuh == auto { bagian == "utuh" } else { jaga-utuh }) and not ukur {
      context {
        let h = measure(block(width: lebar-wadah.get(), hasil)).height
        if h <= tinggi-teks - ukuran { block(breakable: false, hasil) } else { hasil }
      }
    } else { hasil }
  }

  // Tabel lanskap: halaman diputar; bila lebih dari satu halaman, baris dibagi
  // menurut tinggi terukur. Potongan berikutnya memakai judul "Lanjutan Tabel"
  // dan kepala yang diulang; catatan dan sumber hanya di potongan terakhir.
  // pembuka: konten (mis. subjudul) yang diletakkan di atas potongan pertama agar tidak tertinggal sendirian.
  let tabel-lanskap(b, bernomor: true, lanjutan-kolom: false, nomor-kolom: auto, dengan-catatan: true, pembuka: none, skala: skala-tabel) = {
    pagebreak(weak: true)
    context {
      let lebar = tinggi-teks - 0.5pt // lebar bidang yang diputar = tinggi bidang teks
      let ukur-tinggi(isi) = measure(block(width: lebar, isi)).height
      let cadangan = ukuran * 1.5
      let h-awal = ukur-tinggi(tabel(b, skala: skala, bernomor: bernomor, baris: (), dengan-catatan: false, ukur: true))
      let h-lanjut = ukur-tinggi(tabel(b, skala: skala, bernomor: bernomor, baris: (), bagian: "lanjut", dengan-catatan: false, ukur: true)) + ukuran * 1.9
      let h-catatan = ukur-tinggi(catatan-sumber(b))
      let h-kosong = ukur-tinggi(tabel(b, skala: skala, bernomor: false, baris: (), dengan-catatan: false, ukur: true))
      let tinggi-baris = b.baris.map(r => ukur-tinggi(tabel(b, skala: skala, bernomor: false, baris: (r,), dengan-catatan: false, ukur: true)) - h-kosong)
      let h-pembuka = if pembuka == none { 0pt } else { ukur-tinggi(pembuka) }
      let kapasitas(i) = lebar-teks - cadangan - (if i == 0 { h-awal + h-pembuka } else { h-lanjut })

      let potongan = ()
      let skrg = ()
      let h-skrg = ()
      for (j, r) in b.baris.enumerate() {
        let h = tinggi-baris.at(j)
        if skrg.len() > 0 and h-skrg.sum() + h > kapasitas(potongan.len()) {
          potongan.push(skrg)
          skrg = ()
          h-skrg = ()
        }
        skrg.push(r)
        h-skrg.push(h)
      }
      // Potongan terakhir harus memuat catatan dan sumber; pindahkan baris akhirnya bila tidak muat.
      if skrg.len() > 1 and h-skrg.sum() + h-catatan > kapasitas(potongan.len()) {
        let ekor = ()
        let h-ekor = ()
        while skrg.len() > 1 and h-skrg.sum() + h-catatan > kapasitas(potongan.len()) {
          ekor.insert(0, skrg.pop())
          h-ekor.insert(0, h-skrg.pop())
        }
        potongan.push(skrg)
        skrg = ekor
      }
      potongan.push(skrg)

      let n = potongan.len()
      [#metadata((potongan: n, baris: potongan.map(x => x.len())))<tabel-lanskap>]
      for (i, rows) in potongan.enumerate() {
        // Setiap potongan setinggi bidang teks sehingga menempati halamannya sendiri.
        rotate(-90deg, reflow: true, block(width: lebar, height: lebar-teks, {
          if i == 0 and pembuka != none { pembuka }
          tabel(b, skala: skala, bernomor: bernomor, baris: rows, bagian: if i == 0 and not lanjutan-kolom { "awal" } else { "lanjut" },
            dengan-catatan: dengan-catatan and i == n - 1, nomor-kolom: nomor-kolom)
        }))
      }
    }
  }

  // --- Tabel lebar: dipecah per kelompok kolom -----------------------------
  // Posisi setiap sel kepala pada kolom data (memperhitungkan rentang baris dari atas).
  let posisi-kepala(kepala) = {
    let n = kepala.first().map(c => c.at("rentangKolom", default: 1)).sum()
    let terisi = range(kepala.len()).map(_ => range(n).map(_ => false))
    let hasil = ()
    for (r, baris) in kepala.enumerate() {
      let x = 0
      let sel = ()
      for c in baris {
        while x < n and terisi.at(r).at(x) { x += 1 }
        let sk = c.at("rentangKolom", default: 1)
        let sb = c.at("rentangBaris", default: 1)
        for rr in range(r, calc.min(r + sb, kepala.len())) {
          for xx in range(x, calc.min(x + sk, n)) { terisi.at(rr).at(xx) = true }
        }
        sel.push((x: x, rentang: sk, sel: c))
        x += sk
      }
      hasil.push(sel)
    }
    hasil
  }
  // Salinan tabel yang hanya memuat kolom data [a, z).
  let potong-kolom(b, a, z) = {
    let kepala = posisi-kepala(b.kepala).map(baris => baris.filter(p => p.x < z and p.x + p.rentang > a).map(p => {
      let c = p.sel
      c.insert("rentangKolom", calc.min(p.x + p.rentang, z) - calc.max(p.x, a))
      c
    }))
    let d = b.at("desimal", default: ())
    let hasil = b
    hasil.insert("kepala", kepala)
    hasil.insert("baris", b.baris.map(r => { let r2 = r; r2.insert("nilai", r.nilai.slice(a, z)); r2 }))
    hasil.insert("desimal", range(a, z).map(i => d.at(i, default: none)))
    let lk = b.at("lebarKolom", default: none)
    if lk != none { hasil.insert("lebarKolom", (lk.first(),) + lk.slice(a + 1, z + 1)) }
    hasil
  }
  // Kelompok kolom menurut lebar alami (angka terlebar dan kata terpanjang di kepala).
  // Batas kelompok diusahakan jatuh di batas kepala kelompok.
  let kelompok-kolom(b, lebar, skala: skala-tabel) = {
    let pos = posisi-kepala(b.kepala)
    let n = b.kepala.first().map(c => c.at("rentangKolom", default: 1)).sum()
    let ft = ukuran * skala
    let lebar-teks-tabel(x) = measure(text(size: ft, font: if skala < 0.8 { font-padat } else { font-teks }, stretch: if skala < 0.8 { 82% } else { 100% }, x)).width
    let kata-terpanjang(t) = {
      let s = if type(t) == str { t } else { "" }
      s.split(regex("[\\s/]+")).map(w => lebar-teks-tabel(w)).fold(0pt, calc.max)
    }
    let desimal = b.at("desimal", default: ())
    let kt = kolom-teks(b)
    let w-kol = range(n).map(i => {
      // Kolom teks boleh membungkus: cukup selebar kata terpanjang (paling sedikit ±9 em bila teksnya panjang).
      let w = b.baris.map(r => {
        let v = r.nilai.at(i, default: none)
        if kt.at(i) and type(v) == str {
          calc.min(lebar-teks-tabel(v), calc.max(kata-terpanjang(v), ft * (if skala < 0.8 { 7 } else { 9 })))
        } else { lebar-teks-tabel(strong(format-angka(v, desimal: desimal.at(i, default: none)))) }
      }).fold(0pt, calc.max)
      for baris in pos { for p in baris { if p.x == i and p.rentang == 1 { w = calc.max(w, kata-terpanjang(p.sel.teks)) } } }
      w + ft * (0.42 + if skala < 0.8 { 0.5 } else { 1.1 }) + 2pt
    })
    let w-stub = calc.min(calc.max(
      b.baris.map(r => kata-terpanjang(if type(r.stub) == str { r.stub } else { r.stub.map(x => x.teks).join() })).fold(kata-terpanjang(b.judulStub), calc.max) + ukuran,
      1.0cm), lebar * 0.38)
    let tersedia = lebar - w-stub
    if w-kol.sum() <= tersedia { return ((0, n),) }
    // Awal kepala kelompok di baris pertama: tempat potong yang disukai.
    let awal-grup = pos.first().map(p => p.x)
    let kelompok = ()
    let a = 0
    let jumlah = 0pt
    let i = 0
    while i < n {
      if i > a and jumlah + w-kol.at(i) > tersedia {
        // Mundur ke awal kepala kelompok bila memotong di tengah kelompok.
        let potong = i
        if not awal-grup.contains(i) {
          let mundur = awal-grup.filter(x => x > a and x < i)
          if mundur.len() > 0 { potong = mundur.last() }
        }
        kelompok.push((a, potong))
        a = potong
        jumlah = range(a, i).map(j => w-kol.at(j)).sum(default: 0pt)
      }
      jumlah += w-kol.at(i)
      i += 1
    }
    kelompok.push((a, n))
    kelompok
  }

  let gambar(b) = {
    let w = (penuh: 100%, "tiga-perempat": 75%, setengah: 50%).at(b.at("lebar", default: "penuh"))
    align(center, block(width: w, figure(
      kind: image, supplement: [Gambar],
      caption: figure.caption(position: bottom, [#b.judul]),
      { image(aset(b.berkas), width: 100%, alt: if b.at("alt", default: none) not in (none, "") { b.alt } else { b.judul }); catatan-sumber(b) },
    )))
  }

  // Grafik vektor dari data (Pedoman §4.4.3, Gbr. 41). Seri dibedakan dengan
  // warna sekaligus gaya garis/penanda agar tetap terbaca bila dicetak hitam putih.
  let warna-seri = (aksen, rgb("#d9822b"), rgb("#2e8b57"), rgb("#7b5ea7"), rgb("#8c8c8c"), rgb("#c0392b"), rgb("#17a2b8"), rgb("#6b4f2a"))
  let garis-seri = ("solid", "dashed", "dotted", "dash-dotted", "densely-dashed", "loosely-dotted", "solid", "dashed")
  let penanda(i, x, y, warna) = {
    let r = 2.4pt
    let bentuk = calc.rem(i, 4)
    let isi = if bentuk == 0 { circle(radius: r, fill: warna, stroke: none) }
      else if bentuk == 1 { rect(width: 2 * r, height: 2 * r, fill: warna, stroke: none) }
      else if bentuk == 2 { polygon(fill: warna, (r, 0pt), (2 * r, 2 * r), (0pt, 2 * r)) }
      else { rotate(45deg, rect(width: 1.6 * r, height: 1.6 * r, fill: white, stroke: 1pt + warna)) }
    place(top + left, dx: x - r, dy: y - r, box(width: 2 * r, height: 2 * r, align(center + horizon, isi)))
  }
  let langkah-rapi(rentang) = {
    if rentang <= 0 { return 1 }
    let kasar = rentang / 5
    let e = calc.floor(calc.log(kasar, base: 10))
    let f = kasar / calc.pow(10.0, e)
    let n = if f <= 1 { 1 } else if f <= 2 { 2 } else if f <= 5 { 5 } else { 10 }
    n * calc.pow(10.0, e)
  }
  let desimal-langkah(l) = if l >= 1 { 0 } else { calc.min(4, calc.ceil(-calc.log(l, base: 10) - 0.0001)) }

  let gambar-grafik(b) = layout(ukuran-wadah => {
    let fs = ukuran * 0.74
    set text(font: font-judul, size: fs)
    let kat = b.kategori
    let seri = b.seri
    let nk = kat.len()
    let ns = seri.len()
    let jenis = b.jenis
    let des = b.at("desimal", default: none)
    let acuan = b.at("garisAcuan", default: none)
    let label-nilai = b.at("labelNilai", default: false)
    let tumpuk = jenis == "batang-bertumpuk"
    let horizontal = jenis == "batang-horizontal"

    // Rentang nilai.
    let nilai-kat(i) = seri.map(s => s.nilai.at(i, default: none)).filter(v => v != none)
    let semua = if tumpuk {
      let pos = range(nk).map(i => nilai-kat(i).filter(v => v > 0).sum(default: 0))
      let neg = range(nk).map(i => nilai-kat(i).filter(v => v < 0).sum(default: 0))
      pos + neg
    } else { seri.map(s => s.nilai.filter(v => v != none)).flatten() }
    if acuan != none { semua.push(acuan.nilai) }
    if semua.len() == 0 { semua = (0, 1) }
    let vmin = calc.min(0, ..semua)
    let vmaks = calc.max(0, ..semua)
    // Grafik garis tidak harus mulai dari nol.
    if jenis == "garis" and vmin >= 0 {
      let lo = calc.min(..semua)
      if lo > 0 and (vmaks - lo) / vmaks < 0.6 { vmin = lo - (vmaks - lo) * 0.25 }
    }
    let l = langkah-rapi(vmaks - vmin)
    let sumbu-min = calc.floor(vmin / l) * l
    let sumbu-maks = calc.ceil(vmaks / l) * l
    if sumbu-maks == sumbu-min { sumbu-maks = sumbu-min + l }
    let d-sumbu = desimal-langkah(l)
    let d-label = if des != none { des } else { d-sumbu }
    let tik = range(int(calc.round((sumbu-maks - sumbu-min) / l)) + 1).map(i => sumbu-min + i * l)
    let teks-tik = tik.map(v => format-angka(v, desimal: d-sumbu))

    let W = ukuran-wadah.width
    let lebar-tik = calc.max(..teks-tik.map(t => measure(text(size: fs, t)).width)) + 4pt
    let lebar-kat = if horizontal { calc.min(W * 0.38, calc.max(..kat.map(t => measure(text(size: fs, t)).width)) + 6pt) } else { 0pt }
    let kiri = if horizontal { lebar-kat } else { lebar-tik }
    // Ruang di atas plot untuk label nilai yang diputar (batang vertikal yang rapat).
    let ruang-label = if horizontal or tumpuk or jenis == "garis" or not label-nilai { 0pt } else {
      let pita0 = (W - kiri - 6pt) / nk
      let lw = calc.max(..seri.map(s => s.nilai.filter(v => v != none).map(v => measure(text(size: fs, format-angka(v, desimal: d-label))).width)).flatten(), 0pt)
      if lw + 3pt > pita0 * 0.72 { lw } else { 0pt }
    }
    let atas = (if b.at("satuan", default: none) != none { fs * 2.2 } else { fs }) + ruang-label
    let bawah = fs * 2.6
    let tinggi-plot = if horizontal { calc.max(nk * (fs * (if tumpuk { 1.9 } else { 1.2 + 1.1 * ns })), W * 0.25) } else { W * 0.42 }
    let lebar-plot = W - kiri - (if acuan != none { 0pt } else { 4pt }) - 2pt
    let H = atas + tinggi-plot + bawah

    let pos(v) = (v - sumbu-min) / (sumbu-maks - sumbu-min)
    // Koordinat: vertikal → y dari atas; horizontal → x dari kiri plot.
    let y(v) = atas + tinggi-plot * (1 - pos(v))
    let x(v) = kiri + lebar-plot * pos(v)
    let pita = (if horizontal { tinggi-plot } else { lebar-plot }) / nk
    let lebar-grup = pita * 0.72
    let lebar-batang = if tumpuk or jenis == "garis" { lebar-grup } else { lebar-grup / ns }
    let teks-nilai(v) = box(fill: white, inset: (x: 1pt), outset: (y: 1pt), format-angka(v, desimal: d-label))
    let abu = luma(82%)

    block(width: W, height: H, {
      // Satuan di atas sumbu nilai.
      if b.at("satuan", default: none) != none {
        place(top + left, dx: 0pt, dy: 0pt, text(fill: luma(35%))[(#b.satuan)])
      }
      // Garis bantu dan label sumbu nilai.
      for (i, v) in tik.enumerate() {
        if horizontal {
          place(top + left, dx: x(v), dy: atas, line(length: tinggi-plot, angle: 90deg, stroke: 0.4pt + abu))
          place(top + left, dx: x(v) - 20pt, dy: atas + tinggi-plot + 3pt, box(width: 40pt, align(center, teks-tik.at(i))))
        } else {
          place(top + left, dx: kiri, dy: y(v), line(length: lebar-plot, stroke: 0.4pt + abu))
          place(top + left, dx: 0pt, dy: y(v) - fs * 0.6, box(width: lebar-tik - 4pt, align(right, teks-tik.at(i))))
        }
      }
      // Garis nol tegas bila ada nilai negatif.
      if sumbu-min < 0 {
        if horizontal { place(top + left, dx: x(0), dy: atas, line(length: tinggi-plot, angle: 90deg, stroke: 0.8pt + luma(30%))) }
        else { place(top + left, dx: kiri, dy: y(0), line(length: lebar-plot, stroke: 0.8pt + luma(30%))) }
      }
      // Label kategori (tampilkan sebagian bila terlalu rapat).
      let lompat = if horizontal { 1 } else { calc.max(1, calc.ceil(nk * fs * 2.4 / lebar-plot)) }
      for (i, k) in kat.enumerate() {
        if calc.rem(i, lompat) != 0 { continue }
        if horizontal {
          place(top + left, dx: 0pt, dy: atas + pita * i, box(width: lebar-kat - 6pt, height: pita, align(right + horizon, par(justify: false, leading: 0.3em, k))))
        } else {
          place(top + left, dx: kiri + pita * i, dy: atas + tinggi-plot + 3pt, box(width: pita * lompat, align(center, par(justify: false, leading: 0.3em, k))))
        }
      }
      // Garis acuan (tolok ukur).
      if acuan != none {
        if horizontal {
          place(top + left, dx: x(acuan.nilai), dy: atas, line(length: tinggi-plot, angle: 90deg, stroke: (paint: luma(20%), thickness: 0.9pt, dash: "dashed")))
        } else {
          place(top + left, dx: kiri, dy: y(acuan.nilai), line(length: lebar-plot, stroke: (paint: luma(20%), thickness: 0.9pt, dash: "dashed")))
        }
      }
      // Data.
      if jenis == "garis" {
        for (si, s) in seri.enumerate() {
          let w = warna-seri.at(calc.rem(si, warna-seri.len()))
          let titik = range(nk).map(i => {
            let v = s.nilai.at(i, default: none)
            if v == none { none } else { (kiri + pita * (i + 0.5), y(v), v) }
          })
          for i in range(1, nk) {
            let a = titik.at(i - 1)
            let c = titik.at(i)
            if a != none and c != none {
              place(top + left, line(start: (a.at(0), a.at(1)), end: (c.at(0), c.at(1)),
                stroke: (paint: w, thickness: 1.6pt, dash: garis-seri.at(calc.rem(si, garis-seri.len())))))
            }
          }
          for t in titik {
            if t == none { continue }
            penanda(si, t.at(0), t.at(1), w)
            if label-nilai {
              place(top + left, dx: t.at(0) - 20pt, dy: t.at(1) - fs * 1.7, box(width: 40pt, align(center, text(fill: w, teks-nilai(t.at(2))))))
            }
          }
        }
      } else {
        for i in range(nk) {
          let awal-grup = pita * i + (pita - lebar-grup) / 2
          let alas-pos = 0.0
          let alas-neg = 0.0
          for (si, s) in seri.enumerate() {
            let v = s.nilai.at(i, default: none)
            if v == none { continue }
            let w = warna-seri.at(calc.rem(si, warna-seri.len()))
            let (v0, v1) = if tumpuk {
              if v >= 0 { let r = (alas-pos, alas-pos + v); alas-pos += v; r } else { let r = (alas-neg + v, alas-neg); alas-neg += v; r }
            } else { (calc.min(0, v), calc.max(0, v)) }
            let geser = if tumpuk { 0pt } else { lebar-batang * si }
            if horizontal {
              let y0 = atas + awal-grup + geser
              place(top + left, dx: x(v0), dy: y0, rect(width: calc.max(0pt, x(v1) - x(v0)), height: lebar-batang * 0.92, fill: w, stroke: none))
              if label-nilai and not tumpuk {
                place(top + left, dx: x(v1) + 2pt, dy: y0 + lebar-batang * 0.46 - fs * 0.55, teks-nilai(v))
              }
            } else {
              let x0 = kiri + awal-grup + geser
              place(top + left, dx: x0, dy: y(v1), rect(width: lebar-batang * 0.92, height: calc.max(0pt, y(v0) - y(v1)), fill: w, stroke: none))
              if label-nilai and not tumpuk {
                let lw = measure(text(size: fs, teks-nilai(v))).width
                if lw + 3pt > pita {
                  // Batang rapat: label diputar tegak di atas batang agar tidak bertumpuk.
                  place(top + left, dx: x0 + lebar-batang * 0.46 - fs * 0.6, dy: y(v1) - lw - 3pt, rotate(-90deg, reflow: true, teks-nilai(v)))
                } else {
                  place(top + left, dx: x0 - 10pt, dy: y(v1) - fs * 1.3, box(width: lebar-batang * 0.92 + 20pt, align(center, teks-nilai(v))))
                }
              }
            }
          }
        }
      }
      // Sumbu.
      if horizontal { place(top + left, dx: kiri, dy: atas, line(length: tinggi-plot, angle: 90deg, stroke: 0.6pt + luma(40%))) }
      else { place(top + left, dx: kiri, dy: atas + tinggi-plot, line(length: lebar-plot, stroke: 0.6pt + luma(40%))) }
    })
    // Legenda: seri (bila lebih dari satu) dan garis acuan, di luar bidang data agar tidak menutupi label nilai.
    if ns > 1 or acuan != none {
      align(center, {
        for (si, s) in (if ns > 1 { seri } else { () }).enumerate() {
          let w = warna-seri.at(calc.rem(si, warna-seri.len()))
          let contoh = if jenis == "garis" {
            box(width: 18pt, height: fs, {
              place(left + horizon, line(length: 18pt, stroke: (paint: w, thickness: 1.6pt, dash: garis-seri.at(calc.rem(si, garis-seri.len())))))
              penanda(si, 9pt, fs / 2, w)
            })
          } else { box(width: 9pt, height: 9pt, fill: w) }
          box(contoh); h(4pt); box(s.nama); h(12pt)
        }
        if acuan != none {
          box(width: 18pt, height: fs, place(left + horizon, line(length: 18pt, stroke: (paint: luma(20%), thickness: 0.9pt, dash: "dashed"))))
          h(4pt); box[#acuan.label (#format-angka(acuan.nilai, desimal: d-label))]
        }
      })
    }
  })

  // Grafik lingkaran/donat: komposisi satu seri (seri pertama) menurut kategori. Irisan dimulai
  // dari arah jam 12 searah jarum jam; persentase dicetak di irisan ≥ 5 persen; legenda memuat nilai.
  let gambar-lingkaran(b) = layout(ukuran-wadah => {
    let fs = ukuran * 0.74
    set text(font: font-judul, size: fs)
    let des = b.at("desimal", default: none)
    let data = b.kategori.enumerate().map(((i, k)) => (k, b.seri.first().nilai.at(i, default: none)))
      .filter(x => x.at(1) != none and x.at(1) > 0)
    let total = data.map(x => x.at(1)).sum(default: 0)
    let W = ukuran-wadah.width
    let d = calc.min(W * 0.46, 6.5cm)
    let r = d / 2
    let donat = b.jenis == "donat"
    let warna(i) = {
      let w = warna-seri.at(calc.rem(i, warna-seri.len()))
      if i >= warna-seri.len() { w.lighten(45%) } else { w }
    }
    let persen(v) = v / total * 100
    let lingkar = block(width: d, height: d, {
      if total > 0 {
        let a0 = -90deg
        for (i, (k, v)) in data.enumerate() {
          let sudut = v / total * 360deg
          let n = calc.max(2, int(calc.ceil(sudut / 3deg)))
          let titik = ((r, r),) + range(n + 1).map(j => {
            let a = a0 + sudut * j / n
            (r + r * calc.cos(a), r + r * calc.sin(a))
          })
          place(top + left, polygon(fill: warna(i), stroke: 0.6pt + white, ..titik))
          if persen(v) >= 5 {
            let am = a0 + sudut / 2
            let rr = if donat { r * 0.77 } else { r * 0.62 }
            place(top + left, dx: r + rr * calc.cos(am) - 14pt, dy: r + rr * calc.sin(am) - fs * 0.62,
              box(width: 28pt, align(center, text(fill: white, weight: "bold", format-angka(persen(v), desimal: 1)))))
          }
          a0 += sudut
        }
        if donat {
          place(top + left, dx: r * 0.45, dy: r * 0.45, circle(radius: r * 0.55, fill: white, stroke: none))
          if b.at("satuan", default: none) != none {
            place(top + left, dx: r * 0.45, dy: r - fs * 1.2, box(width: r * 1.1, align(center, {
              text(weight: "bold", size: fs * 1.2, format-angka(total, desimal: des)); linebreak(); b.satuan
            })))
          }
        }
      }
    })
    let legenda = {
      set par(justify: false, leading: 0.35em)
      // Bila nilainya sudah persen (satuan persen atau berjumlah ±100), persentase tidak diulang.
      let sudah-persen = lower(b.at("satuan", default: "")).contains("persen") or calc.abs(total - 100) < 0.6
      grid(columns: (auto, 1fr, auto), column-gutter: 0.5em, row-gutter: 0.55em, align: (left + horizon, left + horizon, right + horizon),
        ..data.enumerate().map(((i, (k, v))) => (box(width: 8pt, height: 8pt, fill: warna(i)), k,
          if sudah-persen { format-angka(v, desimal: des) } else [#format-angka(v, desimal: des) (#format-angka(persen(v), desimal: 1))])).flatten())
    }
    grid(columns: (d, 1fr), column-gutter: 1.2em, align: horizon, lingkar, legenda)
  })

  let grafik(b) = {
    let w = (penuh: 100%, "tiga-perempat": 75%, setengah: 50%).at(b.at("lebar", default: "penuh"))
    align(center, block(width: w, figure(
      kind: image, supplement: [Gambar],
      caption: figure.caption(position: bottom, [#b.judul]),
      { if b.jenis in ("lingkaran", "donat") { gambar-lingkaran(b) } else { gambar-grafik(b) }; catatan-sumber(b) },
    )))
  }

  let blok(b, bernomor: true, pembuka: none) = {
    let t = b.tipe
    // Laporan: baris pertama paragraf isi menjorok seperti naskah seri.
    if t == "paragraf" { if lp { par(first-line-indent: (amount: 1.1cm, all: true), teks(b.teks)) } else { par(teks(b.teks)) } }
    else if t == "subjudul" {
      if bernomor and b.at("bernomor", default: true) == false {
        heading(level: b.tingkat + 1, numbering: none, outlined: false, b.teks)
      } else if bernomor { heading(level: b.tingkat + 1, b.teks) }
      else { heading(level: b.tingkat + 1, numbering: none, outlined: false, b.teks) }
    }
    else if t == "daftar" {
      if b.at("berurut", default: false) { enum(..b.butir.map(teks)) } else { list(..b.butir.map(teks)) }
    }
    else if t == "sorotan" {
      block(width: 100%, fill: aksen.lighten(90%), inset: 1em, radius: 3pt, above: 1.4em, below: 1.4em, {
        set par(spacing: 0.7em)
        if b.at("judul", default: none) != none {
          text(font: font-judul, weight: "bold", fill: aksen, b.judul); parbreak()
        }
        for p in b.teks { par(teks(p)) }
      })
    }
    else if t == "tabel" {
      let lanskap = b.at("lanskap", default: false)
      context {
        // Lebar wadah sebenarnya: bidang teks, atau satu kolom pada tata letak dua kolom.
        let lebar-teks = lebar-wadah.get()
        let lebar = if lanskap { tinggi-teks } else { lebar-teks }
        // Tabel padat: perkecil teks (hingga 0,74 × teks isi) sebelum dipecah per kelompok kolom.
        let skala = skala-tabel
        let kel = kelompok-kolom(b, lebar)
        if kel.len() > 1 {
          let kel-padat = kelompok-kolom(b, lebar, skala: 0.74)
          if kel-padat.len() < kel.len() {
            skala = 0.74
            kel = kel-padat
          }
        }
        // Tabel sedikit lebih tinggi dari satu halaman: perkecil agar tetap utuh di satu halaman.
        if kel.len() == 1 and not lanskap and skala > 0.8 {
          let tinggi(sk) = measure(block(width: lebar-teks, tabel(b, bernomor: bernomor, skala: sk, ukur: true))).height
          // Cadangan ±5 baris untuk judul bagian/subbab di atas tabel dan judul tabel.
          let muat = tinggi-teks - ukuran * 7
          if tinggi(skala) > muat and tinggi(0.74) <= muat and kelompok-kolom(b, lebar, skala: 0.74).len() == 1 {
            skala = 0.74
          }
        }
        if kel.len() == 1 {
          if lanskap { tabel-lanskap(b, bernomor: bernomor, pembuka: pembuka, skala: skala) } else { pembuka; tabel(b, bernomor: bernomor, skala: skala) }
        } else {
          // Tabel terlalu lebar: kelompok kolom berikutnya di halaman baru sebagai
          // "Lanjutan Tabel", kolom uraian diulang, nomor kolom berlanjut.
          [#metadata((judul: b.judul, kelompok: kel.map(((a, z)) => z - a)))<tabel-kolom>]
          for (i, (a, z)) in kel.enumerate() {
            let bk = potong-kolom(b, a, z)
            let nomor = range(a + 2, z + 2)
            let akhir = i == kel.len() - 1
            if lanskap {
              tabel-lanskap(bk, bernomor: bernomor, lanjutan-kolom: i > 0, nomor-kolom: nomor, dengan-catatan: akhir,
                pembuka: if i == 0 { pembuka }, skala: skala)
            } else if i == 0 {
              pembuka
              tabel(bk, bernomor: bernomor, bagian: "utuh", dengan-catatan: akhir, nomor-kolom: nomor, jaga-utuh: true, skala: skala)
            } else {
              // Potongan kolom berikutnya: berlabel "Lanjutan Tabel" sendiri; boleh di halaman yang sama bila muat.
              let label = context {
                let awal = query(selector(<awal-tabel>).before(here()))
                if bernomor and awal.len() > 0 {
                  let loc = awal.last().location()
                  let nomor = awalan-nomor(loc) + str(counter(figure.where(kind: table)).at(loc).first())
                  block(above: 1.6em, below: 0.55em, sticky: true,
                    text(font: font-judul, weight: "bold", fill: aksen, size: ukuran * 0.92)[Lanjutan Tabel #nomor])
                  [#metadata((nomor: nomor, hal: here().page()))<lanjutan-tabel>]
                }
                [#metadata("awal-potongan")<awal-potongan>]
              }
              let isi = { label; tabel(bk, bernomor: bernomor, bagian: "lanjut", dengan-catatan: akhir, nomor-kolom: nomor, jaga-utuh: false, skala: skala) }
              // Dalam Angka: setiap potongan kolom di halaman sendiri.
              if da { pagebreak(weak: true) }
              context {
                let h = measure(block(width: lebar-teks, isi)).height
                if h <= tinggi-teks - ukuran { block(breakable: false, isi) } else { isi }
              }
            }
          }
        }
      }
    }
    else if t == "gambar" { pembuka; gambar(b) }
    else if t == "grafik" { pembuka; grafik(b) }
    else if t == "pindah-halaman" { pagebreak(weak: true) }
    else if t == "rumus" {
      // Bentuk Typst disiapkan perender (rumus.ts); rumus tidak sah tampil sebagai peringatan, bukan galat kompilasi.
      let ts = b.at("_typst", default: none)
      block(width: 100%, above: 1.1em, below: 1.1em, breakable: false, {
        if ts != none {
          math.equation(block: true, numbering: none, alt: b.rumus, eval(ts, mode: "math"))
        } else {
          [#metadata((rumus: b.rumus, galat: b.at("_galat", default: none)))<rumus-galat>]
          block(width: 100%, fill: rgb("#fdecea"), stroke: 0.6pt + rgb("#c0392b"), inset: 0.6em, radius: 2pt,
            text(size: ukuran * 0.85, fill: rgb("#8e1c12"))[Rumus belum dapat ditampilkan#if b.at("_galat", default: none) != none [: #b._galat]. Teks: #raw(b.rumus)])
        }
        let ket = b.at("keterangan", default: ())
        if ket.len() > 0 {
          v(0.4em)
          set par(justify: false)
          [Keterangan:]
          grid(columns: (auto, auto, 1fr), column-gutter: 0.5em, row-gutter: 0.45em, inset: (left: 1em),
            ..ket.map(k => (k.simbol, [:], k.arti)).flatten())
        }
      })
    }
    else { panic("Tipe blok tidak dikenal: " + t) }
  }

  // Urutan blok: subjudul yang langsung diikuti tabel lanskap ikut ke halaman lanskap
  // (tabel lanskap selalu mulai di halaman baru sehingga judul akan tertinggal sendirian).
  let daftar-blok(bs, bernomor: true) = {
    let tunda = none
    for (i, b) in bs.enumerate() {
      let berikut = bs.at(i + 1, default: none)
      // Dalam Angka: subbab bernomor, tabel, dan gambar mulai di halaman baru (judul subbab tetap bersama tabel pertamanya).
      if (da or lp) and bernomor {
        let sebelum = bs.at(i - 1, default: none)
        // Subbab bernomor dan judul tanpa nomor tingkat 1 (Penjelasan Teknis, Ulasan) mulai di halaman baru.
        let subbab = da and b.tipe == "subjudul" and b.tingkat == 1
        let sajian = b.tipe in ("tabel", "gambar", "grafik")
        if i > 0 and (subbab or (sajian and not (sebelum != none and sebelum.tipe == "subjudul"))) { pagebreak(weak: true) }
      }
      if b.tipe == "subjudul" and berikut != none and berikut.tipe == "tabel" and berikut.at("lanskap", default: false) {
        tunda = blok(b, bernomor: bernomor)
        continue
      }
      blok(b, bernomor: bernomor, pembuka: tunda)
      tunda = none
    }
  }

  // ---------------------------------------------------------------------------
  // Unsur identitas
  // ---------------------------------------------------------------------------

  // Logo BPS bawaan: assets/logo-bps.svg (lihat assets/SUMBER.md). Proyek dapat
  // menggantinya dengan berkas resmi internal melalui `logoBps`.
  let logo-bps(ukuran-logo) = {
    let l = data.at("logoBps", default: none)
    image(if l != none { aset(l) } else { "/assets/logo-bps.svg" }, height: ukuran-logo, alt: "Logo Badan Pusat Statistik")
  }

  let nama-bps(ukuran-nama, warna: biru-bps) = {
    set text(font: font-nama-bps, weight: "bold", style: "italic", fill: warna, size: ukuran-nama)
    set par(leading: 0.3em, justify: false)
    let w = meta.penerbit.at("wilayah", default: none)
    upper[Badan Pusat Statistik]
    if w != none { linebreak(); upper(w) }
  }

  let identitas-bps(ukuran-nama, warna: biru-bps) = grid(
    columns: 2, column-gutter: 0.5em, align: horizon,
    logo-bps(ukuran-nama * 2.5), nama-bps(ukuran-nama, warna: warna),
  )

  let blok-katalog-kanan(ukuran-k) = {
    set text(font: font-judul, size: ukuran-k)
    align(right, {
      [Katalog: #meta.katalog]
      if meta.at("issn", default: none) != none { linebreak(); [ISSN #meta.issn] }
    })
  }

  let blok-judul(skala) = {
    set par(justify: false, leading: 0.35em)
    text(font: font-judul, weight: "bold", size: ukuran * 2.6 * skala, fill: aksen, judul-buku)
    if meta.at("anakJudul", default: none) != none {
      v(0.4em); text(font: font-judul, size: ukuran * 1.4 * skala, meta.anakJudul)
    }
    if edisi != none { v(0.6em); text(font: font-judul, size: ukuran * 1.05 * skala, edisi) }
  }

  // ---------------------------------------------------------------------------
  // Kover (desain jadi unggahan, atau placeholder panduan)
  // ---------------------------------------------------------------------------

  let label-zona(isi) = { set par(justify: false); text(font: font-judul, size: 6.5pt, fill: luma(45%), isi) }
  let zona(lebar, tinggi, keterangan) = box(width: lebar, height: tinggi,
    stroke: (paint: luma(60%), dash: "dashed", thickness: 0.6pt), inset: 4pt, label-zona(keterangan))

  let kover-depan-placeholder() = block(width: W, height: H, fill: luma(96%), inset: (x: 1.6cm, y: 1.4cm), {
    place(center + horizon, rotate(-35deg, text(font: font-judul, size: 34pt, weight: "bold", fill: luma(88%))[PLACEHOLDER KOVER]))
    // Garuda hanya untuk buku eksternal pusat yang ditandatangani Kepala BPS (§4.2.1).
    if meta.at("garuda", default: false) {
      place(top + left, image("/assets/garuda-pancasila.svg", height: 2.4cm, alt: "Lambang negara Garuda Pancasila"))
    }
    place(top + right, blok-katalog-kanan(10pt))
    place(left + horizon, dy: -1cm, block(width: W - 3.2cm, {
      blok-judul(1.15)
      v(1.2em)
      zona(100%, 5cm)[Area ilustrasi bebas (foto/vektor/grafis), logo kegiatan bila ada]
    }))
    place(bottom + left, identitas-bps(11pt))
    place(bottom + right, label-zona[Kover depan: unggah desain jadi \ ukuran #angka-cm(W / 1cm) × #angka-cm(H / 1cm) cm])
  })

  // Barcode EAN-13 dari perender (data._barcode: pola 95 modul, digit, label).
  let barcode = data.at("_barcode", default: none)
  let gambar-barcode(b, modul: 0.33mm) = {
    let tinggi = 22.85mm
    let runs = ()
    let i = 0
    while i < 95 {
      if b.pola.at(i) == "1" {
        let j = i
        while j < 95 and b.pola.at(j) == "1" { j += 1 }
        runs.push((i, j))
        i = j
      } else { i += 1 }
    }
    let tenang = 11 * modul
    box(width: 95 * modul + 2 * tenang, height: tinggi + 9mm, fill: white, {
      [#metadata(b.ean)<barcode-tercetak>]
      set text(font: font-nama-bps, size: 8pt, fill: black)
      place(top + center, b.label)
      for (a, z) in runs {
        let panjang = if a < 3 or (a >= 45 and a < 50) or a >= 92 { tinggi + 2.5mm } else { tinggi }
        place(top + left, dx: tenang + a * modul, dy: 4.5mm, rect(width: (z - a) * modul, height: panjang, fill: black, stroke: none))
      }
      let yd = 4.5mm + tinggi + 0.6mm
      place(top + left, dx: 0pt, dy: yd, box(width: tenang - 1mm, align(right, b.ean.at(0))))
      place(top + left, dx: tenang + 3 * modul, dy: yd, box(width: 42 * modul, align(center, text(tracking: 0.12em, b.ean.slice(1, 7)))))
      place(top + left, dx: tenang + 50 * modul, dy: yd, box(width: 42 * modul, align(center, text(tracking: 0.12em, b.ean.slice(7)))))
    })
  }

  let kover-belakang-placeholder() = block(width: W, height: H, fill: luma(96%), inset: (x: 1.6cm, y: 1.4cm), {
    place(center + horizon, rotate(-35deg, text(font: font-judul, size: 34pt, weight: "bold", fill: luma(88%))[PLACEHOLDER KOVER]))
    place(top + right, zona(3cm, 2cm)[Logo sensus/promosi resmi bila berlaku])
    place(center + horizon, text(font: font-judul, weight: "bold", size: 16pt, fill: aksen)[DATA MENCERDASKAN BANGSA])
    place(bottom + left, block(width: W * 0.55, {
      identitas-bps(9pt)
      v(0.6em)
      set text(font: font-judul, size: 7.5pt)
      set par(justify: false, leading: 0.4em)
      let pn = meta.penerbit
      [#pn.alamat]
      if pn.at("kodePos", default: none) != none [ #pn.kodePos]
      if pn.at("telepon", default: none) != none [ \ Telp.: #pn.telepon]
      if pn.at("faks", default: none) != none [, Faks.: #pn.faks]
      if pn.at("situs", default: none) != none [ \ Situs: #pn.situs]
      if pn.at("surel", default: none) != none [ \ Surel: #pn.surel]
    }))
    let kode = if meta.at("issn", default: none) != none { "ISSN " + meta.issn } else if meta.at("isbn", default: none) != none { "ISBN " + meta.isbn } else { none }
    if barcode != none {
      place(bottom + right, gambar-barcode(barcode))
    } else if kode != none {
      place(bottom + right, box(width: 4.2cm, height: 2.4cm, fill: white, stroke: 0.5pt + luma(60%), inset: 5pt,
        align(center + horizon, label-zona[Barcode #kode \ hitam di atas putih])))
    }
  })

  let kover(sisi) = {
    let k = data.at("kover", default: (:))
    let berkas = if k == none { none } else { k.at(sisi, default: none) }
    penuh(if berkas != none { image(aset(berkas), width: W, height: H, fit: "cover", alt: "Kover " + sisi + ": " + judul-buku) }
      else if sisi == "depan" { kover-depan-placeholder() } else { kover-belakang-placeholder() })
    m-tanpa-marginal
  }

  // ---------------------------------------------------------------------------
  // Bagian awal
  // ---------------------------------------------------------------------------

  let judul-bagian(judul) = heading(level: 1, numbering: none, outlined: true, judul)

  let halaman-judul() = {
    [#metadata("judul-utama")<judul-utama>]
    if mj or lp {
      let tahun = meta.tahunJudul
      let inti = if judul-buku.ends-with(" " + tahun) { judul-buku.slice(0, judul-buku.len() - tahun.len() - 1) } else { judul-buku }
      block(width: 100%, height: 100%, {
        place(top + right, text(fill: if mj { aksen } else { black }, blok-katalog-kanan(ukuran * 0.85)))
        let isi = {
          set par(justify: false, leading: 0.3em)
          set text(font: font-judul, weight: "bold", fill: aksen)
          if mj { text(size: ukuran * 2.6, upper(inti)); linebreak(); align(right, text(size: ukuran * 5, tahun)) }
          else {
            set align(center)
            set text(font: ("Arial", "Liberation Sans"))
            let kata = upper(inti).split(" ")
            text(size: ukuran * 3.2, kata.first()); linebreak()
            text(size: ukuran * 2.3, kata.slice(1).join(" ") + " " + tahun)
            if edisi != none { linebreak(); text(size: ukuran * 1.4, weight: "regular", edisi) }
          }
        }
        if mj { place(bottom + left, dy: -tinggi-teks * 0.16, block(width: 100%, isi)) } else { place(top + left, dy: tinggi-teks * 0.04, block(width: 100%, isi)) }
        place(bottom + left, identitas-bps(ukuran * 0.95))
      })
    } else if kec {
      // Kecamatan Dalam Angka: tingkat wilayah berwarna, nama wilayah, "Dalam angka" miring, tahun, volume.
      let w = meta.at("wilayah", default: "")
      let kata = w.split(" ")
      block(width: 100%, height: 100%, {
        place(top + right, blok-katalog-kanan(ukuran * 0.85))
        place(top + left, dy: tinggi-teks * 0.15, block(width: 100%, {
          set par(justify: false, leading: 0.25em)
          set par(leading: 0.62em)
          text(font: font-judul-besar, weight: "bold", stretch: 100%, size: ukuran * 4.6, fill: rgb("#9a4f12"), upper(kata.first()))
          linebreak()
          text(font: font-judul, weight: "bold", size: ukuran * 2.9, upper(kata.slice(1).join(" ")))
          linebreak()
          text(font: ("Noto Serif",), style: "italic", size: ukuran * 3.1, fill: rgb("#1b2a4a"), [Dalam angka])
          linebreak()
          text(font: font-judul, weight: "bold", size: ukuran * 4.3, fill: rgb("#1b2a4a"), meta.tahunJudul)
          if edisi != none { v(0.4em); text(font: font-judul, size: ukuran * 0.85, upper(edisi)) }
        }))
        place(bottom + left, identitas-bps(ukuran * 0.95))
      })
    } else if da {
      // Dalam Angka: judul besar kapital hitam (sans tebal sempit), edisi di bawahnya, identitas BPS di kiri bawah.
      block(width: 100%, height: 100%, {
        place(top + right, blok-katalog-kanan(ukuran * 0.85))
        place(top + left, dy: 1.2cm, block(width: 100%, {
          set par(justify: false, leading: 0.2em)
          // Tahun judul di baris sendiri, rata kanan dan lebih besar (seperti kover seri).
          let tahun = meta.tahunJudul
          let inti = if judul-buku.ends-with(" " + tahun) { judul-buku.slice(0, judul-buku.len() - tahun.len() - 1) } else { none }
          set text(font: font-judul-besar, weight: "bold", stretch: 75%, fill: warna-judul)
          if inti != none {
            text(size: ukuran * 3.95, upper(inti))
            h(1fr)
            text(size: ukuran * 5.2, tahun)
          } else { text(size: ukuran * 3.95, upper(judul-buku)) }
          if meta.at("anakJudul", default: none) != none { v(0.5em); text(font: font-judul, size: ukuran * 1.2, weight: "bold", style: "italic", fill: aksen, meta.anakJudul) }
          if edisi != none { v(0.5em); text(font: font-judul, weight: "bold", size: ukuran * 1.1, edisi) }
        }))
        place(bottom + left, identitas-bps(ukuran * 0.95))
      })
    } else {
    block(width: 100%, height: 100%, {
      place(top + right, blok-katalog-kanan(ukuran * 0.95))
      place(left + horizon, dy: -1.5cm, block(width: 100%, blok-judul(1)))
      place(bottom + left, identitas-bps(ukuran * 1.05))
    })
    }
  }

  let halaman-katalog() = {
    set par(justify: false)
    // Dalam Angka: label dan nilai sebaris, blok mulai sepertiga tinggi halaman.
    // Dalam Angka: label, titik dua, dan nilai dalam kolom sejajar.
    let baris(label, nilai) = if nilai != none and nilai != "" {
      if seri { block(below: 0.45em, grid(columns: (8.2em, auto, 1fr), column-gutter: 0.4em, label.trim(":"), [:], nilai)) }
      else { block(below: 0.85em, { text(weight: "bold", label); linebreak(); nilai }) }
    }
    block(width: 100%, height: 100%, {
      if da and not kec { v(tinggi-teks * 0.22) }
      text(font: font-judul, weight: "bold", size: if seri { ukuran * 1.05 } else { ukuran * 1.35 }, fill: warna-judul, if seri { upper(judul-buku) } else { judul-buku })
      if meta.at("anakJudul", default: none) != none { linebreak(); text(font: font-judul, meta.anakJudul) }
      if edisi != none { linebreak(); text(font: font-judul, edisi) }
      v(1.4em)
      set text(size: ukuran * 0.92)
      // Dalam Angka: tiga kelompok (nomor, ukuran, penanggung jawab); nama di bawah labelnya.
      let atas-bawah(label, nilai) = if nilai != none and nilai != "" { block(below: 0.9em, { label; linebreak(); nilai }) }
      baris("Katalog:", meta.katalog)
      baris("ISSN:", meta.at("issn", default: none))
      baris("ISBN:", meta.at("isbn", default: none))
      baris("Nomor Publikasi:", meta.nomorPublikasi)
      if seri { v(0.8em) }
      baris("Ukuran Buku:", angka-cm(W / 1cm) + " cm × " + angka-cm(H / 1cm) + " cm")
      baris("Jumlah Halaman:", context {
        let awal = query(<judul-utama>).first().location().page()
        let romawi = hal-awal-isi() - awal
        let qa = query(<akhir-isi>)
        let arab = if qa.len() > 0 { qa.first().location().page() - hal-awal-isi() + 1 } else { 0 }
        [#numbering("i", romawi)+#arab halaman#metadata((romawi: romawi, arab: arab))<jumlah-halaman>]
      })
      if seri {
        v(0.8em)
        atas-bawah("Penyusun Naskah:", meta.penyusunNaskah)
        atas-bawah("Penyunting:", meta.penyunting)
        atas-bawah("Pembuat Kover:", meta.pembuatKover)
        atas-bawah("Penerbit:", "©" + meta.penerbit.nama)
        atas-bawah("Dicetak oleh:", meta.at("dicetakOleh", default: none))
        atas-bawah("Sumber Ilustrasi:", meta.at("sumberIlustrasi", default: none))
      } else {
      baris("Penyusun Naskah:", meta.penyusunNaskah)
      baris("Penyunting:", meta.penyunting)
      baris("Pembuat Kover:", meta.pembuatKover)
      baris("Penerbit:", "©" + meta.penerbit.nama)
      baris("Dicetak oleh:", meta.at("dicetakOleh", default: none))
      baris("Sumber Ilustrasi:", meta.at("sumberIlustrasi", default: none))
      }
      if meta.at("cetakan", default: none) != none { baris("Cetakan:", meta.cetakan) }
      place(bottom + left, block(width: 100%, text(size: ukuran * 0.85,
        [Dilarang mereproduksi dan/atau menggandakan sebagian atau seluruh isi buku ini untuk tujuan komersial tanpa izin tertulis dari #meta.penerbit.nama])))
    })
  }

  let halaman-tim() = {
    set par(justify: false)
    if seri and not lp {
      // Tata letak seri: rata tengah; nama dipisah tanda bulat (laporan: rata kiri seperti baku).
      align(center, {
        v(1.4cm)
        text(font: font-judul, weight: "bold", size: ukuran * 1.1)[TIM PENYUSUN]
        v(0.6em)
        text(font: font-judul, weight: "bold", judul-buku)
        if edisi != none { linebreak(); text(font: font-judul, size: ukuran * 0.95, edisi) }
        v(2.2em)
        for r in data.tim {
          block(below: 1.5em, breakable: false, {
            text(weight: "bold", r.peran); linebreak()
            r.nama.filter(n => n.trim() != "").join(" • ")
          })
        }
      })
    } else if lp {
      align(center, {
        text(font: font-judul, weight: "bold", size: ukuran * 1.2)[TIM PENYUSUN]; v(0.6em)
        text(font: font-judul, weight: "bold", judul-buku); if edisi != none { linebreak(); text(font: font-judul, weight: "bold", edisi) }
      })
      v(1.6em)
      for r in data.tim {
        block(below: 1.2em, breakable: false, { text(weight: "bold", r.peran + ":"); linebreak(); r.nama.filter(n => n.trim() != "").join("\n") })
      }
    } else {
    text(font: font-judul, weight: "bold", size: ukuran * 1.6, fill: aksen)[Tim Penyusun]
    v(0.3em)
    text(font: font-judul, judul-buku)
    if edisi != none { linebreak(); text(font: font-judul, edisi) }
    if meta.at("issn", default: none) != none { linebreak(); text(font: font-judul)[ISSN #meta.issn] }
    v(1.6em)
    for r in data.tim {
      block(below: 1em, breakable: false, {
        text(weight: "bold", r.peran + ":"); linebreak()
        r.nama.filter(n => n.trim() != "").join("\n")
      })
    }
    }
  }

  let pengantar(d, judul) = {
    judul-bagian(judul)
    let foto0 = d.at("foto", default: none)
    if (kec or mj) and foto0 != none and d.paragraf.len() > 1 {
      // Kecamatan Dalam Angka: paragraf pertama selebar halaman; berikutnya di samping foto, tanda tangan di bawahnya.
      par(teks(d.paragraf.first()))
      v(0.6em)
      grid(columns: (38%, 1fr), column-gutter: 1em, align: (left + top, left + top),
        image(aset(foto0), width: 100%, fit: "contain", alt: "Foto " + d.nama),
        {
          for p in d.paragraf.slice(1) { par(teks(p)) }
          v(1.4em)
          align(center, {
            set par(justify: false)
            [#d.at("tempat", default: meta.penerbit.kota), #d.bulanTahun]; linebreak(); [#d.jabatan]
            let ttd0 = d.at("tandaTangan", default: none)
            if ttd0 != none { block(height: 2.4cm, above: 0.3em, below: 0.3em, image(aset(ttd0), height: 2.2cm, fit: "contain", alt: "Tanda tangan " + d.nama)) } else { v(2.4cm) }
            strong(upper(d.nama))
          })
        })
    } else {
    for p in d.paragraf { if lp { par(first-line-indent: (amount: 1.1cm, all: true), teks(p)) } else { par(teks(p)) } }
    v(1.8em)
    let foto = d.at("foto", default: none)
    let ttd = d.at("tandaTangan", default: none)
    let blok-ttd = block(width: 100%, breakable: false, {
      set par(justify: false)
      align(if seri { center } else { left }, {
        [#d.at("tempat", default: meta.penerbit.kota), #d.bulanTahun]; linebreak()
        [#d.jabatan]
        // Tanda tangan pindaian (bila ada); bila tidak, ruang kosong untuk tanda tangan.
        if ttd != none {
          block(height: 2.4cm, above: 0.3em, below: 0.3em, image(aset(ttd), height: 2.2cm, fit: "contain", alt: "Tanda tangan " + d.nama))
        } else { v(2.4cm) }
        strong(d.nama)
      })
    })
    block(breakable: false, grid(columns: (1fr, if da { 50% } else { 60% }), column-gutter: 1em, align: (left + bottom, if da { center + bottom } else { left + bottom }),
      if foto != none {
        // Dalam Angka: foto lebih besar, utuh (cocok untuk foto berlatar transparan).
        if da { image(aset(foto), height: 6cm, fit: "contain", alt: "Foto " + d.nama) }
        else { box(width: 3cm, height: 4cm, clip: true, image(aset(foto), width: 3cm, height: 4cm, fit: "cover", alt: "Foto " + d.nama)) }
      },
      if da { align(center, blok-ttd) } else { blok-ttd }))
    }
  }

  let penjelasan-umum() = {
    judul-bagian("Penjelasan Umum")
    [Simbol yang digunakan dalam publikasi ini:]
    v(0.5em)
    grid(columns: (3em, 1fr), row-gutter: 0.6em, ..simbol-baku.map(((s, a)) => ([*#s*], [#a])).flatten())
    v(1em)
    [Penjumlahan angka dalam tabel dapat berbeda dengan angka total karena pembulatan.]
  }

  // Jumlah tabel/gambar/lampiran diketahui dari data, sehingga keputusan
  // membuat daftar (ambang ≥ 3, §4.2.6) tidak bergantung pada hasil tata letak.
  let semua-blok = data.bab.map(b => b.blok).flatten()
  let n-tabel = semua-blok.filter(b => b.tipe == "tabel").len()
  let n-gambar = semua-blok.filter(b => b.tipe == "gambar" or b.tipe == "grafik").len()
  let penutup = data.at("penutup", default: (:))
  if penutup == none { penutup = (:) }

  // Indeks subjek: setiap kemunculan istilah di isi bab ditandai; halaman
  // dikumpulkan otomatis setelah tata letak (Pedoman §4.5).
  let istilah-indeks = penutup.at("indeks", default: ()).map(t => t.trim()).filter(t => t != "").dedup()
  let esc-regex(s) = s.replace(regex("[.*+?^${}()|\\[\\]\\\\]"), m => "\\" + m.text)
  let tandai-indeks(isi) = istilah-indeks.fold(isi, (acc, t) => {
    show regex("(?i)\\b" + esc-regex(t) + "\\b"): it => [#it#metadata(t)<indeks>]
    acc
  })
  let lampiran = penutup.at("lampiran", default: ())
  let n-lampiran = lampiran.len()

  let komponen(isi, folio-pertama: false) = {
    pagebreak(to: "odd", weak: true)
    m-mulai
    if folio-pertama [#metadata("awal-folio")<awal-folio>]
    isi
    m-akhir
  }

  // Bagian tambahan (Kontributor Data, Daftar Singkatan, Statistik Kunci, ...):
  // masuk daftar isi; tabel, gambar, dan subjudulnya tidak bernomor.
  let tambahan = data.at("bagianTambahan", default: none)
  if tambahan == none { tambahan = () }
  let tambahan-di(posisi) = tambahan.filter(t => t.posisi == posisi)
  let isi-tambahan(t) = {
    judul-bagian(t.judul)
    [#metadata((judul: t.judul, posisi: t.posisi))<bagian-tambahan>]
    daftar-blok(t.blok, bernomor: false)
  }

  // ===========================================================================
  // Susunan buku
  // ===========================================================================

  // --- Mode panduan kover: spesifikasi + kover depan/belakang berzona -------
  if panduan-kover {
    let batas-aman(isi) = {
      isi
      place(top + left, dx: 1cm, dy: 1cm, rect(width: W - 2cm, height: H - 2cm, stroke: (paint: rgb("#d0021b"), dash: "dashed", thickness: 0.6pt)))
      place(top + left, dx: 1.1cm, dy: 0.45cm, text(font: font-judul, size: 6.5pt, fill: rgb("#d0021b"))[Batas aman 1 cm: teks dan logo di dalam garis ini agar tidak terpotong tampilan penampil PDF.])
    }
    set text(font: font-judul)
    set par(justify: false)
    m-tanpa-marginal
    text(size: 18pt, weight: "bold", fill: aksen)[Panduan desain kover]
    linebreak()
    text(size: 12pt, judul-buku)
    v(1em)
    let baris = (
      ([Ukuran jadi], [#angka-cm(W / 1cm) × #angka-cm(H / 1cm) cm (lebar × tinggi)]),
      ([Media], [PDF diseminasi (tidak dicetak); kover seukuran halaman PDF, tanpa bleed dan tanda potong]),
      ([Format unggahan], [PDF atau SVG (vektor), atau PNG/JPEG 150–220 ppi: #calc.ceil(W / 2.54cm * 150)–#calc.ceil(W / 2.54cm * 220) × #calc.ceil(H / 2.54cm * 150)–#calc.ceil(H / 2.54cm * 220) px]),
      ([Judul], [Persis: *#judul-buku*#if meta.at("anakJudul", default: none) != none [; anak judul: #meta.anakJudul]#if edisi != none [; edisi: #edisi]. Tanpa font dekoratif.]),
      ([Kanan atas depan], [Katalog: #meta.katalog#if meta.at("issn", default: none) != none [, di bawahnya ISSN #meta.issn]]),
      ([Garuda], if meta.at("garuda", default: false) [Ya, kiri atas; posisinya lebih tinggi dari logo lain dan bagian bawahnya sejajar katalog/ISSN.] else [Tidak dipakai (hanya untuk buku eksternal pusat yang ditandatangani Kepala BPS).]),
      ([Logo dan nama BPS], [Bawah kover depan. Nama Arial Bold Italic kapital, warna CMYK 100/0/0/0, putih, atau hitam; BPS daerah ditulis dua baris. Logo tanpa bayangan, emboss, atau garis tepi.]),
      ([Kover belakang], [Tanpa abstraksi. Slogan DATA MENCERDASKAN BANGSA di tengah. Kiri bawah: logo, nama, dan alamat penerbit. Kanan bawah: barcode#if barcode != none [ #barcode.label (berkas barcode tersedia untuk diunduh)], hitam di atas putih.]),
      ([Lain-lain], [Buku rilis Agustus wajib memuat logo HUT RI tahun bersangkutan. Logo sensus di kanan atas kover belakang bila sedang dipromosikan. Cantumkan sumber ilustrasi pada halaman katalog.]),
    )
    table(columns: (4.2cm, 1fr), stroke: none, inset: (x: 0pt, y: 5pt), row-gutter: 2pt,
      ..baris.map(((a, b)) => (text(weight: "bold", a), b)).flatten())
    v(1em)
    text(size: 8.5pt, fill: luma(40%))[Halaman berikut memperlihatkan zona wajib pada kover depan dan belakang dengan data publikasi ini. Rujukan: Pedoman Pembuatan Publikasi BPS 2023 §4.2.]
    pagebreak()
    penuh(batas-aman(kover-depan-placeholder()))
    m-tanpa-marginal
    pagebreak()
    penuh(batas-aman(kover-belakang-placeholder()))
    m-tanpa-marginal
    return
  }

  // Kover depan dan baliknya (tidak dihitung).
  kover("depan")
  pagebreak()
  m-tanpa-marginal
  pagebreak()

  // i: judul utama; ii: katalog; iii: tim (nomor tidak dicetak).
  counter(page).update(1)
  m-mulai
  halaman-judul()
  pagebreak()
  halaman-katalog()
  pagebreak()
  halaman-tim()
  m-akhir

  // Bagian awal berikutnya, masing-masing mulai halaman ganjil.
  let pertama = true
  for t in tambahan-di("setelah-tim") {
    komponen(isi-tambahan(t), folio-pertama: pertama)
    pertama = false
  }
  if data.at("sambutan", default: none) != none {
    komponen(pengantar(data.sambutan, data.sambutan.at("judul", default: "Kata Sambutan")), folio-pertama: pertama)
    pertama = false
  }
  komponen(pengantar(data.kataPengantar, "Kata Pengantar"), folio-pertama: pertama)
  if data.at("abstraksi", default: none) != none {
    komponen({ judul-bagian("Abstraksi"); for p in data.abstraksi { par(teks(p)) } })
  }
  // Dalam Angka: daftar isi hanya sampai bab (tingkat 1).
  komponen({
    judul-bagian("Daftar Isi")
    if da or lp {
      // Seri: judul buku dan edisi di bawah judul daftar isi.
      align(center, { set par(justify: false); text(weight: "bold", judul-buku); if edisi != none { linebreak(); edisi } })
      v(1.2em)
      align(right, text(size: ukuran * 0.9)[Halaman])
    }
    outline(title: none, depth: if kec { 2 } else if da or mj { 1 } else { 3 }, target: heading)
  })
  if n-tabel >= 3 {
    komponen({ judul-bagian("Daftar Tabel"); outline(title: none, target: figure.where(kind: table)) })
  }
  if n-gambar >= 3 {
    komponen({ judul-bagian("Daftar Gambar"); outline(title: none, target: figure.where(kind: image)) })
  }
  if n-lampiran >= 3 {
    komponen({ judul-bagian("Daftar Lampiran"); outline(title: none, target: heading.where(level: 2).and(<lampiran>)) })
  }
  if data.at("penjelasanUmum", default: false) { komponen(penjelasan-umum()) }
  let singkatan = data.at("singkatan", default: none)
  if singkatan != none and singkatan.len() > 0 {
    komponen({
      judul-bagian("Daftar Singkatan")
      set par(justify: false)
      grid(columns: (auto, auto, 1fr), column-gutter: 0.6em, row-gutter: 0.6em,
        ..singkatan.map(x => (x.singkatan, [:], x.kepanjangan)).flatten())
    })
  }
  for t in tambahan-di("setelah-penjelasan-umum") { komponen(isi-tambahan(t)) }

  // --- Isi: mulai halaman Arab 1 di halaman ganjil ---------------------------
  pagebreak(to: "odd", weak: true)
  counter(page).update(1)
  [#metadata("awal-isi")<awal-isi>]

  // Bagian sebelum bab 1 (mis. Statistik Kunci): halaman Arab, mulai ganjil.
  for (j, t) in tambahan-di("sebelum-bab").enumerate() {
    if j > 0 { pagebreak(to: "odd", weak: true) }
    m-mulai
    m-awal-bab
    isi-tambahan(t)
    m-akhir
  }
  let ada-sebelum-bab = tambahan-di("sebelum-bab").len() > 0

  for (i, bab) in data.bab.enumerate() {
    if i > 0 or ada-sebelum-bab { pagebreak(to: "odd", weak: true) }
    bab-ctr.step()
    if mode-nomor != "per-buku" { counter(figure.where(kind: table)).update(0) }
    if mode-gambar != "per-buku" { counter(figure.where(kind: image)).update(0) }
    let judul-bab = heading(level: 1, outlined: true, bookmarked: true, bab.judul)
    m-mulai

    let berkas-pembatas = bab.at("pembatas", default: none)
    if berkas-pembatas != none or pembatas-otomatis {
      // Pembatas di halaman ganjil; baliknya genap; teks bab mulai ganjil berikutnya.
      // Tanpa desain unggahan (dan opsi pembatas otomatis aktif): halaman warna aksen dengan nomor dan judul bab.
      if berkas-pembatas != none {
        penuh(image(aset(berkas-pembatas), width: W, height: H, fit: "cover", alt: "Pembatas Bab " + fmt-bab(i + 1) + ": " + bab.judul))
      } else {
        penuh(block(width: W, height: H, fill: aksen, {
          if mj {
            // Statistik Daerah: pita bergaris di atas, nomor dan judul bab di sepertiga atas, tekstur garis samar.
            place(top + left, dy: H * 0.05, pita-garis(W * 0.42, H * 0.03, white))
            for k in range(6) { place(top + left, dy: H * (0.42 + k * 0.1), pita-garis(W, H * 0.03, white.transparentize(88%))) }
          } else {
            for (k, f) in (0.9, 0.72, 0.54).enumerate() {
              place(bottom + right, dx: W * f * 0.35, dy: W * f * 0.35, circle(radius: W * f * 0.5, stroke: (2.5pt - k * 0.6pt) + white.transparentize(70%), fill: none))
            }
          }
          place(top + left, dx: W * 0.1, dy: if mj { H * 0.12 } else { H * 0.3 }, block(width: W * 0.8, {
            set par(justify: false, leading: 0.3em)
            text(font: font-judul, weight: "bold", size: ukuran * 9, fill: white, fmt-bab(i + 1))
            v(0.4em)
            text(font: font-judul, weight: "bold", size: ukuran * 2.6, fill: white, upper(bab.judul))
          }))
        }))
      }
      place(hide(judul-bab))
      m-tanpa-marginal
      pagebreak()
      m-tanpa-marginal
      // Balik pembatas: satu halaman genap tanpa folio. Isi yang lebih panjang
      // diperkecil agar muat (dan dilaporkan), supaya teks bab tetap di halaman ganjil.
      let balik = bab.at("balikPembatas", default: ())
      if balik.len() > 0 {
        context {
          let isi = block(width: lebar-teks, daftar-blok(balik, bernomor: false))
          let h = measure(isi).height
          if h > tinggi-teks {
            let f = tinggi-teks / h * 100%
            [#metadata((bab: bab.judul, skala: f))<balik-pembatas-diperkecil>]
            scale(f, reflow: true, origin: top + left, isi)
          } else { isi }
        }
      }
      pagebreak(to: "odd")
    } else {
      place(hide(judul-bab))
    }

    // Judul bab tampak. Dalam Angka: bila ada pembatas, judul bab sudah tampil di pembatas
    // sehingga isi bab langsung dimulai (running title tetap tercetak).
    if mj or lp {
      m-awal-bab
      block(width: 100%, below: 1.6em, align(center, {
        set par(justify: false, leading: 0.4em)
        if lp { text(font: font-judul, weight: "bold", size: ukuran * 1.2)[BAB #numbering("I", i + 1)]; linebreak() }
        text(font: font-judul, weight: "bold", size: if mj { ukuran * 1.6 } else { ukuran * 1.2 }, fill: warna-judul, upper(bab.judul))
        let sorot = bab.at("anakJudul", default: none)
        if sorot != none { v(0.3em); text(font: font-judul, weight: "bold", size: ukuran * 0.95, sorot) }
      }))
    } else if not (da and (berkas-pembatas != none or pembatas-otomatis)) {
      m-awal-bab
      block(below: 2.2em, {
        set par(justify: false)
        if label-bab {
          text(font: font-judul, size: ukuran * 1.1, weight: "bold", fill: if da { aksen } else { aksen.lighten(25%) })[Bab #fmt-bab(i + 1)]
          v(0.3em)
        }
        text(font: font-judul, size: ukuran * 2.3, weight: "bold", fill: warna-judul, if da { upper(bab.judul) } else { bab.judul })
        v(0.5em)
        line(length: 3cm, stroke: 2pt + aksen)
      })
    }
    if mj {
      // Dua kolom per segmen: pindah halaman dan tabel lanskap tidak boleh berada di dalam
      // wadah columns(), jadi keduanya disusun di luar dan memutus segmen.
      let dua-kolom(seg) = {
        lebar-wadah.update((lebar-teks - 0.6cm) / 2)
        columns(2, gutter: 0.6cm, tandai-indeks(daftar-blok(seg)))
        lebar-wadah.update(lebar-teks)
      }
      let seg = ()
      for b in bab.blok {
        if b.tipe == "pindah-halaman" or (b.tipe == "tabel" and b.at("lanskap", default: false)) {
          if seg.len() > 0 { dua-kolom(seg) }
          seg = ()
          if b.tipe == "pindah-halaman" { pagebreak(weak: true) } else { tandai-indeks(daftar-blok((b,))) }
        } else { seg.push(b) }
      }
      if seg.len() > 0 { dua-kolom(seg) }
    } else { tandai-indeks(daftar-blok(bab.blok)) }
    m-akhir
  }

  // --- Penutup: daftar pustaka, glosarium, lampiran -------------------------
  let bagian-penutup(judul, isi) = {
    pagebreak(to: "odd", weak: true)
    m-mulai
    m-awal-bab
    judul-bagian(judul)
    isi
    m-akhir
  }

  let pustaka = penutup.at("daftarPustaka", default: ())
  if pustaka.len() > 0 {
    bagian-penutup("Daftar Pustaka", {
      set par(hanging-indent: 1.5em, justify: false, spacing: 0.65em)
      for p in pustaka { par(teks(p)) }
    })
  }
  if istilah-indeks.len() > 0 {
    bagian-penutup("Indeks", context {
      let awal = hal-awal-isi()
      let q-akhir = query(<akhir-isi>)
      let akhir = if q-akhir.len() > 0 { q-akhir.first().location().page() } else { 999999 }
      let semua = query(<indeks>)
      let entri = istilah-indeks.map(t => {
        let hal = semua.filter(m => m.value == t).map(m => m.location().page()).filter(p => p >= awal and p <= akhir).dedup().sorted()
        (istilah: t, hal: hal)
      }).filter(e => e.hal.len() > 0).sorted(key: e => lower(e.istilah))
      [#metadata(entri.map(e => (istilah: e.istilah, hal: e.hal.map(folio-untuk))))<isi-indeks>]
      set par(justify: false, hanging-indent: 1em, spacing: 0.45em)
      columns(2, gutter: 1.2cm, {
        let huruf = none
        for e in entri {
          let h = upper(e.istilah.clusters().first())
          if h != huruf {
            huruf = h
            block(above: 1em, below: 0.5em, text(font: font-judul, weight: "bold", fill: aksen, h))
          }
          par[#e.istilah, #e.hal.map(folio-untuk).join(", ")]
        }
      })
    })
  }
  let glosarium = penutup.at("glosarium", default: ())
  if glosarium.len() > 0 {
    bagian-penutup("Glosarium", {
      for e in glosarium { par[*#e.istilah*: #teks(e.definisi)] }
    })
  }
  if n-lampiran > 0 {
    bagian-penutup("Lampiran", {
      for (i, l) in lampiran.enumerate() {
        if i > 0 { pagebreak(weak: true) }
        [#heading(level: 2, numbering: none, outlined: true)[Lampiran #(i + 1) #h(0.6em) #l.judul]<lampiran>]
        daftar-blok(l.blok, bernomor: false)
      }
    })
  }

  [#metadata("akhir-isi")<akhir-isi>]

  // Balik kover belakang: satu halaman bila halaman terakhir genap, dua bila ganjil.
  pagebreak()
  m-tanpa-marginal
  pagebreak(to: "even")
  kover("belakang")

  // Ringkasan tata letak untuk pengujian dan validator (tidak tercetak).
  context {
    let hal(lbl) = query(lbl).map(m => m.location().page())
    [#metadata((
      totalHalaman: here().page(),
      judulUtama: hal(<judul-utama>).first(),
      awalFolio: hal(<awal-folio>).first(),
      awalIsi: hal(<awal-isi>).first(),
      akhirIsi: hal(<akhir-isi>).first(),
      mulai: hal(<mulai>),
      akhir: hal(<akhir>),
      awalBab: hal(<awal-bab>),
      tanpaMarginal: hal(<tanpa-marginal>),
      judulBagian: query(heading.where(level: 1)).map(h => (judul: h.body.text, hal: h.location().page())),
      tabel: query(figure.where(kind: table)).map(f => f.location().page()),
      gambar: query(figure.where(kind: image)).map(f => f.location().page()),
    ))<ringkasan>]
  }
}
