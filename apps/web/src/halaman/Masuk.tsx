import { useState } from 'react';
import { api, GalatApi, type Pengguna } from '../api.ts';
import { IsianSandi } from '../komponen.tsx';

export function Masuk({ onMasuk }: { onMasuk: (p: Pengguna) => void }) {
  const [mode, setMode] = useState<'masuk' | 'daftar'>('masuk');
  const [surel, setSurel] = useState('');
  const [nama, setNama] = useState('');
  const [sandi, setSandi] = useState('');
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState(false);

  const kirim = async (e: React.FormEvent) => {
    e.preventDefault();
    setGalat('');
    setSibuk(true);
    try {
      const r = mode === 'masuk'
        ? await api.post('/auth/masuk', { surel, sandi })
        : await api.post('/auth/daftar', { surel, nama, sandi });
      onMasuk(r.pengguna);
    } catch (err) {
      setGalat(err instanceof GalatApi ? err.message : 'Tidak dapat terhubung ke server');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <div className="layar-masuk">
      <form className="kartu-masuk" onSubmit={kirim}>
        <h1>Publikasi BPS</h1>
        <p className="redup">Susun publikasi sesuai Pedoman Pembuatan Publikasi BPS 2023.</p>
        {mode === 'daftar' && (
          <label>Nama<input value={nama} onChange={(e) => setNama(e.target.value)} required autoComplete="name" /></label>
        )}
        <label>Surel<input type="email" value={surel} onChange={(e) => setSurel(e.target.value)} required autoComplete="username" /></label>
        <IsianSandi label="Kata sandi" nilai={sandi} onUbah={setSandi} minLength={mode === 'daftar' ? 10 : undefined}
          autoComplete={mode === 'masuk' ? 'current-password' : 'new-password'} />
        {galat && <div className="pesan-galat" role="alert">{galat}</div>}
        <button className="utama" disabled={sibuk}>{mode === 'masuk' ? 'Masuk' : 'Daftar'}</button>
        {mode === 'masuk' && <p className="redup kecil">Lupa kata sandi? Minta admin aplikasi mereset kata sandi Anda.</p>}
        <button type="button" className="tautan" onClick={() => { setMode(mode === 'masuk' ? 'daftar' : 'masuk'); setGalat(''); }}>
          {mode === 'masuk' ? 'Belum punya akun? Daftar (pengguna pertama menjadi admin)' : 'Sudah punya akun? Masuk'}
        </button>
      </form>
    </div>
  );
}
