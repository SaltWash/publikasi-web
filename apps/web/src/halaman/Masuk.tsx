import { useState } from 'react';
import { api, GalatApi, type Pengguna } from '../api.ts';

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
        <label>Kata sandi
          <input type="password" value={sandi} onChange={(e) => setSandi(e.target.value)} required minLength={mode === 'daftar' ? 10 : undefined}
            autoComplete={mode === 'masuk' ? 'current-password' : 'new-password'} />
        </label>
        {galat && <div className="pesan-galat">{galat}</div>}
        <button className="utama" disabled={sibuk}>{mode === 'masuk' ? 'Masuk' : 'Daftar'}</button>
        <button type="button" className="tautan" onClick={() => { setMode(mode === 'masuk' ? 'daftar' : 'masuk'); setGalat(''); }}>
          {mode === 'masuk' ? 'Belum punya akun? Daftar (pengguna pertama menjadi admin)' : 'Sudah punya akun? Masuk'}
        </button>
      </form>
    </div>
  );
}
