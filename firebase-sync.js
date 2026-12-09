/* firebase-sync.js — Integrasi Firebase Auth + Cloud Firestore untuk RuangSNBT.
   - Menggunakan Firebase Web SDK v11 Modular (ES Modules via gstatic CDN, tanpa build step).
   - Memetakan @username -> `${username}@ruangsnbt.app` secara otomatis agar login tetap
     super simpel untuk pemula (cukup ketik @username + password/PIN min. 6 karakter).
   - Local-first + Auto Cloud Sync (HP <-> Laptop): semua progres langsung tersimpan lokal
     tanpa lag, lalu otomatis disinkronkan ke Firestore `users/{uid}` dengan Security Rules ketat. */

export const FIREBASE_CONFIG = {
  projectId: "ruangsnbt-app",
  appId: "1:130581268406:web:87a6e184c71f25bed3e317",
  storageBucket: "ruangsnbt-app.firebasestorage.app",
  apiKey: "AIzaSyCXQh1YJpw8680toEBJ0tgvzBvZM7wIYJA",
  authDomain: "ruangsnbt-app.firebaseapp.com",
  messagingSenderId: "130581268406",
};

const SDK_VER = "11.6.1";
const SYNTHETIC_DOMAIN = "ruangsnbt.app";
const MAX_PROGRESS_KEYS = 95; // aman di bawah batas 100 key pada firestore.rules

export function usernameToFirebaseEmail(username) {
  return `${String(username || "").trim().toLowerCase().replace(/^@+/, "")}@${SYNTHETIC_DOMAIN}`;
}

export function emailToUsername(email) {
  const s = String(email || "").trim().toLowerCase();
  const suffix = `@${SYNTHETIC_DOMAIN}`;
  return s.endsWith(suffix) ? s.slice(0, -suffix.length) : s.split("@")[0];
}

export function deriveUsernameFromGoogle(email, uid = "") {
  const localPart = String(email || "").trim().toLowerCase().split("@")[0] || "";
  const cleaned = localPart
    .replace(/[^a-z0-9_.]+/g, "_")
    .replace(/^[^a-z0-9]+/, "")
    .replace(/_+/g, "_")
    .slice(0, 20);
  if (cleaned.length >= 3 && cleaned !== "tamu" && cleaned !== "guest" && /^[a-z0-9][a-z0-9_.]*$/.test(cleaned)) {
    return cleaned;
  }
  const uidTail = String(uid || "user").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 12).padEnd(4, "0");
  return `g_${uidTail}`;
}

function detectAuthProvider(fbUser) {
  const providers = Array.isArray(fbUser?.providerData) ? fbUser.providerData : [];
  return providers.some((p) => p?.providerId === "google.com") ? "google" : "password";
}

export function mapFirebaseError(err) {
  const code = String(err?.code || "");
  if (code === "auth/email-already-in-use") return "Username sudah terdaftar di Cloud Firebase. Silakan masuk lewat tab Masuk.";
  if (code === "auth/invalid-credential" || code === "auth/wrong-password" || code === "auth/user-not-found") {
    return "Username atau Password/PIN salah. Coba periksa kembali.";
  }
  if (code === "auth/weak-password") return "Password / PIN minimal 6 karakter agar aman di Firebase.";
  if (code === "auth/too-many-requests") return "Terlalu banyak percobaan login. Tunggu sebentar lalu coba lagi.";
  if (code === "auth/network-request-failed") return "Koneksi internet sedang tidak stabil. Coba lagi saat online.";
  if (code === "auth/requires-recent-login") return "Untuk ganti PIN/Password, silakan keluar lalu masuk kembali dulu.";
  if (code === "auth/popup-closed-by-user") return "Jendela login Google ditutup sebelum selesai. Klik tombol Google lagi untuk masuk.";
  if (code === "auth/cancelled-popup-request") return "Permintaan login Google dibatalkan. Silakan klik tombol Google sekali lagi.";
  if (code === "auth/popup-blocked") return "Pop-up diblokir browser. Mengalihkan ke halaman login Google…";
  if (code === "auth/unauthorized-domain") return "Domain ini belum diotorisasi di Firebase Authentication (Authorized Domains).";
  if (code === "auth/account-exists-with-different-credential") return "Akun ini sudah terdaftar dengan metode login lain.";
  if (code === "permission-denied") return "Akses Firestore ditolak oleh aturan keamanan. Pastikan sudah login.";
  return err?.message ? `Firebase: ${err.message}` : "Gagal terhubung ke Firebase Cloud.";
}

export function buildProgressPayload(entriesMap) {
  const clean = {};
  const coreOrder = [
    "xp", "best", "attempts", "daily", "target", "utbk-date",
    "favs", "done-pkgs", "seen", "mistakes", "qbookmarks",
    "qnotes", "flashcards", "lessons-done", "vocab-known",
    "srs", "quests", "freeze", "pomodoro", "last",
  ];
  const entries = entriesMap && typeof entriesMap === "object" ? entriesMap : {};
  let count = 0;

  for (const key of coreOrder) {
    if (typeof entries[key] === "string" && count < MAX_PROGRESS_KEYS) {
      clean[key] = entries[key];
      count++;
    }
  }
  for (const [k, v] of Object.entries(entries)) {
    if (count >= MAX_PROGRESS_KEYS) break;
    if (k in clean || typeof v !== "string") continue;
    clean[k] = v;
    count++;
  }
  return clean;
}

export function buildFirestoreUserDoc({ uid, username, displayName, avatar, xp, streak, progress, serverTimestampFn, isCreate }) {
  const safeXp = Math.max(0, Math.min(10000000, Math.trunc(Number(xp) || 0)));
  const safeStreak = Math.max(0, Math.min(3650, Math.trunc(Number(streak) || 0)));
  const safeDisplay = String(displayName || username || "Siswa").trim().slice(0, 32) || "Siswa";
  const safeAvatar = String(avatar || "🎓").trim().slice(0, 8) || "🎓";
  const safeProgress = buildProgressPayload(progress);

  if (isCreate) {
    return {
      uid: String(uid),
      username: String(username).toLowerCase(),
      displayName: safeDisplay,
      avatar: safeAvatar,
      xp: safeXp,
      streak: safeStreak,
      progress: safeProgress,
      createdAt: serverTimestampFn(),
      updatedAt: serverTimestampFn(),
    };
  }
  return {
    displayName: safeDisplay,
    avatar: safeAvatar,
    xp: safeXp,
    streak: safeStreak,
    progress: safeProgress,
    updatedAt: serverTimestampFn(),
  };
}

export function buildLeaderboardDoc({ uid, username, displayName, avatar, xp, streak, level = 1, targetPtn = "", serverTimestampFn }) {
  const safeXp = Math.max(0, Math.min(10000000, Math.trunc(Number(xp) || 0)));
  const safeStreak = Math.max(0, Math.min(3650, Math.trunc(Number(streak) || 0)));
  const safeLevel = Math.max(1, Math.min(6, Math.trunc(Number(level) || 1)));
  const safeDisplay = String(displayName || username || "Siswa").trim().slice(0, 32) || "Siswa";
  const safeAvatar = String(avatar || "🎓").trim().slice(0, 8) || "🎓";
  const safeTarget = String(targetPtn || "").trim().slice(0, 48);
  return {
    uid: String(uid),
    username: String(username).toLowerCase(),
    displayName: safeDisplay,
    avatar: safeAvatar,
    xp: safeXp,
    streak: safeStreak,
    level: safeLevel,
    targetPtn: safeTarget,
    updatedAt: serverTimestampFn(),
  };
}

let sdkPromise = null;
let syncState = {
  ready: false,
  online: false,
  uid: null,
  status: "idle", // "idle" | "syncing" | "synced" | "offline" | "error"
  lastSyncedAt: null,
  lastError: "",
};
let statusListener = null;

function emitStatus(patch) {
  syncState = { ...syncState, ...patch };
  if (typeof statusListener === "function") statusListener(syncState);
}

export function getCloudSyncState() {
  return { ...syncState };
}

export function onCloudSyncStatus(cb) {
  statusListener = cb;
  if (typeof cb === "function") cb(getCloudSyncState());
}

export async function initFirebaseSdk() {
  if (sdkPromise) return sdkPromise;
  if (typeof window === "undefined") return null;

  sdkPromise = (async () => {
    try {
      const [appMod, authMod, fsMod] = await Promise.all([
        import(`https://www.gstatic.com/firebasejs/${SDK_VER}/firebase-app.js`),
        import(`https://www.gstatic.com/firebasejs/${SDK_VER}/firebase-auth.js`),
        import(`https://www.gstatic.com/firebasejs/${SDK_VER}/firebase-firestore.js`),
      ]);
      const app = appMod.getApps().length ? appMod.getApp() : appMod.initializeApp(FIREBASE_CONFIG);
      const auth = authMod.getAuth(app);
      const db = fsMod.getFirestore(app);
      emitStatus({ ready: true, online: navigator.onLine !== false });
      return { app, auth, db, authMod, fsMod };
    } catch (err) {
      sdkPromise = null;
      emitStatus({ ready: false, online: false, status: "offline", lastError: err?.message || "SDK offline" });
      return null;
    }
  })();
  return sdkPromise;
}

async function ensureCloudUserDoc(fb, fbUser, seed = {}) {
  const ref = fb.fsMod.doc(fb.db, "users", fbUser.uid);
  const snap = await fb.fsMod.getDoc(ref);
  if (snap.exists()) {
    return { cloudDoc: snap.data(), existsInCloud: true, created: false };
  }
  const provider = detectAuthProvider(fbUser);
  const derivedUsername = provider === "google"
    ? deriveUsernameFromGoogle(fbUser.email, fbUser.uid)
    : emailToUsername(fbUser.email);
  const displayName = String(seed.displayName || fbUser.displayName || derivedUsername).trim().slice(0, 32) || derivedUsername;
  const payload = buildFirestoreUserDoc({
    uid: fbUser.uid,
    username: derivedUsername,
    displayName,
    avatar: seed.avatar || "🎓",
    xp: seed.xp || 0,
    streak: seed.streak || 0,
    progress: seed.progress || {},
    serverTimestampFn: fb.fsMod.serverTimestamp,
    isCreate: true,
  });
  await fb.fsMod.setDoc(ref, payload);
  return { cloudDoc: payload, existsInCloud: true, created: true };
}

export async function subscribeCloudAuth(onUserSession) {
  const fb = await initFirebaseSdk();
  if (!fb) {
    if (typeof onUserSession === "function") onUserSession(null, { offline: true });
    return () => {};
  }
  // Tangkap hasil redirect Google bila browser mobile sempat fallback ke signInWithRedirect
  try {
    await fb.authMod.getRedirectResult(fb.auth);
  } catch (err) {
    emitStatus({ status: "error", lastError: mapFirebaseError(err) });
  }
  return fb.authMod.onAuthStateChanged(fb.auth, async (fbUser) => {
    if (!fbUser) {
      emitStatus({ uid: null, status: "idle" });
      if (typeof onUserSession === "function") onUserSession(null, { offline: false });
      return;
    }
    const provider = detectAuthProvider(fbUser);
    const fallbackUsername = provider === "google"
      ? deriveUsernameFromGoogle(fbUser.email, fbUser.uid)
      : emailToUsername(fbUser.email);
    emitStatus({ uid: fbUser.uid, status: "syncing" });
    try {
      const { cloudDoc, existsInCloud } = await ensureCloudUserDoc(fb, fbUser);
      emitStatus({ online: true, status: "synced", lastSyncedAt: new Date().toISOString(), lastError: "" });
      if (typeof onUserSession === "function") {
        onUserSession({
          uid: fbUser.uid,
          username: cloudDoc?.username || fallbackUsername,
          displayName: cloudDoc?.displayName || fbUser.displayName || fallbackUsername,
          avatar: cloudDoc?.avatar || "🎓",
          email: fbUser.email || "",
          photoURL: fbUser.photoURL || "",
          provider,
          progress: cloudDoc?.progress || null,
          existsInCloud,
        }, { offline: false });
      }
    } catch (err) {
      emitStatus({ status: "error", lastError: mapFirebaseError(err) });
      if (typeof onUserSession === "function") {
        onUserSession({
          uid: fbUser.uid,
          username: fallbackUsername,
          displayName: fbUser.displayName || fallbackUsername,
          avatar: "🎓",
          email: fbUser.email || "",
          photoURL: fbUser.photoURL || "",
          provider,
          progress: null,
          existsInCloud: false,
        }, { offline: false });
      }
    }
  });
}

export async function cloudSignInWithGoogle({ seedXp = 0, seedStreak = 0, seedProgress = {} } = {}) {
  const fb = await initFirebaseSdk();
  if (!fb) return { ok: false, offline: true, error: "Koneksi ke Firebase sedang offline. Periksa internet lalu coba lagi." };
  try {
    emitStatus({ status: "syncing", lastError: "" });
    const provider = new fb.authMod.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    let cred;
    try {
      cred = await fb.authMod.signInWithPopup(fb.auth, provider);
    } catch (popupErr) {
      const code = String(popupErr?.code || "");
      if (code === "auth/popup-blocked" || code === "auth/operation-not-supported-in-this-environment") {
        emitStatus({ status: "syncing", lastError: "" });
        await fb.authMod.signInWithRedirect(fb.auth, provider);
        return { ok: true, redirecting: true };
      }
      throw popupErr;
    }

    const fbUser = cred.user;
    const { cloudDoc, created } = await ensureCloudUserDoc(fb, fbUser, {
      displayName: fbUser.displayName || "",
      avatar: "🎓",
      xp: seedXp,
      streak: seedStreak,
      progress: seedProgress,
    });
    const username = cloudDoc?.username || deriveUsernameFromGoogle(fbUser.email, fbUser.uid);
    const displayName = cloudDoc?.displayName || fbUser.displayName || username;
    const avatar = cloudDoc?.avatar || "🎓";
    emitStatus({ uid: fbUser.uid, online: true, status: "synced", lastSyncedAt: new Date().toISOString(), lastError: "" });
    return {
      ok: true,
      isNewUser: created,
      user: {
        uid: fbUser.uid,
        username,
        displayName,
        avatar,
        email: fbUser.email || "",
        photoURL: fbUser.photoURL || "",
        provider: "google",
      },
      progress: cloudDoc?.progress || null,
      existsInCloud: true,
    };
  } catch (err) {
    const msg = mapFirebaseError(err);
    emitStatus({ status: "error", lastError: msg });
    return { ok: false, code: err?.code, error: msg };
  }
}

export async function cloudRegister({ username, displayName, password, avatar, xp, streak, progress }) {
  const fb = await initFirebaseSdk();
  if (!fb) return { ok: false, offline: true, error: "Firebase sedang offline." };
  try {
    emitStatus({ status: "syncing", lastError: "" });
    const email = usernameToFirebaseEmail(username);
    const cred = await fb.authMod.createUserWithEmailAndPassword(fb.auth, email, password);
    const uid = cred.user.uid;
    const ref = fb.fsMod.doc(fb.db, "users", uid);
    const payload = buildFirestoreUserDoc({
      uid,
      username,
      displayName,
      avatar,
      xp,
      streak,
      progress,
      serverTimestampFn: fb.fsMod.serverTimestamp,
      isCreate: true,
    });
    await fb.fsMod.setDoc(ref, payload);
    try {
      const lbRef = fb.fsMod.doc(fb.db, "leaderboard", uid);
      await fb.fsMod.setDoc(lbRef, buildLeaderboardDoc({
        uid,
        username,
        displayName: payload.displayName,
        avatar: payload.avatar,
        xp: payload.xp,
        streak: payload.streak,
        level: 1,
        targetPtn: "",
        serverTimestampFn: fb.fsMod.serverTimestamp,
      }));
    } catch {}
    emitStatus({ uid, online: true, status: "synced", lastSyncedAt: new Date().toISOString(), lastError: "" });
    return {
      ok: true,
      user: { uid, username, displayName: payload.displayName, avatar: payload.avatar },
    };
  } catch (err) {
    const msg = mapFirebaseError(err);
    emitStatus({ status: "error", lastError: msg });
    return { ok: false, code: err?.code, error: msg };
  }
}

export async function cloudLogin({ username, password }) {
  const fb = await initFirebaseSdk();
  if (!fb) return { ok: false, offline: true, error: "Firebase sedang offline." };
  try {
    emitStatus({ status: "syncing", lastError: "" });
    const email = usernameToFirebaseEmail(username);
    const cred = await fb.authMod.signInWithEmailAndPassword(fb.auth, email, password);
    const uid = cred.user.uid;
    const ref = fb.fsMod.doc(fb.db, "users", uid);
    const snap = await fb.fsMod.getDoc(ref);
    const cloudDoc = snap.exists() ? snap.data() : null;
    emitStatus({ uid, online: true, status: "synced", lastSyncedAt: new Date().toISOString(), lastError: "" });
    return {
      ok: true,
      user: {
        uid,
        username: cloudDoc?.username || username,
        displayName: cloudDoc?.displayName || username,
        avatar: cloudDoc?.avatar || "🎓",
      },
      progress: cloudDoc?.progress || null,
      existsInCloud: Boolean(cloudDoc),
    };
  } catch (err) {
    const msg = mapFirebaseError(err);
    emitStatus({ status: "error", lastError: msg });
    return { ok: false, code: err?.code, error: msg };
  }
}

export async function cloudPushProgress({ username, displayName, avatar, xp, streak, level = 1, targetPtn = "", progress }) {
  const fb = await initFirebaseSdk();
  const fbUser = fb?.auth?.currentUser;
  if (!fb || !fbUser) return { ok: false, skipped: true };
  try {
    emitStatus({ status: "syncing", lastError: "" });
    const ref = fb.fsMod.doc(fb.db, "users", fbUser.uid);
    const snap = await fb.fsMod.getDoc(ref);
    if (snap.exists()) {
      const patch = buildFirestoreUserDoc({
        uid: fbUser.uid,
        username,
        displayName,
        avatar,
        xp,
        streak,
        progress,
        serverTimestampFn: fb.fsMod.serverTimestamp,
        isCreate: false,
      });
      await fb.fsMod.updateDoc(ref, patch);
    } else {
      const fullDoc = buildFirestoreUserDoc({
        uid: fbUser.uid,
        username,
        displayName,
        avatar,
        xp,
        streak,
        progress,
        serverTimestampFn: fb.fsMod.serverTimestamp,
        isCreate: true,
      });
      await fb.fsMod.setDoc(ref, fullDoc);
    }
    // Sinkronkan juga ringkasan publik ke leaderboard/{uid} (tanpa email/progres pribadi)
    try {
      const lbRef = fb.fsMod.doc(fb.db, "leaderboard", fbUser.uid);
      const lbDoc = buildLeaderboardDoc({
        uid: fbUser.uid,
        username,
        displayName,
        avatar,
        xp,
        streak,
        level,
        targetPtn,
        serverTimestampFn: fb.fsMod.serverTimestamp,
      });
      await fb.fsMod.setDoc(lbRef, lbDoc);
    } catch { /* abaikan bila rules leaderboard belum aktif atau offline */ }

    emitStatus({ uid: fbUser.uid, online: true, status: "synced", lastSyncedAt: new Date().toISOString(), lastError: "" });
    return { ok: true };
  } catch (err) {
    const msg = mapFirebaseError(err);
    emitStatus({ status: "error", lastError: msg });
    return { ok: false, error: msg };
  }
}

export async function cloudFetchLeaderboard(limitCount = 25) {
  const fb = await initFirebaseSdk();
  if (!fb || !fb.auth?.currentUser) return { ok: false, items: [], error: "Masuk dulu untuk melihat papan peringkat." };
  try {
    const safeLimit = Math.max(1, Math.min(50, Math.trunc(Number(limitCount) || 25)));
    const q = fb.fsMod.query(
      fb.fsMod.collection(fb.db, "leaderboard"),
      fb.fsMod.orderBy("xp", "desc"),
      fb.fsMod.limit(safeLimit),
    );
    const snap = await fb.fsMod.getDocs(q);
    const items = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      if (d && d.username) {
        items.push({
          uid: d.uid || docSnap.id,
          username: d.username,
          displayName: d.displayName || d.username,
          avatar: d.avatar || "🎓",
          xp: Number(d.xp) || 0,
          streak: Number(d.streak) || 0,
          level: Number(d.level) || 1,
          targetPtn: d.targetPtn || "",
        });
      }
    });
    return { ok: true, items, myUid: fb.auth.currentUser.uid };
  } catch (err) {
    return { ok: false, items: [], error: mapFirebaseError(err) };
  }
}

export async function cloudUpdateProfile({ username, displayName, avatar, xp, streak, progress, currentPin, newPin }) {
  const fb = await initFirebaseSdk();
  const fbUser = fb?.auth?.currentUser;
  if (!fb || !fbUser) return { ok: false, skipped: true };
  try {
    if (newPin && String(newPin).trim()) {
      const cred = fb.authMod.EmailAuthProvider.credential(fbUser.email, String(currentPin || "").trim());
      await fb.authMod.reauthenticateWithCredential(fbUser, cred);
      await fb.authMod.updatePassword(fbUser, String(newPin).trim());
    }
    const pushRes = await cloudPushProgress({ username, displayName, avatar, xp, streak, progress });
    return pushRes.ok ? { ok: true } : pushRes;
  } catch (err) {
    const msg = mapFirebaseError(err);
    emitStatus({ status: "error", lastError: msg });
    return { ok: false, error: msg };
  }
}

export async function cloudLogout() {
  const fb = await initFirebaseSdk();
  if (!fb) return;
  try {
    await fb.authMod.signOut(fb.auth);
  } catch {}
  emitStatus({ uid: null, status: "idle", lastError: "" });
}
