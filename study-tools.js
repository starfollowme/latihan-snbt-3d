/* study-tools.js — Modul alat belajar interaktif RuangSNBT:
   1. SoundFX (Web Audio synthesized soft chimes — zero external files)
   2. AmbientAudio (Procedural Rain & Brown Noise focus audio)
   3. ScratchpadController (Kanvas coret-coretan digital di layar kuis)
   4. calculateUtbkScore (Estimasi skor UTBK skala 200-1000 + rekomendasi)
   5. export/importBackup (Backup & Restore seluruh progres localStorage) */

const STORAGE_PREFIX = "snbt3d-";

/* ---------- 1. Soft Web Audio Chimes ---------- */
export const SoundFX = (() => {
  let ctx = null;
  let muted = false;
  try { muted = JSON.parse(localStorage.getItem("snbt3d-sfx-muted") || "false"); } catch { muted = false; }

  function ensureCtx() {
    if (muted) return null;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) ctx = new AudioCtx();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});
    return ctx;
  }

  function tone(freq, duration = 0.14, type = "sine", volume = 0.08, delay = 0) {
    const c = ensureCtx();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  return {
    isMuted: () => muted,
    setMuted(v) {
      muted = Boolean(v);
      try { localStorage.setItem("snbt3d-sfx-muted", JSON.stringify(muted)); } catch {}
    },
    toggle() {
      this.setMuted(!muted);
      if (!muted) this.click();
      return muted;
    },
    click() { tone(520, 0.05, "sine", 0.04); },
    correct(combo = 1) {
      const boost = Math.min(combo - 1, 6) * 45;
      tone(523.25 + boost, 0.12, "triangle", 0.09, 0);
      tone(659.25 + boost, 0.16, "triangle", 0.09, 0.07);
    },
    wrong() {
      tone(240, 0.14, "sine", 0.07, 0);
      tone(195, 0.18, "sine", 0.06, 0.08);
    },
    complete() {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, idx) => tone(f, 0.22, "triangle", 0.08, idx * 0.085));
    },
  };
})();

/* ---------- 2. Procedural Ambient Focus Sound (Rain / Brown Noise) ---------- */
export const AmbientAudio = (() => {
  let ctx = null;
  let source = null;
  let gainNode = null;
  let activeMode = "off"; // "off" | "rain" | "brown"
  let volume = 0.22;

  function stop() {
    if (source) {
      try { source.stop(); source.disconnect(); } catch {}
      source = null;
    }
    activeMode = "off";
  }

  function start(mode) {
    stop();
    if (mode === "off") return "off";
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return "off";
    if (!ctx) ctx = new AudioCtx();
    if (ctx.state === "suspended") ctx.resume().catch(() => {});

    const sampleRate = ctx.sampleRate;
    const length = sampleRate * 3;
    const buffer = ctx.createBuffer(1, length, sampleRate);
    const data = buffer.getChannelData(0);

    if (mode === "brown") {
      let lastOut = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        data[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = data[i];
        data[i] *= 2.4;
      }
    } else {
      // Soft Rain (Pink-ish filtered noise)
      let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
      for (let i = 0; i < length; i++) {
        const white = Math.random() * 2 - 1;
        b0 = 0.99886 * b0 + white * 0.0555179;
        b1 = 0.99332 * b1 + white * 0.0750759;
        b2 = 0.96900 * b2 + white * 0.1538520;
        b3 = 0.86650 * b3 + white * 0.3104856;
        b4 = 0.55000 * b4 + white * 0.5329522;
        b5 = -0.7616 * b5 - white * 0.0168980;
        data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.04;
        b6 = white * 0.115926;
      }
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = mode === "brown" ? 420 : 1400;

    gainNode = ctx.createGain();
    gainNode.gain.value = volume;

    src.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(ctx.destination);
    src.start();
    source = src;
    activeMode = mode;
    return activeMode;
  }

  return {
    getMode: () => activeMode,
    setMode: (mode) => start(mode),
    cycle() {
      const next = activeMode === "off" ? "rain" : activeMode === "rain" ? "brown" : "off";
      return start(next);
    },
    stop,
  };
})();

/* ---------- 3. Digital Scratchpad Canvas (Coret-coretan PK/PM) ---------- */
export class ScratchpadController {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext("2d");
    this.drawing = false;
    this.color = "#00a8b5";
    this.eraser = false;
    this.lineWidth = 2.6;
    this.strokes = [];
    this.currentStroke = null;
    this._bind();
  }

  resize() {
    const rect = this.canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.round(rect.width * dpr);
    const h = Math.round(rect.height * dpr);
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
      this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.redraw();
    }
  }

  setColor(hex) {
    this.eraser = false;
    this.color = hex;
  }

  setEraser(on) {
    this.eraser = Boolean(on);
  }

  clear() {
    this.strokes = [];
    this.redraw();
  }

  undo() {
    this.strokes.pop();
    this.redraw();
  }

  redraw() {
    const rect = this.canvas.getBoundingClientRect();
    this.ctx.clearRect(0, 0, rect.width || this.canvas.width, rect.height || this.canvas.height);
    for (const stroke of this.strokes) {
      if (stroke.points.length < 2) continue;
      this.ctx.save();
      this.ctx.lineCap = "round";
      this.ctx.lineJoin = "round";
      this.ctx.lineWidth = stroke.width;
      if (stroke.eraser) {
        this.ctx.globalCompositeOperation = "destination-out";
        this.ctx.strokeStyle = "rgba(0,0,0,1)";
      } else {
        this.ctx.globalCompositeOperation = "source-over";
        this.ctx.strokeStyle = stroke.color;
      }
      this.ctx.beginPath();
      this.ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length; i++) {
        this.ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
      }
      this.ctx.stroke();
      this.ctx.restore();
    }
  }

  _point(e) {
    const rect = this.canvas.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  _bind() {
    this.canvas.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      this.resize();
      this.drawing = true;
      this.canvas.setPointerCapture(e.pointerId);
      const pt = this._point(e);
      this.currentStroke = {
        color: this.color,
        eraser: this.eraser,
        width: this.eraser ? 18 : this.lineWidth,
        points: [pt],
      };
      this.strokes.push(this.currentStroke);
    });

    this.canvas.addEventListener("pointermove", (e) => {
      if (!this.drawing || !this.currentStroke) return;
      const pt = this._point(e);
      const pts = this.currentStroke.points;
      const prev = pts[pts.length - 1];
      pts.push(pt);

      this.ctx.save();
      this.ctx.lineCap = "round";
      this.ctx.lineJoin = "round";
      this.ctx.lineWidth = this.currentStroke.width;
      if (this.currentStroke.eraser) {
        this.ctx.globalCompositeOperation = "destination-out";
        this.ctx.strokeStyle = "rgba(0,0,0,1)";
      } else {
        this.ctx.globalCompositeOperation = "source-over";
        this.ctx.strokeStyle = this.currentStroke.color;
      }
      this.ctx.beginPath();
      this.ctx.moveTo(prev.x, prev.y);
      this.ctx.lineTo(pt.x, pt.y);
      this.ctx.stroke();
      this.ctx.restore();
    });

    const end = () => { this.drawing = false; this.currentStroke = null; };
    this.canvas.addEventListener("pointerup", end);
    this.canvas.addEventListener("pointercancel", end);
  }
}

/* ---------- 4. UTBK Score Estimator (Skala 200-1000) ---------- */
const SUBTEST_WEIGHTS = { PU: 1.05, PPU: 0.95, PBM: 0.95, LBI: 1.0, LBE: 1.05, PK: 1.12, PM: 1.12 };

export function pctToUtbk(pct, code = "PU") {
  const clamped = Math.max(0, Math.min(100, Number(pct) || 0));
  const w = SUBTEST_WEIGHTS[code] || 1.0;
  // Kurva S lembut skala 220..960
  const norm = clamped / 100;
  const curved = Math.pow(norm, 0.88);
  return Math.round(Math.min(1000, 220 + curved * 710 * (0.92 + (w - 0.95) * 0.45)));
}

export function calculateUtbkProfile(subtests, bestScoresMap) {
  const breakdown = subtests.map((st) => {
    const raw = bestScoresMap[st.code];
    const tested = raw != null && Number.isFinite(raw);
    const utbk = tested ? pctToUtbk(raw, st.code) : null;
    return { code: st.code, name: st.name, pct: tested ? raw : 0, tested, utbk };
  });
  const testedItems = breakdown.filter((b) => b.tested);
  const averageUtbk = testedItems.length
    ? Math.round(testedItems.reduce((s, b) => s + b.utbk, 0) / testedItems.length)
    : 0;

  let tier = "Belum Terukur";
  let advice = "Selesaikan minimal 1 sesi kuis per subtes untuk melihat prediksi skor UTBK-mu.";
  if (testedItems.length > 0) {
    const weakest = [...breakdown].sort((a, b) => (a.tested ? a.pct : -1) - (b.tested ? b.pct : -1))[0];
    if (averageUtbk >= 720) tier = "Peluang Sangat Kuat (PTN Top)";
    else if (averageUtbk >= 620) tier = "Kompetitif (PTN Favorit)";
    else if (averageUtbk >= 520) tier = "Cukup Aman (Terus Naikkan)";
    else tier = "Perlu Penguatan Dasar";
    const gain = Math.max(40, Math.round((85 - weakest.pct) * 2.2));
    advice = weakest.tested
      ? `Prioritas naikkan ${weakest.code} (${weakest.name}, skor ${weakest.pct}%) untuk potensi +${gain} poin UTBK.`
      : `Kamu belum mencoba ${weakest.code} (${weakest.name}). Uji subtes ini untuk melengkapi profil skor UTBK-mu.`;
  }

  return { averageUtbk, testedCount: testedItems.length, totalCount: subtests.length, tier, advice, breakdown };
}

/* ---------- 5. Backup Export / Import Progres (localStorage) ---------- */
export function buildBackupPayload() {
  const data = {};
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k && k.startsWith(STORAGE_PREFIX)) {
      data[k] = localStorage.getItem(k);
    }
  }
  return {
    app: "ruangsnbt",
    version: 1,
    exportedAt: new Date().toISOString(),
    entries: data,
  };
}

export function restoreBackupPayload(payload) {
  if (!payload || payload.app !== "ruangsnbt" || typeof payload.entries !== "object") {
    throw new Error("Format file backup RuangSNBT tidak valid.");
  }
  let count = 0;
  for (const [k, v] of Object.entries(payload.entries)) {
    if (!k.startsWith(STORAGE_PREFIX) || typeof v !== "string") continue;
    localStorage.setItem(k, v);
    count++;
  }
  return count;
}

/* ---------- 6. Preset Tryout Blok 7 Subtes Resmi UTBK-SNBT ---------- */
export const UTBK_BLOCK_PRESETS = {
  mini: {
    id: "mini",
    label: "Mini UTBK (21 soal • 21 mnt)",
    blocks: [
      { code: "PU", count: 3, minutes: 3 },
      { code: "PPU", count: 3, minutes: 2 },
      { code: "PBM", count: 3, minutes: 3 },
      { code: "PK", count: 3, minutes: 3 },
      { code: "LBI", count: 3, minutes: 4 },
      { code: "LBE", count: 3, minutes: 2 },
      { code: "PM", count: 3, minutes: 4 },
    ],
  },
  half: {
    id: "half",
    label: "Setengah UTBK (56 soal • 65 mnt)",
    blocks: [
      { code: "PU", count: 10, minutes: 10 },
      { code: "PPU", count: 7, minutes: 6 },
      { code: "PBM", count: 8, minutes: 9 },
      { code: "PK", count: 7, minutes: 8 },
      { code: "LBI", count: 10, minutes: 12 },
      { code: "LBE", count: 7, minutes: 8 },
      { code: "PM", count: 7, minutes: 12 },
    ],
  },
  full: {
    id: "full",
    label: "UTBK Penuh (160 soal • 195 mnt)",
    blocks: [
      { code: "PU", count: 30, minutes: 30 },
      { code: "PPU", count: 20, minutes: 15 },
      { code: "PBM", count: 20, minutes: 25 },
      { code: "PK", count: 20, minutes: 20 },
      { code: "LBI", count: 30, minutes: 42 },
      { code: "LBE", count: 20, minutes: 20 },
      { code: "PM", count: 20, minutes: 43 },
    ],
  },
};

/* ---------- 7. Time-Trap Detector (Analisis Waktu per Soal) ---------- */
export function analyzeTimeTraps(questions, answers, timeSpent) {
  if (!Array.isArray(questions) || !questions.length) {
    return { totalSec: 0, avgSec: 0, slowest: null, traps: [] };
  }
  const times = questions.map((_, i) => Math.max(0, Number(timeSpent?.[i]) || 0));
  const totalSec = times.reduce((a, b) => a + b, 0);
  const visitedCount = times.filter(t => t > 0).length || questions.length;
  const avgSec = Math.round(totalSec / visitedCount);

  const items = questions.map((q, i) => ({
    index: i,
    id: q.id,
    subtest: q.subtest,
    topic: q.topic || "",
    sec: times[i],
    answered: answers[i] != null,
    correct: answers[i] === q.answer,
    prompt: String(q.prompt || "").slice(0, 110),
  }));

  const slowest = [...items].sort((a, b) => b.sec - a.sec)[0] || null;
  const threshold = Math.max(60, Math.round(avgSec * 1.6));
  const traps = items
    .filter(it => it.sec >= threshold || (!it.correct && it.answered && it.sec >= 40))
    .sort((a, b) => (Number(a.correct) - Number(b.correct)) || (b.sec - a.sec))
    .slice(0, 5);

  return { totalSec, avgSec, slowest, traps };
}

/* ---------- 8. Radar Chart 7 Subtes (SVG Ringan) ---------- */
export function renderRadarChartSvg(subtests, bestScoresMap) {
  const cx = 160, cy = 138, maxR = 96;
  const count = subtests.length || 7;
  const angleAt = (i) => -Math.PI / 2 + (i * Math.PI * 2) / count;
  const pt = (i, ratio) => {
    const a = angleAt(i);
    return [cx + Math.cos(a) * maxR * ratio, cy + Math.sin(a) * maxR * ratio];
  };

  const rings = [0.25, 0.5, 0.75, 1].map((r) => {
    const pts = subtests.map((_, i) => pt(i, r).map(n => n.toFixed(1)).join(",")).join(" ");
    return `<polygon class="radar-ring" points="${pts}" />`;
  }).join("");

  const axes = subtests.map((st, i) => {
    const [x, y] = pt(i, 1);
    const [lx, ly] = pt(i, 1.24);
    const score = bestScoresMap[st.code];
    const scoreTxt = score != null ? `${score}%` : "—";
    return `
      <line class="radar-axis" x1="${cx}" y1="${cy}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}" />
      <text class="radar-label" x="${lx.toFixed(1)}" y="${(ly - 4).toFixed(1)}" text-anchor="middle">${st.code}</text>
      <text class="radar-val" x="${lx.toFixed(1)}" y="${(ly + 10).toFixed(1)}" text-anchor="middle">${scoreTxt}</text>`;
  }).join("");

  const polyPts = subtests.map((st, i) => {
    const val = Math.max(6, Math.min(100, Number(bestScoresMap[st.code]) || 0)) / 100;
    return pt(i, val).map(n => n.toFixed(1)).join(",");
  }).join(" ");

  const dots = subtests.map((st, i) => {
    const raw = bestScoresMap[st.code];
    const val = Math.max(6, Math.min(100, Number(raw) || 0)) / 100;
    const [x, y] = pt(i, val);
    return `<circle class="radar-dot" cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5"><title>${st.code} (${st.name}): ${raw != null ? `${raw}%` : "Belum diuji"}</title></circle>`;
  }).join("");

  return `<svg class="radar-svg" viewBox="0 0 320 278" role="img" aria-label="Grafik radar penguasaan 7 subtes">
    ${rings}
    ${axes}
    <polygon class="radar-area" points="${polyPts}" />
    ${dots}
  </svg>`;
}

/* ---------- 9. Heatmap Kalender Belajar 12 Minggu (SVG) ---------- */
export function renderHeatmapSvg(dailyLog = {}, weeks = 12, nowDate = new Date()) {
  const totalDays = weeks * 7;
  const end = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
  const start = new Date(end);
  start.setDate(end.getDate() - (totalDays - 1));

  const cell = 14, gap = 4, padL = 26, padT = 20;
  const width = padL + weeks * (cell + gap) + 6;
  const height = padT + 7 * (cell + gap) + 8;

  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];
  const DAYS = ["M", "S", "S", "R", "K", "J", "S"];

  let cellsHtml = "";
  let monthsHtml = "";
  let lastMonth = -1;
  let activeDays = 0;
  let totalPoints = 0;

  for (let i = 0; i < totalDays; i++) {
    const d = new Date(start);
    d.setDate(start.getDate() + i);
    const col = Math.floor(i / 7);
    const row = i % 7;
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const val = Number(dailyLog[key]) || 0;
    if (val > 0) activeDays++;
    totalPoints += val;

    const lvl = val >= 10 ? 4 : val >= 6 ? 3 : val >= 3 ? 2 : val >= 1 ? 1 : 0;
    const x = padL + col * (cell + gap);
    const y = padT + row * (cell + gap);

    if (row === 0 && d.getMonth() !== lastMonth) {
      lastMonth = d.getMonth();
      monthsHtml += `<text class="hm-month" x="${x}" y="12">${MONTHS[lastMonth]}</text>`;
    }
    cellsHtml += `<rect class="hm-cell lvl-${lvl}" x="${x}" y="${y}" width="${cell}" height="${cell}" rx="3"><title>${key}: ${val} poin</title></rect>`;
  }

  const dayLabels = [1, 3, 5].map(r => {
    const d = new Date(start);
    d.setDate(start.getDate() + r);
    const y = padT + r * (cell + gap) + 11;
    return `<text class="hm-day" x="10" y="${y}" text-anchor="middle">${DAYS[d.getDay()]}</text>`;
  }).join("");

  return {
    activeDays,
    totalPoints,
    svg: `<svg class="heatmap-svg" viewBox="0 0 ${width} ${height}" role="img" aria-label="Kalender aktivitas belajar ${weeks} minggu terakhir">
      ${monthsHtml}
      ${dayLabels}
      ${cellsHtml}
    </svg>`,
  };
}

/* ---------- 10. Celebration Confetti Burst ---------- */
export function launchConfetti() {
  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches) return;

  const canvas = document.createElement("canvas");
  canvas.className = "confetti-canvas";
  canvas.style.cssText = "position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:999;";
  document.body.appendChild(canvas);

  const ctx = canvas.getContext("2d");
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const colors = ["#00a8b5", "#f97316", "#10b981", "#fbbf24", "#38bdf8", "#a855f7"];
  const pieces = Array.from({ length: 78 }, () => ({
    x: window.innerWidth * (0.2 + Math.random() * 0.6),
    y: window.innerHeight * 0.28 + (Math.random() - 0.5) * 60,
    vx: (Math.random() - 0.5) * 11,
    vy: -Math.random() * 10 - 3,
    size: 5 + Math.random() * 6,
    color: colors[Math.floor(Math.random() * colors.length)],
    rot: Math.random() * Math.PI * 2,
    vrot: (Math.random() - 0.5) * 0.25,
  }));

  const start = performance.now();
  const duration = 2200;
  function frame(now) {
    const elapsed = now - start;
    if (elapsed > duration) {
      canvas.remove();
      return;
    }
    ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
    const alpha = Math.max(0, 1 - elapsed / duration);
    for (const p of pieces) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.28;
      p.rot += p.vrot;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size * 0.35, p.size, p.size * 0.7);
      ctx.restore();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

/* ---------- 11. Student XP Rank / Level Progression ---------- */
export const STUDENT_RANKS = [
  { level: 1, minXp: 0, icon: "🌱", title: "Perintis SNBT" },
  { level: 2, minXp: 100, icon: "🥉", title: "Pejuang Perunggu" },
  { level: 3, minXp: 300, icon: "🥈", title: "Pejuang Perak" },
  { level: 4, minXp: 700, icon: "🥇", title: "Pejuang Emas" },
  { level: 5, minXp: 1500, icon: "💎", title: "Pejuang Berlian" },
  { level: 6, minXp: 3000, icon: "🏆", title: "Master UTBK" },
];

export function computeStudentRank(rawXp = 0) {
  const xp = Math.max(0, Math.floor(Number(rawXp) || 0));
  let idx = 0;
  for (let i = STUDENT_RANKS.length - 1; i >= 0; i--) {
    if (xp >= STUDENT_RANKS[i].minXp) {
      idx = i;
      break;
    }
  }
  const cur = STUDENT_RANKS[idx];
  const next = STUDENT_RANKS[idx + 1] || null;
  if (!next) {
    return {
      level: cur.level,
      icon: cur.icon,
      title: cur.title,
      xp,
      nextXp: null,
      nextTitle: null,
      remainingXp: 0,
      pct: 100,
      isMax: true,
    };
  }
  const span = Math.max(1, next.minXp - cur.minXp);
  const progress = Math.max(0, xp - cur.minXp);
  return {
    level: cur.level,
    icon: cur.icon,
    title: cur.title,
    xp,
    nextXp: next.minXp,
    nextTitle: next.title,
    remainingXp: Math.max(0, next.minXp - xp),
    pct: Math.min(100, Math.round((progress / span) * 100)),
    isMax: false,
  };
}
