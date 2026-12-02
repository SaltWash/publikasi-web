// Editor tabel BPS. Pengguna mengisi judul, kepala kolom, isi, catatan, dan
// sumber; nomor tabel, nomor kolom (1)…(n), garis, dan format angka diatur template.
import { useEffect, useState } from 'react';
import type { BlokTabel, SelKepala } from '@publikasi-bps/model';
import { Centang, Dialog, Isian } from '../../komponen.tsx';

type NilaiSel = number | string | null;
export type FormatAngka = 'id' | 'en';

interface ModelKepala { kolom: string[]; grup: Array<{ teks: string; mulai: number; rentang: number }> }

export function tabelBaru(): BlokTabel {
  return {
    tipe: 'tabel', judul: '', judulStub: 'Uraian',
    kepala: [[{ teks: 'Kolom 1' }, { teks: 'Kolom 2' }]],
    baris: [{ stub: '', nilai: [null, null] }],
    sumber: '',
  };
}

/** Kepala satu baris, atau dua baris dengan kelompok kolom. Selain itu null (kepala kustom). */
function dariKepala(kepala: SelKepala[][]): ModelKepala | null {
  if (kepala.length === 1) {
    if (kepala[0]!.some((c) => (c.rentangKolom ?? 1) > 1)) return null;
    return { kolom: kepala[0]!.map((c) => c.teks), grup: [] };
  }
  if (kepala.length === 2) {
    const kolom: string[] = [];
    const grup: ModelKepala['grup'] = [];
    let j = 0;
    for (const c of kepala[0]!) {
      const r = c.rentangKolom ?? 1;
      if ((c.rentangBaris ?? 1) === 2 && r === 1) kolom.push(c.teks);
      else if (r > 1 && (c.rentangBaris ?? 1) === 1) {
        grup.push({ teks: c.teks, mulai: kolom.length, rentang: r });
        for (let x = 0; x < r; x++) kolom.push(kepala[1]![j++]?.teks ?? '');
      } else return null;
    }
    return j === kepala[1]!.length ? { kolom, grup } : null;
  }
  return null;
}

function keKepala(m: ModelKepala): SelKepala[][] {
  if (!m.grup.length) return [m.kolom.map((teks) => ({ teks }))];
  const atas: SelKepala[] = [];
  const bawah: SelKepala[] = [];
  for (let i = 0; i < m.kolom.length;) {
    const g = m.grup.find((x) => x.mulai === i);
    if (g) {
      atas.push({ teks: g.teks, rentangKolom: g.rentang });
      for (let x = 0; x < g.rentang; x++) bawah.push({ teks: m.kolom[i + x]! });
      i += g.rentang;
    } else {
      atas.push({ teks: m.kolom[i]!, rentangBaris: 2 });
      i++;
    }
  }
  return [atas, bawah];
}

const jumlahKolom = (kepala: SelKepala[][]) => kepala[0]!.reduce((s, c) => s + (c.rentangKolom ?? 1), 0);

/** Teks yang dapat disunting untuk nilai sel (angka tanpa pemisah ribuan). */
function tampil(v: NilaiSel, f: FormatAngka) {
  if (v === null || v === undefined) return '';
  if (typeof v === 'number') return f === 'id' ? String(v).replace('.', ',') : String(v);
  return v;
}

/** Tafsirkan ketikan atau tempelan: angka → number, simbol ("...", "–", "NA") → string. */
export function tafsir(s: string, f: FormatAngka): NilaiSel {
  const t = s.trim().replace(/ /g, '').replace(/^−/, '-');
  if (t === '') return null;
  const ribuan = f === 'id' ? /\./g : /,/g;
  const bersih = t.replace(/\s/g, '').replace(ribuan, '');
  const desimal = f === 'id' ? bersih.replace(',', '.') : bersih;
  if (/^-?\d+(\.\d+)?$/.test(desimal)) return Number(desimal);
  if (t === '-') return '–'; // tanda hubung tunggal = nol mutlak
  return t;
}

export function parseTsv(teks: string): string[][] {
  const baris = teks.replace(/\r/g, '').split('\n');
  while (baris.length && baris.at(-1) === '') baris.pop();
  return baris.map((b) => b.split('\t'));
}

export function SelAngka({ nilai, format, onUbah, r, c, nonaktif }: { nilai: NilaiSel; format: FormatAngka; onUbah: (v: NilaiSel) => void; r: number; c: number; nonaktif?: boolean }) {
  const [teks, setTeks] = useState(tampil(nilai, format));
  const [fokus, setFokus] = useState(false);
  useEffect(() => { if (!fokus) setTeks(tampil(nilai, format)); }, [nilai, format, fokus]);
  return (
    <input className="sel-angka" value={teks} data-r={r} data-c={c} disabled={nonaktif} aria-label={`Baris ${r + 1}, kolom ${c + 2}`}
      onFocus={() => setFokus(true)}
      onChange={(e) => setTeks(e.target.value)}
      onBlur={() => { setFokus(false); onUbah(tafsir(teks, format)); }} />
  );
}

export function EditorTabel({ tabel, onUbah, nonaktif }: { tabel: BlokTabel; onUbah: (t: BlokTabel) => void; nonaktif?: boolean }) {
  const [format, setFormat] = useState<FormatAngka>('id');
  const [tempel, setTempel] = useState(false);
  const model = dariKepala(tabel.kepala);
  const n = jumlahKolom(tabel.kepala);
  const set = (p: Partial<BlokTabel>) => onUbah({ ...tabel, ...p });

  const setModel = (m: ModelKepala) => {
    const nBaru = m.kolom.length;
    set({
      kepala: keKepala(m),
      baris: tabel.baris.map((b) => ({ ...b, nilai: Array.from({ length: nBaru }, (_, i) => b.nilai[i] ?? null) })),
      desimal: tabel.desimal ? Array.from({ length: nBaru }, (_, i) => tabel.desimal![i] ?? 0) : undefined,
    });
  };

  const ubahBaris = (r: number, p: Partial<BlokTabel['baris'][number]>) => set({ baris: tabel.baris.map((b, i) => (i === r ? { ...b, ...p } : b)) });
  const ubahSel = (r: number, c: number, v: NilaiSel) => ubahBaris(r, { nilai: tabel.baris[r]!.nilai.map((x, i) => (i === c ? v : x)) });

  // Tempel blok sel dari Excel/Spreadsheet mulai sel yang sedang fokus (c = -1 untuk uraian).
  const onPaste = (e: React.ClipboardEvent) => {
    if (nonaktif || !model) return;
    const el = e.target as HTMLElement;
    if (el.dataset.r === undefined) return;
    const data = parseTsv(e.clipboardData.getData('text/plain'));
    if (data.length <= 1 && (data[0]?.length ?? 0) <= 1) return; // tempel satu nilai: biarkan bawaan
    e.preventDefault();
    const r0 = Number(el.dataset.r), c0 = Number(el.dataset.c);
    const lebar = Math.max(...data.map((d) => d.length));
    const kolomBaru = Math.max(n, c0 + lebar - (c0 < 0 ? 1 : 0));
    const kolom = [...model.kolom];
    while (kolom.length < kolomBaru) kolom.push(`Kolom ${kolom.length + 1}`);
    const baris = tabel.baris.map((b) => ({ ...b, nilai: Array.from({ length: kolom.length }, (_, i) => b.nilai[i] ?? null) }));
    data.forEach((d, i) => {
      const r = r0 + i;
      while (baris.length <= r) baris.push({ stub: '', nilai: Array(kolom.length).fill(null) });
      d.forEach((s, j) => {
        const c = c0 + j;
        if (c === -1) baris[r]!.stub = s.trim();
        else if (c >= 0) baris[r]!.nilai[c] = tafsir(s, format);
      });
    });
    onUbah({ ...tabel, kepala: keKepala({ ...model, kolom }), baris });
  };

  return (
    <div className="editor-tabel">
      <Isian label="Judul tabel" nilai={tabel.judul} nonaktif={nonaktif} onUbah={(v) => set({ judul: v })} wajib
        petunjuk="Apa, di mana, kapan, dan satuan; satuan sebelum waktu, mis. … di Kabupaten Contoh (jiwa), 2024. Tanpa titik di akhir."
        periksa={(v) => (!v.trim() ? 'Judul tabel wajib diisi' : /\.\s*$/.test(v) ? 'Hapus titik di akhir judul' : null)} />

      {model ? (
        <EditorKepala model={model} judulStub={tabel.judulStub} nonaktif={nonaktif} onModel={setModel} onStub={(v) => set({ judulStub: v })} />
      ) : (
        <p className="pesan-info">Kepala tabel ini lebih dari dua tingkat; isinya dipertahankan apa adanya.</p>
      )}

      <div className="bilah-tabel">
        <label className="kecil">Format angka saat mengetik/menempel{' '}
          <select value={format} onChange={(e) => setFormat(e.target.value as FormatAngka)}>
            <option value="id">Indonesia (1.234,5)</option>
            <option value="en">Inggris (1,234.5)</option>
          </select>
        </label>
        {!nonaktif && model && <button type="button" onClick={() => setTempel(true)}>Tempel tabel utuh dari Excel</button>}
      </div>

      <div className="grid-tabel-bungkus" onPaste={onPaste}>
        <table className="grid-tabel">
          <thead>
            <tr>
              <th>{tabel.judulStub || 'Uraian'}</th>
              {Array.from({ length: n }, (_, c) => <th key={c}>{model?.kolom[c] ?? `(${c + 2})`}</th>)}
              <th aria-label="Aksi baris" />
            </tr>
            <tr className="baris-desimal">
              <td className="redup kecil">Desimal</td>
              {Array.from({ length: n }, (_, c) => (
                <td key={c}>
                  <select aria-label={`Jumlah desimal kolom ${c + 2}`} disabled={nonaktif} value={tabel.desimal?.[c] ?? ''}
                    onChange={(e) => {
                      const d = Array.from({ length: n }, (_, i) => tabel.desimal?.[i] ?? 0);
                      d[c] = Number(e.target.value || 0);
                      set({ desimal: d });
                    }}>
                    <option value="">apa adanya</option>
                    {[0, 1, 2, 3].map((x) => <option key={x} value={x}>{x}</option>)}
                  </select>
                </td>
              ))}
              <td />
            </tr>
          </thead>
          <tbody>
            {tabel.baris.map((b, r) => (
              <tr key={r} className={b.tebal ? 'tebal' : ''}>
                <td className="sel-stub" style={{ paddingLeft: `${(b.tingkat ?? 0) * 1.2 + 0.3}em` }}>
                  <input value={typeof b.stub === 'string' ? b.stub : b.stub.map((p) => p.teks).join('')} data-r={r} data-c={-1} disabled={nonaktif}
                    aria-label={`Uraian baris ${r + 1}`} onChange={(e) => ubahBaris(r, { stub: e.target.value })} />
                </td>
                {Array.from({ length: n }, (_, c) => (
                  <td key={c}><SelAngka nilai={b.nilai[c] ?? null} format={format} r={r} c={c} nonaktif={nonaktif} onUbah={(v) => ubahSel(r, c, v)} /></td>
                ))}
                <td className="aksi-baris">
                  {!nonaktif && (
                    <>
                      <button type="button" className="ikon" title="Kurangi indentasi" aria-label="Kurangi indentasi" disabled={!b.tingkat} onClick={() => ubahBaris(r, { tingkat: Math.max(0, (b.tingkat ?? 0) - 1) || undefined })}>⇤</button>
                      <button type="button" className="ikon" title="Tambah indentasi (rincian)" aria-label="Tambah indentasi" onClick={() => ubahBaris(r, { tingkat: Math.min(4, (b.tingkat ?? 0) + 1) })}>⇥</button>
                      <button type="button" className={`ikon ${b.tebal ? 'aktif' : ''}`} title="Tebal (baris jumlah)" aria-label="Tebal" aria-pressed={!!b.tebal} onClick={() => ubahBaris(r, { tebal: !b.tebal || undefined })}><b>B</b></button>
                      <button type="button" className="ikon" title="Sisipkan baris di bawah" aria-label="Sisipkan baris" onClick={() => {
                        const baris = [...tabel.baris];
                        baris.splice(r + 1, 0, { stub: '', nilai: Array(n).fill(null) });
                        set({ baris });
                      }}>+</button>
                      <button type="button" className="ikon bahaya" title="Hapus baris" aria-label="Hapus baris" onClick={() => set({ baris: tabel.baris.filter((_, i) => i !== r) })}>×</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!nonaktif && <button type="button" onClick={() => set({ baris: [...tabel.baris, { stub: '', nilai: Array(n).fill(null) }] })}>+ Baris</button>}
      <p className="redup kecil">Tempel sel dari Excel langsung ke kotak mana pun. Simbol baku: ... (tidak tersedia), – (nol mutlak), ~0, NA, e, r, *, **, ***. Wilayah diurutkan sesuai MFD; total di baris bawah.</p>

      <Isian label="Catatan (satu per baris)" multibaris nonaktif={nonaktif}
        nilai={(tabel.catatan ?? []).map((c) => (typeof c === 'string' ? c : c.map((p) => p.teks).join(''))).join('\n')}
        onUbah={(v) => set({ catatan: v.trim() ? v.split('\n') : undefined })} />
      <Isian label="Sumber" nilai={tabel.sumber} nonaktif={nonaktif} wajib onUbah={(v) => set({ sumber: v })}
        placeholder="Badan Pusat Statistik, Survei Angkatan Kerja Nasional Agustus 2024"
        petunjuk="Badan Pusat Statistik, [kegiatan/dokumen]; data sekunder: [instansi], [dokumen]." />
      <Centang label="Halaman lanskap" nilai={!!tabel.lanskap} nonaktif={nonaktif} onUbah={(v) => set({ lanskap: v || undefined })}
        petunjuk="untuk tabel berkolom banyak; tabel diputar di halaman tersendiri (maksimal satu halaman)" />

      {tempel && model && <TempelUtuh onTutup={() => setTempel(false)} format={format} onTempel={(judulStub, kolom, baris) => {
        onUbah({ ...tabel, judulStub, kepala: keKepala({ kolom, grup: [] }), baris, desimal: undefined });
        setTempel(false);
      }} />}
    </div>
  );
}

function EditorKepala({ model, judulStub, onModel, onStub, nonaktif }: {
  model: ModelKepala; judulStub: string; onModel: (m: ModelKepala) => void; onStub: (v: string) => void; nonaktif?: boolean;
}) {
  const [mulaiGrup, setMulaiGrup] = useState(1);
  const [rentangGrup, setRentangGrup] = useState(2);
  const bebas = (i: number) => !model.grup.some((g) => i >= g.mulai && i < g.mulai + g.rentang);
  return (
    <fieldset className="editor-kepala" disabled={nonaktif}>
      <legend>Kepala kolom</legend>
      <div className="baris-kepala">
        <label className="isian sempit"><span>Judul kolom uraian</span><input value={judulStub} onChange={(e) => onStub(e.target.value)} /></label>
        {model.kolom.map((k, i) => (
          <label key={i} className="isian sempit">
            <span>Kolom ({i + 2}){model.grup.find((g) => i >= g.mulai && i < g.mulai + g.rentang) ? ` · ${model.grup.find((g) => i >= g.mulai && i < g.mulai + g.rentang)!.teks}` : ''}</span>
            <input value={k} onChange={(e) => onModel({ ...model, kolom: model.kolom.map((x, j) => (j === i ? e.target.value : x)) })} />
          </label>
        ))}
        <div className="aksi-kepala">
          <button type="button" onClick={() => onModel({ ...model, kolom: [...model.kolom, `Kolom ${model.kolom.length + 1}`] })}>+ Kolom</button>
          <button type="button" disabled={model.kolom.length <= 1}
            onClick={() => onModel({ kolom: model.kolom.slice(0, -1), grup: model.grup.filter((g) => g.mulai + g.rentang <= model.kolom.length - 1) })}>− Kolom terakhir</button>
        </div>
      </div>
      <details>
        <summary>Kelompok kolom (kepala dua tingkat)</summary>
        {model.grup.map((g, i) => (
          <div key={i} className="baris-grup">
            <input aria-label="Judul kelompok" value={g.teks} onChange={(e) => onModel({ ...model, grup: model.grup.map((x, j) => (j === i ? { ...x, teks: e.target.value } : x)) })} />
            <span className="redup kecil">kolom ({g.mulai + 2})–({g.mulai + g.rentang + 1})</span>
            <button type="button" className="bahaya" onClick={() => onModel({ ...model, grup: model.grup.filter((_, j) => j !== i) })}>Hapus kelompok</button>
          </div>
        ))}
        <div className="baris-grup">
          <span>Kelompokkan mulai kolom</span>
          <select value={mulaiGrup} onChange={(e) => setMulaiGrup(Number(e.target.value))} aria-label="Kolom awal kelompok">
            {model.kolom.map((_, i) => <option key={i} value={i + 1}>({i + 2})</option>)}
          </select>
          <span>sebanyak</span>
          <input type="number" min={2} max={model.kolom.length} value={rentangGrup} onChange={(e) => setRentangGrup(Number(e.target.value))} aria-label="Jumlah kolom dalam kelompok" />
          <button type="button" onClick={() => {
            const mulai = mulaiGrup - 1;
            if (mulai + rentangGrup > model.kolom.length || rentangGrup < 2) return alert('Rentang kelompok melewati jumlah kolom');
            for (let x = mulai; x < mulai + rentangGrup; x++) if (!bebas(x)) return alert('Kolom sudah termasuk kelompok lain');
            onModel({ ...model, grup: [...model.grup, { teks: 'Kelompok', mulai, rentang: rentangGrup }].sort((a, b) => a.mulai - b.mulai) });
          }}>Buat kelompok</button>
        </div>
      </details>
    </fieldset>
  );
}

function TempelUtuh({ onTutup, onTempel, format }: { onTutup: () => void; format: FormatAngka; onTempel: (stub: string, kolom: string[], baris: BlokTabel['baris']) => void }) {
  const [teks, setTeks] = useState('');
  const data = parseTsv(teks);
  const kirim = () => {
    if (data.length < 2) return;
    const [kepala, ...isi] = data;
    const n = Math.max(...data.map((d) => d.length)) - 1;
    const kolom = Array.from({ length: n }, (_, i) => kepala![i + 1]?.trim() || `Kolom ${i + 1}`);
    onTempel(kepala![0]?.trim() || 'Uraian', kolom, isi.map((d) => ({ stub: (d[0] ?? '').trim(), nilai: Array.from({ length: n }, (_, i) => tafsir(d[i + 1] ?? '', format)) })));
  };
  return (
    <Dialog judul="Tempel tabel utuh" onTutup={onTutup} lebar={720}>
      <p className="redup">Salin rentang sel dari Excel, termasuk baris judul kolom, lalu tempel di bawah. Kolom pertama menjadi uraian (stub). Isi tabel saat ini akan diganti.</p>
      <textarea className="area-tempel" value={teks} onChange={(e) => setTeks(e.target.value)} rows={10} aria-label="Data tabel" placeholder={'Kecamatan\tLaki-laki\tPerempuan\nSukamaju\t7.649\t7.591'} />
      <p className="kecil">{data.length > 1 ? `${data.length - 1} baris, ${Math.max(...data.map((d) => d.length)) - 1} kolom data terbaca.` : 'Belum ada data.'}</p>
      <div className="aksi"><button type="button" onClick={onTutup}>Batal</button><button type="button" className="utama" disabled={data.length < 2} onClick={kirim}>Ganti isi tabel</button></div>
    </Dialog>
  );
}
