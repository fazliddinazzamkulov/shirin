/* =========================================================================
   SHIRIN — жалпы модуль: баптау, сақтау/жүктеу, тексеру, аналитика, хабарлама
   Екі режим:
     api  — shirin.day / shirin.kz (және жергілікті PocketBase :8090): құттықтау
            серверде сақталады, сілтеме қысқа (/g/<id>).
     link — GitHub Pages және басқа статикалық хостинг: сервер жоқ, құттықтау
            сілтеменің өзінде сақталады (#d=…). Сілтеме кез келген құрылғыда ашылады.
   ========================================================================= */
(function(){
  "use strict";
  const host = location.hostname;
  const PROD = /(^|\.)shirin\.(day|kz)$/.test(host);
  const LOCAL_PB = location.port === "8090";
  const API = (PROD || LOCAL_PB) ? "/api/shirin" : "";
  const BASE = new URL(".", location.href);           // беттің папкасы (GitHub Pages: /shirin/)

  const LIMITS = { recipient:40, message:400, sender:40 };
  const MSG = {
    recipient:"Алушының есімін жазыңыз",
    message:"Құттықтау мәтінін жазыңыз",
    long: n => `Тым ұзын: ең көбі ${n} таңба`,
    link:"Мәтінге сілтеме қосуға болмайды"
  };

  /* Басқару таңбаларын алып тастау, бос орындарды ретке келтіру */
  const tidy = (s, multiline) => {
    let v = String(s == null ? "" : s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "");
    v = multiline ? v.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n") : v.replace(/\s+/g, " ");
    return v.trim();
  };
  const hasLink = s => /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|ru|kz|net|org|xyz|top|io)\b)/i.test(s);

  /* Тексеру: { ok, data, errors } — серверде де дәл осындай ережелер */
  function validate(input){
    const d = {
      template: (window.SHIRIN_TEMPLATE_IDS || []).includes(input.template) ? input.template : "peony",
      recipient: tidy(input.recipient), message: tidy(input.message, true), sender: tidy(input.sender)
    };
    const e = {};
    if (!d.recipient) e.recipient = MSG.recipient; else if ([...d.recipient].length > LIMITS.recipient) e.recipient = MSG.long(LIMITS.recipient);
    if (!d.message) e.message = MSG.message; else if ([...d.message].length > LIMITS.message) e.message = MSG.long(LIMITS.message);
    if ([...d.sender].length > LIMITS.sender) e.sender = MSG.long(LIMITS.sender);
    for (const k of ["recipient", "message", "sender"]) if (!e[k] && hasLink(d[k])) e[k] = MSG.link;
    return { ok: !Object.keys(e).length, data: d, errors: e };
  }

  /* UTF-8 ↔ base64url (сілтемедегі құттықтау) */
  const b64e = s => { const b = new TextEncoder().encode(s); let bin = ""; b.forEach(x => bin += String.fromCharCode(x)); return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, ""); };
  const b64d = s => { const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/")); return new TextDecoder().decode(Uint8Array.from(bin, c => c.charCodeAt(0))); };

  async function saveGreeting(input){
    const v = validate(input);
    if (!v.ok) { const err = new Error("invalid"); err.errors = v.errors; throw err; }
    const g = v.data;
    if (API){
      const r = await fetch(`${API}/greetings`, { method:"POST", headers:{ "Content-Type":"application/json" },
        body: JSON.stringify({ template:g.template, recipient:g.recipient, message:g.message, sender:g.sender, website:input.website || "" }) });
      let body = {}; try { body = await r.json(); } catch(e){}
      if (!r.ok){ const err = new Error(body.message || "save failed"); err.status = r.status; err.errors = body.errors; throw err; }
      const url = PROD ? `${location.origin}/g/${body.id}` : new URL(`g.html?id=${body.id}`, BASE).href;
      return { id: body.id, url, stored: "server" };
    }
    const payload = b64e(JSON.stringify({ v:1, t:g.template, r:g.recipient, m:g.message, s:g.sender }));
    return { id: null, url: new URL(`g.html#d=${payload}`, BASE).href, stored: "link" };
  }

  /* Құттықтау бетіне: /g/<id>, ?id=<id> немесе #d=… */
  async function loadGreeting(){
    const m = location.pathname.match(/\/g\/([a-z0-9]{10,24})\/?$/);
    const id = (m && m[1]) || new URLSearchParams(location.search).get("id");
    if (id && API){
      if (!/^[a-z0-9]{10,24}$/.test(id)) return { state:"missing" };
      try {
        const r = await fetch(`${API}/greetings/${id}`, { headers:{ Accept:"application/json" } });
        if (r.status === 404) return { state:"missing" };
        if (!r.ok) return { state:"error" };
        const d = await r.json(); const v = validate(d);
        return v.ok ? { state:"ok", data: v.data } : { state:"missing" };
      } catch(e){ return { state:"error" }; }
    }
    const h = location.hash.match(/^#d=([A-Za-z0-9_-]{4,6000})$/);
    if (h){
      try { const o = JSON.parse(b64d(h[1])); const v = validate({ template:o.t, recipient:o.r, message:o.m, sender:o.s }); return v.ok ? { state:"ok", data: v.data } : { state:"missing" }; }
      catch(e){ return { state:"missing" }; }
    }
    return { state:"missing" };
  }

  /* ---------- Аналитика: аты-жөн мен мәтін жіберілмейді ---------- */
  const EVENTS = ["home_view", "cta_click", "template_select", "create_start", "create_complete", "share_click", "greeting_view"];
  function sid(){
    try { let s = sessionStorage.getItem("shirin_sid"); if (!s){ s = crypto.getRandomValues(new Uint32Array(3)).reduce((a, x) => a + x.toString(36), ""); sessionStorage.setItem("shirin_sid", s); } return s; }
    catch(e){ return ""; }
  }
  function track(name, props){
    if (!EVENTS.includes(name)) return;
    const p = props || {};
    const ev = { name, template: p.template || "", channel: p.channel || "", place: p.place || "", greeting: p.greeting || "", sid: sid() };
    if (!API){ if (/[?&]debug=1/.test(location.search)) console.info("[shirin] event", ev); return; }
    const body = JSON.stringify(ev);
    try { if (navigator.sendBeacon && navigator.sendBeacon(`${API}/events`, new Blob([body], { type:"application/json" }))) return; } catch(e){}
    fetch(`${API}/events`, { method:"POST", headers:{ "Content-Type":"application/json" }, body, keepalive:true }).catch(() => {});
  }

  /* ---------- Хабарлама ---------- */
  let tt = 0;
  function toast(msg){
    let el = document.querySelector(".toast");
    if (!el){ el = document.createElement("div"); el.className = "toast"; el.setAttribute("role", "status"); document.body.append(el); }
    el.textContent = msg; el.classList.add("show"); clearTimeout(tt); tt = setTimeout(() => el.classList.remove("show"), 2600);
  }

  /* Үстіңгі жолақтың сызығы айналдырғанда */
  addEventListener("scroll", () => { const h = document.querySelector(".site-header"); if (h) h.classList.toggle("scrolled", scrollY > 8); }, { passive:true });

  window.SHIRIN = { API, PROD, LIMITS, validate, saveGreeting, loadGreeting, track, toast };
})();
