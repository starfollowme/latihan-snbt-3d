#!/usr/bin/env python3
"""Buat gambar soal (PNG) untuk PDF hasil scan contoh.

Jalankan: python3 scripts/make-scan-png.py
Membutuhkan Pillow (pip install pillow).
"""
from PIL import Image, ImageDraw, ImageFont
import os

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "test-fixtures", "soal-pu-scan.png")
os.makedirs(os.path.dirname(OUT), exist_ok=True)

FONT_PATHS = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf",
]
font = None
for p in FONT_PATHS:
    if os.path.exists(p):
        font = ImageFont.truetype(p, 30)
        break
if font is None:
    font = ImageFont.load_default()

LINES = [
    "Latihan Soal Penalaran Umum - Paket Contoh (Scan)",
    "",
    "4. Dalam sebuah kelas terdapat 40 siswa. Sebanyak 25 siswa",
    "gemar matematika dan 18 siswa gemar fisika. Jika 10 siswa",
    "gemar keduanya, banyak siswa yang tidak gemar keduanya adalah ...",
    "A. 5",
    "B. 7",
    "C. 9",
    "D. 12",
    "E. 15",
    "",
    "Kunci Jawaban",
    "4. B",
    "",
    "Pembahasan",
    "4. B. Siswa yang gemar salah satu atau keduanya = 25 + 18 - 10 = 33.",
    "Siswa yang tidak gemar keduanya = 40 - 33 = 7.",
]

img = Image.new("RGB", (1500, 900), "white")
draw = ImageDraw.Draw(img)
y = 40
for line in LINES:
    draw.text((60, y), line, fill="black", font=font)
    y += 48
img.save(OUT)
print("Ditulis:", OUT)
