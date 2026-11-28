/* SHIRIN — g.html бетінің скрипті (CSP үшін бөлек файлда) */
(function(){
  "use strict";
  const $ = s => document.querySelector(s);
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let data = null, opened = false;

  function showState(title, text, retry){
    $("#intro").hidden = true; $("#final").hidden = true; $("#state").hidden = false;
    $("#stateTitle").textContent = title; $("#stateText").textContent = text;
    if (retry){ $("#stateBtn").textContent = "Қайталау"; $("#stateBtn").href = location.href; }
  }

  function petals(){
    if (calm) return;
    const gold = ["golden", "burgundy"].includes(data.template), box = $("#fall"), html = [];
    for (let k = 0; k < 9; k++){
      const st = `--x:${6 + (k * 37) % 88}%;--s:${gold ? 6 + k % 4 * 2 : 18 + (k * 7) % 12}px;--d:${9 + (k * 3) % 5}s;--delay:${(k * .55).toFixed(2)}s;--dx:${(k % 2 ? 1 : -1) * (20 + (k * 11) % 26)}px`;
      html.push(gold ? `<i style="${st}"></i>` : `<img src="assets/peony/petal-${1 + k % 6}.webp" alt="" style="${st}">`);
    }
    box.innerHTML = html.join("");
  }

  function reveal(){
    $("#intro").classList.add("gone");
    setTimeout(() => {
      $("#intro").hidden = true; $("#final").hidden = false;
      requestAnimationFrame(() => requestAnimationFrame(() => $("#final").classList.add("show")));
      petals();
      $("#makeOwn").focus({ preventScroll:true });
    }, calm ? 0 : 420);
  }

  function open(){
    if (opened || !data) return; opened = true;
    $("#openBtn").disabled = true;
    if (calm) return reveal();
    const env = $("#env");
    env.classList.add("open");                                  // мөр → қақпақ
    setTimeout(() => env.classList.add("rise"), 950);           // открытка көтеріледі
    setTimeout(reveal, 1850);                                   // толық құттықтау
  }
  $("#openBtn").addEventListener("click", open);
  $("#storyBtn").addEventListener("click", () => data && SHIRIN_STORY.open(data));
  $("#seal").addEventListener("click", open);

  /* Әуен: тек түймені басқанда */
  const audio = $("#music");
  $("#musicBtn").addEventListener("click", () => {
    const b = $("#musicBtn"), on = b.getAttribute("aria-pressed") !== "true";
    if (on){ audio.play().then(() => { b.setAttribute("aria-pressed", "true"); b.querySelector("span").textContent = "Әуенді өшіру"; }).catch(() => SHIRIN.toast("Әуенді қосу мүмкін болмады")); }
    else { audio.pause(); b.setAttribute("aria-pressed", "false"); b.querySelector("span").textContent = "Әуенді қосу"; }
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden && !audio.paused){ audio.pause(); $("#musicBtn").setAttribute("aria-pressed", "false"); $("#musicBtn").querySelector("span").textContent = "Әуенді қосу"; } });

  /* Шағым: сервер режимінде ғана (әкімші қарайды) */
  function setupReport(id){
    if (!SHIRIN.API || !id) return;
    const b = $("#reportBtn"), dlg = $("#reportDlg"); b.hidden = false;
    b.addEventListener("click", () => dlg.showModal());
    $("#reportCancel").addEventListener("click", () => dlg.close());
    $("#reportSend").addEventListener("click", async () => {
      const reason = (dlg.querySelector("input[name=reason]:checked") || {}).value || "other";
      const send = $("#reportSend"); send.disabled = true;
      const r = await SHIRIN.api("/reports", { method:"POST", body:{ greeting:id, reason } });
      send.disabled = false; dlg.close();
      SHIRIN.toast(r.status === 201 ? "Рақмет! Шағым жіберілді." : "Жіберу мүмкін болмады. Кейінірек қайталаңыз.");
      if (r.status === 201) b.hidden = true;
    });
  }

  $("#openBtn").disabled = true;
  SHIRIN.loadGreeting().then(res => {
    if (res.state === "missing") return showState("Құттықтау табылмады", "Сілтемені тексеріңіз немесе жіберген адамнан қайта сұраңыз.");
    if (res.state !== "ok") return showState("Құттықтауды жүктеу мүмкін болмады", "Интернетті тексеріп, қайталап көріңіз.", true);
    data = res.data;
    const m = location.pathname.match(/\/g\/([a-z0-9]{10,24})\/?$/), qs = new URLSearchParams(location.search);
    const id = (m && m[1]) || qs.get("id");
    setupReport(id);
    // ?p=1 — автордың өзі «Ашып көру» арқылы ашқаны: алушының ашқаны ретінде есептелмейді
    SHIRIN.track("greeting_view", { template: data.template, greeting: id || "", place: qs.get("p") === "1" ? "preview" : "" });
    // «Бордо пион» — сторис түрінде (assets/js/bordo.js)
    const onReport = $("#reportBtn").hidden ? null : () => $("#reportBtn").click();
    if (data.template === "bordo" && window.SHIRIN_BORDO){ SHIRIN_BORDO.start(data, { onReport }); return; }
    if (data.template === "botanical" && window.SHIRIN_BOTANICA){ SHIRIN_BOTANICA.start(data, { onReport }); return; }
    renderCard($("#envCard"), data.template, data, { thumb:true });
    renderCard($("#card"), data.template, data);
    $("#intro").hidden = false; $("#openBtn").disabled = false;
  });
})();
