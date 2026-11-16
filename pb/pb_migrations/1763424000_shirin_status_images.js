/// <reference path="../pb_data/types.d.ts" />
/*
  SHIRIN — статусқа арналған суреттер (status.html).
  Дайын сурет (JPEG, ≤ 3 МБ) серверде сақталады, тек әкімші көреді.
  Файлдар жабық (protected), барлық API ережелері null: қолжетімділік тек /api/shirin/* маршруттары арқылы.
*/
migrate((app) => {
  const users = app.findCollectionByNameOrId("users");
  app.save(new Collection({
    type: "base", name: "status_images",
    listRule: null, viewRule: null, createRule: null, updateRule: null, deleteRule: null,
    fields: [
      { name: "author", type: "relation", required: true, collectionId: users.id, maxSelect: 1, cascadeDelete: true },
      { name: "image", type: "file", required: true, maxSelect: 1, maxSize: 3 * 1024 * 1024, mimeTypes: ["image/jpeg"], protected: true, thumbs: ["270x480"] },
      { name: "lang", type: "select", required: true, maxSelect: 1, values: ["kk", "ru", "en"] },
      { name: "design", type: "select", required: true, maxSelect: 1, values: ["full", "frame"] },
      { name: "created", type: "autodate", onCreate: true, onUpdate: false },
      { name: "updated", type: "autodate", onCreate: true, onUpdate: true },
    ],
    indexes: ["CREATE INDEX idx_status_author ON status_images (author, created)", "CREATE INDEX idx_status_created ON status_images (created)"],
  }));

  const s = app.settings();
  const rules = s.rateLimits.rules.filter((r) => r.label !== "POST /api/shirin/status");
  rules.unshift({ label: "POST /api/shirin/status", maxRequests: 10, duration: 60, audience: "" });
  s.rateLimits.rules = rules;
  app.save(s);
}, (app) => {
  try { app.delete(app.findCollectionByNameOrId("status_images")); } catch (_) {}
  const s = app.settings();
  s.rateLimits.rules = s.rateLimits.rules.filter((r) => r.label !== "POST /api/shirin/status");
  app.save(s);
});
