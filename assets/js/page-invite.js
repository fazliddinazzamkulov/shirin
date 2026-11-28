/* SHIRIN — invite.html: шақыру редакторы */
(function(){
  "use strict";
  const $ = s => document.querySelector(s);
  const KEYS = ["host", "age", "date", "time", "place", "address", "gis", "dress", "message", "phone"];
  const form = $("#form");
  let started = false, base = "";

  /* Жоба — тек осы браузерде */
  let draft = {};
  try { draft = JSON.parse(localStorage.getItem("shirin_invite_draft") || "{}") || {}; } catch(e){}
  KEYS.forEach(k => { if (draft[k] != null && draft[k] !== "") $("#" + k).value = draft[k]; });
  const current = () => { const o = {}; KEYS.forEach(k => { o[k] = $("#" + k).value; }); return o; };
  const saveDraft = () => { try { localStorage.setItem("shirin_invite_draft", JSON.stringify(current())); } catch(e){} };

  function showErrors(errors){
    KEYS.forEach(k => {
      const el = $(`#${k}Err`); if (!el) return;
      const msg = errors[k]; el.textContent = msg || ""; el.hidden = !msg;
      $("#" + k).setAttribute("aria-invalid", msg ? "true" : "false");
    });
  }

  function preview(){
    const c = current(), age = parseInt(c.age, 10);
    const d = { host: c.host.trim() || "Есіміңіз", message: c.message.trim(), age: age > 0 && age <= 120 ? age : 0 };
    $("#preview").replaceChildren(SHIRIN_INVITE.coverNode(d, "Анвар"));
  }
  form.addEventListener("input", e => {
    saveDraft(); preview();
    if (!started && e.isTrusted){ started = true; SHIRIN.track("create_start", { template:"invite" }); }
    const v = SHIRIN.validateInvite(current()), shown = {};
    if (e.target && e.target.id && $("#" + e.target.id).value && v.errors[e.target.id]) shown[e.target.id] = v.errors[e.target.id];
    showErrors(shown);
  });

  /* ---------- Кіру / келісім (сервер режимінде) ---------- */
  const GATES = ["gateLogin", "gateInApp", "gateConsent", "gatePaused", "gateBlocked"];
  function setGate(id, me){
    GATES.forEach(g => { $("#" + g).hidden = g !== id; });
    $("#submit").hidden = !!id;
    $("#whoami").hidden = !(!id && me);
    if (!id && me) $("#whoName").textContent = me.name || me.email;
  }
  async function gate(){
    if (!SHIRIN.API) return setGate(null);
    const out = () => setGate(SHIRIN.auth.isInApp() ? "gateInApp" : "gateLogin");
    if (!SHIRIN.auth.user()) return out();
    await SHIRIN.auth.refresh();
    const [me, site] = await Promise.all([SHIRIN.api("/me"), SHIRIN.api("/site")]);
    if (me.status === 401 || me.status === 403) return out();
    if (me.status !== 200) return setGate(null);
    if (me.data.blocked) return setGate("gateBlocked");
    if (site.data && site.data.paused) return setGate("gatePaused");
    if (!me.data.consent) return setGate("gateConsent");
    setGate(null, me.data);
  }
  $("#gateLogin .js-login").addEventListener("click", async e => {
    const b = e.currentTarget; b.disabled = true; saveDraft();
    try { await SHIRIN.auth.login("/invite.html"); } catch(err){ b.disabled = false; SHIRIN.toast("Google арқылы кіру әзірге қолжетімсіз."); }
  });
  $("#gateInApp .js-copy-page").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(location.href); SHIRIN.toast("Сілтеме көшірілді. Енді оны браузерге қойыңыз."); } catch(e){ SHIRIN.toast(location.href); }
  });
  $("#consentBtn").addEventListener("click", async e => {
    const b = e.currentTarget; b.disabled = true;
    const r = await SHIRIN.api("/me/consent", { method:"POST", body:{} });
    b.disabled = false;
    if (r.status !== 200) SHIRIN.toast("Сақтау мүмкін болмады. Қайталап көріңіз.");
    gate();
  });
  $("#logoutBtn").addEventListener("click", () => { SHIRIN.auth.logout(); gate(); });

  /* ---------- Жасау ---------- */
  form.addEventListener("submit", async e => {
    e.preventDefault();
    if ($("#submit").hidden) return;
    $("#formErr").hidden = true;
    const v = SHIRIN.validateInvite(current());
    if (!v.ok){ showErrors(v.errors); const first = KEYS.find(k => v.errors[k]); if (first){ setTab("form"); $("#" + first).focus(); } return; }
    const btn = $("#submit"); btn.disabled = true; btn.textContent = "Жасалуда…";
    try {
      const res = await SHIRIN.saveInvite({ ...current(), website: $("#website").value });
      SHIRIN.track("create_complete", { template:"invite" });
      base = res.base; showDone();
      try { localStorage.removeItem("shirin_invite_draft"); } catch(e){}
    } catch(err){
      if (err.status === 401 || err.status === 403){ gate(); return; }
      if (err.errors) showErrors(err.errors);
      $("#formErr").textContent = err.code === "daily_limit" ? "Бүгінгі шектеуге жеттіңіз. Ертең қайталаңыз."
        : err.status === 429 ? "Тым көп сұраныс. Бір минуттан кейін қайталап көріңіз."
        : (err.errors ? "Өрістерді тексеріңіз." : "Сақтау мүмкін болмады. Интернетті тексеріп, қайталап көріңіз.");
      $("#formErr").hidden = false;
    } finally { btn.disabled = false; btn.textContent = "Шақыруды жасау"; }
  });

  /* ---------- Қонақтарға сілтеме ---------- */
  function guestLink(){
    const url = SHIRIN.inviteUrl(base, $("#guest").value);
    $("#guestUrl").value = url;
    const g = SHIRIN.guestName($("#guest").value);
    $("#guestWa").href = `https://wa.me/?text=${encodeURIComponent(`${g ? g + ", с" : "С"}ізді туған күніме шақырамын! Шақыру: ${url}`)}`;
  }
  function showDone(){
    form.hidden = true; $("#done").hidden = false;
    $("#shareUrl").value = SHIRIN.inviteUrl(base);
    $("#openBtn").href = SHIRIN.inviteUrl(base, "Анвар");
    guestLink();
    $("#done").scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block:"start" });
    $("#guest").focus({ preventScroll:true });
  }
  $("#guest").addEventListener("input", guestLink);
  const copy = async (val, btn) => {
    try { await navigator.clipboard.writeText(val); } catch(e){}
    const t = btn.textContent; btn.textContent = "Көшірілді!"; setTimeout(() => { btn.textContent = t; }, 1800);
    SHIRIN.toast("Сілтеме көшірілді");
  };
  $("#guestCopy").addEventListener("click", e => { copy($("#guestUrl").value, e.currentTarget); SHIRIN.track("share_click", { template:"invite", channel:"copy" }); });
  $("#copyBtn").addEventListener("click", e => { copy($("#shareUrl").value, e.currentTarget); SHIRIN.track("share_click", { template:"invite", channel:"copy" }); });
  $("#guestWa").addEventListener("click", () => SHIRIN.track("share_click", { template:"invite", channel:"whatsapp" }));
  $("#againBtn").addEventListener("click", () => { $("#done").hidden = true; form.hidden = false; $("#guest").value = ""; $("#host").focus(); });

  /* Телефондағы қойындылар */
  function setTab(t){
    document.body.dataset.tab = t;
    $("#tabForm").setAttribute("aria-selected", String(t === "form"));
    $("#tabPreview").setAttribute("aria-selected", String(t === "preview"));
  }
  $("#tabForm").addEventListener("click", () => setTab("form"));
  $("#tabPreview").addEventListener("click", () => setTab("preview"));

  preview(); showErrors({}); gate();
})();
