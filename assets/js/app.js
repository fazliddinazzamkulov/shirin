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

  /* ---------- Кіру (Google, PocketBase OAuth2) ----------
     Сессия: localStorage "shirin_auth" = { token, record:{id,name,email}, ts }.
     Google-ға кетер алдында state/verifier сақталады: localStorage "shirin_oauth". */
  const REDIRECT = `${location.origin}/auth.html`;
  const store = {
    get(k){ try { return JSON.parse(localStorage.getItem(k) || "null"); } catch(e){ return null; } },
    set(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} },
    del(k){ try { localStorage.removeItem(k); } catch(e){} }
  };
  const session = () => { const s = store.get("shirin_auth"); return s && typeof s.token === "string" && s.record && s.record.id ? s : null; };
  const auth = {
    user(){ const s = session(); return s ? { id:s.record.id, name:s.record.name || "", email:s.record.email || "" } : null; },
    token(){ const s = session(); return s ? s.token : ""; },
    set(token, record){ store.set("shirin_auth", { token, record:{ id:record.id, name:record.name || "", email:record.email || "" }, ts:Date.now() }); },
    logout(){ store.del("shirin_auth"); },
    /* Google кіруді бұғаттайтын ішкі браузерлер (WhatsApp, Instagram, Facebook, Telegram, Android WebView) */
    isInApp(ua){ return /FBAN|FBAV|FB_IAB|Instagram|WhatsApp|Line\/|Telegram|MicroMessenger|; wv\)/i.test(ua == null ? (navigator.userAgent || "") : ua); },
    /* Тек осы сайттағы салыстырмалы жол */
    safeReturn(p){ p = String(p || ""); return /^\/(?![\/\\])[^\s]*$/.test(p) ? p : "/"; },
    async login(returnTo){
      const r = await fetch("/api/collections/users/auth-methods", { headers:{ Accept:"application/json" } });
      const m = r.ok ? await r.json() : {};
      const p = ((m.oauth2 && m.oauth2.enabled && m.oauth2.providers) || []).find(x => x.name === "google");
      if (!p) throw new Error("google_unavailable");
      store.set("shirin_oauth", { state:p.state, verifier:p.codeVerifier, returnTo:auth.safeReturn(returnTo), ts:Date.now() });
      location.assign(p.authURL + encodeURIComponent(REDIRECT));
    },
    async finish(){
      const q = new URLSearchParams(location.search);
      const saved = store.get("shirin_oauth"); store.del("shirin_oauth");
      const returnTo = auth.safeReturn(saved && saved.returnTo);
      if (q.get("error")) return { ok:false, error:"cancelled", returnTo };
      if (!saved || !q.get("code") || q.get("state") !== saved.state || Date.now() - saved.ts > 15 * 60e3) return { ok:false, error:"state", returnTo };
      let r, d = {};
      try {
        r = await fetch("/api/collections/users/auth-with-oauth2", { method:"POST", headers:{ "Content-Type":"application/json", Accept:"application/json" },
          body: JSON.stringify({ provider:"google", code:q.get("code"), codeVerifier:saved.verifier, redirectURL:REDIRECT }) });
        try { d = await r.json(); } catch(e){}
      } catch(e){ return { ok:false, error:"network", returnTo }; }
      if (!r.ok) return { ok:false, error: r.status === 403 ? "blocked" : "failed", returnTo };
      auth.set(d.token, d.record);
      return { ok:true, returnTo };
    },
    /* Токенді күніне бір рет жаңарту (7 күн жарамды) */
    async refresh(){
      const s = session(); if (!s || Date.now() - (s.ts || 0) < 864e5) return;
      try {
        const r = await fetch("/api/collections/users/auth-refresh", { method:"POST", headers:{ Authorization:s.token, Accept:"application/json" } });
        if (r.status === 401 || r.status === 403) return auth.logout();
        if (r.ok){ const d = await r.json(); auth.set(d.token, d.record); }
      } catch(e){}
    }
  };

  /* Сервер сұранысы: { status, data }; 401 → сессия жабылады */
  async function api(path, opts){
    const o = opts || {};
    const h = { Accept:"application/json" };
    if (o.body !== undefined) h["Content-Type"] = "application/json";
    const t = auth.token(); if (t) h.Authorization = t;
    let r;
    try { r = await fetch(path.indexOf("/api/") === 0 ? path : `${API}${path}`, { method:o.method || "GET", headers:h, body: o.body === undefined ? undefined : JSON.stringify(o.body) }); }
    catch(e){ return { status:0, data:null }; }
    let data = null; try { data = await r.json(); } catch(e){}
    if (r.status === 401 && t) auth.logout();
    return { status:r.status, data };
  }

  /* Құттықтау сілтемесі: сайтта /g/<id>, жергілікті серверде g.html?id=<id> */
  const greetingUrl = id => PROD ? `${location.origin}/g/${id}` : new URL(`g.html?id=${id}`, BASE).href;

  async function saveGreeting(input){
    const v = validate(input);
    if (!v.ok) { const err = new Error("invalid"); err.errors = v.errors; throw err; }
    const g = v.data;
    if (API){
      const r = await api("/greetings", { method:"POST", body:{ template:g.template, recipient:g.recipient, message:g.message, sender:g.sender, website:input.website || "" } });
      const body = r.data || {};
      if (r.status !== 201){ const err = new Error(body.message || "save failed"); err.status = r.status; err.code = body.message; err.errors = body.errors; throw err; }
      const url = greetingUrl(body.id);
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
        return v.ok ? { state:"ok", data: Object.assign({}, v.data, { gift: d.gift === true }) } : { state:"missing" };
      } catch(e){ return { state:"error" }; }
    }
    const h = location.hash.match(/^#d=([A-Za-z0-9_-]{4,6000})$/);
    if (h){
      try { const o = JSON.parse(b64d(h[1])); const v = validate({ template:o.t, recipient:o.r, message:o.m, sender:o.s }); return v.ok ? { state:"ok", data: v.data } : { state:"missing" }; }
      catch(e){ return { state:"missing" }; }
    }
    return { state:"missing" };
  }

  /* ---------- Шақыру (invite.html → i.html) — серверде де дәл осындай ережелер ---------- */
  const INVITE_LIMITS = { host:40, place:80, address:120, dress:60, message:300, gis:300, guest:40 };
  const GIS_RE = /^https:\/\/((www|m)\.)?(2gis\.(kz|ru|com)|go\.2gis\.com)(\/[^\s"'<>]*)?$/i;
  const runes = s => [...s].length;
  function validDate(s){
    if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
    const [y, m, d] = s.split("-").map(Number), dt = new Date(Date.UTC(y, m - 1, d));
    return y >= 2024 && y <= 2100 && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
  }
  function validateInvite(input){
    const d = {
      template:"classic", host: tidy(input.host), place: tidy(input.place), address: tidy(input.address), dress: tidy(input.dress),
      message: tidy(input.message, true), gis: String(input.gis == null ? "" : input.gis).trim(),
      date: String(input.date || "").trim(), time: String(input.time || "").trim(),
      age: input.age === "" || input.age == null ? 0 : Number(input.age),
      phone: String(input.phone == null ? "" : input.phone).replace(/[\s()\-]/g, "")
    };
    const e = {};
    if (!d.host) e.host = "Есіміңізді жазыңыз";
    if (!d.place) e.place = "Өтетін орнын жазыңыз";
    for (const k of ["host", "place", "address", "dress", "message"]){
      if (!e[k] && runes(d[k]) > INVITE_LIMITS[k]) e[k] = MSG.long(INVITE_LIMITS[k]);
      if (!e[k] && hasLink(d[k])) e[k] = MSG.link;
    }
    if (!validDate(d.date)) e.date = "Күнін таңдаңыз";
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(d.time)) e.time = "Уақытын таңдаңыз";
    if (!Number.isInteger(d.age) || d.age < 0 || d.age > 120) e.age = "Жасын дұрыс жазыңыз";
    if (d.gis && (d.gis.length > INVITE_LIMITS.gis || !GIS_RE.test(d.gis))) e.gis = "Тек 2GIS сілтемесі (https://2gis.kz/…)";
    if (d.phone){
      if (/^\+?7\d{10}$/.test(d.phone)) d.phone = d.phone.replace(/^\+/, "");
      else if (/^8\d{10}$/.test(d.phone)) d.phone = "7" + d.phone.slice(1);
      else e.phone = "Нөмірді +7 777 123 45 67 түрінде жазыңыз";
    }
    return { ok: !Object.keys(e).length, data: d, errors: e };
  }
  /* Қонақтың есімі сілтемеде (?g=…), серверде сақталмайды */
  function guestName(raw){
    const g = tidy(raw || "");
    return g && runes(g) <= INVITE_LIMITS.guest && !hasLink(g) ? g : "";
  }
  const inviteUrl = (idOrHash, guest) => {
    let u;
    if (idOrHash.indexOf("#") === 0) u = new URL(`i.html${idOrHash}`, BASE);
    else u = PROD ? new URL(`/i/${idOrHash}`, location.origin) : new URL(`i.html?id=${idOrHash}`, BASE);
    const g = guestName(guest); if (g) u.searchParams.set("g", g);
    return u.href;
  };
  const INVITE_KEYS = ["host", "age", "date", "time", "place", "address", "gis", "dress", "message", "phone"];
  async function saveInvite(input){
    const v = validateInvite(input);
    if (!v.ok){ const err = new Error("invalid"); err.errors = v.errors; throw err; }
    if (API){
      const body = { template:"classic", website: input.website || "" }; INVITE_KEYS.forEach(k => { body[k] = v.data[k]; });
      const r = await api("/invitations", { method:"POST", body });
      const d = r.data || {};
      if (r.status !== 201){ const err = new Error(d.message || "save failed"); err.status = r.status; err.code = d.message; err.errors = d.errors; throw err; }
      return { id: d.id, url: inviteUrl(d.id), base: d.id, stored:"server" };
    }
    const o = { v:1 }; INVITE_KEYS.forEach(k => { o[k] = v.data[k]; });
    const hash = `#d=${b64e(JSON.stringify(o))}`;
    return { id:null, url: inviteUrl(hash), base: hash, stored:"link" };
  }
  async function loadInvite(){
    const m = location.pathname.match(/\/i\/([a-z0-9]{10,24})\/?$/);
    const id = (m && m[1]) || new URLSearchParams(location.search).get("id");
    const guest = guestName(new URLSearchParams(location.search).get("g"));
    if (id && API){
      if (!/^[a-z0-9]{10,24}$/.test(id)) return { state:"missing" };
      try {
        const r = await fetch(`${API}/invitations/${id}`, { headers:{ Accept:"application/json" } });
        if (r.status === 404) return { state:"missing" };
        if (!r.ok) return { state:"error" };
        const v = validateInvite(await r.json());
        return v.ok ? { state:"ok", data: v.data, id, guest } : { state:"missing" };
      } catch(e){ return { state:"error" }; }
    }
    const h = location.hash.match(/^#d=([A-Za-z0-9_-]{4,8000})$/);
    if (h){
      try { const v = validateInvite(JSON.parse(b64d(h[1]))); return v.ok ? { state:"ok", data: v.data, id:null, guest } : { state:"missing" }; }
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

  /* Үстіңгі жолақ: кірмеген — «Кіру», кірген — «Кабинет» */
  addEventListener("DOMContentLoaded", () => {
    const on = !!(API && auth.user());
    document.querySelectorAll("[data-auth-link]").forEach(el => { el.hidden = !on; });
    document.querySelectorAll("[data-login]").forEach(el => { el.hidden = on; });
  });
  document.addEventListener("click", async e => {
    const b = e.target.closest && e.target.closest("[data-login]");
    if (!b) return;
    if (!API) return toast("Кіру shirin.day сайтында жұмыс істейді");
    if (auth.isInApp()) return toast("Google арқылы кіру үшін сайтты Chrome немесе Safari-де ашыңыз");
    b.disabled = true;
    try { await auth.login(location.pathname + location.search); }
    catch(err){ b.disabled = false; toast("Google арқылы кіру әзірге қолжетімсіз. Кейінірек қайталаңыз."); }
  });

  window.SHIRIN = { API, PROD, LIMITS, INVITE_LIMITS, REDIRECT, greetingUrl, inviteUrl, guestName, validate, validateInvite, saveInvite, loadInvite, saveGreeting, loadGreeting, track, toast, auth, api };
})();
