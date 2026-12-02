"""Buat lembar kontak (spread berdampingan) dari PDF untuk pemeriksaan visual.

Pemakaian: python3 tools/lembar-kontak.py <pdf> <keluaran.png> [lebar-halaman-px] [hal-awal] [hal-akhir]
Halaman 1 (kover depan) berdiri sendiri di kanan, sesudahnya berpasangan genap|ganjil
seperti buku yang dibuka.
"""
import subprocess, sys, tempfile, pathlib
from PIL import Image, ImageDraw

pdf, keluaran = sys.argv[1], sys.argv[2]
lebar = int(sys.argv[3]) if len(sys.argv) > 3 else 220
awal = int(sys.argv[4]) if len(sys.argv) > 4 else 1
akhir = int(sys.argv[5]) if len(sys.argv) > 5 else None

with tempfile.TemporaryDirectory() as tmp:
    args = ["pdftoppm", "-png", "-scale-to-x", str(lebar), "-scale-to-y", "-1", "-f", str(awal)]
    if akhir:
        args += ["-l", str(akhir)]
    subprocess.run(args + [pdf, f"{tmp}/h"], check=True)
    berkas = sorted(pathlib.Path(tmp).glob("h-*.png"), key=lambda p: int(p.stem.split("-")[1]))
    hal = {int(p.stem.split("-")[1]): Image.open(p).convert("RGB") for p in berkas}

w, h = next(iter(hal.values())).size
nomor = sorted(hal)
# Susun spread: (kiri=genap, kanan=ganjil)
spread = []
for n in nomor:
    if n % 2 == 1:
        spread.append((n - 1 if (n - 1) in hal else None, n))
    elif (n + 1) not in hal:
        spread.append((n, None))
kolom = 4
baris = (len(spread) + kolom - 1) // kolom
jarak = 14
kanvas = Image.new("RGB", (kolom * (2 * w + jarak), baris * (h + jarak + 14)), (120, 120, 120))
d = ImageDraw.Draw(kanvas)
for i, (kiri, kanan) in enumerate(spread):
    x = (i % kolom) * (2 * w + jarak)
    y = (i // kolom) * (h + jarak + 14)
    for j, n in enumerate((kiri, kanan)):
        if n is None:
            continue
        kanvas.paste(hal[n], (x + j * w, y + 14))
        d.text((x + j * w + 3, y), f"hal {n}", fill=(255, 255, 255))
kanvas.save(keluaran)
print(keluaran, kanvas.size)
