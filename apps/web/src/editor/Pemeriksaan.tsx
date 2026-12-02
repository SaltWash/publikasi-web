import { useEffect, useState } from 'react';
import { api, type Temuan } from '../api.ts';
import { Bagian, Kosong } from '../komponen.tsx';
import { useEditor } from './Editor.tsx';

export function DaftarTemuan({ temuan }: { temuan: Temuan[] }) {
  const wajib = temuan.filter((t) => t.tingkat === 'wajib');
  const saran = temuan.filter((t) => t.tingkat === 'saran');
  return (
    <>
      {[['Wajib', wajib], ['Saran', saran]].map(([judul, isi]) => (isi as Temuan[]).length > 0 && (
        <div key={judul as string}>
          <h3>{judul as string} ({(isi as Temuan[]).length})</h3>
          <ul className="daftar-temuan">
            {(isi as Temuan[]).map((t, i) => (
              <li key={i} className={t.tingkat}>
                <div className="lokasi">{t.lokasi}</div>
                <div>{t.pesan}</div>
                {t.rujukan && <div className="redup kecil">{t.rujukan}</div>}
              </li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

export function Pemeriksaan() {
  const { toko, k } = useEditor();
  const [temuan, setTemuan] = useState<Temuan[] | null>(null);
  useEffect(() => {
    let batal = false;
    toko.tuntaskan().then(() => api.get(`/proyek/${k.id}/periksa`)).then((r) => { if (!batal) setTemuan(r.temuan); });
    return () => { batal = true; };
  }, [k.versi]);
  return (
    <Bagian judul="Pemeriksaan pedoman" keterangan="Wajib: menyimpang dari ketentuan wajib Pedoman 2023. Saran: penyajian. PDF final tetap bisa diekspor setelah konfirmasi.">
      {temuan === null ? <p className="redup">Memeriksa…</p> : temuan.length === 0
        ? <Kosong judul="Tidak ada temuan" alasan="Periksa juga hasil PDF secara visual sebelum rilis." />
        : <DaftarTemuan temuan={temuan} />}
    </Bagian>
  );
}
