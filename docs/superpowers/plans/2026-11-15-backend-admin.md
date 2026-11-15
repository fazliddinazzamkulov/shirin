# Shirin: вход через Google, админка, защита — план реализации

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Клиенты входят через Google и создают поздравления. Владелец управляет всем из своей админки `/admin`. Сервер закрыт со всех сторон, кроме нужных сайту путей.

**Architecture:**
- PocketBase (JSVM-хуки и JS-миграции) — единственный бэкенд. Все данные доступны только через маршруты `/api/shirin/*`, у коллекций нет открытых правил.
- Caddy пропускает к PocketBase лишь белый список путей.
- Фронтенд статический, без сборки. Всё JS в файлах, чтобы работал строгий CSP.

**Tech Stack:** PocketBase v0.40.6 (Go-сборка в scratchpad для тестов, официальный бинарь на сервере), Caddy 2, Node 22 (`node:test`) для интеграционных тестов, Playwright (Chromium предустановлен) для UI.

**Spec:** `docs/superpowers/specs/2026-11-15-backend-admin-design.md`

## Global Constraints

- Секреты только в `/etc/shirin/shirin.env`: `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `SHIRIN_ADMIN_EMAILS`. В репозитории их нет.
- Не-админ на `/api/shirin/admin/*` всегда получает 404 `{"message":"not found"}`.
- Пользовательский текст выводится только через `textContent`. `innerHTML` допустим лишь для статичной разметки без данных.
- Клиентские страницы на казахском, админка на русском.
- Лимиты текста: recipient 40, message 400, sender 40. Правила валидации на сервере и в браузере одинаковые (как сейчас).
- Не больше 30 поздравлений за 24 часа на пользователя. Размер страницы списков в админке 30.
- CSP: `default-src 'self'; script-src 'self' <hash base-скрипта g.html>; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'`.
- Старый `card.html` не трогаем. Для него Caddy ставит отдельный, более мягкий CSP.

## Review Focus

1. Google вернул аккаунт с неподтверждённым email (пустой email): вход отклоняется понятной ошибкой, пустой пользователь не создаётся. Тест `oauth: unverified google email is rejected` (Task 1).
2. Клиент шлёт в `auth-with-oauth2` поле `createData` с чужим email или `blocked:false`/`consent_at`: всё это игнорируется. Тест `oauth: createData is ignored` (Task 1).
3. Админа блокируют или убирают из списка, пока у него открыта админка: следующий же запрос даёт 404, и интерфейс показывает экран «нет доступа». Тесты `admin: removed from allowlist → 404` (Task 1) и UI-сценарий (Task 4).
4. Черновик поздравления переживает уход на Google и возврат. Playwright-сценарий в Task 3: заполнить поля, «войти», вернуться — текст на месте.
5. Владелец открывает сайт из WhatsApp или Instagram: вместо кнопки Google — подсказка открыть в браузере. Тест `isInApp()` на строках user-agent (Task 3).

---

### Task 1: Бэкенд — схема, вход, маршруты клиента и админа

**Files:**
- Create: `pb/pb_migrations/1763251200_shirin_auth_admin.js`
- Modify: `pb/pb_hooks/main.pb.js` (переписать маршруты)
- Modify: `pb/pb_hooks/shirin.js` (добавить `isAdmin`, `adminEmails`, `log`, `pageArgs`, `siteConfig`)
- Create: `tests/api.test.mjs`, `tests/helpers.mjs` (запуск PocketBase во временной папке, мок OAuth-сервер, superuser, impersonate)

**Interfaces:**
- Produces (HTTP, JSON):
  - `GET /api/shirin/site` → `{paused:boolean}`
  - `GET /api/shirin/me` → `{id,name,email,consent:boolean,blocked:boolean,admin:boolean}`
  - `POST /api/shirin/me/consent` → `{ok:true}`
  - `DELETE /api/shirin/me` → 204
  - `POST /api/shirin/greetings` body `{template,recipient,message,sender,website}` → 201 `{id}`. Ошибки:
    - 401 без входа;
    - 403 `{message:"consent"|"blocked"|"paused"}`;
    - 429 `{message:"daily_limit"}`;
    - 400 `{message:"invalid",errors}`.
  - `GET /api/shirin/my/greetings` → `{items:[{id,template,recipient,created,hidden}]}`
  - `DELETE /api/shirin/my/greetings/{id}` → 204 (чужое → 404)
  - Все admin-маршруты из таблицы спецификации, списки `{items,page,totalPages,totalItems}`.
  - Элемент поздравления в админке: `{id,template,recipient,message,sender,hidden,created,author:{id,name,email,blocked}|null,reports:n}`.
  - Пользователь: `{id,name,email,blocked,admin,created,greetings:n}`.
  - Жалоба: `{id,status,reason,created,greeting:{…как выше}}`.
  - Журнал: `{id,created,admin:{name,email},action,target,note}`.
  - Overview: `{days, ...stats(days), totals:{users,greetings,hidden,reports_new}}`.
- `shirin.js`: `isAdmin(record) → bool`, `log(admin, action, target, note)`, `site() → {paused}`, `setSite(obj)`.

- [ ] **Step 1: Написать тесты `tests/api.test.mjs`**
  - Хелпер стартует PocketBase (`PB_BIN`, по умолчанию сборка в scratchpad) на свободном порту. Env: `GOOGLE_CLIENT_ID=test-id`, `GOOGLE_CLIENT_SECRET=test-secret`, `SHIRIN_ADMIN_EMAILS=Owner@Example.com`.
  - Мок OAuth на node:http: `POST /token` → access_token = code; `GET /userinfo` → профиль по токену.
  - superuser через CLI `superuser upsert`. Потом PATCH коллекции users: `oauth2.providers[google].authURL/tokenURL/userInfoURL` → мок.
  - Тесты (имя → ожидание):
    - `oauth: new google user is created verified, name mapped` → 200, `record.verified=true`, `name="Owner"`
    - `oauth: createData is ignored` → createData `{email:"x@evil.com",blocked:false,consent_at:"2020-01-01"}` → email из Google, `consent_at` пуст
    - `oauth: unverified google email is rejected` → 400, в users нет записи
    - `oauth: blocked user cannot sign in` → 403
    - `records api is closed` → `GET /api/collections/greetings/records` без superuser → 403/404; `POST /api/collections/users/records` с паролем → 400/403
    - `greetings: anonymous create → 401`; `without consent → 403 consent`; `after consent → 201 and author set`; `blocked → 403 blocked`; `paused → 403 paused`; `31st in a day → 429`
    - `greetings: hidden or author-blocked → 404 on public GET`
    - `my: list only own; delete other's → 404`
    - `me: delete account removes greetings`
    - `admin: non-admin gets 404 on every admin route` (обходит список маршрутов)
    - `admin: email match is case-insensitive`
    - `admin: removed from allowlist → 404` (рестарт с другим env)
    - `admin: hide/unhide/delete greeting writes admin_log`
    - `admin: block user invalidates their token` (старый токен → 401 на /me)
    - `admin: cannot block self or another admin` → 400
    - `admin: report action hide|block|dismiss updates status`
    - `admin: search greetings by text and author email`
    - `admin: settings paused toggles /site`
- [ ] **Step 2: Запуск** `PB_BIN=<сборка> node --test tests/` → FAIL (маршрутов нет).
- [ ] **Step 3: Миграция**
  - users:
    - `passwordAuth.enabled=false`, `otp.enabled=false`, `mfa.enabled=false`;
    - `oauth2.enabled=true`, `mappedFields.name="name"`, providers `[google]` с пустыми ключами;
    - `authToken.duration=604800`;
    - поля `blocked` bool, `consent_at` date;
    - правила: list и view `id = @request.auth.id`, create `@request.context = "oauth2"`, update и delete null.
  - greetings: `author` relation, cascadeDelete, индексы.
  - reports: `reason` select `insult|spam|other`, status values `new|reviewed|resolved|dismissed`.
  - Новые коллекции `settings_kv` (key unique text, value json) и `admin_log` (admin relation, action, target, note, created).
  - Rate limits:
    - `/api/collections/users/auth-with-oauth2` 10/60;
    - `/api/shirin/admin/` 240/60;
    - `POST /api/shirin/greetings` 8/60;
    - `POST /api/shirin/reports` 5/60;
    - `POST /api/shirin/events` 60/60;
    - `/api/` 300/10.
  - Down-миграция откатывает всё это.
- [ ] **Step 4: Хуки**
  - `onBootstrap` синхронизирует Google-ключи из env. Если env пуст, google-провайдер отключён: `oauth2.enabled=false`.
  - `onRecordAuthWithOAuth2Request` по тегу `users`, проверки по порядку:
    1. provider ≠ google → 400;
    2. пустой email → 400 `email_unverified`;
    3. `e.createData = {}`;
    4. существующий и заблокированный → 403 `blocked`.
  - Маршруты по таблице. Админ-маршруты используют middleware-функцию, которая выбрасывает 404 для не-админов.
  - Удалить `/api/shirin/stats`.
- [ ] **Step 5: Запуск тестов** → PASS все.
- [ ] **Step 6: Commit** `git add pb tests && git commit -m "Backend: Google sign-in, consent, user cabinet and admin API"`

### Task 2: Фронтенд-основа — авторизация в app.js и вынос inline-скриптов

**Files:**
- Modify: `assets/js/app.js`: `SHIRIN.auth` + `SHIRIN.api`
- Create:
  - `assets/js/page-home.js` (из index.html);
  - `assets/js/page-create.js` (из create.html);
  - `assets/js/page-greeting.js` (из g.html);
  - `assets/js/page-auth.js`;
  - `assets/js/page-my.js`.
- Modify: `index.html`, `create.html`, `g.html` (ссылки на файлы вместо inline)

**Interfaces:**
- Produces в `window.SHIRIN`:
  - `auth.user() → {id,name,email}|null` (из localStorage `shirin_auth` = `{token, record}`);
  - `auth.token() → string`;
  - `auth.login(returnTo:string) → Promise<void>`: auth-methods → сохраняет `{state,verifier,returnTo}` в sessionStorage `shirin_oauth` → `location.assign(authURL + encodeURIComponent(redirectURL))`;
  - `auth.finish() → Promise<{ok:boolean, returnTo:string, error?:string}>`;
  - `auth.logout()`;
  - `auth.isInApp(ua?:string) → boolean`, regex `/FBAN|FBAV|Instagram|WhatsApp|Line\/|Telegram|; wv\)/i`;
  - `api(path, {method, body}) → Promise<{status, data}>` (подставляет Authorization; 401 → `auth.logout()`);
  - `REDIRECT = origin + "/auth.html"`.
- [ ] **Step 1:** Тест `tests/ui-auth.test.mjs` (node:test + vm) для `isInApp`:
  - true: `"Mozilla/5.0 ... Instagram 300.0"`, `"... WhatsApp/2.23"`, `"... FBAV/400"`, `"... Telegram-Android"`;
  - false: Chrome Android, Safari iOS.
- [ ] **Step 2:** Запуск → FAIL.
- [ ] **Step 3:** Реализовать, вынести скрипты.
  - g.html: base-скрипт остаётся inline. Посчитать его sha256 для CSP: `echo -n '<код>' | openssl dgst -sha256 -binary | base64`.
- [ ] **Step 4:** `node --test tests/ui-auth.test.mjs` → PASS. Playwright: index, create, g без ошибок в консоли (link-режим через статический сервер) — как раньше.
- [ ] **Step 5: Commit**

### Task 3: Клиентские страницы — вход, согласие, кабинет, жалоба

**Files:**
- Create: `auth.html`, `my.html`
- Modify: `create.html` + `assets/js/page-create.js` (гейт), `g.html` + `page-greeting.js` (причина жалобы), `assets/css/shirin.css` (панель входа, кабинет), `index.html`/`create.html`/`my.html` (ссылка «Кабинет» в шапке через `[data-auth-link]`), `privacy.html`, `terms.html` (вход через Google, хранимые данные, удаление аккаунта, ответственность за чужие данные)

**Interfaces:**
- Consumes: `SHIRIN.auth`, `SHIRIN.api` (Task 2); маршруты Task 1.
- Состояния create (api-режим): `#gateLogin`, `#gateInApp`, `#gateConsent`, `#gatePaused`, `#gateBlocked`, редактор. Ровно одно видимо.
- Тексты (казахский):
  - Вход: «Құттықтау жасау үшін кіріңіз» / кнопка «Google арқылы кіру» / «Кіре отырып, сіз [Құпиялық саясатымен] және [Пайдалану шарттарымен] келісесіз».
  - Встроенный браузер: «Бұл қолданбаның ішінде Google арқылы кіру жұмыс істемейді. Сілтемені Chrome немесе Safari-де ашыңыз» + кнопка «Сілтемені көшіру».
  - Согласие: «Жеке деректерді өңдеуге келісім» + «Келісемін».
  - Пауза: «Жаңа құттықтау жасау уақытша тоқтатылды».
  - Блокировка: «Аккаунтыңыз бұғатталған. Сұрақтар болса — WhatsApp».
- my.html:
  - список карточек: имя получателя, дата, шаблон, «Көшіру», «Ашу», «Жою»;
  - пустое состояние «Әзірге құттықтау жоқ» + CTA;
  - «Шығу», «Аккаунтты жою» с confirm.
- Жалоба в g.html: три радиокнопки «Қорлау», «Спам», «Басқа» → `reason`.
- [ ] **Step 1:** Playwright-сценарий `tests/ui-flow.mjs` против локального PocketBase с `--publicDir`:
  - (a) аноним на create.html видит `#gateLogin`;
  - (b) UA Instagram → `#gateInApp`;
  - (c) токен impersonate в localStorage без согласия → `#gateConsent` → «Келісемін» → редактор;
  - (d) черновик сохраняется после перезагрузки;
  - (e) создать → ссылка → my.html показывает карточку → «Жою» убирает её;
  - (f) жалоба с причиной spam → в админ-API status new, reason spam;
  - (g) auth.html с неверным state → сообщение об ошибке и кнопка «Қайта кіру».
- [ ] **Step 2:** Запуск → FAIL.
- [ ] **Step 3:** Реализовать.
- [ ] **Step 4:** Запуск → PASS. Скриншоты 390px и 1280px глазами.
- [ ] **Step 5: Commit**

### Task 4: Админка

**Files:**
- Create: `admin.html`, `assets/js/admin.js`, `assets/css/admin.css`

**Interfaces:**
- Consumes: `SHIRIN.auth`, `SHIRIN.api`, `renderCard` из templates.js, admin-маршруты Task 1.
- Разделы по `location.hash`: `#overview` (по умолчанию), `#greetings`, `#users`, `#reports`, `#log`, `#settings`.
- Состояния: `#adminLogin` (кнопка Google), `#adminDenied` (выглядит как 404 сайта: «Бет табылмады»), приложение.
- [ ] **Step 1:** Playwright `tests/ui-admin.mjs`:
  - не-админ → «Бет табылмады»;
  - админ: overview показывает числа;
  - поиск поздравления по тексту → открыть модалку → «Скрыть» → публичная ссылка даёт 404 → «Вернуть»;
  - пользователи → «Заблокировать» с подтверждением → статус;
  - жалобы → «Отклонить»;
  - журнал содержит действия;
  - настройки → «Пауза» → `/site` paused;
  - админа удалили из env → после перезапуска при следующем действии экран доступа;
  - 390px: нижние вкладки, без горизонтальной прокрутки.
- [ ] **Step 2:** Запуск → FAIL.
- [ ] **Step 3:** Реализовать.
- [ ] **Step 4:** Запуск → PASS, скриншоты.
- [ ] **Step 5: Commit**

### Task 5: Деплой — Caddy, systemd, установка, README

**Files:**
- Modify: `deploy/Caddyfile`, `deploy/shirin-pb.service`, `README.md`, `robots.txt` (`Disallow: /admin`, `/my.html`, `/auth.html`)
- Create: `deploy/install.sh`, `deploy/shirin.env.example`

**Interfaces:**
- `install.sh` ожидает файлы сайта в `/srv/shirin/site`. Версия PocketBase: `PB_VERSION=0.40.6`, sha256 из `checksums.txt` релиза.
- [ ] **Step 1:** `caddy validate` на Caddyfile, если caddy доступен; иначе `caddy adapt` через скачанный бинарь. Если сеть не даёт — ручная проверка.

  Проверить через локальный Caddy, если получится его запустить:
  - `/_/` → 404;
  - `/api/collections/_superusers/auth-with-password` → 404;
  - `/api/collections/users/auth-methods` → 200;
  - `/api/shirin/site` → 200;
  - `/pb/pb_hooks/main.pb.js` → 404;
  - заголовок CSP есть.
- [ ] **Step 2:** `bash -n deploy/install.sh` и shellcheck, если доступен.
- [ ] **Step 3:** README: «Запуск на сервере» по шагам для новичка:
  1. купить VPS;
  2. DNS A-записи;
  3. SSH-ключ;
  4. загрузить файлы;
  5. `install.sh`;
  6. Google Cloud OAuth-клиент: тип Web, redirect `https://shirin.day/api/oauth2-redirect` не нужен, нужен `https://shirin.day/auth.html`;
  7. env;
  8. перезапуск;
  9. superuser и SSH-туннель;
  10. бэкапы.
- [ ] **Step 4: Commit**

### Task 6: Финальная проверка и push

- [ ] `node --test tests/` → все PASS. Playwright-сценарии → PASS. Консоль без ошибок.
- [ ] Ревью всей ветки свежим взглядом по чек-листу анти-целей спецификации.
- [ ] `git push -u origin claude/relaxed-noether-x012wz`
