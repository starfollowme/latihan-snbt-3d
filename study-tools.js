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
