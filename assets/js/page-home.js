/* SHIRIN — index.html бетінің скрипті (CSP үшін бөлек файлда) */
(function(){
  const grid = document.getElementById("templateGrid");
  const ARROW = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14"/><path d="m12 5 7 7-7 7"/></svg>';
  SHIRIN_TEMPLATES.forEach(t => {
    const a = document.createElement("a");
    a.className = "tcard" + (t.id === "bordo" ? " is-new" : ""); a.href = `create.html?t=${t.id}`; a.dataset.template = t.id;
    a.setAttribute("aria-label", `${t.name} — таңдау`);
    a.innerHTML = `<div class="tprev"></div><div class="tcard-meta"><b>${t.name}${t.id === "bordo" ? ' <em class="new-badge">Жаңа</em>' : ""}</b><span>Таңдау ${ARROW}</span></div>`;
    renderCard(a.querySelector(".tprev"), t.id, SHIRIN_SAMPLE, { thumb:true });
    grid.append(a);
  });
  renderCard(document.getElementById("finalCard"), "champagne", SHIRIN_SAMPLE, { thumb:true });

  SHIRIN.track("home_view");
  document.addEventListener("click", e => {
    const c = e.target.closest("[data-cta]"); if (c) SHIRIN.track("cta_click", { place: c.dataset.cta });
    const t = e.target.closest(".tcard"); if (t) SHIRIN.track("template_select", { template: t.dataset.template, place: "home" });
  });
})();
