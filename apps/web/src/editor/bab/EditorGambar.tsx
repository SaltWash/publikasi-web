import { useState } from 'react';
import type { BlokGambar } from '@publikasi-bps/model';
import { DaftarCatatan, Isian, Pilihan } from '../../komponen.tsx';
import type { CatatanPeriksa } from '../../api.ts';
import { PilihAset, Pratilik, useInfoAset } from '../PilihAset.tsx';

export function EditorGambar({ gambar, onUbah, nonaktif }: { gambar: BlokGambar; onUbah: (g: BlokGambar) => void; nonaktif?: boolean }) {
  const [pilih, setPilih] = useState(false);
  const [catatan, setCatatan] = useState<CatatanPeriksa[]>([]);
  const aset = useInfoAset(gambar.berkas || undefined);
  const set = (p: Partial<BlokGambar>) => onUbah({ ...gambar, ...p });

  return (
    <div className="editor-gambar">
      <div className="pratilik-gambar">
        {aset ? <Pratilik aset={aset} /> : <div className="pratilik kosong-gambar">{gambar.berkas ? 'Memuat…' : 'Belum ada berkas. Gambar baru tersimpan setelah berkas dipilih.'}</div>}
        {!nonaktif && <button type="button" onClick={() => setPilih(true)}>{gambar.berkas ? 'Ganti berkas' : 'Pilih berkas'}</button>}
        <DaftarCatatan catatan={catatan} />
      </div>
      <div>
        <Isian label="Judul gambar" nilai={gambar.judul} nonaktif={nonaktif} onUbah={(v) => set({ judul: v })} wajib
          petunjuk="Apa, di mana, kapan; tanpa titik di akhir. Ditampilkan di bawah gambar dengan nomor Gambar x.y."
          periksa={(v) => (!v.trim() ? 'Judul gambar wajib diisi' : /\.\s*$/.test(v) ? 'Hapus titik di akhir judul' : null)} />
        <Isian label="Teks alternatif" multibaris nilai={gambar.alt} nonaktif={nonaktif} onUbah={(v) => set({ alt: v || undefined })}
          petunjuk="Jelaskan isi gambar untuk pembaca layar (PDF dapat diakses), mis. temuan utama peta atau infografis. Bila kosong, dipakai judul." />
        <Pilihan label="Lebar" nilai={gambar.lebar ?? 'penuh'} nonaktif={nonaktif} onUbah={(v) => set({ lebar: v })}
          opsi={[['penuh', 'Penuh'], ['tiga-perempat', 'Tiga perempat'], ['setengah', 'Setengah']]} />
        <Isian label="Catatan (satu per baris)" multibaris nonaktif={nonaktif}
          nilai={(gambar.catatan ?? []).map((c) => (typeof c === 'string' ? c : c.map((p) => p.teks).join(''))).join('\n')}
          onUbah={(v) => set({ catatan: v.trim() ? v.split('\n') : undefined })} />
        <Isian label="Sumber" nilai={gambar.sumber} nonaktif={nonaktif} onUbah={(v) => set({ sumber: v || undefined })}
          petunjuk="Wajib bila mengutip gambar lain atau disusun dari beberapa sumber data." />
      </div>
      {pilih && <PilihAset penggunaan="gambar" onTutup={() => setPilih(false)} onPilih={(a, c) => { set({ berkas: a.jalur }); setCatatan(c); setPilih(false); }} />}
    </div>
  );
}
