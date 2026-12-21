-- DADOS FICTÍCIOS: tabela de jogos da temporada fictícia (Etapa 5). Não é
-- uma migração. Aplique depois de mercado.sql, pelo SQL Editor ou com psql.
--
-- Turno e returno: cada clube enfrenta os outros 19 duas vezes, um jogo por
-- rodada. O primeiro jogo da rodada 1 começa 30 minutos depois de aplicar
-- este arquivo, e cada rodada seguinte começa 7 dias depois da anterior.
-- O horário do primeiro jogo fecha o mercado da rodada. Para outro horário,
-- troque a linha marcada com "inicio".
--
-- Tudo fica num único comando: o SQL Editor do Supabase pode executar cada
-- comando numa transação separada.

do $$
declare
  inicio timestamptz := date_trunc('minute', now()) + interval '30 minutes'; -- inicio
begin
  if not exists (select 1 from public.seasons where name = 'Temporada fictícia 2027') then
    raise exception 'Aplique mercado.sql antes deste arquivo.';
  end if;
  if exists (
    select 1 from public.matches as m
    join public.rounds as r on r.id = m.round_id
    join public.seasons as s on s.id = r.season_id
    where s.name = 'Temporada fictícia 2027'
  ) then
    raise exception 'A tabela de jogos fictícia já foi aplicada.';
  end if;

  -- Método do círculo: o clube 20 fica parado e os outros 19 giram. Na
  -- posição i (0 a 9) de cada rodada, joga a vaga i contra a vaga 19 - i.
  insert into public.matches (round_id, home_club_id, away_club_id, kickoff_at)
  with turno as (
    select r as rodada, i,
      case when i = 0 then 20 else ((i + r) % 19) + 1 end as vaga_a,
      ((19 - i + r) % 19) + 1 as vaga_b
    from generate_series(0, 18) as r, generate_series(0, 9) as i
  ),
  mando as (
    select rodada, i,
      case when (rodada + i) % 2 = 0 then vaga_a else vaga_b end as casa,
      case when (rodada + i) % 2 = 0 then vaga_b else vaga_a end as fora
    from turno
  ),
  jogos as (
    select rodada + 1 as rodada, i, casa, fora from mando
    union all
    select rodada + 20, i, fora, casa from mando
  )
  select r.id, casa.id, fora.id,
    inicio + (j.rodada - 1) * interval '7 days' + j.i * interval '15 minutes'
  from jogos as j
  join public.seasons as s on s.name = 'Temporada fictícia 2027'
  join public.rounds as r on r.season_id = s.id and r.number = j.rodada
  join public.clubs as casa on casa.name = format('Clube Fictício %s', lpad(j.casa::text, 2, '0'))
  join public.clubs as fora on fora.name = format('Clube Fictício %s', lpad(j.fora::text, 2, '0'))
  order by j.rodada, j.i;
end;
$$;
