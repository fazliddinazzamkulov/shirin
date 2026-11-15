/* Проверки клиентского модуля app.js без браузера (node:vm) */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { ROOT } from "./helpers.mjs";

function loadApp(href = "https://shirin.day/create.html") {
  const u = new URL(href);
  const store = new Map();
  const storage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const window = {};
  const ctx = {
    window, location: { hostname: u.hostname, port: u.port, href: u.href, origin: u.origin, pathname: u.pathname, search: u.search, hash: u.hash },
    document: { querySelector: () => null, querySelectorAll: () => [], addEventListener() {} },
    addEventListener() {}, navigator: { userAgent: "" }, localStorage: storage, sessionStorage: storage,
    URL, URLSearchParams, TextEncoder, TextDecoder, btoa, atob, crypto: globalThis.crypto, console, setTimeout, clearTimeout,
  };
  vm.createContext(ctx);
  vm.runInContext(readFileSync(`${ROOT}/assets/js/app.js`, "utf8"), ctx);
  return { SHIRIN: window.SHIRIN, storage };
}

test("isInApp: detects in-app browsers where Google blocks sign-in", () => {
  const { SHIRIN } = loadApp();
  const yes = [
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 300.0.0.0",
    "Mozilla/5.0 (Linux; Android 13; SM-A515F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36 WhatsApp/2.23.20",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 16_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 [FBAN/FBIOS;FBAV/400.0]",
    "Mozilla/5.0 (Linux; Android 12; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/119.0 Mobile Safari/537.36 Telegram-Android/10.2",
    "Mozilla/5.0 (Linux; Android 11; Redmi Note 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/118.0 Mobile Safari/537.36",
  ];
  const no = [
    "Mozilla/5.0 (Linux; Android 13; SM-A515F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36",
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
  ];
  for (const ua of yes) assert.equal(SHIRIN.auth.isInApp(ua), true, ua);
  for (const ua of no) assert.equal(SHIRIN.auth.isInApp(ua), false, ua);
});

test("auth: user() reads the stored session, logout() clears it", () => {
  const { SHIRIN, storage } = loadApp();
  assert.equal(SHIRIN.auth.user(), null);
  storage.setItem("shirin_auth", JSON.stringify({ token: "t1", record: { id: "u1", name: "A", email: "a@x.kz" } }));
  assert.deepEqual({ ...SHIRIN.auth.user() }, { id: "u1", name: "A", email: "a@x.kz" });
  assert.equal(SHIRIN.auth.token(), "t1");
  SHIRIN.auth.logout();
  assert.equal(SHIRIN.auth.user(), null);
  assert.equal(storage.getItem("shirin_auth"), null);
});

test("auth: broken stored session is treated as signed out", () => {
  const { SHIRIN, storage } = loadApp();
  storage.setItem("shirin_auth", "{not json");
  assert.equal(SHIRIN.auth.user(), null);
  assert.equal(SHIRIN.auth.token(), "");
});

test("auth: redirect URL is /auth.html on the site origin", () => {
  assert.equal(loadApp("https://shirin.day/create.html").SHIRIN.REDIRECT, "https://shirin.day/auth.html");
  assert.equal(loadApp("http://127.0.0.1:8090/create.html").SHIRIN.REDIRECT, "http://127.0.0.1:8090/auth.html");
});

test("auth: safe returnTo — only same-site relative paths", () => {
  const { SHIRIN } = loadApp();
  assert.equal(SHIRIN.auth.safeReturn("/create.html?t=peony"), "/create.html?t=peony");
  assert.equal(SHIRIN.auth.safeReturn("https://evil.com/x"), "/");
  assert.equal(SHIRIN.auth.safeReturn("//evil.com/x"), "/");
  assert.equal(SHIRIN.auth.safeReturn("javascript:alert(1)"), "/");
  assert.equal(SHIRIN.auth.safeReturn(""), "/");
});
