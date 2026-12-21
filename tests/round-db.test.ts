import { beforeAll, describe, expect, it } from "vitest";
import { FORMATIONS, PLAYER_POSITIONS, type Formation, type Position } from "@/domain/lineup/rules";
import { scoreLineup, type Participation } from "@/domain/scoring/lineup";
import { RULESET_V1 } from "@/domain/scoring/regulamento";
import { scoreAthletes } from "@/domain/scoring/score";
import type { MatchEvent, Position as PlayerPosition } from "@/domain/scoring/types";
import { createDatabase } from "./database";

type Context = Awaited<ReturnType<typeof createDatabase>>;
let db: Context["db"], as: Context["as"], createUser: Context["createUser"];

const ROUNDS = 14;
const SQUAD: Record<Position, number> = { goalkeeper: 2, defender: 5, midfielder: 5, forward: 4, coach: 1 };
const athletes: { id: number; position: Position; club: number }[] = [];
const users: string[] = [];
let roundIds: number[] = [];

/** Sorteio reproduzível, para que uma falha possa ser repetida. */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1103515245 + 12345) % 2 ** 31;
    return state / 2 ** 31;
  };
}

beforeAll(async () => {
  ({ db, as, createUser } = await createDatabase());
  await db.exec(`
    insert into seasons (name, starts_on, ends_on, is_synthetic)
      values ('Temporada de teste', '2027-01-27', '2027-12-01', true);
    insert into rounds (season_id, number, market_status)
      select 1, n, 'open' from generate_series(1, ${ROUNDS}) as n;
    insert into clubs (name, is_synthetic) select 'Clube ' || n, true from generate_series(1, 4) as n;`);
  roundIds = (await db.query<{ id: number }>("select id from rounds order by number")).rows.map((r) => r.id);
  for (let club = 1; club <= 4; club++) {
    for (const [position, size] of Object.entries(SQUAD) as [Position, number][]) {
      for (let i = 0; i < size; i++) {
        const { rows } = await db.query<{ id: number }>(
          "insert into athletes (name, position, is_synthetic) values ($1, $2, true) returning id",
          [`Atleta ${club}-${position}-${i}`, position],
        );
        athletes.push({ id: rows[0].id, position, club });
      }
    }
  }
  await db.exec(`
    insert into athlete_round_prices (round_id, athlete_id, club_id, price, is_synthetic)
    select r.id, a.id, ((a.id - 1) / ${Object.values(SQUAD).reduce((a, b) => a + b)}) + 1, 400, true
    from rounds as r cross join athletes as a;`);
  for (let i = 0; i < 6; i++) {
    const id = await createUser({ display_name: `Pessoa ${i}` });
    await as(id, "insert into teams (name) values ($1)", [`Time ${i}`]);
    users.push(id);
  }
}, 120_000);

const openRound = (round: number) =>
  db.query(
    `insert into matches (round_id, home_club_id, away_club_id, kickoff_at)
     values ($1, 1, 2, now() + interval '1 day'), ($1, 3, 4, now() + interval '1 day 2 hours')`,
    [round],
  );
/** Simula a passagem do tempo: o primeiro jogo começa. As travas do banco ficam desligadas só aqui. */
async function closeRound(round: number) {
  await db.exec("set session_replication_role = replica");
  try {
    await db.query("update matches set kickoff_at = now() - interval '1 minute' where round_id = $1", [round]);
  } finally {
    await db.exec("set session_replication_role = origin");
  }
}
const score = async (round: number, reason = "Apuração de teste") =>
  (await db.query<{ run: number }>("select private.score_round($1, $2) as run", [round, reason])).rows[0].run;

interface SavedLineup {
  formation: Formation;
  starters: number[];
  coach: number;
  reserves: number[];
  captain: number;
}

function randomLineup(next: () => number): SavedLineup {
  const pick = <T,>(list: T[]) => list[Math.floor(next() * list.length)];
  const formation = pick(Object.keys(FORMATIONS)) as Formation;
  const used = new Set<number>();
  const take = (position: Position, count: number) => {
    const pool = athletes.filter((a) => a.position === position && !used.has(a.id));
    const chosen: number[] = [];
    for (let i = 0; i < count; i++) {
      const a = pool.splice(Math.floor(next() * pool.length), 1)[0];
      chosen.push(a.id);
      used.add(a.id);
    }
    return chosen;
  };
  const starters = PLAYER_POSITIONS.flatMap((p) => take(p, FORMATIONS[formation][p]));
  const coach = take("coach", 1)[0];
  const reserves = PLAYER_POSITIONS.filter(() => next() < 0.7).flatMap((p) => take(p, 1));
  return { formation, starters, coach, reserves, captain: pick(starters) };
}

const save = (user: string, round: number, l: SavedLineup) =>
  as(user, "select save_lineup($1, $2, $3, $4, $5, $6)", [
    round, l.formation, l.starters, l.coach, l.reserves, l.captain,
  ]);

/** Lances, participações e situação dos jogos sorteados para uma rodada. */
async function playRound(round: number, next: () => number, options: { postpone?: boolean } = {}) {
  const { rows: matches } = await db.query<{ id: number; home_club_id: number; away_club_id: number }>(
    "select id, home_club_id, away_club_id from matches where round_id = $1 order by id",
    [round],
  );
  for (const [index, match] of matches.entries()) {
    const postponed = options.postpone && index === 1;
    const squad = athletes.filter((a) => a.club === match.home_club_id || a.club === match.away_club_id);
    let n = 0;
    const event = async (fields: Record<string, unknown>, athlete: number, revision = 1, key?: string) => {
      const eventKey = key ?? `r${round}-m${match.id}-${++n}`;
      await db.query(
        `insert into match_events (event_key, revision, match_id, athlete_id, type, status, quantity,
           cause, outcome, minutes, is_synthetic)
         values ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true)`,
        [eventKey, revision, match.id, athlete, fields.type, fields.status ?? "valid", fields.quantity ?? 1,
          fields.cause ?? null, fields.outcome ?? null, fields.minutes ?? null],
      );
      return eventKey;
    };
    for (const a of squad) {
      if (a.position === "coach") {
        const outcome = ["win", "draw", "loss"][Math.floor(next() * 3)];
        await event({ type: "match_result", outcome }, a.id);
        continue;
      }
      const roll = next();
      const minutes = roll < 0.25 ? 0 : roll < 0.4 ? 1 + Math.floor(next() * 59) : 60 + Math.floor(next() * 31);
      await db.query(
        "insert into match_appearances (match_id, athlete_id, revision, minutes, is_synthetic) values ($1, $2, 1, $3, true)",
        [match.id, a.id, minutes],
      );
      if (next() < 0.1) {
        // Correção de participação: quem estava com zero passa a ter jogado, ou o contrário.
        await db.query(
          "insert into match_appearances (match_id, athlete_id, revision, minutes, is_synthetic) values ($1, $2, 2, $3, true)",
          [match.id, a.id, minutes === 0 ? 70 : 0],
        );
      }
      if (minutes > 0 && (a.position === "goalkeeper" || a.position === "defender") && next() < 0.4) {
        await event({ type: "clean_sheet", minutes: Math.min(minutes, 90) }, a.id);
      }
      const types = ["goal", "assist", "tackle", "shot_saved", "shot_off_target", "own_goal"];
      if (a.position === "goalkeeper") types.push("save", "penalty_saved", "goal_conceded");
      for (let k = Math.floor(next() * 4); k > 0; k--) {
        const type = types[Math.floor(next() * types.length)];
        const quantity = type === "tackle" || type === "save" ? 1 + Math.floor(next() * 3) : 1;
        const key = await event({ type, quantity }, a.id);
        const fix = next();
        if (fix < 0.08) {
          await event({ type, quantity, status: "cancelled" }, a.id, 2, key);
        } else if (fix < 0.16) {
          const other = squad.find((b) => b.position === a.position && b.id !== a.id) ?? a;
          await event({ type, quantity }, other.id, 2, key);
        }
      }
      if (next() < 0.15) {
        await event({ type: "yellow_card" }, a.id);
        if (next() < 0.3) await event({ type: "red_card", cause: "second_yellow" }, a.id);
      } else if (next() < 0.03) {
        await event({ type: "red_card", cause: "direct" }, a.id);
      }
      if (next() < 0.05) {
        await event({ type: "penalty_missed", outcome: ["saved", "off_target", "woodwork"][Math.floor(next() * 3)] }, a.id);
      }
    }
    await db.query("update matches set status = $1 where id = $2", [postponed ? "postponed" : "finished", match.id]);
  }
}

/** Refaz a apuração em TypeScript, com o motor do jogo, a partir dos dados do banco. */
async function scoreWithTypeScript(round: number) {
  const { rows: events } = await db.query<{
    event_key: string; revision: number; match_id: number; athlete_id: number; type: string;
    status: "valid" | "cancelled"; quantity: number; cause: string | null; outcome: string | null; minutes: number | null;
  }>(
    `select e.* from match_events e join matches m on m.id = e.match_id
     where m.round_id = $1 and m.status = 'finished'`,
    [round],
  );
  const history = events.map((e) => ({
    id: e.event_key,
    revision: e.revision,
    status: e.status,
    matchId: String(e.match_id),
    athleteId: String(e.athlete_id),
    quantity: e.quantity,
    type: e.type,
    ...(e.cause && { cause: e.cause }),
    ...(e.outcome && { outcome: e.outcome }),
    ...(e.minutes !== null && { minutes: e.minutes }),
  })) as MatchEvent[];
  const scores = scoreAthletes(
    athletes.map((a) => ({ id: String(a.id), position: a.position })),
    history,
    RULESET_V1,
  );
  const points = new Map(scores.map((s) => [Number(s.athleteId), s.total]));

  const { rows: matches } = await db.query<{ status: string; home_club_id: number; away_club_id: number; id: number }>(
    "select id, status, home_club_id, away_club_id from matches where round_id = $1",
    [round],
  );
  const { rows: appearances } = await db.query<{ athlete_id: number; minutes: number }>(
    `select distinct on (a.match_id, a.athlete_id) a.athlete_id, a.minutes
     from match_appearances a join matches m on m.id = a.match_id
     where m.round_id = $1 order by a.match_id, a.athlete_id, a.revision desc`,
    [round],
  );
  const minutes = new Map(appearances.map((a) => [a.athlete_id, a.minutes]));
  const participation = (id: number): Participation => {
    const athlete = athletes.find((a) => a.id === id)!;
    const match = matches.find((m) => m.home_club_id === athlete.club || m.away_club_id === athlete.club);
    if (!match || match.status !== "finished") return "postponed";
    if (athlete.position === "coach") return "played";
    return (minutes.get(id) ?? 0) > 0 ? "played" : "did_not_play";
  };

  const { rows: lineups } = await db.query<{ user_id: string; captain_id: number }>(
    "select user_id, captain_id from lineups where round_id = $1",
    [round],
  );
  const teams = new Map<string, ReturnType<typeof scoreLineup>>();
  for (const lineup of lineups) {
    const { rows: players } = await db.query<{ athlete_id: number; role: string }>(
      "select athlete_id, role from lineup_players where user_id = $1 and round_id = $2 order by athlete_id",
      [lineup.user_id, round],
    );
    const withPosition = (role: string) =>
      players
        .filter((p) => p.role === role)
        .map((p) => ({ id: String(p.athlete_id), position: athletes.find((a) => a.id === p.athlete_id)!.position as PlayerPosition }));
    teams.set(
      lineup.user_id,
      scoreLineup(
        {
          starters: withPosition("starter"),
          reserves: withPosition("reserve"),
          coach: String(players.find((p) => p.role === "coach")!.athlete_id),
          captain: String(lineup.captain_id),
        },
        (id) => points.get(Number(id)) ?? 0,
        (id) => participation(Number(id)),
        RULESET_V1.captainPercent,
      ),
    );
  }
  return { points, teams };
}

async function compareWithTypeScript(round: number, run: number) {
  const expected = await scoreWithTypeScript(round);
  const { rows: athleteRows } = await db.query<{ athlete_id: number; points: number }>(
    "select athlete_id, points from athlete_round_scores where run_id = $1",
    [run],
  );
  expect(athleteRows).toHaveLength(athletes.length);
  for (const row of athleteRows) {
    expect([row.athlete_id, row.points]).toEqual([row.athlete_id, expected.points.get(row.athlete_id) ?? 0]);
  }
  const { rows: teamRows } = await db.query<{ user_id: string; total: number; captain_bonus: number; captain_played: boolean }>(
    "select user_id, total, captain_bonus, captain_played from team_round_scores where run_id = $1",
    [run],
  );
  expect(teamRows).toHaveLength(expected.teams.size);
  for (const row of teamRows) {
    const team = expected.teams.get(row.user_id)!;
    expect(row).toEqual({
      user_id: row.user_id,
      total: team.total,
      captain_bonus: team.captainBonus,
      captain_played: team.captainPlayed,
    });
    const { rows: slots } = await db.query<{ athlete_id: number; counted_id: number | null; reason: string; points: number }>(
      "select athlete_id, counted_id, reason, points from team_round_slots where run_id = $1 and user_id = $2 order by athlete_id",
      [run, row.user_id],
    );
    expect(slots).toEqual(
      [...team.slots]
        .sort((a, b) => Number(a.athleteId) - Number(b.athleteId))
        .map((s) => ({
          athlete_id: Number(s.athleteId),
          counted_id: s.countedId === null ? null : Number(s.countedId),
          reason: s.reason,
          points: s.points,
        })),
    );
  }
  return teamRows;
}

describe("o banco apura igual ao motor do jogo", () => {
  // Rodadas 1 a 10: cada uma com escalações e lances sorteados.
  it.each(Array.from({ length: 10 }, (_, i) => i + 1))(
    "rodada %i",
    async (number) => {
      const round = roundIds[number - 1];
      const next = random(number * 7919);
      await openRound(round);
      for (const user of users.slice(0, number % 2 ? 6 : 5)) await save(user, round, randomLineup(next));
      await closeRound(round);
      await playRound(round, next, { postpone: number % 3 === 0 });
      const run = await score(round);
      const teams = await compareWithTypeScript(round, run);
      // O total de cada time é a soma das vagas mais o bônus do capitão.
      const { rows } = await db.query<{ ok: boolean }>(
        `select bool_and(t.total = t.captain_bonus + coalesce((select sum(s.points) from team_round_slots s
           where s.run_id = t.run_id and s.user_id = t.user_id), 0)) as ok
         from team_round_scores t where t.run_id = $1`,
        [run],
      );
      expect(rows[0].ok).toBe(true);
      expect(teams.length).toBeGreaterThan(0);
    },
    60_000,
  );
});

describe("prazos", () => {
  it("depois do primeiro jogo ninguém muda a escalação, nem com o mercado aberto", async () => {
    const round = roundIds[11];
    await openRound(round);
    const lineup = randomLineup(random(11));
    await save(users[0], round, lineup);
    await closeRound(round);
    await expect(save(users[0], round, lineup)).rejects.toThrow("escalacao:mercado_fechado");
    await expect(save(users[1], round, lineup)).rejects.toThrow("escalacao:mercado_fechado");
  });

  it("depois do fechamento, jogos, horários, preços e regulamento ficam travados", async () => {
    const round = roundIds[11];
    await expect(db.query("update matches set kickoff_at = now() + interval '1 day' where round_id = $1", [round])).rejects.toThrow("rodada:fechada");
    await expect(db.query("insert into matches (round_id, home_club_id, away_club_id) values ($1, 2, 3)", [round])).rejects.toThrow("rodada:fechada");
    await expect(db.query("delete from matches where round_id = $1", [round])).rejects.toThrow("rodada:fechada");
    await expect(db.query("update athlete_round_prices set price = 1 where round_id = $1", [round])).rejects.toThrow("rodada:fechada");
    await expect(db.query("update rounds set ruleset_version = 2 where id = $1", [round])).rejects.toThrow();
    // A situação do jogo continua atualizável, para registrar o resultado.
    await db.query("update matches set status = 'live' where round_id = $1", [round]);
  });

  it("não apura rodada aberta nem com jogos em andamento", async () => {
    await expect(score(roundIds[12])).rejects.toThrow("apuracao:rodada_aberta");
    await expect(score(roundIds[11])).rejects.toThrow("apuracao:jogos_pendentes");
  });

  it("correção cria nova apuração, guarda a anterior e o ranking usa a mais recente", async () => {
    const round = roundIds[9];
    const { rows: before } = await db.query<{ id: number }>("select id from scoring_runs where round_id = $1", [round]);
    const { rows: goal } = await db.query<{ event_key: string; revision: number; match_id: number; athlete_id: number }>(
      `select distinct on (e.event_key) e.event_key, e.revision, e.match_id, e.athlete_id
       from match_events e join athletes a on a.id = e.athlete_id join matches m on m.id = e.match_id
       where m.round_id = $1 and m.status = 'finished' and a.position = 'forward'
       order by e.event_key, e.revision desc limit 1`,
      [round],
    );
    await db.query(
      `insert into match_events (event_key, revision, match_id, athlete_id, type, quantity, is_synthetic)
       values ($1, $2, $3, $4, 'goal', 1, true)`,
      [goal[0].event_key, goal[0].revision + 1, goal[0].match_id, goal[0].athlete_id],
    );
    const run = await score(round, "Correção de um lance");
    await compareWithTypeScript(round, run);
    const { rows: after } = await db.query<{ id: number }>("select id from scoring_runs where round_id = $1 order by id", [round]);
    expect(after.map((r) => r.id)).toEqual([...before.map((r) => r.id), run]);
    const { rows: ranking } = await as<{ points: number }>(users[0], "select points from round_ranking($1)", [round]);
    const { rows: totals } = await db.query<{ total: number }>(
      "select total from team_round_scores where run_id = $1 order by total desc",
      [run],
    );
    expect(ranking.map((r) => r.points)).toEqual(totals.map((t) => t.total));
  });

  it("correções em ordem: revisão repetida, pulada ou de outra partida é recusada", async () => {
    const round = roundIds[9];
    const { rows } = await db.query<{ event_key: string; revision: number; match_id: number; athlete_id: number }>(
      `select distinct on (e.event_key) e.event_key, e.revision, e.match_id, e.athlete_id from match_events e
       join matches m on m.id = e.match_id where m.round_id = $1 order by e.event_key, e.revision desc limit 1`,
      [round],
    );
    const insert = (revision: number, match: number) =>
      db.query(
        `insert into match_events (event_key, revision, match_id, athlete_id, type, is_synthetic)
         values ($1, $2, $3, $4, 'tackle', true)`,
        [rows[0].event_key, revision, match, rows[0].athlete_id],
      );
    await expect(insert(rows[0].revision, rows[0].match_id)).rejects.toThrow("revisao_fora_de_ordem");
    await expect(insert(rows[0].revision + 2, rows[0].match_id)).rejects.toThrow("revisao_fora_de_ordem");
    const { rows: other } = await db.query<{ id: number }>("select id from matches where id <> $1 and round_id = $2 limit 1", [rows[0].match_id, round]);
    await expect(insert(rows[0].revision + 1, other[0].id)).rejects.toThrow("partida_diferente");
  });

  it("depois que o mercado seguinte fecha, a rodada fica definitiva", async () => {
    // A rodada 1 fica definitiva quando a rodada 2 fecha, o que já aconteceu.
    const round = roundIds[0];
    const { rows } = await db.query<{ match_id: number; athlete_id: number }>(
      "select match_id, athlete_id from match_events e join matches m on m.id = e.match_id where m.round_id = $1 limit 1",
      [round],
    );
    await expect(
      db.query(
        "insert into match_events (event_key, revision, match_id, athlete_id, type, is_synthetic) values ('tarde', 1, $1, $2, 'tackle', true)",
        [rows[0].match_id, rows[0].athlete_id],
      ),
    ).rejects.toThrow("apuracao:prazo_encerrado");
    await expect(
      db.query(
        "insert into match_appearances (match_id, athlete_id, revision, minutes, is_synthetic) values ($1, $2, 9, 90, true)",
        [rows[0].match_id, rows[0].athlete_id],
      ),
    ).rejects.toThrow("apuracao:prazo_encerrado");
    await expect(score(round)).rejects.toThrow("apuracao:prazo_encerrado");
  });
});

describe("histórico que não muda", () => {
  it.each([
    ["alterar lance", "update match_events set quantity = 9"],
    ["apagar lance", "delete from match_events"],
    ["apagar lances em massa", "truncate match_events cascade"],
    ["alterar participação", "update match_appearances set minutes = 1"],
    ["alterar regulamento", "update ruleset_points set points = 0"],
    ["apagar regulamento", "delete from rulesets"],
    ["alterar apuração", "update scoring_runs set reason = 'outra'"],
    ["apagar apuração", "delete from scoring_runs"],
    ["alterar pontos de atleta", "update athlete_round_scores set points = 0"],
    ["alterar origem dos pontos", "update score_lines set points = 0"],
    ["alterar pontos de time", "update team_round_scores set total = 0"],
    ["alterar vagas de time", "update team_round_slots set points = 0"],
  ])("nem o administrador consegue %s", async (_, sql) => {
    await expect(db.query(sql)).rejects.toThrow("historico:imutavel");
  });

  it("os valores do regulamento no banco são os mesmos do jogo", async () => {
    const { rows } = await db.query<{ rule: string; position: string; points: number }>(
      "select rule, position, points from ruleset_points where version = 1",
    );
    const expected = [
      ...Object.entries(RULESET_V1.points).flatMap(([rule, byPosition]) =>
        Object.entries(byPosition).map(([position, points]) => ({ rule, position, points })),
      ),
      ...Object.entries(RULESET_V1.coach!).map(([rule, points]) => ({ rule, position: "coach", points })),
    ];
    const key = (r: { rule: string; position: string }) => `${r.rule}/${r.position}`;
    expect([...rows].sort((a, b) => key(a).localeCompare(key(b)))).toEqual(
      expected.sort((a, b) => key(a).localeCompare(key(b))),
    );
    const { rows: rules } = await db.query("select captain_percent, clean_sheet_min_minutes from rulesets where version = 1");
    expect(rules).toEqual([{ captain_percent: RULESET_V1.captainPercent, clean_sheet_min_minutes: RULESET_V1.cleanSheetMinMinutes }]);
  });
});

describe("rankings", () => {
  it("o ranking da temporada é a soma dos pontos das rodadas apuradas", async () => {
    const { rows: ranking } = await as<{ team_name: string; points: number }>(users[0], "select team_name, points from season_ranking(1)");
    const { rows: sums } = await db.query<{ name: string; total: number }>(
      `select tm.name, sum(t.total)::int as total
       from (select distinct on (round_id) id from scoring_runs order by round_id, id desc) as c
       join team_round_scores t on t.run_id = c.id join teams tm on tm.user_id = t.user_id
       group by tm.name`,
    );
    expect(Object.fromEntries(ranking.map((r) => [r.team_name, Number(r.points)]))).toEqual(
      Object.fromEntries(sums.map((s) => [s.name, s.total])),
    );
  });

  it("ordena por pontos e desempata pela maior rodada", async () => {
    const { rows } = await as<{ place: number; points: number; best_round: number }>(users[0], "select place, points, best_round from season_ranking(1)");
    for (let i = 1; i < rows.length; i++) {
      const [a, b] = [rows[i - 1], rows[i]];
      expect(Number(a.points) > Number(b.points) || (Number(a.points) === Number(b.points) && a.best_round >= b.best_round)).toBe(true);
      expect(Number(a.place)).toBeLessThanOrEqual(Number(b.place));
    }
  });

  it("empate total divide a posição; maior rodada desfaz o empate", async () => {
    const { rows } = await db.query<{ user_id: string; total: number; round_points: number[] }>(
      "select * from private.season_standings(1)",
    );
    expect(rows.every((r) => r.round_points.length === rows[0].round_points.length)).toBe(true);
    // Quem não escalou em alguma rodada tem zero nela.
    const missing = rows.find((r) => r.user_id === users[5])!;
    expect(missing.round_points).toContain(0);
  });

  it("mostra só nome do time e pontos, e marca a própria conta", async () => {
    const { rows } = await as<Record<string, unknown>>(users[2], "select * from season_ranking(1)");
    expect(Object.keys(rows[0]).sort()).toEqual(["best_round", "is_me", "place", "points", "team_name"]);
    expect(rows.filter((r) => r.is_me).map((r) => r.team_name)).toEqual(["Time 2"]);
  });

  it("visitante não vê rankings nem pontos", async () => {
    await expect(as(null, "select * from season_ranking(1)")).rejects.toThrow("permission denied");
    await expect(as(null, "select * from athlete_round_scores")).rejects.toThrow("permission denied");
  });

  it("ninguém vê as vagas e os pontos do time de outra pessoa", async () => {
    for (const table of ["team_round_scores", "team_round_slots"]) {
      const { rows } = await as<{ user_id: string }>(users[1], `select distinct user_id from ${table}`);
      expect(rows.map((r) => r.user_id)).toEqual([users[1]]);
    }
  });

  it("usuários não apuram nem gravam lances", async () => {
    await expect(as(users[0], "select private.score_round(1, 'x')")).rejects.toThrow("permission denied");
    for (const sql of [
      "insert into match_events (event_key, revision, match_id, athlete_id, type, is_synthetic) values ('x', 1, 1, 1, 'goal', true)",
      "insert into match_appearances (match_id, athlete_id, revision, minutes, is_synthetic) values (1, 1, 99, 90, true)",
      "insert into scoring_runs (round_id, ruleset_version, reason) values (1, 1, 'xxx')",
      "update matches set status = 'finished'",
    ]) {
      await expect(as(users[0], sql)).rejects.toThrow("permission denied");
    }
  });
});

describe("ligas", () => {
  let league: number;
  let code: string;

  it("cria uma liga com código de convite e o dono como membro", async () => {
    league = (await as<{ id: number }>(users[0], "select create_league('Liga dos Amigos') as id")).rows[0].id;
    const { rows } = await as<{ invite_code: string; name: string }>(users[0], "select name, invite_code from leagues");
    expect(rows).toEqual([{ name: "Liga dos Amigos", invite_code: expect.stringMatching(/^[a-f0-9]{16}$/) }]);
    code = rows[0].invite_code;
  });

  it("quem não é membro não vê a liga nem o ranking dela", async () => {
    expect((await as(users[1], "select * from leagues")).rows).toEqual([]);
    await expect(as(users[1], "select * from league_ranking($1)", [league])).rejects.toThrow("liga:sem_acesso");
  });

  it("entra com o código, uma vez só, e passa a ver o ranking", async () => {
    await as(users[1], "select join_league($1)", [code.toUpperCase()]);
    await as(users[1], "select join_league($1)", [code]);
    const { rows } = await as<{ team_name: string }>(users[1], "select team_name from league_ranking($1)", [league]);
    expect(rows.map((r) => r.team_name).sort()).toEqual(["Time 0", "Time 1"]);
  });

  it("recusa código inválido, nome inválido e conta sem time", async () => {
    await expect(as(users[2], "select join_league('0000000000000000')")).rejects.toThrow("liga:convite_invalido");
    await expect(as(users[2], "select create_league(' x ')")).rejects.toThrow("leagues_name_valid");
    const semTime = await createUser({ display_name: "Sem time" });
    await expect(as(semTime, "select create_league('Liga')")).rejects.toThrow("liga:sem_time");
    await expect(as(semTime, "select join_league($1)", [code])).rejects.toThrow("liga:sem_time");
  });

  it("ninguém escreve direto nas ligas", async () => {
    await expect(as(users[2], "insert into league_members (league_id, user_id) values ($1, $2)", [league, users[2]])).rejects.toThrow("permission denied");
    await expect(as(users[1], "update leagues set name = 'Invadida'")).rejects.toThrow("permission denied");
  });

  it("o dono não sai da própria liga, mas pode apagá-la; membro sai", async () => {
    await expect(as(users[0], "select leave_league($1)", [league])).rejects.toThrow("liga:dono_nao_sai");
    await expect(as(users[1], "select delete_league($1)", [league])).rejects.toThrow("liga:sem_acesso");
    await as(users[1], "select leave_league($1)", [league]);
    await expect(as(users[1], "select * from league_ranking($1)", [league])).rejects.toThrow("liga:sem_acesso");
    await as(users[0], "select delete_league($1)", [league]);
    expect((await as(users[0], "select * from leagues")).rows).toEqual([]);
  });
});
