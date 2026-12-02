import { useEffect, useMemo, useState } from 'react';
import { metadataSeri, type ProfilKantor, type Seri } from '@publikasi-bps/model';
import { api, GalatApi, type Pengguna } from '../api.ts';
import { pindah } from '../rute.ts';
import { Centang, Dialog } from '../komponen.tsx';
import { GantiSandi, KelolaPengguna } from './KelolaPengguna.tsx';

interface RingkasProyek { id: string; judul: string; versi: number; diubah: string; peran: string }

export function DaftarProyek({ pengguna, onKeluar }: { pengguna: Pengguna; onKeluar: () => void }) {
  const [daftar, setDaftar] = useState<RingkasProyek[] | null>(null);
  const [buat, setBuat] = useState(false);
  const [duplikat, setDuplikat] = useState<RingkasProyek | null>(null);
  const [kelola, setKelola] = useState(false);
  const [gantiSandi, setGantiSandi] = useState(false);

  const muat = () => api.get('/proyek').then((r) => setDaftar(r.proyek));
  useEffect(() => { muat(); }, []);

  return (
    <div className="halaman">
      <header className="bilah-atas">
        <strong>Publikasi BPS</strong>
        <span className="spasi" />
        {pengguna.admin && <button onClick={() => setKelola(true)}>Kelola pengguna</button>}
        <span className="redup">{pengguna.nama}</span>
        <button onClick={() => setGantiSandi(true)}>Ganti kata sandi</button>
        <button onClick={onKeluar}>Keluar</button>
      </header>
      <main className="isi-sempit">
        <div className="baris-judul">
          <h2>Publikasi saya</h2>
          <button className="utama" onClick={() => setBuat(true)}>+ Publikasi baru</button>
        </div>
        {daftar === null ? <p className="redup">Memuat…</p> : daftar.length === 0 ? (
          <div className="kosong">Belum ada publikasi. Buat publikasi baru untuk mulai menulis.</div>
        ) : (
          <ul className="daftar-proyek">
            {daftar.map((p) => (
              <li key={p.id}>
                <a className="tautan-proyek" href={`#/proyek/${p.id}`}>
                  <span className="judul-proyek">{p.judul}</span>
                  <span className="redup kecil">{p.peran} · diubah {new Date(p.diubah).toLocaleString('id-ID')} · versi {p.versi}</span>
                </a>
                <button type="button" onClick={() => setDuplikat(p)} aria-label={`Duplikasi ${p.judul}`}>Duplikasi</button>
              </li>
            ))}
          </ul>
        )}
      </main>
      {buat && <BuatProyek onTutup={() => setBuat(false)} />}
      {duplikat && <Duplikasi sumber={duplikat} onTutup={() => setDuplikat(null)} />}
      {kelola && <KelolaPengguna saya={pengguna} onTutup={() => setKelola(false)} />}
      {gantiSandi && <GantiSandi onTutup={() => setGantiSandi(false)} />}
    </div>
  );
}

function BuatProyek({ onTutup }: { onTutup: () => void }) {
  const tahun = new Date().getFullYear();
  const [info, setInfo] = useState<{ kantor: ProfilKantor; seri: Seri[] } | null>(null);
  const [seri, setSeri] = useState('statistik-daerah');
  const [tahunTerbit, setTahunTerbit] = useState(tahun);
  const [kecamatan, setKecamatan] = useState('');
  const [kodeKecamatan, setKodeKecamatan] = useState('');
  const [bebas, setBebas] = useState({ judul: '', wilayah: '', tahunJudul: String(tahun) });
  const [galat, setGalat] = useState('');

  useEffect(() => { api.get('/proyek/~/seri').then(setInfo).catch(() => setGalat('Gagal memuat daftar seri')); }, []);
  const s = info?.seri.find((x) => x.id === seri);
  const pratinjau = useMemo(() => (info && seri !== 'lainnya'
    ? metadataSeri({ seri, tahunTerbit, kecamatan, kodeKecamatan }, info.kantor) : null), [info, seri, tahunTerbit, kecamatan, kodeKecamatan]);

  const kirim = async (e: React.FormEvent) => {
    e.preventDefault();
    setGalat('');
    try {
      const badan = seri === 'lainnya'
        ? { ...bebas, wilayah: bebas.wilayah || undefined, tahunTerbit, penerbit: info?.kantor.penerbit.nama ?? 'Badan Pusat Statistik', kotaPenerbit: info?.kantor.penerbit.kota }
        : { seri, tahunTerbit, kecamatan: kecamatan || undefined, kodeKecamatan: kodeKecamatan || undefined };
      const r = await api.post('/proyek', badan);
      pindah(`/proyek/${r.id}`);
    } catch (err) {
      setGalat(err instanceof GalatApi ? (err.detail?.masalah?.[0]?.pesan ?? err.message) : String(err));
    }
  };

  return (
    <Dialog judul="Publikasi baru" onTutup={onTutup} lebar={620}>
      <form className="formulir" onSubmit={kirim}>
        <label>Seri publikasi
          <select value={seri} onChange={(e) => setSeri(e.target.value)}>
            {(info?.seri ?? []).map((x) => <option key={x.id} value={x.id}>{x.nama}</option>)}
          </select>
        </label>
        {s?.keterangan && <p className="redup kecil">{s.keterangan}</p>}
        <label>Tahun terbit<input type="number" value={tahunTerbit} onChange={(e) => setTahunTerbit(Number(e.target.value) || tahun)} required /></label>
        {s?.tingkat === 'kecamatan' && (
          <div className="dua-kolom">
            <label>Nama kecamatan<input value={kecamatan} onChange={(e) => setKecamatan(e.target.value)} required placeholder="Delta Pawan" /></label>
            <label>Kode kecamatan (7 digit)<input value={kodeKecamatan} onChange={(e) => setKodeKecamatan(e.target.value.replace(/\D/g, '').slice(0, 7))} inputMode="numeric" placeholder="6106071" /></label>
          </div>
        )}
        {seri === 'lainnya' && (
          <>
            <label>Judul inti<input value={bebas.judul} onChange={(e) => setBebas({ ...bebas, judul: e.target.value })} required placeholder="Statistik Pelabuhan Laut" /></label>
            <label>Wilayah<input value={bebas.wilayah} onChange={(e) => setBebas({ ...bebas, wilayah: e.target.value })} placeholder={info?.kantor.wilayah} /></label>
            <label>Tahun judul<input value={bebas.tahunJudul} onChange={(e) => setBebas({ ...bebas, tahunJudul: e.target.value })} required placeholder="2025 atau 2021–2025" /></label>
          </>
        )}
        {pratinjau && (
          <div className="kartu pratinjau-seri" role="status">
            <div className="redup kecil">Judul</div>
            <strong>{pratinjau.judulLengkap ?? [pratinjau.judul, pratinjau.wilayah, pratinjau.tahunJudul].join(' ')}</strong>
            <div className="redup kecil">Katalog {pratinjau.katalog} · nomor publikasi {pratinjau.nomorPublikasi}{pratinjau.issn ? ` · ISSN ${pratinjau.issn}` : ''}</div>
          </div>
        )}
        <p className="redup kecil">Penerbit: {info?.kantor.penerbit.nama ?? '…'}. Isian bertanda [ ] dilengkapi kemudian; semua isian bisa diubah di Informasi publikasi.</p>
        {galat && <div className="pesan-galat" role="alert">{galat}</div>}
        <div className="aksi"><button type="button" onClick={onTutup}>Batal</button><button className="utama" disabled={!info}>Buat</button></div>
      </form>
    </Dialog>
  );
}

/** Salin publikasi ke publikasi baru: edisi tahun berikutnya atau wilayah lain (mis. kecamatan). */
function Duplikasi({ sumber, onTutup }: { sumber: RingkasProyek; onTutup: () => void }) {
  const [asal, setAsal] = useState<any>(null);
  const [f, setF] = useState({ judulLengkap: '', wilayah: '', tahunJudul: '', tahunTerbit: 0, katalog: '', issn: '' });
  const [kosongkan, setKosongkan] = useState(true);
  const [galat, setGalat] = useState('');
  const [sibuk, setSibuk] = useState(false);

  useEffect(() => {
    api.get(`/proyek/${sumber.id}`).then((p) => {
      const m = p.data.meta;
      setAsal(m);
      setF({
        judulLengkap: m.judulLengkap ?? [m.judul, m.wilayah, m.tahunJudul].filter(Boolean).join(' '),
        wilayah: m.wilayah ?? '', tahunJudul: m.tahunJudul, tahunTerbit: m.tahunTerbit, katalog: m.katalog, issn: m.issn ?? '',
      });
    }).catch((e) => setGalat(e instanceof GalatApi ? e.message : String(e)));
  }, [sumber.id]);

  // Wilayah dan tahun ikut diganti di judul lengkap agar tetap konsisten.
  const gantiDiJudul = (lama: string, baru: string, judul: string) => (lama && judul.includes(lama) ? judul.split(lama).join(baru) : judul);
  const setWilayah = (v: string) => setF((x) => ({ ...x, wilayah: v, judulLengkap: gantiDiJudul(x.wilayah, v, x.judulLengkap) }));
  const setTahunJudul = (v: string) => setF((x) => ({ ...x, tahunJudul: v, judulLengkap: gantiDiJudul(x.tahunJudul, v, x.judulLengkap) }));
  const tahunBerikutnya = () => {
    const t = Number(f.tahunJudul);
    const rentang = /^(\d{4})–(\d{4})$/.exec(f.tahunJudul);
    const baru = rentang ? `${Number(rentang[1]) + 1}–${Number(rentang[2]) + 1}` : Number.isFinite(t) && t > 0 ? String(t + 1) : f.tahunJudul;
    setF((x) => ({ ...x, tahunTerbit: x.tahunTerbit + 1, tahunJudul: baru, judulLengkap: gantiDiJudul(x.tahunJudul, baru, x.judulLengkap) }));
  };

  const kirim = async (e: React.FormEvent) => {
    e.preventDefault();
    setSibuk(true);
    setGalat('');
    try {
      const r = await api.post(`/proyek/${sumber.id}/duplikat`, {
        kosongkanAngka: kosongkan,
        ubah: {
          wilayah: f.wilayah || null,
          tahunJudul: f.tahunJudul,
          tahunTerbit: f.tahunTerbit,
          katalog: f.katalog,
          issn: f.issn || null,
          // Judul lengkap disimpan hanya bila berbeda dari susunan baku judul–wilayah–tahun.
          judulLengkap: f.judulLengkap === [asal.judul, f.wilayah, f.tahunJudul].filter(Boolean).join(' ') && !asal.judulLengkap ? null : f.judulLengkap,
        },
      });
      pindah(`/proyek/${r.id}`);
    } catch (err) {
      setGalat(err instanceof GalatApi ? (err.detail?.masalah?.[0] ? `${err.message}: ${err.detail.masalah[0].jalur} ${err.detail.masalah[0].pesan}` : err.message) : String(err));
    } finally {
      setSibuk(false);
    }
  };

  return (
    <Dialog judul="Duplikasi publikasi" onTutup={onTutup} lebar={640}>
      {!asal ? <p className="redup">{galat || 'Memuat…'}</p> : (
        <form className="formulir" onSubmit={kirim}>
          <p className="redup kecil">Menyalin isi, tabel, grafik, gambar, kover, dan pembatas dari <b>{sumber.judul}</b> menjadi publikasi baru milik Anda. Publikasi asal tidak berubah.</p>
          <div className="aksi" style={{ justifyContent: 'flex-start' }}>
            <button type="button" onClick={tahunBerikutnya}>Edisi tahun berikutnya (+1)</button>
          </div>
          <label>Wilayah<input value={f.wilayah} onChange={(e) => setWilayah(e.target.value)} placeholder="Kecamatan Delta Pawan" /></label>
          <div className="dua-kolom">
            <label>Tahun judul<input value={f.tahunJudul} onChange={(e) => setTahunJudul(e.target.value)} required /></label>
            <label>Tahun terbit<input type="number" value={f.tahunTerbit} onChange={(e) => setF({ ...f, tahunTerbit: Number(e.target.value) || f.tahunTerbit })} required /></label>
          </div>
          <label>Judul lengkap<input value={f.judulLengkap} onChange={(e) => setF({ ...f, judulLengkap: e.target.value })} required /></label>
          <div className="dua-kolom">
            <label>Nomor katalog<input value={f.katalog} onChange={(e) => setF({ ...f, katalog: e.target.value.replace(/\s+/g, '') })} required /></label>
            <label>ISSN<input value={f.issn} onChange={(e) => setF({ ...f, issn: e.target.value })} placeholder="kosongkan bila tidak ada" /></label>
          </div>
          <p className="redup kecil">Wilayah lain di tingkat kecamatan: ganti akhiran katalog dengan kode kecamatan 7 digit, dan ISSN-nya bila berbeda. Bila tahun terbit berubah, nomor publikasi dan tanggal kata pengantar dikosongkan untuk diisi ulang, dan volume edisi bertambah.</p>
          <Centang label="Kosongkan angka tabel dan grafik" nilai={kosongkan} onUbah={setKosongkan}
            petunjuk="judul, kepala kolom, dan uraian baris tetap; angka diisi atau ditempel ulang dari Excel" />
          {galat && <div className="pesan-galat" role="alert">{galat}</div>}
          <div className="aksi"><button type="button" onClick={onTutup}>Batal</button><button className="utama" disabled={sibuk}>{sibuk ? 'Menyalin…' : 'Duplikasi'}</button></div>
        </form>
      )}
    </Dialog>
  );
}
