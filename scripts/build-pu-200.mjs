#!/usr/bin/env node
/**
 * scripts/build-pu-200.mjs
 * Membangun ~210 kartu pola Penalaran Umum (PU) ramah pemula (data/vocab-pu-200.json):
 * - Aturan Logika (~35 kartu)
 * - Jebakan Logika & Fallacy (~30 kartu)
 * - Silogisme & Kuantor (~35 kartu)
 * - Simpulan & Argumen (~35 kartu)
 * - Bahasa Panda & Analitis (~35 kartu)
 * - Deret & Hitung Cepat (~45 kartu)
 * Setiap kartu diberi level ("Pemula" | "Menengah" | "SNBT"), bahasa santai ramah pemula,
 * contoh kasus mini konkret, dan trik anti-terjebak!
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "dotenv/config";
import { GoogleGenAI } from "@google/genai";
import { PU_TRACK } from "../data/curriculum-pu.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT_PATH = path.join(ROOT, "data", "vocab-pu-200.json");
const STATE_PATH = path.join(ROOT, "data", ".vocab-pu-segments.json");

const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const FALLBACK_MODELS = [...new Set([MODEL, "gemini-3.5-flash", "gemini-3.1-flash-lite", "gemini-3.6-flash", "gemini-3.7-flash", "gemini-3.8-flash"])];
const CONCURRENCY = 3;
const PACE_MS = 2500;

const SEGMENTS = [
  {
    key: "pu-logika-dasar",
    category: "Aturan Logika",
    count: 30,
    instruction: `Buat 30 kartu rumus & konsep LOGIKA DASAR PU ramah pemula yang belum pernah belajar logika formal!
Cakup: Pernyataan vs Bukan Pernyataan, Kalimat Terbuka, Nilai Kebenaran (B/S), Konjungsi (dan: $p \\land q$), Disjungsi Inklusif (atau: $p \\lor q$), Disjungsi Eksklusif, Implikasi (Jika... maka...: $p \\Rightarrow q$), Biimplikasi (Jika dan hanya jika: $p \\Leftrightarrow q$), Syarat Cukup vs Syarat Perlu, Kata Pengganti 'Jika' (Apabila, Bila, Asalkan, Syarat, Hanya jika), Konvers ($q \\Rightarrow p$), Invers ($\\sim p \\Rightarrow \\sim q$), Kontraposisi ($\\sim q \\Rightarrow \\sim p$), Ekuivalensi Implikasi ke Disjungsi ($\\sim p \\lor q$), Hukum De Morgan Konjungsi, Hukum De Morgan Disjungsi, Negasi Implikasi ($p \\land \\sim q$), Negasi Biimplikasi, Negasi Ganda ($\\sim(\\sim p) \\equiv p$), Modus Ponens, Modus Tollens, Silogisme Hipotetis (Efek Domino), Silogisme Disjungtif, Dilema Konstruktif, Dilema Destruktif, Tautologi, Kontradiksi, Kontingensi, Implikasi Berantai 3 Premis, dan Prinsip Mengubah Kalimat 'P hanya jika Q'.`,
  },
  {
    key: "pu-jebakan-fallacy",
    category: "Jebakan Logika",
    count: 30,
    instruction: `Buat 30 kartu JEBAKAN LOGIKA & KESESATAN BERPIKIR (Logical Fallacies) yang PALING SERING menjebak pemula di soal Penalaran Umum UTBK-SNBT!
Cakup: Affirming the Consequent (Salah Balik Arah Panah $p \\Rightarrow q, q$ tidak pasti $p$), Denying the Antecedent (Salah Ingkar Depan $p \\Rightarrow q, \\sim p$ tidak pasti $\\sim q$), Korelasi Bukan Kausalitas (2 hal barengan bukan berarti sebab-akibat), Post Hoc Ergo Propter Hoc (duluan terjadi bukan berarti penyebab), Hasty Generalization (menyimpulkan terlalu cepat dari sampel kecil), False Dichotomy / Dilema Palsu (memaksa cuma ada 2 pilihan), Slippery Slope (lereng licin melebih-lebihkan efek berantai), Straw Man (memelintir argumen lawan biar gampang diserang), Ad Hominem (menyerang pribadi bukan argumennya), Appeal to Popularity / Bandwagon (banyak orang percaya ≠ pasti benar), Appeal to Authority (pakar di bidang salah), Circular Reasoning (argumen muter-muter), Cherry Picking (cuma pilih data yang mendukung), Red Herring (mengalihkan topik pembicaraan), Equivocation (main kata bermakna ganda), Fallacy of Composition (sifat bagian dianggap sifat keseluruhan), Fallacy of Division (sifat keseluruhan dianggap sifat tiap bagian), Tu Quoque (balas menuduh 'kamu juga!'), Appeal to Ignorance (belum terbukti salah ≠ pasti benar), No True Scotsman, Jebakan Kata 'Sebagian' (Sebagian X adalah Y TIDAK berarti sebagian lain bukan Y!), Jebakan 'Tidak Semua' (= Sebagian tidak), Jebakan Membalik 'Semua A adalah B' (jadi Semua B adalah A -> SALAH!), Jebakan Menambah Info dari Luar Teks, Jebakan Kata Ekstrem ('pasti, selalu, seluruh, hanya'), Jebakan Persen vs Jumlah Asli (naik 50% dari angka kecil ≠ angka besar), Jebakan Rata-Rata vs Nilai Individu, Jebakan 'Meningkat' vs 'Tertinggi', Jebakan 'Menurun' vs 'Nol/Habis', dan Jebakan Menggabung 2 Premis 'Sebagian + Sebagian'.`,
  },
  {
    key: "pu-kuantor-silogisme",
    category: "Silogisme & Kuantor",
    count: 30,
    instruction: `Buat 30 kartu panduan SUPER GAMPANG tentang KUANTOR ('Semua', 'Sebagian', 'Tidak Ada') & KOMBINASI SILOGISME + DIAGRAM VENN untuk pemula!
Cakup: Arti Kuantor Universal (Semua/Setiap/Seluruh), Arti Kuantor Eksistensial (Sebagian/Beberapa/Ada/Sementara), Negasi 'Semua A adalah B' (= Sebagian A bukan B), Negasi 'Sebagian A adalah B' (= Tidak ada A yang B), Negasi 'Tidak ada A yang B' (= Sebagian A adalah B), Pola Semua A=B + Semua B=C (Kesimpulan: Semua A=C), Pola Semua A=B + Sebagian B=C (Kesimpulan: Tidak bisa disimpulkan pasti!), Pola Semua B=C + Sebagian A=B (Kesimpulan: Sebagian A=C), Pola Semua A=B + Tidak ada B=C (Kesimpulan: Tidak ada A=C), Pola Sebagian A=B + Tidak ada B=C (Kesimpulan: Sebagian A bukan C), Pola Sebagian A=B + Sebagian B=C (Tidak dapat disimpulkan!), Pola Tidak ada A=B + Tidak ada B=C (Tidak dapat disimpulkan!), Pola Semua A=B + x adalah A (Kesimpulan: x adalah B), Pola Semua A=B + x bukan B (Kesimpulan: x bukan A), Pola Semua A=B + x adalah B (x belum tentu A!), Pola Semua A=B + x bukan A (x belum tentu bukan B!), Cara Gambar Diagram Venn 'Semua A adalah B' (lingkaran A di dalam B), Cara Gambar Venn 'Sebagian A adalah B' (beririsan), Cara Gambar Venn 'Tidak ada A yang B' (terpisah), Kesetaraan 'Hanya A yang B' (= Semua B adalah A), Kesetaraan 'Tidak ada A yang bukan B' (= Semua A adalah B), Kesetaraan 'Selain A tidak boleh B' (= Semua yang B adalah A), Silogisme dengan Sifat Ganda (Semua A adalah B dan C), Silogisme dengan Pilihan 'Atau' (Semua A adalah B atau C), Trik Mencoret Kata Tengah (Middle Term), Syarat Sah Kata Tengah (Minimal 1 kali dicakup 'Semua'), Pola 'Sebagian yang bukan B adalah C', Menyimpulkan 3 Premis Kuantor Sekaligus, Membedakan 'Sebagian A bukan B' vs 'Tidak semua A adalah B', dan Cek Cepat Pilihan Jawaban Silogisme di UTBK.`,
  },
  {
    key: "pu-simpulan-argumen",
    category: "Simpulan & Argumen",
    count: 30,
    instruction: `Buat 30 kartu strategi ramah pemula untuk KUALITAS SIMPULAN, KESESUAIAN BACAAN, dan MEMPERKUAT/MEMPERLEMAH ARGUMEN PU SNBT!
Cakup: Definisi 'Simpulan Pasti Benar' (100% didukung premis tanpa tambahan), Definisi 'Simpulan Mungkin Benar' (konsisten dengan teks tapi belum dipastikan), Definisi 'Simpulan Pasti Salah' (bertentangan langsung dengan fakta teks), Definisi 'Simpulan Tidak Relevan' (topik beda / tidak nyambung teks), Definisi 'Informasi Tidak Cukup untuk Menilai', Ciri Kalimat Memperkuat Argumen (menambah bukti/data/mekanisme yang mendukung klaim), Ciri Kalimat Memperlemah Argumen (memberi contoh tandingan/faktor pengganggu/data berlawanan), Menemukan Asumsi Tersembunyi (jembatan logika yang tidak ditulis tapi wajib benar), Menemukan Premis vs Konklusi (kata penanda: 'karena/sebab' vs 'jadi/oleh karena itu'), Uji Negasi untuk Mencari Asumsi (kalau dinegasikan argumennya hancur = itulah asumsinya!), Prinsip 'Hanya Gunakan Fakta Teks' (jangan pakai pengetahuan luar!), Mendeteksi Pelintiran Kuantitas ('sebagian' diubah jadi 'semua'), Mendeteksi Pelintiran Derajat ('meningkat' diubah jadi 'tertinggi'), Mendeteksi Pelintiran Waktu ('tahun lalu' vs 'tahun ini'), Mendeteksi Tukar Sebab-Akibat ('A sebabkan B' diubah jadi 'B sebabkan A'), Membedakan Prediksi vs Fakta, Membedakan Opini Pakar vs Fakta Pasti, Membedakan Pernyataan 'Sesuai' vs 'Tidak Sesuai' Teks, Cara Cepat Menjawab 'Manakah yang PALING DIDUKUNG teks?', Cara Cepat Menjawab 'Manakah yang PALING TIDAK DIDUKUNG teks?', Strategi Faktor Pembanding / Variabel Kontrol pada Argumen Riset, Pola Sebab Alternatif (Alternative Cause) untuk Memperlemah Argumen, Pola Korelasi Terbalik (Reverse Causality) untuk Memperlemah, Pola Sampel Bias untuk Memperlemah Survei, Pola Bukti Serupa di Tempat Lain untuk Memperkuat, Pola Analogi (kuat vs lemah), Menggabungkan 2 Kalimat Sebab-Akibat Berantai dalam Paragraf, Menilai Efek Ganda ('jika X naik maka Y turun dan Z naik'), Menangani Pernyataan 'Pernyataan A memperlemah B / memperkuat B', dan Checklist 10 Detik Anti-Salah Soal Argumen PU.`,
  },
  {
    key: "pu-panda-analitis",
    category: "Bahasa Panda & Analitis",
    count: 35,
    instruction: `Buat 35 kartu teknik super mudah untuk BAHASA PANDA (Kriptografi SNBT) dan PENALARAN ANALITIS (Urutan, Meja Bundar, Jadwal) agar pemula langsung paham!
Cakup (Bahasa Panda ~18 kartu): Patokan Cepat Huruf EJOTY ($E=5, J=10, O=15, T=20, Y=25$), Patokan Huruf CFILORUX (kelipatan 3), Sandi Geser Tetap / Caesar (+k), Sandi Geser Mundur (-k) & Melingkar Z→A, Sandi Geser Bertambah (+1, +2, +3, ...), Sandi Selang-Seling (+k, -k, +k, -k), Sandi Cermin / Atbash ($A \\leftrightarrow Z$, jumlah nomor = 27), Sandi Balik Kata (Kanan ke Kiri), Sandi Tukar Pasangan Huruf (1↔2, 3↔4), Sandi Kode Angka (A=1..Z=26 & geser offset), Sandi Vokal vs Konsonan Berbeda, Bahasa Buatan 2 Kalimat (Cari Kata Kembar!), Bahasa Buatan 3 Kalimat (Eliminasi Bertahap), Urutan Terbalik D-M vs M-D (Kata Sifat di Depan Benda seperti Inggris), Bahasa Buatan dengan Imbuhan/Penanda Jamak/Tense, Operasi Matematika pada Kode Huruf, Sandi Simbol/Angka Pengganti Huruf, dan Langkah 1-2-3 Memecahkan Bahasa Panda Tanpa Panik.
Cakup (Penalaran Analitis ~17 kartu): Metode Slot Kotak Linear [1][2][3][4][5], Aturan 'Tepat di Kiri/Kanan' (ikat jadi blok [AB]), Aturan 'Di Antara X dan Y' (bisa X-A-Y atau Y-A-X), Aturan 'Di Samping / Bersebelahan' (2 kemungkinan [AB] atau [BA]), Aturan 'Dipisahkan oleh 1 Orang' (A _ B), Mulai dari Syarat PASTI Dulu (Anchor Rule), Metode Rantai Pertidaksamaan (A > B > C) untuk Peringkat/Umur/Tinggi, Menggabung 2 Cabang Rantai Peringkat, Meja Bundar 4–8 Kursi (Kunci 1 Orang di Posisi Jam 12!), Aturan Berseberangan di Meja Bundar Genap (selisih $n/2$ kursi), Arah Kiri vs Kanan di Meja Bundar (menghadap ke dalam meja!), Tabel Matriks Jadwal (Hari × Orang/Tugas), Syarat Bersyarat pada Jadwal ('Jika A dipilih maka B tidak'), Mencari Opsi yang 'PASTI BENAR' vs 'MUNGKIN BENAR' vs 'TIDAK MUNGKIN', Trik Eliminasi Opsi Jawaban Langsung dari Syarat Terketat, Pembagian Kelompok/Tim dengan Syarat Bentrok, dan Pola Jalur/Rute Satu Arah & Dua Arah.`,
  },
  {
    key: "pu-deret-kuantitatif",
    category: "Deret & Hitung Cepat",
    count: 45,
    instruction: `Buat 45 kartu POLA DERET ANGKA/HURUF & HITUNG CEPAT KUANTITATIF/GRAFIK PU yang sangat ramah pemula (pakai rumus KaTeX $...$ yang rapi & benar 100% secara matematis!).
Cakup (Deret ~15 kartu): Deret Aritmetika (+b tetap), Deret Geometri (×r atau ÷r tetap), Deret Bertingkat 2 (selisihnya punya selisih tetap), Deret Lompat 2 (Pola Ganjil & Pola Genap terpisah), Deret Lompat 3 (3 grup selang-seling), Deret Fibonacci ($U_n = U_{n-1} + U_{n-2}$), Deret Bilangan Kuadrat ($1,4,9,16,25,36,49,64,81,100,121,144$), Deret Bilangan Kubik ($1,8,27,64,125,216$), Deret Bilangan Prima ($2,3,5,7,11,13,17,19,23,29$), Deret Campuran Operasi Berulang (mis. $\\times 2, +3, \\times 2, +3$), Deret $n^2 \\pm 1$ atau $n(n+1)$, Deret Pecahan (cek pembilang & penyebut terpisah!), Deret Huruf Pakai EJOTY, Deret Angka dalam Tabel/Gambar (cek baris, kolom, diagonal), dan Algoritma 5 Langkah Deteksi Deret dalam 20 Detik.
Cakup (Pecahan & Persen Cepat ~16 kartu): Hafalan $\\frac{1}{2}=50\\%$, $\\frac{1}{3}=33{,}3\\%$, $\\frac{2}{3}=66{,}7\\%$, $\\frac{1}{4}=25\\%$ & $\\frac{3}{4}=75\\%$, $\\frac{1}{5}=20\\%$ (dan kelipatannya), $\\frac{1}{6}=16{,}67\\%$, $\\frac{1}{7}\\approx 14{,}28\\%$, $\\frac{1}{8}=12{,}5\\%$ (serta $\\frac{3}{8}=37{,}5\\%$, $\\frac{5}{8}=62{,}5\\%$, $\\frac{7}{8}=87{,}5\\%$), $\\frac{1}{9}=11{,}11\\%$, $\\frac{1}{11}=9{,}09\\%$, $\\frac{1}{12}=8{,}33\\%$, $\\frac{1}{16}=6{,}25\\%$, $\\frac{1}{20}=5\\%$ & $\\frac{1}{25}=4\\%$, Trik Tukar Persen ($a\\%$ dari $b = b\\%$ dari $a$, mis. $16\\%$ dari $25 = 25\\%$ dari $16 = 4$), Rumus Persentase Kenaikan/Penurunan ($\\frac{\\text{Selisih}}{\\text{Nilai Awal}} \\times 100\\%$), dan Jebakan Diskon Bertingkat ($20\\% + 10\\% = 28\\%$, bukan $30\\%$!).
Cakup (Kuantitatif & Grafik PU ~14 kartu): Perbandingan Senilai (makin banyak makin besar, kali silang), Perbandingan Berbalik Nilai (pekerja vs waktu, kali lurus $a_1 b_1 = a_2 b_2$), Menentukan Harga Awal Sebelum Diskon, Menentukan Untung/Rugi & Persentase Laba, Kecepatan-Jarak-Waktu ($s = v \\times t$) & Waktu Berpapasan, Rata-Rata Gabungan (Trik Timbangan/Selisih), Trik Aproksimasi/Pembulatan Cepat tanpa hitung koma panjang, Membandingkan Pecahan Cepat dengan Kali Silang, Membaca Diagram Batang (cek skala sumbu Y & satuan ribuan/jutaan!), Membaca Diagram Garis (tren naik/turun & laju perubahan terbesar = garis paling curam!), Membaca Diagram Lingkaran (Persen 100% vs Derajat $360^\\circ$), Membaca Tabel Dua Arah (total baris vs total kolom), Menentukan Nilai Paling Efisien / Biaya Termurah per Unit, dan Cek Satuan & Skala Grafik (anti jebakan 'dalam ribu ton').`,
  },
];

function slugify(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 44);
}

function loadState() {
  if (!fs.existsSync(STATE_PATH)) return {};
  try { return JSON.parse(fs.readFileSync(STATE_PATH, "utf8")); } catch { return {}; }
}
function saveState(state) {
  fs.writeFileSync(STATE_PATH, JSON.stringify(state), "utf8");
}

async function generateSegment(ai, seg, attempt = 1) {
  const model = FALLBACK_MODELS[(attempt - 1) % FALLBACK_MODELS.length];
  const prompt = `Kamu adalah mentor Penalaran Umum (PU) UTBK-SNBT favorit pemula yang menjelaskan logika & hitungan dengan bahasa SANTAI, JELAS, KONKRET, dan 100% AKURAT SECARA LOGIKA & MATEMATIKA.

Tugas: Buat PERSIS ${seg.count} kartu hafalan pola/rumus unik untuk kategori "${seg.category}".
Cakupan materi:
${seg.instruction}

Kembalikan JSON array of objects dengan properti PERSIS:
- "term": nama pola/rumus/jebakan yang singkat & langsung jelas (maks 8 kata)
- "pos": tag pendek jenis kartu (mis. "Rumus Dasar", "Jebakan!", "Diagram Venn", "Sandi Panda", "Analitis", "Deret", "Hitung Cepat", "Grafik")
- "level": WAJIB pilih satu dari "Pemula", "Menengah", atau "SNBT" (distribusikan merata, prioritaskan "Pemula" untuk pondasi!)
- "meaning": penjelasan ramah pemula dalam bahasa sehari-hari yang langsung bikin paham (1-2 kalimat singkat, boleh pakai rumus KaTeX $...$ yang valid)
- "example": 1 contoh kasus mini konkret lengkap dari premis/angka -> hasil (harus 100% benar logika & hitungannya!)
- "translation": trik hafal cepat / pesan anti-terjebak untuk pemula (1 kalimat singkat)

Aturan ketat:
- Output HARUS JSON array valid tanpa markdown fence atau teks tambahan.
- Setiap simbol matematika pakai KaTeX $...$ dengan jumlah tanda $ GENAP dan backslash JSON yang benar (mis. "\\\\Rightarrow", "\\\\frac{1}{8}").
- Cek ulang SEMUA hitungan & logika di "example" sebelum menulis — nol kesalahan hitung/logika!
- Jangan ada item duplikat.`;

  try {
    const res = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0.2,
      },
    });
    const text = (res.text || "").trim().replace(/^```json\s*/i, "").replace(/```$/i, "").trim();
    const arr = JSON.parse(text);
    if (!Array.isArray(arr) || arr.length < Math.floor(seg.count * 0.7)) {
      throw new Error(`Hasil terlalu sedikit (${Array.isArray(arr) ? arr.length : "non-array"})`);
    }
    return arr;
  } catch (err) {
    if (attempt < 6) {
      const isQuota = /429|quota|rate|exhausted/i.test(String(err.message));
      const wait = isQuota ? 8000 * attempt : 2000;
      console.warn(`  [retry ${attempt}/5 | ${seg.key} | ${model}] ${err.message.slice(0, 100)} -> ganti model (${Math.round(wait / 1000)}s)`);
      await new Promise(r => setTimeout(r, wait));
      return generateSegment(ai, seg, attempt + 1);
    }
    throw err;
  }
}

function hasBalancedMath(str) {
  const count = (String(str).match(/\$/g) || []).length;
  return count % 2 === 0;
}

function normalizeItems(state) {
  const seenTerms = new Set();
  const seenIds = new Set();
  const out = [];

  const pushItem = (raw, defaultCat, idPrefix) => {
    const term = String(raw.term || "").trim();
    const pos = String(raw.pos || "").trim();
    const meaning = String(raw.meaning || "").trim();
    const example = String(raw.example || "").trim();
    const translation = String(raw.translation || "").trim();
    const category = String(raw.category || defaultCat || "Aturan Logika").trim();
    const level = ["Pemula", "Menengah", "SNBT"].includes(raw.level) ? raw.level : "Pemula";
    if (!term || !pos || !meaning || !example || !translation) return;
    if (!hasBalancedMath(term) || !hasBalancedMath(meaning) || !hasBalancedMath(example) || !hasBalancedMath(translation)) return;

    const termKey = term.toLowerCase();
    if (seenTerms.has(termKey)) return;
    seenTerms.add(termKey);

    let id = raw.id || `${idPrefix}-${slugify(term)}`;
    let n = 2;
    while (seenIds.has(id)) {
      id = `${idPrefix}-${slugify(term)}-${n++}`;
    }
    seenIds.add(id);

    out.push({ id, term, pos, level, category, meaning, example, translation });
  };

  // 1. Petakan kategori lama core 40 kartu PU agar selaras dengan 6 kategori baru
  const catMap = {
    "Aturan Logika": "Aturan Logika",
    "Ekuivalensi & Negasi": "Aturan Logika",
    "Jebakan Logika": "Jebakan Logika",
    "Kuantor & Argumen": "Silogisme & Kuantor",
    "Bahasa Panda & Analitis": "Bahasa Panda & Analitis",
    "Deret & Hitung Cepat": "Deret & Hitung Cepat",
  };
  for (const v of PU_TRACK.vocab || []) {
    const mappedCat = /simpulan|argumen|memperkuat|memperlemah|asumsi|kesesuaian|korelasi/i.test(`${v.term} ${v.meaning}`)
      ? "Simpulan & Argumen"
      : (catMap[v.category] || v.category);
    pushItem({ ...v, category: mappedCat, level: "Pemula" }, mappedCat, "pu-core");
  }

  // 2. Masukkan hasil segmen baru
  for (const seg of SEGMENTS) {
    const list = state[seg.key] || [];
    for (const item of list) {
      pushItem(item, seg.category, `pu-${seg.key}`);
    }
  }

  return out;
}

function saveOutput(items) {
  const byCategory = {};
  const byLevel = {};
  for (const it of items) {
    byCategory[it.category] = (byCategory[it.category] || 0) + 1;
    byLevel[it.level] = (byLevel[it.level] || 0) + 1;
  }
  const payload = {
    source: "Bank Pola Penalaran Umum (PU) Ramah Pemula hingga SNBT",
    generatedAt: new Date().toISOString(),
    total: items.length,
    countsByCategory: byCategory,
    countsByLevel: byLevel,
    items,
  };
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload), "utf8");
}

async function main() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new Error("GEMINI_API_KEY tidak ditemukan di .env");
  const ai = new GoogleGenAI({ apiKey });

  const state = loadState();
  const missing = SEGMENTS.filter(s => !Array.isArray(state[s.key]) || state[s.key].length < Math.floor(s.count * 0.7));
  console.log(`Segmen PU selesai: ${SEGMENTS.length - missing.length}/${SEGMENTS.length} | Perlu digenerate (${MODEL}): ${missing.length}`);

  let nextIdx = 0;
  async function worker() {
    while (nextIdx < missing.length) {
      const seg = missing[nextIdx++];
      try {
        const list = await generateSegment(ai, seg);
        state[seg.key] = list;
        saveState(state);
        const merged = normalizeItems(state);
        saveOutput(merged);
        console.log(`  ✓ ${seg.key} (+${list.length} mentah) -> Total unik tersimpan: ${merged.length} kartu`);
      } catch (err) {
        console.error(`  ✗ Gagal segmen ${seg.key}: ${err.message}`);
      }
      await new Promise(r => setTimeout(r, PACE_MS));
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
  const finalItems = normalizeItems(state);
  saveOutput(finalItems);
  console.log(`\nSELESAI! Total ${finalItems.length} kartu pola PU tersimpan di data/vocab-pu-200.json`);
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
