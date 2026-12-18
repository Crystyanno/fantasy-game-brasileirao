import { beforeAll, describe, expect, it } from "vitest";
import { PLAYER_POSITIONS, type Position } from "@/domain/lineup/rules";
import { checkLineup, type LineupInput, type MarketAthlete } from "@/domain/lineup/validate";
import { createDatabase } from "./database";

type Context = Awaited<ReturnType<typeof createDatabase>>;
let db: Context["db"], as: Context["as"], createUser: Context["createUser"];
let ana: string, beto: string, semTime: string;
let openRound: number, closedRound: number;
const ids: Record<Position, number[]> = {
  goalkeeper: [], defender: [], midfielder: [], forward: [], coach: [],
};
const market = new Map<number, MarketAthlete>();

beforeAll(async () => {
  ({ db, as, createUser } = await createDatabase());
  await db.exec(`
    insert into seasons (name, starts_on, ends_on, is_synthetic)
      values ('Temporada de teste', '2027-01-27', '2027-12-01', true);
    insert into rounds (season_id, number, market_status) values (1, 1, 'open'), (1, 2, 'closed');
    insert into clubs (name, is_synthetic) values ('Clube de Teste', true);`);
  [openRound, closedRound] = [1, 2];
  for (const position of [...PLAYER_POSITIONS, "coach"] as const) {
    for (let i = 0; i < 6; i += 1) {
      const { rows } = await db.query<{ id: number }>(
        "insert into athletes (name, position, is_synthetic) values ($1, $2, true) returning id",
        [`Teste ${position} ${i}`, position],
      );
      ids[position].push(rows[0].id);
      market.set(rows[0].id, { id: rows[0].id, position, price: 500 });
    }
  }
  await db.exec(`
    insert into athlete_round_prices (round_id, athlete_id, club_id, price, is_synthetic)
    select r.id, a.id, 1, 500, true from rounds as r cross join athletes as a;`);

  ana = await createUser({ display_name: "Ana" });
  beto = await createUser({ display_name: "Beto" });
  semTime = await createUser({ display_name: "Sem Time" });
  await as(ana, "insert into teams (name) values ('Time da Ana')");
  await as(beto, "insert into teams (name) values ('Time do Beto')");
}, 60_000);

function valid(overrides: Partial<LineupInput> = {}): LineupInput {
  const starters = [
    ids.goalkeeper[0],
    ...ids.defender.slice(0, 4),
    ...ids.midfielder.slice(0, 3),
    ...ids.forward.slice(0, 3),
  ];
  return {
    formation: "4-3-3",
    starters,
    coach: ids.coach[0],
    reserves: [ids.goalkeeper[1], ids.defender[4], ids.midfielder[3], ids.forward[3]],
    captain: starters[10],
    ...overrides,
  };
}

const save = (user: string | null, input: LineupInput, round = openRound) =>
  as(user, "select save_lineup($1, $2, $3, $4, $5, $6)", [
    round, input.formation, input.starters, input.coach, input.reserves, input.captain,
  ]);

const setPrice = (athlete: number, price: number) =>
  db.query("update athlete_round_prices set price = $1 where athlete_id = $2", [price, athlete]);

describe("time", () => {
  it("cria um time por conta, com nome válido", async () => {
    expect((await as(ana, "select name from teams")).rows).toEqual([{ name: "Time da Ana" }]);
    await expect(as(ana, "insert into teams (name) values ('Outro')")).rejects.toThrow("teams_pkey");
    await expect(as(semTime, "insert into teams (name) values (' x ')")).rejects.toThrow("teams_name_valid");
  });

  it("não cria nem renomeia time de outra pessoa", async () => {
    await expect(
      as(semTime, "insert into teams (user_id, name) values ($1, 'Invasão')", [ana]),
    ).rejects.toThrow("permission denied");
    expect((await as(beto, "update teams set name = 'Invadido'")).affectedRows).toBe(1);
    expect((await as(ana, "select name from teams")).rows).toEqual([{ name: "Time da Ana" }]);
    await as(beto, "update teams set name = 'Time do Beto'");
  });
});

describe("gravação da escalação", () => {
  it("grava titulares, técnico e reservas, e regrava por cima", async () => {
    await save(ana, valid());
    const read = () =>
      as<{ role: string; total: number }>(
        ana, "select role, count(*)::int as total from lineup_players group by role order by role",
      );
    expect((await read()).rows).toEqual([
      { role: "coach", total: 1 }, { role: "reserve", total: 4 }, { role: "starter", total: 11 },
    ]);
    await save(ana, valid({ reserves: [] }));
    expect((await read()).rows).toEqual([{ role: "coach", total: 1 }, { role: "starter", total: 11 }]);
    const { rows } = await as(ana, "select formation, captain_id from lineups");
    expect(rows).toEqual([{ formation: "4-3-3", captain_id: valid().captain }]);
  });

  it("exige time e mercado aberto", async () => {
    await expect(save(semTime, valid())).rejects.toThrow("escalacao:sem_time");
    await expect(save(ana, valid(), closedRound)).rejects.toThrow("escalacao:mercado_fechado");
    await expect(save(ana, valid(), 999)).rejects.toThrow("escalacao:mercado_fechado");
  });

  it("visitante não grava escalação", async () => {
    await expect(save(null, valid())).rejects.toThrow("permission denied");
  });

  it("aceita custo igual ao orçamento e recusa um centésimo a mais", async () => {
    await setPrice(ids.coach[0], 10_000 - 11 * 500);
    await save(ana, valid());
    await setPrice(ids.coach[0], 10_000 - 11 * 500 + 1);
    await expect(save(ana, valid())).rejects.toThrow("escalacao:orcamento");
    await setPrice(ids.coach[0], 500);
  });

  it("recusa reserva mais caro que o titular mais barato da posição", async () => {
    await setPrice(ids.forward[3], 501);
    await expect(save(ana, valid())).rejects.toThrow("escalacao:reserva_cara");
    await setPrice(ids.forward[3], 500);
  });

  it("mantém a escalação anterior quando a nova é recusada", async () => {
    await save(ana, valid());
    await expect(save(ana, valid({ captain: null }))).rejects.toThrow("escalacao:capitao");
    const { rows } = await as(ana, "select count(*)::int as total from lineup_players");
    expect(rows).toEqual([{ total: 16 }]);
  });
});

describe("banco e código aplicam as mesmas regras", () => {
  // Os casos são funções: os atletas só existem depois do beforeAll.
  const cases: [string, () => Partial<LineupInput>][] = [
    ["válida", () => ({})],
    ["sem reservas", () => ({ reserves: [] })],
    ["formação fora da lista", () => ({ formation: "5-4-1" })],
    ["titulares de outra formação", () => ({ formation: "3-5-2" })],
    ["10 titulares", () => ({ starters: valid().starters.slice(0, 10), captain: valid().starters[0] })],
    ["técnico entre os titulares", () => ({ starters: [...valid().starters.slice(0, 10), ids.coach[1]], captain: valid().starters[0] })],
    ["sem técnico", () => ({ coach: null })],
    ["jogador como técnico", () => ({ coach: ids.forward[5] })],
    ["5 reservas", () => ({ reserves: [...valid().reserves, ids.forward[4]] })],
    ["reservas da mesma posição", () => ({ reserves: [ids.forward[3], ids.forward[4]] })],
    ["técnico como reserva", () => ({ reserves: [ids.coach[1]] })],
    ["atleta repetido", () => ({ reserves: [valid().starters[1]] })],
    ["atleta fora do mercado", () => ({ reserves: [999_999] })],
    ["sem capitão", () => ({ captain: null })],
    ["técnico como capitão", () => ({ captain: ids.coach[0] })],
    ["reserva como capitão", () => ({ captain: ids.forward[3] })],
  ];

  it.each(cases)("%s", async (_, overrides) => {
    const input = valid(overrides());
    expect(Object.values(input).flat()).not.toContain(undefined);
    const expected = checkLineup(input, market).errors;
    const result = save(ana, input);
    if (expected.length === 0) {
      await expect(result).resolves.toBeDefined();
    } else {
      // O banco para no primeiro problema; ele precisa ser um dos apontados.
      const error = await result.then(() => null, (e: Error) => e.message);
      const code = error?.match(/escalacao:(\w+)/)?.[1];
      expect(expected).toContain(code);
    }
  });
});

describe("isolamento", () => {
  it("ninguém vê o time nem a escalação de outra pessoa", async () => {
    await save(ana, valid());
    for (const table of ["teams", "lineups", "lineup_players"]) {
      expect((await as(beto, `select * from ${table} where user_id = $1`, [ana])).rows).toEqual([]);
    }
  });

  it.each([
    ["gravar escalação direto", "insert into lineups (user_id, round_id, formation, captain_id) select user_id, 1, '4-3-3', 1 from teams"],
    ["trocar o capitão direto", "update lineups set captain_id = 1"],
    ["apagar escalação", "delete from lineups"],
    ["incluir atleta direto", "insert into lineup_players (user_id, round_id, athlete_id, role) values (gen_random_uuid(), 1, 1, 'starter')"],
    ["apagar escalados", "delete from lineup_players"],
    ["apagar time", "delete from teams"],
    ["mudar preço", "update athlete_round_prices set price = 1"],
    ["abrir o mercado", "update rounds set market_status = 'open'"],
  ])("impede %s", async (_, sql) => {
    await expect(as(beto, sql)).rejects.toThrow("permission denied");
  });

  it("visitante não lê preços, times nem escalações", async () => {
    for (const table of ["athlete_round_prices", "teams", "lineups", "lineup_players"]) {
      await expect(as(null, `select * from ${table}`)).rejects.toThrow("permission denied");
    }
  });

  it("apaga time e escalações junto com a conta", async () => {
    const id = await createUser({ display_name: "Temporário" });
    await as(id, "insert into teams (name) values ('Time Temporário')");
    await save(id, valid());
    await db.query("delete from auth.users where id = $1", [id]);
    for (const table of ["teams", "lineups", "lineup_players"]) {
      expect((await db.query(`select 1 from ${table} where user_id = $1`, [id])).rows).toEqual([]);
    }
  });
});

describe("fechamento do mercado", () => {
  it("depois de fechar, a escalação salva fica e não muda mais", async () => {
    await save(beto, valid());
    await db.query("update rounds set market_status = 'closed' where id = $1", [openRound]);
    await expect(save(beto, valid({ reserves: [] }))).rejects.toThrow("escalacao:mercado_fechado");
    const { rows } = await as(beto, "select count(*)::int as total from lineup_players");
    expect(rows).toEqual([{ total: 16 }]);
    await db.query("update rounds set market_status = 'open' where id = $1", [openRound]);
  });
});
