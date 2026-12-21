/*
 * Página inicial: menu escondido na abertura.
 * - O menu aparece ao rolar mais de 24 px (tocar em "role" rola a página) e some ao voltar ao topo.
 * - Sem JavaScript o menu fica sempre visível (o atributo só é posto aqui).
 */
(function () {
  "use strict";

  // Convite enviado pelo WhatsApp (/?c=<token>): a confirmação já abre com o nome preenchido.
  var invite = new URLSearchParams(location.search).get("c");
  if (invite) {
    try { localStorage.setItem("gj-convite-link", invite); } catch (e) {}
    history.replaceState(null, "", location.pathname + location.hash); // o token não fica no histórico
  }

  // Ao atualizar (F5), volta ao topo para a abertura tocar de novo.
  // Quem chega por um link com #âncora continua indo direto para a seção.
  var nav0 = performance.getEntriesByType && performance.getEntriesByType("navigation")[0];
  if ((nav0 && nav0.type === "reload") || !location.hash) {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    if (location.hash) history.replaceState(null, "", location.pathname + location.search);
    window.scrollTo(0, 0);
  }

  var nav = document.getElementById("menu");

  function update() {
    if (window.scrollY > 24) nav.removeAttribute("data-hidden");
    else nav.setAttribute("data-hidden", "");
  }

  update();
  window.addEventListener("scroll", update, { passive: true });
})();

/*
 * Galeria "Momentos": a barra do indicador ativo dura 6 s e, ao terminar
 * (animationend), avança. Pausa com o mouse em cima e no botão pausar.
 * Com prefers-reduced-motion não há animação, logo não há avanço automático.
 */
(function () {
  "use strict";

  var gal = document.getElementById("galeria");
  if (!gal) return;
  var slides = gal.querySelectorAll(".gal__slide");
  var dots = gal.querySelectorAll(".gal__dot");
  var count = gal.querySelector(".gal__count");
  var pauseBtn = gal.querySelector("[data-gal=pause]");
  var n = slides.length, cur = 0, tx = null;
  var pad = function (x) { return String(x).padStart(2, "0"); };

  function go(i) {
    cur = (i + n) % n;
    slides.forEach(function (s, j) {
      s.classList.toggle("is-on", j === cur);
      if (j === cur) s.removeAttribute("aria-hidden"); else s.setAttribute("aria-hidden", "true");
    });
    dots.forEach(function (d, j) {
      d.classList.toggle("is-past", j < cur);
      d.setAttribute("aria-current", j === cur ? "true" : "false");
    });
    count.textContent = pad(cur + 1) + " / " + pad(n);
  }

  dots.forEach(function (d, j) {
    d.addEventListener("click", function () { go(j); });
    d.firstElementChild.addEventListener("animationend", function () { if (j === cur) go(cur + 1); });
  });
  gal.querySelector("[data-gal=prev]").addEventListener("click", function () { go(cur - 1); });
  gal.querySelector("[data-gal=next]").addEventListener("click", function () { go(cur + 1); });
  pauseBtn.addEventListener("click", function () {
    var stopped = gal.classList.toggle("is-stopped");
    pauseBtn.setAttribute("aria-label", stopped ? "Retomar apresentação" : "Pausar apresentação");
  });
  var stage = gal.querySelector(".gal__stage");
  stage.addEventListener("mouseenter", function () { gal.classList.add("is-paused"); });
  stage.addEventListener("mouseleave", function () { gal.classList.remove("is-paused"); });
  stage.addEventListener("touchstart", function (e) { tx = e.touches[0].clientX; }, { passive: true });
  stage.addEventListener("touchend", function (e) {
    if (tx === null) return;
    var dx = e.changedTouches[0].clientX - tx; tx = null;
    if (Math.abs(dx) > 40) go(cur + (dx < 0 ? 1 : -1));
  });

  go(0);
})();
