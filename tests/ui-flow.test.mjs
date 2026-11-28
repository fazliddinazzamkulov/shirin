/*
  Полный путь клиента в браузере: PocketBase + сайт с заголовками Caddy (порт 8090 → режим сервера)
  + имитация Google. Вход проходит по-настоящему: редирект → Google → auth.html → токен.
*/
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { PB, startMockGoogle } from "./helpers.mjs";
import { startSite } from "./devserver.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
const PROFILES = {
  owner: { sub: "g-owner", name: "Owner", email: "owner@example.com", email_verified: true },
  aru:   { sub: "g-aru",   name: "Аружан", email: "aru@example.com",  email_verified: true },
  ben:   { sub: "g-ben",   name: "Бекзат", email: "ben@example.com",  email_verified: true },
  cem:   { sub: "g-cem",   name: "Жәмила", email: "cem@example.com",  email_verified: true },
  dan:   { sub: "g-dan",   name: "Дана",   email: "dan@example.com",  email_verified: true },
};
const IG_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 300.0.0.0";

let pb, google, site, browser, owner;

before(async () => {
  google = await startMockGoogle(PROFILES);
  pb = new PB({ GOOGLE_CLIENT_ID: "test-id", GOOGLE_CLIENT_SECRET: "test-secret", SHIRIN_ADMIN_EMAILS: "owner@example.com" });
  await pb.start();
  await pb.pointGoogleTo(google.base);
  owner = await pb.login("owner");
  site = await startSite({ pbUrl: pb.url, port: 8090 });
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); await site?.stop(); await pb?.destroy(); await google?.stop(); });

async function ctx(opts = {}) {
  const c = await browser.newContext({ viewport: { width: 390, height: 844 }, extraHTTPHeaders: { "x-test-ip": pb.newIp() }, ...opts });
  const page = await c.newPage();
  const problems = [];
  page.on("pageerror", (e) => problems.push("pageerror: " + e.message));
  page.on("console", (m) => { if (m.type() === "error" && !/fonts\.(googleapis|gstatic)|net::ERR_|status of 40[134]/.test(m.text())) problems.push(m.text()); });
  page.on("dialog", (d) => d.accept());
  return { c, page, problems };
}
const visible = (page, sel) => page.locator(sel).isVisible();

async function signIn(page, profile) {
  google.next = profile;
  await page.click("#gateLogin .js-login");
  await page.waitForURL(/create\.html|my\.html|\/$/, { timeout: 10000 });
}

test("create: anonymous can edit and preview, sees Google sign-in instead of the submit button", async () => {
  const { c, page, problems } = await ctx();
  await page.goto(site.url + "/create.html");
  await page.waitForSelector("#gateLogin:not([hidden])");
  assert.equal(await visible(page, "#submit"), false);
  assert.equal(await visible(page, "#recipient"), true);
  assert.deepEqual(problems, []);
  await c.close();
});

test("create: inside Instagram shows the open-in-browser hint instead of Google", async () => {
  const { c, page } = await ctx({ userAgent: IG_UA });
  await page.goto(site.url + "/create.html");
  await page.waitForSelector("#gateInApp:not([hidden])");
  assert.equal(await visible(page, "#gateLogin"), false);
  await c.close();
});

test("create: draft survives Google sign-in; consent; create; my page lists it; delete", async () => {
  const { c, page, problems } = await ctx();
  await page.goto(site.url + "/create.html?t=golden");
  await page.fill("#recipient", "Мадина");
  await signIn(page, "aru");
  await page.waitForSelector("#gateConsent:not([hidden])");
  assert.equal(await page.inputValue("#recipient"), "Мадина");
  await page.click("#consentBtn");
  await page.waitForSelector("#submit:not([hidden])");
  assert.match(await page.locator("#whoami").innerText(), /Аружан/);
  await page.click("#submit");
  await page.waitForSelector("#done:not([hidden])");
  const url = await page.inputValue("#shareUrl");
  assert.match(url, /g\.html\?id=[a-z0-9]{15}$/);

  await page.goto(site.url + "/my.html");
  await page.waitForSelector(".mg-item");
  assert.equal(await page.locator(".mg-item").count(), 1);
  assert.match(await page.locator(".mg-item").first().innerText(), /Мадина/);
  await page.click(".mg-item .js-del");
  await page.waitForSelector("#myEmpty:not([hidden])");
  assert.deepEqual(problems, []);
  await c.close();
});

test("index: «Кабинет» link appears after sign-in", async () => {
  const { c, page } = await ctx();
  await page.goto(site.url + "/my.html");
  await page.waitForSelector("#gateLogin:not([hidden])");
  google.next = "ben";
  await page.click("#gateLogin .js-login");
  await page.waitForSelector("#myList:not([hidden]), #myEmpty:not([hidden])");
  await page.goto(site.url + "/");
  assert.equal(await visible(page, "[data-auth-link]"), true);
  await c.close();
});

test("greeting: report with a reason reaches the admin queue", async () => {
  const u = await pb.login("ben");
  const g = await pb.req("POST", "/api/shirin/greetings", { template: "peony", recipient: "Шағым", message: "Тест", sender: "" }, { token: u.token });
  const { c, page, problems } = await ctx();
  await page.goto(`${site.url}/g/${g.data.id}`);
  await page.click("#openBtn");
  await page.waitForSelector("#reportBtn:not([hidden])", { timeout: 6000 });
  await page.click("#reportBtn");
  await page.check("input[name=reason][value=spam]");
  await page.click("#reportSend");
  await page.waitForSelector("#reportBtn[hidden]", { state: "attached" });
  const list = await pb.req("GET", "/api/shirin/admin/reports?status=new", undefined, { token: owner.token });
  const item = list.data.items.find((x) => x.greeting && x.greeting.id === g.data.id);
  assert.equal(item.reason, "spam");
  assert.deepEqual(problems, []);
  await c.close();
});

test("auth.html: wrong state shows an error and a retry button", async () => {
  const { c, page } = await ctx();
  await page.goto(site.url + "/auth.html?code=aru&state=forged");
  await page.waitForSelector("#authErr:not([hidden])");
  assert.equal(await visible(page, "#authRetry"), true);
  const stored = await page.evaluate(() => localStorage.getItem("shirin_auth"));
  assert.equal(stored, null);
  await c.close();
});

test("create: paused site shows the pause notice", async () => {
  await pb.req("POST", "/api/shirin/admin/settings", { paused: true }, { token: owner.token });
  const { c, page } = await ctx();
  await page.goto(site.url + "/create.html");
  google.next = "ben";
  await page.click("#gateLogin .js-login");
  await page.waitForURL(/create\.html/);
  await page.waitForSelector("#gatePaused:not([hidden])");
  assert.equal(await visible(page, "#submit"), false);
  await pb.req("POST", "/api/shirin/admin/settings", { paused: false }, { token: owner.token });
  await c.close();
});

test("header: «Кіру» with Google icon signs in from the home page, then turns into «Кабинет»", async () => {
  const { c, page, problems } = await ctx();
  await page.goto(site.url + "/");
  await page.waitForSelector(".site-header [data-login]:not([hidden])");
  assert.match(await page.locator(".site-header [data-login]").innerText(), /Кіру/);
  assert.equal(await page.locator(".site-header .btn-primary").count(), 0);
  google.next = "ben";
  await page.click(".site-header [data-login]");
  await page.waitForSelector(".site-header [data-auth-link]:not([hidden])");
  assert.equal(await page.locator(".site-header [data-login]").isVisible(), false);
  assert.deepEqual(problems, []);
  await c.close();
});

test("status page: sign-in and consent first; saving uploads the picture for the admin", async () => {
  const { c, page, problems } = await ctx();
  await page.goto(site.url + "/status.html");
  await page.waitForSelector("#stLogin:not([hidden])");
  assert.equal(await page.locator("#stTools").isVisible(), false);
  google.next = "cem";
  await page.click("#stLogin .js-login");
  await page.waitForSelector("#stConsent:not([hidden])");
  await page.click("#stConsentBtn");
  await page.waitForSelector("#stTools:not([hidden])");
  await page.setInputFiles("#photo", "tests/fixtures/status.jpg");
  await page.waitForSelector("#stCanvas[data-ready='1']");
  await page.click('#stLang [data-lang="ru"]');
  const dl = page.waitForEvent("download");
  await page.click("#stSave");
  await dl;
  const list = await pb.req("GET", "/api/shirin/admin/status", undefined, { token: owner.token });
  const mine = list.data.items.filter((x) => x.author && x.author.email === "cem@example.com");
  assert.equal(mine.length, 1);
  assert.equal(mine[0].lang, "ru");
  const dl2 = page.waitForEvent("download");
  await page.click("#stSave");                       // та же картинка — второй раз не загружается
  await dl2;
  const again = await pb.req("GET", "/api/shirin/admin/status", undefined, { token: owner.token });
  assert.equal(again.data.items.filter((x) => x.author && x.author.email === "cem@example.com").length, 1);
  assert.deepEqual(problems, []);
  await c.close();
});

test("gift: after the admin marks it paid, the recipient sees «Сізге сыйлық бар!» (bordo and botanica)", async () => {
  const u = await pb.login("ben");
  for (const [tpl, root] of [["bordo", ".bd"], ["botanical", ".bt"]]) {
    const g = await pb.req("POST", "/api/shirin/greetings", { template: tpl, recipient: "Сыйлық", message: "Тест", sender: "" }, { token: u.token });
    await pb.req("POST", `/api/shirin/admin/greetings/${g.data.id}/gift`, { on: true }, { token: owner.token });
    const { c, page, problems } = await ctx();
    await page.goto(`${site.url}/g/${g.data.id}`);
    await page.click(tpl === "bordo" ? ".bd-seal" : ".bt-seal");
    await page.waitForSelector(`${root} .s-gift`, { state: "attached" });
    for (let i = 0; i < 6 && !(await page.locator(`${root} .s-gift.on`).count()); i++) {
      await page.click(tpl === "bordo" ? ".bd-hint" : ".bt-hint");
      if (tpl === "bordo" && await page.locator(".bd .s-cake.on").count()) await page.click(".bd-blow");
    }
    assert.match(await page.locator(`${root} .s-gift`).innerText(), /Сізге сыйлық бар!/);
    assert.deepEqual(problems, []);
    await c.close();
  }
});

test("invite: sign in, create, guest link opens the stories, my page lists and deletes it", async () => {
  const { c, page, problems } = await ctx();
  await page.goto(site.url + "/invite.html");
  await page.fill("#host", "Дана");
  google.next = "dan";
  await page.click("#gateLogin .js-login");
  await page.waitForURL(/invite\.html/, { timeout: 10000 });
  await page.waitForSelector("#gateConsent:not([hidden])");
  assert.equal(await page.inputValue("#host"), "Дана");
  await page.click("#consentBtn");
  await page.waitForSelector("#submit:not([hidden])");
  await page.fill("#date", "2027-03-14");
  await page.fill("#time", "18:30");
  await page.fill("#place", "«Ақ орда» залы");
  await page.fill("#phone", "+7 701 000 00 00");
  await page.click("#submit");
  await page.waitForSelector("#done:not([hidden])");
  assert.match(await page.inputValue("#shareUrl"), /i\.html\?id=[a-z0-9]{15}$/);
  await page.fill("#guest", "Ерлан");
  const guestUrl = await page.inputValue("#guestUrl");
  assert.match(guestUrl, /i\.html\?id=[a-z0-9]{15}&g=%D0%95%D1%80%D0%BB%D0%B0%D0%BD$/);

  await page.goto(guestUrl);
  await page.waitForSelector(".iv .s-cover.on");
  assert.match(await page.locator(".s-cover").innerText(), /Ерлан!/);
  await page.click(".iv-open");
  await page.waitForSelector(".iv .s-date.on");
  assert.equal(await page.locator(".iv-cal .pick").innerText(), "14");

  await page.goto(site.url + "/my.html");
  await page.waitForSelector("#invList .mg-item");
  assert.match(await page.locator("#invList .mg-item").innerText(), /Дана[\s\S]*14 наурыз 2027[\s\S]*«Ақ орда» залы/);
  await page.click("#invList .js-del");
  await page.waitForSelector("#invEmpty:not([hidden])");
  assert.deepEqual(problems, []);
  await c.close();
});
