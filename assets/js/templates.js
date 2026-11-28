/* =========================================================================
   SHIRIN — туған күн үлгілері және карточка компоненті
   window.SHIRIN_TEMPLATES — 3 үлгі (Бордо пион, Нәзік пион, Ботаника); window.renderCard / updateCard — карточка.
   Генерацияланған фон суреті келгенде үлгіге img: "assets/templates/<id>.webp" қосылады,
   сонда кодпен салынған декор жасырылады.
   ========================================================================= */
(function(){
  "use strict";

  const P = "assets/peony/";
  const B = "assets/bordo/";
  const T = "assets/botanica/";
  window.SHIRIN_TEMPLATES = [
    { id:"bordo",     name:"Бордо пион", decor:`<img class="d1" src="${B}corner-peony.webp" alt=""><img class="d2" src="${B}corner-rose.webp" alt=""><img class="p" src="${B}petal-3.webp" alt="" style="left:76%;bottom:30%;transform:rotate(25deg)"><img class="p" src="${B}petal-7.webp" alt="" style="left:12%;top:24%;transform:rotate(-30deg)">` },
    { id:"peony",     name:"Нәзік пион", decor:`<img class="d1" src="${P}corner.webp" alt=""><img class="d2" src="${P}corner.webp" alt=""><img class="p" src="${P}petal-2.webp" alt="" style="left:72%;bottom:24%;transform:rotate(30deg)"><img class="p" src="${P}petal-4.webp" alt="" style="left:16%;top:22%;transform:rotate(-40deg)">` },
    { id:"botanical", name:"Ботаника",   decor:`<span class="arch"></span><img class="e1" src="${T}corner.webp" alt=""><img class="e2" src="${T}branch.webp" alt="">` }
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
