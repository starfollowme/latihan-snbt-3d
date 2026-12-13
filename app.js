import { createLearningScene } from "./scene-controller.js";
import { getMasteryTier } from "./scene-effects.js";
import { CHEATSHEETS } from "./data/cheatsheets.js";
import { BEGINNER_TRACKS, TRACK_BY_ID, SUBTEST_TO_TRACK, buildVocabQuiz } from "./data/beginner-curriculum.js";
import {
  AVATARS,
  normalizeUsername,
  validatePin,
  scopeStorageKey,
  getActiveUser,
  listAccounts,
  hasGuestProgress,
  isAuthPromptSeen,
  markAuthPromptSeen,
  registerAccount,
  loginAccount,
  logoutToGuest,
  updateProfile,
  collectUserProgressEntries,
  applyUserProgressEntries,
  upsertCloudSessionAccount,
  exportAccountSyncCode,
  importAccountSyncCode,
} from "./auth-store.js";
import {
  getCloudSyncState,
  onCloudSyncStatus,
  subscribeCloudAuth,
  cloudSignInWithGoogle,
  cloudRegister,
  cloudLogin,
  cloudPushProgress,
  cloudUpdateProfile,
  cloudFetchLeaderboard,
  cloudLogout,
} from "./firebase-sync.js";
import {
  SoundFX,
  AmbientAudio,
  ScratchpadController,
  pctToUtbk,
  calculateUtbkProfile,
  buildBackupPayload,
  restoreBackupPayload,
  UTBK_BLOCK_PRESETS,
  analyzeTimeTraps,
  renderRadarChartSvg,
  renderHeatmapSvg,
  launchConfetti,
  computeStudentRank,
} from "./study-tools.js";
import {
  PTN_PROGRAMS,
  PTN_NAMES,
  findTargetProgram,
  evaluatePtnChance,
  scheduleSrsReview,
  getNextSrsLabel,
  getDueSrsIds,
  getSrsStats,
  evaluateDailyQuests,
  computeStreakWithFreeze,
  renderReportCardCanvas,
} from "./study-addons.js";
import {
  DUO_ROUND_SIZE,
  DUO_MAX_HEARTS,
  isDuoTrack,
  getDuoRoundSlice,
  findNextUnmasteredRound,
  primaryTermText,
  buildDuoSessionQueue,
  requeueWrongStep,
} from "./duo-vocab.js";

/* RuangSNBT — Ruang Belajar UTBK-SNBT bergaya Ruangguru
   - Target PTN Impian + Countdown H-UTBK, XP Combo & Streak Harian, 3 Langkah Jalur Belajar
   - Galaksi 3D: Evolusi Kristal 4-Tier, Camera Fly-To & Panel Preview Melayang
   - Ruang Subtes 4-Tab: Materi & Rumus (KaTeX + Drive), Latihan Unseen/Sprint, Modul PDF, Bank Salah
   - Workspace Kuis: Papan Coret-coretan Digital, Bookmark & Catatan Pribadi, SoundFX & Ambient Audio
   - Rapor: Estimasi Skor UTBK (200-1000), Soal Tersimpan/Salah, Backup & Restore JSON */

const DRIVE = {
  ROOT: "https://drive.google.com/drive/folders/1zzAkjKvvCm5YTdSCNC5H_pefV_eiTED8",
  PU: "https://drive.google.com/drive/folders/1ngFS4qDmGoJ77LiZxOL6BpsMdIGWpY7B",
  PK: "https://drive.google.com/drive/folders/1yjHPExx2PklxPrOmIeVGQnRL-KuFgCNQ",
  PM: "https://drive.google.com/drive/folders/1IT-lHyq01C3nEp4dNM1wv6ZpoYZVeNRQ",
  PPU: "https://drive.google.com/drive/folders/1-bV-CcsKlG3fY9m3Emu93Q5sJ27SRrRT",
  PBM: "https://drive.google.com/drive/folders/1FBNhgmjGoDBN0XjoWB-vQnXPdbZNeyAS",
  LBI: "https://drive.google.com/drive/folders/1lfW26Le_eaxOC-zl843xwyRGlv1jPegf",
  LBE: "https://drive.google.com/drive/folders/1fRMzDh8ExhbsDJWvkoYW4ba_vuVqzpEU",
  TRYOUT: "https://drive.google.com/drive/folders/1m1bhCgEVX0ilFikJF9KP2WsjKQnrtGrE",
};

const SUBTEST_ICONS = {
  PU: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2a7 7 0 0 0-4 12.7V18h8v-3.3A7 7 0 0 0 12 2z"/><path d="M9 21h6"/></svg>`,
  PPU: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
  PBM: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>`,
  LBI: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M8 13h8M8 17h6"/></svg>`,
  LBE: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/><path d="M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg>`,
  PK: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M8 7h8M8 12h2M14 12h2M8 16h2M14 16h2"/></svg>`,
  PM: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 4H6l6 8-6 8h12"/></svg>`,
};

const LETTERS = ["A", "B", "C", "D", "E"];
const DRILL_COUNTS = [5, 10, 15, 20];
const TRYOUT_COUNTS = [7, 14, 21, 28, 35];
const DAILY_GOAL = 10;
const DEFAULT_UTBK_DATE = "2027-04-28";
const TIER_META = [
  { label: "Belum Diuji", cls: "muted" },
  { label: "Pemula", cls: "teal" },
  { label: "Berkembang", cls: "info" },
  { label: "Mastered ★", cls: "ok" },
];

let BANK = null;
let SUBTEST_CACHE = new Map();
let CATALOG = null;
let MATERIALS = null;
let FILE_BY_ID = new Map();

let activeTab = "home";
let returnTab = "home";
let currentSubhubCode = null;
let currentSubhubTab = "materi";
let subhubPkgFilter = "all";
let selectedTopic = "ALL";
let unseenOnly = false;
let skipDiagram = false;
let cheatsheetMode = "read";
let flashcardIndex = 0;
let flashcardRevealed = false;
let quizMode = "study";
let chosenCount = {};
let tryoutFormat = "mixed";
let tryoutCount = 14;
let tryoutBlockPreset = "mini";
let utbkSession = null;
let lastQuizCfg = null;
let quiz = null;
let catalogState = { subtest: "ALL", folder: "ALL", filter: "soal", query: "", limit: 24 };
let basicsState = {
  trackId: "en",
  subtab: "materi",
  lessonIdx: 0,
  vocabCat: "ALL",
  vocabAlpha: "ALL",
  vocabLevel: "ALL",
  vocabQuery: "",
  vocabUnmastered: false,
  vocabSrsDue: false,
  vocabMode: "duo",
  vocabFlipCards: true,
  duoRoundIdx: 0,
  vocabPage: 1,
  vfcIdx: 0,
  vfcRevealed: false,
  vfcReverse: false,
};
let duoSession = null;
const VOCAB_PAGE_SIZE = 30;
const VOCAB_LOADED = new Set();
const VOCAB_PROMISES = new Map();
let viewer = null;
let scratchpad = null;

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

function escHtml(s) {
  return String(s || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function fmtRichText(s) {
  return escHtml(s)
    .replace(/\*\*([^*\n]+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`\n]+?)`/g, "<code>$1</code>")
    .replace(/\*([^\s*](?:[^*\n]*?[^\s*])?)\*/g, "<em>$1</em>");
}

function renderMath(el) {
  if (!el || typeof renderMathInElement !== "function") return;
  try {
    renderMathInElement(el, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "$", right: "$", display: false },
        { left: "\\(", right: "\\)", display: false },
        { left: "\\[", right: "\\]", display: true },
      ],
      throwOnError: false,
    });
  } catch { /* abaikan */ }
}

function shuffle(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function fmtTime(s) {
  const m = Math.floor(s / 60), ss = s % 60;
  return `${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}

function todayKey() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/* ---------- Storage Helpers (Terisolasi per @username + Auto Cloud Sync Firebase) ---------- */
let cloudPushTimer = null;
function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(scopeStorageKey(key)) || "null") ?? fallback; } catch { return fallback; }
}
function writeJson(key, val) {
  const scoped = scopeStorageKey(key);
  try { localStorage.setItem(scoped, JSON.stringify(val)); } catch { /* abaikan */ }
  if (scoped.startsWith("snbt3d-u:")) scheduleCloudPush();
}

function scheduleCloudPush(immediate = false) {
  const user = getActiveUser();
  if (!user) return;
  if (cloudPushTimer) clearTimeout(cloudPushTimer);
  const run = () => {
    cloudPushTimer = null;
    const cur = getActiveUser();
    if (!cur) return;
    const { streak } = computeStreak();
    const xp = getXp();
    const rank = computeStudentRank(xp);
    const t = getTargetPtn();
    const targetPtn = [t.ptn, t.jurusan].filter(Boolean).join(" - ").slice(0, 48);
    cloudPushProgress({
      username: cur.username,
      displayName: cur.displayName,
      avatar: cur.avatar,
      xp,
      streak,
      level: rank.level,
      targetPtn,
      progress: collectUserProgressEntries(cur.username),
    });
  };
  if (immediate) run();
  else cloudPushTimer = setTimeout(run, 1200);
}

function bestScores() { return readJson("snbt3d-best", {}); }
function saveBest(key, pct) {
  const b = bestScores();
  if (b[key] == null || pct > b[key]) { b[key] = pct; writeJson("snbt3d-best", b); }
}
function getAttempts() { return readJson("snbt3d-attempts", []); }
function saveAttempt(rec) {
  const list = getAttempts();
  list.unshift({ ...rec, at: new Date().toISOString() });
  writeJson("snbt3d-attempts", list.slice(0, 40));
}
function getDonePackages() { return readJson("snbt3d-done-pkgs", {}); }
function markPackageDone(fileId, info) {
  const map = getDonePackages();
  map[fileId] = { at: new Date().toISOString(), ...info };
  writeJson("snbt3d-done-pkgs", map);
  bumpDailyQuest("focus", 1);
}
function getFavorites() { return readJson("snbt3d-favs", []); }
function toggleFavorite(fileId) {
  const set = new Set(getFavorites());
  if (set.has(fileId)) set.delete(fileId);
  else set.add(fileId);
  writeJson("snbt3d-favs", [...set]);
  return set.has(fileId);
}
function getLastActivity() { return readJson("snbt3d-last", null); }
function setLastActivity(item) { writeJson("snbt3d-last", { ...item, at: new Date().toISOString() }); }

function getTargetPtn() { return readJson("snbt3d-target", { ptn: "", jurusan: "" }); }
function saveTargetPtn(ptn, jurusan) { writeJson("snbt3d-target", { ptn: ptn.trim(), jurusan: jurusan.trim() }); }

function getUtbkDate() { return readJson("snbt3d-utbk-date", DEFAULT_UTBK_DATE) || DEFAULT_UTBK_DATE; }
function saveUtbkDate(dateStr) { writeJson("snbt3d-utbk-date", dateStr || DEFAULT_UTBK_DATE); }

function getSeenMap() {
  const raw = readJson("snbt3d-seen", {});
  if (Array.isArray(raw)) {
    const map = {};
    for (const id of raw) map[id] = "ALL";
    return map;
  }
  return raw && typeof raw === "object" ? raw : {};
}
function markSeenQuestions(questions) {
  const map = getSeenMap();
  for (const q of questions) {
    if (q?.id) map[q.id] = q.subtest || "ALL";
  }
  writeJson("snbt3d-seen", map);
}
function countSeenForSubtest(code, list = null) {
  const map = getSeenMap();
  if (Array.isArray(list)) return list.filter(q => Boolean(map[q.id])).length;
  return Object.values(map).filter(sub => sub === code).length;
}

function getMistakes() { return readJson("snbt3d-mistakes", {}); }
function recordMistake(q) {
  if (!q?.id || String(q.id).startsWith("vq-")) return;
  const map = getMistakes();
  map[q.id] = { id: q.id, subtest: q.subtest, prompt: String(q.prompt || "").slice(0, 180), at: new Date().toISOString() };
  writeJson("snbt3d-mistakes", map);
}
function removeMistake(qId) {
  const map = getMistakes();
  if (!map[qId]) return;
  delete map[qId];
  writeJson("snbt3d-mistakes", map);
}
function getMistakesForSubtest(code) {
  return Object.values(getMistakes())
    .filter(m => !code || m.subtest === code)
    .sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
}
function getMistakeCountsBySubtest() {
  const counts = {};
  for (const m of Object.values(getMistakes())) {
    if (m?.subtest) counts[m.subtest] = (counts[m.subtest] || 0) + 1;
  }
  return counts;
}

function getFlashcardMap() { return readJson("snbt3d-flashcards", {}); }
function setFlashcardStatus(code, idx, status) {
  const map = getFlashcardMap();
  map[`${code}:${idx}`] = { status, at: new Date().toISOString() };
  writeJson("snbt3d-flashcards", map);
}

function getDoneLessons() { return readJson("snbt3d-lessons-done", {}); }
function markLessonDone(lessonId) {
  if (!lessonId) return false;
  const map = getDoneLessons();
  const isNew = !map[lessonId];
  map[lessonId] = new Date().toISOString();
  writeJson("snbt3d-lessons-done", map);
  if (isNew) bumpDailyQuest("focus", 1);
  return isNew;
}

function getKnownVocab() { return readJson("snbt3d-vocab-known", {}); }
function setVocabKnown(vocabId, known) {
  if (!vocabId) return;
  const map = getKnownVocab();
  if (known) map[vocabId] = true;
  else delete map[vocabId];
  writeJson("snbt3d-vocab-known", map);
}
function toggleVocabKnown(vocabId) {
  const map = getKnownVocab();
  const next = !map[vocabId];
  setVocabKnown(vocabId, next);
  return next;
}

function speakText(text, lang = "en-US", rate = 0.92) {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(String(text || "").replace(/\s*\/\s*/g, ", "));
    u.lang = lang;
    u.rate = rate;
    window.speechSynthesis.speak(u);
  } catch { /* abaikan bila browser tidak mendukung TTS */ }
}

function getBookmarkedQuestions() { return readJson("snbt3d-qbookmarks", {}); }
function isQuestionBookmarked(qId) { return Boolean(getBookmarkedQuestions()[qId]); }
function toggleBookmarkQuestion(q) {
  if (!q?.id) return false;
  const map = getBookmarkedQuestions();
  if (map[q.id]) {
    delete map[q.id];
    writeJson("snbt3d-qbookmarks", map);
    return false;
  }
  map[q.id] = { id: q.id, subtest: q.subtest, prompt: String(q.prompt || "").slice(0, 180), at: new Date().toISOString() };
  writeJson("snbt3d-qbookmarks", map);
  return true;
}

function getQuestionNotes() { return readJson("snbt3d-qnotes", {}); }
function getQuestionNote(qId) { return getQuestionNotes()[qId] || ""; }
function saveQuestionNote(qId, text) {
  if (!qId) return;
  const map = getQuestionNotes();
  const clean = String(text || "").trim();
  if (clean) map[qId] = clean;
  else delete map[qId];
  writeJson("snbt3d-qnotes", map);
}

function getMaterialsForSubtest(code) {
  const files = MATERIALS?.files || [];
  if (!code || code === "ALL") return files;
  const exact = files.filter(f => f.subtest === code);
  const mathRelated = (code === "PK" || code === "PM")
    ? files.filter(f => f.subtest === "ALL" && /matematika|kuantitatif|bilangan|aljabar|geometri/i.test(`${f.folder || ""} ${f.title}`))
    : [];
  const ebooks = files.filter(f => f.subtest === "ALL" && f.category === "E-Book SNBT");
  const seen = new Set();
  const out = [];
  for (const item of [...exact, ...mathRelated, ...ebooks]) {
    if (seen.has(item.id)) continue;
    seen.add(item.id);
    out.push(item);
  }
  return out;
}

function syncSfxUI() {
  const btn = $("#sfx-toggle");
  if (!btn) return;
  const muted = SoundFX.isMuted();
  btn.classList.toggle("muted", muted);
  btn.setAttribute("aria-pressed", String(!muted));
  btn.title = muted ? "Efek suara mati (klik untuk nyalakan)" : "Efek suara aktif (klik untuk matikan)";
}

function syncAmbientUI() {
  const mode = AmbientAudio.getMode();
  const label = mode === "rain" ? "Suara: Hujan" : mode === "brown" ? "Suara: Fokus" : "Suara: Mati";
  ["#quiz-ambient-btn", "#viewer-ambient-btn"].forEach(sel => {
    const el = $(sel);
    if (!el) return;
    el.textContent = label;
    el.classList.toggle("ambient-on", mode !== "off");
  });
}

/* ---------- Floating Toast Notifications ---------- */
function showToast(message, variant = "info", duration = 2600) {
  const stack = $("#toast-stack");
  if (!stack || !message) return;
  while (stack.children.length >= 3) stack.firstElementChild?.remove();
  const el = document.createElement("div");
  el.className = `toast-item ${variant}`;
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => {
    el.classList.add("leaving");
    setTimeout(() => el.remove(), 200);
  }, duration);
}

function getXp() { return Number(readJson("snbt3d-xp", 0)) || 0; }
function addXp(amount, label = "") {
  const prevRank = computeStudentRank(getXp());
  const next = getXp() + amount;
  writeJson("snbt3d-xp", next);
  const newRank = computeStudentRank(next);
  updateTopStatsUI();
  if (newRank.level > prevRank.level) {
    launchConfetti();
    showToast(`🎉 Naik Level! ${newRank.icon} Lv.${newRank.level} ${newRank.title}`, "levelup", 3800);
  } else if (amount > 0) {
    showToast(label ? `+${amount} XP • ${label}` : `+${amount} XP didapat!`, "xp", 2200);
  }
  return next;
}

function getDailyLog() { return readJson("snbt3d-daily", {}); }
function getSrsMap() { return readJson("snbt3d-srs", {}); }
function recordSrsCard(itemId, remembered) {
  const { map, entry } = scheduleSrsReview(getSrsMap(), itemId, remembered);
  writeJson("snbt3d-srs", map);
  return entry;
}
function getQuestLog() { return readJson("snbt3d-quests", {}); }
function bumpDailyQuest(field, delta = 1) {
  if (!field || delta <= 0) return;
  const log = getQuestLog();
  const k = todayKey();
  const cur = log[k] || { questions: 0, vocab: 0, focus: 0, claimed: false };
  cur[field] = (Number(cur[field]) || 0) + delta;
  log[k] = cur;
  writeJson("snbt3d-quests", log);
}
function claimDailyQuestBonus() {
  const k = todayKey();
  const log = getQuestLog();
  const evalQ = evaluateDailyQuests(log, k);
  if (!evalQ.canClaim) return false;
  log[k] = { ...(log[k] || {}), claimed: true };
  writeJson("snbt3d-quests", log);
  addXp(evalQ.bonusXp, "Bonus 3 Misi Harian!");
  launchConfetti();
  SoundFX.complete();
  renderDashboard();
  return true;
}
function getPomodoroLog() { return readJson("snbt3d-pomodoro", {}); }
function recordPomodoroSession(minutes) {
  const log = getPomodoroLog();
  const k = todayKey();
  const cur = log[k] || { minutes: 0, sessions: 0 };
  cur.minutes = (Number(cur.minutes) || 0) + Math.max(1, Math.round(minutes));
  cur.sessions = (Number(cur.sessions) || 0) + 1;
  log[k] = cur;
  writeJson("snbt3d-pomodoro", log);
  bumpDailyQuest("focus", 1);
  addDailyProgress(3);
  addXp(30, `Pomodoro ${minutes} menit selesai!`);
}

function addDailyProgress(units = 1) {
  const log = getDailyLog();
  const k = todayKey();
  log[k] = (log[k] || 0) + units;
  writeJson("snbt3d-daily", log);
  updateTopStatsUI();
}
let freezeToastShown = false;
function computeStreak() {
  const log = getDailyLog();
  const freezeState = readJson("snbt3d-freeze", {});
  const res = computeStreakWithFreeze(log, freezeState);
  if (res.freezeAutoApplied) {
    writeJson("snbt3d-freeze", res.nextFreezeState);
    if (!freezeToastShown) {
      freezeToastShown = true;
      showToast("🧊 Streak Freeze otomatis melindungi streak-mu kemarin!", "ok", 3500);
    }
  }
  return res;
}
function updateTopStatsUI() {
  const { streak } = computeStreak();
  const xp = getXp();
  const rank = computeStudentRank(xp);
  $("#streak-count").textContent = String(streak);
  $("#xp-count").textContent = xp.toLocaleString("id-ID");
  const heroRank = $("#hero-rank-text");
  if (heroRank) heroRank.textContent = `${rank.icon} Lv.${rank.level} ${rank.title}`;
  const profRankTitle = $("#prof-rank-title");
  const profRankNext = $("#prof-rank-next");
  const profRankBar = $("#prof-rank-bar");
  if (profRankTitle) profRankTitle.textContent = `${rank.icon} Lv.${rank.level} ${rank.title}`;
  if (profRankNext) {
    profRankNext.textContent = rank.isMax
      ? "Level Tertinggi Tercapai!"
      : `${rank.remainingXp.toLocaleString("id-ID")} XP lagi ke ${rank.nextTitle}`;
  }
  if (profRankBar) profRankBar.style.width = `${rank.pct}%`;
}

/* ---------- Lazy-Load Bank Soal ---------- */
async function loadSubtestQuestions(code) {
  if (SUBTEST_CACHE.has(code)) return SUBTEST_CACHE.get(code);
  const st = BANK?.subtests?.find(s => s.code === code);
  if (BANK?.split && st?.file) {
    const res = await fetch(st.file);
    if (!res.ok) throw new Error(`Gagal memuat ${st.file}`);
    const data = await res.json();
    const list = Array.isArray(data.questions) ? data.questions : [];
    SUBTEST_CACHE.set(code, list);
    return list;
  }
  const list = (BANK?.questions || []).filter(q => q.subtest === code);
  SUBTEST_CACHE.set(code, list);
  return list;
}

function getDrillCountsFor(total) {
  const counts = DRILL_COUNTS.filter(n => n < total);
  if (total >= 30) counts.push(30);
  if (total >= 50) counts.push(50);
  return counts;
}

/* ---------- Theme ---------- */
function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "dark" ? "#0b141c" : "#00a8b5");
  writeJson("snbt3d-theme", theme);
}
function initTheme() {
  const saved = readJson("snbt3d-theme", "light");
  applyTheme(saved === "dark" ? "dark" : "light");
  $("#theme-toggle").addEventListener("click", () => {
    const cur = document.documentElement.getAttribute("data-theme");
    applyTheme(cur === "dark" ? "light" : "dark");
  });
}

/* ---------- Navigation & Workspaces ---------- */
function hideAllViews() {
  learningScene?.setVisible(false);
  learningScene?.clearSelection?.();
  showScenePreview(null);
  document.body.classList.remove("focus-mode", "in-workspace");
  $("#num-panel")?.classList.remove("mobile-sheet-open");
  if (quiz && quiz.timerId) clearInterval(quiz.timerId);
  quiz = null;
  const sp = $("#scratchpad-panel");
  if (sp) sp.hidden = true;
  $("#quiz-layout")?.classList.remove("with-scratchpad");
  $("#toggle-scratchpad")?.classList.remove("bookmarked-active");
  if (viewer && viewer.timerId) clearInterval(viewer.timerId);
  if (viewer) { $("#viewer-iframe").src = "about:blank"; viewer = null; }
  ["tab-home", "tab-basics", "subtest-hub", "tab-quiz-hub", "tab-catalog", "tab-progress", "quiz-view", "result-view", "viewer-view"].forEach(id => {
    const el = $(`#${id}`);
    if (el) el.hidden = true;
  });
}

function switchTab(tabName) {
  hideAllViews();
  activeTab = tabName;
  currentSubhubCode = null;
  $(`#tab-${tabName}`).hidden = false;
  $$(".nav-tab").forEach(btn => {
    const on = btn.dataset.tab === tabName;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-selected", String(on));
  });
  if (tabName === "home") {
    renderDashboard();
    learningScene?.setVisible(true);
  } else {
    learningScene?.setVisible(false);
  }
  if (tabName === "basics") renderBasicsTab();
  if (tabName === "quiz-hub") renderQuizHub();
  if (tabName === "catalog") renderCatalog();
  if (tabName === "progress") renderProgressTab();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function openBasicsTrack(trackId, subtab = "materi") {
  if (TRACK_BY_ID[trackId]) {
    basicsState.trackId = trackId;
    basicsState.lessonIdx = 0;
    basicsState.vocabCat = "ALL";
    basicsState.vocabAlpha = "ALL";
    basicsState.vocabLevel = "ALL";
    basicsState.vocabQuery = "";
    basicsState.vocabSrsDue = false;
    basicsState.vocabMode = isDuoTrack(trackId) ? "duo" : "list";
    basicsState.duoRoundIdx = 0;
    basicsState.vocabPage = 1;
    basicsState.vfcIdx = 0;
    basicsState.vfcRevealed = false;
    duoSession = null;
  }
  basicsState.subtab = subtab;
  switchTab("basics");
}

async function ensureTrackVocab(track) {
  if (!track?.vocabFile || VOCAB_LOADED.has(track.id)) return track?.vocab || [];
  if (VOCAB_PROMISES.has(track.id)) return VOCAB_PROMISES.get(track.id);
  const promise = (async () => {
    try {
      const res = await fetch(track.vocabFile);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.items) && data.items.length > 0) {
          track.vocab = data.items;
          VOCAB_LOADED.add(track.id);
          if (activeTab === "basics" && basicsState.trackId === track.id) {
            renderBasicsTab();
          }
        }
      }
    } catch { /* gunakan fallback bawaan */ }
    finally {
      VOCAB_PROMISES.delete(track.id);
    }
    return track.vocab;
  })();
  VOCAB_PROMISES.set(track.id, promise);
  return promise;
}

/* ---------- 3D Crystal Floating Preview Panel ---------- */
function showScenePreview(code) {
  const panel = $("#scene-preview-panel");
  if (!panel) return;
  if (!code) {
    panel.hidden = true;
    return;
  }
  const st = BANK?.subtests?.find(s => s.code === code);
  if (!st) {
    panel.hidden = true;
    return;
  }
  SoundFX.click();
  const scores = bestScores();
  const rawScore = scores[code];
  const score = rawScore ?? 0;
  const tierIdx = getMasteryTier(rawScore);
  const tier = TIER_META[tierIdx] || TIER_META[0];
  const seenCnt = countSeenForSubtest(code, SUBTEST_CACHE.get(code) || null);
  const unseenCnt = Math.max(0, st.questionCount - seenCnt);
  const mistakeCnt = getMistakesForSubtest(code).length;
  const pkgCnt = CATALOG?.counts?.[code] || 0;
  const matCnt = getMaterialsForSubtest(code).length;

  panel.style.setProperty("--preview-color", st.color);
  $("#preview-code").textContent = st.code;
  const tierEl = $("#preview-tier");
  tierEl.textContent = tier.label;
  tierEl.className = `pill ${tier.cls}`;
  $("#preview-name").textContent = st.name;
  $("#preview-blurb").textContent = st.blurb;
  $("#preview-score").textContent = rawScore != null ? `${score}% (UTBK ~${pctToUtbk(score, code)})` : "Belum diuji";
  $("#preview-bar").style.width = `${score}%`;
  $("#preview-stats").textContent =
    `${unseenCnt} soal baru • ${mistakeCnt} bank salah • ${matCnt} catatan & e-book • ${pkgCnt} modul PDF`;

  $("#preview-btn-quiz").onclick = () => { quizMode = "study"; startDrill(code, 5); };
  $("#preview-btn-hub").onclick = () => openSubtestHub(code, "latihan");
  $("#preview-btn-pdf").onclick = () => openSubtestHub(code, "materi");
  panel.hidden = false;
}

/* ---------- Ruang Subtes 4-Tab (Materi, Latihan, Modul, Bank Salah) ---------- */
function switchSubhubTab(tabName) {
  currentSubhubTab = tabName;
  $$("#subhub-tabs .subhub-tab").forEach(btn => {
    const on = btn.dataset.subtab === tabName;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-selected", String(on));
  });
  ["materi", "latihan", "modul", "salah"].forEach(name => {
    const panel = $(`#subhub-panel-${name}`);
    if (panel) panel.hidden = name !== tabName;
  });
}

function renderFlashcard(code) {
  const sheets = CHEATSHEETS[code] || [];
  const stage = $("#subhub-flashcard-stage");
  if (!sheets.length || !stage) return;
  flashcardIndex = ((flashcardIndex % sheets.length) + sheets.length) % sheets.length;
  const item = sheets[flashcardIndex];
  const fcMap = getFlashcardMap();
  const masteredCnt = sheets.filter((_, idx) => fcMap[`${code}:${idx}`]?.status === "known").length;
  const curStatus = fcMap[`${code}:${flashcardIndex}`]?.status || "";

  $("#fc-progress").textContent = `Kartu ${flashcardIndex + 1} / ${sheets.length}`;
  $("#fc-mastered").textContent = `${masteredCnt} / ${sheets.length} Hafal`;
  $("#fc-tag").textContent = item.tag;
  const stEl = $("#fc-status");
  if (curStatus === "known") { stEl.textContent = "Sudah Hafal ✓"; stEl.className = "pill ok"; }
  else if (curStatus === "review") { stEl.textContent = "Perlu Diulang"; stEl.className = "pill orange"; }
  else { stEl.textContent = "Belum dicek"; stEl.className = "pill muted"; }

  $("#fc-title").textContent = item.title;
  $("#fc-hint").hidden = flashcardRevealed;
  const bodyEl = $("#fc-body");
  bodyEl.hidden = !flashcardRevealed;
  bodyEl.textContent = item.body;
  if (flashcardRevealed) renderMath(bodyEl);

  $("#fc-reveal-btn").hidden = flashcardRevealed;
  $("#fc-grade-row").hidden = !flashcardRevealed;
}

function renderSubhubMateri(code) {
  const basicsCallout = $("#subhub-basics-callout");
  const mappedTrackId = SUBTEST_TO_TRACK[code];
  if (basicsCallout) {
    if (mappedTrackId && TRACK_BY_ID[mappedTrackId]) {
      const tr = TRACK_BY_ID[mappedTrackId];
      basicsCallout.hidden = false;
      $("#subhub-basics-title").textContent = `Baru belajar ${code}? Ikuti ${tr.title} dari Nol!`;
      $("#subhub-basics-desc").textContent = `${tr.lessons.length} bab terstruktur + ${tr.vocab.length} kartu ${tr.vocabLabel.toLowerCase()} + kuis pemula interaktif.`;
      $("#subhub-open-basics").onclick = () => openBasicsTrack(mappedTrackId, "materi");
    } else {
      basicsCallout.hidden = true;
    }
  }

  const sheets = CHEATSHEETS[code] || [];
  const csWrap = $("#subhub-cheatsheets");
  const fcStage = $("#subhub-flashcard-stage");
  $$("#cheatsheet-mode-toggle .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.csmode === cheatsheetMode));

  if (!sheets.length) {
    csWrap.hidden = false;
    fcStage.hidden = true;
    csWrap.innerHTML = `<p class="muted-sm">Ringkasan rumus untuk subtes ini akan segera ditambahkan.</p>`;
  } else if (cheatsheetMode === "flashcard") {
    csWrap.hidden = true;
    fcStage.hidden = false;
    renderFlashcard(code);
  } else {
    csWrap.hidden = false;
    fcStage.hidden = true;
    csWrap.innerHTML = sheets.map(s => `
      <article class="cheatsheet-card">
        <div class="cheatsheet-head">
          <h4>${escHtml(s.title)}</h4>
          <span class="pill teal">${escHtml(s.tag)}</span>
        </div>
        <p class="cheatsheet-body">${escHtml(s.body)}</p>
      </article>`).join("");
    renderMath(csWrap);
  }

  $("#cheatsheet-mode-toggle").onclick = (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    SoundFX.click();
    cheatsheetMode = btn.dataset.csmode;
    flashcardRevealed = false;
    renderSubhubMateri(code);
  };
  $("#fc-reveal-btn").onclick = () => {
    flashcardRevealed = true;
    SoundFX.click();
    renderFlashcard(code);
  };
  $("#fc-known-btn").onclick = () => {
    setFlashcardStatus(code, flashcardIndex, "known");
    SoundFX.correct(2);
    flashcardIndex = (flashcardIndex + 1) % Math.max(1, sheets.length);
    flashcardRevealed = false;
    renderFlashcard(code);
  };
  $("#fc-again-btn").onclick = () => {
    setFlashcardStatus(code, flashcardIndex, "review");
    SoundFX.click();
    flashcardIndex = (flashcardIndex + 1) % Math.max(1, sheets.length);
    flashcardRevealed = false;
    renderFlashcard(code);
  };
  $("#fc-prev-btn").onclick = () => {
    flashcardIndex = (flashcardIndex - 1 + Math.max(1, sheets.length)) % Math.max(1, sheets.length);
    flashcardRevealed = false;
    renderFlashcard(code);
  };
  $("#fc-next-btn").onclick = () => {
    flashcardIndex = (flashcardIndex + 1) % Math.max(1, sheets.length);
    flashcardRevealed = false;
    renderFlashcard(code);
  };

  const mats = getMaterialsForSubtest(code);
  $("#subhub-materials-meta").textContent = `${mats.length} catatan materi & e-book tersedia dari Google Drive`;
  const listEl = $("#subhub-materials-list");
  if (!mats.length) {
    listEl.innerHTML = `<p class="muted-sm">Belum ada catatan materi Drive terindeks untuk subtes ini.</p>`;
  } else {
    listEl.innerHTML = mats.slice(0, 12).map(m => `
      <div class="subhub-pkg-item">
        <div class="subhub-pkg-info">
          <strong>${escHtml(m.title)}</strong>
          <span>${escHtml(m.category)} • ${escHtml(m.type)}${m.folder ? ` • ${escHtml(m.folder)}` : ""}</span>
        </div>
        <button class="btn primary sm subhub-open-mat" data-id="${escHtml(m.id)}" type="button">Baca</button>
      </div>`).join("");
    listEl.querySelectorAll(".subhub-open-mat").forEach(b => b.addEventListener("click", () => {
      const f = FILE_BY_ID.get(b.dataset.id);
      if (f) openViewer(f);
    }));
  }

  $("#subhub-go-latihan").onclick = () => switchSubhubTab("latihan");
  $("#subhub-see-all-materials").onclick = () => {
    catalogState.subtest = code;
    catalogState.folder = "ALL";
    catalogState.filter = "materials";
    catalogState.limit = 24;
    switchTab("catalog");
  };
}

function renderSubhubLatihan(st, loadedList = null) {
  const code = st.code;
  const topics = Array.isArray(st.topics) ? st.topics : [];
  const topicWrap = $("#subhub-topic-chips");
  if (topicWrap) {
    topicWrap.innerHTML = `<button class="chip ${selectedTopic === "ALL" ? "selected" : ""}" data-topic="ALL" type="button">Semua Bab (${st.questionCount})</button>` +
      topics.map(t => `<button class="chip ${selectedTopic === t.name ? "selected" : ""}" data-topic="${escHtml(t.name)}" type="button">${escHtml(t.name)} (${t.count})</button>`).join("");
    topicWrap.querySelectorAll(".chip").forEach(btn => btn.addEventListener("click", () => {
      selectedTopic = btn.dataset.topic;
      renderSubhubLatihan(st, SUBTEST_CACHE.get(code) || loadedList);
    }));
  }

  const seenMap = getSeenMap();
  let scoped = loadedList
    ? (selectedTopic === "ALL" ? loadedList : loadedList.filter(q => q.topic === selectedTopic))
    : null;
  const totalQ = scoped
    ? scoped.length
    : (selectedTopic === "ALL" ? st.questionCount : (topics.find(t => t.name === selectedTopic)?.count || st.questionCount));

  const diagramCnt = scoped ? scoped.filter(q => q.hasDiagram).length : 0;
  let filteredPool = scoped || [];
  if (scoped) {
    if (skipDiagram) filteredPool = filteredPool.filter(q => !q.hasDiagram);
    if (unseenOnly) filteredPool = filteredPool.filter(q => !seenMap[q.id]);
  }
  const seenCnt = scoped ? scoped.filter(q => Boolean(seenMap[q.id])).length : countSeenForSubtest(code, null);
  const unseenCnt = Math.max(0, totalQ - seenCnt);
  const effectiveTotal = scoped ? filteredPool.length : (unseenOnly ? unseenCnt : totalQ);

  const driveNote = st.driveQuestionCount ? ` (${st.driveQuestionCount} hasil parse AI Drive)` : "";
  $("#subhub-quiz-meta").textContent = `${totalQ} soal ${selectedTopic === "ALL" ? "interaktif" : `bab ${selectedTopic}`}${driveNote}`;
  $("#subhub-unseen-only").checked = unseenOnly;
  $("#subhub-unseen-info").textContent = `(${unseenCnt} belum dijawab dari ${totalQ} soal)`;
  $("#subhub-skip-diagram").checked = skipDiagram;
  $("#subhub-diagram-info").textContent = scoped ? `(${diagramCnt} soal bergambar)` : "";

  $$("#subhub-mode-toggle .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.mode === quizMode));
  const count = chosenCount[code] ?? 10;
  const chips = $("#subhub-count-chips");
  const poolBase = Math.max(1, effectiveTotal);
  chips.innerHTML = getDrillCountsFor(poolBase).map(n =>
    `<button class="chip ${count === n ? "selected" : ""}" data-n="${n}" type="button">${n} soal</button>`
  ).join("") + `<button class="chip ${count === "all" ? "selected" : ""}" data-n="all" type="button">Semua (${effectiveTotal})</button>`;
  chips.querySelectorAll(".chip").forEach(b => b.addEventListener("click", () => {
    chosenCount[code] = b.dataset.n === "all" ? "all" : Number(b.dataset.n);
    renderSubhubLatihan(st, SUBTEST_CACHE.get(code) || loadedList);
  }));

  const startBtn = $("#subhub-start-quiz");
  if (effectiveTotal === 0) {
    startBtn.disabled = true;
    startBtn.textContent = "Tidak ada soal cocok dengan filter aktif";
  } else {
    startBtn.disabled = false;
    const actualN = count === "all" ? effectiveTotal : Math.min(count, effectiveTotal);
    const topicLbl = selectedTopic === "ALL" ? "" : ` • ${selectedTopic}`;
    startBtn.textContent = `Mulai ${actualN} Soal${topicLbl} (${quizMode === "study" ? "Mode Belajar" : "Mode Ujian"})`;
  }
}

function renderSubhubModul(code) {
  const allPkgs = (CATALOG?.files || [])
    .filter(f => f.subtest === code && !f.isPembahasan)
    .sort((a, b) => Number(Boolean(b.pairId)) - Number(Boolean(a.pairId)));

  const filtered = allPkgs.filter(f => {
    const hay = `${f.title} ${f.folder || ""}`.toLowerCase();
    if (subhubPkgFilter === "paired") return Boolean(f.pairId);
    if (subhubPkgFilter === "prosus") return hay.includes("prosus") || hay.includes("inten");
    if (subhubPkgFilter === "ruangguru") return hay.includes("ruang guru") || hay.includes("ruangguru");
    if (subhubPkgFilter === "go") return /\bgo\b|ganesha/i.test(hay);
    return true;
  });

  const pairedCnt = allPkgs.filter(f => f.pairId).length;
  $("#subhub-pkg-meta").textContent = `${filtered.length} modul cocok (total ${allPkgs.length} • ${pairedCnt} dilengkapi Pembahasan 1-klik)`;
  $$("#subhub-pkg-filters .chip").forEach(b => b.classList.toggle("selected", b.dataset.mfilter === subhubPkgFilter));

  const listEl = $("#subhub-pkg-list");
  if (!filtered.length) {
    listEl.innerHTML = `<p class="muted-sm">Tidak ada modul untuk filter sumber ini. Coba pilih "Semua".</p>`;
  } else {
    listEl.innerHTML = filtered.slice(0, 12).map(f => `
      <div class="subhub-pkg-item">
        <div class="subhub-pkg-info">
          <strong>${escHtml(f.title)}</strong>
          <span>${escHtml(f.type)}${f.pairId ? " • + Pembahasan 1-klik" : ""}${f.folder ? ` • ${escHtml(f.folder)}` : ""}</span>
        </div>
        <button class="btn primary sm subhub-open-pkg" data-id="${escHtml(f.id)}" type="button">Kerjakan</button>
      </div>`).join("");
    listEl.querySelectorAll(".subhub-open-pkg").forEach(b => b.addEventListener("click", () => {
      const f = FILE_BY_ID.get(b.dataset.id);
      if (f) openViewer(f);
    }));
  }
}

function renderSubhubSalah(code) {
  const list = getMistakesForSubtest(code);
  const badge = $("#subhub-mistake-badge");
  if (badge) badge.textContent = String(list.length);

  const retryBtn = $("#subhub-retry-mistakes");
  retryBtn.hidden = list.length === 0;
  retryBtn.textContent = `Ulangi ${list.length} Soal Salah`;
  retryBtn.onclick = () => startMistakeDrill(code);

  const wrap = $("#subhub-mistake-list");
  if (!list.length) {
    $("#subhub-mistake-meta").textContent = "Mantap! Tidak ada tunggakan soal salah di subtes ini.";
    wrap.innerHTML = `<p class="muted-sm">Setiap soal yang dijawab salah saat kuis akan otomatis masuk sini dan terhapus saat kamu berhasil menjawabnya dengan benar.</p>`;
    return;
  }

  $("#subhub-mistake-meta").textContent = `${list.length} soal menunggu untuk ditaklukkan kembali.`;
  wrap.innerHTML = list.slice(0, 20).map(m => `
    <div class="mistake-item">
      <div class="mistake-body">
        <span class="pill no">${escHtml(m.subtest)}</span>
        <span class="muted-sm" style="margin-left:6px;">${m.at ? new Date(m.at).toLocaleDateString("id-ID") : ""}</span>
        <p>${escHtml(m.prompt)}${m.prompt.length >= 175 ? "…" : ""}</p>
      </div>
      <div class="mistake-actions">
        <button class="btn primary sm mistake-practice-one" data-id="${escHtml(m.id)}" type="button">Ulangi</button>
        <button class="btn ghost sm mistake-remove" data-id="${escHtml(m.id)}" type="button">Hapus</button>
      </div>
    </div>`).join("");

  wrap.querySelectorAll(".mistake-practice-one").forEach(btn => btn.addEventListener("click", () => {
    startSpecificQuestionDrill([btn.dataset.id], code, `Ulangi Soal Salah ${code}`);
  }));
  wrap.querySelectorAll(".mistake-remove").forEach(btn => btn.addEventListener("click", () => {
    removeMistake(btn.dataset.id);
    renderSubhubSalah(code);
  }));
}

function openSubtestHub(code, initialTab = "materi") {
  const st = BANK.subtests.find(s => s.code === code);
  if (!st) return;
  hideAllViews();
  activeTab = "subhub";
  currentSubhubCode = code;
  subhubPkgFilter = "all";
  selectedTopic = "ALL";
  cheatsheetMode = "read";
  flashcardIndex = 0;
  flashcardRevealed = false;
  learningScene?.setVisible(false);
  $("#subtest-hub").hidden = false;
  $$(".nav-tab").forEach(btn => {
    const on = btn.dataset.tab === "home";
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-selected", String(on));
  });

  const best = bestScores()[code] ?? 0;
  $("#subhub-code").textContent = st.code;
  $("#subhub-name").textContent = st.name;
  $("#subhub-blurb").textContent = st.blurb;
  $("#subhub-score").textContent = bestScores()[code] != null ? `${best}% (UTBK ~${pctToUtbk(best, code)})` : "Belum diuji";
  $("#subhub-bar").style.width = `${best}%`;

  switchSubhubTab(initialTab);
  renderSubhubMateri(code);
  renderSubhubLatihan(st, SUBTEST_CACHE.get(code) || null);
  renderSubhubModul(code);
  renderSubhubSalah(code);

  // Lazy-load di background supaya hitung unseen akurat
  if (!SUBTEST_CACHE.has(code)) {
    loadSubtestQuestions(code).then(list => {
      if (currentSubhubCode === code && !$("#subtest-hub").hidden) {
        renderSubhubLatihan(st, list);
      }
    }).catch(() => {});
  }

  $("#subhub-tabs").onclick = (e) => {
    const btn = e.target.closest(".subhub-tab");
    if (!btn) return;
    SoundFX.click();
    switchSubhubTab(btn.dataset.subtab);
  };
  $("#subhub-mode-toggle").onclick = (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    quizMode = btn.dataset.mode;
    renderSubhubLatihan(st, SUBTEST_CACHE.get(code) || null);
  };
  $("#subhub-unseen-only").onchange = (e) => {
    unseenOnly = Boolean(e.target.checked);
    renderSubhubLatihan(st, SUBTEST_CACHE.get(code) || null);
  };
  $("#subhub-skip-diagram").onchange = (e) => {
    skipDiagram = Boolean(e.target.checked);
    renderSubhubLatihan(st, SUBTEST_CACHE.get(code) || null);
  };
  $("#subhub-start-quiz").onclick = () => startDrill(code, null, { unseenOnly, topic: selectedTopic, skipDiagram });
  $("#subhub-start-sprint").onclick = () => startSprint(code);
  $("#subhub-see-all-pkg").onclick = () => jumpToCatalogSubtest(code);
  $("#subhub-pkg-filters").onclick = (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    subhubPkgFilter = btn.dataset.mfilter;
    renderSubhubModul(code);
  };

  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ---------- Target PTN & Countdown H-UTBK ---------- */
function renderTargetPtn() {
  const { ptn, jurusan } = getTargetPtn();
  const prog = findTargetProgram(ptn, jurusan);
  const label = ptn || jurusan
    ? `Target: ${[jurusan, ptn].filter(Boolean).join(" — ")}${prog ? ` (~${prog.score})` : ""}`
    : "Target: Atur PTN & Jurusan Impianmu";
  $("#target-ptn-text").textContent = label;
  renderUtbkCountdown();
}

function renderUtbkCountdown() {
  const el = $("#utbk-countdown-text");
  if (!el) return;
  const targetStr = getUtbkDate();
  const [y, m, d] = targetStr.split("-").map(Number);
  const target = new Date(y, (m || 1) - 1, d || 1);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((target - today) / 86400000);
  if (diffDays > 0) el.textContent = `H-${diffDays} Menuju UTBK`;
  else if (diffDays === 0) el.textContent = "Hari-H UTBK! Semangat!";
  else el.textContent = `UTBK ${Math.abs(diffDays)} hari lalu`;
}

/* ---------- Smart Recommendation ---------- */
function getSmartRecommendation() {
  const best = bestScores();
  let target = BANK.subtests[0];
  let lowest = Infinity;
  for (const st of BANK.subtests) {
    const s = best[st.code] == null ? -1 : best[st.code];
    if (s < lowest) { lowest = s; target = st; }
  }
  const reason = lowest === -1
    ? `Yuk coba pemanasan 5 soal ${target.name} dulu — pembahasan tutor langsung keluar tiap nomor.`
    : `Skor terbaikmu di ${target.code} masih ${lowest}%. Latihan 5 soal lagi biar makin mantap!`;
  return { subtest: target, score: lowest, reason };
}

/* ---------- Render Tab 1: Beranda Belajar ---------- */
function renderDashboard() {
  updateTopStatsUI();
  renderTargetPtn();

  const { todayUnits, freezeRemaining, freezeProtectedYesterday } = computeStreak();
  const pctMission = Math.min(100, Math.round((todayUnits / DAILY_GOAL) * 100));
  $("#mission-status").textContent = `${todayUnits} / ${DAILY_GOAL} poin`;
  $("#mission-bar").style.width = `${pctMission}%`;
  const freezeBadge = $("#hero-freeze-badge");
  if (freezeBadge) {
    if (freezeProtectedYesterday) {
      freezeBadge.textContent = "🛡️ Dilindungi";
      freezeBadge.className = "pill ok";
    } else if (freezeRemaining > 0) {
      freezeBadge.textContent = `🧊 ${freezeRemaining} Freeze`;
      freezeBadge.className = "pill info";
    } else {
      freezeBadge.textContent = "🧊 0 Freeze";
      freezeBadge.className = "pill muted";
    }
  }
  if (todayUnits >= DAILY_GOAL) {
    $("#mission-title").textContent = "Target harian tercapai! Keren banget!";
  } else {
    $("#mission-title").textContent = todayUnits === 0 ? "Yuk mulai ritme belajarmu!" : `Tinggal ${DAILY_GOAL - todayUnits} poin lagi!`;
  }

  // Render 3 Misi Harian Berjenjang
  const qEval = evaluateDailyQuests(getQuestLog(), todayKey());
  const qBox = $("#daily-quests-list");
  if (qBox) {
    qBox.innerHTML = qEval.quests.map((q) => `
      <div class="quest-row ${q.done ? "done" : ""}">
        <span class="quest-row-left">${q.done ? "✅" : q.icon} <span>${escHtml(q.title)}</span></span>
        <span class="quest-prog">${q.current}/${q.target}</span>
      </div>`).join("");
  }
  const claimBtn = $("#claim-quests-btn");
  if (claimBtn) {
    claimBtn.hidden = !qEval.canClaim;
  }

  // Render Spaced Repetition (SRS) Review Banner
  renderSrsReviewBanner();

  // Highlight progress pada 3 langkah
  const attempts = getAttempts();
  const donePkgs = getDonePackages();
  $("#step-1-card").classList.toggle("done", todayUnits >= 5);
  $("#step-2-card").classList.toggle("done", Object.keys(donePkgs).length > 0);
  $("#step-3-card").classList.toggle("done", attempts.some(a => /tryout/i.test(a.mode || "")));

  // Lanjutkan Terakhir
  const last = getLastActivity();
  const contBtn = $("#continue-btn");
  if (last && last.type === "package" && FILE_BY_ID.has(last.fileId)) {
    const f = FILE_BY_ID.get(last.fileId);
    $("#continue-badge").textContent = f.subtest;
    $("#continue-title").textContent = f.title;
    contBtn.textContent = "Lanjutkan";
    contBtn.onclick = () => openViewer(f);
  } else if (last && last.type === "quiz") {
    $("#continue-badge").textContent = last.subtest || "Kuis";
    $("#continue-title").textContent = last.title || "Latihan Kuis";
    contBtn.textContent = "Ulangi";
    contBtn.onclick = () => last.subtest && last.subtest !== "TRYOUT" ? startDrill(last.subtest, 5) : startTryout();
  } else {
    $("#continue-badge").textContent = "Baru";
    $("#continue-title").textContent = "Belum ada sesi terakhir";
    contBtn.textContent = "Pilih Modul";
    contBtn.onclick = () => switchTab("catalog");
  }

  // Rekomendasi Pintar (Langkah 1)
  const rec = getSmartRecommendation();
  $("#rec-badge").textContent = rec.score === -1 ? "Pemanasan" : `Skor ${rec.score}%`;
  $("#rec-title").textContent = `Pemanasan 5 Soal ${rec.subtest.code}`;
  $("#rec-desc").textContent = rec.reason;
  $("#rec-start-quiz").onclick = () => { quizMode = "study"; startDrill(rec.subtest.code, 5); };
  $("#rec-open-pkg").onclick = () => jumpToCatalogSubtest(rec.subtest.code);

  // 7 Subtes Cards ala Ruangbelajar
  const best = bestScores();
  const strip = $("#home-subtest-strip");
  strip.innerHTML = BANK.subtests.map(st => {
    const score = best[st.code] ?? 0;
    const pkgCnt = CATALOG?.counts?.[st.code] || 0;
    const icon = SUBTEST_ICONS[st.code] || SUBTEST_ICONS.PU;
    return `<button class="sub-rg-card" data-code="${st.code}" style="--c:${st.color}" type="button">
      <div class="sub-rg-top">
        <span class="sub-icon-box" aria-hidden="true">${icon}</span>
        <span class="pill ${score >= 70 ? "ok" : "teal"}">${best[st.code] != null ? `Skor ${score}%` : st.code}</span>
      </div>
      <h3>${escHtml(st.name)}</h3>
      <p class="sub-blurb">${escHtml(st.blurb)}</p>
      <div class="bar thin"><div class="bar-fill" style="width:${score}%"></div></div>
      <div class="sub-rg-foot">
        <span>${st.questionCount} soal kuis • ${pkgCnt} modul</span>
        <strong>Belajar &rarr;</strong>
      </div>
    </button>`;
  }).join("");

  strip.querySelectorAll(".sub-rg-card").forEach(card => {
    card.addEventListener("click", () => openSubtestHub(card.dataset.code));
  });
  initCard3DTilt(strip);
  if (typeof window.__refreshSceneLabels === "function") window.__refreshSceneLabels();
}

function initCard3DTilt(container) {
  if (!container || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
  container.querySelectorAll(".sub-rg-card").forEach(card => {
    card.addEventListener("pointermove", (e) => {
      const rect = card.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      const px = (e.clientX - rect.left) / rect.width;
      const py = (e.clientY - rect.top) / rect.height;
      const ry = ((px - 0.5) * 10).toFixed(2);
      const rx = ((0.5 - py) * 8).toFixed(2);
      card.style.setProperty("--rx", `${rx}deg`);
      card.style.setProperty("--ry", `${ry}deg`);
      card.style.setProperty("--mx", `${(px * 100).toFixed(1)}%`);
      card.style.setProperty("--my", `${(py * 100).toFixed(1)}%`);
    });
    card.addEventListener("pointerleave", () => {
      card.style.setProperty("--rx", "0deg");
      card.style.setProperty("--ry", "0deg");
    });
  });
}

function jumpToCatalogSubtest(code) {
  catalogState.subtest = code;
  catalogState.folder = "ALL";
  catalogState.filter = "soal";
  catalogState.limit = 24;
  switchTab("catalog");
}

/* ---------- Render Tab 1B: Kelas Dasar Pemula Terstruktur ---------- */
function getFilteredBasicsVocab(track) {
  const known = getKnownVocab();
  const srs = basicsState.vocabSrsDue ? getSrsMap() : null;
  const nowMs = Date.now();
  const q = basicsState.vocabQuery.trim().toLowerCase();
  const alpha = basicsState.vocabAlpha || "ALL";
  const lvl = basicsState.vocabLevel || "ALL";
  const isLevelTrack = track.id === "pu" || track.id === "math";
  return (track?.vocab || []).filter(v => {
    if (basicsState.vocabCat !== "ALL" && v.category !== basicsState.vocabCat) return false;
    if (!isLevelTrack && alpha !== "ALL" && !String(v.term || "").toUpperCase().startsWith(alpha)) return false;
    if (isLevelTrack && lvl !== "ALL" && v.level !== lvl) return false;
    if (basicsState.vocabUnmastered && known[v.id]) return false;
    if (basicsState.vocabSrsDue) {
      const entry = srs?.[v.id];
      if (!entry || (Number(entry.dueAt) || 0) > nowMs) return false;
    }
    if (q) {
      const hay = `${v.term} ${v.pos} ${v.level || ""} ${v.meaning} ${v.example} ${v.translation} ${v.category}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });
}

function renderBasicsTab() {
  const track = TRACK_BY_ID[basicsState.trackId] || BEGINNER_TRACKS[0];
  if (track.vocabFile && !VOCAB_LOADED.has(track.id)) {
    ensureTrackVocab(track);
  }
  const doneMap = getDoneLessons();
  const knownMap = getKnownVocab();

  // 1. 3 Track Selector Cards
  const tracksWrap = $("#basics-track-cards");
  tracksWrap.innerHTML = BEGINNER_TRACKS.map(tr => {
    const doneCnt = tr.lessons.filter(l => doneMap[l.id]).length;
    const knownCnt = tr.vocab.filter(v => knownMap[v.id]).length;
    const vocabTotal = VOCAB_LOADED.has(tr.id) || !tr.vocabCountHint ? tr.vocab.length : tr.vocabCountHint;
    const lessonQCount = tr.lessons.reduce((s, l) => s + l.quiz.length, 0);
    const on = tr.id === track.id;
    return `<button class="basics-track-card ${on ? "active" : ""}" data-track="${tr.id}" style="--c:${tr.accent}" type="button">
      <div class="row-between">
        <span class="pill ${on ? "teal" : "muted"}">${tr.code} • ${tr.lessons.length} BAB</span>
        <span class="pill ok">${doneCnt}/${tr.lessons.length} selesai</span>
      </div>
      <h3>${escHtml(tr.title)}</h3>
      <p>${vocabTotal.toLocaleString("id-ID")} kartu hafalan (${knownCnt} hafal) • ${lessonQCount} soal bab</p>
    </button>`;
  }).join("");
  tracksWrap.querySelectorAll(".basics-track-card").forEach(btn => {
    btn.addEventListener("click", () => {
      SoundFX.click();
      basicsState.trackId = btn.dataset.track;
      basicsState.lessonIdx = 0;
      basicsState.vocabCat = "ALL";
      basicsState.vocabAlpha = "ALL";
      basicsState.vocabLevel = "ALL";
      basicsState.vocabQuery = "";
      basicsState.vocabMode = isDuoTrack(btn.dataset.track) ? "duo" : "list";
      basicsState.duoRoundIdx = 0;
      basicsState.vocabPage = 1;
      basicsState.vfcIdx = 0;
      basicsState.vfcRevealed = false;
      duoSession = null;
      $("#basics-vocab-search").value = "";
      renderBasicsTab();
    });
  });

  // 2. Hero Jalur Aktif & Progress
  const doneCnt = track.lessons.filter(l => doneMap[l.id]).length;
  const knownCnt = track.vocab.filter(v => knownMap[v.id]).length;
  const displayVocabTotal = VOCAB_LOADED.has(track.id) || !track.vocabCountHint ? track.vocab.length : track.vocabCountHint;
  const pct = Math.round(((doneCnt / Math.max(1, track.lessons.length)) * 0.65 + (knownCnt / Math.max(1, displayVocabTotal)) * 0.35) * 100);
  $("#basics-hero-code").textContent = `${track.code} • KURIKULUM LENGKAP ${track.lessons.length} BAB`;
  $("#basics-hero-title").textContent = track.title;
  $("#basics-hero-sub").textContent = track.subtitle;
  $("#basics-progress-text").textContent = `${pct}% (${doneCnt}/${track.lessons.length} bab • ${knownCnt}/${displayVocabTotal.toLocaleString("id-ID")} hafal)`;
  $("#basics-progress-bar").style.width = `${pct}%`;

  // 3. Sub-Tabs
  const mTabLbl = $("#basics-materi-tab-label");
  if (mTabLbl) mTabLbl.textContent = `Peta Materi (${track.lessons.length} Bab)`;
  $("#basics-vocab-tab-label").textContent = `${track.vocabLabel} (${displayVocabTotal.toLocaleString("id-ID")})`;
  $$("#basics-subtabs .subhub-tab").forEach(btn => {
    const on = btn.dataset.bsub === basicsState.subtab;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-selected", String(on));
  });
  ["materi", "vocab", "quiz"].forEach(name => {
    const p = $(`#basics-panel-${name}`);
    if (p) p.hidden = name !== basicsState.subtab;
  });

  if (basicsState.subtab === "materi") renderBasicsMateri(track);
  else if (basicsState.subtab === "vocab") renderBasicsVocab(track);
  else renderBasicsQuizPanel(track);
}

function renderBasicsMateri(track) {
  const doneMap = getDoneLessons();
  basicsState.lessonIdx = Math.max(0, Math.min(basicsState.lessonIdx, track.lessons.length - 1));
  const lesson = track.lessons[basicsState.lessonIdx];

  const grid = $("#basics-lessons-grid");
  grid.innerHTML = track.lessons.map((l, i) => {
    const isDone = Boolean(doneMap[l.id]);
    const isAct = i === basicsState.lessonIdx;
    return `<button class="roadmap-card ${isAct ? "active" : ""} ${isDone ? "done" : ""}" data-lidx="${i}" type="button">
      <div class="row-between">
        <span class="pill ${isDone ? "ok" : isAct ? "teal" : "muted"}">Bab ${l.level}</span>
        <span class="muted-sm">${isDone ? "Selesai ✓" : escHtml(l.duration)}</span>
      </div>
      <strong>${escHtml(l.title)}</strong>
      <p>${escHtml(l.summary)}</p>
    </button>`;
  }).join("");
  grid.querySelectorAll(".roadmap-card").forEach(b => {
    b.addEventListener("click", () => {
      SoundFX.click();
      basicsState.lessonIdx = Number(b.dataset.lidx);
      renderBasicsMateri(track);
      $("#basics-lesson-reader")?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    });
  });

  // Render Lesson Reader
  const isDone = Boolean(doneMap[lesson.id]);
  $("#bl-level").textContent = `Bab ${lesson.level} dari ${track.lessons.length}`;
  $("#bl-duration").textContent = lesson.duration;
  $("#bl-done-badge").hidden = !isDone;
  $("#bl-title").textContent = lesson.title;
  $("#bl-explanation").innerHTML = fmtRichText(lesson.explanation);

  const rulesEl = $("#bl-rules");
  rulesEl.innerHTML = lesson.rules.map(r => `<li>${fmtRichText(r)}</li>`).join("");

  const compWrap = $("#bl-comp-wrap");
  const compEl = $("#bl-comparisons");
  if (lesson.comparisons?.length) {
    compWrap.hidden = false;
    compEl.innerHTML = lesson.comparisons.map(c => `
      <div class="comp-row">
        <div class="comp-wrong">❌ <strong>Salah:</strong> ${fmtRichText(c.wrong)}</div>
        <div class="comp-right">✅ <strong>Benar:</strong> ${fmtRichText(c.right)}</div>
        <div class="comp-note">${fmtRichText(c.note)}</div>
      </div>`).join("");
  } else {
    compWrap.hidden = true;
  }

  $("#bl-tip").innerHTML = fmtRichText(lesson.memoryTip || "");

  // Tautan PDF Catatan Drive Asli per Bab
  const driveWrap = $("#bl-drive-refs");
  if (driveWrap) {
    if (Array.isArray(lesson.driveRefs) && lesson.driveRefs.length > 0) {
      driveWrap.hidden = false;
      driveWrap.innerHTML = `<span class="kicker">CATATAN PDF DRIVE TERKAIT:</span>` +
        lesson.driveRefs.map(r => `<button class="btn outline sm bl-open-drive" data-fid="${escHtml(r.id)}" data-ftitle="${escHtml(r.title)}" type="button">📄 ${escHtml(r.title)}</button>`).join("");
      driveWrap.querySelectorAll(".bl-open-drive").forEach(btn => {
        btn.addEventListener("click", () => {
          const existing = FILE_BY_ID.get(btn.dataset.fid);
          openViewer(existing || { id: btn.dataset.fid, title: btn.dataset.ftitle, subtest: track.code, type: "PDF", category: "Catatan Materi" });
        });
      });
    } else {
      driveWrap.hidden = true;
    }
  }

  renderMath($("#basics-lesson-reader"));

  const markBtn = $("#bl-mark-done");
  markBtn.textContent = isDone ? "Bab Sudah Selesai ✓" : "Tandai Bab Selesai (+25 XP)";
  markBtn.disabled = isDone;
  markBtn.onclick = () => {
    const prevDaily = computeStreak().todayUnits;
    const isNew = markLessonDone(lesson.id);
    if (isNew) {
      addXp(25);
      addDailyProgress(2);
      SoundFX.correct(2);
      if (prevDaily < DAILY_GOAL && computeStreak().todayUnits >= DAILY_GOAL) launchConfetti();
    }
    renderBasicsTab();
  };

  const launchLessonQuiz = () => {
    quizMode = "study";
    startQuiz({
      mode: `Kuis Bab ${lesson.level} ${track.title}`,
      title: `Kuis Bab ${lesson.level} • ${track.code}`,
      questions: shuffle(lesson.quiz),
      minutesPerQuestion: 1.5,
      key: `BASICS-${track.id}`,
      lessonId: lesson.id,
      isBeginnerQuiz: true,
      beginnerTrackId: track.id,
      studyMode: true,
    });
  };
  $("#bl-start-quiz").onclick = launchLessonQuiz;
  $("#bl-start-quiz-top").onclick = launchLessonQuiz;
  $("#bl-start-quiz").textContent = `Kerjakan Kuis Bab Ini (${lesson.quiz.length} Soal)`;
  $("#bl-start-quiz-top").textContent = `Kuis Bab Ini (${lesson.quiz.length} Soal)`;

  $("#bl-prev-lesson").disabled = basicsState.lessonIdx === 0;
  $("#bl-next-lesson").disabled = basicsState.lessonIdx >= track.lessons.length - 1;
  $("#bl-prev-lesson").onclick = () => { if (basicsState.lessonIdx > 0) { basicsState.lessonIdx--; renderBasicsMateri(track); } };
  $("#bl-next-lesson").onclick = () => { if (basicsState.lessonIdx < track.lessons.length - 1) { basicsState.lessonIdx++; renderBasicsMateri(track); } };
}

function renderBasicsVocab(track) {
  const knownMap = getKnownVocab();
  const categories = [...new Set(track.vocab.map(v => v.category))];
  const catsWrap = $("#basics-vocab-cats");
  catsWrap.innerHTML = `<button class="chip ${basicsState.vocabCat === "ALL" ? "selected" : ""}" data-vcat="ALL" type="button">Semua (${track.vocab.length.toLocaleString("id-ID")})</button>` +
    categories.map(cat => {
      const cnt = track.vocab.filter(v => v.category === cat).length;
      return `<button class="chip ${basicsState.vocabCat === cat ? "selected" : ""}" data-vcat="${escHtml(cat)}" type="button">${escHtml(cat)} (${cnt.toLocaleString("id-ID")})</button>`;
    }).join("");
  catsWrap.querySelectorAll(".chip").forEach(btn => {
    btn.addEventListener("click", () => {
      basicsState.vocabCat = btn.dataset.vcat;
      basicsState.vocabPage = 1;
      basicsState.duoRoundIdx = 0;
      basicsState.vfcIdx = 0;
      basicsState.vfcRevealed = false;
      duoSession = null;
      renderBasicsVocab(track);
    });
  });

  // Bar Filter Sekunder: Abjad A-Z (Inggris & B. Indo) atau Level Pemula->SNBT (PU & Matematika)
  const alphaWrap = $("#basics-vocab-alpha");
  if (alphaWrap) {
    if (track.id === "pu" || track.id === "math") {
      const levels = ["ALL", "Pemula", "Menengah", "SNBT"];
      alphaWrap.hidden = false;
      alphaWrap.innerHTML = levels.map(lv => {
        const cnt = lv === "ALL" ? track.vocab.length : track.vocab.filter(v => v.level === lv).length;
        const label = lv === "ALL" ? `Semua Level (${cnt})` : `${lv} (${cnt})`;
        return `<button class="chip ${basicsState.vocabLevel === lv ? "selected" : ""}" data-vlvl="${lv}" type="button">${label}</button>`;
      }).join("");
      alphaWrap.querySelectorAll(".chip").forEach(btn => {
        btn.addEventListener("click", () => {
          basicsState.vocabLevel = btn.dataset.vlvl;
          basicsState.vocabPage = 1;
          basicsState.vfcIdx = 0;
          basicsState.vfcRevealed = false;
          renderBasicsVocab(track);
        });
      });
    } else if (track.vocab.length > 100) {
      alphaWrap.hidden = false;
      const letters = ["ALL", ..."ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("")];
      alphaWrap.innerHTML = letters.map(ch =>
        `<button class="chip ${basicsState.vocabAlpha === ch ? "selected" : ""}" data-alpha="${ch}" type="button">${ch === "ALL" ? "A–Z" : ch}</button>`
      ).join("");
      alphaWrap.querySelectorAll(".chip").forEach(btn => {
        btn.addEventListener("click", () => {
          basicsState.vocabAlpha = btn.dataset.alpha;
          basicsState.vocabPage = 1;
          basicsState.duoRoundIdx = 0;
          basicsState.vfcIdx = 0;
          basicsState.vfcRevealed = false;
          duoSession = null;
          renderBasicsVocab(track);
        });
      });
    } else {
      alphaWrap.hidden = true;
    }
  }

  const duoEnabled = isDuoTrack(track.id);
  const duoModeBtn = $("#basics-mode-duo-btn");
  if (duoModeBtn) duoModeBtn.hidden = !duoEnabled;
  if (!duoEnabled && basicsState.vocabMode === "duo") {
    basicsState.vocabMode = "list";
  }

  $("#basics-vocab-heading").textContent = `${track.vocabLabel} — ${track.title}`;
  $("#basics-vocab-unmastered").checked = basicsState.vocabUnmastered;
  const srsDueCb = $("#basics-vocab-srs-due");
  if (srsDueCb) srsDueCb.checked = basicsState.vocabSrsDue;
  const flipWrap = $("#basics-vocab-flip-wrap");
  const flipCb = $("#basics-vocab-flip-mode");
  if (flipWrap) flipWrap.hidden = !(duoEnabled && basicsState.vocabMode === "list");
  if (flipCb) flipCb.checked = Boolean(basicsState.vocabFlipCards);
  const startDuoPageBtn = $("#basics-start-duo-page-btn");
  if (startDuoPageBtn) startDuoPageBtn.hidden = !(duoEnabled && basicsState.vocabMode === "list");
  $$("#basics-vocab-mode .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.vmode === basicsState.vocabMode));

  const filtered = getFilteredBasicsVocab(track);
  const knownTotal = track.vocab.filter(v => knownMap[v.id]).length;
  const loadingNote = track.vocabFile && !VOCAB_LOADED.has(track.id)
    ? ` (memuat ${(track.vocabCountHint || 0).toLocaleString("id-ID")}+ kartu hafalan…)`
    : "";
  $("#basics-vocab-meta").textContent = `Menampilkan ${filtered.length.toLocaleString("id-ID")} dari ${track.vocab.length.toLocaleString("id-ID")} kartu • ${knownTotal.toLocaleString("id-ID")} sudah hafal${loadingNote}`;

  const gridEl = $("#basics-vocab-grid");
  const pagerEl = $("#basics-vocab-pager");
  const vfcStage = $("#basics-vfc-stage");
  const duoStage = $("#basics-duo-stage");

  if (basicsState.vocabMode === "duo" && duoEnabled) {
    gridEl.hidden = true;
    if (pagerEl) pagerEl.hidden = true;
    vfcStage.hidden = true;
    if (duoStage) duoStage.hidden = false;
    renderBasicsDuoStage(track, filtered);
  } else if (basicsState.vocabMode === "flashcard") {
    gridEl.hidden = true;
    if (pagerEl) pagerEl.hidden = true;
    if (duoStage) duoStage.hidden = true;
    vfcStage.hidden = false;
    renderBasicsVocabFlashcard(track, filtered);
  } else {
    gridEl.hidden = false;
    vfcStage.hidden = true;
    if (duoStage) duoStage.hidden = true;
    if (!filtered.length) {
      gridEl.innerHTML = `<p class="empty-state">Tidak ada kata yang cocok dengan pencarian/filter saat ini.</p>`;
      if (pagerEl) pagerEl.hidden = true;
      if (startDuoPageBtn) startDuoPageBtn.hidden = true;
    } else {
      const totalPages = Math.max(1, Math.ceil(filtered.length / VOCAB_PAGE_SIZE));
      basicsState.vocabPage = Math.max(1, Math.min(basicsState.vocabPage, totalPages));
      const start = (basicsState.vocabPage - 1) * VOCAB_PAGE_SIZE;
      const pageItems = filtered.slice(start, start + VOCAB_PAGE_SIZE);
      const useFlip3D = duoEnabled && basicsState.vocabFlipCards;

      if (useFlip3D) {
        gridEl.innerHTML = pageItems.map(v => {
          const isKnown = Boolean(knownMap[v.id]);
          const tipText = track.id === "en" ? fmtRichText(v.translation) : `💡 ${fmtRichText(v.translation)}`;
          const speechText = primaryTermText(v.term);
          return `<article class="vocab-card vocab-flip-card ${isKnown ? "known" : ""}" data-vid="${escHtml(v.id)}" tabindex="0" role="button" aria-label="Kartu ${escHtml(v.term)}. Ketuk untuk membalik">
            <div class="vocab-flip-inner">
              <div class="vocab-flip-face front">
                <div class="vocab-term-row">
                  <div class="row-gap" style="gap:5px;flex-wrap:wrap;">
                    <span class="pill teal">${escHtml(v.category)}</span>
                    ${v.level ? `<span class="pill info">${escHtml(v.level)}</span>` : ""}
                  </div>
                  <button class="btn ghost sm vocab-speak-btn" data-text="${escHtml(speechText)}" type="button" title="Dengar pelafalan">🔊</button>
                </div>
                <div>
                  <div class="vocab-flip-hero">${fmtRichText(v.term)}</div>
                  <span class="pill muted">${escHtml(v.pos)}</span>
                </div>
                <div class="vocab-foot">
                  <span class="vocab-flip-cue">↻ Ketuk untuk lihat arti</span>
                  <button class="btn ${isKnown ? "outline" : "primary"} sm vocab-known-btn" data-vid="${escHtml(v.id)}" type="button">${isKnown ? "Hafal ✓" : "Hafal"}</button>
                </div>
              </div>
              <div class="vocab-flip-face back">
                <div class="vocab-term-row">
                  <strong class="vocab-meaning">${fmtRichText(v.meaning)}</strong>
                  <button class="btn ghost sm vocab-speak-btn" data-text="${escHtml(v.example)}" type="button" title="Dengar contoh kalimat">🔊</button>
                </div>
                <p class="vocab-example"><em>"${highlightTermInExample(v.example, v.term)}"</em></p>
                <p class="vocab-trans">${tipText}</p>
                <div class="vocab-foot">
                  <span class="vocab-flip-cue">↻ Balik</span>
                  <button class="btn ${isKnown ? "outline" : "primary"} sm vocab-known-btn" data-vid="${escHtml(v.id)}" type="button">${isKnown ? "Hafal ✓" : "Tandai Hafal"}</button>
                </div>
              </div>
            </div>
          </article>`;
        }).join("");
      } else {
        gridEl.innerHTML = pageItems.map(v => {
          const isKnown = Boolean(knownMap[v.id]);
          const tipText = track.id === "en" ? fmtRichText(v.translation) : `💡 ${fmtRichText(v.translation)}`;
          return `<article class="vocab-card ${isKnown ? "known" : ""}">
            <div class="vocab-term-row">
              <div>
                <span class="vocab-term">${fmtRichText(v.term)}</span>
                <span class="pill muted" style="margin-left:5px;">${escHtml(v.pos)}</span>
                ${v.level ? `<span class="pill info" style="margin-left:4px;">${escHtml(v.level)}</span>` : ""}
              </div>
              ${duoEnabled ? `<button class="btn ghost sm vocab-speak-btn" data-text="${escHtml(primaryTermText(v.term))}" type="button" title="Dengar pelafalan">🔊</button>` : ""}
            </div>
            <p class="vocab-meaning">${fmtRichText(v.meaning)}</p>
            <p class="vocab-example"><em>"${fmtRichText(v.example)}"</em></p>
            <p class="vocab-trans">${tipText}</p>
            <div class="vocab-foot">
              <span class="pill teal">${escHtml(v.category)}</span>
              <button class="btn ${isKnown ? "outline" : "primary"} sm vocab-known-btn" data-vid="${escHtml(v.id)}" type="button">${isKnown ? "Hafal ✓" : "Tandai Hafal"}</button>
            </div>
          </article>`;
        }).join("");
      }
      renderMath(gridEl);

      if (useFlip3D) {
        gridEl.querySelectorAll(".vocab-flip-card").forEach(card => {
          const toggleFlip = () => {
            card.classList.toggle("is-flipped");
            SoundFX.click();
          };
          card.addEventListener("click", (e) => {
            if (e.target.closest("button")) return;
            toggleFlip();
          });
          card.addEventListener("keydown", (e) => {
            if (e.target.closest("button")) return;
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              toggleFlip();
            }
          });
        });
      }

      gridEl.querySelectorAll(".vocab-speak-btn").forEach(btn => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          speakText(btn.dataset.text, track.speechLang);
        });
      });
      gridEl.querySelectorAll(".vocab-known-btn").forEach(btn => {
        btn.addEventListener("click", (e) => {
          e.stopPropagation();
          const vid = btn.dataset.vid;
          const on = toggleVocabKnown(vid);
          recordSrsCard(vid, on);
          if (on) {
            bumpDailyQuest("vocab", 1);
            SoundFX.correct(1);
          } else {
            SoundFX.click();
          }
          if (useFlip3D) {
            const card = btn.closest(".vocab-flip-card");
            if (card) {
              card.classList.toggle("known", on);
              card.classList.remove("pop-known");
              void card.offsetWidth;
              if (on) card.classList.add("pop-known");
              card.querySelectorAll(".vocab-known-btn").forEach((b, idx) => {
                b.className = `btn ${on ? "outline" : "primary"} sm vocab-known-btn`;
                b.textContent = on ? "Hafal ✓" : (idx === 0 ? "Hafal" : "Tandai Hafal");
              });
            }
            const nextKnownTotal = track.vocab.filter(v => getKnownVocab()[v.id]).length;
            $("#basics-vocab-meta").textContent = `Menampilkan ${filtered.length.toLocaleString("id-ID")} dari ${track.vocab.length.toLocaleString("id-ID")} kartu • ${nextKnownTotal.toLocaleString("id-ID")} sudah hafal`;
          } else {
            renderBasicsTab();
          }
        });
      });

      if (startDuoPageBtn) {
        startDuoPageBtn.onclick = () => {
          SoundFX.click();
          basicsState.duoRoundIdx = Math.floor(start / DUO_ROUND_SIZE);
          basicsState.vocabMode = "duo";
          duoSession = null;
          renderBasicsVocab(track);
        };
      }

      if (pagerEl) {
        pagerEl.hidden = totalPages <= 1;
        $("#vocab-page-info").textContent = `Halaman ${basicsState.vocabPage} dari ${totalPages} (${start + 1}–${start + pageItems.length} dari ${filtered.length.toLocaleString("id-ID")})`;
        const prevBtn = $("#vocab-prev-page");
        const nextBtn = $("#vocab-next-page");
        prevBtn.disabled = basicsState.vocabPage <= 1;
        nextBtn.disabled = basicsState.vocabPage >= totalPages;
        prevBtn.onclick = () => { if (basicsState.vocabPage > 1) { basicsState.vocabPage--; renderBasicsVocab(track); gridEl.scrollIntoView({ behavior: "smooth", block: "start" }); } };
        nextBtn.onclick = () => { if (basicsState.vocabPage < totalPages) { basicsState.vocabPage++; renderBasicsVocab(track); gridEl.scrollIntoView({ behavior: "smooth", block: "start" }); } };
      }
    }
  }

  $("#basics-vocab-quiz-btn").onclick = () => startBasicsVocabQuiz(track, basicsState.vocabCat, 10, false);
}

/* ---------- Mode Belajar Interaktif Ala Duolingo (Inggris & B. Indo) ---------- */
function highlightTermInExample(example, term) {
  const safeEx = fmtRichText(example || "");
  const clean = primaryTermText(term);
  if (!clean || clean.length < 2 || clean.includes("...") || clean.includes(",")) return safeEx;
  const escaped = clean.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  try {
    return safeEx.replace(new RegExp(`(?<![A-Za-zÀ-ÿ])(${escaped})(?![A-Za-zÀ-ÿ])`, "i"), "<mark>$1</mark>");
  } catch {
    return safeEx;
  }
}

function renderDuoMascotSvg(mood = "idle") {
  const eyes = mood === "happy"
    ? `<path d="M11 16c1.2-2.2 3.8-2.2 5 0" stroke="#0f172a" stroke-width="2.4" stroke-linecap="round" fill="none"/><path d="M22 16c1.2-2.2 3.8-2.2 5 0" stroke="#0f172a" stroke-width="2.4" stroke-linecap="round" fill="none"/>`
    : mood === "oops"
    ? `<circle cx="13.5" cy="15.5" r="2.7" fill="#0f172a"/><circle cx="24.5" cy="15.5" r="2.7" fill="#0f172a"/><circle cx="14.3" cy="14.6" r="0.9" fill="#fff"/><circle cx="25.3" cy="14.6" r="0.9" fill="#fff"/>`
    : `<circle cx="13.5" cy="15.5" r="2.5" fill="#0f172a"/><circle cx="24.5" cy="15.5" r="2.5" fill="#0f172a"/><circle cx="14.4" cy="14.6" r="0.95" fill="#fff"/><circle cx="25.4" cy="14.6" r="0.95" fill="#fff"/>`;
  const beak = mood === "oops"
    ? `<path d="M17 22.5c1.2-1 2.8-1 4 0" stroke="#fbbf24" stroke-width="2.4" stroke-linecap="round" fill="none"/>`
    : `<path d="M16.5 20.5 L19 24.5 L21.5 20.5 Z" fill="#ffc800"/>`;
  return `<svg viewBox="0 0 38 38" aria-hidden="true">
    <path d="M9 11 L13 6 L16 10 M29 11 L25 6 L22 10" stroke="#ffffff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none" opacity="0.88"/>
    <circle cx="13.5" cy="15.5" r="6" fill="#ffffff"/>
    <circle cx="24.5" cy="15.5" r="6" fill="#ffffff"/>
    ${eyes}
    ${beak}
    <path d="M12 28.5c2.2 1.8 11.8 1.8 14 0" stroke="#ffffff" stroke-width="2" stroke-linecap="round" fill="none" opacity="0.55"/>
  </svg>`;
}

function spawnDuoXpFloat(text) {
  const host = $("#duo-xp-fx");
  if (!host) return;
  const el = document.createElement("span");
  el.className = "duo-float-xp";
  el.textContent = text;
  host.appendChild(el);
  setTimeout(() => el.remove(), 860);
}

function createDuoSession(track, filtered, roundIdx) {
  const slice = getDuoRoundSlice(filtered, roundIdx, DUO_ROUND_SIZE);
  const queue = buildDuoSessionQueue(slice.items, track.vocab, track.id);
  const filterSig = [
    track.id,
    basicsState.vocabCat,
    basicsState.vocabAlpha,
    basicsState.vocabQuery,
    basicsState.vocabUnmastered ? 1 : 0,
    basicsState.vocabSrsDue ? 1 : 0,
    filtered.length,
  ].join("|");
  return {
    trackId: track.id,
    filterSig,
    roundIdx: slice.roundIdx,
    totalRounds: slice.totalRounds,
    startIdx: slice.startIdx,
    endIdx: slice.endIdx,
    roundItems: slice.items,
    queue,
    stepIdx: 0,
    answered: false,
    isCorrect: false,
    chosenLabel: "",
    flipped: false,
    combo: 0,
    maxCombo: 0,
    hearts: DUO_MAX_HEARTS,
    xpEarned: 0,
    correctCount: 0,
    totalGraded: 0,
    matchLeft: null,
    matchRight: null,
    matchedIds: new Set(),
    wrongIds: new Set(),
    complete: false,
    bonusAwarded: false,
  };
}

function renderBasicsDuoStage(track, filtered) {
  const host = $("#duo-card-host");
  const fbEl = $("#duo-feedback");
  const selEl = $("#duo-round-select");
  const prevBtn = $("#duo-prev-round");
  const nextBtn = $("#duo-next-round");
  const jumpBtn = $("#duo-jump-unmastered");
  const masteredPill = $("#duo-round-mastered");
  if (!host) return;

  if (!filtered.length) {
    duoSession = null;
    if (selEl) selEl.innerHTML = `<option value="0">0 kata cocok</option>`;
    if (prevBtn) prevBtn.disabled = true;
    if (nextBtn) nextBtn.disabled = true;
    if (masteredPill) masteredPill.textContent = "0 / 0 hafal";
    if (fbEl) fbEl.hidden = true;
    host.innerHTML = `<div class="duo-card-shell"><p class="empty-state">Tidak ada kata di filter ini. Coba ganti kategori, huruf A–Z, atau matikan filter "Belum hafal saja".</p></div>`;
    return;
  }

  const filterSig = [
    track.id,
    basicsState.vocabCat,
    basicsState.vocabAlpha,
    basicsState.vocabQuery,
    basicsState.vocabUnmastered ? 1 : 0,
    basicsState.vocabSrsDue ? 1 : 0,
    filtered.length,
  ].join("|");

  if (!duoSession || duoSession.filterSig !== filterSig || duoSession.roundIdx !== basicsState.duoRoundIdx) {
    duoSession = createDuoSession(track, filtered, basicsState.duoRoundIdx);
    basicsState.duoRoundIdx = duoSession.roundIdx;
  }

  const s = duoSession;
  const knownMap = getKnownVocab();
  const roundMastered = s.roundItems.filter(it => knownMap[it.id]).length;
  if (masteredPill) masteredPill.textContent = `${roundMastered} / ${s.roundItems.length} hafal`;

  // Render Round Picker Options (seluruh 300 ronde EN / 137 ronde ID)
  if (selEl) {
    const opts = [];
    for (let r = 0; r < s.totalRounds; r++) {
      const a = r * DUO_ROUND_SIZE + 1;
      const b = Math.min(filtered.length, (r + 1) * DUO_ROUND_SIZE);
      let doneInRound = 0;
      for (let i = a - 1; i < b; i++) {
        if (knownMap[filtered[i]?.id]) doneInRound++;
      }
      const mark = doneInRound === (b - a + 1) ? "✓ " : "";
      opts.push(`<option value="${r}" ${r === s.roundIdx ? "selected" : ""}>${mark}Ronde ${r + 1} / ${s.totalRounds} • Kata ${a}–${b}</option>`);
    }
    selEl.innerHTML = opts.join("");
    selEl.onchange = () => {
      SoundFX.click();
      basicsState.duoRoundIdx = Number(selEl.value) || 0;
      duoSession = null;
      renderBasicsDuoStage(track, filtered);
    };
  }
  if (prevBtn) {
    prevBtn.disabled = s.roundIdx <= 0;
    prevBtn.onclick = () => {
      if (s.roundIdx <= 0) return;
      SoundFX.click();
      basicsState.duoRoundIdx = s.roundIdx - 1;
      duoSession = null;
      renderBasicsDuoStage(track, filtered);
    };
  }
  if (nextBtn) {
    nextBtn.disabled = s.roundIdx >= s.totalRounds - 1;
    nextBtn.onclick = () => {
      if (s.roundIdx >= s.totalRounds - 1) return;
      SoundFX.click();
      basicsState.duoRoundIdx = s.roundIdx + 1;
      duoSession = null;
      renderBasicsDuoStage(track, filtered);
    };
  }
  if (jumpBtn) {
    jumpBtn.onclick = () => {
      SoundFX.click();
      basicsState.duoRoundIdx = findNextUnmasteredRound(filtered, getKnownVocab(), DUO_ROUND_SIZE);
      duoSession = null;
      renderBasicsDuoStage(track, filtered);
    };
  }

  renderDuoCurrentStep(track, filtered);
}

function updateDuoHud(s) {
  const total = Math.max(1, s.queue.length);
  const doneSteps = s.complete ? total : Math.min(total, s.stepIdx + (s.answered ? 1 : 0));
  const pct = Math.round((doneSteps / total) * 100);
  const fill = $("#duo-progress-fill");
  const bar = $("#duo-progress-bar");
  const counter = $("#duo-step-counter");
  const comboEl = $("#duo-combo-badge");
  const xpEl = $("#duo-xp-badge");
  const heartsEl = $("#duo-hearts");

  if (fill) fill.style.width = `${pct}%`;
  if (bar) bar.setAttribute("aria-valuenow", String(pct));
  if (counter) counter.textContent = s.complete ? "Selesai!" : `${Math.min(s.stepIdx + 1, total)} / ${total}`;
  if (xpEl) xpEl.textContent = `⚡ ${s.xpEarned} XP`;
  if (heartsEl) heartsEl.textContent = `❤️ ${s.hearts}`;
  if (comboEl) {
    comboEl.hidden = s.combo < 2;
    if (s.combo >= 2) {
      comboEl.textContent = s.combo >= 5 ? `🔥 ${s.combo}x ON FIRE!` : `🔥 ${s.combo}x Combo`;
    }
  }
}

function renderDuoCurrentStep(track, filtered) {
  const s = duoSession;
  const host = $("#duo-card-host");
  const fbEl = $("#duo-feedback");
  if (!s || !host) return;

  updateDuoHud(s);

  // Layar isi ulang nyawa gratis bila nyawa menyentuh 0
  if (s.hearts <= 0 && !s.complete) {
    if (fbEl) fbEl.hidden = true;
    host.innerHTML = `<div class="duo-card-shell duo-complete">
      <div class="duo-trophy">❤️‍🩹</div>
      <h3>Nyawa Sesi Habis — Isi Ulang Gratis!</h3>
      <p class="muted-sm">Di RuangSNBT belajar selalu gratis. Isi ulang 5 nyawa untuk melanjutkan kata di Ronde ${s.roundIdx + 1}.</p>
      <div class="duo-complete-actions">
        <button class="duo-btn green" id="duo-refill-hearts" type="button">❤️ ISI ULANG 5 NYAWA &amp; LANJUT</button>
      </div>
    </div>`;
    $("#duo-refill-hearts").onclick = () => {
      SoundFX.correct(2);
      s.hearts = DUO_MAX_HEARTS;
      s.answered = false;
      renderDuoCurrentStep(track, filtered);
    };
    return;
  }

  // Layar Perayaan Selesai Ronde
  if (s.complete || s.stepIdx >= s.queue.length) {
    s.complete = true;
    updateDuoHud(s);
    if (fbEl) fbEl.hidden = true;
    if (!s.bonusAwarded) {
      s.bonusAwarded = true;
      s.xpEarned += 15;
      addXp(15, `Ronde ${s.roundIdx + 1} ${track.title} selesai!`);
      SoundFX.complete();
      launchConfetti();
      updateDuoHud(s);
      renderDashboard();
    }
    const acc = s.totalGraded > 0 ? Math.round((s.correctCount / s.totalGraded) * 100) : 100;
    const hasNext = s.roundIdx < s.totalRounds - 1;
    const knownMap = getKnownVocab();
    const roundMastered = s.roundItems.filter(it => knownMap[it.id]).length;
    const masteredPill = $("#duo-round-mastered");
    if (masteredPill) masteredPill.textContent = `${roundMastered} / ${s.roundItems.length} hafal`;

    host.innerHTML = `<div class="duo-card-shell duo-complete">
      <div class="duo-trophy">🏆</div>
      <h3>Ronde ${s.roundIdx + 1} Selesai! Mantap!</h3>
      <p class="muted-sm">Kamu baru saja melatih ${s.roundItems.length} kata (${s.startIdx + 1}–${s.endIdx} dari ${filtered.length.toLocaleString("id-ID")} kata).</p>
      <div class="duo-complete-stats">
        <div class="duo-stat-box"><strong>+${s.xpEarned}</strong><span>Total XP</span></div>
        <div class="duo-stat-box"><strong>${acc}%</strong><span>Akurasi</span></div>
        <div class="duo-stat-box"><strong>🔥 ${s.maxCombo}x</strong><span>Max Combo</span></div>
      </div>
      <div class="duo-recap-list">
        ${s.roundItems.map(it => `<button class="duo-recap-chip" type="button" data-speak="${escHtml(primaryTermText(it.term))}" title="Klik untuk dengar pelafalan">🔊 ${escHtml(primaryTermText(it.term))} <span class="muted-sm">(${escHtml(it.meaning.split(";")[0].slice(0, 26))})</span></button>`).join("")}
      </div>
      <div class="duo-complete-actions">
        ${hasNext ? `<button class="duo-btn green" id="duo-complete-next" type="button">▶ LANJUT RONDE ${s.roundIdx + 2} (10 KATA BARU)</button>` : `<button class="duo-btn green" id="duo-complete-next" type="button">🎉 SEMUA RONDE TAMAT • ULANG DARI RONDE 1</button>`}
        <button class="duo-btn neutral" id="duo-complete-replay" type="button">↺ Ulangi Ronde Ini</button>
      </div>
    </div>`;

    host.querySelectorAll(".duo-recap-chip").forEach(chip => {
      chip.addEventListener("click", () => speakText(chip.dataset.speak, track.speechLang));
    });
    $("#duo-complete-next").onclick = () => {
      SoundFX.click();
      basicsState.duoRoundIdx = hasNext ? s.roundIdx + 1 : 0;
      duoSession = null;
      renderBasicsDuoStage(track, filtered);
    };
    $("#duo-complete-replay").onclick = () => {
      SoundFX.click();
      duoSession = null;
      renderBasicsDuoStage(track, filtered);
    };
    return;
  }

  const step = s.queue[s.stepIdx];
  const lang = track.speechLang || (track.id === "en" ? "en-US" : "id-ID");
  const mood = s.answered ? (s.isCorrect ? "happy" : "oops") : "idle";
  const advanceStep = () => {
    SoundFX.click();
    s.stepIdx++;
    s.answered = false;
    s.isCorrect = false;
    s.chosenLabel = "";
    s.flipped = false;
    s.matchLeft = null;
    s.matchRight = null;
    s.matchedIds = new Set();
    renderDuoCurrentStep(track, filtered);
  };

  if (fbEl) fbEl.hidden = true;

  // --- TIPE 1: KARTU KENALAN 3D FLIP (INTRO) ---
  if (step.type === "intro") {
    const item = step.item;
    const tipText = track.id === "en" ? fmtRichText(item.translation) : `💡 ${fmtRichText(item.translation)}`;
    host.innerHTML = `<div class="duo-card-shell">
      <div class="duo-coach-row">
        <div class="duo-mascot" id="duo-mascot">${renderDuoMascotSvg("idle")}</div>
        <div class="duo-speech">
          <span class="duo-speech-badge">${escHtml(step.badge)}</span>
          <p class="duo-speech-prompt">${escHtml(step.prompt)}</p>
        </div>
      </div>

      <div class="duo-flip-scene">
        <div class="duo-flip-inner ${s.flipped ? "is-flipped" : ""}" id="duo-intro-flip" tabindex="0" role="button" aria-label="Ketuk untuk membalik kartu ${escHtml(item.term)}">
          <div class="duo-flip-face front">
            <div class="duo-pos-line">
              <span class="pill teal">${escHtml(item.category)}</span>
              <span class="pill muted">${escHtml(item.pos)}</span>
              ${item.level ? `<span class="pill info">${escHtml(item.level)}</span>` : ""}
            </div>
            <h4 class="duo-word-hero">${fmtRichText(item.term)}</h4>
            <div class="duo-audio-row">
              <button class="duo-audio-btn" id="duo-speak-normal" type="button">🔊 Dengarkan</button>
              <button class="duo-audio-btn slow" id="duo-speak-slow" type="button">🐢 Lambat</button>
            </div>
            <p class="duo-tap-hint">↻ Ketuk kartu (atau tekan Spasi) untuk lihat arti &amp; contoh</p>
          </div>
          <div class="duo-flip-face back">
            <span class="pill ok">${escHtml(primaryTermText(item.term))} • ${escHtml(item.pos)}</span>
            <p class="duo-meaning-big">${fmtRichText(item.meaning)}</p>
            <div class="duo-example-box">
              <p class="duo-example-en">"${highlightTermInExample(item.example, item.term)}"</p>
              <p class="duo-example-id">${tipText}</p>
            </div>
            <div class="duo-audio-row">
              <button class="duo-audio-btn slow" id="duo-speak-example" type="button">🔊 Baca Contoh Kalimat</button>
            </div>
          </div>
        </div>
      </div>

      <div class="duo-intro-actions">
        <button class="duo-btn neutral" id="duo-flip-toggle" type="button">${s.flipped ? "↻ Lihat Depan" : "↻ Balik Kartu"}</button>
        <button class="duo-btn green" id="duo-intro-next" type="button">${s.flipped ? "PAHAM, LANJUT →" : "LEWATI →"}</button>
      </div>
    </div>`;

    renderMath(host);
    const flipEl = $("#duo-intro-flip");
    const doFlip = () => {
      s.flipped = !s.flipped;
      SoundFX.click();
      flipEl?.classList.toggle("is-flipped", s.flipped);
      const toggleBtn = $("#duo-flip-toggle");
      const nextBtn = $("#duo-intro-next");
      if (toggleBtn) toggleBtn.textContent = s.flipped ? "↻ Lihat Depan" : "↻ Balik Kartu";
      if (nextBtn) nextBtn.textContent = s.flipped ? "PAHAM, LANJUT →" : "LEWATI →";
    };
    flipEl?.addEventListener("click", (e) => {
      if (e.target.closest("button")) return;
      doFlip();
    });
    $("#duo-flip-toggle")?.addEventListener("click", doFlip);
    $("#duo-speak-normal")?.addEventListener("click", (e) => {
      e.stopPropagation();
      speakText(primaryTermText(item.term), lang, 0.94);
    });
    $("#duo-speak-slow")?.addEventListener("click", (e) => {
      e.stopPropagation();
      speakText(primaryTermText(item.term), lang, 0.62);
    });
    $("#duo-speak-example")?.addEventListener("click", (e) => {
      e.stopPropagation();
      speakText(item.example, lang, 0.9);
    });
    $("#duo-intro-next")?.addEventListener("click", () => {
      if (s.flipped) {
        s.xpEarned += 5;
        addXp(5);
        bumpDailyQuest("vocab", 1);
        spawnDuoXpFloat("+5 XP");
      }
      advanceStep();
    });
    return;
  }

  // --- TIPE 2: COCOKKAN 4 PASANGAN (MATCH) ---
  if (step.type === "match") {
    host.innerHTML = `<div class="duo-card-shell">
      <div class="duo-coach-row">
        <div class="duo-mascot" id="duo-mascot">${renderDuoMascotSvg("idle")}</div>
        <div class="duo-speech">
          <span class="duo-speech-badge">${escHtml(step.badge)}</span>
          <p class="duo-speech-prompt">${escHtml(step.prompt)}</p>
        </div>
      </div>

      <div class="duo-match-grid">
        <div class="duo-match-col" id="duo-match-left">
          ${step.leftTiles.map(t => `<button class="duo-tile" data-side="left" data-id="${escHtml(t.id)}" type="button">${fmtRichText(t.text)}</button>`).join("")}
        </div>
        <div class="duo-match-col" id="duo-match-right">
          ${step.rightTiles.map(t => `<button class="duo-tile" data-side="right" data-id="${escHtml(t.id)}" type="button">${fmtRichText(t.text)}</button>`).join("")}
        </div>
      </div>
    </div>`;

    renderMath(host);
    let busyWrong = false;
    const evaluatePair = () => {
      if (!s.matchLeft || !s.matchRight) return;
      const leftBtn = host.querySelector(`#duo-match-left .duo-tile[data-id="${CSS.escape(s.matchLeft)}"]`);
      const rightBtn = host.querySelector(`#duo-match-right .duo-tile[data-id="${CSS.escape(s.matchRight)}"]`);
      if (s.matchLeft === s.matchRight) {
        const matchedId = s.matchLeft;
        s.matchedIds.add(matchedId);
        s.combo++;
        s.maxCombo = Math.max(s.maxCombo, s.combo);
        s.correctCount++;
        s.totalGraded++;
        s.xpEarned += 5;
        setVocabKnown(matchedId, true);
        recordSrsCard(matchedId, true);
        bumpDailyQuest("vocab", 1);
        addXp(5);
        SoundFX.correct(s.combo);
        spawnDuoXpFloat(`+5 XP${s.combo >= 3 ? ` • 🔥${s.combo}x` : ""}`);
        leftBtn?.classList.remove("is-picked");
        rightBtn?.classList.remove("is-picked");
        leftBtn?.classList.add("is-matched");
        rightBtn?.classList.add("is-matched");
        if (leftBtn) leftBtn.disabled = true;
        if (rightBtn) rightBtn.disabled = true;
        const mascot = $("#duo-mascot");
        if (mascot) {
          mascot.innerHTML = renderDuoMascotSvg("happy");
          mascot.classList.remove("mood-happy", "mood-oops");
          void mascot.offsetWidth;
          mascot.classList.add("mood-happy");
        }
        const comboEl = $("#duo-combo-badge");
        if (comboEl) { comboEl.classList.remove("pop"); void comboEl.offsetWidth; comboEl.classList.add("pop"); }
        s.matchLeft = null;
        s.matchRight = null;
        updateDuoHud(s);

        if (s.matchedIds.size >= step.items.length) {
          s.answered = true;
          s.isCorrect = true;
          updateDuoHud(s);
          if (fbEl) {
            fbEl.className = "duo-feedback ok";
            $("#duo-fb-title").textContent = "🎯 Semua pasangan cocok sempurna!";
            $("#duo-fb-detail").textContent = `${step.items.length} kata otomatis ditandai Hafal & masuk jadwal review SRS.`;
            const contBtn = $("#duo-fb-continue");
            contBtn.className = "duo-btn green";
            contBtn.onclick = advanceStep;
            fbEl.hidden = false;
          }
        }
      } else {
        busyWrong = true;
        s.combo = 0;
        s.totalGraded++;
        s.hearts = Math.max(0, s.hearts - 1);
        SoundFX.wrong();
        updateDuoHud(s);
        const heartsEl = $("#duo-hearts");
        if (heartsEl) { heartsEl.classList.remove("hurt"); void heartsEl.offsetWidth; heartsEl.classList.add("hurt"); }
        const mascot = $("#duo-mascot");
        if (mascot) {
          mascot.innerHTML = renderDuoMascotSvg("oops");
          mascot.classList.remove("mood-happy", "mood-oops");
          void mascot.offsetWidth;
          mascot.classList.add("mood-oops");
        }
        leftBtn?.classList.remove("is-picked");
        rightBtn?.classList.remove("is-picked");
        leftBtn?.classList.add("is-wrong");
        rightBtn?.classList.add("is-wrong");
        setTimeout(() => {
          leftBtn?.classList.remove("is-wrong");
          rightBtn?.classList.remove("is-wrong");
          s.matchLeft = null;
          s.matchRight = null;
          busyWrong = false;
          if (s.hearts <= 0) renderDuoCurrentStep(track, filtered);
        }, 420);
      }
    };

    host.querySelectorAll(".duo-tile").forEach(btn => {
      btn.addEventListener("click", () => {
        if (busyWrong || btn.disabled || s.answered) return;
        const side = btn.dataset.side;
        const id = btn.dataset.id;
        SoundFX.click();
        if (side === "left") {
          const itemObj = step.items.find(it => it.id === id);
          if (itemObj) speakText(primaryTermText(itemObj.term), lang, 0.94);
          host.querySelectorAll("#duo-match-left .duo-tile").forEach(b => b.classList.remove("is-picked"));
          if (s.matchLeft === id) { s.matchLeft = null; return; }
          s.matchLeft = id;
          btn.classList.add("is-picked");
        } else {
          host.querySelectorAll("#duo-match-right .duo-tile").forEach(b => b.classList.remove("is-picked"));
          if (s.matchRight === id) { s.matchRight = null; return; }
          s.matchRight = id;
          btn.classList.add("is-picked");
        }
        evaluatePair();
      });
    });
    return;
  }

  // --- TIPE 3, 4, 5: CHOICE / BAKU-DUEL / CLOZE ---
  const item = step.item;
  const isDuel = step.type === "baku-duel";
  const isCloze = step.type === "cloze";
  let stimulusHtml = "";
  if (isCloze && step.sentence) {
    const parts = fmtRichText(step.sentence.masked).split("______");
    const blankHtml = `<span class="duo-blank" id="duo-cloze-blank">______</span>`;
    stimulusHtml = `<div class="duo-stimulus">
      <p class="duo-cloze-sentence">${parts.join(blankHtml)}</p>
      ${step.sentence.translation ? `<p class="muted-sm">💡 ${fmtRichText(step.sentence.translation)}</p>` : ""}
    </div>`;
  } else if (isDuel) {
    stimulusHtml = `<div class="duo-stimulus">
      <span class="pill info">${escHtml(item.category)} • ${escHtml(item.level || "KBBI V")}</span>
      <p class="muted-sm" style="font-size:0.9rem;color:var(--ink-2);font-weight:700;">Makna: ${fmtRichText(item.meaning)}</p>
    </div>`;
  } else {
    const showTerm = !step.reverse;
    stimulusHtml = `<div class="duo-stimulus">
      <div class="duo-pos-line">
        <span class="pill teal">${escHtml(item.category)}</span>
        <span class="pill muted">${escHtml(item.pos)}</span>
      </div>
      <h4 class="duo-stimulus-term">${fmtRichText(showTerm ? item.term : item.meaning)}</h4>
      ${showTerm ? `<div class="duo-audio-row">
        <button class="duo-audio-btn" id="duo-q-speak" type="button">🔊 Dengarkan</button>
        <button class="duo-audio-btn slow" id="duo-q-speak-slow" type="button">🐢 Lambat</button>
      </div>` : ""}
    </div>`;
  }

  host.innerHTML = `<div class="duo-card-shell ${step.isRetry ? "is-retry" : ""}">
    <div class="duo-coach-row">
      <div class="duo-mascot ${mood === "happy" ? "mood-happy" : mood === "oops" ? "mood-oops" : ""}" id="duo-mascot">${renderDuoMascotSvg(mood)}</div>
      <div class="duo-speech">
        <span class="duo-speech-badge">${escHtml(step.badge)}</span>
        <p class="duo-speech-prompt">${escHtml(step.prompt)}</p>
      </div>
    </div>

    ${stimulusHtml}

    <div class="duo-options ${isDuel ? "duel-2" : ""}" id="duo-options">
      ${step.options.map((opt, idx) => `<button class="duo-opt-btn ${isDuel ? "duel-card" : ""}" data-oidx="${idx}" type="button">
        <span class="duo-opt-key">${idx + 1}</span>
        <span>${fmtRichText(opt.label)}</span>
      </button>`).join("")}
    </div>
  </div>`;

  renderMath(host);
  $("#duo-q-speak")?.addEventListener("click", () => speakText(primaryTermText(item.term), lang, 0.94));
  $("#duo-q-speak-slow")?.addEventListener("click", () => speakText(primaryTermText(item.term), lang, 0.62));

  host.querySelectorAll(".duo-opt-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      if (s.answered) return;
      const oidx = Number(btn.dataset.oidx);
      const picked = step.options[oidx];
      if (!picked) return;
      s.answered = true;
      s.isCorrect = Boolean(picked.correct);
      s.chosenLabel = picked.label;
      s.totalGraded++;

      const allBtns = [...host.querySelectorAll(".duo-opt-btn")];
      allBtns.forEach((b, idx) => {
        b.disabled = true;
        if (step.options[idx].correct) b.classList.add("is-correct");
        else if (idx === oidx) b.classList.add("is-wrong");
      });

      const blankEl = $("#duo-cloze-blank");
      if (blankEl) {
        const correctOpt = step.options.find(o => o.correct);
        blankEl.textContent = picked.correct ? picked.label : (correctOpt?.label || picked.label);
        blankEl.classList.add(picked.correct ? "filled-ok" : "filled-no");
      }

      const mascot = $("#duo-mascot");
      const correctOpt = step.options.find(o => o.correct);
      if (picked.correct) {
        s.combo++;
        s.maxCombo = Math.max(s.maxCombo, s.combo);
        s.correctCount++;
        const gain = s.combo >= 3 ? 12 : 10;
        s.xpEarned += gain;
        setVocabKnown(item.id, true);
        recordSrsCard(item.id, true);
        bumpDailyQuest("vocab", 1);
        addXp(gain);
        SoundFX.correct(s.combo);
        spawnDuoXpFloat(`+${gain} XP${s.combo >= 3 ? ` • 🔥${s.combo}x` : ""}`);
        if (mascot) {
          mascot.innerHTML = renderDuoMascotSvg("happy");
          mascot.classList.add("mood-happy");
        }
        const comboEl = $("#duo-combo-badge");
        if (comboEl) { comboEl.classList.remove("pop"); void comboEl.offsetWidth; comboEl.classList.add("pop"); }
      } else {
        s.combo = 0;
        s.hearts = Math.max(0, s.hearts - 1);
        s.wrongIds.add(item.id);
        recordSrsCard(item.id, false);
        const retryStep = requeueWrongStep(step);
        if (retryStep) s.queue.push(retryStep);
        SoundFX.wrong();
        if (mascot) {
          mascot.innerHTML = renderDuoMascotSvg("oops");
          mascot.classList.add("mood-oops");
        }
        const heartsEl = $("#duo-hearts");
        if (heartsEl) { heartsEl.classList.remove("hurt"); void heartsEl.offsetWidth; heartsEl.classList.add("hurt"); }
      }

      updateDuoHud(s);

      if (fbEl) {
        const tipLine = item.translation ? ` • ${item.translation}` : "";
        const okTitles = ["🎉 Keren banget!", "✨ Tepat sekali!", "🚀 Makin lancar!", "🔥 Mantap, lanjut!"];
        fbEl.className = `duo-feedback ${picked.correct ? "ok" : "no"}`;
        $("#duo-fb-title").textContent = picked.correct
          ? `${okTitles[s.correctCount % okTitles.length]} (+${s.combo >= 3 ? 12 : 10} XP)`
          : `💡 Hampir tepat! Jawaban benar: ${correctOpt?.label || item.meaning}`;
        $("#duo-fb-detail").textContent = picked.correct
          ? `${item.term} — ${item.meaning}${tipLine}`
          : `${item.example}${tipLine}${!step.isRetry ? " (Kata ini akan diulang di akhir ronde)" : ""}`;
        const contBtn = $("#duo-fb-continue");
        contBtn.className = `duo-btn ${picked.correct ? "green" : "red"}`;
        contBtn.onclick = () => {
          if (s.hearts <= 0) renderDuoCurrentStep(track, filtered);
          else advanceStep();
        };
        fbEl.hidden = false;
      }
    });
  });
}

function renderBasicsVocabFlashcard(track, list) {
  const stage = $("#basics-vfc-stage");
  if (!list.length) {
    $("#vfc-progress").textContent = "0 kartu cocok";
    $("#vfc-front").textContent = "Semua kartu di filter ini sudah hafal atau tidak ditemukan!";
    $("#vfc-hint").hidden = true;
    $("#vfc-back").hidden = true;
    $("#vfc-reveal").hidden = true;
    $("#vfc-grade-row").hidden = true;
    return;
  }
  const knownMap = getKnownVocab();
  basicsState.vfcIdx = ((basicsState.vfcIdx % list.length) + list.length) % list.length;
  const item = list[basicsState.vfcIdx];
  const knownCnt = list.filter(v => knownMap[v.id]).length;

  $("#vfc-progress").textContent = `Kartu ${basicsState.vfcIdx + 1} / ${list.length}`;
  $("#vfc-mastered").textContent = `${knownCnt} / ${list.length} Hafal`;
  $("#vfc-dir-btn").textContent = basicsState.vfcReverse ? "Arah: Tebak Istilah/Inggris" : "Arah: Tebak Arti";
  $("#vfc-cat").textContent = item.category;
  $("#vfc-pos").textContent = item.pos;

  const speakBtn = $("#vfc-speak-btn");
  speakBtn.hidden = track.id !== "en";
  speakBtn.onclick = () => speakText(`${item.term}. ${item.example}`, track.speechLang);

  $("#vfc-front").innerHTML = fmtRichText(basicsState.vfcReverse ? item.meaning : item.term);
  $("#vfc-hint").hidden = basicsState.vfcRevealed;
  const backEl = $("#vfc-back");
  backEl.hidden = !basicsState.vfcRevealed;
  const vfcTip = track.id === "en" ? fmtRichText(item.translation) : `💡 ${fmtRichText(item.translation)}`;
  backEl.innerHTML = basicsState.vfcReverse
    ? `<strong>${fmtRichText(item.term)}</strong> (${escHtml(item.pos)})<br><em>"${fmtRichText(item.example)}"</em><br><span class="muted-sm">${vfcTip}</span>`
    : `<strong>${fmtRichText(item.meaning)}</strong><br><em>"${fmtRichText(item.example)}"</em><br><span class="muted-sm">${vfcTip}</span>`;
  renderMath(stage);

  const vfcCard = $("#vfc-card");
  if (vfcCard) {
    vfcCard.classList.toggle("is-flipped", basicsState.vfcRevealed);
    vfcCard.style.transform = "";
    vfcCard.classList.remove("is-dragging", "swipe-like", "swipe-again");
    const likeStamp = $("#vfc-stamp-like");
    const againStamp = $("#vfc-stamp-again");
    if (likeStamp) likeStamp.style.opacity = "0";
    if (againStamp) againStamp.style.opacity = "0";
  }

  $("#vfc-reveal").hidden = basicsState.vfcRevealed;
  $("#vfc-grade-row").hidden = !basicsState.vfcRevealed;

  $("#vfc-dir-btn").onclick = () => {
    basicsState.vfcReverse = !basicsState.vfcReverse;
    basicsState.vfcRevealed = false;
    renderBasicsVocabFlashcard(track, list);
  };
  $("#vfc-reveal").onclick = () => {
    basicsState.vfcRevealed = true;
    SoundFX.click();
    if (vfcCard) {
      vfcCard.classList.remove("flip-anim");
      void vfcCard.offsetWidth;
      vfcCard.classList.add("flip-anim");
    }
    renderBasicsVocabFlashcard(track, list);
  };
  const srsMap = getSrsMap();
  const againBtn = $("#vfc-again");
  const knownBtn = $("#vfc-known");
  if (againBtn) againBtn.textContent = "Ulangi (Hari ini)";
  if (knownBtn) knownBtn.textContent = `Sudah Hafal (${getNextSrsLabel(srsMap, item.id)}) ✓`;

  $("#vfc-known").onclick = () => {
    const wasKnown = Boolean(getKnownVocab()[item.id]);
    setVocabKnown(item.id, true);
    const entry = recordSrsCard(item.id, true);
    bumpDailyQuest("vocab", 1);
    SoundFX.correct(2);
    if (!wasKnown) addXp(5, `Hafal! Ulang +${entry?.intervalDays || 1} hari`);
    else showToast(`🔁 Dijadwalkan ulang +${entry?.intervalDays || 1} hari`, "ok", 1800);
    basicsState.vfcIdx = (basicsState.vfcIdx + 1) % list.length;
    basicsState.vfcRevealed = false;
    renderBasicsTab();
  };
  $("#vfc-again").onclick = () => {
    setVocabKnown(item.id, false);
    recordSrsCard(item.id, false);
    bumpDailyQuest("vocab", 1);
    SoundFX.click();
    basicsState.vfcIdx = (basicsState.vfcIdx + 1) % list.length;
    basicsState.vfcRevealed = false;
    renderBasicsTab();
  };
  $("#vfc-prev").onclick = () => {
    basicsState.vfcIdx = (basicsState.vfcIdx - 1 + list.length) % list.length;
    basicsState.vfcRevealed = false;
    renderBasicsVocabFlashcard(track, list);
  };
  $("#vfc-next").onclick = () => {
    basicsState.vfcIdx = (basicsState.vfcIdx + 1) % list.length;
    basicsState.vfcRevealed = false;
    renderBasicsVocabFlashcard(track, list);
  };
}

async function startBasicsVocabQuiz(track, category = "ALL", count = 10, reverse = false) {
  if (track?.vocabFile && !VOCAB_LOADED.has(track.id)) {
    await ensureTrackVocab(track);
  }
  const qs = buildVocabQuiz(track, { category, count, reverse });
  if (!qs.length) {
    alert("Minimal butuh 4 item di kategori ini untuk membuat kuis pilihan ganda.");
    return;
  }
  quizMode = "study";
  startQuiz({
    mode: `Kuis ${track.vocabLabel} — ${track.title}${category !== "ALL" ? ` (${category})` : ""}`,
    title: `Kuis ${track.vocabLabel}`,
    questions: qs,
    minutesPerQuestion: 1,
    key: `BASICS-${track.id}`,
    isBeginnerQuiz: true,
    beginnerTrackId: track.id,
    studyMode: true,
  });
}

function startBasicsTrackQuiz(track, count = 15) {
  const allQs = shuffle(track.lessons.flatMap(l => l.quiz));
  const picked = allQs.slice(0, Math.min(count, allQs.length));
  if (!picked.length) return;
  quizMode = "study";
  startQuiz({
    mode: `Kuis Kurikulum ${track.title} (${picked.length} soal)`,
    title: `Kuis ${track.title}`,
    questions: picked,
    minutesPerQuestion: 1.5,
    key: `BASICS-${track.id}`,
    isBeginnerQuiz: true,
    beginnerTrackId: track.id,
    studyMode: true,
  });
}

function renderBasicsQuizPanel(track) {
  const totalLessonQs = track.lessons.reduce((s, l) => s + l.quiz.length, 0);
  const displayVocabTotal = VOCAB_LOADED.has(track.id) || !track.vocabCountHint ? track.vocab.length : track.vocabCountHint;
  const wrap = $("#basics-quiz-cards");
  wrap.innerHTML = `
    <article class="basics-quiz-card">
      <span class="pill teal">KUIS MATERI (BAB 1–${track.lessons.length})</span>
      <h3>Latihan Campuran Materi Pemula</h3>
      <p>Uji pemahaman aturan kalimat, kata sambung, dan konsep inti dari seluruh ${track.lessons.length} bab ${escHtml(track.title)} dengan pembahasan tutor langsung.</p>
      <div class="row-gap" style="flex-wrap:wrap;margin-top:auto;">
        <button class="btn primary sm" id="bq-materi-15" type="button">15 Soal Campuran</button>
        <button class="btn outline sm" id="bq-materi-all" type="button">Semua (${totalLessonQs} Soal)</button>
      </div>
    </article>
    <article class="basics-quiz-card">
      <span class="pill orange">KUIS HAFALAN ARTI</span>
      <h3>Kuis ${escHtml(track.vocabLabel)}</h3>
      <p>Soal pilihan ganda acak dari ${displayVocabTotal.toLocaleString("id-ID")} kartu hafalan — melatih pengenalan cepat makna &amp; contoh pemakaian dalam kalimat.</p>
      <div class="row-gap" style="flex-wrap:wrap;margin-top:auto;">
        <button class="btn orange sm" id="bq-vocab-10" type="button">10 Soal Cepat</button>
        <button class="btn outline sm" id="bq-vocab-20" type="button">20 Soal Lengkap</button>
      </div>
    </article>
    <article class="basics-quiz-card">
      <span class="pill ok">KUIS HAFALAN AKTIF (REVERSE)</span>
      <h3>Tebak Istilah / Kata dari Arti</h3>
      <p>Dibalik! Kamu diberi arti atau aturan Indonesianya, lalu pilih kata Inggris / kata baku / pola logika yang paling tepat.</p>
      <button class="btn primary sm" id="bq-vocab-rev" type="button">Mulai 10 Soal Tebak Balik</button>
    </article>
  `;
  $("#bq-materi-15").onclick = () => startBasicsTrackQuiz(track, 15);
  $("#bq-materi-all").onclick = () => startBasicsTrackQuiz(track, totalLessonQs);
  $("#bq-vocab-10").onclick = () => startBasicsVocabQuiz(track, "ALL", 10, false);
  $("#bq-vocab-20").onclick = () => startBasicsVocabQuiz(track, "ALL", 20, false);
  $("#bq-vocab-rev").onclick = () => startBasicsVocabQuiz(track, "ALL", 10, true);
}

/* ---------- Render Tab 2: Tryout & Kuis ---------- */
function renderQuizHub() {
  const best = bestScores();
  $$("#quiz-mode-toggle .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.mode === quizMode));
  $("#mode-banner").textContent = quizMode === "study"
    ? "Mode Belajar aktif: pembahasan tutor langsung muncul setelah kamu memilih jawaban."
    : "Mode Ujian aktif: simulasi berwaktu seperti UTBK asli, pembahasan muncul setelah selesai.";

  $$("#tryout-format-toggle .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.format === tryoutFormat));
  const tc = $("#tryout-chips");
  if (tryoutFormat === "utbk-blocks") {
    $("#tryout-hero-title").textContent = "Simulasi Blok UTBK-SNBT (7 Subtes Resmi)";
    $("#tryout-hero-desc").textContent = "Timer terpisah per subtes (PU → PPU → PBM → PK → LBI → LBE → PM). Saat waktu 1 blok habis, otomatis lanjut ke blok berikutnya tanpa bisa kembali.";
    const presets = Object.values(UTBK_BLOCK_PRESETS);
    tc.innerHTML = presets.map(p =>
      `<button class="chip ${tryoutBlockPreset === p.id ? "selected" : ""}" data-preset="${p.id}" type="button">${escHtml(p.label)}</button>`
    ).join("");
    tc.querySelectorAll(".chip").forEach(btn => {
      btn.addEventListener("click", () => { tryoutBlockPreset = btn.dataset.preset; renderQuizHub(); });
    });
    const curPreset = UTBK_BLOCK_PRESETS[tryoutBlockPreset] || UTBK_BLOCK_PRESETS.mini;
    $("#start-tryout").textContent = `Mulai ${curPreset.label.split("(")[0].trim()}`;
  } else {
    $("#tryout-hero-title").textContent = "Tryout Campuran 7 Subtes";
    $("#tryout-hero-desc").textContent = "Uji kemampuanmu di semua subtes sekaligus dengan timer hitung mundur dan rapor skor otomatis.";
    tc.innerHTML = TRYOUT_COUNTS.map(n =>
      `<button class="chip ${tryoutCount === n ? "selected" : ""}" data-n="${n}" type="button">${n} soal</button>`
    ).join("");
    tc.querySelectorAll(".chip").forEach(btn => {
      btn.addEventListener("click", () => { tryoutCount = Number(btn.dataset.n); renderQuizHub(); });
    });
    $("#start-tryout").textContent = `Mulai Tryout (${tryoutCount} Soal)`;
  }
  $("#tryout-best").textContent = best["TRYOUT"] != null ? `Skor terbaikmu: ${best["TRYOUT"]}%` : "Belum pernah mencoba tryout";

  const wrap = $("#subtest-cards");
  wrap.innerHTML = "";
  for (const st of BANK.subtests) {
    const count = chosenCount[st.code] ?? 10;
    const score = best[st.code] ?? 0;
    const pkgCnt = CATALOG?.counts?.[st.code] || 0;
    const icon = SUBTEST_ICONS[st.code] || SUBTEST_ICONS.PU;
    const card = document.createElement("div");
    card.className = "subject-card";
    card.style.setProperty("--c", st.color);
    card.innerHTML = `
      <div class="subject-card-head">
        <span class="sub-icon-box" aria-hidden="true">${icon}</span>
        <div style="flex:1;min-width:0;">
          <div class="row-between">
            <h3>${escHtml(st.name)}</h3>
            <span class="pill ${score >= 70 ? "ok" : "muted"}">${best[st.code] != null ? `${score}%` : st.code}</span>
          </div>
          <p>${st.questionCount} soal kuis${st.driveQuestionCount ? ` (${st.driveQuestionCount} AI)` : ""}</p>
        </div>
      </div>
      <div class="bar thin"><div class="bar-fill" style="width:${score}%"></div></div>
      <div class="chips" data-code="${st.code}">
        ${getDrillCountsFor(st.questionCount).map(n => `<button class="chip ${count === n ? "selected" : ""}" data-n="${n}" type="button">${n}</button>`).join("")}
        <button class="chip ${count === "all" ? "selected" : ""}" data-n="all" type="button">Semua (${st.questionCount})</button>
      </div>
      <div class="subject-card-actions">
        <button class="btn primary sm start-drill" data-code="${st.code}" type="button">Mulai ${count === "all" ? st.questionCount : Math.min(count, st.questionCount)} Soal</button>
        ${pkgCnt ? `<button class="btn outline sm jump-hub" data-code="${st.code}" type="button">Ruang Subtes</button>` : ""}
      </div>`;
    wrap.appendChild(card);
  }

  wrap.querySelectorAll(".chips").forEach(chipsEl => {
    chipsEl.addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      const code = chipsEl.dataset.code;
      chosenCount[code] = btn.dataset.n === "all" ? "all" : Number(btn.dataset.n);
      renderQuizHub();
    });
  });
  wrap.querySelectorAll(".start-drill").forEach(btn => btn.addEventListener("click", () => startDrill(btn.dataset.code)));
  wrap.querySelectorAll(".jump-hub").forEach(btn => btn.addEventListener("click", () => openSubtestHub(btn.dataset.code)));
}

/* ---------- Render Tab 3: Bank Modul ---------- */
function populateFolderSelect() {
  const sel = $("#catalog-folder-select");
  if (!CATALOG) return;
  const folders = new Set();
  for (const f of CATALOG.files) {
    if (catalogState.subtest !== "ALL" && f.subtest !== catalogState.subtest) continue;
    if (f.folder) folders.add(f.folder);
  }
  const sorted = [...folders].sort((a, b) => a.localeCompare(b, "id", { numeric: true }));
  const prev = catalogState.folder;
  sel.innerHTML = `<option value="ALL">Semua Koleksi (${sorted.length || 1})</option>` +
    sorted.map(name => `<option value="${escHtml(name)}">${escHtml(name)}</option>`).join("");
  if (prev !== "ALL" && folders.has(prev)) sel.value = prev;
  else { sel.value = "ALL"; catalogState.folder = "ALL"; }
}

function renderCatalog() {
  const grid = $("#catalog-grid");
  const tabsEl = $("#catalog-tabs");
  const metaEl = $("#catalog-meta");
  const moreBtn = $("#catalog-more");
  if (!CATALOG || !CATALOG.files || CATALOG.files.length === 0) {
    metaEl.textContent = "Katalog belum tersedia. Jalankan `npm run sync:catalog`.";
    grid.innerHTML = "";
    moreBtn.hidden = true;
    return;
  }

  const order = ["ALL", "PU", "PPU", "PBM", "LBI", "LBE", "PK", "PM", "TRYOUT"];
  tabsEl.innerHTML = order.map(code => {
    const cnt = code === "ALL" ? CATALOG.totalFiles : (CATALOG.counts?.[code] || 0);
    const label = code === "ALL" ? `Semua (${cnt})` : `${code} (${cnt})`;
    return `<button class="chip ${catalogState.subtest === code ? "selected" : ""}" data-sub="${code}" type="button">${label}</button>`;
  }).join("");
  tabsEl.querySelectorAll(".chip").forEach(btn => {
    btn.addEventListener("click", () => {
      catalogState.subtest = btn.dataset.sub;
      catalogState.folder = "ALL";
      catalogState.limit = 24;
      populateFolderSelect();
      renderCatalog();
    });
  });

  populateFolderSelect();
  $$("#catalog-type-chips .chip").forEach(b => b.classList.toggle("selected", b.dataset.filter === catalogState.filter));

  const favSet = new Set(getFavorites());
  const doneMap = getDonePackages();
  const q = catalogState.query.trim().toLowerCase();

  let filtered;
  if (catalogState.filter === "materials") {
    const matList = catalogState.subtest === "ALL"
      ? (MATERIALS?.files || [])
      : getMaterialsForSubtest(catalogState.subtest);
    filtered = matList.filter(f => {
      if (q && !f.title.toLowerCase().includes(q) && !(f.folder || "").toLowerCase().includes(q)) return false;
      return true;
    });
  } else {
    filtered = CATALOG.files.filter(f => {
      if (catalogState.subtest !== "ALL" && f.subtest !== catalogState.subtest) return false;
      if (catalogState.folder !== "ALL" && f.folder !== catalogState.folder) return false;
      if (catalogState.filter === "soal" && f.isPembahasan) return false;
      if (catalogState.filter === "paired" && (f.isPembahasan || !f.pairId)) return false;
      if (catalogState.filter === "fav" && !favSet.has(f.id)) return false;
      if (catalogState.filter === "todo" && (f.isPembahasan || doneMap[f.id])) return false;
      if (catalogState.filter === "pembahasan" && !f.isPembahasan) return false;
      if (catalogState.filter === "PDF" && f.type !== "PDF") return false;
      if (catalogState.filter === "PPTX" && f.type !== "PPTX" && f.type !== "PPT" && f.type !== "SLIDES") return false;
      if (q && !f.title.toLowerCase().includes(q) && !(f.folder || "").toLowerCase().includes(q)) return false;
      return true;
    });
  }

  const shown = filtered.slice(0, catalogState.limit);
  metaEl.textContent = catalogState.filter === "materials"
    ? `Menampilkan ${shown.length} dari ${filtered.length} catatan materi & e-book SNBT (total ${MATERIALS?.totalFiles || 0} file Drive).`
    : `Menampilkan ${shown.length} dari ${filtered.length} modul (total ${CATALOG.totalFiles} file • ${CATALOG.pairedCount || 0} terhubung Pembahasan 1-klik).`;

  if (shown.length === 0) {
    grid.innerHTML = `<p class="section-sub">Tidak ada modul yang cocok. Coba pilih filter "Semua File" atau hapus pencarian.</p>`;
    moreBtn.hidden = true;
    return;
  }

  grid.innerHTML = shown.map(f => {
    const done = doneMap[f.id];
    const isFav = favSet.has(f.id);
    const typeClass = f.type === "PDF" ? "pdf" : (f.type === "PPTX" || f.type === "PPT" || f.type === "SLIDES") ? "pptx" : "info";
    const driveUrl = `https://drive.google.com/file/d/${f.id}/view`;
    return `<article class="pkg-card ${done ? "done" : ""}">
      <div class="pkg-top">
        <div class="pkg-badges">
          <span class="pill teal">${escHtml(f.subtest)}</span>
          <span class="pill ${typeClass}">${escHtml(f.type)}</span>
          ${f.category ? `<span class="pill info">${escHtml(f.category)}</span>` : ""}
          ${!f.isPembahasan && f.pairId ? `<span class="pill ok">+ Pembahasan</span>` : ""}
          ${f.isPembahasan ? `<span class="pill info">Pembahasan</span>` : ""}
          ${done ? `<span class="pill ok">Selesai${done.pct != null ? ` ${done.pct}%` : ""}</span>` : ""}
        </div>
        <button class="icon-btn sm fav-toggle ${isFav ? "active" : ""}" data-id="${escHtml(f.id)}" type="button" title="Simpan ke favorit" aria-label="Favoritkan modul">
          <svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/></svg>
        </button>
      </div>
      <p class="pkg-title">${escHtml(f.title)}</p>
      ${f.folder ? `<p class="pkg-folder">Koleksi: ${escHtml(f.folder)}</p>` : ""}
      <div class="pkg-actions">
        <button class="btn primary sm open-pkg" data-id="${escHtml(f.id)}" type="button">${f.isPembahasan ? "Buka Pembahasan" : "Kerjakan + LJK"}</button>
        <a class="btn ghost sm" href="${driveUrl}" target="_blank" rel="noopener">Drive</a>
      </div>
    </article>`;
  }).join("");

  grid.querySelectorAll(".open-pkg").forEach(btn => btn.addEventListener("click", () => {
    const f = FILE_BY_ID.get(btn.dataset.id);
    if (f) openViewer(f);
  }));
  grid.querySelectorAll(".fav-toggle").forEach(btn => btn.addEventListener("click", () => {
    const on = toggleFavorite(btn.dataset.id);
    btn.classList.toggle("active", on);
    if (catalogState.filter === "fav") renderCatalog();
  }));

  moreBtn.hidden = shown.length >= filtered.length;
  moreBtn.textContent = `Tampilkan Lebih Banyak (${filtered.length - shown.length} tersisa)`;
}

/* ---------- Render Tab 4: Rapor ---------- */
function renderProgressTab() {
  const { streak } = computeStreak();
  const attempts = getAttempts();
  const doneCount = Object.keys(getDonePackages()).length;
  const avg = attempts.length ? Math.round(attempts.reduce((s, a) => s + (a.pct || 0), 0) / attempts.length) : 0;

  $("#progress-kpis").innerHTML = `
    <div class="kpi"><span>Total XP</span><strong>${getXp().toLocaleString("id-ID")} XP</strong></div>
    <div class="kpi"><span>Streak Harian</span><strong>${streak} hari</strong></div>
    <div class="kpi"><span>Modul PDF Selesai</span><strong>${doneCount}</strong></div>
    <div class="kpi"><span>Rata-rata Skor</span><strong>${attempts.length ? `${avg}%` : "—"}</strong></div>
  `;

  // Estimasi Skor UTBK (Skala 200-1000) + Passing Grade PTN Gauge
  const best = bestScores();
  const utbk = calculateUtbkProfile(BANK.subtests, best);
  const targetPtnObj = getTargetPtn();
  const ptnEval = evaluatePtnChance(utbk.averageUtbk, targetPtnObj.ptn, targetPtnObj.jurusan, utbk.breakdown);
  const ptnGaugeHtml = ptnEval
    ? `<div class="ptn-gauge-box">
        <div class="ptn-gauge-head">
          <div class="ptn-gauge-nums">
            <span class="kicker">PASSING GRADE PTN</span>
            <strong>${escHtml(ptnEval.program.ptn)} — ${escHtml(ptnEval.program.jurusan)}</strong>
            <span class="muted-sm">(Estimasi aman ~${ptnEval.target})</span>
          </div>
          <span class="pill ${ptnEval.tone}">${escHtml(ptnEval.status)}</span>
        </div>
        <div class="ptn-gauge-bar"><div class="ptn-gauge-fill ${ptnEval.tone}" style="width:${ptnEval.pct}%"></div></div>
        <p class="muted-sm" style="margin:0;">${escHtml(ptnEval.advice)}</p>
      </div>`
    : `<div class="ptn-gauge-box">
        <div class="row-between" style="gap:10px;flex-wrap:wrap;">
          <div>
            <strong>🎯 Belum Mengatur Target PTN Impian?</strong>
            <p class="muted-sm" style="margin:2px 0 0;">Pilih dari 66+ prodi PTN populer (UI, ITB, UGM, ITS, UNAIR, UNPAD, dll.) untuk melihat peluang lolos &amp; selisih skormu.</p>
          </div>
          <button class="btn primary sm" id="rapor-set-target-btn" type="button">Atur Target PTN</button>
        </div>
      </div>`;

  $("#utbk-score-card").innerHTML = `
    <div class="utbk-top">
      <div>
        <span class="kicker">ESTIMASI SKOR UTBK-SNBT</span>
        <div class="utbk-score-wrap">
          <span class="utbk-score-big">${utbk.testedCount ? utbk.averageUtbk : "—"}</span>
          <span class="utbk-score-scale">/ 1000 (${utbk.testedCount}/${utbk.totalCount} subtes diuji)</span>
          <span class="pill ${utbk.averageUtbk >= 720 ? "ok" : utbk.averageUtbk >= 620 ? "teal" : "orange"}">${escHtml(utbk.tier)}</span>
        </div>
        <p class="utbk-advice">${escHtml(utbk.advice)}</p>
      </div>
    </div>
    <div class="utbk-grid">
      ${utbk.breakdown.map(b => `
        <div class="utbk-cell ${b.tested ? "" : "untested"}">
          <span>${escHtml(b.code)}</span>
          <strong>${b.tested ? b.utbk : "—"}</strong>
        </div>`).join("")}
    </div>
    ${ptnGaugeHtml}
  `;
  $("#rapor-set-target-btn")?.addEventListener("click", () => {
    switchTab("home");
    setTimeout(() => $("#target-ptn-btn")?.click(), 180);
  });

  // Muat Papan Peringkat Live dari Firebase Firestore
  renderLeaderboardCard();

  // Radar Chart 7 Subtes & Heatmap Kalender 12 Minggu
  const radarBox = $("#radar-chart-box");
  if (radarBox) radarBox.innerHTML = renderRadarChartSvg(BANK.subtests, best);
  const hmBox = $("#heatmap-box");
  if (hmBox) {
    const hm = renderHeatmapSvg(getDailyLog(), 12);
    hmBox.innerHTML = hm.svg;
    const hmSum = $("#heatmap-summary");
    if (hmSum) hmSum.textContent = `${hm.activeDays} hari aktif • ${hm.totalPoints} poin`;
  }

  $("#mastery-list").innerHTML = BANK.subtests.map(st => {
    const val = best[st.code] ?? 0;
    return `<div class="mastery-row">
      <div class="mastery-head">
        <strong>${st.code} &mdash; ${escHtml(st.name)}</strong>
        <span>${best[st.code] != null ? `${val}% (~${pctToUtbk(val, st.code)})` : "Belum diuji"}</span>
      </div>
      <div class="bar thin"><div class="bar-fill" style="width:${val}%"></div></div>
    </div>`;
  }).join("");

  // Soal Tersimpan & Bank Salah
  const allMistakes = getMistakesForSubtest(null);
  const savedList = Object.values(getBookmarkedQuestions())
    .sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
  const notesMap = getQuestionNotes();

  const drillMistBtn = $("#btn-drill-mistakes");
  drillMistBtn.hidden = allMistakes.length === 0;
  drillMistBtn.textContent = `Latih Salah (${allMistakes.length})`;
  drillMistBtn.onclick = () => startMistakeDrill(null);

  const drillSavedBtn = $("#btn-drill-saved");
  drillSavedBtn.hidden = savedList.length === 0;
  drillSavedBtn.textContent = `Latih Tersimpan (${savedList.length})`;
  drillSavedBtn.onclick = () => startSpecificQuestionDrill(savedList.map(s => s.id), null, "Latihan Soal Tersimpan");

  const savedBox = $("#saved-questions-list");
  if (!savedList.length && !allMistakes.length) {
    savedBox.innerHTML = `<p class="section-sub empty-state">Belum ada soal tersimpan atau salah. Klik <strong>Simpan</strong> saat kuis untuk menandai soal penting.</p>`;
  } else if (!savedList.length) {
    savedBox.innerHTML = `<p class="section-sub">Ada <strong>${allMistakes.length} soal</strong> di Bank Salah. Klik tombol <em>Latih Salah</em> di atas untuk menaklukkannya kembali!</p>`;
  } else {
    savedBox.innerHTML = savedList.slice(0, 8).map(s => {
      const note = notesMap[s.id];
      return `<div class="fav-item">
        <div style="min-width:0;">
          <div class="fav-item-title"><span class="pill teal" style="margin-right:6px;">${escHtml(s.subtest)}</span>${escHtml(s.prompt.slice(0, 90))}${s.prompt.length > 90 ? "…" : ""}</div>
          ${note ? `<div class="fav-item-sub">Catatan: ${escHtml(note.slice(0, 100))}</div>` : ""}
        </div>
        <button class="btn primary sm open-saved-q" data-id="${escHtml(s.id)}" data-sub="${escHtml(s.subtest)}" type="button">Buka</button>
      </div>`;
    }).join("");
    savedBox.querySelectorAll(".open-saved-q").forEach(b => b.addEventListener("click", () => {
      startSpecificQuestionDrill([b.dataset.id], b.dataset.sub, `Soal Tersimpan ${b.dataset.sub}`);
    }));
  }

  const favs = getFavorites().map(id => FILE_BY_ID.get(id)).filter(Boolean);
  const favBox = $("#favorites-list");
  if (favs.length === 0) {
    favBox.innerHTML = `<p class="section-sub empty-state">Belum ada modul favorit. Klik ikon bintang di Bank Modul atau Viewer.</p>`;
  } else {
    favBox.innerHTML = favs.slice(0, 12).map(f => `
      <div class="fav-item">
        <div>
          <div class="fav-item-title">${escHtml(f.title)}</div>
          <div class="fav-item-sub">${escHtml(f.subtest)} &bull; ${escHtml(f.type)}${f.pairId ? " &bull; + Pembahasan" : ""}</div>
        </div>
        <button class="btn primary sm open-fav" data-id="${escHtml(f.id)}" type="button">Buka</button>
      </div>`).join("");
    favBox.querySelectorAll(".open-fav").forEach(b => b.addEventListener("click", () => {
      const f = FILE_BY_ID.get(b.dataset.id);
      if (f) openViewer(f);
    }));
  }

  $("#progress-list").innerHTML = attempts.length === 0
    ? `<p class="section-sub empty-state">Belum ada riwayat latihan. Yuk selesaikan 1 sesi pemanasan dulu!</p>`
    : `<table class="history-table"><tr><th>Waktu</th><th>Sesi</th><th>Skor</th></tr>${attempts.slice(0, 15).map(a =>
        `<tr><td>${new Date(a.at).toLocaleString("id-ID")}</td><td>${escHtml(a.mode)}</td><td><strong>${a.score}/${a.total}</strong> (${a.pct}%)</td></tr>`).join("")}</table>`;

  $("#drive-list").innerHTML = [
    ...BANK.subtests.map(st => ({ label: `${st.code} — ${st.name}`, url: DRIVE[st.code] })),
    { label: "Tryout — Folder Tryout", url: DRIVE.TRYOUT },
  ].map(d => `<a href="${d.url}" target="_blank" rel="noopener">${escHtml(d.label)}<small>Buka di Google Drive &nearr;</small></a>`).join("");
}

/* ---------- 3D Interactive Learning Galaxy ---------- */
let learningScene = null;
let sceneInitPromise = null;

function initScene() {
  if (sceneInitPromise) return sceneInitPromise;
  const canvas = $("#scene");
  const stage = $("#scene-stage");
  sceneInitPromise = createLearningScene({
    canvas,
    stage,
    subtests: BANK.subtests,
    openSubtest: openSubtestHub,
    onInspect: showScenePreview,
    getScores: bestScores,
    getPackageCounts: () => CATALOG?.counts || {},
    getMistakeCounts: getMistakeCountsBySubtest,
  }).then(instance => {
    learningScene = instance;
    window.__refreshSceneLabels = () => learningScene?.refreshProgress();
    return instance;
  }).catch(error => {
    console.error("Gagal menginisialisasi peta 3D:", error);
    return null;
  });
  return sceneInitPromise;
}


/* ---------- Kuis Interaktif, Sprint 5 Menit & Bank Salah ---------- */
async function startDrill(code, overrideCount = null, opts = {}) {
  const st = BANK.subtests.find(s => s.code === code);
  if (!st) return;
  let list = [];
  try { list = await loadSubtestQuestions(code); }
  catch (e) { alert(`Gagal memuat bank soal ${code}: ${e.message}`); return; }
  if (!list.length) { alert(`Belum ada soal di subtes ${code}.`); return; }

  let candidates = list;
  if (opts.topic && opts.topic !== "ALL") {
    candidates = candidates.filter(q => q.topic === opts.topic);
  }
  if (opts.skipDiagram) {
    candidates = candidates.filter(q => !q.hasDiagram);
  }
  if (opts.unseenOnly) {
    const seen = getSeenMap();
    candidates = candidates.filter(q => !seen[q.id]);
  }
  if (!candidates.length) {
    alert(`Tidak ada soal yang cocok dengan filter aktif di ${code}. Coba longgarkan filter bab/gambar/belum dijawab.`);
    return;
  }

  const want = overrideCount ?? (chosenCount[code] ?? 10);
  const pool = shuffle(candidates);
  const n = want === "all" ? pool.length : Math.min(want, pool.length);
  const topicSuffix = opts.topic && opts.topic !== "ALL" ? ` • ${opts.topic}` : "";
  startQuiz({
    mode: `Latihan ${st.code} — ${st.name}${topicSuffix}${opts.unseenOnly ? " (Soal Baru)" : ""}`,
    title: `Latihan ${st.code}${topicSuffix}`,
    questions: pool.slice(0, n),
    minutesPerQuestion: st.minutesPerQuestion,
    key: code,
    studyMode: quizMode === "study",
  });
}

async function startSprint(code = "MIX") {
  let pool = [];
  try {
    if (code === "MIX") {
      const allLists = await Promise.all(BANK.subtests.map(st => loadSubtestQuestions(st.code)));
      allLists.forEach(list => pool.push(...shuffle(list).slice(0, 6)));
    } else {
      pool = await loadSubtestQuestions(code);
    }
  } catch (e) {
    alert(`Gagal memuat soal Sprint: ${e.message}`);
    return;
  }
  const seen = getSeenMap();
  const unseen = shuffle(pool.filter(q => !seen[q.id]));
  const rest = shuffle(pool.filter(q => seen[q.id]));
  const picked = [...unseen, ...rest].slice(0, 25);
  if (!picked.length) return;

  startQuiz({
    mode: `Sprint 5 Menit ${code === "MIX" ? "Campuran" : code}`,
    title: `⚡ Sprint ${code === "MIX" ? "Campuran" : code}`,
    questions: picked,
    minutesPerQuestion: 0.2,
    countdownSeconds: 300,
    isSprint: true,
    key: code === "MIX" ? "SPRINT" : code,
    studyMode: true,
  });
}

async function startMistakeDrill(code = null) {
  const list = getMistakesForSubtest(code);
  if (!list.length) {
    alert("Belum ada soal di Bank Salah.");
    return;
  }
  await startSpecificQuestionDrill(list.map(m => m.id), code, code ? `Bank Salah ${code}` : "Bank Salah Semua Subtes");
}

async function startSpecificQuestionDrill(idList, code = null, label = "Latihan Khusus") {
  const idSet = new Set(idList);
  const subtestsToLoad = code
    ? [code]
    : BANK.subtests.map(s => s.code);
  let loaded = [];
  try {
    const results = await Promise.all(subtestsToLoad.map(c => loadSubtestQuestions(c)));
    loaded = results.flat();
  } catch (e) {
    alert(`Gagal memuat soal: ${e.message}`);
    return;
  }
  const beginnerQs = BEGINNER_TRACKS.flatMap(t => t.lessons.flatMap(l => l.quiz));
  const picked = [...loaded, ...beginnerQs].filter(q => idSet.has(q.id));
  if (!picked.length) {
    alert("Soal tidak ditemukan di bank soal saat ini.");
    return;
  }
  startQuiz({
    mode: `${label} (${picked.length} soal)`,
    title: label,
    questions: picked,
    minutesPerQuestion: 1.5,
    key: code || "REVIEW",
    studyMode: true,
  });
}

async function startBlockedUtbk(presetId = "mini") {
  const preset = UTBK_BLOCK_PRESETS[presetId] || UTBK_BLOCK_PRESETS.mini;
  const startBtn = $("#start-tryout");
  const prevText = startBtn?.textContent;
  if (startBtn) { startBtn.disabled = true; startBtn.textContent = "Memuat 7 blok subtes…"; }
  let listsByCode;
  try {
    const entries = await Promise.all(preset.blocks.map(async b => [b.code, await loadSubtestQuestions(b.code)]));
    listsByCode = new Map(entries);
  } catch (e) {
    alert(`Gagal memuat soal Simulasi Blok UTBK: ${e.message}`);
    return;
  } finally {
    if (startBtn) { startBtn.disabled = false; if (prevText) startBtn.textContent = prevText; }
  }

  const blocks = preset.blocks.map(b => {
    const st = BANK.subtests.find(s => s.code === b.code);
    const pool = shuffle(listsByCode.get(b.code) || []);
    return {
      code: b.code,
      name: st?.name || b.code,
      minutes: b.minutes,
      questions: pool.slice(0, Math.min(b.count, pool.length)),
    };
  }).filter(b => b.questions.length > 0);

  if (!blocks.length) return;
  utbkSession = {
    presetId: preset.id,
    label: preset.label,
    blocks,
    blockIdx: 0,
    results: [],
  };
  launchUtbkBlock(0);
}

function launchUtbkBlock(idx) {
  if (!utbkSession || idx >= utbkSession.blocks.length) return;
  utbkSession.blockIdx = idx;
  const blk = utbkSession.blocks[idx];
  startQuiz({
    mode: `Blok UTBK ${idx + 1}/${utbkSession.blocks.length} — ${blk.code}`,
    title: `${blk.code} — ${blk.name}`,
    questions: blk.questions,
    minutesPerQuestion: blk.minutes / Math.max(1, blk.questions.length),
    countdownSeconds: Math.round(blk.minutes * 60),
    isUtbkBlock: true,
    blockLabel: `Blok ${idx + 1}/${utbkSession.blocks.length}: ${blk.code}`,
    key: blk.code,
    studyMode: false,
  });
}

async function startTryout() {
  if (tryoutFormat === "utbk-blocks") {
    return startBlockedUtbk(tryoutBlockPreset);
  }
  const per = Math.max(1, Math.round(tryoutCount / 7));
  let allLists;
  try { allLists = await Promise.all(BANK.subtests.map(st => loadSubtestQuestions(st.code))); }
  catch (e) { alert(`Gagal memuat soal tryout: ${e.message}`); return; }
  let picked = [];
  allLists.forEach((list) => picked.push(...shuffle(list).slice(0, per)));
  picked = shuffle(picked).slice(0, tryoutCount);
  if (!picked.length) return;
  startQuiz({
    mode: `Tryout Campuran (${picked.length} soal)`,
    title: "Tryout Campuran",
    questions: picked,
    minutesPerQuestion: 1.5,
    key: "TRYOUT",
    studyMode: quizMode === "study",
  });
}

function startQuiz(cfg) {
  returnTab = activeTab;
  lastQuizCfg = cfg;
  setLastActivity({ type: "quiz", subtest: cfg.key, title: cfg.mode });
  hideAllViews();
  document.body.classList.add("in-workspace");

  if (!cfg.isUtbkBlock) utbkSession = null;

  quiz = {
    ...cfg,
    answers: new Array(cfg.questions.length).fill(null),
    flags: new Array(cfg.questions.length).fill(false),
    graded: new Array(cfg.questions.length).fill(false),
    timeSpent: new Array(cfg.questions.length).fill(0),
    index: 0,
    combo: 0,
    maxCombo: 0,
    bonusXp: 0,
    totalSeconds: cfg.countdownSeconds ?? Math.round(cfg.questions.length * cfg.minutesPerQuestion * 60),
    elapsed: 0,
    timerId: null,
  };

  $("#quiz-view").hidden = false;
  $("#quiz-title").textContent = cfg.title;
  $("#quiz-mode-badge").textContent = cfg.isUtbkBlock
    ? "Simulasi UTBK"
    : cfg.isSprint ? "⚡ Sprint 5 Menit" : (cfg.studyMode ? "Mode Belajar" : "Mode Ujian");
  const blkBadge = $("#quiz-block-badge");
  blkBadge.hidden = !cfg.isUtbkBlock;
  if (cfg.isUtbkBlock) blkBadge.textContent = cfg.blockLabel || "";
  $("#quiz-combo-pill").hidden = true;
  syncAmbientUI();
  renderQuestion();
  startQuizTimer();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function startQuizTimer() {
  const el = $("#quiz-timer");
  el.classList.remove("low");
  if (quiz.studyMode && !quiz.isSprint) {
    el.textContent = "00:00";
    quiz.timerId = setInterval(() => {
      if (!quiz) return;
      quiz.elapsed++;
      quiz.timeSpent[quiz.index] = (quiz.timeSpent[quiz.index] || 0) + 1;
      el.textContent = fmtTime(quiz.elapsed);
    }, 1000);
  } else {
    el.textContent = fmtTime(quiz.totalSeconds);
    quiz.timerId = setInterval(() => {
      if (!quiz) return;
      quiz.totalSeconds--;
      quiz.timeSpent[quiz.index] = (quiz.timeSpent[quiz.index] || 0) + 1;
      el.textContent = fmtTime(Math.max(0, quiz.totalSeconds));
      if (quiz.totalSeconds <= 60) el.classList.add("low");
      if (quiz.totalSeconds <= 0) finishQuiz(true);
    }, 1000);
  }
}

function selectQuizOption(optIdx) {
  if (!quiz) return;
  const idx = quiz.index;
  const q = quiz.questions[idx];
  quiz.answers[idx] = optIdx;
  if (quiz.studyMode) {
    if (!quiz.graded[idx]) {
      quiz.graded[idx] = true;
      if (optIdx === q.answer) {
        quiz.combo++;
        quiz.maxCombo = Math.max(quiz.maxCombo, quiz.combo);
        const mult = Math.min(3, 1 + Math.floor((quiz.combo - 1) / 2));
        if (mult > 1) quiz.bonusXp += (mult - 1) * 5;
        SoundFX.correct(quiz.combo);
      } else {
        quiz.combo = 0;
        SoundFX.wrong();
      }
    }
  } else {
    SoundFX.click();
  }
  renderQuestion();
}

function toggleQuizBookmark() {
  if (!quiz) return;
  const q = quiz.questions[quiz.index];
  const saved = toggleBookmarkQuestion(q);
  SoundFX.click();
  showToast(saved ? "⭐ Soal disimpan ke Bookmark" : "Soal dihapus dari Bookmark", saved ? "ok" : "info", 1900);
  renderQuestion();
}

function toggleScratchpad() {
  const panel = $("#scratchpad-panel");
  if (!panel) return;
  const willOpen = panel.hidden;
  panel.hidden = !willOpen;
  $("#quiz-layout")?.classList.toggle("with-scratchpad", willOpen);
  $("#toggle-scratchpad")?.classList.toggle("bookmarked-active", willOpen);
  if (willOpen && scratchpad) {
    requestAnimationFrame(() => scratchpad.resize());
  }
}

function toggleQuizFlag() {
  if (!quiz) return;
  quiz.flags[quiz.index] = !quiz.flags[quiz.index];
  renderQuestion();
}

function renderQuestion() {
  const q = quiz.questions[quiz.index];
  const mine = quiz.answers[quiz.index];
  const answeredCount = quiz.answers.filter(a => a != null).length;

  $("#quiz-progress-fill").style.width = `${Math.round((answeredCount / quiz.questions.length) * 100)}%`;
  $("#q-count").textContent = `Soal ${quiz.index + 1} dari ${quiz.questions.length} • ${q.subtest}`;
  const topicPill = $("#q-topic-pill");
  if (topicPill) {
    topicPill.hidden = !q.topic;
    topicPill.textContent = q.topic || "";
  }

  const srcBar = $("#q-source-bar");
  const diagNote = $("#q-diagram-note");
  if (q.sourceTitle || q.sourceFileId) {
    srcBar.hidden = false;
    const driveLink = q.sourceFileId ? `https://drive.google.com/file/d/${q.sourceFileId}/view` : null;
    const keyBadge = q.keyVerified === false
      ? `<span class="pill muted">Analisis AI</span>`
      : `<span class="pill ok">Kunci Pembahasan</span>`;
    srcBar.innerHTML = `
      <div class="q-source-meta">
        <span>Sumber: <strong>${escHtml(q.sourceTitle || "Google Drive")}</strong></span>
        ${keyBadge}
      </div>
      ${driveLink ? `<a class="btn ghost sm" href="${driveLink}" target="_blank" rel="noopener">Lihat PDF Asli &nearr;</a>` : ""}
    `;
  } else {
    srcBar.hidden = true;
  }
  if (q.hasDiagram) {
    diagNote.hidden = false;
    diagNote.textContent = "Soal ini merujuk gambar/grafik pada PDF asli. Klik 'Lihat PDF Asli' di atas untuk melihat visualnya.";
  } else {
    diagNote.hidden = true;
  }

  const promptEl = $("#q-prompt");
  promptEl.textContent = q.prompt;
  renderMath(promptEl);

  const flagBtn = $("#flag-q");
  flagBtn.classList.toggle("flagged-active", quiz.flags[quiz.index]);
  flagBtn.textContent = quiz.flags[quiz.index] ? "Ditandai Ragu (R)" : "Tandai Ragu (R)";

  const bmBtn = $("#bookmark-q");
  const isBm = isQuestionBookmarked(q.id);
  bmBtn.classList.toggle("bookmarked-active", isBm);
  bmBtn.textContent = isBm ? "Tersimpan ★" : "Simpan";

  const comboPill = $("#quiz-combo-pill");
  if (quiz.studyMode && quiz.combo >= 2) {
    const mult = Math.min(3, 1 + Math.floor((quiz.combo - 1) / 2));
    comboPill.hidden = false;
    comboPill.textContent = `Combo ${quiz.combo}x (${mult}x XP)`;
  } else {
    comboPill.hidden = true;
  }

  const noteInput = $("#q-note-input");
  const existingNote = getQuestionNote(q.id);
  noteInput.value = existingNote;
  $("#q-note-badge").hidden = !existingNote;

  const optBox = $("#q-options");
  optBox.innerHTML = "";
  q.options.forEach((opt, i) => {
    const b = document.createElement("button");
    b.type = "button";
    let cls = "option";
    if (quiz.studyMode && mine != null) {
      if (i === q.answer) cls += " is-correct";
      else if (i === mine && mine !== q.answer) cls += " is-wrong";
    } else if (mine === i) {
      cls += " selected";
    }
    b.className = cls;
    b.innerHTML = `<span class="letter">${LETTERS[i]}</span><span></span>`;
    b.lastElementChild.textContent = opt;
    b.addEventListener("click", () => selectQuizOption(i));
    optBox.appendChild(b);
  });
  renderMath(optBox);

  const fb = $("#instant-feedback");
  if (quiz.studyMode && mine != null) {
    const ok = mine === q.answer;
    fb.hidden = false;
    fb.className = `tutor-box ${ok ? "ok" : "no"}`;
    fb.innerHTML = `<strong>${ok ? "Kata Tutor: Tepat sekali!" : `Kata Tutor: Belum tepat — Jawaban benar ${LETTERS[q.answer]}`}</strong><div>${fmtRichText(q.explanation)}</div>`;
    renderMath(fb);
  } else {
    fb.hidden = true;
  }

  const grid = $("#num-grid");
  grid.innerHTML = "";
  quiz.questions.forEach((_, i) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "num-btn" +
      (quiz.flags[i] ? " flagged" : quiz.answers[i] != null ? " answered" : "") +
      (i === quiz.index ? " current" : "");
    b.textContent = i + 1;
    b.addEventListener("click", () => {
      quiz.index = i;
      $("#num-panel")?.classList.remove("mobile-sheet-open");
      renderQuestion();
    });
    grid.appendChild(b);
  });

  $("#prev-q").disabled = quiz.index === 0;
  const isLastQ = quiz.index === quiz.questions.length - 1;
  if (quiz.isUtbkBlock && utbkSession) {
    const hasMoreBlocks = utbkSession.blockIdx < utbkSession.blocks.length - 1;
    $("#next-q").textContent = isLastQ
      ? (hasMoreBlocks ? "Lanjut Blok →" : "Selesai UTBK →")
      : "Berikutnya →";
    $("#finish-quiz").textContent = hasMoreBlocks
      ? `Kunci & Lanjut Blok ${utbkSession.blockIdx + 2}/${utbkSession.blocks.length} →`
      : "Selesai & Lihat Rapor UTBK";
  } else {
    $("#next-q").textContent = isLastQ ? "Selesai →" : "Berikutnya →";
    $("#finish-quiz").textContent = "Selesai & Lihat Skor";
  }

  // Sync sticky mobile quiz bar
  const mqPrev = $("#mq-prev");
  const mqNext = $("#mq-next");
  const mqNum = $("#mq-num-btn");
  if (mqPrev) mqPrev.disabled = quiz.index === 0;
  if (mqNext) mqNext.textContent = isLastQ ? "Selesai ✓" : "Lanjut →";
  if (mqNum) mqNum.textContent = `Nomor ${quiz.index + 1}/${quiz.questions.length} ▴`;
}

function renderTimeTrapBox(questions, answers, timeSpent) {
  const box = $("#result-timetrap-box");
  if (!box) return;
  const stats = analyzeTimeTraps(questions, answers, timeSpent);
  if (!stats.totalSec && !stats.traps.length) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  const slowTxt = stats.slowest
    ? `Terlama: <strong>No. ${stats.slowest.index + 1} (${stats.slowest.subtest})</strong> — ${stats.slowest.sec} dtk`
    : "";
  box.innerHTML = `
    <div class="row-between" style="margin-bottom:10px;">
      <div>
        <span class="pill orange">ANALISIS KECEPATAN &amp; TIME-TRAP</span>
        <h3 style="margin:6px 0 2px;">Rata-rata ${stats.avgSec} detik / soal (Total ${fmtTime(stats.totalSec)})</h3>
        <p class="muted-sm">${slowTxt}</p>
      </div>
      ${stats.traps.length ? `<button class="btn orange sm" id="drill-timetraps-btn" type="button">Latih ${stats.traps.length} Soal Jebakan Waktu</button>` : ""}
    </div>
    ${stats.traps.length ? stats.traps.map(t => `
      <div class="timetrap-item">
        <div style="min-width:0;flex:1;">
          <strong>No. ${t.index + 1} (${escHtml(t.subtest)}${t.topic ? ` • ${escHtml(t.topic)}` : ""})</strong>
          <span class="pill ${t.correct ? "ok" : "no"}" style="margin-left:6px;">${t.correct ? "Benar" : "Salah"} • ${t.sec} dtk</span>
          <div class="muted-sm" style="margin-top:3px;">${escHtml(t.prompt)}${t.prompt.length >= 105 ? "…" : ""}</div>
        </div>
      </div>`).join("") : `<p class="muted-sm">Kecepatan pengerjaanmu stabil dan tidak ada soal yang terlalu menyita waktu. Mantap!</p>`}
  `;
  const btn = $("#drill-timetraps-btn");
  if (btn) {
    btn.onclick = () => startSpecificQuestionDrill(stats.traps.map(t => t.id), null, "Latihan Soal Jebakan Waktu");
  }
}

function finishQuiz(timeUp = false) {
  if (!quiz) return;
  clearInterval(quiz.timerId);

  const prevDaily = computeStreak().todayUnits;
  const answeredQuestions = [];
  let score = 0;
  quiz.questions.forEach((q, i) => {
    const mine = quiz.answers[i];
    if (mine != null) {
      answeredQuestions.push(q);
      if (mine === q.answer) {
        score++;
        removeMistake(q.id);
      } else {
        recordMistake(q);
      }
    }
  });
  markSeenQuestions(answeredQuestions);

  // Jika sedang dalam Simulasi Blok 7 Subtes Resmi UTBK
  if (quiz.isUtbkBlock && utbkSession) {
    const blkTotal = quiz.questions.length;
    const blkPct = Math.round((score / Math.max(1, blkTotal)) * 100);
    saveBest(quiz.key, blkPct);
    utbkSession.results.push({
      code: quiz.key,
      name: utbkSession.blocks[utbkSession.blockIdx].name,
      questions: quiz.questions,
      answers: quiz.answers,
      timeSpent: quiz.timeSpent,
      score,
      total: blkTotal,
      pct: blkPct,
      utbk: pctToUtbk(blkPct, quiz.key),
    });

    const nextIdx = utbkSession.blockIdx + 1;
    if (nextIdx < utbkSession.blocks.length) {
      SoundFX.click();
      launchUtbkBlock(nextIdx);
      return;
    }

    // Semua 7 blok selesai -> tampilkan Rapor Simulasi UTBK lengkap!
    const allQ = utbkSession.results.flatMap(r => r.questions);
    const allAns = utbkSession.results.flatMap(r => r.answers);
    const allTime = utbkSession.results.flatMap(r => r.timeSpent);
    const totalScore = utbkSession.results.reduce((s, r) => s + r.score, 0);
    const totalCount = allQ.length;
    const avgPct = Math.round((totalScore / Math.max(1, totalCount)) * 100);
    const avgUtbk = Math.round(utbkSession.results.reduce((s, r) => s + r.utbk, 0) / utbkSession.results.length);
    const earnedXp = totalCount * 10 + totalScore * 5 + 100;
    saveBest("TRYOUT", avgPct);
    saveAttempt({ mode: `Simulasi Blok ${utbkSession.label}`, score: totalScore, total: totalCount, pct: avgPct });
    bumpDailyQuest("questions", Math.max(1, allAns.filter(a => a != null).length));
    addDailyProgress(Math.max(1, allAns.filter(a => a != null).length));
    addXp(earnedXp, "Simulasi UTBK Selesai!");
    document.body.classList.remove("in-workspace");
    SoundFX.complete();
    if (avgPct >= 75 || (prevDaily < DAILY_GOAL && computeStreak().todayUnits >= DAILY_GOAL)) launchConfetti();

    $("#quiz-view").hidden = true;
    $("#scratchpad-panel").hidden = true;
    $("#quiz-layout")?.classList.remove("with-scratchpad");
    $("#result-view").hidden = false;

    $("#result-xp-badge").textContent = `+${earnedXp} XP Didapat! (Bonus UTBK +100)`;
    $("#result-utbk-badge").textContent = `Rata-rata UTBK: ${avgUtbk}`;
    $("#result-title").textContent = `Rapor ${utbkSession.label}`;
    $("#result-score").textContent = `${totalScore} / ${totalCount} benar (${avgPct}%)`;
    $("#result-detail").textContent = "Semua 7 blok subtes UTBK-SNBT selesai! Lihat rincian skor tiap subtes dan analisis kecepatan di bawah.";

    const blkBox = $("#result-block-summary");
    blkBox.hidden = false;
    blkBox.innerHTML = `
      <span class="kicker">RINCIAN 7 BLOK SUBTES UTBK</span>
      <h3 style="margin:6px 0 12px;">Skor per Subtes</h3>
      <div class="utbk-grid">
        ${utbkSession.results.map(r => `
          <div class="utbk-cell">
            <span>${escHtml(r.code)} (${r.score}/${r.total})</span>
            <strong>${r.utbk}</strong>
          </div>`).join("")}
      </div>
    `;
    renderTimeTrapBox(allQ, allAns, allTime);
    renderReviewList(allQ, allAns, allTime);

    quiz = null;
    utbkSession = null;
    window.scrollTo({ top: 0, behavior: "smooth" });
    return;
  }

  const total = quiz.isSprint ? Math.max(1, answeredQuestions.length) : quiz.questions.length;
  const pct = Math.round((score / total) * 100);
  const earnedXp = answeredQuestions.length * 10 + score * 5 + (quiz.bonusXp || 0);
  if (BANK.subtests.some(s => s.code === quiz.key) || quiz.key === "TRYOUT") {
    saveBest(quiz.key, pct);
  }
  if (quiz.lessonId && pct >= 60) {
    markLessonDone(quiz.lessonId);
  }
  saveAttempt({ mode: quiz.mode, score, total, pct });
  bumpDailyQuest("questions", Math.max(1, answeredQuestions.length));
  addDailyProgress(Math.max(1, answeredQuestions.length));
  addXp(earnedXp, "Latihan Selesai!");
  document.body.classList.remove("in-workspace");
  SoundFX.complete();
  if (pct >= 80 || (prevDaily < DAILY_GOAL && computeStreak().todayUnits >= DAILY_GOAL)) launchConfetti();

  $("#quiz-view").hidden = true;
  $("#scratchpad-panel").hidden = true;
  $("#quiz-layout")?.classList.remove("with-scratchpad");
  $("#result-view").hidden = false;
  $("#result-block-summary").hidden = true;

  const comboTxt = quiz.maxCombo >= 2 ? ` • Max Combo ${quiz.maxCombo}x` : "";
  $("#result-xp-badge").textContent = `+${earnedXp} XP Didapat!${comboTxt}`;
  const utbkKey = BANK.subtests.some(s => s.code === quiz.key) ? quiz.key : "PU";
  $("#result-utbk-badge").textContent = `Estimasi UTBK: ${pctToUtbk(pct, utbkKey)}`;
  $("#result-title").textContent = (timeUp ? "Waktu Habis — " : "") + quiz.mode;
  $("#result-score").textContent = `${score} / ${total} benar (${pct}%)`;
  $("#result-detail").textContent = pct >= 80
    ? "Keren banget! Kamu makin siap menembus PTN impianmu."
    : pct >= 60
      ? "Bagus! Pelajari pembahasan tutor di bawah — soal yang salah otomatis masuk Bank Salah."
      : "Nggak apa-apa, semua soal salah otomatis masuk Bank Salah agar bisa kamu ulangi sampai paham!";

  renderTimeTrapBox(quiz.questions, quiz.answers, quiz.timeSpent);
  renderReviewList(quiz.questions, quiz.answers, quiz.timeSpent);

  quiz = null;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function renderReviewList(questions, answers, timeSpent = []) {
  const reviewEl = $("#review-list");
  reviewEl.innerHTML = questions.map((q, i) => {
    const mine = answers[i];
    const ok = mine === q.answer;
    const sec = Number(timeSpent[i]) || 0;
    const pdfLink = q.sourceFileId
      ? ` &nbsp;<a href="https://drive.google.com/file/d/${q.sourceFileId}/view" target="_blank" rel="noopener" style="font-size:.82rem;">PDF Asli &nearr;</a>`
      : "";
    return `<article class="review-item ${ok ? "correct" : "wrong"}">
      <p><strong>${i + 1}. ${q.subtest}</strong>${q.topic ? ` <span class="pill muted">${escHtml(q.topic)}</span>` : ""} &nbsp;<span class="pill ${ok ? "ok" : "no"}">${ok ? "Benar" : "Salah"}</span>${sec ? ` <span class="pill muted">${sec} dtk</span>` : ""}${pdfLink}</p>
      <p style="white-space:pre-line">${escHtml(q.prompt)}</p>
      <p>Jawabanmu: <strong>${mine == null ? "— (tidak dijawab)" : `${LETTERS[mine]}. ${escHtml(q.options[mine])}`}</strong></p>
      <p>Kunci: <strong>${LETTERS[q.answer]}. ${escHtml(q.options[q.answer])}</strong></p>
      <div class="exp"><strong>Pembahasan Tutor:</strong> ${fmtRichText(q.explanation)}</div>
    </article>`;
  }).join("");
  renderMath(reviewEl);
}

/* ---------- Viewer PDF/PPTX + LJK + Switcher Soal <-> Pembahasan ---------- */
function ljkStorageKey(fileId) { return `snbt3d-ljk-${fileId}`; }
function loadLjkSaved(fileId) { return readJson(ljkStorageKey(fileId), null); }
function saveLjkState() {
  if (!viewer) return;
  writeJson(ljkStorageKey(viewer.soalFile.id), {
    count: viewer.count,
    answers: viewer.answers,
    flags: viewer.flags,
    keyText: $("#ljk-key-input").value || "",
  });
}

function openViewer(file) {
  returnTab = activeTab;
  hideAllViews();
  document.body.classList.add("in-workspace");

  const paired = file.pairId ? FILE_BY_ID.get(file.pairId) : null;
  let soalFile = file;
  let pairFile = paired;
  let activeSide = "soal";
  if (file.isPembahasan && paired && !paired.isPembahasan) {
    soalFile = paired;
    pairFile = file;
    activeSide = "pembahasan";
  }

  setLastActivity({ type: "package", fileId: soalFile.id });

  const saved = loadLjkSaved(soalFile.id);
  const defaultPreset = Number($("#ljk-timer-preset").value) || 1200;
  viewer = {
    soalFile,
    pairFile,
    activeSide,
    count: saved?.count || 20,
    answers: saved?.answers || {},
    flags: saved?.flags || {},
    keyMap: null,
    seconds: defaultPreset,
    mode: defaultPreset === 0 ? "up" : "down",
    running: false,
    timerId: null,
  };

  $("#ljk-count-select").value = String(viewer.count);
  $("#ljk-key-input").value = saved?.keyText || "";
  $("#ljk-grade-result").textContent = "";
  const isMaterialDoc = Boolean(soalFile.category);
  $("#viewer-body").classList.toggle("ljk-hidden", isMaterialDoc);
  $("#viewer-toggle-ljk").textContent = isMaterialDoc ? "Tampilkan LJK" : "Sembunyikan LJK";
  $("#viewer-focus-btn").textContent = "Fokus";
  $("#viewer-pair-switch").hidden = !pairFile;
  $("#viewer-fav-btn").classList.toggle("active", getFavorites().includes(soalFile.id));
  syncAmbientUI();

  loadViewerSide(activeSide);
  updateViewerTimerUI();
  renderLjkRows();

  $("#viewer-view").hidden = false;
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function loadViewerSide(side) {
  if (!viewer) return;
  viewer.activeSide = side;
  const target = (side === "pembahasan" && viewer.pairFile) ? viewer.pairFile : viewer.soalFile;
  $("#viewer-subtest-badge").textContent = `${target.subtest} • ${target.type}`;
  $("#viewer-title").textContent = target.title;
  $("#viewer-open-drive").href = `https://drive.google.com/file/d/${target.id}/view`;
  $("#iframe-loading").style.display = "grid";
  $("#viewer-iframe").src = `https://drive.google.com/file/d/${target.id}/preview`;
  $$("#viewer-pair-switch .seg-btn").forEach(btn => btn.classList.toggle("active", btn.dataset.side === side));
}

function updateViewerTimerUI() {
  if (!viewer) return;
  const el = $("#viewer-timer");
  el.textContent = fmtTime(Math.max(0, viewer.seconds));
  el.classList.toggle("low", viewer.mode === "down" && viewer.seconds <= 60);
  $("#viewer-timer-toggle").textContent = viewer.running ? "Jeda" : "Mulai";
}

function toggleViewerTimer() {
  if (!viewer) return;
  if (viewer.running) {
    clearInterval(viewer.timerId); viewer.timerId = null; viewer.running = false;
  } else {
    viewer.running = true;
    viewer.timerId = setInterval(() => {
      if (!viewer) return;
      if (viewer.mode === "down") {
        viewer.seconds = Math.max(0, viewer.seconds - 1);
        if (viewer.seconds === 0) { clearInterval(viewer.timerId); viewer.timerId = null; viewer.running = false; }
      } else { viewer.seconds++; }
      updateViewerTimerUI();
    }, 1000);
  }
  updateViewerTimerUI();
}

function resetViewerTimer() {
  if (!viewer) return;
  if (viewer.timerId) clearInterval(viewer.timerId);
  viewer.timerId = null; viewer.running = false;
  const preset = Number($("#ljk-timer-preset").value) || 0;
  viewer.mode = preset === 0 ? "up" : "down";
  viewer.seconds = preset;
  updateViewerTimerUI();
}

function renderLjkRows() {
  if (!viewer) return;
  const box = $("#ljk-rows");
  let answered = 0, flagged = 0, html = "";
  for (let n = 1; n <= viewer.count; n++) {
    const ans = viewer.answers[n] || null;
    const isFlag = !!viewer.flags[n];
    if (ans) answered++;
    if (isFlag) flagged++;
    const keyLetter = viewer.keyMap ? viewer.keyMap.get(n) : null;
    let gradeCls = "";
    if (keyLetter) gradeCls = ans === keyLetter ? " graded-ok" : " graded-no";
    html += `<div class="ljk-row${isFlag ? " flagged" : ""}${gradeCls}" data-n="${n}">
      <span class="ljk-num" title="Klik untuk tandai ragu">${n}</span>
      <div class="ljk-opts">
        ${LETTERS.map(L => `<button type="button" class="ljk-opt${ans === L ? " selected" : ""}${keyLetter === L ? " key-correct" : ""}" data-n="${n}" data-l="${L}">${L}</button>`).join("")}
      </div>
    </div>`;
  }
  box.innerHTML = html;
  $("#ljk-stats").textContent = `Dijawab ${answered} / ${viewer.count}${flagged ? ` • Ragu: ${flagged}` : ""}`;
  $("#ljk-progress-bar").style.width = `${Math.round((answered / viewer.count) * 100)}%`;
}

function parseAnswerKeyText(raw) {
  const map = new Map();
  const text = (raw || "").toUpperCase();
  const numbered = [...text.matchAll(/(\d{1,3})\s*[\.\)\-:\s]\s*([A-E])\b/g)];
  if (numbered.length >= 2) { for (const m of numbered) map.set(parseInt(m[1], 10), m[2]); return map; }
  const letters = text.match(/[A-E]/g) || [];
  letters.forEach((L, idx) => map.set(idx + 1, L));
  return map;
}

function gradeLjk() {
  if (!viewer) return;
  const keyMap = parseAnswerKeyText($("#ljk-key-input").value);
  if (keyMap.size === 0) { $("#ljk-grade-result").textContent = "Format kunci tidak dikenali. Contoh: ABCDE atau 1.A 2.B"; return; }
  viewer.keyMap = keyMap;
  let correct = 0, total = 0;
  for (const [n, keyL] of keyMap.entries()) {
    if (n > viewer.count) continue;
    total++;
    if (viewer.answers[n] === keyL) correct++;
  }
  const pct = total ? Math.round((correct / total) * 100) : 0;
  $("#ljk-grade-result").textContent = `Skor: ${correct} / ${total} benar (${pct}%) • +50 XP!`;
  saveLjkState();
  saveAttempt({ mode: `LJK ${viewer.soalFile.subtest}: ${viewer.soalFile.title}`, score: correct, total, pct });
  markPackageDone(viewer.soalFile.id, { pct });
  addDailyProgress(5);
  addXp(50);
  renderLjkRows();
}

function exitWorkspace() {
  utbkSession = null;
  if (returnTab === "subhub" && currentSubhubCode) openSubtestHub(currentSubhubCode);
  else switchTab(returnTab === "subhub" ? "home" : returnTab);
}

/* ---------- Keyboard Shortcuts ---------- */
document.addEventListener("keydown", (e) => {
  if (!quiz || $("#quiz-view").hidden) return;
  if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
  const k = e.key.toUpperCase();
  const letterIdx = LETTERS.indexOf(k);
  if (letterIdx !== -1 && letterIdx < quiz.questions[quiz.index].options.length) { selectQuizOption(letterIdx); return; }
  if (["1", "2", "3", "4", "5"].includes(k)) {
    const idx = Number(k) - 1;
    if (idx < quiz.questions[quiz.index].options.length) selectQuizOption(idx);
    return;
  }
  if (e.key === "ArrowRight" && quiz.index < quiz.questions.length - 1) { quiz.index++; renderQuestion(); }
  else if (e.key === "ArrowLeft" && quiz.index > 0) { quiz.index--; renderQuestion(); }
  else if (k === "R") toggleQuizFlag();
  else if (k === "B") toggleQuizBookmark();
  else if (k === "C") toggleScratchpad();
});

/* ---------- Bootstrap ---------- */
document.addEventListener("DOMContentLoaded", async () => {
  initTheme();
  syncSfxUI();
  syncAmbientUI();
  // Kunci Auth Gate seketika (0ms) sebelum data JSON selesai dimuat bila belum login
  bindAuthModalEvents();
  updateAuthUI();
  if (!getActiveUser()) {
    openAuthModal("login");
  }
  initCloudAuthSync();
  if ($("#scratchpad-canvas")) {
    scratchpad = new ScratchpadController($("#scratchpad-canvas"));
  }
  try {
    const [idxRes, cRes, mRes] = await Promise.all([
      fetch("data/index.json").catch(() => null),
      fetch("catalog.json").catch(() => null),
      fetch("data/materials.json").catch(() => null),
    ]);
    if (idxRes && idxRes.ok) {
      const idx = await idxRes.json();
      BANK = { ...idx, split: true };
    } else {
      const qRes = await fetch("questions.json");
      const legacy = await qRes.json();
      BANK = { ...legacy, totalQuestions: (legacy.questions || []).length, split: false };
    }
    if (cRes && cRes.ok) {
      CATALOG = await cRes.json();
      FILE_BY_ID = new Map((CATALOG.files || []).map(f => [f.id, f]));
    }
    if (mRes && mRes.ok) {
      MATERIALS = await mRes.json();
      for (const f of MATERIALS.files || []) {
        if (!FILE_BY_ID.has(f.id)) FILE_BY_ID.set(f.id, f);
      }
    }
  } catch (e) {
    document.body.innerHTML = "<p style='padding:40px'>Gagal memuat bank soal. Buka situs ini lewat server lokal atau GitHub Pages.</p>";
    return;
  }

  const totalQ = BANK.totalQuestions ?? (BANK.questions || []).length;
  const statTotal = $("#stat-total");
  const statCatalog = $("#stat-catalog");
  const statPaired = $("#stat-paired");
  const navCat = $("#nav-catalog-count");
  statTotal.textContent = totalQ.toLocaleString("id-ID");
  statCatalog.textContent = CATALOG ? CATALOG.totalFiles.toLocaleString("id-ID") : "0";
  statPaired.textContent = CATALOG ? (CATALOG.pairedCount || 0).toLocaleString("id-ID") : "0";
  navCat.textContent = CATALOG ? String(CATALOG.totalFiles) : "0";
  [statTotal, statCatalog, statPaired, navCat].forEach(el => el?.classList.remove("skel-num"));

  // Navbar & SoundFX
  $("#brand-home").addEventListener("click", () => switchTab("home"));
  $$(".nav-tab").forEach(btn => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));
  $("#sfx-toggle")?.addEventListener("click", () => {
    SoundFX.toggle();
    syncSfxUI();
  });

  // 3D Preview Panel close
  $("#preview-close")?.addEventListener("click", () => {
    learningScene?.clearSelection();
  });

  // Target PTN & Tanggal UTBK editor
  const openTargetEditor = () => {
    const cur = getTargetPtn();
    $("#input-ptn").value = cur.ptn || "";
    $("#input-jurusan").value = cur.jurusan || "";
    $("#input-utbk-date").value = getUtbkDate();
    $("#target-editor").hidden = false;
    $("#input-ptn").focus();
  };
  $("#target-ptn-btn").addEventListener("click", openTargetEditor);
  $("#target-ptn-btn").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openTargetEditor(); } });
  $("#utbk-countdown")?.addEventListener("click", openTargetEditor);
  $("#save-target-ptn").addEventListener("click", () => {
    saveTargetPtn($("#input-ptn").value, $("#input-jurusan").value);
    saveUtbkDate($("#input-utbk-date").value);
    $("#target-editor").hidden = true;
    renderTargetPtn();
    showToast("✅ Target PTN & jadwal UTBK tersimpan!", "ok");
  });
  $("#cancel-target-ptn").addEventListener("click", () => { $("#target-editor").hidden = true; });

  // Hero & Subhub
  $("#hero-start-smart").addEventListener("click", () => {
    const rec = getSmartRecommendation();
    quizMode = "study";
    startDrill(rec.subtest.code, 5);
  });
  $("#hero-start-sprint")?.addEventListener("click", () => startSprint("MIX"));
  $("#hero-open-search")?.addEventListener("click", () => openQuickSearch());
  $("#hero-rank-pill")?.addEventListener("click", () => { SoundFX.click(); openAuthModal("auto"); });
  $("#claim-quests-btn")?.addEventListener("click", () => claimDailyQuestBonus());
  $("#btn-share-rapor")?.addEventListener("click", () => shareReportCardPng());
  $("#btn-share-result")?.addEventListener("click", () => shareReportCardPng());
  $("#btn-refresh-leaderboard")?.addEventListener("click", () => renderLeaderboardCard(true));
  initTargetPtnAutocomplete();
  initPomodoroWidget();
  bindQuickSearchEvents();
  bindFlashcardGestures();
  $("#home-basics-en")?.addEventListener("click", () => openBasicsTrack("en", "materi"));
  $("#home-basics-id")?.addEventListener("click", () => openBasicsTrack("id", "materi"));
  $("#home-basics-pu")?.addEventListener("click", () => openBasicsTrack("pu", "materi"));
  $("#home-basics-math")?.addEventListener("click", () => openBasicsTrack("math", "materi"));
  $("#go-quiz-hub").addEventListener("click", () => switchTab("quiz-hub"));
  $("#subhub-back").addEventListener("click", () => switchTab("home"));

  // Kelas Dasar Pemula controls
  $("#basics-subtabs")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".subhub-tab");
    if (!btn) return;
    SoundFX.click();
    basicsState.subtab = btn.dataset.bsub;
    renderBasicsTab();
  });
  $("#basics-vocab-mode")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    SoundFX.click();
    basicsState.vocabMode = btn.dataset.vmode;
    basicsState.vfcRevealed = false;
    renderBasicsVocab(TRACK_BY_ID[basicsState.trackId] || BEGINNER_TRACKS[0]);
  });
  $("#basics-vocab-search")?.addEventListener("input", (e) => {
    basicsState.vocabQuery = e.target.value;
    basicsState.vocabPage = 1;
    basicsState.duoRoundIdx = 0;
    basicsState.vfcIdx = 0;
    duoSession = null;
    renderBasicsVocab(TRACK_BY_ID[basicsState.trackId] || BEGINNER_TRACKS[0]);
  });
  $("#basics-vocab-unmastered")?.addEventListener("change", (e) => {
    basicsState.vocabUnmastered = Boolean(e.target.checked);
    basicsState.vocabPage = 1;
    basicsState.duoRoundIdx = 0;
    basicsState.vfcIdx = 0;
    duoSession = null;
    renderBasicsVocab(TRACK_BY_ID[basicsState.trackId] || BEGINNER_TRACKS[0]);
  });
  $("#basics-vocab-srs-due")?.addEventListener("change", (e) => {
    basicsState.vocabSrsDue = Boolean(e.target.checked);
    basicsState.vocabPage = 1;
    basicsState.duoRoundIdx = 0;
    basicsState.vfcIdx = 0;
    basicsState.vfcRevealed = false;
    duoSession = null;
    renderBasicsVocab(TRACK_BY_ID[basicsState.trackId] || BEGINNER_TRACKS[0]);
  });
  $("#basics-vocab-flip-mode")?.addEventListener("change", (e) => {
    basicsState.vocabFlipCards = Boolean(e.target.checked);
    SoundFX.click();
    renderBasicsVocab(TRACK_BY_ID[basicsState.trackId] || BEGINNER_TRACKS[0]);
  });
  document.addEventListener("keydown", (e) => {
    if (activeTab !== "basics" || basicsState.subtab !== "vocab" || basicsState.vocabMode !== "duo") return;
    if ($("#basics-duo-stage")?.hidden) return;
    const tag = (e.target?.tagName || "").toUpperCase();
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || e.target?.isContentEditable) return;
    const fb = $("#duo-feedback");
    if (e.key === "Enter") {
      if (fb && !fb.hidden) {
        e.preventDefault();
        $("#duo-fb-continue")?.click();
      } else if ($("#duo-intro-next")) {
        e.preventDefault();
        $("#duo-intro-next")?.click();
      }
      return;
    }
    if (e.key === " " && $("#duo-flip-toggle")) {
      e.preventDefault();
      $("#duo-flip-toggle")?.click();
      return;
    }
    if (/^[1-4]$/.test(e.key)) {
      const btn = $(`#duo-options .duo-opt-btn[data-oidx="${Number(e.key) - 1}"]`);
      if (btn && !btn.disabled) {
        e.preventDefault();
        btn.click();
      }
    }
  });

  // Backup Export / Import
  $("#btn-open-auth-from-rapor")?.addEventListener("click", () => openAuthModal("auto"));
  $("#btn-export-backup")?.addEventListener("click", () => {
    const payload = buildBackupPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `ruangsnbt-backup-${todayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    $("#backup-status").textContent = `Backup berhasil diunduh (${Object.keys(payload.entries).length} item tersimpan).`;
  });
  $("#btn-import-backup")?.addEventListener("click", () => $("#input-import-backup")?.click());
  $("#input-import-backup")?.addEventListener("change", async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const count = restoreBackupPayload(parsed);
      const savedTheme = readJson("snbt3d-theme", "light");
      applyTheme(savedTheme === "dark" ? "dark" : "light");
      SoundFX.setMuted(Boolean(readJson("snbt3d-sfx-muted", false)));
      syncSfxUI();
      refreshAfterAuthChange();
      $("#backup-status").textContent = `Restore berhasil! ${count} data progres dipulihkan.`;
      SoundFX.complete();
    } catch (err) {
      $("#backup-status").textContent = `Gagal import: ${err.message}`;
    } finally {
      e.target.value = "";
    }
  });

  // Tryout & Quiz Hub
  $("#tryout-format-toggle")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    SoundFX.click();
    tryoutFormat = btn.dataset.format;
    renderQuizHub();
  });
  $("#quiz-mode-toggle").addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    quizMode = btn.dataset.mode;
    renderQuizHub();
  });
  $("#start-tryout").addEventListener("click", startTryout);

  // Catalog
  $("#catalog-search").addEventListener("input", (e) => { catalogState.query = e.target.value; catalogState.limit = 24; renderCatalog(); });
  $("#catalog-folder-select").addEventListener("change", (e) => { catalogState.folder = e.target.value; catalogState.limit = 24; renderCatalog(); });
  $("#catalog-type-chips").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    catalogState.filter = btn.dataset.filter;
    catalogState.limit = 24;
    $$("#catalog-type-chips .chip").forEach(b => b.classList.toggle("selected", b === btn));
    renderCatalog();
  });
  $("#catalog-more").addEventListener("click", () => { catalogState.limit += 24; renderCatalog(); });

  // Quiz controls
  $("#bookmark-q")?.addEventListener("click", toggleQuizBookmark);
  $("#flag-q").addEventListener("click", toggleQuizFlag);
  $("#q-note-input")?.addEventListener("input", (e) => {
    if (!quiz) return;
    const q = quiz.questions[quiz.index];
    saveQuestionNote(q.id, e.target.value);
    $("#q-note-badge").hidden = !e.target.value.trim();
  });
  $("#toggle-scratchpad")?.addEventListener("click", toggleScratchpad);
  $("#sp-close")?.addEventListener("click", toggleScratchpad);
  $$(".sp-color").forEach(btn => btn.addEventListener("click", () => {
    if (!scratchpad) return;
    scratchpad.setColor(btn.dataset.color);
    $$(".sp-color").forEach(b => b.classList.toggle("active", b === btn));
    $("#sp-eraser")?.classList.remove("active");
  }));
  $("#sp-eraser")?.addEventListener("click", () => {
    if (!scratchpad) return;
    const on = !scratchpad.eraser;
    scratchpad.setEraser(on);
    $("#sp-eraser").classList.toggle("active", on);
  });
  $("#sp-undo")?.addEventListener("click", () => scratchpad?.undo());
  $("#sp-clear")?.addEventListener("click", () => scratchpad?.clear());
  $("#quiz-ambient-btn")?.addEventListener("click", () => { AmbientAudio.cycle(); syncAmbientUI(); });
  $("#viewer-ambient-btn")?.addEventListener("click", () => { AmbientAudio.cycle(); syncAmbientUI(); });

  $("#prev-q").addEventListener("click", () => { if (quiz && quiz.index > 0) { quiz.index--; renderQuestion(); } });
  $("#next-q").addEventListener("click", () => {
    if (!quiz) return;
    if (quiz.index < quiz.questions.length - 1) { quiz.index++; renderQuestion(); }
    else finishQuiz();
  });
  $("#mq-prev")?.addEventListener("click", () => $("#prev-q")?.click());
  $("#mq-next")?.addEventListener("click", () => $("#next-q")?.click());
  $("#mq-num-btn")?.addEventListener("click", () => {
    SoundFX.click();
    $("#num-panel")?.classList.toggle("mobile-sheet-open");
  });
  $("#mq-num-close")?.addEventListener("click", () => {
    $("#num-panel")?.classList.remove("mobile-sheet-open");
  });
  $("#finish-quiz").addEventListener("click", () => finishQuiz());
  $("#quit-quiz").addEventListener("click", exitWorkspace);
  $("#retry-quiz").addEventListener("click", () => {
    if (lastQuizCfg?.isUtbkBlock) startBlockedUtbk(tryoutBlockPreset);
    else if (lastQuizCfg?.isBeginnerQuiz) startQuiz({ ...lastQuizCfg, questions: shuffle(lastQuizCfg.questions) });
    else if (lastQuizCfg?.isSprint) startSprint(lastQuizCfg.key === "SPRINT" ? "MIX" : lastQuizCfg.key);
    else if (lastQuizCfg && BANK.subtests.some(s => s.code === lastQuizCfg.key)) startDrill(lastQuizCfg.key);
    else startTryout();
  });
  $("#back-home").addEventListener("click", () => switchTab("home"));

  // Viewer controls
  $("#quit-viewer").addEventListener("click", exitWorkspace);
  $("#viewer-iframe").addEventListener("load", () => { $("#iframe-loading").style.display = "none"; });
  $("#viewer-pair-switch").addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    loadViewerSide(btn.dataset.side);
  });
  $("#viewer-fav-btn").addEventListener("click", () => {
    if (!viewer) return;
    const on = toggleFavorite(viewer.soalFile.id);
    $("#viewer-fav-btn").classList.toggle("active", on);
  });
  $("#viewer-timer-toggle").addEventListener("click", toggleViewerTimer);
  $("#viewer-timer-reset").addEventListener("click", resetViewerTimer);
  $("#ljk-timer-preset").addEventListener("change", resetViewerTimer);
  $("#viewer-toggle-ljk").addEventListener("click", () => {
    const hidden = $("#viewer-body").classList.toggle("ljk-hidden");
    $("#viewer-toggle-ljk").textContent = hidden ? "Tampilkan LJK" : "Sembunyikan LJK";
  });
  $("#viewer-focus-btn").addEventListener("click", () => {
    const on = document.body.classList.toggle("focus-mode");
    $("#viewer-focus-btn").textContent = on ? "Keluar Fokus" : "Fokus";
  });
  $("#ljk-count-select").addEventListener("change", (e) => {
    if (!viewer) return;
    viewer.count = Number(e.target.value) || 20;
    saveLjkState();
    renderLjkRows();
  });
  $("#ljk-rows").addEventListener("click", (e) => {
    if (!viewer) return;
    const optBtn = e.target.closest(".ljk-opt");
    if (optBtn) {
      const n = Number(optBtn.dataset.n), l = optBtn.dataset.l;
      viewer.answers[n] = viewer.answers[n] === l ? null : l;
      saveLjkState();
      renderLjkRows();
      return;
    }
    const numEl = e.target.closest(".ljk-num");
    if (numEl) {
      const n = Number(numEl.closest(".ljk-row").dataset.n);
      viewer.flags[n] = !viewer.flags[n];
      saveLjkState();
      renderLjkRows();
    }
  });
  $("#ljk-grade-btn").addEventListener("click", gradeLjk);
  $("#ljk-clear-grade").addEventListener("click", () => {
    if (!viewer) return;
    viewer.keyMap = null;
    $("#ljk-key-input").value = "";
    $("#ljk-grade-result").textContent = "";
    saveLjkState();
    renderLjkRows();
  });
  $("#ljk-reset-btn").addEventListener("click", () => {
    if (!viewer) return;
    viewer.answers = {}; viewer.flags = {}; viewer.keyMap = null;
    $("#ljk-grade-result").textContent = "";
    saveLjkState();
    renderLjkRows();
  });
  $("#ljk-done-btn").addEventListener("click", () => {
    if (!viewer) return;
    const answered = Object.values(viewer.answers).filter(Boolean).length;
    markPackageDone(viewer.soalFile.id, { answered, total: viewer.count });
    addDailyProgress(5);
    addXp(50);
    exitWorkspace();
  });

  updateAuthUI();
  renderDashboard();
  initScene();

  // Pastikan Auth Gate tetap terkunci bila belum ada sesi aktif (tanpa mereset tab bila modal sudah terbuka)
  if (!getActiveUser() && $("#auth-modal")?.hidden) {
    openAuthModal("login");
  }

  // Daftarkan PWA Service Worker agar 4.337 soal + Cheat Sheet bisa offline
  if ("serviceWorker" in navigator && (location.protocol === "https:" || location.hostname === "localhost" || location.hostname === "127.0.0.1")) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }
});

/* ---------- Akun Lokal (@username + PIN), Multi-Akun & Kode Sync ---------- */
let authModalMode = "login";
let authRegAvatar = AVATARS[0];
let authEditAvatar = AVATARS[0];

function showAuthFeedback(msg, isError = true) {
  const el = $("#auth-feedback");
  if (!el) return;
  if (!msg) { el.hidden = true; el.textContent = ""; return; }
  el.hidden = false;
  el.className = `auth-feedback ${isError ? "err" : "ok"}`;
  el.textContent = msg;
}

function renderAvatarElement(el, user, imgClass) {
  if (!el) return;
  el.textContent = "";
  const url = String(user?.photoURL || "").trim();
  const hasPhoto = user?.provider === "google" && /^https:\/\//i.test(url) && user?.avatar === AVATARS[0];
  if (hasPhoto) {
    const img = document.createElement("img");
    img.src = url;
    img.alt = user.displayName || user.username || "Avatar";
    img.className = imgClass;
    img.referrerPolicy = "no-referrer";
    img.onerror = () => { el.textContent = user.avatar || AVATARS[0]; };
    el.appendChild(img);
    return;
  }
  el.textContent = user?.avatar || AVATARS[0];
}

function updateAuthUI() {
  const user = getActiveUser();
  const navBtn = $("#auth-nav-btn");
  const navAv = $("#auth-nav-avatar");
  const navLbl = $("#auth-nav-label");
  const heroGreet = $("#hero-greeting");

  if (user) {
    navBtn?.classList.add("logged-in");
    renderAvatarElement(navAv, user, "auth-nav-photo");
    if (navLbl) navLbl.textContent = `@${user.username}`;
    if (heroGreet) heroGreet.textContent = `Halo, ${user.displayName}! Siap belajar hari ini?`;
  } else {
    navBtn?.classList.remove("logged-in");
    if (navAv) navAv.textContent = "🔒";
    if (navLbl) navLbl.textContent = "Masuk";
    if (heroGreet) heroGreet.textContent = "Halo, Pejuang PTN! Masuk dulu untuk mulai belajar.";
  }
  updateTopStatsUI();
  updateCloudStatusBadge();
}

function refreshAfterAuthChange() {
  updateAuthUI();
  updateTopStatsUI();
  if (quiz || viewer) exitWorkspace();
  if (!BANK) return;
  renderDashboard();
  if (activeTab === "basics") renderBasicsTab();
  if (activeTab === "quiz-hub") renderQuizHub();
  if (activeTab === "catalog") renderCatalog();
  if (activeTab === "progress") renderProgressTab();
  if (currentSubhubCode) openSubtestHub(currentSubhubCode);
  window.__refreshSceneLabels?.();
}

function renderAvatarPicker(containerSel, selected, onPick) {
  const box = $(containerSel);
  if (!box) return;
  box.innerHTML = AVATARS.map(av =>
    `<button class="avatar-opt ${av === selected ? "selected" : ""}" data-av="${av}" type="button" aria-label="Pilih avatar ${av}">${av}</button>`
  ).join("");
  box.querySelectorAll(".avatar-opt").forEach(btn => {
    btn.addEventListener("click", () => {
      SoundFX.click();
      onPick(btn.dataset.av);
      renderAvatarPicker(containerSel, btn.dataset.av, onPick);
    });
  });
}

function renderSavedAccountsPicker() {
  const list = listAccounts();
  const wrap = $("#auth-saved-wrap");
  const box = $("#auth-saved-list");
  if (!wrap || !box) return;
  if (!list.length) {
    wrap.hidden = true;
    return;
  }
  wrap.hidden = false;
  box.innerHTML = list.map(a =>
    `<button class="auth-saved-chip" data-uname="${escHtml(a.username)}" type="button">${escHtml(a.avatar)} @${escHtml(a.username)} <small>${a.stats.xp.toLocaleString("id-ID")} XP</small></button>`
  ).join("");
  box.querySelectorAll(".auth-saved-chip").forEach(btn => {
    btn.addEventListener("click", () => {
      SoundFX.click();
      $("#auth-login-user").value = btn.dataset.uname;
      $("#auth-login-pin").focus();
      showAuthFeedback("");
    });
  });
}

function setAuthFormMode(mode) {
  authModalMode = mode;
  showAuthFeedback("");
  $$("#auth-mode-tabs .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.amode === mode));
  $("#auth-panel-login").hidden = mode !== "login";
  $("#auth-panel-register").hidden = mode !== "register";
  $("#auth-panel-sync").hidden = mode !== "sync";
  if (mode === "login") renderSavedAccountsPicker();
  if (mode === "register") {
    renderAvatarPicker("#auth-reg-avatars", authRegAvatar, (av) => { authRegAvatar = av; });
    const migWrap = $("#auth-reg-migrate-wrap");
    if (migWrap) migWrap.hidden = Boolean(getActiveUser()) || !hasGuestProgress();
  }
}

function updateCloudStatusBadge(state = getCloudSyncState()) {
  const navDot = $("#nav-sync-dot");
  const user = getActiveUser();
  if (navDot) {
    navDot.hidden = !user;
    if (user) {
      const dotCls = state.uid && state.status === "synced"
        ? "synced"
        : state.status === "syncing"
          ? "syncing"
          : (state.status === "offline" || state.status === "error") ? "offline" : "";
      navDot.className = `nav-sync-dot ${dotCls}`.trim();
      navDot.title = dotCls === "synced"
        ? "Tersinkron ke Firebase Cloud"
        : dotCls === "syncing" ? "Menyinkronkan ke Firebase…" : "Mode lokal / offline";
    }
  }

  const badge = $("#prof-cloud-badge");
  const timeEl = $("#prof-cloud-time");
  if (!badge || !timeEl) return;
  if (state.uid && state.status === "synced") {
    badge.className = "pill ok";
    badge.textContent = "☁️ Tersinkron Firebase";
    const t = state.lastSyncedAt ? new Date(state.lastSyncedAt).toLocaleTimeString("id-ID") : "baru saja";
    timeEl.textContent = `Terakhir tersinkron ke Cloud Firestore pukul ${t}. Login di HP atau Laptop dengan @username yang sama langsung membawa semua progresmu!`;
  } else if (state.status === "syncing") {
    badge.className = "pill teal";
    badge.textContent = "☁️ Menyinkronkan…";
    timeEl.textContent = "Sedang menyinkronkan data ke Firebase Cloud Firestore…";
  } else if (state.status === "error") {
    badge.className = "pill orange";
    badge.textContent = "⚠️ Mode Lokal (Sync Tertunda)";
    timeEl.textContent = state.lastError || "Progres tetap aman di perangkat ini dan akan disinkronkan saat online.";
  } else if (state.status === "offline") {
    badge.className = "pill muted";
    badge.textContent = "📶 Mode Offline";
    timeEl.textContent = "Progres tersimpan lokal di perangkat. Sinkronisasi cloud berlanjut saat online.";
  } else {
    badge.className = "pill info";
    badge.textContent = "💾 Akun Lokal";
    timeEl.textContent = "Akun ini berjalan lokal. Keluar lalu daftar/masuk ulang saat online untuk menghubungkan ke Firebase Cloud.";
  }
}

function initCloudAuthSync() {
  onCloudSyncStatus((st) => updateCloudStatusBadge(st));
  subscribeCloudAuth((session, meta = {}) => {
    if (!session) {
      if (!getActiveUser() && !meta?.offline && $("#auth-modal")?.hidden) {
        openAuthModal("login");
      }
      return;
    }
    upsertCloudSessionAccount({
      username: session.username,
      displayName: session.displayName,
      avatar: session.avatar,
      provider: session.provider || "password",
      email: session.email || "",
      photoURL: session.photoURL || "",
    });
    if (session.progress) {
      applyUserProgressEntries(session.username, session.progress);
    }
    closeAuthModal(true);
    refreshAfterAuthChange();
    if (!session.existsInCloud) scheduleCloudPush(true);
  });
}

function renderProfileModalView() {
  const user = getActiveUser();
  if (!user) return;
  renderAvatarElement($("#prof-avatar"), user, "prof-avatar-img");
  $("#prof-name").textContent = user.displayName;
  $("#prof-handle").textContent = user.email && user.provider === "google"
    ? `@${user.username} • ${user.email}`
    : `@${user.username}`;
  const provBadge = $("#prof-provider-badge");
  if (provBadge) {
    const isGoogle = user.provider === "google";
    provBadge.hidden = !isGoogle;
    provBadge.textContent = isGoogle ? "Google" : "";
  }
  const pwFields = $("#prof-pw-fields");
  const googlePwNote = $("#prof-google-pw-note");
  if (pwFields) pwFields.hidden = user.provider === "google";
  if (googlePwNote) googlePwNote.hidden = user.provider !== "google";

  $("#prof-xp").textContent = `${getXp().toLocaleString("id-ID")} XP`;
  const doneLessons = Object.keys(getDoneLessons()).length;
  const totalLessons = BEGINNER_TRACKS.reduce((sum, t) => sum + (t.lessons?.length || 0), 0);
  const knownVocab = Object.keys(getKnownVocab()).length;
  $("#prof-lessons").textContent = `${doneLessons}/${totalLessons}`;
  $("#prof-vocab").textContent = knownVocab.toLocaleString("id-ID");

  $("#prof-edit-name").value = user.displayName;
  $("#prof-cur-pin").value = "";
  $("#prof-new-pin").value = "";
  $("#prof-edit-msg").textContent = "";
  $("#prof-sync-msg").textContent = "";
  $("#prof-sync-output").hidden = true;
  authEditAvatar = user.avatar;
  renderAvatarPicker("#prof-edit-avatars", authEditAvatar, (av) => { authEditAvatar = av; });
  updateCloudStatusBadge();
}

function openAuthModal(mode = "auto") {
  const modal = $("#auth-modal");
  if (!modal) return;
  const user = getActiveUser();
  const isLocked = !user;
  const showProfile = mode === "auto" && Boolean(user);

  modal.classList.toggle("locked", isLocked);
  $("#auth-dialog")?.classList.toggle("split-mode", isLocked);
  const showcase = $("#auth-showcase");
  if (showcase) showcase.hidden = !isLocked;
  document.body.classList.toggle("auth-gate-locked", isLocked);
  const closeBtn = $("#auth-close-btn");
  if (closeBtn) closeBtn.hidden = isLocked;

  $("#auth-form-view").hidden = showProfile;
  $("#auth-profile-view").hidden = !showProfile;

  if (showProfile) {
    renderProfileModalView();
  } else {
    const backBtn = $("#auth-back-to-prof");
    if (backBtn) backBtn.hidden = isLocked;
    const cancelBtn = $("#auth-cancel-switch-btn");
    if (cancelBtn) cancelBtn.hidden = isLocked;
    const gateNote = $("#auth-gate-note");
    if (gateNote) gateNote.hidden = !isLocked;
    const defaultMode = mode === "auto" ? "login" : mode;
    setAuthFormMode(defaultMode);
  }
  modal.hidden = false;
}

function closeAuthModal(markSeen = true) {
  // Jangan pernah izinkan menutup modal bila belum login (mode tamu dinonaktifkan)
  if (!getActiveUser()) return;
  const modal = $("#auth-modal");
  if (modal) {
    modal.hidden = true;
    modal.classList.remove("locked");
  }
  document.body.classList.remove("auth-gate-locked");
  if (markSeen) markAuthPromptSeen();
}

function bindAuthModalEvents() {
  $("#auth-nav-btn")?.addEventListener("click", () => { SoundFX.click(); openAuthModal("auto"); });
  $("#auth-close-btn")?.addEventListener("click", () => closeAuthModal(true));
  $("#auth-cancel-switch-btn")?.addEventListener("click", () => { SoundFX.click(); closeAuthModal(true); });
  $("#auth-modal")?.addEventListener("click", (e) => {
    if (e.target === $("#auth-modal") && getActiveUser()) closeAuthModal(true);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !$("#auth-modal")?.hidden && getActiveUser()) closeAuthModal(true);
  });

  // 1-Klik Login / Daftar dengan Google (Firebase Auth)
  $("#auth-google-btn")?.addEventListener("click", async () => {
    SoundFX.click();
    const btn = $("#auth-google-btn");
    const lbl = $("#auth-google-label");
    btn.disabled = true;
    if (lbl) lbl.textContent = "Menghubungkan ke Google…";
    showAuthFeedback("");

    try {
      const res = await cloudSignInWithGoogle();
      if (res.redirecting) {
        if (lbl) lbl.textContent = "Mengalihkan ke Google…";
        return;
      }
      if (res.ok && res.user) {
        upsertCloudSessionAccount({
          username: res.user.username,
          displayName: res.user.displayName,
          avatar: res.user.avatar,
          provider: "google",
          email: res.user.email,
          photoURL: res.user.photoURL,
        });
        if (res.progress) {
          applyUserProgressEntries(res.user.username, res.progress);
        }
        SoundFX.complete();
        if (res.isNewUser) launchConfetti();
        closeAuthModal(true);
        refreshAfterAuthChange();
        return;
      }
      showAuthFeedback(res.error || "Gagal masuk dengan Google.", true);
      SoundFX.wrong?.();
    } finally {
      btn.disabled = false;
      if (lbl) lbl.textContent = "Lanjutkan dengan Google";
    }
  });

  $("#auth-mode-tabs")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    SoundFX.click();
    setAuthFormMode(btn.dataset.amode);
  });

  $("#auth-back-to-prof")?.addEventListener("click", () => {
    SoundFX.click();
    openAuthModal("auto");
  });

  // Login Form (Firebase Auth + Cloud Firestore, fallback lokal saat offline)
  $("#auth-login-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const uCheck = normalizeUsername($("#auth-login-user").value);
    if (!uCheck.ok) { showAuthFeedback(uCheck.error, true); return; }
    const pCheck = validatePin($("#auth-login-pin").value);
    if (!pCheck.ok) { showAuthFeedback(pCheck.error, true); return; }

    const btn = $("#auth-login-submit");
    btn.disabled = true;
    btn.textContent = "Masuk ke Firebase…";
    showAuthFeedback("");

    try {
      const cloudRes = await cloudLogin({ username: uCheck.username, password: pCheck.pin });
      if (cloudRes.ok) {
        upsertCloudSessionAccount({
          username: cloudRes.user.username,
          displayName: cloudRes.user.displayName,
          avatar: cloudRes.user.avatar,
          pin: pCheck.pin,
        });
        if (cloudRes.progress) {
          applyUserProgressEntries(cloudRes.user.username, cloudRes.progress);
        }
        $("#auth-login-pin").value = "";
        SoundFX.complete();
        closeAuthModal(true);
        refreshAfterAuthChange();
        if (!cloudRes.existsInCloud) scheduleCloudPush(true);
        return;
      }
      // Jika perangkat offline, coba login lokal dari cache perangkat
      if (cloudRes.offline) {
        const localRes = loginAccount({ username: uCheck.username, pin: pCheck.pin });
        if (localRes.ok) {
          $("#auth-login-pin").value = "";
          SoundFX.complete();
          closeAuthModal(true);
          refreshAfterAuthChange();
          return;
        }
      }
      showAuthFeedback(cloudRes.error || "Gagal masuk.", true);
      SoundFX.wrong?.();
    } finally {
      btn.disabled = false;
      btn.textContent = "Masuk Sekarang";
    }
  });

  // Register Form (Buat akun Firebase Auth + simpan awal ke Cloud Firestore)
  $("#auth-reg-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const uCheck = normalizeUsername($("#auth-reg-user").value);
    if (!uCheck.ok) { showAuthFeedback(uCheck.error, true); return; }
    const pCheck = validatePin($("#auth-reg-pin").value);
    if (!pCheck.ok) { showAuthFeedback(pCheck.error, true); return; }

    const shouldMigrate = !getActiveUser() && Boolean($("#auth-reg-migrate")?.checked);
    const displayName = String($("#auth-reg-name").value || "").trim().slice(0, 32) || uCheck.username;
    const btn = $("#auth-reg-submit");
    btn.disabled = true;
    btn.textContent = "Mendaftarkan ke Firebase…";
    showAuthFeedback("");

    try {
      // Siapkan progres migrasi tamu bila dicentang
      const guestSeed = {};
      if (shouldMigrate) {
        const tmpKeys = ["xp", "best", "attempts", "daily", "target", "utbk-date", "favs", "done-pkgs", "seen", "mistakes", "qbookmarks", "qnotes", "flashcards", "lessons-done", "vocab-known", "last"];
        for (const k of tmpKeys) {
          const raw = localStorage.getItem(`snbt3d-${k}`);
          if (raw != null) guestSeed[k] = raw;
        }
      }
      const seedXp = Number(JSON.parse(guestSeed.xp || "0")) || 0;
      const seedStreak = shouldMigrate ? computeStreak().streak : 0;

      const cloudRes = await cloudRegister({
        username: uCheck.username,
        displayName,
        password: pCheck.pin,
        avatar: authRegAvatar,
        xp: seedXp,
        streak: seedStreak,
        progress: guestSeed,
      });

      if (cloudRes.ok) {
        upsertCloudSessionAccount({
          username: uCheck.username,
          displayName,
          avatar: authRegAvatar,
          pin: pCheck.pin,
          migrateGuest: shouldMigrate,
        });
        $("#auth-reg-user").value = "";
        $("#auth-reg-name").value = "";
        $("#auth-reg-pin").value = "";
        SoundFX.complete();
        launchConfetti();
        closeAuthModal(true);
        refreshAfterAuthChange();
        return;
      }

      if (cloudRes.offline) {
        const localRes = registerAccount({
          username: uCheck.username,
          displayName,
          pin: pCheck.pin,
          avatar: authRegAvatar,
          migrateGuest: shouldMigrate,
        });
        if (localRes.ok) {
          $("#auth-reg-user").value = "";
          $("#auth-reg-name").value = "";
          $("#auth-reg-pin").value = "";
          SoundFX.complete();
          launchConfetti();
          closeAuthModal(true);
          refreshAfterAuthChange();
          return;
        }
      }
      showAuthFeedback(cloudRes.error || "Gagal membuat akun.", true);
      SoundFX.wrong?.();
    } finally {
      btn.disabled = false;
      btn.textContent = "Buat Akun & Mulai Belajar";
    }
  });

  // Sync Code Import Form (Cadangan Offline)
  $("#auth-sync-form")?.addEventListener("submit", (e) => {
    e.preventDefault();
    const res = importAccountSyncCode($("#auth-sync-in-input").value);
    if (!res.ok) {
      showAuthFeedback(res.error, true);
      SoundFX.wrong?.();
      return;
    }
    $("#auth-sync-in-input").value = "";
    SoundFX.complete();
    launchConfetti();
    closeAuthModal(true);
    refreshAfterAuthChange();
  });

  // Manual Cloud Sync button
  $("#prof-sync-now-btn")?.addEventListener("click", async () => {
    const user = getActiveUser();
    if (!user) return;
    const btn = $("#prof-sync-now-btn");
    btn.disabled = true;
    btn.textContent = "Menyinkronkan…";
    try {
      const { streak } = computeStreak();
      const xp = getXp();
      const rank = computeStudentRank(xp);
      const t = getTargetPtn();
      const res = await cloudPushProgress({
        username: user.username,
        displayName: user.displayName,
        avatar: user.avatar,
        xp,
        streak,
        level: rank.level,
        targetPtn: [t.ptn, t.jurusan].filter(Boolean).join(" - ").slice(0, 48),
        progress: collectUserProgressEntries(user.username),
      });
      if (res.ok) {
        SoundFX.correct(2);
        showToast("☁️ Progres tersinkron ke Firebase Cloud!", "ok");
      }
      updateCloudStatusBadge();
    } finally {
      btn.disabled = false;
      btn.textContent = "Sinkronkan Sekarang";
    }
  });

  // Profile Edit Form (Sync ke lokal + Cloud Firestore + ubah password Firebase Auth)
  $("#prof-edit-form")?.addEventListener("submit", async (e) => {
    e.preventDefault();
    const curUser = getActiveUser();
    if (!curUser) return;
    const displayName = $("#prof-edit-name").value;
    const currentPin = $("#prof-cur-pin").value;
    const newPin = $("#prof-new-pin").value;
    const msgEl = $("#prof-edit-msg");

    if (newPin && newPin.trim()) {
      const pCheck = validatePin(newPin);
      if (!pCheck.ok) { msgEl.textContent = `❌ ${pCheck.error}`; return; }
    }

    const btn = $("#prof-save-btn");
    btn.disabled = true;
    btn.textContent = "Menyimpan…";
    try {
      const { streak } = computeStreak();
      const cloudRes = await cloudUpdateProfile({
        username: curUser.username,
        displayName,
        avatar: authEditAvatar,
        xp: getXp(),
        streak,
        progress: collectUserProgressEntries(curUser.username),
        currentPin,
        newPin,
      });
      if (!cloudRes.ok && !cloudRes.skipped) {
        msgEl.textContent = `❌ ${cloudRes.error}`;
        return;
      }
      const localRes = updateProfile({ displayName, avatar: authEditAvatar, currentPin, newPin });
      if (!localRes.ok && !cloudRes.ok) {
        msgEl.textContent = `❌ ${localRes.error}`;
        return;
      }
      msgEl.textContent = "✅ Profil berhasil diperbarui & disinkronkan ke Firebase!";
      SoundFX.correct(2);
      renderProfileModalView();
      updateAuthUI();
    } finally {
      btn.disabled = false;
      btn.textContent = "Simpan Perubahan";
    }
  });

  // Profile Copy Sync Code (Cadangan Offline)
  $("#prof-copy-sync")?.addEventListener("click", async () => {
    const res = exportAccountSyncCode();
    const msgEl = $("#prof-sync-msg");
    const outEl = $("#prof-sync-output");
    if (!res.ok) {
      msgEl.textContent = `❌ ${res.error}`;
      return;
    }
    outEl.hidden = false;
    outEl.value = res.code;
    outEl.select();
    try {
      await navigator.clipboard.writeText(res.code);
      msgEl.textContent = `✅ Kode Sync berhasil disalin (${res.keyCount} data progres)!`;
    } catch {
      msgEl.textContent = `Kode Sync siap (${res.keyCount} data progres) — salin teks di kotak atas.`;
    }
    SoundFX.correct(1);
  });

  // Switch / Add Account & Logout
  $("#prof-switch-btn")?.addEventListener("click", () => {
    SoundFX.click();
    openAuthModal(listAccounts().length > 1 ? "login" : "register");
  });
  $("#prof-logout-btn")?.addEventListener("click", async () => {
    SoundFX.click();
    scheduleCloudPush(true);
    await cloudLogout();
    logoutToGuest();
    refreshAfterAuthChange();
    openAuthModal("login");
  });
}

/* ---------- 3D Flip + Touch Swipe Gestures untuk Flashcard Vocab ---------- */
function bindFlashcardGestures() {
  const card = $("#vfc-card");
  if (!card || card.dataset.swipeBound === "1") return;
  card.dataset.swipeBound = "1";

  let startX = 0;
  let startY = 0;
  let dx = 0;
  let dragging = false;
  let moved = false;

  card.addEventListener("pointerdown", (e) => {
    if (e.target.closest("button, a, input")) return;
    startX = e.clientX;
    startY = e.clientY;
    dx = 0;
    moved = false;
    dragging = true;
    card.classList.add("is-dragging");
  });

  card.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const curDx = e.clientX - startX;
    const curDy = e.clientY - startY;
    if (!moved && Math.abs(curDy) > Math.abs(curDx) && Math.abs(curDy) > 12) {
      dragging = false;
      card.classList.remove("is-dragging");
      card.style.transform = "";
      return;
    }
    if (Math.abs(curDx) > 8) moved = true;
    dx = curDx;
    card.style.transform = `translateX(${dx}px) rotate(${(dx * 0.045).toFixed(2)}deg)`;
    const ratio = Math.min(1, Math.abs(dx) / 85);
    const likeStamp = $("#vfc-stamp-like");
    const againStamp = $("#vfc-stamp-again");
    if (dx > 16) {
      card.classList.add("swipe-like");
      card.classList.remove("swipe-again");
      if (likeStamp) likeStamp.style.opacity = String(ratio);
      if (againStamp) againStamp.style.opacity = "0";
    } else if (dx < -16) {
      card.classList.add("swipe-again");
      card.classList.remove("swipe-like");
      if (againStamp) againStamp.style.opacity = String(ratio);
      if (likeStamp) likeStamp.style.opacity = "0";
    } else {
      card.classList.remove("swipe-like", "swipe-again");
      if (likeStamp) likeStamp.style.opacity = "0";
      if (againStamp) againStamp.style.opacity = "0";
    }
  });

  const finishDrag = () => {
    if (!dragging) return;
    dragging = false;
    card.classList.remove("is-dragging", "swipe-like", "swipe-again");
    const likeStamp = $("#vfc-stamp-like");
    const againStamp = $("#vfc-stamp-again");
    if (likeStamp) likeStamp.style.opacity = "0";
    if (againStamp) againStamp.style.opacity = "0";

    if (dx > 75) {
      card.style.transform = "";
      $("#vfc-known")?.click();
      return;
    }
    if (dx < -75) {
      card.style.transform = "";
      $("#vfc-again")?.click();
      return;
    }
    card.style.transform = "";
    if (!moved && !basicsState.vfcRevealed) {
      $("#vfc-reveal")?.click();
    }
  };

  card.addEventListener("pointerup", finishDrag);
  card.addEventListener("pointercancel", finishDrag);
  card.addEventListener("keydown", (e) => {
    if (e.key === " " || e.key === "Enter") {
      e.preventDefault();
      if (!basicsState.vfcRevealed) $("#vfc-reveal")?.click();
      else $("#vfc-known")?.click();
    }
  });
}

/* ---------- Pencarian Cepat Global (Ctrl+K / /) ---------- */
let qsearchItems = [];
let qsearchActiveIdx = 0;

function openQuickSearch() {
  if (!getActiveUser()) return;
  const modal = $("#qsearch-modal");
  if (!modal) return;
  modal.hidden = false;
  const inp = $("#qsearch-input");
  if (inp) {
    inp.value = "";
    inp.focus();
  }
  qsearchActiveIdx = 0;
  // Pastikan bank vocab ter-load di latar belakang agar pencarian 4.799 kartu langsung lengkap
  BEGINNER_TRACKS.forEach(t => ensureTrackVocab(t));
  renderQuickSearchResults("");
}

function closeQuickSearch() {
  const modal = $("#qsearch-modal");
  if (modal) modal.hidden = true;
}

function renderQuickSearchResults(rawQuery) {
  const box = $("#qsearch-results");
  const cntEl = $("#qsearch-count");
  if (!box) return;
  const q = String(rawQuery || "").trim().toLowerCase();
  const hits = [];

  if (!q) {
    hits.push(
      { ic: "🇬🇧", title: "Kelas Dasar Bahasa Inggris (12 Bab + Oxford 3000)", sub: "Buka materi pemula & 2.997 kosakata", badge: "Kelas Dasar", run: () => openBasicsTrack("en", "materi") },
      { ic: "🇮🇩", title: "Kelas Dasar Bahasa Indonesia (1.010 Kata Baku KBBI V)", sub: "Ejaan PUEBI, kata baku A–Z, serapan & majas", badge: "Kelas Dasar", run: () => openBasicsTrack("id", "vocab") },
      { ic: "🧠", title: "Kelas Dasar Penalaran Umum (12 Bab + 231 Pola Logika)", sub: "Silogisme, deduktif, induktif & deret angka", badge: "Kelas Dasar", run: () => openBasicsTrack("pu", "materi") },
      { ic: "🧮", title: "Kelas Dasar Matematika Pemula PK & PM (12 Bab + 210 Rumus)", sub: "Pecahan, persen, aljabar, eksponen, kuadrat, peluang & PM", badge: "Kelas Dasar", run: () => openBasicsTrack("math", "materi") },
      { ic: "🏆", title: "Tryout Campuran & Blok 7 Subtes Resmi UTBK", sub: "Simulasi timer hitung mundur & estimasi skor", badge: "Tryout", run: () => switchTab("quiz-hub") },
      { ic: "📄", title: "Bank Modul 1.498 PDF & PPTX Google Drive", sub: "Kerjakan soal asli berdampingan dengan LJK", badge: "Modul", run: () => switchTab("catalog") },
    );
  } else {
    // 1. Cari di 36 Bab Kelas Dasar
    for (const track of BEGINNER_TRACKS) {
      track.lessons.forEach((les, idx) => {
        if (hits.length >= 16) return;
        const hay = `${les.title} ${les.summary} ${track.title}`.toLowerCase();
        if (hay.includes(q)) {
          hits.push({
            ic: "📘",
            title: `Bab ${les.num ?? (idx + 1)}: ${les.title}`,
            sub: `${track.code || track.title} • ${les.summary}`,
            badge: "Bab Dasar",
            run: () => {
              basicsState.trackId = track.id;
              basicsState.subtab = "materi";
              basicsState.lessonIdx = idx;
              switchTab("basics");
            },
          });
        }
      });
    }

    // 2. Cari di 4.799 Kartu Vocab / Kata Baku / Pola PU / Rumus Matematika
    let vocabHits = 0;
    for (const track of BEGINNER_TRACKS) {
      for (const v of track.vocab || []) {
        if (vocabHits >= 6 || hits.length >= 16) break;
        const hay = `${v.term} ${v.meaning} ${v.category}`.toLowerCase();
        if (hay.includes(q)) {
          vocabHits++;
          hits.push({
            ic: "🗂️",
            title: `${v.term} — ${v.meaning}`,
            sub: `${track.code || track.title} • ${v.category}`,
            badge: "Kartu",
            run: () => {
              basicsState.trackId = track.id;
              basicsState.subtab = "vocab";
              basicsState.vocabQuery = v.term;
              basicsState.vocabMode = "list";
              basicsState.vocabPage = 1;
              switchTab("basics");
              const inp = $("#basics-vocab-search");
              if (inp) inp.value = v.term;
            },
          });
        }
      }
    }

    // 3. Cari di Rumus Cepat / Cheat Sheet 7 Subtes
    for (const [code, items] of Object.entries(CHEATSHEETS || {})) {
      for (const cs of items || []) {
        if (hits.length >= 16) break;
        const hay = `${cs.title} ${cs.formula || ""} ${cs.tip || ""} ${code}`.toLowerCase();
        if (hay.includes(q)) {
          hits.push({
            ic: "⚡",
            title: `${code}: ${cs.title}`,
            sub: cs.tip || cs.formula || "Rumus cepat & konsep inti",
            badge: "Rumus",
            run: () => openSubtestHub(code, "materi"),
          });
        }
      }
    }

    // 4. Cari di 1.498 Modul Drive
    let modHits = 0;
    for (const f of CATALOG?.files || []) {
      if (modHits >= 5 || hits.length >= 18) break;
      const hay = `${f.title} ${f.folder || ""} ${f.subtest || ""}`.toLowerCase();
      if (hay.includes(q)) {
        modHits++;
        hits.push({
          ic: "📄",
          title: f.title,
          sub: `${f.subtest} • ${f.folder || "Google Drive"}`,
          badge: f.ext || "PDF",
          run: () => openViewer(f),
        });
      }
    }
  }

  qsearchItems = hits;
  qsearchActiveIdx = 0;
  if (cntEl) cntEl.textContent = q ? `${hits.length} hasil ditemukan` : "Pintasan cepat RuangSNBT";

  if (!hits.length) {
    box.innerHTML = `<div class="qsearch-empty">Tidak ada hasil untuk "<strong>${escHtml(rawQuery)}</strong>". Coba kata lain seperti <em>however</em>, <em>apotek</em>, <em>silogisme</em>, atau <em>tryout</em>.</div>`;
    return;
  }

  box.innerHTML = hits.map((it, i) => `
    <button class="qsearch-item ${i === 0 ? "active" : ""}" data-qidx="${i}" type="button">
      <span class="qsearch-ic" aria-hidden="true">${it.ic}</span>
      <span class="qsearch-copy">
        <strong>${escHtml(it.title)}</strong>
        <small>${escHtml(it.sub)}</small>
      </span>
      <span class="pill muted">${escHtml(it.badge)}</span>
    </button>
  `).join("");

  box.querySelectorAll(".qsearch-item").forEach(btn => {
    btn.addEventListener("click", () => {
      const idx = Number(btn.dataset.qidx);
      const item = qsearchItems[idx];
      closeQuickSearch();
      SoundFX.click();
      item?.run?.();
    });
  });
}

function bindQuickSearchEvents() {
  $("#qsearch-nav-btn")?.addEventListener("click", () => { SoundFX.click(); openQuickSearch(); });
  $("#qsearch-close")?.addEventListener("click", closeQuickSearch);
  $("#qsearch-modal")?.addEventListener("click", (e) => {
    if (e.target === $("#qsearch-modal")) closeQuickSearch();
  });
  $("#qsearch-input")?.addEventListener("input", (e) => renderQuickSearchResults(e.target.value));
  $("#qsearch-input")?.addEventListener("keydown", (e) => {
    if (!qsearchItems.length) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      qsearchActiveIdx = (qsearchActiveIdx + 1) % qsearchItems.length;
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      qsearchActiveIdx = (qsearchActiveIdx - 1 + qsearchItems.length) % qsearchItems.length;
    } else if (e.key === "Enter") {
      e.preventDefault();
      const item = qsearchItems[qsearchActiveIdx];
      closeQuickSearch();
      SoundFX.click();
      item?.run?.();
      return;
    } else return;
    $$("#qsearch-results .qsearch-item").forEach((el, i) => el.classList.toggle("active", i === qsearchActiveIdx));
    $$("#qsearch-results .qsearch-item")[qsearchActiveIdx]?.scrollIntoView({ block: "nearest" });
  });

  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if ($("#qsearch-modal")?.hidden) openQuickSearch();
      else closeQuickSearch();
      return;
    }
    if (e.key === "Escape" && !$("#qsearch-modal")?.hidden) {
      closeQuickSearch();
      return;
    }
    if (e.key === "/" && $("#qsearch-modal")?.hidden && !quiz && getActiveUser()) {
      const tag = document.activeElement?.tagName;
      if (tag !== "INPUT" && tag !== "TEXTAREA" && tag !== "SELECT") {
        e.preventDefault();
        openQuickSearch();
      }
    }
  });
}

/* ---------- Target PTN Autocomplete (66+ Passing Grade Prodi) ---------- */
function initTargetPtnAutocomplete() {
  const ptnList = $("#ptn-datalist");
  const jurList = $("#jurusan-datalist");
  const quickChips = $("#ptn-quick-chips");
  const ptnInput = $("#input-ptn");
  if (!ptnList || !jurList) return;

  ptnList.innerHTML = PTN_NAMES.map((name) => `<option value="${escHtml(name)}"></option>`).join("");
  const populateJurusan = (ptnFilter = "") => {
    const f = String(ptnFilter || "").trim().toLowerCase();
    const list = f
      ? PTN_PROGRAMS.filter((p) => p.ptn.toLowerCase().includes(f))
      : PTN_PROGRAMS;
    const uniqueJur = [...new Set((list.length ? list : PTN_PROGRAMS).map((p) => p.jurusan))];
    jurList.innerHTML = uniqueJur.map((j) => `<option value="${escHtml(j)}"></option>`).join("");
  };
  populateJurusan("");
  ptnInput?.addEventListener("input", () => populateJurusan(ptnInput.value));

  if (quickChips) {
    const featured = ["UI", "ITB", "UGM", "ITS", "UNAIR", "UNPAD"];
    quickChips.innerHTML = featured.map((p) => `<button class="chip" data-ptn="${p}" type="button">${p}</button>`).join("");
    quickChips.querySelectorAll(".chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        SoundFX.click();
        if (ptnInput) ptnInput.value = btn.dataset.ptn;
        populateJurusan(btn.dataset.ptn);
        $("#input-jurusan")?.focus();
      });
    });
  }
}

/* ---------- Spaced Repetition (SRS) Review Banner ---------- */
function renderSrsReviewBanner() {
  const srs = getSrsMap();
  const stats = getSrsStats(srs);
  const mistakes = getMistakesForSubtest(null);
  const totalDue = stats.dueCount + mistakes.length;

  const pill = $("#srs-stats-pill");
  const title = $("#srs-banner-title");
  const desc = $("#srs-banner-desc");
  const vocabBtn = $("#btn-srs-vocab");
  const misBtn = $("#btn-srs-mistakes");

  if (pill) {
    pill.textContent = totalDue > 0 ? `${totalDue} item jatuh tempo` : `${stats.tracked} kartu terjadwal`;
    pill.className = `pill ${totalDue > 0 ? "orange" : "ok"}`;
  }
  if (title) {
    title.textContent = totalDue > 0
      ? `Ada ${stats.dueCount} Kartu SRS & ${mistakes.length} Bank Salah Siap Diulang!`
      : "Semua Review Hari Ini Beres — Mulai Hafal Kartu Baru!";
  }
  if (desc) {
    desc.textContent = stats.tracked > 0
      ? `${stats.masteredCount} kartu sudah masuk memori jangka panjang (≥7 hari). Jadwal SRS otomatis: 1 → 3 → 7 → 14 → 30 hari.`
      : "Buka Flashcard di Kelas Dasar lalu tandai Hafal/Ulangi — sistem SRS otomatis menjadwalkan waktu ulang optimalnya.";
  }

  if (vocabBtn) {
    vocabBtn.textContent = stats.dueCount > 0 ? `Review ${stats.dueCount} Kartu SRS` : "Buka Flashcard SRS";
    vocabBtn.onclick = async () => {
      SoundFX.click();
      // Cari jalur yang punya kartu jatuh tempo, default ke jalur aktif
      const dueIds = new Set(getDueSrsIds(srs));
      let pickTrack = basicsState.trackId || "en";
      if (dueIds.size > 0) {
        const firstId = [...dueIds][0];
        if (firstId.startsWith("id-") || firstId.startsWith("kb-")) pickTrack = "id";
        else if (firstId.startsWith("pu-")) pickTrack = "pu";
        else if (firstId.startsWith("math-")) pickTrack = "math";
        else pickTrack = "en";
      }
      basicsState.trackId = pickTrack;
      basicsState.subtab = "vocab";
      basicsState.vocabMode = "flashcard";
      basicsState.vocabUnmastered = false;
      basicsState.vocabSrsDue = dueIds.size > 0;
      basicsState.vfcIdx = 0;
      basicsState.vfcRevealed = false;
      switchTab("basics");
      const tr = TRACK_BY_ID[pickTrack];
      if (tr) await ensureTrackVocab(tr);
      renderBasicsTab();
    };
  }
  if (misBtn) {
    misBtn.textContent = mistakes.length > 0 ? `Latih ${mistakes.length} Bank Salah` : "Buka Bank Salah";
    misBtn.onclick = () => {
      SoundFX.click();
      if (mistakes.length > 0) startMistakesDrill();
      else switchTab("progress");
    };
  }
}

/* ---------- Share Kartu Rapor Estetik (PNG Canvas 1080x1350) ---------- */
async function shareReportCardPng() {
  const user = getActiveUser() || { displayName: "Pejuang PTN", username: "siswa", avatar: "🎓" };
  const xp = getXp();
  const rank = computeStudentRank(xp);
  const { streak } = computeStreak();
  const best = bestScores();
  const utbk = BANK ? calculateUtbkProfile(BANK.subtests, best) : { averageUtbk: 0, tier: "Belum Terukur", breakdown: [] };
  const targetObj = getTargetPtn();
  const ptnEval = evaluatePtnChance(utbk.averageUtbk, targetObj.ptn, targetObj.jurusan, utbk.breakdown);
  const targetLabel = targetObj.ptn || targetObj.jurusan
    ? `Target: ${[targetObj.ptn, targetObj.jurusan].filter(Boolean).join(" — ")}${ptnEval ? ` (~${ptnEval.target})` : ""}`
    : "Target: Pejuang PTN Impian 2027";
  const passingNote = ptnEval
    ? (ptnEval.gap <= 0 ? `Di atas target +${Math.abs(ptnEval.gap)} poin!` : `Butuh +${ptnEval.gap} poin lagi ke target`)
    : "Latihan rutin bikin skor makin melesat!";

  const canvas = renderReportCardCanvas({
    displayName: user.displayName,
    username: user.username,
    avatar: user.avatar,
    rankTitle: `Lv.${rank.level} ${rank.title}`,
    rankIcon: rank.icon,
    utbkScore: utbk.averageUtbk,
    utbkTier: utbk.tier,
    targetLabel,
    passingNote,
    xp,
    streak,
    lessonsDone: Object.keys(getDoneLessons()).length,
    vocabKnown: Object.keys(getKnownVocab()).length,
    breakdown: utbk.breakdown,
  });

  try {
    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("Canvas export gagal");
    const fileName = `rapor-ruangsnbt-${user.username}.png`;

    if (navigator.canShare && typeof File === "function") {
      const file = new File([blob], fileName, { type: "image/png" });
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `Rapor UTBK RuangSNBT — ${user.displayName}`,
          text: `Estimasi skor UTBK-ku ${utbk.averageUtbk || "baru mulai"} di RuangSNBT!`,
          files: [file],
        });
        showToast("📸 Kartu Rapor berhasil dibagikan!", "ok");
        return;
      }
    }

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = fileName;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    SoundFX.correct(2);
    showToast("📸 Kartu Rapor PNG berhasil diunduh! Siap share ke WA/IG.", "ok", 3200);
  } catch (err) {
    if (err?.name !== "AbortError") {
      showToast("Gagal membuat gambar kartu rapor.", "warn");
    }
  }
}

/* ---------- Papan Peringkat Live Firebase (Leaderboard) ---------- */
let leaderboardCache = null;
async function renderLeaderboardCard(forceRefresh = false) {
  const box = $("#leaderboard-list");
  const myRankEl = $("#leaderboard-my-rank");
  if (!box) return;

  if (!leaderboardCache || forceRefresh) {
    box.innerHTML = `<p class="muted-sm" style="margin:6px 0;">Memuat papan peringkat dari Firebase Cloud…</p>`;
    const res = await cloudFetchLeaderboard(20);
    if (!res.ok) {
      box.innerHTML = `<p class="muted-sm" style="margin:6px 0;">${escHtml(res.error || "Belum dapat memuat papan peringkat saat offline.")}</p>`;
      if (myRankEl) myRankEl.textContent = "Peringkat otomatis tampil saat online & masuk akun Cloud.";
      return;
    }
    leaderboardCache = res;
  }

  const { items, myUid } = leaderboardCache;
  if (!items.length) {
    box.innerHTML = `<p class="muted-sm" style="margin:6px 0;">Belum ada data di papan peringkat. Selesaikan 1 kuis untuk jadi #1 pertama!</p>`;
    if (myRankEl) myRankEl.textContent = "Jadilah Pejuang #1 di RuangSNBT!";
    return;
  }

  const myIdx = items.findIndex((it) => it.uid === myUid);
  if (myRankEl) {
    myRankEl.textContent = myIdx >= 0
      ? `Peringkat kamu saat ini: #${myIdx + 1} dari ${items.length} pejuang aktif!`
      : `Menampilkan Top ${items.length} pejuang dengan XP tertinggi.`;
  }

  const medals = ["🥇", "🥈", "🥉"];
  box.innerHTML = items.map((it, idx) => {
    const isMe = it.uid === myUid;
    const rankInfo = computeStudentRank(it.xp);
    const rankCls = idx < 3 ? `top-${idx + 1}` : "";
    return `
      <div class="lb-row ${isMe ? "is-me" : ""}">
        <span class="lb-rank ${rankCls}">${idx < 3 ? medals[idx] : idx + 1}</span>
        <span class="lb-av" aria-hidden="true">${escHtml(it.avatar)}</span>
        <div class="lb-info">
          <strong>${escHtml(it.displayName)} ${isMe ? '<span class="pill teal" style="font-size:0.65rem;padding:1px 6px;">Kamu</span>' : ""}</strong>
          <small>@${escHtml(it.username)} • ${rankInfo.icon} Lv.${rankInfo.level}${it.targetPtn ? ` • 🎯 ${escHtml(it.targetPtn)}` : ""}</small>
        </div>
        <div class="lb-metrics">
          <strong>${it.xp.toLocaleString("id-ID")} XP</strong>
          <small>🔥 ${it.streak} hr</small>
        </div>
      </div>`;
  }).join("");
}

/* ---------- Widget Timer Fokus Pomodoro Terintegrasi Suara Latar ---------- */
const pomoState = {
  minutes: 25,
  kind: "focus",
  remainingSec: 25 * 60,
  running: false,
  timerId: null,
};

function updatePomodoroUI() {
  const clock = $("#pomo-clock");
  const bar = $("#pomo-bar");
  const toggleBtn = $("#pomo-toggle-btn");
  const navBtn = $("#pomo-nav-btn");
  const navTime = $("#pomo-nav-time");
  const stateLbl = $("#pomo-state-lbl");
  const todayEl = $("#pomo-today-stats");

  const formatted = fmtTime(pomoState.remainingSec);
  const totalSec = Math.max(1, pomoState.minutes * 60);
  const pct = Math.min(100, Math.round(((totalSec - pomoState.remainingSec) / totalSec) * 100));

  if (clock) clock.textContent = formatted;
  if (bar) bar.style.width = `${pct}%`;
  if (toggleBtn) toggleBtn.textContent = pomoState.running ? "⏸ Jeda" : "▶ Mulai Fokus";
  if (navBtn) navBtn.classList.toggle("running", pomoState.running);
  if (navTime) {
    navTime.hidden = !pomoState.running;
    navTime.textContent = formatted;
  }
  if (stateLbl) {
    stateLbl.textContent = pomoState.running
      ? (pomoState.kind === "focus" ? "Mode Fokus aktif — tetap konsentrasi!" : "Waktu istirahat singkat ☕")
      : (pomoState.kind === "focus" ? "Siap fokus belajar (+30 XP per sesi)" : "Istirahat 5 menit untuk segarkan otak");
  }
  if (todayEl) {
    const rec = getPomodoroLog()[todayKey()] || { minutes: 0, sessions: 0 };
    todayEl.textContent = `Hari ini: ${rec.minutes} menit fokus (${rec.sessions} sesi)`;
  }

  // Sinkronkan chip ambient audio di dalam popover Pomodoro
  const ambMode = AmbientAudio.getMode();
  $$("#pomo-ambient-chips .chip").forEach((c) => c.classList.toggle("selected", c.dataset.amb === ambMode));
}

function stopPomodoroTimer() {
  if (pomoState.timerId) clearInterval(pomoState.timerId);
  pomoState.timerId = null;
  pomoState.running = false;
  updatePomodoroUI();
}

function startPomodoroTimer() {
  if (pomoState.running) return;
  if (pomoState.remainingSec <= 0) pomoState.remainingSec = pomoState.minutes * 60;
  pomoState.running = true;
  pomoState.timerId = setInterval(() => {
    if (pomoState.remainingSec > 0) {
      pomoState.remainingSec--;
      updatePomodoroUI();
      return;
    }
    stopPomodoroTimer();
    SoundFX.complete();
    if (pomoState.kind === "focus") {
      recordPomodoroSession(pomoState.minutes);
      renderDashboard();
    } else {
      showToast("☕ Istirahat selesai! Siap lanjut fokus lagi.", "ok", 3000);
    }
    pomoState.remainingSec = pomoState.minutes * 60;
    updatePomodoroUI();
  }, 1000);
  updatePomodoroUI();
}

function initPomodoroWidget() {
  const navBtn = $("#pomo-nav-btn");
  const pop = $("#pomo-popover");
  if (!navBtn || !pop) return;

  navBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    SoundFX.click();
    pop.hidden = !pop.hidden;
    if (!pop.hidden) updatePomodoroUI();
  });
  $("#pomo-close-btn")?.addEventListener("click", () => { pop.hidden = true; });
  document.addEventListener("click", (e) => {
    if (!pop.hidden && !pop.contains(e.target) && !navBtn.contains(e.target)) {
      pop.hidden = true;
    }
  });

  $("#pomo-mode-tabs")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    SoundFX.click();
    stopPomodoroTimer();
    pomoState.minutes = Number(btn.dataset.pomo) || 25;
    pomoState.kind = btn.dataset.kind || "focus";
    pomoState.remainingSec = pomoState.minutes * 60;
    $$("#pomo-mode-tabs .seg-btn").forEach((b) => b.classList.toggle("active", b === btn));
    updatePomodoroUI();
  });

  $("#pomo-toggle-btn")?.addEventListener("click", () => {
    SoundFX.click();
    if (pomoState.running) stopPomodoroTimer();
    else startPomodoroTimer();
  });

  $("#pomo-reset-btn")?.addEventListener("click", () => {
    SoundFX.click();
    stopPomodoroTimer();
    pomoState.remainingSec = pomoState.minutes * 60;
    updatePomodoroUI();
  });

  $("#pomo-ambient-chips")?.addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    SoundFX.click();
    AmbientAudio.setMode(btn.dataset.amb || "off");
    syncAmbientUI();
    updatePomodoroUI();
  });

  updatePomodoroUI();
}

/* ---------- PWA Install Prompt ("Pasang Aplikasi") ---------- */
let deferredPwaPrompt = null;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPwaPrompt = e;
  const btn = $("#prof-install-pwa-btn");
  if (btn) btn.hidden = false;
});
window.addEventListener("appinstalled", () => {
  deferredPwaPrompt = null;
  const btn = $("#prof-install-pwa-btn");
  if (btn) btn.hidden = true;
  showToast("📲 RuangSNBT berhasil dipasang di perangkatmu!", "ok", 3000);
});
document.addEventListener("DOMContentLoaded", () => {
  $("#prof-install-pwa-btn")?.addEventListener("click", async () => {
    if (!deferredPwaPrompt) return;
    SoundFX.click();
    deferredPwaPrompt.prompt();
    const { outcome } = await deferredPwaPrompt.userChoice;
    deferredPwaPrompt = null;
    const btn = $("#prof-install-pwa-btn");
    if (btn) btn.hidden = true;
    if (outcome === "accepted") showToast("📲 Memasang RuangSNBT…", "ok");
  });
});
