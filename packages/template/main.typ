// Titik masuk kompilasi. Konten proyek dipetakan ke /proyek/ oleh perender
// (data.json + aset/), sehingga template tidak bergantung pada lokasi disk.
// sys.inputs.mode: "final", "draf" (tanda air DRAF), atau "panduan-kover".
// sys.inputs.halaman: jumlah halaman buku (untuk perkiraan tebal punggung).
#import "src/lib.typ": buku

#let mode = sys.inputs.at("mode", default: "final")
#let halaman = sys.inputs.at("halaman", default: none)
#buku(
  json("/proyek/data.json"),
  draf: mode == "draf",
  panduan-kover: mode == "panduan-kover",
  halaman-buku: if halaman == none { none } else { int(halaman) },
)
