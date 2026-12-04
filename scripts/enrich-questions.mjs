/* scripts/enrich-questions.mjs
   Memperkaya seluruh bank soal di data/<SUBTEST>.json & data/index.json secara deterministik:
   1. Auto-Tagging Topik/Bab (`topic`) per subtes UTBK-SNBT
   2. Auto-Flag `hasDiagram: true` untuk soal yang merujuk gambar/grafik/diagram/tabel
   3. Sanitizer artefak PDF (Unicode Mathematical Bold/Italic ganda seperti `𝟑𝟑`, `𝐵𝐵`, `𝑥𝑥`) */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");

const DIAGRAM_REGEX = /\b(perhatikan\s+(gambar|grafik|diagram|tabel|ilustrasi|bagan|kurva)|diketahui\s+(gambar|grafik|diagram|tabel)|pada\s+(gambar|grafik|diagram|tabel)\s+(di\s+)?(atas|bawah|samping|berikut)|gambar\s+(di\s+)?(atas|bawah|samping|berikut)|grafik\s+(di\s+)?(atas|bawah|berikut)|diagram\s+(di\s+)?(atas|bawah|berikut)|tabel\s+(di\s+)?(atas|bawah|berikut)|ilustrasi\s+berikut)\b/i;

const TOPIC_RULES = {
  PU: [
    { topic: "Logika & Silogisme", re: /\b(silogisme|premis|simpulan|kesimpulan|ekuivalen|kontraposisi|negasi|ingkaran|jika\b.+\bmaka|semua\b.+\bsebagian|sebagian\b.+\bsemua|tidak semua|modus)\b/i },
    { topic: "Pola Bilangan & Deret", re: /\b(deret|barisan|pola bilangan|bilangan selanjutnya|angka selanjutnya|suku berikutnya|huruf selanjutnya|urutan angka)\b/i },
    { topic: "Aritmetika & Kuantitatif", re: /\b(persen|%|diskon|untung|rugi|perbandingan|rasio|kecepatan|rata-rata|jumlah|selisih|harga|rupiah|rp\s*\d|kali lebih|pecahan)\b/i },
    { topic: "Penalaran Analitis", re: /\b(duduk|meja bundar|bersebelahan|urutan|peringkat|jadwal|lebih tinggi dari|lebih tua dari|lebih cepat dari|posisi|antrean)\b/i },
    { topic: "Pemahaman Argumen", re: /\b(memperlemah|memperkuat|asumsi|pernyataan yang (paling )?(benar|tepat|salah|sesuai)|mendukung|bertentangan|argumen|sebab|akibat)\b/i },
  ],
  PPU: [
    { topic: "Imbuhan & Bentuk Kata", re: /\b(imbuhan|awalan|akhiran|afiks|prefiks|sufiks|konfiks|bentukan kata|kata berimbuhan|me-|di-|pe-|ke-an|ber-)\b/i },
    { topic: "Makna & Kosakata", re: /\b(sinonim|antonim|makna kata|arti kata|konotatif|denotatif|asosiasi|padanan kata|istilah|frasa|ungkapan|idiom)\b/i },
    { topic: "Hubungan Paragraf & Kalimat", re: /\b(hubungan (antar)?(paragraf|kalimat)|kalimat rujukan|kata rujukan|merujuk pada|mengacu pada|konjungsi|kata penghubung|kohesi|koherensi)\b/i },
    { topic: "Analogi & Pola Kalimat", re: /\b(analogi|berpola sama|pola kalimat|struktur kalimat|kalimat inti|inti kalimat|fungsi kalimat|pelengkap|keterangan)\b/i },
    { topic: "Gagasan & Simpulan", re: /\b(gagasan|ide pokok|simpulan|tujuan penulis|topik|tema|sikap penulis|paragraf)\b/i },
  ],
  PBM: [
    { topic: "Tanda Baca", re: /\b(tanda baca|tanda koma|tanda titik|tanda hubung|tanda petik|tanda pisah|tanda seru|tanda tanya|titik dua|titik koma)\b/i },
    { topic: "EYD & Ejaan", re: /\b(ejaan|eyd|puebi|huruf kapital|huruf miring|penulisan kata|kata depan|di\s+dan\s+ke|penulisan angka|penulisan bilangan|singkatan|akronim|serapan)\b/i },
    { topic: "Kalimat Efektif & SPOK", re: /\b(kalimat efektif|tidak efektif|perbaikan kalimat|subjek|predikat|objek|spok|pleonasme|boros kata|kalimat baku|ambigu|tidak baku)\b/i },
    { topic: "Kata Baku & Imbuhan", re: /\b(kata baku|tidak baku|imbuhan|bentukan kata|afiks|peluluhan|k-t-s-p|diksi|pilihan kata|kata yang tepat)\b/i },
    { topic: "Kohesi & Paragraf", re: /\b(kalimat sumbang|kepaduan|koheren|kalimat utama|kalimat penjelas|paragraf|penggabungan kalimat|judul yang tepat|konjungsi)\b/i },
  ],
  LBI: [
    { topic: "Gagasan Utama & Topik", re: /\b(gagasan utama|ide pokok|pokok pikiran|topik utama|tema bacaan|judul yang paling tepat|inti bacaan|membahas tentang)\b/i },
    { topic: "Fakta, Opini & Sikap", re: /\b(fakta|opini|keberpihakan|sikap penulis|nada penulis|tujuan penulis|kelemahan|kelebihan|kritik|persuasif)\b/i },
    { topic: "Simpulan & Inferensi", re: /\b(simpulan|kesimpulan|tersirat|dapat disimpulkan|prediksi|dampak|implikasi|asumsi|mengapa)\b/i },
    { topic: "Makna & Istilah", re: /\b(makna|arti kata|istilah|ungkapan|frasa|merujuk|mengacu|padanan)\b/i },
    { topic: "Informasi Tersurat", re: /\b(berdasarkan (teks|bacaan|paragraf)|sesuai (dengan )?(isi )?(teks|bacaan)|pernyataan yang (benar|tepat|salah|tidak sesuai)|menurut bacaan)\b/i },
  ],
  LBE: [
    { topic: "Main Idea & Purpose", re: /\b(main idea|best title|topic of|primarily about|purpose of|author'?s purpose|mainly discusses|central theme)\b/i },
    { topic: "Inference & Tone", re: /\b(infer|inferred|imply|implied|attitude|tone of|author'?s tone|likely|conclude|conclusion|suggests that|following paragraph|preceding paragraph)\b/i },
    { topic: "Vocabulary in Context", re: /\b(closest in meaning|meaning of the word|synonym|antonym|phrase .+ means|word .+ refers to|best replaced by|vocabulary)\b/i },
    { topic: "Reference & Structure", re: /\b(pronoun|refers to|organization|organized|paragraph \d+ relates|transition|coherent|where in the passage)\b/i },
    { topic: "Detail & True/False", re: /\b(according to|stated in|not true|except|which of the following is (true|false|correct|not mentioned)|based on the (text|passage))\b/i },
  ],
  PK: [
    { topic: "Kecukupan Data", re: /\b(pernyataan \(1\)|pernyataan \(2\)|putuskan apakah|kecukupan data|cukup untuk menjawab|\(1\) saja cukup|\(2\) saja cukup|kuantitas P dan Q|hubungan antara kuantitas)\b/i },
    { topic: "Eksponen & Logaritma", re: /\b(log|logaritma|eksponen|pangkat|\^|akar|√|\\sqrt)\b/i },
    { topic: "Geometri & Sudut", re: /\b(segitiga|lingkaran|persegi|trapesium|kubus|balok|tabung|kerucut|bola|sudut|∠|luas|keliling|volume|diagonal|pythagoras|gradien|garis singgung|jajar genjang|belah ketupat)\b/i },
    { topic: "Fungsi & Matriks", re: /\b(fungsi|f\(x\)|g\(x\)|invers|komposisi|matriks|determinan|turunan|limit|integral|domain|range|parabola)\b/i },
    { topic: "Peluang & Statistika", re: /\b(peluang|probabilitas|kombinasi|permutasi|faktorial|rata-rata|mean|median|modus|kuartil|simpangan|jangkauan|varians|dadu|koin|kartu|himpunan|diagram venn)\b/i },
    { topic: "Aljabar & Persamaan", re: /\b(persamaan|pertidaksamaan|akar-akar|kuadrat|polinom|sistem persamaan|spldv|substitusi|eliminasi|faktor|nilai x|nilai y|x\s*\+\s*y|2x|3x)\b/i },
    { topic: "Bilangan & Perbandingan", re: /\b(bilangan|prima|fpb|kpk|habis dibagi|sisa pembagian|digit|pecahan|rasio|perbandingan|persen|%|operasi|barisan|deret)\b/i },
  ],
  PM: [
    { topic: "Aritmetika Sosial & Laju", re: /\b(harga|diskon|bunga|cicilan|keuntungan|kerugian|pajak|rupiah|rp\s*\d|kecepatan|jarak|waktu tempuh|debit|pompa|pekerja|hari selesai|upah|gaji|tarif|biaya)\b/i },
    { topic: "Statistika & Data", re: /\b(rata-rata|mean|median|modus|tabel|grafik|diagram|persentase|survei|populasi|sampel|data|nilai ujian|skor|kenaikan|penurunan)\b/i },
    { topic: "Peluang & Kombinatorika", re: /\b(peluang|kemungkinan|cara memilih|susunan|kombinasi|permutasi|acak|dadu|bola|kantong|undian|pin|sandi|kode)\b/i },
    { topic: "Geometri Terapan", re: /\b(luas|keliling|volume|tangki|kolam|lapangan|taman|gedung|bayangan|tiang|tangga|segitiga|lingkaran|persegi|tabung|kerucut|balok|kubus|peta|skala|jarak antar)\b/i },
    { topic: "Barisan & Deret", re: /\b(barisan|deret|aritmetika|geometri|bertambah tetap|berlipat|bakteri|membelah|pertumbuhan|peluruhan|setiap bulan|setiap tahun|suku ke-)\b/i },
    { topic: "Aljabar & Model Matematika", re: /\b(persamaan|fungsi|maksimum|minimum|optimal|linear|pertidaksamaan|perbandingan|rasio|campuran|larutan|kadar|umur|usia)\b/i },
  ],
};

const DEFAULT_TOPIC = {
  PU: "Penalaran Umum",
  PPU: "Pemahaman Bacaan & Bahasa",
  PBM: "Tata Bahasa & Menulis",
  LBI: "Pemahaman Teks Indonesia",
  LBE: "Reading Comprehension",
  PK: "Kuantitatif Umum",
  PM: "Pemodelan Matematika",
};

export function detectDiagramRef(prompt, explanation = "") {
  return DIAGRAM_REGEX.test(String(prompt || "")) || /\b(lihat gambar|pada gambar di atas|penggambaran .+ berikut)\b/i.test(String(explanation || ""));
}

export function classifyTopic(subtest, prompt, explanation = "") {
  const rules = TOPIC_RULES[subtest] || [];
  const text = `${prompt || ""} ${explanation || ""}`;
  for (const r of rules) {
    if (r.re.test(text)) return r.topic;
  }
  return DEFAULT_TOPIC[subtest] || "Umum";
}

/**
 * Membersihkan artefak ekstraksi PDF bold/italic ganda secara aman:
 * - Pasangan karakter identik di blok Unicode Mathematical Alphanumeric (U+1D400..U+1D7FF)
 *   mis. `𝟑𝟑√𝟑𝟑` -> `3√3`, `𝐵𝐵 𝐶𝐶𝐸𝐸` -> `BCE`, `𝑥𝑥` -> `x`
 * - Sisa karakter tunggal Mathematical Alphanumeric dinormalisasi ke ASCII biasa (NFKC)
 * - Duplikasi huruf sudut geometri eksplisit seperti `∠AA CCBB` -> `∠ACB`
 */
export function sanitizePdfText(raw) {
  if (typeof raw !== "string" || !raw) return raw;
  let s = raw;

  // 1. Dedup pasangan karakter identik di range Mathematical Alphanumeric Symbols (U+1D400 - U+1D7FF)
  s = s.replace(/([\u{1D400}-\u{1D7FF}])\1/gu, (_, ch) => ch.normalize("NFKC"));

  // 2. Normalisasi sisa karakter tunggal Mathematical Alphanumeric Symbols ke huruf/angka biasa
  s = s.replace(/[\u{1D400}-\u{1D7FF}]/gu, (ch) => ch.normalize("NFKC"));

  // 3. Perbaiki pola sudut/segitiga dengan huruf dobel eksplisit dari PDF (mis. `∠AA CCBB` -> `∠ACB`, `∆BB CCEE` -> `∆BCE`)
  s = s.replace(/([∠∆])\s*([A-Z])\2(?:\s*([A-Z])\3)?(?:\s*([A-Z])\4)?/g, (_, sym, a, b, c) => {
    return `${sym}${a}${b || ""}${c || ""}`;
  });

  // 4. Perbaiki variabel matematika tunggal yang tergandakan (`\bxx\b` -> `x`, `\byy\b` -> `y` hanya bila huruf kecil)
  s = s.replace(/(?<![a-zA-Z])(xx|yy)(?![a-zA-Z])/g, (_, pair) => pair[0]);

  // 5. Rapikan spasi ganda berlebih (tetap pertahankan newline)
  s = s.replace(/[^\S\r\n]{2,}/g, " ");

  return s;
}

function run() {
  const indexPath = path.join(ROOT, "data", "index.json");
  const idx = JSON.parse(fs.readFileSync(indexPath, "utf8"));

  let totalCleaned = 0;
  let totalDiagFlagged = 0;
  let totalQuestions = 0;

  for (const st of idx.subtests) {
    const filePath = path.join(ROOT, st.file);
    const data = JSON.parse(fs.readFileSync(filePath, "utf8"));
    const topicCounts = {};

    for (const q of data.questions) {
      totalQuestions++;

      const origPrompt = q.prompt;
      const origExp = q.explanation;
      q.prompt = sanitizePdfText(q.prompt);
      q.explanation = sanitizePdfText(q.explanation);
      if (Array.isArray(q.options)) {
        q.options = q.options.map(opt => sanitizePdfText(opt));
      }
      if (q.prompt !== origPrompt || q.explanation !== origExp) totalCleaned++;

      if (!q.hasDiagram && detectDiagramRef(q.prompt, q.explanation)) {
        q.hasDiagram = true;
        totalDiagFlagged++;
      }

      q.topic = classifyTopic(st.code, q.prompt, q.explanation);
      topicCounts[q.topic] = (topicCounts[q.topic] || 0) + 1;
    }

    data.topics = Object.entries(topicCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([name, count]) => ({ name, count }));

    st.topics = data.topics;
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", "utf8");
    console.log(`[${st.code}] ${data.questions.length} soal | ${data.topics.length} topik:`, data.topics.map(t => `${t.name}(${t.count})`).join(", "));
  }

  idx.enrichedAt = new Date().toISOString();
  fs.writeFileSync(indexPath, JSON.stringify(idx, null, 2) + "\n", "utf8");
  console.log(`\nSelesai! Total ${totalQuestions} soal | ${totalCleaned} teks PDF dibersihkan | +${totalDiagFlagged} soal diagram ditandai.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  run();
}
