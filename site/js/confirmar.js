/*
 * Confirmação de presença — busca → envelope → formulário/resposta → presentes.
 * Fluxo e tempos: design/README.md §3.
 *
 * `api` conversa com o servidor (server/, rotas /api/convite/...). O token do
 * convite é a credencial: vem no link enviado por WhatsApp (?c=<token>) ou da busca.
 */
(function () {
  "use strict";

  // ── Dados ─────────────────────────────────────────────────────────────
  function request(method, path, body) {
    return fetch(path, {
      method: method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined
    }).then(function (res) {
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok) { var err = new Error(data.erro || "erro"); err.status = res.status; throw err; }
        return data;
      });
    });
  }
  var brl = function (cents) { return (cents / 100).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }); };
  // formato do servidor → formato usado pela tela
  function toInvite(token, c) {
    return {
      token: token, name: c.nome, restr: c.restricao, msg: c.recado,
      answeredAt: c.respondido_em ? new Date(c.respondido_em).toLocaleDateString("pt-BR") : "",
      people: c.pessoas.map(function (p) { return { id: p.id, name: p.nome, going: p.vai }; }),
      gifts: c.presentes.map(function (g) { return { title: g.titulo, value: brl(g.valor_centavos) }; })
    };
  }
  var base = function (token) { return "/api/convite/" + encodeURIComponent(token); };
  var scope = function (invite) { return invite ? base(invite.token) : "/api"; };

  var api = {
    load: function (token) {
      return request("GET", base(token)).then(function (c) { return toInvite(token, c); });
    },
    // null = não encontrado
    find: function (q) {
      return request("POST", "/api/convite/busca", { q: q }).then(
        function (r) { return api.load(r.token); },
        function (err) { if (err.status === 404) return null; throw err; });
    },
    save: function (invite) {
      return request("POST", base(invite.token) + "/resposta", {
        pessoas: invite.people.map(function (p) { return { id: p.id, vai: p.going }; }),
        restricao: invite.restr, recado: invite.msg
      }).then(function (c) { return toInvite(invite.token, c); });
    },
    // a lista é aberta: sem convite (/presentes/ direto), o presente vai sem convite ligado
    gifts: function (invite) {
      return request("GET", scope(invite) + "/presentes").then(function (r) {
        return {
          free: { id: null, title: "Presente com valor livre", value: "Você escolhe o valor" },
          list: r.presentes.map(function (g) {
            return { id: g.id, title: g.titulo, text: g.descricao, value: g.valor_centavos ? brl(g.valor_centavos) : "[VALOR]", cents: g.valor_centavos, image: g.imagem };
          })
        };
      });
    },
    // cobra pelo Asaas: Pix devolve o QR Code; cartão já volta pago (ou erro)
    pay: function (invite, body) {
      return request("POST", scope(invite) + "/presentes", body);
    },
    payStatus: function (invite, id) {
      return request("GET", scope(invite) + "/presentes/" + id);
    }
  };

  // ── Elementos ─────────────────────────────────────────────────────────
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var REMEMBER = "gj-convite";
  var LINKED = "gj-convite-link"; // token do link /?c=… aberto na página inicial
  var suggested = null;

  var titleBox = $("#titulo"), stage = $("#palco"), search = $("#busca"), envWrap = $(".env-wrap", search);
  var formBusca = $("#form-busca"), q = $("#q"), qErr = $("#q-erro");
  var sheet = $("#folha"), formRsvp = $("#form-rsvp"), status = $("#resposta"), rsvpErr = $("#rsvp-erro");
  var giftsBox = $("#presentes"), dialog = $("#pix"), tips = $("#lembretes"), cue = $("[data-tips-cue]");

  var invite = null;   // como está salvo
  var editing = false;
  var timers = [];

  // ── Busca ─────────────────────────────────────────────────────────────
  function setBusy(on) { $$("input, button", formBusca).forEach(function (el) { el.disabled = on; }); }
  function searchError(text) {
    qErr.textContent = text;
    if (text) q.setAttribute("aria-invalid", "true"); else q.removeAttribute("aria-invalid");
  }
  q.addEventListener("input", function () { searchError(""); });

  formBusca.addEventListener("submit", function (e) {
    e.preventDefault();
    var value = q.value.trim();
    if (suggested && value === suggested.name) { // nome vindo do link do convite: abre direto pelo token
      try { localStorage.setItem(REMEMBER, suggested.token); } catch (err) {}
      openInvite(suggested, !reduce);
      return;
    }
    if (value.length < 3) { searchError("Digite pelo menos 3 letras."); q.focus(); return; }
    setBusy(true);
    searchError("");
    api.find(value).then(function (inv) {
      if (!inv) {
        setBusy(false);
        searchError("Não encontramos esse convite. Confira a grafia ou fale com a gente.");
        q.focus();
        return;
      }
      try { localStorage.setItem(REMEMBER, inv.token); } catch (err) {}
      openInvite(inv, !reduce);
    }, function (err) {
      setBusy(false);
      searchError(err.status === 429 ? err.message : "Não foi possível buscar agora. Tente de novo em instantes.");
    });
  });

  // Mudanças de tela que mexem na altura da página: a baía do rodapé desliza até
  // a nova posição em vez de pular (View Transitions; sem suporte, troca direto).
  // Troca o conteúdo na hora e só a baía do rodapé desliza da posição antiga para a nova (FLIP).
  // Antes era View Transition, que congela a tela numa "foto" por 1,4 s e trava o scroll.
  var bay = $(".page > .gj-bay");
  function smooth(change) {
    if (reduce || !bay || !bay.animate) return change();
    var before = bay.getBoundingClientRect().top;
    change();
    var delta = before - bay.getBoundingClientRect().top;
    if (Math.abs(delta) > 1) {
      bay.animate([{ transform: "translateY(" + delta + "px)" }, { transform: "none" }],
        { duration: 1400, easing: "cubic-bezier(.45, 0, .2, 1)" }); // começa e termina devagar
    }
  }

  // ── Envelope → folha ──────────────────────────────────────────────────
  function openInvite(inv, animate) {
    invite = inv;
    try { localStorage.removeItem(LINKED); } catch (e) {} // aberto: nas próximas visitas entra direto o o convite lembrado
    editing = false;
    var render = function () { if (inv.answeredAt) showStatus(false); else showForm(); };

    if (!animate) {
      smooth(function () {
        search.hidden = true;
        sheet.hidden = false;
        tips.hidden = cue.hidden = false;
        render();
      });
      return;
    }
    // 0–2,05 s: selo, aba e cartão subindo
    envWrap.classList.remove("is-idle");
    envWrap.classList.add("is-opening");
    timers.push(setTimeout(function () {
      // 2,1–3,95 s: a folha cresce a partir do cartão, envelope some, conteúdo entra
      render();
      sheet.hidden = false;
      sheet.classList.add("is-expanding");
      search.classList.add("is-fading");
    }, 2100));
    timers.push(setTimeout(function () {
      smooth(function () {
        sheet.classList.remove("is-expanding");
        search.hidden = true;
        tips.hidden = cue.hidden = false;
        focusHeading();
      });
    }, 4000));
  }

  function backToSearch() {
    timers.forEach(clearTimeout); timers = [];
    try { localStorage.removeItem(REMEMBER); } catch (e) {}
    invite = null;
    window.scrollTo({ top: 0, behavior: "instant" }); // a busca é curta: começa do topo
    smooth(function () {
      sheet.hidden = true;
      tips.hidden = cue.hidden = true;
      search.hidden = false;
      search.classList.remove("is-fading");
      envWrap.classList.remove("is-opening");
      envWrap.classList.add("is-idle");
      setBusy(false);
      q.value = "";
      q.focus();
    });
  }

  function focusHeading() {
    var view = formRsvp.hidden ? status : formRsvp;
    var h = $("h1", view);
    h.tabIndex = -1;
    h.focus({ preventScroll: true });
  }

  // ── Formulário ────────────────────────────────────────────────────────
  function showForm() {
    status.hidden = true;
    formRsvp.hidden = false;
    rsvpErr.textContent = "";

    $("[data-invite-name]", formRsvp).textContent = invite.name;
    var n = invite.people.length;
    $("[data-seats]", formRsvp).textContent = n + (n === 1 ? " lugar reservado" : " lugares reservados");

    var box = $("[data-people]", formRsvp);
    box.textContent = "";
    invite.people.forEach(function (p, i) {
      var row = document.createElement("div");
      row.className = "gj-person";
      row.setAttribute("role", "radiogroup");
      var name = document.createElement("span");
      name.className = "gj-person__name";
      name.id = "pessoa-" + i;
      name.textContent = p.name;
      row.setAttribute("aria-labelledby", name.id);
      var choices = document.createElement("div");
      choices.className = "gj-person__choices";
      [[true, "Confirmo presença", "gj-choice"], [false, "Não poderei", "gj-choice gj-choice--decline"]].forEach(function (c) {
        var label = document.createElement("label");
        label.className = c[2];
        var input = document.createElement("input");
        input.type = "radio";
        input.name = "p" + i;
        input.value = c[0] ? "sim" : "nao";
        input.checked = p.going === c[0];
        input.addEventListener("change", function () { rsvpErr.textContent = ""; });
        var span = document.createElement("span");
        span.textContent = c[1];
        label.append(input, span);
        choices.append(label);
      });
      row.append(name, choices);
      box.append(row);
    });

    formRsvp.msg.value = invite.msg || "";
    $("[data-cancel]", formRsvp).textContent = editing ? "Cancelar alteração" : "Não é o meu convite";
    $("[data-submit]", formRsvp).textContent = editing ? "Salvar alteração" : "Enviar resposta";
  }

  formRsvp.addEventListener("submit", function (e) {
    e.preventDefault();
    var missing = null;
    var people = invite.people.map(function (p, i) {
      var picked = $("input[name=p" + i + "]:checked", formRsvp);
      if (!picked && !missing) missing = $("input[name=p" + i + "]", formRsvp);
      return { id: p.id, name: p.name, going: picked ? picked.value === "sim" : null };
    });
    if (missing) {
      rsvpErr.textContent = "Responda para cada pessoa do convite antes de enviar.";
      missing.focus();
      return;
    }
    var btn = $("[data-submit]", formRsvp);
    btn.disabled = true;
    api.save(Object.assign({}, invite, { people: people, msg: formRsvp.msg.value.trim() }))
      .then(function (saved) {
        invite = saved;
        editing = false;
        smooth(function () { showStatus(true); focusHeading(); });
      }, function (err) {
        rsvpErr.textContent = err.status === 400 ? err.message : "Não foi possível enviar agora. Tente de novo em instantes.";
      })
      .then(function () { btn.disabled = false; });
  });

  $("[data-cancel]", formRsvp).addEventListener("click", function () {
    if (editing) { editing = false; smooth(function () { showStatus(false); focusHeading(); }); }
    else backToSearch();
  });

  // ── Resposta ──────────────────────────────────────────────────────────
  function showStatus(justSent) {
    formRsvp.hidden = true;
    status.hidden = false;
    $("[data-thanks]", status).hidden = !justSent;
    $("[data-mono]", status).hidden = justSent;
    $("[data-invite-name]", status).textContent = invite.name;

    var going = invite.people.filter(function (p) { return p.going; }).length;
    $("[data-summary]", status).textContent = going === 0
      ? "Vamos sentir sua falta — obrigado por avisar."
      : (going === 1 ? "1 pessoa confirmada" : going + " pessoas confirmadas") + ". Até 13 de março!";

    var rows = $("[data-rows]", status);
    rows.textContent = "";
    invite.people.forEach(function (p) {
      var row = document.createElement("div");
      row.className = "answer-row";
      var name = document.createElement("span");
      name.textContent = p.name;
      var badge = document.createElement("span");
      badge.className = "gj-badge " + (p.going ? "gj-badge--success" : "gj-badge--declined");
      badge.textContent = p.going ? "Vai" : "Não vai";
      row.append(name, badge);
      rows.append(row);
    });
    $("[data-msg]", status).textContent = invite.msg || "—";
    $("[data-answered]", status).textContent = invite.answeredAt;

    var given = $("[data-given-rows]", status);
    given.textContent = "";
    invite.gifts.forEach(function (g) {
      var row = document.createElement("div");
      row.className = "answer-row";
      var title = document.createElement("span");
      title.textContent = g.title;
      var value = document.createElement("span");
      value.textContent = g.value;
      row.append(title, value);
      given.append(row);
    });
    $("[data-given]", status).hidden = invite.gifts.length === 0;
  }

  $("[data-edit]", status).addEventListener("click", function () {
    editing = true;
    smooth(function () { showForm(); focusHeading(); });
  });
  // volta para a busca e esquece o convite salvo neste aparelho
  $("[data-other]", status).addEventListener("click", backToSearch);

  // ── Presentes ─────────────────────────────────────────────────────────
  var gift = null, freeGift = null;

  // /presentes/: abre direto na lista, com ou sem convite
  var direct = /^\/presentes/.test(location.pathname);
  $("[data-gifts]", status).addEventListener("click", function () { showGifts(); });
  function showGifts() {
    api.gifts(invite).then(function (gifts) {
      freeGift = gifts.free;
      var grid = $("[data-gift-grid]", giftsBox);
      grid.textContent = "";
      gifts.list.forEach(function (g) {
        var card = document.createElement("article");
        card.className = "gj-card gj-gift gj-enter";
        card.innerHTML = '<div class="gj-frame gj-frame--arch"></div>' +
          '<h2 class="gj-h3 gj-gift__title"></h2><p class="gj-gift__text"></p><span class="gj-gift__value"></span>' +
          '<button class="gj-btn gj-btn--secondary gj-btn--block" type="button">Presentear</button>';
        var frame = $(".gj-frame", card);
        if (g.image) {
          var img = document.createElement("img");
          img.src = g.image; img.alt = ""; img.loading = "lazy";
          frame.append(img);
        } else {
          frame.classList.add("gj-placeholder");
          frame.dataset.label = "Imagem";
        }
        $(".gj-gift__title", card).textContent = g.title;
        if (g.text) $(".gj-gift__text", card).textContent = g.text;
        else $(".gj-gift__text", card).remove();
        $(".gj-gift__value", card).textContent = g.value;
        $("button", card).addEventListener("click", function () { openPix(g); });
        grid.append(card);
      });
      var answered = invite && invite.answeredAt;
      var first = answered && invite.people[0] ? invite.people[0].name.split(" ")[0] : "";
      $("[data-hello]", giftsBox).textContent = !answered ? "" :
        first && first.charAt(0) !== "[" ? "Obrigado por responder, " + first + "." : "Obrigado por responder.";
      $("[data-back]", giftsBox).hidden = direct;
      smooth(function () {
        titleBox.hidden = true;
        stage.hidden = true;
        tips.hidden = cue.hidden = true;
        giftsBox.hidden = false;
        window.scrollTo(0, 0);
        $("#t-presentes").tabIndex = -1;
        $("#t-presentes").focus({ preventScroll: true });
      });
    }, function () {
      alert("Não foi possível abrir a lista agora. Tente de novo em instantes.");
    });
  }

  $("[data-back]", giftsBox).addEventListener("click", backToAnswer);
  function backToAnswer() {
    smooth(function () {
      giftsBox.hidden = true;
      titleBox.hidden = false;
      stage.hidden = false;
      tips.hidden = cue.hidden = false;
      showStatus(false);
      focusHeading();
    });
  }

  $("[data-free]", giftsBox).addEventListener("click", function () {
    openPix(freeGift);
  });

  var payForm = $("[data-step=pay]", dialog), freeField = $("[data-free-field]", dialog), cardBoxes = $$("[data-card]", dialog);
  var payBtn = $("[data-pay-btn]", dialog), payErr = $("[data-pay-erro]", dialog), busy = $("[data-busy]", dialog);
  // enquanto o pagamento está em andamento, Esc não fecha o modal
  dialog.addEventListener("cancel", function (e) { if (!busy.hidden) e.preventDefault(); });
  var field = function (id) { return $("#" + id).value.trim(); };
  var poll = null;

  function openPix(g) {
    gift = g;
    $$("[data-gift-title]", dialog).forEach(function (el) { el.textContent = g.title; });
    $$("[data-gift-value]", dialog).forEach(function (el) { el.textContent = g.value; });
    freeField.hidden = g.id !== null;
    vezes.value = "1";
    $("#pay-valor").value = "";
    syncInstallments();
    clearErrors();
    // dados do cartão nunca ficam na tela entre um presente e outro
    ["cc-num", "cc-nome", "cc-val", "cc-cvv"].forEach(function (id) { $("#" + id).value = ""; });
    // veio pelo convite: o nome já vem preenchido (dá para trocar)
    var who = invite && invite.people[0] ? invite.people[0].name : "";
    if (!$("#pay-nome").value && who.charAt(0) !== "[") $("#pay-nome").value = who;
    syncReady();
    showStep("pay");
    dialog.showModal();
  }
  function showStep(name) {
    $$("[data-step]", dialog).forEach(function (el) { el.hidden = el.dataset.step !== name; });
  }
  function method() { return $("input[name=forma]:checked", payForm).value; }
  function syncMethod() {
    cardBoxes.forEach(function (el) { el.hidden = method() !== "cartao"; });
    payBtn.textContent = method() === "cartao" ? "Pagar com cartão" : "Gerar Pix";
    syncReady();
  }
  // botão só libera com os obrigatórios visíveis preenchidos; o formato é conferido no envio (validate)
  var REQUIRED = ["pay-valor", "pay-nome", "pay-cpf", "pay-tel", "pay-email", "pay-cep", "pay-num", "cc-num", "cc-nome", "cc-val", "cc-cvv"];
  function syncReady() {
    payBtn.disabled = REQUIRED.some(function (id) {
      var el = $("#" + id);
      return !el.closest("[hidden]") && !el.value.trim();
    });
  }
  payForm.addEventListener("input", syncReady);
  $$("input[name=forma]", payForm).forEach(function (r) { r.addEventListener("change", syncMethod); });

  // Parcelas: até 3x sem juros, cada parcela de no mínimo R$ 5 (regra do Asaas; o servidor confere de novo)
  var vezes = $("#cc-vezes");
  function giftCents() {
    return gift.id === null ? Math.round(parseFloat(field("pay-valor").replace(",", ".")) * 100) || 0 : gift.cents;
  }
  function syncInstallments() {
    var cents = giftCents(), keep = Number(vezes.value) || 1;
    vezes.textContent = "";
    for (var n = 1; n <= 3; n++) {
      if (n > 1 && cents / n < 500) break;
      var opt = document.createElement("option");
      opt.value = n;
      opt.textContent = n === 1 ? "À vista" + (cents ? " — " + brl(cents) : "") : n + "x de " + brl(Math.round(cents / n)) + " sem juros";
      opt.selected = n === keep;
      vezes.append(opt);
    }
  }
  $("#pay-valor").addEventListener("input", syncInstallments);
  syncMethod();

  // Máscaras: "0" = dígito. Formata enquanto digita (0131 → 01/31); o servidor só olha os dígitos.
  function mask(id, pattern) {
    var el = $("#" + id);
    el.addEventListener("input", function () {
      var d = el.value.replace(/\D/g, ""), p = typeof pattern === "function" ? pattern(d) : pattern;
      var out = "", i = 0;
      for (var k = 0; k < p.length && i < d.length; k++) out += p[k] === "0" ? d[i++] : p[k];
      el.value = out;
    });
  }
  mask("pay-cpf", "000.000.000-00");
  mask("pay-tel", function (d) { return d.length > 10 ? "(00) 00000-0000" : "(00) 0000-0000"; });
  mask("pay-cep", "00000-000");
  mask("cc-num", "0000 0000 0000 0000 000");
  mask("cc-val", "00/00");
  mask("cc-cvv", "0000");

  // Campo com erro: borda vermelha, mensagem logo abaixo dele e rolagem até ele (no meio da tela).
  function invalid(id, msg) {
    var el = $("#" + id), box = el.closest(".gj-field");
    var note = $(".gj-error", box);
    if (!note) {
      note = document.createElement("span");
      note.className = "gj-error";
      note.id = id + "-erro";
      box.append(note);
    }
    note.textContent = msg;
    el.setAttribute("aria-invalid", "true");
    el.setAttribute("aria-describedby", ((el.getAttribute("aria-describedby") || "").replace(note.id, "") + " " + note.id).trim());
    el.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
    el.focus({ preventScroll: true });
    return false;
  }
  function clearErrors() {
    payErr.textContent = "";
    $$("[aria-invalid]", payForm).forEach(function (el) { el.removeAttribute("aria-invalid"); });
    $$(".gj-field .gj-error", payForm).forEach(function (n) { n.textContent = ""; });
  }
  // ao corrigir, o vermelho some daquele campo
  payForm.addEventListener("input", function (e) {
    if (e.target.getAttribute("aria-invalid") !== "true") return;
    e.target.removeAttribute("aria-invalid");
    var n = $(".gj-error", e.target.closest(".gj-field"));
    if (n) n.textContent = "";
  });
  // Recusas do Asaas que dizem respeito a um campo: mostra no próprio campo.
  var SERVER_FIELDS = [[/cpf/i, "pay-cpf"], [/e-?mail/i, "pay-email"], [/telefone|celular/i, "pay-tel"], [/cep/i, "pay-cep"],
    [/n[úu]mero do endere/i, "pay-num"], [/validade|expira/i, "cc-val"], [/ccv|cvv|c[óo]digo de seguran/i, "cc-cvv"],
    [/endere[çc]o/i, "pay-cep"], [/nome.*cart|titular/i, "cc-nome"], [/cart[ãa]o/i, "cc-num"]];
  function serverError(msg) {
    var card = method() === "cartao";
    for (var i = 0; i < SERVER_FIELDS.length; i++) {
      var id = SERVER_FIELDS[i][1];
      if (SERVER_FIELDS[i][0].test(msg) && (card || id === "pay-cpf")) return invalid(id, msg);
    }
    payErr.textContent = msg;
    payErr.scrollIntoView({ block: "center", behavior: reduce ? "auto" : "smooth" });
  }
  function validate() {
    clearErrors();
    if (gift.id === null && !(parseFloat(field("pay-valor").replace(",", ".")) >= 5)) return invalid("pay-valor", "Escolha um valor a partir de R$ 5.");
    if (field("pay-nome").split(/\s+/).length < 2) return invalid("pay-nome", "Escreva o nome completo.");
    if (field("pay-cpf").replace(/\D/g, "").length !== 11) return invalid("pay-cpf", "Confira o CPF: são 11 números.");
    if (method() !== "cartao") return true;
    if (!/^\S+@\S+\.\S+$/.test(field("pay-email"))) return invalid("pay-email", "Confira o e-mail.");
    if (field("pay-tel").replace(/\D/g, "").length < 10) return invalid("pay-tel", "Coloque o celular com DDD.");
    if (field("pay-cep").replace(/\D/g, "").length !== 8) return invalid("pay-cep", "Confira o CEP: são 8 números.");
    if (!field("pay-num")) return invalid("pay-num", "Coloque o número do endereço.");
    if (field("cc-num").replace(/\D/g, "").length < 13) return invalid("cc-num", "Confira o número do cartão.");
    if (!field("cc-nome")) return invalid("cc-nome", "Escreva o nome como está no cartão.");
    if (!/^\d{2}\s*\/\s*\d{2}(\d{2})?$/.test(field("cc-val"))) return invalid("cc-val", "Validade no formato MM/AA.");
    if (field("cc-cvv").replace(/\D/g, "").length < 3) return invalid("cc-cvv", "Confira o CVV.");
    return true;
  }

  payForm.addEventListener("submit", function (e) {
    e.preventDefault();
    if (!validate()) return;
    var body = {
      presente_id: gift.id,
      valor_centavos: gift.id === null ? Math.round(parseFloat(field("pay-valor").replace(",", ".")) * 100) : 0,
      recado: field("pay-recado"),
      pagador: { nome: field("pay-nome"), cpf: field("pay-cpf") }
    };
    if (method() === "cartao") {
      var exp = field("cc-val").split("/").map(function (s) { return s.trim(); });
      body.pagador.email = field("pay-email");
      body.pagador.telefone = field("pay-tel");
      body.pagador.cep = field("pay-cep");
      body.pagador.numero = field("pay-num");
      body.cartao = { numero: field("cc-num"), nome: field("cc-nome"), mes: exp[0], ano: exp[1].length === 2 ? "20" + exp[1] : exp[1], cvv: field("cc-cvv"),
        parcelas: Number($("#cc-vezes").value) || 1 };
    }
    payBtn.disabled = true;
    payErr.textContent = "";
    var card = method() === "cartao";
    $("[data-busy-title]", dialog).textContent = card ? "Processando pagamento" : "Gerando o Pix";
    $("[data-busy-note]", dialog).textContent = card ? "Isso leva alguns segundos. Não feche esta janela." : "Só um instante.";
    busy.hidden = false;
    api.pay(invite, body).finally(function () { busy.hidden = true; }).then(function (r) {
      if (r.pago) { showStep("done"); $("[data-step=done] button", dialog).focus(); return; }
      $("[data-qr]", dialog).src = "data:image/png;base64," + r.pix.imagem;
      $("[data-pix-code]", dialog).textContent = r.pix.codigo;
      $("[data-copy]", dialog).textContent = "Copiar";
      showStep("qr");
      waitPix(r.id, r.expira_em_segundos);
    }, function (err) {
      syncMethod();
      serverError(err.message && err.message !== "erro" ? err.message : "Não foi possível concluir agora. Tente de novo.");
    });
  });

  // Pix: contagem regressiva + pergunta ao servidor a cada 4 s se o Asaas já confirmou.
  // Passada a validade, o servidor cancela a cobrança e responde "expirado".
  var qrLive = $("[data-qr-live]", dialog), renew = $("[data-renew]", dialog), qrStatus = $("[data-qr-status]", dialog);
  var timerEl = $("[data-timer]", dialog), tick = null;

  function waitPix(id, seconds) {
    var deadline = Date.now() + seconds * 1000;
    qrLive.hidden = false; renew.hidden = true;
    qrStatus.textContent = "Aguardando o pagamento. Esta janela se atualiza sozinha.";
    var stop = function () { clearInterval(poll); clearInterval(tick); };
    var draw = function () {
      var left = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      timerEl.textContent = String(Math.floor(left / 60)).padStart(2, "0") + ":" + String(left % 60).padStart(2, "0");
      if (!left) qrStatus.textContent = "Conferindo o pagamento…";
    };
    stop();
    draw();
    tick = setInterval(draw, 1000);
    poll = setInterval(function () {
      if (!dialog.open) { stop(); return; }
      api.payStatus(invite, id).then(function (r) {
        if (r.pago) { stop(); showStep("done"); $("[data-step=done] button", dialog).focus(); }
        else if (r.expirado) {
          stop();
          qrLive.hidden = true; renew.hidden = false;
          qrStatus.textContent = "Este código Pix expirou. Gere um novo para continuar.";
          renew.focus();
        }
      }, function () {});
    }, 4000);
  }
  // gera outra cobrança com os mesmos dados (nome e CPF continuam no formulário)
  renew.addEventListener("click", function () {
    showStep("pay");
    payForm.requestSubmit();
  });

  $("[data-copy]", dialog).addEventListener("click", function (e) {
    var btn = e.currentTarget;
    var code = $("[data-pix-code]", dialog).textContent;
    (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject())
      .then(function () { btn.textContent = "Copiado"; }, function () { btn.textContent = "Selecione e copie"; });
  });

  $$("[data-close]", dialog).forEach(function (b) { b.addEventListener("click", function () { dialog.close(); }); });
  // depois do "Muito obrigado!": volta para a resposta, já com o presente na lista
  dialog.addEventListener("close", function () {
    if ($("[data-step=done]", dialog).hidden || direct || !invite) return;
    api.load(invite.token).then(function (inv) { invite = inv; backToAnswer(); }, backToAnswer);
  });

  // ── iPhone: ao fechar o teclado, a página às vezes fica "puxada" para cima ──
  // (rolagem além do fim do conteúdo). Quando o teclado some, devolve a rolagem a um lugar válido.
  if (window.visualViewport) {
    var lastH = visualViewport.height;
    visualViewport.addEventListener("resize", function () {
      var h = visualViewport.height;
      if (h > lastH + 80) { // teclado fechou
        var max = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
        window.scrollTo({ top: Math.min(window.scrollY, max), behavior: "instant" });
      }
      lastH = h;
    });
  }

  // ── Link do convite (?c=token) ou visita seguinte ─────────────────────
  // Pelo link: abre com o envelope na primeira vez. Depois: direto, sem repetir.
  var fromLink = new URLSearchParams(location.search).get("c");
  var remembered = null, linked = null;
  try { remembered = localStorage.getItem(REMEMBER); linked = localStorage.getItem(LINKED); } catch (e) {}
  if (linked && !fromLink && !direct) {
    // veio da página inicial pelo link do convite: busca com o nome já preenchido (editável)
    remembered = null;
    api.load(linked).then(function (inv) {
      suggested = inv;
      if (!q.value) q.value = inv.name;
    }, function () {
      try { localStorage.removeItem(LINKED); } catch (e) {}
    });
  }
  var token = fromLink || remembered;
  if (direct) {
    // lista aberta: o convite salvo neste aparelho (se houver) só preenche o nome e liga o presente a ele
    document.title = "Lista de presentes · Gabriela e Junior";
    titleBox.hidden = stage.hidden = tips.hidden = cue.hidden = true;
    var open = function (inv) { invite = inv || null; showGifts(); };
    if (remembered) api.load(remembered).then(open, function () { open(null); }); else open(null);
  } else if (token) {
    if (fromLink) history.replaceState(null, "", location.pathname); // o token não fica no histórico/compartilhamentos
    setBusy(true);
    api.load(token).then(function (inv) {
      try { localStorage.setItem(REMEMBER, inv.token); } catch (e) {}
      openInvite(inv, fromLink && fromLink !== remembered && !reduce);
    }, function () {
      try { localStorage.removeItem(REMEMBER); } catch (e) {}
      setBusy(false);
      if (fromLink) searchError("Esse link de convite não é válido. Busque pelo seu nome.");
    });
  }
})();
