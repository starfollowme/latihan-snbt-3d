#!/usr/bin/env node
/**
 * sync-materials.mjs — Index folder Catatan Materi SNBT, E-book SNBT,
 * dan file Ebook utama di Google Drive ke data/materials.json + cheat-sheet rumus cepat.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { google } from 'googleapis';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PROJECT_ROOT = path.resolve(__dirname, '..');
const OUT_PATH = path.join(PROJECT_ROOT, 'data', 'materials.json');

dotenv.config({ path: path.join(PROJECT_ROOT, '.env') });

const MATERIAL_FOLDERS = [
  { id: '13xHocERNlG3MdWB74LcNQ3PxoGOeq0GD', category: 'Catatan Materi' },
  { id: '14GoE04-xpBgd384GjKkV199u5wimBqck', category: 'E-Book SNBT' },
];

const EXTRA_FILES = [
  {
    id: '1NYvnCsEO-mnlAOm1c8qSWaufDtiLJABL',
    title: 'Ebook Cerebrum — Materi & Soal UTBK',
    subtest: 'ALL',
    category: 'E-Book SNBT',
    type: 'PDF',
    folder: 'Utama',
  },
  {
    id: '1D0SHWL6Itr3AK2_bKbtWOoeYQx7W3tTZ',
    title: '1000 Latihan Soal SNBT',
    subtest: 'ALL',
    category: 'E-Book SNBT',
    type: 'PDF',
    folder: 'Utama',
  },
];

const SUPPORTED_MIMES = new Map([
  ['application/pdf', 'PDF'],
  ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'PPTX'],
  ['application/vnd.ms-powerpoint', 'PPT'],
  ['application/vnd.google-apps.presentation', 'SLIDES'],
  ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'DOCX'],
  ['application/vnd.google-apps.document', 'DOCS'],
]);

function detectSubtest(text) {
  const s = String(text || '').toLowerCase();
  if (/\b(pu|penalaran umum|silogisme|logika)\b/.test(s)) return 'PU';
  if (/\b(ppu|pemahaman umum|makna kata)\b/.test(s)) return 'PPU';
  if (/\b(pbm|bacaan|menulis|puebi|eyd|ejaan|kalimat efektif)\b/.test(s)) return 'PBM';
  if (/\b(lbi|litind|bahasa indonesia|literasi.*indonesia)\b/.test(s)) return 'LBI';
  if (/\b(lbe|liting|inggris|english|grammar|tenses|reading)\b/.test(s)) return 'LBE';
  if (/\b(pk|kuantitatif|aljabar|geometri|matriks|eksponen|logaritma|fungsi)\b/.test(s)) return 'PK';
  if (/\b(pm|penalaran matematika|statistika|peluang|trigonometri|kalkulus|aritmetika)\b/.test(s)) return 'PM';
  return 'ALL';
}

function buildDriveClient() {
  const apiKey = process.env.GOOGLE_DRIVE_API_KEY;
  if (!apiKey) throw new Error('GOOGLE_DRIVE_API_KEY belum diisi di .env');
  return google.drive({ version: 'v3', auth: apiKey });
}

async function listFolder(drive, folderId) {
  const items = [];
  let pageToken;
  do {
    const res = await drive.files.list({
      q: `'${folderId}' in parents and trashed = false`,
      fields: 'nextPageToken, files(id, name, mimeType, size)',
      pageSize: 200,
      pageToken,
      supportsAllDrives: true,
      includeItemsFromAllDrives: true,
    });
    items.push(...(res.data.files || []));
    pageToken = res.data.nextPageToken;
  } while (pageToken);
  return items;
}

const naturalCompare = new Intl.Collator('id', { numeric: true, sensitivity: 'base' }).compare;

async function main() {
  const drive = buildDriveClient();
  const seen = new Set(EXTRA_FILES.map((f) => f.id));
  const files = [...EXTRA_FILES];

  async function walk(folderId, category, relPath) {
    const items = await listFolder(drive, folderId);
    for (const item of items) {
      if (item.mimeType === 'application/vnd.google-apps.folder') {
        const nextPath = relPath ? `${relPath}/${item.name}` : item.name;
        await walk(item.id, category, nextPath);
        continue;
      }
      const type = SUPPORTED_MIMES.get(item.mimeType);
      if (!type || seen.has(item.id)) continue;
      seen.add(item.id);
      const title = item.name.replace(/\.(pdf|pptx?|docx?)$/i, '').trim();
      const fullPath = relPath ? `${relPath}/${title}` : title;
      files.push({
        id: item.id,
        title,
        subtest: detectSubtest(fullPath),
        category,
        type,
        folder: relPath || category,
      });
    }
  }

  for (const mf of MATERIAL_FOLDERS) {
    console.log(`[materials] Scanning ${mf.category}...`);
    await walk(mf.id, mf.category, '');
  }

  files.sort((a, b) => naturalCompare(a.category + a.folder + a.title, b.category + b.folder + b.title));
  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  const payload = {
    generatedAt: new Date().toISOString(),
    totalFiles: files.length,
    files,
  };
  fs.writeFileSync(OUT_PATH, JSON.stringify(payload, null, 2), 'utf8');
  console.log(`[materials] Selesai: ${files.length} file materi & e-book -> data/materials.json`);
}

main().catch((err) => {
  console.error('[materials] Error:', err.message);
  process.exit(1);
});
