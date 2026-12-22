import { beforeAll, describe, expect, it } from "vitest";
import { createDatabase } from "./database";

type Context = Awaited<ReturnType<typeof createDatabase>>;
let db: Context["db"], as: Context["as"], createUser: Context["createUser"];
let ana: string, beto: string;

const TABLES = [
  "profiles", "legal_documents", "legal_acceptances", "seasons", "clubs",
  "athletes", "athlete_club_periods", "rounds", "matches",
  "athlete_round_prices", "teams", "lineups", "lineup_players",
  "rulesets", "ruleset_points", "match_events", "match_appearances",
  "scoring_runs", "athlete_round_scores", "score_lines", "team_round_scores",
  "team_round_slots", "leagues", "league_members",
];
const currentIds = async () =>
  (await db.query<{ id: number }>("select id from current_legal_documents order by id")).rows.map((r) => r.id);

beforeAll(async () => {
  ({ db, as, createUser } = await createDatabase());
  ana = await createUser({ display_name: "Ana", accepted_document_ids: await currentIds() });
  beto = await createUser({ display_name: "Beto" });
}, 60_000);

describe("estrutura", () => {
  it("tem exatamente as tabelas esperadas, todas com permissão por linha", async () => {
    const { rows } = await db.query<{ relname: string; relrowsecurity: boolean }>(
      "select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'",
    );
    expect(rows.map((r) => r.relname).sort()).toEqual([...TABLES].sort());
    expect(rows.every((r) => r.relrowsecurity)).toBe(true);
  });

  it("concede somente as permissões previstas", async () => {
    const { rows } = await db.query<{ grant: string }>(`
      select distinct grantee || ' ' || privilege_type || ' ' || table_name as grant
      from information_schema.column_privileges
      where table_schema = 'public' and grantee in ('anon', 'authenticated')
      union
      select grantee || ' ' || privilege_type || ' ' || table_name
      from information_schema.table_privileges
      where table_schema = 'public' and grantee in ('anon', 'authenticated')`);
    const readable = [...TABLES, "current_legal_documents"].map((t) => `authenticated SELECT ${t}`);
    expect(rows.map((r) => r.grant).sort()).toEqual(
      [
        ...readable,
        "anon SELECT legal_documents",
        "anon SELECT current_legal_documents",
        "authenticated UPDATE profiles",
        "authenticated INSERT legal_acceptances",
        "authenticated INSERT teams",
        "authenticated UPDATE teams",
      ].sort(),
    );
  });

  it("não deixa usuários acessarem funções internas", async () => {
    await expect(as(ana, "select private.handle_new_user()")).rejects.toThrow("permission denied");
  });

  it("só expõe as funções previstas, e só para quem tem conta", async () => {
    const { rows } = await db.query<{ routine: string; grantee: string }>(`
      select routine_name as routine, grantee from information_schema.routine_privileges
      where routine_schema = 'public' and grantee in ('anon', 'authenticated', 'PUBLIC')`);
    expect(rows.map((r) => `${r.grantee} ${r.routine}`).sort()).toEqual(
      [
        "save_lineup", "round_deadlines", "round_ranking", "season_ranking",
        "league_ranking", "create_league", "join_league", "leave_league",
        "delete_league",
        // Cada uma confere o papel e o segundo fator: tests/admin-db.test.ts.
        "admin_status", "admin_set_market", "admin_copy_prices", "admin_set_kickoff",
        "admin_set_match_status", "admin_save_event", "admin_set_minutes",
        "admin_score_round", "admin_run_changes", "admin_log_entries",
      ].map((name) => `authenticated ${name}`).sort(),
    );
  });
});

describe("criação da conta", () => {
  it("cria o perfil e registra os documentos aceitos", async () => {
    const { rows } = await as(ana, "select display_name from profiles");
    expect(rows).toEqual([{ display_name: "Ana" }]);
    expect((await as(ana, "select * from legal_acceptances")).rows).toHaveLength(2);
  });

  it.each([
    ["ausente", {}],
    ["curto", { display_name: " a " }],
    ["longo", { display_name: "x".repeat(41) }],
    ["com quebra de linha", { display_name: "a\nb" }],
  ])("usa nome neutro quando o informado é %s", async (_, metadata) => {
    const id = await createUser(metadata);
    expect((await as(id, "select display_name from profiles")).rows).toEqual([
      { display_name: "Participante" },
    ]);
  });

  it.each([
    ["inexistente", [999]],
    ["fora de lista", "todos"],
    ["nulo", null],
  ])("ignora aceite %s sem impedir o cadastro", async (_, ids) => {
    const id = await createUser({ accepted_document_ids: ids });
    expect((await as(id, "select * from legal_acceptances")).rows).toEqual([]);
  });

  it("apaga perfil e aceites junto com a conta", async () => {
    const id = await createUser({ accepted_document_ids: await currentIds() });
    await db.query("delete from auth.users where id = $1", [id]);
    for (const [table, column] of [["profiles", "id"], ["legal_acceptances", "user_id"]]) {
      const { rows } = await db.query(`select 1 from ${table} where ${column} = $1`, [id]);
      expect(rows).toEqual([]);
    }
  });
});

describe("isolamento entre usuários", () => {
  it("não mostra perfil nem aceites de outra pessoa", async () => {
    expect((await as(beto, "select * from profiles where id = $1", [ana])).rows).toEqual([]);
    expect((await as(beto, "select * from legal_acceptances where user_id = $1", [ana])).rows).toEqual([]);
    expect((await as(beto, "select display_name from profiles")).rows).toEqual([{ display_name: "Beto" }]);
  });

  it("não altera o perfil de outra pessoa", async () => {
    const { affectedRows } = await as(beto, "update profiles set display_name = 'Invadido' where id = $1", [ana]);
    expect(affectedRows).toBe(0);
    // Sem filtro, só a regra de alteração protege os outros perfis.
    expect((await as(beto, "update profiles set display_name = 'Beto'")).affectedRows).toBe(1);
    expect((await as(ana, "select display_name from profiles")).rows).toEqual([{ display_name: "Ana" }]);
  });

  it.each([
    ["trocar o dono do perfil", "update profiles set id = gen_random_uuid()"],
    ["alterar a data de criação", "update profiles set created_at = now()"],
    ["apagar o perfil", "delete from profiles"],
    ["criar perfil", "insert into profiles (id, display_name) values (gen_random_uuid(), 'Novo')"],
    ["aceitar em nome de outro", "insert into legal_acceptances (user_id, document_id) select gen_random_uuid(), 1"],
    ["escolher a data do aceite", "insert into legal_acceptances (document_id, accepted_at) values (1, now())"],
    ["apagar aceite", "delete from legal_acceptances"],
    ["publicar documento", "insert into legal_documents (kind, version) values ('terms', 'x')"],
    ["alterar atleta", "update athletes set name = 'x'"],
    ["ler e-mails", "select email from auth.users"],
  ])("impede %s", async (_, sql) => {
    await expect(as(beto, sql)).rejects.toThrow("permission denied");
  });

  it("visitante só lê documentos legais", async () => {
    expect((await as(null, "select * from current_legal_documents")).rows).toHaveLength(2);
    for (const table of TABLES.filter((t) => t !== "legal_documents")) {
      await expect(as(null, `select * from ${table}`)).rejects.toThrow("permission denied");
    }
  });
});

describe("perfil", () => {
  it("aceita nome válido, atualiza a data e recusa nome inválido", async () => {
    const id = await createUser({ display_name: "Caio" });
    await db.query("alter table profiles disable trigger profiles_set_updated_at");
    await db.query("update profiles set updated_at = '2020-01-01' where id = $1", [id]);
    await db.query("alter table profiles enable trigger profiles_set_updated_at");
    const { rows } = await as<{ display_name: string; recent: boolean }>(
      id,
      "update profiles set display_name = 'Caio Silva' returning display_name, updated_at > '2021-01-01' as recent",
    );
    expect(rows).toEqual([{ display_name: "Caio Silva", recent: true }]);
    await expect(as(id, "update profiles set display_name = ' x '")).rejects.toThrow("profiles_display_name_valid");
  });
});

describe("nova versão de documento", () => {
  it("exige novo aceite, recusa versão antiga ou futura e preserva o histórico", async () => {
    const context = await createDatabase();
    const { rows: old } = await context.db.query<{ id: number }>("select id from legal_documents where kind = 'terms'");
    const user = await context.createUser({ accepted_document_ids: [old[0].id] });
    const { rows } = await context.db.query<{ id: number }>(`
      insert into legal_documents (kind, version, published_at) values
        ('terms', '2', now() + interval '1 second' * 0), ('terms', '3', now() + interval '1 day') returning id`);
    const [current, future] = rows;
    const accept = (id: number) =>
      context.as(user, "insert into legal_acceptances (document_id) values ($1)", [id]);

    await expect(accept(future.id)).rejects.toThrow("row-level security");
    const late = await context.createUser();
    await expect(
      context.as(late, "insert into legal_acceptances (document_id) values ($1)", [old[0].id]),
    ).rejects.toThrow("row-level security");

    await accept(current.id);
    const { rows: accepted } = await context.as<{ document_id: number }>(
      user, "select document_id from legal_acceptances order by document_id",
    );
    expect(accepted.map((r) => r.document_id)).toEqual([old[0].id, current.id]);
  }, 30_000);
});

describe("cadastro esportivo", () => {
  it("impede vínculos sobrepostos e permite transferência no mesmo dia", async () => {
    await db.exec(`
      insert into clubs (name, is_synthetic) values ('Clube Fictício 1', true), ('Clube Fictício 2', true);
      insert into athletes (name, position, is_synthetic) values ('Atleta Fictício', 'forward', true);`);
    const add = (club: number, period: string) =>
      db.query("insert into athlete_club_periods (athlete_id, club_id, period) values (1, $1, $2)", [club, period]);
    await add(1, "[2027-01-01,2027-07-01)");
    await expect(add(2, "[2027-06-30,)")).rejects.toThrow("no_overlap");
    await add(2, "[2027-07-01,)");
    expect((await as(ana, "select * from athlete_club_periods")).rows).toHaveLength(2);
  });

  it("exige informar se o dado é fictício", async () => {
    await expect(db.query("insert into clubs (name) values ('Sem origem')")).rejects.toThrow("is_synthetic");
  });
});
