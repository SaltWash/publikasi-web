import { useEffect, useState } from 'react';
import { api, boleh, GalatApi } from '../api.ts';
import { Bagian } from '../komponen.tsx';
import { useEditor } from './Editor.tsx';

interface Revisi { versi: number; ringkasan: string; dibuat: string; pengguna: string | null }

export function Riwayat() {
  const { toko, k } = useEditor();
  const [daftar, setDaftar] = useState<Revisi[] | null>(null);
  const [pesan, setPesan] = useState('');
  const muat = () => api.get(`/proyek/${k.id}/revisi`).then((r) => setDaftar(r.revisi));
  useEffect(() => { muat(); }, [k.versi]);

  const pulihkan = async (v: number) => {
    if (!confirm(`Pulihkan seluruh publikasi ke versi ${v}? Keadaan sekarang tetap tersimpan sebagai revisi dan bisa dipulihkan kembali.`)) return;
    setPesan('');
    try {
      await toko.tuntaskan();
      await api.post(`/proyek/${k.id}/revisi/${v}/pulihkan`);
      await toko.muat();
      setPesan(`Versi ${v} dipulihkan.`);
    } catch (e) { setPesan(e instanceof GalatApi ? e.message : String(e)); }
  };

  return (
    <Bagian judul="Riwayat" keterangan="Setiap penyimpanan tercatat. Memulihkan versi lama membuat revisi baru, jadi tidak ada yang hilang.">
      {pesan && <div className="pesan-info" role="status">{pesan}</div>}
      {daftar === null ? <p className="redup">Memuat…</p> : (
        <table className="tabel-data">
          <thead><tr><th>Versi</th><th>Perubahan</th><th>Oleh</th><th>Waktu</th><th /></tr></thead>
          <tbody>
            {daftar.map((r) => (
              <tr key={r.versi}>
                <td>{r.versi}</td><td>{r.ringkasan}</td><td>{r.pengguna ?? '—'}</td>
                <td>{new Date(r.dibuat).toLocaleString('id-ID')}</td>
                <td>{boleh(k.peran, 'penyunting') && r.versi !== k.versi && <button type="button" onClick={() => pulihkan(r.versi)}>Pulihkan</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </Bagian>
  );
}
