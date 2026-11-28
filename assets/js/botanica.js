/* =========================================================================
   SHIRIN — «Ботаника»: минимал сторис (g.html, template = botanical).
   Пайдаланушы мәтіні тек textContent арқылы шығады.
   ========================================================================= */
(function(){
  "use strict";
  const T = "assets/botanica/";
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
  const NOTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
  const fit = (n, steps) => { for (const [max, v] of steps) if (n <= max) return v; return steps[steps.length - 1][1]; };

  function build(d){
    const root = document.createElement("div");
    root.className = "bt"; root.dataset.slide = "0";
    root.setAttribute("role", "region"); root.setAttribute("aria-label", "Туған күн құттықтауы");
    const count = d.gift ? 3 : 2;   // мұқабадан кейінгі экрандар
    root.innerHTML = `
      <div class="bt-stage">
        <div class="bt-bars" aria-hidden="true">${"<i></i>".repeat(count)}</div>
        <button class="bt-music" type="button" aria-pressed="false" aria-label="Әуен">${NOTE}</button>

        <section class="bt-s s-cover on" aria-label="Конверт">
          <p class="bt-kicker an">Туған күн</p>
          <div class="bt-arch an d1">
            <img class="branch" src="${T}branch.webp" alt="">
            <p class="bt-title">Сізге арнайы<br>құттықтау келді</p>
          </div>
          <button class="bt-seal an d2" type="button" aria-label="Құттықтауды ашу"><img src="${T}seal.webp" alt=""></button>
          <p class="bt-tap an d3">Ашу үшін басыңыз</p>
        </section>

        <section class="bt-s s-msg" aria-label="Құттықтау">
          <img class="bt-corner" src="${T}corner.webp" alt="">
          <img class="bt-corner2" src="${T}branch.webp" alt="">
          <p class="bt-kicker an d1">Туған күніңмен,</p>
          <p class="bt-script an d2"></p>
          <p class="bt-msg an d3"></p>
          <p class="bt-from an d4" hidden></p>
        </section>

        ${d.gift ? `<section class="bt-s s-gift" aria-label="Сыйлық">
          <img class="gift an" src="${T}gift.webp" alt="">
          <p class="bt-script an d1" style="--nm:clamp(40px,12vw,54px)">Сізге сыйлық бар!</p>
          <p class="bt-text an d2">Жақында сізбен хабарласып, сыйлықты жеткіземіз.</p>
        </section>` : ""}

        <section class="bt-s s-final" aria-label="Соңы">
          <img class="bt-corner" src="${T}corner.webp" alt="">
          <p class="bt-title an">Тағы да туған күніңмен!</p>
          <p class="bt-text an d1 js-sign" hidden></p>
          <div class="bt-acts an d2">
            <button class="btn btn-sage js-again" type="button">Басынан көру</button>
            <button class="btn btn-sage-line js-story" type="button">Статусқа қою</button>
            <a class="btn btn-sage-line" href="create.html?t=botanical">Өз құттықтауыңызды жасаңыз</a>
          </div>
          <button class="bt-report an d3" type="button" hidden>Шағымдану</button>
        </section>

        <button class="bt-zone prev" type="button" aria-label="Артқа"></button>
        <button class="bt-zone next" type="button" aria-label="Келесі"></button>
        <button class="bt-hint" type="button">Келесі ${CHEV}</button>
      </div>`;
    const $ = s => root.querySelector(s);
    const nm = $(".s-msg .bt-script"); nm.textContent = d.recipient;
    nm.style.setProperty("--nm", fit([...d.recipient].length, [[6, "clamp(60px,18vw,80px)"], [10, "clamp(48px,14vw,66px)"], [16, "clamp(38px,10vw,52px)"], [40, "clamp(30px,8vw,40px)"]]));
    const m = $(".bt-msg"); m.textContent = d.message;
    m.style.setProperty("--ms", fit([...d.message].length, [[90, "23px"], [180, "20px"], [280, "18px"], [400, "16.5px"]]));
    if (d.sender){
      const f = $(".bt-from"); f.textContent = `— ${d.sender}`; f.hidden = false;
      const sg = $(".js-sign"); sg.textContent = `Ізгі тілекпен, ${d.sender}`; sg.hidden = false;
    }
    return root;
  }

  function start(data, opts){
    const o = opts || {};
    document.body.classList.add("is-bt");
    const root = build(data);
    document.body.append(root);
    const $ = s => root.querySelector(s), $$ = s => Array.from(root.querySelectorAll(s));
    const slides = $$(".bt-s"), bars = $$(".bt-bars i");
    let cur = 0;
    slides.forEach((s, i) => s.setAttribute("aria-hidden", String(i !== 0)));

    function go(n){
      n = Math.max(0, Math.min(slides.length - 1, n));
      if (n === cur) return;
      slides.forEach((s, i) => { s.classList.toggle("on", i === n); s.setAttribute("aria-hidden", String(i !== n)); });
      bars.forEach((b, i) => b.classList.toggle("on", i < n));
      cur = n; root.dataset.slide = String(n);
      root.classList.toggle("is-last", n === slides.length - 1);
      $(".bt-stage").scrollTop = 0;
    }

    /* Әуен: мөрді басқанда өзі қосылады, ♪ түймесімен өшіріледі */
    const audio = document.getElementById("music"), mb = $(".bt-music");
    function playMusic(quiet){
      if (!audio || !audio.paused) return;
      audio.play().then(() => mb.setAttribute("aria-pressed", "true")).catch(() => { if (!quiet) SHIRIN.toast("Әуенді қосу мүмкін болмады"); });
    }
    if (!audio) mb.hidden = true;
    else {
      mb.addEventListener("click", () => { if (audio.paused) playMusic(); else { audio.pause(); mb.setAttribute("aria-pressed", "false"); } });
      document.addEventListener("visibilitychange", () => { if (document.hidden && !audio.paused){ audio.pause(); mb.setAttribute("aria-pressed", "false"); } });
    }

    $(".bt-seal").addEventListener("click", () => {
      playMusic(true);
      $(".s-cover").classList.add("opening");
      setTimeout(() => go(1), calm ? 0 : 900);
    });
    $(".bt-zone.next").addEventListener("click", () => go(cur + 1));
    $(".bt-zone.prev").addEventListener("click", () => go(cur - 1));
    $(".bt-hint").addEventListener("click", () => go(cur + 1));
    let sx = null, sy = null;
    root.addEventListener("touchstart", e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive:true });
    root.addEventListener("touchend", e => {
      if (sx == null || cur === 0) return;
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) go(cur + (dx < 0 ? 1 : -1));
    }, { passive:true });
    document.addEventListener("keydown", e => {
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "ArrowRight" && cur > 0) go(cur + 1);
      if (e.key === "ArrowLeft") go(cur - 1);
    });

    $(".js-again").addEventListener("click", () => go(1));
    $(".js-story").addEventListener("click", () => window.SHIRIN_STORY && SHIRIN_STORY.open(data));
    if (o.onReport){ const r = $(".bt-report"); r.hidden = false; r.addEventListener("click", o.onReport); }
    $(".bt-seal").focus({ preventScroll:true });
    return { go };
  }

  window.SHIRIN_BOTANICA = { start };
})();
