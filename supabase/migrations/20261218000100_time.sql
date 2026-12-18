-- Time e mercado (Etapa 4). Regras em docs/03-regulamento.md; as mesmas
-- regras estão em src/domain/lineup e precisam mudar juntas.

-- O técnico entra no cadastro de atletas como mais uma posição.
alter table public.athletes drop constraint athletes_position_check;
alter table public.athletes add constraint athletes_position_check
  check (position in ('goalkeeper', 'defender', 'midfielder', 'forward', 'coach'));

-- Por enquanto o mercado é aberto e fechado manualmente.
alter table public.rounds
  add column market_status text not null default 'closed'
    check (market_status in ('open', 'closed'));

-- Preço e clube de cada atleta disponível numa rodada. Preços em centésimos
-- de moeda: 100 moedas = 10 000.
create table public.athlete_round_prices (
  round_id bigint not null references public.rounds (id) on delete cascade,
  athlete_id bigint not null references public.athletes (id) on delete cascade,
  club_id bigint not null references public.clubs (id),
  price integer not null check (price between 1 and 10000),
  is_synthetic boolean not null,
  primary key (round_id, athlete_id)
);
create index athlete_round_prices_athlete_idx on public.athlete_round_prices (athlete_id);
create index athlete_round_prices_club_idx on public.athlete_round_prices (club_id);

-- Um time por conta.
create table public.teams (
  user_id uuid primary key default auth.uid()
    references auth.users (id) on delete cascade,
  name text not null
    constraint teams_name_valid check (
      name = btrim(name)
      and char_length(name) between 2 and 40
      and name !~ '[[:cntrl:]]'
    ),
  created_at timestamptz not null default now()
);

create table public.lineups (
  user_id uuid not null references public.teams (user_id) on delete cascade,
  round_id bigint not null references public.rounds (id) on delete cascade,
  formation text not null
    check (formation in ('4-3-3', '4-4-2', '3-5-2', '3-4-3', '4-5-1')),
  captain_id bigint not null,
  saved_at timestamptz not null default now(),
  primary key (user_id, round_id),
  foreign key (round_id, captain_id)
    references public.athlete_round_prices (round_id, athlete_id)
);
create index lineups_round_idx on public.lineups (round_id);

create table public.lineup_players (
  user_id uuid not null,
  round_id bigint not null,
  athlete_id bigint not null,
  role text not null check (role in ('starter', 'coach', 'reserve')),
  primary key (user_id, round_id, athlete_id),
  foreign key (user_id, round_id)
    references public.lineups (user_id, round_id) on delete cascade,
  foreign key (round_id, athlete_id)
    references public.athlete_round_prices (round_id, athlete_id)
);
create index lineup_players_price_idx on public.lineup_players (round_id, athlete_id);

-- Permissões: tudo é retirado e só o necessário é devolvido. Escalações não
-- têm escrita direta; só a função abaixo grava, depois de conferir as regras.
alter table public.athlete_round_prices enable row level security;
alter table public.teams enable row level security;
alter table public.lineups enable row level security;
alter table public.lineup_players enable row level security;

revoke all on public.athlete_round_prices, public.teams, public.lineups,
  public.lineup_players from anon, authenticated;
grant select on public.athlete_round_prices, public.teams, public.lineups,
  public.lineup_players to authenticated;
grant insert (name), update (name) on public.teams to authenticated;

create policy "Usuários consultam preços" on public.athlete_round_prices
  for select to authenticated using (true);
create policy "Usuários veem o próprio time" on public.teams
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Usuários criam o próprio time" on public.teams
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Usuários renomeiam o próprio time" on public.teams
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "Usuários veem as próprias escalações" on public.lineups
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Usuários veem os próprios escalados" on public.lineup_players
  for select to authenticated using (user_id = (select auth.uid()));

-- Confere e grava a escalação do usuário atual numa rodada de mercado aberto.
-- Erros saem como 'escalacao:<código>', com os códigos de LINEUP_ERRORS.
create function public.save_lineup(
  p_round_id bigint,
  p_formation text,
  p_starters bigint[],
  p_coach bigint,
  p_reserves bigint[],
  p_captain bigint
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  current_user_id uuid := auth.uid();
  wanted jsonb;
  all_ids bigint[];
  total_cost integer;
begin
  if current_user_id is null
    or not exists (select 1 from public.teams as t where t.user_id = current_user_id) then
    raise exception 'escalacao:sem_time';
  end if;

  -- Trava a rodada: o mercado não fecha no meio da gravação.
  perform 1 from public.rounds as r
  where r.id = p_round_id and r.market_status = 'open'
  for share;
  if not found then
    raise exception 'escalacao:mercado_fechado';
  end if;

  wanted := case p_formation
    when '4-3-3' then '{"goalkeeper":1,"defender":4,"midfielder":3,"forward":3}'
    when '4-4-2' then '{"goalkeeper":1,"defender":4,"midfielder":4,"forward":2}'
    when '3-5-2' then '{"goalkeeper":1,"defender":3,"midfielder":5,"forward":2}'
    when '3-4-3' then '{"goalkeeper":1,"defender":3,"midfielder":4,"forward":3}'
    when '4-5-1' then '{"goalkeeper":1,"defender":4,"midfielder":5,"forward":1}'
  end::jsonb;
  if wanted is null then
    raise exception 'escalacao:formacao';
  end if;
  if p_coach is null then
    raise exception 'escalacao:tecnico';
  end if;

  p_starters := coalesce(p_starters, '{}');
  p_reserves := coalesce(p_reserves, '{}');
  all_ids := p_starters || p_reserves || p_coach;
  if array_position(all_ids, null) is not null then
    raise exception 'escalacao:fora_do_mercado';
  end if;
  if (select count(distinct x.athlete_id) from unnest(all_ids) as x (athlete_id))
     <> cardinality(all_ids) then
    raise exception 'escalacao:repetido';
  end if;
  if exists (
    select 1 from unnest(all_ids) as x (athlete_id)
    where not exists (
      select 1 from public.athlete_round_prices as arp
      where arp.round_id = p_round_id and arp.athlete_id = x.athlete_id
    )
  ) then
    raise exception 'escalacao:fora_do_mercado';
  end if;

  -- Contagem de titulares por posição, comparada com a formação. O técnico
  -- precisa aparecer zero vezes entre os titulares.
  if cardinality(p_starters) <> 11 or exists (
    select 1
    from (values ('goalkeeper'), ('defender'), ('midfielder'), ('forward'), ('coach'))
      as p (position)
    where (
      select count(*)
      from unnest(p_starters) as s (athlete_id)
      join public.athletes as a on a.id = s.athlete_id
      where a.position = p.position
    ) <> coalesce((wanted ->> p.position)::integer, 0)
  ) then
    raise exception 'escalacao:titulares';
  end if;

  if (select a.position from public.athletes as a where a.id = p_coach) <> 'coach' then
    raise exception 'escalacao:tecnico';
  end if;

  if cardinality(p_reserves) > 4 or exists (
    select 1
    from unnest(p_reserves) as r (athlete_id)
    join public.athletes as a on a.id = r.athlete_id
    group by a.position
    having a.position = 'coach' or count(*) > 1
  ) then
    raise exception 'escalacao:reservas';
  end if;

  -- O reserva não entra no orçamento, então não pode custar mais que o
  -- titular mais barato da posição que ele substituiria.
  if exists (
    select 1
    from unnest(p_reserves) as r (athlete_id)
    join public.athletes as a on a.id = r.athlete_id
    join public.athlete_round_prices as rp
      on rp.round_id = p_round_id and rp.athlete_id = r.athlete_id
    where rp.price > (
      select min(sp.price)
      from unnest(p_starters) as s (athlete_id)
      join public.athletes as sa on sa.id = s.athlete_id
      join public.athlete_round_prices as sp
        on sp.round_id = p_round_id and sp.athlete_id = s.athlete_id
      where sa.position = a.position
    )
  ) then
    raise exception 'escalacao:reserva_cara';
  end if;

  if p_captain is null or not (p_captain = any (p_starters)) then
    raise exception 'escalacao:capitao';
  end if;

  select sum(arp.price) into total_cost
  from public.athlete_round_prices as arp
  where arp.round_id = p_round_id and arp.athlete_id = any (p_starters || p_coach);
  if total_cost > 10000 then
    raise exception 'escalacao:orcamento';
  end if;

  insert into public.lineups as l (user_id, round_id, formation, captain_id, saved_at)
  values (current_user_id, p_round_id, p_formation, p_captain, now())
  on conflict (user_id, round_id) do update
    set formation = excluded.formation,
        captain_id = excluded.captain_id,
        saved_at = excluded.saved_at;

  delete from public.lineup_players as lp
  where lp.user_id = current_user_id and lp.round_id = p_round_id;
  insert into public.lineup_players (user_id, round_id, athlete_id, role)
  select current_user_id, p_round_id, s.athlete_id, 'starter'
  from unnest(p_starters) as s (athlete_id)
  union all
  select current_user_id, p_round_id, p_coach, 'coach'
  union all
  select current_user_id, p_round_id, r.athlete_id, 'reserve'
  from unnest(p_reserves) as r (athlete_id);
end;
$$;

revoke all on function public.save_lineup(bigint, text, bigint[], bigint, bigint[], bigint)
  from public, anon;
grant execute on function public.save_lineup(bigint, text, bigint[], bigint, bigint[], bigint)
  to authenticated;
