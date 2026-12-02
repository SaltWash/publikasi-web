import { useEffect, useState } from 'react';
import { api, GalatApi, type Pengguna } from '../api.ts';
import { Dialog, IsianSandi } from '../komponen.tsx';

export function KelolaPengguna({ onTutup }: { onTutup: () => void }) {
  const [daftar, setDaftar] = useState<Pengguna[]>([]);
  const [f, setF] = useState({ nama: '', surel: '', sandi: '' });
  const [pesan, setPesan] = useState('');

  const muat = () => api.get('/pengguna').then((r) => setDaftar(r.pengguna));
  useEffect(() => { muat(); }, []);

  const kirim = async (e: React.FormEvent) => {
    e.preventDefault();
    setPesan('');
    try {
      await api.post('/pengguna', f);
      setPesan(`Akun ${f.surel} dibuat. Sampaikan kata sandi awal secara langsung.`);
      setF({ nama: '', surel: '', sandi: '' });
      muat();
    } catch (err) {
      setPesan(err instanceof GalatApi ? err.message : String(err));
    }
  };

  return (
    <Dialog judul="Kelola pengguna" onTutup={onTutup}>
      <form className="formulir" onSubmit={kirim}>
        <div className="dua-kolom">
          <label>Nama<input value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} required /></label>
          <label>Surel<input type="email" value={f.surel} onChange={(e) => setF({ ...f, surel: e.target.value })} required /></label>
        </div>
        <IsianSandi label="Kata sandi awal (min. 10 karakter)" nilai={f.sandi} onUbah={(v) => setF({ ...f, sandi: v })} minLength={10} autoComplete="new-password" />
        {pesan && <div className="pesan-info" role="status">{pesan}</div>}
        <div className="aksi"><button className="utama">Buat akun</button></div>
      </form>
      <h4>Pengguna aktif</h4>
      <ul className="daftar-sederhana">
        {daftar.map((p) => <li key={p.id}>{p.nama} <span className="redup">{p.surel}{p.admin ? ' · admin' : ''}</span></li>)}
      </ul>
    </Dialog>
  );
}
