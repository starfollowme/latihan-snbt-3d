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
  if (code === "permission-denied") return "Akses Firestore ditolak oleh aturan keamanan. Pastikan sudah login.";
  return err?.message ? `Firebase: ${err.message}` : "Gagal terhubung ke Firebase Cloud.";
}

export function buildProgressPayload(entriesMap) {
  const clean = {};
  const coreOrder = [
    "xp", "best", "attempts", "daily", "target", "utbk-date",
    "favs", "done-pkgs", "seen", "mistakes", "qbookmarks",
    "qnotes", "flashcards", "lessons-done", "vocab-known", "last",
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

export async function subscribeCloudAuth(onUserSession) {
  const fb = await initFirebaseSdk();
  if (!fb) return () => {};
  return fb.authMod.onAuthStateChanged(fb.auth, async (fbUser) => {
    if (!fbUser) {
      emitStatus({ uid: null, status: "idle" });
      if (typeof onUserSession === "function") onUserSession(null);
      return;
    }
    emitStatus({ uid: fbUser.uid, status: "syncing" });
    try {
      const ref = fb.fsMod.doc(fb.db, "users", fbUser.uid);
      const snap = await fb.fsMod.getDoc(ref);
      const cloudDoc = snap.exists() ? snap.data() : null;
      emitStatus({ online: true, status: "synced", lastSyncedAt: new Date().toISOString(), lastError: "" });
      if (typeof onUserSession === "function") {
        onUserSession({
          uid: fbUser.uid,
          username: cloudDoc?.username || emailToUsername(fbUser.email),
          displayName: cloudDoc?.displayName || emailToUsername(fbUser.email),
          avatar: cloudDoc?.avatar || "🎓",
          progress: cloudDoc?.progress || null,
          existsInCloud: Boolean(cloudDoc),
        });
      }
    } catch (err) {
      emitStatus({ status: "error", lastError: mapFirebaseError(err) });
      if (typeof onUserSession === "function") {
        onUserSession({
          uid: fbUser.uid,
          username: emailToUsername(fbUser.email),
          displayName: emailToUsername(fbUser.email),
          avatar: "🎓",
          progress: null,
          existsInCloud: false,
        });
      }
    }
  });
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

export async function cloudPushProgress({ username, displayName, avatar, xp, streak, progress }) {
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
    emitStatus({ uid: fbUser.uid, online: true, status: "synced", lastSyncedAt: new Date().toISOString(), lastError: "" });
    return { ok: true };
  } catch (err) {
    const msg = mapFirebaseError(err);
    emitStatus({ status: "error", lastError: msg });
    return { ok: false, error: msg };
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
