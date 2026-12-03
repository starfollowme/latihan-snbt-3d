/* RuangSNBT — Ruang Belajar UTBK-SNBT bergaya Ruangguru
   - Target PTN Impian, XP & Streak Harian, 3 Langkah Jalur Belajar
   - Ruang Subtes 1-Pintu (Kuis Interaktif + Modul PDF/PPTX per subtes)
   - Lazy-load per subtes (data/index.json -> data/<SUBTEST>.json) + KaTeX LaTeX
   - Mode Belajar (Pembahasan Tutor Instan) & Mode Ujian + Keyboard Shortcuts
   - Viewer PDF/PPTX + LJK + 1-Klik Switcher Soal <-> Pembahasan + Mode Fokus */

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

let BANK = null;
let SUBTEST_CACHE = new Map();
let CATALOG = null;
let FILE_BY_ID = new Map();

let activeTab = "home";
let returnTab = "home";
let currentSubhubCode = null;
let quizMode = "study";
let chosenCount = {};
let tryoutCount = 14;
let lastQuizCfg = null;
let quiz = null;
let catalogState = { subtest: "ALL", folder: "ALL", filter: "soal", query: "", limit: 24 };
let viewer = null;

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];

function escHtml(s) {
  return String(s || "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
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

/* ---------- Storage Helpers ---------- */
function readJson(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key) || "null") ?? fallback; } catch { return fallback; }
}
function writeJson(key, val) {
  try { localStorage.setItem(key, JSON.stringify(val)); } catch { /* abaikan */ }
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

function getXp() { return Number(readJson("snbt3d-xp", 0)) || 0; }
function addXp(amount) {
  const next = getXp() + amount;
  writeJson("snbt3d-xp", next);
  updateTopStatsUI();
  return next;
}

function getDailyLog() { return readJson("snbt3d-daily", {}); }
function addDailyProgress(units = 1) {
  const log = getDailyLog();
  const k = todayKey();
  log[k] = (log[k] || 0) + units;
  writeJson("snbt3d-daily", log);
  updateTopStatsUI();
}
function computeStreak() {
  const log = getDailyLog();
  let streak = 0;
  const d = new Date();
  const kToday = todayKey();
  if (!log[kToday]) d.setDate(d.getDate() - 1);
  while (true) {
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (log[k] && log[k] > 0) { streak++; d.setDate(d.getDate() - 1); }
    else break;
  }
  return { streak, todayUnits: log[kToday] || 0 };
}
function updateTopStatsUI() {
  const { streak } = computeStreak();
  $("#streak-count").textContent = String(streak);
  $("#xp-count").textContent = getXp().toLocaleString("id-ID");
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
  document.body.classList.remove("focus-mode");
  if (quiz && quiz.timerId) clearInterval(quiz.timerId);
  quiz = null;
  if (viewer && viewer.timerId) clearInterval(viewer.timerId);
  if (viewer) { $("#viewer-iframe").src = "about:blank"; viewer = null; }
  ["tab-home", "subtest-hub", "tab-quiz-hub", "tab-catalog", "tab-progress", "quiz-view", "result-view", "viewer-view"].forEach(id => {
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
  if (tabName === "home") renderDashboard();
  if (tabName === "quiz-hub") renderQuizHub();
  if (tabName === "catalog") renderCatalog();
  if (tabName === "progress") renderProgressTab();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ---------- Ruang Subtes 1-Pintu (ala Ruangbelajar) ---------- */
function openSubtestHub(code) {
  const st = BANK.subtests.find(s => s.code === code);
  if (!st) return;
  hideAllViews();
  activeTab = "subhub";
  currentSubhubCode = code;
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
  $("#subhub-score").textContent = bestScores()[code] != null ? `${best}%` : "Belum diuji";
  $("#subhub-bar").style.width = `${best}%`;

  const driveNote = st.driveQuestionCount ? ` (${st.driveQuestionCount} hasil parse AI Drive)` : "";
  $("#subhub-quiz-meta").textContent = `${st.questionCount} soal interaktif${driveNote}`;

  const renderSubhubControls = () => {
    $$("#subhub-mode-toggle .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.mode === quizMode));
    const count = chosenCount[code] ?? 10;
    const chips = $("#subhub-count-chips");
    chips.innerHTML = getDrillCountsFor(st.questionCount).map(n =>
      `<button class="chip ${count === n ? "selected" : ""}" data-n="${n}" type="button">${n} soal</button>`
    ).join("") + `<button class="chip ${count === "all" ? "selected" : ""}" data-n="all" type="button">Semua (${st.questionCount})</button>`;
    chips.querySelectorAll(".chip").forEach(b => b.addEventListener("click", () => {
      chosenCount[code] = b.dataset.n === "all" ? "all" : Number(b.dataset.n);
      renderSubhubControls();
    }));
    const actualN = count === "all" ? st.questionCount : Math.min(count, st.questionCount);
    $("#subhub-start-quiz").textContent = `Mulai ${actualN} Soal (${quizMode === "study" ? "Mode Belajar" : "Mode Ujian"})`;
  };
  renderSubhubControls();

  $("#subhub-mode-toggle").onclick = (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    quizMode = btn.dataset.mode;
    renderSubhubControls();
  };
  $("#subhub-start-quiz").onclick = () => startDrill(code);
  $("#subhub-see-all-pkg").onclick = () => jumpToCatalogSubtest(code);

  // Paket Modul Pilihan untuk subtes ini (prioritaskan yang punya Pembahasan 1-klik)
  const pkgs = (CATALOG?.files || [])
    .filter(f => f.subtest === code && !f.isPembahasan)
    .sort((a, b) => Number(Boolean(b.pairId)) - Number(Boolean(a.pairId)));
  const pairedCnt = pkgs.filter(f => f.pairId).length;
  $("#subhub-pkg-meta").textContent = `${pkgs.length} modul tersedia • ${pairedCnt} dilengkapi Pembahasan 1-klik`;

  const listEl = $("#subhub-pkg-list");
  if (pkgs.length === 0) {
    listEl.innerHTML = `<p class="muted-sm">Belum ada modul Drive untuk subtes ini.</p>`;
  } else {
    listEl.innerHTML = pkgs.slice(0, 6).map(f => `
      <div class="subhub-pkg-item">
        <div class="subhub-pkg-info">
          <strong>${escHtml(f.title)}</strong>
          <span>${escHtml(f.type)}${f.pairId ? " • + Pembahasan 1-klik" : ""}</span>
        </div>
        <button class="btn primary sm subhub-open-pkg" data-id="${escHtml(f.id)}" type="button">Kerjakan</button>
      </div>`).join("");
    listEl.querySelectorAll(".subhub-open-pkg").forEach(b => b.addEventListener("click", () => {
      const f = FILE_BY_ID.get(b.dataset.id);
      if (f) openViewer(f);
    }));
  }
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ---------- Target PTN ---------- */
function renderTargetPtn() {
  const { ptn, jurusan } = getTargetPtn();
  const label = ptn || jurusan
    ? `Target: ${[jurusan, ptn].filter(Boolean).join(" — ")}`
    : "Target: Atur PTN & Jurusan Impianmu";
  $("#target-ptn-text").textContent = label;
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

  const { todayUnits } = computeStreak();
  const pctMission = Math.min(100, Math.round((todayUnits / DAILY_GOAL) * 100));
  $("#mission-status").textContent = `${todayUnits} / ${DAILY_GOAL} poin`;
  $("#mission-bar").style.width = `${pctMission}%`;
  if (todayUnits >= DAILY_GOAL) {
    $("#mission-title").textContent = "Target harian tercapai! Keren banget!";
    $("#mission-desc").textContent = "Streak belajarmu aman hari ini. Lanjut tambah XP atau coba simulasi Tryout.";
  } else {
    $("#mission-title").textContent = todayUnits === 0 ? "Yuk mulai ritme belajarmu!" : `Tinggal ${DAILY_GOAL - todayUnits} poin lagi!`;
    $("#mission-desc").textContent = "1 soal kuis = 1 poin (+10 XP), 1 modul PDF selesai = 5 poin (+50 XP).";
  }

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
  catalogState.limit = 24;
  switchTab("catalog");
}

/* ---------- Render Tab 2: Tryout & Kuis ---------- */
function renderQuizHub() {
  const best = bestScores();
  $$("#quiz-mode-toggle .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.mode === quizMode));
  $("#mode-banner").textContent = quizMode === "study"
    ? "Mode Belajar aktif: pembahasan tutor langsung muncul setelah kamu memilih jawaban."
    : "Mode Ujian aktif: simulasi berwaktu seperti UTBK asli, pembahasan muncul setelah selesai.";

  const tc = $("#tryout-chips");
  tc.innerHTML = TRYOUT_COUNTS.map(n =>
    `<button class="chip ${tryoutCount === n ? "selected" : ""}" data-n="${n}" type="button">${n} soal</button>`
  ).join("");
  tc.querySelectorAll(".chip").forEach(btn => {
    btn.addEventListener("click", () => { tryoutCount = Number(btn.dataset.n); renderQuizHub(); });
  });
  $("#start-tryout").textContent = `Mulai Tryout (${tryoutCount} Soal)`;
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

  const favSet = new Set(getFavorites());
  const doneMap = getDonePackages();
  const q = catalogState.query.trim().toLowerCase();

  const filtered = CATALOG.files.filter(f => {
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

  const shown = filtered.slice(0, catalogState.limit);
  metaEl.textContent = `Menampilkan ${shown.length} dari ${filtered.length} modul (total ${CATALOG.totalFiles} file • ${CATALOG.pairedCount || 0} terhubung Pembahasan 1-klik).`;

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

  const best = bestScores();
  $("#mastery-list").innerHTML = BANK.subtests.map(st => {
    const val = best[st.code] ?? 0;
    return `<div class="mastery-row">
      <div class="mastery-head">
        <strong>${st.code} &mdash; ${escHtml(st.name)}</strong>
        <span>${best[st.code] != null ? `${val}%` : "Belum diuji"}</span>
      </div>
      <div class="bar thin"><div class="bar-fill" style="width:${val}%"></div></div>
    </div>`;
  }).join("");

  const favs = getFavorites().map(id => FILE_BY_ID.get(id)).filter(Boolean);
  const favBox = $("#favorites-list");
  if (favs.length === 0) {
    favBox.innerHTML = `<p class="section-sub">Belum ada modul favorit. Klik ikon bintang di Bank Modul atau Viewer.</p>`;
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
    ? `<p class="section-sub">Belum ada riwayat latihan. Yuk selesaikan 1 sesi pemanasan dulu!</p>`
    : `<table class="history-table"><tr><th>Waktu</th><th>Sesi</th><th>Skor</th></tr>${attempts.slice(0, 15).map(a =>
        `<tr><td>${new Date(a.at).toLocaleString("id-ID")}</td><td>${escHtml(a.mode)}</td><td><strong>${a.score}/${a.total}</strong> (${a.pct}%)</td></tr>`).join("")}</table>`;

  $("#drive-list").innerHTML = [
    ...BANK.subtests.map(st => ({ label: `${st.code} — ${st.name}`, url: DRIVE[st.code] })),
    { label: "Tryout — Folder Tryout", url: DRIVE.TRYOUT },
  ].map(d => `<a href="${d.url}" target="_blank" rel="noopener">${escHtml(d.label)}<small>Buka di Google Drive &nearr;</small></a>`).join("");
}

/* ---------- 3D Interactive Orbit Cosmos (Three.js PBR + GLSL Shaders) ---------- */
function initScene() {
  const canvas = $("#scene");
  const stage = $("#scene-stage");
  if (typeof THREE === "undefined") {
    stage.innerHTML = "<p class='section-sub' style='padding:36px;text-align:center;color:#cbdce6'>Peta 3D membutuhkan koneksi internet untuk memuat Three.js.</p>";
    return;
  }

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch (e) {
    stage.innerHTML = "<p class='section-sub' style='padding:36px;text-align:center;color:#cbdce6'>WebGL tidak tersedia di perangkat/browser ini. Gunakan kartu subtes di bawah untuk belajar.</p>";
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.18;
  if ("outputColorSpace" in renderer) renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();

  // Procedural studio environment map for crisp crystal specular reflections
  let envRT = null;
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envScene = new THREE.Scene();
    envScene.background = new THREE.Color(0x0b1f2e);
    const envMats = [
      new THREE.MeshBasicMaterial({ color: 0x22d3ee }),
      new THREE.MeshBasicMaterial({ color: 0xf97316 }),
      new THREE.MeshBasicMaterial({ color: 0xe0f2fe }),
    ];
    const panelGeo = new THREE.PlaneGeometry(10, 6);
    const p1 = new THREE.Mesh(panelGeo, envMats[0]); p1.position.set(8, 5, 4); p1.lookAt(0, 0, 0);
    const p2 = new THREE.Mesh(panelGeo, envMats[1]); p2.position.set(-8, 3, -5); p2.lookAt(0, 0, 0);
    const p3 = new THREE.Mesh(panelGeo, envMats[2]); p3.position.set(0, 10, 0); p3.lookAt(0, 0, 0);
    envScene.add(p1, p2, p3);
    envRT = pmrem.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;
    panelGeo.dispose();
    envMats.forEach(m => m.dispose());
    pmrem.dispose();
  } catch { /* fallback lighting only */ }

  const camera = new THREE.PerspectiveCamera(44, Math.max(1, canvas.clientWidth) / Math.max(1, canvas.clientHeight), 0.1, 120);
  let targetDist = 10.6;
  let camDist = 10.6;
  camera.position.set(0, 4.9, camDist);
  camera.lookAt(0, 0.75, 0);

  // Studio + Cosmic Light Rig
  scene.add(new THREE.HemisphereLight(0x99f6e4, 0x091622, 0.9));
  const dirLight = new THREE.DirectionalLight(0xffffff, 1.35);
  dirLight.position.set(6, 10, 8);
  scene.add(dirLight);
  const tealLight = new THREE.PointLight(0x14c5d4, 2.6, 30);
  tealLight.position.set(0, 2.8, 0);
  scene.add(tealLight);
  const orangeLight = new THREE.PointLight(0xf97316, 1.8, 28);
  orangeLight.position.set(-6, 4.5, -5);
  scene.add(orangeLight);

  // Custom GLSL Starfield Shader (soft glowing circular stars)
  const starCount = 260;
  const starPos = new Float32Array(starCount * 3);
  const starCol = new Float32Array(starCount * 3);
  const starPhase = new Float32Array(starCount);
  const starPalette = [new THREE.Color(0x5eead4), new THREE.Color(0x38bdf8), new THREE.Color(0xfdba74), new THREE.Color(0xe2e8f0)];
  for (let i = 0; i < starCount; i++) {
    const r = 10 + Math.random() * 14;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(2 * Math.random() - 1);
    starPos[i * 3] = r * Math.sin(phi) * Math.cos(theta);
    starPos[i * 3 + 1] = r * Math.cos(phi) * 0.65 + 1.5;
    starPos[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    const c = starPalette[i % starPalette.length];
    starCol[i * 3] = c.r; starCol[i * 3 + 1] = c.g; starCol[i * 3 + 2] = c.b;
    starPhase[i] = Math.random() * Math.PI * 2;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute("color", new THREE.BufferAttribute(starCol, 3));
  starGeo.setAttribute("aPhase", new THREE.BufferAttribute(starPhase, 1));
  const starMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uPR: { value: Math.min(window.devicePixelRatio || 1, 2) } },
    vertexShader: `
      attribute float aPhase;
      varying vec3 vColor;
      varying float vAlpha;
      uniform float uTime;
      uniform float uPR;
      void main() {
        vColor = color;
        vAlpha = 0.45 + 0.55 * sin(uTime * 1.6 + aPhase);
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = (18.0 * uPR) / max(1.0, -mv.z);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      void main() {
        float d = length(gl_PointCoord - vec2(0.5));
        float glow = smoothstep(0.5, 0.04, d);
        if (glow < 0.02) discard;
        gl_FragColor = vec4(vColor, glow * vAlpha * 0.85);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
  });
  const stars = new THREE.Points(starGeo, starMat);
  scene.add(stars);

  // Main Orbital Assembly
  const group = new THREE.Group();
  scene.add(group);

  // Holographic Polar Grid Pedestal
  const grid = new THREE.PolarGridHelper(5.2, 12, 5, 64, 0x14c5d4, 0x0f3b4d);
  grid.position.y = -0.65;
  if (Array.isArray(grid.material)) {
    grid.material.forEach(m => { m.transparent = true; m.opacity = 0.25; });
  } else if (grid.material) {
    grid.material.transparent = true;
    grid.material.opacity = 0.25;
  }
  group.add(grid);

  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(4.55, 0.03, 16, 128),
    new THREE.MeshStandardMaterial({ color: 0x14c5d4, emissive: 0x0891b2, emissiveIntensity: 0.75, metalness: 0.6, roughness: 0.2 })
  );
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.y = -0.6;
  group.add(outerRing);

  const trackRing = new THREE.Mesh(
    new THREE.TorusGeometry(3.55, 0.016, 12, 128),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.32 })
  );
  trackRing.rotation.x = Math.PI / 2;
  trackRing.position.y = -0.58;
  group.add(trackRing);

  // Central SNBT Core with Fresnel GLSL Shader Aura
  const coreGroup = new THREE.Group();
  coreGroup.position.y = 1.25;
  group.add(coreGroup);

  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.86, 0),
    new THREE.MeshPhysicalMaterial({
      color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.5,
      metalness: 0.15, roughness: 0.08, clearcoat: 1.0, clearcoatRoughness: 0.06, iridescence: 0.55, flatShading: true,
    })
  );
  coreGroup.add(core);

  const coreCage = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.14, 1),
    new THREE.MeshBasicMaterial({ color: 0x5eead4, wireframe: true, transparent: true, opacity: 0.22 })
  );
  coreGroup.add(coreCage);

  const gyroRing1 = new THREE.Mesh(
    new THREE.TorusGeometry(1.42, 0.022, 12, 90),
    new THREE.MeshStandardMaterial({ color: 0x2dd4bf, emissive: 0x14b8a6, emissiveIntensity: 0.65, metalness: 0.5, roughness: 0.2 })
  );
  gyroRing1.rotation.set(Math.PI / 3, 0.3, 0);
  coreGroup.add(gyroRing1);

  const gyroRing2 = new THREE.Mesh(
    new THREE.TorusGeometry(1.62, 0.015, 12, 90),
    new THREE.MeshStandardMaterial({ color: 0xfb923c, emissive: 0xf97316, emissiveIntensity: 0.55, transparent: true, opacity: 0.7 })
  );
  gyroRing2.rotation.set(-Math.PI / 3.2, -0.4, 0.2);
  coreGroup.add(gyroRing2);

  const auraMat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uColorA: { value: new THREE.Color(0xf97316) },
      uColorB: { value: new THREE.Color(0x14c5d4) },
    },
    vertexShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      void main() {
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        vNormal = normalize(normalMatrix * normal);
        vViewDir = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }
    `,
    fragmentShader: `
      varying vec3 vNormal;
      varying vec3 vViewDir;
      uniform float uTime;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      void main() {
        float fresnel = pow(1.0 - max(dot(normalize(vNormal), normalize(vViewDir)), 0.0), 2.4);
        float pulse = 0.72 + 0.28 * sin(uTime * 2.2);
        vec3 col = mix(uColorA, uColorB, 0.5 + 0.5 * sin(uTime * 1.1 + vNormal.y * 2.0));
        gl_FragColor = vec4(col, fresnel * pulse * 0.75);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: THREE.AdditiveBlending,
  });
  const coreAura = new THREE.Mesh(new THREE.SphereGeometry(1.48, 32, 32), auraMat);
  coreGroup.add(coreAura);

  // 7 Multi-Layered Subtest Crystal Nodes
  const shapeFactories = [
    () => new THREE.OctahedronGeometry(0.76, 0),
    () => new THREE.DodecahedronGeometry(0.68, 0),
    () => new THREE.IcosahedronGeometry(0.72, 0),
  ];

  const crystals = []; // array of composite node records
  const hitMeshes = [];

  BANK.subtests.forEach((st, i) => {
    const angle = (i / BANK.subtests.length) * Math.PI * 2;
    const radius = 3.55;
    const baseY = 1.0 + Math.sin(i * 1.85) * 0.42;
    const basePos = new THREE.Vector3(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);

    const nodeGroup = new THREE.Group();
    nodeGroup.position.copy(basePos);
    group.add(nodeGroup);

    const innerGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.36, 0),
      new THREE.MeshBasicMaterial({ color: st.color })
    );
    nodeGroup.add(innerGem);

    const outerMat = new THREE.MeshPhysicalMaterial({
      color: st.color,
      emissive: st.color,
      emissiveIntensity: 0.32,
      metalness: 0.1,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      iridescence: 0.75,
      transparent: true,
      opacity: 0.88,
      flatShading: true,
    });
    const outerMesh = new THREE.Mesh(shapeFactories[i % shapeFactories.length](), outerMat);
    outerMesh.userData = { code: st.code, subtest: st };
    nodeGroup.add(outerMesh);
    hitMeshes.push(outerMesh);

    const haloMat = new THREE.MeshBasicMaterial({ color: st.color, transparent: true, opacity: 0.45 });
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.98, 0.016, 10, 64), haloMat);
    halo.rotation.set(Math.PI / 2.4 + i * 0.35, i * 0.5, 0);
    nodeGroup.add(halo);

    const sat = new THREE.Mesh(
      new THREE.SphereGeometry(0.085, 12, 12),
      new THREE.MeshBasicMaterial({ color: 0xffffff })
    );
    nodeGroup.add(sat);

    // Dynamic tether line from center core to crystal
    const tetherGeo = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 1.25, 0),
      basePos.clone(),
    ]);
    const tetherMat = new THREE.LineBasicMaterial({ color: st.color, transparent: true, opacity: 0.22 });
    const tether = new THREE.Line(tetherGeo, tetherMat);
    group.add(tether);

    crystals.push({
      code: st.code,
      subtest: st,
      nodeGroup,
      outerMesh,
      outerMat,
      innerGem,
      halo,
      haloMat,
      sat,
      tether,
      tetherGeo,
      tetherMat,
      baseY,
      angle,
      scaleVal: 1,
    });
  });

  // Floating Labels + Tooltip + Dock Pills
  const tooltip = $("#scene-tooltip");
  const labelBox = $("#labels");
  const dockEl = $("#scene-dock");
  let hoveredCode = null;
  let autoSpin = true;

  function setHovered(code) {
    hoveredCode = code;
    if (!code) {
      tooltip.hidden = true;
    } else {
      const node = crystals.find(c => c.code === code);
      if (node) {
        const st = node.subtest;
        const best = bestScores()[st.code];
        const pkgCnt = CATALOG?.counts?.[st.code] || 0;
        tooltip.innerHTML = `
          <div class="scene-tooltip-head">
            <span class="crystal-dot" style="--c:${st.color}"></span>
            <strong>${st.code} — ${escHtml(st.name)}</strong>
          </div>
          <span>${best != null ? `Skor terbaik ${best}%` : "Belum diuji"} &bull; ${st.questionCount} soal &bull; ${pkgCnt} modul</span>
          <em>Klik untuk masuk Ruang Subtes &rarr;</em>`;
        tooltip.hidden = false;
      }
    }
    labelEls.forEach(item => item.el.classList.toggle("is-hovered", item.code === code));
    dockEl.querySelectorAll(".dock-pill").forEach(p => p.classList.toggle("active", p.dataset.code === code));
  }

  const labelEls = crystals.map(c => {
    const st = c.subtest;
    const el = document.createElement("button");
    el.type = "button";
    el.className = "crystal-label";
    el.style.setProperty("--c", st.color);
    el.innerHTML = `<span class="crystal-dot"></span><span>${st.code}</span><span class="crystal-score"></span>`;
    el.addEventListener("mouseenter", () => setHovered(st.code));
    el.addEventListener("mouseleave", () => setHovered(null));
    el.addEventListener("focus", () => setHovered(st.code));
    el.addEventListener("blur", () => setHovered(null));
    el.addEventListener("click", () => openSubtestHub(st.code));
    labelBox.appendChild(el);
    return { code: st.code, el };
  });

  dockEl.innerHTML = crystals.map(c =>
    `<button class="dock-pill" data-code="${c.code}" style="--c:${c.subtest.color}" type="button"><i></i>${c.code}</button>`
  ).join("");
  dockEl.querySelectorAll(".dock-pill").forEach(btn => {
    btn.addEventListener("mouseenter", () => setHovered(btn.dataset.code));
    btn.addEventListener("mouseleave", () => setHovered(null));
    btn.addEventListener("click", () => openSubtestHub(btn.dataset.code));
  });

  window.__refreshSceneLabels = () => {
    const best = bestScores();
    labelEls.forEach(({ code, el }) => {
      const s = best[code];
      el.querySelector(".crystal-score").textContent = s != null ? `• ${s}%` : "";
    });
  };
  window.__refreshSceneLabels();

  // HUD Controls
  const autoSpinBtn = $("#scene-auto-spin");
  $("#scene-zoom-in").addEventListener("click", () => { targetDist = Math.max(7.2, targetDist - 1.3); });
  $("#scene-zoom-out").addEventListener("click", () => { targetDist = Math.min(14.5, targetDist + 1.3); });
  autoSpinBtn.addEventListener("click", () => {
    autoSpin = !autoSpin;
    autoSpinBtn.classList.toggle("active", autoSpin);
  });

  let dragging = false, px = 0, py = 0, moved = 0;
  let rotY = 0.25, rotX = 0.12, velY = 0, velX = 0;
  let ptrX = 0, ptrY = 0;

  $("#scene-reset").addEventListener("click", () => {
    rotY = 0.25; rotX = 0.12; velY = 0; velX = 0; targetDist = 10.6;
    autoSpin = true; autoSpinBtn.classList.add("active");
    setHovered(null);
  });

  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();

  canvas.addEventListener("pointerdown", (e) => {
    dragging = true; px = e.clientX; py = e.clientY; moved = 0;
    velY = 0; velX = 0;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    ptrX = mouse.x; ptrY = mouse.y;

    if (dragging) {
      const dx = e.clientX - px, dy = e.clientY - py;
      px = e.clientX; py = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      velY = dx * 0.0075;
      velX = dy * 0.0038;
      rotY += velY;
      rotX = Math.max(-0.26, Math.min(0.55, rotX + velX));
    } else {
      ray.setFromCamera(mouse, camera);
      const hit = ray.intersectObjects(hitMeshes);
      if (hit.length) {
        canvas.style.cursor = "pointer";
        setHovered(hit[0].object.userData.code);
      } else {
        canvas.style.cursor = "grab";
        if (hoveredCode) setHovered(null);
      }
    }
  });
  canvas.addEventListener("pointerup", (e) => {
    dragging = false;
    if (moved < 6) {
      const rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      ray.setFromCamera(mouse, camera);
      const hit = ray.intersectObjects(hitMeshes);
      if (hit.length) openSubtestHub(hit[0].object.userData.code);
    }
  });
  canvas.addEventListener("pointerleave", () => {
    ptrX = 0; ptrY = 0;
    if (!dragging) setHovered(null);
  });

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);
    if ($("#tab-home").hidden) return;
    const t = clock.getElapsedTime();

    starMat.uniforms.uTime.value = reducedMotion ? 0 : t;
    auraMat.uniforms.uTime.value = reducedMotion ? 0 : t;

    // Smooth rotational inertia + gentle auto-orbit
    if (!dragging) {
      rotY += velY;
      rotX = Math.max(-0.26, Math.min(0.55, rotX + velX));
      velY *= 0.92;
      velX *= 0.9;
      if (autoSpin && !reducedMotion && Math.abs(velY) < 0.001) {
        rotY += hoveredCode ? 0.0005 : 0.002;
      }
    }
    group.rotation.y = rotY;
    group.rotation.x = rotX;

    // Smooth camera zoom + subtle spatial parallax
    camDist += (targetDist - camDist) * 0.1;
    const targetCamX = reducedMotion ? 0 : ptrX * 0.55;
    const targetCamY = (camDist * 0.46) + (reducedMotion ? 0 : ptrY * 0.35);
    camera.position.x += (targetCamX - camera.position.x) * 0.08;
    camera.position.y += (targetCamY - camera.position.y) * 0.08;
    camera.position.z += (camDist - camera.position.z) * 0.1;
    camera.lookAt(0, 0.72, 0);

    if (!reducedMotion) {
      core.rotation.y = t * 0.55;
      core.rotation.x = t * 0.25;
      coreCage.rotation.y = -t * 0.35;
      gyroRing1.rotation.z = t * 0.6;
      gyroRing2.rotation.z = -t * 0.45;
      stars.rotation.y = t * 0.018;
    }

    crystals.forEach((c, i) => {
      const isHov = hoveredCode === c.code;
      const targetScale = isHov ? 1.28 : (hoveredCode ? 0.93 : 1.0);
      c.scaleVal += (targetScale - c.scaleVal) * 0.14;
      c.nodeGroup.scale.setScalar(c.scaleVal);
      c.outerMat.emissiveIntensity = isHov ? 0.85 : 0.32;
      c.haloMat.opacity = isHov ? 0.95 : 0.42;
      c.tetherMat.opacity = isHov ? 0.88 : (hoveredCode ? 0.09 : 0.22);

      if (!reducedMotion) {
        const floatY = c.baseY + Math.sin(t * 1.45 + i * 1.35) * 0.18;
        c.nodeGroup.position.y = floatY;
        c.outerMesh.rotation.y = t * 0.65 + i;
        c.outerMesh.rotation.x = Math.sin(t * 0.5 + i) * 0.25;
        c.innerGem.rotation.y = -t * 1.1;
        c.halo.rotation.z = t * (isHov ? 1.6 : 0.55);
        c.sat.position.set(Math.cos(t * 1.8 + i) * 0.98, Math.sin(t * 1.8 + i) * 0.28, Math.sin(t * 1.8 + i) * 0.98);

        const posAttr = c.tetherGeo.attributes.position;
        posAttr.setXYZ(1, c.nodeGroup.position.x, floatY, c.nodeGroup.position.z);
        posAttr.needsUpdate = true;
      }
    });

    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w > 0 && h > 0) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);

      crystals.forEach((c, i) => {
        const v = new THREE.Vector3();
        c.nodeGroup.getWorldPosition(v);
        v.y += 1.05 * c.scaleVal;
        v.project(camera);
        const el = labelEls[i].el;
        if (v.z >= 1) {
          el.style.display = "none";
          return;
        }
        el.style.display = "inline-flex";
        el.style.left = `${(v.x * 0.5 + 0.5) * w}px`;
        el.style.top = `${(-v.y * 0.5 + 0.5) * h}px`;
        const depthScale = Math.max(0.78, Math.min(1.12, 1.15 - (v.z - 0.72) * 1.3));
        el.style.setProperty("--lscale", depthScale.toFixed(2));
        el.style.zIndex = String(Math.round((1 - v.z) * 100));
        el.style.opacity = hoveredCode && hoveredCode !== c.code ? "0.45" : String(Math.max(0.58, Math.min(1, 1.15 - (v.z - 0.7) * 1.6)));
      });

      renderer.render(scene, camera);
    }
  }
  animate();
}

/* ---------- Kuis Interaktif ---------- */
async function startDrill(code, overrideCount = null) {
  const st = BANK.subtests.find(s => s.code === code);
  if (!st) return;
  let list = [];
  try { list = await loadSubtestQuestions(code); }
  catch (e) { alert(`Gagal memuat bank soal ${code}: ${e.message}`); return; }
  if (!list.length) { alert(`Belum ada soal di subtes ${code}.`); return; }

  const want = overrideCount ?? (chosenCount[code] ?? 10);
  const pool = shuffle(list);
  const n = want === "all" ? pool.length : Math.min(want, pool.length);
  startQuiz({
    mode: `Latihan ${st.code} — ${st.name}`,
    title: `Latihan ${st.code}`,
    questions: pool.slice(0, n),
    minutesPerQuestion: st.minutesPerQuestion,
    key: code,
    studyMode: quizMode === "study",
  });
}

async function startTryout() {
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

  quiz = {
    ...cfg,
    answers: new Array(cfg.questions.length).fill(null),
    flags: new Array(cfg.questions.length).fill(false),
    index: 0,
    totalSeconds: Math.round(cfg.questions.length * cfg.minutesPerQuestion * 60),
    elapsed: 0,
    timerId: null,
  };

  $("#quiz-view").hidden = false;
  $("#quiz-title").textContent = cfg.title;
  $("#quiz-mode-badge").textContent = cfg.studyMode ? "Mode Belajar" : "Mode Ujian";
  renderQuestion();
  startQuizTimer();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function startQuizTimer() {
  const el = $("#quiz-timer");
  el.classList.remove("low");
  if (quiz.studyMode) {
    el.textContent = "00:00";
    quiz.timerId = setInterval(() => {
      if (!quiz) return;
      quiz.elapsed++;
      el.textContent = fmtTime(quiz.elapsed);
    }, 1000);
  } else {
    el.textContent = fmtTime(quiz.totalSeconds);
    quiz.timerId = setInterval(() => {
      if (!quiz) return;
      quiz.totalSeconds--;
      el.textContent = fmtTime(Math.max(0, quiz.totalSeconds));
      if (quiz.totalSeconds <= 60) el.classList.add("low");
      if (quiz.totalSeconds <= 0) finishQuiz(true);
    }, 1000);
  }
}

function selectQuizOption(optIdx) {
  if (!quiz) return;
  quiz.answers[quiz.index] = optIdx;
  renderQuestion();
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
    fb.innerHTML = `<strong>${ok ? "Kata Tutor: Tepat sekali!" : `Kata Tutor: Belum tepat — Jawaban benar ${LETTERS[q.answer]}`}</strong><div>${escHtml(q.explanation)}</div>`;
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
    b.addEventListener("click", () => { quiz.index = i; renderQuestion(); });
    grid.appendChild(b);
  });

  $("#prev-q").disabled = quiz.index === 0;
  $("#next-q").textContent = quiz.index === quiz.questions.length - 1 ? "Selesai →" : "Berikutnya →";
}

function finishQuiz(timeUp = false) {
  if (!quiz) return;
  clearInterval(quiz.timerId);
  const total = quiz.questions.length;
  let score = 0;
  quiz.questions.forEach((q, i) => { if (quiz.answers[i] === q.answer) score++; });
  const pct = Math.round((score / total) * 100);
  const earnedXp = total * 10 + score * 5;
  saveBest(quiz.key, pct);
  saveAttempt({ mode: quiz.mode, score, total, pct });
  addDailyProgress(total);
  addXp(earnedXp);

  $("#quiz-view").hidden = true;
  $("#result-view").hidden = false;
  $("#result-xp-badge").textContent = `+${earnedXp} XP Didapat!`;
  $("#result-title").textContent = (timeUp ? "Waktu Habis — " : "") + quiz.mode;
  $("#result-score").textContent = `${score} / ${total} benar (${pct}%)`;
  $("#result-detail").textContent = pct >= 80
    ? "Keren banget! Kamu makin siap menembus PTN impianmu."
    : pct >= 60
      ? "Bagus! Pelajari pembahasan tutor di bawah untuk menembus 80%+."
      : "Nggak apa-apa, baca pembahasan tutor di bawah pelan-pelan lalu coba lagi ya!";

  const reviewEl = $("#review-list");
  reviewEl.innerHTML = quiz.questions.map((q, i) => {
    const mine = quiz.answers[i];
    const ok = mine === q.answer;
    const pdfLink = q.sourceFileId
      ? ` &nbsp;<a href="https://drive.google.com/file/d/${q.sourceFileId}/view" target="_blank" rel="noopener" style="font-size:.82rem;">PDF Asli &nearr;</a>`
      : "";
    return `<article class="review-item ${ok ? "correct" : "wrong"}">
      <p><strong>${i + 1}. ${q.subtest}</strong> &nbsp;<span class="pill ${ok ? "ok" : "no"}">${ok ? "Benar" : "Salah"}</span>${pdfLink}</p>
      <p style="white-space:pre-line">${escHtml(q.prompt)}</p>
      <p>Jawabanmu: <strong>${mine == null ? "— (tidak dijawab)" : `${LETTERS[mine]}. ${escHtml(q.options[mine])}`}</strong></p>
      <p>Kunci: <strong>${LETTERS[q.answer]}. ${escHtml(q.options[q.answer])}</strong></p>
      <div class="exp"><strong>Pembahasan Tutor:</strong> ${escHtml(q.explanation)}</div>
    </article>`;
  }).join("");
  renderMath(reviewEl);

  quiz = null;
  window.scrollTo({ top: 0, behavior: "smooth" });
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
  $("#viewer-body").classList.remove("ljk-hidden");
  $("#viewer-toggle-ljk").textContent = "Sembunyikan LJK";
  $("#viewer-focus-btn").textContent = "Fokus";
  $("#viewer-pair-switch").hidden = !pairFile;
  $("#viewer-fav-btn").classList.toggle("active", getFavorites().includes(soalFile.id));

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
});

/* ---------- Bootstrap ---------- */
document.addEventListener("DOMContentLoaded", async () => {
  initTheme();
  try {
    const [idxRes, cRes] = await Promise.all([
      fetch("data/index.json").catch(() => null),
      fetch("catalog.json").catch(() => null),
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
  } catch (e) {
    document.body.innerHTML = "<p style='padding:40px'>Gagal memuat bank soal. Buka situs ini lewat server lokal atau GitHub Pages.</p>";
    return;
  }

  const totalQ = BANK.totalQuestions ?? (BANK.questions || []).length;
  $("#stat-total").textContent = totalQ.toLocaleString("id-ID");
  $("#stat-catalog").textContent = CATALOG ? CATALOG.totalFiles.toLocaleString("id-ID") : "0";
  $("#stat-paired").textContent = CATALOG ? (CATALOG.pairedCount || 0).toLocaleString("id-ID") : "0";
  $("#nav-catalog-count").textContent = CATALOG ? String(CATALOG.totalFiles) : "0";

  // Navbar
  $("#brand-home").addEventListener("click", () => switchTab("home"));
  $$(".nav-tab").forEach(btn => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));

  // Target PTN editor
  const openTargetEditor = () => {
    const cur = getTargetPtn();
    $("#input-ptn").value = cur.ptn || "";
    $("#input-jurusan").value = cur.jurusan || "";
    $("#target-editor").hidden = false;
    $("#input-ptn").focus();
  };
  $("#target-ptn-btn").addEventListener("click", openTargetEditor);
  $("#target-ptn-btn").addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openTargetEditor(); } });
  $("#save-target-ptn").addEventListener("click", () => {
    saveTargetPtn($("#input-ptn").value, $("#input-jurusan").value);
    $("#target-editor").hidden = true;
    renderTargetPtn();
  });
  $("#cancel-target-ptn").addEventListener("click", () => { $("#target-editor").hidden = true; });

  // Hero & Subhub
  $("#hero-start-smart").addEventListener("click", () => {
    const rec = getSmartRecommendation();
    quizMode = "study";
    startDrill(rec.subtest.code, 5);
  });
  $("#hero-open-catalog").addEventListener("click", () => switchTab("catalog"));
  $("#go-quiz-hub").addEventListener("click", () => switchTab("quiz-hub"));
  $("#subhub-back").addEventListener("click", () => switchTab("home"));

  // Tryout & Quiz Hub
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
  $("#flag-q").addEventListener("click", toggleQuizFlag);
  $("#prev-q").addEventListener("click", () => { if (quiz && quiz.index > 0) { quiz.index--; renderQuestion(); } });
  $("#next-q").addEventListener("click", () => {
    if (!quiz) return;
    if (quiz.index < quiz.questions.length - 1) { quiz.index++; renderQuestion(); }
    else finishQuiz();
  });
  $("#finish-quiz").addEventListener("click", () => finishQuiz());
  $("#quit-quiz").addEventListener("click", exitWorkspace);
  $("#retry-quiz").addEventListener("click", () => {
    if (lastQuizCfg && lastQuizCfg.key !== "TRYOUT") startDrill(lastQuizCfg.key);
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

  renderDashboard();
  initScene();
});
