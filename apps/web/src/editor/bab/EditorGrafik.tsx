// Editor grafik dari data. Pengguna memilih jenis dan mengisi data; template
// menggambar grafik vektor dengan font, warna, dan format angka publikasi.
import { useState } from 'react';
import type { BlokGrafik } from '@publikasi-bps/model';
import { Centang, Dialog, Isian, Pilihan } from '../../komponen.tsx';
import { SelAngka, parseTsv, tafsir, type FormatAngka } from './EditorTabel.tsx';

type Jenis = BlokGrafik['jenis'];

const JENIS: Array<[Jenis, string]> = [
  ['batang', 'Batang: membandingkan kategori'],
  ['batang-horizontal', 'Batang horizontal: label kategori panjang atau banyak'],
  ['batang-bertumpuk', 'Batang bertumpuk: komposisi bagian dari keseluruhan'],
  ['garis', 'Garis: perubahan menurut waktu'],
  ['lingkaran', 'Lingkaran: komposisi satu seri (maks. ±6 kategori)'],
  ['donat', 'Donat: komposisi satu seri, total di tengah'],
];

export function grafikBaru(): BlokGrafik {
  return { tipe: 'grafik', jenis: 'batang', judul: '', kategori: ['2023', '2024'], seri: [{ nama: 'Seri 1', nilai: [null, null] }] };
}

/** Nilai grafik hanya angka; simbol atau teks lain dianggap kosong. */
const angka = (v: number | string | null) => (typeof v === 'number' ? v : null);

export function EditorGrafik({ grafik, onUbah, nonaktif }: { grafik: BlokGrafik; onUbah: (g: BlokGrafik) => void; nonaktif?: boolean }) {
  const [format, setFormat] = useState<FormatAngka>('id');
  const [tempel, setTempel] = useState(false);
  const set = (p: Partial<BlokGrafik>) => onUbah({ ...grafik, ...p });
  const nk = grafik.kategori.length;
  const lingkaran = grafik.jenis === 'lingkaran' || grafik.jenis === 'donat';

  const ubahNilai = (s: number, i: number, v: number | null) =>
    set({ seri: grafik.seri.map((x, j) => (j === s ? { ...x, nilai: Array.from({ length: nk }, (_, k) => (k === i ? v : x.nilai[k] ?? null)) } : x)) });
  const tambahKategori = () => set({ kategori: [...grafik.kategori, ''], seri: grafik.seri.map((x) => ({ ...x, nilai: [...x.nilai, null] })) });
  const hapusKategori = (i: number) => set({ kategori: grafik.kategori.filter((_, k) => k !== i), seri: grafik.seri.map((x) => ({ ...x, nilai: x.nilai.filter((_, k) => k !== i) })) });

  return (
    <div className="editor-tabel">
      <Isian label="Judul grafik" nilai={grafik.judul} nonaktif={nonaktif} wajib onUbah={(v) => set({ judul: v })}
        petunjuk="Apa, di mana, kapan, dan satuan; tanpa titik di akhir. Ditampilkan di bawah grafik sebagai Gambar x.y."
        periksa={(v) => (!v.trim() ? 'Judul grafik wajib diisi' : /\.\s*$/.test(v) ? 'Hapus titik di akhir judul' : null)} />
      <div className="grid-isian">
        <Pilihan label="Jenis grafik" nilai={grafik.jenis} opsi={JENIS} nonaktif={nonaktif} onUbah={(v) => set({ jenis: v })}
          petunjuk="Pilih sesuai pertanyaan yang dijawab (Pedoman Gbr. 41)." />
        <Isian label="Satuan sumbu nilai" nilai={grafik.satuan} nonaktif={nonaktif} onUbah={(v) => set({ satuan: v || undefined })} placeholder="persen" />
        <Pilihan label="Desimal label" nilai={String(grafik.desimal ?? '')} nonaktif={nonaktif}
          onUbah={(v) => set({ desimal: v === '' ? undefined : Number(v) })}
          opsi={[['', 'Mengikuti sumbu'], ['0', '0'], ['1', '1'], ['2', '2'], ['3', '3']]} />
        <Pilihan label="Lebar" nilai={grafik.lebar ?? 'penuh'} nonaktif={nonaktif} onUbah={(v) => set({ lebar: v })}
          opsi={[['penuh', 'Penuh'], ['tiga-perempat', 'Tiga perempat'], ['setengah', 'Setengah']]} />
      </div>
      {lingkaran
        ? <p className="redup kecil">Grafik {grafik.jenis} memakai seri pertama; persentase dihitung otomatis dan nilai tampil di legenda. Nilai harus positif; batasi ±6 kategori, gabungkan sisanya menjadi "Lainnya".</p>
        : <Centang label="Tampilkan nilai pada batang/titik" nilai={!!grafik.labelNilai} nonaktif={nonaktif} onUbah={(v) => set({ labelNilai: v || undefined })} />}

      <div className="bilah-tabel">
        <label className="kecil">Format angka saat mengetik/menempel{' '}
          <select value={format} onChange={(e) => setFormat(e.target.value as FormatAngka)}>
            <option value="id">Indonesia (1.234,5)</option>
            <option value="en">Inggris (1,234.5)</option>
          </select>
        </label>
        {!nonaktif && <button type="button" onClick={() => setTempel(true)}>Tempel data dari Excel</button>}
      </div>

      <div className="grid-tabel-bungkus">
        <table className="grid-tabel">
          <thead>
            <tr>
              <th>Kategori</th>
              {grafik.seri.map((s, j) => (
                <th key={j}><div className="sel-seri">
                  <input aria-label={`Nama seri ${j + 1}`} value={s.nama} disabled={nonaktif}
                    onChange={(e) => set({ seri: grafik.seri.map((x, k) => (k === j ? { ...x, nama: e.target.value } : x)) })} />
                  {!nonaktif && grafik.seri.length > 1 && (
                    <button type="button" className="ikon bahaya" aria-label={`Hapus seri ${s.nama}`} title="Hapus seri"
                      onClick={() => set({ seri: grafik.seri.filter((_, k) => k !== j) })}>×</button>
                  )}
                </div></th>
              ))}
              <th aria-label="Aksi baris" />
            </tr>
          </thead>
          <tbody>
            {grafik.kategori.map((k, i) => (
              <tr key={i}>
                <td className="sel-stub">
                  <input aria-label={`Kategori ${i + 1}`} value={k} disabled={nonaktif}
                    onChange={(e) => set({ kategori: grafik.kategori.map((x, j) => (j === i ? e.target.value : x)) })} />
                </td>
                {grafik.seri.map((s, j) => (
                  <td key={j}><SelAngka nilai={s.nilai[i] ?? null} format={format} r={i} c={j} nonaktif={nonaktif} onUbah={(v) => ubahNilai(j, i, angka(v))} /></td>
                ))}
                <td className="aksi-baris">
                  {!nonaktif && nk > 1 && <button type="button" className="ikon bahaya" aria-label="Hapus kategori" title="Hapus kategori" onClick={() => hapusKategori(i)}>×</button>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!nonaktif && (
        <div className="aksi" style={{ justifyContent: 'flex-start' }}>
          <button type="button" onClick={tambahKategori}>+ Kategori</button>
          <button type="button" disabled={grafik.seri.length >= 8}
            onClick={() => set({ seri: [...grafik.seri, { nama: `Seri ${grafik.seri.length + 1}`, nilai: Array(nk).fill(null) }] })}>+ Seri</button>
        </div>
      )}
      <p className="redup kecil">Seri dibedakan dengan warna sekaligus gaya garis dan penanda, agar tetap terbaca oleh pembaca buta warna. Batasi jumlah seri.</p>

      {!lingkaran && <Centang label="Garis acuan (tolok ukur)" nilai={!!grafik.garisAcuan} nonaktif={nonaktif}
        petunjuk="mis. rata-rata provinsi atau target"
        onUbah={(v) => set({ garisAcuan: v ? { nilai: 0, label: 'Acuan' } : undefined })} />}
      {!lingkaran && grafik.garisAcuan && (
        <div className="grid-isian dua">
          <Isian label="Label acuan" nilai={grafik.garisAcuan.label} nonaktif={nonaktif} onUbah={(v) => set({ garisAcuan: { ...grafik.garisAcuan!, label: v } })} />
          <Isian label="Nilai acuan" nilai={String(grafik.garisAcuan.nilai).replace('.', ',')} nonaktif={nonaktif}
            onUbah={(v) => { const n = angka(tafsir(v, 'id')); if (n !== null) set({ garisAcuan: { ...grafik.garisAcuan!, nilai: n } }); }} />
        </div>
      )}

      <Isian label="Catatan (satu per baris)" multibaris nonaktif={nonaktif}
        nilai={(grafik.catatan ?? []).map((c) => (typeof c === 'string' ? c : c.map((p) => p.teks).join(''))).join('\n')}
        onUbah={(v) => set({ catatan: v.trim() ? v.split('\n') : undefined })} />
      <Isian label="Sumber" nilai={grafik.sumber} nonaktif={nonaktif} onUbah={(v) => set({ sumber: v || undefined })}
        placeholder="Badan Pusat Statistik, Survei Angkatan Kerja Nasional Agustus 2024" />

      {tempel && <TempelData format={format} onTutup={() => setTempel(false)} onTempel={(kategori, seri) => { set({ kategori, seri }); setTempel(false); }} />}
    </div>
  );
}

function TempelData({ format, onTutup, onTempel }: { format: FormatAngka; onTutup: () => void; onTempel: (k: string[], s: BlokGrafik['seri']) => void }) {
  const [teks, setTeks] = useState('');
  const data = parseTsv(teks);
  const kirim = () => {
    const [kepala, ...isi] = data;
    const ns = Math.min(8, Math.max(...data.map((d) => d.length)) - 1);
    onTempel(
      isi.map((d) => (d[0] ?? '').trim()),
      Array.from({ length: ns }, (_, j) => ({ nama: kepala![j + 1]?.trim() || `Seri ${j + 1}`, nilai: isi.map((d) => angka(tafsir(d[j + 1] ?? '', format))) })),
    );
  };
  return (
    <Dialog judul="Tempel data grafik" onTutup={onTutup} lebar={720}>
      <p className="redup">Salin rentang dari Excel: kolom pertama kategori (mis. tahun), baris pertama nama seri. Data grafik saat ini akan diganti.</p>
      <textarea className="area-tempel" value={teks} onChange={(e) => setTeks(e.target.value)} rows={10} aria-label="Data grafik" placeholder={'Tahun\tLaki-laki\tPerempuan\n2023\t5,31\t4,42'} />
      <p className="kecil">{data.length > 1 ? `${data.length - 1} kategori, ${Math.max(...data.map((d) => d.length)) - 1} seri terbaca.` : 'Belum ada data.'}</p>
      <div className="aksi"><button type="button" onClick={onTutup}>Batal</button><button type="button" className="utama" disabled={data.length < 2} onClick={kirim}>Ganti data grafik</button></div>
    </Dialog>
  );
}
