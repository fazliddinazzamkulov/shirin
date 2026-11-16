/* =========================================================================
   SHIRIN — status.html: досыңның фотосы + әдемі «Туған күніңмен!» жазуы.
   Сурет 1080×1920 (WhatsApp статусы / Instagram сторис). Фото серверге жүктелмейді:
   бәрі браузердегі canvas-та салынады.
   ========================================================================= */
(function(){
  "use strict";
  const $ = s => document.querySelector(s);
  const W = 1080, H = 1920;
  const FONT = '"Shirin Nueva", "Cormorant Garamond", serif';
  const TEXT = { kk:["Туған", "күніңмен!"], ru:["С днём", "рождения!"], en:["Happy", "Birthday"] };
  const canvas = $("#stCanvas"), ctx = canvas.getContext("2d");
  const st = { img:null, lang:"kk", design:"full", zoom:1, ox:0, oy:0 };
  const deco = {};

  function loadImg(src){ return new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; }); }
  const ready = Promise.all([
    document.fonts && document.fonts.load(`120px ${FONT}`).catch(() => {}),
    loadImg("assets/bordo/ribbon-white.webp").then(i => { deco.ribbon = i; }).catch(() => {}),
    loadImg("assets/bordo/bow.webp").then(i => { deco.bow = i; }).catch(() => {})
  ]);

  /* Фото аймағына «cover» + қолданушының жылжытуы мен үлкейтуі */
  function drawPhoto(x, y, w, h){
    const img = st.img, base = Math.max(w / img.naturalWidth, h / img.naturalHeight), s = base * st.zoom;
    const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    const maxX = (dw - w) / 2, maxY = (dh - h) / 2;
    st.ox = Math.max(-maxX, Math.min(maxX, st.ox)); st.oy = Math.max(-maxY, Math.min(maxY, st.oy));
    ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip();
    ctx.drawImage(img, x + (w - dw) / 2 + st.ox, y + (h - dh) / 2 + st.oy, dw, dh);
    ctx.restore();
  }
  function roundRect(x, y, w, h, r){ ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  /* Екі жолдық жазу: ені maxW-ға сыяды */
  function lettering(cx, top, maxW, maxH, color, shadow){
    const lines = TEXT[st.lang];
    let size = 200;
    ctx.font = `${size}px ${FONT}`;
    const widest = Math.max(...lines.map(l => ctx.measureText(l).width));
    size = Math.min(size, Math.floor(size * maxW / widest), Math.floor(maxH / 2.15));
    ctx.font = `${size}px ${FONT}`;
    ctx.fillStyle = color; ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    if (shadow){ ctx.shadowColor = "rgba(20,8,6,.45)"; ctx.shadowBlur = 26; ctx.shadowOffsetY = 4; }
    const lh = size * 1.02;
    lines.forEach((l, i) => ctx.fillText(l, cx, top + size * 0.82 + i * lh));
    ctx.shadowColor = "transparent"; ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
    return top + size * 0.82 + lh + size * 0.3;
  }

  function render(){
    ctx.clearRect(0, 0, W, H);
    if (st.design === "full"){
      drawPhoto(0, 0, W, H);
      const g = ctx.createLinearGradient(0, 980, 0, H);
      g.addColorStop(0, "rgba(20,8,6,0)"); g.addColorStop(.55, "rgba(20,8,6,.42)"); g.addColorStop(1, "rgba(20,8,6,.62)");
      ctx.fillStyle = g; ctx.fillRect(0, 980, W, H - 980);
      ctx.strokeStyle = "rgba(255,255,255,.75)"; ctx.lineWidth = 3; ctx.strokeRect(44, 44, W - 88, H - 88);
      const bottom = lettering(W / 2, 1130, 820, 400, "#FFFFFF", true);
      if (deco.ribbon) ctx.drawImage(deco.ribbon, W / 2 - 190, Math.min(bottom + 40, 1620), 380, 380 * deco.ribbon.naturalHeight / deco.ribbon.naturalWidth);
      ctx.fillStyle = "rgba(255,255,255,.7)"; ctx.font = "500 30px Inter, system-ui, sans-serif"; ctx.textAlign = "center";
      ctx.fillText("shirin.day", W / 2, H - 76);
    } else {
      ctx.fillStyle = "#FFFDF9"; ctx.fillRect(0, 0, W, H);
      const x = 110, y = 270, w = W - 220, h = 1060;
      ctx.save(); roundRect(x, y, w, h, 46); ctx.clip(); drawPhoto(x, y, w, h); ctx.restore();
      ctx.strokeStyle = "#842D32"; ctx.lineWidth = 3; roundRect(x - 22, y - 22, w + 44, h + 44, 60); ctx.stroke();
      if (deco.bow){ const bw = 220, bh = bw * deco.bow.naturalHeight / deco.bow.naturalWidth; ctx.drawImage(deco.bow, W / 2 - bw / 2, y - bh * 0.62, bw, bh); }
      lettering(W / 2, 1390, 800, 360, "#842D32", false);
      ctx.fillStyle = "rgba(132,45,50,.6)"; ctx.font = "500 30px Inter, system-ui, sans-serif"; ctx.textAlign = "center";
      ctx.fillText("shirin.day", W / 2, H - 76);
    }
    canvas.dataset.text = TEXT[st.lang].join(" ");
    canvas.dataset.design = st.design;
    canvas.dataset.ready = "1";
  }

  /* ---------- Басқару ---------- */
  function setSeg(sel, attr, val){ document.querySelectorAll(sel + " button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset[attr] === val))); }
  $("#stLang").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; st.lang = b.dataset.lang; setSeg("#stLang", "lang", st.lang); if (st.img) render(); });
  $("#stDesign").addEventListener("click", e => { const b = e.target.closest("button"); if (!b) return; st.design = b.dataset.design; setSeg("#stDesign", "design", st.design); st.ox = st.oy = 0; if (st.img) render(); });
  $("#stZoom").addEventListener("input", e => { st.zoom = +e.target.value; if (st.img) render(); });

  $("#photo").addEventListener("change", async e => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    if (!/^image\//.test(f.type)) return SHIRIN.toast("Сурет файлын таңдаңыз");
    const url = URL.createObjectURL(f);
    try {
      const [img] = await Promise.all([loadImg(url), ready]);
      st.img = img; st.imgId = (st.imgId || 0) + 1; st.zoom = 1; st.ox = st.oy = 0; $("#stZoom").value = "1";
      $("#stEmpty").hidden = true; $("#stZoom").disabled = false; $("#stSave").disabled = false;
      $("#stShare").disabled = false; $("#stPickText").textContent = "Басқа фото таңдау";
      render();
    } catch(err){ SHIRIN.toast("Бұл суретті ашу мүмкін болмады. Басқасын таңдаңыз."); }
  });

  /* Саусақпен / тышқанмен жылжыту */
  let drag = null;
  canvas.addEventListener("pointerdown", e => { if (!st.img) return; drag = { x:e.clientX, y:e.clientY, ox:st.ox, oy:st.oy, k:W / canvas.getBoundingClientRect().width }; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener("pointermove", e => { if (!drag) return; st.ox = drag.ox + (e.clientX - drag.x) * drag.k; st.oy = drag.oy + (e.clientY - drag.y) * drag.k; render(); });
  ["pointerup", "pointercancel"].forEach(t => canvas.addEventListener(t, () => { drag = null; }));

  /* ---------- Кіру / келісім (тек сервер режимінде) ---------- */
  const GATES = ["stLogin", "stInApp", "stConsent", "stPaused", "stBlocked"];
  function show(id){ GATES.forEach(g => { $("#" + g).hidden = g !== id; }); $("#stTools").hidden = !!id; }
  async function gate(){
    if (!SHIRIN.API) return show(null);
    $("#stNote").textContent = "Дайын сурет модерация үшін Қазақстандағы серверде 90 күн сақталады. Фото жүктей отырып, суреттегі адам қарсы емес екенін растайсыз.";
    const out = () => show(SHIRIN.auth.isInApp() ? "stInApp" : "stLogin");
    if (!SHIRIN.auth.user()) return out();
    await SHIRIN.auth.refresh();
    const [me, site] = await Promise.all([SHIRIN.api("/me"), SHIRIN.api("/site")]);
    if (me.status === 401 || me.status === 403) return out();
    if (me.status !== 200) return show(null);
    if (me.data.blocked) return show("stBlocked");
    if (site.data && site.data.paused) return show("stPaused");
    if (!me.data.consent) return show("stConsent");
    show(null);
  }
  $("#stLogin .js-login").addEventListener("click", async e => {
    const b = e.currentTarget; b.disabled = true;
    try { await SHIRIN.auth.login("/status.html"); } catch(err){ b.disabled = false; SHIRIN.toast("Google арқылы кіру әзірге қолжетімсіз."); }
  });
  $("#stInApp .js-copy-page").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(location.href); SHIRIN.toast("Сілтеме көшірілді. Енді оны браузерге қойыңыз."); } catch(e){ SHIRIN.toast(location.href); }
  });
  $("#stConsentBtn").addEventListener("click", async e => {
    const b = e.currentTarget; b.disabled = true;
    const r = await SHIRIN.api("/me/consent", { method:"POST", body:{} });
    b.disabled = false;
    if (r.status !== 200) SHIRIN.toast("Сақтау мүмкін болмады. Қайталап көріңіз.");
    gate();
  });

  /* Дайын суретті серверге жіберу (әкімші көреді). Бір нұсқа — бір рет. */
  let lastKey = null;
  const keyNow = () => JSON.stringify([st.imgId, st.lang, st.design, st.zoom, Math.round(st.ox), Math.round(st.oy)]);
  async function upload(b){
    if (!SHIRIN.API) return true;
    const k = keyNow(); if (k === lastKey) return true;
    const fd = new FormData();
    fd.append("image", b, "status.jpg"); fd.append("lang", st.lang); fd.append("design", st.design);
    let r;
    try { r = await fetch("/api/shirin/status", { method:"POST", headers:{ Authorization: SHIRIN.auth.token() }, body: fd }); }
    catch(e){ SHIRIN.toast("Сақтау мүмкін болмады. Интернетті тексеріп, қайталаңыз."); return false; }
    if (r.status === 201){ lastKey = k; return true; }
    if (r.status === 401 || r.status === 403){ if (r.status === 401) SHIRIN.auth.logout(); gate(); return false; }
    let d = {}; try { d = await r.json(); } catch(e){}
    SHIRIN.toast(d.message === "daily_limit" ? "Бүгінгі шектеуге жеттіңіз. Ертең қайталаңыз." : r.status === 429 ? "Тым көп сұраныс. Бір минуттан кейін қайталаңыз." : "Сақтау мүмкін болмады. Қайталап көріңіз.");
    return false;
  }

  /* Сақтау және бөлісу */
  const blob = () => new Promise(ok => canvas.toBlob(ok, "image/jpeg", 0.92));
  const NAME = "shirin-tugan-kun.jpg";
  $("#stSave").addEventListener("click", async () => {
    const btn = $("#stSave"); btn.disabled = true;
    const b = await blob();
    const ok = b && await upload(b);
    btn.disabled = false;
    if (!ok) return;
    const a = document.createElement("a"); a.href = URL.createObjectURL(b); a.download = NAME;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    SHIRIN.track("share_click", { channel:"photo_save" });
  });
  const canShare = () => { try { return !!(navigator.canShare && navigator.canShare({ files:[new File([""], NAME, { type:"image/jpeg" })] })); } catch(e){ return false; } };
  if (canShare()) $("#stShare").hidden = false;
  $("#stShare").addEventListener("click", async () => {
    const b = await blob(); if (!b) return;
    SHIRIN.track("share_click", { channel:"photo_share" });
    const up = upload(b);                      // бөлісу терезесі бірден ашылуы үшін қатар жібереміз
    try { await navigator.share({ files:[new File([b], NAME, { type:"image/jpeg" })] }); }
    catch(e){ if (e && e.name !== "AbortError") SHIRIN.toast("Бөлісу мүмкін болмады. «Жүктеп алу» түймесін басыңыз."); }
    await up;
  });

  gate();
})();
