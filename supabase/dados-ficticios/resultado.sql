-- DADOS FICTÍCIOS: resultado de uma rodada da temporada fictícia (Etapa 5).
-- Não é uma migração. Aplique pelo SQL Editor ou com psql, depois do horário
-- do primeiro jogo da rodada.
--
-- Escolhe a primeira rodada já fechada e ainda não apurada. Sorteia quem
-- jogou, os placares e os lances, de forma reproduzível: o sorteio depende só
-- do número dos jogos e dos atletas, então o mesmo banco gera sempre o mesmo
-- resultado. Depois apura a rodada e abre o mercado da seguinte, com os
-- mesmos preços (a variação de preços ainda não foi decidida).
--
-- Simplificações: os lances não têm horário, então só há "jogo sem sofrer
-- gol" quando o clube não sofreu gol nenhum; e não há gol contra.
--
-- Tudo fica num único comando: o SQL Editor do Supabase pode executar cada
-- comando numa transação separada.

do $do$
begin

create or replace function pg_temp.sorteio(chave text) returns double precision
language sql immutable as $f$
  select ('x' || substr(md5(chave), 1, 8))::bit(32)::bigint / 4294967296.0
$f$;

drop table if exists pg_temp.ficticio_rodada, pg_temp.ficticio_elenco,
  pg_temp.ficticio_placar, pg_temp.ficticio_lances;

create temporary table ficticio_rodada on commit drop as
select r.id, r.number
from public.rounds as r
join public.seasons as s on s.id = r.season_id and s.name = 'Temporada fictícia 2027'
where exists (select 1 from public.matches as m where m.round_id = r.id)
  and (select min(m.kickoff_at) from public.matches as m where m.round_id = r.id) <= now()
  and not exists (select 1 from public.scoring_runs as sr where sr.round_id = r.id)
order by r.number
limit 1;

  if not exists (select 1 from ficticio_rodada) then
    raise exception 'Nenhuma rodada para apurar: espere o horário do primeiro jogo.';
  end if;
  if exists (
    select 1 from public.match_events as e
    join public.matches as m on m.id = e.match_id
    where m.round_id = (select id from ficticio_rodada)
  ) then
    raise exception 'Esta rodada já tem lances: apure-a com private.score_round.';
  end if;

-- Quem joga: 1 goleiro, 4 defensores, 4 meias e 2 atacantes titulares, e
-- um reserva de cada posição de linha, que entra no lugar do primeiro titular.
create temporary table ficticio_elenco on commit drop as
with elenco as (
  select m.id as match_id, lado.club_id, lado.adversario, a.id as athlete_id, a.position,
    row_number() over (
      partition by m.id, lado.club_id, a.position
      order by pg_temp.sorteio(format('escala:%s:%s', m.id, a.id)), a.id
    ) as ordem
  from public.matches as m
  cross join lateral (values (m.home_club_id, m.away_club_id), (m.away_club_id, m.home_club_id))
    as lado (club_id, adversario)
  join public.athlete_round_prices as p on p.round_id = m.round_id and p.club_id = lado.club_id
  join public.athletes as a on a.id = p.athlete_id
  where m.round_id = (select id from ficticio_rodada)
),
titulares as (
  select e.*,
    case e.position when 'goalkeeper' then 1 when 'defender' then 4
      when 'midfielder' then 4 when 'forward' then 2 else 0 end as vagas
  from elenco as e
)
select t.match_id, t.club_id, t.adversario, t.athlete_id, t.position,
  case
    when t.position = 'coach' then 'tecnico'
    when t.ordem <= t.vagas then 'titular'
    when t.position <> 'goalkeeper' and t.ordem = t.vagas + 1 then 'reserva'
    else 'fora'
  end as papel,
  t.ordem
from titulares as t;

alter table ficticio_elenco add column minutos integer;
update ficticio_elenco as e set minutos =
  10 + floor(pg_temp.sorteio(format('entrou:%s:%s', e.match_id, e.athlete_id)) * 26)::int
where e.papel = 'reserva';
update ficticio_elenco as e set minutos = coalesce((
  select 90 - r.minutos from ficticio_elenco as r
  where r.match_id = e.match_id and r.club_id = e.club_id and r.position = e.position
    and r.papel = 'reserva' and e.ordem = 1
), 90)
where e.papel = 'titular';

insert into public.match_appearances (match_id, athlete_id, revision, minutes, is_synthetic)
select e.match_id, e.athlete_id, 1, e.minutos, true
from ficticio_elenco as e
where e.minutos is not null;

create temporary table ficticio_placar on commit drop as
select l.match_id, l.club_id, l.adversario,
  case
    when u < 0.27 then 0 when u < 0.62 then 1 when u < 0.85 then 2
    when u < 0.95 then 3 else 4
  end as gols
from (
  select distinct e.match_id, e.club_id, e.adversario,
    pg_temp.sorteio(format('gols:%s:%s', e.match_id, e.club_id)) as u
  from ficticio_elenco as e
) as l;

create temporary table ficticio_lances (
  match_id bigint, athlete_id bigint, type text, quantity integer,
  cause text, outcome text, minutes integer, ordem integer
) on commit drop;

-- Gols e assistências: cada gol sorteia o autor entre quem jogou, com peso 4
-- para atacantes, 2 para meias e 1 para defensores.
with gols as (
  select p.match_id, p.club_id, n
  from ficticio_placar as p, generate_series(1, p.gols) as n
),
autores as (
  select g.match_id, g.club_id, g.n, (
    select e.athlete_id from ficticio_elenco as e
    where e.match_id = g.match_id and e.club_id = g.club_id and e.minutos > 0
      and e.position in ('defender', 'midfielder', 'forward')
    order by -ln(1 - pg_temp.sorteio(format('gol:%s:%s:%s:%s', g.match_id, g.club_id, g.n, e.athlete_id)))
      / case e.position when 'forward' then 4 when 'midfielder' then 2 else 1 end, e.athlete_id
    limit 1
  ) as autor
  from gols as g
)
insert into ficticio_lances (match_id, athlete_id, type, quantity, ordem)
select a.match_id, a.autor, 'goal', 1, a.n from autores as a
union all
select a.match_id, (
    select e.athlete_id from ficticio_elenco as e
    where e.match_id = a.match_id and e.club_id = a.club_id and e.minutos > 0
      and e.position <> 'goalkeeper' and e.athlete_id <> a.autor
    order by pg_temp.sorteio(format('assist:%s:%s:%s:%s', a.match_id, a.club_id, a.n, e.athlete_id)), e.athlete_id
    limit 1
  ), 'assist', 1, a.n
from autores as a
where pg_temp.sorteio(format('assistiu:%s:%s:%s', a.match_id, a.club_id, a.n)) < 0.7;

-- Lances de cada atleta que jogou.
insert into ficticio_lances (match_id, athlete_id, type, quantity, cause, outcome, minutes, ordem)
select e.match_id, e.athlete_id, l.type, l.quantity, l.cause, l.outcome, l.minutes, 0
from ficticio_elenco as e
join ficticio_placar as p on p.match_id = e.match_id and p.club_id = e.adversario
cross join lateral (
  select pg_temp.sorteio(format('%s:%s:%s', tipo, e.match_id, e.athlete_id)) as u, tipo
  from unnest(array['defesa', 'desarme', 'chute', 'fora', 'amarelo', 'expulso',
    'vermelho', 'penalti', 'cobranca', 'defendeu']) as tipo
) as s
cross join lateral (
  select
    case s.tipo
      when 'defesa' then 'save' when 'desarme' then 'tackle'
      when 'chute' then 'shot_saved' when 'fora' then 'shot_off_target'
      when 'amarelo' then 'yellow_card' when 'expulso' then 'red_card'
      when 'vermelho' then 'red_card' when 'penalti' then 'penalty_missed'
      when 'defendeu' then 'penalty_saved'
    end as type,
    case
      when s.tipo = 'defesa' then floor(s.u * 5)::int
      when s.tipo = 'desarme' then floor(s.u * 4)::int
      when s.tipo in ('chute', 'fora') then floor(s.u * 3)::int
      else 1
    end as quantity,
    case s.tipo when 'expulso' then 'second_yellow' when 'vermelho' then 'direct' end as cause,
    case when s.tipo = 'penalti' then
      (array['saved', 'off_target', 'woodwork'])[1 + floor(
        pg_temp.sorteio(format('cobranca:%s:%s', e.match_id, e.athlete_id)) * 3)::int]
    end as outcome,
    null::integer as minutes
) as l
where e.minutos > 0
  and case s.tipo
    when 'defesa' then e.position = 'goalkeeper'
    when 'defendeu' then e.position = 'goalkeeper' and s.u < 0.03
    when 'desarme' then e.position in ('defender', 'midfielder')
    when 'chute' then e.position in ('midfielder', 'forward')
    when 'fora' then e.position in ('midfielder', 'forward')
    when 'amarelo' then s.u < 0.12
    when 'expulso' then s.u < 0.1 and pg_temp.sorteio(format('amarelo:%s:%s', e.match_id, e.athlete_id)) < 0.12
    when 'vermelho' then s.u < 0.01 and pg_temp.sorteio(format('amarelo:%s:%s', e.match_id, e.athlete_id)) >= 0.12
    when 'penalti' then e.position in ('midfielder', 'forward') and s.u < 0.015
    else false
  end
  and l.quantity > 0;

-- Gols sofridos, jogo sem sofrer gol e resultado do técnico.
insert into ficticio_lances (match_id, athlete_id, type, quantity, minutes, outcome, ordem)
select e.match_id, e.athlete_id, 'goal_conceded', p.gols, null, null, 0
from ficticio_elenco as e
join ficticio_placar as p on p.match_id = e.match_id and p.club_id = e.adversario
where e.position = 'goalkeeper' and e.minutos > 0 and p.gols > 0
union all
select e.match_id, e.athlete_id, 'clean_sheet', 1, least(e.minutos, 90), null, 0
from ficticio_elenco as e
join ficticio_placar as p on p.match_id = e.match_id and p.club_id = e.adversario
where e.position in ('goalkeeper', 'defender') and e.minutos > 0 and p.gols = 0
union all
select e.match_id, e.athlete_id, 'match_result', 1, null,
  case when nosso.gols > deles.gols then 'win' when nosso.gols = deles.gols then 'draw' else 'loss' end, 0
from ficticio_elenco as e
join ficticio_placar as nosso on nosso.match_id = e.match_id and nosso.club_id = e.club_id
join ficticio_placar as deles on deles.match_id = e.match_id and deles.club_id = e.adversario
where e.papel = 'tecnico';

insert into public.match_events (event_key, revision, match_id, athlete_id, type,
  quantity, cause, outcome, minutes, is_synthetic)
select format('ficticio-%s-%s', l.match_id,
    row_number() over (partition by l.match_id order by l.type, l.athlete_id, l.ordem)),
  1, l.match_id, l.athlete_id, l.type, l.quantity, l.cause, l.outcome, l.minutes, true
from ficticio_lances as l;

update public.matches set status = 'finished'
where round_id = (select id from ficticio_rodada);

perform private.score_round((select id from ficticio_rodada), 'Apuração fictícia');

-- Abre o mercado da rodada seguinte, se houver, com os mesmos preços.
update public.rounds set market_status = 'closed'
where id = (select id from ficticio_rodada);

insert into public.athlete_round_prices (round_id, athlete_id, club_id, price, is_synthetic)
select n.id, p.athlete_id, p.club_id, p.price, true
from ficticio_rodada as f
join public.rounds as atual on atual.id = f.id
join public.rounds as n on n.season_id = atual.season_id and n.number = atual.number + 1
join public.athlete_round_prices as p on p.round_id = f.id
on conflict do nothing;

update public.rounds as n set market_status = 'open'
from ficticio_rodada as f
join public.rounds as atual on atual.id = f.id
where n.season_id = atual.season_id and n.number = atual.number + 1;

end;
$do$;
