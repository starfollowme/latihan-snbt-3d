/* auth-store.js — Manajemen Akun Lokal Instan (Username + PIN/Password),
   Isolasi Progres Multi-Akun per Perangkat, Migrasi Tamu, & Kode Sync Pindah Perangkat.
   Zero dependency, bekerja offline PWA maupun di Vercel/GitHub Pages. */

export const AVATARS = ["🎓", "🚀", "🦉", "⚡", "🌟", "🦊", "📘", "🎯"];

const ACCOUNTS_KEY = "snbt3d-auth-accounts";
const SESSION_KEY = "snbt3d-auth-session";
const SEEN_KEY = "snbt3d-auth-seen";
const STORAGE_PREFIX = "snbt3d-";
const USER_NS_PREFIX = "snbt3d-u:";
const SYNC_PREFIX = "RSNBT1:";

const GLOBAL_KEYS = new Set([
  "snbt3d-theme",
  "snbt3d-sfx-muted",
  ACCOUNTS_KEY,
  SESSION_KEY,
  SEEN_KEY,
]);

/* ---------- Pure-JS SHA-256 (Salted + Stretched, Zero Dependency) ---------- */
const K256 = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function sha256Hex(str) {
  const bytes = new TextEncoder().encode(String(str));
  const bitLen = bytes.length * 8;
  const paddedLen = Math.ceil((bytes.length + 9) / 64) * 64;
  const buf = new Uint8Array(paddedLen);
  buf.set(bytes);
  buf[bytes.length] = 0x80;
  const view = new DataView(buf.buffer);
  view.setUint32(paddedLen - 8, Math.floor(bitLen / 0x100000000), false);
  view.setUint32(paddedLen - 4, bitLen >>> 0, false);

  let h0 = 0x6a09e667, h1 = 0xbb67ae85, h2 = 0x3c6ef372, h3 = 0xa54ff53a;
  let h4 = 0x510e527f, h5 = 0x9b05688c, h6 = 0x1f83d9ab, h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let off = 0; off < paddedLen; off += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
    for (let i = 16; i < 64; i++) {
      const s0 = ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^ ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^ (w[i - 15] >>> 3);
      const s1 = ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^ ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }
    let a = h0, b = h1, c = h2, d = h3, e = h4, f = h5, g = h6, h = h7;
    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const t1 = (h + S1 + ch + K256[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const t2 = (S0 + maj) >>> 0;
      h = g; g = f; f = e; e = (d + t1) >>> 0;
      d = c; c = b; b = a; a = (t1 + t2) >>> 0;
    }
    h0 = (h0 + a) >>> 0; h1 = (h1 + b) >>> 0; h2 = (h2 + c) >>> 0; h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0; h5 = (h5 + f) >>> 0; h6 = (h6 + g) >>> 0; h7 = (h7 + h) >>> 0;
  }
  return [h0, h1, h2, h3, h4, h5, h6, h7].map(n => n.toString(16).padStart(8, "0")).join("");
}

function makeSalt() {
  if (typeof crypto !== "undefined" && crypto.getRandomValues) {
    const arr = new Uint8Array(12);
    crypto.getRandomValues(arr);
    return [...arr].map(b => b.toString(16).padStart(2, "0")).join("");
  }
  return Math.random().toString(16).slice(2) + Date.now().toString(16);
}

export function hashSecret(secret, salt) {
  let acc = `${salt}:${String(secret || "")}:ruangsnbt`;
  for (let i = 0; i < 128; i++) acc = sha256Hex(`${salt}:${acc}`);
  return acc;
}

/* ---------- Storage Primitives ---------- */
function readRaw(key, fallback) {
  try {
    const v = localStorage.getItem(key);
    return v == null ? fallback : JSON.parse(v);
  } catch {
    return fallback;
  }
}

function writeRaw(key, val) {
  try {
    if (val === undefined) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(val));
  } catch { /* abaikan kuota penuh */ }
}

function getAccountsMap() {
  const m = readRaw(ACCOUNTS_KEY, {});
  return m && typeof m === "object" && !Array.isArray(m) ? m : {};
}

function saveAccountsMap(map) {
  writeRaw(ACCOUNTS_KEY, map);
}

/* ---------- Validation & Key Scoping ---------- */
export function normalizeUsername(raw) {
  const cleaned = String(raw || "").trim().replace(/^@+/, "").toLowerCase();
  if (cleaned.length < 3) return { ok: false, error: "Username minimal 3 karakter." };
  if (cleaned.length > 20) return { ok: false, error: "Username maksimal 20 karakter." };
  if (!/^[a-z0-9][a-z0-9_.]*$/.test(cleaned)) {
    return { ok: false, error: "Username hanya boleh huruf, angka, titik, atau garis bawah (diawali huruf/angka)." };
  }
  if (cleaned === "tamu" || cleaned === "guest") {
    return { ok: false, error: "Nama 'tamu' dipakai sistem. Pilih username lain ya." };
  }
  return { ok: true, username: cleaned };
}

export function validatePin(raw) {
  const s = String(raw || "").trim();
  if (s.length < 6) return { ok: false, error: "Password / PIN minimal 6 karakter (standar keamanan Firebase)." };
  if (s.length > 48) return { ok: false, error: "Password / PIN maksimal 48 karakter." };
  return { ok: true, pin: s };
}

export function getActiveUsername() {
  const sess = readRaw(SESSION_KEY, null);
  const uname = sess?.username;
  if (!uname) return null;
  const accounts = getAccountsMap();
  return accounts[uname] ? uname : null;
}

export function getActiveUser() {
  const uname = getActiveUsername();
  if (!uname) return null;
  const acc = getAccountsMap()[uname];
  if (!acc) return null;
  return {
    username: acc.username,
    displayName: acc.displayName || acc.username,
    avatar: acc.avatar || AVATARS[0],
    provider: acc.provider || "password",
    email: acc.email || "",
    photoURL: acc.photoURL || "",
    cloud: Boolean(acc.cloud),
    createdAt: acc.createdAt,
    lastLoginAt: acc.lastLoginAt,
  };
}

export function scopeStorageKey(key, username = getActiveUsername()) {
  if (!key || typeof key !== "string") return key;
  if (GLOBAL_KEYS.has(key) || key.startsWith("snbt3d-auth-") || key.startsWith(USER_NS_PREFIX)) {
    return key;
  }
  if (!username || !key.startsWith(STORAGE_PREFIX)) return key;
  return `${USER_NS_PREFIX}${username}:${key.slice(STORAGE_PREFIX.length)}`;
}

export function isAuthPromptSeen() {
  try { return localStorage.getItem(SEEN_KEY) === "1"; } catch { return true; }
}

export function markAuthPromptSeen() {
  try { localStorage.setItem(SEEN_KEY, "1"); } catch {}
}

function collectGuestProgressKeys() {
  const entries = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k || !k.startsWith(STORAGE_PREFIX)) continue;
    if (GLOBAL_KEYS.has(k) || k.startsWith("snbt3d-auth-") || k.startsWith(USER_NS_PREFIX)) continue;
    entries[k] = localStorage.getItem(k);
  }
  return entries;
}

export function hasGuestProgress() {
  const guest = collectGuestProgressKeys();
  const xp = Number(JSON.parse(guest["snbt3d-xp"] || "0")) || 0;
  const attempts = JSON.parse(guest["snbt3d-attempts"] || "[]");
  const lessons = JSON.parse(guest["snbt3d-lessons-done"] || "{}");
  const vocab = JSON.parse(guest["snbt3d-vocab-known"] || "{}");
  return xp > 0 || (Array.isArray(attempts) && attempts.length > 0) ||
    Object.keys(lessons || {}).length > 0 || Object.keys(vocab || {}).length > 0;
}

export function getAccountQuickStats(username) {
  const readU = (suffix, fb) => {
    const fullKey = username ? `${USER_NS_PREFIX}${username}:${suffix}` : `${STORAGE_PREFIX}${suffix}`;
    return readRaw(fullKey, fb);
  };
  const xp = Number(readU("xp", 0)) || 0;
  const best = readU("best", {});
  const lessons = readU("lessons-done", {});
  const vocab = readU("vocab-known", {});
  return {
    xp,
    bestCount: Object.keys(best || {}).length,
    lessonCount: Object.keys(lessons || {}).length,
    vocabCount: Object.keys(vocab || {}).length,
  };
}

export function listAccounts() {
  const map = getAccountsMap();
  return Object.values(map)
    .sort((a, b) => String(b.lastLoginAt || "").localeCompare(String(a.lastLoginAt || "")))
    .map(acc => ({
      username: acc.username,
      displayName: acc.displayName || acc.username,
      avatar: acc.avatar || AVATARS[0],
      lastLoginAt: acc.lastLoginAt,
      stats: getAccountQuickStats(acc.username),
    }));
}

/* ---------- Auth Actions ---------- */
export function registerAccount({ username, displayName = "", pin, avatar = AVATARS[0], migrateGuest = true }) {
  const uCheck = normalizeUsername(username);
  if (!uCheck.ok) return { ok: false, error: uCheck.error };
  const pCheck = validatePin(pin);
  if (!pCheck.ok) return { ok: false, error: pCheck.error };

  const accounts = getAccountsMap();
  if (accounts[uCheck.username]) {
    return { ok: false, error: `Username @${uCheck.username} sudah terdaftar. Silakan masuk lewat tab Masuk.` };
  }

  const now = new Date().toISOString();
  const salt = makeSalt();
  const cleanDisplay = String(displayName || "").trim().slice(0, 32) || uCheck.username;
  const cleanAvatar = AVATARS.includes(avatar) ? avatar : AVATARS[0];

  accounts[uCheck.username] = {
    username: uCheck.username,
    displayName: cleanDisplay,
    avatar: cleanAvatar,
    salt,
    hash: hashSecret(pCheck.pin, salt),
    createdAt: now,
    lastLoginAt: now,
  };
  saveAccountsMap(accounts);

  // Opsional: pindahkan progres Tamu ke akun baru agar tidak hilang
  let migratedKeys = 0;
  if (migrateGuest) {
    const guestEntries = collectGuestProgressKeys();
    for (const [k, rawVal] of Object.entries(guestEntries)) {
      const targetKey = scopeStorageKey(k, uCheck.username);
      try {
        localStorage.setItem(targetKey, rawVal);
        migratedKeys++;
      } catch {}
    }
  }

  writeRaw(SESSION_KEY, { username: uCheck.username });
  markAuthPromptSeen();
  return { ok: true, user: getActiveUser(), migratedKeys };
}

export function loginAccount({ username, pin }) {
  const uCheck = normalizeUsername(username);
  if (!uCheck.ok) return { ok: false, error: uCheck.error };
  const pCheck = validatePin(pin);
  if (!pCheck.ok) return { ok: false, error: pCheck.error };

  const accounts = getAccountsMap();
  const acc = accounts[uCheck.username];
  if (!acc) {
    return { ok: false, error: `Akun @${uCheck.username} belum ada di perangkat ini. Daftar baru atau tempel Kode Sync.` };
  }
  const actualHash = hashSecret(pCheck.pin, acc.salt);
  if (actualHash !== acc.hash) {
    return { ok: false, error: "PIN / Password belum sesuai. Coba periksa kembali." };
  }

  acc.lastLoginAt = new Date().toISOString();
  saveAccountsMap(accounts);
  writeRaw(SESSION_KEY, { username: acc.username });
  markAuthPromptSeen();
  return { ok: true, user: getActiveUser() };
}

export function logoutToGuest() {
  writeRaw(SESSION_KEY, null);
  markAuthPromptSeen();
  return { ok: true };
}

export function updateProfile({ displayName, avatar, currentPin = "", newPin = "" }) {
  const uname = getActiveUsername();
  if (!uname) return { ok: false, error: "Belum ada akun yang aktif." };
  const accounts = getAccountsMap();
  const acc = accounts[uname];
  if (!acc) return { ok: false, error: "Akun tidak ditemukan." };

  if (typeof displayName === "string" && displayName.trim()) {
    acc.displayName = displayName.trim().slice(0, 32);
  }
  if (avatar && AVATARS.includes(avatar)) {
    acc.avatar = avatar;
  }
  if (newPin && String(newPin).trim()) {
    if (hashSecret(String(currentPin || "").trim(), acc.salt) !== acc.hash) {
      return { ok: false, error: "PIN/Password saat ini salah." };
    }
    const pCheck = validatePin(newPin);
    if (!pCheck.ok) return { ok: false, error: pCheck.error };
    const newSalt = makeSalt();
    acc.salt = newSalt;
    acc.hash = hashSecret(pCheck.pin, newSalt);
  }

  saveAccountsMap(accounts);
  return { ok: true, user: getActiveUser() };
}

/* ---------- 1-Klik Kode Sync Antar Perangkat (HP <-> Laptop) ---------- */
function toBase64Utf8(str) {
  const bytes = new TextEncoder().encode(str);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function fromBase64Utf8(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

export function collectUserProgressEntries(username = getActiveUsername()) {
  if (!username) return {};
  const nsPrefix = `${USER_NS_PREFIX}${username}:`;
  const data = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(nsPrefix)) {
      data[k.slice(nsPrefix.length)] = localStorage.getItem(k);
    }
  }
  return data;
}

export function applyUserProgressEntries(username, cloudProgress = {}, { preferCloud = false } = {}) {
  if (!username || !cloudProgress || typeof cloudProgress !== "object") return 0;
  const nsPrefix = `${USER_NS_PREFIX}${username}:`;
  let applied = 0;

  const parseSafe = (s, fb) => { try { return JSON.parse(s); } catch { return fb; } };

  for (const [suffix, rawCloud] of Object.entries(cloudProgress)) {
    if (typeof suffix !== "string" || typeof rawCloud !== "string") continue;
    const fullKey = nsPrefix + suffix;
    const rawLocal = localStorage.getItem(fullKey);
    if (rawLocal == null || preferCloud) {
      try { localStorage.setItem(fullKey, rawCloud); applied++; } catch {}
      continue;
    }

    // Smart merge agar progres offline tidak hilang saat sinkron antar HP <-> Laptop
    let mergedRaw = rawCloud;
    if (suffix === "xp") {
      const a = Number(parseSafe(rawLocal, 0)) || 0;
      const b = Number(parseSafe(rawCloud, 0)) || 0;
      mergedRaw = JSON.stringify(Math.max(a, b));
    } else if (suffix === "best") {
      const a = parseSafe(rawLocal, {}) || {};
      const b = parseSafe(rawCloud, {}) || {};
      const m = { ...b };
      for (const [k, v] of Object.entries(a)) m[k] = m[k] == null ? v : Math.max(Number(m[k]) || 0, Number(v) || 0);
      mergedRaw = JSON.stringify(m);
    } else if (suffix === "daily") {
      const a = parseSafe(rawLocal, {}) || {};
      const b = parseSafe(rawCloud, {}) || {};
      const m = { ...b };
      for (const [k, v] of Object.entries(a)) m[k] = Math.max(Number(m[k]) || 0, Number(v) || 0);
      mergedRaw = JSON.stringify(m);
    } else if (["lessons-done", "vocab-known", "seen", "done-pkgs", "qbookmarks", "qnotes", "flashcards", "srs"].includes(suffix)) {
      const a = parseSafe(rawLocal, {});
      const b = parseSafe(rawCloud, {});
      if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
        mergedRaw = JSON.stringify({ ...a, ...b });
      }
    } else if (suffix === "favs") {
      const a = parseSafe(rawLocal, []);
      const b = parseSafe(rawCloud, []);
      if (Array.isArray(a) && Array.isArray(b)) mergedRaw = JSON.stringify([...new Set([...b, ...a])]);
    }
    try { localStorage.setItem(fullKey, mergedRaw); applied++; } catch {}
  }
  return applied;
}

export function upsertCloudSessionAccount({
  username,
  displayName = "",
  avatar = AVATARS[0],
  pin = "",
  provider = "password",
  email = "",
  photoURL = "",
  migrateGuest = false,
}) {
  const uCheck = normalizeUsername(username);
  if (!uCheck.ok) return { ok: false, error: uCheck.error };
  const accounts = getAccountsMap();
  const prev = accounts[uCheck.username];
  const now = new Date().toISOString();
  const salt = prev?.salt || makeSalt();
  const hash = pin ? hashSecret(String(pin).trim(), salt) : (prev?.hash || "");
  accounts[uCheck.username] = {
    username: uCheck.username,
    displayName: String(displayName || prev?.displayName || uCheck.username).trim().slice(0, 32),
    avatar: AVATARS.includes(avatar) ? avatar : (prev?.avatar || AVATARS[0]),
    provider: provider || prev?.provider || "password",
    email: String(email || prev?.email || "").trim().slice(0, 120),
    photoURL: String(photoURL || prev?.photoURL || "").trim().slice(0, 500),
    salt,
    hash,
    cloud: true,
    createdAt: prev?.createdAt || now,
    lastLoginAt: now,
  };
  saveAccountsMap(accounts);

  if (migrateGuest) {
    const guestEntries = collectGuestProgressKeys();
    for (const [k, rawVal] of Object.entries(guestEntries)) {
      const targetKey = scopeStorageKey(k, uCheck.username);
      if (localStorage.getItem(targetKey) == null) {
        try { localStorage.setItem(targetKey, rawVal); } catch {}
      }
    }
  }
  writeRaw(SESSION_KEY, { username: uCheck.username });
  markAuthPromptSeen();
  return { ok: true, user: getActiveUser() };
}

export function exportAccountSyncCode(username = getActiveUsername()) {
  const accounts = getAccountsMap();
  const acc = username ? accounts[username] : null;
  if (!acc) {
    return { ok: false, error: "Masuk atau daftar akun dulu agar bisa membuat Kode Sync." };
  }
  const nsPrefix = `${USER_NS_PREFIX}${acc.username}:`;
  const data = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(nsPrefix)) {
      data[k.slice(nsPrefix.length)] = localStorage.getItem(k);
    }
  }
  const payload = {
    app: "ruangsnbt-sync",
    v: 1,
    exportedAt: new Date().toISOString(),
    account: {
      username: acc.username,
      displayName: acc.displayName,
      avatar: acc.avatar,
      salt: acc.salt,
      hash: acc.hash,
      createdAt: acc.createdAt,
    },
    data,
  };
  const code = SYNC_PREFIX + toBase64Utf8(JSON.stringify(payload));
  return { ok: true, code, keyCount: Object.keys(data).length };
}

export function importAccountSyncCode(rawCode) {
  const trimmed = String(rawCode || "").trim();
  if (!trimmed.startsWith(SYNC_PREFIX)) {
    return { ok: false, error: "Format Kode Sync tidak valid (harus diawali RSNBT1:)." };
  }
  let parsed;
  try {
    parsed = JSON.parse(fromBase64Utf8(trimmed.slice(SYNC_PREFIX.length)));
  } catch {
    return { ok: false, error: "Kode Sync rusak atau terpotong. Pastikan menyalin seluruh kodenya." };
  }
  if (!parsed || parsed.app !== "ruangsnbt-sync" || !parsed.account?.username || !parsed.account?.salt || !parsed.account?.hash) {
    return { ok: false, error: "Isi Kode Sync tidak lengkap atau tidak dikenali." };
  }
  const uCheck = normalizeUsername(parsed.account.username);
  if (!uCheck.ok) return { ok: false, error: uCheck.error };

  const accounts = getAccountsMap();
  const now = new Date().toISOString();
  accounts[uCheck.username] = {
    username: uCheck.username,
    displayName: String(parsed.account.displayName || uCheck.username).slice(0, 32),
    avatar: AVATARS.includes(parsed.account.avatar) ? parsed.account.avatar : AVATARS[0],
    salt: String(parsed.account.salt),
    hash: String(parsed.account.hash),
    createdAt: parsed.account.createdAt || now,
    lastLoginAt: now,
  };
  saveAccountsMap(accounts);

  let restoredKeys = 0;
  const nsPrefix = `${USER_NS_PREFIX}${uCheck.username}:`;
  if (parsed.data && typeof parsed.data === "object") {
    for (const [suffix, rawVal] of Object.entries(parsed.data)) {
      if (typeof suffix !== "string" || typeof rawVal !== "string") continue;
      try {
        localStorage.setItem(nsPrefix + suffix, rawVal);
        restoredKeys++;
      } catch {}
    }
  }

  writeRaw(SESSION_KEY, { username: uCheck.username });
  markAuthPromptSeen();
  return { ok: true, user: getActiveUser(), restoredKeys };
}
