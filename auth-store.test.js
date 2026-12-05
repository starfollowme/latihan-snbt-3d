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
  exportAccountSyncCode,
  importAccountSyncCode,
} from "./auth-store.js";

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

test("normalizeUsername and validatePin enforce clean handles and safe PINs", () => {
  assert.deepEqual(normalizeUsername("  @Irham_99 "), { ok: true, username: "irham_99" });
  assert.equal(normalizeUsername("ab").ok, false);
  assert.equal(normalizeUsername("tamu").ok, false);
  assert.equal(normalizeUsername("nama pakai spasi").ok, false);

  assert.deepEqual(validatePin("1234"), { ok: true, pin: "1234" });
  assert.equal(validatePin("123").ok, false);
});

test("hashSecret produces deterministic salted SHA-256 digests", () => {
  const h1 = hashSecret("2027", "salt-a");
  const h2 = hashSecret("2027", "salt-a");
  const h3 = hashSecret("2027", "salt-b");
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

  const reg1 = registerAccount({ username: "@Irham", displayName: "Irham", pin: "4321", avatar: "🚀", migrateGuest: true });
  assert.equal(reg1.ok, true);
  assert.equal(reg1.user.username, "irham");
  assert.equal(reg1.user.avatar, "🚀");
  assert.equal(reg1.migratedKeys, 2);
  assert.equal(store.get("snbt3d-u:irham:xp"), "250");
  assert.equal(scopeStorageKey("snbt3d-xp"), "snbt3d-u:irham:xp");
  assert.equal(scopeStorageKey("snbt3d-theme"), "snbt3d-theme");

  // Duplicate username rejected
  assert.equal(registerAccount({ username: "irham", pin: "9999" }).ok, false);

  // Register second account without migrating guest progress
  const reg2 = registerAccount({ username: "siti", displayName: "Siti", pin: "5678", avatar: "🦉", migrateGuest: false });
  assert.equal(reg2.ok, true);
  assert.equal(getActiveUsername(), "siti");
  assert.equal(store.get("snbt3d-u:siti:xp"), undefined);
  assert.equal(listAccounts().length, 2);

  // Wrong PIN fails, correct PIN switches back cleanly
  assert.equal(loginAccount({ username: "irham", pin: "0000" }).ok, false);
  const log1 = loginAccount({ username: "irham", pin: "4321" });
  assert.equal(log1.ok, true);
  assert.equal(getActiveUser().displayName, "Irham");

  // Profile update + PIN change
  assert.equal(updateProfile({ displayName: "Irham SNBT", avatar: AVATARS[0], currentPin: "wrong", newPin: "8888" }).ok, false);
  const upd = updateProfile({ displayName: "Irham SNBT", avatar: "🎯", currentPin: "4321", newPin: "8888" });
  assert.equal(upd.ok, true);
  assert.equal(upd.user.displayName, "Irham SNBT");
  assert.equal(upd.user.avatar, "🎯");

  logoutToGuest();
  assert.equal(getActiveUsername(), null);
  assert.equal(loginAccount({ username: "irham", pin: "8888" }).ok, true);
});

test("exportAccountSyncCode and importAccountSyncCode transfer profile + progress to a fresh device", () => {
  installMockStorage({});
  registerAccount({ username: "nadia", displayName: "Nadia", pin: "2468", avatar: "🌟", migrateGuest: false });
  localStorage.setItem(scopeStorageKey("snbt3d-xp"), "740");
  localStorage.setItem(scopeStorageKey("snbt3d-vocab-known"), JSON.stringify({ "ox-a1-book": true }));

  const exp = exportAccountSyncCode();
  assert.equal(exp.ok, true);
  assert.match(exp.code, /^RSNBT1:/);
  assert.equal(exp.keyCount, 2);

  // Simulate brand new phone with empty localStorage
  installMockStorage({});
  assert.equal(getActiveUsername(), null);

  assert.equal(importAccountSyncCode("invalid-code").ok, false);
  const imp = importAccountSyncCode(exp.code);
  assert.equal(imp.ok, true);
  assert.equal(imp.user.username, "nadia");
  assert.equal(imp.user.avatar, "🌟");
  assert.equal(imp.restoredKeys, 2);
  assert.equal(localStorage.getItem("snbt3d-u:nadia:xp"), "740");

  // User can log out and log back in with original PIN on the new device!
  logoutToGuest();
  assert.equal(loginAccount({ username: "nadia", pin: "2468" }).ok, true);
});
