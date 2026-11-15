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
  assert.equal(await page.locator("#templateGrid .tcard").count(), 6);
  assert.deepEqual(real(problems), []);
  await page.close();
});

test("create (link mode): fill, create, get a link that opens the greeting", async () => {
  const { page, problems } = await open("/create.html");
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
