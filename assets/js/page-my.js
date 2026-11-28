/* SHIRIN — my.html: «Менің құттықтауларым» */
(function(){
  "use strict";
  const $ = s => document.querySelector(s);
  const MONTHS = ["қаңтар", "ақпан", "наурыз", "сәуір", "мамыр", "маусым", "шілде", "тамыз", "қыркүйек", "қазан", "қараша", "желтоқсан"];
  const fmt = s => { const d = new Date(String(s).replace(" ", "T")); return isNaN(d) ? "" : `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`; };

  function signedOut(){
    ["#invHead", "#invList", "#invEmpty"].forEach(k => { $(k).hidden = true; });
    $("#account").hidden = true; $("#myList").hidden = true; $("#myEmpty").hidden = true; $("#danger").hidden = true;
    $(SHIRIN.auth.isInApp() ? "#gateInApp" : "#gateLogin").hidden = false;
  }

  function item(g){
    const li = document.createElement("li"); li.className = "mg-item";
    const th = document.createElement("div"); th.className = "th";
    renderCard(th, g.template, { recipient:g.recipient, message:"", sender:"" }, { thumb:true });
    const body = document.createElement("div"); body.className = "mg-body";
    const name = document.createElement("b"); name.textContent = g.recipient;
    const meta = document.createElement("div"); meta.className = "mg-meta";
    const date = document.createElement("span"); date.textContent = fmt(g.created);
    const tpl = document.createElement("span"); tpl.textContent = (getTemplate(g.template) || {}).name || "";
    meta.append(date, tpl);
    if (g.hidden){ const b = document.createElement("span"); b.className = "badge"; b.textContent = "Әкімші жасырған"; meta.append(b); }
    const acts = document.createElement("div"); acts.className = "mg-acts";
    const url = SHIRIN.greetingUrl(g.id);
    const copy = document.createElement("button"); copy.type = "button"; copy.className = "btn btn-ghost js-copy"; copy.textContent = "Көшіру";
    copy.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(url); SHIRIN.toast("Сілтеме көшірілді"); } catch(e){ SHIRIN.toast(url); }
    });
    const open = document.createElement("a"); open.className = "btn btn-ghost"; open.textContent = "Ашу"; open.target = "_blank"; open.rel = "noopener";
    const pv = new URL(url); pv.searchParams.set("p", "1"); open.href = pv.href;
    const del = document.createElement("button"); del.type = "button"; del.className = "btn btn-danger js-del"; del.textContent = "Жою";
    del.addEventListener("click", async () => {
      if (!confirm(`«${g.recipient}» құттықтауын жою керек пе? Сілтеме ашылмай қалады.`)) return;
      del.disabled = true;
      const r = await SHIRIN.api(`/my/greetings/${g.id}`, { method:"DELETE" });
      if (r.status === 204 || r.status === 404){ li.remove(); if (!$("#myList").children.length){ $("#myList").hidden = true; $("#myEmpty").hidden = false; } SHIRIN.toast("Жойылды"); }
      else { del.disabled = false; SHIRIN.toast("Жою мүмкін болмады. Қайталап көріңіз."); }
    });
    acts.append(copy, open, del);
    body.append(name, meta, acts);
    li.append(th, body);
    return li;
  }

  const fmtDay = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ""); return m ? `${+m[3]} ${MONTHS[+m[2] - 1]} ${m[1]}` : ""; };
  function invItem(v){
    const li = document.createElement("li"); li.className = "mg-item";
    const th = document.createElement("div"); th.className = "th"; const pic = document.createElement("span"); pic.className = "iv-th"; th.append(pic);
    const body = document.createElement("div"); body.className = "mg-body";
    const name = document.createElement("b"); name.textContent = v.host;
    const meta = document.createElement("div"); meta.className = "mg-meta";
    const date = document.createElement("span"); date.textContent = fmtDay(v.date);
    const place = document.createElement("span"); place.textContent = v.place;
    meta.append(date, place);
    if (v.hidden){ const b = document.createElement("span"); b.className = "badge"; b.textContent = "Әкімші жасырған"; meta.append(b); }
    const acts = document.createElement("div"); acts.className = "mg-acts";
    const url = SHIRIN.inviteUrl(v.id);
    const copy = document.createElement("button"); copy.type = "button"; copy.className = "btn btn-ghost js-copy"; copy.textContent = "Көшіру";
    copy.addEventListener("click", async () => {
      try { await navigator.clipboard.writeText(url); SHIRIN.toast("Сілтеме көшірілді"); } catch(e){ SHIRIN.toast(url); }
    });
    const open = document.createElement("a"); open.className = "btn btn-ghost"; open.textContent = "Ашу"; open.target = "_blank"; open.rel = "noopener"; open.href = url;
    const del = document.createElement("button"); del.type = "button"; del.className = "btn btn-danger js-del"; del.textContent = "Жою";
    del.addEventListener("click", async () => {
      if (!confirm("Шақыруды жою керек пе? Сілтеме ашылмай қалады.")) return;
      del.disabled = true;
      const r = await SHIRIN.api(`/my/invitations/${v.id}`, { method:"DELETE" });
      if (r.status === 204 || r.status === 404){ li.remove(); if (!$("#invList").children.length){ $("#invList").hidden = true; $("#invEmpty").hidden = false; } SHIRIN.toast("Жойылды"); }
      else { del.disabled = false; SHIRIN.toast("Жою мүмкін болмады. Қайталап көріңіз."); }
    });
    acts.append(copy, open, del);
    body.append(name, meta, acts);
    li.append(th, body);
    return li;
  }

  async function load(){
    if (!SHIRIN.API || !SHIRIN.auth.user()) return signedOut();
    await SHIRIN.auth.refresh();
    const me = await SHIRIN.api("/me");
    if (me.status === 401 || me.status === 403) return signedOut();
    if (me.status !== 200){ $("#myErr").textContent = "Жүктеу мүмкін болмады. Интернетті тексеріп, бетті жаңартыңыз."; $("#myErr").hidden = false; return; }
    $("#account").hidden = false; $("#danger").hidden = false;
    $("#accName").textContent = me.data.name || "—"; $("#accEmail").textContent = me.data.email;
    const [list, inv] = await Promise.all([SHIRIN.api("/my/greetings"), SHIRIN.api("/my/invitations")]);
    const items = (list.data && list.data.items) || [];
    const ul = $("#myList"); ul.textContent = "";
    items.forEach(g => ul.append(item(g)));
    ul.hidden = !items.length; $("#myEmpty").hidden = !!items.length;
    const invs = (inv.data && inv.data.items) || [];
    const il = $("#invList"); il.textContent = "";
    invs.forEach(v => il.append(invItem(v)));
    $("#invHead").hidden = false; il.hidden = !invs.length; $("#invEmpty").hidden = !!invs.length;
  }

  $("#gateLogin .js-login").addEventListener("click", async e => {
    const b = e.currentTarget; b.disabled = true;
    try { await SHIRIN.auth.login("/my.html"); }
    catch(err){ b.disabled = false; SHIRIN.toast("Google арқылы кіру әзірге қолжетімсіз. Кейінірек қайталаңыз."); }
  });
  $("#gateInApp .js-copy-page").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(location.href); SHIRIN.toast("Сілтеме көшірілді. Енді оны браузерге қойыңыз."); } catch(e){ SHIRIN.toast(location.href); }
  });
  $("#logoutBtn").addEventListener("click", () => { SHIRIN.auth.logout(); location.href = "./"; });
  $("#deleteAcc").addEventListener("click", async e => {
    if (!confirm("Аккаунт пен барлық құттықтауларыңыз біржола жойылады. Жалғастырасыз ба?")) return;
    const b = e.currentTarget; b.disabled = true;
    const r = await SHIRIN.api("/me", { method:"DELETE" });
    if (r.status === 204){ SHIRIN.auth.logout(); location.href = "./"; }
    else { b.disabled = false; SHIRIN.toast("Жою мүмкін болмады. Қайталап көріңіз."); }
  });

  load();
})();
