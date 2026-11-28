/*
  Браузерная проверка страниц с теми же заголовками, что даёт Caddy (строгий CSP).
  Режим «ссылка» (без сервера): страницы должны работать без ошибок и нарушений CSP.
*/
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { startSite } from "./devserver.mjs";

const { chromium } = createRequire(import.meta.url)("playwright");
let site, browser;

before(async () => { site = await startSite(); browser = await chromium.launch(); });
after(async () => { await browser?.close(); await site?.stop(); });

async function open(path, { width = 390, height = 844 } = {}) {
  const page = await browser.newPage({ viewport: { width, height } });
  const problems = [];
  page.on("console", (m) => { if (m.type() === "error") problems.push("console: " + m.text()); });
  page.on("pageerror", (e) => problems.push("pageerror: " + e.message));
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (e) => console.error(`CSP violation: ${e.violatedDirective} ${e.blockedURI}`));
  });
  await page.goto(site.url + path, { waitUntil: "load" });
  await page.waitForTimeout(400);
  return { page, problems };
}

/* Google Fonts недоступны в песочнице — это не ошибка страницы */
const real = (list) => list.filter((p) => !/fonts\.(googleapis|gstatic)\.com|net::ERR_/.test(p));

for (const path of ["/", "/create.html", "/privacy.html", "/terms.html"]) {
  test(`page ${path}: no errors, no CSP violations`, async () => {
    const { page, problems } = await open(path);
    assert.deepEqual(real(problems), []);
    await page.close();
  });
}

test("home: template grid is rendered by the external script", async () => {
  const { page, problems } = await open("/");
  assert.equal(await page.locator("#templateGrid .tcard").count(), 3);
  assert.equal(await page.locator("#templateGrid .tcard").first().getAttribute("data-template"), "bordo");
  assert.deepEqual(real(problems), []);
  await page.close();
});

test("create (link mode): fill, create, get a link that opens the greeting", async () => {
  const { page, problems } = await open("/create.html?t=peony");
  await page.fill("#recipient", "Мадина");
  await page.click("#submit");
  await page.waitForSelector("#done:not([hidden])");
  const url = await page.inputValue("#shareUrl");
  assert.match(url, /g\.html#d=/);
  const g = await browser.newPage();
  const gp = [];
  g.on("pageerror", (e) => gp.push(e.message));
  g.on("console", (m) => { if (m.type() === "error") gp.push(m.text()); });
  await g.goto(url);
  await g.click("#openBtn");
  await g.waitForTimeout(2600);
  assert.match(await g.locator("#final").innerText(), /Мадина/);
  assert.deepEqual(real(gp), []);
  assert.deepEqual(real(problems), []);
  await g.close(); await page.close();
});

test("bordo: stories greeting — open seal, swipe through, blow candles, final screen", async () => {
  const { page, problems } = await open("/create.html?t=bordo");
  await page.fill("#recipient", "Мадина");
  await page.fill("#sender", "Әсем");
  await page.click("#submit");
  await page.waitForSelector("#done:not([hidden])");
  const url = await page.inputValue("#shareUrl");
  const g = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const gp = [];
  g.on("pageerror", (e) => gp.push(e.message));
  g.on("console", (m) => { if (m.type() === "error") gp.push(m.text()); });
  await g.goto(url);
  await g.waitForSelector(".bd .s-cover.on");
  await g.click(".bd-seal");
  await g.waitForSelector(".bd .s-name.on");
  assert.equal((await g.locator(".bd-name").innerText()).trim(), "Мадина");
  await g.waitForSelector('.bd-music[aria-pressed="true"]');          // музыка включилась от нажатия на печать
  assert.equal(await g.evaluate(() => document.getElementById("music").paused), false);
  await g.click(".bd-hint"); await g.waitForSelector(".bd .s-msg.on");
  assert.match(await g.locator(".bd-note").innerText(), /Әсем/);
  await g.click(".bd-hint"); await g.waitForSelector(".bd .s-wish.on");
  await g.click(".bd-zone.next"); await g.waitForSelector(".bd .s-cake.on");
  await g.waitForTimeout(700);
  await g.click(".bd-blow");
  await g.waitForSelector(".bd .s-cake.won");
  assert.equal(await g.locator(".bd-fl.out").count(), 5);
  await g.click(".bd-hint"); await g.waitForSelector(".bd .s-final.on");
  await g.click(".bd-zone.prev"); await g.waitForSelector(".bd .s-cake.on");
  assert.deepEqual(real(gp), []);
  assert.deepEqual(real(problems), []);
  await g.close(); await page.close();
});

test("header (demo without server): «Кіру» explains that sign-in works on shirin.day", async () => {
  const { page, problems } = await open("/");
  await page.click(".site-header [data-login]");
  await page.waitForSelector(".toast.show");
  assert.match(await page.locator(".toast").innerText(), /shirin\.day/);
  assert.deepEqual(real(problems), []);
  await page.close();
});

test("status photo: pick a photo, switch language and design, get a ready image", async () => {
  const { page, problems } = await open("/status.html");
  await page.setInputFiles("#photo", "assets/bordo/gift.webp");
  await page.waitForSelector("#stCanvas[data-ready='1']");
  assert.equal(await page.getAttribute("#stCanvas", "data-text"), "Туған күніңмен!");
  await page.click('#stLang [data-lang="ru"]');
  await page.waitForFunction(() => document.querySelector("#stCanvas").dataset.text === "С днём рождения!");
  await page.click('#stLang [data-lang="en"]');
  await page.waitForFunction(() => document.querySelector("#stCanvas").dataset.text === "Happy Birthday");
  await page.click('#stDesign [data-design="frame"]');
  await page.waitForFunction(() => document.querySelector("#stCanvas").dataset.design === "frame");
  const [w, h] = await page.evaluate(() => [document.querySelector("#stCanvas").width, document.querySelector("#stCanvas").height]);
  assert.deepEqual([w, h], [1080, 1920]);
  const dl = page.waitForEvent("download");
  await page.click("#stSave");
  assert.match((await dl).suggestedFilename(), /\.jpg$/);
  assert.deepEqual(real(problems), []);
  await page.close();
});

test("botanica: minimal stories greeting — seal, name and message, final screen", async () => {
  const { page, problems } = await open("/create.html?t=botanical");
  await page.fill("#recipient", "Айгерім");
  await page.fill("#sender", "Әсем");
  await page.click("#submit");
  await page.waitForSelector("#done:not([hidden])");
  const url = await page.inputValue("#shareUrl");
  const g = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const gp = [];
  g.on("pageerror", (e) => gp.push(e.message));
  g.on("console", (m) => { if (m.type() === "error") gp.push(m.text()); });
  await g.goto(url);
  await g.waitForSelector(".bt .s-cover.on");
  await g.click(".bt-seal");
  await g.waitForSelector(".bt .s-msg.on");
  assert.equal((await g.locator(".s-msg .bt-script").innerText()).trim(), "Айгерім");
  assert.match(await g.locator(".s-msg").innerText(), /Әсем/);
  assert.equal(await g.locator(".bt .s-gift").count(), 0, "no gift screen without a paid gift");
  await g.click(".bt-hint");
  await g.waitForSelector(".bt .s-final.on");
  await g.waitForFunction(() => getComputedStyle(document.querySelector(".bt-hint")).opacity === "0");   // на последнем экране «Келесі» скрывается
  assert.deepEqual(real(gp), []);
  assert.deepEqual(real(problems), []);
  await g.close(); await page.close();
});

test("create: «Сыйлық қосу · 4990 ₸» opens WhatsApp to the owner with the greeting link", async () => {
  const { page, problems } = await open("/create.html?t=peony");
  await page.fill("#recipient", "Сыйлыққа");
  await page.click("#submit");
  await page.waitForSelector("#done:not([hidden])");
  const url = await page.inputValue("#shareUrl");
  const href = await page.getAttribute("#giftBtn", "href");
  assert.match(href, /^https:\/\/wa\.me\/77759018100\?text=/);
  const text = decodeURIComponent(href.split("text=")[1]);
  assert.match(text, /4990/);
  assert.ok(text.includes(url), "message carries the greeting link");
  assert.match(await page.locator("#giftBtn").innerText(), /Сыйлық қосу/);
  assert.deepEqual(real(problems), []);
  await page.close();
});
