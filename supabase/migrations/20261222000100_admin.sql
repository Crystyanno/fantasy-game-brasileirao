-- Administração (Etapa 6): papel, segundo fator, ações com motivo e registro.
-- Decisão em docs/decisions/0009-administracao.md.
--
-- Cada ação é uma função que confere o papel e o segundo fator, faz a mudança
-- e grava o registro na mesma transação: se uma parte falhar, nada muda. As
-- travas da Etapa 5 continuam valendo para o administrador.

-- Quem administra. Fica fora da API: o papel só é dado ou retirado no painel
-- do Supabase.
create table private.admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  granted_at timestamptz not null default now()
);

-- Registro das ações. actor_id vazio: feito direto no painel do Supabase. Sem
-- chave estrangeira para a conta, para o registro sobreviver à exclusão dela.
create table private.admin_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  action text not null check (action in ('admin_granted', 'admin_revoked',
    'market', 'prices_copied', 'kickoff', 'match_status', 'event', 'minutes',
    'scoring')),
  subject_id uuid,
  round_id bigint references public.rounds (id),
  match_id bigint references public.matches (id),
  athlete_id bigint references public.athletes (id),
  reason text not null check (
    reason = btrim(reason) and char_length(reason) between 3 and 200
    and reason !~ '[[:cntrl:]]'
  ),
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index admin_log_round_idx on private.admin_log (round_id);
create index admin_log_match_idx on private.admin_log (match_id);
create index admin_log_athlete_idx on private.admin_log (athlete_id);

alter table private.admins enable row level security;
alter table private.admin_log enable row level security;
revoke all on private.admins, private.admin_log from public, anon, authenticated;

create trigger admin_log_immutable before update or delete on private.admin_log
  for each row execute function private.forbid_change();
create trigger admin_log_no_truncate before truncate on private.admin_log
  for each statement execute function private.forbid_change();

-- Dar e retirar o papel também deixa registro, venha de onde vier.
create function private.log_admin_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    insert into private.admin_log (action, subject_id, reason)
    values ('admin_granted', new.user_id, 'Papel concedido no painel');
  else
    insert into private.admin_log (action, subject_id, reason)
    values ('admin_revoked', old.user_id, 'Papel retirado ou conta excluída');
  end if;
  return coalesce(new, old);
end;
$$;
create trigger admins_log after insert or delete on private.admins
  for each row execute function private.log_admin_change();
create trigger admins_immutable before update on private.admins
  for each row execute function private.forbid_change();
create trigger admins_no_truncate before truncate on private.admins
  for each statement execute function private.forbid_change();

-- Para usar no SQL Editor. Exige o autenticador já cadastrado: sem isso, quem
-- descobrisse a senha poderia cadastrar o próprio autenticador.
create function private.grant_admin(p_email text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
begin
  select u.id into v_user from auth.users as u where lower(u.email) = lower(btrim(p_email));
  if v_user is null then
    raise exception 'admin:conta_inexistente';
  end if;
  if not exists (
    select 1 from auth.mfa_factors as f where f.user_id = v_user and f.status = 'verified'
  ) then
    raise exception 'admin:sem_autenticador';
  end if;
  insert into private.admins (user_id) values (v_user) on conflict do nothing;
  return 'Administrador confirmado';
end;
$$;

-- Situação da conta atual: 'none', 'second_factor' (falta o código do
-- autenticador nesta sessão) ou 'ok'.
create function public.admin_status() returns text
language sql stable security definer set search_path = '' as $$
  select case
    when not exists (select 1 from private.admins as a where a.user_id = (select auth.uid())) then 'none'
    when coalesce((select auth.jwt()) ->> 'aal', '') <> 'aal2' then 'second_factor'
    else 'ok'
  end
$$;

create function private.require_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  case public.admin_status()
    when 'ok' then return;
    when 'second_factor' then raise exception 'admin:segundo_fator';
    else raise exception 'admin:sem_acesso';
  end case;
end;
$$;

create function private.log_admin_action(
  p_action text, p_round_id bigint, p_match_id bigint, p_athlete_id bigint,
  p_reason text, p_before jsonb, p_after jsonb
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_reason text := btrim(coalesce(p_reason, ''));
begin
  if char_length(v_reason) not between 3 and 200 or v_reason ~ '[[:cntrl:]]' then
    raise exception 'admin:motivo';
  end if;
  if p_before is not distinct from p_after then
    raise exception 'admin:sem_mudanca';
  end if;
  insert into private.admin_log (actor_id, action, round_id, match_id, athlete_id, reason, before, after)
  values (auth.uid(), p_action, p_round_id, p_match_id, p_athlete_id, v_reason, p_before, p_after);
end;
$$;

-- Trava a rodada da partida e devolve a partida. Ações sobre a mesma rodada,
-- a apuração inclusive, acontecem uma de cada vez.
create function private.lock_match_round(p_match_id bigint) returns public.matches
language plpgsql security definer set search_path = '' as $$
declare
  v_match public.matches;
begin
  perform 1 from public.rounds as r
  where r.id = (select m.round_id from public.matches as m where m.id = p_match_id)
  for update;
  select * into v_match from public.matches as m where m.id = p_match_id;
  if not found then
    raise exception 'jogo:inexistente';
  end if;
  return v_match;
end;
$$;

-- Prazo de correções: até o mercado da rodada seguinte fechar. Na última
-- rodada da temporada, até 7 dias depois do horário do último jogo dela.
create or replace function private.corrections_until(p_round_id bigint) returns timestamptz
language sql stable security definer set search_path = '' as $$
  select case
    when n.id is not null then private.round_deadline(n.id)
    else (
      select max(m.kickoff_at) + interval '7 days'
      from public.matches as m where m.round_id = r.id
    )
  end
  from public.rounds as r
  left join public.rounds as n on n.season_id = r.season_id and n.number = r.number + 1
  where r.id = p_round_id
$$;

-- Uma rodada nova não pode reabrir o prazo de uma rodada já definitiva.
create function private.check_new_round() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if exists (
    select 1 from public.rounds as r
    where r.season_id = new.season_id and r.number = new.number - 1
      and private.round_is_final(r.id)
  ) then
    raise exception 'rodada:fechada';
  end if;
  return new;
end;
$$;
create trigger rounds_check_new before insert on public.rounds
  for each row execute function private.check_new_round();

-- Abre ou fecha o mercado. Só um mercado aberto por vez.
create function public.admin_set_market(p_round_id bigint, p_status text, p_reason text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_before text;
begin
  perform private.require_admin();
  if p_status is null or p_status not in ('open', 'closed') then
    raise exception 'admin:valor_invalido';
  end if;
  -- Trava todas as rodadas, em ordem, para dois mercados não abrirem juntos.
  perform 1 from public.rounds as r order by r.id for update;
  select r.market_status into v_before from public.rounds as r where r.id = p_round_id;
  if not found then
    raise exception 'rodada:inexistente';
  end if;
  if p_status = 'open' and v_before <> 'open' then
    if private.round_deadline(p_round_id) is null then
      raise exception 'rodada:sem_jogos';
    end if;
    if private.round_is_closed(p_round_id) then
      raise exception 'rodada:fechada';
    end if;
    if not exists (select 1 from public.athlete_round_prices as p where p.round_id = p_round_id) then
      raise exception 'rodada:sem_precos';
    end if;
    if exists (select 1 from public.rounds as r where r.market_status = 'open') then
      raise exception 'rodada:outra_aberta';
    end if;
  end if;
  perform private.log_admin_action('market', p_round_id, null, null, p_reason,
    jsonb_build_object('market_status', v_before), jsonb_build_object('market_status', p_status));
  update public.rounds set market_status = p_status where id = p_round_id;
end;
$$;

-- Copia preços e clubes da rodada anterior para uma rodada ainda sem preços.
create function public.admin_copy_prices(p_round_id bigint, p_reason text)
returns integer
language plpgsql security definer set search_path = '' as $$
declare
  v_round public.rounds;
  v_previous bigint;
  v_count integer;
begin
  perform private.require_admin();
  select * into v_round from public.rounds as r where r.id = p_round_id for update;
  if not found then
    raise exception 'rodada:inexistente';
  end if;
  if exists (select 1 from public.athlete_round_prices as p where p.round_id = p_round_id) then
    raise exception 'rodada:ja_tem_precos';
  end if;
  select r.id into v_previous from public.rounds as r
  where r.season_id = v_round.season_id and r.number = v_round.number - 1;
  insert into public.athlete_round_prices (round_id, athlete_id, club_id, price, is_synthetic)
  select p_round_id, p.athlete_id, p.club_id, p.price, p.is_synthetic
  from public.athlete_round_prices as p where p.round_id = v_previous;
  get diagnostics v_count = row_count;
  if v_count = 0 then
    raise exception 'rodada:sem_precos_anteriores';
  end if;
  perform private.log_admin_action('prices_copied', p_round_id, null, null, p_reason,
    null, jsonb_build_object('from_round_id', v_previous, 'athletes', v_count));
  return v_count;
end;
$$;

-- Muda o horário de um jogo de rodada ainda aberta. Um horário passado
-- fecharia o mercado na hora, sem volta, por isso é recusado.
create function public.admin_set_kickoff(p_match_id bigint, p_kickoff_at timestamptz, p_reason text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_match public.matches;
begin
  perform private.require_admin();
  v_match := private.lock_match_round(p_match_id);
  if private.round_is_closed(v_match.round_id) then
    raise exception 'rodada:fechada';
  end if;
  if p_kickoff_at is null or not isfinite(p_kickoff_at) or p_kickoff_at <= now() then
    raise exception 'jogo:horario_passado';
  end if;
  perform private.log_admin_action('kickoff', v_match.round_id, p_match_id, null, p_reason,
    jsonb_build_object('kickoff_at', v_match.kickoff_at),
    jsonb_build_object('kickoff_at', p_kickoff_at));
  update public.matches set kickoff_at = p_kickoff_at where id = p_match_id;
end;
$$;

create function public.admin_set_match_status(p_match_id bigint, p_status text, p_reason text)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_match public.matches;
begin
  perform private.require_admin();
  if p_status is null
     or p_status not in ('scheduled', 'live', 'finished', 'postponed', 'cancelled') then
    raise exception 'admin:valor_invalido';
  end if;
  v_match := private.lock_match_round(p_match_id);
  -- Uma rodada definitiva já apurada não muda mais. Se nunca foi apurada, a
  -- situação dos jogos ainda pode ser acertada para a primeira apuração.
  if private.round_is_final(v_match.round_id) and exists (
    select 1 from public.scoring_runs as s where s.round_id = v_match.round_id
  ) then
    raise exception 'apuracao:prazo_encerrado';
  end if;
  if p_status in ('live', 'finished') and coalesce(v_match.kickoff_at > now(), true) then
    raise exception 'jogo:nao_comecou';
  end if;
  perform private.log_admin_action('match_status', v_match.round_id, p_match_id, null, p_reason,
    jsonb_build_object('status', v_match.status), jsonb_build_object('status', p_status));
  update public.matches set status = p_status where id = p_match_id;
end;
$$;

-- O atleta precisa estar à venda na rodada por um dos clubes do jogo.
create function private.check_match_athlete(p_match public.matches, p_athlete_id bigint)
returns text
language plpgsql stable security definer set search_path = '' as $$
declare
  v_position text;
begin
  if coalesce(p_match.kickoff_at > now(), true) then
    raise exception 'jogo:nao_comecou';
  end if;
  select a.position into v_position
  from public.athlete_round_prices as p
  join public.athletes as a on a.id = p.athlete_id
  where p.round_id = p_match.round_id and p.athlete_id = p_athlete_id
    and p.club_id in (p_match.home_club_id, p_match.away_club_id);
  if not found then
    raise exception 'apuracao:atleta_fora_do_jogo';
  end if;
  return v_position;
end;
$$;

-- Grava uma revisão de um lance: 1 cria, as seguintes corrigem ou anulam. Quem
-- chama informa a revisão, então um envio repetido ou feito sobre uma versão
-- antiga é recusado.
create function public.admin_save_event(
  p_event_key text, p_revision integer, p_match_id bigint, p_athlete_id bigint,
  p_type text, p_status text, p_quantity integer, p_cause text, p_outcome text,
  p_minutes integer, p_reason text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_match public.matches;
  v_position text;
  v_synthetic boolean;
  v_before jsonb;
  v_after jsonb;
begin
  perform private.require_admin();
  v_match := private.lock_match_round(p_match_id);
  v_position := private.check_match_athlete(v_match, p_athlete_id);
  if (v_position = 'coach') is distinct from (p_type = 'match_result') then
    raise exception 'apuracao:lance_invalido';
  end if;
  -- Lances criados aqui têm prefixo próprio, para não se confundirem com os
  -- identificadores de um provedor de dados.
  if p_revision = 1 and coalesce(p_event_key, '') !~ '^manual-[a-z0-9-]{8,60}$' then
    raise exception 'admin:valor_invalido';
  end if;
  select s.is_synthetic into v_synthetic
  from public.rounds as r join public.seasons as s on s.id = r.season_id
  where r.id = v_match.round_id;

  select to_jsonb(e) - array['event_key', 'revision', 'match_id', 'is_synthetic', 'recorded_at']
    into v_before
  from public.match_events as e
  where e.event_key = p_event_key order by e.revision desc limit 1;

  begin
    insert into public.match_events as e (event_key, revision, match_id, athlete_id, type,
      status, quantity, cause, outcome, minutes, is_synthetic)
    values (p_event_key, p_revision, p_match_id, p_athlete_id, p_type,
      p_status, p_quantity, p_cause, p_outcome, p_minutes, v_synthetic)
    returning to_jsonb(e) - array['event_key', 'revision', 'match_id', 'is_synthetic', 'recorded_at']
      into v_after;
  exception when check_violation or not_null_violation then
    raise exception 'apuracao:lance_invalido';
  end;
  -- Comparado antes de juntar a identificação: repetir os mesmos dados não é correção.
  if v_before = v_after then
    raise exception 'admin:sem_mudanca';
  end if;
  perform private.log_admin_action('event', v_match.round_id, p_match_id, p_athlete_id, p_reason,
    v_before, v_after || jsonb_build_object('event_key', p_event_key, 'revision', p_revision));
end;
$$;

-- Minutos em campo, também em revisões. Zero: não entrou em campo.
create function public.admin_set_minutes(
  p_match_id bigint, p_athlete_id bigint, p_revision integer, p_minutes integer, p_reason text
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_match public.matches;
  v_synthetic boolean;
  v_before integer;
begin
  perform private.require_admin();
  v_match := private.lock_match_round(p_match_id);
  if private.check_match_athlete(v_match, p_athlete_id) = 'coach'
     or p_minutes is null or p_minutes not between 0 and 130 then
    raise exception 'admin:valor_invalido';
  end if;
  select s.is_synthetic into v_synthetic
  from public.rounds as r join public.seasons as s on s.id = r.season_id
  where r.id = v_match.round_id;
  select a.minutes into v_before from public.match_appearances as a
  where a.match_id = p_match_id and a.athlete_id = p_athlete_id
  order by a.revision desc limit 1;

  insert into public.match_appearances (match_id, athlete_id, revision, minutes, is_synthetic)
  values (p_match_id, p_athlete_id, p_revision, p_minutes, v_synthetic);
  perform private.log_admin_action('minutes', v_match.round_id, p_match_id, p_athlete_id, p_reason,
    case when v_before is not null then jsonb_build_object('minutes', v_before) end,
    jsonb_build_object('minutes', p_minutes));
end;
$$;

-- Apura ou apura de novo. O motivo fica visível para os participantes, junto
-- da apuração.
create function public.admin_score_round(p_round_id bigint, p_reason text)
returns bigint
language plpgsql security definer set search_path = '' as $$
declare
  v_previous bigint;
  v_run bigint;
begin
  perform private.require_admin();
  perform 1 from public.rounds as r where r.id = p_round_id for update;
  if char_length(btrim(coalesce(p_reason, ''))) not between 3 and 200 then
    raise exception 'admin:motivo';
  end if;
  select c.run_id into v_previous from private.current_runs as c where c.round_id = p_round_id;
  v_run := private.score_round(p_round_id, btrim(p_reason));
  perform private.log_admin_action('scoring', p_round_id, null, null, p_reason,
    case when v_previous is not null then jsonb_build_object('run_id', v_previous) end,
    jsonb_build_object('run_id', v_run));
  return v_run;
end;
$$;

-- Times cujo total mudou entre as duas últimas apurações da rodada. Só nome do
-- time e pontos, como nos rankings.
create function public.admin_run_changes(p_round_id bigint)
returns table (team_name text, points_before integer, points_after integer)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_runs bigint[];
begin
  perform private.require_admin();
  select array_agg(x.id order by x.id desc) into v_runs
  from (
    select s.id from public.scoring_runs as s
    where s.round_id = p_round_id order by s.id desc limit 2
  ) as x;
  return query
  select tm.name, b.total, a.total
  from public.team_round_scores as a
  join public.teams as tm on tm.user_id = a.user_id
  left join public.team_round_scores as b on b.run_id = v_runs[2] and b.user_id = a.user_id
  where a.run_id = v_runs[1] and b.total is distinct from a.total
  order by tm.name;
end;
$$;

-- Registro das ações, do mais novo ao mais antigo, em páginas.
create function public.admin_log_entries(p_before_id bigint default null)
returns table (
  id bigint, created_at timestamptz, actor_name text, action text,
  round_number smallint, home_club text, away_club text, athlete_name text,
  reason text, before jsonb, after jsonb
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return query
  select l.id, l.created_at,
    case when l.actor_id is null then 'Painel do Supabase'
      else coalesce(p.display_name, 'Conta excluída') end,
    l.action, r.number, h.name, w.name, a.name, l.reason, l.before, l.after
  from private.admin_log as l
  left join public.profiles as p on p.id = l.actor_id
  left join public.rounds as r on r.id = l.round_id
  left join public.matches as m on m.id = l.match_id
  left join public.clubs as h on h.id = m.home_club_id
  left join public.clubs as w on w.id = m.away_club_id
  left join public.athletes as a on a.id = l.athlete_id
  where p_before_id is null or l.id < p_before_id
  order by l.id desc
  limit 50;
end;
$$;

do $$
declare
  f regprocedure;
begin
  for f in
    select p.oid::regprocedure from pg_proc as p
    where p.pronamespace = 'public'::regnamespace and p.proname like 'admin\_%'
  loop
    execute format('revoke all on function %s from public, anon', f);
    execute format('grant execute on function %s to authenticated', f);
  end loop;
end;
$$;

revoke all on function private.log_admin_change(), private.grant_admin(text),
  private.require_admin(), private.lock_match_round(bigint),
  private.log_admin_action(text, bigint, bigint, bigint, text, jsonb, jsonb),
  private.check_new_round(), private.check_match_athlete(public.matches, bigint)
  from public;
