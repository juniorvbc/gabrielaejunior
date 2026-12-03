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
      people: c.pessoas.map(function (p) { return { id: p.id, name: p.nome, going: p.vai }; })
    };
  }
  var base = function (token) { return "/api/convite/" + encodeURIComponent(token); };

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
    // o servidor só entrega a lista para convite com resposta
    gifts: function (invite) {
      return request("GET", base(invite.token) + "/presentes").then(function (r) {
        return {
          free: { id: null, title: "Pix com valor livre", value: "Você escolhe o valor", pix: r.pix_livre, qr: base(invite.token) + "/pix.png" },
          list: r.presentes.map(function (g) {
            return { id: g.id, title: g.titulo, value: brl(g.valor_centavos), image: g.imagem, pix: g.pix, qr: base(invite.token) + "/pix.png?presente=" + g.id };
          })
        };
      });
    },
    // "Já fiz o Pix": vira aviso "a conferir" no admin
    giftSent: function (invite, gift) {
      return request("POST", base(invite.token) + "/presentes", { presente_id: gift.id });
    }
  };

  // ── Elementos ─────────────────────────────────────────────────────────
  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); };
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var REMEMBER = "gj-convite";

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
  function smooth(change) {
    if (reduce || !document.startViewTransition) return change();
    document.startViewTransition(change);
  }

  // ── Envelope → folha ──────────────────────────────────────────────────
  function openInvite(inv, animate) {
    invite = inv;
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

    $("[data-overline]", formRsvp).textContent = editing ? "Alterar resposta" : "Você foi convidado";
    $("[data-invite-name]", formRsvp).textContent = invite.name;
    var n = invite.people.length;
    $("[data-seats]", formRsvp).textContent = n + (n === 1 ? " lugar reservado" : " lugares reservados") + " para vocês";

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
      [[true, "Vou, com alegria", "gj-choice"], [false, "Não poderei", "gj-choice gj-choice--decline"]].forEach(function (c) {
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

    formRsvp.restr.value = invite.restr || "";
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
    api.save(Object.assign({}, invite, { people: people, restr: formRsvp.restr.value.trim(), msg: formRsvp.msg.value.trim() }))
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
    $("[data-restr]", status).textContent = invite.restr || "—";
    $("[data-msg]", status).textContent = invite.msg || "—";
    $("[data-answered]", status).textContent = invite.answeredAt;
  }

  $("[data-edit]", status).addEventListener("click", function () {
    editing = true;
    smooth(function () { showForm(); focusHeading(); });
  });
  // volta para a busca e esquece o convite salvo neste aparelho
  $("[data-other]", status).addEventListener("click", backToSearch);

  // ── Presentes ─────────────────────────────────────────────────────────
  var gift = null, freeGift = null;

  $("[data-gifts]", status).addEventListener("click", function () {
    api.gifts(invite).then(function (gifts) {
      freeGift = gifts.free;
      var grid = $("[data-gift-grid]", giftsBox);
      grid.textContent = "";
      gifts.list.forEach(function (g) {
        var card = document.createElement("article");
        card.className = "gj-card gj-gift gj-enter";
        card.innerHTML = '<div class="gj-frame gj-frame--arch"></div>' +
          '<h2 class="gj-h3 gj-gift__title"></h2><span class="gj-gift__value"></span>' +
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
        $(".gj-gift__value", card).textContent = g.value;
        $("button", card).addEventListener("click", function () { openPix(g); });
        grid.append(card);
      });
      var first = invite.people[0] ? invite.people[0].name.split(" ")[0] : "";
      $("[data-hello]", giftsBox).textContent = first && first.charAt(0) !== "[" ? "Obrigado por responder, " + first + "." : "Obrigado por responder.";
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
  });

  $("[data-back]", giftsBox).addEventListener("click", function () {
    smooth(function () {
      giftsBox.hidden = true;
      titleBox.hidden = false;
      stage.hidden = false;
      tips.hidden = cue.hidden = false;
      showStatus(false);
      focusHeading();
    });
  });

  $("[data-free]", giftsBox).addEventListener("click", function () {
    openPix(freeGift);
  });

  function openPix(g) {
    gift = g;
    $("[data-gift-title]", dialog).textContent = g.title;
    $("[data-gift-value]", dialog).textContent = g.value;
    $("[data-copy]", dialog).textContent = "Copiar";
    $("[data-copy]", dialog).disabled = !g.pix;
    $("[data-pix-code]", dialog).textContent = g.pix || "[Chave Pix ainda não configurada]";
    var qr = $(".pix__qr", dialog);
    qr.textContent = "";
    qr.classList.toggle("gj-placeholder", !g.pix);
    if (g.pix) {
      var img = document.createElement("img");
      img.src = g.qr; img.alt = "QR Code do Pix para " + g.title;
      qr.append(img);
    }
    $("[data-step=pay]", dialog).hidden = false;
    $("[data-step=done]", dialog).hidden = true;
    dialog.showModal();
  }

  $("[data-copy]", dialog).addEventListener("click", function (e) {
    var btn = e.currentTarget;
    var code = $("[data-pix-code]", dialog).textContent;
    (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject())
      .then(function () { btn.textContent = "Copiado"; }, function () { btn.textContent = "Selecione e copie"; });
  });

  $("[data-paid]", dialog).addEventListener("click", function () {
    api.giftSent(invite, gift).then(function () {
      $("[data-step=pay]", dialog).hidden = true;
      $("[data-step=done]", dialog).hidden = false;
      $("[data-step=done] button", dialog).focus();
    }, function () {
      alert("Não foi possível registrar agora. Tente de novo em instantes.");
    });
  });

  $$("[data-close]", dialog).forEach(function (b) { b.addEventListener("click", function () { dialog.close(); }); });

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
  var remembered = null;
  try { remembered = localStorage.getItem(REMEMBER); } catch (e) {}
  var token = fromLink || remembered;
  if (token) {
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
