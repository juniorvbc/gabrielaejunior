# Fotos — Gabriela e Junior

`paris/`: 5 fotos do casal em Paris (1600 px, enviadas pelos noivos) usadas na galeria "Momentos".

Ensaio na praia, em Salvador. Originais (4000 × 2670, ~1,5 MB cada) ficam fora do repositório: `~/Downloads/(prévia) Gabriela e Júnior/Photos/`.

## O que tem aqui

- `hero/hero-desktop.jpg` (2400 px, ~540 KB) e `hero/hero-desktop-1280.jpg` (1280 px, ~150 KB): GJ (18), quadro inteiro.
- `hero/hero-mobile.jpg` (1080 × 1920, ~300 KB): GJ (18) recortada em retrato, centrada no casal.
- `web/gj-01.jpg … gj-26.jpg`: todas as fotos a 1600 px no lado maior (~240 KB cada), sem recorte. O recorte é feito no CSS com `object-fit: cover` + `object-position`.

`site/fotos/ensaio/gj-NNN.jpg`: fotos do ensaio completo (praia, prédio modernista e Pelourinho) a 1600 px; NNN é o número do original em `~/Downloads/Gabriela e Júnior/Photos/GJ (NNN).jpg`. A galeria "Momentos" tem 18 slides; a ordem e os recortes ficam em `site/index.html`.

## Onde cada uma entra (design no canvas "Site do casamento")

| Seção | Foto | Moldura | `object-position` sugerido |
|---|---|---|---|
| Abertura (tela cheia) | GJ (18) | — | `54% 60%` (desktop) |
| História · 1º momento | GJ (10) — mãos sob a árvore | oval | `50% 45%` |
| História · 2º momento | `site/fotos/ensaio/gj-118.jpg` — ela olhando para ele, sol entre as folhas | arco | `55% 45%` |
| História · 3º momento | `site/fotos/ensaio/gj-156.jpg` — abraço com a aliança | oval | `68% 50%` |
| Momentos 1 (duo) | `paris/paris-torre-1.jpg` + `paris/paris-torre-2.jpg` | arco + retângulo | centro |
| Momentos 2 (wide) | GJ (2) — beijo na testa na beira do mar | tela cheia | `72% 60%` |
| Momentos 3 (arch) | `paris/paris-arcos-2.jpg` — abraço sob as arcadas | arco | `62% 50%` |
| Momentos 4 (duo) | `paris/paris-piramide.jpg` + `paris/paris-arcos-1.jpg` | arco + retângulo | centro |
| Momentos 5 (wide) | GJ (19) — beijo dentro do mar | tela cheia | `62% 60%` |
| Momentos 6 (duo) | GJ (16) + GJ (26) | arco + retângulo | `50% 40%` / centro |
| Momentos 7 (arch) | GJ (24) — correndo na água | arco | `50% 55%` |
| Celebração · local | `local/casa-baluarte.jpg` — fachada ao entardecer (enviada pelos noivos) | reto, metade do bloco | `62% 45%` |

Reservas boas: GJ (2) (beijo na beira, muito espaço à esquerda: boa para um bloco de texto sobre foto), GJ (12) e GJ (15) (com o cachorro), GJ (19) e GJ (22).

## Abertura: como funciona o efeito

Sequência (segundos desde o carregamento):

| Tempo | O quê |
|---|---|
| 0 → 1,8 | Foto entra em fade; afasta devagar de `scale(1.12)` a `scale(1)` em 14 s |
| 1,0 → 4,4 | "Gabriela e Junior" é escrito da esquerda para a direita, com borda suave (`.gj-write`) |
| 4,4 → 8,1 | Monograma escrito: G (bojo, barra, filete) e depois J (serifa, haste, laço e a linha do infinito por cima do G) — `assets/monogram-write.svg` inline + `.gj-mono-write` com `--gj-mono-start: 4.4s` |
| 8,0 | Data "13 · 03 · 2027 — Salvador, Bahia" no topo, em `--gj-olive-700` (#5C673C), peso 500 |
| 8,7 | Indicador "role" (a linha pulsa a partir de 9,3 s) |

- Uma camada creme no topo (gradiente de `--gj-paper` 82% → 0% até metade da altura) dá contraste ao texto sobre o céu; outra na base funde a areia com o fundo do site.
- **O menu fica escondido** na abertura e desce quando a pessoa rola a página (mais de 24 px) ou toca em "role".
- Com `prefers-reduced-motion`, nada anima: tudo aparece de uma vez.
- Recomendado no código: tocar a sequência completa só na primeira visita (guardar um marcador em `localStorage`) e, nas seguintes, mostrar tudo direto.

Use `<picture>` com `<source media="(max-width: 760px)">` para servir o retrato no celular, `fetchpriority="high"` na foto da abertura e `loading="lazy"` em todas as outras.

## Para produção

- Gerar também AVIF/WebP (cerca de 40% menores) e `srcset` com 800/1600 px.
- Os arquivos já saíram sem metadados de câmera e localização (EXIF), mas confirme antes de publicar.
- Se o repositório for público, estas fotos ficam visíveis no GitHub mesmo antes de o site ir ao ar.
