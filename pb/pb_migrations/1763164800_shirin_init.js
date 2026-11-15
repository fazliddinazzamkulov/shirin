/// <reference path="../pb_data/types.d.ts" />
/*
  SHIRIN — дерекқор құрылымы (PocketBase v0.23+).
  greetings — құттықтаулар; events — аналитика (аты-жөн мен мәтінсіз); reports — шағымдар.
  Барлық API ережелері null: клиент дерекқорға тікелей қол жеткізе алмайды,
  тек pb_hooks/main.pb.js ішіндегі тексерілетін маршруттар арқылы.
*/
migrate((app) => {
  const TEMPLATES = ["peony", "burgundy", "botanical", "golden", "landscape", "champagne"];
  const stamps = [
    { name: "created", type: "autodate", onCreate: true, onUpdate: false },
    { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
  ];
  const locked = { listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null };

  const greetings = new Collection({
    type: "base", name: "greetings", ...locked,
    fields: [
      { name: "template",  type: "select", required: true, maxSelect: 1, values: TEMPLATES },
      { name: "recipient", type: "text", required: true, min: 1, max: 40 },
      { name: "message",   type: "text", required: true, min: 1, max: 400 },
      { name: "sender",    type: "text", required: false, max: 40 },
      { name: "hidden",    type: "bool" },                       // модерация: true → сілтеме ашылмайды
      ...stamps,
    ],
    indexes: ["CREATE INDEX idx_greetings_created ON greetings (created)"],
  });
  app.save(greetings);

  const events = new Collection({
    type: "base", name: "events", ...locked,
    fields: [
      { name: "name",     type: "select", required: true, maxSelect: 1,
        values: ["home_view", "cta_click", "template_select", "create_start", "create_complete", "share_click", "greeting_view"] },
      { name: "template", type: "text", max: 20 },
      { name: "channel",  type: "text", max: 20 },   // share_click: whatsapp / copy / native
      { name: "place",    type: "text", max: 20 },   // cta_click: header / hero / final; greeting_view: preview
      { name: "sid",      type: "text", max: 40 },   // кездейсоқ сессия белгісі (sessionStorage), жеке дерек емес
      { name: "greeting", type: "text", max: 24 },   // greeting_view: қай құттықтау ашылды (тек id)
      ...stamps,
    ],
    indexes: ["CREATE INDEX idx_events_name_created ON events (name, created)"],
  });
  app.save(events);

  const reports = new Collection({
    type: "base", name: "reports", ...locked,
    fields: [
      { name: "greeting", type: "relation", required: true, maxSelect: 1, collectionId: greetings.id, cascadeDelete: true },
      { name: "status",   type: "select", maxSelect: 1, values: ["new", "reviewed"] },
      ...stamps,
    ],
  });
  app.save(reports);

  // Кіріктірілген жылдамдық шектеуі (бір IP-ден)
  try {
    const s = app.settings();
    s.rateLimits.enabled = true;
    s.rateLimits.rules = [
      { label: "POST /api/shirin/greetings", maxRequests: 8,  duration: 60, audience: "" },
      { label: "POST /api/shirin/reports",   maxRequests: 5,  duration: 60, audience: "" },
      { label: "POST /api/shirin/events",    maxRequests: 60, duration: 60, audience: "" },
      { label: "/api/",                      maxRequests: 300, duration: 10, audience: "" },
    ];
    app.save(s);
  } catch (err) {
    console.log("shirin: rate limits not applied, set them in Settings → Rate limits:", err);
  }

  // Күнделікті резервтік көшірме 03:30 (Алматы уақыты UTC+5 → 22:30 UTC), соңғы 14-і сақталады
  try {
    const s = app.settings();
    s.backups.cron = "30 22 * * *";
    s.backups.cronMaxKeep = 14;
    app.save(s);
  } catch (err) {
    console.log("shirin: backups not scheduled, set them in Settings → Backups:", err);
  }

  // PocketBase тек 127.0.0.1-де тыңдайды, алдында Caddy тұр: нақты IP X-Forwarded-For-тің оң жақ мәні
  try {
    const s = app.settings();
    s.trustedProxy.headers = ["X-Forwarded-For"];
    s.trustedProxy.useLeftmostIP = false;
    app.save(s);
  } catch (err) {
    console.log("shirin: trusted proxy not set, set it in Settings → Application:", err);
  }
}, (app) => {
  for (const name of ["reports", "events", "greetings"]) {
    try { app.delete(app.findCollectionByNameOrId(name)); } catch (_) {}
  }
});
