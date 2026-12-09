/* study-addons.js — Modul fitur lanjutan RuangSNBT:
   1. Katalog Passing Grade 60+ Prodi PTN Populer + Gauge Peluang UTBK
   2. Spaced Repetition System (SRS) untuk 4.589 Kartu Vocab & Bank Salah
   3. Misi Harian Berjenjang (3 Quests) + Streak Freeze (1x/minggu)
   4. Generator Kartu Rapor Estetik (PNG Canvas 1080x1350) siap share WA/IG
   Zero external dependency, siap unit test di Node & jalan cepat di browser. */

/* =========================================================================
   1. KATALOG ESTIMASI SKOR AMAN (PASSING GRADE) 66 PRODI PTN POPULER
   ========================================================================= */
export const PTN_PROGRAMS = [
  // UI
  { ptn: "UI", jurusan: "Pendidikan Dokter", score: 745, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "UI", jurusan: "Ilmu Komputer", score: 730, group: "Saintek", focus: ["PK", "PM", "LBE"] },
  { ptn: "UI", jurusan: "Teknik Industri", score: 705, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "UI", jurusan: "Sistem Informasi", score: 710, group: "Saintek", focus: ["PK", "PM", "LBE"] },
  { ptn: "UI", jurusan: "Farmasi", score: 695, group: "Saintek", focus: ["PU", "PK", "LBE"] },
  { ptn: "UI", jurusan: "Ilmu Hukum", score: 700, group: "Soshum", focus: ["LBI", "PPU", "PU"] },
  { ptn: "UI", jurusan: "Akuntansi", score: 715, group: "Soshum", focus: ["PK", "PM", "LBI"] },
  { ptn: "UI", jurusan: "Manajemen", score: 705, group: "Soshum", focus: ["PU", "PK", "LBE"] },
  { ptn: "UI", jurusan: "Psikologi", score: 695, group: "Soshum", focus: ["PU", "LBI", "LBE"] },
  { ptn: "UI", jurusan: "Ilmu Komunikasi", score: 690, group: "Soshum", focus: ["LBI", "PBM", "LBE"] },
  { ptn: "UI", jurusan: "Hubungan Internasional", score: 705, group: "Soshum", focus: ["LBE", "LBI", "PU"] },
  // ITB
  { ptn: "ITB", jurusan: "STEI-Komputasi (Informatika)", score: 740, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "ITB", jurusan: "STEI-Rekayasa (Elektro)", score: 715, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "ITB", jurusan: "FTI (Teknik Industri/Kimia)", score: 705, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "ITB", jurusan: "FTMD (Mesin/Dirgantara)", score: 700, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "ITB", jurusan: "FTSL (Teknik Sipil/Lingkungan)", score: 690, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "ITB", jurusan: "SAPPK (Arsitektur/PWK)", score: 695, group: "Saintek", focus: ["PU", "PK", "LBE"] },
  { ptn: "ITB", jurusan: "SF (Farmasi)", score: 700, group: "Saintek", focus: ["PU", "PK", "LBE"] },
  { ptn: "ITB", jurusan: "SBM (Sekolah Bisnis & Manajemen)", score: 715, group: "Soshum", focus: ["LBE", "PK", "PM"] },
  { ptn: "ITB", jurusan: "FSRD (DKV & Seni Rupa)", score: 675, group: "Soshum", focus: ["PU", "LBI", "PPU"] },
  // UGM
  { ptn: "UGM", jurusan: "Kedokteran", score: 740, group: "Saintek", focus: ["PU", "PK", "LBE"] },
  { ptn: "UGM", jurusan: "Ilmu Komputer", score: 715, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "UGM", jurusan: "Teknologi Informasi", score: 710, group: "Saintek", focus: ["PK", "PM", "LBE"] },
  { ptn: "UGM", jurusan: "Teknik Sipil", score: 690, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "UGM", jurusan: "Farmasi", score: 690, group: "Saintek", focus: ["PU", "PK", "LBI"] },
  { ptn: "UGM", jurusan: "Statistika", score: 695, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "UGM", jurusan: "Hukum", score: 690, group: "Soshum", focus: ["LBI", "PPU", "PU"] },
  { ptn: "UGM", jurusan: "Akuntansi", score: 700, group: "Soshum", focus: ["PK", "PM", "LBI"] },
  { ptn: "UGM", jurusan: "Manajemen", score: 695, group: "Soshum", focus: ["PU", "PK", "LBE"] },
  { ptn: "UGM", jurusan: "Psikologi", score: 690, group: "Soshum", focus: ["LBI", "PU", "LBE"] },
  { ptn: "UGM", jurusan: "Hubungan Internasional", score: 695, group: "Soshum", focus: ["LBE", "LBI", "PPU"] },
  // ITS
  { ptn: "ITS", jurusan: "Teknik Informatika", score: 715, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "ITS", jurusan: "Sistem Informasi", score: 695, group: "Saintek", focus: ["PK", "PM", "LBE"] },
  { ptn: "ITS", jurusan: "Teknik Elektro", score: 685, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "ITS", jurusan: "Teknik Industri", score: 690, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "ITS", jurusan: "Teknik Mesin", score: 680, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "ITS", jurusan: "Statistika", score: 685, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "ITS", jurusan: "Arsitektur", score: 680, group: "Saintek", focus: ["PU", "PK", "LBE"] },
  // UNAIR
  { ptn: "UNAIR", jurusan: "Kedokteran", score: 725, group: "Saintek", focus: ["PU", "PK", "LBE"] },
  { ptn: "UNAIR", jurusan: "Kedokteran Gigi", score: 695, group: "Saintek", focus: ["PU", "PK", "LBI"] },
  { ptn: "UNAIR", jurusan: "Farmasi", score: 680, group: "Saintek", focus: ["PU", "PK", "LBI"] },
  { ptn: "UNAIR", jurusan: "Teknologi Sains Data", score: 685, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "UNAIR", jurusan: "Ilmu Hukum", score: 670, group: "Soshum", focus: ["LBI", "PPU", "PU"] },
  { ptn: "UNAIR", jurusan: "Psikologi", score: 675, group: "Soshum", focus: ["LBI", "PU", "LBE"] },
  { ptn: "UNAIR", jurusan: "Akuntansi", score: 675, group: "Soshum", focus: ["PK", "PM", "LBI"] },
  // UNPAD
  { ptn: "UNPAD", jurusan: "Pendidikan Dokter", score: 720, group: "Saintek", focus: ["PU", "PK", "LBE"] },
  { ptn: "UNPAD", jurusan: "Teknik Informatika", score: 690, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "UNPAD", jurusan: "Farmasi", score: 680, group: "Saintek", focus: ["PU", "PK", "LBI"] },
  { ptn: "UNPAD", jurusan: "Psikologi", score: 685, group: "Soshum", focus: ["LBI", "PU", "LBE"] },
  { ptn: "UNPAD", jurusan: "Ilmu Komunikasi", score: 680, group: "Soshum", focus: ["LBI", "PBM", "LBE"] },
  { ptn: "UNPAD", jurusan: "Ilmu Hukum", score: 675, group: "Soshum", focus: ["LBI", "PPU", "PU"] },
  // UNDIP
  { ptn: "UNDIP", jurusan: "Kedokteran", score: 715, group: "Saintek", focus: ["PU", "PK", "LBE"] },
  { ptn: "UNDIP", jurusan: "Informatika", score: 685, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "UNDIP", jurusan: "Teknik Industri", score: 675, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "UNDIP", jurusan: "Hukum", score: 665, group: "Soshum", focus: ["LBI", "PPU", "PU"] },
  { ptn: "UNDIP", jurusan: "Psikologi", score: 670, group: "Soshum", focus: ["LBI", "PU", "LBE"] },
  // IPB
  { ptn: "IPB", jurusan: "Ilmu Komputer", score: 695, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "IPB", jurusan: "Statistika & Sains Data", score: 690, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "IPB", jurusan: "Kedokteran", score: 705, group: "Saintek", focus: ["PU", "PK", "LBE"] },
  { ptn: "IPB", jurusan: "Ilmu Gizi", score: 670, group: "Saintek", focus: ["PU", "LBI", "PK"] },
  { ptn: "IPB", jurusan: "Bisnis", score: 675, group: "Soshum", focus: ["PK", "PM", "LBE"] },
  // UB, UNS, UPI, UNHAS, UNY
  { ptn: "UB", jurusan: "Kedokteran", score: 710, group: "Saintek", focus: ["PU", "PK", "LBE"] },
  { ptn: "UB", jurusan: "Teknik Informatika", score: 680, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "UB", jurusan: "Ilmu Hukum", score: 655, group: "Soshum", focus: ["LBI", "PPU", "PU"] },
  { ptn: "UNS", jurusan: "Kedokteran", score: 705, group: "Saintek", focus: ["PU", "PK", "LBE"] },
  { ptn: "UNS", jurusan: "Informatika", score: 670, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "UPI", jurusan: "Ilmu Komputer", score: 660, group: "Saintek", focus: ["PK", "PM", "PU"] },
  { ptn: "UPI", jurusan: "Psikologi", score: 655, group: "Soshum", focus: ["LBI", "PU", "PPU"] },
  { ptn: "UNHAS", jurusan: "Pendidikan Dokter", score: 695, group: "Saintek", focus: ["PU", "PK", "LBE"] },
  { ptn: "UNY", jurusan: "Teknologi Informasi", score: 655, group: "Saintek", focus: ["PK", "PM", "PU"] },
];

export const PTN_NAMES = [...new Set(PTN_PROGRAMS.map((p) => p.ptn))];

export function findTargetProgram(rawPtn = "", rawJurusan = "") {
  const ptn = String(rawPtn || "").trim().toLowerCase();
  const jur = String(rawJurusan || "").trim().toLowerCase();
  if (!ptn && !jur) return null;

  // 1. Exact PTN + partial jurusan
  let best = null;
  let bestScore = 0;
  for (const prog of PTN_PROGRAMS) {
    const pLow = prog.ptn.toLowerCase();
    const jLow = prog.jurusan.toLowerCase();
    let s = 0;
    if (ptn && (pLow === ptn || pLow.includes(ptn) || ptn.includes(pLow))) s += 5;
    if (jur) {
      if (jLow === jur) s += 8;
      else if (jLow.includes(jur) || jur.includes(jLow)) s += 5;
      else {
        const words = jur.split(/\s+/).filter((w) => w.length >= 3);
        const matched = words.filter((w) => jLow.includes(w)).length;
        if (matched > 0) s += matched * 2.5;
      }
    }
    if (s > bestScore) {
      bestScore = s;
      best = prog;
    }
  }
  if (best && bestScore >= 5) return { ...best, matched: true };

  // Fallback estimasi umum bila PTN/jurusan belum ada di katalog
  const isKedokteran = /dokter|kedokteran|medis/i.test(jur);
  const isTech = /informatika|komputer|elektro|industri|data|statistika/i.test(jur);
  const fallbackTarget = isKedokteran ? 715 : isTech ? 685 : 650;
  return {
    ptn: String(rawPtn || "PTN Impian").trim(),
    jurusan: String(rawJurusan || "Prodi Pilihan").trim(),
    score: fallbackTarget,
    group: isKedokteran || isTech ? "Saintek" : "Umum",
    focus: isTech ? ["PK", "PM", "PU"] : ["PU", "LBI", "LBE"],
    matched: false,
  };
}

export function evaluatePtnChance(utbkScore, rawPtn = "", rawJurusan = "", breakdown = []) {
  const prog = findTargetProgram(rawPtn, rawJurusan);
  if (!prog) return null;
  const current = Math.max(0, Math.round(Number(utbkScore) || 0));
  const target = prog.score;
  const gap = target - current;
  const pct = current > 0 ? Math.min(100, Math.round((current / target) * 100)) : 0;

  let status = "Belum Terukur";
  let tone = "muted";
  if (current > 0) {
    if (gap <= 0) { status = "Sangat Aman (Di Atas Target!)"; tone = "ok"; }
    else if (gap <= 35) { status = "Berpeluang Besar"; tone = "teal"; }
    else if (gap <= 85) { status = "Hampir Tembus — Terus Gas!"; tone = "info"; }
    else { status = "Perlu Penguatan Intensif"; tone = "orange"; }
  }

  // Pilih 2 subtes prioritas yang paling perlu dinaikkan dari fokus prodi
  const scoreByCode = new Map((breakdown || []).map((b) => [b.code, b.tested ? b.pct : -1]));
  const sortedFocus = [...(prog.focus || ["PU", "PK", "LBE"])]
    .sort((a, b) => (scoreByCode.get(a) ?? -1) - (scoreByCode.get(b) ?? -1));
  const priorityCodes = sortedFocus.slice(0, 2);

  const advice = current <= 0
    ? `Kerjakan minimal 1 latihan kuis untuk membandingkan prediksi skormu dengan target ${prog.ptn} — ${prog.jurusan} (~${target}).`
    : gap <= 0
      ? `Mantap! Prediksi skor ${current} sudah melampaui estimasi aman ${prog.ptn} (${target}) sebesar +${Math.abs(gap)} poin. Pertahankan konsistensi di ${priorityCodes.join(" & ")}!`
      : `Butuh +${gap} poin lagi untuk mencapai estimasi aman ${prog.ptn} — ${prog.jurusan} (~${target}). Fokus naikkan ${priorityCodes.join(" & ")}!`;

  return { program: prog, current, target, gap, pct, status, tone, priorityCodes, advice };
}

/* =========================================================================
   2. SPACED REPETITION SYSTEM (SRS) — 1 → 3 → 7 → 14 → 30 HARI
   ========================================================================= */
export const SRS_INTERVALS_DAYS = [0, 1, 3, 7, 14, 30];
const DAY_MS = 86400000;

export function scheduleSrsReview(srsMap = {}, itemId, remembered, nowMs = Date.now()) {
  if (!itemId) return { map: { ...srsMap }, entry: null };
  const prev = srsMap[itemId] || { box: 0, reps: 0 };
  const nextBox = remembered
    ? Math.min(SRS_INTERVALS_DAYS.length - 1, (Number(prev.box) || 0) + 1)
    : 0;
  const intervalDays = SRS_INTERVALS_DAYS[nextBox];
  const dueAt = remembered ? nowMs + intervalDays * DAY_MS : nowMs;
  const entry = {
    box: nextBox,
    dueAt,
    intervalDays,
    reps: (Number(prev.reps) || 0) + 1,
    lastAt: nowMs,
  };
  return {
    map: { ...srsMap, [itemId]: entry },
    entry,
  };
}

export function getNextSrsLabel(srsMap = {}, itemId) {
  const curBox = Number(srsMap?.[itemId]?.box) || 0;
  const nextBox = Math.min(SRS_INTERVALS_DAYS.length - 1, curBox + 1);
  const days = SRS_INTERVALS_DAYS[nextBox];
  return days === 1 ? "+1 hari" : `+${days} hari`;
}

export function getDueSrsIds(srsMap = {}, candidateIds = null, nowMs = Date.now()) {
  const ids = Array.isArray(candidateIds) ? candidateIds : Object.keys(srsMap || {});
  const due = [];
  for (const id of ids) {
    const entry = srsMap?.[id];
    if (!entry) continue;
    if ((Number(entry.dueAt) || 0) <= nowMs) {
      due.push({ id, dueAt: Number(entry.dueAt) || 0, box: Number(entry.box) || 0 });
    }
  }
  due.sort((a, b) => a.box - b.box || a.dueAt - b.dueAt);
  return due.map((d) => d.id);
}

export function getSrsStats(srsMap = {}, nowMs = Date.now()) {
  const entries = Object.values(srsMap || {});
  let dueCount = 0;
  let masteredCount = 0;
  for (const e of entries) {
    if (!e || typeof e !== "object") continue;
    if ((Number(e.dueAt) || 0) <= nowMs) dueCount++;
    if ((Number(e.box) || 0) >= 3) masteredCount++;
  }
  return { tracked: entries.length, dueCount, masteredCount };
}

/* =========================================================================
   3. MISI HARIAN BERJENJANG (3 QUESTS) + STREAK FREEZE (1x / MINGGU)
   ========================================================================= */
export function getWeekKey(date = new Date()) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const day = d.getDay() || 7; // Senin = 1 .. Minggu = 7
  d.setDate(d.getDate() - (day - 1));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export function getDayKey(date = new Date()) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

export function evaluateDailyQuests(questLog = {}, dateKey = getDayKey()) {
  const today = questLog?.[dateKey] || {};
  const qDone = Math.max(0, Number(today.questions) || 0);
  const vDone = Math.max(0, Number(today.vocab) || 0);
  const fDone = Math.max(0, Number(today.focus) || 0);
  const claimed = Boolean(today.claimed);

  const quests = [
    { id: "questions", icon: "⚡", title: "Kerjakan 5 soal kuis", current: Math.min(5, qDone), target: 5, done: qDone >= 5 },
    { id: "vocab", icon: "🗂️", title: "Hafal / review 5 kartu", current: Math.min(5, vDone), target: 5, done: vDone >= 5 },
    { id: "focus", icon: "🍅", title: "1 bab, modul, atau Pomodoro", current: Math.min(1, fDone), target: 1, done: fDone >= 1 },
  ];
  const completedCount = quests.filter((q) => q.done).length;
  const allDone = completedCount === quests.length;
  return {
    dateKey,
    quests,
    completedCount,
    totalQuests: quests.length,
    allDone,
    claimed,
    canClaim: allDone && !claimed,
    bonusXp: 50,
  };
}

export function computeStreakWithFreeze(dailyLog = {}, freezeState = {}, nowDate = new Date()) {
  const today = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
  const kToday = getDayKey(today);
  const yest = new Date(today);
  yest.setDate(today.getDate() - 1);
  const kYest = getDayKey(yest);
  const dayBeforeYest = new Date(today);
  dayBeforeYest.setDate(today.getDate() - 2);
  const kDayBefore = getDayKey(dayBeforeYest);

  const weekKey = getWeekKey(today);
  const usedDates = Array.isArray(freezeState?.usedDates) ? [...freezeState.usedDates] : [];
  const usedThisWeek = freezeState?.weekKey === weekKey ? Number(freezeState?.usedThisWeek || 0) : 0;
  let freezeRemaining = Math.max(0, 1 - usedThisWeek);
  let freezeAutoApplied = false;
  let nextFreezeState = {
    weekKey,
    usedThisWeek,
    usedDates: usedDates.slice(-14),
  };

  // Auto-pakai 1x Streak Freeze minggu ini bila kemarin bolong tepat 1 hari tapi 2 hari lalu aktif!
  const activeSet = new Set(Object.entries(dailyLog || {}).filter(([, v]) => (Number(v) || 0) > 0).map(([k]) => k));
  for (const fd of nextFreezeState.usedDates) activeSet.add(fd);

  if (!activeSet.has(kYest) && activeSet.has(kDayBefore) && freezeRemaining > 0) {
    activeSet.add(kYest);
    freezeAutoApplied = true;
    freezeRemaining = 0;
    nextFreezeState = {
      weekKey,
      usedThisWeek: usedThisWeek + 1,
      usedDates: [...new Set([...nextFreezeState.usedDates, kYest])].slice(-14),
    };
  }

  let streak = 0;
  const cursor = new Date(today);
  if (!activeSet.has(kToday)) {
    cursor.setDate(cursor.getDate() - 1);
  }
  while (activeSet.has(getDayKey(cursor))) {
    streak++;
    cursor.setDate(cursor.getDate() - 1);
  }

  return {
    streak,
    todayUnits: Number(dailyLog?.[kToday]) || 0,
    freezeRemaining,
    freezeAutoApplied,
    freezeProtectedYesterday: nextFreezeState.usedDates.includes(kYest),
    nextFreezeState,
  };
}

/* =========================================================================
   4. GENERATOR KARTU RAPOR ESTETIK (PNG 1080x1350) UNTUK SHARE WA / IG
   ========================================================================= */
function roundRectPath(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function renderReportCardCanvas({
  displayName = "Pejuang PTN",
  username = "siswa",
  avatar = "🎓",
  rankTitle = "Lv.1 Perintis SNBT",
  rankIcon = "🌱",
  utbkScore = 0,
  utbkTier = "Belum Terukur",
  targetLabel = "Target PTN Impian",
  passingNote = "",
  xp = 0,
  streak = 0,
  lessonsDone = 0,
  vocabKnown = 0,
  breakdown = [],
} = {}) {
  const canvas = document.createElement("canvas");
  const W = 1080;
  const H = 1350;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, "#007987");
  bg.addColorStop(0.45, "#00a8b5");
  bg.addColorStop(1, "#0369a1");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Decorative glows
  const glow1 = ctx.createRadialGradient(920, 140, 20, 920, 140, 360);
  glow1.addColorStop(0, "rgba(255,255,255,0.22)");
  glow1.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);

  const glow2 = ctx.createRadialGradient(140, 1180, 20, 140, 1180, 380);
  glow2.addColorStop(0, "rgba(249,115,22,0.28)");
  glow2.addColorStop(1, "rgba(249,115,22,0)");
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // Brand header
  ctx.fillStyle = "#ffffff";
  ctx.font = "800 44px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("ruangsnbt", 76, 110);
  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = "700 24px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.textAlign = "right";
  const dateStr = new Date().toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
  ctx.fillText(`RAPOR UTBK-SNBT • ${dateStr.toUpperCase()}`, W - 76, 105);
  ctx.textAlign = "left";

  // Main white elevated card
  ctx.save();
  ctx.shadowColor = "rgba(6, 24, 36, 0.28)";
  ctx.shadowBlur = 44;
  ctx.shadowOffsetY = 18;
  roundRectPath(ctx, 64, 160, W - 128, H - 270, 42);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.restore();

  // Student Header
  roundRectPath(ctx, 112, 212, 112, 112, 30);
  ctx.fillStyle = "#e6f8fa";
  ctx.fill();
  ctx.font = "60px 'Segoe UI Emoji', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(avatar, 168, 288);
  ctx.textAlign = "left";

  ctx.fillStyle = "#0f172a";
  ctx.font = "800 44px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(String(displayName).slice(0, 24), 252, 260);
  ctx.fillStyle = "#5b6b7f";
  ctx.font = "700 25px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(`@${username}  •  ${rankIcon} ${rankTitle}`, 252, 304);

  // Target PTN Pill
  roundRectPath(ctx, 112, 356, W - 224, 72, 20);
  ctx.fillStyle = "#fff3e6";
  ctx.fill();
  ctx.fillStyle = "#b45309";
  ctx.font = "800 26px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(`🎯 ${String(targetLabel).slice(0, 50)}`, 142, 401);

  // Big UTBK Score Hero Box
  const scoreBox = ctx.createLinearGradient(112, 456, W - 112, 656);
  scoreBox.addColorStop(0, "#008c99");
  scoreBox.addColorStop(1, "#0284c7");
  roundRectPath(ctx, 112, 456, W - 224, 206, 30);
  ctx.fillStyle = scoreBox;
  ctx.fill();

  ctx.fillStyle = "rgba(255,255,255,0.85)";
  ctx.font = "800 23px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("ESTIMASI SKOR UTBK-SNBT (200–1000)", 152, 508);

  ctx.fillStyle = "#ffffff";
  ctx.font = "800 94px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(utbkScore > 0 ? String(utbkScore) : "—", 152, 608);

  ctx.textAlign = "right";
  ctx.font = "800 28px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(utbkTier, W - 152, 566);
  ctx.fillStyle = "rgba(255,255,255,0.9)";
  ctx.font = "600 22px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText(String(passingNote || "Terus tingkatkan akurasi & kecepatan!").slice(0, 44), W - 152, 610);
  ctx.textAlign = "left";

  // 7 Subtest Bars
  ctx.fillStyle = "#0f172a";
  ctx.font = "800 28px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("Penguasaan 7 Subtes SNBT", 112, 722);

  const items = breakdown.length
    ? breakdown
    : ["PU", "PPU", "PBM", "LBI", "LBE", "PK", "PM"].map((code) => ({ code, pct: 0, tested: false }));
  const barX = 210;
  const barW = W - 400;
  items.slice(0, 7).forEach((st, idx) => {
    const y = 760 + idx * 46;
    ctx.fillStyle = "#0f172a";
    ctx.font = "800 24px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(st.code, 112, y + 22);

    roundRectPath(ctx, barX, y + 4, barW, 24, 12);
    ctx.fillStyle = "#edf4f7";
    ctx.fill();

    const fillW = Math.max(st.tested ? 24 : 0, Math.round((barW * Math.min(100, st.pct || 0)) / 100));
    if (fillW > 0) {
      roundRectPath(ctx, barX, y + 4, fillW, 24, 12);
      ctx.fillStyle = st.pct >= 80 ? "#10b981" : st.pct >= 60 ? "#00a8b5" : "#f97316";
      ctx.fill();
    }
    ctx.textAlign = "right";
    ctx.fillStyle = st.tested ? "#0f172a" : "#94a3b8";
    ctx.font = "800 23px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(st.tested ? `${st.pct}%` : "Belum diuji", W - 112, y + 23);
    ctx.textAlign = "left";
  });

  // 4 Bottom KPI Pills
  const kpis = [
    { label: "Total XP", val: Number(xp || 0).toLocaleString("id-ID") },
    { label: "Streak", val: `${streak} hari` },
    { label: "Bab Dasar", val: `${lessonsDone}/36` },
    { label: "Kartu Hafal", val: Number(vocabKnown || 0).toLocaleString("id-ID") },
  ];
  const cardW = (W - 224 - 48) / 4;
  kpis.forEach((k, i) => {
    const x = 112 + i * (cardW + 16);
    const y = 1102;
    roundRectPath(ctx, x, y, cardW, 108, 20);
    ctx.fillStyle = "#edf4f7";
    ctx.fill();
    ctx.textAlign = "center";
    ctx.fillStyle = "#5b6b7f";
    ctx.font = "700 20px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(k.label, x + cardW / 2, y + 40);
    ctx.fillStyle = "#006c75";
    ctx.font = "800 32px 'Plus Jakarta Sans', system-ui, sans-serif";
    ctx.fillText(k.val, x + cardW / 2, y + 84);
  });

  // Footer
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(255,255,255,0.92)";
  ctx.font = "700 25px 'Plus Jakarta Sans', system-ui, sans-serif";
  ctx.fillText("ruangsnbt-eta.vercel.app  •  Latihan UTBK-SNBT Gratis & Cloud Sync", W / 2, H - 46);
  ctx.textAlign = "left";

  return canvas;
}
