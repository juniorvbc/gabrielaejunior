# gabrielaejunior

Site (e futuramente app) do casamento de Gabriela e Junior — 13/03/2027, 16h, Casa Baluarte, Salvador-BA.

## Estrutura
- `site/` — o que é publicado. **Tudo aqui vai ao ar** no próximo `railway up` (servido pelo `server/` na Railway).
- `design/` — **design das telas para implementar**: `design/README.md` (rotas, seções, fluxos, animações, dados, riscos) e `design/telas/*.dc.html` (protótipos do canvas com estilos e textos finais).
- `design-system/` — fonte da verdade visual. **Leia `design-system/README.md` antes de qualquer trabalho de UI.** Entrada única `gj.css` (tokens + base + componentes `.gj-*`), comportamentos em `js/`, vetores em `assets/`, referências em `referencia/`. `design-system/index.html` é a documentação viva: copie o markup dos componentes de lá. Não é publicado; copie para `site/` só o que a página usar.
- `fotos/` — fotos do ensaio otimizadas para web; `fotos/README.md` diz onde cada uma entra e os tempos da abertura.
- `tools/` — scripts auxiliares (`vectorize.py` gerou as imagens do save-the-date).

## Estado atual
`site/` implementa o design de `design/telas/`: `/`, `/confirmar/`, `/presentes/`, `/madrinhas/`, `/padrinhos/`. CSS do design system copiado em `site/css/` (`tokens.css`, `base.css`, `components.css` — mantenha em sincronia com `design-system/`) + `site/css/site.css` (layout das páginas). `/admin/` também está em `site/`. Links personalizados `/madrinhas/<nome>` e `/padrinhos/<nome>`: a lista de nomes fica em `site/js/padrinhos.js`; o servidor entrega a página do grupo para qualquer nome.

## Servidor (Railway)
`server/` é um binário Go (stdlib + pgx + go-qrcode) que entrega `site/` **e** a API (`/api/convite/*` com token do convite, `/api/admin/*` com sessão após senha única `ADMIN_PASSWORD`). Postgres; `server/schema.sql` roda a cada início. Deploy pelo `Dockerfile` da raiz (a Railway detecta sozinha). Variáveis e como rodar local: `server/README.md`. Testes: `go test ./server`.
- A lista de presentes é aberta: `/presentes/` (mesma página de `/confirmar/`, aberta direto na lista) presenteia sem convite (`/api/presentes`). Vindo de um convite, o nome do pagador já vem preenchido e o presente fica ligado ao convite.
- Presentes são pagos no próprio site pela API do Asaas (Pix e cartão, `server/asaas.go`). Cartão vira pago na resposta do Asaas; Pix só quando o webhook `/api/asaas/webhook` confirma. Dados do cartão nunca são gravados nem logados.
- Escritas do admin exigem o cabeçalho `X-GJ: 1` (CSRF).
- Como a API precisa do mesmo domínio, o site deve ser servido pela Railway (o GitHub Pages foi desligado em 03/12/2026). Deploy: `railway up --service site` nesta pasta.

## Regras
- Cores, fontes, espaços e raios só via variáveis `--gj-*`; nada de hex solto.
- Reutilize os componentes `.gj-*` antes de criar CSS novo. Se um componente novo for necessário, adicione-o em `design-system/css/components.css` e documente em `index.html`.
- Logotipo e monograma sempre pelos SVGs de `design-system/assets/`, nunca recriados com fonte.
- Texto e botões: olive-700/900 (o #6D794A da marca não passa AA em texto pequeno). Sálvia nunca é cor de texto.
- Caligrafia (Pinyon Script) só em 1–3 palavras, ≥ 28px.
- Mobile first; pt-BR; HTML semântico e acessível (rótulos reais, foco visível, `prefers-reduced-motion`).
- Informação que não está no README (prazo do RSVP, presentes, dress code…) vira placeholder `[ASSIM]` — nunca inventar.
