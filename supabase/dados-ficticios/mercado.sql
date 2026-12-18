-- DADOS FICTÍCIOS para testar o mercado (Etapa 4). Não é uma migração.
--
-- Clubes, atletas, técnicos e preços são inventados e marcados com
-- is_synthetic = true. Nenhum nome corresponde a pessoa ou clube real.
-- Aplique uma vez, pelo SQL Editor do Supabase ou com psql, depois das
-- migrações. Para recomeçar, apague a temporada fictícia: o resto vai junto,
-- menos clubes e atletas, que precisam ser apagados à parte.

begin;

do $$
begin
  if exists (select 1 from public.seasons where name = 'Temporada fictícia 2027') then
    raise exception 'Os dados fictícios já foram aplicados.';
  end if;
end;
$$;

insert into public.seasons (name, starts_on, ends_on, is_synthetic)
values ('Temporada fictícia 2027', '2027-01-27', '2027-12-01', true);

-- 38 rodadas; só a primeira começa com o mercado aberto.
insert into public.rounds (season_id, number, market_status)
select s.id, n, case when n = 1 then 'open' else 'closed' end
from public.seasons as s, generate_series(1, 38) as n
where s.name = 'Temporada fictícia 2027';

-- 20 clubes: Clube Fictício 01 a 20.
insert into public.clubs (name, is_synthetic)
select format('Clube Fictício %s', lpad(n::text, 2, '0')), true
from generate_series(1, 20) as n;

-- Por clube: 3 goleiros, 8 defensores, 8 meias, 5 atacantes e 1 técnico.
create temporary table ficticios_elenco (position text, label text, total int, min_price int, max_price int)
on commit drop;
insert into ficticios_elenco values
  ('goalkeeper', 'Goleiro', 3, 300, 1200),
  ('defender', 'Defensor', 8, 300, 1400),
  ('midfielder', 'Meia', 8, 400, 2000),
  ('forward', 'Atacante', 5, 500, 2200),
  ('coach', 'Técnico', 1, 300, 1500);

create temporary table ficticios_atletas on commit drop as
select
  c.id as club_id,
  c.number as club_number,
  e.position,
  e.min_price,
  e.max_price,
  n,
  format('%s Fictício %s.%s', e.label, lpad(c.number::text, 2, '0'), n) as name
from (
  select id, substring(name from '\d+$')::int as number
  from public.clubs
  where name ~ '^Clube Fictício \d{2}$'
) as c
cross join ficticios_elenco as e
cross join lateral generate_series(1, e.total) as n;

alter table ficticios_atletas add column athlete_id bigint;

with criados as (
  insert into public.athletes (name, position, is_synthetic)
  select name, position, true from ficticios_atletas order by club_number, position, n
  returning id, name
)
update ficticios_atletas as f set athlete_id = criados.id
from criados where criados.name = f.name;

insert into public.athlete_club_periods (athlete_id, club_id, period)
select athlete_id, club_id, daterange('2027-01-01', null)
from ficticios_atletas;

-- Preços da rodada 1, previsíveis (sem sorteio) e em múltiplos de 10
-- centésimos: o mesmo arquivo gera sempre os mesmos preços.
insert into public.athlete_round_prices (round_id, athlete_id, club_id, price, is_synthetic)
select
  r.id,
  f.athlete_id,
  f.club_id,
  f.min_price + ((f.club_number * 37 + f.n * 53 + length(f.position) * 11) % ((f.max_price - f.min_price) / 10 + 1)) * 10,
  true
from ficticios_atletas as f
join public.rounds as r on r.number = 1
join public.seasons as s on s.id = r.season_id and s.name = 'Temporada fictícia 2027';

commit;
