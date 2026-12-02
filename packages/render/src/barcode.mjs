// Barcode EAN-13 untuk ISBN dan ISSN.
// - ISBN-13 langsung menjadi EAN-13.
// - ISSN menjadi EAN-13 berawalan 977: 977 + 7 digit ISSN (tanpa digit
//   pemeriksa ISSN) + 2 digit kode varian (biasanya 00) + digit pemeriksa EAN.
// Pola batang dihasilkan sekali di sini dan dipakai template (Typst) maupun
// berkas SVG yang diunduh desainer kover, sehingga keduanya identik.

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const R = L.map((p) => [...p].map((b) => (b === '0' ? '1' : '0')).join(''));
const G = R.map((p) => [...p].reverse().join(''));
const PARITAS = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];

/** Digit pemeriksa EAN-13 dari 12 digit pertama. */
export function digitPemeriksaEan(dua12) {
  const s = [...dua12].reduce((a, d, i) => a + Number(d) * (i % 2 ? 3 : 1), 0);
  return String((10 - (s % 10)) % 10);
}

/** 95 modul (string '0'/'1') untuk 13 digit EAN. */
export function polaEan13(digit13) {
  if (!/^\d{13}$/.test(digit13)) throw new Error('EAN-13 harus 13 digit');
  if (digitPemeriksaEan(digit13.slice(0, 12)) !== digit13[12]) throw new Error('Digit pemeriksa EAN-13 tidak cocok');
  const par = PARITAS[Number(digit13[0])];
  let pola = '101';
  for (let i = 1; i <= 6; i++) pola += (par[i - 1] === 'L' ? L : G)[Number(digit13[i])];
  pola += '01010';
  for (let i = 7; i <= 12; i++) pola += R[Number(digit13[i])];
  return pola + '101';
}

/** Baca kembali 13 digit dari pola (untuk pengujian). */
export function bacaEan13(pola) {
  if (pola.length !== 95 || !pola.startsWith('101') || pola.slice(45, 50) !== '01010' || !pola.endsWith('101')) throw new Error('pola tidak valid');
  let par = '', kiri = '', kanan = '';
  for (let i = 0; i < 6; i++) {
    const p = pola.slice(3 + i * 7, 10 + i * 7);
    const l = L.indexOf(p), g = G.indexOf(p);
    if (l >= 0) { par += 'L'; kiri += l; } else if (g >= 0) { par += 'G'; kiri += g; } else throw new Error('digit kiri tidak dikenal');
  }
  for (let i = 0; i < 6; i++) {
    const r = R.indexOf(pola.slice(50 + i * 7, 57 + i * 7));
    if (r < 0) throw new Error('digit kanan tidak dikenal');
    kanan += r;
  }
  return String(PARITAS.indexOf(par)) + kiri + kanan;
}

export function isbnKeEan(isbn) {
  const d = isbn.replace(/[-\s]/g, '');
  if (!/^97[89]\d{10}$/.test(d)) throw new Error('ISBN harus 13 digit diawali 978/979');
  return d;
}

export function issnKeEan(issn, kodeVarian = '00') {
  const m = /^(\d{4})-?(\d{3})([\dX])$/.exec(issn.trim());
  if (!m) throw new Error('ISSN harus berformat XXXX-XXXX');
  // Digit pemeriksa ISSN (modulo 11): nomor salah ketik tidak boleh menjadi barcode.
  const tujuh = (m[1] + m[2]).split('').map(Number);
  const harap = (11 - (tujuh.reduce((s, d, i) => s + d * (8 - i), 0) % 11)) % 11;
  if ((harap === 10 ? 'X' : String(harap)) !== m[3]) throw new Error('Digit pemeriksa ISSN tidak cocok');
  if (!/^\d{2}$/.test(kodeVarian)) throw new Error('Kode varian ISSN 2 digit');
  const dua12 = '977' + m[1] + m[2] + kodeVarian;
  return dua12 + digitPemeriksaEan(dua12);
}

/**
 * Barcode untuk metadata publikasi: ISSN diutamakan (terbitan berseri),
 * lalu ISBN. Null bila tidak ada atau nomornya tidak valid.
 */
export function barcodePublikasi(meta) {
  try {
    if (meta?.issn) {
      const ean = issnKeEan(meta.issn);
      return { jenis: 'ISSN', label: `ISSN ${meta.issn}`, ean, pola: polaEan13(ean) };
    }
    if (meta?.isbn) {
      const ean = isbnKeEan(meta.isbn);
      return { jenis: 'ISBN', label: `ISBN ${meta.isbn}`, ean, pola: polaEan13(ean) };
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * SVG barcode siap tempel di desain kover: hitam di atas putih, label di atas,
 * digit terbaca manusia di bawah. Satuan milimeter (ukuran nominal EAN-13
 * 37,29 × 25,93 mm pada perbesaran 100%).
 */
export function svgBarcode(b) {
  const modul = 0.33; // mm
  const zonaTenang = 11 * modul;
  const lebar = 95 * modul + zonaTenang * 2;
  const tinggiBatang = 22.85;
  const atas = 5;
  const tinggi = atas + tinggiBatang + 4.5;
  const batang = [];
  let i = 0;
  while (i < 95) {
    if (b.pola[i] === '1') {
      let j = i;
      while (j < 95 && b.pola[j] === '1') j++;
      const panjang = i < 3 || (i >= 45 && i < 50) || i >= 92 ? tinggiBatang + 2.5 : tinggiBatang; // batang pengaman lebih panjang
      batang.push(`<rect x="${(zonaTenang + i * modul).toFixed(3)}" y="${atas}" width="${((j - i) * modul).toFixed(3)}" height="${panjang}"/>`);
      i = j;
    } else i++;
  }
  const y = atas + tinggiBatang + 3.6;
  const huruf = 'font-family="Liberation Sans, Arial, sans-serif" font-size="3"';
  const digit = [
    `<text x="${(zonaTenang - 1.2).toFixed(2)}" y="${y}" text-anchor="end" ${huruf}>${b.ean[0]}</text>`,
    `<text x="${(zonaTenang + 24 * modul).toFixed(2)}" y="${y}" text-anchor="middle" letter-spacing="0.6" ${huruf}>${b.ean.slice(1, 7)}</text>`,
    `<text x="${(zonaTenang + 71 * modul).toFixed(2)}" y="${y}" text-anchor="middle" letter-spacing="0.6" ${huruf}>${b.ean.slice(7)}</text>`,
  ];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${lebar.toFixed(2)}mm" height="${tinggi.toFixed(2)}mm" viewBox="0 0 ${lebar.toFixed(3)} ${tinggi.toFixed(3)}">
<rect width="100%" height="100%" fill="#fff"/>
<text x="${(lebar / 2).toFixed(2)}" y="3.6" text-anchor="middle" ${huruf}>${b.label}</text>
<g fill="#000">${batang.join('')}</g>
<g fill="#000">${digit.join('')}</g>
</svg>
`;
}
