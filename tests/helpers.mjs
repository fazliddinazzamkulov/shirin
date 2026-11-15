/*
  Тестовые помощники: временный PocketBase + имитация Google OAuth.
  PB_BIN — путь к бинарнику PocketBase (официальный или собранный),
  он должен понимать флаги --hooksDir, --migrationsDir, --publicDir.
*/
import { spawn, execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import http from "node:http";
import net from "node:net";

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const PB_BIN = process.env.PB_BIN || "pocketbase";
export const SU = { email: "su@test.local", password: "Sup3r-Secret-Pass!" };
export const ADMIN_EMAIL = "owner@example.com";

const freePort = () => new Promise((res, rej) => {
  const s = net.createServer();
  s.listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => res(p)); });
  s.on("error", rej);
});

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/* Имитация Google: code → access_token → профиль */
export async function startMockGoogle(profiles) {
  const port = await freePort();
  const ctl = { next: "" };   // какой профиль «выберет» пользователь на странице Google
  const server = http.createServer((req, res) => {
    if (req.method === "GET" && req.url.startsWith("/auth")) {
      const q = new URL(req.url, "http://x").searchParams;
      const back = new URL(q.get("redirect_uri"));
      if (ctl.next) back.searchParams.set("code", ctl.next); else back.searchParams.set("error", "access_denied");
      back.searchParams.set("state", q.get("state") || "");
      res.writeHead(302, { Location: back.href });
      return res.end();
    }
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      res.setHeader("Content-Type", "application/json");
      if (req.method === "POST" && req.url.startsWith("/token")) {
        const code = new URLSearchParams(body).get("code") || "";
        if (!profiles[code]) { res.statusCode = 400; return res.end('{"error":"invalid_grant"}'); }
        return res.end(JSON.stringify({ access_token: code, token_type: "Bearer", expires_in: 3600 }));
      }
      if (req.url.startsWith("/userinfo")) {
        const tok = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
        const p = profiles[tok];
        if (!p) { res.statusCode = 401; return res.end("{}"); }
        return res.end(JSON.stringify(p));
      }
      res.statusCode = 404; res.end("{}");
    });
  });
  await new Promise((r) => server.listen(port, "127.0.0.1", r));
  return Object.assign(ctl, { base: `http://127.0.0.1:${port}`, stop: () => new Promise((r) => server.close(r)) });
}

export class PB {
  constructor(env = {}) {
    this.env = env;
    this.dir = mkdtempSync(join(tmpdir(), "shirin-pb-"));
    this.ipCounter = 1;
  }

  flags() {
    return [
      `--dir=${this.dir}`,
      `--hooksDir=${join(ROOT, "pb/pb_hooks")}`,
      `--migrationsDir=${join(ROOT, "pb/pb_migrations")}`,
    ];
  }

  async start(env = this.env) {
    this.env = env;
    this.port = await freePort();
    this.url = `http://127.0.0.1:${this.port}`;
    this.log = "";
    this.proc = spawn(PB_BIN, ["serve", `--http=127.0.0.1:${this.port}`, ...this.flags(), `--publicDir=${ROOT}`], {
      env: { ...process.env, ...env },
      stdio: ["ignore", "pipe", "pipe"],
    });
    this.proc.stdout.on("data", (d) => (this.log += d));
    this.proc.stderr.on("data", (d) => (this.log += d));
    for (let i = 0; i < 100; i++) {
      try { const r = await fetch(`${this.url}/api/health`); if (r.ok) break; } catch (_) {}
      if (this.proc.exitCode != null) throw new Error("pocketbase exited:\n" + this.log);
      await sleep(100);
    }
    execFileSync(PB_BIN, ["superuser", "upsert", SU.email, SU.password, ...this.flags()], { env: { ...process.env, ...env } });
    const r = await this.req("POST", "/api/collections/_superusers/auth-with-password", { identity: SU.email, password: SU.password });
    if (r.status !== 200) throw new Error("superuser auth failed: " + JSON.stringify(r.data) + "\n" + this.log);
    this.suToken = r.data.token;
    return this;
  }

  async stop() {
    if (!this.proc || this.proc.exitCode != null) return;
    this.proc.kill("SIGTERM");
    await new Promise((r) => this.proc.once("exit", r));
  }

  async destroy() { await this.stop(); rmSync(this.dir, { recursive: true, force: true }); }

  /* Каждый запрос — со своего «IP», чтобы лимиты частоты не мешали тестам (кроме теста самих лимитов) */
  newIp() { return `10.1.${Math.floor(this.ipCounter / 250)}.${(this.ipCounter++ % 250) + 1}`; }

  async req(method, path, body, { token, ip, headers } = {}) {
    const h = { Accept: "application/json", ...(headers || {}) };
    if (body !== undefined) h["Content-Type"] = "application/json";
    if (token) h.Authorization = token;
    h["X-Forwarded-For"] = ip || this.newIp();
    const r = await fetch(this.url + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) });
    let data = null;
    const text = await r.text();
    try { data = text ? JSON.parse(text) : null; } catch (_) { data = text; }
    return { status: r.status, data, headers: r.headers };
  }

  su(method, path, body) { return this.req(method, path, body, { token: this.suToken }); }

  /* Направить провайдера google на имитацию */
  async pointGoogleTo(mockBase) {
    const c = await this.su("GET", "/api/collections/users");
    const oauth2 = c.data.oauth2;
    oauth2.providers = (oauth2.providers || []).filter((p) => p.name !== "google");
    oauth2.providers.push({
      name: "google",
      clientId: this.env.GOOGLE_CLIENT_ID,
      clientSecret: this.env.GOOGLE_CLIENT_SECRET,
      authURL: `${mockBase}/auth`,
      tokenURL: `${mockBase}/token`,
      userInfoURL: `${mockBase}/userinfo`,
    });
    const r = await this.su("PATCH", "/api/collections/users", { oauth2 });
    if (r.status !== 200) throw new Error("pointGoogleTo failed: " + JSON.stringify(r.data));
  }

  oauth(code, extra = {}) {
    return this.req("POST", "/api/collections/users/auth-with-oauth2", {
      provider: "google",
      code,
      codeVerifier: "v".repeat(64),
      redirectURL: "http://localhost/auth.html",
      ...extra,
    });
  }

  /* Вход + согласие → токен */
  async login(code, { consent = true } = {}) {
    const r = await this.oauth(code);
    if (r.status !== 200) throw new Error(`login ${code} failed: ${r.status} ${JSON.stringify(r.data)}`);
    if (consent) await this.req("POST", "/api/shirin/me/consent", {}, { token: r.data.token });
    return { token: r.data.token, id: r.data.record.id, record: r.data.record };
  }
}

export const sampleGreeting = (over = {}) => ({
  template: "peony", recipient: "Айгерім", message: "Туған күніңмен!", sender: "Әсем", website: "", ...over,
});
