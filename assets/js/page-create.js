/* SHIRIN — create.html бетінің скрипті (CSP үшін бөлек файлда) */
(function(){
  "use strict";
  const $ = s => document.querySelector(s);
  const form = $("#form"), fields = { recipient:$("#recipient"), message:$("#message"), sender:$("#sender") };
  const qs = new URLSearchParams(location.search);
  let tpl = SHIRIN_TEMPLATE_IDS.includes(qs.get("t")) ? qs.get("t") : null;
  let started = false, touched = {};

  /* Жоба — тек осы браузерде (ыңғайлылық үшін) */
  let draft = {};
  try { draft = JSON.parse(localStorage.getItem("shirin_draft") || "{}") || {}; } catch(e){}
  const saveDraft = () => { try { localStorage.setItem("shirin_draft", JSON.stringify(current())); } catch(e){} };
  tpl = tpl || (SHIRIN_TEMPLATE_IDS.includes(draft.template) ? draft.template : SHIRIN_TEMPLATE_IDS[0]);
  fields.recipient.value = draft.recipient || "";
  fields.message.value = draft.message || SHIRIN_MESSAGES[0].text;
  fields.sender.value = draft.sender || "";

  const current = () => ({ template:tpl, recipient:fields.recipient.value, message:fields.message.value, sender:fields.sender.value });

  /* Үлгі таңдау */
  SHIRIN_TEMPLATES.forEach(t => {
    const l = document.createElement("label"); l.className = "pick";
    l.innerHTML = `<input type="radio" name="template" value="${t.id}"${t.id === tpl ? " checked" : ""}><span class="pv"></span><span class="sr-only">${t.name}</span>`;
    renderCard(l.querySelector(".pv"), t.id, {}, { thumb:true });
    $("#picker").append(l);
  });
  $("#picker").addEventListener("change", e => {
    tpl = e.target.value; drawPreview(); saveDraft();
    SHIRIN.track("template_select", { template: tpl, place: "editor" }); markStart();
  });

  /* Дайын мәтіндер */
  SHIRIN_MESSAGES.forEach(m => {
    const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.textContent = m.label; b.dataset.id = m.id;
    b.setAttribute("aria-pressed", String(fields.message.value === m.text));
    b.addEventListener("click", () => { fields.message.value = m.text; onInput(null, true); fields.message.focus(); });
    $("#chips").append(b);
  });

  /* Алдын ала көру */
  function previewData(){ const c = current(); return { recipient: c.recipient.trim() || "Есім", message: c.message.trim(), sender: c.sender.trim() }; }
  function drawPreview(){ renderCard($("#preview"), tpl, previewData()); $("#pickedName").textContent = getTemplate(tpl).name; }
  function refresh(){ updateCard($("#preview"), previewData()); }

  function showErrors(errors){
    for (const k of Object.keys(fields)){
      const msg = errors[k], el = $(`#${k}Err`);
      el.textContent = msg || ""; el.hidden = !msg;
      fields[k].setAttribute("aria-invalid", msg ? "true" : "false");
    }
  }
  function markStart(){ if (!started){ started = true; SHIRIN.track("create_start", { template: tpl }); } }
  function onInput(e, user){
    if (e && e.target && fields[e.target.id]) touched[e.target.id] = true;
    const n = [...fields.message.value].length;
    $("#messageCount").textContent = `${n} / ${SHIRIN.LIMITS.message}`;
    document.querySelectorAll(".chip").forEach(b => b.setAttribute("aria-pressed", String(fields.message.value === SHIRIN_MESSAGES.find(m => m.id === b.dataset.id).text)));
    const v = SHIRIN.validate(current()); const shown = {};
    for (const k in touched) if (v.errors[k] && fields[k].value) shown[k] = v.errors[k];   // жазып жатқанда тек нақты қателер
    showErrors(shown);
    refresh(); saveDraft();
    if (e || user) markStart();             // тек адамның әрекетінен кейін
  }
  form.addEventListener("input", e => onInput(e, true));

  /* ---------- Кіру / келісім / пауза (тек сервер режимінде) ---------- */
  const GATES = ["gateLogin", "gateInApp", "gateConsent", "gatePaused", "gateBlocked"];
  function setGate(id, me){
    GATES.forEach(g => { $("#" + g).hidden = g !== id; });
    $("#submit").hidden = !!id;
    const who = !id && me;
    $("#whoami").hidden = !who;
    if (who) $("#whoName").textContent = me.name || me.email;
  }
  async function gate(){
    if (!SHIRIN.API) return setGate(null);                       // сілтеме режимі (демо): кірусіз
    const signedOut = () => setGate(SHIRIN.auth.isInApp() ? "gateInApp" : "gateLogin");
    if (!SHIRIN.auth.user()) return signedOut();
    await SHIRIN.auth.refresh();
    const [me, site] = await Promise.all([SHIRIN.api("/me"), SHIRIN.api("/site")]);
    if (me.status === 401 || me.status === 403) return signedOut();
    if (me.status !== 200) return setGate(null);                  // желі қатесі: жіберу кезінде хабар шығады
    if (me.data.blocked) return setGate("gateBlocked");
    if (site.data && site.data.paused) return setGate("gatePaused");
    if (!me.data.consent) return setGate("gateConsent");
    setGate(null, me.data);
  }
  $("#gateLogin .js-login").addEventListener("click", async e => {
    const b = e.currentTarget; b.disabled = true; saveDraft();
    try { await SHIRIN.auth.login(location.pathname + location.search); }
    catch(err){ b.disabled = false; SHIRIN.toast("Google арқылы кіру әзірге қолжетімсіз. Кейінірек қайталаңыз."); }
  });
  $("#gateInApp .js-copy-page").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(location.href); SHIRIN.toast("Сілтеме көшірілді. Енді оны браузерге қойыңыз."); }
    catch(e){ SHIRIN.toast(location.href); }
  });
  $("#consentBtn").addEventListener("click", async e => {
    const b = e.currentTarget; b.disabled = true;
    const r = await SHIRIN.api("/me/consent", { method:"POST", body:{} });
    b.disabled = false;
    if (r.status !== 200) SHIRIN.toast("Сақтау мүмкін болмады. Қайталап көріңіз.");
    gate();
  });
  $("#logoutBtn").addEventListener("click", () => { SHIRIN.auth.logout(); gate(); });

  /* Жасау */
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if ($("#submit").hidden) return;                              // кіру/келісім қажет
    $("#formErr").hidden = true;
    const v = SHIRIN.validate(current());
    if (!v.ok){ showErrors(v.errors); const first = Object.keys(fields).find(k => v.errors[k]); if (first){ setTab("form"); fields[first].focus(); } return; }
    const btn = $("#submit"); btn.disabled = true; btn.textContent = "Жасалуда…";
    try {
      const res = await SHIRIN.saveGreeting({ ...current(), website: $("#website").value });
      SHIRIN.track("create_complete", { template: tpl });
      showDone(res.url);
      try { localStorage.removeItem("shirin_draft"); } catch(e){}
    } catch(err){
      if (err.status === 401 || err.status === 403){ gate(); return; }   // сессия бітті / келісім / пауза / бұғат
      if (err.errors) showErrors(err.errors);
      $("#formErr").textContent = err.code === "daily_limit" ? "Бүгінгі шектеуге жеттіңіз: тәулігіне 30 құттықтау. Ертең қайталаңыз."
        : err.status === 429 ? "Тым көп сұраныс. Бір минуттан кейін қайталап көріңіз."
        : (err.errors ? "Өрістерді тексеріңіз." : "Сақтау мүмкін болмады. Интернетті тексеріп, қайталап көріңіз.");
      $("#formErr").hidden = false;
    } finally { btn.disabled = false; btn.textContent = "Құттықтауды жасау"; }
  });

  /* Бөлісу */
  function showDone(url){
    form.hidden = true; $("#done").hidden = false;
    $("#shareUrl").value = url;
    const pv = new URL(url); pv.searchParams.set("p", "1"); $("#openBtn").href = pv.href;   // автордың алдын ала көруі
    const text = `Сізге арнайы туған күн құттықтауы бар! Ашып көріңіз: ${url}`;
    $("#waBtn").href = `https://wa.me/?text=${encodeURIComponent(text)}`;
    const gift = `Сәлеметсіз бе! Құттықтауға 4990 ₸ сыйлық қосқым келеді.\nҚұттықтау: ${url}`;
    $("#giftBtn").href = `https://wa.me/77759018100?text=${encodeURIComponent(gift)}`;
    $("#nativeBtn").hidden = !navigator.share;
    $("#done").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block:"start" });
    $("#done h2").setAttribute("tabindex", "-1"); $("#done h2").focus({ preventScroll:true });
  }
  $("#copyBtn").addEventListener("click", async () => {
    const url = $("#shareUrl").value;
    try { await navigator.clipboard.writeText(url); } catch(e){ $("#shareUrl").select(); document.execCommand && document.execCommand("copy"); }
    $("#copyBtn").textContent = "Көшірілді!"; setTimeout(() => $("#copyBtn").textContent = "Көшіру", 2000);
    SHIRIN.toast("Сілтеме көшірілді"); SHIRIN.track("share_click", { template: tpl, channel: "copy" });
  });
  $("#waBtn").addEventListener("click", () => SHIRIN.track("share_click", { template: tpl, channel: "whatsapp" }));
  $("#giftBtn").addEventListener("click", () => SHIRIN.track("cta_click", { template: tpl, place: "gift" }));
  $("#storyBtn").addEventListener("click", () => { const v = SHIRIN.validate(current()); if (v.ok) SHIRIN_STORY.open(v.data); });
  $("#nativeBtn").addEventListener("click", async () => {
    SHIRIN.track("share_click", { template: tpl, channel: "native" });
    try { await navigator.share({ title: "Туған күн құттықтауы", text: "Сізге арнайы туған күн құттықтауы бар!", url: $("#shareUrl").value }); }
    catch(e){ if (e && e.name !== "AbortError") SHIRIN.toast("Бөлісу мүмкін болмады. Сілтемені көшіріңіз."); }
  });
  $("#againBtn").addEventListener("click", () => {
    $("#done").hidden = true; form.hidden = false; started = false; touched = {};
    fields.recipient.value = ""; fields.sender.value = ""; fields.message.value = SHIRIN_MESSAGES[0].text;
    onInput(null, false); showErrors({}); fields.recipient.focus();
  });

  /* Телефондағы қойындылар */
  function setTab(t){
    document.body.dataset.tab = t;
    $("#tabForm").setAttribute("aria-selected", String(t === "form"));
    $("#tabPreview").setAttribute("aria-selected", String(t === "preview"));
  }
  $("#tabForm").addEventListener("click", () => setTab("form"));
  $("#tabPreview").addEventListener("click", () => setTab("preview"));

  drawPreview(); onInput(null, false); showErrors({}); gate();
})();
