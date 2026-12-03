// Rumus dalam sintaks sederhana → matematika Typst.
//
// Pengguna menulis, misalnya:  AM = JPKK / (Jumlah Penduduk) × 100
//   - nama lebih dari satu huruf (JPKK, Jumlah Penduduk) dicetak tegak; huruf tunggal (x, n) miring
//   - pecahan: a / b (kelompokkan dengan kurung; kurung luar pecahan tidak dicetak)
//   - pangkat dan indeks: x^2, P_(t-1), x_i
//   - sum, prod, sqrt(...), log, ln, exp, lim, min, max; juga Σ, √, ×, ·, ≤, ≥, ≠, ≈, ±
//
// Hasil hanya disusun dari token yang dikenal, dan operator biner diperiksa berpasangan,
// sehingga keluaran selalu dapat diproses Typst. Masukan yang tidak sah menghasilkan galat,
// bukan rumus rusak (dan tidak pernah menggagalkan penyusunan PDF).
// Berkas ini tanpa dependensi agar dapat diimpor langsung oleh Node (paket render) dan peramban.

export type HasilRumus = { typst: string } | { galat: string };

type Token =
  | { j: 'angka'; v: string }
  | { j: 'nama'; v: string }
  | { j: 'fungsi'; v: string }
  | { j: 'op'; v: string }
  | { j: 'buka'; v: '(' | '[' }
  | { j: 'tutup'; v: ')' | ']' };

const FUNGSI: Record<string, string> = {
  sqrt: 'sqrt', sum: 'sum', prod: 'product', log: 'log', ln: 'ln', exp: 'exp', lim: 'lim', min: 'min', max: 'max',
};
// Fungsi yang wajib diikuti kurung.
const WAJIB_KURUNG = new Set(['sqrt']);

const OP: Record<string, string> = {
  '+': '+', '-': '-', '−': '-', '–': '-', '×': 'times', '*': 'dot.op', '·': 'dot.op', '/': '/', '=': '=',
  '≠': 'eq.not', '<': '<', '>': '>', '≤': '<=', '≥': '>=', '≈': 'approx', '±': 'plus.minus', '^': '^', '_': '_',
  ',': ',', ':': ':', '%': '"%"', '…': 'dots', ';': ';',
};
const BINER_KETAT = new Set(['/', '^', '_']);
const BATAS_PANJANG = 300;

function kutip(s: string) {
  return '"' + s.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
}

function tokenisasi(s: string): Token[] | { galat: string } {
  const t: Token[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (/\s/.test(c)) { i++; continue; }
    const angka = /^\d+(?:[.,]\d+)*/.exec(s.slice(i));
    if (angka) { t.push({ j: 'angka', v: angka[0] }); i += angka[0].length; continue; }
    if (c === 'Σ' || c === '∑') { t.push({ j: 'fungsi', v: 'sum' }); i++; continue; }
    if (c === '√') { t.push({ j: 'fungsi', v: 'sqrt' }); i++; continue; }
    const nama = /^\p{L}[\p{L}\p{N}']*/u.exec(s.slice(i));
    if (nama) {
      const kata = nama[0];
      if (FUNGSI[kata]) t.push({ j: 'fungsi', v: kata });
      else {
        // Kata berurutan yang hanya dipisah spasi digabung menjadi satu nama, mis. "Jumlah Penduduk".
        const akhir = t.at(-1);
        const antara = s.slice(i - 1, i);
        if (akhir?.j === 'nama' && /\s/.test(antara) && (akhir.v.length > 1 || kata.length > 1)) akhir.v += ' ' + kata;
        else t.push({ j: 'nama', v: kata });
      }
      i += kata.length;
      continue;
    }
    if (c === '(' || c === '[') { t.push({ j: 'buka', v: c }); i++; continue; }
    if (c === ')' || c === ']') { t.push({ j: 'tutup', v: c }); i++; continue; }
    if (OP[c]) { t.push({ j: 'op', v: c }); i++; continue; }
    return { galat: `Karakter "${c}" tidak dikenal dalam rumus` };
  }
  return t;
}

const operandKiri = (x?: Token) => !!x && (x.j === 'angka' || x.j === 'nama' || x.j === 'tutup' || (x.j === 'fungsi' && !WAJIB_KURUNG.has(x.v)));
const operandKanan = (x?: Token) => !!x && (x.j === 'angka' || x.j === 'nama' || x.j === 'buka' || x.j === 'fungsi');

export function rumusKeTypst(masukan: string): HasilRumus {
  const s = (masukan ?? '').trim();
  if (!s) return { galat: 'Rumus masih kosong' };
  if (s.length > BATAS_PANJANG) return { galat: `Rumus terlalu panjang (maks. ${BATAS_PANJANG} karakter)` };
  const t = tokenisasi(s);
  if (!Array.isArray(t)) return t;

  // Kurung berpasangan.
  const tumpuk: string[] = [];
  for (const x of t) {
    if (x.j === 'buka') tumpuk.push(x.v);
    else if (x.j === 'tutup') {
      const b = tumpuk.pop();
      if (!b) return { galat: `Kurung tutup "${x.v}" tanpa pasangan` };
      if ((b === '(') !== (x.v === ')')) return { galat: 'Jenis kurung buka dan tutup tidak sama' };
    }
  }
  if (tumpuk.length) return { galat: `Kurung "${tumpuk.at(-1)}" belum ditutup` };

  // Operator biner ketat (pecahan, pangkat, indeks) wajib berpasangan; fungsi berkurung wajib diikuti kurung.
  for (let k = 0; k < t.length; k++) {
    const x = t[k]!;
    if (x.j === 'op' && BINER_KETAT.has(x.v)) {
      const nama = x.v === '/' ? 'Pecahan "/"' : x.v === '^' ? 'Pangkat "^"' : 'Indeks "_"';
      if (!operandKiri(t[k - 1])) return { galat: `${nama} perlu nilai di sebelah kiri` };
      if (!operandKanan(t[k + 1])) {
        const contoh = x.v === '/' ? 'a / (b + c)' : x.v === '^' ? 'x^(-1)' : 'P_(t-1)';
        return { galat: `${nama} perlu nilai di sebelah kanan (gunakan kurung, mis. ${contoh})` };
      }
    }
    if (x.j === 'fungsi' && WAJIB_KURUNG.has(x.v) && t[k + 1]?.j !== 'buka') return { galat: `${x.v} perlu kurung, mis. ${x.v}(x)` };
    if (x.j === 'buka' && t[k + 1]?.j === 'tutup') return { galat: 'Kurung kosong' };
  }

  // Susun keluaran: tanpa spasi di sekitar ^ dan _, dan antara fungsi dan kurungnya.
  let out = '';
  t.forEach((x, k) => {
    let teks: string;
    if (x.j === 'angka') teks = /[.,]/.test(x.v) ? kutip(x.v) : x.v;
    else if (x.j === 'nama') teks = [...x.v].length === 1 ? x.v : kutip(x.v);
    else if (x.j === 'fungsi') teks = FUNGSI[x.v]!;
    else if (x.j === 'op') teks = OP[x.v]!;
    else teks = x.v;
    const prev = t[k - 1];
    const rapat = k === 0
      || (x.j === 'op' && (x.v === '^' || x.v === '_'))
      || (prev?.j === 'op' && (prev.v === '^' || prev.v === '_'))
      || (x.j === 'buka' && prev?.j === 'fungsi' && WAJIB_KURUNG.has(prev.v))
      || prev?.j === 'buka' || x.j === 'tutup';
    out += (rapat ? '' : ' ') + teks;
  });
  return { typst: out };
}
