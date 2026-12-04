/* Latihan SNBT 3D — static version.
   Data: questions.json (4.375 soal: 140 orisinal + 4.235 dari Drive, dengan kunci terverifikasi).
   Progress disimpan di localStorage perangkat ini. */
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

let BANK = null;            // {subtests:[], questions:[]}
let chosenCount = {};       // subtest code -> count ("all" atau angka)
let tryoutCount = 14;
let quiz = null;            // {mode, title, questions, answers, index, totalSeconds, timerId, subtest, minutesPerQuestion}

const $ = (s) => document.querySelector(s);
const shuffle = (arr) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
function bestScores() {
  try { return JSON.parse(localStorage.getItem("snbt3d-best") || "{}"); } catch { return {}; }
}
function saveBest(key, pct) {
  const b = bestScores();
  if (!b[key] || pct > b[key]) b[key] = pct;
  localStorage.setItem("snbt3d-best", JSON.stringify(b));
}
function saveAttempt(rec) {
  try {
    const list = JSON.parse(localStorage.getItem("snbt3d-attempts") || "[]");
    list.unshift({ ...rec, at: new Date().toISOString() });
    localStorage.setItem("snbt3d-attempts", JSON.stringify(list.slice(0, 30)));
  } catch { /* abaikan */ }
}

/* ---------- render beranda ---------- */
function renderHome() {
  const best = bestScores();
  const wrap = $("#subtest-cards");
  wrap.innerHTML = "";
  for (const st of BANK.subtests) {
    const count = chosenCount[st.code] ?? 10;
    const card = document.createElement("div");
    card.className = "card";
    card.style.setProperty("--c", st.color);
    card.innerHTML = `
      <h3><span class="code">${st.code}</span> — ${st.name}</h3>
      <p>${st.blurb}</p>
      <p>📚 ${st.questionCount} soal &nbsp;•&nbsp; ⏱️ ±${st.minutesPerQuestion} mnt/soal</p>
      <div class="chips" data-code="${st.code}">
        ${DRILL_COUNTS.map(n => `<button class="chip ${count === n ? "selected" : ""}" data-n="${n}">${n} soal</button>`).join("")}
        <button class="chip ${count === "all" ? "selected" : ""}" data-n="all">Semua (${st.questionCount})</button>
      </div>
      <button class="btn primary start-drill" data-code="${st.code}">Mulai Latihan ${st.code} — ${count === "all" ? st.questionCount : count} soal</button>
      <p class="best">${best[st.code] != null ? `Skor terbaik: ${best[st.code]}%` : "Belum ada latihan tersimpan"}</p>
      <p><a href="${DRIVE[st.code]}" target="_blank" rel="noopener" style="color:${st.color}">📂 Bank soal ${st.code} di Drive →</a></p>`;
    wrap.appendChild(card);
  }
  wrap.querySelectorAll(".chips").forEach(chipsEl => {
    chipsEl.addEventListener("click", (e) => {
      const btn = e.target.closest(".chip");
      if (!btn) return;
      const code = chipsEl.dataset.code;
      chosenCount[code] = btn.dataset.n === "all" ? "all" : Number(btn.dataset.n);
      renderHome();
    });
  });
  wrap.querySelectorAll(".start-drill").forEach(btn => {
    btn.addEventListener("click", () => startDrill(btn.dataset.code));
  });

  const tc = $("#tryout-chips");
  tc.innerHTML = TRYOUT_COUNTS.map(n =>
    `<button class="chip ${tryoutCount === n ? "selected" : ""}" data-n="${n}">${n} soal</button>`).join("");
  tc.querySelectorAll(".chip").forEach(btn => {
    btn.addEventListener("click", () => { tryoutCount = Number(btn.dataset.n); renderHome(); });
  });
  $("#start-tryout").textContent = `Mulai Tryout Campuran — ${tryoutCount} soal`;
  $("#tryout-best").textContent = best["TRYOUT"] != null ? `Skor terbaik tryout: ${best["TRYOUT"]}%` : "";

  const dl = $("#drive-list");
  dl.innerHTML = [
    ...BANK.subtests.map(st => ({ label: `${st.code} — ${st.name}`, url: DRIVE[st.code] })),
    { label: "Tryout — folder Tryout", url: DRIVE.TRYOUT },
    { label: "SNBT — folder utama", url: DRIVE.ROOT },
  ].map(d => `<a href="${d.url}" target="_blank" rel="noopener">📂 ${d.label}<small>Buka di Google Drive ↗</small></a>`).join("");

  const attempts = (() => { try { return JSON.parse(localStorage.getItem("snbt3d-attempts") || "[]"); } catch { return []; } })();
  $("#progress-list").innerHTML = attempts.length === 0
    ? "<p class='section-sub'>Belum ada latihan. Selesaikan satu sesi latihan untuk melihat progresmu di sini.</p>"
    : `<table><tr><th>Waktu</th><th>Mode</th><th>Skor</th></tr>${attempts.slice(0, 10).map(a =>
        `<tr><td>${new Date(a.at).toLocaleString("id-ID")}</td><td>${a.mode}</td><td>${a.score}/${a.total} (${a.pct}%)</td></tr>`).join("")}</table>`;
}

/* ---------- 3D scene ---------- */
let three = { group: null, crystals: [], renderer: null, scene: null, camera: null };
function initScene() {
  if (typeof THREE === "undefined") { $("#scene").outerHTML = "<p class='section-sub'>Gagal memuat Three.js (perlu internet untuk CDN). Latihan di bawah tetap bisa dipakai.</p>"; return; }
  const canvas = $("#scene");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(50, canvas.clientWidth / canvas.clientHeight, 0.1, 100);
  camera.position.set(0, 5.5, 11);
  camera.lookAt(0, 0.5, 0);
  scene.add(new THREE.AmbientLight(0xffffff, 0.7));
  const light = new THREE.PointLight(0xffffff, 1.2);
  light.position.set(5, 8, 6);
  scene.add(light);

  const group = new THREE.Group();
  scene.add(group);
  // platform bercincin
  const platform = new THREE.Mesh(
    new THREE.CylinderGeometry(4.6, 4.9, 0.35, 64),
    new THREE.MeshStandardMaterial({ color: 0x1a2145, metalness: 0.4, roughness: 0.5 }));
  platform.position.y = -0.4;
  group.add(platform);
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(4.6, 0.08, 16, 100),
    new THREE.MeshStandardMaterial({ color: 0x8b5cf6, emissive: 0x8b5cf6, emissiveIntensity: 0.7 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = -0.2;
  group.add(ring);
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.9, 0),
    new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.9, metalness: 0.6, roughness: 0.2 }));
  core.position.y = 1.4;
  group.add(core);
  three.core = core;

  const crystals = [];
  BANK.subtests.forEach((st, i) => {
    const angle = (i / BANK.subtests.length) * Math.PI * 2;
    const r = 3.4;
    const mesh = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.75, 0),
      new THREE.MeshStandardMaterial({ color: st.color, emissive: st.color, emissiveIntensity: 0.45, metalness: 0.3, roughness: 0.25 }));
    mesh.position.set(Math.cos(angle) * r, 1.2 + Math.sin(i * 1.7) * 0.35, Math.sin(angle) * r);
    mesh.userData = { code: st.code, baseY: mesh.position.y, angle };
    group.add(mesh);
    crystals.push(mesh);
  });
  three = { ...three, group, crystals, renderer, scene, camera };

  // label HTML mengikuti proyeksi 3D
  const labelBox = $("#labels");
  const labelEls = crystals.map(m => {
    const el = document.createElement("span");
    el.className = "crystal-label";
    el.textContent = m.userData.code;
    el.style.borderColor = BANK.subtests.find(s => s.code === m.userData.code).color;
    el.addEventListener("click", () => startDrill(m.userData.code));
    labelBox.appendChild(el);
    return el;
  });

  // drag untuk memutar
  let dragging = false, px = 0, py = 0, rotY = 0, rotX = 0.12, moved = 0;
  canvas.addEventListener("pointerdown", (e) => { dragging = true; px = e.clientX; py = e.clientY; moved = 0; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", (e) => {
    if (!dragging) return;
    const dx = e.clientX - px, dy = e.clientY - py;
    px = e.clientX; py = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
    rotY += dx * 0.008; rotX = Math.max(-0.2, Math.min(0.6, rotX + dy * 0.004));
  });
  canvas.addEventListener("pointerup", (e) => {
    dragging = false;
    if (moved < 6) { // klik (bukan drag) -> raycast kristal
      const rect = canvas.getBoundingClientRect();
      const mouse = new THREE.Vector2(
        ((e.clientX - rect.left) / rect.width) * 2 - 1,
        -((e.clientY - rect.top) / rect.height) * 2 + 1);
      const ray = new THREE.Raycaster();
      ray.setFromCamera(mouse, camera);
      const hit = ray.intersectObjects(crystals);
      if (hit.length) startDrill(hit[0].object.userData.code);
    }
  });

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const t = clock.getElapsedTime();
    if (!dragging) rotY += 0.0018;
    group.rotation.y = rotY;
    group.rotation.x = rotX;
    core.rotation.y = t * 0.6;
    core.rotation.x = t * 0.3;
    crystals.forEach((m, i) => {
      m.rotation.y = t * 0.8 + i;
      m.position.y = m.userData.baseY + Math.sin(t * 1.4 + i * 1.3) * 0.18;
    });
    // proyeksikan label
    const rect = canvas.getBoundingClientRect();
    crystals.forEach((m, i) => {
      const v = new THREE.Vector3();
      m.getWorldPosition(v);
      v.y += 1.0;
      v.project(camera);
      const x = (v.x * 0.5 + 0.5) * rect.width;
      const y = (-v.y * 0.5 + 0.5) * rect.height;
      labelEls[i].style.left = x + "px";
      labelEls[i].style.top = y + "px";
      labelEls[i].style.display = v.z < 1 ? "block" : "none";
    });
    renderer.setSize(canvas.clientWidth, canvas.clientHeight, false);
    renderer.render(scene, camera);
  }
  animate();
}

/* ---------- kuis ---------- */
function startDrill(code) {
  const st = BANK.subtests.find(s => s.code === code);
  const want = chosenCount[code] ?? 10;
  const pool = shuffle(BANK.questions.filter(q => q.subtest === code));
  const n = want === "all" ? pool.length : Math.min(want, pool.length);
  startQuiz({
    mode: `Latihan ${st.code} — ${st.name}`,
    title: `Latihan ${st.code}`,
    questions: pool.slice(0, n),
    minutesPerQuestion: st.minutesPerQuestion,
    key: code,
  });
}
function startTryout() {
  // tryout campuran: ambil per-subtes secara merata, lalu acak
  const per = Math.max(1, Math.round(tryoutCount / 7));
  let picked = [];
  for (const st of BANK.subtests) {
    picked.push(...shuffle(BANK.questions.filter(q => q.subtest === st.code)).slice(0, per));
  }
  picked = shuffle(picked).slice(0, tryoutCount);
  startQuiz({
    mode: `Tryout Campuran (${tryoutCount} soal)`,
    title: "Tryout Campuran",
    questions: picked,
    minutesPerQuestion: 1.5,
    key: "TRYOUT",
  });
}
function startQuiz(cfg) {
  quiz = {
    ...cfg,
    answers: new Array(cfg.questions.length).fill(null),
    index: 0,
    totalSeconds: Math.round(cfg.questions.length * cfg.minutesPerQuestion * 60),
    timerId: null,
  };
  $("#home-view").hidden = true;
  $("#result-view").hidden = true;
  $("#quiz-view").hidden = false;
  $("#quiz-title").textContent = cfg.title;
  renderQuestion();
  startTimer();
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function fmtTime(s) {
  const m = Math.floor(s / 60), ss = s % 60;
  return `${String(m).padStart(2, "0")}:${String(ss).padStart(2, "0")}`;
}
function startTimer() {
  const el = $("#quiz-timer");
  el.textContent = fmtTime(quiz.totalSeconds);
  el.classList.remove("low");
  quiz.timerId = setInterval(() => {
    quiz.totalSeconds--;
    el.textContent = fmtTime(Math.max(0, quiz.totalSeconds));
    if (quiz.totalSeconds <= 60) el.classList.add("low");
    if (quiz.totalSeconds <= 0) finishQuiz(true);
  }, 1000);
}
function renderQuestion() {
  const q = quiz.questions[quiz.index];
  $("#q-count").textContent = `Soal ${quiz.index + 1} dari ${quiz.questions.length} — ${q.subtest}`;
  $("#q-prompt").textContent = q.prompt;
  const optBox = $("#q-options");
  optBox.innerHTML = "";
  q.options.forEach((opt, i) => {
    const b = document.createElement("button");
    b.className = "option" + (quiz.answers[quiz.index] === i ? " selected" : "");
    b.innerHTML = `<span class="letter">${LETTERS[i]}.</span><span></span>`;
    b.lastElementChild.textContent = opt;
    b.addEventListener("click", () => { quiz.answers[quiz.index] = i; renderQuestion(); });
    optBox.appendChild(b);
  });
  const grid = $("#num-grid");
  grid.innerHTML = "";
  quiz.questions.forEach((_, i) => {
    const b = document.createElement("button");
    b.className = "num-btn" + (quiz.answers[i] != null ? " answered" : "") + (i === quiz.index ? " current" : "");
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
  $("#quiz-view").hidden = true;
  $("#result-view").hidden = false;
  $("#result-title").textContent = (timeUp ? "⏰ Waktu Habis — " : "") + quiz.mode;
  $("#result-score").textContent = `${score} / ${total} benar (${pct}%)`;
  $("#result-detail").textContent = pct >= 80 ? "Luar biasa! Pertahankan." : pct >= 60 ? "Bagus! Sedikit lagi menuju 80%." : "Terus berlatih — cek pembahasan di bawah dan coba lagi.";
  $("#review-list").innerHTML = quiz.questions.map((q, i) => {
    const mine = quiz.answers[i];
    const ok = mine === q.answer;
    return `<div class="review-item ${ok ? "correct" : "wrong"}">
      <p><strong>${i + 1}. ${q.subtest}</strong> &nbsp;<span class="badge ${ok ? "ok" : "no"}">${ok ? "Benar" : "Salah"}</span></p>
      <p>${q.prompt}</p>
      <p>Jawabanmu: <strong>${mine == null ? "— (tidak dijawab)" : LETTERS[mine] + ". " + q.options[mine]}</strong></p>
      <p>Kunci: <strong>${LETTERS[q.answer]}. ${q.options[q.answer]}</strong></p>
      <p class="exp">💡 ${q.explanation}</p>
    </div>`;
  }).join("");
  window.scrollTo({ top: 0, behavior: "smooth" });
  quiz = null;
  renderHome();
}

/* ---------- init ---------- */
document.addEventListener("DOMContentLoaded", async () => {
  try {
    const res = await fetch("questions.json");
    BANK = await res.json();
  } catch (e) {
    document.body.innerHTML = "<p style='padding:40px'>Gagal memuat questions.json. Buka situs ini lewat server/GitHub Pages, bukan langsung file HTML tanpa server.</p>";
    return;
  }
  $("#stat-total").textContent = BANK.questions.length;
  renderHome();
  initScene();
  $("#prev-q").addEventListener("click", () => { if (quiz && quiz.index > 0) { quiz.index--; renderQuestion(); } });
  $("#next-q").addEventListener("click", () => {
    if (!quiz) return;
    if (quiz.index < quiz.questions.length - 1) { quiz.index++; renderQuestion(); }
    else finishQuiz();
  });
  $("#finish-quiz").addEventListener("click", () => finishQuiz());
  $("#quit-quiz").addEventListener("click", () => {
    if (quiz) { clearInterval(quiz.timerId); quiz = null; }
    $("#quiz-view").hidden = true; $("#result-view").hidden = true; $("#home-view").hidden = false;
  });
  $("#retry-quiz").addEventListener("click", () => {
    $("#result-view").hidden = true; $("#home-view").hidden = false;
  });
  $("#back-home").addEventListener("click", () => {
    $("#result-view").hidden = true; $("#home-view").hidden = false;
  });
  $("#start-tryout").addEventListener("click", startTryout);
});
