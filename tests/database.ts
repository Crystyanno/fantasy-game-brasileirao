import { readdirSync, readFileSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { btree_gist } from "@electric-sql/pglite/contrib/btree_gist";

/**
 * Imita o mínimo do Supabase que as migrações usam. As permissões padrão são
 * as mais amplas possíveis, para provar que as migrações as retiram.
 */
const SUPABASE_STUB = `
  create role anon; create role authenticated; create role service_role bypassrls;
  create schema extensions; create schema auth;
  grant usage on schema public, extensions, auth to anon, authenticated, service_role;
  create table auth.users (
    id uuid primary key default gen_random_uuid(),
    email text, raw_user_meta_data jsonb default '{}'
  );
  create function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
`;

export async function createDatabase() {
  const db = await PGlite.create({ extensions: { btree_gist } });
  await db.exec(SUPABASE_STUB);
  const folder = "supabase/migrations";
  for (const file of readdirSync(folder).sort()) {
    await db.exec(readFileSync(`${folder}/${file}`, "utf8"));
  }

  /** Executa um comando como a API faria; sem usuário, como visitante. */
  const as = async <T>(userId: string | null, sql: string, params: unknown[] = []) =>
    db.transaction(async (tx) => {
      await tx.query("select set_config('request.jwt.claim.sub', $1, true)", [userId ?? ""]);
      await tx.exec(`set local role ${userId ? "authenticated" : "anon"}`);
      const { rows, affectedRows } = await tx.query<T>(sql, params);
      return { rows, affectedRows };
    });

  const createUser = async (metadata: unknown = {}) => {
    const { rows } = await db.query<{ id: string }>(
      "insert into auth.users (raw_user_meta_data) values ($1) returning id",
      [JSON.stringify(metadata)],
    );
    return rows[0].id;
  };

  return { db, as, createUser };
}
