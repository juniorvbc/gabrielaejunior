# Servidor (Railway)

Um binário Go que entrega `site/` e a API de confirmação, presentes e admin. Banco: Postgres.
O esquema (`schema.sql`) é aplicado sozinho a cada início.

## Variáveis de ambiente

| Variável | Obrigatória | Exemplo / observação |
|---|---|---|
| `DATABASE_URL` | sim | Na Railway: `${{Postgres.DATABASE_URL}}` |
| `BASE_URL` | sim em produção | `https://gabrielaejunior.com` — usada nos links de convite do CSV e para ligar o cookie seguro (https) |
| `ADMIN_PASSWORD` | sim | senha única do painel `/admin/`. Use uma senha longa: o admin vê telefones e restrições alimentares. Vazia = ninguém entra |
| `PIX_KEY`, `PIX_NAME`, `PIX_CITY` | para os presentes | chave Pix, nome do recebedor (até 25 letras) e cidade. Sem chave, o modal mostra um aviso |
| `PORT` | não | a Railway define sozinha |

## Rodar local

```bash
docker run -d --name gj-pg -e POSTGRES_PASSWORD=gj -e POSTGRES_DB=gj -p 55432:5432 postgres:17-alpine
DATABASE_URL=postgres://postgres:gj@localhost:55432/gj ADMIN_PASSWORD=123admin321 go run ./server
```

Abra http://localhost:8080 e entre no admin em `/admin/` com a senha acima.

## Lista de presentes

Ainda não há tela para cadastrar presentes: insira direto no banco (console da Railway → Postgres → Query):

```sql
insert into presente (titulo, valor_centavos, imagem, ordem) values
  ('Jantar na lua de mel', 35000, '', 1),
  ('Passeio de barco', 28000, '', 2);
```

`imagem` é um caminho dentro de `site/` (ex.: `/fotos/presentes/jantar.jpg`); vazio mostra o espaço reservado.
