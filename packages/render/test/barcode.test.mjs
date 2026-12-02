import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barcodePublikasi, bacaEan13, digitPemeriksaEan, isbnKeEan, issnKeEan, polaEan13, svgBarcode } from '../src/barcode.mjs';

test('digit pemeriksa EAN-13 untuk nomor yang diketahui', () => {
  assert.equal(digitPemeriksaEan('400638133393'), '1'); // 4006381333931
  assert.equal(digitPemeriksaEan('978030640615'), '7'); // ISBN 978-0-306-40615-7
});

test('ISSN menjadi EAN-13 berawalan 977', () => {
  // ISSN 0317-8471 → 977031784700 + digit pemeriksa
  const ean = issnKeEan('0317-8471');
  assert.equal(ean.slice(0, 12), '977031784700');
  assert.equal(ean, '977031784700' + digitPemeriksaEan('977031784700'));
  assert.throws(() => issnKeEan('1234-56'));
  assert.throws(() => issnKeEan('0317-8472'), /pemeriksa/);
});

test('pola 95 modul dengan penjaga dan dapat dibaca kembali', () => {
  for (const ean of ['4006381333931', '9780306406157', issnKeEan('0317-8471'), '0000000000000', '9999999999994']) {
    const p = polaEan13(ean);
    assert.equal(p.length, 95);
    assert.equal(bacaEan13(p), ean);
  }
  assert.throws(() => polaEan13('4006381333932'), /pemeriksa/);
});

test('pola kiri mengikuti paritas digit pertama (4 → LGLLGG)', () => {
  const p = polaEan13('4006381333931');
  // Digit kedua (0) berparitas L: 0001101; digit ketiga (0) berparitas G: 0100111.
  assert.equal(p.slice(3, 10), '0001101');
  assert.equal(p.slice(10, 17), '0100111');
});

test('barcode publikasi: ISSN diutamakan, nomor tidak valid → null', () => {
  assert.equal(barcodePublikasi({ issn: '0317-8471', isbn: '978-0-306-40615-7' }).jenis, 'ISSN');
  assert.equal(barcodePublikasi({ isbn: '978-0-306-40615-7' }).ean, isbnKeEan('978-0-306-40615-7'));
  assert.equal(barcodePublikasi({ isbn: '978-0-306-40615-8' }), null);
  assert.equal(barcodePublikasi({}), null);
  const svg = svgBarcode(barcodePublikasi({ issn: '0317-8471' }));
  assert.match(svg, /^<svg[^>]+width="[\d.]+mm"/);
  assert.match(svg, />ISSN 0317-8471</);
});
