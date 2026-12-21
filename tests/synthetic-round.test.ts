import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { RULESET_V1 } from "@/domain/scoring/regulamento";
import { scoreAthletes } from "@/domain/scoring/score";
import type { MatchEvent } from "@/domain/scoring/types";
import { createDatabase } from "./database";

type Context = Awaited<ReturnType<typeof createDatabase>>;
const file = (name: string) => readFileSync(`supabase/dados-ficticios/${name}.sql`, "utf8");
const [MARKET, MATCHES, RESULT] = [file("mercado"), file("jogos"), file("resultado")];

/** O primeiro jogo da próxima rodada começa: as travas ficam desligadas só aqui. */
async function kickOff(db: Context["db"], round: number) {
  await db.exec("set session_replication_role = replica");
  try {
    await db.query(
      `update matches set kickoff_at = kickoff_at - (
         select min(kickoff_at) from matches m join rounds r on r.id = m.round_id where r.number = $1
       ) + now() - interval '1 minute'`,
      [round],
    );
  } finally {
    await db.exec("set session_replication_role = origin");
  }
}

async function prepare() {
  const context = await createDatabase();
  await context.db.exec(MARKET);
  await context.db.exec(MATCHES);
  return context;
}

let db: Context["db"], as: Context["as"], createUser: Context["createUser"];
let user: string;

beforeAll(async () => {
  ({ db, as, createUser } = await prepare());
  user = await createUser({ display_name: "Pessoa" });
  await as(user, "insert into teams (name) values ('Time Fictício')");
}, 120_000);

/** Aplica um arquivo que deve ser recusado e desfaz a transação que ele deixou aberta. */
async function refuse(target: Context["db"], sql: string, message: string) {
  await expect(target.exec(sql)).rejects.toThrow(message);
  await target.exec("rollback");
}

const one = async <T>(sql: string, params: unknown[] = []) => (await db.query<T>(sql, params)).rows[0];

describe("tabela de jogos fictícia", () => {
  it("tem 10 jogos por rodada e cada clube joga uma vez por rodada", async () => {
    expect(await one("select count(*)::int as n from matches")).toEqual({ n: 380 });
    expect(
      await one(`select count(*)::int as n from (
        select r.number, c.id from rounds r cross join clubs c
        where (select count(*) from matches m where m.round_id = r.id and c.id in (m.home_club_id, m.away_club_id)) <> 1
      ) as x`),
    ).toEqual({ n: 0 });
  });

  it("cada clube enfrenta cada outro duas vezes, uma em casa e outra fora", async () => {
    expect(
      await one(`select count(*)::int as n, count(distinct (home_club_id, away_club_id))::int as pares,
        bool_and(home_club_id <> away_club_id) as diferentes from matches`),
    ).toEqual({ n: 380, pares: 380, diferentes: true });
  });

  it("começa daqui a pouco e uma rodada por semana", async () => {
    const rows = (await db.query<{ number: number; dias: number }>(
      `select r.number, round(extract(epoch from min(m.kickoff_at) - (select min(kickoff_at) from matches)) / 86400)::int as dias
       from matches m join rounds r on r.id = m.round_id group by r.number order by r.number`,
    )).rows;
    expect(rows.map((r) => r.dias)).toEqual(rows.map((r) => (r.number - 1) * 7));
    expect(await one("select (min(kickoff_at) - now()) between interval '29 minutes' and interval '31 minutes' as ok from matches")).toEqual({ ok: true });
  });

  it("não aplica duas vezes", async () => {
    await refuse(db, MATCHES, "já foi aplicada");
  });
});

describe("resultado fictício", () => {
  it("antes do primeiro jogo não há o que apurar, e a escalação é aceita", async () => {
    await refuse(db, RESULT, "Nenhuma rodada para apurar");
    const pick = async (position: string, total: number) =>
      (await db.query<{ id: number }>(
        "select a.id from athletes a join athlete_round_prices p on p.athlete_id = a.id and p.round_id = 1 where position = $1 order by price, a.id limit $2",
        [position, total],
      )).rows.map((r) => r.id);
    const starters = [...(await pick("goalkeeper", 1)), ...(await pick("defender", 4)), ...(await pick("midfielder", 3)), ...(await pick("forward", 3))];
    await as(user, "select save_lineup(1, '4-3-3', $1, $2, $3, $4)", [
      starters, (await pick("coach", 1))[0], [], starters[10],
    ]);
  });

  it("depois do primeiro jogo, apura a rodada 1 e abre a rodada 2", async () => {
    await kickOff(db, 1);
    await db.exec(RESULT);
    expect(await one("select count(*)::int as n from matches where status = 'finished'")).toEqual({ n: 10 });
    expect(await one("select count(*)::int as n from scoring_runs")).toEqual({ n: 1 });
    expect((await db.query("select number, market_status from rounds where number <= 3 order by number")).rows).toEqual([
      { number: 1, market_status: "closed" },
      { number: 2, market_status: "open" },
      { number: 3, market_status: "closed" },
    ]);
    expect(await one("select count(*)::int as n from athlete_round_prices where round_id = 2")).toEqual({ n: 500 });
    expect(await one("select count(*)::int as n from team_round_scores")).toEqual({ n: 1 });
  });

  it("cada clube escala 11 titulares e 3 reservas que entram", async () => {
    const rows = (await db.query<{ jogaram: number; minutos: number }>(
      `select count(*)::int as jogaram, sum(a.minutes)::int as minutos
       from match_appearances a join athlete_round_prices p on p.athlete_id = a.athlete_id and p.round_id = 1
       group by a.match_id, p.club_id`,
    )).rows;
    expect(rows).toHaveLength(20);
    expect(rows.every((r) => r.jogaram === 14 && r.minutos === 990)).toBe(true);
  });

  it("os lances combinam com o placar", async () => {
    const { rows } = await db.query<{ ok: boolean }>(`
      with gols as (
        select m.id, p.club_id,
          (select count(*) from match_events e join athlete_round_prices q on q.athlete_id = e.athlete_id and q.round_id = 1
           where e.match_id = m.id and q.club_id = p.club_id and e.type = 'goal')::int as feitos
        from matches m join athlete_round_prices p on p.round_id = 1 and p.club_id in (m.home_club_id, m.away_club_id)
        where m.round_id = 1 group by m.id, p.club_id
      )
      select bool_and(
        -- gols sofridos do goleiro = gols do adversário
        coalesce((select sum(e.quantity) from match_events e join athlete_round_prices q on q.athlete_id = e.athlete_id and q.round_id = 1
          where e.match_id = g.id and q.club_id = g.club_id and e.type = 'goal_conceded'), 0) = o.feitos
        -- jogo sem sofrer gol só quando o adversário não marcou
        and (o.feitos = 0) = exists (select 1 from match_events e join athlete_round_prices q on q.athlete_id = e.athlete_id and q.round_id = 1
          where e.match_id = g.id and q.club_id = g.club_id and e.type = 'clean_sheet')
        -- resultado do técnico
        and (select e.outcome from match_events e join athlete_round_prices q on q.athlete_id = e.athlete_id and q.round_id = 1
          where e.match_id = g.id and q.club_id = g.club_id and e.type = 'match_result')
          = case when g.feitos > o.feitos then 'win' when g.feitos = o.feitos then 'draw' else 'loss' end
      ) as ok
      from gols g join gols o on o.id = g.id and o.club_id <> g.club_id`);
    expect(rows[0].ok).toBe(true);
  });

  it("só quem jogou tem lances, e o técnico só tem o resultado", async () => {
    expect(
      await one(`select count(*)::int as n from match_events e join athletes a on a.id = e.athlete_id
        where (a.position = 'coach') <> (e.type = 'match_result')
           or (a.position <> 'coach' and not exists (select 1 from match_appearances x
             where x.athlete_id = e.athlete_id and x.match_id = e.match_id and x.minutes > 0))`),
    ).toEqual({ n: 0 });
    expect(await one("select count(*)::int as n from match_events where not is_synthetic")).toEqual({ n: 0 });
  });

  it("a apuração confere com o motor do jogo", async () => {
    const { rows: events } = await db.query<{
      event_key: string; match_id: number; athlete_id: number; type: string; quantity: number;
      cause: string | null; outcome: string | null; minutes: number | null;
    }>("select * from match_events");
    const { rows: athletes } = await db.query<{ id: number; position: string }>(
      "select a.id, a.position from athletes a join athlete_round_prices p on p.athlete_id = a.id and p.round_id = 1",
    );
    const scores = scoreAthletes(
      athletes.map((a) => ({ id: String(a.id), position: a.position as never })),
      events.map((e) => ({
        id: e.event_key, revision: 1, status: "valid", matchId: String(e.match_id), athleteId: String(e.athlete_id),
        quantity: e.quantity, type: e.type,
        ...(e.cause && { cause: e.cause }), ...(e.outcome && { outcome: e.outcome }),
        ...(e.minutes !== null && { minutes: e.minutes }),
      })) as MatchEvent[],
      RULESET_V1,
    );
    const { rows } = await db.query<{ athlete_id: number; points: number }>("select athlete_id, points from athlete_round_scores");
    const expected = new Map(scores.map((s) => [Number(s.athleteId), s.total]));
    expect(rows.filter((r) => r.points !== (expected.get(r.athlete_id) ?? 0))).toEqual([]);
    // A rodada tem de tudo um pouco: pontos positivos, negativos e cartões.
    expect(await one("select min(points) < 0 and max(points) > 1000 as ok from athlete_round_scores")).toEqual({ ok: true });
  });

  it("o mesmo banco gera sempre o mesmo resultado", async () => {
    const other = await prepare();
    await kickOff(other.db, 1);
    await other.db.exec(RESULT);
    const fingerprint = async (target: Context["db"]) =>
      (await target.query<{ h: string }>(
        `select md5(string_agg(concat_ws(',', e.event_key, e.athlete_id, e.type, e.quantity, e.cause, e.outcome, e.minutes), ';' order by e.event_key)) as h
         from match_events e`,
      )).rows[0].h;
    expect(await fingerprint(other.db)).toBe(await fingerprint(db));
  }, 120_000);

  it("apura a rodada seguinte quando chega a hora dela", async () => {
    await refuse(db, RESULT, "Nenhuma rodada para apurar");
    await kickOff(db, 2);
    await db.exec(RESULT);
    expect((await db.query("select r.number from scoring_runs s join rounds r on r.id = s.round_id order by r.number")).rows).toEqual([
      { number: 1 }, { number: 2 },
    ]);
    expect(await one("select market_status from rounds where number = 3")).toEqual({ market_status: "open" });
  });
});
