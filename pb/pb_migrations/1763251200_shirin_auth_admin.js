/// <reference path="../pb_data/types.d.ts" />
/*
  SHIRIN — Google арқылы кіру, әкімші панелі.
  users: тек Google (OAuth2), құпия сөз жоқ; blocked, consent_at өрістері.
         Жазбаны клиент өзгерте алмайды; жаңа пайдаланушы тек OAuth2 арқылы жасалады.
         Google кілттері кодта емес: pb_hooks onServe оларды ортадан (env) жазады.
  greetings.author — авторы; reports.reason — шағым себебі.
  settings_kv — сайт баптаулары (мысалы, «пауза»); admin_log — әкімші әрекеттері.
*/
migrate((app) => {
  /* ---------- users ---------- */
  const users = app.findCollectionByNameOrId("users");
  unmarshal({
    listRule: "id = @request.auth.id",
    viewRule: "id = @request.auth.id",
    createRule: '@request.context = "oauth2"',
    updateRule: null,
    deleteRule: null,
    passwordAuth: { enabled: false },
    otp: { enabled: false },
    mfa: { enabled: false },
    // enabled/providers мұнда өзгертілмейді: оларды pb_hooks (onBootstrap) env-тен қояды
    oauth2: { mappedFields: { id: "", name: "name", username: "", avatarURL: "" } },
    authToken: { duration: 604800 },
  }, users);
  if (users.fields.getByName("avatar")) users.fields.removeByName("avatar");
  users.fields.add(new BoolField({ name: "blocked" }));
  users.fields.add(new DateField({ name: "consent_at" }));
  app.save(users);

  /* ---------- greetings.author ---------- */
  const greetings = app.findCollectionByNameOrId("greetings");
  greetings.fields.add(new RelationField({ name: "author", collectionId: users.id, maxSelect: 1, cascadeDelete: true }));
  greetings.indexes = greetings.indexes.concat([
    "CREATE INDEX idx_greetings_author ON greetings (author, created)",
    "CREATE INDEX idx_greetings_hidden ON greetings (hidden)",
  ]);
  app.save(greetings);

  /* ---------- reports ---------- */
  const reports = app.findCollectionByNameOrId("reports");
  reports.fields.add(new SelectField({ name: "reason", maxSelect: 1, values: ["insult", "spam", "other"] }));
  const status = reports.fields.getByName("status");
  status.values = ["new", "reviewed", "resolved", "dismissed"];
  reports.indexes = reports.indexes.concat(["CREATE INDEX idx_reports_status ON reports (status, created)"]);
  app.save(reports);

  const locked = { listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null };
  const stamps = [
    { name: "created", type: "autodate", onCreate: true, onUpdate: false },
    { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
  ];

  /* ---------- settings_kv ---------- */
  app.save(new Collection({
    type: "base", name: "settings_kv", ...locked,
    fields: [
      { name: "key", type: "text", required: true, max: 40 },
      { name: "value", type: "json", maxSize: 20000 },
      ...stamps,
    ],
    indexes: ["CREATE UNIQUE INDEX idx_settings_kv_key ON settings_kv (key)"],
  }));

  /* ---------- admin_log ---------- */
  app.save(new Collection({
    type: "base", name: "admin_log", ...locked,
    fields: [
      { name: "admin", type: "relation", collectionId: users.id, maxSelect: 1, cascadeDelete: false },
      { name: "action", type: "text", required: true, max: 40 },
      { name: "target", type: "text", max: 40 },
      { name: "note", type: "text", max: 200 },
      ...stamps,
    ],
    indexes: ["CREATE INDEX idx_admin_log_created ON admin_log (created)"],
  }));

  /* ---------- жылдамдық шектеулері (бір IP-ден) ---------- */
  const s = app.settings();
  s.rateLimits.enabled = true;
  s.rateLimits.rules = [
    { label: "/api/collections/users/auth-with-oauth2", maxRequests: 10, duration: 60, audience: "" },
    { label: "/api/collections/users/auth-refresh", maxRequests: 20, duration: 60, audience: "" },
    { label: "/api/shirin/admin/", maxRequests: 240, duration: 60, audience: "" },
    { label: "POST /api/shirin/greetings", maxRequests: 8, duration: 60, audience: "" },
    { label: "POST /api/shirin/reports", maxRequests: 5, duration: 60, audience: "" },
    { label: "POST /api/shirin/events", maxRequests: 60, duration: 60, audience: "" },
    { label: "/api/", maxRequests: 300, duration: 10, audience: "" },
  ];
  app.save(s);
}, (app) => {
  for (const name of ["admin_log", "settings_kv"]) {
    try { app.delete(app.findCollectionByNameOrId(name)); } catch (_) {}
  }
  const reports = app.findCollectionByNameOrId("reports");
  reports.fields.removeByName("reason");
  reports.fields.getByName("status").values = ["new", "reviewed"];
  reports.indexes = reports.indexes.filter((i) => i.indexOf("idx_reports_status") < 0);
  app.save(reports);

  const greetings = app.findCollectionByNameOrId("greetings");
  greetings.indexes = greetings.indexes.filter((i) => i.indexOf("idx_greetings_author") < 0 && i.indexOf("idx_greetings_hidden") < 0);
  greetings.fields.removeByName("author");
  app.save(greetings);

  const users = app.findCollectionByNameOrId("users");
  users.fields.removeByName("blocked");
  users.fields.removeByName("consent_at");
  unmarshal({ passwordAuth: { enabled: true }, oauth2: { enabled: false, providers: [] }, createRule: "", updateRule: "id = @request.auth.id", deleteRule: "id = @request.auth.id" }, users);
  app.save(users);
});
