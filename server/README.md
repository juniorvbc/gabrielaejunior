# Servidor (Railway)

Um binário Go que entrega `site/` e a API de confirmação, presentes e admin. Banco: Postgres.
O esquema (`schema.sql`) é aplicado sozinho a cada início.

## Variáveis de ambiente

| Variável | Obrigatória | Exemplo / observação |
|---|---|---|
| `DATABASE_URL` | sim | Na Railway: `${{Postgres.DATABASE_URL}}` |
| `BASE_URL` | sim em produção | `https://gabrielaejunior.com` — usada nos links de convite do CSV e para ligar o cookie seguro (https) |
| `ADMIN_PASSWORD` | sim | senha única do painel `/admin/`. Use uma senha longa: o admin vê telefones e restrições alimentares. Vazia = ninguém entra |
| `ASAAS_API_KEY` | para os presentes | chave da API do Asaas (Integrações → Chaves de API). Vazia = botão de pagar avisa que está desligado |
| `ASAAS_URL` | não | padrão `https://api.asaas.com/v3`; para testar use `https://api-sandbox.asaas.com/v3` com a chave do sandbox |
| `ASAAS_WEBHOOK_TOKEN` | para os presentes | o mesmo token cadastrado no webhook do Asaas. Sem ele, nenhum pagamento é confirmado |
| `PORT` | não | a Railway define sozinha |

## Rodar local

```bash
docker run -d --name gj-pg -e POSTGRES_PASSWORD=gj -e POSTGRES_DB=gj -p 55432:5432 postgres:17-alpine
DATABASE_URL=postgres://postgres:gj@localhost:55432/gj ADMIN_PASSWORD=123admin321 go run ./server
```

Abra http://localhost:8080 e entre no admin em `/admin/` com a senha acima.

## Pagamentos (Asaas)

O convidado paga sem sair do site (`server/asaas.go`), com Pix ou cartão de crédito:

- **Pix:** o servidor cria o cliente e a cobrança no Asaas e mostra o QR Code. A janela consulta o status a cada 4 s; o presente vira "pago" quando o Asaas chama o webhook.
- **Cartão:** a cobrança já vai com o cartão e o Asaas responde na hora (aprovado ou recusado). Os dados do cartão passam pelo servidor só a caminho do Asaas: nunca são gravados nem vão para o log.

Webhook (Asaas → Integrações → Webhooks):

1. URL: `https://www.gabrielaejunior.com/api/asaas/webhook`, token de autenticação = `ASAAS_WEBHOOK_TOKEN`.
2. Eventos: `PAYMENT_RECEIVED` (Pix) e `PAYMENT_CONFIRMED` (cartão).

A conta precisa ter uma chave Pix cadastrada. O admin (aba Presentes) mostra só os pagos; estornos e saques ficam no painel do Asaas.

Teste local: `ASAAS_URL=https://api-sandbox.asaas.com/v3` com a chave do sandbox e `BASE_URL=http://127.0.0.1:8081`. Para o webhook chegar, abra um túnel (`cloudflared tunnel --url http://localhost:8081`) e cadastre o endereço dele no webhook do sandbox.

## Lista de presentes

Ainda não há tela para cadastrar presentes: insira direto no banco (console da Railway → Postgres → Query):

```sql
insert into presente (titulo, valor_centavos, imagem, ordem) values
  ('Jantar na lua de mel', 35000, '', 1),
  ('Passeio de barco', 28000, '', 2);
```

`imagem` é um caminho dentro de `site/` (ex.: `/fotos/presentes/jantar.jpg`); vazio mostra o espaço reservado.
