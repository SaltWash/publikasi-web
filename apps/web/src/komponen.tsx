// Komponen antarmuka kecil yang dipakai bersama.
// Aturan formulir: label terlihat di atas setiap kolom; placeholder hanya contoh
// format; galat menjelaskan apa yang salah dan apa yang harus dilakukan, terikat
// ke kolom lewat aria-describedby; baris bantuan memesan tinggi agar tata letak
// tidak bergeser saat galat muncul.
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';

export function Dialog({ judul, onTutup, children, lebar }: { judul: string; onTutup: () => void; children: ReactNode; lebar?: number }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    const tutup = (e: Event) => { e.preventDefault(); onTutup(); };
    d.addEventListener('cancel', tutup);
    return () => d.removeEventListener('cancel', tutup);
  }, [onTutup]);
  return (
    <dialog ref={ref} className="dialog" aria-label={judul} style={lebar ? { width: lebar } : undefined}
      onMouseDown={(e) => e.target === e.currentTarget && onTutup()}>
      <div className="kepala-dialog"><h3>{judul}</h3><button type="button" className="ikon" onClick={onTutup} aria-label="Tutup">×</button></div>
      <div className="badan-dialog">{children}</div>
    </dialog>
  );
}

interface PropsIsian {
  label: string;
  nilai: string | number | undefined;
  onUbah: (v: string) => void;
  petunjuk?: string;
  wajib?: boolean;
  nonaktif?: boolean;
  jenis?: string;
  placeholder?: string;
  multibaris?: boolean;
  /** Mengembalikan pesan galat, atau null bila valid. Diperiksa setelah kolom pernah ditinggalkan. */
  periksa?: (v: string) => string | null;
  daftarSaran?: string[];
  /** Merapikan masukan saat kolom ditinggalkan (mis. menghapus spasi), sebelum divalidasi. */
  normalisasi?: (v: string) => string;
}

export function Isian({ label, nilai, onUbah, petunjuk, wajib, nonaktif, jenis = 'text', placeholder, multibaris, periksa, daftarSaran, normalisasi }: PropsIsian) {
  const id = useId();
  const [disentuh, setDisentuh] = useState(false);
  const teks = nilai === undefined || nilai === null ? '' : String(nilai);
  const galat = disentuh && periksa ? periksa(teks) : wajib && disentuh && !teks.trim() ? `${label} wajib diisi` : null;
  const umum = {
    id, value: teks, disabled: nonaktif, placeholder,
    'aria-invalid': galat ? true : undefined,
    'aria-required': wajib || undefined,
    'aria-describedby': `${id}-bantuan`,
    onBlur: () => {
      setDisentuh(true);
      if (normalisasi) { const rapi = normalisasi(teks); if (rapi !== teks) onUbah(rapi); }
    },
  };
  return (
    <div className="isian">
      <label htmlFor={id}>{label}{wajib && <span className="wajib"> (wajib)</span>}</label>
      {multibaris
        ? <textarea {...umum} rows={3} onChange={(e) => onUbah(e.target.value)} />
        : <input {...umum} type={jenis} list={daftarSaran ? `${id}-saran` : undefined} onChange={(e) => onUbah(e.target.value)} />}
      {daftarSaran && <datalist id={`${id}-saran`}>{daftarSaran.map((s) => <option key={s} value={s} />)}</datalist>}
      <small id={`${id}-bantuan`} className={galat ? 'bantuan galat' : 'bantuan'} aria-live="polite">{galat ?? petunjuk ?? ''}</small>
    </div>
  );
}

/** Kolom kata sandi dengan tombol tampilkan/sembunyikan. */
export function IsianSandi({ label, nilai, onUbah, autoComplete, minLength, id }: {
  label: string; nilai: string; onUbah: (v: string) => void; autoComplete: string; minLength?: number; id?: string;
}) {
  const otomatis = useId();
  const idKolom = id ?? otomatis;
  const [lihat, setLihat] = useState(false);
  return (
    <div className="isian">
      <label htmlFor={idKolom}>{label}</label>
      <div className="kolom-sandi">
        <input id={idKolom} type={lihat ? 'text' : 'password'} value={nilai} onChange={(e) => onUbah(e.target.value)} required minLength={minLength} autoComplete={autoComplete} />
        <button type="button" className="ikon" onClick={() => setLihat(!lihat)} aria-pressed={lihat} aria-controls={idKolom}>{lihat ? 'Sembunyikan' : 'Tampilkan'}</button>
      </div>
    </div>
  );
}

export function Pilihan<T extends string>({ label, nilai, opsi, onUbah, nonaktif, petunjuk }: {
  label: string; nilai: T; opsi: Array<[T, string]>; onUbah: (v: T) => void; nonaktif?: boolean; petunjuk?: string;
}) {
  const id = useId();
  return (
    <div className="isian">
      <label htmlFor={id}>{label}</label>
      <select id={id} value={nilai} onChange={(e) => onUbah(e.target.value as T)} disabled={nonaktif} aria-describedby={`${id}-bantuan`}>
        {opsi.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
      <small id={`${id}-bantuan`} className="bantuan">{petunjuk ?? ''}</small>
    </div>
  );
}

export function Centang({ label, nilai, onUbah, nonaktif, petunjuk }: { label: string; nilai: boolean; onUbah: (v: boolean) => void; nonaktif?: boolean; petunjuk?: string }) {
  return (
    <label className="centang">
      <input type="checkbox" checked={nilai} onChange={(e) => onUbah(e.target.checked)} disabled={nonaktif} />
      <span>{label}{petunjuk && <small className="redup"> {petunjuk}</small>}</span>
    </label>
  );
}

export function DaftarCatatan({ catatan }: { catatan: Array<{ tingkat: 'wajib' | 'saran'; pesan: string }> }) {
  if (!catatan.length) return null;
  return (
    <ul className="daftar-catatan">
      {catatan.map((c, i) => <li key={i} className={c.tingkat}><span className="lencana">{c.tingkat === 'wajib' ? 'Wajib' : 'Saran'}</span> {c.pesan}</li>)}
    </ul>
  );
}

/** Keadaan kosong: apa yang kosong, mengapa penting, satu aksi. */
export function Kosong({ judul, alasan, aksi }: { judul: string; alasan?: string; aksi?: ReactNode }) {
  return (
    <div className="kosong">
      <p><strong>{judul}</strong></p>
      {alasan && <p className="redup">{alasan}</p>}
      {aksi}
    </div>
  );
}

/** Pemberitahuan singkat dengan tombol Urungkan (aksi yang bisa dibalik dijalankan langsung). */
export function useUrungkan() {
  const [info, setInfo] = useState<{ pesan: string; urungkan: () => void } | null>(null);
  useEffect(() => {
    if (!info) return;
    const t = setTimeout(() => setInfo(null), 8000);
    return () => clearTimeout(t);
  }, [info]);
  const elemen = info && (
    <div className="roti" role="status">
      {info.pesan}
      <button type="button" onClick={() => { info.urungkan(); setInfo(null); }}>Urungkan</button>
    </div>
  );
  return { tawarkan: (pesan: string, urungkan: () => void) => setInfo({ pesan, urungkan }), elemen };
}

/** Bagian halaman dengan judul dan penjelasan singkat aturan pedoman yang diterapkan otomatis. */
export function Bagian({ judul, keterangan, children, aksi }: { judul: string; keterangan?: ReactNode; children: ReactNode; aksi?: ReactNode }) {
  return (
    <section className="bagian">
      <div className="kepala-bagian">
        <h2>{judul}</h2>
        {aksi}
      </div>
      {keterangan && <p className="keterangan">{keterangan}</p>}
      {children}
    </section>
  );
}
