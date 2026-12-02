// Tombol ekspor PDF draf dan final (dengan dialog temuan pedoman).
import { useState } from 'react';
import { GalatApi, postBerkas, ukuranBerkas, unduh, type Temuan } from '../api.ts';
import { Dialog } from '../komponen.tsx';
import { useEditor } from './Editor.tsx';
import { DaftarTemuan } from './Pemeriksaan.tsx';

export function TombolEkspor() {
  const { toko, k } = useEditor();
  const [sibuk, setSibuk] = useState<'' | 'draf' | 'final'>('');
  const [temuan, setTemuan] = useState<Temuan[] | null>(null);
  const [galat, setGalat] = useState('');
  const [hasil, setHasil] = useState('');

  const ekspor = async (mode: 'draf' | 'final', konfirmasi = false) => {
    setSibuk(mode);
    setGalat('');
    try {
      await toko.tuntaskan();
      const { blob, header } = await postBerkas(`/proyek/${k.id}/pdf`, { mode, konfirmasi });
      unduh(blob, `${k.judul}${mode === 'draf' ? ' (draf)' : ''}.pdf`);
      const standar = header.get('x-standar-pdf');
      setHasil(`${mode === 'final' ? (standar === 'ua-1' ? 'PDF/UA-1' : 'PDF bertag') : 'Draf'} · ${ukuranBerkas(blob.size)}${blob.size > 10 * 1024 * 1024 ? ' (melebihi batas dummy ISBN 10 MB)' : ''}`);
      setTemuan(null);
    } catch (e) {
      if (e instanceof GalatApi && e.status === 409 && e.detail?.temuan) setTemuan(e.detail.temuan);
      else setGalat(e instanceof GalatApi ? e.message : 'Ekspor gagal');
    } finally {
      setSibuk('');
    }
  };

  return (
    <>
      <button type="button" onClick={() => ekspor('draf')} disabled={!!sibuk}>{sibuk === 'draf' ? 'Menyusun…' : 'Unduh PDF draf'}</button>
      <button type="button" className="utama" onClick={() => ekspor('final')} disabled={!!sibuk}>{sibuk === 'final' ? 'Menyusun…' : 'Ekspor PDF final'}</button>
      {galat && <span className="pesan-galat kecil" role="alert">{galat}</span>}
      {hasil && !galat && <span className="redup kecil" role="status" title="Hasil ekspor terakhir">{hasil}</span>}
      {temuan && (
        <Dialog judul="Ada temuan pedoman" onTutup={() => setTemuan(null)} lebar={720}>
          <p>Publikasi ini masih memiliki {temuan.filter((t) => t.tingkat === 'wajib').length} temuan wajib. Perbaiki dulu, atau tetap ekspor bila memang disengaja.</p>
          <DaftarTemuan temuan={temuan} />
          <div className="aksi">
            <button type="button" onClick={() => setTemuan(null)}>Perbaiki dulu</button>
            <button type="button" className="utama" disabled={!!sibuk} onClick={() => ekspor('final', true)}>{sibuk ? 'Menyusun…' : 'Tetap ekspor PDF final'}</button>
          </div>
        </Dialog>
      )}
    </>
  );
}
