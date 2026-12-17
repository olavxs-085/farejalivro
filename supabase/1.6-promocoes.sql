-- FarejaLivro 1.6 — promoções do dia
-- Rodar UMA vez no SQL Editor do Supabase (projeto farejalivro), depois do schema.sql da 1.5.
-- Como funciona:
--   • A equipe escolhe quais perfis de ofertas do Bluesky a extensão acompanha (tabela perfis_ofertas).
--   • A extensão lê os posts públicos desses perfis direto no Bluesky e mostra só os de hoje.
--   • Se uma promoção vier errada (não é livro, preço errado), a equipe esconde e ela some para todos.
-- Nada de dado do leitor é gravado aqui. Leitor só lê.

set client_min_messages = warning;

create table if not exists public.perfis_ofertas (
  handle     text primary key check (handle ~* '^[a-z0-9][a-z0-9.-]{2,252}$'),
  nome       text check (nome is null or char_length(nome) <= 80),
  so_livros  boolean not null default false,  -- true: perfil só posta livro (aceita qualquer post com preço)
  ativo      boolean not null default true,
  ordem      int not null default 0,
  criado_em  timestamptz not null default now()
);

create table if not exists public.promocoes_ocultas (
  id         text primary key check (char_length(id) <= 300),  -- uri do post + "#" + posição
  motivo     text check (motivo is null or char_length(motivo) <= 120),
  criado_em  timestamptz not null default now()
);

alter table public.perfis_ofertas    enable row level security;
alter table public.promocoes_ocultas enable row level security;

drop policy if exists perfis_ler   on public.perfis_ofertas;
drop policy if exists perfis_admin on public.perfis_ofertas;
create policy perfis_ler   on public.perfis_ofertas for select to anon, authenticated using (ativo or public.eh_admin());
create policy perfis_admin on public.perfis_ofertas for all    to authenticated using (public.eh_admin()) with check (public.eh_admin());

drop policy if exists ocultas_ler   on public.promocoes_ocultas;
drop policy if exists ocultas_admin on public.promocoes_ocultas;
create policy ocultas_ler   on public.promocoes_ocultas for select to anon, authenticated using (true);
create policy ocultas_admin on public.promocoes_ocultas for all    to authenticated using (public.eh_admin()) with check (public.eh_admin());

-- Leitor: só lê. Equipe: faz tudo (as políticas acima conferem se é da equipe).
revoke all on public.perfis_ofertas, public.promocoes_ocultas from anon;
grant select (handle, nome, so_livros, ativo, ordem) on public.perfis_ofertas to anon;
grant select (id) on public.promocoes_ocultas to anon;
grant select, insert, update, delete on public.perfis_ofertas, public.promocoes_ocultas to authenticated;

-- Esconde ocultas com mais de 7 dias (promoção do dia não precisa ficar guardada)
create or replace function public.limpar_ocultas_antigas() returns void
language sql security definer set search_path = public as $$
  delete from public.promocoes_ocultas where criado_em < now() - interval '7 days';
$$;
revoke all on function public.limpar_ocultas_antigas() from anon;
grant execute on function public.limpar_ocultas_antigas() to authenticated;

-- Perfis iniciais (conferidos em 18/11/2026). A equipe muda pelo painel.
insert into public.perfis_ofertas (handle, nome, so_livros, ordem) values
  ('caramelopromo.bsky.social',   'Caramelo Promo',     false, 1),
  ('booksforall.bsky.social',     'Books for All',      true,  2),
  ('ofertasdamaggie.bsky.social', 'Ofertas da Maggie',  false, 3),
  ('mangaslu.bsky.social',        'Mangás Lu',          false, 4)
on conflict (handle) do nothing;
