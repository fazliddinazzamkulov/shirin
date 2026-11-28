/*
  SHIRIN — сервер көмекшілері (require() арқылы жүктеледі).
  Тексеру ережелері assets/js/app.js ішіндегімен бірдей болуы керек.
*/
const TEMPLATES = ["bordo", "peony", "botanical"];
const EVENTS = ["home_view", "cta_click", "template_select", "create_start", "create_complete", "share_click", "greeting_view"];
const LIMITS = { recipient: 40, message: 400, sender: 40 };

const MSG = {
  recipient: "Алушының есімін жазыңыз",
  message: "Құттықтау мәтінін жазыңыз",
  long: (n) => `Тым ұзын: ең көбі ${n} таңба`,
  link: "Мәтінге сілтеме қосуға болмайды",
};

const runes = (s) => Array.from(s).length;

function tidy(s, multiline) {
  let v = String(s == null ? "" : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "");
  v = multiline
    ? v.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n")
    : v.replace(/\s+/g, " ");
  return v.trim();
}
const hasLink = (s) => /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|ru|kz|net|org|xyz|top|io)\b)/i.test(s);

function validate(input) {
  const d = {
    template: TEMPLATES.indexOf(input.template) >= 0 ? input.template : "",
    recipient: tidy(input.recipient),
    message: tidy(input.message, true),
    sender: tidy(input.sender),
  };
  const e = {};
  if (!d.template) e.template = "invalid";
  if (!d.recipient) e.recipient = MSG.recipient; else if (runes(d.recipient) > LIMITS.recipient) e.recipient = MSG.long(LIMITS.recipient);
  if (!d.message) e.message = MSG.message; else if (runes(d.message) > LIMITS.message) e.message = MSG.long(LIMITS.message);
  if (runes(d.sender) > LIMITS.sender) e.sender = MSG.long(LIMITS.sender);
  for (const k of ["recipient", "message", "sender"]) if (!e[k] && hasLink(d[k])) e[k] = MSG.link;
  return { ok: Object.keys(e).length === 0, data: d, errors: e };
}

/* ---------- Шақыру ---------- */
const INVITE_LIMITS = { host: 40, place: 80, address: 120, dress: 60, message: 300, gis: 300 };
const GIS_RE = /^https:\/\/((www|m)\.)?(2gis\.(kz|ru|com)|go\.2gis\.com)(\/[^\s"'<>]*)?$/i;

function validDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return y >= 2024 && y <= 2100 && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

function validateInvite(input) {
  const d = {
    template: input.template === "classic" ? "classic" : "",
    host: tidy(input.host), place: tidy(input.place), address: tidy(input.address), dress: tidy(input.dress),
    message: tidy(input.message, true), gis: String(input.gis == null ? "" : input.gis).trim(),
    date: String(input.date || "").trim(), time: String(input.time || "").trim(),
    age: input.age === "" || input.age == null ? 0 : Number(input.age),
    phone: String(input.phone == null ? "" : input.phone).replace(/[\s()\-]/g, ""),
  };
  const e = {};
  if (!d.template) e.template = "invalid";
  if (!d.host) e.host = "Есіміңізді жазыңыз";
  if (!d.place) e.place = "Өтетін орнын жазыңыз";
  for (const k of ["host", "place", "address", "dress", "message"]) {
    if (!e[k] && runes(d[k]) > INVITE_LIMITS[k]) e[k] = MSG.long(INVITE_LIMITS[k]);
    if (!e[k] && hasLink(d[k])) e[k] = MSG.link;
  }
  if (!validDate(d.date)) e.date = "Күнін таңдаңыз";
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.time)) e.time = "Уақытын таңдаңыз";
  if (!Number.isInteger(d.age) || d.age < 0 || d.age > 120) e.age = "invalid";
  if (d.gis && (d.gis.length > INVITE_LIMITS.gis || !GIS_RE.test(d.gis))) e.gis = "Тек 2GIS сілтемесі";
  if (d.phone) {
    if (/^\+?7\d{10}$/.test(d.phone)) d.phone = d.phone.replace(/^\+/, "");
    else if (/^8\d{10}$/.test(d.phone)) d.phone = "7" + d.phone.slice(1);
    else e.phone = "Нөмірді +7 777 123 45 67 түрінде жазыңыз";
  }
  return { ok: Object.keys(e).length === 0, data: d, errors: e };
}

/* Аналитика: тек рұқсат етілген атаулар мен қысқа кодтар; мәтін, есім, IP сақталмайды */
function cleanEvent(b) {
  if (EVENTS.indexOf(b.name) < 0) return null;
  const code = (v, n) => String(v || "").replace(/[^a-z0-9_-]/gi, "").slice(0, n);
  return {
    name: b.name,
    template: TEMPLATES.indexOf(b.template) >= 0 ? b.template : "",
    channel: code(b.channel, 20),
    place: code(b.place, 20),
    sid: code(b.sid, 40),
    greeting: /^[a-z0-9]{10,24}$/.test(String(b.greeting || "")) ? String(b.greeting) : "",
  };
}

/* Боттарға «сәтті» жауап: нақты жазба жасалмайды */
function fakeId() { return $security.randomStringWithAlphabet(15, "abcdefghijklmnopqrstuvwxyz0123456789"); }

/* Конверсиялар: соңғы N күн */
function stats(days) {
  const since = new Date(Date.now() - days * 864e5).toISOString().replace("T", " ").slice(0, 19) + "Z";
  const q = (sql, params) => {
    const rows = arrayOf(new DynamicModel({ k: "", n: 0 }));
    $app.db().newQuery(sql).bind(params || {}).all(rows);
    const out = {}; for (const r of rows) out[r.k] = r.n; return out;
  };
  const events = q("SELECT name AS k, COUNT(*) AS n FROM events WHERE created >= {:since} GROUP BY name", { since });
  const sessions = q("SELECT name AS k, COUNT(DISTINCT sid) AS n FROM events WHERE created >= {:since} AND sid != '' GROUP BY name", { since });
  const viewed = q("SELECT 'v' AS k, COUNT(DISTINCT greeting) AS n FROM events WHERE name = 'greeting_view' AND place != 'preview' AND greeting != '' AND created >= {:since}", { since }).v || 0;
  const created = q("SELECT 'c' AS k, COUNT(*) AS n FROM greetings WHERE created >= {:since}", { since }).c || 0;
  const share = q("SELECT channel AS k, COUNT(*) AS n FROM events WHERE name = 'share_click' AND created >= {:since} GROUP BY channel", { since });
  const pct = (a, b) => (b > 0 ? Math.round((1000 * a) / b) / 10 : null);
  const s = (k) => sessions[k] || 0;
  return {
    days, since,
    events, sessions, greetings_created: created, greetings_viewed_by_others: viewed, share_clicks_by_channel: share,
    rates_percent: {
      visitor_to_creator: pct(s("create_complete"), s("home_view")),   // сайтқа кіргендердің қаншасы құттықтау жасады
      creation_completion: pct(s("create_complete"), s("create_start")), // өңдеуді бастағандардың қаншасы аяқтады
      share_click: pct(s("share_click"), s("create_complete")),       // жасағандардың қаншасы бөлісу түймесін басты
      greeting_view: pct(viewed, created),                             // жасалған құттықтаулардың қаншасы ашылды (алдын ала көрусіз)
    },
  };
}

/* ---------- Әкімші ---------- */

/* Әкімшілер тізімі тек серверде: SHIRIN_ADMIN_EMAILS (үтір арқылы) */
function adminEmails() {
  return String($os.getenv("SHIRIN_ADMIN_EMAILS") || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
}

function isAdmin(rec) {
  if (!rec) return false;
  try { if (rec.collection().name !== "users") return false; } catch (_) { return false; }
  return rec.verified() && !rec.getBool("blocked") && adminEmails().indexOf(String(rec.email()).toLowerCase()) >= 0;
}

/* Әкімші емес болса — 404: маршрут бар екені де білінбейді */
function requireAdmin(e) {
  if (!isAdmin(e.auth)) throw new NotFoundError("not found");
  return e.auth;
}

function log(admin, action, target, note) {
  try {
    const rec = new Record($app.findCollectionByNameOrId("admin_log"));
    rec.set("admin", admin ? admin.id : "");
    rec.set("action", action);
    rec.set("target", target || "");
    rec.set("note", String(note || "").slice(0, 200));
    $app.save(rec);
  } catch (err) { console.log("shirin: admin_log failed:", err); }
}

/* ---------- Сайт баптаулары (settings_kv, key = "site") ---------- */
const SITE_DEFAULT = { paused: false };

function site() {
  try {
    const rec = $app.findFirstRecordByData("settings_kv", "key", "site");
    const v = JSON.parse(rec.getString("value") || "{}");
    return { paused: v.paused === true };
  } catch (_) { return Object.assign({}, SITE_DEFAULT); }
}

function setSite(patch) {
  const next = Object.assign(site(), { paused: patch.paused === true });
  let rec;
  try { rec = $app.findFirstRecordByData("settings_kv", "key", "site"); }
  catch (_) { rec = new Record($app.findCollectionByNameOrId("settings_kv")); rec.set("key", "site"); }
  rec.set("value", next);
  $app.save(rec);
  return next;
}

/* ---------- Google кілттері ортадан (env) ---------- */
function syncGoogle(app) {
  const id = String($os.getenv("GOOGLE_CLIENT_ID") || "").trim();
  const secret = String($os.getenv("GOOGLE_CLIENT_SECRET") || "").trim();
  let users;
  try { users = app.findCollectionByNameOrId("users"); } catch (_) { return; }
  const cur = [];
  const ps = users.oauth2.providers || [];
  for (let i = 0; i < ps.length; i++) {
    const p = ps[i];
    cur.push({ name: p.name, clientId: p.clientId, clientSecret: p.clientSecret, authURL: p.authURL, tokenURL: p.tokenURL, userInfoURL: p.userInfoURL });
  }
  const g = cur.filter((p) => p.name === "google")[0];
  const want = !!(id && secret);
  if (want && users.oauth2.enabled && cur.length === 1 && g && g.clientId === id && g.clientSecret === secret) return;
  if (!want && !users.oauth2.enabled && cur.length === 0) return;
  const providers = want ? [Object.assign({}, g || {}, { name: "google", clientId: id, clientSecret: secret })] : [];
  unmarshal({ oauth2: { enabled: want, providers: providers } }, users);
  app.save(users);
  console.log(want ? "shirin: Google sign-in configured" : "shirin: Google sign-in disabled (GOOGLE_CLIENT_ID/SECRET not set)");
}

/* ---------- Статус суреттерін сақтау мерзімі ---------- */
/* SHIRIN_STATUS_DAYS (әдепкі 90): одан ескі суреттер файлдарымен бірге өшіріледі */
function statusDays() {
  const v = parseInt(String($os.getenv("SHIRIN_STATUS_DAYS") || ""), 10);
  return isNaN(v) || v < 0 ? 90 : v;
}
function cleanupStatus(app) {
  const days = statusDays();
  let removed = 0;
  try {
    for (let round = 0; round < 20; round++) {
      const old = app.findRecordsByFilter("status_images", "created < {:cut}", "created", 200, 0, { cut: nowMinus(days * 864e5) });
      if (!old.length) break;
      for (const r of old) { app.delete(r); removed++; }
    }
  } catch (err) { if (String(err).indexOf("no such table") < 0 && String(err).indexOf("missing") < 0) console.log("shirin: status cleanup failed:", err); }
  if (removed) console.log(`shirin: deleted ${removed} status pictures older than ${days} days`);
  return removed;
}

/* ---------- Көмекшілер ---------- */
const ID_RE = /^[a-z0-9]{10,24}$/;
const PER_PAGE = 30;

function pageArg(q) { return Math.max(1, Math.min(10000, parseInt(q.page || "1", 10) || 1)); }

/* LIKE үлгісі: %, _ және \ экрандалады */
function likeArg(s) { return "%" + String(s).replace(/[\\%_]/g, (m) => "\\" + m) + "%"; }

function sqlRows(sql, params) {
  const rows = arrayOf(new DynamicModel({ id: "", n: 0 }));
  $app.db().newQuery(sql).bind(params || {}).all(rows);
  return rows;
}

function findByIds(collection, ids) {
  if (!ids.length) return [];
  const map = {};
  for (const r of $app.findRecordsByIds(collection, ids)) map[r.id] = r;
  return ids.map((id) => map[id]).filter(Boolean);
}

function userOut(u) {
  if (!u) return null;
  return {
    id: u.id, name: u.getString("name"), email: u.email(), blocked: u.getBool("blocked"), admin: isAdmin(u),
    created: u.getString("created"),
    greetings: $app.countRecords("greetings", $dbx.hashExp({ author: u.id })),
  };
}

function greetingOut(g) {
  let author = null;
  const aid = g.getString("author");
  if (aid) {
    try { const a = $app.findRecordById("users", aid); author = { id: a.id, name: a.getString("name"), email: a.email(), blocked: a.getBool("blocked") }; } catch (_) {}
  }
  return {
    id: g.id, template: g.getString("template"), recipient: g.getString("recipient"), message: g.getString("message"),
    sender: g.getString("sender"), hidden: g.getBool("hidden"), gift: g.getBool("gift"), created: g.getString("created"), author,
    reports: $app.countRecords("reports", $dbx.hashExp({ greeting: g.id })),
    reportsNew: $app.countRecords("reports", $dbx.hashExp({ greeting: g.id, status: "new" })),
  };
}

function paged(sqlFrom, params, page) {
  const total = sqlRows("SELECT '' AS id, COUNT(*) AS n " + sqlFrom, params)[0].n;
  const ids = sqlRows("SELECT t.id AS id, 0 AS n " + sqlFrom + " ORDER BY t.created DESC LIMIT {:limit} OFFSET {:offset}",
    Object.assign({}, params, { limit: PER_PAGE, offset: (page - 1) * PER_PAGE })).map((r) => r.id);
  return { ids, page, totalItems: total, totalPages: Math.max(1, Math.ceil(total / PER_PAGE)) };
}

function inviteOut(r, withAuthor) {
  const o = {
    id: r.id, template: r.getString("template"), host: r.getString("host"), age: r.getInt("age"),
    date: r.getString("date"), time: r.getString("time"), place: r.getString("place"), address: r.getString("address"),
    gis: r.getString("gis"), dress: r.getString("dress"), message: r.getString("message"), phone: r.getString("phone"),
  };
  if (withAuthor) {
    o.hidden = r.getBool("hidden"); o.created = r.getString("created"); o.author = null;
    try { const a = $app.findRecordById("users", r.getString("author")); o.author = { id: a.id, name: a.getString("name"), email: a.email(), blocked: a.getBool("blocked") }; } catch (_) {}
  }
  return o;
}

const nowMinus = (ms) => new Date(Date.now() - ms).toISOString().replace("T", " ");

module.exports = {
  validate, validateInvite, cleanEvent, fakeId, stats, TEMPLATES, LIMITS,
  adminEmails, isAdmin, requireAdmin, log, site, setSite, syncGoogle, statusDays, cleanupStatus,
  ID_RE, pageArg, likeArg, sqlRows, findByIds, userOut, greetingOut, inviteOut, paged, nowMinus,
};
