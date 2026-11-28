/*
  Тестовый сервер, повторяющий поведение Caddy из deploy/Caddyfile:
  статичные файлы, /g/<id> → g.html, /admin → admin.html, те же заголовки (CSP берётся
  прямо из Caddyfile), /api/* — к PocketBase только по белому списку.
*/
import http from "node:http";
import { readFileSync, existsSync, statSync } from "node:fs";
import { join, extname, normalize } from "node:path";
import { ROOT } from "./helpers.mjs";

const caddy = readFileSync(join(ROOT, "deploy/Caddyfile"), "utf8");
export const CSP = (caddy.match(/Content-Security-Policy "([^"]+)"/) || [])[1];
export const API_ALLOW = [
  /^\/api\/shirin\//,
  /^\/api\/collections\/users\/auth-methods$/,
  /^\/api\/collections\/users\/auth-with-oauth2$/,
  /^\/api\/collections\/users\/auth-refresh$/,
  /^\/api\/health$/,
];
const BLOCKED = /^\/(pb|deploy|docs|design|tests|\.git|\.superpowers)(\/|$)|^\/README\.md$|^\/\.git/;
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp", ".jpg": "image/jpeg", ".mp3": "audio/mpeg", ".json": "application/json", ".txt": "text/plain", ".xml": "application/xml" };

export function startSite({ pbUrl, port = 0 } = {}) {
  if (!CSP) throw new Error("CSP not found in deploy/Caddyfile");
  const state = { pbUrl };   // можно сменить после перезапуска PocketBase: site.setPb(url)
  const server = http.createServer(async (req, res) => {
    const pbUrl = state.pbUrl;
    const url = new URL(req.url, "http://x");
    let path = decodeURIComponent(url.pathname);
    const common = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin", "X-Frame-Options": "DENY" };
    // как в Caddyfile: сначала переписать адрес, потом проверять запреты
    if (/^\/g\/[^/.]+\/?$/.test(path)) path = "/g.html";
    else if (/^\/g\/(.*)$/.test(path)) path = path.slice(2);
    else if (/^\/i\/[^/.]+\/?$/.test(path)) path = "/i.html";
    else if (/^\/i\/(.*)$/.test(path)) path = path.slice(2);
    if (path === "/admin" || path === "/admin/") path = "/admin.html";

    if (path.startsWith("/api/") || path.startsWith("/_/")) {
      if (!pbUrl || !API_ALLOW.some((r) => r.test(path))) { res.writeHead(404, common); return res.end("not found"); }
      const chunks = []; for await (const c of req) chunks.push(c);
      // как Caddy: адрес клиента; тесты могут задать свой через x-test-ip (лимиты PocketBase считаются по IP)
      const headers = { ...req.headers, "x-forwarded-for": req.headers["x-test-ip"] || "127.0.0.1" }; delete headers.host; delete headers["x-test-ip"];
      const r = await fetch(pbUrl + path + url.search, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks) : undefined });
      const out = { ...common, "Content-Type": r.headers.get("content-type") || "application/json" };
      res.writeHead(r.status, out);
      return res.end(Buffer.from(await r.arrayBuffer()));
    }
    if (BLOCKED.test(path)) { res.writeHead(404, common); return res.end("not found"); }
    if (path.endsWith("/")) path += "index.html";
    const file = normalize(join(ROOT, path));
    if (!file.startsWith(ROOT) || !existsSync(file) || statSync(file).isDirectory()) { res.writeHead(404, common); return res.end("not found"); }
    const type = TYPES[extname(file)] || "application/octet-stream";
    const h = { ...common, "Content-Type": type };
    if (type.startsWith("text/html")) h["Content-Security-Policy"] = path === "/card.html" ? "" : CSP;
    if (!h["Content-Security-Policy"]) delete h["Content-Security-Policy"];
    res.writeHead(200, h);
    res.end(readFileSync(file));
  });
  return new Promise((r) => server.listen(port, "127.0.0.1", () => r({
    url: `http://127.0.0.1:${server.address().port}`,
    setPb: (u) => { state.pbUrl = u; },
    stop: () => new Promise((s) => { server.closeAllConnections?.(); server.close(s); }),
  })));
}
