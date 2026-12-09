import test from "node:test";
import assert from "node:assert/strict";
import {
  AVATARS,
  normalizeUsername,
  validatePin,
  hashSecret,
  scopeStorageKey,
  getActiveUser,
  getActiveUsername,
  listAccounts,
  hasGuestProgress,
  registerAccount,
  loginAccount,
  logoutToGuest,
  updateProfile,
  applyUserProgressEntries,
  upsertCloudSessionAccount,
  exportAccountSyncCode,
  importAccountSyncCode,
} from "./auth-store.js";
import {
  FIREBASE_CONFIG,
  usernameToFirebaseEmail,
  emailToUsername,
  deriveUsernameFromGoogle,
  mapFirebaseError,
  buildProgressPayload,
  buildFirestoreUserDoc,
  buildLeaderboardDoc,
} from "./firebase-sync.js";

function installMockStorage(initial = {}) {
  const store = new Map(Object.entries(initial));
  globalThis.localStorage = {
    get length() { return store.size; },
    key(i) { return [...store.keys()][i] ?? null; },
    getItem(k) { return store.has(k) ? store.get(k) : null; },
    setItem(k, v) { store.set(k, String(v)); },
    removeItem(k) { store.delete(k); },
    clear() { store.clear(); },
  };
  return store;
}

test("normalizeUsername and validatePin enforce clean handles and 6+ char Firebase-safe PINs", () => {
  assert.deepEqual(normalizeUsername("  @Irham_99 "), { ok: true, username: "irham_99" });
  assert.equal(normalizeUsername("ab").ok, false);
  assert.equal(normalizeUsername("tamu").ok, false);
  assert.equal(normalizeUsername("nama pakai spasi").ok, false);

  assert.deepEqual(validatePin("123456"), { ok: true, pin: "123456" });
  assert.equal(validatePin("12345").ok, false);
});

test("hashSecret produces deterministic salted SHA-256 digests", () => {
  const h1 = hashSecret("snbt2027", "salt-a");
  const h2 = hashSecret("snbt2027", "salt-a");
  const h3 = hashSecret("snbt2027", "salt-b");
  assert.equal(h1.length, 64);
  assert.equal(h1, h2);
  assert.notEqual(h1, h3);
});

test("registerAccount migrates guest progress and isolates multi-account namespaces", () => {
  const store = installMockStorage({
    "snbt3d-xp": "250",
    "snbt3d-best": JSON.stringify({ PU: 85 }),
    "snbt3d-theme": JSON.stringify("dark"),
  });
  assert.equal(hasGuestProgress(), true);

  const reg1 = registerAccount({ username: "@Irham", displayName: "Irham", pin: "snbt2027", avatar: "🚀", migrateGuest: true });
  assert.equal(reg1.ok, true);
  assert.equal(reg1.user.username, "irham");
  assert.equal(reg1.user.avatar, "🚀");
  assert.equal(reg1.migratedKeys, 2);
  assert.equal(store.get("snbt3d-u:irham:xp"), "250");
  assert.equal(scopeStorageKey("snbt3d-xp"), "snbt3d-u:irham:xp");
  assert.equal(scopeStorageKey("snbt3d-theme"), "snbt3d-theme");

  assert.equal(registerAccount({ username: "irham", pin: "999999" }).ok, false);

  const reg2 = registerAccount({ username: "siti", displayName: "Siti", pin: "567890", avatar: "🦉", migrateGuest: false });
  assert.equal(reg2.ok, true);
  assert.equal(getActiveUsername(), "siti");
  assert.equal(store.get("snbt3d-u:siti:xp"), undefined);
  assert.equal(listAccounts().length, 2);

  assert.equal(loginAccount({ username: "irham", pin: "000000" }).ok, false);
  const log1 = loginAccount({ username: "irham", pin: "snbt2027" });
  assert.equal(log1.ok, true);
  assert.equal(getActiveUser().displayName, "Irham");

  assert.equal(updateProfile({ displayName: "Irham SNBT", avatar: AVATARS[0], currentPin: "wrong1", newPin: "888888" }).ok, false);
  const upd = updateProfile({ displayName: "Irham SNBT", avatar: "🎯", currentPin: "snbt2027", newPin: "888888" });
  assert.equal(upd.ok, true);
  assert.equal(upd.user.displayName, "Irham SNBT");
  assert.equal(upd.user.avatar, "🎯");

  logoutToGuest();
  assert.equal(getActiveUsername(), null);
  assert.equal(loginAccount({ username: "irham", pin: "888888" }).ok, true);
});

test("exportAccountSyncCode and importAccountSyncCode transfer profile + progress to a fresh device", () => {
  installMockStorage({});
  registerAccount({ username: "nadia", displayName: "Nadia", pin: "246810", avatar: "🌟", migrateGuest: false });
  localStorage.setItem(scopeStorageKey("snbt3d-xp"), "740");
  localStorage.setItem(scopeStorageKey("snbt3d-vocab-known"), JSON.stringify({ "ox-a1-book": true }));

  const exp = exportAccountSyncCode();
  assert.equal(exp.ok, true);
  assert.match(exp.code, /^RSNBT1:/);
  assert.equal(exp.keyCount, 2);

  installMockStorage({});
  assert.equal(getActiveUsername(), null);

  assert.equal(importAccountSyncCode("invalid-code").ok, false);
  const imp = importAccountSyncCode(exp.code);
  assert.equal(imp.ok, true);
  assert.equal(imp.user.username, "nadia");
  assert.equal(imp.user.avatar, "🌟");
  assert.equal(imp.restoredKeys, 2);
  assert.equal(localStorage.getItem("snbt3d-u:nadia:xp"), "740");

  logoutToGuest();
  assert.equal(loginAccount({ username: "nadia", pin: "246810" }).ok, true);
});

test("firebase-sync helpers build rules-compliant Firestore user docs and merge cloud progress safely", () => {
  assert.equal(FIREBASE_CONFIG.projectId, "ruangsnbt-app");
  assert.equal(usernameToFirebaseEmail("@Irham_2027"), "irham_2027@ruangsnbt.app");
  assert.equal(emailToUsername("irham_2027@ruangsnbt.app"), "irham_2027");
  assert.match(mapFirebaseError({ code: "auth/weak-password" }), /minimal 6 karakter/);

  // Build > 100 keys and confirm capped <= 95 (strictly inside firestore.rules <= 100 limit)
  const huge = { xp: "500" };
  for (let i = 0; i < 120; i++) huge[`ljk-${i}`] = "{}";
  const capped = buildProgressPayload(huge);
  assert.equal(Object.keys(capped).length, 95);
  assert.equal(capped.xp, "500");

  const fakeTs = () => "SERVER_TS";
  const createDoc = buildFirestoreUserDoc({
    uid: "uid123",
    username: "irham_2027",
    displayName: "Irham",
    avatar: "🚀",
    xp: 250.9,
    streak: -3,
    progress: { xp: "250" },
    serverTimestampFn: fakeTs,
    isCreate: true,
  });
  assert.deepEqual(Object.keys(createDoc).sort(), ["avatar", "createdAt", "displayName", "progress", "streak", "uid", "updatedAt", "username", "xp"]);
  assert.equal(createDoc.xp, 250);
  assert.equal(createDoc.streak, 0);
  assert.equal(createDoc.createdAt, "SERVER_TS");

  const updDoc = buildFirestoreUserDoc({
    uid: "uid123",
    username: "irham_2027",
    displayName: "Irham",
    avatar: "🚀",
    xp: 300,
    streak: 4,
    progress: { xp: "300" },
    serverTimestampFn: fakeTs,
    isCreate: false,
  });
  assert.equal(updDoc.uid, undefined);
  assert.equal(updDoc.username, undefined);
  assert.equal(updDoc.createdAt, undefined);
  assert.equal(updDoc.updatedAt, "SERVER_TS");

  // Smart merge preserves higher XP and combines mastered lessons/vocab from both devices
  installMockStorage({});
  upsertCloudSessionAccount({ username: "irham_2027", displayName: "Irham", avatar: "🚀" });
  localStorage.setItem("snbt3d-u:irham_2027:xp", "120");
  localStorage.setItem("snbt3d-u:irham_2027:lessons-done", JSON.stringify({ "en-1": "t1" }));
  applyUserProgressEntries("irham_2027", {
    xp: "350",
    "lessons-done": JSON.stringify({ "pu-1": "t2" }),
  });
  assert.equal(localStorage.getItem("snbt3d-u:irham_2027:xp"), "350");
  assert.deepEqual(JSON.parse(localStorage.getItem("snbt3d-u:irham_2027:lessons-done")), { "en-1": "t1", "pu-1": "t2" });
});

test("Google Sign-In username derivation and session metadata always satisfy Firestore rules", () => {
  const cases = [
    ["irhammuhamad124@gmail.com", "UID_ABC123456"],
    ["A+B-C!@gmail.com", "UID_SHORT999"],
    ["ab@gmail.com", "UID_SHORT999"],
    ["guest@gmail.com", "UID_GUEST777"],
    ["tamu@gmail.com", "UID_TAMU777"],
    ["super.long.email.address.over.twenty@gmail.com", "UID_LONG"],
    ["", "XYZ987654321"],
  ];
  for (const [email, uid] of cases) {
    const uname = deriveUsernameFromGoogle(email, uid);
    assert.ok(uname.length >= 3 && uname.length <= 20, `invalid length for ${email} -> ${uname}`);
    assert.match(uname, /^[a-z0-9][a-z0-9_.]*$/, `invalid regex for ${email} -> ${uname}`);
    assert.notEqual(uname, "guest");
    assert.notEqual(uname, "tamu");
  }
  assert.equal(deriveUsernameFromGoogle("irhammuhamad124@gmail.com", "u1"), "irhammuhamad124");
  assert.match(mapFirebaseError({ code: "auth/popup-closed-by-user" }), /login Google ditutup/i);
  assert.match(mapFirebaseError({ code: "auth/unauthorized-domain" }), /Authorized Domains/);

  installMockStorage({});
  const res = upsertCloudSessionAccount({
    username: "irhammuhamad124",
    displayName: "Irham Muhamad",
    avatar: "🎓",
    provider: "google",
    email: "irhammuhamad124@gmail.com",
    photoURL: "https://lh3.googleusercontent.com/a/photo",
  });
  assert.equal(res.ok, true);
  assert.equal(res.user.provider, "google");
  assert.equal(res.user.email, "irhammuhamad124@gmail.com");
  assert.equal(res.user.photoURL, "https://lh3.googleusercontent.com/a/photo");

  const lb = buildLeaderboardDoc({
    uid: "uid_lb_1",
    username: "Irham_2027",
    displayName: "Irham Muhamad",
    avatar: "🚀",
    xp: 750.8,
    streak: 12,
    level: 4,
    targetPtn: "ITB - STEI-Komputasi",
    serverTimestampFn: () => "SERVER_TS",
  });
  assert.deepEqual(Object.keys(lb).sort(), ["avatar", "displayName", "level", "streak", "targetPtn", "uid", "updatedAt", "username", "xp"]);
  assert.equal(lb.xp, 750);
  assert.equal(lb.level, 4);
  assert.equal(lb.username, "irham_2027");
  assert.equal(lb.email, undefined);
});
