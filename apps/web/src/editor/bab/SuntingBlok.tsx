// Editor blok mengalir: narasi (paragraf, subjudul, daftar) diketik seperti di
// pengolah kata; tabel, gambar, sorotan, dan pindah halaman berupa kartu di antaranya.
import { EditorRumus, rumusBaru } from './EditorRumus.tsx';
import { useEffect, useRef, useState } from 'react';
import type { Blok, BlokGambar, BlokTabel } from '@publikasi-bps/model';
import { useUrungkan } from '../../komponen.tsx';
import { TeksKaya, blokKeDoc, docKeBlok, paragrafKeDoc, docKeParagraf } from './TeksKaya.tsx';
import { EditorTabel, tabelBaru } from './EditorTabel.tsx';
import { EditorGambar } from './EditorGambar.tsx';
import { EditorGrafik, grafikBaru } from './EditorGrafik.tsx';
import { Isian } from '../../komponen.tsx';

type Segmen =
  | { kunci: string; jenis: 'teks'; blok: Blok[] }
  | { kunci: string; jenis: 'kartu'; blok: Blok };

const NARASI = new Set(['paragraf', 'subjudul', 'daftar']);
let urut = 0;
const kunciBaru = () => `s${++urut}`;

function keSegmen(blok: Blok[]): Segmen[] {
  const s: Segmen[] = [];
  for (const b of blok) {
    const akhir = s.at(-1);
    if (NARASI.has(b.tipe)) {
      if (akhir?.jenis === 'teks') akhir.blok.push(b);
      else s.push({ kunci: kunciBaru(), jenis: 'teks', blok: [b] });
    } else s.push({ kunci: kunciBaru(), jenis: 'kartu', blok: b });
  }
  if (!s.length || s.at(-1)!.jenis === 'kartu') s.push({ kunci: kunciBaru(), jenis: 'teks', blok: [] });
  return s;
}

// Gambar yang belum dipilih berkasnya tetap tampil di editor, tetapi belum disimpan.
const rata = (s: Segmen[]): Blok[] =>
  s.flatMap((x) => (x.jenis === 'teks' ? x.blok : x.blok.tipe === 'gambar' && !x.blok.berkas ? [] : [x.blok]));

interface Props {
  blok: Blok[];
  onUbah: (b: Blok[]) => void;
  nonaktif?: boolean;
  /** Ganti nilai ini untuk memuat ulang dari `blok` (mis. saat data diganti dari server). */
  kunciGen: string;
  dalamLampiran?: boolean;
  /** Bagian tambahan: tabel dan gambar tidak bernomor. */
  tanpaNomor?: boolean;
}

export function SuntingBlok({ blok, onUbah, nonaktif, kunciGen, dalamLampiran, tanpaNomor }: Props) {
  const [segmen, setSegmen] = useState(() => keSegmen(blok));
  const gen = useRef(kunciGen);
  const { tawarkan, elemen } = useUrungkan();
  useEffect(() => {
    if (gen.current !== kunciGen) { gen.current = kunciGen; setSegmen(keSegmen(blok)); }
  }, [kunciGen, blok]);

  const ubah = (s: Segmen[]) => { setSegmen(s); onUbah(rata(s)); };
  const ganti = (i: number, x: Segmen) => ubah(segmen.map((y, j) => (j === i ? x : y)));

  const sisipkan = (i: number, b: Blok | 'teks') => {
    const s = [...segmen];
    s.splice(i, 0, b === 'teks' ? { kunci: kunciBaru(), jenis: 'teks', blok: [] } : { kunci: kunciBaru(), jenis: 'kartu', blok: b });
    // Kartu di akhir diikuti narasi kosong agar penulisan bisa langsung dilanjutkan.
    if (b !== 'teks' && i === segmen.length) s.push({ kunci: kunciBaru(), jenis: 'teks', blok: [] });
    ubah(s);
  };
  const hapus = (i: number) => {
    const lama = segmen;
    ubah(segmen.filter((_, j) => j !== i));
    tawarkan(`${namaBlok(segmen[i]!)} dihapus.`, () => ubah(lama));
  };
  const geser = (i: number, arah: -1 | 1) => {
    const s = [...segmen];
    const j = i + arah;
    if (j < 0 || j >= s.length) return;
    [s[i], s[j]] = [s[j]!, s[i]!];
    ubah(s);
  };

  return (
    <div className="sunting-blok">
      {segmen.map((x, i) => (
        <div key={x.kunci} className={`segmen ${x.jenis}`}>
          {!nonaktif && <Sisipkan onPilih={(b) => sisipkan(i, b)} />}
          {x.jenis === 'teks' ? (
            <TeksKaya mode="narasi" label="Narasi" awal={blokKeDoc(x.blok)} nonaktif={nonaktif}
              onUbah={(doc) => ganti(i, { ...x, blok: docKeBlok(doc) })} />
          ) : (
            <div className="kartu-blok">
              <div className="kepala-kartu">
                <span className="jenis-kartu">{namaBlok(x)}{dalamLampiran && x.blok.tipe === 'tabel' ? ' (tanpa nomor di lampiran)' : tanpaNomor && ['tabel', 'gambar', 'grafik'].includes(x.blok.tipe) ? ' (tanpa nomor)' : ''}</span>
                {!nonaktif && (
                  <span className="aksi-kartu">
                    <button type="button" onClick={() => geser(i, -1)} disabled={i === 0}>Naikkan</button>
                    <button type="button" onClick={() => geser(i, 1)} disabled={i === segmen.length - 1}>Turunkan</button>
                    <button type="button" className="bahaya" onClick={() => hapus(i)}>Hapus</button>
                  </span>
                )}
              </div>
              <Kartu blok={x.blok} nonaktif={nonaktif} onUbah={(b) => ganti(i, { ...x, blok: b })} />
            </div>
          )}
        </div>
      ))}
      {!nonaktif && <Sisipkan onPilih={(b) => sisipkan(segmen.length, b)} akhir />}
      {elemen}
    </div>
  );
}

function namaBlok(s: Segmen) {
  if (s.jenis === 'teks') return 'Narasi';
  return ({ tabel: 'Tabel', gambar: 'Gambar', grafik: 'Grafik', sorotan: 'Sorotan', rumus: 'Rumus', 'pindah-halaman': 'Pindah halaman' } as Record<string, string>)[s.blok.tipe] ?? s.blok.tipe;
}

function Kartu({ blok, onUbah, nonaktif }: { blok: Blok; onUbah: (b: Blok) => void; nonaktif?: boolean }) {
  switch (blok.tipe) {
    case 'tabel': return <EditorTabel tabel={blok} onUbah={onUbah} nonaktif={nonaktif} />;
    case 'gambar': return <EditorGambar gambar={blok} onUbah={onUbah} nonaktif={nonaktif} />;
    case 'grafik': return <EditorGrafik grafik={blok} onUbah={onUbah} nonaktif={nonaktif} />;
    case 'sorotan': return (
      <div className="sorotan-edit">
        <Isian label="Judul sorotan" nilai={blok.judul} nonaktif={nonaktif} onUbah={(v) => onUbah({ ...blok, judul: v || undefined })} placeholder="Sorotan" />
        <TeksKaya mode="paragraf" label="Isi sorotan" ringkas awal={paragrafKeDoc(blok.teks)} nonaktif={nonaktif}
          onUbah={(doc) => onUbah({ ...blok, teks: docKeParagraf(doc) })} />
      </div>
    );
    case 'rumus': return <EditorRumus rumus={blok} onUbah={onUbah} nonaktif={nonaktif} />;
    case 'pindah-halaman': return <p className="redup kecil">Isi berikutnya mulai di halaman baru.</p>;
    default: return null;
  }
}

function Sisipkan({ onPilih, akhir }: { onPilih: (b: Blok | 'teks') => void; akhir?: boolean }) {
  const [buka, setBuka] = useState(false);
  const pilih = (b: Blok | 'teks') => { onPilih(b); setBuka(false); };
  const gambar: BlokGambar = { tipe: 'gambar', judul: '', berkas: '' as any, lebar: 'penuh' };
  const tabel: BlokTabel = tabelBaru();
  return (
    <div className={`sisipkan ${akhir ? 'akhir' : ''} ${buka ? 'buka' : ''}`}>
      {buka ? (
        <div className="menu-sisip" role="menu">
          <button type="button" role="menuitem" onClick={() => pilih('teks')}>Narasi</button>
          <button type="button" role="menuitem" onClick={() => pilih(tabel)}>Tabel</button>
          <button type="button" role="menuitem" onClick={() => pilih(grafikBaru())}>Grafik dari data</button>
          <button type="button" role="menuitem" onClick={() => pilih(gambar)}>Gambar atau infografis (berkas)</button>
          <button type="button" role="menuitem" onClick={() => pilih({ tipe: 'sorotan', judul: 'Sorotan', teks: [] })}>Sorotan</button>
          <button type="button" role="menuitem" onClick={() => pilih(rumusBaru())}>Rumus</button>
          <button type="button" role="menuitem" onClick={() => pilih({ tipe: 'pindah-halaman' })}>Pindah halaman</button>
          <button type="button" onClick={() => setBuka(false)}>Batal</button>
        </div>
      ) : (
        <button type="button" className="tombol-sisip" onClick={() => setBuka(true)} aria-label="Sisipkan blok di sini">+ Sisipkan</button>
      )}
    </div>
  );
}
