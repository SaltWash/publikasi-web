import { Component, lazy, StrictMode, Suspense, useEffect, useState, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { api, type Pengguna } from './api.ts';
import { useRute, pindah } from './rute.ts';
import { Masuk } from './halaman/Masuk.tsx';
import { DaftarProyek } from './halaman/DaftarProyek.tsx';
import './gaya.css';

const Editor = lazy(() => import('./editor/Editor.tsx').then((m) => ({ default: m.Editor })));

function App() {
  const [pengguna, setPengguna] = useState<Pengguna | null | undefined>(undefined);
  const rute = useRute();

  useEffect(() => {
    api.get('/auth/saya').then((r) => setPengguna(r.pengguna)).catch(() => setPengguna(null));
    const berakhir = () => setPengguna(null);
    window.addEventListener('sesi-berakhir', berakhir);
    return () => window.removeEventListener('sesi-berakhir', berakhir);
  }, []);

  if (pengguna === undefined) return <div className="memuat-layar">Memuat…</div>;
  if (pengguna === null) return <Masuk onMasuk={setPengguna} />;

  const keluar = async () => {
    await api.post('/auth/keluar');
    setPengguna(null);
    pindah('/');
  };

  if (rute[0] === 'proyek' && rute[1]) {
    return (
      <Suspense fallback={<div className="memuat-layar">Memuat editor…</div>}>
        <Editor key={rute[1]} proyekId={rute[1]} bagian={rute.slice(2)} pengguna={pengguna} />
      </Suspense>
    );
  }
  return <DaftarProyek pengguna={pengguna} onKeluar={keluar} />;
}

/** Galat render tidak boleh mengosongkan seluruh layar; perubahan tersimpan tetap ada di server. */
class PenahanGalat extends Component<{ children: ReactNode }, { galat: Error | null }> {
  state = { galat: null as Error | null };
  static getDerivedStateFromError(galat: Error) { return { galat }; }
  render() {
    if (!this.state.galat) return this.props.children;
    return (
      <div className="memuat-layar">
        <div className="kartu" role="alert">
          <h2>Terjadi kesalahan tampilan</h2>
          <p className="redup">Perubahan yang sudah berstatus "Tersimpan" aman di server. Muat ulang halaman untuk melanjutkan.</p>
          <pre className="kecil">{this.state.galat.message}</pre>
          <button className="utama" onClick={() => location.reload()}>Muat ulang</button>
        </div>
      </div>
    );
  }
}

createRoot(document.getElementById('root')!).render(<StrictMode><PenahanGalat><App /></PenahanGalat></StrictMode>);
