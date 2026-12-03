// Formulir bagian non-bab: informasi publikasi, tampilan, tim, pengantar, penutup.
import { useState } from 'react';
import { galatIsbn, galatIssn, idBaru, type BagianTambahan, type Gaya, type Metadata, type Pengantar, type PeranTim, type Penutup } from '@publikasi-bps/model';
import { boleh } from '../api.ts';
import { Bagian, Centang, Isian, Kosong, Pilihan } from '../komponen.tsx';
import { useEditor } from './Editor.tsx';
import { TeksKaya, paragrafKeDoc, docKeParagraf } from './bab/TeksKaya.tsx';
import { SuntingBlok } from './bab/SuntingBlok.tsx';
import { SlotBerkas } from './Kover.tsx';

const opsional = (v: string) => (v.trim() === '' ? undefined : v);

// Normalisasi sebelum validasi: spasi dibuang, ISSN 8 digit diberi tanda hubung, X kapital.
const rapiNomor = (v: string) => v.replace(/\s+/g, '');
const rapiIssn = (v: string) => {
  const d = v.replace(/[^\dxX]/g, '').toUpperCase();
  return d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4)}` : v.trim();
};
const rapiIsbn = (v: string) => v.trim().replace(/\s+/g, '-');

const cekKatalog = (v: string) => (/^\d{7}(\.(\d{2}|\d{4}|\d{7}))?$/.test(v) || /^\[.*\]$/.test(v) ? null
  : 'Nomor katalog: 7 digit, lalu titik dan kode wilayah 2, 4, atau 7 digit bila bukan nasional, mis. 1102001.3171');
const cekNomorPublikasi = (tahun: number) => (v: string) => {
  if (/^\[.*\]$/.test(v)) return null;
  const m = /^(\d{5})\.(\d{2})(\d{3})$/.exec(v);
  if (!m) return 'Format UUUUU.YYNNN: kode unit 5 digit, 2 digit tahun terbit, 3 digit nomor urut, mis. 31710.25009';
  if (Number(m[2]) !== tahun % 100) return `Dua digit tahun (${m[2]}) harus sama dengan tahun terbit ${tahun}`;
  return null;
};
// Termasuk digit pemeriksa, karena nomor yang salah ketik menghasilkan barcode yang salah.
const cekIssn = (v: string) => (v ? galatIssn(v) : null);
const cekIsbn = (v: string) => (v ? galatIsbn(v) : null);

// ---------------------------------------------------------------------------

export function FormInfo() {
  const { toko, k } = useEditor();
  const m = k.data.meta;
  const nonaktif = !boleh(k.peran, 'penyunting');
  const set = <K extends keyof Metadata>(f: K, v: Metadata[K]) => toko.ubah('meta', { ...m, [f]: v });
  const setP = (f: keyof Metadata['penerbit'], v: string | undefined) => toko.ubah('meta', { ...m, penerbit: { ...m.penerbit, [f]: v } });
  const judulLengkap = m.judulLengkap ?? [m.judul, m.wilayah, m.tahunJudul].filter(Boolean).join(' ');

  return (
    <>
      <Bagian judul="Informasi publikasi" keterangan={<>Judul tampil sama persis di kover, halaman judul, katalog, tim, daftar isi, dan running title: <b>{judulLengkap}</b></>}>
        <div className="grid-isian">
          <Isian label="Judul inti" nilai={m.judul} onUbah={(v) => set('judul', v)} wajib nonaktif={nonaktif} placeholder="Statistik Daerah"
            petunjuk="Tanpa wilayah dan tahun. Kapital awal kata, kecuali kata tugas." />
          <Isian label="Anak judul" nilai={m.anakJudul} onUbah={(v) => set('anakJudul', opsional(v))} nonaktif={nonaktif} />
          <Isian label="Wilayah" nilai={m.wilayah} onUbah={(v) => set('wilayah', opsional(v))} nonaktif={nonaktif} placeholder="Kabupaten Contoh"
            petunjuk="Nama resmi MFD; kosongkan untuk lingkup nasional." />
          <Isian label="Tahun judul" nilai={m.tahunJudul} onUbah={(v) => set('tahunJudul', v)} wajib nonaktif={nonaktif} placeholder="2025, 2021–2023, atau 2022 dan 2023"
            periksa={(v) => (/\btahun\b/i.test(v) ? 'Hilangkan kata "Tahun"' : !v.trim() ? 'Tahun judul wajib diisi' : null)} />
          <Isian label="Judul lengkap manual" nilai={m.judulLengkap} onUbah={(v) => set('judulLengkap', opsional(v))} nonaktif={nonaktif}
            petunjuk="Isi hanya bila urutan judul–wilayah–tahun tidak cocok, mis. Kabupaten Contoh Dalam Angka 2025." />
          <Isian label="Tahun terbit" jenis="number" nilai={m.tahunTerbit} onUbah={(v) => set('tahunTerbit', Number(v) || m.tahunTerbit)} wajib nonaktif={nonaktif} />
        </div>

        <h3>Edisi</h3>
        <Centang label="Terbitan berseri (bervolume)" nilai={!!m.edisi} nonaktif={nonaktif}
          petunjuk="untuk buku rutin atau ber-ISSN; ditampilkan di bawah judul"
          onUbah={(v) => set('edisi', v ? { volume: 1, tahun: m.tahunTerbit } : undefined)} />
        {m.edisi && (
          <div className="grid-isian tiga">
            <Isian label="Volume" jenis="number" nilai={m.edisi.volume} nonaktif={nonaktif} onUbah={(v) => set('edisi', { ...m.edisi!, volume: Math.max(1, Number(v) || 1) })}
              petunjuk="Mulai 1, bertambah setiap tahun." />
            <Isian label="Nomor" jenis="number" nilai={m.edisi.nomor} nonaktif={nonaktif} onUbah={(v) => set('edisi', { ...m.edisi!, nomor: Number(v) || undefined })}
              petunjuk="Hanya bila terbit lebih dari sekali setahun." />
            <Isian label="Tahun edisi" jenis="number" nilai={m.edisi.tahun} nonaktif={nonaktif} onUbah={(v) => set('edisi', { ...m.edisi!, tahun: Number(v) || m.tahunTerbit })} />
          </div>
        )}
      </Bagian>

      <Bagian judul="Penomoran" keterangan="Katalog dan nomor publikasi dari Direktorat Diseminasi Statistik. ISSN untuk buku eksternal rutin; ISBN opsional untuk buku eksternal ad hoc.">
        <div className="grid-isian">
          <Isian label="Nomor katalog" nilai={m.katalog} onUbah={(v) => set('katalog', v)} wajib nonaktif={nonaktif} placeholder="1102001.3171" periksa={cekKatalog} normalisasi={rapiNomor} />
          <Isian label="Nomor publikasi" nilai={m.nomorPublikasi} onUbah={(v) => set('nomorPublikasi', v)} wajib nonaktif={nonaktif} placeholder="31710.25009" periksa={cekNomorPublikasi(m.tahunTerbit)} normalisasi={rapiNomor} />
          <Isian label="ISSN" nilai={m.issn} onUbah={(v) => set('issn', opsional(v))} nonaktif={nonaktif} placeholder="0000-0000" periksa={cekIssn} normalisasi={rapiIssn} />
          <Isian label="ISBN" nilai={m.isbn} onUbah={(v) => set('isbn', opsional(v))} nonaktif={nonaktif} placeholder="978-602-000-000-0" periksa={cekIsbn} normalisasi={rapiIsbn}
            petunjuk="Media PDF: pada formulir ISBN Perpusnas, judul diberi GMD [sumber elektronis]." />
          <Pilihan label="Sifat" nilai={m.sifat ?? 'eksternal'} nonaktif={nonaktif} onUbah={(v) => set('sifat', v)}
            opsi={[['eksternal', 'Eksternal (tampil di situs untuk publik)'], ['internal', 'Internal (akses terbatas)']]} />
          <Pilihan label="Periodisasi" nilai={m.periodisasi ?? 'rutin'} nonaktif={nonaktif} onUbah={(v) => set('periodisasi', v)}
            opsi={[['rutin', 'Rutin'], ['ad-hoc', 'Ad hoc']]} />
        </div>
        <Centang label="Garuda di kover" nilai={!!m.garuda} nonaktif={nonaktif} onUbah={(v) => set('garuda', v || undefined)}
          petunjuk="hanya buku eksternal pusat yang kata pengantarnya ditandatangani Kepala BPS" />
      </Bagian>

      <Bagian judul="Penerbit" keterangan="Nama dan alamat dicetak di kover belakang dan halaman katalog.">
        <div className="grid-isian">
          <Isian label="Nama penerbit" nilai={m.penerbit.nama} onUbah={(v) => setP('nama', v)} wajib nonaktif={nonaktif} placeholder="Badan Pusat Statistik Kabupaten Contoh" />
          <Isian label="Baris kedua nama di logo" nilai={m.penerbit.wilayah} onUbah={(v) => setP('wilayah', opsional(v))} nonaktif={nonaktif} placeholder="Kabupaten Contoh"
            petunjuk="BPS daerah: nama ditulis dua baris." />
          <Isian label="Kota (ibu kota)" nilai={m.penerbit.kota} onUbah={(v) => setP('kota', v)} wajib nonaktif={nonaktif} />
          <Isian label="Alamat" nilai={m.penerbit.alamat} onUbah={(v) => setP('alamat', v)} wajib nonaktif={nonaktif} />
          <Isian label="Kode pos" nilai={m.penerbit.kodePos} onUbah={(v) => setP('kodePos', opsional(v))} nonaktif={nonaktif} />
          <Isian label="Telepon" nilai={m.penerbit.telepon} onUbah={(v) => setP('telepon', opsional(v))} nonaktif={nonaktif} />
          <Isian label="Faks" nilai={m.penerbit.faks} onUbah={(v) => setP('faks', opsional(v))} nonaktif={nonaktif} />
          <Isian label="Situs" nilai={m.penerbit.situs} onUbah={(v) => setP('situs', opsional(v))} nonaktif={nonaktif} placeholder="https://contohkab.bps.go.id" />
          <Isian label="Surel" nilai={m.penerbit.surel} onUbah={(v) => setP('surel', opsional(v))} nonaktif={nonaktif} />
        </div>
      </Bagian>

      <Bagian judul="Halaman katalog" keterangan="Diisi nama unit, bukan nama orang. Nama orang dicantumkan di halaman tim penyusun.">
        <div className="grid-isian">
          <Isian label="Penyusun naskah" nilai={m.penyusunNaskah} onUbah={(v) => set('penyusunNaskah', v)} wajib nonaktif={nonaktif} />
          <Isian label="Penyunting" nilai={m.penyunting} onUbah={(v) => set('penyunting', v)} wajib nonaktif={nonaktif} />
          <Isian label="Pembuat kover" nilai={m.pembuatKover} onUbah={(v) => set('pembuatKover', v)} wajib nonaktif={nonaktif} />
          <Isian label="Sumber ilustrasi" nilai={m.sumberIlustrasi} onUbah={(v) => set('sumberIlustrasi', opsional(v))} nonaktif={nonaktif}
            petunjuk="Alamat situs untuk ilustrasi eksternal, atau nama unit pembuat." />
        </div>
      </Bagian>
    </>
  );
}

// ---------------------------------------------------------------------------

const FONT: Array<[string, string]> = [['Noto Serif', 'Noto Serif (serif)'], ['Noto Sans', 'Noto Sans (sans)'], ['Liberation Sans', 'Liberation Sans (setara Arial)']];

export function FormTampilan() {
  const { toko, k } = useEditor();
  const g: Gaya = k.data.gaya ?? {};
  const nonaktif = !boleh(k.peran, 'penyunting');
  const set = <K extends keyof Gaya>(f: K, v: Gaya[K]) => toko.ubah('gaya', { ...g, [f]: v });
  const kertas = typeof g.kertas === 'object' ? 'kustom' : g.kertas ?? 'A4';

  return (
    <Bagian judul="Tampilan" keterangan="Pilihan yang dibolehkan pedoman. Margin, penomoran halaman, dan urutan bagian menyesuaikan otomatis. Untuk seri berkala, ukuran dan orientasi dipertahankan minimal 10 tahun.">
      <div className="grid-isian">
        <Pilihan label="Tata letak" nilai={g.tataLetak ?? 'baku'} nonaktif={nonaktif}
          onUbah={(v) => toko.ubah('gaya', v === 'baku'
            ? { ...g, tataLetak: v }
            : v === 'majalah' || v === 'laporan' ? { ...g, tataLetak: v, penomoranTabelGambar: undefined, gayaTabel: undefined, ornamen: undefined }
            : { ...g, tataLetak: v, penomoranTabelGambar: 'per-subbab', gayaTabel: 'dalam-angka', ornamen: v === 'dalam-angka' ? 'sudut' : 'polos' })}
          opsi={[['baku', 'Baku'], ['dalam-angka', 'Seri Dalam Angka (kabupaten)'], ['dalam-angka-kecamatan', 'Seri Dalam Angka (kecamatan)'], ['majalah', 'Majalah dua kolom (Statistik Daerah)'], ['laporan', 'Laporan (Statistik Kesra)']]}
          petunjuk="Seri Dalam Angka: huruf sans, judul bagian kapital di tengah, running title di atas, satu tabel per halaman, tabel berlatar oranye." />
        <Pilihan label="Ukuran kertas" nilai={kertas} nonaktif={nonaktif}
          onUbah={(v) => set('kertas', v === 'kustom' ? { lebarCm: 20, tinggiCm: 20 } : v as 'A4')}
          opsi={[['A4', 'A4 (21 × 29,7 cm)'], ['A5', 'A5 (14,8 × 21 cm)'], ['B5-JIS', 'B5 JIS (18,2 × 25,7 cm)'], ['B5-ISO', 'B5 ISO (17,6 × 25 cm)'], ['kustom', 'Kustom']]} />
        {typeof g.kertas === 'object' && (
          <div className="grid-isian dua">
            <Isian label="Lebar (cm)" jenis="number" nilai={g.kertas.lebarCm} nonaktif={nonaktif} onUbah={(v) => set('kertas', { ...(g.kertas as any), lebarCm: Number(v) })} />
            <Isian label="Tinggi (cm)" jenis="number" nilai={g.kertas.tinggiCm} nonaktif={nonaktif} onUbah={(v) => set('kertas', { ...(g.kertas as any), tinggiCm: Number(v) })} />
          </div>
        )}
        <Pilihan label="Orientasi" nilai={g.orientasi ?? 'potret'} nonaktif={nonaktif} onUbah={(v) => set('orientasi', v)}
          opsi={[['potret', 'Potret (teks dominan)'], ['lanskap', 'Lanskap (tabel lebar, peta)']]}
          petunjuk="Tabel lebar di buku potret cukup ditandai halaman lanskap pada tabelnya." />
        <Pilihan label="Font teks" nilai={g.fontTeks ?? (g.tataLetak === 'dalam-angka' ? 'Noto Sans' : 'Noto Serif')} nonaktif={nonaktif} onUbah={(v) => set('fontTeks', v)} opsi={FONT} />
        <Pilihan label="Font judul" nilai={g.fontJudul ?? 'Noto Sans'} nonaktif={nonaktif} onUbah={(v) => set('fontJudul', v)} opsi={FONT} />
        <Pilihan label="Ukuran teks" nilai={String(g.ukuranTeksPt ?? '')} nonaktif={nonaktif}
          onUbah={(v) => set('ukuranTeksPt', v ? Number(v) : undefined)}
          opsi={[['', 'Otomatis menurut kertas'], ...['8', '8.5', '9', '9.5', '10', '10.5', '11'].map((x): [string, string] => [x, `${x.replace('.', ',')} pt`])]}
          petunjuk="Pedoman: 8–11 pt untuk pembaca dewasa." />
        <div className="isian">
          <label htmlFor="warna-aksen">Warna aksen</label>
          <input id="warna-aksen" type="color" value={g.warnaAksen ?? (g.tataLetak === 'dalam-angka' ? '#f79139' : '#1f5fa8')} disabled={nonaktif} onChange={(e) => set('warnaAksen', e.target.value)} />
          <small className="bantuan">Judul, nomor halaman, dan nomor tabel/gambar. Pastikan kontras cukup terhadap latar putih.</small>
        </div>
        <Pilihan label="Ornamen halaman" nilai={g.ornamen ?? 'polos'} nonaktif={nonaktif} onUbah={(v) => set('ornamen', v)}
          opsi={[['polos', 'Polos'], ['sudut', 'Lengkung di sudut atas, nomor halaman berlatar'], ['pita', 'Pita bergaris di kaki halaman']]} />
        <Pilihan label="Posisi nomor halaman dan running title" nilai={g.posisiFolio ?? 'footer'} nonaktif={nonaktif} onUbah={(v) => set('posisiFolio', v)}
          opsi={[['footer', 'Footer (bawah)'], ['margin-luar', 'Margin luar (tengah tepi halaman)'], ['header', 'Header (atas, kurang lazim)']]} />
        <Pilihan label="Nomor bab" nilai={g.nomorBab ?? 'arab'} nonaktif={nonaktif} onUbah={(v) => set('nomorBab', v)}
          opsi={[['arab', 'Arab (Bab 1, 2, 3)'], ['romawi', 'Romawi (Bab I, II, III)']]} petunjuk="Subbab selalu Arab bertitik: 1.1, 1.1.1." />
        <Pilihan label="Penomoran tabel dan gambar" nilai={g.penomoranTabelGambar ?? 'per-bab'} nonaktif={nonaktif} onUbah={(v) => set('penomoranTabelGambar', v)}
          opsi={[['per-bab', 'Per bab (Tabel 2.3)'], ['per-subbab', 'Per subbab (Tabel 2.1.3, gaya Dalam Angka)'], ['per-buku', 'Urut sepanjang buku (Tabel 7)']]} />
        <Pilihan label="Gaya tabel" nilai={g.gayaTabel ?? 'monokrom'} nonaktif={nonaktif} onUbah={(v) => set('gayaTabel', v)}
          opsi={[['monokrom', 'Monokrom bergaris horizontal'], ['warna', 'Bidang warna pada kepala'], ['tegas', 'Tegas: kepala berwarna penuh, baris berselang'], ['dalam-angka', 'Dalam Angka: kepala dan baris berwarna, tanpa garis']]} />
      </div>
      <Centang label='Tampilkan label "Bab N" di atas judul bab' nilai={g.labelBab ?? true} nonaktif={nonaktif} onUbah={(v) => set('labelBab', v)} />
      <Centang label="Pembatas bab otomatis" nilai={!!g.pembatasOtomatis} nonaktif={nonaktif} onUbah={(v) => set('pembatasOtomatis', v || undefined)}
        petunjuk="bab tanpa desain pembatas unggahan mendapat halaman warna aksen berisi nomor dan judul bab" />
    </Bagian>
  );
}

// ---------------------------------------------------------------------------

const SARAN_PERAN = ['Pengarah', 'Penanggung Jawab', 'Penyunting', 'Penulis Naskah', 'Pengolah Data', 'Penata Letak', 'Infografis', 'Penerjemah'];

export function FormTim() {
  const { toko, k } = useEditor();
  const tim = k.data.tim;
  const nonaktif = !boleh(k.peran, 'penyunting');
  const set = (t: PeranTim[]) => toko.ubah('tim', t);
  const ubahPeran = (i: number, p: Partial<PeranTim>) => set(tim.map((r, j) => (j === i ? { ...r, ...p } : r)));
  const geser = (i: number, arah: -1 | 1) => {
    const t = [...tim];
    [t[i], t[i + arah]] = [t[i + arah]!, t[i]!];
    set(t);
  };

  return (
    <Bagian judul="Tim penyusun" keterangan="Nama orang per peran, ditulis di halaman tim setelah katalog. Pengolah data wajib bila ada pengolahan; penerjemah wajib untuk publikasi dwibahasa. Gunakan gelar secara konsisten bila dipakai.">
      {tim.length === 0 && <Kosong judul="Belum ada peran" alasan="Halaman tim penyusun wajib ada." />}
      <ol className="daftar-peran">
        {tim.map((r, i) => (
          <li key={i} className="kartu">
            <div className="grid-isian dua">
              <Isian label="Peran" nilai={r.peran} onUbah={(v) => ubahPeran(i, { peran: v })} nonaktif={nonaktif} daftarSaran={SARAN_PERAN} wajib />
              <Isian label="Nama (satu per baris)" multibaris nilai={r.nama.join('\n')} nonaktif={nonaktif}
                onUbah={(v) => ubahPeran(i, { nama: v.split('\n') })} />
            </div>
            {!nonaktif && (
              <div className="aksi-kartu">
                <button type="button" onClick={() => geser(i, -1)} disabled={i === 0}>Naikkan</button>
                <button type="button" onClick={() => geser(i, 1)} disabled={i === tim.length - 1}>Turunkan</button>
                <button type="button" className="bahaya" onClick={() => set(tim.filter((_, j) => j !== i))}>Hapus peran</button>
              </div>
            )}
          </li>
        ))}
      </ol>
      {!nonaktif && <button type="button" onClick={() => set([...tim, { peran: '', nama: [''] }])}>+ Tambah peran</button>}
    </Bagian>
  );
}

// ---------------------------------------------------------------------------

function SuntingPengantar({ d, onUbah, nonaktif, kunciGen, judulBisaDiubah }: {
  d: Pengantar & { judul?: string }; onUbah: (p: Pengantar & { judul?: string }) => void; nonaktif: boolean; kunciGen: string; judulBisaDiubah?: boolean;
}) {
  return (
    <>
      {judulBisaDiubah && <Isian label="Judul bagian" nilai={d.judul ?? 'Kata Sambutan'} onUbah={(v) => onUbah({ ...d, judul: v })} nonaktif={nonaktif} />}
      <div className="isian">
        <label>Isi</label>
        <TeksKaya key={kunciGen} mode="paragraf" label="Isi" awal={paragrafKeDoc(d.paragraf)} nonaktif={nonaktif}
          onUbah={(doc) => onUbah({ ...d, paragraf: docKeParagraf(doc) })} />
      </div>
      <div className="grid-isian">
        <Isian label="Tempat" nilai={d.tempat} onUbah={(v) => onUbah({ ...d, tempat: opsional(v) })} nonaktif={nonaktif} petunjuk="Ibu kota terkait; kosong = kota penerbit." />
        <Isian label="Bulan dan tahun" nilai={d.bulanTahun} onUbah={(v) => onUbah({ ...d, bulanTahun: v })} wajib nonaktif={nonaktif} placeholder="Februari 2025"
          petunjuk="Paling lama satu bulan sebelum rilis." />
        <Isian label="Jabatan" nilai={d.jabatan} onUbah={(v) => onUbah({ ...d, jabatan: v })} wajib nonaktif={nonaktif} />
        <Isian label="Nama jelas" nilai={d.nama} onUbah={(v) => onUbah({ ...d, nama: v })} wajib nonaktif={nonaktif} petunjuk="Dicetak tebal, tanpa NIP." />
      </div>
      <div className="grid-slot">
        <SlotBerkas judul="Foto (opsional)" jalur={d.foto} penggunaan="foto" nonaktif={nonaktif} kosong="Tanpa foto"
          keterangan="Foto resmi penanda tangan, ditampilkan 3 × 4 cm di kiri blok tanda tangan."
          onPilih={(j) => onUbah({ ...d, foto: j })} onHapus={() => onUbah({ ...d, foto: undefined })} />
        <SlotBerkas judul="Tanda tangan (opsional)" jalur={d.tandaTangan} penggunaan="tanda-tangan" nonaktif={nonaktif} kosong="Ruang tanda tangan dibiarkan kosong"
          keterangan="Hanya pindaian tanda tangan resmi dengan izin pejabat yang bersangkutan. PNG transparan atau SVG."
          onPilih={(j) => onUbah({ ...d, tandaTangan: j })} onHapus={() => onUbah({ ...d, tandaTangan: undefined })} />
      </div>
    </>
  );
}

export function FormPengantar() {
  const { toko, k } = useEditor();
  const nonaktif = !boleh(k.peran, 'penyunting');
  const gen = (b: string) => `${b}-${k.generasi[b] ?? 0}`;
  return (
    <>
      <Bagian judul="Kata pengantar" keterangan="Daerah: ditandatangani kepala BPS daerah. Pusat eksternal: Kepala BPS. Pusat internal: pejabat minimal eselon II.">
        <SuntingPengantar d={k.data.kataPengantar} onUbah={(p) => toko.ubah('kataPengantar', p)} nonaktif={nonaktif} kunciGen={gen('kataPengantar')} />
      </Bagian>

      <Bagian judul="Bagian awal opsional">
        <Centang label="Kata sambutan" nilai={!!k.data.sambutan} nonaktif={nonaktif} petunjuk="untuk kerja sama eksternal; ditandatangani orang yang berbeda dari kata pengantar"
          onUbah={(v) => toko.ubah('sambutan', v ? { judul: 'Kata Sambutan', paragraf: [], bulanTahun: k.data.kataPengantar.bulanTahun, jabatan: '', nama: '' } : undefined)} />
        {k.data.sambutan && (
          <div className="kartu">
            <SuntingPengantar d={k.data.sambutan} onUbah={(p) => toko.ubah('sambutan', p)} nonaktif={nonaktif} kunciGen={gen('sambutan')} judulBisaDiubah />
          </div>
        )}
        <Centang label="Abstraksi" nilai={!!k.data.abstraksi} nonaktif={nonaktif} onUbah={(v) => toko.ubah('abstraksi', v ? [] : undefined)} />
        {k.data.abstraksi && (
          <TeksKaya key={gen('abstraksi')} mode="paragraf" label="Abstraksi" awal={paragrafKeDoc(k.data.abstraksi)} nonaktif={nonaktif}
            onUbah={(doc) => toko.ubah('abstraksi', docKeParagraf(doc))} />
        )}
        <Centang label="Penjelasan umum (legenda simbol baku)" nilai={!!k.data.penjelasanUmum} nonaktif={nonaktif}
          petunjuk="memuat arti simbol ..., –, ~0, NA, e, r, *, **, ***" onUbah={(v) => toko.ubah('penjelasanUmum', v)} />
        <SuntingSingkatan key={gen('singkatan')} nonaktif={nonaktif} />
      </Bagian>
    </>
  );
}

// ---------------------------------------------------------------------------

export function FormPenutup() {
  const { toko, k } = useEditor();
  const p: Penutup = k.data.penutup ?? {};
  const nonaktif = !boleh(k.peran, 'penyunting');
  const set = (ubah: Partial<Penutup>) => toko.ubah('penutup', { ...p, ...ubah });
  const gen = `penutup-${k.generasi.penutup ?? 0}`;
  const glosarium = p.glosarium ?? [];
  const lampiran = p.lampiran ?? [];

  return (
    <>
      <Bagian judul="Daftar pustaka" keterangan="Wajib untuk buku hasil kegiatan atau kajian statistik. Satu paragraf = satu rujukan, gaya Chicago author–date; judul buku/jurnal miring. Diurutkan menurut nama belakang penulis.">
        <TeksKaya key={`${gen}-pustaka`} mode="paragraf" label="Daftar pustaka" awal={paragrafKeDoc(p.daftarPustaka ?? [])} nonaktif={nonaktif}
          onUbah={(doc) => set({ daftarPustaka: docKeParagraf(doc) })} />
      </Bagian>

      <Bagian judul="Indeks" keterangan="Indeks subjek: tulis istilah yang diperkirakan dicari pembaca, satu per baris. Nomor halaman diisi otomatis dari setiap kemunculan istilah di isi bab (tidak membedakan huruf besar/kecil), lalu diurutkan menurut abjad.">
        <Isian label="Istilah indeks (satu per baris)" multibaris nonaktif={nonaktif}
          nilai={(p.indeks ?? []).join('\n')}
          onUbah={(v) => set({ indeks: v.trim() ? v.split('\n') : undefined })}
          petunjuk="Istilah yang tidak ditemukan di isi tidak dicetak." />
      </Bagian>

      <Bagian judul="Glosarium" keterangan="Opsional, untuk istilah yang perlu dijelaskan dan belum dicakup penjelasan teknis.">
        {glosarium.map((e, i) => (
          <div key={i} className="baris-glosarium">
            <Isian label="Istilah" nilai={e.istilah} nonaktif={nonaktif} onUbah={(v) => set({ glosarium: glosarium.map((x, j) => (j === i ? { ...x, istilah: v } : x)) })} />
            <Isian label="Definisi" nilai={typeof e.definisi === 'string' ? e.definisi : e.definisi.map((x) => x.teks).join('')} nonaktif={nonaktif}
              onUbah={(v) => set({ glosarium: glosarium.map((x, j) => (j === i ? { ...x, definisi: v } : x)) })} />
            {!nonaktif && <button type="button" className="bahaya" onClick={() => set({ glosarium: glosarium.filter((_, j) => j !== i) })}>Hapus</button>}
          </div>
        ))}
        {!nonaktif && <button type="button" onClick={() => set({ glosarium: [...glosarium, { istilah: '', definisi: '' }] })}>+ Tambah istilah</button>}
      </Bagian>

      <Bagian judul="Lampiran" keterangan="Bernomor Lampiran 1, 2, dan seterusnya. Publikasi hasil survei sebaiknya menyertakan kuesioner (versi kosong atau resmi publik).">
        {lampiran.map((l, i) => (
          <div key={i} className="kartu">
            <div className="baris-judul">
              <strong>Lampiran {i + 1}</strong>
              {!nonaktif && <button type="button" className="bahaya" onClick={() => set({ lampiran: lampiran.filter((_, j) => j !== i) })}>Hapus lampiran</button>}
            </div>
            <Isian label="Judul" nilai={l.judul} nonaktif={nonaktif} onUbah={(v) => set({ lampiran: lampiran.map((x, j) => (j === i ? { ...x, judul: v } : x)) })} />
            <SuntingBlok kunciGen={`${gen}-lampiran-${i}`} blok={l.blok} nonaktif={nonaktif} dalamLampiran
              onUbah={(blok) => set({ lampiran: lampiran.map((x, j) => (j === i ? { ...x, blok } : x)) })} />
          </div>
        ))}
        {!nonaktif && <button type="button" onClick={() => set({ lampiran: [...lampiran, { judul: '', blok: [] }] })}>+ Tambah lampiran</button>}
      </Bagian>
    </>
  );
}

const POSISI_TAMBAHAN: Array<[BagianTambahan['posisi'], string]> = [
  ['setelah-tim', 'Setelah tim penyusun (mis. Kontributor Data)'],
  ['setelah-penjelasan-umum', 'Setelah penjelasan umum (mis. Daftar Singkatan)'],
  ['sebelum-bab', 'Sebelum bab 1, halaman Arab (mis. Statistik Kunci)'],
];
const CONTOH_TAMBAHAN: Array<[string, BagianTambahan['posisi']]> = [
  ['Kontributor Data', 'setelah-tim'],
  ['Daftar Singkatan', 'setelah-penjelasan-umum'],
  ['Statistik Kunci', 'sebelum-bab'],
];

/** Bagian di luar susunan baku: masuk daftar isi, mulai halaman ganjil, tabel/gambar tanpa nomor. */
export function FormBagianTambahan() {
  const { toko, k } = useEditor();
  const nonaktif = !boleh(k.peran, 'penyunting');
  const daftar = k.data.bagianTambahan ?? [];
  const gen = `tambahan-${k.generasi.bagianTambahan ?? 0}`;
  const set = (baru: BagianTambahan[]) => toko.ubah('bagianTambahan', baru.length ? baru : undefined);
  const ubahSatu = (i: number, p: Partial<BagianTambahan>) => set(daftar.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const tambah = (judul: string, posisi: BagianTambahan['posisi']) => set([...daftar, { id: idBaru(), judul, posisi, blok: [] }]);
  const geser = (i: number, d: -1 | 1) => {
    const b = [...daftar];
    [b[i], b[i + d]] = [b[i + d]!, b[i]!];
    set(b);
  };
  const belumAda = CONTOH_TAMBAHAN.filter(([j]) => !daftar.some((x) => x.judul === j));

  return (
    <Bagian judul="Bagian tambahan" keterangan="Bagian di luar susunan baku, misalnya Kontributor Data, Daftar Singkatan, atau Statistik Kunci. Tiap bagian mulai di halaman ganjil dan masuk daftar isi. Tabel dan gambarnya tidak bernomor dan tidak masuk daftar tabel/gambar.">
      {daftar.length === 0 && <Kosong judul="Belum ada bagian tambahan" alasan="Tambahkan Kontributor Data, Daftar Singkatan, Statistik Kunci, atau bagian lain dengan tombol di bawah." />}
      {daftar.map((t, i) => (
        <div key={t.id} className="kartu">
          <div className="baris-judul">
            <strong>{t.judul || 'Tanpa judul'}</strong>
            {!nonaktif && (
              <span className="aksi">
                <button type="button" disabled={i === 0} onClick={() => geser(i, -1)} aria-label={`Naikkan ${t.judul}`}>↑</button>
                <button type="button" disabled={i === daftar.length - 1} onClick={() => geser(i, 1)} aria-label={`Turunkan ${t.judul}`}>↓</button>
                <button type="button" className="bahaya" onClick={() => set(daftar.filter((_, j) => j !== i))}>Hapus bagian</button>
              </span>
            )}
          </div>
          <div className="grid-isian">
            <Isian label="Judul" nilai={t.judul} wajib nonaktif={nonaktif} onUbah={(v) => ubahSatu(i, { judul: v })} />
            <Pilihan label="Letak" nilai={t.posisi} nonaktif={nonaktif} onUbah={(v) => ubahSatu(i, { posisi: v as BagianTambahan['posisi'] })} opsi={POSISI_TAMBAHAN} />
          </div>
          <SuntingBlok kunciGen={`${gen}-${t.id}`} blok={t.blok} nonaktif={nonaktif} tanpaNomor onUbah={(blok) => ubahSatu(i, { blok })} />
        </div>
      ))}
      {!nonaktif && (
        <div className="aksi">
          {belumAda.map(([j, pos]) => <button key={j} type="button" onClick={() => tambah(j, pos)}>+ {j}</button>)}
          <button type="button" onClick={() => tambah('', 'setelah-penjelasan-umum')}>+ Bagian lain</button>
        </div>
      )}
    </Bagian>
  );
}

/** Daftar singkatan: satu baris per entri, "SINGKATAN: kepanjangan" (titik dua atau tab, mis. tempelan dari Excel). Disimpan saat kolom ditinggalkan. */
function SuntingSingkatan({ nonaktif }: { nonaktif: boolean }) {
  const { toko, k } = useEditor();
  const awal = (k.data.singkatan ?? []).map((x) => `${x.singkatan}: ${x.kepanjangan}`).join('\n');
  const [teks, setTeks] = useState(awal);
  const baris = teks.split('\n').map((l) => l.trim()).filter(Boolean);
  const tanpaPemisah = baris.filter((l) => !/[:\t]/.test(l));
  const simpan = () => {
    const isi = baris.filter((l) => /[:\t]/.test(l)).map((l) => {
      const i = l.search(/[:\t]/);
      return { singkatan: l.slice(0, i).trim(), kepanjangan: l.slice(i + 1).trim() };
    }).filter((x) => x.singkatan && x.kepanjangan);
    toko.ubah('singkatan', isi.length ? isi : undefined);
  };
  return (
    <div className="isian">
      <label htmlFor="isian-singkatan">Daftar singkatan</label>
      <textarea id="isian-singkatan" rows={6} value={teks} disabled={nonaktif} placeholder={'BPS: Badan Pusat Statistik\nDPRD: Dewan Perwakilan Rakyat Daerah'}
        aria-describedby="bantuan-singkatan" onChange={(e) => setTeks(e.target.value)} onBlur={simpan} />
      <small id="bantuan-singkatan" className="bantuan">
        Satu baris per singkatan: <code>SINGKATAN: kepanjangan</code> (atau tempel dua kolom dari Excel). Kosongkan bila tidak dipakai. Tercetak setelah Penjelasan Umum.
        {baris.length > 0 && ` ${baris.length - tanpaPemisah.length} entri.`}
      </small>
      {tanpaPemisah.length > 0 && <small className="pesan-galat" role="status">{tanpaPemisah.length} baris tanpa titik dua atau tab tidak disimpan: "{tanpaPemisah[0]}"</small>}
    </div>
  );
}
