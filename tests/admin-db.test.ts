import { beforeAll, describe, expect, it } from "vitest";
import { createDatabase } from "./database";

type Context = Awaited<ReturnType<typeof createDatabase>>;
let db: Context["db"], as: Context["as"], createUser: Context["createUser"];
let admin: string, ana: string;

// Rodadas: 1 fechada e em correção; 2 aberta; 3 sem preços; 4 sem jogos; 5 a última.
const [R1, R2, R3, R4, R5] = [1, 2, 3, 4, 5];
const KEEPER = 1, DEFENDER = 2, COACH = 3, OUTSIDER = 7;
const matchOf: Record<number, number> = {};

/** Como administrador que já confirmou o segundo fator. */
const act = <T>(sql: string, params: unknown[] = []) => as<T>(admin, sql, params, "aal2");
const logs = async () =>
  (await db.query<Record<string, unknown>>("select * from private.admin_log order by id")).rows;
/** Simula a passagem do tempo com as travas desligadas só durante este passo. */
async function moveKickoffs(round: number, offset: string) {
  await db.exec("set session_replication_role = replica");
  try {
    await db.query("update matches set kickoff_at = now() + $2::interval where round_id = $1", [round, offset]);
  } finally {
    await db.exec("set session_replication_role = origin");
  }
}

const event = (o: Record<string, unknown> = {}) => {
  const e = {
    key: "manual-00000001", revision: 1, match: matchOf[R1], athlete: DEFENDER, type: "goal", status: "valid",
    quantity: 1, cause: null, outcome: null, minutes: null, reason: "Gol confirmado", ...o,
  };
  return act("select admin_save_event($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)", [
    e.key, e.revision, e.match, e.athlete, e.type, e.status, e.quantity, e.cause, e.outcome, e.minutes, e.reason,
  ]);
};

beforeAll(async () => {
  ({ db, as, createUser } = await createDatabase());
  await db.exec(`
    insert into seasons (name, starts_on, ends_on, is_synthetic)
      values ('Temporada de teste', '2027-01-27', '2027-12-01', true);
    insert into rounds (season_id, number) select 1, n from generate_series(1, 5) as n;
    insert into clubs (name, is_synthetic) select 'Clube ' || n, true from generate_series(1, 4) as n;
    insert into athletes (name, position, is_synthetic)
      select p || ' ' || c, p, true
      from generate_series(1, 4) as c, unnest(array['goalkeeper', 'defender', 'coach']) with ordinality as t (p, o)
      order by c, o;
    insert into athlete_round_prices (round_id, athlete_id, club_id, price, is_synthetic)
      select r, a.id, (a.id - 1) / 3 + 1, 500, true from athletes as a, unnest(array[1, 2, 5]) as r;
    insert into matches (round_id, home_club_id, away_club_id, kickoff_at)
      select r, 1, 2, now() + r * interval '7 days' from unnest(array[1, 2, 3, 5]) as r;`);
  for (const m of (await db.query<{ id: number; round_id: number }>("select id, round_id from matches")).rows) {
    matchOf[m.round_id] = m.id;
  }
  await moveKickoffs(R1, "-2 hours");
  admin = await createUser({ display_name: "Rita" });
  ana = await createUser({ display_name: "Ana" });
  await db.query("update auth.users set email = 'rita@exemplo.test' where id = $1", [admin]);
  await as(ana, "insert into teams (name) values ('Time da Ana')");
}, 60_000);

describe("papel de administrador", () => {
  it("só é concedido a uma conta que existe e já tem autenticador confirmado", async () => {
    await expect(db.query("select private.grant_admin('outra@exemplo.test')")).rejects.toThrow("admin:conta_inexistente");
    await db.query("insert into auth.mfa_factors (user_id, status) values ($1, 'unverified')", [admin]);
    await expect(db.query("select private.grant_admin('rita@exemplo.test')")).rejects.toThrow("admin:sem_autenticador");
    await db.query("update auth.mfa_factors set status = 'verified'");
    await db.query("select private.grant_admin(' Rita@exemplo.test ')");
    // Repetir não duplica nem gera outro registro.
    await db.query("select private.grant_admin('rita@exemplo.test')");
    expect(await logs()).toMatchObject([{ action: "admin_granted", subject_id: admin, actor_id: null }]);
  });

  it("informa a situação de cada conta", async () => {
    const status = async (user: string, aal: "aal1" | "aal2") =>
      (await as<{ s: string }>(user, "select admin_status() as s", [], aal)).rows[0].s;
    expect(await status(ana, "aal2")).toBe("none");
    expect(await status(admin, "aal1")).toBe("second_factor");
    expect(await status(admin, "aal2")).toBe("ok");
  });

  const calls: [string, string][] = [
    ["admin_set_market", "select admin_set_market(2, 'open', 'Tentativa')"],
    ["admin_copy_prices", "select admin_copy_prices(3, 'Tentativa')"],
    ["admin_set_kickoff", "select admin_set_kickoff(2, now() + interval '9 days', 'Tentativa')"],
    ["admin_set_match_status", "select admin_set_match_status(1, 'finished', 'Tentativa')"],
    ["admin_save_event", "select admin_save_event('manual-99999999', 1, 1, 2, 'goal', 'valid', 1, null, null, null, 'Tentativa')"],
    ["admin_set_minutes", "select admin_set_minutes(1, 2, 1, 90, 'Tentativa')"],
    ["admin_score_round", "select admin_score_round(1, 'Tentativa')"],
    ["admin_run_changes", "select * from admin_run_changes(1)"],
    ["admin_log_entries", "select * from admin_log_entries()"],
  ];
  it("a lista de ações testadas está completa", async () => {
    const { rows } = await db.query<{ proname: string }>(
      "select proname from pg_proc where pronamespace = 'public'::regnamespace and proname like 'admin%' and proname <> 'admin_status'",
    );
    expect(rows.map((r) => r.proname).sort()).toEqual(calls.map(([name]) => name).sort());
  });
  it.each(calls)("%s recusa visitante, conta comum e sessão sem segundo fator", async (_, sql) => {
    const before = await logs();
    await expect(as(null, sql)).rejects.toThrow("permission denied");
    await expect(as(ana, sql, [], "aal2")).rejects.toThrow("admin:sem_acesso");
    await expect(as(admin, sql, [], "aal1")).rejects.toThrow("admin:segundo_fator");
    expect(await logs()).toEqual(before);
  });

  it("ninguém chega pela API ao papel nem ao registro, nem o administrador", async () => {
    for (const sql of [
      "select * from private.admins",
      "insert into private.admins (user_id) values (auth.uid())",
      "select * from private.admin_log",
      "select private.grant_admin('rita@exemplo.test')",
      "select private.score_round(1, 'Direto')",
      "update public.rounds set market_status = 'open'",
      "insert into public.match_events (event_key) values ('x')",
    ]) {
      await expect(act(sql)).rejects.toThrow("permission denied");
    }
  });
});

describe("mercado e preços", () => {
  const market = (round: number, status: string, reason = "Rotina da rodada") =>
    act("select admin_set_market($1, $2, $3)", [round, status, reason]);

  it("abre um mercado por vez, só com jogos e preços, e antes do prazo", async () => {
    await expect(market(R1, "open")).rejects.toThrow("rodada:fechada");
    await expect(market(R3, "open")).rejects.toThrow("rodada:sem_precos");
    await expect(market(R4, "open")).rejects.toThrow("rodada:sem_jogos");
    await expect(market(99, "open")).rejects.toThrow("rodada:inexistente");
    await expect(market(R2, "aberto")).rejects.toThrow("admin:valor_invalido");
    await market(R2, "open");
    await expect(market(R5, "open")).rejects.toThrow("rodada:outra_aberta");
    await expect(market(R2, "open")).rejects.toThrow("admin:sem_mudanca");
    await market(R2, "closed");
    await market(R2, "open");
    expect((await logs()).at(-1)).toMatchObject({
      actor_id: admin, action: "market", round_id: R2, reason: "Rotina da rodada",
      before: { market_status: "closed" }, after: { market_status: "open" },
    });
  });

  it.each(["", "  ", "ab", "x".repeat(201), "duas\nlinhas", null])(
    "sem um motivo válido (%j), nada muda", async (reason) => {
      const before = await logs();
      await expect(act("select admin_set_market(2, 'closed', $1)", [reason])).rejects.toThrow("admin:motivo");
      expect((await db.query("select market_status from rounds where id = 2")).rows).toEqual([{ market_status: "open" }]);
      expect(await logs()).toEqual(before);
    },
  );

  it("copia os preços da rodada anterior uma única vez", async () => {
    await act("select admin_copy_prices(3, 'Preparar a rodada 3')");
    const prices = (round: number) =>
      db.query("select athlete_id, club_id, price, is_synthetic from athlete_round_prices where round_id = $1 order by 1", [round]);
    expect((await prices(R3)).rows).toEqual((await prices(R2)).rows);
    await expect(act("select admin_copy_prices(3, 'De novo')")).rejects.toThrow("rodada:ja_tem_precos");
    await expect(act("select admin_copy_prices(1, 'De novo')")).rejects.toThrow("rodada:ja_tem_precos");
    expect((await logs()).at(-1)).toMatchObject({ action: "prices_copied", after: { from_round_id: R2, athletes: 12 } });
  });
});

describe("jogos", () => {
  it("muda o horário só antes do fechamento e nunca para o passado", async () => {
    const kickoff = (match: number, at: string) =>
      act(`select admin_set_kickoff($1, ${at}, 'Mudança da tabela')`, [match]);
    await kickoff(matchOf[R3], "now() + interval '22 days'");
    expect((await logs()).at(-1)).toMatchObject({ action: "kickoff", match_id: matchOf[R3] });
    await expect(kickoff(matchOf[R3], "now() - interval '1 minute'")).rejects.toThrow("jogo:horario_passado");
    await expect(kickoff(matchOf[R3], "null")).rejects.toThrow("jogo:horario_passado");
    await expect(kickoff(matchOf[R3], "'infinity'")).rejects.toThrow("jogo:horario_passado");
    await expect(kickoff(matchOf[R1], "now() + interval '1 day'")).rejects.toThrow("rodada:fechada");
    await expect(kickoff(99, "now() + interval '1 day'")).rejects.toThrow("jogo:inexistente");
  });

  it("não encerra um jogo que ainda não começou, mas pode adiá-lo", async () => {
    const status = (match: number, value: string) =>
      act("select admin_set_match_status($1, $2, 'Situação do jogo')", [match, value]);
    await expect(status(matchOf[R3], "finished")).rejects.toThrow("jogo:nao_comecou");
    await expect(status(matchOf[R3], "live")).rejects.toThrow("jogo:nao_comecou");
    await expect(status(matchOf[R3], "encerrado")).rejects.toThrow("admin:valor_invalido");
    await status(matchOf[R3], "postponed");
    await status(matchOf[R3], "scheduled");
    await status(matchOf[R1], "live");
    expect((await logs()).at(-1)).toMatchObject({ before: { status: "scheduled" }, after: { status: "live" } });
  });
});

describe("lances, minutos e apuração", () => {
  it("cria, corrige e anula um lance em revisões, sem apagar as anteriores", async () => {
    await event();
    await expect(event()).rejects.toThrow("apuracao:revisao_fora_de_ordem");
    await expect(event({ revision: 2 })).rejects.toThrow("admin:sem_mudanca");
    await event({ revision: 2, quantity: 2, reason: "Foram dois gols" });
    await event({ revision: 3, quantity: 2, status: "cancelled", reason: "Anulados pela arbitragem" });
    expect((await db.query("select revision, quantity, status, is_synthetic from match_events order by revision")).rows).toEqual([
      { revision: 1, quantity: 1, status: "valid", is_synthetic: true },
      { revision: 2, quantity: 2, status: "valid", is_synthetic: true },
      { revision: 3, quantity: 2, status: "cancelled", is_synthetic: true },
    ]);
    expect((await logs()).at(-1)).toMatchObject({
      action: "event", athlete_id: DEFENDER, before: { status: "valid" },
      after: { status: "cancelled", revision: 3, event_key: "manual-00000001" },
    });
  });

  it.each([
    ["atleta de outro jogo", { athlete: OUTSIDER }, "apuracao:atleta_fora_do_jogo"],
    ["técnico com gol", { athlete: COACH }, "apuracao:lance_invalido"],
    ["jogador com resultado de técnico", { type: "match_result", outcome: "win" }, "apuracao:lance_invalido"],
    ["tipo desconhecido", { type: "bicicleta" }, "apuracao:lance_invalido"],
    ["tipo vazio", { type: null }, "apuracao:lance_invalido"],
    ["quantidade zero", { quantity: 0 }, "apuracao:lance_invalido"],
    ["vermelho sem causa", { type: "red_card" }, "apuracao:lance_invalido"],
    ["identificador de provedor", { key: "opta-12345678" }, "admin:valor_invalido"],
    ["jogo inexistente", { match: 99 }, "jogo:inexistente"],
    ["sem motivo", { reason: "" }, "admin:motivo"],
  ])("recusa lance: %s", async (_, change, message) => {
    const before = await logs();
    await expect(event({ key: "manual-00000002", ...change })).rejects.toThrow(message);
    expect((await db.query("select 1 from match_events where event_key <> 'manual-00000001'")).rows).toEqual([]);
    expect(await logs()).toEqual(before);
  });

  it("não lança nada em jogo que ainda não começou", async () => {
    await expect(event({ key: "manual-00000003", match: matchOf[R2] })).rejects.toThrow("jogo:nao_comecou");
  });

  it("grava minutos em revisões e recusa valores fora do limite", async () => {
    const minutes = (athlete: number, revision: number, value: number | null) =>
      act("select admin_set_minutes($1, $2, $3, $4, 'Súmula do jogo')", [matchOf[R1], athlete, revision, value]);
    await minutes(DEFENDER, 1, 90);
    await expect(minutes(DEFENDER, 1, 80)).rejects.toThrow("apuracao:revisao_fora_de_ordem");
    await expect(minutes(DEFENDER, 2, 90)).rejects.toThrow("admin:sem_mudanca");
    await expect(minutes(DEFENDER, 2, 131)).rejects.toThrow("admin:valor_invalido");
    await expect(minutes(DEFENDER, 2, null)).rejects.toThrow("admin:valor_invalido");
    await expect(minutes(COACH, 1, 90)).rejects.toThrow("admin:valor_invalido");
    await minutes(KEEPER, 1, 90);
    expect((await logs()).at(-1)).toMatchObject({ action: "minutes", before: null, after: { minutes: 90 } });
  });

  it("apura, reprocessa com motivo e mostra que times mudaram", async () => {
    const run = (reason = "Apuração da rodada") => act("select admin_score_round(1, $1)", [reason]);
    await expect(run()).rejects.toThrow("apuracao:jogos_pendentes");
    await expect(act("select admin_score_round(2, 'Cedo demais')")).rejects.toThrow("apuracao:rodada_aberta");
    await act("select admin_set_match_status(1, 'finished', 'Fim de jogo')");
    // A validação da escalação tem testes próprios; aqui basta uma linha com um jogador.
    await db.query("insert into lineups (user_id, round_id, formation, captain_id) values ($1, 1, '4-3-3', $2)", [ana, DEFENDER]);
    await db.query("insert into lineup_players (user_id, round_id, athlete_id, role) values ($1, 1, $2, 'starter')", [ana, DEFENDER]);
    await expect(run("")).rejects.toThrow("admin:motivo");
    await run();
    const changes = async () => (await act("select * from admin_run_changes(1)")).rows;
    expect(await changes()).toEqual([{ team_name: "Time da Ana", points_before: null, points_after: 0 }]);

    await event({ key: "manual-00000004", type: "assist", reason: "Passe confirmado" });
    await run("Assistência incluída");
    const [change] = (await changes()) as { points_before: number; points_after: number }[];
    expect(change.points_before).toBe(0);
    expect(change.points_after).toBeGreaterThan(0);

    const { rows } = await db.query<{ id: number; reason: string }>("select id, reason from scoring_runs order by id");
    expect(rows.map((r) => r.reason)).toEqual(["Apuração da rodada", "Assistência incluída"]);
    expect((await logs()).at(-1)).toMatchObject({
      action: "scoring", before: { run_id: rows[0].id }, after: { run_id: rows[1].id },
    });
    await run("Conferência sem mudança");
    expect(await changes()).toEqual([]);
  });

  it("depois do prazo de correções nem o administrador muda a rodada", async () => {
    await moveKickoffs(R2, "-1 minute");
    await expect(event({ key: "manual-00000005" })).rejects.toThrow("apuracao:prazo_encerrado");
    await expect(act("select admin_set_minutes(1, 2, 2, 10, 'Tarde demais')")).rejects.toThrow("apuracao:prazo_encerrado");
    await expect(act("select admin_set_match_status(1, 'postponed', 'Tarde demais')")).rejects.toThrow("apuracao:prazo_encerrado");
    await expect(act("select admin_score_round(1, 'Tarde demais')")).rejects.toThrow("apuracao:prazo_encerrado");
  });
});

describe("última rodada", () => {
  it("aceita correções até 7 dias depois do último jogo, e uma rodada nova não reabre o prazo", async () => {
    const last = matchOf[R5];
    await moveKickoffs(R5, "-6 days -23 hours");
    await act("select admin_set_minutes($1, 2, 1, 90, 'Dentro do prazo')", [last]);
    await moveKickoffs(R5, "-7 days -1 minute");
    await expect(act("select admin_set_minutes($1, 2, 2, 80, 'Fora do prazo')", [last])).rejects.toThrow("apuracao:prazo_encerrado");
    await expect(db.query("insert into rounds (season_id, number) values (1, 6)")).rejects.toThrow("rodada:fechada");
  });
});

describe("registro", () => {
  it("não pode ser alterado nem apagado, nem direto no banco", async () => {
    for (const sql of [
      "update private.admin_log set reason = 'Outro motivo'",
      "delete from private.admin_log",
      "truncate private.admin_log",
      "truncate private.admins",
      "update private.admins set granted_at = now()",
    ]) {
      await expect(db.query(sql)).rejects.toThrow("historico:imutavel");
    }
  });

  it("mostra quem fez, em páginas, do mais novo ao mais antigo", async () => {
    type Entry = { id: number; actor_name: string; action: string; reason: string };
    const page = async (before: number | null) =>
      (await act<Entry>("select * from admin_log_entries($1)", [before])).rows;
    const all = await page(null);
    expect(all[0]).toMatchObject({ actor_name: "Rita", reason: "Dentro do prazo", home_club: "Clube 1", athlete_name: "defender 1", round_number: 5 });
    expect(all.at(-1)).toMatchObject({ actor_name: "Painel do Supabase", action: "admin_granted" });
    expect(await page(all[2].id)).toEqual(all.slice(3));
  });

  it("sobrevive à exclusão da conta, que também retira o papel", async () => {
    const before = (await logs()).length;
    await db.query("delete from auth.users where id = $1", [admin]);
    const rows = await logs();
    expect(rows).toHaveLength(before + 1);
    expect(rows.at(-1)).toMatchObject({ action: "admin_revoked", subject_id: admin });
    await expect(act("select * from admin_log_entries()")).rejects.toThrow("admin:sem_acesso");
  });
});
