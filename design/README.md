# Design do site — especificação para implementação

Fonte: canvas "Gabriela e Junior — Design System" no Claude (página **Site**), exportado em 03/12/2026.
Telas em `design/telas/*.dc.html`. Visual e tokens: `design-system/README.md`. Fotos e tempos da abertura: `fotos/README.md`.

> As telas `.dc.html` são **protótipos**: mostram layout, estilos, textos e comportamento. Não rodam soltas no navegador
> (dependem do runtime do canvas). `{{valor}}` vem do `renderVals()` no fim de cada arquivo; `<sc-if>`/`<sc-for>` são
> condicional/repetição. Os dados (convidados, presentes, respostas) são **fictícios**. Reimplemente com HTML/CSS reais
> usando `design-system/gj.css` e os componentes `.gj-*`.

## 1. Páginas e rotas

| Rota sugerida | Tela | No menu? | Quem acessa |
|---|---|---|---|
| `/` | `site.dc.html` | — | todos |
| `/confirmar` | `confirmacao.dc.html` | botão "Confirmar presença" | convidados |
| `/madrinhas` | `madrinhas.dc.html` | **não** — link enviado só às madrinhas | madrinhas |
| `/padrinhos` | `padrinhos.dc.html` | **não** — link enviado só aos padrinhos | padrinhos |
| `/admin` | `admin.dc.html` | não | Gabriela e Junior (login) |

## 2. Página inicial (`/`)

Ordem das seções:

1. **Abertura** — foto GJ (18) em tela cheia (`<picture>`: retrato no celular). Sequência animada (detalhes e tempos em `fotos/README.md`):
   logotipo escrito (1,0–4,4 s) → monograma escrito G e depois J (4,4–8,1 s, `assets/monogram-write.svg` + `.gj-mono-write`) →
   data "13 · 03 · 2027 — Salvador, Bahia" em `--gj-olive-700`, peso 500 (8,0 s) → indicador "role" (8,7 s).
   **Menu escondido** na abertura; aparece ao rolar >24 px ou tocar em "role".
2. **Contagem** — "Sábado, 13 de março de 2027 · 16h", "Casa Baluarte · Santo Antônio Além do Carmo · Salvador", contagem regressiva
   (alvo `2027-03-13T16:00:00-03:00`, `js/countdown.js`), botões "Confirmar presença" (→ `/confirmar`) e "Ver detalhes" (→ `#celebracao`), ilustração da baía.
3. **Nossa história** — capitular "Como tudo começou", parágrafo e 3 momentos (fotos GJ 10, 25, 5). **Textos e anos são placeholders.**
4. **Celebração** — 3 cartões:
   - Cerimônia · **16h** · "Pedimos que cheguem com 30 minutos de antecedência."
   - Recepção · `[HORÁRIO]` · "No mesmo local, na Casa Baluarte."
   - Traje · **Esporte fino** · "Por favor, evite branco, off-white e verde musgo."
   Bloco do local: foto `fotos/local/casa-baluarte.jpg`, endereço, botões "Como chegar" (`https://maps.app.goo.gl/QZNSxzNMY6J7jfWB9`) e "Salvar na agenda" (Google Calendar).
5. **Momentos (galeria em carrossel)** — título "Momentos" (capitular), palco grande `height: clamp(440px, 72vh, 780px)`, 7 slides com 3 composições:
   - **duo**: arco grande embaixo (96% da altura) + retângulo 4:5 deslocado para cima (76%); no celular (≤640px) só o arco.
   - **wide**: foto horizontal ocupando o palco inteiro.
   - **arch**: um arco 3:4 central.
   Ordem: duo (Paris torre 1 + torre 2) → wide (GJ 2, foco `72% 60%`) → arch (Paris arcos 2, foco `62% 50%`) → duo (Paris pirâmide + arcos 1) → wide (GJ 19, foco `62% 60%`) → duo (GJ 16 + GJ 26) → arch (GJ 24).
   Efeitos: troca em fade de 1,2 s; foto ativa sai de `scale(1.08)` para 1 em 7 s (no wide também desliza 2%); no duo, o arco desce 24px e a segunda foto sobe 48px com 0,35 s de atraso.
   Avanço automático a cada 6 s, dirigido pela barra de progresso do indicador ativo (`animationend` → próxima). Pausa ao passar o mouse e no botão pausar/retomar (exigência de acessibilidade para conteúdo que se move sozinho).
   Controles: contador "03 / 07", 7 indicadores-barra clicáveis (passados cheios, atual enchendo), anterior/próxima (44px), deslizar com o dedo (>40px). Com `prefers-reduced-motion`: sem autoplay nem animações.
   Acessibilidade: `aria-roledescription="carrossel"`, cada slide `role="group"` "n de 7", slides ocultos com `aria-hidden`.
6. **Confirme sua presença** (fundo oliva) — texto + botão "Encontrar meu convite" → `/confirmar`.
7. **Presentes (teaser)** — **sem a lista**: "A lista abre assim que você responder o convite — qualquer que seja a resposta." + botão "Responder e ver a lista" → `/confirmar`.
8. **Rodapé** — logotipo empilhado, data, baía.

Efeitos: entrada da abertura, revelar ao rolar (`.gj-reveal`), zoom leve nas fotos. Tudo desligado com `prefers-reduced-motion`.

## 3. Confirmação (`/confirmar`)

### Estados
```
busca ──(encontrou)──► [animação do envelope] ──► form (nunca respondeu)  ──enviar──► status ──► presentes
                                                └► status (já respondeu) ──alterar──► form ──salvar──► status
busca ──(não encontrou)──► mensagem de erro com contato
```
- **busca**: título "Confirmação de presença", envelope fechado flutuando, campo "Seu nome completo ou WhatsApp", botão "Encontrar meu convite", "Responda até `[DATA LIMITE]`".
- **form**: nº de lugares (nome do convite só para leitor de tela), por pessoa "Confirmo presença" / "Não poderei" (obrigatório para todos),
  recado (opcional). Erro se faltar resposta de alguém.
- **status**: "Obrigado!" (logo após enviar), "Sua resposta" (nome do convite só para leitor de tela), lista pessoa → VAI / NÃO VAI, recado, "Respondido em dd/mm/aaaa. Dá para alterar até `[DATA LIMITE]`.",
  botões **Ver lista de presentes** e **Alterar resposta**.
- **presentes**: só depois de existir resposta (qualquer uma). Grade de presentes + "Pix com valor livre". Modal Pix: QR, copia-e-cola, "Já fiz o Pix" → agradecimento (gera um aviso para conferência no admin).

### Animação do envelope (≈ 4 s)
| Tempo | O quê |
|---|---|
| 0–0,55 s | selo de cera (monograma creme) se solta |
| 0,4–1,25 s | aba abre em 3D (`rotateX` 0→180°, passa para trás no meio) |
| 1,15–2,05 s | cartão (monograma, nome empilhado, data) sobe −58% |
| 2,1–3,1 s | a folha do convite cresce **a partir do retângulo exato do cartão** até o tamanho do formulário (`clip-path: inset(...)` → `inset(0)`); os nomes do cartão somem |
| 2,45–3,35 s | envelope e campo de busca somem por trás |
| 3,15–3,95 s | conteúdo do convite aparece (fade + 14 px) |

Geometria (ver CSS em `confirmacao.dc.html`): `--E: min(400px, 86vw)` = largura do envelope; envelope 3:2 com `margin-top: E × 0,30`;
cartão risen = `top E×0,0142`, altura `E×0,5733`, largura `E×0,86`. A folha começa em
`inset(E×.0142, (100% − E×.86)/2, 100% − E×.5875, (100% − E×.86)/2)`. Conferido em 1280 px e 390 px.
Com `prefers-reduced-motion`: pula direto para o resultado. **Recomendado:** lembrar o convite (token em `localStorage`) e não repetir a animação nas visitas seguintes.

## 4. Madrinhas (`/madrinhas`)
- "Queridas madrinhas" + boas-vindas, data e local.
- Pedido: vestido em tons de verde, modelo livre ("…O importante é você se sentir confortável e linda!").
- Paleta (escuro → claro): Musgo profundo `#23321B` · Verde floresta `#2B4633` · Verde musgo `#354A29` · Verde oliva `#4E623D` · Musgo suave `#688164`. "Qualquer tom dentro dessa faixa vale."
- Chegada **15h30** (cerimônia 16h) · Local com link do mapa.
- Contato: "Qualquer dúvida, fala comigo" → **Gabriela**, `https://wa.me/5571999260353`, (71) 99926-0353.

## 5. Padrinhos (`/padrinhos`)
- "Queridos padrinhos" + boas-vindas, data e local.
- **Terno cinza claro** (amostra `#C9CAC5`). Junior está negociando desconto de aluguel numa loja; ideia: todos alugam no mesmo lugar para manter tom e corte.
  Placeholders: loja/endereço/condição; gravata, camisa e sapato.
- Chegada **15h30** · Local com link do mapa.
- Contato: "Qualquer dúvida, fala comigo" → **Junior**, `https://wa.me/5574981119681`, (74) 98111-9681.

## 6. Admin (`/admin`)
- Login sem senha (link mágico por e-mail), só Gabriela e Junior.
- Aba **Convidados**: cartões (confirmados de N pessoas, aguardando, não vão, convites com restrição), barra "respostas recebidas", busca, filtros (Todos/Confirmados/Pendentes/Não vão),
  tabela (convite, lado, WhatsApp mascarado, pessoas confirmadas/total, status CONFIRMADO/PARCIAL/PENDENTE/CONVIDADO/NÃO VAI, restrição, ações: "Convidar" via WhatsApp para pendentes (link `/?c=<token>`: a home guarda o token e a confirmação abre com o nome do convite preenchido; marca CONVIDADO e pode ser reenviado), "Lembrar" para pendentes, "Detalhes"),
  painel lateral de detalhes (pessoas e status, restrição, recado, editar, copiar link do convite), "Novo convite" (nome, pessoas uma por linha, WhatsApp, lado; ao editar, também a resposta de cada pessoa: sem resposta/vai/não vai), importar/exportar CSV.
- Aba **Presentes**: total arrecadado, nº de presentes, "a conferir no extrato"; tabela (data, de, presente, valor, recado, botão "Marcar conferido").

## 7. Modelo de dados sugerido
```
convite(id, nome, lado, telefone, token_unico, respondido_em, restricao, recado)
pessoa(id, convite_id, nome, vai: true|false|null)
presente(id, titulo, valor, imagem, ativo)
presente_recebido(id, convite_id, presente_id|null, valor, recado, criado_em, conferido)
```

## 8. Decisões técnicas e riscos (ler antes de codar)
1. **Precisa de backend.** GitHub Pages é estático; confirmação, presentes e admin exigem banco + autenticação (ex.: Supabase com RLS). Tudo em `site/` vai ao ar no push para `main`.
2. **Trava dos presentes no servidor**, não só na interface: a lista só é entregue para convite com resposta.
3. **Enumeração de convidados**: busca por nome deixa descobrir quem foi convidado. Preferir link único por convite (`/confirmar?c=<token>`, enviado por WhatsApp), busca como alternativa pedindo os 4 últimos dígitos do telefone.
4. **LGPD**: telefones e restrições alimentares são dados pessoais — acesso só dos noivos, sem expor em respostas públicas.
5. **"Já fiz o Pix" é autodeclarado** → conferência manual no admin.
6. **Prazo**: definir o que acontece após `[DATA LIMITE]` (trava a alteração ou não).
7. **Números de WhatsApp** nas páginas de padrinhos/madrinhas ficam públicos para quem tiver o link.
8. Fontes do Google Fonts: considerar hospedar localmente depois.

## 9. Conteúdo pendente (placeholders `[ASSIM]` nas telas)
Prazo do RSVP · horário da recepção · textos e anos da história · presentes (títulos, valores, imagens) · chave/QR Pix · WhatsApp dos noivos para "convite não encontrado" ·
loja dos padrinhos e acessórios · autorização de uso da foto da Casa Baluarte · grafia "Junior" (o save-the-date atual usa "Júnior").
