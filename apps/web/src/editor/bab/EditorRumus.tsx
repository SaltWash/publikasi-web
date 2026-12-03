// Kartu rumus: sintaks sederhana dengan pemeriksaan langsung, dan keterangan simbol.
import { useState } from 'react';
import { rumusKeTypst, type BlokRumus } from '@publikasi-bps/model';
import { Isian } from '../../komponen.tsx';

export function rumusBaru(): BlokRumus {
  return { tipe: 'rumus', rumus: '', keterangan: [] };
}

export function EditorRumus({ rumus, onUbah, nonaktif }: { rumus: BlokRumus; onUbah: (b: BlokRumus) => void; nonaktif?: boolean }) {
  const hasil = rumusKeTypst(rumus.rumus);
  const awal = (rumus.keterangan ?? []).map((k) => `${k.simbol}: ${k.arti}`).join('\n');
  const [ket, setKet] = useState(awal);
  const simpanKet = () => {
    const isi = ket.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => {
      const i = l.search(/[:\t]/);
      return i < 0 ? { simbol: l, arti: '' } : { simbol: l.slice(0, i).trim(), arti: l.slice(i + 1).trim() };
    }).filter((x) => x.simbol);
    onUbah({ ...rumus, keterangan: isi.length ? isi : undefined });
  };
  return (
    <div className="editor-rumus">
      <Isian label="Rumus" nilai={rumus.rumus} nonaktif={nonaktif} onUbah={(v) => onUbah({ ...rumus, rumus: v })}
        placeholder="AM = JPKK / (Jumlah Penduduk) × 100"
        periksa={(v) => { const h = rumusKeTypst(v); return 'galat' in h ? h.galat : null; }}
        petunjuk="Pecahan a / b (kelompokkan dengan kurung), pangkat x^2, indeks x_i atau P_(t-1), × dan ·, sum, sqrt(…), log, ln. Nama lebih dari satu huruf dicetak tegak." />
      {rumus.rumus.trim() !== '' && (
        <p className={`kecil ${'galat' in hasil ? 'pesan-galat' : 'redup'}`} role="status">
          {'galat' in hasil ? hasil.galat : 'Rumus dapat dibaca; lihat hasilnya di pratinjau.'}
        </p>
      )}
      <div className="isian">
        <label htmlFor={`ket-${rumus.rumus.length}`}>Keterangan (satu simbol per baris)</label>
        <textarea id={`ket-${rumus.rumus.length}`} rows={3} value={ket} disabled={nonaktif} placeholder={'AM: Angka Morbiditas\nJPKK: Jumlah penduduk yang mengalami keluhan kesehatan'}
          onChange={(e) => setKet(e.target.value)} onBlur={simpanKet} />
      </div>
    </div>
  );
}
