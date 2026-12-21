-- Rodada, apuração, rankings e ligas (Etapa 5). Regras em
-- docs/03-regulamento.md; as mesmas regras estão em src/domain/scoring
-- (regulamento.ts e lineup.ts) e precisam mudar juntas.
--
-- Tarefas de administração (lançar lances e apurar) rodam no SQL Editor, como
-- postgres, até existir a tela da Etapa 6. Nenhuma delas apaga histórico.

-- Regulamento com versão. Uma versão publicada nunca muda: regras novas criam
-- outra versão, e cada rodada guarda a versão usada.
create table public.rulesets (
  version integer primary key check (version > 0),
  captain_percent integer not null
    check (captain_percent >= 100 and captain_percent % 10 = 0),
  clean_sheet_min_minutes integer not null
    check (clean_sheet_min_minutes between 1 and 90),
  created_at timestamptz not null default now()
);

create table public.ruleset_points (
  version integer not null references public.rulesets (version),
  -- Tipo do lance; para o técnico, o resultado (win, draw ou loss).
  rule text not null,
  position text not null
    check (position in ('goalkeeper', 'defender', 'midfielder', 'forward', 'coach')),
  points integer not null check (points % 10 = 0),
  primary key (version, rule, position)
);

insert into public.rulesets (version, captain_percent, clean_sheet_min_minutes)
values (1, 150, 60);

insert into public.ruleset_points (version, rule, position, points)
select 1, rule, position, case
    when rule = 'goal' then case when position in ('goalkeeper', 'defender') then 1000 else 800 end
    when rule = 'assist' then 500
    when rule in ('tackle', 'shot_saved', 'save') then 100
    when rule = 'shot_off_target' then 0
    when rule = 'penalty_saved' then 700
    when rule = 'goal_conceded' then case when position = 'goalkeeper' then -100 else 0 end
    when rule = 'clean_sheet' then case when position in ('goalkeeper', 'defender') then 300 else 0 end
    when rule = 'yellow_card' then -200
    when rule in ('red_card', 'own_goal') then -500
    when rule = 'penalty_missed' then -400
  end
from unnest(array['goal', 'assist', 'tackle', 'shot_saved', 'shot_off_target',
  'save', 'penalty_saved', 'goal_conceded', 'clean_sheet', 'yellow_card',
  'red_card', 'own_goal', 'penalty_missed']) as rule
cross join unnest(array['goalkeeper', 'defender', 'midfielder', 'forward']) as position;

insert into public.ruleset_points (version, rule, position, points)
values (1, 'win', 'coach', 600), (1, 'draw', 'coach', 200), (1, 'loss', 'coach', -100);

alter table public.rounds
  add column ruleset_version integer not null default 1
    references public.rulesets (version);

-- Lances de cada partida. Só se acrescenta: uma correção é uma nova revisão
-- do mesmo lance, e um lance anulado continua registrado.
create table public.match_events (
  event_key text not null check (char_length(event_key) between 1 and 100),
  revision integer not null check (revision > 0),
  match_id bigint not null references public.matches (id),
  athlete_id bigint not null references public.athletes (id),
  type text not null check (type in ('goal', 'assist', 'tackle', 'shot_saved',
    'shot_off_target', 'save', 'penalty_saved', 'goal_conceded', 'clean_sheet',
    'yellow_card', 'red_card', 'own_goal', 'penalty_missed', 'match_result')),
  status text not null default 'valid' check (status in ('valid', 'cancelled')),
  quantity integer not null default 1 check (quantity > 0),
  cause text check (cause in ('direct', 'second_yellow')),
  outcome text check (outcome in ('saved', 'off_target', 'woodwork', 'win', 'draw', 'loss')),
  -- Para jogo sem sofrer gol: minutos em campo sem o clube sofrer gol.
  minutes integer check (minutes between 1 and 130),
  is_synthetic boolean not null,
  recorded_at timestamptz not null default now(),
  primary key (event_key, revision),
  check ((type = 'red_card') = (cause is not null)),
  check ((type in ('penalty_missed', 'match_result')) = (outcome is not null)),
  check (type <> 'penalty_missed' or outcome in ('saved', 'off_target', 'woodwork')),
  check (type <> 'match_result' or outcome in ('win', 'draw', 'loss')),
  check (type not in ('yellow_card', 'red_card', 'match_result') or quantity = 1),
  check ((type = 'clean_sheet') = (minutes is not null))
);
create index match_events_match_idx on public.match_events (match_id);
create index match_events_athlete_idx on public.match_events (athlete_id);

-- Minutos em campo de cada atleta. Zero numa revisão posterior corrige uma
-- participação informada por engano.
create table public.match_appearances (
  match_id bigint not null references public.matches (id),
  athlete_id bigint not null references public.athletes (id),
  revision integer not null check (revision > 0),
  minutes integer not null check (minutes between 0 and 130),
  is_synthetic boolean not null,
  recorded_at timestamptz not null default now(),
  primary key (match_id, athlete_id, revision)
);
create index match_appearances_athlete_idx on public.match_appearances (athlete_id);

-- Prazos. O mercado fecha no primeiro jogo da rodada; as correções valem até
-- o mercado da rodada seguinte fechar.
create function private.round_deadline(p_round_id bigint) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select min(m.kickoff_at) from public.matches as m where m.round_id = p_round_id
$$;

create function private.corrections_until(p_round_id bigint) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select private.round_deadline(n.id)
  from public.rounds as r
  join public.rounds as n on n.season_id = r.season_id and n.number = r.number + 1
  where r.id = p_round_id
$$;

create function private.round_is_closed(p_round_id bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.round_deadline(p_round_id) <= now(), false)
$$;

create function private.round_is_final(p_round_id bigint) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(private.corrections_until(p_round_id) <= now(), false)
$$;

-- Histórico que nunca muda nem some.
create function private.forbid_change() returns trigger
language plpgsql set search_path = '' as $$
begin
  raise exception 'historico:imutavel %', tg_table_name;
end;
$$;

create trigger rulesets_immutable before update or delete on public.rulesets
  for each row execute function private.forbid_change();
create trigger rulesets_no_truncate before truncate on public.rulesets
  for each statement execute function private.forbid_change();
create trigger ruleset_points_immutable before update or delete on public.ruleset_points
  for each row execute function private.forbid_change();
create trigger ruleset_points_no_truncate before truncate on public.ruleset_points
  for each statement execute function private.forbid_change();
create trigger match_events_immutable before update or delete on public.match_events
  for each row execute function private.forbid_change();
create trigger match_events_no_truncate before truncate on public.match_events
  for each statement execute function private.forbid_change();
create trigger match_appearances_immutable before update or delete on public.match_appearances
  for each row execute function private.forbid_change();
create trigger match_appearances_no_truncate before truncate on public.match_appearances
  for each statement execute function private.forbid_change();

-- Um lance novo começa na revisão 1; uma correção é a revisão seguinte, na
-- mesma partida. Nada entra depois do prazo de correções.
create function private.check_match_event() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_last integer;
  v_match bigint;
begin
  if private.round_is_final((select m.round_id from public.matches as m where m.id = new.match_id)) then
    raise exception 'apuracao:prazo_encerrado';
  end if;
  select max(e.revision), min(e.match_id) into v_last, v_match
  from public.match_events as e where e.event_key = new.event_key;
  if new.revision <> coalesce(v_last, 0) + 1 then
    raise exception 'apuracao:revisao_fora_de_ordem';
  end if;
  if v_match is not null and v_match <> new.match_id then
    raise exception 'apuracao:partida_diferente';
  end if;
  return new;
end;
$$;
create trigger match_events_check before insert on public.match_events
  for each row execute function private.check_match_event();

create function private.check_match_appearance() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if private.round_is_final((select m.round_id from public.matches as m where m.id = new.match_id)) then
    raise exception 'apuracao:prazo_encerrado';
  end if;
  if new.revision <> coalesce((
    select max(a.revision) from public.match_appearances as a
    where a.match_id = new.match_id and a.athlete_id = new.athlete_id
  ), 0) + 1 then
    raise exception 'apuracao:revisao_fora_de_ordem';
  end if;
  return new;
end;
$$;
create trigger match_appearances_check before insert on public.match_appearances
  for each row execute function private.check_match_appearance();

-- Depois do prazo, a rodada não ganha nem perde jogos, horários, preços ou
-- regulamento. O placar e a situação dos jogos continuam atualizáveis.
create function private.lock_closed_match() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op <> 'INSERT' and private.round_is_closed(old.round_id) and (
    tg_op = 'DELETE'
    or new.round_id <> old.round_id
    or new.kickoff_at is distinct from old.kickoff_at
    or new.home_club_id <> old.home_club_id
    or new.away_club_id <> old.away_club_id
  ) then
    raise exception 'rodada:fechada';
  end if;
  if tg_op <> 'DELETE' and private.round_is_closed(new.round_id)
     and (tg_op = 'INSERT' or new.round_id <> old.round_id) then
    raise exception 'rodada:fechada';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger matches_lock before insert or update or delete on public.matches
  for each row execute function private.lock_closed_match();

create function private.lock_closed_price() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (tg_op <> 'INSERT' and private.round_is_closed(old.round_id))
     or (tg_op <> 'DELETE' and private.round_is_closed(new.round_id)) then
    raise exception 'rodada:fechada';
  end if;
  return coalesce(new, old);
end;
$$;
create trigger athlete_round_prices_lock before insert or update or delete
  on public.athlete_round_prices
  for each row execute function private.lock_closed_price();

create function private.lock_closed_ruleset() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.ruleset_version <> old.ruleset_version and private.round_is_closed(old.id) then
    raise exception 'rodada:fechada';
  end if;
  return new;
end;
$$;
create trigger rounds_lock_ruleset before update on public.rounds
  for each row execute function private.lock_closed_ruleset();

-- Resultado de cada apuração. Uma nova apuração da mesma rodada cria outra
-- execução; a anterior fica guardada para comparação. Vale a mais recente.
create table public.scoring_runs (
  id bigint generated always as identity primary key,
  round_id bigint not null references public.rounds (id),
  ruleset_version integer not null references public.rulesets (version),
  reason text not null check (char_length(reason) between 3 and 200),
  created_at timestamptz not null default now()
);
create index scoring_runs_round_idx on public.scoring_runs (round_id, id desc);

create table public.athlete_round_scores (
  run_id bigint not null references public.scoring_runs (id),
  athlete_id bigint not null references public.athletes (id),
  participation text not null
    check (participation in ('played', 'did_not_play', 'postponed')),
  points integer not null,
  primary key (run_id, athlete_id)
);
create index athlete_round_scores_athlete_idx on public.athlete_round_scores (athlete_id);

create table public.score_lines (
  run_id bigint not null,
  event_key text not null,
  event_revision integer not null,
  athlete_id bigint not null,
  match_id bigint not null references public.matches (id),
  rule text not null,
  quantity integer not null,
  unit_points integer not null,
  points integer not null,
  note text check (note in ('replaced_by_red_card', 'too_few_minutes')),
  primary key (run_id, event_key),
  foreign key (run_id, athlete_id)
    references public.athlete_round_scores (run_id, athlete_id),
  foreign key (event_key, event_revision)
    references public.match_events (event_key, revision)
);
create index score_lines_athlete_idx on public.score_lines (run_id, athlete_id);
create index score_lines_match_idx on public.score_lines (match_id);
create index score_lines_event_idx on public.score_lines (event_key, event_revision);

create table public.team_round_scores (
  run_id bigint not null references public.scoring_runs (id),
  user_id uuid not null references public.teams (user_id) on delete cascade,
  captain_id bigint not null references public.athletes (id),
  captain_played boolean not null,
  captain_bonus integer not null,
  total integer not null,
  primary key (run_id, user_id)
);
create index team_round_scores_user_idx on public.team_round_scores (user_id);
create index team_round_scores_captain_idx on public.team_round_scores (captain_id);

create table public.team_round_slots (
  run_id bigint not null,
  user_id uuid not null,
  athlete_id bigint not null references public.athletes (id),
  role text not null check (role in ('starter', 'coach')),
  counted_id bigint references public.athletes (id),
  reason text not null
    check (reason in ('played', 'replaced_by_reserve', 'did_not_play', 'postponed')),
  points integer not null,
  primary key (run_id, user_id, athlete_id),
  foreign key (run_id, user_id)
    references public.team_round_scores (run_id, user_id) on delete cascade
);
create index team_round_slots_athlete_idx on public.team_round_slots (athlete_id);
create index team_round_slots_counted_idx on public.team_round_slots (counted_id);

-- Apurações não mudam nem somem. Pontos de times saem apenas junto com a
-- conta, quando ela é excluída.
create trigger scoring_runs_immutable before update or delete on public.scoring_runs
  for each row execute function private.forbid_change();
create trigger athlete_round_scores_immutable before update or delete on public.athlete_round_scores
  for each row execute function private.forbid_change();
create trigger score_lines_immutable before update or delete on public.score_lines
  for each row execute function private.forbid_change();
create trigger team_round_scores_immutable before update on public.team_round_scores
  for each row execute function private.forbid_change();
create trigger team_round_slots_immutable before update on public.team_round_slots
  for each row execute function private.forbid_change();
create trigger scoring_no_truncate before truncate on public.scoring_runs
  for each statement execute function private.forbid_change();
create trigger athlete_scores_no_truncate before truncate on public.athlete_round_scores
  for each statement execute function private.forbid_change();
create trigger score_lines_no_truncate before truncate on public.score_lines
  for each statement execute function private.forbid_change();
create trigger team_scores_no_truncate before truncate on public.team_round_scores
  for each statement execute function private.forbid_change();
create trigger team_slots_no_truncate before truncate on public.team_round_slots
  for each statement execute function private.forbid_change();

-- Apura uma rodada. Roda como postgres, no SQL Editor:
--   select private.score_round(<id da rodada>, '<motivo>');
create function private.score_round(p_round_id bigint, p_reason text)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_version integer;
  v_percent integer;
  v_minutes integer;
  v_run bigint;
begin
  select r.ruleset_version, rs.captain_percent, rs.clean_sheet_min_minutes
    into v_version, v_percent, v_minutes
  from public.rounds as r
  join public.rulesets as rs on rs.version = r.ruleset_version
  where r.id = p_round_id
  for update of r;
  if not found then
    raise exception 'apuracao:rodada_inexistente';
  end if;
  if not private.round_is_closed(p_round_id) then
    raise exception 'apuracao:rodada_aberta';
  end if;
  if exists (
    select 1 from public.matches as m
    where m.round_id = p_round_id and m.status in ('scheduled', 'live')
  ) then
    raise exception 'apuracao:jogos_pendentes';
  end if;
  if private.round_is_final(p_round_id) and exists (
    select 1 from public.scoring_runs as s where s.round_id = p_round_id
  ) then
    raise exception 'apuracao:prazo_encerrado';
  end if;

  drop table if exists pg_temp.apuracao_atletas, pg_temp.apuracao_lances,
    pg_temp.apuracao_linhas, pg_temp.apuracao_vagas;

  -- Situação de cada atleta à venda na rodada. Clube sem jogo, jogo adiado ou
  -- cancelado contam como adiado: vale zero e o reserva não entra.
  create temporary table apuracao_atletas on commit drop as
  select p.athlete_id, a.position, m.id as match_id,
    case
      when m.id is null or m.status in ('postponed', 'cancelled') then 'postponed'
      when a.position = 'coach' then 'played'
      when coalesce((
        select ap.minutes from public.match_appearances as ap
        where ap.match_id = m.id and ap.athlete_id = p.athlete_id
        order by ap.revision desc limit 1
      ), 0) > 0 then 'played'
      else 'did_not_play'
    end as participation
  from public.athlete_round_prices as p
  join public.athletes as a on a.id = p.athlete_id
  left join public.matches as m
    on m.round_id = p.round_id and p.club_id in (m.home_club_id, m.away_club_id)
  where p.round_id = p_round_id;

  if (select count(*) from pg_temp.apuracao_atletas)
     <> (select count(distinct x.athlete_id) from pg_temp.apuracao_atletas as x) then
    raise exception 'apuracao:clube_com_dois_jogos';
  end if;

  -- Última revisão de cada lance, só de jogos realizados.
  create temporary table apuracao_lances on commit drop as
  select e.*
  from (
    select distinct on (ev.event_key) ev.*
    from public.match_events as ev
    join public.matches as mm on mm.id = ev.match_id
    where mm.round_id = p_round_id
    order by ev.event_key, ev.revision desc
  ) as e
  join public.matches as m on m.id = e.match_id
  where e.status = 'valid' and m.status = 'finished';

  if exists (
    select 1 from pg_temp.apuracao_lances as l
    left join pg_temp.apuracao_atletas as x on x.athlete_id = l.athlete_id
    where x.athlete_id is null
  ) then
    raise exception 'apuracao:atleta_sem_preco';
  end if;
  if exists (
    select 1 from pg_temp.apuracao_lances as l
    join pg_temp.apuracao_atletas as x on x.athlete_id = l.athlete_id
    where (x.position = 'coach') <> (l.type = 'match_result')
  ) then
    raise exception 'apuracao:lance_invalido';
  end if;

  -- Cada lance conta por uma só regra: o segundo amarelo vale só o vermelho,
  -- e o jogo sem sofrer gol exige os minutos mínimos.
  create temporary table apuracao_linhas on commit drop as
  select l.event_key, l.revision, l.athlete_id, l.match_id,
    case when l.type = 'match_result' then 'match_result' else l.type end as rule,
    l.quantity, u.unit_points, u.unit_points * l.quantity as points, u.note
  from pg_temp.apuracao_lances as l
  join pg_temp.apuracao_atletas as x on x.athlete_id = l.athlete_id
  cross join lateral (
    select
      case
        when l.type = 'yellow_card' and exists (
          select 1 from pg_temp.apuracao_lances as r
          where r.athlete_id = l.athlete_id and r.match_id = l.match_id
            and r.type = 'red_card' and r.cause = 'second_yellow'
        ) then 0
        when l.type = 'clean_sheet' and l.minutes < v_minutes then 0
        else (
          select rp.points from public.ruleset_points as rp
          where rp.version = v_version and rp.position = x.position
            and rp.rule = case when l.type = 'match_result' then l.outcome else l.type end
        )
      end as unit_points,
      case
        when l.type = 'yellow_card' and exists (
          select 1 from pg_temp.apuracao_lances as r
          where r.athlete_id = l.athlete_id and r.match_id = l.match_id
            and r.type = 'red_card' and r.cause = 'second_yellow'
        ) then 'replaced_by_red_card'
        when l.type = 'clean_sheet' and l.minutes < v_minutes then 'too_few_minutes'
      end as note
  ) as u;

  if exists (select 1 from pg_temp.apuracao_linhas as l where l.unit_points is null) then
    raise exception 'apuracao:regra_sem_valor';
  end if;

  insert into public.scoring_runs (round_id, ruleset_version, reason)
  values (p_round_id, v_version, p_reason)
  returning id into v_run;

  insert into public.athlete_round_scores (run_id, athlete_id, participation, points)
  select v_run, x.athlete_id, x.participation,
    coalesce((select sum(l.points) from pg_temp.apuracao_linhas as l where l.athlete_id = x.athlete_id), 0)
  from pg_temp.apuracao_atletas as x;

  insert into public.score_lines (run_id, event_key, event_revision, athlete_id,
    match_id, rule, quantity, unit_points, points, note)
  select v_run, l.event_key, l.revision, l.athlete_id, l.match_id, l.rule,
    l.quantity, l.unit_points, l.points, l.note
  from pg_temp.apuracao_linhas as l;

  -- Vagas de cada escalação. O reserva entra no lugar do primeiro titular da
  -- mesma posição (pela ordem do id) que não entrou em campo, se ele jogou.
  create temporary table apuracao_vagas on commit drop as
  with players as (
    select lp.user_id, lp.athlete_id, lp.role, x.position, x.participation, s.points
    from public.lineup_players as lp
    join pg_temp.apuracao_atletas as x on x.athlete_id = lp.athlete_id
    join public.athlete_round_scores as s on s.run_id = v_run and s.athlete_id = lp.athlete_id
    where lp.round_id = p_round_id
  ),
  starters as (
    select p.*,
      row_number() over (
        partition by p.user_id, p.position, p.participation order by p.athlete_id
      ) as order_in_status
    from players as p
    where p.role = 'starter'
  )
  select s.user_id, s.athlete_id, 'starter'::text as role,
    case
      when s.participation = 'played' then s.athlete_id
      when s.participation = 'did_not_play' and s.order_in_status = 1
        and r.participation = 'played' then r.athlete_id
    end as counted_id,
    case
      when s.participation = 'played' then 'played'
      when s.participation = 'postponed' then 'postponed'
      when s.order_in_status = 1 and r.participation = 'played' then 'replaced_by_reserve'
      else 'did_not_play'
    end as reason,
    case
      when s.participation = 'played' then s.points
      when s.participation = 'did_not_play' and s.order_in_status = 1
        and r.participation = 'played' then r.points
      else 0
    end as points
  from starters as s
  left join players as r
    on r.user_id = s.user_id and r.role = 'reserve' and r.position = s.position
  union all
  select c.user_id, c.athlete_id, 'coach',
    case when c.participation = 'played' then c.athlete_id end,
    case when c.participation = 'played' then 'played' else 'postponed' end,
    case when c.participation = 'played' then c.points else 0 end
  from players as c
  where c.role = 'coach';

  insert into public.team_round_scores (run_id, user_id, captain_id, captain_played,
    captain_bonus, total)
  select v_run, l.user_id, l.captain_id, c.participation = 'played',
    case when c.participation = 'played' then c.points * (v_percent - 100) / 100 else 0 end,
    coalesce((select sum(v.points) from pg_temp.apuracao_vagas as v where v.user_id = l.user_id), 0)
      + case when c.participation = 'played' then c.points * (v_percent - 100) / 100 else 0 end
  from public.lineups as l
  join public.athlete_round_scores as c on c.run_id = v_run and c.athlete_id = l.captain_id
  where l.round_id = p_round_id;

  insert into public.team_round_slots (run_id, user_id, athlete_id, role,
    counted_id, reason, points)
  select v_run, v.user_id, v.athlete_id, v.role, v.counted_id, v.reason, v.points
  from pg_temp.apuracao_vagas as v;

  return v_run;
end;
$$;
revoke all on function private.score_round(bigint, text) from public;

-- Apuração vigente de cada rodada: a mais recente.
create view private.current_runs with (security_barrier) as
select distinct on (s.round_id) s.round_id, s.id as run_id
from public.scoring_runs as s
order by s.round_id, s.id desc;

-- Classificação da temporada. Quem não escalou numa rodada apurada tem zero
-- nela. Desempate: maior rodada, depois a segunda maior, e assim por diante.
create function private.season_standings(p_season_id bigint)
returns table (user_id uuid, total bigint, round_points integer[])
language sql stable security definer set search_path = '' as $$
  with rounds as (
    select c.round_id, c.run_id
    from private.current_runs as c
    join public.rounds as r on r.id = c.round_id
    where r.season_id = p_season_id
  ),
  players as (
    select distinct t.user_id
    from public.team_round_scores as t
    join rounds as r on r.run_id = t.run_id
  ),
  grid as (
    select p.user_id, coalesce(t.total, 0) as points
    from players as p
    cross join rounds as r
    left join public.team_round_scores as t on t.run_id = r.run_id and t.user_id = p.user_id
  )
  select g.user_id, sum(g.points), array_agg(g.points order by g.points desc)
  from grid as g
  group by g.user_id
$$;

-- Ligas privadas por convite, sem prêmios.
create table public.leagues (
  id bigint generated always as identity primary key,
  season_id bigint not null references public.seasons (id),
  name text not null
    constraint leagues_name_valid check (
      name = btrim(name)
      and char_length(name) between 2 and 40
      and name !~ '[[:cntrl:]]'
    ),
  owner_id uuid not null references public.teams (user_id) on delete cascade,
  invite_code text not null unique check (invite_code ~ '^[a-f0-9]{16}$'),
  created_at timestamptz not null default now()
);
create index leagues_season_idx on public.leagues (season_id);
create index leagues_owner_idx on public.leagues (owner_id);

create table public.league_members (
  league_id bigint not null references public.leagues (id) on delete cascade,
  user_id uuid not null references public.teams (user_id) on delete cascade,
  joined_at timestamptz not null default now(),
  primary key (league_id, user_id)
);
create index league_members_user_idx on public.league_members (user_id);

-- O mercado fecha também pelo horário do primeiro jogo, não só pelo status.
create or replace function public.save_lineup(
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
  if not found or private.round_is_closed(p_round_id) then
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

-- Prazos de cada rodada, para as telas.
create function public.round_deadlines()
returns table (round_id bigint, closes_at timestamptz, corrections_until timestamptz)
language sql stable security definer set search_path = '' as $$
  select r.id, private.round_deadline(r.id), private.corrections_until(r.id)
  from public.rounds as r
$$;

-- Rankings. Mostram só nome do time e pontos; o identificador de outras
-- contas nunca sai do banco.
create function public.round_ranking(p_round_id bigint)
returns table (place bigint, team_name text, points integer, is_me boolean)
language sql stable security definer set search_path = '' as $$
  select rank() over (order by t.total desc), tm.name, t.total,
    t.user_id = (select auth.uid())
  from private.current_runs as c
  join public.team_round_scores as t on t.run_id = c.run_id
  join public.teams as tm on tm.user_id = t.user_id
  where c.round_id = p_round_id and (select auth.uid()) is not null
  order by t.total desc, tm.name
$$;

create function public.season_ranking(p_season_id bigint)
returns table (place bigint, team_name text, points bigint, best_round integer, is_me boolean)
language sql stable security definer set search_path = '' as $$
  select rank() over (order by s.total desc, s.round_points desc), tm.name, s.total,
    s.round_points[1], s.user_id = (select auth.uid())
  from private.season_standings(p_season_id) as s
  join public.teams as tm on tm.user_id = s.user_id
  where (select auth.uid()) is not null
  order by s.total desc, s.round_points desc, tm.name
$$;

create function public.league_ranking(p_league_id bigint)
returns table (place bigint, team_name text, points bigint, best_round integer, is_me boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not exists (
    select 1 from public.league_members as lm
    where lm.league_id = p_league_id and lm.user_id = (select auth.uid())
  ) then
    raise exception 'liga:sem_acesso';
  end if;
  -- Quem ainda não pontuou aparece com zero.
  return query
  with standings as (
    select lm.user_id, coalesce(s.total, 0) as total,
      coalesce(s.round_points, '{}') as round_points
    from public.league_members as lm
    join public.leagues as l on l.id = lm.league_id
    left join private.season_standings(l.season_id) as s on s.user_id = lm.user_id
    where lm.league_id = p_league_id
  )
  select rank() over (order by st.total desc, st.round_points desc), tm.name,
    st.total, st.round_points[1], st.user_id = (select auth.uid())
  from standings as st
  join public.teams as tm on tm.user_id = st.user_id
  order by st.total desc, st.round_points desc, tm.name;
end;
$$;

create function public.create_league(p_name text)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_season bigint;
  v_league bigint;
begin
  if v_user is null or not exists (select 1 from public.teams as t where t.user_id = v_user) then
    raise exception 'liga:sem_time';
  end if;
  select s.id into v_season from public.seasons as s order by s.starts_on desc, s.id desc limit 1;
  if v_season is null then
    raise exception 'liga:sem_temporada';
  end if;
  insert into public.leagues (season_id, name, owner_id, invite_code)
  values (v_season, p_name, v_user, substr(replace(gen_random_uuid()::text, '-', ''), 1, 16))
  returning id into v_league;
  insert into public.league_members (league_id, user_id) values (v_league, v_user);
  return v_league;
end;
$$;

create function public.join_league(p_code text)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_league bigint;
begin
  if v_user is null or not exists (select 1 from public.teams as t where t.user_id = v_user) then
    raise exception 'liga:sem_time';
  end if;
  select l.id into v_league from public.leagues as l where l.invite_code = lower(btrim(p_code));
  if v_league is null then
    raise exception 'liga:convite_invalido';
  end if;
  insert into public.league_members (league_id, user_id) values (v_league, v_user)
  on conflict do nothing;
  return v_league;
end;
$$;

create function public.leave_league(p_league_id bigint)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.leagues as l
    where l.id = p_league_id and l.owner_id = (select auth.uid())
  ) then
    raise exception 'liga:dono_nao_sai';
  end if;
  delete from public.league_members as lm
  where lm.league_id = p_league_id and lm.user_id = (select auth.uid());
end;
$$;

create function public.delete_league(p_league_id bigint)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.leagues as l
  where l.id = p_league_id and l.owner_id = (select auth.uid());
  if not found then
    raise exception 'liga:sem_acesso';
  end if;
end;
$$;

-- Permissões: tudo é retirado e só o necessário é devolvido.
alter table public.rulesets enable row level security;
alter table public.ruleset_points enable row level security;
alter table public.match_events enable row level security;
alter table public.match_appearances enable row level security;
alter table public.scoring_runs enable row level security;
alter table public.athlete_round_scores enable row level security;
alter table public.score_lines enable row level security;
alter table public.team_round_scores enable row level security;
alter table public.team_round_slots enable row level security;
alter table public.leagues enable row level security;
alter table public.league_members enable row level security;

revoke all on public.rulesets, public.ruleset_points, public.match_events,
  public.match_appearances, public.scoring_runs, public.athlete_round_scores,
  public.score_lines, public.team_round_scores, public.team_round_slots,
  public.leagues, public.league_members
  from anon, authenticated;
grant select on public.rulesets, public.ruleset_points, public.match_events,
  public.match_appearances, public.scoring_runs, public.athlete_round_scores,
  public.score_lines, public.team_round_scores, public.team_round_slots,
  public.leagues, public.league_members
  to authenticated;

create policy "Usuários consultam regulamentos" on public.rulesets
  for select to authenticated using (true);
create policy "Usuários consultam valores" on public.ruleset_points
  for select to authenticated using (true);
create policy "Usuários consultam lances" on public.match_events
  for select to authenticated using (true);
create policy "Usuários consultam participações" on public.match_appearances
  for select to authenticated using (true);
create policy "Usuários consultam apurações" on public.scoring_runs
  for select to authenticated using (true);
create policy "Usuários consultam pontos de atletas" on public.athlete_round_scores
  for select to authenticated using (true);
create policy "Usuários consultam a origem dos pontos" on public.score_lines
  for select to authenticated using (true);
create policy "Usuários veem os pontos do próprio time" on public.team_round_scores
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Usuários veem as vagas do próprio time" on public.team_round_slots
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Membros veem a liga" on public.leagues
  for select to authenticated using (
    exists (
      select 1 from public.league_members as lm
      where lm.league_id = leagues.id and lm.user_id = (select auth.uid())
    )
  );
create policy "Usuários veem as próprias participações em ligas" on public.league_members
  for select to authenticated using (user_id = (select auth.uid()));

do $$
declare
  f text;
begin
  foreach f in array array[
    'public.round_deadlines()',
    'public.round_ranking(bigint)',
    'public.season_ranking(bigint)',
    'public.league_ranking(bigint)',
    'public.create_league(text)',
    'public.join_league(text)',
    'public.leave_league(bigint)',
    'public.delete_league(bigint)'
  ] loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;

revoke all on function private.round_deadline(bigint), private.corrections_until(bigint),
  private.round_is_closed(bigint), private.round_is_final(bigint),
  private.season_standings(bigint), private.forbid_change(),
  private.check_match_event(), private.check_match_appearance(),
  private.lock_closed_match(), private.lock_closed_price(),
  private.lock_closed_ruleset()
  from public;
