// Titik masuk kompilasi. Konten proyek dipetakan ke /proyek/ oleh perender
// (data.json + aset/), sehingga template tidak bergantung pada lokasi disk.
// sys.inputs.mode: "final" atau "draf" (tanda air DRAF di setiap halaman).
#import "src/lib.typ": buku

#buku(json("/proyek/data.json"), draf: sys.inputs.at("mode", default: "final") == "draf")
