-- Cadastro esportivo básico. Eventos, pontos, times e mercado entram nas
-- etapas em que suas regras forem aprovadas.

-- Permite impedir períodos sobrepostos de um atleta em clubes.
create extension if not exists btree_gist with schema extensions;

-- Dados fictícios e licenciados nunca podem ser confundidos: a origem é
-- obrigatória e não tem valor padrão.
create table public.seasons (
  id bigint generated always as identity primary key,
  name text not null unique,
  starts_on date not null,
  ends_on date not null,
  is_synthetic boolean not null,
  check (ends_on > starts_on)
);

create table public.clubs (
  id bigint generated always as identity primary key,
  name text not null unique,
  is_synthetic boolean not null
);

create table public.athletes (
  id bigint generated always as identity primary key,
  name text not null,
  position text not null
    check (position in ('goalkeeper', 'defender', 'midfielder', 'forward')),
  is_synthetic boolean not null
);

create table public.athlete_club_periods (
  id bigint generated always as identity primary key,
  athlete_id bigint not null references public.athletes (id) on delete cascade,
  club_id bigint not null references public.clubs (id),
  -- Intervalo com início incluído e fim excluído; sem fim enquanto durar.
  period daterange not null check (not isempty(period) and not lower_inf(period)),
  constraint athlete_club_periods_no_overlap
    exclude using gist (athlete_id with =, period with &&)
);
create index athlete_club_periods_club_idx
  on public.athlete_club_periods (club_id);

create table public.rounds (
  id bigint generated always as identity primary key,
  season_id bigint not null references public.seasons (id) on delete cascade,
  number smallint not null check (number > 0),
  unique (season_id, number)
);

create table public.matches (
  id bigint generated always as identity primary key,
  round_id bigint not null references public.rounds (id) on delete cascade,
  home_club_id bigint not null references public.clubs (id),
  away_club_id bigint not null references public.clubs (id),
  -- Vazio enquanto a partida não tiver data definida.
  kickoff_at timestamptz,
  status text not null default 'scheduled'
    check (status in ('scheduled', 'live', 'finished', 'postponed', 'cancelled')),
  unique (round_id, home_club_id, away_club_id),
  check (home_club_id <> away_club_id)
);
create index matches_home_club_idx on public.matches (home_club_id);
create index matches_away_club_idx on public.matches (away_club_id);

alter table public.seasons enable row level security;
alter table public.clubs enable row level security;
alter table public.athletes enable row level security;
alter table public.athlete_club_periods enable row level security;
alter table public.rounds enable row level security;
alter table public.matches enable row level security;

revoke all on public.seasons, public.clubs, public.athletes,
  public.athlete_club_periods, public.rounds, public.matches
  from anon, authenticated;
grant select on public.seasons, public.clubs, public.athletes,
  public.athlete_club_periods, public.rounds, public.matches
  to authenticated;

create policy "Usuários consultam temporadas" on public.seasons
  for select to authenticated using (true);
create policy "Usuários consultam clubes" on public.clubs
  for select to authenticated using (true);
create policy "Usuários consultam atletas" on public.athletes
  for select to authenticated using (true);
create policy "Usuários consultam vínculos" on public.athlete_club_periods
  for select to authenticated using (true);
create policy "Usuários consultam rodadas" on public.rounds
  for select to authenticated using (true);
create policy "Usuários consultam partidas" on public.matches
  for select to authenticated using (true);
