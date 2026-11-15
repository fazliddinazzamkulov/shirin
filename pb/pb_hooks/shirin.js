/*
  SHIRIN — сервер көмекшілері (require() арқылы жүктеледі).
  Тексеру ережелері assets/js/app.js ішіндегімен бірдей болуы керек.
*/
const TEMPLATES = ["peony", "burgundy", "botanical", "golden", "landscape", "champagne"];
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

module.exports = { validate, cleanEvent, fakeId, stats, TEMPLATES, LIMITS };
