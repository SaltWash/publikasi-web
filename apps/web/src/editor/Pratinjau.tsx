// Pratinjau: PDF dirender server dengan template yang sama dengan ekspor final,
// lalu ditampilkan per bentang (halaman genap kiri, ganjil kanan) dengan pdf.js.
import { useEffect, useRef, useState } from 'react';
import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { api, GalatApi, unduh, type Temuan } from '../api.ts';
import { Dialog } from '../komponen.tsx';
import { useEditor } from './Editor.tsx';
import { DaftarTemuan } from './Pemeriksaan.tsx';

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

const LEBAR_HALAMAN = 230;

export function Pratinjau() {
  const { toko, k } = useEditor();
  const wadah = useRef<HTMLDivElement>(null);
  const [status, setStatus] = useState<'memuat' | 'siap' | 'galat'>('memuat');
  const [pesan, setPesan] = useState('');
  const [info, setInfo] = useState('');
  const giliran = useRef(0);

  useEffect(() => {
    // Perbarui setelah perubahan tersimpan; tunggu jeda agar tidak merender setiap ketikan.
    if (k.kotor.size || k.menyimpan.size) return;
    const t = setTimeout(() => perbarui(), 600);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k.versi, k.kotor.size, k.menyimpan.size]);

  async function perbarui() {
    const g = ++giliran.current;
    setStatus('memuat');
    try {
      const blob: Blob = await api.post(`/proyek/${k.id}/pdf`, { mode: 'pratinjau' });
      const dok = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
      const kanvas: HTMLCanvasElement[] = [];
      for (let i = 1; i <= dok.numPages; i++) {
        if (g !== giliran.current) return; // pratinjau lebih baru sudah dimulai
        const hal = await dok.getPage(i);
        const v0 = hal.getViewport({ scale: 1 });
        const skala = (LEBAR_HALAMAN / v0.width) * (window.devicePixelRatio || 1);
        const vp = hal.getViewport({ scale: skala });
        const c = document.createElement('canvas');
        c.width = vp.width;
        c.height = vp.height;
        c.style.width = `${LEBAR_HALAMAN}px`;
        c.setAttribute('aria-label', `Halaman ${i}`);
        await hal.render({ canvas: c, canvasContext: c.getContext('2d')!, viewport: vp }).promise;
        kanvas.push(c);
      }
      if (g !== giliran.current || !wadah.current) return;
      // Bentang: halaman 1 (kover) sendiri di kanan, lalu pasangan genap|ganjil.
      const w = wadah.current;
      w.replaceChildren();
      const bentang = (kiri?: HTMLCanvasElement, kanan?: HTMLCanvasElement, nomor?: string) => {
        const d = document.createElement('div');
        d.className = 'bentang';
        const sisi = (c?: HTMLCanvasElement) => {
          const s = document.createElement('div');
          s.className = 'sisi';
          if (c) s.append(c);
          return s;
        };
        d.append(sisi(kiri), sisi(kanan));
        const lbl = document.createElement('div');
        lbl.className = 'label-bentang';
        lbl.textContent = nomor ?? '';
        w.append(lbl, d);
      };
      bentang(undefined, kanvas[0], 'Kover depan');
      for (let i = 1; i < kanvas.length; i += 2) bentang(kanvas[i], kanvas[i + 1], `Halaman ${i + 1}–${Math.min(i + 2, kanvas.length)}`);
      setInfo(`${dok.numPages} halaman fisik`);
      setStatus('siap');
    } catch (e) {
      if (g !== giliran.current) return;
      setStatus('galat');
      setPesan(e instanceof GalatApi ? e.message : 'Pratinjau gagal dimuat');
    }
  }

  return (
    <aside className="panel-pratinjau" aria-label="Pratinjau">
      <div className="kepala-pratinjau">
        <strong>Pratinjau</strong>
        <span className="redup kecil" role="status">{status === 'memuat' ? 'Memperbarui…' : status === 'galat' ? pesan : info}</span>
        <button type="button" onClick={async () => { await toko.tuntaskan(); perbarui(); }}>Perbarui</button>
      </div>
      <div className="isi-pratinjau" ref={wadah} />
    </aside>
  );
}

export function TombolEkspor() {
  const { toko, k } = useEditor();
  const [sibuk, setSibuk] = useState<'' | 'draf' | 'final'>('');
  const [temuan, setTemuan] = useState<Temuan[] | null>(null);
  const [galat, setGalat] = useState('');

  const ekspor = async (mode: 'draf' | 'final', konfirmasi = false) => {
    setSibuk(mode);
    setGalat('');
    try {
      await toko.tuntaskan();
      const blob: Blob = await api.post(`/proyek/${k.id}/pdf`, { mode, konfirmasi });
      unduh(blob, `${k.judul}${mode === 'draf' ? ' (draf)' : ''}.pdf`);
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
