// Editor teks kaya (TipTap) dan konversi dua arah ke skema publikasi.
//
// Mode "narasi": paragraf, subjudul (3 tingkat), daftar berbutir/bernomor -> Blok[]
// Mode "paragraf": hanya paragraf -> Teks[] (kata pengantar, sorotan, catatan, dll.)
// Format inline: tebal, miring, superskrip, subskrip.
import { useEffect, useRef } from 'react';
import { useEditor as useTiptap, EditorContent, type Editor, type JSONContent } from '@tiptap/react';
import StarterKit from '@tiptap/starter-kit';
import Superscript from '@tiptap/extension-superscript';
import Subscript from '@tiptap/extension-subscript';
import type { Blok, Potongan, Teks } from '@publikasi-bps/model';

// --- Konversi ------------------------------------------------------------------

function keInline(t: Teks): JSONContent[] {
  const pot: Potongan[] = typeof t === 'string' ? [{ teks: t }] : t;
  return pot.filter((p) => p.teks).map((p) => {
    const marks: Array<{ type: string }> = [];
    if (p.tebal) marks.push({ type: 'bold' });
    if (p.miring) marks.push({ type: 'italic' });
    if (p.sup) marks.push({ type: 'superscript' });
    if (p.sub) marks.push({ type: 'subscript' });
    return marks.length ? { type: 'text', text: p.teks, marks } : { type: 'text', text: p.teks };
  });
}

function dariInline(isi: JSONContent[] | undefined): Teks {
  const gabung: Potongan[] = [];
  for (const n of isi ?? []) {
    if (n.type !== 'text' || !n.text) continue;
    const m = new Set((n.marks ?? []).map((x) => x.type));
    const p: Potongan = { teks: n.text };
    if (m.has('bold')) p.tebal = true;
    if (m.has('italic')) p.miring = true;
    if (m.has('superscript')) p.sup = true;
    if (m.has('subscript')) p.sub = true;
    const akhir = gabung.at(-1);
    const sama = akhir && !!akhir.tebal === !!p.tebal && !!akhir.miring === !!p.miring && !!akhir.sup === !!p.sup && !!akhir.sub === !!p.sub;
    if (sama) akhir.teks += p.teks;
    else gabung.push(p);
  }
  if (gabung.every((p) => !p.tebal && !p.miring && !p.sup && !p.sub)) return gabung.map((p) => p.teks).join('');
  return gabung;
}

export const teksKosong = (t: Teks) => (typeof t === 'string' ? t.trim() === '' : t.every((p) => p.teks.trim() === ''));
const polos = (isi: JSONContent[] | undefined) => (isi ?? []).map((n) => n.text ?? '').join('');

export function blokKeDoc(blok: Blok[]): JSONContent {
  const isi: JSONContent[] = [];
  for (const b of blok) {
    if (b.tipe === 'paragraf') isi.push({ type: 'paragraph', content: keInline(b.teks) });
    // Judul tanpa nomor memakai heading tingkat 5 di editor.
    else if (b.tipe === 'subjudul') isi.push({ type: 'heading', attrs: { level: b.bernomor === false ? 5 : b.tingkat + 1 }, content: keInline(b.teks) });
    else if (b.tipe === 'daftar') {
      isi.push({
        type: b.berurut ? 'orderedList' : 'bulletList',
        content: b.butir.map((t) => ({ type: 'listItem', content: [{ type: 'paragraph', content: keInline(t) }] })),
      });
    }
  }
  return { type: 'doc', content: isi.length ? isi : [{ type: 'paragraph' }] };
}

export function docKeBlok(doc: JSONContent): Blok[] {
  const hasil: Blok[] = [];
  for (const n of doc.content ?? []) {
    if (n.type === 'paragraph') {
      const t = dariInline(n.content);
      if (!teksKosong(t)) hasil.push({ tipe: 'paragraf', teks: t });
    } else if (n.type === 'heading') {
      const teks = polos(n.content).trim();
      const level = Number(n.attrs?.level ?? 2);
      if (teks && level === 5) hasil.push({ tipe: 'subjudul', tingkat: 1, teks, bernomor: false });
      else if (teks) hasil.push({ tipe: 'subjudul', tingkat: Math.min(3, Math.max(1, level - 1)) as 1 | 2 | 3, teks });
    } else if (n.type === 'bulletList' || n.type === 'orderedList') {
      const butir = (n.content ?? [])
        .map((li) => dariInline(li.content?.find((c) => c.type === 'paragraph')?.content))
        .filter((t) => !teksKosong(t));
      if (butir.length) hasil.push({ tipe: 'daftar', berurut: n.type === 'orderedList', butir });
    }
  }
  return hasil;
}

export function paragrafKeDoc(p: Teks[]): JSONContent {
  return { type: 'doc', content: p.length ? p.map((t) => ({ type: 'paragraph', content: keInline(t) })) : [{ type: 'paragraph' }] };
}

export function docKeParagraf(doc: JSONContent): Teks[] {
  return (doc.content ?? []).filter((n) => n.type === 'paragraph').map((n) => dariInline(n.content)).filter((t) => !teksKosong(t));
}

// --- Komponen ------------------------------------------------------------------

function buatEkstensi(mode: 'narasi' | 'paragraf') {
  const narasi = mode === 'narasi';
  return [
    StarterKit.configure({
      code: false, codeBlock: false, blockquote: false, strike: false, horizontalRule: false,
      link: false, underline: false, hardBreak: false,
      heading: narasi ? { levels: [2, 3, 4, 5] } : false,
      bulletList: narasi ? {} : false,
      orderedList: narasi ? {} : false,
      listItem: narasi ? {} : false,
      listKeymap: narasi ? {} : false,
    }),
    Superscript,
    Subscript,
  ];
}

interface Props {
  mode: 'narasi' | 'paragraf';
  awal: JSONContent;
  onUbah: (doc: JSONContent) => void;
  nonaktif?: boolean;
  ringkas?: boolean;
  label?: string;
}

export function TeksKaya({ mode, awal, onUbah, nonaktif, ringkas, label }: Props) {
  const onUbahRef = useRef(onUbah);
  onUbahRef.current = onUbah;
  const ed = useTiptap({
    extensions: buatEkstensi(mode),
    content: awal,
    editable: !nonaktif,
    editorProps: { attributes: { 'aria-label': label ?? 'Teks', role: 'textbox', 'aria-multiline': 'true' } },
    onUpdate: ({ editor }) => { if (editor.isEditable) onUbahRef.current(editor.getJSON()); },
  });
  // emitUpdate=false: mengubah status editable bukan suntingan dan tidak boleh memicu simpan.
  useEffect(() => { ed?.setEditable(!nonaktif, false); }, [ed, nonaktif]);
  if (!ed) return null;
  return (
    <div className={`teks-kaya${ringkas ? ' ringkas' : ''}${nonaktif ? ' nonaktif' : ''}`}>
      {!nonaktif && <BilahFormat ed={ed} mode={mode} />}
      <EditorContent editor={ed} />
    </div>
  );
}

function BilahFormat({ ed, mode }: { ed: Editor; mode: 'narasi' | 'paragraf' }) {
  const tombol = (aktif: boolean, judul: string, isi: React.ReactNode, aksi: () => void) => (
    <button type="button" className={aktif ? 'aktif' : ''} title={judul} aria-label={judul} aria-pressed={aktif}
      onMouseDown={(e) => { e.preventDefault(); aksi(); }}>{isi}</button>
  );
  const c = () => ed.chain().focus();
  return (
    <div className="bilah-format" role="toolbar" aria-label="Format teks">
      {mode === 'narasi' && (
        <>
          {tombol(ed.isActive('paragraph'), 'Paragraf', 'Paragraf', () => c().setParagraph().run())}
          {tombol(ed.isActive('heading', { level: 2 }), 'Subjudul tingkat 1 (1.1)', 'Sub 1', () => c().toggleHeading({ level: 2 }).run())}
          {tombol(ed.isActive('heading', { level: 3 }), 'Subjudul tingkat 2 (1.1.1)', 'Sub 2', () => c().toggleHeading({ level: 3 }).run())}
          {tombol(ed.isActive('heading', { level: 4 }), 'Subjudul tingkat 3 (1.1.1.1)', 'Sub 3', () => c().toggleHeading({ level: 4 }).run())}
          {tombol(ed.isActive('heading', { level: 5 }), 'Judul tanpa nomor (mis. Penjelasan Teknis, Ulasan)', 'Judul', () => c().toggleHeading({ level: 5 }).run())}
          <span className="pemisah" />
          {tombol(ed.isActive('bulletList'), 'Daftar berbutir', '• Daftar', () => c().toggleBulletList().run())}
          {tombol(ed.isActive('orderedList'), 'Daftar bernomor', '1. Daftar', () => c().toggleOrderedList().run())}
          <span className="pemisah" />
        </>
      )}
      {tombol(ed.isActive('bold'), 'Tebal (Ctrl+B)', <b>B</b>, () => c().toggleBold().run())}
      {tombol(ed.isActive('italic'), 'Miring (Ctrl+I), mis. istilah asing', <i>I</i>, () => c().toggleItalic().run())}
      {tombol(ed.isActive('superscript'), 'Superskrip, mis. penanda catatan', <>x<sup>2</sup></>, () => c().toggleSuperscript().run())}
      {tombol(ed.isActive('subscript'), 'Subskrip', <>x<sub>2</sub></>, () => c().toggleSubscript().run())}
    </div>
  );
}
