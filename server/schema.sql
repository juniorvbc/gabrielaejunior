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

create table if not exists presente_recebido (
  id             bigserial primary key,
  convite_id     bigint references convite(id) on delete set null,
  presente_id    bigint references presente(id) on delete set null,
  titulo         text not null,                  -- cópia do título no momento do aviso
  valor_centavos int,                            -- null = Pix com valor livre
  recado         text not null default '',
  criado_em      timestamptz not null default now(),
  conferido      boolean not null default false
);

drop table if exists login_token;  -- era do login por link mágico

create table if not exists sessao (
  hash      text primary key,                    -- sha256 do cookie
  expira_em timestamptz not null
);
alter table sessao drop column if exists email;  -- era do login por e-mail
