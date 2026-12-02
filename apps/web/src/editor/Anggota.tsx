import { useEffect, useState } from 'react';
import { api, boleh, GalatApi, type Pengguna, type Peran } from '../api.ts';
import { Bagian } from '../komponen.tsx';
import { useEditor } from './Editor.tsx';

interface BarisAnggota { id: string; nama: string; surel: string; peran: Peran }

const PERAN: Array<[Peran, string]> = [
  ['pembaca', 'Pembaca: melihat dan mengunduh PDF'],
  ['penulis', 'Penulis: menyunting isi bab dan mengunggah berkas'],
  ['penyunting', 'Penyunting: semua isi, struktur bab, kover, pemulihan revisi'],
  ['pemilik', 'Pemilik: juga mengelola anggota dan menghapus publikasi'],
];

export function Anggota() {
  const { k, pengguna } = useEditor();
  const [anggota, setAnggota] = useState<BarisAnggota[]>([]);
  const [cari, setCari] = useState('');
  const [hasil, setHasil] = useState<Pengguna[]>([]);
  const [pesan, setPesan] = useState('');
  const pemilik = boleh(k.peran, 'pemilik');

  const muat = () => api.get(`/proyek/${k.id}/anggota`).then((r) => setAnggota(r.anggota));
  useEffect(() => { muat(); }, []);
  useEffect(() => {
    if (!pemilik || cari.trim().length < 2) { setHasil([]); return; }
    const t = setTimeout(() => api.get(`/pengguna?cari=${encodeURIComponent(cari)}`).then((r) => setHasil(r.pengguna)), 250);
    return () => clearTimeout(t);
  }, [cari, pemilik]);

  const atur = async (id: string, peran: Peran) => {
    setPesan('');
    try { await api.put(`/proyek/${k.id}/anggota/${id}`, { peran }); await muat(); }
    catch (e) { setPesan(e instanceof GalatApi ? e.message : String(e)); }
  };
  const keluarkan = async (a: BarisAnggota) => {
    if (!confirm(a.id === pengguna.id ? 'Keluar dari publikasi ini?' : `Keluarkan ${a.nama} dari publikasi ini?`)) return;
    try { await api.del(`/proyek/${k.id}/anggota/${a.id}`); await muat(); }
    catch (e) { setPesan(e instanceof GalatApi ? e.message : String(e)); }
  };

  return (
    <Bagian judul="Anggota">
      <ul className="daftar-anggota">
        {PERAN.map(([p, t]) => <li key={p} className="redup kecil">{t}</li>)}
      </ul>
      <table className="tabel-data">
        <thead><tr><th>Nama</th><th>Surel</th><th>Peran</th><th /></tr></thead>
        <tbody>
          {anggota.map((a) => (
            <tr key={a.id}>
              <td>{a.nama}{a.id === pengguna.id ? ' (Anda)' : ''}</td>
              <td>{a.surel}</td>
              <td>
                {pemilik ? (
                  <select value={a.peran} aria-label={`Peran ${a.nama}`} onChange={(e) => atur(a.id, e.target.value as Peran)}>
                    {PERAN.map(([p]) => <option key={p} value={p}>{p}</option>)}
                  </select>
                ) : a.peran}
              </td>
              <td>{(pemilik || a.id === pengguna.id) && <button type="button" className="bahaya" onClick={() => keluarkan(a)}>{a.id === pengguna.id ? 'Keluar' : 'Keluarkan'}</button>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {pesan && <div className="pesan-galat" role="alert">{pesan}</div>}
      {pemilik && (
        <div className="kartu">
          <div className="isian">
            <label htmlFor="cari-anggota">Tambah anggota</label>
            <input id="cari-anggota" value={cari} onChange={(e) => setCari(e.target.value)} placeholder="nama atau surel" />
            <small className="bantuan">Akun dibuat oleh admin; cari minimal 2 huruf.</small>
          </div>
          <ul className="daftar-sederhana">
            {hasil.filter((h) => !anggota.some((a) => a.id === h.id)).map((h) => (
              <li key={h.id}>{h.nama} <span className="redup">{h.surel}</span>{' '}
                <button type="button" onClick={() => { atur(h.id, 'penulis'); setCari(''); }}>Tambahkan sebagai penulis</button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Bagian>
  );
}
