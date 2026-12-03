/* Latihan SNBT 3D — Ruang Belajar Interaktif
   - Tab Navigasi (Beranda, Latihan Kuis, Bank Paket 1.498 PDF/PPTX, Progres)
   - Tema Gelap (Nebula) & Terang (Fokus Kertas)
   - Mode Belajar (Pembahasan Instan) & Mode Ujian (Timer) + Keyboard Shortcuts
   - Viewer PDF/PPTX + LJK Interaktif + 1-Klik Switcher Soal <-> Pembahasan + Mode Fokus
   - Streak Harian, Misi Harian, Lanjutkan Terakhir, Rekomendasi Pintar, Favorit */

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

const LETTERS = ["A", "B", "C", "D", "E"];
const DRILL_COUNTS = [5, 10, 15, 20];
const TRYOUT_COUNTS = [7, 14, 21, 28, 35];
const DAILY_GOAL = 10;

let BANK = null;            // { subtests:[], totalQuestions, driveQuestionCount, split: boolean, questions?: [] }
let SUBTEST_CACHE = new Map(); // code -> Question[] (lazy-loaded dari data/<CODE>.json)
let CATALOG = null;
let FILE_BY_ID = new Map();

let activeTab = "home";
let returnTab = "home";
let quizMode = "study"; // "study" | "exam"
let chosenCount = {};
let tryoutCount = 14;
let lastQuizCfg = null;
let quiz = null;
let catalogState = { subtest: "ALL", folder: "ALL", filter: "soal", query: "", limit: 24 };
let viewer = null; // { soalFile, pairFile, activeSide, count, answers, flags, keyMap, seconds, mode, running, timerId }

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
  } catch { /* abaikan error render LaTeX */ }
}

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
  // Fallback legacy questions.json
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
  if (b[key] == null || pct > b[key]) {
    b[key] = pct;
    writeJson("snbt3d-best", b);
  }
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

function getDailyLog() { return readJson("snbt3d-daily", {}); }
function addDailyProgress(units = 1) {
  const log = getDailyLog();
  const k = todayKey();
  log[k] = (log[k] || 0) + units;
  writeJson("snbt3d-daily", log);
  updateStreakUI();
}
function computeStreak() {
  const log = getDailyLog();
  let streak = 0;
  const d = new Date();
  // Jika hari ini belum belajar, cek mulai kemarin agar streak tidak langsung 0 di pagi hari
  const kToday = todayKey();
  if (!log[kToday]) d.setDate(d.getDate() - 1);
  while (true) {
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    if (log[k] && log[k] > 0) {
      streak++;
      d.setDate(d.getDate() - 1);
    } else {
      break;
    }
  }
  return { streak, todayUnits: log[kToday] || 0 };
}
function updateStreakUI() {
  const { streak } = computeStreak();
  $("#streak-count").textContent = String(streak);
}

/* ---------- Theme Toggle ---------- */
const TAB_TITLES = {
  home: "Beranda",
  "quiz-hub": "Latihan Kuis",
  catalog: "Bank Paket",
  progress: "Progres",
};

function applyTheme(theme) {
  document.documentElement.setAttribute("data-theme", theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "dark" ? "#0c1020" : "#f6f7fb");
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

/* ---------- Tab & Workspace Navigation ---------- */
function hideWorkspaces() {
  document.body.classList.remove("focus-mode");
  if (quiz && quiz.timerId) clearInterval(quiz.timerId);
  quiz = null;
  if (viewer && viewer.timerId) clearInterval(viewer.timerId);
  if (viewer) {
    $("#viewer-iframe").src = "about:blank";
    viewer = null;
  }
  $("#quiz-view").hidden = true;
  $("#result-view").hidden = true;
  $("#viewer-view").hidden = true;
}

function switchTab(tabName) {
  hideWorkspaces();
  activeTab = tabName;
  ["home", "quiz-hub", "catalog", "progress"].forEach(t => {
    $(`#tab-${t}`).hidden = t !== tabName;
  });
  $$(".nav-tab").forEach(btn => {
    const on = btn.dataset.tab === tabName;
    btn.classList.toggle("active", on);
    btn.setAttribute("aria-selected", String(on));
  });
  const titleEl = $("#page-title");
  if (titleEl) titleEl.textContent = TAB_TITLES[tabName] || "Beranda";
  if (tabName === "home") renderDashboard();
  if (tabName === "quiz-hub") renderQuizHub();
  if (tabName === "catalog") renderCatalog();
  if (tabName === "progress") renderProgressTab();
  window.scrollTo({ top: 0, behavior: "smooth" });
}

/* ---------- Smart Recommendation ---------- */
function getSmartRecommendation() {
  const best = bestScores();
  // Cari subtes yang belum dikerjakan atau skornya terendah
  let target = BANK.subtests[0];
  let lowest = Infinity;
  for (const st of BANK.subtests) {
    const s = best[st.code] == null ? -1 : best[st.code];
    if (s < lowest) { lowest = s; target = st; }
  }
  const reason = lowest === -1
    ? `Kamu belum mencoba ${target.name}. Mulai dari 5 soal Mode Belajar untuk pemanasan.`
    : `Skor terbaikmu di ${target.code} masih ${lowest}%. Latihan 5 soal lagi untuk menaikkan penguasaan.`;
  return { subtest: target, score: lowest, reason };
}

/* ---------- Render Tab 1: Beranda / Dashboard ---------- */
function renderDashboard() {
  updateStreakUI();
  const { todayUnits } = computeStreak();
  const pctMission = Math.min(100, Math.round((todayUnits / DAILY_GOAL) * 100));
  $("#mission-status").textContent = `${todayUnits} / ${DAILY_GOAL} poin`;
  $("#mission-bar").style.width = `${pctMission}%`;
  if (todayUnits >= DAILY_GOAL) {
    $("#mission-title").textContent = "Misi harian tercapai! Keren!";
    $("#mission-desc").textContent = "Streak hari ini sudah aman. Lanjutkan tambah paket atau coba Tryout Campuran.";
  } else {
    $("#mission-title").textContent = todayUnits === 0 ? "Bangun ritme belajar hari ini" : `Tinggal ${DAILY_GOAL - todayUnits} poin lagi`;
    $("#mission-desc").textContent = "1 soal kuis = 1 poin, 1 paket PDF selesai = 5 poin. Sedikit tapi konsisten setiap hari.";
  }

  // Lanjutkan Terakhir
  const last = getLastActivity();
  const contBtn = $("#continue-btn");
  if (last && last.type === "package" && FILE_BY_ID.has(last.fileId)) {
    const f = FILE_BY_ID.get(last.fileId);
    $("#continue-badge").textContent = `${f.subtest} • ${f.type}`;
    $("#continue-title").textContent = f.title;
    $("#continue-desc").textContent = "Lanjutkan mengerjakan paket ini tepat dari LJK terakhir yang tersimpan.";
    contBtn.textContent = "Lanjutkan Paket";
    contBtn.onclick = () => openViewer(f);
  } else if (last && last.type === "quiz") {
    $("#continue-badge").textContent = last.subtest || "Kuis";
    $("#continue-title").textContent = last.title || "Latihan Kuis";
    $("#continue-desc").textContent = "Ulangi latihan subtes ini dengan soal acak baru.";
    contBtn.textContent = "Latihan Lagi";
    contBtn.onclick = () => last.subtest && last.subtest !== "TRYOUT" ? startDrill(last.subtest, 5) : startTryout();
  } else {
    $("#continue-badge").textContent = "Mulai Baru";
    $("#continue-title").textContent = "Siap mulai sesi pertamamu?";
    $("#continue-desc").textContent = "Pilih salah satu dari 1.498 paket PDF/PPTX atau latihan kuis interaktif.";
    contBtn.textContent = "Buka Bank Paket";
    contBtn.onclick = () => switchTab("catalog");
  }

  // Rekomendasi Pintar
  const rec = getSmartRecommendation();
  $("#rec-badge").textContent = rec.score === -1 ? "Belum Dicoba" : `Skor ${rec.score}%`;
  $("#rec-title").textContent = `Fokus: ${rec.subtest.name} (${rec.subtest.code})`;
  $("#rec-desc").textContent = rec.reason;
  $("#rec-start-quiz").onclick = () => {
    quizMode = "study";
    startDrill(rec.subtest.code, 5);
  };
  $("#rec-open-pkg").onclick = () => jumpToCatalogSubtest(rec.subtest.code);

  // 7 Subtest Compact List
  const best = bestScores();
  const strip = $("#home-subtest-strip");
  strip.innerHTML = BANK.subtests.map(st => {
    const score = best[st.code] ?? 0;
    const pkgCnt = CATALOG?.counts?.[st.code] || 0;
    return `<div class="subject-row" style="--c:${st.color}">
      <div class="sub-badge">${st.code}</div>
      <div class="subject-info">
        <h4>${escHtml(st.name)}</h4>
        <p class="subject-meta">${st.questionCount} soal kuis${st.driveQuestionCount ? ` (${st.driveQuestionCount} AI)` : ""} &bull; ${pkgCnt} paket${best[st.code] != null ? ` &bull; Terbaik ${score}%` : ""}</p>
        <div class="bar thin"><div class="bar-fill" style="width:${score}%"></div></div>
      </div>
      <div class="subject-btns">
        <button class="btn primary sm home-drill-btn" data-code="${st.code}" type="button">Kuis</button>
        <button class="btn outline sm home-pkg-btn" data-code="${st.code}" type="button">Paket</button>
      </div>
    </div>`;
  }).join("");

  strip.querySelectorAll(".home-drill-btn").forEach(b => b.addEventListener("click", () => startDrill(b.dataset.code)));
  strip.querySelectorAll(".home-pkg-btn").forEach(b => b.addEventListener("click", () => jumpToCatalogSubtest(b.dataset.code)));
}

function jumpToCatalogSubtest(code) {
  catalogState.subtest = code;
  catalogState.folder = "ALL";
  catalogState.limit = 24;
  switchTab("catalog");
}

/* ---------- Render Tab 2: Latihan Kuis ---------- */
function renderQuizHub() {
  const best = bestScores();
  $$("#quiz-mode-toggle .seg-btn").forEach(b => b.classList.toggle("active", b.dataset.mode === quizMode));
  $("#mode-banner").innerHTML = quizMode === "study"
    ? "<strong>Mode Belajar aktif:</strong> Setiap kamu memilih jawaban, status benar/salah dan pembahasan langsung muncul agar pemahaman lebih cepat nempel."
    : "<strong>Mode Ujian aktif:</strong> Simulasi seperti UTBK sungguhan dengan timer hitung mundur — pembahasan baru ditampilkan setelah selesai.";

  const tc = $("#tryout-chips");
  tc.innerHTML = TRYOUT_COUNTS.map(n =>
    `<button class="chip ${tryoutCount === n ? "selected" : ""}" data-n="${n}" type="button">${n} soal</button>`
  ).join("");
  tc.querySelectorAll(".chip").forEach(btn => {
    btn.addEventListener("click", () => { tryoutCount = Number(btn.dataset.n); renderQuizHub(); });
  });
  $("#start-tryout").textContent = `Mulai Tryout (${tryoutCount} soal)`;
  $("#tryout-best").textContent = best["TRYOUT"] != null ? `Skor terbaik tryout: ${best["TRYOUT"]}%` : "Belum pernah tryout";

  const wrap = $("#subtest-cards");
  wrap.innerHTML = "";
  for (const st of BANK.subtests) {
    const count = chosenCount[st.code] ?? 10;
    const score = best[st.code] ?? 0;
    const pkgCnt = CATALOG?.counts?.[st.code] || 0;
    const card = document.createElement("div");
    card.className = "subject-card";
    card.style.setProperty("--c", st.color);
    card.innerHTML = `
      <div class="subject-card-head">
        <div class="sub-badge">${st.code}</div>
        <div style="flex:1;min-width:0;">
          <div class="panel-row">
            <h3>${escHtml(st.name)}</h3>
            <span class="pill ${score >= 70 ? "ok" : "muted"}">${best[st.code] != null ? `${score}%` : "Baru"}</span>
          </div>
          <p>${escHtml(st.blurb)}</p>
        </div>
      </div>
      <div class="bar thin"><div class="bar-fill" style="width:${score}%"></div></div>
      <div class="chips" data-code="${st.code}">
        ${getDrillCountsFor(st.questionCount).map(n => `<button class="chip ${count === n ? "selected" : ""}" data-n="${n}" type="button">${n}</button>`).join("")}
        <button class="chip ${count === "all" ? "selected" : ""}" data-n="all" type="button">Semua (${st.questionCount})</button>
      </div>
      <div class="subject-card-actions">
        <button class="btn primary sm start-drill" data-code="${st.code}" type="button">Mulai ${count === "all" ? st.questionCount : Math.min(count, st.questionCount)} soal</button>
        ${pkgCnt ? `<button class="btn outline sm jump-catalog" data-code="${st.code}" type="button">${pkgCnt} paket</button>` : ""}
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
  wrap.querySelectorAll(".jump-catalog").forEach(btn => btn.addEventListener("click", () => jumpToCatalogSubtest(btn.dataset.code)));
}

/* ---------- Render Tab 3: Bank Paket (1.498 PDF/PPTX) ---------- */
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
  sel.innerHTML = `<option value="ALL">Semua Folder / Koleksi (${sorted.length || 1})</option>` +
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
    metaEl.textContent = "Katalog PDF/PPTX belum tersedia. Jalankan `npm run sync:catalog`.";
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
  metaEl.textContent = `Menampilkan ${shown.length} dari ${filtered.length} file (total ${CATALOG.totalFiles} file • ${CATALOG.pairedCount || 0} paket terhubung Pembahasan 1-klik).`;

  if (shown.length === 0) {
    grid.innerHTML = `<p class="section-sub">Tidak ada paket yang cocok dengan filter ini. Coba ganti filter ke "Semua File" atau hapus kata kunci.</p>`;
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
          <span class="pill accent">${escHtml(f.subtest)}</span>
          <span class="pill ${typeClass}">${escHtml(f.type)}</span>
          ${!f.isPembahasan && f.pairId ? `<span class="pill ok">+ Pembahasan</span>` : ""}
          ${f.isPembahasan ? `<span class="pill info">Pembahasan</span>` : ""}
          ${done ? `<span class="pill ok">Selesai${done.pct != null ? ` ${done.pct}%` : ""}</span>` : ""}
        </div>
        <button class="icon-btn sm fav-toggle ${isFav ? "active" : ""}" data-id="${escHtml(f.id)}" type="button" title="Simpan ke favorit" aria-label="Favoritkan paket">
          <svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9z"/></svg>
        </button>
      </div>
      <p class="pkg-title">${escHtml(f.title)}</p>
      ${f.folder ? `<p class="pkg-folder">Koleksi: ${escHtml(f.folder)}</p>` : ""}
      <div class="pkg-actions">
        <button class="btn primary sm open-pkg" data-id="${escHtml(f.id)}" type="button">${f.isPembahasan ? "Buka pembahasan" : "Kerjakan + LJK"}</button>
        <a class="btn ghost sm" href="${driveUrl}" target="_blank" rel="noopener" title="Buka di Google Drive">Drive</a>
      </div>
    </article>`;
  }).join("");

  grid.querySelectorAll(".open-pkg").forEach(btn => {
    btn.addEventListener("click", () => {
      const f = FILE_BY_ID.get(btn.dataset.id);
      if (f) openViewer(f);
    });
  });
  grid.querySelectorAll(".fav-toggle").forEach(btn => {
    btn.addEventListener("click", () => {
      const on = toggleFavorite(btn.dataset.id);
      btn.classList.toggle("active", on);
      if (catalogState.filter === "fav") renderCatalog();
    });
  });

  moreBtn.hidden = shown.length >= filtered.length;
  moreBtn.textContent = `Tampilkan Lebih Banyak (${filtered.length - shown.length} tersisa)`;
}

/* ---------- Render Tab 4: Progres & Drive ---------- */
function renderProgressTab() {
  const { streak, todayUnits } = computeStreak();
  const attempts = getAttempts();
  const doneCount = Object.keys(getDonePackages()).length;
  const avg = attempts.length ? Math.round(attempts.reduce((s, a) => s + (a.pct || 0), 0) / attempts.length) : 0;

  $("#progress-kpis").innerHTML = `
    <div class="kpi"><span>Streak harian</span><strong>${streak} hari</strong></div>
    <div class="kpi"><span>Poin hari ini</span><strong>${todayUnits} / ${DAILY_GOAL}</strong></div>
    <div class="kpi"><span>Paket PDF selesai</span><strong>${doneCount}</strong></div>
    <div class="kpi"><span>Rata-rata skor</span><strong>${attempts.length ? `${avg}%` : "—"}</strong></div>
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
    favBox.innerHTML = `<p class="section-sub">Belum ada paket yang difavoritkan. Klik ikon bintang di Bank Paket atau Viewer untuk menyimpannya di sini.</p>`;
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
    ? `<p class="section-sub">Belum ada riwayat sesi. Selesaikan 1 sesi kuis atau koreksi LJK untuk mencatat progresmu.</p>`
    : `<table class="history-table"><tr><th>Waktu</th><th>Sesi</th><th>Skor</th></tr>${attempts.slice(0, 15).map(a =>
        `<tr><td>${new Date(a.at).toLocaleString("id-ID")}</td><td>${escHtml(a.mode)}</td><td><strong>${a.score}/${a.total}</strong> (${a.pct}%)</td></tr>`).join("")}</table>`;

  $("#drive-list").innerHTML = [
    ...BANK.subtests.map(st => ({ label: `${st.code} — ${st.name}`, url: DRIVE[st.code] })),
    { label: "Tryout — Folder Tryout", url: DRIVE.TRYOUT },
  ].map(d => `<a href="${d.url}" target="_blank" rel="noopener">${escHtml(d.label)}<small>Buka di Google Drive &nearr;</small></a>`).join("");
}

/* ---------- 3D Interactive Orbit Scene ---------- */
function initScene() {
  const canvas = $("#scene");
  if (typeof THREE === "undefined") {
    canvas.outerHTML = "<p class='section-sub' style='padding:24px;text-align:center'>Peta 3D memerlukan koneksi internet untuk Three.js. Semua fitur latihan di bawah tetap berjalan normal.</p>";
    return;
  }

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(46, canvas.clientWidth / canvas.clientHeight, 0.1, 100);
  camera.position.set(0, 5.2, 10.6);
  camera.lookAt(0, 0.5, 0);

  scene.add(new THREE.AmbientLight(0xffffff, 0.85));
  const keyLight = new THREE.PointLight(0xa78bfa, 1.8, 35);
  keyLight.position.set(6, 9, 7);
  scene.add(keyLight);
  const rimLight = new THREE.PointLight(0x38bdf8, 1.4, 35);
  rimLight.position.set(-7, 4, -5);
  scene.add(rimLight);

  // Subtle ambient starfield
  const starCount = 160;
  const starPos = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    starPos[i * 3] = (Math.random() - 0.5) * 26;
    starPos[i * 3 + 1] = (Math.random() - 0.5) * 14 + 2;
    starPos[i * 3 + 2] = (Math.random() - 0.5) * 24 - 4;
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xc4b5fd, size: 0.08, transparent: true, opacity: 0.65 }));
  scene.add(stars);

  const group = new THREE.Group();
  scene.add(group);

  // Orbital rings
  const outerRing = new THREE.Mesh(
    new THREE.TorusGeometry(4.3, 0.045, 16, 120),
    new THREE.MeshStandardMaterial({ color: 0x8b5cf6, emissive: 0x7c3aed, emissiveIntensity: 0.75 })
  );
  outerRing.rotation.x = Math.PI / 2;
  outerRing.position.y = -0.25;
  group.add(outerRing);

  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(2.6, 0.025, 12, 90),
    new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.55, transparent: true, opacity: 0.65 })
  );
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.y = -0.22;
  group.add(innerRing);

  // Central SNBT Core
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.92, 0),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.7, metalness: 0.5, roughness: 0.2 })
  );
  core.position.y = 1.25;
  group.add(core);

  const coreWire = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.18, 0),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, wireframe: true, transparent: true, opacity: 0.22 })
  );
  coreWire.position.y = 1.25;
  group.add(coreWire);

  const crystals = [];
  BANK.subtests.forEach((st, i) => {
    const angle = (i / BANK.subtests.length) * Math.PI * 2;
    const r = 3.45;
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.72, 0),
      new THREE.MeshStandardMaterial({ color: st.color, emissive: st.color, emissiveIntensity: 0.42, metalness: 0.28, roughness: 0.22 })
    );
    mesh.position.set(Math.cos(angle) * r, 1.15 + Math.sin(i * 1.7) * 0.3, Math.sin(angle) * r);
    mesh.userData = { code: st.code, subtest: st, baseY: mesh.position.y };
    group.add(mesh);
    crystals.push(mesh);
  });

  const tooltip = $("#scene-tooltip");
  const labelBox = $("#labels");
  let hoveredCode = null;

  function showTooltip(st) {
    const best = bestScores()[st.code];
    const pkgCnt = CATALOG?.counts?.[st.code] || 0;
    tooltip.innerHTML = `<strong>${st.code} — ${escHtml(st.name)}</strong><span>${best != null ? `Skor terbaik ${best}%` : "Belum diuji"} &bull; ${pkgCnt} paket Drive</span>`;
    tooltip.hidden = false;
    hoveredCode = st.code;
  }
  function hideTooltip() {
    tooltip.hidden = true;
    hoveredCode = null;
  }

  const labelEls = crystals.map(m => {
    const st = m.userData.subtest;
    const el = document.createElement("button");
    el.type = "button";
    el.className = "crystal-label";
    el.textContent = st.code;
    el.style.borderColor = st.color;
    el.addEventListener("mouseenter", () => showTooltip(st));
    el.addEventListener("mouseleave", hideTooltip);
    el.addEventListener("click", () => startDrill(st.code));
    labelBox.appendChild(el);
    return el;
  });

  let dragging = false, px = 0, py = 0, rotY = 0, rotX = 0.14, moved = 0;
  const ray = new THREE.Raycaster();
  const mouse = new THREE.Vector2();

  canvas.addEventListener("pointerdown", (e) => {
    dragging = true; px = e.clientX; py = e.clientY; moved = 0;
    canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener("pointermove", (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    if (dragging) {
      const dx = e.clientX - px, dy = e.clientY - py;
      px = e.clientX; py = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      rotY += dx * 0.008;
      rotX = Math.max(-0.22, Math.min(0.55, rotX + dy * 0.004));
    } else {
      ray.setFromCamera(mouse, camera);
      const hit = ray.intersectObjects(crystals);
      if (hit.length) {
        canvas.style.cursor = "pointer";
        showTooltip(hit[0].object.userData.subtest);
      } else {
        canvas.style.cursor = "grab";
        hideTooltip();
      }
    }
  });
  canvas.addEventListener("pointerup", (e) => {
    dragging = false;
    if (moved < 6) {
      const rect = canvas.getBoundingClientRect();
      mouse.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      mouse.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      ray.setFromCamera(mouse, camera);
      const hit = ray.intersectObjects(crystals);
      if (hit.length) startDrill(hit[0].object.userData.code);
    }
  });
  canvas.addEventListener("pointerleave", () => { if (!dragging) hideTooltip(); });

  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const clock = new THREE.Clock();

  function animate() {
    requestAnimationFrame(animate);
    if ($("#tab-home").hidden) return; // Hemat GPU saat di tab lain / viewer!
    const t = clock.getElapsedTime();
    if (!dragging && !reducedMotion) rotY += 0.0016;
    group.rotation.y = rotY;
    group.rotation.x = rotX;
    if (!reducedMotion) {
      core.rotation.y = t * 0.5;
      coreWire.rotation.y = -t * 0.35;
      stars.rotation.y = t * 0.02;
    }
    crystals.forEach((m, i) => {
      const isHov = hoveredCode === m.userData.code;
      const targetScale = isHov ? 1.24 : 1.0;
      m.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.14);
      if (!reducedMotion) {
        m.rotation.y = t * 0.7 + i;
        m.position.y = m.userData.baseY + Math.sin(t * 1.4 + i * 1.3) * 0.16;
      }
    });

    const w = canvas.clientWidth, h = canvas.clientHeight;
    if (w > 0 && h > 0) {
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
      crystals.forEach((m, i) => {
        const v = new THREE.Vector3();
        m.getWorldPosition(v);
        v.y += 1.02;
        v.project(camera);
        labelEls[i].style.left = `${(v.x * 0.5 + 0.5) * w}px`;
        labelEls[i].style.top = `${(-v.y * 0.5 + 0.5) * h}px`;
        labelEls[i].style.display = v.z < 1 ? "block" : "none";
      });
      renderer.render(scene, camera);
    }
  }
  animate();
}

/* ---------- Kuis Interaktif (Lazy-Load + Mode Belajar + Mode Ujian + KaTeX) ---------- */
async function startDrill(code, overrideCount = null) {
  const st = BANK.subtests.find(s => s.code === code);
  if (!st) return;
  let list = [];
  try {
    list = await loadSubtestQuestions(code);
  } catch (e) {
    alert(`Gagal memuat bank soal ${code}: ${e.message}`);
    return;
  }
  if (!list.length) {
    alert(`Belum ada soal di subtes ${code}.`);
    return;
  }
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
  try {
    allLists = await Promise.all(BANK.subtests.map(st => loadSubtestQuestions(st.code)));
  } catch (e) {
    alert(`Gagal memuat soal tryout: ${e.message}`);
    return;
  }
  let picked = [];
  allLists.forEach((list) => {
    picked.push(...shuffle(list).slice(0, per));
  });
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
  hideWorkspaces();
  ["home", "quiz-hub", "catalog", "progress"].forEach(t => { $(`#tab-${t}`).hidden = true; });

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
  // Di Mode Belajar, jika sudah dijawab, biarkan terkunci atau boleh klik untuk lihat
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

  // Tampilkan sumber PDF & peringatan diagram jika soal berasal dari AI/Drive
  const srcBar = $("#q-source-bar");
  const diagNote = $("#q-diagram-note");
  if (q.sourceTitle || q.sourceFileId) {
    srcBar.hidden = false;
    const driveLink = q.sourceFileId ? `https://drive.google.com/file/d/${q.sourceFileId}/view` : null;
    const keyBadge = q.keyVerified === false
      ? `<span class="pill muted" title="Kunci diselesaikan otomatis oleh Gemini AI">Analisis AI</span>`
      : `<span class="pill ok">Kunci pembahasan</span>`;
    srcBar.innerHTML = `
      <div class="q-source-meta">
        <span>Sumber: <strong>${escHtml(q.sourceTitle || "Google Drive")}</strong></span>
        ${keyBadge}
      </div>
      ${driveLink ? `<a class="btn ghost sm" href="${driveLink}" target="_blank" rel="noopener">Lihat PDF asli</a>` : ""}
    `;
  } else {
    srcBar.hidden = true;
  }
  if (q.hasDiagram) {
    diagNote.hidden = false;
    diagNote.textContent = "Catatan: Soal ini merujuk gambar, grafik, atau diagram pada dokumen asli. Klik 'Lihat PDF Asli' di atas untuk melihat visual lengkapnya.";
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

  // Mode Belajar: Instant Feedback + Pembahasan langsung
  const fb = $("#instant-feedback");
  if (quiz.studyMode && mine != null) {
    const ok = mine === q.answer;
    fb.hidden = false;
    fb.className = `feedback ${ok ? "ok" : "no"}`;
    fb.innerHTML = `<strong>${ok ? "Benar!" : `Kurang tepat — Kunci: ${LETTERS[q.answer]}`}</strong><div>${escHtml(q.explanation)}</div>`;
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
  saveBest(quiz.key, pct);
  saveAttempt({ mode: quiz.mode, score, total, pct });
  addDailyProgress(total);

  $("#quiz-view").hidden = true;
  $("#result-view").hidden = false;
  $("#result-title").textContent = (timeUp ? "Waktu Habis — " : "") + quiz.mode;
  $("#result-score").textContent = `${score} / ${total} benar (${pct}%)`;
  $("#result-detail").textContent = pct >= 80
    ? "Mantap banget! Penguasaanmu di sesi ini sangat kuat."
    : pct >= 60
      ? "Bagus! Review pembahasan di bawah untuk menembus 80%+."
      : "Langkah awal yang bagus — pelajari pembahasan tiap nomor di bawah lalu coba lagi.";

  const reviewEl = $("#review-list");
  reviewEl.innerHTML = quiz.questions.map((q, i) => {
    const mine = quiz.answers[i];
    const ok = mine === q.answer;
    const pdfLink = q.sourceFileId
      ? ` &nbsp;<a href="https://drive.google.com/file/d/${q.sourceFileId}/view" target="_blank" rel="noopener" style="color:var(--sky);font-size:.82rem;">PDF Asli &nearr;</a>`
      : "";
    return `<article class="review-item ${ok ? "correct" : "wrong"}">
      <p><strong>${i + 1}. ${q.subtest}</strong> &nbsp;<span class="pill ${ok ? "ok" : "no"}">${ok ? "Benar" : "Salah"}</span>${pdfLink}</p>
      <p style="white-space:pre-line">${escHtml(q.prompt)}</p>
      <p>Jawabanmu: <strong>${mine == null ? "— (tidak dijawab)" : `${LETTERS[mine]}. ${escHtml(q.options[mine])}`}</strong></p>
      <p>Kunci: <strong>${LETTERS[q.answer]}. ${escHtml(q.options[q.answer])}</strong></p>
      <div class="exp"><strong>Pembahasan:</strong> ${escHtml(q.explanation)}</div>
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
  hideWorkspaces();
  ["home", "quiz-hub", "catalog", "progress"].forEach(t => { $(`#tab-${t}`).hidden = true; });

  // Tentukan pasangan Soal <-> Pembahasan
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

  // Switcher Soal <-> Pembahasan
  const pairSwitch = $("#viewer-pair-switch");
  pairSwitch.hidden = !pairFile;

  // Favorite button state
  const isFav = getFavorites().includes(soalFile.id);
  $("#viewer-fav-btn").classList.toggle("active", isFav);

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

  $$("#viewer-pair-switch .seg-btn").forEach(btn => {
    btn.classList.toggle("active", btn.dataset.side === side);
  });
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
    clearInterval(viewer.timerId);
    viewer.timerId = null;
    viewer.running = false;
  } else {
    viewer.running = true;
    viewer.timerId = setInterval(() => {
      if (!viewer) return;
      if (viewer.mode === "down") {
        viewer.seconds = Math.max(0, viewer.seconds - 1);
        if (viewer.seconds === 0) {
          clearInterval(viewer.timerId);
          viewer.timerId = null;
          viewer.running = false;
        }
      } else {
        viewer.seconds++;
      }
      updateViewerTimerUI();
    }, 1000);
  }
  updateViewerTimerUI();
}

function resetViewerTimer() {
  if (!viewer) return;
  if (viewer.timerId) clearInterval(viewer.timerId);
  viewer.timerId = null;
  viewer.running = false;
  const preset = Number($("#ljk-timer-preset").value) || 0;
  viewer.mode = preset === 0 ? "up" : "down";
  viewer.seconds = preset;
  updateViewerTimerUI();
}

function renderLjkRows() {
  if (!viewer) return;
  const box = $("#ljk-rows");
  let answered = 0, flagged = 0;
  let html = "";
  for (let n = 1; n <= viewer.count; n++) {
    const ans = viewer.answers[n] || null;
    const isFlag = !!viewer.flags[n];
    if (ans) answered++;
    if (isFlag) flagged++;
    const keyLetter = viewer.keyMap ? viewer.keyMap.get(n) : null;
    let gradeCls = "";
    if (keyLetter) gradeCls = ans === keyLetter ? " graded-ok" : " graded-no";
    html += `<div class="ljk-row${isFlag ? " flagged" : ""}${gradeCls}" data-n="${n}">
      <span class="ljk-num" title="Klik untuk tandai ragu-ragu">${n}</span>
      <div class="ljk-opts">
        ${LETTERS.map(L => `<button type="button" class="ljk-opt${ans === L ? " selected" : ""}${keyLetter === L ? " key-correct" : ""}" data-n="${n}" data-l="${L}">${L}</button>`).join("")}
      </div>
    </div>`;
  }
  box.innerHTML = html;
  $("#ljk-stats").textContent = `Terjawab ${answered} / ${viewer.count}${flagged ? ` • Ragu: ${flagged}` : ""}`;
  $("#ljk-progress-bar").style.width = `${Math.round((answered / viewer.count) * 100)}%`;
}

function parseAnswerKeyText(raw) {
  const map = new Map();
  const text = (raw || "").toUpperCase();
  const numbered = [...text.matchAll(/(\d{1,3})\s*[\.\)\-:\s]\s*([A-E])\b/g)];
  if (numbered.length >= 2) {
    for (const m of numbered) map.set(parseInt(m[1], 10), m[2]);
    return map;
  }
  const letters = text.match(/[A-E]/g) || [];
  letters.forEach((L, idx) => map.set(idx + 1, L));
  return map;
}

function gradeLjk() {
  if (!viewer) return;
  const keyMap = parseAnswerKeyText($("#ljk-key-input").value);
  if (keyMap.size === 0) {
    $("#ljk-grade-result").textContent = "Format kunci tidak dikenali. Contoh: ABCDE atau 1.A 2.B 3.C";
    return;
  }
  viewer.keyMap = keyMap;
  let correct = 0, total = 0;
  for (const [n, keyL] of keyMap.entries()) {
    if (n > viewer.count) continue;
    total++;
    if (viewer.answers[n] === keyL) correct++;
  }
  const pct = total ? Math.round((correct / total) * 100) : 0;
  $("#ljk-grade-result").textContent = `Skor: ${correct} / ${total} benar (${pct}%)`;
  saveLjkState();
  saveAttempt({ mode: `LJK ${viewer.soalFile.subtest}: ${viewer.soalFile.title}`, score: correct, total, pct });
  markPackageDone(viewer.soalFile.id, { pct });
  addDailyProgress(5);
  renderLjkRows();
}

/* ---------- Keyboard Shortcuts for Quiz ---------- */
document.addEventListener("keydown", (e) => {
  if (!quiz || $("#quiz-view").hidden) return;
  if (e.target.tagName === "INPUT" || e.target.tagName === "TEXTAREA") return;
  const k = e.key.toUpperCase();
  const letterIdx = LETTERS.indexOf(k);
  if (letterIdx !== -1 && letterIdx < quiz.questions[quiz.index].options.length) {
    selectQuizOption(letterIdx);
    return;
  }
  if (["1", "2", "3", "4", "5"].includes(k)) {
    const idx = Number(k) - 1;
    if (idx < quiz.questions[quiz.index].options.length) selectQuizOption(idx);
    return;
  }
  if (e.key === "ArrowRight" && quiz.index < quiz.questions.length - 1) {
    quiz.index++; renderQuestion();
  } else if (e.key === "ArrowLeft" && quiz.index > 0) {
    quiz.index--; renderQuestion();
  } else if (k === "R") {
    toggleQuizFlag();
  }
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

  // Stats
  const totalQ = BANK.totalQuestions ?? (BANK.questions || []).length;
  $("#stat-total").textContent = totalQ.toLocaleString("id-ID");
  $("#stat-catalog").textContent = CATALOG ? CATALOG.totalFiles.toLocaleString("id-ID") : "0";
  $("#stat-paired").textContent = CATALOG ? (CATALOG.pairedCount || 0).toLocaleString("id-ID") : "0";
  $("#nav-catalog-count").textContent = CATALOG ? String(CATALOG.totalFiles) : "0";

  // Topbar navigation
  $("#brand-home").addEventListener("click", () => switchTab("home"));
  $$(".nav-tab").forEach(btn => btn.addEventListener("click", () => switchTab(btn.dataset.tab)));

  // Hero & Home CTAs
  $("#hero-start-smart").addEventListener("click", () => {
    const rec = getSmartRecommendation();
    quizMode = "study";
    startDrill(rec.subtest.code, 5);
  });
  $("#hero-open-catalog").addEventListener("click", () => switchTab("catalog"));
  $("#go-quiz-hub").addEventListener("click", () => switchTab("quiz-hub"));

  // Quiz Hub mode toggle
  $("#quiz-mode-toggle").addEventListener("click", (e) => {
    const btn = e.target.closest(".seg-btn");
    if (!btn) return;
    quizMode = btn.dataset.mode;
    renderQuizHub();
  });
  $("#start-tryout").addEventListener("click", startTryout);

  // Catalog filters
  $("#catalog-search").addEventListener("input", (e) => {
    catalogState.query = e.target.value;
    catalogState.limit = 24;
    renderCatalog();
  });
  $("#catalog-folder-select").addEventListener("change", (e) => {
    catalogState.folder = e.target.value;
    catalogState.limit = 24;
    renderCatalog();
  });
  $("#catalog-type-chips").addEventListener("click", (e) => {
    const btn = e.target.closest(".chip");
    if (!btn) return;
    catalogState.filter = btn.dataset.filter;
    catalogState.limit = 24;
    $$("#catalog-type-chips .chip").forEach(b => b.classList.toggle("selected", b === btn));
    renderCatalog();
  });
  $("#catalog-more").addEventListener("click", () => {
    catalogState.limit += 24;
    renderCatalog();
  });

  // Quiz controls
  $("#flag-q").addEventListener("click", toggleQuizFlag);
  $("#prev-q").addEventListener("click", () => { if (quiz && quiz.index > 0) { quiz.index--; renderQuestion(); } });
  $("#next-q").addEventListener("click", () => {
    if (!quiz) return;
    if (quiz.index < quiz.questions.length - 1) { quiz.index++; renderQuestion(); }
    else finishQuiz();
  });
  $("#finish-quiz").addEventListener("click", () => finishQuiz());
  $("#quit-quiz").addEventListener("click", () => switchTab(returnTab));
  $("#retry-quiz").addEventListener("click", () => {
    if (lastQuizCfg && lastQuizCfg.key !== "TRYOUT") startDrill(lastQuizCfg.key);
    else startTryout();
  });
  $("#back-home").addEventListener("click", () => switchTab("home"));

  // Viewer controls
  $("#quit-viewer").addEventListener("click", () => switchTab(returnTab));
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
      const n = Number(optBtn.dataset.n);
      const l = optBtn.dataset.l;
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
    viewer.answers = {};
    viewer.flags = {};
    viewer.keyMap = null;
    $("#ljk-grade-result").textContent = "";
    saveLjkState();
    renderLjkRows();
  });
  $("#ljk-done-btn").addEventListener("click", () => {
    if (!viewer) return;
    const answered = Object.values(viewer.answers).filter(Boolean).length;
    markPackageDone(viewer.soalFile.id, { answered, total: viewer.count });
    addDailyProgress(5);
    switchTab(returnTab);
  });

  // Render initial state
  renderDashboard();
  initScene();
});
