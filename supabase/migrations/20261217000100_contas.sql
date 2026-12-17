-- Contas, perfil e aceite de documentos legais.
-- E-mail e senha ficam somente em auth.users, gerenciados pelo Supabase Auth.

-- Funções internas ficam fora do esquema exposto pela API.
create schema private;
revoke all on schema private from public;

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
    constraint profiles_display_name_valid check (
      display_name = btrim(display_name)
      and char_length(display_name) between 2 and 40
      and display_name !~ '[[:cntrl:]]'
    ),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.legal_documents (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('terms', 'privacy')),
  version text not null,
  published_at timestamptz not null default now(),
  unique (kind, version)
);

create table public.legal_acceptances (
  user_id uuid not null default auth.uid()
    references auth.users (id) on delete cascade,
  document_id bigint not null references public.legal_documents (id),
  accepted_at timestamptz not null default now(),
  primary key (user_id, document_id)
);
create index legal_acceptances_document_idx
  on public.legal_acceptances (document_id);

-- Versão em vigor de cada documento.
create view public.current_legal_documents
with (security_invoker = true) as
select distinct on (kind) id, kind, version, published_at
from public.legal_documents
where published_at <= now()
order by kind, published_at desc, id desc;

create function private.set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function private.set_updated_at();

-- Cria o perfil junto com a conta. Os metadados vêm do navegador e não são
-- confiáveis: um nome inválido é trocado por um neutro, e só documentos em
-- vigor contam como aceitos. O que faltar é pedido no primeiro acesso.
create function private.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  wanted_name text := btrim(coalesce(new.raw_user_meta_data ->> 'display_name', ''));
begin
  if char_length(wanted_name) not between 2 and 40
    or wanted_name ~ '[[:cntrl:]]' then
    wanted_name := 'Participante';
  end if;

  insert into public.profiles (id, display_name) values (new.id, wanted_name);

  insert into public.legal_acceptances (user_id, document_id)
  select new.id, document.id
  from public.current_legal_documents as document
  where new.raw_user_meta_data -> 'accepted_document_ids' @> to_jsonb(document.id);

  return new;
end;
$$;
revoke all on function private.handle_new_user() from public;
revoke all on function private.set_updated_at() from public;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function private.handle_new_user();

-- Permissões. O Supabase pode conceder acesso amplo por padrão; por isso tudo
-- é retirado e só o necessário é devolvido.
alter table public.profiles enable row level security;
alter table public.legal_documents enable row level security;
alter table public.legal_acceptances enable row level security;

revoke all on public.profiles, public.legal_documents,
  public.legal_acceptances, public.current_legal_documents
  from anon, authenticated;

grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
create policy "Cada usuário lê o próprio perfil" on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy "Cada usuário altera o próprio perfil" on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

grant select on public.legal_documents, public.current_legal_documents
  to anon, authenticated;
create policy "Documentos publicados são públicos" on public.legal_documents
  for select to anon, authenticated using (published_at <= now());

-- O usuário informa só o documento. Autor e horário vêm do banco, e um aceite
-- não pode ser alterado nem apagado.
grant select on public.legal_acceptances to authenticated;
grant insert (document_id) on public.legal_acceptances to authenticated;
create policy "Cada usuário lê os próprios aceites" on public.legal_acceptances
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Cada usuário aceita documentos em vigor" on public.legal_acceptances
  for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and document_id in (select id from public.current_legal_documents)
  );

-- Textos provisórios, sem valor jurídico. Publicar uma nova versão faz todos
-- os usuários passarem novamente pela tela de aceite.
insert into public.legal_documents (kind, version)
values ('terms', 'rascunho-1'), ('privacy', 'rascunho-1');
