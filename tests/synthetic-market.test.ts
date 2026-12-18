import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";
import { BUDGET, FORMATIONS, PLAYER_POSITIONS } from "@/domain/lineup/rules";
import { createDatabase } from "./database";

type Context = Awaited<ReturnType<typeof createDatabase>>;
let db: Context["db"];
const SEED = readFileSync("supabase/dados-ficticios/mercado.sql", "utf8");

beforeAll(async () => {
  ({ db } = await createDatabase());
  await db.exec(SEED);
}, 60_000);

const one = async <T>(sql: string) => (await db.query<T>(sql)).rows[0];

describe("dados fictícios do mercado", () => {
  it("cria temporada, 38 rodadas, 20 clubes e 500 atletas, todos fictícios", async () => {
    expect(await one("select count(*)::int as n from rounds")).toEqual({ n: 38 });
    expect(await one("select count(*)::int as n from rounds where market_status = 'open'")).toEqual({ n: 1 });
    expect(await one("select count(*)::int as n from clubs where is_synthetic")).toEqual({ n: 20 });
    expect(await one("select count(*)::int as n from athletes where is_synthetic")).toEqual({ n: 500 });
    expect(await one("select count(*)::int as n from athlete_round_prices where is_synthetic")).toEqual({ n: 500 });
    for (const table of ["seasons", "clubs", "athletes", "athlete_round_prices"]) {
      expect(await one(`select count(*)::int as n from ${table} where not is_synthetic`)).toEqual({ n: 0 });
    }
  });

  it("identifica cada nome como fictício", async () => {
    expect(await one("select count(*)::int as n from athletes where name not like '%Fictício%'")).toEqual({ n: 0 });
    expect(await one("select count(*)::int as n from clubs where name not like 'Clube Fictício %'")).toEqual({ n: 0 });
  });

  it("tem preços dentro dos limites e um vínculo por atleta", async () => {
    const { min, max } = await one<{ min: number; max: number }>(
      "select min(price) as min, max(price) as max from athlete_round_prices",
    );
    expect(min).toBeGreaterThanOrEqual(300);
    expect(max).toBeLessThanOrEqual(2200);
    expect(await one("select count(*)::int as n from athlete_round_prices where price % 10 <> 0")).toEqual({ n: 0 });
    expect(await one("select count(distinct athlete_id)::int as n from athlete_club_periods")).toEqual({ n: 500 });
  });

  it("permite montar um time em qualquer formação, mas não com os mais caros", async () => {
    const prices = async (position: string, order: "asc" | "desc", total: number) =>
      (await db.query<{ price: number }>(
        `select price from athlete_round_prices join athletes on athletes.id = athlete_id
         where position = $1 order by price ${order} limit $2`,
        [position, total],
      )).rows.reduce((sum, row) => sum + row.price, 0);
    for (const counts of Object.values(FORMATIONS)) {
      let cheapest = await prices("coach", "asc", 1);
      let priciest = await prices("coach", "desc", 1);
      for (const position of PLAYER_POSITIONS) {
        cheapest += await prices(position, "asc", counts[position]);
        priciest += await prices(position, "desc", counts[position]);
      }
      expect(cheapest).toBeLessThanOrEqual(BUDGET);
      expect(priciest).toBeGreaterThan(BUDGET);
    }
  });

  it("recusa ser aplicado duas vezes", async () => {
    await expect(db.exec(SEED)).rejects.toThrow("já foram aplicados");
  });
});
