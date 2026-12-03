#!/usr/bin/env node
/**
 * sync-catalog.mjs — Index semua file materi/soal (PDF, PPTX, Docs, Slides)
 * dari folder Google Drive SNBT ke catalog.json + auto-pairing Soal <-> Pembahasan.
 *
 * Flag:
 *   --enrich-only   Hanya jalankan ulang auto-pairing pada catalog.json lokal tanpa memanggil Drive API.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { google } from 'googleapis';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const OUT_PATH = path.join(PROJECT_ROOT, 'catalog.json');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });

const FOLDERS = {
  PU: { id: '1ngFS4qDmGoJ77LiZxOL6BpsMdIGWpY7B', name: 'PU' },
  PPU: { id: '1-bV-CcsKlG3fY9m3Emu93Q5sJ27SRrRT', name: 'PPU' },
  PBM: { id: '1FBNhgmjGoDBN0XjoWB-vQnXPdbZNeyAS', name: 'PBM' },
  LBI: { id: '1lfW26Le_eaxOC-zl843xwyRGlv1jPegf', name: 'LBI' },
  LBE: { id: '1fRMzDh8ExhbsDJWvkoYW4ba_vuVqzpEU', name: 'LBE' },
  PK: { id: '1yjHPExx2PklxPrOmIeVGQnRL-KuFgCNQ', name: 'PK' },
  PM: { id: '1IT-lHyq01C3nEp4dNM1wv6ZpoYZVeNRQ', name: 'PM' },
  TRYOUT: { id: '1m1bhCgEVX0ilFikJF9KP2WsjKQnrtGrE', name: 'Tryout' },
};

const SUPPORTED_MIMES = new Map([
  ['application/pdf', 'PDF'],
  ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'PPTX'],
  ['application/vnd.ms-powerpoint', 'PPT'],
  ['application/vnd.google-apps.presentation', 'SLIDES'],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'DOCX'],
  ['application/msword', 'DOC'],
  ['application/vnd.google-apps.document', 'DOCS'],
]);

function buildDriveClient() {
  const saPath = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  const apiKey = process.env.GOOGLE_DRIVE_API_KEY;
  if (saPath) {
    const abs = path.resolve(PROJECT_ROOT, saPath);
    const credentials = JSON.parse(fs.readFileSync(abs, 'utf8'));
    const auth = new google.auth.GoogleAuth({
      credentials,
      scopes: ['https://www.googleapis.com/auth/drive.readonly'],
    });
    return google.drive({ version: 'v3', auth });
  }
  if (apiKey) {
    return google.drive({ version: 'v3', auth: apiKey });
  }
  throw new Error('Kredensial Drive belum diisi di .env (GOOGLE_DRIVE_API_KEY atau GOOGLE_SERVICE_ACCOUNT_JSON).');
}

async function listFolderFiles(drive, folderId) {
  const files = [];
  let pageToken = undefined;
  do {
    const res = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      fields: 'nextPageToken, files(id, name, mimeType, modifiedTime, size)',
      pageSize: 200,
      pageToken,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    files.push(...(res.data.files || []));
    pageToken = res.data.nextPageToken;
  } while (pageToken);
  return files;
}

const naturalCompare = new Intl.Collator('id', { numeric: true, sensitivity: 'base' }).compare;

/**
 * Buat kunci normalisasi judul untuk mencocokkan Soal <-> Pembahasan.
 * Contoh:
 *   "[Soal-LITING] Paket 001"        -> "liting paket 1"
 *   "[Pembahasan-LITING] Paket 001"  -> "liting paket 1"
 *   "[SNBT-PU] Paket Soal 003"       -> "snbt pu paket 3"
 *   "[SNBT-PU] Pembahasan 003"       -> "snbt pu 3" (fallback dengan ekstraksi nomor+prefix)
 */
function normalizePairKey(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/\b(pembahasan|kunci\s*jawaban|kunci|jawaban|soal|latihan|try\s*out|tryout|drilling|bank)\b/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\b0+(\d+)\b/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractNumericSignature(title) {
  const clean = String(title || '').toLowerCase();
  const nums = [...clean.matchAll(/\b0*(\d{1,4})\b/g)].map((m) => m[1]);
  if (nums.length === 0) return null;
  // Ambil kata kunci seri/lembaga jika ada
  const tags = [];
  for (const kw of ['paket', 'kompilasi', 'to', 'inten', 'prosus', 'alto', 'liting', 'litind', 'ruang', 'guru', 'go', 'snbt', 'utbk', 'mipy', 'cerebrum', 'pahamify']) {
    if (clean.includes(kw)) tags.push(kw);
  }
  return `${tags.join('_')}#${nums.join('-')}`;
}

function pairSoalAndPembahasan(files) {
  // Reset pairing fields
  for (const f of files) {
    delete f.pairId;
    delete f.pairTitle;
  }

  // Kelompokkan per subtest
  const bySub = new Map();
  for (const f of files) {
    if (!bySub.has(f.subtest)) bySub.set(f.subtest, []);
    bySub.get(f.subtest).push(f);
  }

  let pairedCount = 0;
  for (const [, list] of bySub.entries()) {
    const soals = list.filter((f) => !f.isPembahasan);
    const pembs = list.filter((f) => f.isPembahasan);
    if (!soals.length || !pembs.length) continue;

    // Index pembahasan berdasarkan exact normalized key & numeric signature
    const byNorm = new Map();
    const bySig = new Map();
    for (const p of pembs) {
      const nk = normalizePairKey(p.title);
      if (nk && !byNorm.has(nk)) byNorm.set(nk, p);
      const sk = extractNumericSignature(p.title);
      if (sk && !bySig.has(sk)) bySig.set(sk, p);
    }

    for (const s of soals) {
      const nk = normalizePairKey(s.title);
      let match = nk ? byNorm.get(nk) : null;
      if (!match) {
        const sk = extractNumericSignature(s.title);
        if (sk) match = bySig.get(sk) || null;
      }
      if (match) {
        s.pairId = match.id;
        s.pairTitle = match.title;
        if (!match.pairId) {
          match.pairId = s.id;
          match.pairTitle = s.title;
        }
        pairedCount++;
      }
    }
  }
  return pairedCount;
}

async function main() {
  const enrichOnly = process.argv.includes('--enrich-only');
  const t0 = Date.now();

  if (enrichOnly) {
    if (!fs.existsSync(OUT_PATH)) {
      throw new Error('catalog.json belum ada. Jalankan tanpa --enrich-only dulu.');
    }
    const payload = JSON.parse(fs.readFileSync(OUT_PATH, 'utf8'));
    const pairedCount = pairSoalAndPembahasan(payload.files || []);
    payload.pairedCount = pairedCount;
    fs.writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2), 'utf8');
    console.log(`[catalog] Enrich selesai: ${pairedCount} paket Soal dipasangkan otomatis dengan Pembahasannya.`);
    return;
  }

  const drive = buildDriveClient();
  const seen = new Set();
  const allFiles = [];

  async function walk(folderId, subtest, relPath) {
    const items = await listFolderFiles(drive, folderId);
    for (const item of items) {
      if (item.mimeType === 'application/vnd.google-apps.folder') {
        const nextPath = relPath ? `${relPath}/${item.name}` : item.name;
        await walk(item.id, subtest, nextPath);
        continue;
      }
      const type = SUPPORTED_MIMES.get(item.mimeType);
      if (!type) continue;
      if (seen.has(item.id)) continue;
      seen.add(item.id);

      const cleanTitle = item.name.replace(/\.(pdf|pptx?|docx?)$/i, '').trim();
      const fullPath = relPath ? `${relPath}/${item.name}` : item.name;
      const isPembahasan = /pembahasan|kunci|jawaban/i.test(fullPath);

      allFiles.push({
        id: item.id,
        title: cleanTitle,
        name: item.name,
        subtest,
        type,
        folder: relPath || '',
        isPembahasan,
        size: item.size ? Number(item.size) : null,
      });
    }
  }

  const counts = {};
  for (const [code, folder] of Object.entries(FOLDERS)) {
    const before = allFiles.length;
    console.log(`[catalog] Scanning ${code}...`);
    await walk(folder.id, code, '');
    counts[code] = allFiles.length - before;
    console.log(`[catalog]   -> ${counts[code]} file`);
  }

  allFiles.sort((a, b) => {
    if (a.subtest !== b.subtest) return a.subtest.localeCompare(b.subtest);
    if (a.folder !== b.folder) return naturalCompare(a.folder, b.folder);
    return naturalCompare(a.title, b.title);
  });

  const pairedCount = pairSoalAndPembahasan(allFiles);

  const payload = {
    generatedAt: new Date().toISOString(),
    totalFiles: allFiles.length,
    pairedCount,
    counts,
    files: allFiles,
  };

  fs.writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2), 'utf8');
  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`[catalog] Selesai dalam ${sec} dtk. Total: ${allFiles.length} file (${pairedCount} Soal terhubung Pembahasan) -> catalog.json`);
}

main().catch((err) => {
  console.error('[catalog] Error:', err.message);
  process.exit(1);
});
