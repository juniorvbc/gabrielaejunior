/*
 * Revelar ao rolar — Gabriela e Junior
 *
 * Carregue no <head> com defer. Marque elementos com class="gj-reveal".
 * - Sem JavaScript: o CSS nunca esconde nada (a regra depende de <html class="gj-js">).
 * - Com prefers-reduced-motion: o CSS não anima; os elementos aparecem direto.
 * - Cada elemento é revelado uma vez e deixa de ser observado.
 */
(function () {
  "use strict";

  document.documentElement.classList.add("gj-js");

  function boot() {
    var items = document.querySelectorAll(".gj-reveal");
    if (!("IntersectionObserver" in window)) {
      items.forEach(function (el) { el.classList.add("is-visible"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-visible");
        io.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -10% 0px", threshold: 0.12 });
    items.forEach(function (el) { io.observe(el); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
