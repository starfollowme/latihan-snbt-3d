#!/usr/bin/env node
/**
 * scripts/build-oxford3000.mjs
 * Mengekstrak 3.000 kata resmi "American Oxford 3000 (CEFR Level)" dari Google Drive PDF
 * lalu melengkapi tiap kata dengan arti bahasa Indonesia + contoh kalimat Inggris + terjemahan
 * menggunakan Gemini API secara paralel & resumable (checkpoint otomatis ke data/vocab-en-3000.json).
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import "dotenv/config";
import * as pdfjsLib from "pdfjs-dist/legacy/build/pdf.mjs";
import { GoogleGenAI } from "@google/genai";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const OUT_PATH = path.join(ROOT, "data", "vocab-en-3000.json");
const OXFORD_FILE_ID = "1xi6QaKQ4oTZeIt41TyUvlfqs6nMaafrc";
const MODEL = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
const FALLBACK_MODELS = [...new Set([MODEL, "gemini-2.5-flash"])];
const BATCH_SIZE = 100;
const CONCURRENCY = 2;
const PACE_MS = 4500;

const LEVEL_CAT = {
  A1: "Level A1 (Dasar)",
  A2: "Level A2 (Menengah Awal)",
  B1: "Level B1 (Menengah)",
  B2: "Level B2 (Mahir SNBT)",
};

const EXTRA_CONNECTORS = [
  { term: "however", pos: "adv. (transisi)", level: "A2", category: "Kata Sambung", meaning: "namun; akan tetapi", example: "The test was challenging; however, she stayed calm and finished on time.", translation: "Tesnya menantang; namun, dia tetap tenang dan selesai tepat waktu." },
  { term: "although", pos: "conj. (+ S+V)", level: "A2", category: "Kata Sambung", meaning: "meskipun; walaupun (diikuti klausa S+V)", example: "Although he felt nervous, he answered every question carefully.", translation: "Meskipun dia merasa gugup, dia menjawab setiap soal dengan teliti." },
  { term: "even though", pos: "conj. (+ S+V)", level: "B1", category: "Kata Sambung", meaning: "walaupun; sekalipun (penekanan kuat + S+V)", example: "Even though the passage was long, she found the main idea quickly.", translation: "Walaupun bacaannya panjang, dia menemukan gagasan utamanya dengan cepat." },
  { term: "despite", pos: "prep. (+ Noun/V-ing)", level: "B1", category: "Kata Sambung", meaning: "meskipun; terlepas dari (diikuti kata benda)", example: "Despite the heavy rain, all students arrived at the exam hall early.", translation: "Meskipun hujan deras, semua siswa tiba di ruang ujian lebih awal." },
  { term: "in spite of", pos: "prep. (+ Noun/V-ing)", level: "B1", category: "Kata Sambung", meaning: "meskipun; walau ada (sama dengan despite)", example: "In spite of limited time, the team completed the research project.", translation: "Meskipun waktu terbatas, tim berhasil menyelesaikan proyek riset." },
  { term: "therefore", pos: "adv. (transisi)", level: "B1", category: "Kata Sambung", meaning: "oleh karena itu; maka", example: "She practiced every morning; therefore, her reading speed doubled.", translation: "Dia berlatih setiap pagi; oleh karena itu, kecepatan bacanya naik dua kali lipat." },
  { term: "because of", pos: "prep. (+ Noun)", level: "A2", category: "Kata Sambung", meaning: "karena; disebabkan oleh (diikuti frasa benda)", example: "The outdoor competition was postponed because of the storm.", translation: "Kompetisi luar ruangan ditunda karena badai." },
  { term: "due to", pos: "prep. (+ Noun)", level: "B1", category: "Kata Sambung", meaning: "disebabkan oleh; akibat (diikuti frasa benda)", example: "Traffic slowed down due to road construction near the campus.", translation: "Lalu lintas melambat akibat perbaikan jalan di dekat kampus." },
  { term: "moreover", pos: "adv. (transisi)", level: "B2", category: "Kata Sambung", meaning: "selain itu; terlebih lagi", example: "Solar panels cut electricity costs. Moreover, they reduce carbon emissions.", translation: "Panel surya memangkas biaya listrik. Selain itu, ini mengurangi emisi karbon." },
  { term: "furthermore", pos: "adv. (transisi)", level: "B2", category: "Kata Sambung", meaning: "lebih jauh lagi; di samping itu", example: "The method is affordable. Furthermore, anyone can apply it at home.", translation: "Metodenya terjangkau. Lebih jauh lagi, siapa pun bisa menerapkannya di rumah." },
  { term: "whereas", pos: "conj. (+ S+V)", level: "B2", category: "Kata Sambung", meaning: "sedangkan; padahal (perbandingan kontras)", example: "Urban areas expanded rapidly, whereas rural populations declined.", translation: "Wilayah kota berkembang pesat, sedangkan populasi desa menurun." },
  { term: "consequently", pos: "adv. (transisi)", level: "B2", category: "Kata Sambung", meaning: "akibatnya; sebagai konsekuensinya", example: "He ignored the time limit; consequently, five questions remained unanswered.", translation: "Dia mengabaikan batas waktu; akibatnya, lima soal tidak sempat terjawab." },
  { term: "nevertheless", pos: "adv. (transisi)", level: "B2", category: "Kata Sambung", meaning: "namun demikian; meskipun begitu", example: "The experiment failed twice; nevertheless, the scientists kept refining it.", translation: "Eksperimen gagal dua kali; namun demikian, para ilmuwan terus menyempurnakannya." },
  { term: "unless", pos: "conj. (+ S+V)", level: "B1", category: "Kata Sambung", meaning: "kecuali jika (= if not)", example: "You will not master vocabulary unless you review it regularly.", translation: "Kamu tidak akan menguasai kosakata kecuali jika mengulasnya secara rutin." },
  { term: "meanwhile", pos: "adv. (transisi)", level: "B1", category: "Kata Sambung", meaning: "sementara itu (pada waktu yang sama)", example: "Group A analyzed the chart. Meanwhile, Group B drafted the summary.", translation: "Kelompok A menganalisis grafik. Sementara itu, Kelompok B menyusun ringkasan." },
  { term: "in addition", pos: "frasa transisi", level: "B1", category: "Kata Sambung", meaning: "sebagai tambahan; selain itu", example: "In addition, the platform provides interactive flashcards for beginners.", translation: "Sebagai tambahan, platform ini menyediakan flashcard interaktif bagi pemula." },
  { term: "as a result", pos: "frasa transisi", level: "B1", category: "Kata Sambung", meaning: "sebagai hasilnya; alhasil", example: "Rainfall dropped sharply. As a result, reservoir levels fell.", translation: "Curah hujan turun tajam. Alhasil, permukaan waduk menyusut." },
  { term: "for instance", pos: "frasa transisi", level: "B1", category: "Kata Sambung", meaning: "misalnya; sebagai contoh", example: "Several habits boost focus, for instance, getting enough sleep.", translation: "Beberapa kebiasaan meningkatkan fokus, misalnya tidur cukup." },
  { term: "in contrast", pos: "frasa transisi", level: "B2", category: "Kata Sambung", meaning: "sebaliknya; berlawanan dengan itu", example: "Print newspapers declined. In contrast, online news readership surged.", translation: "Koran cetak menurun. Sebaliknya, pembaca berita daring melonjak." },
  { term: "instead of", pos: "prep. (+ Noun/V-ing)", level: "A2", category: "Kata Sambung", meaning: "alih-alih; daripada", example: "Instead of panicking, take a deep breath and read the question slowly.", translation: "Alih-alih panik, tarik napas dalam dan baca soal perlahan." },
  { term: "provided that", pos: "conj. (+ S+V)", level: "B2", category: "Kata Sambung", meaning: "asalkan; dengan syarat", example: "You can join the club provided that you attend weekly meetings.", translation: "Kamu boleh ikut klub asalkan menghadiri pertemuan mingguan." },
  { term: "regardless of", pos: "prep. (+ Noun)", level: "B2", category: "Kata Sambung", meaning: "tanpa memandang; terlepas dari", example: "Everyone deserves equal education regardless of economic background.", translation: "Setiap orang berhak atas pendidikan setara tanpa memandang latar ekonomi." },
  { term: "so that", pos: "conj. (+ S+V)", level: "B1", category: "Kata Sambung", meaning: "agar; supaya (tujuan)", example: "Write down key formulas so that you can review them before the exam.", translation: "Catat rumus-rumus inti supaya kamu bisa mengulasnya sebelum ujian." },
  { term: "in order to", pos: "frasa (+ V1)", level: "B1", category: "Kata Sambung", meaning: "untuk; guna (diikuti kata kerja V1)", example: "She woke up early in order to finish a practice test before class.", translation: "Dia bangun pagi guna menyelesaikan satu latihan tes sebelum kelas." },
];

async function extractOxfordEntries() {
  const res = await fetch(`https://drive.google.com/uc?export=download&id=${OXFORD_FILE_ID}`);
  if (!res.ok) throw new Error(`Gagal unduh Oxford 3000 PDF: HTTP ${res.status}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  const doc = await pdfjsLib.getDocument({ data: buf, useSystemFonts: true }).promise;

  let currentLevel = "A1";
  const raw = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const tc = await page.getTextContent();
    const lines = [];
    for (const it of tc.items) {
      const str = it.str.trim();
      if (!str) continue;
      const x = Math.round(it.transform[4]);
      const y = Math.round(it.transform[5]);
      const col = Math.floor(x / 135);
      let line = lines.find(l => l.col === col && Math.abs(l.y - y) <= 3);
      if (!line) { line = { col, y, parts: [] }; lines.push(line); }
      line.parts.push({ x, str });
    }
    lines.sort((a, b) => a.col - b.col || b.y - a.y);
    for (const l of lines) {
      l.parts.sort((a, b) => a.x - b.x);
      const text = l.parts.map(p => p.str).join(" ").replace(/\s+,/g, ",").replace(/\s+/g, " ").trim();
      if (/^(©|The Oxford 3000|\d+\s*\/\s*\d+)/i.test(text)) continue;
      if (/^(A1|A2|B1|B2)$/.test(text)) { currentLevel = text; continue; }
      const m = text.match(/^(.+?)\s+((?:indefinite article|definite article|ordinal number|modal v\.|auxiliary v\.|linking v\.|exclamation|determiner|number|pron\.|prep\.|conj\.|adv\.|adj\.|det\.|n\.|v\.).*)$/i);
      if (m) {
        const term = m[1].replace(/\s*\d+$/, "").trim();
        const pos = m[2].replace(/\s*(A1|A2|B1|B2)\b/g, "").trim();
        if (term.length >= 1 && term.length <= 40) {
          raw.push({ term, pos, level: currentLevel });
        }
      }
    }
  }

  // Deduplikasi per kata (pertahankan level CEFR termudah dan gabungkan kelas kata)
  const map = new Map();
  for (const item of raw) {
    const key = item.term.toLowerCase();
    if (!map.has(key)) {
      map.set(key, { ...item });
    } else {
      const prev = map.get(key);
      const parts = new Set([...prev.pos.split(/,\s*/), ...item.pos.split(/,\s*/)].filter(Boolean));
      prev.pos = [...parts].join(", ");
    }
  }
  return [...map.values()];
}

function loadExistingMap() {
  const map = new Map();
  if (!fs.existsSync(OUT_PATH)) return map;
  try {
    const parsed = JSON.parse(fs.readFileSync(OUT_PATH, "utf8"));
    for (const v of parsed.items || []) {
      if (v.term && v.meaning && v.example && v.translation) {
        map.set(v.term.toLowerCase(), v);
      }
    }
  } catch {}
  return map;
}

function saveOutput(orderedItems) {
  const byLevel = {};
  for (const it of orderedItems) byLevel[it.level] = (byLevel[it.level] || 0) + 1;
  const payload = {
    source: "American Oxford 3000 (CEFR A1-B2) + SNBT Connectors",
    generatedAt: new Date().toISOString(),
    total: orderedItems.length,
    countsByLevel: byLevel,
    items: orderedItems,
  };
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload), "utf8");
}

async function enrichBatch(ai, batch, attempt = 1) {
  const model = FALLBACK_MODELS[(attempt - 1) % FALLBACK_MODELS.length];
  const listStr = batch.map((b, i) => `${i}|${b.term}|${b.pos}|${b.level}`).join("\n");
  const prompt = `Kamu adalah kamus & guru bahasa Inggris profesional untuk pelajar Indonesia (persiapan pemula hingga UTBK-SNBT).
Untuk setiap baris (index|term|pos|level) berikut, kembalikan JSON array of objects dengan properti PERSIS:
- "i": angka index sesuai input
- "m": arti bahasa Indonesia yang singkat, akurat, dan jelas (maks 6 kata, pisahkan makna utama dengan '; ')
- "e": 1 kalimat contoh bahasa Inggris yang alami, utuh, mudah dipahami pemula, dan memuat kata tersebut (7-14 kata)
- "t": terjemahan bahasa Indonesia yang natural dari kalimat "e"

Aturan ketat:
- Output HARUS berupa JSON array valid tanpa markdown atau teks tambahan.
- Jumlah elemen HARUS persis sama dengan jumlah baris input (${batch.length}).

Data input:
${listStr}`;

  try {
    const res = await ai.models.generateContent({
      model,
      contents: prompt,
      config: {
        responseMimeType: "application/json",
        temperature: 0.2,
      },
    });
    const text = (res.text || "").trim().replace(/^```json\s*|\s*```$/g, "");
    const arr = JSON.parse(text);
    if (!Array.isArray(arr)) throw new Error("Response is not JSON array");
    const out = new Map();
    for (const row of arr) {
      const idx = Number(row.i);
      if (!Number.isInteger(idx) || idx < 0 || idx >= batch.length) continue;
      const m = String(row.m || "").trim();
      const e = String(row.e || "").trim();
      const t = String(row.t || "").trim();
      if (m && e && t) out.set(idx, { meaning: m, example: e, translation: t });
    }
    return out;
  } catch (err) {
    if (attempt < 6) {
      const wait = /429|quota|503/i.test(String(err.message)) ? 6500 * Math.min(attempt, 3) : 2000 * attempt;
      await new Promise(r => setTimeout(r, wait));
      return enrichBatch(ai, batch, attempt + 1);
    }
    console.error(`Batch gagal setelah 6x percobaan (${batch[0]?.term}..):`, err.message?.slice(0, 140));
    return new Map();
  }
}

async function main() {
  if (!process.env.GEMINI_API_KEY) throw new Error("GEMINI_API_KEY tidak ditemukan di .env");
  const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

  console.log("Mengunduh & mengekstrak American Oxford 3000 (CEFR) dari Drive...");
  const oxford = await extractOxfordEntries();
  console.log(`Terekstrak ${oxford.length} kata unik Oxford 3000.`);

  const existing = loadExistingMap();
  // Masukkan 24 kata sambung unggulan dulu agar selalu lengkap & akurat
  const connKeys = new Set();
  for (const c of EXTRA_CONNECTORS) {
    const k = c.term.toLowerCase();
    connKeys.add(k);
    existing.set(k, {
      id: `ox-conn-${k.replace(/[^a-z0-9]+/g, "-")}`,
      ...c,
    });
  }

  // Siapkan daftar target lengkap (~3.000 kata)
  const pending = oxford.filter(o => !existing.has(o.term.toLowerCase()));
  console.log(`Sudah siap: ${existing.size} | Perlu dilengkapi Gemini (${MODEL}): ${pending.length}`);

  const batches = [];
  for (let i = 0; i < pending.length; i += BATCH_SIZE) {
    batches.push(pending.slice(i, i + BATCH_SIZE));
  }

  let doneBatches = 0;
  let cursor = 0;

  const buildOrdered = () => {
    const items = [];
    const seen = new Set();
    // 1. Kata Sambung prioritas dulu
    for (const c of EXTRA_CONNECTORS) {
      const k = c.term.toLowerCase();
      seen.add(k);
      items.push(existing.get(k));
    }
    // 2. Seluruh Oxford 3000 urut CEFR (A1 -> A2 -> B1 -> B2) lalu A-Z
    let seq = 1;
    for (const o of oxford) {
      const k = o.term.toLowerCase();
      if (seen.has(k)) continue;
      const hit = existing.get(k);
      if (hit) {
        seen.add(k);
        items.push({ ...hit, id: hit.id || `ox-${seq++}` });
      }
    }
    return items;
  };

  async function worker() {
    while (cursor < batches.length) {
      const myIdx = cursor++;
      const batch = batches[myIdx];
      const enriched = await enrichBatch(ai, batch);
      for (let i = 0; i < batch.length; i++) {
        const res = enriched.get(i);
        if (!res) continue;
        const o = batch[i];
        const k = o.term.toLowerCase();
        const isConj = /\bconj\./i.test(o.pos);
        existing.set(k, {
          id: `ox-${o.level.toLowerCase()}-${k.replace(/[^a-z0-9]+/g, "-")}`,
          term: o.term,
          pos: o.pos,
          level: o.level,
          category: isConj ? "Kata Sambung" : (LEVEL_CAT[o.level] || "Level B1 (Menengah)"),
          meaning: res.meaning,
          example: res.example,
          translation: res.translation,
        });
      }
      doneBatches++;
      if (doneBatches % 2 === 0 || doneBatches === batches.length) {
        const ordered = buildOrdered();
        saveOutput(ordered);
        console.log(`Progres: ${doneBatches}/${batches.length} batch | Total tersimpan: ${ordered.length} kata`);
      }
      if (cursor < batches.length) await new Promise(r => setTimeout(r, PACE_MS));
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));

  // Satu pass pemulihan cepat jika ada kata yang terlewat dari batch mana pun
  const stillMissing = oxford.filter(o => !existing.has(o.term.toLowerCase()));
  if (stillMissing.length > 0 && stillMissing.length <= 200) {
    console.log(`Memulihkan ${stillMissing.length} kata yang terlewat...`);
    for (let i = 0; i < stillMissing.length; i += 40) {
      const chunk = stillMissing.slice(i, i + 40);
      const enriched = await enrichBatch(ai, chunk);
      for (let j = 0; j < chunk.length; j++) {
        const res = enriched.get(j);
        if (!res) continue;
        const o = chunk[j];
        const k = o.term.toLowerCase();
        existing.set(k, {
          id: `ox-${o.level.toLowerCase()}-${k.replace(/[^a-z0-9]+/g, "-")}`,
          term: o.term,
          pos: o.pos,
          level: o.level,
          category: /\bconj\./i.test(o.pos) ? "Kata Sambung" : (LEVEL_CAT[o.level] || "Level B1 (Menengah)"),
          meaning: res.meaning,
          example: res.example,
          translation: res.translation,
        });
      }
    }
  }

  const finalItems = buildOrdered();
  saveOutput(finalItems);
  console.log(`\nSELESAI! Total ${finalItems.length} vocab + contoh kalimat tersimpan di data/vocab-en-3000.json`);
}

main().catch((err) => {
  console.error("FATAL:", err);
  process.exit(1);
});
