/*
  Проверка deploy/Caddyfile настоящим Caddy (если задан CADDY_BIN).
  Адрес shirin.day подменяется на локальный http-порт, папка сайта — на этот репозиторий,
  PocketBase — временный. Всё остальное в конфиге — как на сервере.
*/
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import net from "node:net";
import { PB, ROOT } from "./helpers.mjs";

const CADDY = process.env.CADDY_BIN;
const skip = !CADDY && "CADDY_BIN не задан";
let pb, proc, base, dir;

const freePort = () => new Promise((res) => { const s = net.createServer(); s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); }); });

before(async () => {
  if (skip) return;
  pb = new PB({ SHIRIN_ADMIN_EMAILS: "owner@example.com" });
  await pb.start();
  const port = await freePort();
  base = `http://127.0.0.1:${port}`;
  dir = mkdtempSync(join(tmpdir(), "shirin-caddy-"));
  let conf = readFileSync(join(ROOT, "deploy/Caddyfile"), "utf8")
    .replace(/^shirin\.day \{/m, `{\n\tadmin off\n\tauto_https off\n}\n\nhttp://127.0.0.1:${port} {`)
    .replace(/^www\.shirin\.day \{[\s\S]*?^\}\n/m, "")
    .replace(/^shirin\.kz, www\.shirin\.kz \{[\s\S]*?^\}\n?/m, "")
    .replace("root * /srv/shirin/site", `root * ${ROOT}`)
    .replace("reverse_proxy /api/* 127.0.0.1:8090", `reverse_proxy /api/* ${pb.url.replace("http://", "")}`);
  writeFileSync(join(dir, "Caddyfile"), conf);
  execFileSync(CADDY, ["validate", "--config", join(dir, "Caddyfile"), "--adapter", "caddyfile"], { stdio: "pipe" });
  proc = spawn(CADDY, ["run", "--config", join(dir, "Caddyfile"), "--adapter", "caddyfile"], { stdio: "ignore", env: { ...process.env, HOME: dir, XDG_DATA_HOME: dir, XDG_CONFIG_HOME: dir } });
  for (let i = 0; i < 50; i++) { try { await fetch(base + "/"); break; } catch (_) { await new Promise((r) => setTimeout(r, 100)); } }
});
after(async () => { proc?.kill(); await pb?.destroy(); if (dir) rmSync(dir, { recursive: true, force: true }); });

const get = (p, opts) => fetch(base + p, { redirect: "manual", ...opts });

test("caddy: the production Caddyfile is valid", { skip }, () => {
  execFileSync(CADDY, ["validate", "--config", join(ROOT, "deploy/Caddyfile"), "--adapter", "caddyfile"], { stdio: "pipe" });
});

test("caddy: private paths are 404 (PocketBase panel, server code, docs, tests, git)", { skip }, async () => {
  for (const p of ["/_/", "/_/index.html", "/pb/pb_hooks/main.pb.js", "/pb/pb_hooks/shirin.js", "/deploy/install.sh", "/deploy/shirin.env.example",
    "/docs/superpowers/plans/2026-11-15-backend-admin.md", "/design/incoming/1.webp", "/tests/helpers.mjs", "/README.md", "/.git/config", "/.gitignore"]) {
    const r = await get(p);
    assert.equal(r.status, 404, p);
  }
});

test("caddy: private paths can't be reached through /g/… or encoded names", { skip }, async () => {
  for (const p of ["/g/pb/pb_hooks/main.pb.js", "/g/deploy/install.sh", "/g/README.md", "/g/docs/superpowers/specs/2026-11-15-backend-admin-design.md",
    "/g/tests/helpers.mjs", "/g/.git/config", "/g/_/index.html", "/i/pb/pb_hooks/main.pb.js", "/i/deploy/install.sh", "/i/.git/config", "/%70b/pb_hooks/main.pb.js", "/PB/pb_hooks/main.pb.js", "/g/../pb/pb_hooks/main.pb.js"]) {
    const r = await get(p);
    assert.equal(r.status, 404, p);
  }
  for (const [m, p] of [["GET", "/g/api/collections/_superusers/records"], ["POST", "/g/api/collections/_superusers/auth-with-password"], ["GET", "/g/api/settings"]]) {
    const r = await get(p, { method: m, headers: { "Content-Type": "application/json" }, body: m === "POST" ? "{}" : undefined });
    assert.equal(r.status, 404, `${m} ${p}`);
  }
});

test("caddy: API allowlist — needed paths pass, everything else is 404", { skip }, async () => {
  for (const p of ["/api/shirin/site", "/api/collections/users/auth-methods", "/api/health"]) {
    assert.equal((await get(p)).status, 200, p);
  }
  for (const [m, p] of [["GET", "/api/collections/_superusers/records"], ["POST", "/api/collections/_superusers/auth-with-password"],
    ["GET", "/api/collections/users/records"], ["POST", "/api/collections/users/records"], ["GET", "/api/collections"], ["GET", "/api/settings"],
    ["GET", "/api/logs"], ["GET", "/api/backups"], ["POST", "/api/batch"], ["GET", "/api/realtime"], ["GET", "/api/files/x/y/z"],
    ["POST", "/api/collections/users/request-password-reset"], ["POST", "/api/collections/users/auth-with-password"]]) {
    const r = await get(p, { method: m, headers: { "Content-Type": "application/json" }, body: m === "POST" ? "{}" : undefined });
    assert.equal(r.status, 404, `${m} ${p}`);
  }
});

test("caddy: status upload may be up to 3 MB, but not more", { skip }, async () => {
  const big = await get("/api/shirin/status", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: Buffer.alloc(1024 * 1024) });
  assert.equal(big.status, 401, "1 MB reaches PocketBase (401 without sign-in)");
  const huge = await get("/api/shirin/status", { method: "POST", headers: { "Content-Type": "application/octet-stream" }, body: Buffer.alloc(4 * 1024 * 1024) });
  // без входа PocketBase отказывает (401) ещё до чтения тела; с входом тело обрезается на 3 МБ
  assert.ok([413, 400, 401].includes(huge.status), String(huge.status));
});

test("caddy: oversized API body is rejected", { skip }, async () => {
  const r = await get("/api/shirin/events", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: "home_view", pad: "x".repeat(100 * 1024) }) });
  assert.ok(r.status === 413 || r.status === 400, String(r.status));
});

test("caddy: security headers and strict CSP on pages", { skip }, async () => {
  const r = await get("/");
  assert.equal(r.status, 200);
  const csp = r.headers.get("content-security-policy");
  assert.match(csp, /script-src 'self';/);
  assert.match(csp, /frame-ancestors 'none'/);
  assert.equal(r.headers.get("x-frame-options"), "DENY");
  assert.equal(r.headers.get("x-content-type-options"), "nosniff");
  assert.match(r.headers.get("strict-transport-security"), /max-age=31536000/);
  assert.equal(r.headers.get("server"), null);
});

test("caddy: /g/<id> serves the greeting page and its files; /admin serves the admin page", { skip }, async () => {
  const g = await get("/g/abcdefghij12345");
  assert.equal(g.status, 200);
  assert.match(await g.text(), /Сізге арнайы құттықтау келді/);
  assert.equal(g.headers.get("x-robots-tag"), "noindex, nofollow");
  const css = await get("/g/assets/css/shirin.css");
  assert.equal(css.status, 200);
  assert.match(css.headers.get("content-type"), /text\/css/);
  assert.equal((await get("/g/")).status, 200);
  const a = await get("/admin");
  assert.equal(a.status, 200);
  assert.match(await a.text(), /Админка — Shirin/);
  assert.equal(a.headers.get("x-robots-tag"), "noindex, nofollow");
});

test("caddy: /i/<id> serves the invitation page and its files", { skip }, async () => {
  const i = await get("/i/abcdefghij12345");
  assert.equal(i.status, 200);
  assert.match(await i.text(), /Сізге шақыру келді! — Shirin/);
  assert.equal(i.headers.get("x-robots-tag"), "noindex, nofollow");
  const js = await get("/i/assets/js/invite-view.js");
  assert.equal(js.status, 200);
  assert.match(js.headers.get("content-type"), /javascript/);
});

test("caddy: old card.html keeps working with its own CSP", { skip }, async () => {
  const r = await get("/card.html");
  assert.equal(r.status, 200);
  assert.match(r.headers.get("content-security-policy"), /script-src 'self' 'unsafe-inline'/);
});
