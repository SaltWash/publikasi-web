import { createContext, lazy, Suspense, useContext, useEffect, useMemo, useState } from 'react';
import { boleh, type Pengguna } from '../api.ts';
import { pindah } from '../rute.ts';
import { TokoProyek, useToko, type Keadaan } from './toko.ts';
import { FormInfo, FormTampilan, FormTim, FormPengantar, FormPenutup, FormBagianTambahan } from './Formulir.tsx';
import { FormKover } from './Kover.tsx';
import { EditorBab } from './bab/EditorBab.tsx';
import { Anggota } from './Anggota.tsx';
import { Riwayat } from './Riwayat.tsx';
import { Pemeriksaan } from './Pemeriksaan.tsx';
import { TombolEkspor } from './Ekspor.tsx';

// pdf.js (±1 MB) hanya dimuat saat panel pratinjau dibuka.
const Pratinjau = lazy(() => import('./Pratinjau.tsx').then((m) => ({ default: m.Pratinjau })));

interface KonteksEditor { toko: TokoProyek; k: Keadaan; pengguna: Pengguna }
const Ctx = createContext<KonteksEditor | null>(null);
export const useEditor = () => useContext(Ctx)!;

const MENU: Array<[string, string]> = [
  ['info', 'Informasi publikasi'],
  ['tampilan', 'Tampilan'],
  ['tim', 'Tim penyusun'],
  ['pengantar', 'Kata pengantar'],
  ['tambahan', 'Bagian tambahan'],
];
const MENU_AKHIR: Array<[string, string]> = [
  ['penutup', 'Penutup'],
  ['kover', 'Kover dan logo'],
  ['periksa', 'Pemeriksaan pedoman'],
  ['anggota', 'Anggota'],
  ['riwayat', 'Riwayat'],
];

export function Editor({ proyekId, bagian, pengguna }: { proyekId: string; bagian: string[]; pengguna: Pengguna }) {
  const toko = useMemo(() => new TokoProyek(proyekId), [proyekId]);
  const k = useToko(toko);
  const [pratinjau, setPratinjau] = useState(() => localStorage.getItem('pratinjau') !== '0');

  useEffect(() => {
    toko.muat();
    const t = setInterval(() => toko.segarkan(), 15_000);
    const sebelumTutup = (e: BeforeUnloadEvent) => {
      if (toko.ambil().kotor.size || toko.ambil().menyimpan.size) { toko.tuntaskan(); e.preventDefault(); }
    };
    window.addEventListener('beforeunload', sebelumTutup);
    return () => { clearInterval(t); window.removeEventListener('beforeunload', sebelumTutup); toko.tuntaskan(); };
  }, [toko]);

  useEffect(() => { localStorage.setItem('pratinjau', pratinjau ? '1' : '0'); }, [pratinjau]);

  if (k.status === 'memuat') return <div className="memuat-layar">Memuat publikasi…</div>;
  if (k.status === 'galat') return <div className="memuat-layar">{k.galat} <button onClick={() => pindah('/')}>Kembali</button></div>;

  const aktif = bagian[0] ?? 'info';
  const babAktif = aktif === 'bab' ? bagian[1] : undefined;
  const statusSimpan = k.menyimpan.size ? 'Menyimpan…' : k.kotor.size ? 'Belum tersimpan' : 'Tersimpan';

  let isi;
  switch (aktif) {
    case 'info': isi = <FormInfo />; break;
    case 'tampilan': isi = <FormTampilan />; break;
    case 'tim': isi = <FormTim />; break;
    case 'pengantar': isi = <FormPengantar />; break;
    case 'tambahan': isi = <FormBagianTambahan />; break;
    case 'penutup': isi = <FormPenutup />; break;
    case 'kover': isi = <FormKover />; break;
    case 'periksa': isi = <Pemeriksaan />; break;
    case 'anggota': isi = <Anggota />; break;
    case 'riwayat': isi = <Riwayat />; break;
    case 'bab': {
      const bab = k.data.bab.find((b) => b.id === babAktif);
      isi = bab ? <EditorBab key={bab.id} babId={bab.id} /> : <p className="redup">Bab tidak ditemukan.</p>;
      break;
    }
    default: isi = <FormInfo />;
  }

  return (
    <Ctx.Provider value={{ toko, k, pengguna }}>
      <div className={`tata-editor ${pratinjau ? 'dengan-pratinjau' : ''}`}>
        <header className="bilah-atas">
          <button className="ikon" onClick={() => pindah('/')} title="Kembali ke daftar">←</button>
          <strong className="judul-bilah" title={k.judul}>{k.judul}</strong>
          <span className={`status-simpan ${k.kotor.size ? 'kotor' : ''}`}>{statusSimpan}</span>
          <span className="spasi" />
          <span className="redup kecil">Peran: {k.peran}</span>
          <TombolEkspor />
          <button onClick={() => setPratinjau(!pratinjau)}>{pratinjau ? 'Sembunyikan pratinjau' : 'Tampilkan pratinjau'}</button>
        </header>
        {(k.pesan || k.konflik.size > 0) && <Pemberitahuan />}
        <nav className="navigasi">
          <div className="kelompok-nav">Bagian awal</div>
          {MENU.map(([id, t]) => <TautanNav key={id} id={id} aktif={aktif === id}>{t}</TautanNav>)}
          <div className="kelompok-nav">Isi</div>
          <DaftarBab babAktif={babAktif} />
          <div className="kelompok-nav">Lainnya</div>
          {MENU_AKHIR.map(([id, t]) => <TautanNav key={id} id={id} aktif={aktif === id}>{t}</TautanNav>)}
        </nav>
        <main className="area-sunting">{isi}</main>
        {pratinjau && <Suspense fallback={<aside className="panel-pratinjau" aria-busy="true"><div className="kepala-pratinjau"><strong>Pratinjau</strong><span className="redup kecil">Memuat…</span></div></aside>}><Pratinjau /></Suspense>}
      </div>
    </Ctx.Provider>
  );
}

function TautanNav({ id, aktif, children }: { id: string; aktif: boolean; children: React.ReactNode }) {
  const { k } = useEditor();
  return <a className={`tautan-nav ${aktif ? 'aktif' : ''}`} href={`#/proyek/${k.id}/${id}`}>{children}</a>;
}

function Pemberitahuan() {
  const { toko, k } = useEditor();
  return (
    <div className="pemberitahuan" role="alert">
      {k.pesan && <span>{k.pesan}</span>}
      {[...k.konflik].map((b) => (
        <span key={b}> Bagian <b>{b.startsWith('bab:') ? k.data.bab.find((x) => `bab:${x.id}` === b)?.judul ?? b : b}</b> sudah diubah orang lain.{' '}
          <button onClick={() => toko.ambilVersiServer(b)}>Muat versi terbaru (buang perubahan saya)</button>
        </span>
      ))}
    </div>
  );
}

function DaftarBab({ babAktif }: { babAktif?: string }) {
  const { toko, k, pengguna } = useEditor();
  const bolehStruktur = boleh(k.peran, 'penyunting');
  const tambah = async () => {
    const judul = prompt('Judul bab baru');
    if (!judul?.trim()) return;
    try {
      const id = await toko.tambahBab(judul.trim());
      pindah(`/proyek/${k.id}/bab/${id}`);
    } catch (e: any) { alert(e.message); }
  };
  const geser = async (i: number, arah: -1 | 1) => {
    const ids = k.data.bab.map((b) => b.id);
    const j = i + arah;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    try { await toko.urutkanBab(ids); } catch (e: any) { alert(e.message); }
  };
  return (
    <>
      {k.data.bab.map((b, i) => {
        const kunci = k.kunci.find((x) => x.babId === b.id && x.penggunaId !== pengguna.id);
        return (
          <div key={b.id} className={`tautan-nav bab ${babAktif === b.id ? 'aktif' : ''}`}>
            <a href={`#/proyek/${k.id}/bab/${b.id}`}>{i + 1}. {b.judul}</a>
            {kunci && <span className="lencana-kunci" title={`Disunting ${kunci.nama}`}>✎ {kunci.nama.split(' ')[0]}</span>}
            {bolehStruktur && (
              <span className="aksi-bab">
                <button className="ikon" title="Naikkan" onClick={() => geser(i, -1)} disabled={i === 0}>↑</button>
                <button className="ikon" title="Turunkan" onClick={() => geser(i, 1)} disabled={i === k.data.bab.length - 1}>↓</button>
              </span>
            )}
          </div>
        );
      })}
      {bolehStruktur && <button className="tambah-bab" onClick={tambah}>+ Tambah bab</button>}
    </>
  );
}
