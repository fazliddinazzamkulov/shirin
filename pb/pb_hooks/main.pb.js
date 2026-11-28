/// <reference path="../pb_data/types.d.ts" />
/*
  SHIRIN — сервер маршруттары (PocketBase JSVM).

  Барлығына ашық:
    GET  /api/shirin/greetings/{id}     құттықтауды алу (жасырылған / авторы бұғатталған → 404)
    POST /api/shirin/events             аналитика (аты-жөн мен мәтін қабылданбайды)
    POST /api/shirin/reports            шағым
    GET  /api/shirin/site               { paused }
  Google арқылы кірген пайдаланушы:
    GET    /api/shirin/me               профиль
    POST   /api/shirin/me/consent       келісім
    DELETE /api/shirin/me               аккаунтты жою (құттықтауларымен бірге)
    POST   /api/shirin/greetings        құттықтау жасау
    GET    /api/shirin/my/greetings     өз құттықтаулары
    DELETE /api/shirin/my/greetings/{id}
  Әкімші (SHIRIN_ADMIN_EMAILS тізіміндегі Google аккаунт; басқаларға 404):
    /api/shirin/admin/...  — төменде

  JSVM-де әр маршрут бөлек ортада орындалады, сондықтан көмекшілер require() арқылы алынады.
*/

/* ---------- Google кілттері ортадан (env), әр іске қосылғанда ---------- */
onBootstrap((e) => {
  e.next();
  const lib = require(`${__hooks}/shirin.js`);
  lib.syncGoogle(e.app);
  lib.cleanupStatus(e.app);
});

/* Күн сайын 03:00 (Алматы, UTC+5) — ескі статус суреттерін өшіру */
cronAdd("shirin_status_cleanup", "0 22 * * *", () => {
  require(`${__hooks}/shirin.js`).cleanupStatus($app);
});

/* ---------- Google арқылы кіру: тек google, тек расталған email, клиенттің өрістері елеусіз ---------- */
onRecordAuthWithOAuth2Request((e) => {
  if (e.providerName !== "google") throw new BadRequestError("provider_not_allowed");
  if (!e.oAuth2User || !e.oAuth2User.email) throw new BadRequestError("email_unverified");
  e.createData = {};
  if (e.record && e.record.getBool("blocked")) throw new ForbiddenError("blocked");
  e.next();
}, "users");

/* Кез келген кіру/жаңарту: бұғатталғанға рұқсат жоқ */
onRecordAuthRequest((e) => {
  if (e.record && e.record.getBool("blocked")) throw new ForbiddenError("blocked");
  e.next();
}, "users");

/* ======================= Барлығына ашық ======================= */

routerAdd("GET", "/api/shirin/greetings/{id}", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  const id = e.request.pathValue("id");
  if (!lib.ID_RE.test(id)) return e.json(404, { message: "not found" });
  let rec;
  try { rec = $app.findRecordById("greetings", id); } catch (_) { return e.json(404, { message: "not found" }); }
  if (rec.getBool("hidden")) return e.json(404, { message: "not found" });
  const aid = rec.getString("author");
  if (aid) {
    try { if ($app.findRecordById("users", aid).getBool("blocked")) return e.json(404, { message: "not found" }); }
    catch (_) { return e.json(404, { message: "not found" }); }
  }
  e.response.header().set("Cache-Control", "private, no-store");
  e.response.header().set("X-Robots-Tag", "noindex, nofollow");
  return e.json(200, {
    template: rec.getString("template"),
    recipient: rec.getString("recipient"),
    message: rec.getString("message"),
    sender: rec.getString("sender"),
    gift: rec.getBool("gift"),
  });
});

routerAdd("POST", "/api/shirin/events", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  const ev = lib.cleanEvent(e.requestInfo().body || {});
  if (!ev) return e.noContent(204);
  const rec = new Record($app.findCollectionByNameOrId("events"));
  for (const k in ev) rec.set(k, ev[k]);
  try { $app.save(rec); } catch (_) {}
  return e.noContent(204);
});

routerAdd("POST", "/api/shirin/reports", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  const body = e.requestInfo().body || {};
  const id = String(body.greeting || "");
  const reason = String(body.reason || "");
  if (!lib.ID_RE.test(id)) return e.json(400, { message: "invalid" });
  if (reason && ["insult", "spam", "other"].indexOf(reason) < 0) return e.json(400, { message: "invalid" });
  try { $app.findRecordById("greetings", id); } catch (_) { return e.json(404, { message: "not found" }); }
  const rec = new Record($app.findCollectionByNameOrId("reports"));
  rec.set("greeting", id);
  rec.set("status", "new");
  rec.set("reason", reason);
  $app.save(rec);
  return e.json(201, { ok: true });
});

routerAdd("GET", "/api/shirin/site", (e) => {
  return e.json(200, require(`${__hooks}/shirin.js`).site());
});

/* ======================= Пайдаланушы ======================= */

routerAdd("GET", "/api/shirin/me", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  const u = e.auth;
  return e.json(200, {
    id: u.id, name: u.getString("name"), email: u.email(),
    consent: !!u.getString("consent_at"), blocked: u.getBool("blocked"), admin: lib.isAdmin(u),
  });
}, $apis.requireAuth("users"));

routerAdd("POST", "/api/shirin/me/consent", (e) => {
  const u = $app.findRecordById("users", e.auth.id);
  if (!u.getString("consent_at")) { u.set("consent_at", new DateTime()); $app.save(u); }
  return e.json(200, { ok: true });
}, $apis.requireAuth("users"));

routerAdd("DELETE", "/api/shirin/me", (e) => {
  $app.delete($app.findRecordById("users", e.auth.id));
  return e.noContent(204);
}, $apis.requireAuth("users"));

routerAdd("POST", "/api/shirin/greetings", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  const u = e.auth;
  const body = e.requestInfo().body || {};

  if (u.getBool("blocked")) return e.json(403, { message: "blocked" });
  if (!u.getString("consent_at")) return e.json(403, { message: "consent" });
  if (lib.site().paused) return e.json(403, { message: "paused" });

  // Тұзақ өрісі: адам оны көрмейді, бот толтырады
  if (String(body.website || "").trim() !== "") return e.json(201, { id: lib.fakeId() });

  const v = lib.validate(body);
  if (!v.ok) return e.json(400, { message: "invalid", errors: v.errors });

  const today = $app.countRecords("greetings", $dbx.hashExp({ author: u.id }), $dbx.exp("created >= {:since}", { since: lib.nowMinus(864e5) }));
  if (today >= 30) return e.json(429, { message: "daily_limit" });

  const rec = new Record($app.findCollectionByNameOrId("greetings"));
  rec.set("template", v.data.template);
  rec.set("recipient", v.data.recipient);
  rec.set("message", v.data.message);
  rec.set("sender", v.data.sender);
  rec.set("hidden", false);
  rec.set("author", u.id);
  $app.save(rec);
  return e.json(201, { id: rec.id });
}, $apis.requireAuth("users"));

routerAdd("GET", "/api/shirin/my/greetings", (e) => {
  const items = $app.findRecordsByFilter("greetings", "author = {:a}", "-created", 500, 0, { a: e.auth.id }).map((g) => ({
    id: g.id, template: g.getString("template"), recipient: g.getString("recipient"),
    created: g.getString("created"), hidden: g.getBool("hidden"),
  }));
  return e.json(200, { items });
}, $apis.requireAuth("users"));

routerAdd("DELETE", "/api/shirin/my/greetings/{id}", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  const id = e.request.pathValue("id");
  if (!lib.ID_RE.test(id)) return e.json(404, { message: "not found" });
  let g;
  try { g = $app.findRecordById("greetings", id); } catch (_) { return e.json(404, { message: "not found" }); }
  if (g.getString("author") !== e.auth.id) return e.json(404, { message: "not found" });
  $app.delete(g);
  return e.noContent(204);
}, $apis.requireAuth("users"));

/* ======================= Әкімші ======================= */

routerAdd("GET", "/api/shirin/admin/overview", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  lib.requireAdmin(e);
  const days = Math.max(1, Math.min(365, parseInt(e.requestInfo().query.days || "30", 10) || 30));
  const out = lib.stats(days);
  out.totals = {
    users: $app.countRecords("users"),
    greetings: $app.countRecords("greetings"),
    hidden: $app.countRecords("greetings", $dbx.hashExp({ hidden: true })),
    reports_new: $app.countRecords("reports", $dbx.hashExp({ status: "new" })),
    blocked: $app.countRecords("users", $dbx.hashExp({ blocked: true })),
    status_images: $app.countRecords("status_images"),
    invitations: $app.countRecords("invitations"),
    gifts: $app.countRecords("greetings", $dbx.hashExp({ gift: true })),
  };
  out.paused = lib.site().paused;
  return e.json(200, out);
});

routerAdd("GET", "/api/shirin/admin/greetings", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  lib.requireAdmin(e);
  const q = e.requestInfo().query;
  const where = [];
  const params = {};
  const text = String(q.q || "").trim().slice(0, 100);
  if (text) {
    params.q = lib.likeArg(text);
    where.push("(t.recipient LIKE {:q} ESCAPE '\\' OR t.message LIKE {:q} ESCAPE '\\' OR t.sender LIKE {:q} ESCAPE '\\' OR u.email LIKE {:q} ESCAPE '\\' OR u.name LIKE {:q} ESCAPE '\\' OR t.id = {:id})");
    params.id = text;
  }
  if (q.filter === "hidden") where.push("t.hidden = TRUE");
  if (q.filter === "reported") where.push("EXISTS (SELECT 1 FROM reports r WHERE r.greeting = t.id AND r.status = 'new')");
  if (q.author && lib.ID_RE.test(q.author)) { where.push("t.author = {:author}"); params.author = q.author; }
  const from = "FROM greetings t LEFT JOIN users u ON u.id = t.author" + (where.length ? " WHERE " + where.join(" AND ") : "");
  const p = lib.paged(from, params, lib.pageArg(q));
  return e.json(200, { items: lib.findByIds("greetings", p.ids).map(lib.greetingOut), page: p.page, totalPages: p.totalPages, totalItems: p.totalItems });
});

routerAdd("GET", "/api/shirin/admin/greetings/{id}", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  lib.requireAdmin(e);
  const id = e.request.pathValue("id");
  let g;
  try { g = $app.findRecordById("greetings", id); } catch (_) { return e.json(404, { message: "not found" }); }
  return e.json(200, lib.greetingOut(g));
});

routerAdd("POST", "/api/shirin/admin/greetings/{id}/{action}", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  const admin = lib.requireAdmin(e);
  const action = e.request.pathValue("action");
  if (action !== "hide" && action !== "unhide" && action !== "gift") return e.json(404, { message: "not found" });
  let g;
  try { g = $app.findRecordById("greetings", e.request.pathValue("id")); } catch (_) { return e.json(404, { message: "not found" }); }
  if (action === "gift") {
    const on = (e.requestInfo().body || {}).on === true;
    g.set("gift", on);
    $app.save(g);
    lib.log(admin, "greeting.gift", g.id, on ? "оплачен" : "снят");
    return e.json(200, { ok: true, gift: on });
  }
  g.set("hidden", action === "hide");
  $app.save(g);
  lib.log(admin, "greeting." + action, g.id, g.getString("recipient"));
  return e.json(200, { ok: true });
});

routerAdd("DELETE", "/api/shirin/admin/greetings/{id}", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  const admin = lib.requireAdmin(e);
  let g;
  try { g = $app.findRecordById("greetings", e.request.pathValue("id")); } catch (_) { return e.json(404, { message: "not found" }); }
  const note = g.getString("recipient");
  $app.delete(g);
  lib.log(admin, "greeting.delete", g.id, note);
  return e.json(200, { ok: true });
});

routerAdd("GET", "/api/shirin/admin/users", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  lib.requireAdmin(e);
  const q = e.requestInfo().query;
  const where = [];
  const params = {};
  const text = String(q.q || "").trim().slice(0, 100);
  if (text) { params.q = lib.likeArg(text); where.push("(t.name LIKE {:q} ESCAPE '\\' OR t.email LIKE {:q} ESCAPE '\\')"); }
  if (q.filter === "blocked") where.push("t.blocked = TRUE");
  const from = "FROM users t" + (where.length ? " WHERE " + where.join(" AND ") : "");
  const p = lib.paged(from, params, lib.pageArg(q));
  return e.json(200, { items: lib.findByIds("users", p.ids).map(lib.userOut), page: p.page, totalPages: p.totalPages, totalItems: p.totalItems });
});

routerAdd("POST", "/api/shirin/admin/users/{id}/{action}", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  const admin = lib.requireAdmin(e);
  const action = e.request.pathValue("action");
  if (action !== "block" && action !== "unblock") return e.json(404, { message: "not found" });
  let u;
  try { u = $app.findRecordById("users", e.request.pathValue("id")); } catch (_) { return e.json(404, { message: "not found" }); }
  if (action === "block") {
    if (u.id === admin.id || lib.isAdmin(u)) return e.json(400, { message: "cannot_block_admin" });
    u.set("blocked", true);
    u.refreshTokenKey(); // барлық ашық сессиялар бірден жабылады
  } else {
    u.set("blocked", false);
  }
  $app.save(u);
  lib.log(admin, "user." + action, u.id, u.email());
  return e.json(200, { ok: true });
});

routerAdd("GET", "/api/shirin/admin/reports", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  lib.requireAdmin(e);
  const q = e.requestInfo().query;
  const status = q.status || "new";
  let where = "";
  if (status === "new") where = " WHERE t.status = 'new'";
  else if (status === "done") where = " WHERE t.status IN ('resolved', 'dismissed', 'reviewed')";
  const p = lib.paged("FROM reports t" + where, {}, lib.pageArg(q));
  const items = lib.findByIds("reports", p.ids).map((r) => {
    let greeting = null;
    try { greeting = lib.greetingOut($app.findRecordById("greetings", r.getString("greeting"))); } catch (_) {}
    return { id: r.id, status: r.getString("status"), reason: r.getString("reason"), created: r.getString("created"), greeting };
  });
  return e.json(200, { items, page: p.page, totalPages: p.totalPages, totalItems: p.totalItems });
});

routerAdd("POST", "/api/shirin/admin/reports/{id}", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  const admin = lib.requireAdmin(e);
  const action = String((e.requestInfo().body || {}).action || "");
  if (["hide", "block", "dismiss"].indexOf(action) < 0) return e.json(400, { message: "invalid_action" });
  let r;
  try { r = $app.findRecordById("reports", e.request.pathValue("id")); } catch (_) { return e.json(404, { message: "not found" }); }
  let g = null;
  try { g = $app.findRecordById("greetings", r.getString("greeting")); } catch (_) {}

  if (action === "hide" && g) { g.set("hidden", true); $app.save(g); }
  if (action === "block" && g) {
    const aid = g.getString("author");
    if (!aid) return e.json(400, { message: "no_author" });
    const u = $app.findRecordById("users", aid);
    if (u.id === admin.id || lib.isAdmin(u)) return e.json(400, { message: "cannot_block_admin" });
    u.set("blocked", true);
    u.refreshTokenKey();
    $app.save(u);
  }
  // Бір құттықтауға келген барлық жаңа шағымдар бірге жабылады
  const status = action === "dismiss" ? "dismissed" : "resolved";
  const same = g ? $app.findRecordsByFilter("reports", "greeting = {:g} && status = 'new'", "", 0, 0, { g: g.id }) : [];
  if (same.map((x) => x.id).indexOf(r.id) < 0) same.push(r);
  for (const x of same) { x.set("status", status); $app.save(x); }
  lib.log(admin, "report." + action, r.id, g ? g.id : "");
  return e.json(200, { ok: true });
});

routerAdd("GET", "/api/shirin/admin/log", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  lib.requireAdmin(e);
  const p = lib.paged("FROM admin_log t", {}, lib.pageArg(e.requestInfo().query));
  const items = lib.findByIds("admin_log", p.ids).map((l) => {
    let admin = null;
    try { const a = $app.findRecordById("users", l.getString("admin")); admin = { name: a.getString("name"), email: a.email() }; } catch (_) {}
    return { id: l.id, created: l.getString("created"), admin, action: l.getString("action"), target: l.getString("target"), note: l.getString("note") };
  });
  return e.json(200, { items, page: p.page, totalPages: p.totalPages, totalItems: p.totalItems });
});

routerAdd("GET", "/api/shirin/admin/settings", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  lib.requireAdmin(e);
  return e.json(200, lib.site());
});

routerAdd("POST", "/api/shirin/admin/settings", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  const admin = lib.requireAdmin(e);
  const body = e.requestInfo().body || {};
  const next = lib.setSite({ paused: body.paused === true });
  lib.log(admin, "settings.update", "site", next.paused ? "paused" : "open");
  return e.json(200, next);
});

/* ======================= Статусқа арналған суреттер ======================= */

/* Пайдаланушы дайын суретті жібереді (multipart: image, lang, design) */
routerAdd("POST", "/api/shirin/status", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  const u = e.auth;
  if (u.getBool("blocked")) return e.json(403, { message: "blocked" });
  if (!u.getString("consent_at")) return e.json(403, { message: "consent" });
  if (lib.site().paused) return e.json(403, { message: "paused" });

  const lang = String(e.request.formValue("lang") || "");
  const design = String(e.request.formValue("design") || "");
  if (["kk", "ru", "en"].indexOf(lang) < 0 || ["full", "frame"].indexOf(design) < 0) return e.json(400, { message: "invalid" });

  let files = [];
  try { files = e.findUploadedFiles("image"); } catch (_) {}
  if (!files || files.length !== 1) return e.json(400, { message: "no_image" });

  const today = $app.countRecords("status_images", $dbx.hashExp({ author: u.id }), $dbx.exp("created >= {:since}", { since: lib.nowMinus(864e5) }));
  if (today >= 50) return e.json(429, { message: "daily_limit" });

  const rec = new Record($app.findCollectionByNameOrId("status_images"));
  rec.set("author", u.id);
  rec.set("lang", lang);
  rec.set("design", design);
  rec.set("image", files[0]);
  try { $app.save(rec); }                 // PocketBase өзі тексереді: файл мазмұны шынымен JPEG, ≤ 3 МБ
  catch (err) { return e.json(400, { message: "invalid_image" }); }
  return e.json(201, { id: rec.id });
}, $apis.requireAuth("users"));

routerAdd("GET", "/api/shirin/admin/status", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  lib.requireAdmin(e);
  const q = e.requestInfo().query;
  const where = [], params = {};
  if (q.author && lib.ID_RE.test(q.author)) { where.push("t.author = {:author}"); params.author = q.author; }
  const p = lib.paged("FROM status_images t" + (where.length ? " WHERE " + where.join(" AND ") : ""), params, lib.pageArg(q));
  const items = lib.findByIds("status_images", p.ids).map((r) => {
    let author = null;
    try { const a = $app.findRecordById("users", r.getString("author")); author = { id: a.id, name: a.getString("name"), email: a.email(), blocked: a.getBool("blocked") }; } catch (_) {}
    return { id: r.id, created: r.getString("created"), lang: r.getString("lang"), design: r.getString("design"), author };
  });
  return e.json(200, { items, page: p.page, totalPages: p.totalPages, totalItems: p.totalItems });
});

/* Суретті тек әкімшіге беру (?thumb=1 — кішірейтілген нұсқа) */
routerAdd("GET", "/api/shirin/admin/status/{id}/image", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  lib.requireAdmin(e);
  let rec;
  try { rec = $app.findRecordById("status_images", e.request.pathValue("id")); } catch (_) { return e.json(404, { message: "not found" }); }
  const name = rec.getString("image");
  if (!name) return e.json(404, { message: "not found" });
  const base = rec.baseFilesPath();
  let key = base + "/" + name;
  const fsys = $app.newFilesystem();
  try {
    if (e.requestInfo().query.thumb === "1") {
      const tkey = base + "/thumbs_" + name + "/270x480_" + name;
      if (!fsys.exists(tkey)) fsys.createThumb(key, tkey, "270x480");
      key = tkey;
    }
    e.response.header().set("Cache-Control", "private, no-store");
    e.response.header().set("X-Robots-Tag", "noindex, nofollow");
    fsys.serve(e.response, e.request, key, "status.jpg");
  } finally {
    fsys.close();
  }
});

routerAdd("DELETE", "/api/shirin/admin/status/{id}", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  const admin = lib.requireAdmin(e);
  let rec;
  try { rec = $app.findRecordById("status_images", e.request.pathValue("id")); } catch (_) { return e.json(404, { message: "not found" }); }
  $app.delete(rec);
  lib.log(admin, "status.delete", rec.id, "");
  return e.json(200, { ok: true });
});


/* ======================= Шақырулар ======================= */

routerAdd("POST", "/api/shirin/invitations", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  const u = e.auth;
  const body = e.requestInfo().body || {};
  if (u.getBool("blocked")) return e.json(403, { message: "blocked" });
  if (!u.getString("consent_at")) return e.json(403, { message: "consent" });
  if (lib.site().paused) return e.json(403, { message: "paused" });
  if (String(body.website || "").trim() !== "") return e.json(201, { id: lib.fakeId() });
  const v = lib.validateInvite(body);
  if (!v.ok) return e.json(400, { message: "invalid", errors: v.errors });
  const today = $app.countRecords("invitations", $dbx.hashExp({ author: u.id }), $dbx.exp("created >= {:since}", { since: lib.nowMinus(864e5) }));
  if (today >= 30) return e.json(429, { message: "daily_limit" });
  const rec = new Record($app.findCollectionByNameOrId("invitations"));
  rec.set("author", u.id);
  for (const k of ["template", "host", "age", "date", "time", "place", "address", "gis", "dress", "message", "phone"]) rec.set(k, v.data[k]);
  rec.set("hidden", false);
  $app.save(rec);
  return e.json(201, { id: rec.id });
}, $apis.requireAuth("users"));

routerAdd("GET", "/api/shirin/invitations/{id}", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  const id = e.request.pathValue("id");
  if (!lib.ID_RE.test(id)) return e.json(404, { message: "not found" });
  let r;
  try { r = $app.findRecordById("invitations", id); } catch (_) { return e.json(404, { message: "not found" }); }
  if (r.getBool("hidden")) return e.json(404, { message: "not found" });
  try { if ($app.findRecordById("users", r.getString("author")).getBool("blocked")) return e.json(404, { message: "not found" }); }
  catch (_) { return e.json(404, { message: "not found" }); }
  e.response.header().set("Cache-Control", "private, no-store");
  e.response.header().set("X-Robots-Tag", "noindex, nofollow");
  return e.json(200, require(`${__hooks}/shirin.js`).inviteOut(r, false));
});

routerAdd("GET", "/api/shirin/my/invitations", (e) => {
  const items = $app.findRecordsByFilter("invitations", "author = {:a}", "-created", 500, 0, { a: e.auth.id }).map((r) => ({
    id: r.id, host: r.getString("host"), date: r.getString("date"), place: r.getString("place"), created: r.getString("created"), hidden: r.getBool("hidden"),
  }));
  return e.json(200, { items });
}, $apis.requireAuth("users"));

routerAdd("DELETE", "/api/shirin/my/invitations/{id}", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  const id = e.request.pathValue("id");
  if (!lib.ID_RE.test(id)) return e.json(404, { message: "not found" });
  let r;
  try { r = $app.findRecordById("invitations", id); } catch (_) { return e.json(404, { message: "not found" }); }
  if (r.getString("author") !== e.auth.id) return e.json(404, { message: "not found" });
  $app.delete(r);
  return e.noContent(204);
}, $apis.requireAuth("users"));

routerAdd("GET", "/api/shirin/admin/invitations", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  lib.requireAdmin(e);
  const q = e.requestInfo().query;
  const where = [], params = {};
  const text = String(q.q || "").trim().slice(0, 100);
  if (text) { params.q = lib.likeArg(text); where.push("(t.host LIKE {:q} ESCAPE '\\' OR t.place LIKE {:q} ESCAPE '\\' OR t.address LIKE {:q} ESCAPE '\\' OR u.email LIKE {:q} ESCAPE '\\')"); }
  const p = lib.paged("FROM invitations t LEFT JOIN users u ON u.id = t.author" + (where.length ? " WHERE " + where.join(" AND ") : ""), params, lib.pageArg(q));
  return e.json(200, { items: lib.findByIds("invitations", p.ids).map((r) => lib.inviteOut(r, true)), page: p.page, totalPages: p.totalPages, totalItems: p.totalItems });
});

routerAdd("POST", "/api/shirin/admin/invitations/{id}/{action}", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  const admin = lib.requireAdmin(e);
  const action = e.request.pathValue("action");
  if (action !== "hide" && action !== "unhide") return e.json(404, { message: "not found" });
  let r;
  try { r = $app.findRecordById("invitations", e.request.pathValue("id")); } catch (_) { return e.json(404, { message: "not found" }); }
  r.set("hidden", action === "hide");
  $app.save(r);
  lib.log(admin, "invitation." + action, r.id, r.getString("host"));
  return e.json(200, { ok: true });
});

routerAdd("DELETE", "/api/shirin/admin/invitations/{id}", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  const admin = lib.requireAdmin(e);
  let r;
  try { r = $app.findRecordById("invitations", e.request.pathValue("id")); } catch (_) { return e.json(404, { message: "not found" }); }
  const note = r.getString("host");
  $app.delete(r);
  lib.log(admin, "invitation.delete", r.id, note);
  return e.json(200, { ok: true });
});
