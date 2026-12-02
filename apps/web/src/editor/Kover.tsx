import { useState } from 'react';
import { api, boleh, GalatApi, unduh, type CatatanPeriksa } from '../api.ts';
import { Bagian, DaftarCatatan } from '../komponen.tsx';
import { useEditor } from './Editor.tsx';
import { PilihAset, Pratilik, useInfoAset, type Penggunaan } from './PilihAset.tsx';

export function SlotBerkas({ judul, jalur, penggunaan, onPilih, onHapus, keterangan, nonaktif, kosong = 'Belum diunggah; PDF memakai placeholder berzona panduan' }: {
  judul: string; jalur?: string; penggunaan: Penggunaan; onPilih: (jalur: string) => void; onHapus: () => void; keterangan: string; nonaktif: boolean; kosong?: string;
}) {
  const [buka, setBuka] = useState(false);
  const [catatan, setCatatan] = useState<CatatanPeriksa[]>([]);
  const aset = useInfoAset(jalur);
  return (
    <div className="slot-berkas kartu">
      <div className="slot-pratilik">{aset ? <Pratilik aset={aset} /> : <div className="pratilik kosong-gambar">{kosong}</div>}</div>
      <div>
        <h3>{judul}</h3>
        <p className="redup kecil">{keterangan}</p>
        {!nonaktif && (
          <div className="aksi">
            <button type="button" className="utama" onClick={() => setBuka(true)}>{jalur ? 'Ganti berkas' : 'Unggah atau pilih'}</button>
            {jalur && <button type="button" onClick={onHapus}>Kosongkan</button>}
          </div>
        )}
        <DaftarCatatan catatan={catatan} />
      </div>
      {buka && <PilihAset penggunaan={penggunaan} onTutup={() => setBuka(false)} onPilih={(a, c) => { onPilih(a.jalur); setCatatan(c); setBuka(false); }} />}
    </div>
  );
}

/** Bahan untuk desainer kover: panduan berzona dan berkas barcode. */
function UnduhanDesainer() {
  const { toko, k } = useEditor();
  const [sibuk, setSibuk] = useState(false);
  const [pesan, setPesan] = useState('');
  const ambil = async (jalur: string, nama: string) => {
    setSibuk(true);
    setPesan('');
    try {
      await toko.tuntaskan();
      unduh(await api.get(`/proyek/${k.id}/${jalur}`), nama);
    } catch (e) {
      setPesan(e instanceof GalatApi ? e.message : 'Unduhan gagal');
    } finally {
      setSibuk(false);
    }
  };
  const adaNomor = !!(k.data.meta.issn || k.data.meta.isbn);
  return (
    <div className="aksi">
      <button type="button" disabled={sibuk} onClick={() => ambil('panduan-kover.pdf', `Panduan kover - ${k.judul}.pdf`)}>{sibuk ? 'Menyusun…' : 'Unduh panduan kover (PDF)'}</button>
      <button type="button" disabled={sibuk || !adaNomor} title={adaNomor ? undefined : 'Isi ISSN atau ISBN di Informasi publikasi'}
        onClick={() => ambil('barcode.svg', 'barcode.svg')}>Unduh barcode (SVG)</button>
      {pesan && <span className="pesan-galat kecil" role="alert">{pesan}</span>}
    </div>
  );
}

export function FormKover() {
  const { toko, k } = useEditor();
  const nonaktif = !boleh(k.peran, 'penyunting');
  const kover = k.data.kover ?? {};
  const setKover = (p: Partial<typeof kover>) => {
    const baru = { ...kover, ...p };
    toko.ubah('kover', baru.depan || baru.belakang ? baru : undefined);
  };
  return (
    <Bagian judul="Kover dan logo" aksi={<UnduhanDesainer />} keterangan="Kover didesain di luar aplikasi lalu diunggah jadi. Berikan panduan kover (spesifikasi dan zona wajib berisi data publikasi ini) serta berkas barcode kepada desainer.">
      <div className="grid-slot">
        <SlotBerkas judul="Kover depan" jalur={kover.depan} penggunaan="kover-depan" nonaktif={nonaktif}
          keterangan="Judul harus sama persis dengan judul publikasi. Garuda hanya untuk buku eksternal pusat yang ditandatangani Kepala BPS. Logo HUT RI wajib untuk rilis Agustus."
          onPilih={(j) => setKover({ depan: j })} onHapus={() => setKover({ depan: undefined })} />
        <SlotBerkas judul="Kover belakang" jalur={kover.belakang} penggunaan="kover-belakang" nonaktif={nonaktif}
          keterangan="Tanpa abstraksi. Slogan DATA MENCERDASKAN BANGSA di tengah; barcode ISBN/ISSN hitam di atas putih di kanan bawah."
          onPilih={(j) => setKover({ belakang: j })} onHapus={() => setKover({ belakang: undefined })} />
        <SlotBerkas judul="Logo BPS resmi" jalur={k.data.logoBps} penggunaan="logo" nonaktif={nonaktif}
          keterangan="Opsional. Mengganti logo bawaan (dari Wikimedia Commons) di halaman judul dan placeholder kover."
          onPilih={(j) => toko.ubah('logoBps', j)} onHapus={() => toko.ubah('logoBps', undefined)} />
      </div>
    </Bagian>
  );
}
