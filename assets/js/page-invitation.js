/* SHIRIN — i.html: қонақ шақыруды ашады */
(function(){
  "use strict";
  const $ = s => document.querySelector(s);
  function state(title, text){ $("#ivState").hidden = false; $("#ivStateTitle").textContent = title; $("#ivStateText").textContent = text; }
  SHIRIN.loadInvite().then(res => {
    if (res.state === "missing") return state("Шақыру табылмады", "Сілтемені тексеріңіз немесе жіберген адамнан қайта сұраңыз.");
    if (res.state !== "ok") return state("Шақыруды жүктеу мүмкін болмады", "Интернетті тексеріп, бетті жаңартыңыз.");
    SHIRIN_INVITE.start(res.data, { guest: res.guest });
    SHIRIN.track("greeting_view", { template:"invite", greeting: res.id || "", place: new URLSearchParams(location.search).get("p") === "1" ? "preview" : "" });
  });
})();
