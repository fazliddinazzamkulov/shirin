/* =========================================================================
   SHIRIN — «Бордо пион»: сторис түріндегі құттықтау (g.html, template = bordo).
   Пайдаланушы мәтіні тек textContent арқылы шығады.
   ========================================================================= */
(function(){
  "use strict";
  const B = "assets/bordo/";
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
  const NOTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
  const ICONS = {
    health: '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.6-9.3-9.4C1.5 8.3 3.6 4.5 7.3 4.5c2 0 3.6 1.1 4.7 2.7 1.1-1.6 2.7-2.7 4.7-2.7 3.7 0 5.8 3.8 4.6 7.1C19.5 16.4 12 21 12 21Z"/><path d="M7 12h2.5l1.5-2.5 2 5 1.5-2.5H17"/></svg>',
    joy: '<svg viewBox="0 0 24 24"><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/><circle cx="12" cy="12" r="3.2"/></svg>',
    love: '<svg viewBox="0 0 24 24"><path d="M12 20s-7-4.4-8.6-9C2.3 7.9 4.3 4.5 7.6 4.5c1.9 0 3.4 1 4.4 2.5 1-1.5 2.5-2.5 4.4-2.5 3.3 0 5.3 3.4 4.2 6.5C19 15.6 12 20 12 20Z"/></svg>',
    dream: '<svg viewBox="0 0 24 24"><path d="m12 3 2.6 5.6 6 .7-4.5 4.1 1.2 6L12 16.4 6.7 19.4l1.2-6L3.4 9.3l6-.7Z"/></svg>'
  };
  const WISHES = [["health", "Зор денсаулық"], ["joy", "Шексіз қуаныш"], ["love", "Махаббат пен мейірім"], ["dream", "Арманның орындалуы"]];
  const WICKS = [[31.1, 1.6], [41.0, 3.4], [50.9, 0.1], [59.9, 3.3], [68.3, 1.7]];   // cake.webp фитильдері, %

  const fit = (n, steps) => { for (const [max, v] of steps) if (n <= max) return v; return steps[steps.length - 1][1]; };

  function build(d){
    const name = d.recipient, msg = d.message, from = d.sender;
    const root = document.createElement("div");
    root.className = "bd"; root.dataset.slide = "0";
    root.setAttribute("role", "region"); root.setAttribute("aria-label", "Туған күн құттықтауы");
    const petals = calm ? "" : Array.from({ length: 12 }, (_, k) =>
      `<img src="${B}petal-${1 + k % 9}.webp" alt="" style="--x:${(k * 41) % 94}%;--w:${18 + (k * 7) % 14}px;--d:${9 + (k * 5) % 7}s;--dl:${-(k * 1.3).toFixed(1)}s;--dx:${(k % 2 ? 1 : -1) * (24 + (k * 13) % 40)}px">`).join("");
    root.innerHTML = `
      <div class="bd-stage">
        <div class="bd-bars" aria-hidden="true">${"<i></i>".repeat(d.gift ? 6 : 5)}</div>
        <button class="bd-music" type="button" aria-pressed="false" aria-label="Әуен">${NOTE}</button>

        <section class="bd-s s-cover on" aria-label="Конверт">
          <h1 class="bd-title an">Сізге арнайы құттықтау келді!</h1>
          <div class="env-wrap an d1">
            <img class="env" src="${B}envelope-peony.webp" alt="">
            <button class="bd-seal" type="button" aria-label="Құттықтауды ашу"><img src="${B}seal.webp" alt=""></button>
          </div>
          <p class="bd-tap an d2">Мөрді басып, ашыңыз</p>
        </section>

        <section class="bd-s s-name" aria-label="Құттықтау">
          <div class="bd-fall" aria-hidden="true">${petals}</div>
          <img class="bd-corner tr" src="${B}corner-rose.webp" alt="">
          <img class="bd-corner bl" src="${B}corner-peony.webp" alt="">
          <p class="bd-kicker an d1">Туған күніңмен,</p>
          <p class="bd-name an d2"></p>
          <img class="ribbon an d3" src="${B}ribbon-5.webp" alt="">
          <p class="bd-text an d4">Бүгін — сенің күнің. Ол жылуға, күлкіге және жақсы адамдарға толы болсын!</p>
        </section>

        <section class="bd-s s-msg" aria-label="Тілек">
          <div class="bd-note an d1"><img class="bow" src="${B}bow.webp" alt=""><p class="msg"></p><p class="from" hidden></p></div>
          <img class="wave an d3" src="${B}ribbon-wave.webp" alt="">
        </section>

        <section class="bd-s s-wish" aria-label="Тілектер">
          <img class="rb1" src="${B}ribbon-1.webp" alt="">
          <img class="rb2" src="${B}ribbon-4.webp" alt="">
          <p class="bd-kicker an">Шын жүректен тілеймін</p>
          <div class="bd-wishes">${WISHES.map(([ic, t], i) => `<div class="bd-wish an d${i + 1}">${ICONS[ic]}<b>${t}</b></div>`).join("")}</div>
        </section>

        <section class="bd-s s-cake" aria-label="Торт">
          <img class="bd-balloons l" src="${B}balloons-b.webp" alt="">
          <img class="bd-balloons r" src="${B}balloons-a.webp" alt="">
          <p class="bd-title an">Тілек тілеп, шамдарды сөндір!</p>
          <div class="bd-cake an d1">
            <img src="${B}cake.webp" alt="Шамдары жанып тұрған торт">
            ${WICKS.map(([x, y], i) => `<button class="bd-fl" type="button" style="left:${x}%;top:${y}%" aria-label="${i + 1}-шамды сөндіру"><i></i></button>`).join("")}
          </div>
          <p class="done-text" aria-live="polite"></p>
          <button class="btn btn-light bd-blow an d2" type="button">Үрлеу</button>
          <div class="bd-confetti" aria-hidden="true"></div>
        </section>

        ${d.gift ? `<section class="bd-s s-gift" aria-label="Сыйлық">
          <img class="gift an" src="${B}gift.webp" alt="">
          <p class="bd-title an d1">Сізге сыйлық бар!</p>
          <p class="bd-text an d2">Жақында сізбен хабарласып, сыйлықты жеткіземіз.</p>
        </section>` : ""}

        <section class="bd-s s-final" aria-label="Соңы">
          <img class="gift an" src="${B}gift.webp" alt="">
          <p class="bd-title an d1">Тағы да туған күніңмен!</p>
          <p class="bd-sign an d2" hidden></p>
          <div class="bd-acts an d3">
            <button class="btn btn-light js-again" type="button">Басынан көру</button>
            <button class="btn btn-line js-story" type="button">Статусқа қою</button>
            <a class="btn btn-line" href="create.html?t=bordo">Өз құттықтауыңызды жасаңыз</a>
          </div>
          <button class="bd-report an d4" type="button" hidden>Шағымдану</button>
        </section>

        <button class="bd-zone prev" type="button" aria-label="Артқа"></button>
        <button class="bd-zone next" type="button" aria-label="Келесі"></button>
        <button class="bd-hint" type="button">Келесі ${CHEV}</button>
      </div>`;

    const $ = s => root.querySelector(s);
    const nm = $(".bd-name"); nm.textContent = name;
    nm.style.setProperty("--nm", fit([...name].length, [[6, "clamp(56px,17vw,78px)"], [10, "clamp(46px,13vw,64px)"], [16, "clamp(36px,10vw,50px)"], [40, "clamp(28px,7.5vw,38px)"]]));
    const m = $(".bd-note .msg"); m.textContent = msg;
    m.style.setProperty("--ms", fit([...msg].length, [[90, "24px"], [180, "21px"], [280, "18.5px"], [400, "16.5px"]]));
    if (from){
      const f = $(".bd-note .from"); f.textContent = `— ${from}`; f.hidden = false;
      const s = $(".bd-sign"); s.textContent = `Ізгі тілекпен, ${from}`; s.hidden = false;
    }
    return root;
  }

  function start(data, opts){
    const o = opts || {};
    document.body.classList.add("is-bordo");
    const root = build(data);
    document.body.append(root);
    const $ = s => root.querySelector(s), $$ = s => Array.from(root.querySelectorAll(s));
    const slides = $$(".bd-s"), bars = $$(".bd-bars i");
    let cur = 0;

    function go(n){
      n = Math.max(0, Math.min(slides.length - 1, n));
      if (n === cur) return;
      slides.forEach((s, i) => { s.classList.toggle("on", i === n); s.classList.toggle("prev", i < n); s.setAttribute("aria-hidden", String(i !== n)); });
      bars.forEach((b, i) => b.classList.toggle("on", i < n));
      cur = n; root.dataset.slide = String(n);
      root.classList.toggle("is-last", n === slides.length - 1);
      $(".bd-stage").scrollTop = 0;
      const focusable = slides[n].querySelector("button, a");
      if (focusable && n > 0) focusable.focus({ preventScroll:true });
    }
    slides.forEach((s, i) => s.setAttribute("aria-hidden", String(i !== 0)));

    /* Конверт: мөрді басу — әуен де осы сәтте қосылады (басу — пайдаланушы әрекеті, браузер рұқсат етеді) */
    $(".bd-seal").addEventListener("click", () => {
      playMusic(true);
      $(".s-cover").classList.add("opening");
      setTimeout(() => go(1), calm ? 0 : 950);
    });

    /* Алға / артқа: экранның жақтары, свайп, пернетақта */
    $(".bd-zone.next").addEventListener("click", () => go(cur + 1));
    $(".bd-zone.prev").addEventListener("click", () => go(cur - 1));
    $(".bd-hint").addEventListener("click", () => go(cur + 1));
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

    /* Торт: әр шамды басып сөндіру немесе «Үрлеу» */
    const flames = $$(".bd-fl");
    function check(){
      if (flames.some(f => !f.classList.contains("out"))) return;
      const s = $(".s-cake"); if (s.classList.contains("won")) return;
      s.classList.add("won");
      $(".done-text").textContent = "Тілегің орындалсын!";
      $(".bd-blow").hidden = true;
      if (!calm){
        const box = $(".bd-confetti"), cols = ["#F3DDB0", "#E6C78F", "#FFF4E8", "#E9A6A6", "#C9A46A"];
        box.innerHTML = Array.from({ length: 46 }, (_, k) => {
          const a = (k / 46) * Math.PI * 2, r = 120 + (k * 37) % 160;
          return `<i style="--c:${cols[k % 5]};--tx:${Math.round(Math.cos(a) * r)}px;--ty:${Math.round(Math.sin(a) * r + 160)}px;--r:${(k * 47) % 720}deg;--dl:${(k % 6) * 0.03}s"></i>`;
        }).join("");
      }
    }
    flames.forEach(f => f.addEventListener("click", e => { e.stopPropagation(); f.classList.add("out"); f.disabled = true; check(); }));
    $(".bd-blow").addEventListener("click", () => {
      flames.filter(f => !f.classList.contains("out")).forEach((f, i) => setTimeout(() => { f.classList.add("out"); f.disabled = true; check(); }, calm ? 0 : i * 140));
    });

    /* Соңы */
    $(".js-again").addEventListener("click", () => go(1));
    $(".js-story").addEventListener("click", () => window.SHIRIN_STORY && SHIRIN_STORY.open(data));
    if (o.onReport){ const r = $(".bd-report"); r.hidden = false; r.addEventListener("click", o.onReport); }

    /* Әуен: мөрді басқанда өзі қосылады, ♪ түймесімен өшіріледі */
    const audio = document.getElementById("music"), mb = $(".bd-music");
    function playMusic(quiet){
      if (!audio || !audio.paused) return;
      audio.volume = 0.8;
      audio.play().then(() => mb.setAttribute("aria-pressed", "true")).catch(() => { if (!quiet) SHIRIN.toast("Әуенді қосу мүмкін болмады"); });
    }
    if (!audio) mb.hidden = true;
    else {
      mb.addEventListener("click", () => {
        if (audio.paused) playMusic();
        else { audio.pause(); mb.setAttribute("aria-pressed", "false"); }
      });
      document.addEventListener("visibilitychange", () => { if (document.hidden && !audio.paused){ audio.pause(); mb.setAttribute("aria-pressed", "false"); } });
    }

    $(".bd-seal").focus({ preventScroll:true });
    return { go, current: () => cur };
  }

  window.SHIRIN_BORDO = { start };
})();
