/*
 * Página personalizada: /madrinhas/lua, /padrinhos/vitor…
 * Lê o nome do endereço e troca o título e a mensagem do topo.
 * Endereço sem nome (ou nome fora da lista) mostra a página do grupo.
 * Para incluir alguém: adicione aqui (endereço em minúsculas, sem acento → nome exibido).
 */
(function () {
  "use strict";

  var PESSOAS = {
    madrinhas: { lua: "Lua", nati: "Nati", lissa: "Lissa", livia: "Livia", carol: "Carol", dani: "Dani" },
    padrinhos: { vitor: "Vitor", lucas: "Lucas", peu: "Peu", iury: "Iury", vini: "Vini", endrick: "Endrick" }
  };

  var parts = location.pathname.split("/").filter(Boolean); // ["madrinhas", "lua"]
  var group = parts[0], slug = (parts[1] || "").toLowerCase();
  var nome = PESSOAS[group] && PESSOAS[group][slug];
  if (!nome) {
    if (slug) history.replaceState(null, "", "/" + group + "/"); // nome desconhecido: versão do grupo
    return;
  }

  var querid = group === "madrinhas" ? "Querida " : "Querido ";
  var h1 = document.querySelector(".guide-hero h1");
  h1.setAttribute("aria-label", querid + nome);
  h1.lastElementChild.textContent = querid.slice(1) + nome; // "Q" fica na capitular manuscrita
  document.querySelector(".guide-hero .gj-lead").textContent =
    nome + ", você acompanhou a nossa história e queremos você ao nosso lado no altar. " +
    "Aqui estão as orientações para o grande dia — com carinho e sem complicação.";
  document.title = nome + " · " + document.title;
})();
