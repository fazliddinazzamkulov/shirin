/* Админка в браузере: доступ, обзор, модерация, пользователи, жалобы, журнал, пауза, телефон */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { PB, startMockGoogle } from "./helpers.mjs";
import { startSite } from "./devserver.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const PROFILES = {
  owner: { sub: "g-owner", name: "Owner", email: "owner@example.com", email_verified: true },
  aru:   { sub: "g-aru",   name: "Аружан", email: "aru@example.com",  email_verified: true },
  ben:   { sub: "g-ben",   name: "Бекзат", email: "ben@example.com",  email_verified: true },
};
const ENV = { GOOGLE_CLIENT_ID: "test-id", GOOGLE_CLIENT_SECRET: "test-secret", SHIRIN_ADMIN_EMAILS: "owner@example.com" };
let pb, google, site, browser, owner, aru, ben, gZarina, gReported, statusId, invId;

before(async () => {
  google = await startMockGoogle(PROFILES);
  pb = new PB(ENV);
  await pb.start();
  await pb.pointGoogleTo(google.base);
  owner = await pb.login("owner"); aru = await pb.login("aru"); ben = await pb.login("ben");
  const mk = (u, recipient) => pb.req("POST", "/api/shirin/greetings", { template: "peony", recipient, message: "Туған күніңмен!", sender: "" }, { token: u.token });
  gZarina = (await mk(aru, "Зарина")).data.id;
  gReported = (await mk(ben, "Шағымды")).data.id;
  await pb.req("POST", "/api/shirin/reports", { greeting: gReported, reason: "insult" });
  const fd = new FormData();
  fd.append("image", new Blob([readFileSync(new URL("./fixtures/status.jpg", import.meta.url))], { type: "image/jpeg" }), "s.jpg");
  fd.append("lang", "kk"); fd.append("design", "full");
  const up = await fetch(pb.url + "/api/shirin/status", { method: "POST", headers: { Authorization: ben.token, "X-Forwarded-For": pb.newIp() }, body: fd });
  statusId = (await up.json()).id;
  invId = (await pb.req("POST", "/api/shirin/invitations", { template: "classic", host: "Әлия", age: 30, date: "2027-05-20", time: "19:00", place: "«Нұр» кафесі", address: "Алматы", gis: "", dress: "", message: "Келіңіз!", phone: "" }, { token: aru.token })).data.id;
  site = await startSite({ pbUrl: pb.url, port: 8090 });
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); await site?.stop(); await pb?.destroy(); await google?.stop(); });

async function open({ as, width = 1280, height = 860 } = {}) {
  const c = await browser.newContext({ viewport: { width, height }, extraHTTPHeaders: { "x-test-ip": pb.newIp() } });
  const page = await c.newPage();
  const problems = [];
  page.on("pageerror", (e) => problems.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/fonts\.(googleapis|gstatic)|net::ERR_|status of 40[134]/.test(m.text())) problems.push(m.text()); });
  await page.goto(site.url + "/admin");
  if (as) {
    await page.waitForSelector("#adminLogin:not([hidden])");
    google.next = as;
    await page.click("#adminLogin .js-login");
    await page.waitForSelector("#app:not([hidden]), #adminDenied:not([hidden])");
  }
  return { c, page, problems };
}
const confirmOk = async (page) => { await page.waitForSelector("#confirmDlg[open]"); await page.click("#confirmOk"); };
const pub = async (id) => (await pb.req("GET", `/api/shirin/greetings/${id}`)).status;

test("admin: anonymous sees the sign-in screen", async () => {
  const { c, page } = await open();
  await page.waitForSelector("#adminLogin:not([hidden])");
  assert.equal(await page.locator("#app").isVisible(), false);
  await c.close();
});

test("admin: a signed-in non-admin sees «Бет табылмады», no admin UI", async () => {
  const { c, page } = await open({ as: "aru" });
  await page.waitForSelector("#adminDenied:not([hidden])");
  assert.match(await page.locator("#adminDenied").innerText(), /Бет табылмады/);
  assert.equal(await page.locator("#app").isVisible(), false);
  await c.close();
});

test("admin: overview shows totals from the server", async () => {
  const { c, page, problems } = await open({ as: "owner" });
  await page.waitForSelector("#app:not([hidden])");
  await page.waitForSelector('[data-kpi="greetings"] .kpi-v:not(:empty)');
  assert.equal((await page.locator('[data-kpi="greetings"] .kpi-v').innerText()).trim(), "2");
  assert.equal((await page.locator('[data-kpi="reports_new"] .kpi-v').innerText()).trim(), "1");
  assert.deepEqual(problems, []);
  await c.close();
});

test("admin: find a greeting, open it, hide and show it again", async () => {
  const { c, page, problems } = await open({ as: "owner" });
  await page.goto(site.url + "/admin#greetings");
  await page.fill("#gSearch", "Зарина");
  await page.press("#gSearch", "Enter");
  await page.waitForSelector(`[data-id="${gZarina}"]`);
  assert.equal(await page.locator("#gList [data-id]").count(), 1);
  await page.click(`[data-id="${gZarina}"] .js-open`);
  await page.waitForSelector("#gDlg[open] .gcard");
  await page.click("#gDlg .js-hide");
  await confirmOk(page);
  await page.waitForSelector("#gDlg .js-unhide:not([hidden])");
  assert.equal(await pub(gZarina), 404);
  await page.click("#gDlg .js-unhide");
  await page.waitForSelector("#gDlg .js-hide:not([hidden])");
  assert.equal(await pub(gZarina), 200);
  assert.deepEqual(problems, []);
  await c.close();
});

test("admin: mark a gift as paid from the greeting window", async () => {
  const { c, page, problems } = await open({ as: "owner" });
  await page.goto(site.url + "/admin#greetings");
  await page.fill("#gSearch", "Зарина");
  await page.press("#gSearch", "Enter");
  await page.click(`[data-id="${gZarina}"] .js-open`);
  await page.waitForSelector("#gDlg[open] .js-gift");
  assert.match(await page.locator("#gDlg .js-gift").innerText(), /Подарок оплачен/);
  await page.click("#gDlg .js-gift");
  await page.waitForFunction(() => /Снять/.test(document.querySelector("#gDlg .js-gift").textContent));
  assert.equal((await pb.req("GET", `/api/shirin/greetings/${gZarina}`)).data.gift, true);
  await page.click("#gDlg .js-gift");
  await page.waitForFunction(() => /Подарок оплачен/.test(document.querySelector("#gDlg .js-gift").textContent));
  assert.equal((await pb.req("GET", `/api/shirin/greetings/${gZarina}`)).data.gift, false);
  assert.deepEqual(problems, []);
  await c.close();
});

test("admin: block and unblock a user", async () => {
  const { c, page } = await open({ as: "owner" });
  await page.goto(site.url + "/admin#users");
  await page.fill("#uSearch", "aru@");
  await page.press("#uSearch", "Enter");
  await page.waitForSelector(`[data-id="${aru.id}"]`);
  await page.click(`[data-id="${aru.id}"] .js-block`);
  await confirmOk(page);
  await page.waitForSelector(`[data-id="${aru.id}"] .badge-blocked`);
  assert.equal((await pb.req("GET", "/api/shirin/me", undefined, { token: aru.token })).status, 401);
  await page.click(`[data-id="${aru.id}"] .js-unblock`);
  await page.waitForSelector(`[data-id="${aru.id}"] .js-block`);
  assert.equal(await page.locator(`[data-id="${owner.id}"] .js-block`).count(), 0);
  await c.close();
});

test("admin: dismiss a report; it moves to the handled tab", async () => {
  const { c, page } = await open({ as: "owner" });
  await page.goto(site.url + "/admin#reports");
  const row = page.locator("#rList [data-id]").filter({ hasText: "Шағымды" });
  await row.waitFor();
  assert.match(await row.innerText(), /Оскорбление/);
  await row.locator(".js-dismiss").click();
  await page.waitForSelector("#rEmpty:not([hidden])");
  await page.click('#rTabs [data-status="done"]');
  await page.waitForSelector("#rList [data-id]");
  assert.match(await page.locator("#rList").innerText(), /Отклонена/);
  assert.equal(await pub(gReported), 200);
  await c.close();
});

test("admin: log lists actions in Russian", async () => {
  const { c, page } = await open({ as: "owner" });
  await page.goto(site.url + "/admin#log");
  await page.waitForSelector("#lList [data-id]");
  const text = await page.locator("#lList").innerText();
  assert.match(text, /Скрыл поздравление/);
  assert.match(text, /Заблокировал пользователя/);
  await c.close();
});

test("admin: pause switch closes and reopens creation", async () => {
  const { c, page } = await open({ as: "owner" });
  await page.goto(site.url + "/admin#settings");
  await page.waitForSelector("#pauseToggle");
  await page.click("#pauseToggle");
  await confirmOk(page);
  await page.waitForFunction(() => document.querySelector("#pauseToggle").getAttribute("aria-checked") === "true");
  assert.equal((await pb.req("GET", "/api/shirin/site")).data.paused, true);
  await page.click("#pauseToggle");
  await page.waitForFunction(() => document.querySelector("#pauseToggle").getAttribute("aria-checked") === "false");
  assert.equal((await pb.req("GET", "/api/shirin/site")).data.paused, false);
  await c.close();
});

test("admin: status pictures — thumbnail loads with admin rights, open, delete", async () => {
  const { c, page, problems } = await open({ as: "owner" });
  await page.goto(site.url + "/admin#status");
  const card = page.locator(`#sGrid [data-id="${statusId}"]`);
  await card.waitFor();
  assert.match(await card.innerText(), /ben@example\.com/);
  await page.waitForFunction((id) => { const i = document.querySelector(`#sGrid [data-id="${id}"] img`); return i && i.complete && i.naturalWidth > 0; }, statusId);
  await card.locator(".js-open").click();
  await page.waitForFunction(() => { const i = document.querySelector("#sDlg[open] img"); return i && i.complete && i.naturalWidth > 0; });
  await page.click("#sDlg .js-delete");
  await confirmOk(page);
  await page.waitForSelector(`#sGrid [data-id="${statusId}"]`, { state: "detached" });
  assert.deepEqual(problems, []);
  await c.close();
});

test("admin: phone width — bottom tabs, no horizontal scroll, every section fits", async () => {
  const { c, page, problems } = await open({ as: "owner", width: 390, height: 844 });
  await page.waitForSelector("#app:not([hidden])");
  assert.equal(await page.locator(".adm-tabs").isVisible(), true);
  for (const sec of ["overview", "greetings", "users", "reports", "status", "log", "settings"]) {
    await page.goto(site.url + "/admin#" + sec);
    await page.waitForTimeout(300);
    const w = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(w <= 390, `${sec}: scrollWidth ${w}`);
  }
  assert.deepEqual(problems, []);
  await c.close();
});

test("admin: invitations — find, hide, show again, delete", async () => {
  const { c, page, problems } = await open({ as: "owner" });
  const pubI = async () => (await pb.req("GET", `/api/shirin/invitations/${invId}`)).status;
  await page.goto(site.url + "/admin#invites");
  await page.fill("#iSearch", "Нұр");
  await page.press("#iSearch", "Enter");
  await page.waitForSelector(`#iList [data-id="${invId}"]`);
  const row = page.locator(`#iList [data-id="${invId}"]`);
  assert.match(await row.innerText(), /Әлия[\s\S]*2027-05-20 19:00 · «Нұр» кафесі, Алматы[\s\S]*aru@example\.com/);
  assert.match(await row.locator("a").getAttribute("href"), new RegExp(`i\\.html\\?id=${invId}$`));
  await row.locator(".js-hide").click();
  await page.waitForSelector(`#iList [data-id="${invId}"] .badge-warn`);
  assert.equal(await pubI(), 404);
  await page.locator(`#iList [data-id="${invId}"] .js-hide`).click();
  await page.waitForFunction((id) => !document.querySelector(`#iList [data-id="${id}"] .badge-warn`), invId);
  assert.equal(await pubI(), 200);
  await page.locator(`#iList [data-id="${invId}"] .js-del`).click();
  await confirmOk(page);
  await page.waitForSelector("#iEmpty:not([hidden])");
  assert.equal(await pubI(), 404);
  await page.click('.adm-nav a[data-sec="log"]');
  await page.waitForFunction(() => /Удалил приглашение/.test(document.querySelector("#lList")?.innerText || ""));
  assert.deepEqual(problems, []);
  await c.close();
});

test("admin: removed from the server list → next action shows «Бет табылмады»", async () => {
  const { c, page } = await open({ as: "owner" });
  await page.waitForSelector("#app:not([hidden])");
  await pb.stop();
  await pb.start({ ...ENV, SHIRIN_ADMIN_EMAILS: "someone-else@example.com" });
  site.setPb(pb.url);
  await page.click('.adm-nav [href="#users"]');
  await page.waitForSelector("#adminDenied:not([hidden])");
  assert.equal(await page.locator("#app").isVisible(), false);
  await c.close();
});
