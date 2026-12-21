-- Esquema do banco (Postgres). Roda a cada início do servidor; tudo é idempotente.

create table if not exists convite (
  id            bigserial primary key,
  nome          text not null,
  lado          text not null default '',
  telefone      text not null default '',        -- só dígitos, com DDD
  token         text not null unique,            -- vai no link /confirmar/?c=<token>
  restricao     text not null default '',
  recado        text not null default '',
  respondido_em timestamptz,
  criado_em     timestamptz not null default now()
);

create table if not exists pessoa (
  id         bigserial primary key,
  convite_id bigint not null references convite(id) on delete cascade,
  nome       text not null,
  nome_busca text not null,                      -- minúsculo, sem acento: busca por nome completo
  vai        boolean,                            -- null = ainda não respondeu
  ordem      int not null default 0
);
create index if not exists pessoa_nome_busca on pessoa (nome_busca);
create index if not exists pessoa_convite on pessoa (convite_id);

create table if not exists presente (
  id             bigserial primary key,
  titulo         text not null,
  valor_centavos int not null,
  imagem         text not null default '',       -- caminho em site/, ex.: /fotos/presentes/jantar.jpg
  ativo          boolean not null default true,
  ordem          int not null default 0
);

alter table convite add column if not exists convidado_em timestamptz;  -- última vez que o painel abriu o WhatsApp com o convite
alter table presente add column if not exists descricao text not null default '';

create table if not exists presente_recebido (
  id             bigserial primary key,
  convite_id     bigint references convite(id) on delete set null,
  presente_id    bigint references presente(id) on delete set null,
  titulo         text not null,                  -- cópia do título no momento da compra
  valor_centavos int,
  recado         text not null default '',
  criado_em      timestamptz not null default now()
);

-- Pagamento pelo Asaas: cada cobrança cria uma linha "aguardando"; vira "pago" quando o
-- cartão é aprovado ou o webhook confirma o Pix.
alter table presente_recebido drop column if exists asaas_checkout;  -- era do Checkout (página do Asaas)
alter table presente_recebido add column if not exists asaas_id text unique;  -- id da cobrança (pay_…)
alter table presente_recebido add column if not exists status text not null default 'aguardando';
alter table presente_recebido add column if not exists pago_em timestamptz;
alter table presente_recebido add column if not exists de text not null default '';  -- nome de quem pagou (a lista é aberta, nem sempre há convite)
-- presentes do fluxo antigo (Pix avisado pelo convidado) continuam aparecendo no admin; roda uma vez, enquanto "conferido" existe
do $$ begin
  if exists (select 1 from information_schema.columns where table_name = 'presente_recebido' and column_name = 'conferido') then
    update presente_recebido set status = 'pago', pago_em = criado_em where asaas_id is null;
  end if;
end $$;
alter table presente_recebido drop column if exists conferido;  -- era o "já fiz o Pix" conferido à mão

drop table if exists login_token;  -- era do login por link mágico

create table if not exists sessao (
  hash      text primary key,                    -- sha256 do cookie
  expira_em timestamptz not null
);
alter table sessao drop column if exists email;  -- era do login por e-mail
