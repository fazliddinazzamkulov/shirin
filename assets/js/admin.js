/* =========================================================================
   SHIRIN — админка. Все данные приходят с /api/shirin/admin/* (только для
   администратора, остальным сервер отвечает 404). Текст пользователей выводится
   только через textContent — никакого HTML из данных.
   ========================================================================= */
(function(){
  "use strict";
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));

  /* Элемент: h("div", { class:"x", text:"…", onclick:fn }, ...дети) */
  function h(tag, props, ...kids){
    const el = document.createElement(tag);
    for (const k in props || {}){
      const v = props[k];
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.indexOf("on") === 0) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    kids.flat().forEach(c => { if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return el;
  }

  const MON = ["янв", "фев", "мар", "апр", "мая", "июн", "июл", "авг", "сен", "окт", "ноя", "дек"];
  const pad = n => String(n).padStart(2, "0");
  function when(s, withTime){
    const d = new Date(String(s || "").replace(" ", "T"));
    if (isNaN(d)) return "";
    return `${d.getDate()} ${MON[d.getMonth()]} ${d.getFullYear()}` + (withTime ? `, ${pad(d.getHours())}:${pad(d.getMinutes())}` : "");
  }
  const num = n => (n == null ? "—" : Number(n).toLocaleString("ru-RU"));
  const REASONS = { insult:"Оскорбление", spam:"Спам", other:"Другое", "":"Без причины" };
  const STATUS = { new:"Новая", resolved:"Решена", dismissed:"Отклонена", reviewed:"Просмотрена" };
  const ACTIONS = {
    "greeting.hide":"Скрыл поздравление", "greeting.unhide":"Вернул поздравление", "greeting.delete":"Удалил поздравление",
    "user.block":"Заблокировал пользователя", "user.unblock":"Разблокировал пользователя",
    "report.hide":"Жалоба: скрыл поздравление", "report.block":"Жалоба: заблокировал автора", "report.dismiss":"Отклонил жалобу",
    "settings.update":"Изменил настройки", "status.delete":"Удалил картинку статуса", "greeting.gift":"Отметил подарок",
    "invitation.hide":"Скрыл приглашение", "invitation.unhide":"Вернул приглашение", "invitation.delete":"Удалил приглашение"
  };
  const TITLES = { overview:"Обзор", greetings:"Поздравления", invites:"Приглашения", users:"Пользователи", reports:"Жалобы", status:"Картинки для статуса", log:"Журнал", settings:"Настройки" };
  const ERRORS = { cannot_block_admin:"Администратора заблокировать нельзя", no_author:"У этого поздравления нет автора" };

  const state = {
    me: null, sec: "overview", days: 30,
    g: { q:"", filter:"all", page:1, author:"", authorLabel:"" },
    u: { q:"", filter:"all", page:1 },
    r: { status:"new", page:1 },
    l: { page:1 },
    s: { page:1 },
    i: { q:"", page:1 }
  };

  /* ---------- Экраны ---------- */
  function screen(id){
    ["adminLogin", "adminDenied", "app"].forEach(x => { $("#" + x).hidden = x !== id; });
    document.title = id === "adminDenied" ? "Бет табылмады — Shirin" : "Админка — Shirin";
  }
  function showLogin(){ screen("adminLogin"); $("#adminInApp").hidden = !SHIRIN.auth.isInApp(); }
  function showDenied(){ screen("adminDenied"); }

  /* Ошибка «стоп»: экран уже переключён, дальше ничего не делаем */
  const STOP = new Error("stop");

  async function call(path, opts){
    const r = await SHIRIN.api("/admin" + path, opts);
    if (r.status === 401){ showLogin(); throw STOP; }
    if (r.status === 404){
      const chk = await SHIRIN.api("/admin/settings");
      if (chk.status === 404 || chk.status === 401){ showDenied(); throw STOP; }
    }
    if (r.status === 0){ SHIRIN.toast("Нет связи с сервером. Проверьте интернет."); throw STOP; }
    return r;
  }
  function fail(r){
    const code = r && r.data && r.data.message;
    SHIRIN.toast(ERRORS[code] || (r.status === 404 ? "Не найдено — возможно, уже удалено" : r.status === 429 ? "Слишком много действий, подождите минуту" : "Не получилось. Попробуйте ещё раз."));
  }
  const guard = fn => async (...a) => { try { await fn(...a); } catch(e){ if (e !== STOP) { console.error(e); SHIRIN.toast("Ошибка. Обновите страницу."); } } };

  /* ---------- Подтверждение ---------- */
  function ask(text, ok, danger){
    const dlg = $("#confirmDlg");
    $("#confirmText").textContent = text;
    const okBtn = $("#confirmOk");
    okBtn.textContent = ok || "Да";
    okBtn.className = "btn btn-sm " + (danger ? "btn-danger" : "btn-primary");
    dlg.showModal();
    return new Promise(res => {
      const done = v => { dlg.close(); okBtn.removeEventListener("click", yes); $("#confirmCancel").removeEventListener("click", no); dlg.removeEventListener("cancel", no); res(v); };
      const yes = () => done(true), no = e => { if (e) e.preventDefault(); done(false); };
      okBtn.addEventListener("click", yes); $("#confirmCancel").addEventListener("click", no); dlg.addEventListener("cancel", no);
    });
  }

  /* ---------- Навигация ---------- */
  function route(){
    const sec = (location.hash || "#overview").slice(1);
    state.sec = TITLES[sec] ? sec : "overview";
    $$(".adm-sec").forEach(s => { s.hidden = s.dataset.sec !== state.sec; });
    $$(".adm-nav a, .adm-tabs a").forEach(a => { if (a.dataset.sec === state.sec) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current"); });
    $("#secTitle").textContent = TITLES[state.sec];
    LOAD[state.sec]();
  }

  function setCounts(t){
    if (!t) return;
    $$('[data-count="reports"]').forEach(b => { b.textContent = t.reports_new > 99 ? "99+" : String(t.reports_new); b.hidden = !t.reports_new; });
  }
  function setPaused(p){
    $("#pausedChip").hidden = !p;
    $("#pauseToggle").setAttribute("aria-checked", String(!!p));
  }
  async function refreshCounts(){
    const r = await call("/overview?days=1");
    if (r.status === 200){ setCounts(r.data.totals); setPaused(r.data.paused); }
  }

  function seg(groupSel, attr, value){
    $$(groupSel + " button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset[attr] === String(value))));
  }
  function pager(box, data, go){
    box.textContent = "";
    if (!data || data.totalPages <= 1) return;
    box.append(
      h("button", { class:"btn btn-ghost", type:"button", disabled: data.page <= 1, onclick: () => go(data.page - 1) }, "← Назад"),
      h("span", { text:`стр. ${data.page} из ${data.totalPages}` }),
      h("button", { class:"btn btn-ghost", type:"button", disabled: data.page >= data.totalPages, onclick: () => go(data.page + 1) }, "Вперёд →")
    );
  }
  function loading(list){ list.textContent = ""; list.append(h("div", { class:"adm-loading", text:"Загрузка…" })); }
  function thumb(tpl, recipient){
    const th = h("div", { class:"th", "aria-hidden":"true" });
    if (window.getTemplate && getTemplate(tpl)) renderCard(th, tpl, { recipient: recipient || "", message:"", sender:"" }, { thumb:true });
    return th;
  }

  /* ======================= Обзор ======================= */
  function kpi(key, label, value, href){
    return h(href ? "a" : "div", { class:"kpi", "data-kpi":key, href: href || null },
      h("span", { class:"kpi-l", text:label }), h("span", { class:"kpi-v", text:num(value) }));
  }
  function meter(label, pct, raw){
    const bar = h("div", { class:"meter-bar", role:"img", "aria-label": `${label}: ${pct == null ? "нет данных" : pct + "%"}` });
    if (pct != null) bar.append(h("i", { style:`width:${Math.max(0, Math.min(100, pct))}%` }));
    return h("div", { class:"meter" }, h("span", { text:label }), bar,
      h("span", { class:"meter-v" + (pct == null ? " meter-none" : ""), text: pct == null ? "—" : (raw != null ? num(raw) : `${pct}%`) }));
  }
  const loadOverview = guard(async () => {
    seg("#oDays", "days", state.days);
    $("#oPeriodTitle").textContent = `За ${state.days} дней`;
    const r = await call(`/overview?days=${state.days}`);
    if (r.status !== 200) return fail(r);
    const d = r.data, s = d.sessions || {}, ev = d.events || {}, t = d.totals || {};
    setCounts(t); setPaused(d.paused);
    $("#oPeriod").replaceChildren(
      kpi("visitors", "Посетители главной", s.home_view || 0),
      kpi("created", "Создано поздравлений", d.greetings_created || 0),
      kpi("opened", "Открыли получатели", d.greetings_viewed_by_others || 0),
      kpi("shares", "Нажали «Отправить»", ev.share_click || 0)
    );
    $("#oTotals").replaceChildren(
      kpi("users", "Пользователей", t.users, "#users"),
      kpi("greetings", "Поздравлений", t.greetings, "#greetings"),
      kpi("reports_new", "Новых жалоб", t.reports_new, "#reports"),
      kpi("hidden", "Скрыто", t.hidden),
      kpi("blocked", "Заблокировано", t.blocked),
      kpi("status_images", "Картинок для статуса", t.status_images, "#status"),
      kpi("invitations", "Приглашений", t.invitations, "#invites"),
      kpi("gifts", "Подарков оплачено", t.gifts)
    );
    const rp = d.rates_percent || {};
    $("#oRates").replaceChildren(
      meter("Посетитель → создал поздравление", rp.visitor_to_creator),
      meter("Начал заполнять → создал", rp.creation_completion),
      meter("Создал → нажал «Отправить»", rp.share_click),
      meter("Создано → открыл получатель", rp.greeting_view)
    );
    const ch = d.share_clicks_by_channel || {}, total = Object.values(ch).reduce((a, b) => a + b, 0);
    const CH = { whatsapp:"WhatsApp", copy:"Копирование ссылки", native:"Меню «Поделиться»", story_share:"Статус: поделиться", story_save:"Статус: сохранить" };
    const rows = Object.keys(CH).map(k => meter(CH[k], total ? Math.round(100 * (ch[k] || 0) / total) : null, ch[k] || 0));
    $("#oShare").replaceChildren(...rows);
  });
  $("#oDays").addEventListener("click", e => { const b = e.target.closest("button"); if (b){ state.days = +b.dataset.days; loadOverview(); } });

  /* ======================= Поздравления ======================= */
  function gRow(g){
    const badges = [];
    if (g.hidden) badges.push(h("span", { class:"badge badge-warn", text:"Скрыто" }));
    if (g.reportsNew) badges.push(h("span", { class:"badge badge-warn", text:`Жалоб: ${g.reportsNew}` }));
    else if (g.reports) badges.push(h("span", { class:"badge", text:`Жалоб было: ${g.reports}` }));
    if (g.author && g.author.blocked) badges.push(h("span", { class:"badge badge-blocked", text:"Автор заблокирован" }));
    if (g.gift) badges.push(h("span", { class:"badge badge-admin", text:"Подарок" }));
    const meta = [g.author ? `${g.author.name || "Без имени"} · ${g.author.email}` : "Автор неизвестен", when(g.created, true)];
    return h("div", { class:"adm-row", "data-id":g.id },
      thumb(g.template, g.recipient),
      h("div", { class:"adm-row-body" },
        h("div", { class:"adm-row-title" }, h("b", { text:g.recipient }), badges),
        h("p", { class:"adm-row-text", text:g.message }),
        h("div", { class:"adm-row-meta" }, meta.map(m => h("span", { text:m })))),
      h("div", { class:"adm-row-acts" }, h("button", { class:"btn btn-ghost js-open", type:"button", onclick: () => openGreeting(g.id) }, "Открыть")));
  }
  const loadGreetings = guard(async () => {
    const st = state.g, list = $("#gList");
    seg("#gFilter", "filter", st.filter);
    $("#gAuthorChip").hidden = !st.author;
    if (st.author) $("#gAuthorChip span").textContent = `Поздравления пользователя ${st.authorLabel}`;
    loading(list); $("#gEmpty").hidden = true;
    const q = new URLSearchParams({ q:st.q, filter:st.filter, page:st.page });
    if (st.author) q.set("author", st.author);
    const r = await call(`/greetings?${q}`);
    if (r.status !== 200){ list.textContent = ""; return fail(r); }
    list.replaceChildren(...r.data.items.map(gRow));
    $("#gEmpty").hidden = !!r.data.items.length;
    pager($("#gPager"), r.data, p => { st.page = p; loadGreetings(); });
  });
  $("#gForm").addEventListener("submit", e => { e.preventDefault(); state.g.q = $("#gSearch").value.trim(); state.g.page = 1; loadGreetings(); });
  $("#gSearch").addEventListener("search", () => { if (!$("#gSearch").value){ state.g.q = ""; state.g.page = 1; loadGreetings(); } });
  $("#gFilter").addEventListener("click", e => { const b = e.target.closest("button"); if (b){ state.g.filter = b.dataset.filter; state.g.page = 1; loadGreetings(); } });
  $("#gAuthorClear").addEventListener("click", () => { state.g.author = ""; state.g.page = 1; loadGreetings(); });

  /* Окно поздравления */
  let current = null;
  async function openGreeting(id){
    try {
      const r = await call(`/greetings/${id}`);
      if (r.status !== 200) return fail(r);
      current = r.data;
      fillGreeting();
      if (!$("#gDlg").open) $("#gDlg").showModal();
    } catch(e){ if (e !== STOP) console.error(e); }
  }
  function fillGreeting(){
    const g = current, dlg = $("#gDlg");
    renderCard($("#gdCard"), g.template, { recipient:g.recipient, message:g.message, sender:g.sender });
    $("#gdTitle").textContent = g.recipient;
    const badges = [];
    if (g.hidden) badges.push(h("span", { class:"badge badge-warn", text:"Скрыто — ссылка не открывается" }));
    else badges.push(h("span", { class:"badge badge-ok", text:"Опубликовано" }));
    if (g.reportsNew) badges.push(h("span", { class:"badge badge-warn", text:`Новых жалоб: ${g.reportsNew}` }));
    if (g.author && g.author.blocked) badges.push(h("span", { class:"badge badge-blocked", text:"Автор заблокирован" }));
    if (g.gift) badges.push(h("span", { class:"badge badge-admin", text:"Подарок оплачен" }));
    $("#gdBadges").replaceChildren(...badges);
    $(".js-gift", dlg).textContent = g.gift ? "Снять отметку о подарке" : "Подарок оплачен";
    const row = (k, v) => [h("dt", { text:k }), h("dd", { text:v })];
    $("#gdDl").replaceChildren(
      ...row("Автор", g.author ? `${g.author.name || "Без имени"} (${g.author.email})` : "неизвестен"),
      ...row("Создано", when(g.created, true)),
      ...row("Шаблон", (getTemplate(g.template) || {}).name || g.template),
      ...row("От кого", g.sender || "—"),
      ...row("Жалоб всего", String(g.reports)),
      ...row("ID", g.id)
    );
    $(".js-hide", dlg).hidden = g.hidden;
    $(".js-unhide", dlg).hidden = !g.hidden;
    $(".js-block-author", dlg).hidden = !g.author || g.author.blocked;
    $(".js-public", dlg).href = SHIRIN.greetingUrl(g.id) + (SHIRIN.greetingUrl(g.id).indexOf("?") > 0 ? "&" : "?") + "p=1";
  }
  const gAct = guard(async (kind) => {
    const g = current; if (!g) return;
    if (kind === "hide" && !(await ask(`Скрыть поздравление для «${g.recipient}»? Ссылка перестанет открываться, пока вы его не вернёте.`, "Скрыть"))) return;
    if (kind === "delete" && !(await ask(`Удалить поздравление для «${g.recipient}» навсегда? Это нельзя отменить.`, "Удалить", true))) return;
    if (kind === "block" && !(await ask(`Заблокировать ${g.author.email}? Все его поздравления перестанут открываться, а сам он не сможет войти.`, "Заблокировать", true))) return;
    let r;
    if (kind === "hide" || kind === "unhide") r = await call(`/greetings/${g.id}/${kind}`, { method:"POST", body:{} });
    else if (kind === "delete") r = await call(`/greetings/${g.id}`, { method:"DELETE" });
    else if (kind === "gift") r = await call(`/greetings/${g.id}/gift`, { method:"POST", body:{ on: !g.gift } });
    else r = await call(`/users/${g.author.id}/block`, { method:"POST", body:{} });
    if (r.status !== 200) return fail(r);
    SHIRIN.toast(kind === "gift" ? (g.gift ? "Отметка о подарке снята" : "Подарок отмечен — получатель увидит «Сізге сыйлық бар!»") : { hide:"Скрыто", unhide:"Снова опубликовано", delete:"Удалено", block:"Пользователь заблокирован" }[kind]);
    if (kind === "delete"){ $("#gDlg").close(); current = null; }
    else await openGreeting(g.id);
    refreshCounts();
    if (state.sec === "greetings") loadGreetings();
    if (state.sec === "reports") loadReports();
  });
  $("#gDlg .js-hide").addEventListener("click", () => gAct("hide"));
  $("#gDlg .js-unhide").addEventListener("click", () => gAct("unhide"));
  $("#gDlg .js-delete").addEventListener("click", () => gAct("delete"));
  $("#gDlg .js-block-author").addEventListener("click", () => gAct("block"));
  $("#gDlg .js-gift").addEventListener("click", () => gAct("gift"));
  $("#gdClose").addEventListener("click", () => $("#gDlg").close());
  $("#gDlg").addEventListener("click", e => { if (e.target === $("#gDlg")) $("#gDlg").close(); });

  /* ======================= Пользователи ======================= */
  function uRow(u){
    const badges = [];
    if (u.admin) badges.push(h("span", { class:"badge badge-admin", text:"Администратор" }));
    if (u.blocked) badges.push(h("span", { class:"badge badge-blocked", text:"Заблокирован" }));
    const acts = [h("button", { class:"btn btn-ghost js-greetings", type:"button", disabled: !u.greetings, onclick: () => {
      state.g = { q:"", filter:"all", page:1, author:u.id, authorLabel:u.email }; $("#gSearch").value = ""; location.hash = "#greetings";
    } }, `Поздравления (${u.greetings})`)];
    if (!u.admin){
      acts.push(u.blocked
        ? h("button", { class:"btn btn-ghost js-unblock", type:"button", onclick: () => uAct(u, "unblock") }, "Разблокировать")
        : h("button", { class:"btn btn-danger js-block", type:"button", onclick: () => uAct(u, "block") }, "Заблокировать"));
    }
    return h("div", { class:"adm-row no-th", "data-id":u.id },
      h("div", { class:"adm-row-body" },
        h("div", { class:"adm-row-title" }, h("b", { text:u.name || "Без имени" }), badges),
        h("div", { class:"adm-row-meta" }, h("span", { text:u.email }), h("span", { text:`с ${when(u.created)}` }))),
      h("div", { class:"adm-row-acts" }, acts));
  }
  const uAct = guard(async (u, kind) => {
    if (kind === "block" && !(await ask(`Заблокировать ${u.email}? Он сразу выйдет из аккаунта, не сможет войти, а его поздравления перестанут открываться.`, "Заблокировать", true))) return;
    const r = await call(`/users/${u.id}/${kind}`, { method:"POST", body:{} });
    if (r.status !== 200) return fail(r);
    SHIRIN.toast(kind === "block" ? "Заблокирован" : "Разблокирован");
    refreshCounts(); loadUsers();
  });
  const loadUsers = guard(async () => {
    const st = state.u, list = $("#uList");
    seg("#uFilter", "filter", st.filter);
    loading(list); $("#uEmpty").hidden = true;
    const r = await call(`/users?${new URLSearchParams({ q:st.q, filter:st.filter, page:st.page })}`);
    if (r.status !== 200){ list.textContent = ""; return fail(r); }
    list.replaceChildren(...r.data.items.map(uRow));
    $("#uEmpty").hidden = !!r.data.items.length;
    pager($("#uPager"), r.data, p => { st.page = p; loadUsers(); });
  });
  $("#uForm").addEventListener("submit", e => { e.preventDefault(); state.u.q = $("#uSearch").value.trim(); state.u.page = 1; loadUsers(); });
  $("#uSearch").addEventListener("search", () => { if (!$("#uSearch").value){ state.u.q = ""; state.u.page = 1; loadUsers(); } });
  $("#uFilter").addEventListener("click", e => { const b = e.target.closest("button"); if (b){ state.u.filter = b.dataset.filter; state.u.page = 1; loadUsers(); } });

  /* ======================= Жалобы ======================= */
  function rRow(rep){
    const g = rep.greeting;
    const title = h("div", { class:"adm-row-title" }, h("b", { text: g ? g.recipient : "Поздравление удалено" }),
      h("span", { class:"badge badge-warn", text:REASONS[rep.reason] || REASONS[""] }),
      rep.status !== "new" ? h("span", { class:"badge", text:STATUS[rep.status] || rep.status }) : null,
      g && g.hidden ? h("span", { class:"badge", text:"Скрыто" }) : null);
    const meta = [`Жалоба ${when(rep.created, true)}`];
    if (g && g.author) meta.push(`Автор: ${g.author.email}${g.author.blocked ? " (заблокирован)" : ""}`);
    const acts = [];
    if (g) acts.push(h("button", { class:"btn btn-ghost js-open", type:"button", onclick: () => openGreeting(g.id) }, "Открыть"));
    if (rep.status === "new"){
      if (g && !g.hidden) acts.push(h("button", { class:"btn btn-ghost js-hide", type:"button", onclick: () => rAct(rep, "hide") }, "Скрыть"));
      if (g && g.author && !g.author.blocked) acts.push(h("button", { class:"btn btn-danger js-block", type:"button", onclick: () => rAct(rep, "block") }, "Заблокировать автора"));
      acts.push(h("button", { class:"btn btn-ghost js-dismiss", type:"button", onclick: () => rAct(rep, "dismiss") }, "Отклонить"));
    }
    return h("div", { class:"adm-row", "data-id":rep.id },
      thumb(g ? g.template : "", g ? g.recipient : ""),
      h("div", { class:"adm-row-body" }, title, g ? h("p", { class:"adm-row-text", text:g.message }) : null,
        h("div", { class:"adm-row-meta" }, meta.map(m => h("span", { text:m })))),
      h("div", { class:"adm-row-acts" }, acts));
  }
  const rAct = guard(async (rep, action) => {
    const g = rep.greeting;
    if (action === "hide" && !(await ask(`Скрыть поздравление для «${g.recipient}»? Ссылка перестанет открываться.`, "Скрыть"))) return;
    if (action === "block" && !(await ask(`Заблокировать автора (${g.author.email})? Все его поздравления перестанут открываться.`, "Заблокировать", true))) return;
    const r = await call(`/reports/${rep.id}`, { method:"POST", body:{ action } });
    if (r.status !== 200) return fail(r);
    SHIRIN.toast({ hide:"Поздравление скрыто", block:"Автор заблокирован", dismiss:"Жалоба отклонена" }[action]);
    refreshCounts(); loadReports();
  });
  const loadReports = guard(async () => {
    const st = state.r, list = $("#rList");
    seg("#rTabs", "status", st.status);
    $("#rEmpty").textContent = st.status === "new" ? "Новых жалоб нет — всё спокойно" : "Разобранных жалоб пока нет";
    loading(list); $("#rEmpty").hidden = true;
    const r = await call(`/reports?${new URLSearchParams({ status:st.status, page:st.page })}`);
    if (r.status !== 200){ list.textContent = ""; return fail(r); }
    list.replaceChildren(...r.data.items.map(rRow));
    $("#rEmpty").hidden = !!r.data.items.length;
    pager($("#rPager"), r.data, p => { st.page = p; loadReports(); });
  });
  $("#rTabs").addEventListener("click", e => { const b = e.target.closest("button"); if (b){ state.r.status = b.dataset.status; state.r.page = 1; loadReports(); } });

  /* ======================= Журнал ======================= */
  const loadLog = guard(async () => {
    const st = state.l, list = $("#lList");
    loading(list); $("#lEmpty").hidden = true;
    const r = await call(`/log?page=${st.page}`);
    if (r.status !== 200){ list.textContent = ""; return fail(r); }
    list.replaceChildren(...r.data.items.map(l => h("div", { class:"adm-row no-th", "data-id":l.id },
      h("div", { class:"adm-row-body" },
        h("div", { class:"adm-row-title" }, h("b", { text: ACTIONS[l.action] || l.action })),
        h("div", { class:"adm-row-meta" },
          h("span", { text:when(l.created, true) }),
          l.note ? h("span", { text:l.note }) : null,
          l.target ? h("span", { text:`ID ${l.target}` }) : null,
          h("span", { text: l.admin ? l.admin.email : "администратор удалён" }))))));
    $("#lEmpty").hidden = !!r.data.items.length;
    pager($("#lPager"), r.data, p => { st.page = p; loadLog(); });
  });

  /* ======================= Настройки ======================= */
  const loadSettings = guard(async () => {
    $("#setEmail").textContent = state.me ? state.me.email : "";
    const r = await call("/settings");
    if (r.status === 200) setPaused(r.data.paused);
  });
  $("#pauseToggle").addEventListener("click", guard(async () => {
    const on = $("#pauseToggle").getAttribute("aria-checked") !== "true";
    if (on && !(await ask("Закрыть создание новых поздравлений? Уже созданные продолжат открываться.", "Включить паузу"))) return;
    const r = await call("/settings", { method:"POST", body:{ paused:on } });
    if (r.status !== 200) return fail(r);
    setPaused(r.data.paused);
    SHIRIN.toast(r.data.paused ? "Пауза включена" : "Создание поздравлений снова открыто");
  }));

  /* ======================= Картинки для статуса ======================= */
  const LANGS = { kk:"Қазақша", ru:"Русский", en:"English" }, DESIGNS = { full:"Толық фото", frame:"Ақ жиек" };
  const urls = [];
  /* Картинку можно получить только с токеном администратора → загружаем через fetch и показываем как blob */
  async function imageUrl(id, thumb){
    const r = await fetch(`${SHIRIN.API}/admin/status/${id}/image${thumb ? "?thumb=1" : ""}`, { headers:{ Authorization: SHIRIN.auth.token() } });
    if (r.status === 404 || r.status === 401){ const chk = await SHIRIN.api("/admin/settings"); if (chk.status !== 200){ showDenied(); throw STOP; } }
    if (!r.ok) return "";
    const u = URL.createObjectURL(await r.blob()); urls.push(u); return u;
  }
  function sCard(it){
    const img = h("img", { alt:"" });
    const meta = h("figcaption", {}, h("b", { text: it.author ? it.author.email : "Автор удалён" }), h("span", { text: when(it.created, true) }), h("span", { text: `${LANGS[it.lang] || it.lang} · ${DESIGNS[it.design] || it.design}` }));
    const card = h("figure", { class:"st-card", "data-id":it.id },
      h("button", { class:"st-th js-open", type:"button", "aria-label":"Открыть", onclick: () => openStatus(it) }, img), meta,
      h("button", { class:"btn btn-danger js-del", type:"button", onclick: () => sDelete(it) }, "Удалить"));
    imageUrl(it.id, true).then(u => { if (u) img.src = u; }).catch(() => {});
    return card;
  }
  const loadStatus = guard(async () => {
    const st = state.s, grid = $("#sGrid");
    urls.splice(0).forEach(u => URL.revokeObjectURL(u));
    loading(grid); $("#sEmpty").hidden = true;
    const r = await call(`/status?page=${st.page}`);
    if (r.status !== 200){ grid.textContent = ""; return fail(r); }
    grid.replaceChildren(...r.data.items.map(sCard));
    $("#sEmpty").hidden = !!r.data.items.length;
    pager($("#sPager"), r.data, p => { st.page = p; loadStatus(); });
  });
  let curS = null;
  async function openStatus(it){
    try {
      curS = it;
      const dlg = $("#sDlg"), img = $("#sDlg img");
      img.removeAttribute("src");
      const row = (k, v) => [h("dt", { text:k }), h("dd", { text:v })];
      $("#sdDl").replaceChildren(
        ...row("Автор", it.author ? `${it.author.name || "Без имени"} (${it.author.email})` : "удалён"),
        ...row("Создано", when(it.created, true)),
        ...row("Надпись", LANGS[it.lang] || it.lang), ...row("Оформление", DESIGNS[it.design] || it.design), ...row("ID", it.id));
      $("#sDlg .js-block-author").hidden = !it.author || it.author.blocked;
      if (!dlg.open) dlg.showModal();
      const u = await imageUrl(it.id, false);
      if (u){ img.src = u; $("#sDlg .js-download").href = u; }
    } catch(e){ if (e !== STOP) console.error(e); }
  }
  const sDelete = guard(async (it) => {
    if (!(await ask("Удалить эту картинку навсегда?", "Удалить", true))) return;
    const r = await call(`/status/${it.id}`, { method:"DELETE" });
    if (r.status !== 200) return fail(r);
    SHIRIN.toast("Удалено");
    if ($("#sDlg").open) $("#sDlg").close();
    loadStatus();
  });
  $("#sDlg .js-delete").addEventListener("click", () => curS && sDelete(curS));
  $("#sDlg .js-block-author").addEventListener("click", guard(async () => {
    const it = curS; if (!it || !it.author) return;
    if (!(await ask(`Заблокировать ${it.author.email}? Он сразу выйдет из аккаунта и не сможет войти.`, "Заблокировать", true))) return;
    const r = await call(`/users/${it.author.id}/block`, { method:"POST", body:{} });
    if (r.status !== 200) return fail(r);
    SHIRIN.toast("Пользователь заблокирован"); $("#sDlg").close(); loadStatus();
  }));
  $("#sdClose").addEventListener("click", () => $("#sDlg").close());
  $("#sDlg").addEventListener("click", e => { if (e.target === $("#sDlg")) $("#sDlg").close(); });

  /* ======================= Приглашения ======================= */
  function iRow(v){
    const badges = [];
    if (v.hidden) badges.push(h("span", { class:"badge badge-warn", text:"Скрыто" }));
    if (v.author && v.author.blocked) badges.push(h("span", { class:"badge badge-blocked", text:"Автор заблокирован" }));
    const when1 = [v.date, v.time].filter(Boolean).join(" "), where = [v.place, v.address].filter(Boolean).join(", ");
    const extra = [v.age ? `${v.age} лет` : "", v.dress ? `Дресс-код: ${v.dress}` : "", v.phone ? `WhatsApp: +${v.phone}` : "", v.gis ? "есть ссылка 2GIS" : ""].filter(Boolean).join(" · ");
    const meta = [v.author ? `${v.author.name || "Без имени"} · ${v.author.email}` : "Автор неизвестен", when(v.created, true)];
    const open = h("a", { class:"btn btn-ghost", href: SHIRIN.inviteUrl(v.id), target:"_blank", rel:"noopener" }, "Открыть");
    const hide = h("button", { class:"btn btn-ghost js-hide", type:"button", onclick: () => iToggle(v) }, v.hidden ? "Вернуть" : "Скрыть");
    const del = h("button", { class:"btn btn-danger js-del", type:"button", onclick: () => iDelete(v) }, "Удалить");
    return h("div", { class:"adm-row", "data-id":v.id },
      h("div", { class:"th", "aria-hidden":"true" }, h("span", { class:"iv-th" })),
      h("div", { class:"adm-row-body" },
        h("div", { class:"adm-row-title" }, h("b", { text:v.host }), badges),
        h("p", { class:"adm-row-text", text:`${when1} · ${where}` }),
        v.message ? h("p", { class:"adm-row-text", text:v.message }) : null,
        extra ? h("p", { class:"adm-row-text", text:extra }) : null,
        h("div", { class:"adm-row-meta" }, meta.map(m => h("span", { text:m })))),
      h("div", { class:"adm-row-acts" }, open, hide, del));
  }
  const loadInvites = guard(async () => {
    const st = state.i, list = $("#iList");
    loading(list); $("#iEmpty").hidden = true;
    const r = await call(`/invitations?${new URLSearchParams({ q:st.q, page:st.page })}`);
    if (r.status !== 200){ list.textContent = ""; return fail(r); }
    list.replaceChildren(...r.data.items.map(iRow));
    $("#iEmpty").hidden = !!r.data.items.length;
    pager($("#iPager"), r.data, p => { st.page = p; loadInvites(); });
  });
  const iToggle = guard(async (v) => {
    const r = await call(`/invitations/${v.id}/${v.hidden ? "unhide" : "hide"}`, { method:"POST", body:{} });
    if (r.status !== 200) return fail(r);
    SHIRIN.toast(v.hidden ? "Приглашение снова доступно" : "Приглашение скрыто"); loadInvites();
  });
  const iDelete = guard(async (v) => {
    if (!(await ask(`Удалить приглашение «${v.host}» навсегда? Ссылка перестанет открываться.`, "Удалить", true))) return;
    const r = await call(`/invitations/${v.id}`, { method:"DELETE" });
    if (r.status !== 200) return fail(r);
    SHIRIN.toast("Удалено"); loadInvites();
  });
  $("#iForm").addEventListener("submit", e => { e.preventDefault(); state.i.q = $("#iSearch").value.trim(); state.i.page = 1; loadInvites(); });
  $("#iSearch").addEventListener("search", () => { if (!$("#iSearch").value){ state.i.q = ""; state.i.page = 1; loadInvites(); } });

  const LOAD = { overview:loadOverview, greetings:loadGreetings, invites:loadInvites, users:loadUsers, reports:loadReports, status:loadStatus, log:loadLog, settings:loadSettings };

  /* ======================= Запуск ======================= */
  $("#adminLogin .js-login").addEventListener("click", async e => {
    const b = e.currentTarget; b.disabled = true;
    try { await SHIRIN.auth.login("/admin"); }
    catch(err){ b.disabled = false; SHIRIN.toast("Вход через Google сейчас недоступен"); }
  });
  $("#logoutBtn").addEventListener("click", () => { SHIRIN.auth.logout(); location.replace("./"); });

  (async function boot(){
    if (!SHIRIN.API) return showDenied();          // без сервера админки нет
    if (!SHIRIN.auth.user()) return showLogin();
    await SHIRIN.auth.refresh();
    const r = await SHIRIN.api("/admin/settings");
    if (r.status === 401 || !SHIRIN.auth.user()) return showLogin();
    if (r.status !== 200) return showDenied();
    const me = await SHIRIN.api("/me");
    state.me = me.data || null;
    $("#meName").textContent = (state.me && state.me.name) || "Администратор";
    $("#meEmail").textContent = (state.me && state.me.email) || "";
    screen("app");
    addEventListener("hashchange", route);
    route();
    if (state.sec !== "overview") refreshCounts().catch(() => {});
  })();
})();
