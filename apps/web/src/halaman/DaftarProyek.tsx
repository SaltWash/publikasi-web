import { useEffect, useState } from 'react';
import { api, GalatApi, type Pengguna } from '../api.ts';
import { pindah } from '../rute.ts';
import { Dialog } from '../komponen.tsx';
import { GantiSandi, KelolaPengguna } from './KelolaPengguna.tsx';

interface RingkasProyek { id: string; judul: string; versi: number; diubah: string; peran: string }

export function DaftarProyek({ pengguna, onKeluar }: { pengguna: Pengguna; onKeluar: () => void }) {
  const [daftar, setDaftar] = useState<RingkasProyek[] | null>(null);
  const [buat, setBuat] = useState(false);
  const [kelola, setKelola] = useState(false);
  const [gantiSandi, setGantiSandi] = useState(false);

  const muat = () => api.get('/proyek').then((r) => setDaftar(r.proyek));
  useEffect(() => { muat(); }, []);

  return (
    <div className="halaman">
      <header className="bilah-atas">
        <strong>Publikasi BPS</strong>
        <span className="spasi" />
        {pengguna.admin && <button onClick={() => setKelola(true)}>Kelola pengguna</button>}
        <span className="redup">{pengguna.nama}</span>
        <button onClick={() => setGantiSandi(true)}>Ganti kata sandi</button>
        <button onClick={onKeluar}>Keluar</button>
      </header>
      <main className="isi-sempit">
        <div className="baris-judul">
          <h2>Publikasi saya</h2>
          <button className="utama" onClick={() => setBuat(true)}>+ Publikasi baru</button>
        </div>
        {daftar === null ? <p className="redup">Memuat…</p> : daftar.length === 0 ? (
          <div className="kosong">Belum ada publikasi. Buat publikasi baru untuk mulai menulis.</div>
        ) : (
          <ul className="daftar-proyek">
            {daftar.map((p) => (
              <li key={p.id} onClick={() => pindah(`/proyek/${p.id}`)}>
                <div className="judul-proyek">{p.judul}</div>
                <div className="redup kecil">{p.peran} · diubah {new Date(p.diubah).toLocaleString('id-ID')} · versi {p.versi}</div>
              </li>
            ))}
          </ul>
        )}
      </main>
      {buat && <BuatProyek onTutup={() => setBuat(false)} />}
      {kelola && <KelolaPengguna saya={pengguna} onTutup={() => setKelola(false)} />}
      {gantiSandi && <GantiSandi onTutup={() => setGantiSandi(false)} />}
    </div>
  );
}

function BuatProyek({ onTutup }: { onTutup: () => void }) {
  const tahun = new Date().getFullYear();
  const [f, setF] = useState({ judul: '', wilayah: '', tahunJudul: String(tahun), tahunTerbit: tahun, penerbit: 'Badan Pusat Statistik', kotaPenerbit: '' });
  const [galat, setGalat] = useState('');
  const ubah = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setF({ ...f, [k]: k === 'tahunTerbit' ? Number(e.target.value) : e.target.value });

  const kirim = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await api.post('/proyek', { ...f, wilayah: f.wilayah || undefined, kotaPenerbit: f.kotaPenerbit || undefined });
      pindah(`/proyek/${r.id}`);
    } catch (err) {
      setGalat(err instanceof GalatApi ? err.message : String(err));
    }
  };

  return (
    <Dialog judul="Publikasi baru" onTutup={onTutup}>
      <form className="formulir" onSubmit={kirim}>
        <label>Judul inti<input value={f.judul} onChange={ubah('judul')} required placeholder="mis. Statistik Daerah" /></label>
        <label>Wilayah (bila bukan nasional)<input value={f.wilayah} onChange={ubah('wilayah')} placeholder="mis. Kabupaten Contoh (nama resmi MFD)" /></label>
        <div className="dua-kolom">
          <label>Tahun judul<input value={f.tahunJudul} onChange={ubah('tahunJudul')} required placeholder="2025 atau 2021–2023" /></label>
          <label>Tahun terbit<input type="number" value={f.tahunTerbit} onChange={ubah('tahunTerbit')} required /></label>
        </div>
        <label>Penerbit<input value={f.penerbit} onChange={ubah('penerbit')} required placeholder="Badan Pusat Statistik Kabupaten Contoh" /></label>
        <label>Kota penerbit (ibu kota)<input value={f.kotaPenerbit} onChange={ubah('kotaPenerbit')} /></label>
        <p className="redup kecil">Ukuran kertas, margin, penomoran halaman, dan bagian wajib diatur otomatis. Semua isian bisa diubah nanti.</p>
        {galat && <div className="pesan-galat">{galat}</div>}
        <div className="aksi"><button type="button" onClick={onTutup}>Batal</button><button className="utama">Buat</button></div>
      </form>
    </Dialog>
  );
}
