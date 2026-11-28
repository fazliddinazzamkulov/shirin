/*
  Интеграционные тесты сервера Shirin.
  Запуск: PB_BIN=/path/to/pocketbase node --test tests/
*/
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { readFileSync as readFix } from "node:fs";
import { PB, startMockGoogle, sampleGreeting } from "./helpers.mjs";

const PROFILES = {
  owner:  { sub: "g-owner",  name: "Owner",  email: "Owner@Example.com",  email_verified: true },
  second: { sub: "g-second", name: "Second", email: "second@example.com", email_verified: true },
  alice:  { sub: "g-alice",  name: "Alice",  email: "alice@example.com",  email_verified: true },
  bob:    { sub: "g-bob",    name: "Bob",    email: "bob@example.com",    email_verified: true },
  carol:  { sub: "g-carol",  name: "Carol",  email: "carol@example.com",  email_verified: true },
  dave:   { sub: "g-dave",   name: "Dave",   email: "dave@example.com",   email_verified: true },
  erin:   { sub: "g-erin",   name: "Erin",   email: "erin@example.com",   email_verified: true },
  frank:  { sub: "g-frank",  name: "Frank",  email: "frank@example.com",  email_verified: true },
  frank2: { sub: "g-frank2", name: "Frank2", email: "frank2@example.com", email_verified: true },
  ghost:  { sub: "g-ghost",  name: "Ghost",  email: "ghost@example.com",  email_verified: false },
};
const ENV = {
  GOOGLE_CLIENT_ID: "test-id",
  GOOGLE_CLIENT_SECRET: "test-secret",
  SHIRIN_ADMIN_EMAILS: " OWNER@example.com , second@example.com ",
};

let pb, google, owner, alice, bob;

before(async () => {
  google = await startMockGoogle(PROFILES);
  pb = new PB(ENV);
  await pb.start();
  await pb.pointGoogleTo(google.base);
  owner = await pb.login("owner");
  alice = await pb.login("alice");
  bob = await pb.login("bob");
});

after(async () => {
  await pb?.destroy();
  await google?.stop();
});

const create = (u, over, ip) => pb.req("POST", "/api/shirin/greetings", sampleGreeting(over), { token: u && u.token, ip });

/* ---------------- Вход через Google ---------------- */

test("oauth: new google user is created verified, name mapped", async () => {
  const r = await pb.oauth("dave");
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.record.verified, true);
  assert.equal(r.data.record.name, "Dave");
  assert.equal(r.data.record.email, "dave@example.com");
});

test("oauth: createData is ignored", async () => {
  const r = await pb.oauth("erin", { createData: { email: "x@evil.com", blocked: false, consent_at: "2020-01-01 00:00:00.000Z", name: "Hacker" } });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.record.email, "erin@example.com");
  const u = await pb.su("GET", `/api/collections/users/records/${r.data.record.id}`);
  assert.equal(u.data.consent_at, "");
  assert.equal(u.data.name, "Erin");
});

test("oauth: unverified google email is rejected", async () => {
  const r = await pb.oauth("ghost");
  assert.equal(r.status, 400, JSON.stringify(r.data));
  const list = await pb.su("GET", `/api/collections/users/records?filter=${encodeURIComponent("name='Ghost'")}`);
  assert.equal(list.data.totalItems, 0);
});

test("oauth: blocked user cannot sign in", async () => {
  const carol = await pb.login("carol");
  const b = await pb.req("POST", `/api/shirin/admin/users/${carol.id}/block`, {}, { token: owner.token });
  assert.equal(b.status, 200, JSON.stringify(b.data));
  const r = await pb.oauth("carol");
  assert.equal(r.status, 403, JSON.stringify(r.data));
});

test("oauth: password sign-in is disabled", async () => {
  const r = await pb.req("POST", "/api/collections/users/auth-with-password", { identity: "alice@example.com", password: "whatever123" });
  assert.ok(r.status >= 400, String(r.status));
  const m = await pb.req("GET", "/api/collections/users/auth-methods");
  assert.equal(m.data.password.enabled, false);
  assert.equal(m.data.oauth2.enabled, true);
  assert.deepEqual(m.data.oauth2.providers.map((p) => p.name), ["google"]);
});

test("records api is closed", async () => {
  for (const c of ["greetings", "reports", "events", "admin_log", "settings_kv"]) {
    const r = await pb.req("GET", `/api/collections/${c}/records`, undefined, { token: alice.token });
    assert.ok([403, 404].includes(r.status) || (r.status === 200 && r.data.totalItems === 0), `${c}: ${r.status}`);
  }
  const mine = await pb.req("GET", "/api/collections/users/records", undefined, { token: alice.token });
  assert.equal(mine.status, 200);
  assert.deepEqual(mine.data.items.map((u) => u.id), [alice.id]);
  const c = await pb.req("POST", "/api/collections/users/records", { email: "new@example.com", password: "Passw0rd!x", passwordConfirm: "Passw0rd!x" });
  assert.ok([400, 403].includes(c.status), String(c.status));
  const u = await pb.req("PATCH", `/api/collections/users/records/${alice.id}`, { blocked: false, name: "x" }, { token: alice.token });
  assert.ok([403, 404].includes(u.status), String(u.status));
});

/* ---------------- Поздравления ---------------- */

test("greetings: anonymous create → 401", async () => {
  const r = await create(null);
  assert.equal(r.status, 401);
});

test("greetings: without consent → 403 consent", async () => {
  const u = await pb.login("frank", { consent: false });
  const me = await pb.req("GET", "/api/shirin/me", undefined, { token: u.token });
  assert.equal(me.data.consent, false);
  const r = await create(u);
  assert.equal(r.status, 403);
  assert.equal(r.data.message, "consent");
});

test("greetings: after consent → 201 and author set", async () => {
  const r = await create(alice);
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const g = await pb.su("GET", `/api/collections/greetings/records/${r.data.id}`);
  assert.equal(g.data.author, alice.id);
  const pub = await pb.req("GET", `/api/shirin/greetings/${r.data.id}`);
  assert.equal(pub.status, 200);
  assert.equal(pub.data.recipient, "Айгерім");
  assert.equal(pub.data.author, undefined);
});

test("greetings: the new «bordo» template is accepted and returned", async () => {
  const r = await create(alice, { template: "bordo" });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  assert.equal((await pb.req("GET", `/api/shirin/greetings/${r.data.id}`)).data.template, "bordo");
});

test("greetings: invalid input → 400", async () => {
  const r = await create(alice, { message: "смотри https://evil.com" });
  assert.equal(r.status, 400);
  assert.ok(r.data.errors.message);
});

test("greetings: blocked → 403 blocked", async () => {
  const u = await pb.login("dave");
  await pb.su("PATCH", `/api/collections/users/records/${u.id}`, { blocked: true });
  const r = await create(u);
  assert.ok([401, 403].includes(r.status), String(r.status));
  await pb.su("PATCH", `/api/collections/users/records/${u.id}`, { blocked: false });
});

test("greetings: paused → 403 paused", async () => {
  const s = await pb.req("POST", "/api/shirin/admin/settings", { paused: true }, { token: owner.token });
  assert.equal(s.status, 200, JSON.stringify(s.data));
  const site = await pb.req("GET", "/api/shirin/site");
  assert.equal(site.data.paused, true);
  const r = await create(bob);
  assert.equal(r.status, 403);
  assert.equal(r.data.message, "paused");
  await pb.req("POST", "/api/shirin/admin/settings", { paused: false }, { token: owner.token });
  assert.equal((await pb.req("GET", "/api/shirin/site")).data.paused, false);
});

test("greetings: 31st in a day → 429", async () => {
  const u = await pb.login("erin");
  for (let i = 0; i < 30; i++) {
    const r = await pb.su("POST", "/api/collections/greetings/records", { ...sampleGreeting(), author: u.id, hidden: false });
    assert.equal(r.status, 200, JSON.stringify(r.data));
  }
  const r = await create(u);
  assert.equal(r.status, 429);
  assert.equal(r.data.message, "daily_limit");
});

test("greetings: hidden or author-blocked → 404 on public GET", async () => {
  const a = await create(bob);
  const id = a.data.id;
  await pb.req("POST", `/api/shirin/admin/greetings/${id}/hide`, {}, { token: owner.token });
  assert.equal((await pb.req("GET", `/api/shirin/greetings/${id}`)).status, 404);
  await pb.req("POST", `/api/shirin/admin/greetings/${id}/unhide`, {}, { token: owner.token });
  assert.equal((await pb.req("GET", `/api/shirin/greetings/${id}`)).status, 200);
  await pb.su("PATCH", `/api/collections/users/records/${bob.id}`, { blocked: true });
  assert.equal((await pb.req("GET", `/api/shirin/greetings/${id}`)).status, 404);
  await pb.su("PATCH", `/api/collections/users/records/${bob.id}`, { blocked: false });
  assert.equal((await pb.req("GET", `/api/shirin/greetings/${id}`)).status, 200);
});

test("greetings: honeypot returns fake id and stores nothing", async () => {
  const r = await create(alice, { website: "spam.example" });
  assert.equal(r.status, 201);
  const g = await pb.su("GET", `/api/collections/greetings/records/${r.data.id}`);
  assert.equal(g.status, 404);
});

/* ---------------- Кабинет ---------------- */

test("my: list only own; delete other's → 404", async () => {
  const a = await create(alice, { recipient: "Мадина" });
  const b = await create(bob, { recipient: "Нұрлан" });
  const mine = await pb.req("GET", "/api/shirin/my/greetings", undefined, { token: alice.token });
  assert.equal(mine.status, 200);
  const ids = mine.data.items.map((x) => x.id);
  assert.ok(ids.includes(a.data.id));
  assert.ok(!ids.includes(b.data.id));
  assert.deepEqual(Object.keys(mine.data.items[0]).sort(), ["created", "hidden", "id", "recipient", "template"]);
  const del = await pb.req("DELETE", `/api/shirin/my/greetings/${b.data.id}`, undefined, { token: alice.token });
  assert.equal(del.status, 404);
  const ok = await pb.req("DELETE", `/api/shirin/my/greetings/${a.data.id}`, undefined, { token: alice.token });
  assert.equal(ok.status, 204);
  assert.equal((await pb.req("GET", `/api/shirin/greetings/${a.data.id}`)).status, 404);
});

test("me: returns profile and admin flag", async () => {
  const a = await pb.req("GET", "/api/shirin/me", undefined, { token: alice.token });
  assert.deepEqual(a.data, { id: alice.id, name: "Alice", email: "alice@example.com", consent: true, blocked: false, admin: false });
  const o = await pb.req("GET", "/api/shirin/me", undefined, { token: owner.token });
  assert.equal(o.data.admin, true);
  assert.equal((await pb.req("GET", "/api/shirin/me")).status, 401);
});

test("me: delete account removes greetings", async () => {
  const u = await pb.login("frank");
  const g = await create(u);
  assert.equal(g.status, 201);
  const d = await pb.req("DELETE", "/api/shirin/me", undefined, { token: u.token });
  assert.equal(d.status, 204);
  assert.equal((await pb.su("GET", `/api/collections/users/records/${u.id}`)).status, 404);
  assert.equal((await pb.su("GET", `/api/collections/greetings/records/${g.data.id}`)).status, 404);
});

/* ---------------- Жалобы ---------------- */

test("reports: reason is stored, invalid reason rejected", async () => {
  const g = await create(alice);
  const r = await pb.req("POST", "/api/shirin/reports", { greeting: g.data.id, reason: "spam" });
  assert.equal(r.status, 201);
  const bad = await pb.req("POST", "/api/shirin/reports", { greeting: g.data.id, reason: "<script>" });
  assert.equal(bad.status, 400);
  const list = await pb.req("GET", "/api/shirin/admin/reports?status=new", undefined, { token: owner.token });
  const item = list.data.items.find((x) => x.greeting && x.greeting.id === g.data.id);
  assert.equal(item.reason, "spam");
  assert.equal(item.status, "new");
});

test("reports: rate limited per IP", async () => {
  const g = await create(alice);
  const ip = pb.newIp();
  let last;
  for (let i = 0; i < 6; i++) last = await pb.req("POST", "/api/shirin/reports", { greeting: g.data.id }, { ip });
  assert.equal(last.status, 429);
});

/* ---------------- Админка ---------------- */

async function adminRoutes() {
  const g = await create(alice);
  const id = g.data.id;
  return [
    ["GET", "/api/shirin/admin/overview"],
    ["GET", "/api/shirin/admin/greetings"],
    ["GET", `/api/shirin/admin/greetings/${id}`],
    ["POST", `/api/shirin/admin/greetings/${id}/hide`],
    ["POST", `/api/shirin/admin/greetings/${id}/unhide`],
    ["DELETE", `/api/shirin/admin/greetings/${id}`],
    ["GET", "/api/shirin/admin/users"],
    ["POST", `/api/shirin/admin/users/${bob.id}/block`],
    ["POST", `/api/shirin/admin/users/${bob.id}/unblock`],
    ["GET", "/api/shirin/admin/reports"],
    ["POST", "/api/shirin/admin/reports/abcdefghij12345", { action: "dismiss" }],
    ["GET", "/api/shirin/admin/log"],
    ["GET", "/api/shirin/admin/settings"],
    ["POST", "/api/shirin/admin/settings", { paused: true }],
  ];
}

test("admin: non-admin gets 404 on every admin route", async () => {
  const routes = await adminRoutes();
  for (const [m, p, body] of routes) {
    for (const token of [undefined, alice.token, "Bearer garbage"]) {
      const r = await pb.req(m, p, body ?? (m === "GET" || m === "DELETE" ? undefined : {}), { token });
      assert.equal(r.status, 404, `${m} ${p} token=${token ? "yes" : "no"} → ${r.status}`);
    }
  }
  assert.equal((await pb.req("GET", "/api/shirin/site")).data.paused, false);
});

test("admin: email match is case-insensitive", async () => {
  const r = await pb.req("GET", "/api/shirin/admin/overview?days=7", undefined, { token: owner.token });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.days, 7);
  assert.equal(typeof r.data.totals.users, "number");
  assert.equal(typeof r.data.totals.reports_new, "number");
});

test("admin: hide/unhide/delete greeting writes admin_log", async () => {
  const g = await create(alice, { recipient: "Журнал" });
  const id = g.data.id;
  for (const [m, p] of [["POST", "hide"], ["POST", "unhide"]]) {
    const r = await pb.req(m, `/api/shirin/admin/greetings/${id}/${p}`, {}, { token: owner.token });
    assert.equal(r.status, 200);
  }
  const d = await pb.req("DELETE", `/api/shirin/admin/greetings/${id}`, undefined, { token: owner.token });
  assert.equal(d.status, 200);
  const log = await pb.req("GET", "/api/shirin/admin/log", undefined, { token: owner.token });
  const actions = log.data.items.filter((x) => x.target === id).map((x) => x.action);
  assert.deepEqual(actions.sort(), ["greeting.delete", "greeting.hide", "greeting.unhide"]);
  assert.equal(log.data.items[0].admin.email.toLowerCase(), "owner@example.com");
});

test("admin: greeting detail includes author and reports count", async () => {
  const g = await create(bob, { recipient: "Детали" });
  await pb.req("POST", "/api/shirin/reports", { greeting: g.data.id, reason: "insult" });
  const r = await pb.req("GET", `/api/shirin/admin/greetings/${g.data.id}`, undefined, { token: owner.token });
  assert.equal(r.status, 200);
  assert.equal(r.data.recipient, "Детали");
  assert.equal(r.data.author.email, "bob@example.com");
  assert.equal(r.data.reports, 1);
});

test("admin: block user invalidates their token", async () => {
  const u = await pb.login("dave");
  assert.equal((await pb.req("GET", "/api/shirin/me", undefined, { token: u.token })).status, 200);
  const b = await pb.req("POST", `/api/shirin/admin/users/${u.id}/block`, {}, { token: owner.token });
  assert.equal(b.status, 200);
  assert.equal((await pb.req("GET", "/api/shirin/me", undefined, { token: u.token })).status, 401);
  const users = await pb.req("GET", `/api/shirin/admin/users?q=dave`, undefined, { token: owner.token });
  assert.equal(users.data.items[0].blocked, true);
  await pb.req("POST", `/api/shirin/admin/users/${u.id}/unblock`, {}, { token: owner.token });
  assert.equal((await pb.oauth("dave")).status, 200);
});

test("admin: cannot block self or another admin", async () => {
  const second = await pb.login("second");
  const a = await pb.req("POST", `/api/shirin/admin/users/${owner.id}/block`, {}, { token: owner.token });
  assert.equal(a.status, 400);
  const b = await pb.req("POST", `/api/shirin/admin/users/${second.id}/block`, {}, { token: owner.token });
  assert.equal(b.status, 400);
});

test("admin: report action hide|block|dismiss updates status", async () => {
  const u = await pb.login("erin");
  await pb.su("PATCH", `/api/collections/users/records/${u.id}`, { blocked: false });
  const g1 = await pb.su("POST", "/api/collections/greetings/records", { ...sampleGreeting(), author: bob.id });
  const g2 = await pb.su("POST", "/api/collections/greetings/records", { ...sampleGreeting(), author: u.id });
  const g3 = await pb.su("POST", "/api/collections/greetings/records", { ...sampleGreeting(), author: alice.id });
  const rep = async (g) => { await pb.req("POST", "/api/shirin/reports", { greeting: g.data.id }, { ip: pb.newIp() });
    const l = await pb.req("GET", "/api/shirin/admin/reports?status=new", undefined, { token: owner.token });
    return l.data.items.find((x) => x.greeting.id === g.data.id).id; };
  const r1 = await rep(g1), r2 = await rep(g2), r3 = await rep(g3);

  assert.equal((await pb.req("POST", `/api/shirin/admin/reports/${r1}`, { action: "hide" }, { token: owner.token })).status, 200);
  assert.equal((await pb.req("GET", `/api/shirin/greetings/${g1.data.id}`)).status, 404);

  assert.equal((await pb.req("POST", `/api/shirin/admin/reports/${r2}`, { action: "block" }, { token: owner.token })).status, 200);
  assert.equal((await pb.su("GET", `/api/collections/users/records/${u.id}`)).data.blocked, true);

  assert.equal((await pb.req("POST", `/api/shirin/admin/reports/${r3}`, { action: "dismiss" }, { token: owner.token })).status, 200);
  assert.equal((await pb.req("GET", `/api/shirin/greetings/${g3.data.id}`)).status, 200);

  const done = await pb.req("GET", "/api/shirin/admin/reports?status=done", undefined, { token: owner.token });
  const st = Object.fromEntries(done.data.items.map((x) => [x.id, x.status]));
  assert.equal(st[r1], "resolved");
  assert.equal(st[r2], "resolved");
  assert.equal(st[r3], "dismissed");
  const bad = await pb.req("POST", `/api/shirin/admin/reports/${r3}`, { action: "explode" }, { token: owner.token });
  assert.equal(bad.status, 400);
});

test("admin: search greetings by text and author email", async () => {
  await create(alice, { recipient: "Уникальная Зарина" });
  const byText = await pb.req("GET", `/api/shirin/admin/greetings?q=${encodeURIComponent("Зарина")}`, undefined, { token: owner.token });
  assert.equal(byText.status, 200);
  assert.ok(byText.data.items.length >= 1);
  assert.ok(byText.data.items.every((x) => /Зарина/.test(x.recipient + x.message + x.sender)));
  const byEmail = await pb.req("GET", `/api/shirin/admin/greetings?q=alice@example.com`, undefined, { token: owner.token });
  assert.ok(byEmail.data.items.length >= 1);
  assert.ok(byEmail.data.items.every((x) => x.author && x.author.email === "alice@example.com"));
  const inj = await pb.req("GET", `/api/shirin/admin/greetings?q=${encodeURIComponent("' OR 1=1 --")}`, undefined, { token: owner.token });
  assert.equal(inj.status, 200);
  assert.equal(inj.data.items.length, 0);
  const hidden = await pb.req("GET", `/api/shirin/admin/greetings?filter=hidden`, undefined, { token: owner.token });
  assert.ok(hidden.data.items.every((x) => x.hidden === true));
  assert.equal(hidden.data.page, 1);
  assert.equal(typeof hidden.data.totalPages, "number");
});

test("admin: settings paused toggles /site", async () => {
  const g = await pb.req("GET", "/api/shirin/admin/settings", undefined, { token: owner.token });
  assert.deepEqual(g.data, { paused: false });
  await pb.req("POST", "/api/shirin/admin/settings", { paused: true }, { token: owner.token });
  assert.equal((await pb.req("GET", "/api/shirin/site")).data.paused, true);
  await pb.req("POST", "/api/shirin/admin/settings", { paused: false }, { token: owner.token });
  assert.equal((await pb.req("GET", "/api/shirin/site")).data.paused, false);
});

test("me: an admin with log entries can delete their account; log keeps the entry", async () => {
  const second = await pb.login("second");
  const g = await create(alice, { recipient: "Журнал2" });
  await pb.req("POST", `/api/shirin/admin/greetings/${g.data.id}/hide`, {}, { token: second.token });
  const d = await pb.req("DELETE", "/api/shirin/me", undefined, { token: second.token });
  assert.equal(d.status, 204, JSON.stringify(d.data));
  const log = await pb.req("GET", "/api/shirin/admin/log", undefined, { token: owner.token });
  const entry = log.data.items.find((x) => x.target === g.data.id && x.action === "greeting.hide");
  assert.ok(entry);
  assert.equal(entry.admin, null);
});

/* ---------------- Шаблоны, подарок ---------------- */

test("templates: only bordo, peony and botanical are accepted now", async () => {
  for (const t of ["bordo", "peony", "botanical"]) assert.equal((await create(alice, { template: t })).status, 201, t);
  for (const t of ["golden", "landscape", "burgundy", "champagne"]) assert.equal((await create(alice, { template: t })).status, 400, t);
});

test("gift: admin marks a greeting as paid; the public greeting says gift:true; logged; non-admin 404", async () => {
  const g = await create(bob, { recipient: "Сыйлық" });
  assert.equal((await pb.req("GET", `/api/shirin/greetings/${g.data.id}`)).data.gift, false);
  assert.equal((await pb.req("POST", `/api/shirin/admin/greetings/${g.data.id}/gift`, { on: true }, { token: alice.token })).status, 404);
  const on = await pb.req("POST", `/api/shirin/admin/greetings/${g.data.id}/gift`, { on: true }, { token: owner.token });
  assert.equal(on.status, 200);
  assert.equal((await pb.req("GET", `/api/shirin/greetings/${g.data.id}`)).data.gift, true);
  assert.equal((await pb.req("GET", `/api/shirin/admin/greetings/${g.data.id}`, undefined, { token: owner.token })).data.gift, true);
  await pb.req("POST", `/api/shirin/admin/greetings/${g.data.id}/gift`, { on: false }, { token: owner.token });
  assert.equal((await pb.req("GET", `/api/shirin/greetings/${g.data.id}`)).data.gift, false);
  const log = await pb.req("GET", "/api/shirin/admin/log", undefined, { token: owner.token });
  assert.ok(log.data.items.some((x) => x.action === "greeting.gift" && x.target === g.data.id));
});

/* ---------------- Приглашения ---------------- */

const invite = (over = {}) => ({ template: "classic", host: "Мадина", age: 25, date: "2026-12-19", time: "18:00", place: "«Алтын Сарай» мейрамханасы",
  address: "Шымкент, Тәуке хан даңғылы, 25", gis: "https://2gis.kz/shymkent/firm/70000001012345678", dress: "Ақ және бордо", message: "Сізді туған күніме арналған кешке шақырамын", phone: "+7 (775) 901-81-00", website: "", ...over });
const createInvite = (u, over) => pb.req("POST", "/api/shirin/invitations", invite(over), { token: u && u.token });

test("invitations: sign-in and consent required", async () => {
  assert.equal((await createInvite(null)).status, 401);
  const u = await pb.login("frank2", { consent: false }).catch(() => null);
  if (u) assert.equal((await createInvite(u)).status, 403);
});

test("invitations: created and opened publicly; phone normalised; author not exposed", async () => {
  const r = await createInvite(alice);
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const g = await pb.req("GET", `/api/shirin/invitations/${r.data.id}`);
  assert.equal(g.status, 200);
  assert.equal(g.data.host, "Мадина");
  assert.equal(g.data.date, "2026-12-19");
  assert.equal(g.data.time, "18:00");
  assert.equal(g.data.age, 25);
  assert.equal(g.data.phone, "77759018100");
  assert.equal(g.data.gis, "https://2gis.kz/shymkent/firm/70000001012345678");
  assert.equal(g.data.author, undefined);
});

test("invitations: validation — dates, times, 2GIS-only map links, phone, links in text", async () => {
  const bad = [
    { date: "19.12.2026" }, { date: "2026-02-30" }, { time: "25:00" }, { host: "" }, { place: "" },
    { gis: "https://evil.com/x" }, { gis: "http://2gis.kz/x" }, { gis: "https://2gis.kz.evil.com/x" }, { gis: "javascript:alert(1)" },
    { phone: "12345" }, { age: 300 }, { message: "кіріңіз www.spam.kz" }, { template: "golden" },
  ];
  for (const b of bad) assert.equal((await createInvite(alice, b)).status, 400, JSON.stringify(b));
  for (const ok of [{ gis: "" }, { gis: "https://go.2gis.com/abc123" }, { phone: "" }, { age: 0 }, { dress: "" }, { address: "" }]) {
    assert.equal((await createInvite(alice, ok)).status, 201, JSON.stringify(ok));
  }
});

test("invitations: my list, delete own only; admin hides and deletes", async () => {
  const a = await createInvite(alice, { host: "Әлия" });
  const b = await createInvite(bob, { host: "Бекзат" });
  const mine = await pb.req("GET", "/api/shirin/my/invitations", undefined, { token: alice.token });
  assert.ok(mine.data.items.some((x) => x.id === a.data.id));
  assert.ok(!mine.data.items.some((x) => x.id === b.data.id));
  assert.equal((await pb.req("DELETE", `/api/shirin/my/invitations/${b.data.id}`, undefined, { token: alice.token })).status, 404);
  assert.equal((await pb.req("GET", "/api/shirin/admin/invitations", undefined, { token: alice.token })).status, 404);
  const list = await pb.req("GET", "/api/shirin/admin/invitations", undefined, { token: owner.token });
  const item = list.data.items.find((x) => x.id === b.data.id);
  assert.equal(item.author.email, "bob@example.com");
  assert.equal((await pb.req("POST", `/api/shirin/admin/invitations/${b.data.id}/hide`, {}, { token: owner.token })).status, 200);
  assert.equal((await pb.req("GET", `/api/shirin/invitations/${b.data.id}`)).status, 404);
  assert.equal((await pb.req("DELETE", `/api/shirin/admin/invitations/${b.data.id}`, undefined, { token: owner.token })).status, 200);
  assert.equal((await pb.req("DELETE", `/api/shirin/my/invitations/${a.data.id}`, undefined, { token: alice.token })).status, 204);
  assert.equal((await pb.req("GET", `/api/shirin/invitations/${a.data.id}`)).status, 404);
});

/* ---------------- Картинки для статуса ---------------- */
const FIX = new URL("./fixtures/", import.meta.url);
async function upload(token, file = "status.jpg", type = "image/jpeg", fields = { lang: "kk", design: "full" }) {
  const fd = new FormData();
  fd.append("image", new Blob([readFix(new URL(file, FIX))], { type }), "status.jpg");
  for (const k in fields) fd.append(k, fields[k]);
  const r = await fetch(pb.url + "/api/shirin/status", { method: "POST", headers: token ? { Authorization: token, "X-Forwarded-For": pb.newIp() } : { "X-Forwarded-For": pb.newIp() }, body: fd });
  let data = null; try { data = await r.json(); } catch (_) {}
  return { status: r.status, data };
}

test("status: anonymous upload → 401, without consent → 403", async () => {
  assert.equal((await upload(null)).status, 401);
  const u = await pb.login("frank2", { consent: false }).catch(() => null);
  if (u) assert.equal((await upload(u.token)).status, 403);
});

test("status: signed-in user uploads a JPEG; admin sees it with author; image and thumb served only to admin", async () => {
  const r = await upload(bob.token, "status.jpg", "image/jpeg", { lang: "ru", design: "frame" });
  assert.equal(r.status, 201, JSON.stringify(r.data));
  const list = await pb.req("GET", "/api/shirin/admin/status", undefined, { token: owner.token });
  assert.equal(list.status, 200);
  const item = list.data.items.find((x) => x.id === r.data.id);
  assert.equal(item.author.email, "bob@example.com");
  assert.equal(item.lang, "ru");
  assert.equal(item.design, "frame");
  for (const q of ["", "?thumb=1"]) {
    const img = await fetch(`${pb.url}/api/shirin/admin/status/${r.data.id}/image${q}`, { headers: { Authorization: owner.token, "X-Forwarded-For": pb.newIp() } });
    assert.equal(img.status, 200, q);
    assert.match(img.headers.get("content-type"), /image\/jpeg/);
    const buf = Buffer.from(await img.arrayBuffer());
    assert.equal(buf[0], 0xff); assert.equal(buf[1], 0xd8);
    const no = await fetch(`${pb.url}/api/shirin/admin/status/${r.data.id}/image${q}`, { headers: { Authorization: bob.token, "X-Forwarded-For": pb.newIp() } });
    assert.equal(no.status, 404, "author is not admin");
  }
  assert.equal((await pb.req("GET", "/api/collections/status_images/records", undefined, { token: bob.token })).status, 403);
});

test("status: non-JPEG, wrong fields and missing file are rejected", async () => {
  assert.equal((await upload(bob.token, "status.png", "image/jpeg")).status, 400, "PNG bytes named as JPEG");
  assert.equal((await upload(bob.token, "status.jpg", "image/jpeg", { lang: "xx", design: "full" })).status, 400);
  const fd = new FormData(); fd.append("lang", "kk"); fd.append("design", "full");
  const r = await fetch(pb.url + "/api/shirin/status", { method: "POST", headers: { Authorization: bob.token, "X-Forwarded-For": pb.newIp() }, body: fd });
  assert.equal(r.status, 400);
});

test("status: admin deletes a picture; it is logged", async () => {
  const r = await upload(bob.token);
  const d = await pb.req("DELETE", `/api/shirin/admin/status/${r.data.id}`, undefined, { token: owner.token });
  assert.equal(d.status, 200);
  const img = await fetch(`${pb.url}/api/shirin/admin/status/${r.data.id}/image`, { headers: { Authorization: owner.token, "X-Forwarded-For": pb.newIp() } });
  assert.equal(img.status, 404);
  const log = await pb.req("GET", "/api/shirin/admin/log", undefined, { token: owner.token });
  assert.ok(log.data.items.some((x) => x.action === "status.delete" && x.target === r.data.id));
});

test("status: pictures older than SHIRIN_STATUS_DAYS are deleted automatically", async () => {
  const r = await upload(bob.token);
  assert.equal(r.status, 201);
  assert.equal((await pb.su("GET", `/api/collections/status_images/records/${r.data.id}`)).status, 200);
  await pb.stop();
  await pb.start({ ...ENV, SHIRIN_STATUS_DAYS: "0" });      // очистка выполняется и при запуске, и раз в сутки
  await pb.pointGoogleTo(google.base);
  assert.equal((await pb.su("GET", `/api/collections/status_images/records/${r.data.id}`)).status, 404);
  const g = await create(alice, { recipient: "Қалады" });
  assert.equal(g.status, 201, "greetings are not touched");
});

/* Последним: перезапуск с другим списком админов */
test("admin: removed from allowlist → 404", async () => {
  await pb.stop();
  await pb.start({ ...ENV, SHIRIN_ADMIN_EMAILS: "second@example.com" });
  await pb.pointGoogleTo(google.base);
  const r = await pb.req("GET", "/api/shirin/admin/overview", undefined, { token: owner.token });
  assert.equal(r.status, 404);
  const me = await pb.req("GET", "/api/shirin/me", undefined, { token: owner.token });
  assert.equal(me.data.admin, false);
});
