# Design system — Gabriela e Junior

v0.2 · base para o site (e futuramente o app) do casamento.
Identidade visual original: **Santa Criadeira** (@santacriadeira), designer Flaviane Couto.
Canvas visual deste DS: artifact "Gabriela e Junior — Design System" no Claude (5 pranchas).

## O evento (fatos já confirmados na identidade)

| | |
|---|---|
| Data | Sábado, **13 de março de 2027, às 16h** |
| Local | **Casa Baluarte** — Ladeira do Baluarte, 20, Santo Antônio Além do Carmo, Salvador – Bahia |
| Mapa | https://maps.app.goo.gl/QZNSxzNMY6J7jfWB9 (no Google Maps aparece como "Chácara Baluarte" — é o mesmo lugar; CEP 40301-385) |
| Instagram do espaço | @casa.baluarte |
| Recepção | No mesmo local, Casa Baluarte (horário a confirmar) |
| Traje | Esporte fino. Evitar branco, off-white e verde musgo |
| Pais da noiva | Zélia Maria Ballalai Silva e Cleber Murilo Pinheiro Sady |
| Pais do noivo | Elisângela Ribeiro de Vasconcelos e Ednailson Vilas Boas da Cunha |

Texto do e-convite (`referencia/07-e-convite.jpg`):
> Gabriela e Junior convidam para a celebração do seu casamento, junto a seus pais [nomes], a realizar-se no dia 13 de março de 2027 às 16h. Casa Baluarte, Ladeira do Baluarte, 20, Santo Antônio Além do Carmo, Salvador – Bahia.
> Botões: "Confirme sua presença!" · "Lista de Presentes"

A grafia dos nomes acima foi lida das artes — confirmar antes de publicar.

**Atenção:** a identidade escreve **Junior** (sem acento); o save-the-date atual em `site/` usa "Júnior". Padronizar.

Ainda em aberto (usar placeholders `[ASSIM]`, nunca inventar): prazo do RSVP, formato da lista de presentes (Pix / loja / própria), dress code, hospedagem, horário da recepção, e se o app (prometido no QR da plaquinha de mesa) terá login e upload de fotos.

## Como usar

```
design-system/
├── gj.css               ← ponto de entrada (importa os três abaixo)
├── tokens.css           ← variáveis --gj-* (cores, tipo, espaço, forma)
├── tokens.json          ← os mesmos tokens para o app
├── css/base.css         ← reset, tipografia base, layout (.gj-container, .gj-section, .gj-grid…)
├── css/components.css   ← componentes .gj-*
├── js/reveal.js         ← revelar ao rolar (.gj-reveal)
├── js/countdown.js      ← contagem regressiva ([data-gj-countdown])
├── index.html           ← documentação viva: abra no navegador
├── assets/              ← SVGs da marca e ilustrações
└── referencia/          ← páginas do manual da Santa Criadeira
```

No `<head>` da página:

```html
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;500;600&family=Outfit:wght@300;400;500&family=Pinyon+Script&display=swap" rel="stylesheet">
<link rel="stylesheet" href="gj.css">
<script src="js/reveal.js" defer></script>
<script src="js/countdown.js" defer></script>
```

`index.html` mostra cada componente com o HTML de exemplo. Copie o markup de lá.

### Catálogo de classes

| Grupo | Classes |
|---|---|
| Layout | `gj-container` `gj-prose` `gj-section` (`--surface`, `--dark`) `gj-grid` (`--gj-grid-min`) `gj-stack` `gj-cluster` `gj-center` `gj-sr-only` |
| Texto | `gj-display` `gj-h1` `gj-h2` `gj-h3` `gj-overline` `gj-script` `gj-lead` `gj-small` `gj-muted` |
| Botões | `gj-btn` + `--primary` `--secondary` `--light` `--sm` `--block` · `gj-link-btn` · `gj-icon-btn` |
| Formulário | `gj-field` `gj-label` `gj-input` `gj-select` `gj-textarea` `gj-hint` `gj-error` `gj-fieldset` `gj-choice` (`--decline`) `gj-person` |
| Navegação | `gj-nav` `gj-nav__inner` `gj-nav__brand` `gj-nav__links` `gj-nav__link` · `gj-tabs` `gj-tab` · `gj-chip` |
| Cartões | `gj-card` (`--paper`, `--center`, `--dark`) `gj-card__sprig` `gj-event__time` · `gj-stat` (`--dark`) · `gj-progress` |
| Fotos | `gj-frame` (`--arch`, `--oval`, `--pebble`, `--outline`; `--gj-frame-ratio`) `gj-placeholder` (`data-label`) |
| Marca | `gj-capital` `gj-divider` `gj-divider__text` `gj-bay` `gj-section-head` |
| Evento | `gj-countdown` (+ `__lead` `__units` `__unit` `__value` `__label`) |
| Presentes | `gj-gift` `gj-gift__title` `gj-gift__value` `gj-copy` `gj-copy__code` · `gj-dialog` |
| Admin | `gj-table-wrap` `gj-table` `gj-num` `gj-badge` (`--success`, `--pending`, `--declined`) `gj-drawer` `gj-notice` (`--error`) |
| Efeitos | `gj-enter` + `gj-delay-1…4` · `gj-draw` · `gj-reveal` · zoom automático em `gj-frame` |

Estados vêm de atributos ARIA, não de classes: `aria-invalid="true"` (campo com erro), `aria-pressed="true"` (chip ativo), `aria-selected="true"` (aba ativa), `aria-current="page"` (link ativo do menu), `disabled` (botão).

Diálogos e o painel lateral usam `<dialog>` nativo (`showModal()`), que já prende o foco e fecha com Esc.

## Padrinhos e madrinhas (duas páginas separadas — uma para cada grupo, link enviado só a eles)

- **Madrinhas:** vestido em tons de verde, modelo livre. Paleta de referência (escuro → claro): Musgo profundo `#23321B` · Verde floresta `#2B4633` · Verde musgo `#354A29` · Verde oliva `#4E623D` · Musgo suave `#688164`. São cores de roupa, não do site: não usar como cor de texto/interface.
- **Padrinhos:** terno cinza claro (amostra `#C9CAC5`). Junior está negociando desconto de aluguel numa loja; a ideia é todos alugarem no mesmo lugar. Loja, gravata, camisa e sapato: a definir.
- Contato para dúvidas: Junior (WhatsApp a preencher).

## Princípios

1. **Papel antes de pixel.** O site herda o convite: fundo creme, muito respiro, composição centralizada. Sem sombras, sem gradientes, sem cantos arredondados genéricos.
2. **Verde é a assinatura.** Oliva carrega a marca; vinho e rosa antigo são acentos raros.
3. **O manuscrito é detalhe.** Caligrafia em 1 a 3 palavras por vez — uma capitular, um "e", um acento de seção. Nunca em parágrafos, botões, navegação ou formulários.

## Cores

Tokens em `tokens.css` (`--gj-*`) e `tokens.json`. Itens com **+** são derivados para acessibilidade (não estão no moodboard).

| Token | Hex | Uso | Contraste no papel |
|---|---|---|---|
| `--gj-paper` + | #F5F1E8 | fundo | — |
| `--gj-paper-light` + | #FBF9F4 | cartões, campos | — |
| `--gj-line` + | #E3DFD3 | bordas, divisores | — |
| `--gj-ink` + | #3B3F2C | texto corrido | 9,6 |
| `--gj-olive-900` | #363F10 | títulos, botão primário, fundos escuros | 9,9 |
| `--gj-olive-700` + | #5C673C | links, rótulos, hover | 5,4 |
| `--gj-olive-500` | #6D794A | cor da marca: monograma, ilustração, texto **≥ 24px** | 4,15 ⚠ |
| `--gj-sage-300` | #BFC7A3 | fios, selos, fundos leves — **nunca texto** | 1,6 ✗ |
| `--gj-wine` | #8D414E | data, destaque pontual, anel de foco | 6,2 |
| `--gj-rose` | #9D7575 | só decoração | 3,6 ✗ |
| `--gj-rose-text` + | #7F6262 | rosa como texto | 4,9 |
| `--gj-success` + | #4F6B3A | presença confirmada | 5,3 |
| `--gj-error` + | #9B2C2C | erro de formulário | 6,7 |

Regras:
- O #6D794A original **não passa AA** em texto pequeno. Texto e botões usam olive-700/900.
- O e-convite usa botões sálvia com texto branco (≈ 1,7:1). **Não replicar no site** — ação é sempre olive-900 com texto creme.
- Erro tem cor própria; não reaproveitar o vinho (acento festivo ≠ alerta).

## Tipografia

| Papel | Impresso (manual) | Web (substituto livre) | Uso |
|---|---|---|---|
| Títulos | Trajan Pro | **Cinzel** 400–600 | só versais, tracking 0,04–0,08em |
| Texto | Qanelas Light | **Outfit** 300/400 | 300 em ≥ 17px; 400 abaixo disso |
| Detalhes | Adoretta | **Pinyon Script** | mín. 28px, máx. 3 palavras |

Por que substitutos: Trajan Pro (Adobe) e Qanelas (Radomir Tinkov) são comerciais; os links "free download" do manual não dão licença de webfont. Logotipo e monograma entram sempre como **SVG**, então a assinatura é idêntica à da designer. Se quiserem Trajan real no site: Adobe Fonts (exige assinatura Creative Cloud).

Escala (mobile → desktop): Display 44→72 · H1 32→48 · H2 26→32 · H3 20→22 · Script 36→48 · Corpo 17 (lh 1,65) · Corpo grande 20 · Pequeno 14 · Sobretítulo 12 (Outfit 400, versais, tracking 0,32em).

**Capitular manuscrita** (padrão dos impressos: Votos, Menu, Drinks, Reservado): primeira letra em Pinyon Script ~2× maior, resto em Cinzel versal. Só em títulos de seção. Use `aria-label` com a palavra inteira se separar a letra em outro elemento.

## Marca e elementos (`assets/`)

| Arquivo | O que é | Uso | Mínimo |
|---|---|---|---|
| `monogram.svg` / `monogram-cream.svg` | monograma GJ (verde / creme) | favicon, ícone do app, selos, divisor | 32px altura |
| `monogram-alt.svg` | 2ª variação do monograma da designer | reserva | — |
| `wordmark.svg` / `-cream` | "Gabriela e Junior" horizontal | cabeçalho desktop | 200px largura |
| `wordmark-stacked.svg` / `-cream` | empilhado | capa no celular | 140px largura |
| `baia.svg` | ilustração da Baía de Todos os Santos | rodapé de seções-chave, ancorada embaixo, largura total | — |
| `ramo.svg` / `-cream` | ramo botânico | canto de cartões/seções, saindo da borda | 1 por tela |

Todos foram extraídos como vetor do PDF da identidade (cor #6D794A; versões `-cream` em #F5F1E8).
`baia.svg` tem ~620 KB: rodar SVGO, servir comprimido, `loading="lazy"`, não repetir em toda seção. Versões raster da designer estão na pasta de entrega (Downloads).

Negativo (creme) só sobre olive-900 ou cor lisa — nunca direto sobre foto.

**Formas dos impressos → molduras no site** (`--gj-radius-*`):
- Meia-lua / arco (`arch`): seção em destaque, moldura de foto, item de presente.
- Oval (`oval`): retrato dos noivos.
- Seixo (`pebble`): cartões informativos, bloco do QR.
- Divisor: fio sálvia + monograma 32px + fio sálvia.

## Componentes

- **Navegação**: fundo paper-light, borda line; monograma 40px à esquerda; links Outfit 400 13px versais tracking 0,2em; item ativo com sublinhado olive-500; CTA "Confirmar presença" como botão primário. No celular: menu recolhe, CTA permanece visível.
- **Botão primário**: altura 52px, pílula, olive-900, texto creme Outfit 400 13px versais tracking 0,24em. Hover olive-700. Foco: `outline: 2px solid var(--gj-wine); outline-offset: 3px`. Desabilitado: disabled-bg/disabled-text.
- **Botão secundário**: mesmo tamanho, transparente, borda 1px olive-700, texto olive-900.
- **Link**: olive-700, sublinhado com `text-underline-offset: 4px`.
- **Campo**: altura 48px, raio 4px, borda sage-300, fundo paper, rótulo acima (13px, Outfit 400). Erro: borda 1,5px error + mensagem abaixo ligada por `aria-describedby`, `aria-invalid="true"`. `font-size` ≥ 16px (evita zoom no iOS).
- **Escolha (RSVP sim/não)**: rádios reais estilizados como pílulas de 48px; selecionado = olive-900.
- **Cartão de evento**: paper-light, borda line, ramo cortado no canto (opacidade ~0,55); sobretítulo (dia/hora) → H3 Cinzel → local → endereço → links "Como chegar" / "Adicionar à agenda".
- **Contagem regressiva**: bloco olive-900, "faltam" em script sálvia, números Cinzel 52px, rótulos sobretítulo. Alvo: `2027-03-13T16:00:00-03:00`.
- **Item de presente**: moldura em arco, nome em Cinzel 20px, valor, botão secundário largura total.
- **Selo/badge**: pílula 12px versal; confirmado = success-bg/success; pendente = borda sage-300.

## Layout

- Conteúdo máx. 1120px, texto corrido máx. 640px, margem lateral mínima 16px.
- Composição centralizada (como o convite); seções com respiro vertical 96–128px no desktop, 64px no celular.
- Alvos de toque ≥ 44px. Respeitar `prefers-reduced-motion`.
- Sem textura de papel em imagem pesada; se quiser textura, SVG `feTurbulence` leve ou nada.

## Referências (`referencia/`)

Páginas do manual de identidade em JPG: moodboard, tipografia, monograma, elementos, e mockups (e-convite, convite, e-manual dos padrinhos, placa de boas-vindas, lágrimas de alegria, caderno de votos, menus, reservado, vale-conforto, plaquinha com QR para o app).
