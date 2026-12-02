// Utilitas umum template publikasi BPS.

/// Sisipkan titik ribuan pada string digit.
#let kelompok-ribuan(s) = {
  let cs = s.clusters()
  let n = cs.len()
  let out = ""
  for (i, c) in cs.enumerate() {
    if i > 0 and calc.rem(n - i, 3) == 0 { out += "." }
    out += c
  }
  out
}

/// Format angka Indonesia: titik ribuan, koma desimal, minus berdempetan.
/// String (simbol "...", "–", "NA", dst.) dikembalikan apa adanya.
#let format-angka(v, desimal: none) = {
  if v == none { return "" }
  if type(v) == str { return v }
  let d = if desimal != none { desimal } else if type(v) == int { 0 } else {
    let p = str(v).split(".")
    if p.len() > 1 { p.at(1).len() } else { 0 }
  }
  let faktor = calc.pow(10, d)
  let m = int(calc.round(calc.abs(v) * faktor))
  let s = kelompok-ribuan(str(calc.quo(m, faktor)))
  if d > 0 {
    let f = str(calc.rem(m, faktor))
    s += "," + "0" * (d - f.len()) + f
  }
  if v < 0 and m != 0 { "-" + s } else { s }
}

/// Teks kaya: string biasa atau larik potongan {teks, tebal, miring, sup, sub}.
/// Teks pengguna selalu dicetak literal (tidak ditafsirkan sebagai markup).
#let teks(t) = {
  if t == none { return [] }
  if type(t) == str { return [#t] }
  for p in t {
    let c = [#p.teks]
    if p.at("tebal", default: false) { c = strong(c) }
    if p.at("miring", default: false) { c = emph(c) }
    if p.at("sup", default: false) { c = super(c) }
    if p.at("sub", default: false) { c = sub(c) }
    c
  }
}

/// Judul lengkap: judul, anak judul tidak termasuk; wilayah sebelum waktu (Pedoman hlm. 59–60).
#let judul-lengkap(meta) = {
  if meta.at("judulLengkap", default: none) != none { return meta.judulLengkap }
  let bagian = (meta.judul, meta.at("wilayah", default: none), meta.tahunJudul).filter(x => x != none and x != "")
  bagian.join(" ")
}

/// "Volume 9, 2025" atau "Volume 9, Nomor 2, 2025".
#let teks-edisi(meta) = {
  let e = meta.at("edisi", default: none)
  if e == none { return none }
  let s = "Volume " + str(e.volume)
  if e.at("nomor", default: none) != none { s += ", Nomor " + str(e.nomor) }
  s + ", " + str(e.tahun)
}

/// Format angka desimal untuk ukuran (21 → "21", 29.7 → "29,7").
#let angka-cm(x) = {
  let r = calc.round(x, digits: 1)
  if r == calc.floor(r) { str(int(r)) } else { str(r).replace(".", ",") }
}

#let romawi-besar(n) = numbering("I", n)
