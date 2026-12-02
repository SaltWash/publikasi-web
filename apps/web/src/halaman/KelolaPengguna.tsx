// Pengelolaan akun oleh admin: buat akun, reset kata sandi, aktif/nonaktif, hak admin.
import { useEffect, useState } from 'react';
import { api, GalatApi, type Pengguna } from '../api.ts';
import { Dialog, IsianSandi } from '../komponen.tsx';

type BarisPengguna = Pengguna & { aktif: boolean };

/** Kata sandi sementara acak (14 karakter, tanpa huruf yang mudah tertukar). */
function sandiSementara() {
  const huruf = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const acak = crypto.getRandomValues(new Uint32Array(14));
  return Array.from(acak, (n) => huruf[n % huruf.length]).join('');
}

export function KelolaPengguna({ saya, onTutup }: { saya: Pengguna; onTutup: () => void }) {
  const [daftar, setDaftar] = useState<BarisPengguna[]>([]);
  const [f, setF] = useState({ nama: '', surel: '', sandi: '' });
  const [pesan, setPesan] = useState<{ jenis: 'info' | 'galat'; teks: string } | null>(null);
  const [reset, setReset] = useState<BarisPengguna | null>(null);

  const muat = () => api.get('/pengguna?semua=1').then((r) => setDaftar(r.pengguna));
  useEffect(() => { muat(); }, []);

  const jalankan = async (aksi: () => Promise<unknown>, berhasil: string) => {
    setPesan(null);
    try {
      await aksi();
      setPesan({ jenis: 'info', teks: berhasil });
      await muat();
    } catch (err) {
      setPesan({ jenis: 'galat', teks: err instanceof GalatApi ? err.message : String(err) });
    }
  };

  const buat = (e: React.FormEvent) => {
    e.preventDefault();
    jalankan(async () => { await api.post('/pengguna', f); setF({ nama: '', surel: '', sandi: '' }); },
      `Akun ${f.surel} dibuat. Sampaikan kata sandi awal secara langsung, dan minta pengguna menggantinya setelah masuk.`);
  };

  return (
    <Dialog judul="Kelola pengguna" onTutup={onTutup} lebar={760}>
      <form className="formulir" onSubmit={buat}>
        <h4>Akun baru</h4>
        <div className="dua-kolom">
          <label>Nama<input value={f.nama} onChange={(e) => setF({ ...f, nama: e.target.value })} required /></label>
          <label>Surel<input type="email" value={f.surel} onChange={(e) => setF({ ...f, surel: e.target.value })} required /></label>
        </div>
        <IsianSandi label="Kata sandi awal (min. 10 karakter)" nilai={f.sandi} onUbah={(v) => setF({ ...f, sandi: v })} minLength={10} autoComplete="new-password" />
        <div className="aksi"><button className="utama">Buat akun</button></div>
      </form>

      {pesan && <div className={pesan.jenis === 'galat' ? 'pesan-galat' : 'pesan-info'} role={pesan.jenis === 'galat' ? 'alert' : 'status'}>{pesan.teks}</div>}

      <h4>Pengguna</h4>
      <table className="tabel-data">
        <thead><tr><th>Nama</th><th>Surel</th><th>Status</th><th>Aksi</th></tr></thead>
        <tbody>
          {daftar.map((p) => {
            const diriSendiri = p.id === saya.id;
            return (
              <tr key={p.id} className={p.aktif ? '' : 'redup'}>
                <td>{p.nama}{diriSendiri ? ' (Anda)' : ''}</td>
                <td>{p.surel}</td>
                <td>{p.aktif ? 'Aktif' : 'Nonaktif'}{p.admin ? ' · admin' : ''}</td>
                <td className="aksi-akun">
                  <button type="button" onClick={() => setReset(p)}>Reset sandi</button>
                  {!diriSendiri && (
                    <>
                      <button type="button" className={p.aktif ? 'bahaya' : ''}
                        onClick={() => jalankan(() => api.patch(`/pengguna/${p.id}`, { aktif: !p.aktif }), p.aktif ? `${p.nama} dinonaktifkan dan dikeluarkan dari semua sesi.` : `${p.nama} diaktifkan kembali.`)}>
                        {p.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                      </button>
                      <button type="button"
                        onClick={() => jalankan(() => api.patch(`/pengguna/${p.id}`, { admin: !p.admin }), p.admin ? `Hak admin ${p.nama} dicabut.` : `${p.nama} kini admin.`)}>
                        {p.admin ? 'Cabut admin' : 'Jadikan admin'}
                      </button>
                    </>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="redup kecil">Akun nonaktif tidak bisa masuk, tetapi riwayat suntingannya tetap tercatat. Admin tidak dapat menonaktifkan dirinya sendiri.</p>

      {reset && <ResetSandi pengguna={reset} onTutup={() => setReset(null)}
        onSelesai={(teks) => { setReset(null); setPesan({ jenis: 'info', teks }); }} />}
    </Dialog>
  );
}

function ResetSandi({ pengguna, onTutup, onSelesai }: { pengguna: BarisPengguna; onTutup: () => void; onSelesai: (pesan: string) => void }) {
  const [sandi, setSandi] = useState(sandiSementara);
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState(false);
  const kirim = async (e: React.FormEvent) => {
    e.preventDefault();
    setSibuk(true);
    setGalat('');
    try {
      await api.post(`/pengguna/${pengguna.id}/reset-sandi`, { sandiBaru: sandi });
      onSelesai(`Kata sandi ${pengguna.nama} direset dan semua sesinya diakhiri. Sampaikan kata sandi sementara secara langsung, lalu minta ia menggantinya lewat "Ganti kata sandi".`);
    } catch (err) {
      setGalat(err instanceof GalatApi ? err.message : String(err));
    } finally {
      setSibuk(false);
    }
  };
  return (
    <Dialog judul={`Reset kata sandi: ${pengguna.nama}`} onTutup={onTutup}>
      <form className="formulir" onSubmit={kirim}>
        <p className="redup">Kata sandi lama tidak bisa dilihat. Tetapkan kata sandi sementara; pengguna keluar dari semua perangkat.</p>
        <IsianSandi label="Kata sandi sementara" nilai={sandi} onUbah={setSandi} minLength={10} autoComplete="new-password" />
        <div className="aksi" style={{ justifyContent: 'flex-start' }}>
          <button type="button" onClick={() => setSandi(sandiSementara())}>Buat acak lagi</button>
          <button type="button" onClick={() => navigator.clipboard?.writeText(sandi)}>Salin</button>
        </div>
        {galat && <div className="pesan-galat" role="alert">{galat}</div>}
        <div className="aksi"><button type="button" onClick={onTutup}>Batal</button><button className="utama" disabled={sibuk}>{sibuk ? 'Menyimpan…' : 'Reset kata sandi'}</button></div>
      </form>
    </Dialog>
  );
}

/** Ganti kata sandi sendiri (semua sesi lain diakhiri). */
export function GantiSandi({ onTutup }: { onTutup: () => void }) {
  const [lama, setLama] = useState('');
  const [baru, setBaru] = useState('');
  const [ulang, setUlang] = useState('');
  const [pesan, setPesan] = useState<{ jenis: 'info' | 'galat'; teks: string } | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const kirim = async (e: React.FormEvent) => {
    e.preventDefault();
    if (baru !== ulang) { setPesan({ jenis: 'galat', teks: 'Ulangi kata sandi baru belum sama; ketik ulang keduanya' }); return; }
    setSibuk(true);
    setPesan(null);
    try {
      await api.post('/auth/ganti-sandi', { sandiLama: lama, sandiBaru: baru });
      setPesan({ jenis: 'info', teks: 'Kata sandi diganti. Sesi di perangkat lain telah diakhiri.' });
      setLama(''); setBaru(''); setUlang('');
    } catch (err) {
      setPesan({ jenis: 'galat', teks: err instanceof GalatApi ? err.message : String(err) });
    } finally {
      setSibuk(false);
    }
  };
  return (
    <Dialog judul="Ganti kata sandi" onTutup={onTutup}>
      <form className="formulir" onSubmit={kirim}>
        <IsianSandi label="Kata sandi saat ini" nilai={lama} onUbah={setLama} autoComplete="current-password" />
        <IsianSandi label="Kata sandi baru (min. 10 karakter)" nilai={baru} onUbah={setBaru} minLength={10} autoComplete="new-password" />
        <IsianSandi label="Ulangi kata sandi baru" nilai={ulang} onUbah={setUlang} minLength={10} autoComplete="new-password" />
        {pesan && <div className={pesan.jenis === 'galat' ? 'pesan-galat' : 'pesan-info'} role={pesan.jenis === 'galat' ? 'alert' : 'status'}>{pesan.teks}</div>}
        <div className="aksi"><button type="button" onClick={onTutup}>Tutup</button><button className="utama" disabled={sibuk}>{sibuk ? 'Menyimpan…' : 'Ganti kata sandi'}</button></div>
      </form>
    </Dialog>
  );
}
