/* =========================================================================
   SHIRIN — шақыру (i.html және invite.html алдын ала көруі).
   Экрандар: қонаққа арнап → күні мен уақыты → мекенжай мен 2GIS → кері санақ.
   Пайдаланушы мәтіні тек textContent арқылы шығады.
   ========================================================================= */
(function(){
  "use strict";
  const I = "assets/invite/";
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const MONTHS = ["Қаңтар", "Ақпан", "Наурыз", "Сәуір", "Мамыр", "Маусым", "Шілде", "Тамыз", "Қыркүйек", "Қазан", "Қараша", "Желтоқсан"];
  const DAYS = ["Дүйсенбі", "Сейсенбі", "Сәрсенбі", "Бейсенбі", "Жұма", "Сенбі", "Жексенбі"];
  const CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg>';
  const NOTE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
  const PIN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21Z"/><circle cx="12" cy="9.5" r="2.5"/></svg>';
  const CAL = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4M12 13v5M9.5 15.5h5"/></svg>';
  const WA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 20.5l1.3-4.2A8.5 8.5 0 1 1 8 19.3Z"/></svg>';
  const MAP = `<svg viewBox="0 0 334 220" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect width="334" height="220" fill="#F1ECE4"/>
    <path d="M-10 64 L344 36" stroke="#fff" stroke-width="16"/><path d="M-10 160 L344 142" stroke="#fff" stroke-width="12"/>
    <path d="M90 -10 L118 230" stroke="#fff" stroke-width="12"/><path d="M240 -10 L216 230" stroke="#fff" stroke-width="10"/>
    <path d="M150 230 C170 176 230 168 344 186" stroke="#E4D9CC" stroke-width="6" fill="none"/>
    <rect x="132" y="74" width="64" height="52" rx="6" fill="#E8DED2"/><rect x="20" y="84" width="56" height="58" rx="6" fill="#E8DED2"/><rect x="254" y="66" width="64" height="64" rx="6" fill="#DCE6D3"/>
    <circle cx="166" cy="96" r="26" fill="#842D32" opacity=".12"/>
    <path d="M166 64C154 64 146 73 146 84C146 98 166 116 166 116S186 98 186 84C186 73 178 64 166 64Z" fill="#842D32"/><circle cx="166" cy="84" r="6" fill="#FFF8F2"/></svg>`;

  const pad = n => String(n).padStart(2, "0");
  const parts = d => { const [y, m, day] = d.date.split("-").map(Number); return { y, m, day }; };
  const when = d => { const { y, m, day } = parts(d), [hh, mm] = d.time.split(":").map(Number); return new Date(y, m - 1, day, hh, mm); };
  const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };

  /* Мұқаба (алдын ала көруде де) */
  function coverNode(d, guest){
    const box = el("div", "iv-frame");
    box.innerHTML = `<img class="iv-bouquet" src="${I}bouquet.webp" alt="">
      <p class="iv-kicker">Шақыру</p><p class="iv-dear">Құрметті</p><p class="iv-guest"></p>
      <img class="iv-divider" src="${I}divider.webp" alt="">
      <p class="iv-msg"></p><div class="iv-age" hidden><span class="n"></span><span class="u">жас</span></div>
      <p class="iv-host"></p>`;
    box.querySelector(".iv-guest").textContent = (guest || "қонақ") + "!";
    box.querySelector(".iv-msg").textContent = d.message || "Сізді менің туған күніме арналған кешке шақырамын";
    box.querySelector(".iv-host").textContent = d.host || "";
    if (d.age > 0){ box.querySelector(".iv-age").hidden = false; box.querySelector(".iv-age .n").textContent = String(d.age); }
    return box;
  }

  function calendar(d){
    const { y, m, day } = parts(d);
    const first = (new Date(y, m - 1, 1).getDay() + 6) % 7, total = new Date(y, m, 0).getDate();
    const grid = el("div", "iv-cal");
    ["Дс", "Сс", "Ср", "Бс", "Жм", "Сн", "Жс"].forEach(w => grid.append(el("span", "wd", w)));
    for (let i = 0; i < first; i++) grid.append(el("span", "blank"));
    for (let i = 1; i <= total; i++) grid.append(el("span", i === day ? "pick" : "", String(i)));
    return grid;
  }

  function ics(d){
    const t = when(d), end = new Date(t.getTime() + 3 * 3600e3);
    const f = x => `${x.getFullYear()}${pad(x.getMonth() + 1)}${pad(x.getDate())}T${pad(x.getHours())}${pad(x.getMinutes())}00`;
    const esc = s => String(s || "").replace(/[\\;,]/g, m => "\\" + m).replace(/\n/g, "\\n");
    const now = new Date().toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
    const loc = [d.place, d.address].filter(Boolean).join(", ");
    return ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Shirin//KK", "BEGIN:VEVENT",
      `UID:${Date.now()}-${Math.random().toString(36).slice(2)}@shirin.day`, `DTSTAMP:${now}`, `DTSTART:${f(t)}`, `DTEND:${f(end)}`,
      `SUMMARY:${esc(`${d.host} — туған күн`)}`, `LOCATION:${esc(loc)}`, "END:VEVENT", "END:VCALENDAR", ""].join("\r\n");
  }

  function start(d, opts){
    const o = opts || {};
    const { y, m, day } = parts(d), date = when(d);
    const mapHref = d.gis || `https://2gis.kz/search/${encodeURIComponent([d.place, d.address].filter(Boolean).join(", "))}`;
    const root = el("div", "iv"); root.dataset.slide = "0";
    root.setAttribute("role", "region"); root.setAttribute("aria-label", "Туған күнге шақыру");
    root.innerHTML = `
      <div class="iv-stage">
        <div class="iv-bars" aria-hidden="true"><i></i><i></i><i></i></div>
        <button class="iv-music" type="button" aria-pressed="false" aria-label="Әуен">${NOTE}</button>

        <section class="iv-s s-cover on" aria-label="Шақыру"><div class="iv-cover"></div></section>

        <section class="iv-s s-date" aria-label="Күні мен уақыты">
          <p class="iv-kicker an">Күні мен уақыты</p>
          <p class="iv-script an d1 js-month"></p>
          <div class="iv-panel an d2 js-cal"></div>
          <div class="iv-tiles an d3">
            <div class="iv-tile"><span class="l">Күні</span><span class="v js-day"></span><span class="s js-wd"></span></div>
            <div class="iv-tile"><span class="l">Уақыты</span><span class="v js-time"></span><span class="s">Қонақтарды қарсы алу</span></div>
          </div>
          <button class="btn iv-line js-ics an d4" type="button">${CAL}Күнтізбеге қосу</button>
        </section>

        <section class="iv-s s-place" aria-label="Мекенжай">
          <p class="iv-kicker an">Мекенжай</p>
          <p class="iv-script an d1">Қайда?</p>
          <div class="iv-where an d2"><b class="js-place"></b><span class="js-addr"></span></div>
          <a class="iv-map an d3 js-map" target="_blank" rel="noopener" aria-label="Картадан ашу">${MAP}<span>Карта · 2GIS</span></a>
          <a class="btn iv-solid js-gis an d4" target="_blank" rel="noopener">${PIN}<span></span></a>
        </section>

        <section class="iv-s s-count" aria-label="Кері санақ">
          <p class="iv-kicker an">Кешке дейін</p>
          <p class="iv-script an d1">Күтеміз!</p>
          <div class="iv-count an d2" aria-live="off">
            <div><b class="js-d">0</b><span>күн</span></div><div><b class="js-h">00</b><span>сағат</span></div>
            <div><b class="js-m">00</b><span>минут</span></div><div><b class="js-s">00</b><span>секунд</span></div>
          </div>
          <div class="iv-dress an d3" hidden><span class="l">Дресс-код</span><span class="v js-dress"></span></div>
          <p class="iv-glad an d3">Сізді кешімізде көруге қуаныштымын!</p>
          <p class="iv-host an d3 js-host2"></p>
          <div class="iv-acts an d4">
            <a class="btn iv-solid js-wa" target="_blank" rel="noopener" hidden>${WA}<span></span></a>
            <button class="btn iv-line js-again" type="button">Басынан көру</button>
          </div>
        </section>

        <button class="iv-zone prev" type="button" aria-label="Артқа"></button>
        <button class="iv-zone next" type="button" aria-label="Келесі"></button>
        <button class="iv-hint" type="button">Келесі ${CHEV}</button>
      </div>`;
    const $ = s => root.querySelector(s), $$ = s => Array.from(root.querySelectorAll(s));

    const cover = coverNode(d, o.guest);
    const openBtn = el("button", "btn iv-solid iv-open"); openBtn.type = "button";
    openBtn.innerHTML = `Толығырақ ${CHEV}`;
    cover.append(openBtn);
    $(".iv-cover").append(cover);
    $(".js-month").textContent = MONTHS[m - 1];
    $(".js-cal").append(calendar(d));
    $(".js-day").textContent = `${day} ${MONTHS[m - 1].toLowerCase()}`;
    $(".js-wd").textContent = DAYS[(date.getDay() + 6) % 7];
    $(".js-time").textContent = d.time;
    $(".js-place").textContent = d.place;
    $(".js-addr").textContent = d.address || "";
    $(".js-map").href = mapHref;
    $(".js-gis").href = mapHref;
    $(".js-gis span").textContent = d.gis ? "2GIS-те ашу" : "Картадан іздеу";
    if (d.dress){ $(".iv-dress").hidden = false; $(".js-dress").textContent = d.dress; }
    $(".js-host2").textContent = d.host;
    if (d.phone){
      const wa = $(".js-wa"); wa.hidden = false;
      wa.href = `https://wa.me/${d.phone}?text=${encodeURIComponent(`Сәлем, ${d.host}! Шақыруыңызды алдым, рақмет!`)}`;
      wa.querySelector("span").textContent = "WhatsApp арқылы жазу";
    }

    document.body.classList.add("is-iv");
    (o.mount || document.body).append(root);
    const slides = $$(".iv-s"), bars = $$(".iv-bars i");
    let cur = 0;
    slides.forEach((s, i) => s.setAttribute("aria-hidden", String(i !== 0)));
    function go(n){
      n = Math.max(0, Math.min(slides.length - 1, n));
      if (n === cur) return;
      slides.forEach((s, i) => { s.classList.toggle("on", i === n); s.setAttribute("aria-hidden", String(i !== n)); });
      bars.forEach((b, i) => b.classList.toggle("on", i < n));
      cur = n; root.dataset.slide = String(n); root.classList.toggle("is-last", n === slides.length - 1);
      $(".iv-stage").scrollTop = 0;
    }

    /* Кері санақ */
    function tick(){
      let ms = date.getTime() - Date.now();
      if (ms < 0) ms = 0;
      const dd = Math.floor(ms / 864e5), hh = Math.floor(ms / 36e5) % 24, mm = Math.floor(ms / 6e4) % 60, ss = Math.floor(ms / 1e3) % 60;
      $(".js-d").textContent = String(dd); $(".js-h").textContent = pad(hh); $(".js-m").textContent = pad(mm); $(".js-s").textContent = pad(ss);
      if (!ms) $(".iv-glad").textContent = "Кеш басталды!";
    }
    tick(); setInterval(tick, 1000);

    /* Әуен: «Толығырақ» басқанда өзі қосылады */
    const audio = document.getElementById("music"), mb = $(".iv-music");
    function playMusic(quiet){
      if (!audio || !audio.paused) return;
      audio.play().then(() => mb.setAttribute("aria-pressed", "true")).catch(() => { if (!quiet) SHIRIN.toast("Әуенді қосу мүмкін болмады"); });
    }
    if (!audio) mb.hidden = true;
    else {
      mb.addEventListener("click", () => { if (audio.paused) playMusic(); else { audio.pause(); mb.setAttribute("aria-pressed", "false"); } });
      document.addEventListener("visibilitychange", () => { if (document.hidden && !audio.paused){ audio.pause(); mb.setAttribute("aria-pressed", "false"); } });
    }

    openBtn.addEventListener("click", () => { playMusic(true); go(1); });
    $(".iv-zone.next").addEventListener("click", () => go(cur + 1));
    $(".iv-zone.prev").addEventListener("click", () => go(cur - 1));
    $(".iv-hint").addEventListener("click", () => go(cur + 1));
    $(".js-again").addEventListener("click", () => go(0));
    let sx = null, sy = null;
    root.addEventListener("touchstart", e => { sx = e.touches[0].clientX; sy = e.touches[0].clientY; }, { passive:true });
    root.addEventListener("touchend", e => {
      if (sx == null || cur === 0) return;
      const dx = e.changedTouches[0].clientX - sx, dy = e.changedTouches[0].clientY - sy; sx = null;
      if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.4) go(cur + (dx < 0 ? 1 : -1));
    }, { passive:true });
    document.addEventListener("keydown", e => {
      if (e.key === "ArrowRight" && cur > 0) go(cur + 1);
      if (e.key === "ArrowLeft") go(cur - 1);
    });
    $(".js-ics").addEventListener("click", () => {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([ics(d)], { type:"text/calendar" }));
      a.download = "shirin-shakyru.ics"; document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    });
    openBtn.focus({ preventScroll:true });
    if (calm) root.classList.add("calm");
    return { go };
  }

  window.SHIRIN_INVITE = { start, coverNode };
})();
