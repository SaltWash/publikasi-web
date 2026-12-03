// Penyuntingan satu bab. Bab dikunci saat dibuka agar suntingan dua orang tidak
// saling menimpa; kunci diperpanjang berkala dan dilepas saat ditutup.
import { useEffect, useState } from 'react';
import type { Bab } from '@publikasi-bps/model';
import { boleh } from '../../api.ts';
import { pindah } from '../../rute.ts';
import { DaftarCatatan, Isian } from '../../komponen.tsx';
import { useEditor } from '../Editor.tsx';
import { PilihAset, Pratilik, useInfoAset } from '../PilihAset.tsx';
import { SuntingBlok } from './SuntingBlok.tsx';

type StatusKunci = { jenis: 'menunggu' } | { jenis: 'milik' } | { jenis: 'dipakai'; oleh?: string; pesan: string } | { jenis: 'baca' };

export function EditorBab({ babId }: { babId: string }) {
  const { toko, k } = useEditor();
  const bab = k.data.bab.find((b) => b.id === babId)!;
  const nomor = k.data.bab.findIndex((b) => b.id === babId) + 1;
  const bolehTulis = boleh(k.peran, 'penulis');
  const [kunci, setKunci] = useState<StatusKunci>(bolehTulis ? { jenis: 'menunggu' } : { jenis: 'baca' });
  const [pilihPembatas, setPilihPembatas] = useState(false);
  const [catatanPembatas, setCatatanPembatas] = useState<any[]>([]);
  const pembatas = useInfoAset(bab.pembatas);

  const ambil = async (paksa = false) => {
    const r = await toko.kunciBab(babId, paksa);
    setKunci(r.ok ? { jenis: 'milik' } : { jenis: 'dipakai', oleh: r.oleh, pesan: r.pesan });
  };

  useEffect(() => {
    if (!bolehTulis) return;
    ambil();
    const t = setInterval(() => { toko.kunciBab(babId).then((r) => { if (!r.ok) setKunci({ jenis: 'dipakai', oleh: r.oleh, pesan: r.pesan }); }); }, 120_000);
    // Saat tab ditutup atau dimuat ulang, permintaan biasa dibatalkan browser;
    // keepalive memastikan kunci tetap dilepas agar bab tidak tertahan 5 menit.
    const lepasSaatKeluar = () => toko.lepasBabSegera(babId);
    window.addEventListener('pagehide', lepasSaatKeluar);
    return () => { clearInterval(t); window.removeEventListener('pagehide', lepasSaatKeluar); toko.lepasBab(babId); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [babId, bolehTulis]);

  const bisaSunting = kunci.jenis === 'milik';
  // Tanpa kunci, tidak ada perubahan yang boleh dicatat (mis. event dari komponen hanya-baca).
  const ubah = (p: Partial<Bab>) => { if (bisaSunting) toko.ubahBab({ ...bab, ...p }); };

  const hapusBab = async () => {
    if (!confirm(`Hapus bab "${bab.judul}"? Bab masih bisa dipulihkan dari Riwayat.`)) return;
    try {
      await toko.hapusBab(babId);
      pindah(`/proyek/${k.id}/info`);
    } catch (e: any) { alert(e.message); }
  };

  return (
    <div className="editor-bab">
      <div className="kepala-bab">
        <span className="redup">Bab {nomor}</span>
        {boleh(k.peran, 'penyunting') && <button type="button" className="bahaya" onClick={hapusBab}>Hapus bab</button>}
      </div>

      {kunci.jenis === 'dipakai' && (
        <div className="pesan-info" role="status">
          {kunci.pesan}. Bab ini hanya bisa dibaca sampai kuncinya dilepas.{' '}
          <button type="button" onClick={() => ambil()}>Coba lagi</button>
          {boleh(k.peran, 'penyunting') && <button type="button" onClick={() => confirm(`Ambil alih penyuntingan dari ${kunci.oleh ?? 'pengguna lain'}? Perubahannya yang belum tersimpan bisa hilang.`) && ambil(true)}>Ambil alih</button>}
        </div>
      )}
      {kunci.jenis === 'menunggu' && <p className="redup" role="status">Membuka bab untuk disunting…</p>}

      <Isian label="Judul bab" nilai={bab.judul} nonaktif={!bisaSunting} wajib onUbah={(v) => ubah({ judul: v })}
        petunjuk="Juga dipakai sebagai running title di halaman ganjil." />
      <Isian label="Kalimat sorotan bab (opsional)" nilai={bab.anakJudul ?? ''} nonaktif={!bisaSunting} onUbah={(v) => ubah({ anakJudul: v || undefined })}
        petunjuk="Temuan utama bab, dicetak tebal di bawah judul (mis. Statistik Daerah)." />

      <div className="pembatas-bab">
        <div>
          <strong>Pembatas bab</strong>
          <p className="redup kecil">Opsional. Desain jadi satu halaman penuh; ditempatkan di halaman ganjil, baliknya kosong, tidak masuk daftar gambar.</p>
          {bisaSunting && (
            <>
              <button type="button" onClick={() => setPilihPembatas(true)}>{bab.pembatas ? 'Ganti pembatas' : 'Pilih pembatas'}</button>
              {bab.pembatas && <button type="button" className="bahaya" onClick={() => ubah({ pembatas: undefined })}>Tanpa pembatas</button>}
            </>
          )}
          <DaftarCatatan catatan={catatanPembatas} />
        </div>
        {pembatas && <Pratilik aset={pembatas} kecil />}
      </div>

      {bab.pembatas && (
        <details className="balik-pembatas" open={!!bab.balikPembatas?.length}>
          <summary>Isi balik pembatas (opsional)</summary>
          <p className="redup kecil">Halaman genap setelah pembatas, tanpa nomor halaman. Boleh kosong atau berisi materi relevan, misalnya ringkasan bab atau infografis. Muatnya satu halaman; isi yang lebih panjang diperkecil.</p>
          <SuntingBlok kunciGen={`balik-${k.generasi[`bab:${babId}`] ?? 0}-${bisaSunting}`} blok={bab.balikPembatas ?? []} nonaktif={!bisaSunting}
            onUbah={(blok) => ubah({ balikPembatas: blok.length ? blok : undefined })} />
        </details>
      )}

      <h3 className="judul-isi-bab">Isi bab</h3>
      <SuntingBlok kunciGen={`bab-${k.generasi[`bab:${babId}`] ?? 0}-${bisaSunting}`} blok={bab.blok} nonaktif={!bisaSunting}
        onUbah={(blok) => ubah({ blok })} />

      {pilihPembatas && <PilihAset penggunaan="pembatas" onTutup={() => setPilihPembatas(false)}
        onPilih={(a, c) => { ubah({ pembatas: a.jalur }); setCatatanPembatas(c); setPilihPembatas(false); }} />}
    </div>
  );
}
