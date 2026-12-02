export interface BarcodePublikasi { jenis: 'ISBN' | 'ISSN'; label: string; ean: string; pola: string }
export function digitPemeriksaEan(dua12: string): string;
export function polaEan13(digit13: string): string;
export function bacaEan13(pola: string): string;
export function isbnKeEan(isbn: string): string;
export function issnKeEan(issn: string, kodeVarian?: string): string;
export function barcodePublikasi(meta: { issn?: string; isbn?: string } | undefined): BarcodePublikasi | null;
export function svgBarcode(b: BarcodePublikasi): string;
