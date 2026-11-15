/* =========================================================================
   SHIRIN — туған күн үлгілері және карточка компоненті
   window.SHIRIN_TEMPLATES — 6 үлгі; window.renderCard / updateCard — карточка.
   Генерацияланған фон суреті келгенде үлгіге img: "assets/templates/<id>.webp" қосылады,
   сонда кодпен салынған декор жасырылады.
   ========================================================================= */
(function(){
  "use strict";

  const GOLD = `<linearGradient id="gold-g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#EAD3A0"/><stop offset=".45" stop-color="#C29E63"/><stop offset=".7" stop-color="#E9CF96"/><stop offset="1" stop-color="#A9844D"/></linearGradient>`;

  /* Алтын бантик (Бордо сыйлық, Шампань таспа) */
  const BOW = `<svg class="bow" viewBox="0 0 100 80" aria-hidden="true"><defs>${GOLD}</defs>
    <path d="M47 42 L33 76 L41 71 L45 79 L52 45 Z" fill="url(#gold-g)"/><path d="M53 42 L67 76 L59 71 L55 79 L48 45 Z" fill="url(#gold-g)"/>
    <path d="M50 40 C33 16 6 17 9 35 C12 51 33 49 50 40 Z" fill="url(#gold-g)"/><path d="M50 40 C67 16 94 17 91 35 C88 51 67 49 50 40 Z" fill="url(#gold-g)"/>
    <path d="M50 40 C38 27 20 25 18 34 C16 42 34 44 50 40 Z" fill="#9C7A45" opacity=".28"/><path d="M50 40 C62 27 80 25 82 34 C84 42 66 44 50 40 Z" fill="#9C7A45" opacity=".28"/>
    <ellipse cx="50" cy="40" rx="7.5" ry="8.5" fill="url(#gold-g)" stroke="#A9844D" stroke-width=".8"/></svg>`;

  /* Шарлар тобы (Алтын мереке) */
  function balloons(cls){
    const b = [ [34,46,20,"#D9B878","#F4E2B5"], [62,32,17,"#F4EEE6","#FFFFFF"], [18,26,15,"#E8D7C9","#FFF6EE"], [52,66,14,"#C9A86C","#EFD9A6"], [80,58,12,"#F7F1E8","#FFFFFF"] ];
    const defs = b.map((x, i) => `<radialGradient id="bg${cls}${i}" cx=".34" cy=".3" r=".75"><stop offset="0" stop-color="${x[4]}"/><stop offset=".55" stop-color="${x[3]}"/><stop offset="1" stop-color="${x[3]}" stop-opacity=".88"/></radialGradient>`).join("");
    const body = b.map(([x, y, r], i) => `<path d="M${x} ${y + r * 1.15} C ${x - 6} ${y + r * 1.9}, ${x + 10} ${y + r * 2.6}, ${x + 2} ${y + r * 2.9}" fill="none" stroke="#C9B48E" stroke-width=".6"/>
      <ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.15}" fill="url(#bg${cls}${i})"/><path d="M${x - 2.2} ${y + r * 1.13} L${x + 2.2} ${y + r * 1.13} L${x} ${y + r * 1.13 + 3.2} Z" fill="#C9A86C"/>
      <ellipse cx="${x - r * .38}" cy="${y - r * .45}" rx="${r * .16}" ry="${r * .28}" fill="#fff" opacity=".55" transform="rotate(-25 ${x - r * .38} ${y - r * .45})"/>`).join("");
    return `<svg class="${cls}" viewBox="0 0 100 130" aria-hidden="true"><defs>${defs}</defs>${body}</svg>`;
  }
  const CONFETTI = `<svg class="conf" viewBox="0 0 300 400" preserveAspectRatio="none" aria-hidden="true">${
    [[40,170,3,"#C9A86C"],[260,150,2.5,"#E2B9A8"],[150,120,2,"#C9A86C"],[210,210,3,"#E8D7C9"],[70,240,2,"#B69A69"],[240,260,2,"#C9A86C"],[120,200,1.8,"#E2B9A8"],[30,300,2.4,"#E8D7C9"],[280,330,2.2,"#C9A86C"],[180,90,1.6,"#B69A69"]]
      .map(([x, y, r, c]) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${c}" opacity=".85"/>`).join("")}</svg>`;

  /* Пастель таулар (Арман аңғары) */
  const LAND = `<svg class="land" viewBox="0 0 300 190" preserveAspectRatio="xMidYMax slice" aria-hidden="true"><defs>
      <radialGradient id="sun" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#FFF4E6"/><stop offset=".6" stop-color="#FCE6D4" stop-opacity=".9"/><stop offset="1" stop-color="#FCE6D4" stop-opacity="0"/></radialGradient>
      <linearGradient id="m1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E3D2E2"/><stop offset="1" stop-color="#EBDDE6"/></linearGradient>
      <linearGradient id="m2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#D7B6C0"/><stop offset="1" stop-color="#E6CCCF"/></linearGradient>
      <linearGradient id="m3" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#E9C3B4"/><stop offset="1" stop-color="#F1D7C9"/></linearGradient>
      <linearGradient id="m4" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C9A0A6"/><stop offset="1" stop-color="#D9B6B4"/></linearGradient></defs>
    <circle cx="205" cy="62" r="46" fill="url(#sun)"/>
    <path d="M0 98 L38 70 L70 88 L110 52 L150 84 L190 60 L232 90 L268 66 L300 80 L300 190 L0 190 Z" fill="url(#m1)"/>
    <path d="M0 118 L46 92 L84 112 L128 82 L170 110 L214 88 L256 114 L300 96 L300 190 L0 190 Z" fill="url(#m2)" opacity=".95"/>
    <path d="M0 140 C40 126 70 120 110 130 C150 140 190 120 230 126 C260 130 285 138 300 134 L300 190 L0 190 Z" fill="url(#m3)"/>
    <path d="M0 162 C50 150 90 156 140 162 C190 168 240 152 300 158 L300 190 L0 190 Z" fill="url(#m4)" opacity=".9"/>
    <path d="M0 132 C60 128 120 136 180 130 C230 126 270 132 300 130" stroke="#fff" stroke-width="5" opacity=".25" fill="none"/></svg>`;

  const P = "assets/peony/";
  const B = "assets/bordo/";
  window.SHIRIN_TEMPLATES = [
    { id:"bordo",     name:"Бордо пион",    decor:`<img class="d1" src="${B}corner-peony.webp" alt=""><img class="d2" src="${B}corner-rose.webp" alt=""><img class="p" src="${B}petal-3.webp" alt="" style="left:76%;bottom:30%;transform:rotate(25deg)"><img class="p" src="${B}petal-7.webp" alt="" style="left:12%;top:24%;transform:rotate(-30deg)">` },
    { id:"peony",     name:"Нәзік пион",    decor:`<img class="d1" src="${P}corner.webp" alt=""><img class="d2" src="${P}corner.webp" alt=""><img class="p" src="${P}petal-2.webp" alt="" style="left:72%;bottom:24%;transform:rotate(30deg)"><img class="p" src="${P}petal-4.webp" alt="" style="left:16%;top:22%;transform:rotate(-40deg)">` },
    { id:"burgundy",  name:"Бордо сыйлық",  decor:`<span class="frame"></span><span class="rv"></span><span class="rh"></span>${BOW}` },
    { id:"botanical", name:"Ботаника",      decor:`<span class="arch"></span><span class="arch2"></span><img class="e1" src="${P}divider.webp" alt=""><img class="e2" src="${P}divider.webp" alt="">` },
    { id:"golden",    name:"Алтын мереке",  decor:`${CONFETTI}${balloons("bl")}${balloons("br")}` },
    { id:"landscape", name:"Арман аңғары",  decor:LAND },
    { id:"champagne", name:"Шампань таспа", decor:`<span class="frame"></span><span class="rv"></span><span class="rh"></span>${BOW}` }
  ];
  window.SHIRIN_TEMPLATE_IDS = window.SHIRIN_TEMPLATES.map(t => t.id);
  window.getTemplate = id => window.SHIRIN_TEMPLATES.find(t => t.id === id) || window.SHIRIN_TEMPLATES[0];

  /* Ұзын есімдер карточкадан шықпауы үшін өлшемі кішірейеді */
  function nameSize(name){
    const n = [...(name || "")].length;
    return n <= 8 ? "13cqw" : n <= 12 ? "11cqw" : n <= 18 ? "9cqw" : "7.5cqw";
  }

  const KICKER = "Туған күн құтты болсын!";

  /* Карточканы салу. data = {recipient, message, sender}. Пайдаланушы мәтіні тек textContent арқылы қойылады. */
  /* SVG градиенттерінің id-лары әр карточкада бірегей болуы керек: әйтпесе браузер
     жасырылған карточкадағы анықтаманы алып, суретті көрсетпей қояды */
  let uid = 0;
  const uniqueIds = html => { const n = ++uid; return html.replace(/id="([\w-]+)"/g, `id="$1-${n}"`).replace(/url\(#([\w-]+)\)/g, `url(#$1-${n})`); };

  window.renderCard = function(target, tplId, data, opts){
    const t = window.getTemplate(tplId), o = opts || {};
    target.innerHTML = `<article class="gcard tpl-${t.id}${o.thumb ? " thumb" : ""}${t.img ? " has-img" : ""}"${t.img ? ` style="background-image:url('${t.img}')"` : ""}>
      <div class="gc-decor" aria-hidden="true">${t.img ? "" : uniqueIds(t.decor)}</div>
      <div class="gc-in"><p class="gc-kicker">${KICKER}</p><p class="gc-name"></p><span class="gc-rule"></span><p class="gc-msg"></p><p class="gc-from"></p></div></article>`;
    window.updateCard(target, data);
    return target.firstElementChild;
  };
  window.updateCard = function(target, data){
    const d = data || {}, card = target.querySelector(".gcard");
    const name = card.querySelector(".gc-name"), msg = card.querySelector(".gc-msg"), from = card.querySelector(".gc-from");
    name.textContent = d.recipient || "";
    card.style.setProperty("--gc-name-size", nameSize(d.recipient));
    msg.textContent = d.message || "";
    from.textContent = d.sender ? `— ${d.sender}` : "";
    from.hidden = !d.sender;
  };

  /* Дайын мәтіндер (редактор) */
  window.SHIRIN_MESSAGES = [
    { id:"warm",   label:"Жылы",   text:"Туған күнің құтты болсын! Саған зор денсаулық, шексіз бақыт және барлық армандарыңның орындалуын тілеймін. Әр күнің қуаныш пен жылылыққа толы болсын!" },
    { id:"formal", label:"Ресми",  text:"Туған күніңіз құтты болсын! Сізге мықты денсаулық, отбасыңызға береке және ойлаған ісіңіздің бәрі сәтті болуын тілеймін." },
    { id:"love",   label:"Жүректен", text:"Сен бар болғаның үшін рақмет! Өмірің күлкіге, махаббатқа және жарқын сәттерге толы болсын." },
    { id:"short",  label:"Қысқа",  text:"Жаңа жасың жаңа қуаныштар мен жеңістер әкелсін. Жаныңда әрқашан сені жақсы көретін адамдар болсын!" }
  ];
  window.SHIRIN_SAMPLE = { recipient:"Айгерім", message:window.SHIRIN_MESSAGES[0].text, sender:"Әсем" };
})();
