/*
 * Contagem regressiva — Gabriela e Junior
 *
 * <div class="gj-countdown" data-gj-countdown="2027-03-13T16:00:00-03:00" role="timer" aria-label="Contagem regressiva para o casamento">
 *   <span class="gj-countdown__lead">faltam</span>
 *   <div class="gj-countdown__units">
 *     <div class="gj-countdown__unit"><span class="gj-countdown__value" data-unit="days">0</span><span class="gj-countdown__label">dias</span></div>
 *     <div class="gj-countdown__unit"><span class="gj-countdown__value" data-unit="hours">00</span><span class="gj-countdown__label">horas</span></div>
 *     <div class="gj-countdown__unit"><span class="gj-countdown__value" data-unit="minutes">00</span><span class="gj-countdown__label">min</span></div>
 *     <div class="gj-countdown__unit"><span class="gj-countdown__value" data-unit="seconds">00</span><span class="gj-countdown__label">seg</span></div>
 *   </div>
 * </div>
 *
 * O fuso (-03:00) está fixo na data: o resultado é o mesmo para convidados em qualquer fuso.
 * Depois da data, mostra zeros e adiciona .is-done ao elemento.
 */
(function () {
  "use strict";

  var pad = function (n) { return String(n).padStart(2, "0"); };

  function init(el) {
    var target = Date.parse(el.getAttribute("data-gj-countdown"));
    if (isNaN(target)) return;

    var fields = {};
    el.querySelectorAll("[data-unit]").forEach(function (node) {
      fields[node.getAttribute("data-unit")] = node;
    });

    // Cada algarismo numa caixa de largura fixa (.gj-countdown__digit): a fonte
    // tem algarismos de larguras diferentes e, sem isso, os números "pulam".
    function render(node, text) {
      node.textContent = "";
      text.split("").forEach(function (ch) {
        var d = document.createElement("span");
        d.className = "gj-countdown__digit";
        d.textContent = ch;
        node.appendChild(d);
      });
    }

    function tick() {
      var ms = Math.max(0, target - Date.now());
      var values = {
        days: String(Math.floor(ms / 86400000)),
        hours: pad(Math.floor(ms / 3600000) % 24),
        minutes: pad(Math.floor(ms / 60000) % 60),
        seconds: pad(Math.floor(ms / 1000) % 60)
      };
      Object.keys(values).forEach(function (k) {
        if (fields[k] && fields[k].textContent !== values[k]) render(fields[k], values[k]);
      });
      if (ms === 0) {
        el.classList.add("is-done");
        return;
      }
      // alinha ao próximo segundo cheio para não "pular" números
      setTimeout(tick, 1000 - (Date.now() % 1000));
    }

    // leitores de tela não precisam ouvir cada segundo
    if (fields.seconds) fields.seconds.setAttribute("aria-hidden", "true");
    tick();
  }

  function boot() {
    document.querySelectorAll("[data-gj-countdown]").forEach(init);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
