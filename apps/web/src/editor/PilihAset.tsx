// Pemilih dan pengunggah aset proyek (gambar, kover jadi, pembatas).
import { useEffect, useState } from 'react';
import { api, GalatApi, ukuranBerkas, urlAset, type Aset, type CatatanPeriksa } from '../api.ts';
import { DaftarCatatan, Dialog, Kosong } from '../komponen.tsx';
import { useEditor } from './Editor.tsx';

export type Penggunaan = 'kover-depan' | 'kover-belakang' | 'pembatas' | 'gambar' | 'logo' | 'foto' | 'tanda-tangan';

const PETUNJUK: Record<Penggunaan, string> = {
  'kover-depan': 'Desain jadi satu halaman penuh seukuran halaman PDF. PDF/SVG, atau PNG/JPEG 150–220 ppi (A4: ±1.250–1.800 px lebar).',
  'kover-belakang': 'Desain jadi satu halaman penuh seukuran halaman PDF. PDF/SVG, atau PNG/JPEG 150–220 ppi (A4: ±1.250–1.800 px lebar).',
  pembatas: 'Desain jadi satu halaman penuh; ditempatkan di halaman ganjil sebelum bab.',
  gambar: 'Peta, foto, atau infografis. SVG/PDF tetap tajam; PNG/JPEG 950–1.400 px untuk lebar penuh A4. Untuk grafik dari angka, pakai blok Grafik dari data.',
  foto: 'Foto resmi penanda tangan, potret 3:4 (mis. 600 × 800 px). Ditampilkan 3 × 4 cm di samping blok tanda tangan.',
  'tanda-tangan': 'Hanya pindaian tanda tangan resmi dengan izin pejabat yang bersangkutan. PNG berlatar transparan atau SVG.',
  logo: 'Berkas resmi logo BPS (SK Kepala BPS 248/2006) tanpa efek bayangan atau garis tepi.',
};

export function Pratilik({ aset, kecil }: { aset: Pick<Aset, 'id' | 'jenis' | 'namaAsli'>; kecil?: boolean }) {
  const { k } = useEditor();
  if (aset.jenis === 'application/pdf') return <div className={`pratilik pdf ${kecil ? 'kecil' : ''}`}>PDF<br /><small>{aset.namaAsli}</small></div>;
  return <img className={`pratilik ${kecil ? 'kecil' : ''}`} src={urlAset(k.id, aset)} alt={aset.namaAsli} loading="lazy" />;
}

export function PilihAset({ penggunaan, onPilih, onTutup }: { penggunaan: Penggunaan; onPilih: (a: Aset, catatan: CatatanPeriksa[]) => void; onTutup: () => void }) {
  const { k } = useEditor();
  const [daftar, setDaftar] = useState<Aset[] | null>(null);
  const [sibuk, setSibuk] = useState(false);
  const [galat, setGalat] = useState('');
  const [hasil, setHasil] = useState<{ aset: Aset; pemeriksaan: CatatanPeriksa[]; ukuranAsal?: number } | null>(null);

  const perkecil = async (a: Aset) => {
    setSibuk(true);
    setGalat('');
    try {
      const r = await api.post(`/proyek/${k.id}/aset/${a.id}/perkecil`, { penggunaan });
      setHasil(r);
      setDaftar((d) => [r.aset, ...(d ?? [])]);
    } catch (e) {
      setGalat(e instanceof GalatApi ? e.message : 'Gagal memperkecil gambar');
    } finally {
      setSibuk(false);
    }
  };
  const bisaPerkecil = (h: NonNullable<typeof hasil>) =>
    (h.aset.jenis === 'image/png' || h.aset.jenis === 'image/jpeg') && h.pemeriksaan.some((c) => /melebihi kebutuhan/.test(c.pesan));

  useEffect(() => { api.get(`/proyek/${k.id}/aset`).then((r) => setDaftar(r.aset)); }, [k.id]);

  const unggah = async (f: File | undefined) => {
    if (!f) return;
    setSibuk(true);
    setGalat('');
    try {
      const fd = new FormData();
      fd.set('berkas', f);
      fd.set('penggunaan', penggunaan);
      const r = await api.post(`/proyek/${k.id}/aset`, fd);
      setHasil(r);
      setDaftar((d) => [r.aset, ...(d ?? [])]);
    } catch (e) {
      setGalat(e instanceof GalatApi ? e.message : 'Unggah gagal; periksa koneksi lalu coba lagi');
    } finally {
      setSibuk(false);
    }
  };

  return (
    <Dialog judul="Pilih atau unggah berkas" onTutup={onTutup} lebar={760}>
      <p className="redup">{PETUNJUK[penggunaan]}</p>
      <label className={`area-unggah ${sibuk ? 'sibuk' : ''}`}>
        <input type="file" accept=".png,.jpg,.jpeg,.svg,.pdf,image/png,image/jpeg,image/svg+xml,application/pdf" disabled={sibuk}
          onChange={(e) => unggah(e.target.files?.[0])} />
        <span>{sibuk ? 'Mengunggah…' : 'Pilih berkas dari komputer (maks. 25 MB)'}</span>
      </label>
      {galat && <div className="pesan-galat" role="alert">{galat}</div>}
      {hasil && (
        <div className="kartu hasil-unggah">
          <Pratilik aset={hasil.aset} kecil />
          <div>
            <p><strong>{hasil.aset.namaAsli}</strong> terunggah ({hasil.aset.lebar ? `${hasil.aset.lebar} × ${hasil.aset.tinggi} px, ` : ''}{ukuranBerkas(hasil.aset.ukuran)}{hasil.ukuranAsal ? `; semula ${ukuranBerkas(hasil.ukuranAsal)}` : ''}).</p>
            <DaftarCatatan catatan={hasil.pemeriksaan} />
            <div className="aksi" style={{ justifyContent: 'flex-start' }}>
              <button type="button" className="utama" onClick={() => onPilih(hasil.aset, hasil.pemeriksaan)}>Gunakan berkas ini</button>
              {bisaPerkecil(hasil) && <button type="button" disabled={sibuk} onClick={() => perkecil(hasil.aset)}>{sibuk ? 'Memperkecil…' : 'Perkecil ke ukuran layar'}</button>}
            </div>
          </div>
        </div>
      )}
      <h4>Berkas di proyek ini</h4>
      {daftar === null ? <p className="redup">Memuat…</p> : daftar.length === 0 ? (
        <Kosong judul="Belum ada berkas" alasan="Berkas yang diunggah bisa dipakai ulang di bagian mana pun." />
      ) : (
        <ul className="galeri">
          {daftar.map((a) => (
            <li key={a.id}>
              <button type="button" onClick={() => onPilih(a, [])} title={a.namaAsli}>
                <Pratilik aset={a} kecil />
                <span className="kecil">{a.namaAsli}</span>
                <span className="kecil redup">{ukuranBerkas(a.ukuran)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Dialog>
  );
}

/** Cari info aset dari path "aset/<id>.<ext>". */
export function useInfoAset(jalur: string | undefined) {
  const { k } = useEditor();
  const [aset, setAset] = useState<Aset | null>(null);
  useEffect(() => {
    if (!jalur) { setAset(null); return; }
    let batal = false;
    api.get(`/proyek/${k.id}/aset`).then((r) => { if (!batal) setAset(r.aset.find((a: Aset) => a.jalur === jalur) ?? null); });
    return () => { batal = true; };
  }, [jalur, k.id]);
  return aset;
}
