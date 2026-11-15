/// <reference path="../pb_data/types.d.ts" />
/*
  SHIRIN — сервер маршруттары (PocketBase JSVM).
    POST /api/shirin/greetings       құттықтау жасау → { id }
    GET  /api/shirin/greetings/{id}  құттықтауды алу
    POST /api/shirin/events          аналитика оқиғасы (аты-жөн мен мәтін қабылданбайды)
    POST /api/shirin/reports         шағым
    GET  /api/shirin/stats?days=30   тек әкімшіге: конверсиялар
  Ескерту: JSVM-де әр маршрут бөлек ортада орындалады, сондықтан көмекші функциялар
  require() арқылы бөлек модульден алынады.
*/

routerAdd("POST", "/api/shirin/greetings", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  const body = e.requestInfo().body || {};

  // Тұзақ өрісі: адам оны көрмейді, бот толтырады
  if (String(body.website || "").trim() !== "") {
    return e.json(201, { id: lib.fakeId() });
  }

  const v = lib.validate(body);
  if (!v.ok) return e.json(400, { message: "invalid", errors: v.errors });

  const rec = new Record($app.findCollectionByNameOrId("greetings"));
  rec.set("template", v.data.template);
  rec.set("recipient", v.data.recipient);
  rec.set("message", v.data.message);
  rec.set("sender", v.data.sender);
  rec.set("hidden", false);
  $app.save(rec);

  return e.json(201, { id: rec.id });
});

routerAdd("GET", "/api/shirin/greetings/{id}", (e) => {
  const id = e.request.pathValue("id");
  if (!/^[a-z0-9]{10,24}$/.test(id)) return e.json(404, { message: "not found" });
  let rec;
  try { rec = $app.findRecordById("greetings", id); } catch (_) { return e.json(404, { message: "not found" }); }
  if (rec.getBool("hidden")) return e.json(404, { message: "not found" });

  e.response.header().set("Cache-Control", "private, no-store");
  e.response.header().set("X-Robots-Tag", "noindex, nofollow");
  return e.json(200, {
    template: rec.getString("template"),
    recipient: rec.getString("recipient"),
    message: rec.getString("message"),
    sender: rec.getString("sender"),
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
  const id = String((e.requestInfo().body || {}).greeting || "");
  if (!/^[a-z0-9]{10,24}$/.test(id)) return e.json(400, { message: "invalid" });
  try { $app.findRecordById("greetings", id); } catch (_) { return e.json(404, { message: "not found" }); }
  const rec = new Record($app.findCollectionByNameOrId("reports"));
  rec.set("greeting", id);
  rec.set("status", "new");
  $app.save(rec);
  return e.json(201, { ok: true });
});

routerAdd("GET", "/api/shirin/stats", (e) => {
  const lib = require(`${__hooks}/shirin.js`);
  const days = Math.max(1, Math.min(365, parseInt(e.requestInfo().query.days || "30", 10) || 30));
  return e.json(200, lib.stats(days));
}, $apis.requireSuperuserAuth());
