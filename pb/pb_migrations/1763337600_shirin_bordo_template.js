/// <reference path="../pb_data/types.d.ts" />
/* SHIRIN — жаңа «bordo» үлгісі (бордо пион, сторис түрінде) */
migrate((app) => {
  const c = app.findCollectionByNameOrId("greetings");
  const f = c.fields.getByName("template");
  if (f.values.indexOf("bordo") < 0) f.values = ["bordo"].concat(f.values);
  app.save(c);
}, (app) => {
  const c = app.findCollectionByNameOrId("greetings");
  const f = c.fields.getByName("template");
  f.values = f.values.filter((v) => v !== "bordo");
  app.save(c);
});
