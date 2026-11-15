/* =========================================================================
   SHIRIN — Instagram сторис / WhatsApp статусына арналған сурет (1080×1920)
   SHIRIN_STORY.open({ template, recipient, message, sender })
   Сурет браузерде canvas арқылы салынады, серверге ештеңе жіберілмейді.
   Мәтін Instagram интерфейсі жабатын жоғарғы/төменгі 250px аймаққа кірмейді.
   ========================================================================= */
(function(){
  "use strict";
  const W = 1080, H = 1920, SAFE_TOP = 300, SAFE_BOTTOM = 1600;
  const KICKER = "Туған күн құтты болсын!";
  const PETAL = "M24 22.4C21.6 18.4 21.8 11.2 24 7.2C26.2 11.2 26.4 18.4 24 22.4Z";

  /* ---------- Көмекшілер ---------- */
  const imgCache = {};
  function loadImg(src){
    if (!imgCache[src]) imgCache[src] = new Promise(res => { const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });
    return imgCache[src];
  }
  function fonts(){
    if (!document.fonts || !document.fonts.load) return Promise.resolve();
    return Promise.all([
      document.fonts.load('italic 600 120px "Cormorant Garamond"', "Әә"),
      document.fonts.load('500 48px "Cormorant Garamond"', "Әә"),
      document.fonts.load('500 34px "Inter"', "Әә")
    ]).catch(() => {});
  }
  function setFont(ctx, f, spacing){ ctx.font = f; if ("letterSpacing" in ctx) ctx.letterSpacing = spacing || "0px"; }

  /* Мәтінді жолдарға бөлу; сыймаса соңғы жолға «…» */
  function wrap(ctx, text, maxW, maxLines){
    const out = [];
    for (const para of String(text).split("\n")){
      let line = "";
      for (const word of para.split(/\s+/).filter(Boolean)){
        const t = line ? line + " " + word : word;
        if (ctx.measureText(t).width <= maxW) { line = t; continue; }
        if (line) out.push(line);
        line = word;
        while (ctx.measureText(line).width > maxW && line.length > 1){   // өте ұзын сөз
          let k = line.length - 1; while (k > 1 && ctx.measureText(line.slice(0, k)).width > maxW) k--;
          out.push(line.slice(0, k)); line = line.slice(k);
        }
      }
      out.push(line);
    }
    if (out.length > maxLines){
      const cut = out.slice(0, maxLines); let last = cut[maxLines - 1];
      while (last && ctx.measureText(last + "…").width > maxW) last = last.replace(/\s*\S+$/, "");
      cut[maxLines - 1] = (last || cut[maxLines - 1]).replace(/[\s,.;:!?—-]+$/, "") + "…";
      return cut;
    }
    return out;
  }

  /* Есім: бір жолға сыйғанша кішірейеді, болмаса екі жол */
  function fitName(ctx, name, maxW){
    for (let s = 168; s >= 100; s -= 4){ setFont(ctx, `italic 600 ${s}px "Cormorant Garamond"`); if (ctx.measureText(name).width <= maxW) return { size:s, lines:[name] }; }
    // екі жол: сөз ортасынан бөлінбейді — әр сөз бір жолға сыюы керек
    const words = name.split(/\s+/).filter(Boolean);
    for (let s = 120; s >= 70; s -= 4){
      setFont(ctx, `italic 600 ${s}px "Cormorant Garamond"`);
      if (words.some(w => ctx.measureText(w).width > maxW)) continue;
      const l = wrap(ctx, name, maxW, 2); if (!l[l.length - 1].endsWith("…")) return { size:s, lines:l };
    }
    setFont(ctx, `italic 600 70px "Cormorant Garamond"`); return { size:70, lines:wrap(ctx, name, maxW, 2) };
  }

  function roundRect(ctx, x, y, w, h, r){ ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }

  function logo(ctx, x, y, size, color, alpha){
    ctx.save(); ctx.globalAlpha = alpha; ctx.translate(x, y); ctx.scale(size / 48, size / 48);
    ctx.strokeStyle = color; ctx.lineWidth = 1.6; ctx.lineJoin = "round";
    const p = new Path2D(PETAL);
    for (let a = 0; a < 360; a += 45){ ctx.save(); ctx.translate(24, 24); ctx.rotate(a * Math.PI / 180); ctx.translate(-24, -24); ctx.stroke(p); ctx.restore(); }
    ctx.beginPath(); ctx.arc(24, 24, 1.8, 0, Math.PI * 2); ctx.stroke(); ctx.restore();
  }
  function watermark(ctx, color){
    setFont(ctx, '500 32px "Inter"', "1px"); ctx.textAlign = "left"; ctx.textBaseline = "middle";
    const t = "shirin.day", tw = ctx.measureText(t).width, total = 44 + 14 + tw, x = (W - total) / 2, y = 1720;
    logo(ctx, x, y - 22, 44, color, .85);
    ctx.globalAlpha = .85; ctx.fillStyle = color; ctx.fillText(t, x + 58, y + 1); ctx.globalAlpha = 1;
  }

  /* Шарлар (Алтын) */
  function balloon(ctx, x, y, r, c1, c2){
    ctx.save();
    ctx.strokeStyle = "rgba(170,140,90,.6)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x, y + r * 1.15); ctx.bezierCurveTo(x - 30, y + r * 1.9, x + 40, y + r * 2.6, x + 6, y + r * 3.4); ctx.stroke();
    const g = ctx.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r * 1.2);
    g.addColorStop(0, c2); g.addColorStop(.55, c1); g.addColorStop(1, c1);
    ctx.fillStyle = g; ctx.beginPath(); ctx.ellipse(x, y, r, r * 1.15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = c1; ctx.beginPath(); ctx.moveTo(x - 9, y + r * 1.13); ctx.lineTo(x + 9, y + r * 1.13); ctx.lineTo(x, y + r * 1.13 + 14); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,.55)"; ctx.beginPath(); ctx.ellipse(x - r * .38, y - r * .45, r * .14, r * .26, -.45, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  /* ---------- Үш дизайн ---------- */
  const DESIGNS = {
    burgundy: {
      name: "Бордо",
      ink: "#F8EBDD", nameColor: "#EDCF98", kicker: "#E2C49B", rule: "rgba(237,207,152,.65)", mark: "#EDCF98",
      async bg(ctx){
        const g = ctx.createRadialGradient(320, 360, 80, 540, 900, 1400);
        g.addColorStop(0, "#9A3A42"); g.addColorStop(.5, "#7A2830"); g.addColorStop(1, "#4F1720");
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        // бокех
        const dots = [[140,520,90,.10],[930,640,120,.08],[880,1260,80,.10],[160,1380,110,.07],[560,240,70,.08],[980,1600,90,.08]];
        for (const [x, y, r, a] of dots){ const b = ctx.createRadialGradient(x, y, 0, x, y, r); b.addColorStop(0, `rgba(255,214,150,${a * 2})`); b.addColorStop(1, "rgba(255,214,150,0)"); ctx.fillStyle = b; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
        // жылы гирлянда
        ctx.strokeStyle = "rgba(60,20,20,.55)"; ctx.lineWidth = 3; ctx.beginPath(); ctx.moveTo(-20, 150); ctx.quadraticCurveTo(540, 330, 1100, 140); ctx.stroke();
        for (let i = 0; i <= 13; i++){
          const t = i / 13, x = (1 - t) * (1 - t) * -20 + 2 * (1 - t) * t * 540 + t * t * 1100, y = (1 - t) * (1 - t) * 150 + 2 * (1 - t) * t * 330 + t * t * 140 + 18;
          const gl = ctx.createRadialGradient(x, y, 0, x, y, 46); gl.addColorStop(0, "rgba(255,226,160,.95)"); gl.addColorStop(.25, "rgba(255,200,120,.55)"); gl.addColorStop(1, "rgba(255,200,120,0)");
          ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(x, y, 46, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = "#FFF1CF"; ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill();
        }
        // алтын жиек
        ctx.strokeStyle = "rgba(226,196,155,.5)"; ctx.lineWidth = 2; roundRect(ctx, 52, 52, W - 104, H - 104, 40); ctx.stroke();
        // пиондар
        const c = await loadImg("assets/peony/corner.webp");
        if (c){ const w = 600, h = w * c.height / c.width; ctx.drawImage(c, -70, H - h + 60, w, h); ctx.save(); ctx.translate(W + 70, 420); ctx.rotate(Math.PI); ctx.globalAlpha = .9; ctx.drawImage(c, 0, 0, 420, 420 * c.height / c.width); ctx.restore(); }
      }
    },
    peony: {
      name: "Пион",
      ink: "#4E3D38", nameColor: "#842D32", kicker: "#A2665A", rule: "#C69B85", mark: "#842D32",
      async bg(ctx){
        const g = ctx.createLinearGradient(0, 0, W * .6, H); g.addColorStop(0, "#FFFBF7"); g.addColorStop(.55, "#FBF0EA"); g.addColorStop(1, "#F4E0D6");
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        const [c, p1, p2, p3] = await Promise.all(["corner", "petal-2", "petal-4", "petal-5"].map(n => loadImg(`assets/peony/${n}.webp`)));
        if (c){
          const w = 720, h = w * c.height / c.width;
          ctx.drawImage(c, -90, H - h + 80, w, h);
          ctx.save(); ctx.translate(W + 90, h - 80); ctx.rotate(Math.PI); ctx.drawImage(c, 0, 0, w, h); ctx.restore();
        }
        [[p1, 150, 520, .5], [p2, 880, 1180, -.7], [p3, 800, 480, 1.2], [p1, 240, 1300, 2.1]].forEach(([im, x, y, r]) => {
          if (!im) return; ctx.save(); ctx.translate(x, y); ctx.rotate(r); ctx.globalAlpha = .85; ctx.drawImage(im, -30, -26, 60, 60 * im.height / im.width); ctx.restore();
        });
        ctx.strokeStyle = "rgba(198,155,133,.45)"; ctx.lineWidth = 2; roundRect(ctx, 52, 52, W - 104, H - 104, 40); ctx.stroke();
      }
    },
    golden: {
      name: "Алтын",
      ink: "#4E3D38", nameColor: "#842D32", kicker: "#977A4B", rule: "#B69A69", mark: "#842D32",
      async bg(ctx){
        const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#F4EDEF"); g.addColorStop(.5, "#F8F1EA"); g.addColorStop(1, "#FBF6EF");
        ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        const conf = [[120,620,6,"#C9A86C"],[960,560,5,"#E2B9A8"],[880,1500,6,"#C9A86C"],[200,1560,5,"#E8D7C9"],[540,1640,4,"#B69A69"],[90,980,4,"#E2B9A8"],[1000,1050,5,"#C9A86C"],[700,180,4,"#B69A69"]];
        for (const [x, y, r, c] of conf){ ctx.fillStyle = c; ctx.globalAlpha = .9; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill(); }
        ctx.globalAlpha = 1;
        balloon(ctx, 150, 170, 120, "#D9B878", "#F6E6BD"); balloon(ctx, 330, 90, 95, "#F2ECE4", "#FFFFFF"); balloon(ctx, 60, 360, 80, "#E8D7C9", "#FFF6EE");
        balloon(ctx, 930, 150, 125, "#C9A86C", "#F1DCAA"); balloon(ctx, 760, 70, 90, "#F6F0E8", "#FFFFFF"); balloon(ctx, 1030, 380, 78, "#D9B878", "#F6E6BD");
        ctx.strokeStyle = "rgba(182,154,105,.45)"; ctx.lineWidth = 2; roundRect(ctx, 52, 52, W - 104, H - 104, 40); ctx.stroke();
      }
    }
  };
  const DEFAULT_FOR = { bordo:"burgundy", peony:"peony", botanical:"peony", landscape:"peony", burgundy:"burgundy", champagne:"burgundy", golden:"golden" };

  async function render(designId, d){
    await fonts();
    const D = DESIGNS[designId] || DESIGNS.peony;
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    await D.bg(ctx);

    const maxW = 840, name = fitName(ctx, d.recipient || "", maxW);
    const nameLH = name.size * 1.08;
    setFont(ctx, '500 50px "Cormorant Garamond"');
    const msgLines = wrap(ctx, d.message || "", maxW, 9), msgLH = 74;
    const hasFrom = !!(d.sender && d.sender.trim());
    const total = 44 + 40 + name.lines.length * nameLH + 44 + 2 + 52 + msgLines.length * msgLH + (hasFrom ? 44 + 54 : 0);
    let y = Math.max(SAFE_TOP, Math.min((H - total) / 2 + 40, SAFE_BOTTOM - total));

    ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
    setFont(ctx, '500 34px "Inter"', "7px"); ctx.fillStyle = D.kicker; ctx.fillText(KICKER.toUpperCase(), W / 2, y + 34); y += 44 + 40;
    setFont(ctx, `italic 600 ${name.size}px "Cormorant Garamond"`); ctx.fillStyle = D.nameColor;
    for (const l of name.lines){ ctx.fillText(l, W / 2, y + name.size * .82); y += nameLH; }
    y += 44; ctx.fillStyle = D.rule; ctx.fillRect(W / 2 - 80, y, 160, 2); y += 2 + 52;
    setFont(ctx, '500 50px "Cormorant Garamond"'); ctx.fillStyle = D.ink;
    for (const l of msgLines){ ctx.fillText(l, W / 2, y + 50); y += msgLH; }
    if (hasFrom){ y += 44; setFont(ctx, 'italic 600 52px "Cormorant Garamond"'); ctx.fillStyle = D.kicker; ctx.fillText("— " + d.sender.trim(), W / 2, y + 44); }
    watermark(ctx, D.mark);

    return new Promise(res => cv.toBlob(b => res(b), "image/png"));
  }

  /* ---------- Терезе ---------- */
  let dlg, state = { data:null, design:"peony", blobs:{}, urls:{} };
  const ICON_SHARE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v13"/><path d="m7 8 5-5 5 5"/><path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5"/></svg>';
  const ICON_DOWN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v13"/><path d="m7 11 5 5 5-5"/><path d="M5 21h14"/></svg>';

  function build(){
    dlg = document.createElement("dialog"); dlg.className = "story-dlg"; dlg.setAttribute("aria-labelledby", "storyTitle");
    dlg.innerHTML = `<div class="story-box">
      <button class="story-x" type="button" aria-label="Жабу"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
      <div class="story-head"><h2 id="storyTitle">Статусқа арналған сурет</h2><p>Instagram сторис немесе WhatsApp статусына қойыңыз</p></div>
      <div class="story-main"><div class="story-frame"><img class="story-img" alt="Статусқа арналған құттықтау суреті"><span class="story-wait">Сурет дайындалуда…</span></div></div>
      <div class="story-picks" role="radiogroup" aria-label="Дизайн"></div>
      <div class="story-actions">
        <button class="btn btn-primary story-share" type="button" hidden>${ICON_SHARE}Бөлісу</button>
        <a class="btn btn-ghost story-save" download="shirin-tugan-kun.png">${ICON_DOWN}Жүктеп алу</a>
      </div>
      <p class="story-hint">Ашылмаса: суретті басып тұрып, «Сақтау» таңдаңыз. Кейін Instagram немесе WhatsApp-та статус ретінде қосыңыз.</p>
    </div>`;
    document.body.append(dlg);
    dlg.querySelector(".story-x").addEventListener("click", close);
    dlg.addEventListener("click", e => { if (e.target === dlg) close(); });
    dlg.addEventListener("close", cleanup);
    const picks = dlg.querySelector(".story-picks");
    for (const id of Object.keys(DESIGNS)){
      const b = document.createElement("button"); b.type = "button"; b.className = "story-pick"; b.dataset.id = id; b.setAttribute("role", "radio");
      b.innerHTML = `<span class="story-th"><img alt=""></span><span>${DESIGNS[id].name}</span>`;
      b.addEventListener("click", () => select(id));
      picks.append(b);
    }
    dlg.querySelector(".story-share").addEventListener("click", share);
    dlg.querySelector(".story-save").addEventListener("click", () => window.SHIRIN && SHIRIN.track("share_click", { template: state.data.template, channel: "story_save" }));
  }

  function select(id){
    state.design = id;
    dlg.querySelectorAll(".story-pick").forEach(b => b.setAttribute("aria-checked", String(b.dataset.id === id)));
    const url = state.urls[id], img = dlg.querySelector(".story-img"), save = dlg.querySelector(".story-save");
    dlg.querySelector(".story-wait").hidden = !!url;
    img.hidden = !url; if (url){ img.src = url; save.href = url; save.removeAttribute("aria-disabled"); } else { save.removeAttribute("href"); save.setAttribute("aria-disabled", "true"); }
    const file = state.blobs[id] && new File([state.blobs[id]], "shirin-tugan-kun.png", { type:"image/png" });
    dlg.querySelector(".story-share").hidden = !(file && navigator.canShare && navigator.canShare({ files:[file] }));
  }

  async function share(){
    const blob = state.blobs[state.design]; if (!blob) return;
    window.SHIRIN && SHIRIN.track("share_click", { template: state.data.template, channel: "story_share" });
    try { await navigator.share({ files:[new File([blob], "shirin-tugan-kun.png", { type:"image/png" })] }); }
    catch (e){ if (e && e.name !== "AbortError" && window.SHIRIN) SHIRIN.toast("Бөлісу мүмкін болмады. «Жүктеп алу» түймесін басыңыз."); }
  }

  function cleanup(){ for (const k in state.urls) URL.revokeObjectURL(state.urls[k]); state.urls = {}; state.blobs = {}; }
  function close(){ if (dlg.close) dlg.close(); else { dlg.removeAttribute("open"); cleanup(); } }

  async function open(data){
    if (!dlg) build();
    cleanup();
    state.data = data; state.design = DEFAULT_FOR[data.template] || "peony";
    dlg.querySelectorAll(".story-th img").forEach(i => i.removeAttribute("src"));
    select(state.design);
    if (dlg.showModal) dlg.showModal(); else dlg.setAttribute("open", "");
    const order = [state.design, ...Object.keys(DESIGNS).filter(k => k !== state.design)];
    for (const id of order){
      const blob = await render(id, data); if (!dlg.open) return;
      state.blobs[id] = blob; state.urls[id] = URL.createObjectURL(blob);
      dlg.querySelector(`.story-pick[data-id="${id}"] img`).src = state.urls[id];
      if (id === state.design) select(id);
    }
  }

  window.SHIRIN_STORY = { open, render, DESIGNS };
})();
