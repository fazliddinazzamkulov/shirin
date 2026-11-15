/* SHIRIN — auth.html: Google-дан қайтқанда кіруді аяқтау */
(function(){
  "use strict";
  const $ = s => document.querySelector(s);
  const TEXT = {
    state: "Кіру уақыты өтіп кетті немесе сілтеме дұрыс емес. Қайта кіріп көріңіз.",
    cancelled: "Кіру тоқтатылды.",
    blocked: "Аккаунтыңыз бұғатталған. Сұрақтар болса, WhatsApp арқылы жазыңыз: +7 775 901 8100.",
    failed: "Кіру мүмкін болмады. Біраздан кейін қайталап көріңіз.",
    network: "Интернет байланысын тексеріп, қайталап көріңіз."
  };
  SHIRIN.auth.finish().then(r => {
    if (r.ok) return location.replace(r.returnTo);
    $("#authWait").hidden = true; $("#authErr").hidden = false;
    $("#authErrText").textContent = TEXT[r.error] || TEXT.failed;
    $("#authRetry").hidden = r.error === "blocked";
    $("#authRetry").addEventListener("click", async e => {
      e.currentTarget.disabled = true;
      try { await SHIRIN.auth.login(r.returnTo); }
      catch(err){ e.currentTarget.disabled = false; SHIRIN.toast("Google арқылы кіру әзірге қолжетімсіз."); }
    });
  });
})();
