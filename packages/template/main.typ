// Titik masuk kompilasi. Konten proyek dipetakan ke /proyek/ oleh perender
// (data.json + aset/), sehingga template tidak bergantung pada lokasi disk.
#import "src/lib.typ": buku

#buku(json("/proyek/data.json"))
