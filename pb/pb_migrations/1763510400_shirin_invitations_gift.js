/// <reference path="../pb_data/types.d.ts" />
/*
  SHIRIN — шақырулар және сыйлық белгісі.
  greetings.gift — әкімші «Сыйлық төленді» деп белгілейді (WhatsApp арқылы келісілген соң).
  invitations — туған күнге шақыру (қонақтың есімі сілтемеде, серверде сақталмайды).
*/
migrate((app) => {
  const greetings = app.findCollectionByNameOrId("greetings");
  if (!greetings.fields.getByName("gift")) greetings.fields.add(new BoolField({ name: "gift" }));
  app.save(greetings);

  const users = app.findCollectionByNameOrId("users");
  app.save(new Collection({
    type: "base", name: "invitations",
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: "author", type: "relation", required: true, collectionId: users.id, maxSelect: 1, cascadeDelete: true },
      { name: "template", type: "select", required: true, maxSelect: 1, values: ["classic"] },
      { name: "host", type: "text", required: true, max: 40 },
      { name: "age", type: "number", min: 0, max: 120, onlyInt: true },
      { name: "date", type: "text", required: true, max: 10, pattern: "^\\d{4}-\\d{2}-\\d{2}$" },
      { name: "time", type: "text", required: true, max: 5, pattern: "^\\d{2}:\\d{2}$" },
      { name: "place", type: "text", required: true, max: 80 },
      { name: "address", type: "text", max: 120 },
      { name: "gis", type: "text", max: 300 },
      { name: "dress", type: "text", max: 60 },
      { name: "message", type: "text", max: 300 },
      { name: "phone", type: "text", max: 11, pattern: "^(7\\d{10})?$" },
      { name: "hidden", type: "bool" },
      { name: "created", type: "autodate", onCreate: true, onUpdate: false },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE INDEX idx_invitations_author ON invitations (author, created)", "CREATE INDEX idx_invitations_created ON invitations (created)"],
  }));

  const s = app.settings();
  const rules = s.rateLimits.rules.filter((r) => r.label !== "POST /api/shirin/invitations");
  rules.unshift({ label: "POST /api/shirin/invitations", maxRequests: 8, duration: 60, audience: "" });
  s.rateLimits.rules = rules;
  app.save(s);
}, (app) => {
  try { app.delete(app.findCollectionByNameOrId("invitations")); } catch (_) {}
  const greetings = app.findCollectionByNameOrId("greetings");
  greetings.fields.removeByName("gift");
  app.save(greetings);
  const s = app.settings();
  s.rateLimits.rules = s.rateLimits.rules.filter((r) => r.label !== "POST /api/shirin/invitations");
  app.save(s);
});
