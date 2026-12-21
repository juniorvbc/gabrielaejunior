/*
 * Painel dos noivos (/admin/). Login por senha única; API em /api/admin/*.
 * Escritas levam o cabeçalho X-GJ (o servidor recusa sem ele: proteção contra CSRF).
 */
(function () {
  "use strict";

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };

  function api(method, path, body, type) {
    var headers = { "X-GJ": "1" };
    if (body !== undefined) headers["Content-Type"] = type || "application/json";
    return fetch(path, {
      method: method, headers: headers, credentials: "same-origin",
      body: body === undefined ? undefined : (type ? body : JSON.stringify(body))
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (res.status === 401) showLogin();
        if (!res.ok) { var err = new Error(data.erro || "Erro inesperado."); err.status = res.status; throw err; }
        return data;
      });
    });
  }

  // ── Formatação ────────────────────────────────────────────────────────
  var brl = function (c) { return (c / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); };
  var date = function (iso) { return iso ? new Date(iso).toLocaleDateString("pt-BR") : "—"; };
  var plain = function (s) { return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase(); }; // busca sem acento
  var local = function (d) { return d.length >= 12 && d.indexOf("55") === 0 ? d.slice(2) : d; }; // tira o DDI
  function phone(d) {
    d = local(d || "");
    if (d.length < 10) return d || "—";
    return "(" + d.slice(0, 2) + ") " + d.slice(2, d.length - 4) + "-" + d.slice(-4);
  }
  function masked(d) {
    d = local(d || "");
    if (d.length < 10) return d ? "••••" : "—";
    return "(" + d.slice(0, 2) + ") " + d.charAt(2) + "••••-••" + d.slice(-2);
  }
  var link = function (c) { return location.origin + "/confirmar/?c=" + c.token; };
  // "Ana, Bia e Caio"
  function names(list) { return list.length < 2 ? list.join("") : list.slice(0, -1).join(", ") + " e " + list[list.length - 1]; }
  function inviteText(c) {
    var people = c.pessoas.map(function (p) { return "*" + p.nome + "*"; }); // *negrito* no WhatsApp
    var you = people.length > 1 ? "vocês" : "você";
    return "Oi, " + (names(people) || "*" + c.nome + "*") + "!\n\n" +
      "Com muita alegria, convidamos " + you + " para o nosso casamento: sábado, 13 de março de 2027, às 16h, na Casa Baluarte, em Salvador.\n\n" +
      "No site estão todos os detalhes e a confirmação de presença, que deve ser feita até 13 de fevereiro para que possamos organizar tudo da melhor forma possível:\n" +
      location.origin + "/?c=" + c.token + "\n\n" +
      "Vai ser uma alegria ter " + you + " com a gente!\nGabriela e Junior";
  }
  var wa = function (c, text) {
    var to = local(c.telefone).length <= 11 ? "55" + local(c.telefone) : c.telefone;
    return "https://wa.me/" + to + "?text=" + encodeURIComponent(text);
  };
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  }

  // conf (todos vão) · parc · rec (ninguém vai) · pend (sem resposta)
  function status(c) {
    if (!c.respondido_em) return "pend";
    var yes = c.pessoas.filter(function (p) { return p.vai; }).length;
    return yes === c.pessoas.length ? "conf" : (yes === 0 ? "rec" : "parc");
  }
  var BADGE = {
    conf: ["gj-badge--success", "Confirmado"], parc: ["gj-badge--success", "Parcial"],
    pend: ["gj-badge--pending", "Pendente"], rec: ["gj-badge--declined", "Não vai"]
  };

  // ── Estado ────────────────────────────────────────────────────────────
  var invites = [], gifts = [], filter = "todos", current = null;
  var drawer = $("#gaveta"), form = $("[data-view=form]", drawer), detail = $("[data-view=detail]", drawer);

  // ── Entrar / sair ─────────────────────────────────────────────────────
  function showLogin() {
    $("#painel").hidden = true;
    $("#entrar").hidden = false;
    if (drawer.open) drawer.close();
    $("#adm-senha").focus();
  }

  $("#form-login").addEventListener("submit", function (e) {
    e.preventDefault();
    var msg = $("[data-login-msg]");
    var field = e.target.senha;
    msg.textContent = "";
    field.removeAttribute("aria-invalid");
    if (!field.value) { field.focus(); return; }
    api("POST", "/api/admin/login", { senha: field.value }).then(function () {
      field.value = "";
      start();
    }, function (err) {
      msg.textContent = err.message;
      field.setAttribute("aria-invalid", "true");
      field.select();
    });
  });

  $("[data-logout]").addEventListener("click", function () {
    api("POST", "/api/admin/sair").then(showLogin, showLogin);
  });

  function start() {
    $("#entrar").hidden = true;
    $("#painel").hidden = false;
    var days = Math.max(0, Math.floor((Date.parse("2027-03-13T16:00:00-03:00") - Date.now()) / 86400000));
    $("[data-days]").textContent = "Faltam " + days + " dias";
    loadInvites();
    loadGifts();
  }

  // ── Abas ──────────────────────────────────────────────────────────────
  var tabs = $$("[role=tab]");
  function selectTab(tab) {
    tabs.forEach(function (t) {
      var on = t === tab;
      t.setAttribute("aria-selected", on);
      t.tabIndex = on ? 0 : -1;
      $("#" + t.getAttribute("aria-controls")).hidden = !on;
    });
  }
  tabs.forEach(function (t, i) {
    t.addEventListener("click", function () { selectTab(t); });
    t.addEventListener("keydown", function (e) {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      var next = tabs[(i + (e.key === "ArrowRight" ? 1 : tabs.length - 1)) % tabs.length];
      selectTab(next); next.focus();
    });
  });

  // ── Convidados ────────────────────────────────────────────────────────
  function loadInvites() {
    return api("GET", "/api/admin/convites").then(setInvites, convError);
  }
  function setInvites(list) { invites = list; renderInvites(); }
  function convError(err) {
    var box = $("[data-conv-erro]");
    box.textContent = err.message;
    box.hidden = false;
  }

  function renderInvites() {
    $("[data-conv-erro]").hidden = true;
    var total = 0, conf = 0, pend = 0, restr = 0;
    invites.forEach(function (c) {
      total += c.pessoas.length;
      if (!c.respondido_em) pend += c.pessoas.length;
      conf += c.pessoas.filter(function (p) { return p.vai === true; }).length;
      if (c.restricao) restr++;
    });
    var pct = total ? Math.round(((total - pend) / total) * 100) : 0;
    var st = { conf: conf, total: total, pend: pend, rec: total - conf - pend, restr: restr, pct: pct + "%" };
    Object.keys(st).forEach(function (k) { $("[data-st=" + k + "]").textContent = st[k]; });
    $("[data-st=bar]").style.setProperty("--value", pct + "%");
    $(".gj-progress").setAttribute("aria-valuenow", pct);

    var q = plain($("#adm-busca").value.trim());
    var shown = invites.filter(function (c) {
      if (q && plain(c.nome + " " + c.pessoas.map(function (p) { return p.nome; }).join(" ")).indexOf(q) === -1) return false;
      var s = status(c);
      if (filter === "conf") return s === "conf" || s === "parc";
      return filter === "todos" || s === filter;
    });

    var tbody = $("[data-rows]");
    tbody.textContent = "";
    shown.forEach(function (c) {
      var s = status(c);
      var tr = el("tr");
      tr.append(el("td", "adm-name", c.nome), el("td", "", c.lado || "—"), el("td", "gj-num", masked(c.telefone)),
        el("td", "gj-num", c.pessoas.filter(function (p) { return p.vai; }).length + " / " + c.pessoas.length));
      var tdS = el("td");
      var badge = s === "pend" && c.convidado_em ? ["gj-badge--invited", "Convidado"] : BADGE[s];
      tdS.append(el("span", "gj-badge " + badge[0], badge[1]));
      tr.append(tdS, el("td", "", c.restricao || "—"));
      var act = el("td", "adm-right");
      if (s === "pend" && c.telefone) {
        // abre o WhatsApp com o convite e marca como convidado (dá para mandar de novo)
        var inv = el("a", c.convidado_em ? "adm-sent" : "", c.convidado_em ? "✓ Reenviar convite" : "Convidar");
        if (c.convidado_em) inv.title = "Convite enviado em " + new Date(c.convidado_em).toLocaleDateString("pt-BR");
        inv.href = wa(c, inviteText(c));
        inv.target = "_blank"; inv.rel = "noopener";
        inv.addEventListener("click", function () {
          api("POST", "/api/admin/convites/" + c.id + "/convidado").then(setInvites, convError);
        });
        act.append(inv);
        var a = el("a", "", "Lembrar");
        a.href = wa(c, "Oi! Ainda não recebemos sua confirmação para o casamento de Gabriela e Junior. Responde até 13 de fevereiro, por aqui: " + link(c));
        a.target = "_blank"; a.rel = "noopener";
        act.append(a);
      }
      var b = el("button", "gj-link-btn", "Detalhes");
      b.type = "button";
      b.addEventListener("click", function () { openDetail(c); });
      act.append(b);
      tr.append(act);
      tbody.append(tr);
    });
    $("[data-empty]").hidden = shown.length > 0;
  }

  $("#adm-busca").addEventListener("input", renderInvites);
  $$("[data-filter]").forEach(function (chip) {
    chip.addEventListener("click", function () {
      filter = chip.dataset.filter;
      $$("[data-filter]").forEach(function (c) { c.setAttribute("aria-pressed", c === chip); });
      renderInvites();
    });
  });

  $("[data-import]").addEventListener("change", function (e) {
    var file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    file.text().then(function (text) {
      return api("POST", "/api/admin/convites.csv", text, "text/csv");
    }).then(function (list) {
      setInvites(list);
      alert("Planilha importada.");
    }, convError);
  });

  // ── Painel lateral ────────────────────────────────────────────────────
  function openDrawer(title, view) {
    $("#gaveta-titulo").textContent = title;
    detail.hidden = view !== "detail";
    form.hidden = view !== "form";
    if (!drawer.open) drawer.showModal();
  }
  $("[data-close]", drawer).addEventListener("click", function () { drawer.close(); });

  function openDetail(c) {
    current = c;
    $("[data-d=meta]", detail).textContent = (c.lado || "—") + " · " + phone(c.telefone);
    $("[data-d=answered]", detail).textContent = date(c.respondido_em);
    var box = $("[data-d=people]", detail);
    box.textContent = "";
    c.pessoas.forEach(function (p) {
      var row = el("div", "answer-row");
      row.append(el("span", "", p.nome), el("span", "", p.vai === null ? "Sem resposta" : (p.vai ? "Vai" : "Não vai")));
      box.append(row);
    });
    $("[data-d=restr]", detail).textContent = c.restricao || "—";
    $("[data-d=note]", detail).textContent = c.recado || "—";
    $("[data-copy]", detail).textContent = "Copiar link do convite";
    openDrawer(c.nome, "detail");
  }

  $("[data-copy]", detail).addEventListener("click", function (e) {
    var btn = e.currentTarget;
    navigator.clipboard.writeText(link(current)).then(function () { btn.textContent = "Link copiado"; },
      function () { prompt("Copie o link:", link(current)); });
  });

  function openForm(c) {
    current = c;
    form.nome.value = c ? c.nome : "";
    form.pessoas.value = c ? c.pessoas.map(function (p) { return p.nome; }).join("\n") : "";
    form.telefone.value = c ? phone(c.telefone).replace("—", "") : "";
    form.lado.value = c && c.lado ? c.lado : "Noiva";
    $("[data-form-erro]", form).textContent = "";
    $("[data-delete]", form).hidden = !c;
    $("[data-csv-hint]", form).hidden = !!c;
    // resposta de cada pessoa, editável pelo painel
    $("[data-answers]", form).hidden = !c;
    var rows = $("[data-answer-rows]", form);
    rows.textContent = "";
    (c ? c.pessoas : []).forEach(function (p) {
      var row = el("div", "answer-row");
      var label = el("label", "", p.nome);
      var sel = el("select", "gj-select");
      label.htmlFor = sel.id = "r-" + p.id;
      sel.dataset.id = p.id;
      [["", "Sem resposta"], ["sim", "Vai"], ["nao", "Não vai"]].forEach(function (o) {
        var opt = el("option", "", o[1]);
        opt.value = o[0];
        sel.append(opt);
      });
      sel.value = p.vai === null ? "" : (p.vai ? "sim" : "nao");
      row.append(label, sel);
      rows.append(row);
    });
    openDrawer(c ? "Editar convite" : "Novo convite", "form");
    form.nome.focus();
  }
  $("[data-new]").addEventListener("click", function () { openForm(null); });
  $("[data-edit]", detail).addEventListener("click", function () { openForm(current); });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    // pessoas que continuam com o mesmo nome mantêm o id (e a resposta)
    var old = current ? current.pessoas.slice() : [];
    var pessoas = form.pessoas.value.split("\n").map(function (n) { return n.trim(); }).filter(Boolean).map(function (n) {
      var i = old.findIndex(function (p) { return p.nome === n; });
      var id = i >= 0 ? old.splice(i, 1)[0].id : 0;
      var sel = id && $("select[data-id='" + id + "']", form);
      return { id: id, nome: n, vai: sel && sel.value ? sel.value === "sim" : null };
    });
    var body = { nome: form.nome.value, lado: form.lado.value, telefone: form.telefone.value, pessoas: pessoas, respostas: !!current };
    var btn = $("button[type=submit]", form);
    btn.disabled = true;
    api(current ? "PUT" : "POST", "/api/admin/convites" + (current ? "/" + current.id : ""), body)
      .then(function (list) { setInvites(list); drawer.close(); },
        function (err) { $("[data-form-erro]", form).textContent = err.message; })
      .then(function () { btn.disabled = false; });
  });

  $("[data-delete]", form).addEventListener("click", function () {
    if (!current || !confirm("Apagar o convite “" + current.nome + "”? As respostas dele também somem.")) return;
    api("DELETE", "/api/admin/convites/" + current.id).then(function (list) { setInvites(list); drawer.close(); },
      function (err) { $("[data-form-erro]", form).textContent = err.message; });
  });

  // ── Presentes ─────────────────────────────────────────────────────────
  function loadGifts() { return api("GET", "/api/admin/presentes").then(setGifts, function () {}); }
  function setGifts(list) {
    gifts = list;
    var total = gifts.reduce(function (s, g) { return s + (g.valor_centavos || 0); }, 0);
    $("[data-gs=total]").textContent = brl(total);
    $("[data-gs=count]").textContent = gifts.length;
    $("[data-gs=notes]").textContent = gifts.filter(function (g) { return g.recado; }).length;

    var tbody = $("[data-gift-rows]");
    tbody.textContent = "";
    gifts.forEach(function (g) {
      var tr = el("tr");
      tr.append(el("td", "gj-num", date(g.pago_em)), el("td", "adm-name", g.de), el("td", "", g.titulo),
        el("td", "gj-num", brl(g.valor_centavos || 0)), el("td", "adm-note", g.recado || "—"));
      tbody.append(tr);
    });
    $("[data-gift-empty]").hidden = gifts.length > 0;
  }

  // ── Início ────────────────────────────────────────────────────────────
  fetch("/api/admin/eu", { credentials: "same-origin" }).then(function (res) {
    if (res.ok) start(); else showLogin();
  }, showLogin);
})();
